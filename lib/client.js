/**
 * dsh-opencode-usage — browser half. Renders a full-width color-coded usage bar
 * pinned above the sidebar footer. No text on the bar itself; a large hover
 * area opens a panel where the user picks which period to show (rolling /
 * weekly / monthly) plus the reset time. The choice persists in localStorage.
 */
window.__ModuleLoader__.load({
  id: 'dsh-opencode-usage',
  factory: function (require) {
    var module = { exports: {} }
    var exports = module.exports
    var React = require('react')

    var STYLE_ID = 'dsh-opencode-usage-css'
    var CSS = [
      '.ou-pin { z-index: 898; box-sizing: border-box; display: flex; flex-direction: column; gap: 2px; cursor: default; }',
      '.ou-track { width: 100%; height: 8px; background: #081018; border: 1px solid #1a4d4d; border-radius: 0; overflow: hidden; display: block; box-sizing: border-box; }',
      '.ou-fill { height: 100%; transition: width 0.4s ease, background 0.4s ease; display: block; }',
      /* hover panel — dropdown-menu style */
      '.ou-pop { position: fixed; z-index: 900; box-sizing: border-box; padding: 6px; background: rgba(11, 26, 36, 0.98); border: 1px solid #00a8a8; box-shadow: 0 0 12px rgba(0, 255, 204, 0.25); display: flex; flex-direction: column; gap: 2px; }',
      '.ou-pop-title { color: #00ffcc; font-size: 11px; line-height: 16px; padding: 4px 8px; text-shadow: 0 0 4px rgba(0, 255, 204, 0.4); }',
      /* one menu row per period: bold name + muted description */
      '.ou-menu-item { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 7px 10px; cursor: pointer; }',
      '.ou-menu-item:hover { background: rgba(0, 255, 204, 0.08); }',
      '.ou-menu-name { font-size: 12px; font-weight: 600; color: #eafffa; line-height: 16px; }',
      '.ou-menu-desc { font-size: 11px; color: #7fb8b8; line-height: 16px; white-space: nowrap; }',
      /* selected row: deep teal background + cyan name */
      '.ou-menu-item.on { background: #12333d; }',
      '.ou-menu-item.on .ou-menu-name { color: #00ffcc; text-shadow: 0 0 5px rgba(0, 255, 204, 0.45); }',
      '.ou-menu-item.on .ou-menu-desc { color: #8fd8d8; }',
    ].join('\n')

    var inject = ['slots', 'timer']

    var PERIODS = [
      { key: 'rolling', label: '滚动' },
      { key: 'weekly', label: '周' },
      { key: 'monthly', label: '月' },
    ]

    /** Find the sidebar column itself (the left rail), for width alignment. */
    function findSidebar() {
      var candidates = document.querySelectorAll('[class*="sidebar"]')
      for (var i = 0; i < candidates.length; i++) {
        var el = candidates[i]
        var r = el.getBoundingClientRect()
        if (r && r.width > 40 && r.width < 320 && r.height > 200) return el
      }
      return null
    }

    /** Find the top-most footer element (「赛博」 version badge). */
    function findTopFooter() {
      var walker = document.createTreeWalker(document.body, 4 /* NodeFilter.SHOW_TEXT */, null)
      var node
      while ((node = walker.nextNode()) !== null) {
        var v = node.nodeValue
        if (v === null) continue
        if (v.indexOf('赛博') !== -1 || /v\d+\.\d+/.test(v)) {
          var el = node.parentElement
          var guard = 0
          while (el && guard < 6) {
            var tag = (el.tagName || '').toLowerCase()
            if (tag === 'button' || tag === 'a' || (el.className && /entry|action|cell|item|badge|brand/i.test(String(el.className)))) break
            el = el.parentElement
            guard++
          }
          if (el) return el
        }
      }
      return null
    }

    /** Format an ISO timestamp as local "M/D HH:mm". */
    function fmt(iso) {
      if (!iso) return ''
      var d = new Date(iso)
      if (isNaN(d.getTime())) return ''
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' +
        String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
    }

    /** Usage-based fill color: ≤30 green, ≤70 blue, >70 red. */
    function fillColor(pct) {
      if (pct <= 30) return '#00ff66'
      if (pct <= 70) return '#00a8ff'
      return '#ff3366'
    }

    /** Persisted selected period. */
    function loadSel() {
      try { return localStorage.getItem('ou-period') || 'weekly' } catch (e) { return 'weekly' }
    }
    function saveSel(k) {
      try { localStorage.setItem('ou-period', k) } catch (e) { /* noop */ }
    }

    function UsageBar() {
      var dataRef = React.useRef(null)
      var errRef = React.useRef('')
      var [pos, setPos] = React.useState(null)
      var [open, setOpen] = React.useState(false)
      var [sel, setSel] = React.useState(loadSel)
      var [tick, setTick] = React.useState(0)

      React.useEffect(function () {
        var alive = true
        function refresh() {
          fetch('/api/opencode-usage', { headers: { Accept: 'application/json' } })
            .then(function (r) { return r.json() })
            .then(function (j) {
              if (!alive) return
              dataRef.current = j
              errRef.current = ''
              setTick(function (n) { return n + 1 })
            })
            .catch(function (e) {
              if (!alive) return
              dataRef.current = null
              errRef.current = String((e && e.message) || e)
              setTick(function (n) { return n + 1 })
            })
        }
        function measure() {
          if (!alive) return
          var sb = findSidebar()
          if (!sb) return
          var r = sb.getBoundingClientRect()
          if (!r || r.width <= 0) return
          var anchorEl = findTopFooter()
          var top = r.top
          if (anchorEl) {
            var ar = anchorEl.getBoundingClientRect()
            if (ar && ar.top > 0) top = ar.top - 34
          }
          setPos({ left: r.left, top: top, width: r.width })
        }
        refresh()
        measure()
        var iv = setInterval(refresh, 60000)
        var mo = null
        try {
          mo = new MutationObserver(function () { measure() })
          mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] })
        } catch (e) { mo = null }
        var rp = setInterval(measure, 3000)
        return function () { alive = false; clearInterval(iv); clearInterval(rp); if (mo) mo.disconnect() }
      }, [])

      var data = dataRef.current
      var raw = data && typeof data[sel] === 'number' ? data[sel] : 0
      if (typeof raw !== 'number' || isNaN(raw)) raw = 0
      var cap = Math.max(0, Math.min(100, raw))
      var barColor = fillColor(cap)
      var resetIso = data ? data[sel + 'Reset'] : undefined

      if (!pos) return null

      var rowStyle = {
        position: 'fixed',
        left: pos.left,
        top: (pos.top + 4),
        width: pos.width,
        zIndex: 898,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: 2,
        /* generous click hit area: tall padding around the thin bar */
        padding: '16px 10px 16px',
        cursor: 'pointer',
      }

      var panel = null
      if (open) {
        var popLeft = pos.left
        var popTop = pos.top - 6
        var opts = PERIODS.map(function (p) {
          var on = p.key === sel
          var pct = data && typeof data[p.key] === 'number' ? data[p.key] : 0
          var reset = fmt(data ? data[p.key + 'Reset'] : undefined)
          return React.createElement(
            'div',
            {
              key: p.key,
              className: 'ou-menu-item' + (on ? ' on' : ''),
              onClick: function (ev) {
                if (ev && ev.stopPropagation) ev.stopPropagation()
                saveSel(p.key); setSel(p.key)
                setOpen(false)
              },
            },
            React.createElement('span', { className: 'ou-menu-name' }, p.label),
            React.createElement('span', { className: 'ou-menu-desc' }, pct + '% · 重置 ' + reset)
          )
        })
        panel = React.createElement(
          'div',
          {
            className: 'ou-pop',
            /* same width as the bar; anchored so its bottom edge sits just
               above the bar's top edge */
            style: { left: popLeft, width: pos.width, top: popTop, transform: 'translateY(-100%)' },
            onClick: function (ev) { if (ev && ev.stopPropagation) ev.stopPropagation() },
          },
          React.createElement('div', { className: 'ou-pop-title' }, 'opencode 用量'),
          opts
        )
      }

      return React.createElement(
        React.Fragment,
        null,
        React.createElement(
          'div',
          {
            className: 'ou-pin',
            style: rowStyle,
            onClick: function () { setOpen(!open) },
          },
          React.createElement(
            'div',
            { className: 'ou-track' },
            React.createElement('div', { className: 'ou-fill', style: { width: cap + '%', background: barColor, boxShadow: '0 0 6px ' + barColor + '99' } })
          )
        ),
        panel
      )
    }

    function apply(ctx) {
      var slots = ctx.get('slots')
      if (!slots) return
      var styleEl = null
      try {
        styleEl = document.createElement('style')
        styleEl.id = STYLE_ID
        styleEl.textContent = CSS
        document.head.appendChild(styleEl)
      } catch (e) { /* never take the GUI down */ }

      var disposers = []
      try {
        disposers.push(slots.inject('sidebar.footer.action', function () {
          return slots.register(
            { name: 'sidebar.footer.action', id: 'dsh-opencode-usage', order: 10.5, label: 'opencode 用量' },
            function () { return null }
          )
        }))
        disposers.push(slots.inject('shell.overlay', function () {
          return slots.register(
            { name: 'shell.overlay', id: 'dsh-opencode-usage-pin', order: 49 },
            function () { return React.createElement(UsageBar) }
          )
        }))
      } catch (e) { /* never take the GUI down */ }

      ctx.effect(function () {
        return function () {
          for (var i = 0; i < disposers.length; i++) disposers[i]()
          if (styleEl !== null && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl)
        }
      }, 'dsh-opencode-usage: ui mounts')
    }

    exports.inject = inject
    exports.apply = apply
    return module.exports
  },
})
