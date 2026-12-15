# Changelog

## 0.1.5 — 2026-12-15

Deleted sessions now disappear everywhere. The host emits `api-session/removed`
after detaching the id, so every connected client drops the row from its own
session list instead of leaving it under "Ungrouped"; a stale row left behind
by an older version completes the cleanup when clicked instead of reporting
"session does not exist". Success no longer shows a trailing confirmation
dialog: the dialog closes and a brief, self-dismissing toast confirms the
deletion. The delete confirm dialog stays in the shell overlay, and the row's
hover trash icon is gone — deletion lives only behind the row's `...` menu
item.

## 0.1.4 — 2026-12-11

Sidebar menu item visual polish: the delete item now matches the standard
menu items — warning-red label at the standard 13px font size, danger-tinted
hover background, hand cursor, and item geometry (`min-height: 34px`,
`padding: 6px 8px`). The trash icon is resized to 14px to match standard menu
icons. Colors use the theme's own tokens (`--dsw-alias-state-error-primary`,
`--dsw-alias-interactive-bg-hover-danger`).

## 0.1.3 — 2026-12-09

The delete action moved into the session row's `...` menu. The hover-trash
strip button is gone, so a session can no longer be deleted by a stray hover
click. Package description updated to name the sidebar session menu.

## 0.1.2 — 2026-12-07

The touch menu item is left-aligned without adding a background. Install
examples point at v0.1.2; docs note the community market indexes.

## 0.1.1 — 2026-12-06

Trash icon added to the touch menu item.

## 0.1.0 — 2026-12-05

Initial release. Permanent session deletion from the sidebar trash action,
the `delete_session` tool and the `/delete-session` command, behind an
irreversible-deletion confirmation dialog. GitHub-only distribution with
release tarballs.
