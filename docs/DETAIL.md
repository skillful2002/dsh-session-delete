# Session delete

Permanently delete a DSH session and its stored event log. DSH ships no
session-deletion API: the persistence seam explicitly has no deletion method,
and the workspace archive only hides a session while keeping every file. This
plugin composes the verified primitives into one operation exposed three ways.

## What it does

One Host operation backs every entry point:

- **Sidebar row delete button** — a trash icon at the end of each session row
  (hover strip), and the same action in the row's `...` menu for touch devices.
  Clicking opens an irreversible-deletion confirmation dialog: the session
  title, an explicit "cannot be undone — no recycle bin" warning, and
  Cancel/Delete actions. On success the dialog closes immediately and a brief,
  self-dismissing toast confirms the deletion — there is no trailing dialog to
  dismiss.
- **`delete_session` tool** — the model calls it with an exact session id.
- **`/delete-session` command** — a human types `/delete-session <id> [--force] [--dry-run] [--allow-self]`.

The operation, in order:

1. Resolves the session with `ctx.sessionQuery.observeSession(id)` — live or
   persisted sessions both work.
2. Locates the stored artifact with `ctx.sessionPersistence.stat(id)`, which
   reports the session-owned directory holding every format generation of the
   log (`.jsonl.zstd` generations, the lock file).
3. A live session is archived durably with `stopActivity` first — the archive
   write stops the running turn, jobs, subagent descendants, and reminders, and
   the durable archive set gates every later wake. Without `force`, an active
   live session is refused.
4. Removes the session directory from disk.
5. Detaches the id from every workspace that still lists it. The sidebar row
   comes from that membership, and DSH never prunes archived ids on its own (an
   archived id keeps its slot so unarchiving restores position).
6. Emits `api-session/removed` so every connected Client drops the row from its
   own session list. **This is the step that prevents the "Ungrouped" residue**:
   the Client tree buckets any session without workspace membership under
   "Ungrouped", so archiving + detaching alone leaves a stray row that still
   offers delete and reports "session does not exist". The event removes the row
   everywhere; clicking a stale row left by an older version completes the
   cleanup instead of erroring.
7. Keeps the id in the workspace archive set as a second guard, so a deleted
   session never reappears in the default list.

## Parameters (tool and command)

| Parameter | Meaning |
|---|---|
| `session_id` | Exact session id (required). |
| `force` | Allow deleting a live session: archive and stop its activity first. |
| `dry_run` | Preview the exact directory that would be removed; nothing is deleted. |
| `allow_self` | Allow deleting the calling session itself (refused by default). |

The tool returns one JSON document describing what was removed: the paths, the
freed bytes, the event count, and whether the session was live or archived
first.

## Safety

- Deleting is irreversible — there is no recycle bin.
- The caller's own session is refused unless `allow_self` is set.
- `dry_run` reports the exact directory before anything is touched.
- A failure never leaves a half-deleted session: archiving succeeds before files
  are removed, and a removal failure reports the remaining path.

## Limitations

- Deletion locates files through the persistence backend's `stat().location`.
  Backends without a materialized per-session artifact cannot delete; the JSONL
  backend (the shipped default) supports it.
- A live session's in-memory object is not evictable — DSH exposes no session
  disposal. After deletion it stays archived and inert; a restart loads nothing.
- Session ids are exact; use the sidebar id or `session_search` to find one.
