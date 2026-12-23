/* ---------- the gold mirror and its softly blurred, warm reflection ---------- */
// room.js calls buildMirror when buildRoom runs (this file loads after room.js, so nothing here runs at load time).
// What the mirror shows is the piece seen from the mirror: a camera at the glass looking at the piece sees its far
// side. The picture is flipped left to right, as a real mirror does, and blurred and tinted warm as the glass is
// drawn, so it reads as old, slightly clouded glass.
const MIRROR_TINT = 0xEFDFC2, MIRROR_SHEEN = 0xFFC27A;
const MIRROR_BLUR = 2.2;                                      // cm on the glass: stays very light however big the mirror is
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
      stretch: {value: h / w}, spread: {value: MIRROR_BLUR / h}},
    vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D src; uniform vec3 tint, sheen; uniform float stretch, spread; varying vec2 v;
      void main(){
        vec2 u = vec2(1.0 - v.x, v.y);                       // left stays left
        vec3 c = vec3(0.0);
        for(int i = 0; i < 48; i++){                         // taps on a spiral: an even, soft blur
          float a = float(i) * 2.39996, r = sqrt((float(i) + 0.5) / 48.0) * spread;
          c += texture2D(src, u + vec2(cos(a) * stretch, sin(a)) * r).rgb;
        }
        c = c / 48.0 * tint + 0.012 * tint;                  // never pitch black: old glass is a little milky
        vec2 q = abs(v - 0.5) * 2.0; float e = pow(pow(q.x, 4.0) + pow(q.y, 4.0), 0.25); c *= 1.0 - 0.5 * e * e * e * e;   // darker towards the rim
        // the room behind the viewer: warmer towards the top, and the window's soft light on the left
        c += sheen * 0.022 * smoothstep(0.0, 1.0, v.y);
        vec2 p = (v - vec2(0.2, 0.72)) / vec2(0.1, 0.17);
        float pane = smoothstep(1.3, 0.5, max(abs(p.x), abs(p.y))) * (0.45 + 0.55 * smoothstep(0.06, 0.18, abs(p.x))) * (0.45 + 0.55 * smoothstep(0.06, 0.18, abs(p.y)));
        c += sheen * pane * 0.11;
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

// a rounded rectangle w x h round the origin, corner radius r, as a closed path
function mirrorOutline(THREE, w, h, r){
  const s = new THREE.Shape(), x = w / 2, y = h / 2;
  s.moveTo(0, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -Math.PI / 2, 0); s.lineTo(x, y - r);
  s.absarc(x - r, y - r, r, 0, Math.PI / 2); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI);
  s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5); s.lineTo(0, -y);
  return s;
}
const mirrorRadius = w => w * 0.16;

