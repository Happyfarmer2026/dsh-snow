/**
 * Client half: a lightweight full-window snowfall layer.
 *
 * 全流程：
 *   01 DSH 启动 → 载入本 bundle（package.json dsh.client 指向本文件）
 *   02 __ModuleLoader__.load 注册模块 @local/dsh-snowfall
 *   03 apply() 往 shell.overlay 槽注册 <Snowfall/>
 *   04 Snowfall 挂一个 canvas，60 个粒子、30fps 封顶、切后台暂停  ← 本文件是 03/04
 *   跑法：无需单独运行；页面刷新后由 DSH 前端加载。
 *
 * 只做背景装饰：pointer-events 全部 none，不挡点击、不挡选中文字。
 */

window.__ModuleLoader__.load({
  id: '@local/dsh-snowfall',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    /** 粒子数量：34 颗带枝杈的雪晶，比圆点显眼但不会糊屏。 */
    const COUNT = 34
    /** 帧率上限：30fps，避免一直 60fps 空转。 */
    const FPS = 30

    /** 解析 rgb()/rgba() 颜色；解析不了返回 null。 */
    function parseColor(value) {
      const m = /rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/.exec(value || '')
      if (m === null) return null
      return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])]
    }

    /** 雪檐的随机小鼓包，宽度变化时重排。 */
    function makePileMounds(w) {
      const out = []
      const count = Math.max(3, Math.round(w / 90))
      for (let i = 0; i < count; i++) {
        out.push({ x: Math.random() * w, r: 16 + Math.random() * 34, h: 0.6 + Math.random() * 2 })
      }
      return out
    }

    /** 卡片上沿和左右上角的冰晶/霜纹，卡片尺寸变化时重排。 */
    function makeFrost(w, h) {
      const specks = []
      const strokes = []
      const top = Math.min(11, h * 0.14)
      const side = Math.min(12, w * 0.08)
      const sideH = Math.min(72, h * 0.7)
      const place = (i) => {
        const edge = i % 3
        if (edge === 0) return { x: Math.random() * w, y: Math.random() * top }
        if (edge === 1) return { x: Math.random() * side, y: Math.random() * sideH }
        return { x: w - Math.random() * side, y: Math.random() * sideH }
      }
      for (let i = 0; i < 84; i++) {
        const p = place(i)
        const big = i % 11 === 0
        specks.push({
          x: p.x,
          y: p.y,
          r: big ? 2 + Math.random() * 1.6 : 0.4 + Math.random() * 1.2,
          a: (big ? 0.34 : 0.1 + Math.random() * 0.22).toFixed(2),
        })
      }
      for (let i = 0; i < 30; i++) {
        const p = place(i)
        const ang = Math.random() * Math.PI
        const len = 1.5 + Math.random() * 4
        strokes.push({ x: p.x, y: p.y, dx: Math.cos(ang) * len, dy: Math.sin(ang) * len })
      }
      return { specks, strokes }
    }

    /** 图层开关的本地存储键。 */
    const FLAGS_KEY = 'dsh-snowfall:flags'

    /** 读图层设置：粒子层 snow/leaf/off + 装饰开关；旧版布尔 snow 自动迁移。 */
    function readSnowFlags() {
      try {
        const raw = localStorage.getItem(FLAGS_KEY)
        if (raw !== null) {
          const parsed = JSON.parse(raw)
          const particle = parsed.particle === 'leaf' || parsed.particle === 'off'
            ? parsed.particle
            : parsed.snow === false ? 'off' : 'snow'
          return { particle, decor: parsed.decor !== false }
        }
      } catch {
        /* ignore */
      }
      return { particle: 'snow', decor: true }
    }

    /** 写图层开关。 */
    function saveSnowFlags(flags) {
      try {
        localStorage.setItem(FLAGS_KEY, JSON.stringify(flags))
      } catch {
        /* ignore */
      }
    }

    /** 粒子三选的图标：六臂雪花 / 叶片 / 关闭。 */
    function iconSnow() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M8 1.4v13.2M2.3 4.7l11.4 6.6M2.3 11.3l11.4-6.6', stroke: 'currentColor', strokeWidth: 1.3, strokeLinecap: 'round' }))
    }

    function iconLeaf() {
      return h('svg', { width: 16, height: 16, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M13.3 2.7C8.4 2.4 4 4.2 2.7 7.5c-1.1 2.8.6 5.4 3.2 5.7 3.5.4 6.3-2.6 7.4-10.5Z', stroke: 'currentColor', strokeWidth: 1.3, strokeLinejoin: 'round' }),
        h('path', { d: 'M4 12.4c1.7-2.8 4-4.9 6.9-6.4', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    function iconOff() {
      return h('svg', { width: 14, height: 14, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 8, cy: 8, r: 5.2, stroke: 'currentColor', strokeWidth: 1.2 }),
        h('path', { d: 'M4.6 4.6l6.8 6.8', stroke: 'currentColor', strokeWidth: 1.2, strokeLinecap: 'round' }))
    }

    /**
     * 跟随 DSH 主题：直接量实际底色亮度，而不是猜 class 名。
     * 深色底 → 白雪；浅色底 → 浅灰蓝，避免黑点。
     */
    function detectLight() {
      const root = document.documentElement
      try {
        const probe = document.createElement('div')
        probe.setAttribute('aria-hidden', 'true')
        probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding:0;border:0;visibility:hidden;background-color:var(--dsw-alias-bg-base,#0b0d12)'
        root.appendChild(probe)
        const rgb = parseColor(getComputedStyle(probe).backgroundColor)
        root.removeChild(probe)
        if (rgb !== null && rgb[3] > 0.2) {
          return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) > 140
        }
      } catch {
        /* 探测失败就退回 class / 系统偏好 */
      }
      if (root.classList.contains('dsh-cw-dark')) return false
      if (root.classList.contains('dsh-cw-light')) return true
      const mq = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)')
      return !(mq && mq.matches)
    }

    /**
     * 全窗口飘雪画布。
     * @returns {object} React 节点。
     */
    function Snowfall() {
      const ref = React.useRef(null)
      const [flags, setFlags] = React.useState(readSnowFlags)
      const [panelOpen, setPanelOpen] = React.useState(false)
      const flagsRef = React.useRef(flags)
      flagsRef.current = flags

      React.useEffect(() => {
        const canvas = ref.current
        if (canvas === null) return undefined
        const ctx = canvas.getContext('2d')
        if (ctx === null) return undefined

        let raf = 0
        let last = 0
        let w = 0
        let h = 0
        let dpr = 1
        let light = detectLight()
        let pileWidth = 0
        let pileMounds = []
        let frostW = 0
        let frostH = 0
        let frostR = 16
        let frostSpecks = []
        let frostStrokes = []
        const parts = { snow: [], leaf: [] }

        const themeObserver = new MutationObserver(() => {
          light = detectLight()
        })
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['class'],
        })

        const resize = () => {
          dpr = Math.min(window.devicePixelRatio || 1, 2)
          w = canvas.clientWidth
          h = canvas.clientHeight
          canvas.width = Math.max(1, Math.round(w * dpr))
          canvas.height = Math.max(1, Math.round(h * dpr))
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        }

        const seed = () => {
          parts.snow.length = 0
          for (let i = 0; i < COUNT; i++) {
            parts.snow.push({
              x: Math.random() * w,
              y: Math.random() * h,
              R: 2.4 + Math.random() * 2.6,
              vy: 6 + Math.random() * 14,
              vx: -2 + Math.random() * 4,
              a: 0.20 + Math.random() * 0.18,
              rot: Math.random() * Math.PI,
              spin: (Math.random() - 0.5) * 0.25,
              ph: Math.random() * Math.PI * 2,
            })
          }
          parts.leaf.length = 0
          const leafColors = ['208,138,62', '180,90,42', '138,122,58', '212,162,74']
          for (let i = 0; i < 22; i++) {
            parts.leaf.push({
              x: Math.random() * w,
              y: Math.random() * h,
              R: 3 + Math.random() * 2.5,
              vy: 5 + Math.random() * 8,
              vx: -2 + Math.random() * 4,
              a: 0.30 + Math.random() * 0.28,
              rot: Math.random() * Math.PI * 2,
              spin: (Math.random() - 0.5) * 1.6,
              ph: Math.random() * Math.PI * 2,
              color: leafColors[i % 4],
            })
          }
        }

        /**
         * 卡片上沿和左右上角的冰霜：亮边 + 白雾 + 细碎冰晶。
         */
        const drawFrost = () => {
          const card = document.querySelector('[data-composer-card]')
          if (card === null) return
          const rect = card.getBoundingClientRect()
          if (rect.width < 8 || rect.height < 8) return
          const view = canvas.getBoundingClientRect()
          const x0 = rect.left - view.left
          const y0 = rect.top - view.top
          const cw = rect.width
          const ch = rect.height
          if (y0 > h + 20 || y0 + ch < -20) return
          if (frostW !== cw || frostH !== ch) {
            frostW = cw
            frostH = ch
            frostR = Math.min(parseFloat(getComputedStyle(card).borderTopLeftRadius) || 16, cw / 2 - 1)
            const made = makeFrost(cw, ch)
            frostSpecks = made.specks
            frostStrokes = made.strokes
          }
          const r = frostR
          const ice = light ? 'rgba(140,170,205,' : 'rgba(205,230,255,'
          ctx.save()
          if (typeof ctx.roundRect === 'function') {
            ctx.beginPath()
            ctx.roundRect(x0, y0, cw, ch, r)
            ctx.clip()
          }
          const fog = ctx.createLinearGradient(0, y0, 0, y0 + 11)
          fog.addColorStop(0, ice + '0.15)')
          fog.addColorStop(1, ice + '0)')
          ctx.fillStyle = fog
          ctx.fillRect(x0, y0, cw, 11)
          const sideLen = Math.min(96, ch)
          const fogL = ctx.createLinearGradient(x0, 0, x0 + 12, 0)
          fogL.addColorStop(0, ice + '0.13)')
          fogL.addColorStop(1, ice + '0)')
          ctx.fillStyle = fogL
          ctx.fillRect(x0, y0, 12, sideLen)
          const fogR = ctx.createLinearGradient(x0 + cw, 0, x0 + cw - 12, 0)
          fogR.addColorStop(0, ice + '0.13)')
          fogR.addColorStop(1, ice + '0)')
          ctx.fillStyle = fogR
          ctx.fillRect(x0 + cw - 12, y0, 12, sideLen)
          for (const s of frostSpecks) {
            ctx.fillStyle = ice + s.a + ')'
            ctx.beginPath()
            ctx.arc(x0 + s.x, y0 + s.y, s.r, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.strokeStyle = ice + '0.35)'
          ctx.lineWidth = 0.8
          for (const st of frostStrokes) {
            ctx.beginPath()
            ctx.moveTo(x0 + st.x, y0 + st.y)
            ctx.lineTo(x0 + st.x + st.dx, y0 + st.y + st.dy)
            ctx.stroke()
          }
          ctx.restore()
          ctx.save()
          ctx.strokeStyle = light ? 'rgba(120,150,190,0.5)' : 'rgba(205,230,255,0.6)'
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(x0, y0 + r + 34)
          ctx.lineTo(x0, y0 + r)
          if (r > 0.5) ctx.arc(x0 + r, y0 + r, r, Math.PI, Math.PI * 1.5)
          else ctx.lineTo(x0, y0)
          ctx.lineTo(x0 + cw - r, y0)
          if (r > 0.5) ctx.arc(x0 + cw - r, y0 + r, r, Math.PI * 1.5, Math.PI * 2)
          else ctx.lineTo(x0 + cw, y0)
          ctx.lineTo(x0 + cw, y0 + r + 34)
          ctx.stroke()
          ctx.restore()
        }

        /**
         * 聊天卡片上沿的积雪：按卡片的真实位置画，卡片移动/缩放自动跟随。
         */
        const drawPile = () => {
          const card = document.querySelector('[data-composer-card]')
          if (card === null) return
          const cardRect = card.getBoundingClientRect()
          if (cardRect.width < 8 || cardRect.height < 8) return
          const view = canvas.getBoundingClientRect()
          const x0 = cardRect.left - view.left
          const base = cardRect.top - view.top
          if (base < -48 || base > h + 48) return
          const span = cardRect.width
          // 两端内缩，不压在圆角上：从卡片直边内侧开始，再逐渐长高
          const inset = Math.min(24, span * 0.06)
          const spanP = span - inset * 2
          if (spanP < 60) return
          const xl = x0 + inset
          if (span !== pileWidth) {
            pileWidth = span
            pileMounds = makePileMounds(spanP)
          }
          const te = Math.min(160, Math.max(20, spanP * 0.34))
          const taper = (x) => Math.min(1, x / te) * Math.min(1, (spanP - x) / te)
          const ridge = (x) => {
            let t = 3.4 + 1.5 * Math.sin(x * 0.043 + 0.9) + 0.9 * Math.sin(x * 0.016 + 2.4) + 0.5 * Math.sin(x * 0.12 + 4.3)
            for (const m of pileMounds) {
              const d = Math.abs(x - m.x)
              if (d < m.r) t += m.h * Math.cos((d / m.r) * Math.PI * 0.5)
            }
            return Math.max(0.4, Math.min(8, t)) * taper(x)
          }
          const grad = ctx.createLinearGradient(0, base - 8, 0, base + 3)
          if (light) {
            grad.addColorStop(0, 'rgba(222,234,247,0.85)')
            grad.addColorStop(0.65, 'rgba(178,198,222,0.6)')
            grad.addColorStop(1, 'rgba(150,176,206,0.12)')
          } else {
            grad.addColorStop(0, 'rgba(255,255,255,0.85)')
            grad.addColorStop(0.65, 'rgba(240,245,252,0.6)')
            grad.addColorStop(1, 'rgba(214,226,242,0.12)')
          }
          ctx.fillStyle = grad
          ctx.beginPath()
          ctx.moveTo(xl, base)
          ctx.lineTo(xl + spanP, base)
          for (let x = spanP; x >= 0; x -= 1) ctx.lineTo(xl + x, base - ridge(x))
          ctx.closePath()
          ctx.fill()
        }

        /**
         * 聊天框上沿靠右的装饰：一棵小圣诞树 + 一个雪人，站在框顶上。
         */
        const drawDecor = () => {
          const card = document.querySelector('[data-composer-card]')
          if (card === null) return
          const cardRect = card.getBoundingClientRect()
          if (cardRect.width < 8 || cardRect.height < 8) return
          const view = canvas.getBoundingClientRect()
          const xRight = cardRect.right - view.left
          const baseY = cardRect.top - view.top
          if (baseY - 62 < 0 || xRight - 110 < 0) return
          const snow = light ? 'rgba(180,200,224,0.95)' : 'rgba(255,255,255,0.85)'
          ctx.save()
          ctx.shadowColor = light ? 'rgba(35,50,75,0.3)' : 'rgba(0,0,0,0.55)'
          ctx.shadowBlur = 7
          ctx.shadowOffsetY = 2

          // —— 圣诞树 ——
          const cx = xRight - 40
          ctx.fillStyle = snow
          ctx.beginPath()
          ctx.ellipse(cx, baseY - 0.5, 27, 4.5, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#6b4a2f'
          ctx.fillRect(cx - 3, baseY - 10, 6, 11)
          const tiers = [
            { y0: baseY - 6, y1: baseY - 31, hw: 17, c: '#2c6a3f' },
            { y0: baseY - 23, y1: baseY - 42, hw: 14, c: '#347a48' },
            { y0: baseY - 35, y1: baseY - 52, hw: 10, c: '#3d8a52' },
          ]
          for (const t of tiers) {
            ctx.beginPath()
            ctx.moveTo(cx - t.hw, t.y0)
            ctx.lineTo(cx + t.hw, t.y0)
            ctx.lineTo(cx, t.y1)
            ctx.closePath()
            ctx.fillStyle = t.c
            ctx.fill()
            ctx.fillStyle = snow
            const clumps = [
              { dx: -t.hw + 2, dy: -1.2, r: 2.7 },
              { dx: t.hw - 2.5, dy: -1.2, r: 2.2 },
              { dx: -t.hw * 0.45, dy: -1.6, r: 1.9 },
              { dx: t.hw * 0.4, dy: -1.4, r: 2.4 },
            ]
            for (const c of clumps) {
              ctx.beginPath()
              ctx.arc(cx + c.dx, t.y0 + c.dy, c.r, 0, Math.PI * 2)
              ctx.fill()
            }
          }
          ctx.fillStyle = snow
          ctx.beginPath()
          ctx.arc(cx, baseY - 51, 2.1, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = 'rgba(242,193,78,0.22)'
          ctx.beginPath()
          ctx.arc(cx, baseY - 55, 6, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#f2c14e'
          ctx.beginPath()
          ctx.arc(cx, baseY - 55, 3.6, 0, Math.PI * 2)
          ctx.fill()

          // —— 雪人 ——
          const sx = xRight - 92
          ctx.fillStyle = snow
          ctx.beginPath()
          ctx.ellipse(sx, baseY - 0.5, 19, 3.5, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = '#eef3fa'
          ctx.beginPath()
          ctx.arc(sx, baseY - 9, 9, 0, Math.PI * 2)
          ctx.fill()
          ctx.beginPath()
          ctx.arc(sx, baseY - 23, 6.5, 0, Math.PI * 2)
          ctx.fill()
          ctx.strokeStyle = '#6b4a2f'
          ctx.lineWidth = 1.4
          ctx.beginPath()
          ctx.moveTo(sx - 8, baseY - 12)
          ctx.lineTo(sx - 15, baseY - 18)
          ctx.moveTo(sx + 8, baseY - 12)
          ctx.lineTo(sx + 15, baseY - 18)
          ctx.stroke()
          ctx.fillStyle = '#3a4250'
          for (const by of [baseY - 13, baseY - 9]) {
            ctx.beginPath()
            ctx.arc(sx, by, 1, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.fillStyle = '#4a5570'
          for (const ex of [sx - 2.4, sx + 2.4]) {
            ctx.beginPath()
            ctx.arc(ex, baseY - 25, 1.1, 0, Math.PI * 2)
            ctx.fill()
          }
          ctx.fillStyle = '#e07a2f'
          ctx.beginPath()
          ctx.moveTo(sx, baseY - 24)
          ctx.lineTo(sx + 5.5, baseY - 23)
          ctx.lineTo(sx, baseY - 22)
          ctx.closePath()
          ctx.fill()
          ctx.fillStyle = '#c0392b'
          ctx.fillRect(sx - 7, baseY - 19.5, 14, 3)
          ctx.fillStyle = '#4a5570'
          ctx.fillRect(sx - 8, baseY - 31.5, 16, 2.5)
          ctx.fillRect(sx - 5, baseY - 40, 10, 9)
          ctx.restore()
        }

        /** 树和雪人脚下的小礼物盒。 */
        const drawGifts = () => {
          const card = document.querySelector('[data-composer-card]')
          if (card === null) return
          const rect = card.getBoundingClientRect()
          if (rect.width < 8) return
          const view = canvas.getBoundingClientRect()
          const baseY = rect.top - view.top
          const xRight = rect.left + rect.width - view.left
          if (baseY - 62 < 0) return
          const gift = (x, w, h, fill, ribbon) => {
            ctx.fillStyle = fill
            ctx.fillRect(x, baseY - h, w, h)
            ctx.fillStyle = ribbon
            ctx.fillRect(x + w / 2 - 1, baseY - h, 2, h)
            ctx.fillRect(x, baseY - h * 0.55, w, 2)
            ctx.beginPath()
            ctx.arc(x + w / 2 - 2, baseY - h - 1.5, 2, 0, Math.PI * 2)
            ctx.arc(x + w / 2 + 2, baseY - h - 1.5, 2, 0, Math.PI * 2)
            ctx.fill()
          }
          const cx = xRight - 40
          gift(cx - 22, 16, 12, '#b8443f', '#f2c14e')
          gift(cx + 4, 12, 9, '#2f7a4e', '#f2c14e')
          const sx = xRight - 92
          gift(sx - 24, 12, 9, '#2f7a4e', '#e9eef7')
          gift(sx + 8, 10, 8, '#b8443f', '#e9eef7')
        }

        /** 六臂小雪晶：主枝 + 两对分叉，一笔描边，能看出枝杈但不重。 */
        const drawFlake = (p, rgb) => {
          const r = p.R
          ctx.strokeStyle = `rgba(${rgb}${p.a})`
          ctx.lineWidth = 0.9
          ctx.beginPath()
          for (let k = 0; k < 6; k++) {
            const ang = p.rot + k * Math.PI / 3
            const ca = Math.cos(ang)
            const sa = Math.sin(ang)
            ctx.moveTo(p.x, p.y)
            ctx.lineTo(p.x + ca * r, p.y + sa * r)
            for (const f of [0.52, 0.8]) {
              const bx = p.x + ca * r * f
              const by = p.y + sa * r * f
              const bl = r * (f < 0.6 ? 0.32 : 0.2)
              for (const sgn of [-1, 1]) {
                const ba = ang + sgn * (f < 0.6 ? 0.95 : 0.7)
                ctx.moveTo(bx, by)
                ctx.lineTo(bx + Math.cos(ba) * bl, by + Math.sin(ba) * bl)
              }
            }
          }
          ctx.stroke()
        }

        /** 落叶：一片带叶脉的椭圆叶，边转边摆。 */
        const drawLeaf = (p) => {
          const r = p.R
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = `rgba(${p.color},${p.a})`
          ctx.beginPath()
          ctx.moveTo(0, -r)
          ctx.quadraticCurveTo(r * 0.95, -r * 0.2, 0, r)
          ctx.quadraticCurveTo(-r * 0.95, -r * 0.2, 0, -r)
          ctx.closePath()
          ctx.fill()
          ctx.strokeStyle = `rgba(60,40,20,${(p.a * 0.5).toFixed(2)})`
          ctx.lineWidth = 0.6
          ctx.beginPath()
          ctx.moveTo(0, -r * 0.85)
          ctx.lineTo(0, r * 0.85)
          ctx.stroke()
          ctx.restore()
        }

        const draw = (time) => {
          raf = window.requestAnimationFrame(draw)
          if (time - last < 1000 / FPS) return
          const dt = Math.min((time - last) / 1000, 0.1)
          last = time
          if (w === 0 || h === 0) {
            resize()
            seed()
            return
          }
          ctx.clearRect(0, 0, w, h)
          const rgb = light ? '150,170,195,' : '255,255,255,'
          const show = flagsRef.current
          const list = show.particle === 'snow'
            ? parts.snow
            : show.particle === 'leaf' ? parts.leaf : null
          if (list !== null) {
            const leafMode = show.particle === 'leaf'
            for (const p of list) {
              p.ph += dt * 0.55
              p.rot += p.spin * dt
              p.x += (p.vx + Math.sin(p.ph) * (leafMode ? 12 : 5)) * dt
              p.y += p.vy * dt
              if (p.y - p.R > h) {
                p.y = -p.R * 2
                p.x = Math.random() * w
              }
              if (p.x < -14) p.x = w + 14
              else if (p.x > w + 14) p.x = -14
              if (leafMode) drawLeaf(p)
              else drawFlake(p, rgb)
            }
          }
          if (show.decor) {
            drawFrost()
            drawPile()
            drawDecor()
            drawGifts()
          }
        }

        resize()
        seed()
        const onResize = () => {
          resize()
          seed()
        }
        const onVisibility = () => {
          if (document.hidden) {
            window.cancelAnimationFrame(raf)
            raf = 0
          } else if (raf === 0) {
            last = 0
            raf = window.requestAnimationFrame(draw)
          }
        }

        window.addEventListener('resize', onResize)
        document.addEventListener('visibilitychange', onVisibility)
        raf = window.requestAnimationFrame(draw)

        return () => {
          window.cancelAnimationFrame(raf)
          themeObserver.disconnect()
          window.removeEventListener('resize', onResize)
          document.removeEventListener('visibilitychange', onVisibility)
        }
      }, [])

      const toggle = (key) => {
        setFlags((prev) => {
          const next = { ...prev, [key]: !prev[key] }
          saveSnowFlags(next)
          return next
        })
      }

      const setParticle = (particle) => {
        setFlags((prev) => {
          const next = { ...prev, particle }
          saveSnowFlags(next)
          return next
        })
      }

      return h('div', {
        style: {
          position: 'absolute',
          inset: 0,
          overflow: 'hidden',
          pointerEvents: 'none',
        },
      },
        h('canvas', {
          'aria-hidden': true,
          ref,
          style: {
            display: 'block',
            width: '100%',
            height: '100%',
            pointerEvents: 'none',
          },
        }),
        h('style', null, `
.snowctl-wrap{position:absolute;right:12px;bottom:46px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;pointer-events:auto}
.snowctl-panel{width:190px;box-sizing:border-box;padding:10px 12px;border-radius:12px;background:rgba(17,23,35,.92);border:1px solid rgba(150,180,220,.18);box-shadow:0 12px 32px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.04);backdrop-filter:blur(10px);color:#cfe0f5;font:12px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;flex-direction:column;gap:10px}
.snowctl-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
.snowctl-label{color:#8fa3ba;font-size:12px;letter-spacing:.02em}
.snowctl-seg{display:flex;gap:2px;padding:2px;border-radius:8px;background:rgba(255,255,255,.04);border:1px solid rgba(150,180,220,.12)}
.snowctl-seg button{flex:none;width:34px;height:24px;display:grid;place-items:center;border:0;border-radius:6px;background:transparent;color:#9fb4cc;font:12px/1 inherit;cursor:pointer;transition:background .15s,color .15s}
.snowctl-seg button:hover{background:rgba(150,190,240,.12);color:#dbe9fb}
.snowctl-seg button.is-on{background:linear-gradient(180deg,rgba(120,170,235,.5),rgba(70,115,180,.5));color:#f2f8ff;box-shadow:inset 0 0 0 1px rgba(170,210,255,.45),0 2px 6px rgba(30,60,110,.35)}
.snowctl-sw{position:relative;width:34px;height:18px;border-radius:999px;border:1px solid rgba(150,180,220,.25);background:rgba(255,255,255,.06);cursor:pointer;padding:0;transition:background .18s,border-color .18s}
.snowctl-sw::after{content:"";position:absolute;top:2px;left:2px;width:12px;height:12px;border-radius:50%;background:#93a7bd;transition:transform .18s,background .18s}
.snowctl-sw.is-on{background:linear-gradient(180deg,rgba(96,150,225,.55),rgba(60,100,165,.55));border-color:rgba(170,210,255,.55)}
.snowctl-sw.is-on::after{transform:translateX(16px);background:#f2f8ff;box-shadow:0 0 6px rgba(200,230,255,.7)}
.snowctl-btn{width:28px;height:28px;border-radius:999px;border:1px solid rgba(150,180,220,.28);background:radial-gradient(circle at 35% 30%,rgba(90,130,190,.35),rgba(16,22,34,.92));color:#dbe9fb;font-size:14px;line-height:1;cursor:pointer;display:grid;place-items:center;padding:0;box-shadow:0 4px 14px rgba(0,0,0,.35);transition:border-color .15s,transform .15s}
.snowctl-btn:hover{border-color:rgba(190,220,255,.6);transform:translateY(-1px)}
`),
        h('div', { className: 'snowctl-wrap' },
          panelOpen
            ? h('div', { className: 'snowctl-panel' },
              h('div', { className: 'snowctl-row' },
                h('span', { className: 'snowctl-label' }, '粒子'),
                h('div', { className: 'snowctl-seg' },
                  ['snow', 'leaf', 'off'].map((mode) => h('button', {
                    key: mode,
                    type: 'button',
                    title: mode === 'snow' ? '雪' : mode === 'leaf' ? '落叶' : '关',
                    'aria-label': mode === 'snow' ? '雪' : mode === 'leaf' ? '落叶' : '关',
                    className: flags.particle === mode ? 'is-on' : '',
                    onClick: () => setParticle(mode),
                  }, mode === 'snow' ? iconSnow() : mode === 'leaf' ? iconLeaf() : iconOff())),
                ),
              ),
              h('div', { className: 'snowctl-row' },
                h('span', { className: 'snowctl-label' }, '装饰'),
                h('button', {
                  type: 'button',
                  role: 'switch',
                  'aria-checked': flags.decor,
                  'aria-label': '雪人 · 树 · 雪痕',
                  className: 'snowctl-sw' + (flags.decor ? ' is-on' : ''),
                  onClick: () => toggle('decor'),
                }),
              ),
            )
            : null,
          h('button', {
            type: 'button',
            title: '雪花开关',
            'aria-label': '雪花开关',
            className: 'snowctl-btn',
            onClick: () => setPanelOpen((v) => !v),
          }, '❄'),
        ),
      )
    }

    return {
      inject: ['slots'],
      apply(ctx) {
        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'snowfall',
          order: -1000,
        }, Snowfall))
      },
    }
  },
})
