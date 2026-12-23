/**
 * Workspace file → composer drag gesture.
 *
 * The workspace file tree (the Files page and every preview's navigator) draws
 * one row per entry and tags it with `data-files-entry` and an absolute
 * `data-files-path`. This module makes those rows drag sources and makes the
 * resident composer capsule a drop target that inserts the same `@path`
 * reference chip the `@` menu produces, so a dragged entry and a picked entry
 * leave identical drafts.
 *
 * The drop handler runs in the capture phase: the composer's own editor and
 * the attachment intake must not also consume a payload that is a reference,
 * not a file upload.
 *
 * An open file tab in the right Sidebar's docked strip records the file as a
 * `dsh-resource://file/...` content id. The Sidebar's open-tab inventory
 * resolves that chip to the same entry, and the pointer gesture that drops it
 * on a composer inserts the same reference. The composer claims that gesture
 * once the pointer is over it, so the docking kit does not also float the tab.
 *
 * A row becomes `draggable` only while the primary button is pressed on it, so
 * idle rows keep the host's own selection and focus behavior, and the
 * attribute is removed again when the gesture ends. A tab chip is never made
 * natively draggable. Rows and tabs are located through the host's documented
 * data attributes; the only rendering this module adds is its hidden marker
 * and a transient drop highlight on the composer capsule for a tab drag.
 */
