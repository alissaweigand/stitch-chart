/* ---------- the finish on the studio's picture ---------- */
// The scene is drawn in linear light into an off-screen picture, the brightest spots are blurred into a gentle
// glow, and one last pass grades it warm, darkens the edges and maps it to the screen.
const STUDIO_SLOW_MS = 40;   // a phone whose typical first frames take longer than this goes without the glow

function createPost(THREE, renderer, scene, camera, quality){
  const phone = quality === 'phone';
  const target = (samples, depth) => new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType, samples, depthBuffer: depth});
  const sceneRT = target(phone ? 0 : 4, true), a = target(0, false), b = target(0, false);   // a, b: quarter size, for the glow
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
  // three.js does not tone-map into a render target, so it happens here; the vignette comes last, on screen values
  const finish = pass({src: {value: sceneRT.texture}, glow: {value: a.texture}, strength: {value: 0.35}},
    'uniform sampler2D src; uniform sampler2D glow; uniform float strength;\n' +
    'void main(){ vec3 c = texture2D(src, vUv).rgb + texture2D(glow, vUv).rgb * strength;\n' +
    '  gl_FragColor = vec4(c * vec3(1.03, 0.99, 0.94), 1.0);\n' +
    '  #include <tonemapping_fragment>\n' +
    '  #include <colorspace_fragment>\n' +
    '  float d = length((vUv - vec2(0.5, 0.52)) * vec2(1.0, 0.9));\n' +
    '  gl_FragColor.rgb *= 1.0 - 0.55 * smoothstep(0.28, 0.78, d); }');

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
    bright.uniforms.texel.value.set(1 / w, 1 / h);
  }

  const post = {
    bloom: true,
    render(){
      fit();
      const before = renderer.getRenderTarget();
      renderer.setRenderTarget(sceneRT); renderer.render(scene, camera);
      if(post.bloom){
        draw(bright, a);
        blur.uniforms.src.value = a.texture; blur.uniforms.step.value.set(1 / a.width, 0); draw(blur, b);
        blur.uniforms.src.value = b.texture; blur.uniforms.step.value.set(0, 1 / a.height); draw(blur, a);
      }
      finish.uniforms.strength.value = post.bloom ? 0.35 : 0;
      draw(finish, before);
    },
    setSize(){ fit(); },
    // decided once, from the first five frames, so the glow never flickers on and off
    note(ms){
      if(!phone || times.length >= 5) return;
      times.push(ms);
      if(times.length === 5 && times.slice().sort((x, y) => x - y)[2] > STUDIO_SLOW_MS) post.bloom = false;
    },
    dispose(){ [sceneRT, a, b, tri, bright, blur, finish].forEach(o => o.dispose()); }
  };
  return post;
}
