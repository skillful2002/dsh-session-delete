/**
 * dsh-session-delete: permanently delete a DSH session and its stored event log.
 *
 * One Host operation (`deleteSession`) backs every entry point:
 *   - the `delete_session` agent tool,
 *   - the `/delete-session` human command, and
 *   - the sidebar row's delete button, through an authenticated HTTP route
 *     (`POST /api/dsh-session-delete/delete`). A route is used rather than a
 *     command because `parseCommand` only accepts a leading `/`, and command
 *     dispatch needs a resolvable Agent, which a cold session does not have.
 *
 * DSH ships no session-deletion API: the persistence seam explicitly has no
 * deletion method, and archiving only hides a session while keeping its files.
 * This plugin composes the verified primitives:
 *   1. `ctx.sessionQuery.observeSession(id)` resolves the session (live or persisted).
 *   2. `ctx.sessionPersistence.stat(id).location.path` locates the session-owned
 *      directory that holds every format generation of the log.
 *   3. The session is archived durably before removal — live sessions get
 *      `stopActivity` (durable archive + stopped turn/jobs/subagents/reminders,
 *      which gates every later wake); cold sessions are archived plainly. The
 *      sidebar hides archived rows immediately, so a deleted session never
 *      lingers in the list.
 *   4. The directory is removed from disk.
 *   5. The id is detached from every Workspace that still lists it. The
 *      sidebar row comes from that membership, and DSH never prunes it on its
 *      own (an archived id keeps its slot so unarchiving restores position) —
 *      without this step the deleted session keeps a row that cannot open.
 *   6. `api-session/removed` is emitted so every connected Client drops the
 *      row from its session list. This is what keeps the deleted session out
 *      of "Ungrouped": the Client tree buckets any Session with no Workspace
 *      membership there, so archiving + detaching alone leaves a stray row
 *      that still offers "delete" and reports "session does not exist".
 *   7. The id stays in the archive set as a second guard, so a deleted session
 *      never reappears in the default list.
 *
 * @module dsh-session-delete
 */

import { rmSync } from 'node:fs'
import { dirname } from 'node:path'

/** Exact authenticated route the sidebar button posts to (absolute, under `/api`). */
const DELETE_ROUTE = '/api/dsh-session-delete/delete'

export const name = 'dsh-session-delete'

/** Capability services required by this plugin. */
export const inject = ['tools', 'commands', 'sessionQuery', 'sessionPersistence', 'workspaceRegistry', 'connection']

/** Tool output shape: one JSON document as text. */
const TOOL_OUTPUT = {
  schema: { type: 'string' },
  render: (_args, value) => [{ type: 'text', text: value }],
}

/** Failure raised by this plugin; the message is safe to show to the model. */
class SessionDeleteError extends Error {}

/**
 * The single delete operation shared by the tool and the command.
 * @param ctx - Host context carrying the injected services.
 * @param args - { sessionId, force?, dryRun?, allowSelf?, callerSessionId?, signal? }
 * @returns a JSON-serializable result describing what was removed.
 */
