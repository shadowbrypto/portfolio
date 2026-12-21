// The turning page of the phone book as a real sheet : one mesh per leaf in the air, bent on
// the binding, lit by the book's lamp and throwing a shadow on the pages under it. Nothing on the page itself moves
// while a leaf turns: the whole turn is one small drawing a frame. three.js (MIT).
import {
  WebGLRenderer, Scene, Camera, Mesh, BufferGeometry, Float32BufferAttribute, ShaderMaterial, ShadowMaterial,
  MeshDepthMaterial, RGBADepthPacking, PlaneGeometry, DirectionalLight, CanvasTexture, NoColorSpace, DoubleSide, UniformsLib, UniformsUtils,
} from "three"

const COLS = 10, ROWS = 36
const PH = 600          // a page's height in the book's own units
const LONG = (PH + 48) / PH   // the sheet runs a bookmark's height past the page's far edge (shot.js: ROOM)
const EYE = 60000       // the eye is very far above the book: a leaf in the air stays exactly the width of the book it is bound into
const LAMP = [-0.12, 0.4, 0.86]
const rad = Math.PI / 180
const unit = (x) => Math.min(1, Math.max(0, x))

// The curve of a sheet carried over by its far edge. The edge goes with the hand, exactly as far as the hand has
// gone; the paper at the binding is held and follows late, most in the middle of the turn and not at all at either
// end, so the sheet leaves flat and lands flat with no jump in between.
// u: how far from the binding (0 to 1). e: how far over (0 on the lower page, 1 on the upper). way: +1 when it is
// going up and over, -1 when it is coming back, so the edge always leads.
// Between the two it is one round curve, tighter towards the binding (which holds it) and never straight: a sheet
// that only leans, flat as a board, is a line when it stands over the binding, seen from above.
function bend(u, e, lag, way) {
  const edge = 180 * e, spine = 180 * unit(e - way * lag * Math.sin(Math.PI * e))
  return spine + (edge - spine) * u * (1.6 - 0.6 * u)
}

