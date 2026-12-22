/* ---------- the gold mirror and its blurry, warm reflection ---------- */
// room.js calls buildMirror when buildRoom runs (this file loads after room.js, so nothing here runs at load time).
// What the mirror shows is the piece seen from the mirror: a camera at the glass looking at the piece sees its far
// side. The picture is flipped left to right, as a real mirror does, and blurred and tinted warm as the glass is
// drawn, so it reads as old, slightly clouded glass.
const MIRROR_TINT = 0xEFDFC2, MIRROR_SHEEN = 0xFFC27A;
const MIRROR_FOV = 52;                                        // wide enough for a whole sweater with room around it

// rate limit per quality: full up to 10 refreshes a second, phone 4
function mirrorInterval(quality){ return quality === 'phone' ? 250 : 100; }

function mirrorRig(THREE, renderer, quality, centre, w, h, hidden){
  const px = quality === 'phone' ? 128 : 256;               // height of the render target
  const target = new THREE.WebGLRenderTarget(Math.max(16, Math.round(px * w / h)), px, {depthBuffer: true});
  target.texture.colorSpace = THREE.SRGBColorSpace;         // keeps the dark room free of banding in 8 bits
  const cam = new THREE.PerspectiveCamera(MIRROR_FOV, w / h, 1, 2500);
  let last = -Infinity;
  return {target,
    // returns true when it drew; false when it was too soon (the rate limit)
    refresh(scene, look, force){
      const now = performance.now();
      if(!force && now - last < mirrorInterval(quality)) return false;
      last = now;
      cam.position.set(centre[0], centre[1], centre[2] + 2);   // just in front of the glass
      cam.lookAt(look[0], look[1], look[2]); cam.updateMatrixWorld(true);
      const prevRT = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate, vis = hidden.visible;
      renderer.shadowMap.autoUpdate = false;                  // reuse the last shadow maps; not worth a pass
      hidden.visible = false;                                 // the mirror never shows itself
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(prevRT);
      renderer.shadowMap.autoUpdate = prevShadow;
      hidden.visible = vis;
      if(window.studioDebug) studioDebug.mirrorRefreshes++;
      return true;
    },
    dispose(){ target.dispose(); }};
}

