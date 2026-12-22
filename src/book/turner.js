// The turning page as a real sheet: a mesh that takes the shape its leaf has (leaf.js), lit from the top left, throwing
// a soft shadow on the pages under it and on the desk. The page's own HTML is photographed onto it, so what turns is
// what was read. three.js (MIT). If any step fails, the book falls back to its CSS strips.
import {
  WebGLRenderer, Scene, Camera, Mesh, BufferGeometry, Float32BufferAttribute, ShaderMaterial, MeshBasicMaterial,
  PlaneGeometry, DirectionalLight, CanvasTexture, NoColorSpace, DoubleSide, UniformsLib, UniformsUtils,
} from "three"
import { drape } from "./leaf"

const COLS = 56, ROWS = 26
const PW = 480, PH = 600, TOP = 110     // a page, and the room above it for a bookmark
const DEPTH = 3600                       // the CSS perspective of the desk
const LIGHT = [-0.4, 0.16, 0.9]
const SHADOW = 0.42                      // how dark a shadow is at its firmest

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
  const urls = [...new Set([...text.matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]).filter((u) => !u.startsWith("data:")))]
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
// Safari hands over a photograph before the pictures inside it are ready: there it is drawn until they are.
const slow = /apple/i.test(navigator.vendor)
// A photograph is kept until its page changes, so a turn does not wait for one to be taken.
const kept = new WeakMap()   // a leaf: { front, back }, each { page, canvas }
const taking = new WeakMap()
async function take(leaf, back) {
  sheetCss ||= css()
  const text = await sheetCss
  const body = getComputedStyle(document.body), root = document.documentElement
  const shell = document.createElement("div")
  shell.className = "leaf" + (leaf.classList.contains("cover") ? " cover" : "") + (leaf.classList.contains("rear") ? " rear" : "")
  const mark = leaf.querySelector(":scope > .mark")
  if (mark) {
    const copy = mark.cloneNode(true)
    copy.removeAttribute("aria-current"); copy.style.removeProperty("--deep")
    shell.append(copy)
  }
  const face = leaf.querySelector(back ? ":scope > .verso" : ":scope > .recto").cloneNode(true)
  face.inert = false
  for (const el of face.querySelectorAll("[id]")) el.removeAttribute("id")
  shell.append(face)
  // Whether the page has changed is told from the page alone. Its styles, fonts and pictures are millions of letters
  // long: they are put in only when a new photograph has to be taken.
  const page = shell.outerHTML, key = back ? "back" : "front", mine = kept.get(leaf) || kept.set(leaf, {}).get(leaf)
  if (mine[key]?.page === page) return mine[key].canvas
  for (const img of face.querySelectorAll("img")) {
    const src = new URL(img.currentSrc || img.getAttribute("src") || "", location.href).href
    if (!pictures.has(src)) pictures.set(src, dataUrl(src))
    img.removeAttribute("loading"); img.removeAttribute("srcset"); img.setAttribute("src", await pictures.get(src))
  }
  const snap = document.createElement("div")
  snap.className = `snap${back ? " back" : ""}`
  snap.dataset.paper = root.dataset.paper; snap.dataset.ground = root.dataset.ground
  snap.style.cssText = `font-family: ${body.fontFamily}; font-size: ${body.fontSize}; line-height: ${body.lineHeight}; font-weight: ${body.fontWeight}; color: ${body.color}; margin: 0`
  const style = document.createElement("style")
  style.textContent = text
  snap.append(style, shell)
  const k = 2
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}" height="${PH + TOP}"><foreignObject width="${PW}" height="${PH + TOP}">${new XMLSerializer().serializeToString(snap)}</foreignObject></svg>`
  const img = new Image()
  img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg)
  await img.decode()
  const canvas = document.createElement("canvas")
  canvas.width = PW * k; canvas.height = (PH + TOP) * k
  const ctx = canvas.getContext("2d")
  for (let n = slow ? 3 : 1; n; n--) {
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
    if (n > 1) await new Promise((done) => setTimeout(done, 60))
  }
  ctx.getImageData(0, 0, 1, 1)   // throws where the browser will not let a photographed page be read back
  mine[key] = { page, canvas }
  return canvas
}
// One photograph of a side at a time: asked for again while it is being taken, it is the same one.
function photograph(leaf, back) {
  const now = taking.get(leaf) || taking.set(leaf, {}).get(leaf), key = back ? "back" : "front"
  return now[key] ||= take(leaf, back).finally(() => { now[key] = null })
}