export function createSheets(book, host) {
  const canvas = document.createElement("canvas")
  canvas.className = "pad-sheet"
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  host.append(canvas)
  const scene = new Scene()
  const camera = new Camera()
  const light = new DirectionalLight(0xffffff, 1)
  light.castShadow = true
  light.shadow.mapSize.set(1024, 1024)
  light.shadow.radius = 7
  light.shadow.bias = -0.0006
  scene.add(light, light.target)
  // Two sheets of nothing that only show the shadow falling on them: one over each open page.
  const catcher = () => { const m = new Mesh(new PlaneGeometry(1, 1), new ShadowMaterial({ opacity: 0.5, color: 0x281c08 })); m.receiveShadow = true; m.frustumCulled = false; scene.add(m); return m }
  const under = [catcher(), catcher()]
  const sheets = new Set()
  let wide = 0, high = 0, lost = false

  // Where the book is on the screen now, in screen pixels: its left edge, its binding, a page's width and size.
  function view() {
    const W = host.clientWidth, H = host.clientHeight
    if (W !== wide || H !== high) {
      wide = W; high = H
      // Never more pixels than the phone can fill at its own rate.
      renderer.setPixelRatio(Math.min(devicePixelRatio, 3, Math.sqrt(9e6 / Math.max(1, W * H))))
      renderer.setSize(W, H, false)
    }
    // Measured from the glass itself, not from the screen: on a phone the two are not always in the same place
    // (the browser's bars come and go), and a sheet a few pixels off its binding looks torn out.
    const box = book.getBoundingClientRect(), glass = canvas.getBoundingClientRect(), s = box.height / (PH * 2)
    const at = { s, left: box.left - glass.left, width: box.width, bind: box.top - glass.top + PH * s }
    const px = at.left + box.width / 2, py = at.bind, eye = EYE * s
    const near = eye - 2000, k = near / eye
    camera.position.set(px, -py, eye)
    camera.updateMatrixWorld(true)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.projectionMatrix.makePerspective((0 - px) * k, (W - px) * k, py * k, (py - H) * k, near, eye + 2000)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
    return at
  }

  // One leaf: the picture of its front (the lower page) and of its back (the upper page).
  function sheet(front, back, { card = false } = {}) {
    const tex = [front, back].map((c) => { const t = new CanvasTexture(c); t.colorSpace = NoColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); renderer.initTexture(t); return t })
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
    geo.setAttribute("uv", new Float32BufferAttribute(uv, 2))
    geo.setIndex(idx)
    const pos = geo.attributes.position.array, nor = geo.attributes.normal.array
    const mat = new ShaderMaterial({
      side: DoubleSide, lights: true,
      // The scene's lamp comes with the material (three.js's own shadow reading), so the sheet can be shaded by
      // whatever stands between it and the lamp: another leaf in the air, or its own curl.
      uniforms: { ...UniformsUtils.clone(UniformsLib.lights), front: { value: tex[0] }, back: { value: tex[1] }, over: { value: 0 }, fade: { value: 1 }, shade: { value: 0 }, slack: { value: 0 } },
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
      fragmentShader: `        uniform sampler2D front; uniform sampler2D back; uniform float over; uniform float fade; uniform float shade; uniform float slack; varying vec2 vUv; varying vec3 vN;
          #include <common>
          #include <bsdfs>
          #include <lights_pars_begin>
          #include <shadowmap_pars_fragment>
          #include <shadowmask_pars_fragment>
          // Whether the sheet (the page and its bookmark) is there at this point of it.
          float there(vec2 p, bool up) { return (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0) ? 0.0 : step(0.5, (up ? texture2D(front, p) : texture2D(back, p)).a); }
          #define A(p) there(p, up)
        void main() {
          bool up = vN.z >= 0.0;
          vec2 q = up ? vUv : vec2(vUv.x, 1.0 - vUv.y);
          vec4 c = up ? texture2D(front, q) : texture2D(back, q);
          float from = (1.0 - vUv.y) * 1.0800;   // how far from the binding, in pages
          if (c.a < 0.5) discard;
          vec3 n = normalize(vN) * (up ? 1.0 : -1.0);
          // Flat under the lamp is the page's own colour, so the sheet and the page it becomes are the same.
          float lit = 0.4 * n.y + 0.86 * n.z;
          float dark = clamp((0.86 - lit) / 0.86, 0.0, 1.0) * 0.46;
          // The leaf is bound in: where it goes into the binding it is in the fold's own shadow, deepest while it
          // is up in the air, and while it is the lower page the upper one's edge lies over its first few pixels.
          // (The photograph already carries the soft shade every page has along its binding.)
          float air = sin(3.14159265 * over);
          float fold = (1.0 - smoothstep(0.0, 0.05, from)) * 0.34 * air + (1.0 - smoothstep(0.0, 0.012, from)) * 0.42 * (1.0 - over);
          dark = 1.0 - (1.0 - dark) * (1.0 - fold);
          // A clean edge: the sheet's own outline (the page and its bookmark) is drawn as a fine dark line, so a
          // page lifted off the one beneath is plainly a separate sheet. Lying on the page it has none: the line
          // comes as the sheet leaves the paper and goes as it lands, so nothing is switched off at landing.
          vec2 w = vec2(length(vec2(dFdx(q.x), dFdy(q.x))), length(vec2(dFdx(q.y), dFdy(q.y)))) * 1.25;
          float rim = 1.0 - min(min(A(q + vec2(w.x, 0.0)), A(q - vec2(w.x, 0.0))), min(A(q + vec2(0.0, w.y)), A(q - vec2(0.0, w.y))));
          dark = 1.0 - (1.0 - dark) * (1.0 - rim * 0.5 * smoothstep(0.0, 0.12, air));
          vec3 ink = mix(c.rgb / c.a, vec3(0.141, 0.102, 0.031), dark);
          // A shadow falls on the sheet as it falls on the pages: where another leaf, or its own curl, stands
          // between it and the lamp, in the same colour and depth as on the page beneath, so a shadow running
          // from a page onto a sheet is one shadow. Only on the side turned to the lamp: the other is in its own
          // shade already.
          // Read with a margin that grows as the sheet turns edge-on to the lamp: the shadow is soft (read over a
          // small disc), and on a slope the far side of that disc lies deeper than the sheet itself, which would
          // speckle it with its own shadow.
          float open = 1.0;
          #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
            DirectionalLightShadow sun = directionalLightShadows[0];
            float cosine = max(lit, 0.12);
            open = getShadow(directionalShadowMap[0], sun.shadowMapSize, sun.shadowIntensity, sun.shadowBias - slack * sqrt(1.0 - cosine * cosine) / cosine, sun.shadowRadius, vDirectionalShadowCoord[0]);
          #endif
          float veil = (1.0 - open) * smoothstep(0.02, 0.3, lit) * shade;
          gl_FragColor = vec4(mix(ink, vec3(0.157, 0.110, 0.031), veil), fade);
        }`,
    })
    const mesh = new Mesh(geo, mat)
    mesh.frustumCulled = false
    mesh.castShadow = true; mesh.receiveShadow = true
    // The shadow is the page's and its bookmark's, not the empty room round the bookmark.
    mesh.customDepthMaterial = new MeshDepthMaterial({ depthPacking: RGBADepthPacking, map: tex[0], alphaTest: 0.5, side: DoubleSide })
    scene.add(mesh)
    const lag = card ? 0.03 : 0.27
    const me = {
      // e: how far over (0 on the lower page, 1 on the upper). forward: which way it set off, so which edge leads.
      // hand: where across the page the finger is (0 to 1); that side goes first. z: its place in the pile.
      // on: whether it is drawn (a sheet can be made ahead of time and wait).
      // fade: how much of it is there, while it gives its place back to the page it has become.
      e: 0, forward: true, hand: 0.5, twist: card ? 0 : 0.07, z: 1, on: true, fade: 1, shade: 0, slack: 0,
      place({ s, left, width, bind }) {
        mesh.visible = me.on
        if (!me.on) return
        mat.uniforms.over.value = me.e; mat.uniforms.fade.value = me.fade; mat.uniforms.shade.value = me.shade; mat.uniforms.slack.value = me.slack; mat.transparent = me.fade < 1
        // The side the finger is on goes first and the other follows: one straight slant across the page, never a
        // peak (paper does not tent). Like the binding's, the lateness is all in the middle of the turn.
        const h = (PH * s * LONG) / ROWS, tilt = (0.5 - me.hand) * 2, way = me.forward ? 1 : -1
        const late = way * me.twist * Math.abs(tilt) * Math.sin(Math.PI * me.e)
        for (let i = 0; i <= COLS; i++) {
          const x = i / COLS, q = unit(me.e - late * (tilt < 0 ? 1 - x : x))
          let Y = 0, Z = 0
          for (let j = 0; j <= ROWS; j++) {
            const v = (j * (COLS + 1) + i) * 3
            const a = bend(Math.min(1, (j / ROWS) * LONG), q, lag, way), b = bend(Math.min(1, ((j + 0.5) / ROWS) * LONG), q, lag, way)
            pos[v] = left + x * width; pos[v + 1] = -(bind + Y); pos[v + 2] = me.z + Z
            nor[v] = 0; nor[v + 1] = Math.sin(a * rad); nor[v + 2] = Math.cos(a * rad)
            Y += h * Math.cos(b * rad); Z += h * Math.sin(b * rad)
          }
        }
        geo.attributes.position.needsUpdate = true; geo.attributes.normal.needsUpdate = true
      },
      dispose() { sheets.delete(me); scene.remove(mesh); geo.dispose(); mat.dispose(); mesh.customDepthMaterial.dispose(); tex.forEach((t) => t.dispose()) },
    }
    sheets.add(me)
    return me
  }

  function draw() {
    const at = view()
    let seen = false, cast = 0
    for (const sh of sheets) {
      seen ||= sh.on
      // A sheet lying on the page throws no shadow: it gathers as the sheet leaves the paper and is gone as it lands.
      if (sh.on) { const up = Math.min(1, Math.sin(Math.PI * unit(sh.e)) / 0.16); cast = Math.max(cast, sh.fade * up * up * (3 - 2 * up)) }
    }
    const tall = PH * at.s
    // The margin a sheet reads its own shadow with: the soft edge's width on the page, as a part of the lamp's depth.
    const slack = light.shadow.radius * (Math.max(at.width, tall * 2) * 1.6 / 1024) / 3200 * 1.4
    for (const sh of sheets) { sh.shade = 0.5 * cast; sh.slack = slack; sh.place(at) }
    under.forEach((m, k) => {
      m.visible = seen; m.material.opacity = 0.5 * cast
      m.scale.set(at.width, tall, 1)
      m.position.set(at.left + at.width / 2, -(at.bind + (k ? -tall / 2 : tall / 2)), 0.5)
    })
    const reach = Math.max(at.width, tall * 2) * 0.8
    light.target.position.set(at.left + at.width / 2, -at.bind, 0)
    light.position.set(at.left + at.width / 2 + LAMP[0] * 2000, -at.bind + LAMP[1] * 2000, LAMP[2] * 2000)
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 400, far: 3600 })
    light.shadow.camera.updateProjectionMatrix()
    light.target.updateMatrixWorld()
    renderer.render(scene, camera)
  }

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); lost = true })
  canvas.addEventListener("webglcontextrestored", () => { lost = false })
  function dispose() {
    for (const sh of [...sheets]) sh.dispose()
    renderer.dispose(); renderer.forceContextLoss(); canvas.remove()
  }
  return { sheet, draw, dispose, get lost() { return lost }, get count() { return sheets.size } }
}