async function deleteSession(ctx, args) {
  const sessionId = String(args.sessionId ?? '').trim()
  if (!sessionId) throw new SessionDeleteError('session_id is required')
  const signal = args.signal

  // 1. Resolve the session (live or persisted).
  let observation
  let alreadyGone = false
  try {
    observation = await ctx.sessionQuery.observeSession(sessionId, { signal })
  } catch (error) {
    const detail = String(error?.message ?? error)
    if (/NOT_FOUND|not found/i.test(detail)) {
      // A row can outlive its session when an older plugin version removed the
      // files but never dropped the Client's summary. The sidebar route opts
      // into cleanup so clicking such a stale row finishes the job instead of
      // reporting "session does not exist" forever. Explicit tool/command
      // calls keep the strict not-found behaviour.
      if (args.staleRowCleanup === true) alreadyGone = true
      else throw new SessionDeleteError(`session "${sessionId}" does not exist (not live, not persisted)`)
    } else {
      throw new SessionDeleteError(`session "${sessionId}" could not be resolved: ${detail}`)
    }
  }
  const header = alreadyGone ? {} : (observation?.header ?? {})
  const live = !alreadyGone && observation?.source === 'live'

  // 2. Refuse to delete the caller's own session unless explicitly allowed.
  if (!args.allowSelf && args.callerSessionId && args.callerSessionId === sessionId) {
    throw new SessionDeleteError(
      `refusing to delete the caller's own session "${sessionId}"; pass allow_self: true to override`,
    )
  }

  // 3. Locate the persisted artifact (the session-owned directory).
  let snapshot
  try {
    snapshot = await ctx.sessionPersistence.stat(sessionId, { signal })
  } catch (error) {
    if (alreadyGone) snapshot = undefined
    else throw new SessionDeleteError(
      `persistence lookup for "${sessionId}" failed: ${String(error?.message ?? error)}`,
    )
  }
  const location = snapshot?.location?.path
  if (!location && !live && !alreadyGone) {
    throw new SessionDeleteError(
      `persistence backend reports no stored artifact for "${sessionId}"; this backend cannot delete it`,
    )
  }
  // A live session that has not materialized anything yet, or a stale row whose
  // artifact was already removed, has nothing on disk — both are fine here.
  const sessionDir = location ? dirname(location) : undefined

  // 4. Dry run: report what would happen without touching anything.
  if (args.dryRun) {
    return {
      dry_run: true,
      session_id: sessionId,
      live,
      cwd: header.cwd,
      would_remove: sessionDir ? [{ path: sessionDir }] : [],
      bytes_freed: snapshot?.sizeBytes ?? null,
      event_count: snapshot?.eventCount ?? null,
      note: live
        ? 'live session: force will archive and stop its activity before removal'
        : 'session will be archived before removal so it leaves the sidebar immediately',
    }
  }

  // 5. Archive before removal: the sidebar hides archived rows immediately, so
  //    the deleted session never lingers in the list. For a live session this
  //    also stops its activity (turn, jobs, descendants, reminders).
  let archivedBefore = false
  const archivedSessionIds = ctx.workspaceRegistry?.archivedSessionIds
  const alreadyArchived = Array.isArray(archivedSessionIds)
    && archivedSessionIds.includes(sessionId)
  // A session that no longer exists cannot be archived (the registry rejects
  // unknown ids) and needs no archiving — stale rows are cleaned up below.
  if (!alreadyGone && live && !alreadyArchived) {
    if (!args.force) {
      throw new SessionDeleteError(
        `session "${sessionId}" is live and active; pass force: true to archive and stop its activity before deletion`,
      )
    }
    await ctx.workspaceRegistry.archiveSession(sessionId, { stopActivity: true })
    archivedBefore = true
  } else if (!alreadyGone && !live && !alreadyArchived) {
    await ctx.workspaceRegistry.archiveSession(sessionId)
    archivedBefore = true
  }

  // 6. Remove the session directory (every format generation + lock file).
  const removed = []
  if (sessionDir) {
    rmSync(sessionDir, { recursive: true, force: true })
    removed.push(sessionDir)
  }

  // 7. Detach the id from every Workspace that still owns it. The sidebar row
  //    comes from the Workspace's `sessionIds` membership, and DSH never
  //    prunes a membership on its own (an archived id keeps its slot so
  //    unarchiving can restore position). Without this the deleted session
  //    keeps a row that cannot even be opened.
  const detached = []
  for (const workspace of ctx.workspaceRegistry.list()) {
    if (!workspace.sessionIds.includes(sessionId)) continue
    try {
      await workspace.detachSession(sessionId)
      detached.push(workspace.title ?? '(unnamed workspace)')
    } catch {
      // A read-only or already-pruned record is not fatal: the archive flag
      // still keeps the row out of the default list.
    }
  }

  // 8. Drop the row from every connected Client. This is the step that keeps a
  //    deleted session out of "Ungrouped": the Client session list derives the
  //    sidebar from its own summary set, and a Session with no Workspace
  //    membership lands in the Ungrouped bucket. `api-session/removed` is the
  //    exact Host event DSH forwards to Clients (and the one the session
  //    controller emits on `session/disposed`) to remove a summary row. Emitting
  //    it makes the row disappear immediately instead of lingering as a stray.
  //    It is safe to emit even for a stale row whose artifact was already gone.
  ctx.emit('api-session/removed', sessionId)

  // The session stays archived as a second guard: it is deleted, so it must
  // never return to the sidebar. A restart drops the in-memory object for good.

  return {
    deleted: true,
    session_id: sessionId,
    live,
    archived_before: archivedBefore,
    removed,
    detached_from: detached,
    bytes_freed: snapshot?.sizeBytes ?? null,
    event_count: snapshot?.eventCount ?? null,
    ...(alreadyGone
      ? { note: 'stale sidebar row with no stored session was cleaned up' }
      : live
        ? { note: 'live session archived, stopped, detached, and removed from every client' }
        : { note: 'session archived, files removed, and detached from every client' }),
  }
}