// A shadow read over a small disc, "wide" across in the map, so that its edge is soft and without grain.
const SOFT = `
  float soften(vec3 at, vec2 wide) {
    if (at.x <= 0.0 || at.x >= 1.0 || at.y <= 0.0 || at.y >= 1.0 || at.z >= 1.0) return 1.0;
    float phi = interleavedGradientNoise(gl_FragCoord.xy) * 6.2831853, open = 0.0;
    for (int i = 0; i < 16; i++) open += texture(directionalShadowMap[0], vec3(at.xy + vogelDiskSample(i, 16, phi) * wide, at.z));
    return open / 16.0;
  }`

// A shadow, on a pile of pages or on the desk. It is firm where the sheet is close to what it falls on and grows wider
// and paler as the sheet stands higher: near the spine, where the sheet is bound, always firm; further out as soft as
// the sheet is high there.
const catcherMaterial = () => new ShaderMaterial({
  lights: true, transparent: true, depthWrite: false,
  uniforms: { ...UniformsUtils.clone(UniformsLib.lights), strength: { value: 0 }, soft: { value: 0 }, spine: { value: 0 }, span: { value: 1 } },
  vertexShader: `#include <common>
    #include <shadowmap_pars_vertex>
    varying float vX;
    void main() {
      #include <beginnormal_vertex>
      #include <defaultnormal_vertex>
      #include <begin_vertex>
      #include <project_vertex>
      #include <worldpos_vertex>
      #include <shadowmap_vertex>
      vX = worldPosition.x;
    }`,
  fragmentShader: `uniform float strength; uniform float soft; uniform float spine; uniform float span; varying float vX;
    #include <common>
    #include <bsdfs>
    #include <lights_pars_begin>
    #include <shadowmap_pars_fragment>
    ${SOFT}
    void main() {
      float open = 1.0, high = soft * clamp(abs(vX - spine) / span, 0.0, 1.2);
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        DirectionalLightShadow sun = directionalLightShadows[0];
        vec3 at = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
        at.z += sun.shadowBias;
        open = soften(at, (3.0 + 26.0 * high) / sun.shadowMapSize);
      #endif
      gl_FragColor = vec4(0.157, 0.110, 0.031, (1.0 - open) * strength * (1.0 - 0.42 * min(1.0, high)));
    }`,
})

