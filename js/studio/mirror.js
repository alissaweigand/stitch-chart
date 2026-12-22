/* ---------- the gold mirror and its blurry, warm reflection ---------- */
// room.js calls buildMirror when buildRoom runs (this file loads after room.js, so nothing here runs at load time).
// What the mirror shows is the piece seen from the mirror: a camera at the glass looking at the piece sees its far
// side, which is exactly what a real mirror behind the piece would show. The picture is rendered small, then
// averaged down and tinted warm so it reads as old, slightly clouded glass.
const MIRROR_TINT = [0xE8 / 255, 0xD2 / 255, 0xB0 / 255];   // multiply
const MIRROR_DIM = 0.78;                                      // "slightly dark"

// rate limit per quality: full up to 10 refreshes a second, phone 4
function mirrorInterval(quality){ return quality === 'phone' ? 250 : 100; }

function mirrorRig(THREE, renderer, quality, centre, w, h, glassMesh){
  const px = quality === 'phone' ? 128 : 256;               // height of the render target
  const tw = Math.max(16, Math.round(px * w / h));
  const target = new THREE.WebGLRenderTarget(tw, px, {depthBuffer: true});
  // the blurred copy is much smaller; its linear filtering adds to the softness
  const blurH = Math.round(px / 5), blurW = Math.max(8, Math.round(tw / 5));
  const blurTarget = new THREE.WebGLRenderTarget(blurW, blurH, {depthBuffer: false});
  blurTarget.texture.minFilter = blurTarget.texture.magFilter = THREE.LinearFilter;
  const cam = new THREE.PerspectiveCamera(40, w / h, 1, 2500);
  // one big triangle that covers the screen; samples the source in a 5 x 5 spread
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: {src: {value: target.texture}, step: {value: new THREE.Vector2(3 / tw, 3 / px)}, tint: {value: new THREE.Vector3(MIRROR_TINT[0] * MIRROR_DIM, MIRROR_TINT[1] * MIRROR_DIM, MIRROR_TINT[2] * MIRROR_DIM)}},
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D src; uniform vec2 step; uniform vec3 tint; varying vec2 vUv;' +
      'void main(){ vec3 c = vec3(0.0); float n = 0.0; for(int i = -2; i <= 2; i++) for(int j = -2; j <= 2; j++){ c += texture2D(src, vUv + vec2(float(i), float(j)) * step).rgb; n += 1.0; }' +
      'gl_FragColor = vec4(c / n * tint, 1.0); }',
    depthTest: false, depthWrite: false});
  const quad = new THREE.Mesh(tri, mat); quad.frustumCulled = false;
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const quadCam = new THREE.Camera();
  let last = -Infinity;
  const rig = {target, blurTarget, texture: blurTarget.texture,
    // returns true when it drew; false when it was too soon (the rate limit) or the glass is missing
    refresh(scene, look, force){
      const now = performance.now();
      if(!force && now - last < mirrorInterval(quality)) return false;
      last = now;
      cam.position.set(centre[0], centre[1], centre[2] + 2);   // just in front of the glass
      cam.lookAt(look[0], look[1], look[2]); cam.updateMatrixWorld(true);
      const prevRT = renderer.getRenderTarget(), prevShadow = renderer.shadowMap.autoUpdate, vis = glassMesh && glassMesh.visible;
      renderer.shadowMap.autoUpdate = false;                  // reuse the last shadow maps; not worth a pass
      if(glassMesh) glassMesh.visible = false;
      renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, cam);
      renderer.setRenderTarget(blurTarget); renderer.render(quadScene, quadCam);
      renderer.setRenderTarget(prevRT);
      renderer.shadowMap.autoUpdate = prevShadow;
      if(glassMesh) glassMesh.visible = vis;
      if(window.studioDebug) studioDebug.mirrorRefreshes++;
      return true;
    },
    dispose(){ target.dispose(); blurTarget.dispose(); tri.dispose(); mat.dispose(); }};
  return rig;
}

// ornate oval gold frame: a flat rim, an inner ring, beads round the edge, a scroll crest on top
function goldFrame(THREE, w, h, mat){
  const gr = new THREE.Group(), rx = w / 2 + 3, ry = h / 2 + 3;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.12, 12, 64), mat); rim.scale.set(rx, ry, 9); gr.add(rim);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05, 8, 64), mat); inner.scale.set(w / 2 + 0.2, h / 2 + 0.2, 7); inner.position.z = 0.5; gr.add(inner);
  const n = 40, beads = new THREE.InstancedMesh(new THREE.SphereGeometry(1.25, 8, 6), mat, n), m4 = new THREE.Matrix4();
  for(let i = 0; i < n; i++){ const a = i / n * Math.PI * 2; m4.makeTranslation(Math.cos(a) * (rx + 2.6), Math.sin(a) * (ry + 2.6), 0.6); beads.setMatrixAt(i, m4); }
  gr.add(beads);
  for(const s of [-1, 1]){                                                  // two curled scrolls and a finial
    const sc = new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 8, 24, Math.PI * 1.5), mat); sc.scale.set(5, 5, 4);
    sc.position.set(s * 6, ry + 7, 0.5); sc.rotation.z = s > 0 ? Math.PI * 0.25 : Math.PI * 0.75; gr.add(sc);   // curl outwards
  }
  const fin = new THREE.Mesh(new THREE.SphereGeometry(3, 12, 10), mat); fin.position.set(0, ry + 8, 0.5); gr.add(fin);
  gr.userData.beads = beads;
  return gr;
}

// glass oval facing +z in its gold frame, sized and placed by studioPlan(...).mirror
function buildMirror(THREE, renderer, quality, plan){
  const {centre, w: mw, h: mh} = plan.mirror;
  const group = new THREE.Group(); group.name = 'mirrorGroup';
  const gold = new THREE.MeshStandardMaterial({color: 0xC9A24A, metalness: 0.65, roughness: 0.38, emissive: 0x2A1E08});
  const glassMat = new THREE.MeshStandardMaterial({color: 0x3A2A1A, roughness: 0.25, metalness: 0.4});
  const glass = new THREE.Mesh(new THREE.CircleGeometry(1, 48), glassMat);
  glass.name = 'mirror'; glass.scale.set(mw / 2, mh / 2, 1); glass.position.set(...centre); group.add(glass);
  const frame = goldFrame(THREE, mw, mh, gold); frame.name = 'mirrorFrame'; frame.position.set(centre[0], centre[1], centre[2] - 0.5); group.add(frame);
  const rig = mirrorRig(THREE, renderer, quality, centre, mw, mh, glass);
  const mirror = {centre, w: mw, h: mh, mesh: glass, target: rig.target,
    refresh(scene, look, force){
      const drew = rig.refresh(scene, look, force);
      if(drew && !glassMat.emissiveMap){ glassMat.emissiveMap = rig.texture; glassMat.emissive.set(0xFFF4E0); glassMat.emissiveIntensity = 0.95; glassMat.color.set(0x0A0705); glassMat.needsUpdate = true; }
      return drew;
    }};
  const dispose = () => {
    group.traverse(o => { if(o.geometry) o.geometry.dispose(); if(o.isInstancedMesh) o.dispose(); });
    gold.dispose(); glassMat.dispose(); rig.dispose(); group.clear();
  };
  return {group, mirror, dispose};
}
