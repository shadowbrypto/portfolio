// What a turning page is drawn with, in the book on the desk (turner.js) and in the one on a phone (sheet.js): meshes
// that take the shape their leaves have (leaf.js), one lamp, and a soft shadow on the pages under them, on the desk and
// on one another. A page's own HTML is photographed onto its sheet, so what turns is what was read. three.js (MIT).
// The two books differ in how they lie, and say so: where a point of a leaf is on the screen, and where the pages lie.
import {
  WebGLRenderer, Scene, Camera, Mesh, BufferGeometry, Float32BufferAttribute, ShaderMaterial, MeshBasicMaterial,
  PlaneGeometry, DirectionalLight, CanvasTexture, NoColorSpace, DoubleSide, UniformsLib, UniformsUtils,
} from "three"

const SHADOW = 0.42                      // how dark a shadow is at its firmest

// A shadow read over a small disc, "wide" across in the map, so that its edge is soft and without grain. thrifty: where
// the rim of the disc is all in the light, or all in the shade, so is the rest of it.
const soft = (thrifty) => `
  float soften(vec3 at, vec2 wide) {
    if (at.x <= 0.0 || at.x >= 1.0 || at.y <= 0.0 || at.y >= 1.0 || at.z >= 1.0) return 1.0;
    float phi = interleavedGradientNoise(gl_FragCoord.xy) * 6.2831853, open = 0.0;
    ${thrifty ? `for (int i = 12; i < 16; i++) open += texture(directionalShadowMap[0], vec3(at.xy + vogelDiskSample(i, 16, phi) * wide, at.z));
    if (open < 0.001) return 0.0;
    if (open > 3.999) return 1.0;` : ""}
    for (int i = 0; i < ${thrifty ? 12 : 16}; i++) open += texture(directionalShadowMap[0], vec3(at.xy + vogelDiskSample(i, 16, phi) * wide, at.z));
    return open / 16.0;
  }`

