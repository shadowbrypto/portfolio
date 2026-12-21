// The turning page as a real sheet: a mesh that bends, lit from the top left, throwing a soft shadow
// on the pages under it. The page's own HTML is photographed onto it, so what turns is what was read.
// three.js (MIT). If any step fails, the book falls back to its CSS strips.
import {
  WebGLRenderer, Scene, Camera, Mesh, BufferGeometry, Float32BufferAttribute, ShaderMaterial, ShadowMaterial,
  MeshDepthMaterial, RGBADepthPacking, PlaneGeometry, DirectionalLight, CanvasTexture, NoColorSpace, DoubleSide, UniformsLib, UniformsUtils,
} from "three"

const COLS = 56, ROWS = 24
const PW = 480, PH = 600, TOP = 110     // a page, and the room above it for a bookmark
const DEPTH = 3600                       // the CSS perspective of the desk
const LIGHT = [-0.4, 0.16, 0.9]
const rad = Math.PI / 180

const dataUrl = async (url) => {
  const blob = await (await fetch(url)).blob()
  return await new Promise((done, fail) => { const r = new FileReader(); r.onload = () => done(r.result); r.onerror = fail; r.readAsDataURL(blob) })
}

// Everything the photograph needs has to travel inside it: styles, the hand font, textures, pictures.
let sheetCss
async function css() {
  let text = ""
  for (const sheet of document.styleSheets) {
    let rules
    try { rules = sheet.cssRules } catch { continue }
    const base = sheet.href || location.href
    for (const rule of rules) text += rule.cssText.replace(/url\("?([^")]+)"?\)/g, (all, u) => u.startsWith("data:") ? all : `url("${new URL(u, base).href}")`) + "\n"
  }
  const urls = [...new Set([...text.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:") && !/hand-/.test(u)))]
  const got = await Promise.all(urls.map((u) => dataUrl(u).catch(() => "")))
  urls.forEach((u, k) => { text = text.split(`url("${u}")`).join(`url("${got[k]}")`) })
  return text + `
    .snap { position: relative; width: ${PW}px; height: ${PH + TOP}px; overflow: hidden; --corner: ${getComputedStyle(document.querySelector(".book")).getPropertyValue("--corner").trim() || "5px"}; }
    .snap .leaf { left: 0 !important; top: ${TOP}px !important; transform: none !important; }
    .snap .face { transform: none !important; backface-visibility: visible !important; -webkit-backface-visibility: visible !important; }
    .snap .mark { transition: none !important; z-index: 2; transform: none !important; }
    .snap .mark span + span { display: none; }
    .snap.back .mark { right: auto; left: var(--at); }
    .snap.back .mark span:first-child i { background: var(--art) center top / 84px 42.5px no-repeat, var(--art) center -8px / 176px 89px no-repeat var(--paper); }
    .snap.back .mark span:first-child i::after { display: block; top: 42px; height: 42.5px; background: var(--art) center top / 84px 42.5px no-repeat; scale: 1 -1; transform-origin: 50% 0; translate: 0 42.5px; }
    /* Seen from behind, the page covers its bookmark: only what stands above the top edge shows. */
    .snap.back .mark span:first-child i { inset: 0 0 12px 0; clip-path: var(--tri); }
    .snap.back .mark span:first-child::before { inset: -1px -1px 12px -1px; clip-path: var(--tri-line); }
    .snap * { animation: none !important; transition: none !important; }`
}

const pictures = new Map()
// A photograph is kept for as long as the page looks the same, so a turn does not wait for one to be taken.
const kept = new Map()
// "lit" is whether the page's bookmark is the open section's: in full light, not faded. Only the front shows it.
function photograph(leaf, back, lit = false) {
  const key = back ? "back" : lit ? "front lit" : "front"
  const mine = kept.get(leaf) || kept.set(leaf, {}).get(leaf)
  const taking = take(leaf, back, mine[key], lit)
  mine[key] = taking
  taking.catch(() => { if (mine[key] === taking) delete mine[key] })
  return taking.then((shot) => shot.canvas)
}
async function take(leaf, back, before, lit) {
  sheetCss ||= css()
  const text = await sheetCss
  const body = getComputedStyle(document.body), root = document.documentElement
  const snap = document.createElement("div")
  snap.className = `snap${back ? " back" : ""}`
  snap.dataset.paper = root.dataset.paper; snap.dataset.ground = root.dataset.ground
  snap.style.cssText = `font-family: ${body.fontFamily}; font-size: ${body.fontSize}; line-height: ${body.lineHeight}; font-weight: ${body.fontWeight}; color: ${body.color}; margin: 0`
  const shell = document.createElement("div")
  shell.className = leaf.className
  const mark = leaf.querySelector(":scope > .mark")
  if (mark) {
    const copy = mark.cloneNode(true)
    // The bookmark is photographed as the page will be seen: in full light if it is the open section's, else faded.
    copy.removeAttribute("aria-current"); copy.toggleAttribute("data-away", !lit); copy.style.removeProperty("--deep")
    const lift = getComputedStyle(mark).translate
    if (lift && lift !== "none" && !/^0(px)?( 0(px)?)*$/.test(lift)) copy.style.translate = lift
    const label = mark.querySelector("b")
    if (label) copy.querySelector("b").style.rotate = getComputedStyle(label).rotate
    shell.append(copy)
  }
  const face = leaf.querySelector(back ? ":scope > .verso" : ":scope > .recto").cloneNode(true)
  face.inert = false
  if (face.classList.contains("seen")) face.classList.add("done")
  for (const el of face.querySelectorAll("[id]")) el.removeAttribute("id")
  for (const img of face.querySelectorAll("img")) {
    const src = img.currentSrc || img.src
    if (!pictures.has(src)) pictures.set(src, dataUrl(src))
    img.removeAttribute("loading"); img.setAttribute("src", await pictures.get(src))
  }
  shell.append(face)
  const style = document.createElement("style")
  style.textContent = text
  snap.append(style, shell)
  const xml = new XMLSerializer().serializeToString(snap)
  const last = await Promise.resolve(before).catch(() => null)
  if (last && last.xml === xml) return last
  const k = 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH + TOP}"><foreignObject width="${PW}" height="${PH + TOP}">${xml}</foreignObject></svg>`
  const img = new Image()
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = PW * k; canvas.height = (PH + TOP) * k
  const ctx = canvas.getContext("2d")
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
  ctx.getImageData(0, 0, 1, 1)   // throws where the browser will not let a photographed page be read back
  return { xml, canvas }
}

export function createTurner(book, angle) {
  const canvas = document.createElement("canvas")
  canvas.className = "turner"
  canvas.style.cssText = "position: fixed; inset: 0; width: 100vw; height: 100vh; z-index: 2; pointer-events: none;"
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  document.body.append(canvas)
  const scene = new Scene()
  const camera = new Camera()
  const light = new DirectionalLight(0xffffff, 1)
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.radius = 8
  light.shadow.bias = -0.0006
  scene.add(light, light.target)
  // Two sheets of nothing that only show the shadow falling on them: one over each pile of pages.
  const catcher = () => { const m = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.44, color: 0x281c08 })); m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m }
  const under = { left: catcher(), right: catcher() }
  const fit = book.parentElement
  const sheets = new Set()
  let wide = 0, high = 0

  function view() {
    const W = innerWidth, H = innerHeight
    if (W !== wide || H !== high) { wide = W; high = H; renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(W, H, false) }
    // The same eye the CSS uses: above the desk, at the perspective origin.
    const [px, py] = getComputedStyle(fit.parentElement).perspectiveOrigin.split(" ").map(parseFloat)
    const near = 400, far = DEPTH + 80, k = near / DEPTH
    camera.position.set(px, -py, DEPTH)
    camera.updateMatrixWorld(true)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.projectionMatrix.makePerspective((0 - px) * k, (W - px) * k, py * k, (py - H) * k, near, far)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    const s = parseFloat(fit.style.getPropertyValue("--s")) || 1
    const box = getComputedStyle(fit)
    const shift = new DOMMatrixReadOnly(getComputedStyle(book).transform).m41
    // Where the spine's top is on the screen, and how big a book pixel is.
    const cx = parseFloat(box.left) + parseFloat(box.marginLeft) + 480, cy = parseFloat(box.top) + parseFloat(box.marginTop) + 300
    return { s, x: cx + shift * s, y: cy - 300 * s }
  }

  function sheet(leaf, lit) {
    return Promise.all([photograph(leaf, false, lit), photograph(leaf, true)]).then(([front, back]) => {
      const tex = [front, back].map((c) => { const t = new CanvasTexture(c); t.colorSpace = NoColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t })
      const geo = new BufferGeometry()
      const n = (COLS + 1) * (ROWS + 1)
      const uv = new Float32Array(n * 2), idx = []
      for (let j = 0; j <= ROWS; j++) for (let i = 0; i <= COLS; i++) {
        const v = j * (COLS + 1) + i
        uv[v * 2] = i / COLS; uv[v * 2 + 1] = 1 - j / ROWS
        if (i < COLS && j < ROWS) idx.push(v, v + COLS + 1, v + 1, v + 1, v + COLS + 1, v + COLS + 2)
      }
      geo.setAttribute("position", new Float32BufferAttribute(n * 3, 3))
      geo.setAttribute("normal", new Float32BufferAttribute(n * 3, 3))
      const pos = geo.attributes.position.array, nor = geo.attributes.normal.array
      geo.setAttribute("uv", new Float32BufferAttribute(uv, 2))
      geo.setIndex(idx)
      const mat = new ShaderMaterial({
        side: DoubleSide, lights: true,
        // The scene's lamp comes with the material (three.js's own shadow reading), so the sheet can be shaded by
        // whatever stands between it and the lamp: another sheet in the air, or its own curl.
        uniforms: { ...UniformsUtils.clone(UniformsLib.lights), front: { value: tex[0] }, back: { value: tex[1] }, lamp: { value: LIGHT.map((c) => c / Math.hypot(...LIGHT)) }, air: { value: 0 }, fade: { value: 1 }, shade: { value: 0 }, slack: { value: 0 } },
        vertexShader: `#include <common>
          #include <shadowmap_pars_vertex>
          varying vec2 vUv; varying vec3 vN;
          void main() {
            vUv = uv; vN = normal;
            #include <beginnormal_vertex>
            #include <defaultnormal_vertex>
            #include <begin_vertex>
            #include <project_vertex>
            #include <worldpos_vertex>
            #include <shadowmap_vertex>
          }`,
        fragmentShader: `          uniform sampler2D front; uniform sampler2D back; uniform vec3 lamp; uniform float air; uniform float fade; uniform float shade; uniform float slack; varying vec2 vUv; varying vec3 vN;
          #include <common>
          #include <bsdfs>
          #include <lights_pars_begin>
          #include <shadowmap_pars_fragment>
          #include <shadowmask_pars_fragment>
          // Whether the sheet (the page and its bookmark) is there at this point of it.
          float there(vec2 p, bool up) { return (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? 0.0 : step(0.5, (up ? texture2D(front, p) : texture2D(back, p)).a); }
          #define A(p) there(p, up)
          void main() {
            bool up = gl_FrontFacing;
            vec2 q = up ? vUv : vec2(1.0 - vUv.x, vUv.y);
            vec4 c = up ? texture2D(front, q) : texture2D(back, q);
            if (c.a < 0.5) discard;
            vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
            // Flat under the lamp is the page's own colour, so the sheet and the page it becomes are the same.
            float dark = clamp((lamp.z - dot(n, lamp)) / lamp.z, 0.0, 1.0) * 0.46;
            // The leaf is bound in: where it goes into the spine it stands between the two piles, in their shade,
            // deepest while it is up in the air and none at all when it lies.
            dark = 1.0 - (1.0 - dark) * (1.0 - (1.0 - smoothstep(0.0, 0.085, vUv.x)) * 0.36 * air);
            // A clean edge: the sheet's own outline (the page and its bookmark) is drawn as a fine dark line, so a
            // page lifted off the one beneath is plainly a separate sheet. Lying on the page it has none: the line
            // comes as the sheet leaves the paper and goes as it lands, so nothing is switched off at landing.
            vec2 w = vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))) * 1.25;
            float rim = 1.0 - min(min(A(q + vec2(w.x, 0.0)), A(q - vec2(w.x, 0.0))), min(A(q + vec2(0.0, w.y)), A(q - vec2(0.0, w.y))));
            dark = 1.0 - (1.0 - dark) * (1.0 - rim * 0.5 * smoothstep(0.0, 0.12, air));
            vec3 ink = mix(c.rgb / c.a, vec3(0.141, 0.102, 0.031), dark);
            // A shadow falls on the sheet as it falls on the pages: where another sheet, or its own curl, stands
            // between it and the lamp, in the same colour and depth as on the page beneath, so a shadow running
            // from a page onto a sheet is one shadow. Only on the side turned to the lamp (the other is in its own
            // shade already), and not on a sheet lying on its pile, which the pile's shadow already covers.
            // Read with a margin that grows as the sheet turns edge-on to the lamp: the shadow is soft (read over a
            // small disc), and on a slope the far side of that disc lies deeper than the sheet itself, which would
            // speckle it with its own shadow.
            float open = 1.0;
            #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
              DirectionalLightShadow sun = directionalLightShadows[0];
              float cosine = max(dot(n, lamp), 0.12);
              open = getShadow(directionalShadowMap[0], sun.shadowMapSize, sun.shadowIntensity, sun.shadowBias - slack * sqrt(1.0 - cosine * cosine) / cosine, sun.shadowRadius, vDirectionalShadowCoord[0]);
            #endif
            float veil = (1.0 - open) * smoothstep(0.02, 0.3, dot(n, lamp)) * shade * smoothstep(0.0, 0.12, air);
            gl_FragColor = vec4(mix(ink, vec3(0.157, 0.110, 0.031), veil), fade);
          }`,
      })
      const mesh = new Mesh(geo, mat)
      mesh.frustumCulled = false
      mesh.castShadow = true; mesh.receiveShadow = true
      mesh.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: tex[0], alphaTest: 0.5, side: DoubleSide })
      scene.add(mesh)
      const me = {
        under: { left: false, right: false }, zl: 0, zr: 0, air: 0, fade: 1, shade: 0, slack: 0,
        // p: how far through the turn. lag: how far the spine trails the hand. twist: how far the top trails the bottom.
        // air: how far off the paper it is (none lying on either pile). fade: how much of it is there, while it
        // takes its leaf's place and gives it back.
        set(p, { over, lag, twist, z }) { Object.assign(me, { p, over, lag, twist, z, air: Math.sin(Math.PI * Math.min(1, Math.max(0, p))) }) },
        place({ s, x, y }) {
          mesh.visible = me.p != null
          if (me.p == null) return
          mat.uniforms.air.value = me.air; mat.uniforms.fade.value = me.fade; mat.uniforms.shade.value = me.shade; mat.uniforms.slack.value = me.slack; mat.transparent = me.fade < 1
          const w = (PW / COLS) * s
          for (let j = 0; j <= ROWS; j++) {
            const ly = -TOP + (j / ROWS) * (PH + TOP)
            // The hand has the bottom corner; the top of the sheet comes after it.
            // (Lifted from the left-hand pile it is the other way about: the bottom corner is the one that comes up.)
            const late = (me.flip ? Math.max(0, ly) / PH : 1 - Math.max(0, ly) / PH) * me.twist
            const lean = me.over ? me.p : 1 - me.p
            const q = Math.min(1, Math.max(0, lean * (1 + me.twist) - late))
            const pr = me.over ? q : 1 - q
            let X = 0, Z = 0
            for (let i = 0; i <= COLS; i++) {
              const v = (j * (COLS + 1) + i) * 3
              const a = angle(Math.min(1, (i + 0.0) / COLS), pr, me.lag, me.over) * rad
              pos[v] = x + X; pos[v + 1] = -(y + ly * s); pos[v + 2] = me.z + Z
              nor[v] = -Math.sin(a); nor[v + 1] = 0; nor[v + 2] = Math.cos(a)
              const b = angle(Math.min(1, (i + 0.5) / COLS), pr, me.lag, me.over) * rad
              X += w * Math.cos(b); Z += w * Math.sin(b)
            }
          }
          geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true
        },
        dispose() { sheets.delete(me); scene.remove(mesh); geo.dispose(); mat.dispose(); mesh.customDepthMaterial.dispose(); tex.forEach((t) => t.dispose()); draw() },
      }
      sheets.add(me)
      return me
    })
  }

  function draw() {
    const at = view()
    let left = false, right = false, zl = 0, zr = 0, cast = 0
    for (const sh of sheets) {
      left ||= sh.under.left; right ||= sh.under.right; zl = Math.max(zl, sh.zl); zr = Math.max(zr, sh.zr)
      // A sheet lying on the page throws no shadow: it gathers as the sheet leaves the paper and is gone as it lands.
      if (sh.p != null) { const up = Math.min(1, sh.air / 0.16); cast = Math.max(cast, sh.fade * up * up * (3 - 2 * up)) }
    }
    under.left.material.opacity = under.right.material.opacity = 0.44 * cast
    const span = PW * at.s
    // The margin a sheet reads its own shadow with: the soft edge's width on the page, as a part of the lamp's depth.
    const slack = light.shadow.radius * (span * 2.6 / 1024) / 3000 * 1.4
    for (const sh of sheets) { sh.shade = 0.44 * cast; sh.slack = slack; sh.place(at) }
    under.left.visible = left && sheets.size > 0; under.right.visible = right && sheets.size > 0
    under.left.scale.set(span, PH * at.s, 1); under.left.position.set(at.x - span / 2, -(at.y + PH * at.s / 2), zl + 0.5)
    under.right.scale.set(span, PH * at.s, 1); under.right.position.set(at.x + span / 2, -(at.y + PH * at.s / 2), zr + 0.5)
    const reach = span * 1.3
    light.target.position.set(at.x, -(at.y + PH * at.s / 2), 0)
    light.position.set(at.x + LIGHT[0] * 2000, -(at.y + PH * at.s / 2) + LIGHT[1] * 2000, LIGHT[2] * 2000)
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 500, far: 3500 })
    light.shadow.camera.updateProjectionMatrix()
    light.target.updateMatrixWorld()
    renderer.render(scene, camera)
  }

  // Gather the styles and take one photograph ahead of time, so the first turn does not wait for them.
  // Every leaf is photographed while the book lies still, one at a time, giving way to a turn the moment one starts.
  const idle = () => new Promise((done) => "requestIdleCallback" in window ? requestIdleCallback(done, { timeout: 400 }) : setTimeout(done, 60))
  let round = 0
  // "shots" says which photographs each leaf may need: [leaf, back, lit].
  async function warm(shots, turning) {
    const mine = ++round
    for (const [leaf, back, lit] of shots) {
      await idle()
      if (mine !== round || turning()) return
      await photograph(leaf, back, lit).catch(() => {})
    }
  }
  canvas.addEventListener("webglcontextlost", () => { for (const sh of [...sheets]) sh.lost = true })
  function dispose() {
    for (const sh of [...sheets]) sh.dispose()
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove()
  }
  return { sheet, draw, view, warm, dispose }
}
