/**
 * Account balance badge.
 *
 * Reads the signed-in DeepSeek account balance through the built-in
 * `account/getBalance` Remote and shows it in the composer dock, in the
 * ambient row below the message composer. This bundle's Host half has nothing
 * to do, and the plugin performs no account writes.
 */
window.__ModuleLoader__.load({
  id: '@local/account-balance-badge',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const NS = 'balance-badge'
    /** Refresh cadence while the page stays open. */
    const REFRESH_MS = 60000
    /** Quick retry after a failed read, so a transient error does not wait a full cycle. */
    const RETRY_MS = 15000
    const SYMBOLS = { CNY: '¥', USD: '$' }

    const DICTS = {
      en: {
        balance: 'Balance',
        bonus: 'Granted balance',
        title: 'DeepSeek account balance',
        failed: 'Balance unavailable right now',
        stale: 'possibly out of date',
        loading: '…',
        unavailable: '—',
      },
      zh: {
        balance: '余额',
        bonus: '赠金余额',
        title: 'DeepSeek 账户余额',
        failed: '余额暂时无法获取',
        stale: '可能已过期',
        loading: '…',
        unavailable: '—',
      },
      ja: {
        balance: '残高',
        bonus: '付与残高',
        title: 'DeepSeek アカウント残高',
        failed: '残高を取得できません',
        stale: '古い可能性があります',
        loading: '…',
        unavailable: '—',
      },
      es: {
        balance: 'Saldo',
        bonus: 'Saldo concedido',
        title: 'Saldo de la cuenta de DeepSeek',
        failed: 'Saldo no disponible ahora',
        stale: 'posiblemente desactualizado',
        loading: '…',
        unavailable: '—',
      },
      fr: {
        balance: 'Solde',
        bonus: 'Solde accordé',
        title: 'Solde du compte DeepSeek',
        failed: 'Solde indisponible pour le moment',
        stale: 'peut-être obsolète',
        loading: '…',
        unavailable: '—',
      },
      de: {
        balance: 'Guthaben',
        bonus: 'Gewährte Balance',
        title: 'DeepSeek-Kontoguthaben',
        failed: 'Guthaben derzeit nicht verfügbar',
        stale: 'möglicherweise veraltet',
        loading: '…',
        unavailable: '—',
      },
      ru: {
        balance: 'Баланс',
        bonus: 'Предоставленный баланс',
        title: 'Баланс аккаунта DeepSeek',
        failed: 'Баланс сейчас недоступен',
        stale: 'возможно, устарело',
        loading: '…',
        unavailable: '—',
      },
      pt: {
        balance: 'Saldo',
        bonus: 'Saldo concedido',
        title: 'Saldo da conta DeepSeek',
        failed: 'Saldo indisponível no momento',
        stale: 'possivelmente desatualizado',
        loading: '…',
        unavailable: '—',
      },
    }

    /**
     * Split a plain decimal amount into its exact digits, without touching
     * floating point. The API sends `balance` as a decimal string, and a float
     * round trip can lose a cent.
     * @returns the parsed digits, or null for exponent or malformed forms.
     */
    function parseAmount(amount) {
      const text = String(amount).trim()
      const match = /^([+-]?)(\d*)(?:\.(\d*))?$/.exec(text)
      if (match === null) return null
      const integer = match[2]
      const fraction = match[3] === undefined ? '' : match[3]
      if (integer === '' && fraction === '') return null
      return { negative: match[1] === '-', integer: integer === '' ? '0' : integer, fraction }
    }

    /** Insert thousands separators into one run of digits. */
    function groupDigits(digits) {
      return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
    }

    /**
     * Format one already-validated decimal string the way Platform Web renders
     * account balances: two decimals, digit grouping, positive amounts
     * truncated to cents, positive sub-cent amounts shown as `<0.01`, and
     * negative amounts rounded with a minimum displayed magnitude of 0.01.
     */
    function formatDecimal(text, symbol) {
      const parsed = parseAmount(text)
      if (parsed === null) return `${symbol}${text}`
      const integer = parsed.integer.replace(/^0+(?=\d)/, '')
      const cents = `${parsed.fraction}00`.slice(0, 2)
      const rest = parsed.fraction.slice(2)
      if (/^0*$/.test(integer + parsed.fraction)) return `${symbol}0.00`
      if (!parsed.negative) {
        if (/^0*$/.test(integer) && cents === '00') return `<${symbol}0.01`
        return `${symbol}${groupDigits(integer)}.${cents}`
      }
      if (/^0*$/.test(integer) && cents === '00') return `-${symbol}0.01`
      let rounded = BigInt(integer + cents)
      if (rest !== '' && rest.charCodeAt(0) >= 53) rounded += 1n
      const digits = rounded.toString().padStart(3, '0')
      return `-${symbol}${groupDigits(digits.slice(0, -2))}.${digits.slice(-2)}`
    }

    /** Format one wallet amount, keeping the exact decimal grammar when possible. */
    function formatAmount(amount, currency) {
      const symbol = SYMBOLS[currency] || ''
      const text = String(amount).trim()
      if (parseAmount(text) !== null) return formatDecimal(text, symbol)
      // Decimal exponents are legal in the payload but never occur in practice.
      const value = Number(text)
      if (!Number.isFinite(value)) return `${symbol}${text}`
      return formatDecimal(value.toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 20 }), symbol)
    }

    /** Whether a wallet balance is a positive amount. */
    function isPositiveAmount(amount) {
      const text = String(amount).trim()
      const parsed = parseAmount(text)
      if (parsed === null) return Number(text) > 0
      if (parsed.negative) return false
      return !/^0*$/.test(parsed.integer + parsed.fraction)
    }

    const STYLE_PILL = {
      display: 'inline-flex',
      alignItems: 'center',
      gap: '6px',
      boxSizing: 'border-box',
      // Matches the other composer-dock readings: a transparent ambient pill,
      // not a raised chip, so the dock row keeps one visual language.
      padding: '1px 8px',
      border: 'none',
      borderRadius: 'var(--dsw-radius-sm)',
      background: 'transparent',
      color: 'var(--dsw-alias-label-tertiary)',
      fontSize: 'calc(var(--dsh-content-font-size-secondary, 13px) - 1px)',
      fontWeight: 400,
      lineHeight: 'calc(20px + var(--dsh-content-font-delta-secondary, 0px))',
      whiteSpace: 'nowrap',
      fontVariantNumeric: 'tabular-nums',
    }
    const STYLE_LABEL = { color: 'var(--dsw-alias-label-tertiary)' }
    const STYLE_AMOUNT = {
      color: 'var(--dsw-alias-label-tertiary)',
      fontWeight: 400,
      fontVariantNumeric: 'tabular-nums',
    }
    const STYLE_AMOUNT_MUTED = { ...STYLE_AMOUNT }
    const STYLE_STALE_DOT = {
      width: '6px',
      height: '6px',
      flex: 'none',
      borderRadius: '999px',
      background: 'var(--dsw-alias-state-warn-primary)',
    }

    /** Small wallet glyph rendered with the pill's inherited color. */
    function WalletGlyph() {
      return h('svg', {
        width: 14,
        height: 14,
        viewBox: '0 0 14 14',
        fill: 'none',
        'aria-hidden': 'true',
        focusable: 'false',
        style: { display: 'block', flex: 'none' },
      },
        h('rect', {
          x: 1.1, y: 3.1, width: 11.8, height: 8, rx: 2,
          stroke: 'currentColor', strokeWidth: 1.2,
        }),
        h('path', {
          d: 'M3.4 3.1V2.5c0-.5.4-.9.9-.9h5.4',
          stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round',
        }),
        h('rect', { x: 8.4, y: 5.7, width: 4.5, height: 2.9, rx: 1.2, fill: 'currentColor' }),
      )
    }

    return {
      inject: ['slots', 'locale', 'remote', 'remote.account', 'remoteAccess'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, DICTS), 'balance-badge: dictionaries')
        const boundT = ctx.locale.bind(NS)

        let current = { kind: 'loading' }
        let lastGood
        const listeners = new Set()
        const publish = (next) => {
          current = next
          for (const listener of listeners) listener()
        }
        const store = {
          subscribe(listener) {
            listeners.add(listener)
            return () => { listeners.delete(listener) }
          },
          getSnapshot() {
            return current
          },
        }

        /** The account UI service owns the signed-in state and the client identity. */
        const accountUi = () => ctx.get('accountUi')

        /** Whether the account snapshot already proves this client is signed out. */
        const signedOut = () => {
          const ui = accountUi()
          if (ui === undefined) return false
          const view = ui.getSnapshot().view
          return view !== undefined && view.status !== 'credential-stored'
        }

        /** Client identity the Host forwards to the Platform balance query. */
        const client = () => {
          const locale = ctx.locale.getSnapshot().active
          const ui = accountUi()
          if (ui !== undefined) return ui.clientMetadata(locale)
          return { version: '1.0.0', locale, timezoneOffsetSeconds: -new Date().getTimezoneOffset() * 60 }
        }

        let retryTimer
        const clearRetry = () => {
          if (retryTimer === undefined) return
          window.clearTimeout(retryTimer)
          retryTimer = undefined
        }
        const scheduleRetry = () => {
          if (retryTimer !== undefined) return
          retryTimer = window.setTimeout(() => {
            retryTimer = undefined
            void read()
          }, RETRY_MS)
        }

        let pending
        const read = () => {
          if (pending !== undefined) return pending
          if (signedOut()) {
            clearRetry()
            publish({ kind: 'signed-out' })
            return Promise.resolve()
          }
          const request = (async () => {
            try {
              const result = await ctx.remote.account.getBalance(client())
              if (!result.ok) {
                fail()
                return
              }
              const balance = result.value
              if (balance === null) {
                clearRetry()
                publish({ kind: 'signed-out' })
                return
              }
              if (balance.status !== 'ready') {
                fail()
                return
              }
              clearRetry()
              const wallets = balance.value || []
              const bonus = (balance.bonusWallets || []).filter((wallet) => isPositiveAmount(wallet.balance))
              lastGood = { wallets, bonus }
              publish({ kind: 'ready', wallets, bonus })
            } catch (_error) {
              fail()
            }
          })()
          pending = request
          void request.finally(() => { if (pending === request) pending = undefined })
          return request
        }

        /** Keep the last amount on a transient failure; a short retry follows. */
        const fail = () => {
          publish(lastGood === undefined
            ? { kind: 'failed' }
            : { kind: 'stale', wallets: lastGood.wallets, bonus: lastGood.bonus })
          scheduleRetry()
        }

        /** The header pill; a signed-out account renders nothing. */
        function BalanceBadge(props) {
          const state = React.useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot)
          const translate = typeof props.t === 'function' ? props.t : boundT
          const label = translate('balance')
          if (state.kind === 'signed-out') return null
          const loading = state.kind === 'loading'
          const failed = state.kind === 'failed'
          const stale = state.kind === 'stale'
          const wallets = state.wallets || []
          const bonus = state.bonus || []
          const amount = loading ? translate('loading')
            : failed || wallets.length === 0 ? translate('unavailable')
              : wallets.map((wallet) => formatAmount(wallet.balance, wallet.currency)).join(' · ')
          const bonusText = bonus.map((wallet) => formatAmount(wallet.balance, wallet.currency)).join(' · ')
          const accessible = [label, amount]
          if (failed) accessible.push(`(${translate('failed')})`)
          if (stale) accessible.push(`(${translate('stale')})`)
          if (bonusText !== '') accessible.push(`${translate('bonus')} ${bonusText}`)
          const title = [translate('title')]
          if (bonusText !== '') title.push(`${translate('bonus')} ${bonusText}`)
          if (failed) title.push(translate('failed'))
          if (stale) title.push(translate('stale'))
          return h('span', {
            style: STYLE_PILL,
            title: title.join(' · '),
            role: 'status',
            'aria-live': 'polite',
            'aria-busy': loading ? 'true' : 'false',
            'aria-label': accessible.join(' '),
          },
            h(WalletGlyph, null),
            h('span', { style: STYLE_LABEL }, label),
            h('span', { style: loading || failed ? STYLE_AMOUNT_MUTED : STYLE_AMOUNT }, amount),
            stale ? h('span', { style: STYLE_STALE_DOT, 'aria-hidden': 'true' }) : null,
          )
        }

        // Account state is only readable while this peer may read it; the badge
        // follows that same grant the shipped account UI uses.
        ctx.effect(() => ctx.remoteAccess.whenAccess('account/watch', () => {
          const disposers = []
          // Ambient row below the message composer, beside the context meter.
          disposers.push(ctx.slots.inject('conversation.composer.dock', () => ctx.slots.register({
            name: 'conversation.composer.dock',
            id: 'balance-badge',
            order: 10,
            locale: NS,
          }, BalanceBadge)))
          void read()
          const timer = window.setInterval(() => { void read() }, REFRESH_MS)
          disposers.push(() => window.clearInterval(timer))
          const onFocus = () => { void read() }
          window.addEventListener('focus', onFocus)
          disposers.push(() => window.removeEventListener('focus', onFocus))
          disposers.push(ctx.on('account-ui/change', () => { void read() }))
          disposers.push(ctx.on('account-ui/refresh', () => read()))
          disposers.push(ctx.on('connection/reset', () => { void read() }))
          disposers.push(clearRetry)
          return disposers
        }), 'balance-badge: account balance surface')
      },
    }
  },
})