// A shadow, on a pile of pages or on the desk. It is firm where the sheet is close to what it falls on and grows wider
// and paler as the sheet stands higher: near the spine, where the sheet is bound, always firm; further out as soft as
// the sheet is high there.
const catcherMaterial = (SOFT, axis) => new ShaderMaterial({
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
      vX = worldPosition.${axis};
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

// lay: how the book lies.
//   cols, rows: how finely a sheet is divided, across the screen and down it.
//   lamp: which way the light comes from.
//   axis: the way a leaf runs from the spine, "x" or "y"; from: how far a point of the sheet is from the spine, in
//     pages, and turned: where a point of it is on its back's photograph (both in the shader's words, from vUv);
//   fold: more shade where the leaf goes into the spine (in the shader's words), if any.
//   view(): where the book is on the screen now: { x, y: the middle of the spine; span: a page's length from the spine;
//     tall: its size along it; s: a book pixel; reach: how far round the spine shadows are worked out }, and the eye is set.
//   shape(sheet, at, pos, nor): the places and the up of every point of a sheet.
//   beds(at): the piles of pages and the desk, as { name: { x, y, w, h, z, desk } } (z null: nothing lies there).
//   ratio(W, H): how many pixels are drawn for each of the screen's own.
export function createStage(canvas, lay, { onLost = () => {} } = {}) {
  const { cols: COLS, rows: ROWS, lamp: LIGHT } = lay, SOFT = soft(lay.thrifty)
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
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
  const flat = (material, order) => { const m = new Mesh(new PlaneGeometry(1, 1), material); m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m); return m }
  const under = {}, block = {}
  const sheets = new Set(), spare = []
  let wide = 0, high = 0, lost = false

  // The size of the glass, and an eye above it: over px, py, "far" above the desk.
  function look(W, H, px, py, far, near, deep) {
    if (W !== wide || H !== high) { wide = W; high = H; renderer.setPixelRatio(lay.ratio(W, H)); renderer.setSize(W, H, false) }
    const k = near / far
    camera.position.set(px, -py, far)
    camera.updateMatrixWorld(true)
    camera.matrixWorldInverse.copy(camera.matrixWorld).invert()
    camera.projectionMatrix.makePerspective((0 - px) * k, (W - px) * k, py * k, (py - H) * k, near, deep)
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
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
    const most = lay.skins || 12
    if (skins.size > most) for (const [k, old] of skins) { if ([...sheets].some((sh) => sh.wears(old))) continue; old.dispose(); skins.delete(k); if (skins.size <= most) break }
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
      uniforms: { ...UniformsUtils.clone(UniformsLib.lights), front: { value: null }, back: { value: null }, lamp: { value: LIGHT.map((c) => c / Math.hypot(...LIGHT)) }, air: { value: 0 }, over: { value: 0 }, fade: { value: 1 }, shade: { value: 0 }, slack: { value: 0 } },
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
      fragmentShader: `uniform sampler2D front; uniform sampler2D back; uniform vec3 lamp; uniform float air; uniform float over; uniform float fade; uniform float shade; uniform float slack; varying vec2 vUv; varying vec3 vN;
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
          vec2 q = up ? vUv : ${lay.turned};
          vec4 c = up ? texture2D(front, q) : texture2D(back, q);
          if (c.a < 0.5) discard;
          vec3 n = normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0);
          // Flat under the lamp is the page's own colour, so the sheet and the page it becomes are the same.
          float dark = clamp((lamp.z - dot(n, lamp)) / lamp.z, 0.0, 1.0) * 0.46;
          // The leaf is bound in: where it goes into the spine it stands between the two piles, in their shade,
          // deepest while it is up in the air and none at all when it lies.
          float from = ${lay.from};
          dark = 1.0 - (1.0 - dark) * (1.0 - (1.0 - smoothstep(0.0, 0.085, from)) * 0.36 * air);
          ${lay.fold ? `dark = 1.0 - (1.0 - dark) * (1.0 - ${lay.fold});` : ""}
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
      // air: how far off the paper it is (none lying on either pile). over: how far it has got from the one pile (0) to
      // the other (1). fade: how much of it is there, while it takes its page's place and gives it back.
      leaf: null, fan: 0.2, z: 0, air: 0, over: 0, fade: 1, shade: 0, slack: 0,
      // Where its outer corner is, in pages: what a hand holds. The book that lies there says how it is measured.
      corner: { x: 1, y: 1, z: 0 },
      wears: (t) => sheets.has(me) && (mat.uniforms.front.value === t || mat.uniforms.back.value === t),
      dress(front, back) { mat.uniforms.front.value = mesh.customDepthMaterial.uniforms.skin.value = skin(front); mat.uniforms.back.value = skin(back) },
      place(at) {
        mesh.visible = !!me.leaf
        if (!me.leaf) return
        mat.uniforms.air.value = me.air; mat.uniforms.over.value = me.over; mat.uniforms.fade.value = me.fade; mat.uniforms.shade.value = me.shade; mat.uniforms.slack.value = me.slack; mat.transparent = me.fade < 1
        // A sheet that is only partly there (taking its page's place, or giving it back) or lies flat throws no shadow
        // of its own: it would fall on the page right under it and be seen through the sheet, as a page that goes dark.
        mesh.castShadow = trial || (me.fade === 1 && me.air > 0)
        lay.shape(me, at, pos, nor)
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
    Object.assign(me, { leaf: null, fan: 0.2, z: 0, air: 0, over: 0, fade: 1 })
    return me
  }

  let last, trial = false
  function draw(piles = last) {
    last = piles
    if (lost) return
    const at = lay.view(look)
    let cast = 0, top = 0
    for (const sh of sheets) {
      if (!sh.leaf) continue
      // A sheet lying on the page throws no shadow: it gathers as the sheet leaves the paper and is gone as it lands.
      const up = Math.min(1, sh.air / 0.1)
      cast = Math.max(cast, sh.fade * up * up * (3 - 2 * up)); top = Math.max(top, sh.leaf.top)
    }
    const cam = light.shadow.camera, { reach, x, y } = at, deep = 3000
    // The margin a sheet reads its own shadow with: the soft edge's width on the page, as a part of the lamp's depth.
    const slack = light.shadow.radius * (reach * 2 / 1024) / deep * 1.4
    for (const sh of sheets) { sh.shade = SHADOW * cast; sh.slack = slack; sh.place(at) }
    for (const [name, bed] of Object.entries(lay.beds(at, piles || {}))) {
      const m = under[name] ||= flat(catcherMaterial(SOFT, lay.axis), -1), u = m.material.uniforms
      m.visible = (cast > 0 || trial) && bed.z != null
      u.strength.value = SHADOW * cast; u.soft.value = Math.min(1, top); u.spine.value = lay.axis === "x" ? x : -y; u.span.value = at.span
      m.scale.set(bed.w, bed.h, 1); m.position.set(bed.x, -bed.y, (bed.z || 0) + (bed.desk ? 0.2 : 0.5))
      if (bed.desk) continue
      const b = block[name] ||= flat(new MeshBasicMaterial({ colorWrite: false }), -2)
      b.visible = m.visible; b.scale.copy(m.scale); b.position.copy(m.position); b.position.z -= 0.3
    }
    light.target.position.set(x, -y, 0)
    light.position.set(x + LIGHT[0] * 2000, -y + LIGHT[1] * 2000, LIGHT[2] * 2000)
    Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach, near: 500, far: 500 + deep })
    cam.updateProjectionMatrix()
    light.target.updateMatrixWorld()
    renderer.render(scene, camera)
  }

  // ---- The photographs ----
  // One is kept until its page changes, so a turn does not wait for it to be taken: for each leaf { front, back }, each
  // { page, canvas }. lay.copy(leaf, back) gives a page as it is now, ready to be photographed, and lay.shoot takes it.
  const kept = new Map(), taking = new Map(), old = new Set()
  async function take(leaf, back) {
    const shell = lay.copy(leaf, back)
    // Whether the page has changed is told from the page alone. Its styles, fonts and pictures are hundreds of thousands
    // of letters long: they are put in only when a new photograph has to be taken.
    const page = shell.outerHTML, key = back ? "back" : "front", mine = kept.get(leaf) || kept.set(leaf, {}).get(leaf)
    if (mine[key]?.page === page) return mine[key].canvas
    const canvas = await lay.shoot(shell, back)
    mine[key] = { page, canvas }
    return canvas
  }
  // One photograph of a side at a time: asked for again while it is being taken, it is the same one.
  function photograph(leaf, back) {
    const now = taking.get(leaf) || taking.set(leaf, {}).get(leaf), key = back ? "back" : "front"
    return now[key] ||= take(leaf, back).finally(() => { now[key] = null })
  }
  // The sheet for a leaf: at once if its photographs are there and still true, else as soon as they have been taken.
  function sheet(leaf) {
    const mine = kept.get(leaf)
    if (mine?.front && mine.back && !old.has(leaf)) return dressed(mine.front.canvas, mine.back.canvas)
    return Promise.all([photograph(leaf, false), photograph(leaf, true)]).then(([front, back]) => { old.delete(leaf); return dressed(front, back) })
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
  // changed: a page is not what its photograph shows any more (no leaf: none of them are).
  const changed = (leaf) => { if (leaf != null) old.add(leaf); else { for (const l of kept.keys()) old.add(l) } }
  return { sheet, draw, warm, dispose, changed }
}