export function createTurner(book, { onLost = () => {} } = {}) {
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
  // Sheets of nothing that only show the shadow falling on them: one over each pile of pages and one over the desk.
  // The piles stand on the desk, so where one lies the desk under it is not seen: "block" stands in for the pile.
  const flat = (material, order) => { const m = new Mesh(new PlaneGeometry(1, 1), material); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m }
  const under = { left: flat(catcherMaterial(), -1), right: flat(catcherMaterial(), -1), desk: flat(catcherMaterial(), -1) }
  const block = { left: flat(new MeshBasicMaterial({ colorWrite: false }), -2), right: flat(new MeshBasicMaterial({ colorWrite: false }), -2) }
  const fit = book.parentElement
  const sheets = new Set(), spare = []
  let wide = 0, high = 0, lost = false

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
    const shift = new DOMMatrixReadOnly(getComputedStyle(book).transform).m41
    // Where the spine's top is on the screen, and how big a book pixel is.
    return { s, x: fit.offsetLeft + 480 + shift * s, y: fit.offsetTop + 300 - 300 * s }
  }

  // A photograph as the graphics chip has it. Handing one over takes a frame, so it is done while the book lies still;
  // only the last few are kept there.
  const skins = new Map()
  function skin(shot) {
    let t = skins.get(shot)
    if (t) skins.delete(shot)
    else {
      t = new CanvasTexture(shot); t.colorSpace = NoColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy()
      renderer.initTexture(t)
    }
    skins.set(shot, t)
    if (skins.size > 12) for (const [k, old] of skins) { if ([...sheets].some((sh) => sh.wears(old))) continue; old.dispose(); skins.delete(k); if (skins.size <= 12) break }
    return t
  }

  // The meshes are kept and used again: a new one has to be prepared by the graphics chip, which holds up a frame.
  function make() {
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
      uniforms: { ...UniformsUtils.clone(UniformsLib.lights), front: { value: null }, back: { value: null }, lamp: { value: LIGHT.map((c) => c / Math.hypot(...LIGHT)) }, air: { value: 0 }, fade: { value: 1 }, shade: { value: 0 }, slack: { value: 0 } },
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
      fragmentShader: `uniform sampler2D front; uniform sampler2D back; uniform vec3 lamp; uniform float air; uniform float fade; uniform float shade; uniform float slack; varying vec2 vUv; varying vec3 vN;
        #include <common>
        #include <bsdfs>
        #include <lights_pars_begin>
        #include <shadowmap_pars_fragment>
        ${SOFT}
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
          // shade already).
          // Read with a margin that grows as the sheet turns edge-on to the lamp: the shadow is soft (read over a
          // small disc), and on a slope the far side of that disc lies deeper than the sheet itself, which would
          // speckle it with its own shadow.
          float open = 1.0;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            DirectionalLightShadow sun = directionalLightShadows[0];
            float cosine = max(dot(n, lamp), 0.12);
            vec3 at = vDirectionalShadowCoord[0].xyz / vDirectionalShadowCoord[0].w;
            at.z += sun.shadowBias - slack * sqrt(1.0 - cosine * cosine) / cosine;
            open = soften(at, sun.shadowRadius / sun.shadowMapSize);
          #endif
          float veil = (1.0 - open) * smoothstep(0.02, 0.3, dot(n, lamp)) * shade;
          gl_FragColor = vec4(mix(ink, vec3(0.157, 0.110, 0.031), veil), fade);
        }`,
      })
    const mesh = new Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.castShadow = true; mesh.receiveShadow = true
    // Its shadow is the page's and its bookmark's, not the empty room round the bookmark. (three.js's own depth material
    // cannot be used for this: what it is told to leave out is taken from the sheet's material, which has no say in it.)
    mesh.customDepthMaterial = new ShaderMaterial({
      uniforms: { skin: { value: null } },
      vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
      fragmentShader: "uniform sampler2D skin; varying vec2 vUv; void main() { if (texture2D(skin, vUv).a < 0.5) discard; gl_FragColor = vec4(1.0); }",
    })
    scene.add(mesh)
    const me = {
      // leaf: the leaf whose shape it takes (leaf.js). fan: how much its corner goes first. z: how high its pile is.
      // air: how far off the paper it is (none lying on either pile). fade: how much of it is there, while it takes
      // its page's place and gives it back.
      leaf: null, fan: 0.2, z: 0, air: 0, fade: 1, shade: 0, slack: 0,
      // Where its bottom outer corner is, in pages from the spine and from the page's head: what a hand holds.
      corner: { x: 1, y: PH / PW, z: 0 },
      wears: (t) => sheets.has(me) && (mat.uniforms.front.value === t || mat.uniforms.back.value === t),
      dress(front, back) { mat.uniforms.front.value = mesh.customDepthMaterial.uniforms.skin.value = skin(front); mat.uniforms.back.value = skin(back) },
      place({ s, x, y }) {
        mesh.visible = !!me.leaf
        if (!me.leaf) return
        mat.uniforms.air.value = me.air; mat.uniforms.fade.value = me.fade; mat.uniforms.shade.value = me.shade; mat.uniforms.slack.value = me.slack; mat.transparent = me.fade < 1
        // A sheet that is only partly there (taking its page's place, or giving it back) or lies flat throws no shadow
        // of its own: it would fall on the page right under it and be seen through the sheet, as a page that goes dark.
        mesh.castShadow = trial || (me.fade === 1 && me.air > 0)
        const at = drape(me.leaf, me.fan, PH / PW), w = PW * s
        for (let j = 0; j <= ROWS; j++) {
          const ly = (-TOP + (j / ROWS) * (PH + TOP)) / PW
          for (let i = 0; i <= COLS; i++) {
            const v = (j * (COLS + 1) + i) * 3, o = at(i / COLS, ly)
            pos[v] = x + o[0] * w; pos[v + 1] = -(y + o[1] * w); pos[v + 2] = me.z * s + Math.max(0, o[2]) * w
            nor[v] = o[3]; nor[v + 1] = o[4]; nor[v + 2] = o[5]
            if (i === COLS && j === ROWS) Object.assign(me.corner, { x: o[0], y: o[1], z: Math.max(0, o[2]) })
          }
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true
      },
      // Put away, to be used again.
      dispose() { if (!sheets.delete(me)) return; me.leaf = null; mesh.visible = false; if (!lost) { spare.push(me); draw() } },
      destroy() { scene.remove(mesh); geo.dispose(); mat.dispose(); mesh.customDepthMaterial.dispose() },
    }
    return me
  }
  function dressed(front, back) {
    const me = spare.pop() || make()
    sheets.add(me)
    me.dress(front, back)
    Object.assign(me, { leaf: null, fan: 0.2, z: 0, air: 0, fade: 1 })
    return me
  }
  // The sheet for a leaf: at once if its photographs are there and still true, else as soon as they have been taken.
  const old = new Set()
  function sheet(leaf) {
    const mine = kept.get(leaf)
    if (mine?.front && mine.back && !old.has(leaf)) return dressed(mine.front.canvas, mine.back.canvas)
    return Promise.all([photograph(leaf, false), photograph(leaf, true)]).then(([front, back]) => { old.delete(leaf); return dressed(front, back) })
  }

  // piles: how high the pages lie on each side, in book pixels (null: none do).
  let piles = { left: null, right: null }, trial = false
  function draw(now = piles) {
    piles = now
    if (lost) return
    const at = view(), span = PW * at.s, tall = PH * at.s, mid = -(at.y + tall / 2)
    let cast = 0, top = 0
    for (const sh of sheets) {
      if (!sh.leaf) continue
      // A sheet lying on the page throws no shadow: it gathers as the sheet leaves the paper and is gone as it lands.
      const up = Math.min(1, sh.air / 0.1)
      cast = Math.max(cast, sh.fade * up * up * (3 - 2 * up)); top = Math.max(top, sh.leaf.top)
    }
    // The margin a sheet reads its own shadow with: the soft edge's width on the page, as a part of the lamp's depth.
    const slack = light.shadow.radius * (span * 2.6 / 1024) / 3000 * 1.4
    for (const sh of sheets) { sh.shade = SHADOW * cast; sh.slack = slack; sh.place(at) }
    for (const side of ["left", "right", "desk"]) {
      const m = under[side], u = m.material.uniforms, z = side === "desk" ? 0 : piles[side], sign = side === "left" ? -0.5 : side === "right" ? 0.5 : 0
      m.visible = (cast > 0 || trial) && z != null
      u.strength.value = SHADOW * cast; u.soft.value = Math.min(1, top); u.spine.value = at.x; u.span.value = span
      if (side === "desk") { m.scale.set(span * 3.4, tall * 1.8, 1); m.position.set(at.x, mid, 0.2); continue }
      m.scale.set(span, tall, 1); m.position.set(at.x + sign * span, mid, (z || 0) * at.s + 0.5)
      block[side].visible = m.visible; block[side].scale.copy(m.scale); block[side].position.copy(m.position); block[side].position.z -= 0.3
    }
    const reach = span * 1.3
    light.target.position.set(at.x, mid, 0)
    light.position.set(at.x + LIGHT[0] * 2000, mid + LIGHT[1] * 2000, LIGHT[2] * 2000)
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 500, far: 3500 })
    light.shadow.camera.updateProjectionMatrix()
    light.target.updateMatrixWorld()
    renderer.render(scene, camera)
  }

  // Everything a turn needs is got ready while the book lies still, one thing at a time, giving way to a turn the
  // moment one starts: every leaf is photographed, the nearest ones are handed to the graphics chip, and two sheets
  // are made and drawn once, unseen.
  const idle = () => new Promise((done) => "requestIdleCallback" in window ? requestIdleCallback(done, { timeout: 400 }) : setTimeout(done, 60))
  let round = 0, tried = false
  async function warm(leaves, turning) {
    const mine = ++round, near = leaves.slice(0, 3)
    for (const leaf of leaves) {
      for (const back of [false, true]) {
        await idle()
        if (mine !== round || turning() || lost) return
        const shot = await photograph(leaf, back).catch(() => null)
        if (shot && near.includes(leaf) && !lost) { await idle(); if (mine !== round || turning() || lost) return; skin(shot) }
      }
      old.delete(leaf)
      const mineNow = kept.get(leaf)
      if (tried || !mineNow?.front || !mineNow.back) continue
      tried = true
      await idle()
      if (mine !== round || turning() || lost) { tried = false; return }
      const two = [dressed(mineNow.front.canvas, mineNow.back.canvas), dressed(mineNow.front.canvas, mineNow.back.canvas)]
      two.forEach((sh) => { sh.leaf = still; sh.fade = 0; sh.air = 1 })
      trial = true; draw(); trial = false
      two.forEach((sh) => { sh.fade = 1; sh.leaf = null }); two.forEach((sh) => sh.dispose())
    }
  }
  // A leaf standing in for one that is not there, to draw a sheet once ahead of time.
  const still = { at: () => 0, top: 0 }
  canvas.addEventListener("webglcontextlost", () => { lost = true; onLost() })
  function dispose() {
    lost = true; round++
    for (const sh of [...sheets, ...spare]) sh.destroy()
    sheets.clear(); spare.length = 0
    for (const t of skins.values()) t.dispose()
    for (const m of [...Object.values(under), ...Object.values(block)]) { m.geometry.dispose(); m.material.dispose() }
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove()
  }
  // changed: a page is not what its photograph shows any more.
  return { sheet, draw, view, warm, dispose, changed: (leaf) => old.add(leaf) }
}