window.__ModuleLoader__.load({
  id: '@local/workspace-file-drag',
  factory(require) {
    const React = require('react')

    /** DataTransfer type carrying one workspace entry from a tree row to a composer. */
    const ENTRY_TYPE = 'application/x-dsh-workspace-entry'
    /** One workspace tree row: its kind and its absolute path. */
    const ROW_SELECTOR = '[data-files-entry][data-files-path]'
    /** One open tab chip in the right Sidebar's docked tab strip. */
    const TAB_SELECTOR = '[data-dockkit-tab]'
    /** The sidebar seat owning the tab chips of one Session. */
    const SIDEBAR_SESSION_SELECTOR = '[data-sidebar-right-session]'
    /** The close control nested in a tab chip; pressing it never starts a drag. */
    const TAB_CLOSE_SELECTOR = '[data-dockkit-tab-close]'
    /** Prefix of the file resource address an open file tab records as its content id. */
    const FILE_ADDRESS_PREFIX = 'dsh-resource://file/'
    /** Pointer travel that turns a press on a tab chip into a drag; below it the press stays a click. */
    const TAB_DRAG_THRESHOLD = 5
    /** Marks the composer capsule under a tab being dragged, for the drop highlight. */
    const TAB_HOVER_ATTRIBUTE = 'data-workspace-file-drop-hover'
    /** The resident composer capsule that owns a session's draft. */
    const CARD_SELECTOR = '[data-composer-card]'
    /** The scoped insert-reference event the `@` pipeline itself dispatches. */
    const INSERT_REFERENCE = 'slash/input-insert-reference'
    /** Characters the `@` token grammar cannot represent, matching the host's own guard. */
    const UNSAFE_PATH = /[\u0000-\u001f\u007f-\u009f"]/u
    /** This plugin's locale namespace. */
    const NS = 'workspaceFileDrag'
    /** Copy surfaced through the composer notice of the addressed Session, one entry per built-in locale. */
    const DICTS = {
      en: {
        'error.unsupportedPath': 'That path cannot be written as an @ reference.',
        'error.dropBlocked': 'The composer is busy; the file reference was not added.',
      },
      zh: {
        'error.unsupportedPath': '该路径无法写成 @ 引用。',
        'error.dropBlocked': '输入框正在发送消息，未添加文件引用。',
      },
      ja: {
        'error.unsupportedPath': 'このパスは @ 参照として書けません。',
        'error.dropBlocked': '入力欄が送信中です。ファイル参照は追加されませんでした。',
      },
      es: {
        'error.unsupportedPath': 'Esa ruta no se puede escribir como referencia @.',
        'error.dropBlocked': 'El compositor está ocupado; no se añadió la referencia al archivo.',
      },
      fr: {
        'error.unsupportedPath': 'Ce chemin ne peut pas s’écrire comme une référence @.',
        'error.dropBlocked': 'Le compositeur est occupé ; la référence au fichier n’a pas été ajoutée.',
      },
      de: {
        'error.unsupportedPath': 'Dieser Pfad lässt sich nicht als @-Referenz schreiben.',
        'error.dropBlocked': 'Das Eingabefeld ist beschäftigt; die Dateireferenz wurde nicht hinzugefügt.',
      },
      ru: {
        'error.unsupportedPath': 'Этот путь нельзя записать как ссылку @.',
        'error.dropBlocked': 'Поле ввода занято; ссылка на файл не добавлена.',
      },
      pt: {
        'error.unsupportedPath': 'Esse caminho não pode ser escrito como referência @.',
        'error.dropBlocked': 'O compositor está ocupado; a referência ao arquivo não foi adicionada.',
      },
    }

    /**
     * @param path - any spelling the Host reports.
     * @returns the same path with `/` separators.
     */
    function normalizePath(path) {
      return path.replace(/\\/g, '/')
    }

    /**
     * A workspace-rooted absolute path without its root.
     * @param path - absolute path of the dragged entry.
     * @param cwd - the addressed Session's workspace root.
     * @returns the workspace-relative path, or the normalized absolute path when it is outside the root.
     */
    function relativePath(path, cwd) {
      const target = normalizePath(path)
      if (typeof cwd !== 'string' || cwd === '') return target
      const root = normalizePath(cwd).replace(/\/+$/, '')
      if (root === '') return target
      const lowerTarget = target.toLowerCase()
      const lowerRoot = root.toLowerCase()
      if (lowerTarget === lowerRoot) return ''
      if (lowerTarget.startsWith(`${lowerRoot}/`)) return target.slice(root.length + 1)
      return target
    }

    /**
     * @param path - entry path, with or without a trailing separator.
     * @returns its last segment.
     */
    function baseName(path) {
      const trimmed = path.replace(/[/\\]+$/, '')
      return trimmed.slice(Math.max(trimmed.lastIndexOf('/'), trimmed.lastIndexOf('\\')) + 1)
    }

    /**
     * Project one dragged entry exactly as the host projects a picked one: a
     * directory keeps its trailing separator and closes its mention quote.
     * @param entry - kind and absolute path of the dragged row.
     * @param cwd - workspace root of the composer receiving the drop.
     * @returns the chip's mention text, label, and glyph, or undefined for a path the grammar cannot carry.
     */
    function referenceOf(entry, cwd) {
      const directory = entry.kind === 'directory'
      let relative = relativePath(entry.path, cwd)
      if (directory) relative = `${relative.replace(/\/+$/, '')}/`
      if (relative === '' || relative === '/' || UNSAFE_PATH.test(relative)) return undefined
      const mention = /\s/u.test(relative) ? `@"${relative}"` : `@${relative}`
      const name = baseName(relative) || baseName(entry.path)
      return {
        mention,
        label: directory ? `${name}/` : name,
        appearance: directory ? 'folder' : 'file',
      }
    }

    /**
     * @param row - a candidate row element.
     * @returns the entry the row draws, or undefined for a row that is not a file or folder.
     */
    function entryOf(row) {
      const kind = row.getAttribute('data-files-entry')
      if (kind !== 'file' && kind !== 'directory') return undefined
      const path = row.getAttribute('data-files-path')
      if (path === null || path === '') return undefined
      return { path, kind }
    }

    /**
     * @param value - the DataTransfer payload.
     * @returns the entry, or undefined for a payload this page did not write.
     */
    function parseEntry(value) {
      if (value === '') return undefined
      try {
        const parsed = JSON.parse(value)
        if (typeof parsed.path !== 'string' || parsed.path === '') return undefined
        if (parsed.kind !== 'file' && parsed.kind !== 'directory') return undefined
        return { path: parsed.path, kind: parsed.kind }
      } catch (_error) {
        return undefined
      }
    }

    /**
     * Read the file path out of the `dsh-resource://file/...` address an open
     * file tab records as its content id, following the Host's address grammar.
     * @param address - candidate file resource address.
     * @returns the decoded scope and path, or undefined for any other resource.
     */
    function parseFileAddress(address) {
      try {
        if (!address.startsWith(FILE_ADDRESS_PREFIX)) return undefined
        const end = address.search(/[?#]/)
        const [scope, ...rest] = address.slice(FILE_ADDRESS_PREFIX.length, end === -1 ? undefined : end).split('/')
        if (scope === 'session') {
          const [id, ...segments] = rest
          if (id === undefined || id === '' || segments.length === 0) return undefined
          return {
            scope: 'session',
            sessionId: decodeURIComponent(id),
            path: segments.map(decodeURIComponent).join('/'),
          }
        }
        if (scope === 'absolute') {
          const unc = rest[0] === '' && rest.length > 1
          const segments = (unc ? rest.slice(1) : rest).map(decodeURIComponent)
          if (segments.length === 0 || segments[0] === '') return undefined
          if (unc) return { scope: 'absolute', path: `//${segments.join('/')}` }
          return {
            scope: 'absolute',
            path: /^[A-Za-z]:$/.test(segments[0]) ? segments.join('/') : `/${segments.join('/')}`,
          }
        }
        return undefined
      } catch (_error) {
        return undefined
      }
    }

    /**
     * @param path - a `/`-separated path.
     * @returns whether the path is already rooted.
     */
    function isAbsolutePath(path) {
      return /^[A-Za-z]:\//.test(path) || path.startsWith('/')
    }

    /**
     * Project one open file tab as a dragged workspace entry. Other tabs (a
     * files page, a guide) record addresses that are not file resources.
     * @param ctx - the plugin Context, for the Sidebar's open-tab inventory and Session roots.
     * @param sessionId - the Session owning the tab chip; tab ids are unique only within one Session.
     * @param tabId - the `data-dockkit-tab` identity of the dragged chip.
     * @returns the entry, or undefined when the chip is not an open file tab.
     */
    function entryOfTab(ctx, sessionId, tabId) {
      try {
        const record = ctx.sidebarRight.openTabs.getSnapshot()
          .find(candidate => candidate.sessionId === sessionId && candidate.tabId === tabId)
        if (record === undefined) return undefined
        const address = parseFileAddress(record.contentId)
        if (address === undefined) return undefined
        if (address.scope === 'absolute') return { path: address.path, kind: 'file' }
        let path = address.path
        if (!isAbsolutePath(path)) {
          const root = ctx.sessions.list.getSnapshot().byId[address.sessionId]?.cwd
          if (typeof root === 'string' && root !== '') {
            path = `${normalizePath(root).replace(/\/+$/, '')}/${path.replace(/^(?:\.\/)+/, '')}`
          }
        }
        return { path, kind: 'file' }
      } catch (_error) {
        return undefined
      }
    }

    /**
     * Install the page-wide drag gestures: a workspace tree row travels as a
     * native file-reference drag, and an open file tab travels as a pointer
     * gesture the docking kit never settles. Both land on a composer capsule
     * through the same port the drop handler calls.
     * @param ports - live composers, keyed by their capsule element.
     * @param ctx - the plugin Context, for resolving an open tab to its file.
     * @returns the disposer removing every listener, the transient row marker,
     *   and the tab drop highlight.
     */
    function installDragEngine(ports, ctx) {
      const doc = document
      const win = doc.defaultView ?? window
      const style = doc.createElement('style')
      style.textContent = `${CARD_SELECTOR}[${TAB_HOVER_ATTRIBUTE}] { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }`
      doc.head.appendChild(style)
      /** The row the primary button is currently pressing, so it can be made inert again. */
      let armed
      /** The open file tab the primary button is currently dragging. */
      let tabDrag
      /** The composer capsule highlighted for that tab drag. */
      let hovered

      const disarm = () => {
        if (armed === undefined) return
        armed.removeAttribute('draggable')
        armed = undefined
      }
      const setHovered = (card) => {
        if (hovered === card) return
        if (hovered !== undefined) hovered.removeAttribute(TAB_HOVER_ATTRIBUTE)
        hovered = card
        if (hovered !== undefined) hovered.setAttribute(TAB_HOVER_ATTRIBUTE, '')
      }
      const rowOf = (target) => target instanceof Element ? target.closest(ROW_SELECTOR) : null
      const cardOf = (target) => target instanceof Element ? target.closest(CARD_SELECTOR) : null
      const cardAt = (x, y) => {
        const hit = doc.elementFromPoint(x, y)
        const card = hit instanceof Element ? hit.closest(CARD_SELECTOR) : null
        return card !== null && ports.has(card) ? card : null
      }
      const carries = (transfer) => transfer !== null && transfer.types.includes(ENTRY_TYPE)
      /**
       * The docking kit follows the same press from window listeners; once the
       * composer claims the gesture, release the kit's gesture without letting
       * it float the tab. Its own handler settles on pointercancel.
       */
      const abandonDockDrag = (pointerId) => {
        try {
          win.dispatchEvent(new PointerEvent('pointercancel', { pointerId, bubbles: true }))
        } catch (error) {
          console.error('[workspace-file-drag] could not settle the tab gesture', error)
        }
      }

      const onPointerDown = (event) => {
        if (event.button !== 0) return
        const row = rowOf(event.target)
        if (row !== null) {
          if (entryOf(row) === undefined) return
          if (armed !== undefined && armed !== row) disarm()
          // Set before the browser decides whether this press is a drag; the
          // host's rows are never permanently draggable.
          row.setAttribute('draggable', 'true')
          armed = row
          return
        }
        if (tabDrag !== undefined) {
          tabDrag = undefined
          setHovered(undefined)
        }
        if (!(event.target instanceof Element)) return
        if (event.target.closest(`${TAB_CLOSE_SELECTOR}, button, a, input, textarea, select, [contenteditable]`) !== null) return
        const tab = event.target.closest(TAB_SELECTOR)
        if (tab === null) return
        const tabId = tab.getAttribute('data-dockkit-tab')
        if (tabId === null || tabId === '') return
        const owner = tab.closest(SIDEBAR_SESSION_SELECTOR)
        const sessionId = owner === null ? null : owner.getAttribute('data-sidebar-right-session')
        if (sessionId === null || sessionId === '') return
        const entry = entryOfTab(ctx, sessionId, tabId)
        if (entry === undefined) return
        tabDrag = {
          pointerId: event.pointerId,
          entry,
          startX: event.clientX,
          startY: event.clientY,
          intercepted: false,
          dockReleased: false,
        }
      }

      const onPointerMove = (event) => {
        const drag = tabDrag
        if (drag === undefined || event.pointerId !== drag.pointerId) return
        if (!drag.intercepted) {
          const dx = event.clientX - drag.startX
          const dy = event.clientY - drag.startY
          if (dx * dx + dy * dy < TAB_DRAG_THRESHOLD * TAB_DRAG_THRESHOLD) return
          const card = cardAt(event.clientX, event.clientY)
          if (card === null) return
          drag.intercepted = true
          drag.dockReleased = true
          // A release can still reach the docking kit's window listeners, so
          // cancel its gesture now instead of only when the pointer is released.
          abandonDockDrag(drag.pointerId)
          event.stopPropagation()
          setHovered(card)
          return
        }
        // After the composer claims the gesture, the docking kit must not see
        // further moves.
        event.stopPropagation()
        setHovered(cardAt(event.clientX, event.clientY))
      }

      const onDragStart = (event) => {
        const row = rowOf(event.target)
        const entry = row === null ? undefined : entryOf(row)
        if (entry === undefined || event.dataTransfer === null) return
        event.dataTransfer.clearData()
        event.dataTransfer.effectAllowed = 'copy'
        event.dataTransfer.setData(ENTRY_TYPE, JSON.stringify(entry))
        // A drop outside this application keeps a usable absolute mention.
        event.dataTransfer.setData('text/plain', `@${normalizePath(entry.path)}`)
        // An expanded directory row wraps its children, so the default image
        // would be the whole subtree; the row's own body names what is dragged.
        const image = row.firstElementChild
        if (image instanceof Element) event.dataTransfer.setDragImage(image, 8, 8)
      }

      const onDragOver = (event) => {
        const transfer = event.dataTransfer
        if (!carries(transfer)) return
        const card = cardOf(event.target)
        if (card === null || !ports.has(card)) {
          transfer.dropEffect = 'none'
          return
        }
        // Only a prevented dragover makes this capsule a legal drop target.
        event.preventDefault()
        transfer.dropEffect = 'copy'
      }

      const onDrop = (event) => {
        const transfer = event.dataTransfer
        if (!carries(transfer)) return
        const card = cardOf(event.target)
        const port = card === null ? undefined : ports.get(card)
        disarm()
        if (port === undefined) return
        event.preventDefault()
        event.stopPropagation()
        const entry = parseEntry(transfer.getData(ENTRY_TYPE))
        if (entry !== undefined) port.insert(entry)
      }

      const onDragEnd = () => { disarm() }
      const onPointerUp = (event) => {
        disarm()
        const drag = tabDrag
        if (drag === undefined || event.pointerId !== drag.pointerId) return
        tabDrag = undefined
        setHovered(undefined)
        if (!drag.intercepted) return
        event.stopImmediatePropagation()
        const card = cardAt(event.clientX, event.clientY)
        const port = card === null ? undefined : ports.get(card)
        try {
          if (port !== undefined) port.insert(drag.entry)
        } finally {
          if (!drag.dockReleased) abandonDockDrag(event.pointerId)
        }
      }
      const onPointerCancel = (event) => {
        disarm()
        if (tabDrag === undefined || event.pointerId !== tabDrag.pointerId) return
        tabDrag = undefined
        setHovered(undefined)
      }

      doc.addEventListener('pointerdown', onPointerDown, true)
      doc.addEventListener('dragstart', onDragStart, true)
      doc.addEventListener('dragover', onDragOver, true)
      doc.addEventListener('drop', onDrop, true)
      doc.addEventListener('dragend', onDragEnd, true)
      doc.addEventListener('pointermove', onPointerMove, true)
      doc.addEventListener('pointerup', onPointerUp, true)
      doc.addEventListener('pointercancel', onPointerCancel, true)
      return () => {
        doc.removeEventListener('pointerdown', onPointerDown, true)
        doc.removeEventListener('dragstart', onDragStart, true)
        doc.removeEventListener('dragover', onDragOver, true)
        doc.removeEventListener('drop', onDrop, true)
        doc.removeEventListener('dragend', onDragEnd, true)
        doc.removeEventListener('pointermove', onPointerMove, true)
        doc.removeEventListener('pointerup', onPointerUp, true)
        doc.removeEventListener('pointercancel', onPointerCancel, true)
        tabDrag = undefined
        setHovered(undefined)
        style.remove()
        disarm()
      }
    }

    /**
     * Build the insertion face of one mounted composer.
     * @param ctx - the plugin Context, for the Session service and its scope.
     * @param inputActions - that composer's stable public input actions.
     * @param sessionId - the Session the composer edits.
     * @param card - the composer capsule the port belongs to.
     * @param t - copy of this plugin's locale namespace.
     * @returns the port the drop handler calls.
     */
    function createPort(ctx, inputActions, sessionId, card, t) {
      /** @returns the retained Session scope, when this Session still has one. */
      const binding = () => {
        try {
          return ctx.sessions.binding(sessionId)
        } catch (_error) {
          return undefined
        }
      }

      /**
       * The Session's public input facade, the same one a composer control
       * reaches: it owns the editor caret and the composer notice.
       * @returns the facade, or undefined while the Session has no scope.
       */
      const sessionInput = () => {
        const bound = binding()
        if (bound === undefined || bound.ctx === undefined) return undefined
        try {
          return bound.ctx.get('conversation')?.input?.for(bound.ctx)
        } catch (_error) {
          return undefined
        }
      }

      /** @returns the addressed Session's workspace root, when it is known. */
      const cwd = () => {
        try {
          return ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd
        } catch (_error) {
          return undefined
        }
      }

      /**
       * @param text - copy naming why the drop did nothing.
       */
      const notify = (text) => {
        try {
          sessionInput()?.notify('error', text)
        } catch (error) {
          console.error('[workspace-file-drag] the composer refused a notice', error)
        }
      }

      /**
       * @param reference - the chip's owner projections.
       * @returns whether the composer applied the atomic chip.
       */
      const insertChip = (reference) => {
        const bound = binding()
        if (bound === undefined || bound.ctx === undefined) return false
        try {
          const span = inputActions.captureInsertion()
          return bound.ctx.bail(bound.ctx, INSERT_REFERENCE, { reference, span }) === true
        } catch (error) {
          console.error('[workspace-file-drag] the scoped reference insert failed', error)
          return false
        }
      }

      /**
       * The press moved keyboard focus to the dragged row, so the composer
       * takes it back once the drop lands: the editor caret returns to where
       * the draft was left, and Enter or Space reach the composer instead of
       * re-activating the row that was dragged.
       */
      const settle = () => {
        try {
          const input = sessionInput()
          if (input !== undefined) {
            input.focus()
            return
          }
        } catch (error) {
          console.error('[workspace-file-drag] the composer refused focus', error)
        }
        // No facade (a Session scope in flight): the capsule still takes focus
        // away from the dragged row.
        try {
          card.focus({ preventScroll: true })
        } catch (_error) {
          // Nothing else owns focus to give back.
        }
      }

      return {
        /**
         * @param entry - the dragged workspace entry.
         */
        insert(entry) {
          const reference = referenceOf(entry, cwd())
          if (reference === undefined) {
            console.error(`[workspace-file-drag] cannot address "${entry.path}" as an @ reference`)
            notify(t('error.unsupportedPath'))
            return
          }
          const chip = {
            source: 'reference',
            ref: reference.mention,
            label: reference.label,
            appearance: reference.appearance,
            clipboardText: reference.mention,
          }
          // The pick path first: the scoped event is what an `@` menu pick
          // dispatches, so the draft gains the same atomic chip.
          if (insertChip(chip)) {
            settle()
            return
          }
          // A composer without that pipeline still takes the mention as text,
          // which the draft's own reference scan renders and sends identically.
          let inserted = false
          try {
            inserted = inputActions.insertText(`${reference.mention} `, inputActions.captureInsertion())
          } catch (error) {
            console.error('[workspace-file-drag] the composer refused the reference', error)
          }
          if (inserted) {
            settle()
            return
          }
          notify(t('error.dropBlocked'))
        },
      }
    }

    /**
     * The mounted entry of one composer: it registers that composer as a drop
     * target and draws only a hidden marker, used to find its own capsule.
     * @param ctx - the plugin Context.
     * @param ports - live composers, keyed by their capsule element.
     * @param t - copy of this plugin's locale namespace.
     * @returns the slot Component.
     */
    function makePortComponent(ctx, ports, t) {
      /** Selects nothing while a build supplies no Session selector. */
      function noSession() {
        return undefined
      }
      return function WorkspaceFileDropPort(props) {
        const nodeRef = React.useRef(null)
        const { inputActions } = props
        const selectSession = typeof props.useSession === 'function' ? props.useSession : noSession
        const sessionId = selectSession(session => session?.sessionId)
        React.useEffect(() => {
          const node = nodeRef.current
          if (node === null || inputActions === undefined || sessionId === undefined) return undefined
          const card = node.closest(CARD_SELECTOR)
          if (card === null) return undefined
          const port = createPort(ctx, inputActions, sessionId, card, t)
          ports.set(card, port)
          return () => {
            if (ports.get(card) === port) ports.delete(card)
          }
        }, [inputActions, sessionId])
        return React.createElement('span', { ref: nodeRef, hidden: true, 'data-workspace-file-drop-port': '' })
      }
    }

    return {
      inject: ['slots', 'sessions', 'locale', 'conversation', 'sidebarRight'],
      apply(ctx) {
        ctx.effect(() => {
          const offs = Object.entries(DICTS)
            .map(([locale, dict]) => ctx.locale.register(NS, locale, dict))
          return () => {
            for (const off of offs) off()
          }
        }, 'workspace-file-drag: dictionaries')
        const t = ctx.locale.bind(NS)
        const ports = new Map()
        ctx.effect(() => installDragEngine(ports, ctx), 'workspace-file-drag: drag engine')
        // The overlay seat renders inside the composer capsule whenever a
        // Session is addressed, which is exactly when a reference can land.
        ctx.slots.inject('conversation.input.overlay', () => ctx.slots.register({
          name: 'conversation.input.overlay',
          id: 'workspace-file-drop-port',
          order: 95,
        }, makePortComponent(ctx, ports, t)))
      },
    }
  },
})
