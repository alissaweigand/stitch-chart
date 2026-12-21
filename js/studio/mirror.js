/* ---------- the mirror's blurry, warm reflection ---------- */
// Lane 2 (Task 2). room.js calls these when buildRoom runs (this file loads after room.js, so nothing here runs at load time).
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
