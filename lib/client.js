window.__ModuleLoader__.load({
  id: '@skillful2002/dsh-session-delete',
  factory(require) {
    const React = require('react');
    const ReactDOM = require('react-dom');
    const h = React.createElement;
    const { useState } = React;

    const LOCALES = {
      en: {
        deleteSession: 'Delete session',
        confirmTitle: 'Delete this session?',
        confirmBody:
          'This permanently deletes the session and its stored event log. This cannot be undone — there is no recycle bin.',
        confirmTarget: 'Session: {title}',
        cancel: 'Cancel',
        delete: 'Delete',
        deleting: 'Deleting…',
        failed: 'Delete failed',
        done: 'Deleted',
        doneBody: 'The session and its event log have been removed.',
        close: 'Close',
      },
      zh: {
        deleteSession: '删除会话',
        confirmTitle: '删除这个会话？',
        confirmBody: '此操作将永久删除该会话及其存储的事件日志，不可恢复——没有回收站。',
        confirmTarget: '会话：{title}',
        cancel: '取消',
        delete: '删除',
        deleting: '删除中…',
        failed: '删除失败',
        done: '已删除',
        doneBody: '该会话及其事件日志已被移除。',
        close: '关闭',
      },
    }

    function TrashIcon() {
      return h('svg', {
        viewBox: '0 0 24 24', width: 15, height: 15,
        fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
        strokeLinecap: 'round', strokeLinejoin: 'round',
        'aria-hidden': true,
      }, [
        h('path', { key: 'a', d: 'M4 7h16' }),
        h('path', { key: 'b', d: 'M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2' }),
        h('path', { key: 'c', d: 'M6 7l1 13a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-13' }),
        h('path', { key: 'd', d: 'M10 11v6' }),
        h('path', { key: 'e', d: 'M14 11v6' }),
      ])
    }

    /**
     * Irreversible-deletion confirmation, portaled to the document body so it
     * escapes the row strip and every scroll container.
     * Phases: confirm -> busy -> done | error. Every phase renders something,
     * so a second click always reopens a fresh dialog.
     */
    function ConfirmDialog({ sessionId, displayTitle, t, onClose, onDelete }) {
      const [phase, setPhase] = useState('confirm')
      const [error, setError] = useState('')

      const confirm = async () => {
        setPhase('busy')
        setError('')
        try {
          const failure = await onDelete(sessionId)
          if (failure) {
            setError(failure)
            setPhase('error')
          } else {
            setPhase('done')
          }
        } catch (thrown) {
          setError(String(thrown?.message ?? thrown))
          setPhase('error')
        }
      }

      const busy = phase === 'busy'
      return ReactDOM.createPortal(
        h('div', {
          className: 'dsh-session-delete-scrim',
          onClick: busy ? undefined : onClose,
          role: 'presentation',
        }, h('div', {
          className: 'dsh-session-delete-dialog',
          role: 'alertdialog',
          'aria-modal': true,
          'aria-label': t('confirmTitle'),
          onClick: (event) => event.stopPropagation(),
        }, [
          h('h3', { key: 't', className: 'dsh-session-delete-title' },
            phase === 'done' ? t('done') : t('confirmTitle')),
          h('p', { key: 'b', className: 'dsh-session-delete-body' },
            phase === 'done' ? t('doneBody') : t('confirmBody')),
          phase === 'confirm'
            ? h('p', { key: 'g', className: 'dsh-session-delete-target' },
              t('confirmTarget').replace('{title}', displayTitle || sessionId))
            : null,
          phase === 'error'
            ? h('p', { key: 'e', className: 'dsh-session-delete-error' }, t('failed') + ': ' + error)
            : null,
          h('div', { key: 'a', className: 'dsh-session-delete-actions' }, phase === 'done'
            ? [h('button', {
              key: 'c', type: 'button', className: 'dsh-session-delete-confirm', onClick: onClose,
            }, t('close'))]
            : [
              h('button', {
                key: 'x', type: 'button', className: 'dsh-session-delete-cancel',
                onClick: onClose, disabled: busy,
              }, t('cancel')),
              h('button', {
                key: 'd', type: 'button', className: 'dsh-session-delete-confirm',
                onClick: confirm, disabled: busy,
              }, busy ? t('deleting') : t('delete')),
            ]),
        ])),
        document.body,
      )
    }

    /** The row's hover delete button: opens the confirmation dialog. */
    function DeleteRowButton({ sessionId, displayTitle, t, onDelete }) {
      const [target, setTarget] = useState(null)
      const [nonce, setNonce] = useState(0)

      return [
        h('button', {
          key: 'btn',
          type: 'button',
          className: 'dsh-session-delete-btn',
          title: t('deleteSession'),
          'aria-label': t('deleteSession'),
          onClick: (event) => {
            event.stopPropagation()
            setTarget({ sessionId, displayTitle })
            setNonce((n) => n + 1)
          },
        }, h(TrashIcon)),
        target === null ? null : h(ConfirmDialog, {
          key: `${target.sessionId}#${nonce}`,
          sessionId: target.sessionId,
          displayTitle: target.displayTitle,
          t,
          onClose: () => setTarget(null),
          onDelete,
        }),
      ]
    }

    /** The menu row for touch devices, where the hover strip is hidden. */
    function DeleteMenuItem({ sessionId, displayTitle, t, onDelete, closeMenu }) {
      const [target, setTarget] = useState(null)
      const [nonce, setNonce] = useState(0)

      return [
        h('button', {
          key: 'item',
          type: 'button',
          role: 'menuitem',
          className: 'dsh-session-delete-menu-item',
          onClick: () => {
            if (closeMenu) closeMenu(false)
            setTarget({ sessionId, displayTitle })
            setNonce((n) => n + 1)
          },
        }, h('span', {
          className: 'dsh-session-delete-menu-item-inner',
        }, [
          h(TrashIcon, { key: 'icon' }),
          h('span', { key: 'label' }, t('deleteSession')),
        ])),
        target === null ? null : h(ConfirmDialog, {
          key: `${target.sessionId}#${nonce}`,
          sessionId: target.sessionId,
          displayTitle: target.displayTitle,
          t,
          onClose: () => setTarget(null),
          onDelete,
        }),
      ]
    }

    /** Slide-in styles owned by the module and removed on disposal. */
    const STYLE_ID = 'dsh-session-delete-style'
    const STYLE_TEXT = [
      '.dsh-session-delete-btn{all:unset;display:grid;place-items:center;width:24px;height:24px;border-radius:6px;cursor:pointer;color:inherit;opacity:.55}',
      '.dsh-session-delete-btn:hover{background:color-mix(in srgb,currentColor 12%,transparent);opacity:1}',
      '.dsh-session-delete-menu-item-inner{display:inline-flex;align-items:center;gap:8px}',
      '.dsh-session-delete-menu-item-inner svg{flex:none;opacity:.7}',
      '.dsh-session-delete-menu-item{display:flex;align-items:center;gap:8px;width:100%;text-align:left;background:transparent;border:none;font:inherit;color:inherit;padding:4px 7px;border-radius:var(--dsw-radius-md,6px);cursor:pointer}',
      '.dsh-session-delete-scrim{position:fixed;inset:0;z-index:2147483000;display:grid;place-items:center;background:rgba(0,0,0,.45)}',
      '.dsh-session-delete-dialog{background:Canvas;color:CanvasText;border-radius:12px;padding:20px;width:380px;max-width:calc(100vw - 32px);font:inherit;box-shadow:0 12px 40px rgba(0,0,0,.3)}',
      '.dsh-session-delete-title{margin:0 0 10px;font-size:15px;font-weight:600}',
      '.dsh-session-delete-body{margin:0 0 10px;font-size:13px;line-height:1.6}',
      '.dsh-session-delete-target{margin:0 0 14px;font-size:12px;opacity:.72;word-break:break-all}',
      '.dsh-session-delete-error{margin:0 0 14px;font-size:12px;color:#c53030;word-break:break-all}',
      '.dsh-session-delete-actions{display:flex;justify-content:flex-end;gap:8px}',
      '.dsh-session-delete-actions button{font:inherit;font-size:13px;padding:6px 14px;border-radius:8px;cursor:pointer;border:1px solid transparent}',
      '.dsh-session-delete-cancel{background:ButtonFace;color:ButtonText;border-color:ThreeDShadow}',
      '.dsh-session-delete-confirm{background:#c53030;color:#fff;font-weight:600}',
      '.dsh-session-delete-confirm:disabled{opacity:.6;cursor:default}',
    ].join('')

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => {
          const disposeLocale = ctx.locale.register('dsh-session-delete', LOCALES)
          const t = ctx.locale.bind('dsh-session-delete')

          /**
           * One Host operation, one route: POST `/api/dsh-session-delete/delete`.
           * The route is owner-authenticated and resolves the session by id, so
           * it works for cold sessions too (a command would need a live Agent).
           * @returns a failure message, or null on success.
           */
          const onDelete = async (sessionId) => {
            let response
            try {
              response = await fetch('/api/dsh-session-delete/delete', {
                method: 'POST',
                headers: { 'content-type': 'application/json' },
                body: JSON.stringify({ sessionId, force: true }),
              })
            } catch (thrown) {
              return String(thrown?.message ?? thrown)
            }
            if (!response.ok) return `HTTP ${response.status}`
            let payload
            try {
              payload = await response.json()
            } catch {
              return 'response was not JSON'
            }
            return payload?.ok === true ? null : String(payload?.error ?? 'delete failed')
          }

          const disposeRow = ctx.slots.inject('sidebar.workspaces.session.row.action',
            () => ctx.slots.register({
              name: 'sidebar.workspaces.session.row.action',
              id: 'dsh-session-delete',
              order: 300,
            }, (props) => h(DeleteRowButton, {
              sessionId: props.sessionId,
              displayTitle: props.displayTitle,
              t,
              onDelete,
            })))

          const disposeMenu = ctx.slots.inject('sidebar.workspaces.session.menu.item',
            () => ctx.slots.register({
              name: 'sidebar.workspaces.session.menu.item',
              id: 'dsh-session-delete',
              order: 300,
            }, (props) => h(DeleteMenuItem, {
              sessionId: props.sessionId,
              displayTitle: props.displayTitle,
              t,
              onDelete,
              closeMenu: Array.isArray(props.useMenuOpenState) ? props.useMenuOpenState[1] : undefined,
            })))

          let style = document.getElementById(STYLE_ID)
          if (style === null) {
            style = document.createElement('style')
            style.id = STYLE_ID
            style.textContent = STYLE_TEXT
            document.head.appendChild(style)
          }

          return () => {
            disposeRow()
            disposeMenu()
            disposeLocale()
            style?.remove()
          }
        }, 'dsh-session-delete: client registrations')
      },
    }
  },
})