/** Parse `/delete-session <id> [--force] [--dry-run] [--allow-self]`. */
function parseCommandInput(rawInput) {
  const tokens = String(rawInput ?? '').trim().split(/\s+/).filter(Boolean)
  const flags = new Set()
  const positional = []
  for (const token of tokens) {
    if (token.startsWith('--')) flags.add(token.slice(2))
    else positional.push(token)
  }
  return {
    sessionId: positional[0],
    force: flags.has('force'),
    dryRun: flags.has('dry-run'),
    allowSelf: flags.has('allow-self'),
  }
}

/** Render a result as the command's reply text. */
function renderResult(result) {
  return JSON.stringify(result, null, 2)
}

/** Register the tool and the command; both call the single deleteSession operation. */
export function apply(ctx) {
  ctx.effect(
    () => ctx.tools.register({
      name: 'delete_session',
      description:
        'Permanently delete a DSH session and its stored event log (irreversible). '
        + 'Resolves the session by id (live or persisted). A live session is archived and '
        + 'stopped first when force is true; without force an active live session is refused. '
        + 'Use dry_run to preview the exact directory that would be removed.',
      parameters: {
        session_id: {
          type: 'string',
          required: true,
          description: 'Exact session id to delete.',
        },
        force: {
          type: 'boolean',
          description: 'Allow deleting a live session: archive it durably and stop its activity before removal.',
        },
        dry_run: {
          type: 'boolean',
          description: 'Preview the removal without deleting anything.',
        },
        allow_self: {
          type: 'boolean',
          description: 'Allow deleting the calling session itself (refused by default).',
        },
      },
      output: TOOL_OUTPUT,
      execute: (args, exec) => deleteSession(ctx, {
        sessionId: args.session_id,
        force: args.force,
        dryRun: args.dry_run,
        allowSelf: args.allow_self,
        callerSessionId: exec?.agent?.session?.id,
        signal: exec?.signal,
      }).then(result => JSON.stringify(result, null, 2)),
    }),
    'dsh-session-delete: delete_session tool',
  )

  ctx.effect(
    () => ctx.commands.register({
      name: 'delete-session',
      description: 'Permanently delete a session and its stored event log (/delete-session <id> [--force] [--dry-run] [--allow-self])',
      input: { hint: '<session_id> [--force] [--dry-run] [--allow-self]' },
      handler: async (invocation) => {
        const parsed = parseCommandInput(invocation?.rawInput)
        if (!parsed.sessionId) {
          return { kind: 'error', text: 'usage: /delete-session <session_id> [--force] [--dry-run] [--allow-self]' }
        }
        try {
          const result = await deleteSession(ctx, {
            ...parsed,
            callerSessionId: invocation?.agent?.session?.id,
          })
          return { kind: 'success', text: renderResult(result) }
        } catch (error) {
          return { kind: 'error', text: `${error?.name ?? 'Error'}: ${String(error?.message ?? error)}` }
        }
      },
    }),
    'dsh-session-delete: delete-session command',
  )

  // The sidebar button's own entry point. An authenticated exact route avoids
  // two problems a command has: `parseCommand` accepts only a leading `/`, and
  // command dispatch resolves an Agent, which a cold session cannot provide.
  ctx.effect(
    () => ctx.connection.fetch.register({
      path: DELETE_ROUTE,
      methods: ['POST'],
      requestBody: 'buffered',
      fetch: async (request) => {
        let body
        try {
          body = await request.json()
        } catch {
          return Response.json({ ok: false, error: 'body is not JSON' }, { status: 400 })
        }
        const sessionId = typeof body?.sessionId === 'string' ? body.sessionId.trim() : ''
        if (sessionId === '') {
          return Response.json({ ok: false, error: 'sessionId is required' }, { status: 400 })
        }
        try {
          const result = await deleteSession(ctx, {
            sessionId,
            force: body.force === true,
            dryRun: body.dryRun === true,
            allowSelf: body.allowSelf === true,
            // The sidebar can hold a stale row from an older delete that removed
            // the files but never dropped the Client summary. Let a click on it
            // finish the cleanup instead of reporting "session does not exist".
            staleRowCleanup: true,
          })
          return Response.json({ ok: true, value: result })
        } catch (error) {
          return Response.json({
            ok: false,
            error: String(error?.message ?? error),
          }, { status: 200 })
        }
      },
    }),
    'dsh-session-delete: delete route',
  )
}