function mirrorGlass(THREE, texture, w, h){
  return new THREE.ShaderMaterial({
    uniforms: {src: {value: texture}, tint: {value: new THREE.Color(MIRROR_TINT)}, sheen: {value: new THREE.Color(MIRROR_SHEEN)},
      stretch: {value: h / w}},
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D src; uniform vec3 tint, sheen; uniform float stretch; varying vec2 v;
      void main(){
        vec2 u = vec2(1.0 - v.x, v.y);                       // left stays left
        vec3 c = vec3(0.0);
        for(int i = 0; i < 48; i++){                         // taps on a spiral: an even, soft blur
          float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 48.0) * 0.028;
          c += texture2D(src, u + vec2(cos(a) * stretch, sin(a)) * r).rgb;
        }
        c = c / 48.0 * tint + 0.012 * tint;                  // never pitch black: old glass is a little milky
        float e = length(v - 0.5) * 2.0; c *= 1.0 - 0.55 * e * e * e;   // darker towards the rim
        float s = smoothstep(0.1, 0.0, abs(v.x * 0.8 + v.y * 0.5 - 0.55)) + 0.6 * smoothstep(0.045, 0.0, abs(v.x * 0.8 + v.y * 0.5 - 0.76));
        gl_FragColor = vec4(c + sheen * s * 0.025, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`});
}

// Joins still, indexed shapes into one, so the whole carved frame costs a single draw call.
function mirrorMerge(THREE, parts){
  const position = [], normal = [], index = [];
  for(const g of parts){
    const base = position.length / 3, p = g.attributes.position.array, n = g.attributes.normal.array;
    for(let i = 0; i < p.length; i++){ position.push(p[i]); normal.push(n[i]); }
    for(const i of g.index.array) index.push(base + i);
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setIndex(index);
  return out;
}

// ornate oval gold frame round glass w x h: three mouldings, a row of pearls, two rows of carved leaves,
// a shell and scroll crest above and below, and a pair of curls at each side.
// It reaches at most 8 past the glass at the sides, 12 above and 10 below.
function goldFrame(THREE, w, h, quality, mat){
  const phone = quality === 'phone', rx = w / 2, ry = h / 2, parts = [];
  const q = new THREE.Object3D();
  const place = (geo, x, y, z, sx = 1, sy = 1, sz = 1, turn = 0) => {
    q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.rotation.set(0, 0, turn); q.updateMatrix();
    parts.push(geo.applyMatrix4(q.matrix));
  };
  const ball = new THREE.SphereGeometry(1, phone ? 7 : 10, phone ? 5 : 8);
  const tube = (pts, closed, steps, r) => parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), steps, r, phone ? 7 : 12, closed));

  const oval = (grow, r, z) => {
    const pts = new THREE.EllipseCurve(0, 0, rx + grow, ry + grow).getSpacedPoints(120).slice(1).map(p => new THREE.Vector3(p.x, p.y, z));
    tube(pts, true, phone ? 96 : 160, r);
  };
  oval(0.6, 1, 1.4); oval(3.4, 2.3, 0.2); oval(6.2, 0.9, 1.6);

  const pearls = 86;
  for(let i = 0; i < pearls; i++){ const t = i / pearls * Math.PI * 2; place(ball.clone(), Math.cos(t) * (rx + 1.9), Math.sin(t) * (ry + 1.9), 2, 0.65, 0.65, 0.65); }

  const leaves = 52;
  for(let i = 0; i < leaves; i++){
    const t = i / leaves * Math.PI * 2, along = Math.atan2(ry * Math.cos(t), -rx * Math.sin(t));
    for(const s of [0, 1]){
      const out = 3.5 + s * 2;
      place(ball.clone(), Math.cos(t) * (rx + out), Math.sin(t) * (ry + out), 2 + s * 0.2, 2.5, 0.95, 1.1, along + (s ? -0.6 : 0.6));
    }
  }

  // a spiral of gold wire that tightens inwards
  const curl = (cx, cy, dir, size, from) => {
    const pts = [];
    for(let i = 0; i <= 40; i++){
      const t = i / 40, a = from + dir * t * Math.PI * 2.6, r = size * (1 - t * 0.82);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.8 + t));
    }
    tube(pts, false, phone ? 36 : 60, size * 0.17);
  };
  // crest above (s = 1) and its smaller partner below: two curls, a fan of shell ribs and a boss
  for(const [s, y, size, rib] of [[1, ry + 7.4, 3.8, 2.2], [-1, -ry - 6.6, 2.7, 1.55]]){
    curl(-size * 1.15, y, -1, size, 0); curl(size * 1.15, y, 1, size, Math.PI);
    for(let i = -3; i <= 3; i++){
      const a = i * 0.34;
      place(ball.clone(), Math.sin(a) * rib, y + s * Math.cos(a) * rib, 3, rib * 0.25, rib, 1.2, -s * a);
    }
    place(ball.clone(), 0, y, 3.8, rib * 0.7, rib * 0.7, rib * 0.7);
  }
  for(const s of [-1, 1]){ curl(s * (rx + 4.8), 2.5, s, 2.6, Math.PI / 2); curl(s * (rx + 4.8), -2.5, -s, 2.6, -Math.PI / 2); }

  ball.dispose();
  return new THREE.Mesh(mirrorMerge(THREE, parts), mat);
}

// the frame's soft shadow on the wall behind it, down and to the right of the light from the window
function mirrorShadow(THREE, w, h){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,0.75)'); fade.addColorStop(0.55, 'rgba(0,0,0,0.6)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c);
  return new THREE.Mesh(new THREE.PlaneGeometry(w * 1.9, h * 1.65),
    new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false}));
}

// glass oval facing +z in its gold frame, sized and placed by studioPlan(...).mirror
function buildMirror(THREE, renderer, quality, plan){
  const {centre, w: mw, h: mh} = plan.mirror;
  const group = new THREE.Group(); group.name = 'mirrorGroup';
  const rig = mirrorRig(THREE, renderer, quality, centre, mw, mh, group);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1, 96), mirrorGlass(THREE, rig.target.texture, mw, mh));
  glass.name = 'mirror'; glass.scale.set(mw / 2, mh / 2, 1); glass.position.set(...centre); group.add(glass);
  const gold = studioGold(THREE, renderer, {envMapIntensity: 1.5, roughness: 0.28});
  const frame = goldFrame(THREE, mw, mh, quality, gold); frame.name = 'mirrorFrame';
  frame.position.set(centre[0], centre[1], centre[2] - 0.5); group.add(frame);
  const shadow = mirrorShadow(THREE, mw, mh); shadow.name = 'mirrorShadow';
  shadow.position.set(centre[0] + 3, centre[1] - 6, centre[2] - 6.5); group.add(shadow);   // the wall is 8 behind the glass
  const mirror = {centre, w: mw, h: mh, mesh: glass, target: rig.target, refresh: rig.refresh};
  const dispose = () => {
    for(const m of [glass, frame, shadow]){ m.geometry.dispose(); if(m.material.map) m.material.map.dispose(); m.material.dispose(); }
    rig.dispose(); group.clear();                             // the gold's environment picture is shared, so it stays
  };
  return {group, mirror, dispose};
}
