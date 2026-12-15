# dsh-session-delete

English | [中文](README.zh.md)

Permanently delete DSH sessions and their stored event logs.

DSH has no session-deletion API: archiving only hides a session while keeping
its files, and the persistence seam has no deletion method. This plugin
composes the verified primitives — session resolution, persistence artifact
location, durable archive with activity stop, and workspace archive-set
cleanup — into one operation exposed as both an agent tool and a human command.

## Capabilities

- **Sidebar delete button** — a trash icon at the end of each session row
  (hover strip), and the same action in the row's `...` menu for touch devices.
  Clicking opens an irreversible-deletion confirmation dialog with the session
  title and an explicit "cannot be undone — no recycle bin" warning. On success
  the row disappears immediately (no "Ungrouped" residue) and a brief toast
  confirms the deletion.
- **`delete_session` tool** — `delete_session(session_id, force?, dry_run?, allow_self?)`
- **`/delete-session` command** — `/delete-session <id> [--force] [--dry-run] [--allow-self]`

A live session is archived and stopped before removal when `force` is set;
without it, an active live session is refused. `dry_run` previews the exact
directory that would be removed. Deleting is irreversible.

## Install

This plugin is distributed through GitHub only — it is not published to npm.

Install it as a bundle through **Plugins** > **Add plugin**, entering the
repository address, or from a shell:

```sh
dsh plugin --profile desktop add https://github.com/skillful2002/dsh-session-delete
```

Pin a release by appending a tag or commit:

```sh
dsh plugin --profile desktop add https://github.com/skillful2002/dsh-session-delete#v0.1.2
```

Or install the tarball attached to a release — the same package contents,
fetched without git:

```sh
dsh plugin --profile desktop add https://github.com/skillful2002/dsh-session-delete/releases/download/v0.1.2/skillful2002-dsh-session-delete-0.1.2.tgz
```

The plugin is listed on the community plugin indexes (dsh-market.com and
awesome-dsh-plugin) once the registration PRs merge.

## Limitations

Deletion locates files through the persistence backend's `stat().location`;
backends without a materialized per-session artifact cannot delete. A live
session's in-memory object stays archived and inert until restart — DSH exposes
no session disposal.