// ornate gold frame round glass w x h: three mouldings, a row of pearls, two rows of carved leaves and a
// shell and scroll crest on top. It reaches 7 past the glass, and the crest 12 above.
// The pieces are small on screen, so they have few sides: the frame has a drawing budget of its own.
function goldFrame(THREE, w, h, quality, mat){
  const phone = quality === 'phone', R = mirrorRadius(w), parts = [];
  const q = new THREE.Object3D();
  const place = (geo, x, y, z, sx = 1, sy = 1, sz = 1, turn = 0) => {
    q.position.set(x, y, z); q.scale.set(sx, sy, sz); q.rotation.set(0, 0, turn); q.updateMatrix();
    parts.push(geo.clone().applyMatrix4(q.matrix));
  };
  const pearl = new THREE.SphereGeometry(1, phone ? 5 : 6, phone ? 4 : 5), leaf = new THREE.SphereGeometry(1, phone ? 6 : 8, phone ? 4 : 6);
  const tube = (pts, closed, steps, r) => parts.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'centripetal'), steps, r, phone ? 6 : 8, closed));
  const ring = grow => mirrorOutline(THREE, w + 2 * grow, h + 2 * grow, R + grow);
  for(const [grow, r, z] of [[0.6, 1, 1.4], [3.4, 2.3, 0.2], [6.2, 0.9, 1.6]])
    tube(ring(grow).getSpacedPoints(100).slice(1).map(p => new THREE.Vector3(p.x, p.y, z)), true, phone ? 100 : 150, r);

  const beads = ring(1.9), pearls = Math.round(beads.getLength() / (phone ? 4 : 3.4));
  for(let i = 0; i < pearls; i++){ const p = beads.getPointAt(i / pearls); place(pearl, p.x, p.y, 2, 0.65, 0.65, 0.65); }
  for(const s of [0, 1]){
    const path = ring(3.5 + s * 2), n = Math.round(path.getLength() / (phone ? 6.5 : 6));
    for(let i = 0; i < n; i++){
      const p = path.getPointAt(i / n), t = path.getTangentAt(i / n);
      place(leaf, p.x, p.y, 2 + s * 0.2, 2.5, 0.95, 1.1, Math.atan2(t.y, t.x) + (s ? -0.6 : 0.6));
    }
  }

  // a spiral of gold wire that tightens inwards
  const curl = (cx, cy, dir, size, from) => {
    const pts = [];
    for(let i = 0; i <= 40; i++){
      const t = i / 40, a = from + dir * t * Math.PI * 2.6, r = size * (1 - t * 0.82);
      pts.push(new THREE.Vector3(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2.8 + t));
    }
    tube(pts, false, phone ? 30 : 40, size * 0.17);
  };
  // the crest: two curls, a fan of shell ribs and a boss
  const y = h / 2 + 7.4;
  curl(-4.4, y, -1, 3.8, 0); curl(4.4, y, 1, 3.8, Math.PI);
  for(let i = -3; i <= 3; i++){ const a = i * 0.34; place(leaf, Math.sin(a) * 2.2, y + Math.cos(a) * 2.2, 3, 0.55, 2.2, 1.2, -a); }
  place(leaf, 0, y, 3.8, 1.5, 1.5, 1.5);

  pearl.dispose(); leaf.dispose();
  return new THREE.Mesh(mirrorMerge(THREE, parts), mat);
}

// the frame's soft shadow on the wall behind it, down and to the right of the light from the window
function mirrorShadow(THREE, w, h){
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  fade.addColorStop(0, 'rgba(0,0,0,0.75)'); fade.addColorStop(0.55, 'rgba(0,0,0,0.6)'); fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128);
  const map = new THREE.CanvasTexture(c);
  return new THREE.Mesh(new THREE.PlaneGeometry(w * 1.55, h * 1.35),
    new THREE.MeshBasicMaterial({map, transparent: true, depthWrite: false}));
}

// rounded glass facing +z in its gold frame, sized and placed by studioPlan(...).mirror
function buildMirror(THREE, renderer, quality, plan){
  const {centre, w: mw, h: mh} = plan.mirror;
  const group = new THREE.Group(); group.name = 'mirrorGroup';
  const rig = mirrorRig(THREE, renderer, quality, centre, mw, mh, group);
  const flat = new THREE.ShapeGeometry(mirrorOutline(THREE, mw, mh, mirrorRadius(mw)), 8), at = flat.attributes.position, uv = flat.attributes.uv;
  for(let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / mw + 0.5, at.getY(i) / mh + 0.5);
  const glass = new THREE.Mesh(flat, mirrorGlass(THREE, rig.target.texture, mw, mh));
  glass.name = 'mirror'; glass.position.set(...centre); group.add(glass);
  const gold = studioGold(THREE, renderer, {envMapIntensity: 1.5, roughness: 0.28});
  const frame = goldFrame(THREE, mw, mh, quality, gold); frame.name = 'mirrorFrame';
  frame.position.set(centre[0], centre[1], centre[2] - 0.5); group.add(frame);
  const shadow = mirrorShadow(THREE, mw, mh); shadow.name = 'mirrorShadow';
  shadow.position.set(centre[0] + 3, centre[1] - 6, centre[2] - 6.5); group.add(shadow);   // the wall is 8 behind the glass
  const mirror = {centre, w: mw, h: mh, mesh: glass, target: rig.target, refresh: rig.refresh};
  const dispose = () => {
    for(const m of [glass, frame, shadow]){ m.geometry.dispose(); disposeMaterial(m.material); }
    rig.dispose(); group.clear();                             // the gold's environment picture is shared, so it stays
  };
  return {group, mirror, dispose};
}
