/* ---------- the finish on the studio's picture ---------- */
// The scene is drawn in linear light into an off-screen picture, the brightest spots are blurred into a gentle
// glow, the room far behind the piece is softened a touch, and one last pass grades it warm, darkens the edges
// and maps it to the screen. At the start of the move the grade, edges and glow are off (studioFlat, handoff.js).
const STUDIO_SLOW_MS = 40;   // a phone whose typical first frames take longer than this goes without the glow and the blur
const STUDIO_BLUR = 0.0007;  // blur radius as a share of the picture's height: very light

// how blurred a pixel is, 0 sharp .. 1, from how far behind the piece it lies
const STUDIO_COC = 'uniform sampler2D depth; uniform float near, far, start, amount;\n' +
  'float coc(vec2 uv){ float z = texture2D(depth, uv).x * 2.0 - 1.0; float d = 2.0 * near * far / (far + near - z * (far - near));\n' +
  '  return smoothstep(start, start + 60.0, d) * amount; }\n';

function createPost(THREE, renderer, scene, camera, quality){
  const phone = quality === 'phone';
  const target = (samples, depth) => new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType, samples, depthBuffer: depth});
  const sceneRT = target(phone ? 0 : 4, true), a = target(0, false), b = target(0, false);   // a, b: quarter size, for the glow
  sceneRT.depthTexture = new THREE.DepthTexture(1, 1);
  const c = target(0, false), d = target(0, false);   // half size, for the soft background
  // one triangle that covers the screen
  const tri = new THREE.BufferGeometry();
  tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  tri.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
  const pass = (uniforms, body) => new THREE.ShaderMaterial({uniforms, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vUv;\n' + body});

  // only light well above the wool's brightness glows: the window, the lamps and glints on the gold
  const bright = pass({src: {value: sceneRT.texture}, texel: {value: new THREE.Vector2()}},
    'uniform sampler2D src; uniform vec2 texel;\n' +
    'void main(){ vec3 c = vec3(0.0); for(int i = 0; i < 4; i++) c += texture2D(src, vUv + texel * vec2(i < 2 ? -1.0 : 1.0, mod(float(i), 2.0) * 2.0 - 1.0)).rgb; c *= 0.25;\n' +
    '  float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); gl_FragColor = vec4(min(c * smoothstep(0.75, 1.5, l), vec3(4.0)), 1.0); }');
  const blur = pass({src: {value: null}, step: {value: new THREE.Vector2()}},
    'uniform sampler2D src; uniform vec2 step;\n' +
    'void main(){ vec3 c = texture2D(src, vUv).rgb * 0.227;\n' +
    '  c += (texture2D(src, vUv + step * 1.385).rgb + texture2D(src, vUv - step * 1.385).rgb) * 0.316;\n' +
    '  c += (texture2D(src, vUv + step * 3.231).rgb + texture2D(src, vUv - step * 3.231).rgb) * 0.070;\n' +
    '  gl_FragColor = vec4(c, 1.0); }');
  // the background blur: each pixel carries its colour times how blurred it is, so sharp things never bleed outwards
  const dof = () => ({depth: {value: sceneRT.depthTexture}, near: {value: 1}, far: {value: 100}, start: {value: 300}, amount: {value: 0}});
  const pick = pass(Object.assign({src: {value: sceneRT.texture}}, dof()), 'uniform sampler2D src;\n' + STUDIO_COC +
    'void main(){ float k = coc(vUv); gl_FragColor = vec4(texture2D(src, vUv).rgb * k, k); }');
  const soft = pass({src: {value: null}, step: {value: new THREE.Vector2()}},
    'uniform sampler2D src; uniform vec2 step;\n' +
    'void main(){ vec4 c = texture2D(src, vUv) * 0.227;\n' +
    '  c += (texture2D(src, vUv + step * 1.385) + texture2D(src, vUv - step * 1.385)) * 0.316;\n' +
    '  c += (texture2D(src, vUv + step * 3.231) + texture2D(src, vUv - step * 3.231)) * 0.070;\n' +
    '  gl_FragColor = c; }');
  // three.js does not tone-map into a render target, so it happens here; the vignette comes last, on screen values
  const finish = pass(Object.assign({src: {value: sceneRT.texture}, glow: {value: a.texture}, strength: {value: 0.35}, blurred: {value: c.texture}, flatAmt: {value: 0}}, dof()),
    'uniform sampler2D src; uniform sampler2D glow; uniform sampler2D blurred; uniform float strength, flatAmt;\n' + STUDIO_COC +
    'void main(){ vec3 s = texture2D(src, vUv).rgb; float k = amount > 0.0 ? min(1.0, coc(vUv) * 2.0) : 0.0;\n' +
    '  if(k > 0.0){ vec4 bl = texture2D(blurred, vUv); if(bl.a > 0.001) s = mix(s, bl.rgb / bl.a, k); }\n' +
    '  vec3 c = s + texture2D(glow, vUv).rgb * strength;\n' +
    '  gl_FragColor = vec4(c * vec3(1.03, 0.99, 0.94), 1.0);\n' +
    '  #include <tonemapping_fragment>\n' +
    '  #include <colorspace_fragment>\n' +
    '  float e = length((vUv - vec2(0.5, 0.52)) * vec2(1.0, 0.9));\n' +
    '  gl_FragColor.rgb *= 1.0 - 0.42 * smoothstep(0.28, 0.78, e);\n' +
    // at the start of the move: the colours as they are, to match the design screen (handoff.js)
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(s, 1.0)).rgb, flatAmt); }');

  const quad = new THREE.Mesh(tri, finish); quad.frustumCulled = false;
  const quadScene = new THREE.Scene(); quadScene.add(quad);
  const quadCam = new THREE.Camera(), size = new THREE.Vector2(), times = [];
  function draw(mat, to){ quad.material = mat; renderer.setRenderTarget(to); renderer.render(quadScene, quadCam); }
  // follow the canvas, in real pixels
  function fit(){
    renderer.getDrawingBufferSize(size);
    const w = Math.max(1, size.x), h = Math.max(1, size.y);
    if(sceneRT.width === w && sceneRT.height === h) return;
    const qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    sceneRT.setSize(w, h); a.setSize(qw, qh); b.setSize(qw, qh);
    c.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); d.setSize(c.width, c.height);
    bright.uniforms.texel.value.set(1 / w, 1 / h);
  }

  // fades in over the move's second half; nothing until the studio has a plan to measure from
  function softenBackground(){
    const L = window.studio && studio.layout;
    const amount = post.blur && post.bloom && L ? Math.min(1, Math.max(0, (studio.t - STUDIO_STEP) / (1 - STUDIO_STEP))) : 0;
    // sharp up to just behind the table's far edge
    const start = amount ? Math.hypot(camera.position.x, camera.position.y - L.hoverY, camera.position.z) + L.tableD / 2 - Math.min(0, L.tableZ || 0) + 15 : 0;
    for(const u of [pick.uniforms, finish.uniforms]){ u.amount.value = amount; u.start.value = start; u.near.value = camera.near; u.far.value = camera.far; }
    if(!amount) return;
    draw(pick, c);
    const r = STUDIO_BLUR * Math.min(1, 1.4 * size.x / size.y) / 2.2;   // less on an upright screen, where things are small
    soft.uniforms.src.value = c.texture; soft.uniforms.step.value.set(r * c.height / c.width, 0); draw(soft, d);
    soft.uniforms.src.value = d.texture; soft.uniforms.step.value.set(0, r); draw(soft, c);
  }

  const post = {
    bloom: true, blur: true,
    render(){
      fit();
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
      if(post.bloom){
        draw(bright, a);
        blur.uniforms.src.value = a.texture; blur.uniforms.step.value.set(1 / a.width, 0); draw(blur, b);
        blur.uniforms.src.value = b.texture; blur.uniforms.step.value.set(0, 1 / a.height); draw(blur, a);
      }
      softenBackground();
      finish.uniforms.strength.value = post.bloom ? 0.35 : 0;
      finish.uniforms.flatAmt.value = studioFlat.value;
      draw(finish, before);
    },
    setSize(){ fit(); },
    // decided once, from the first five frames, so the glow never flickers on and off
    note(ms){
      if(!phone || times.length >= 5) return;
      times.push(ms);
      if(times.length === 5 && times.slice().sort((x, y) => x - y)[2] > STUDIO_SLOW_MS) post.bloom = false;
    },
    dispose(){ [sceneRT, a, b, c, d, tri, bright, blur, pick, soft, finish].forEach(o => o.dispose()); }
  };
  return post;
}
