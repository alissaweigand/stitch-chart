/* ---------- golden-hour light for the room ---------- */
// A low sun through the left window, a soft cream key on the sweater, lamps by the mirror, window beams and dust.
// Mellow on purpose: the room stays dark wood, and the key is near cream so the wool keeps its chart colours.
// Nothing here is pure white.

// a soft round or streak picture for the beams and the dust motes
function studioLightTexture(THREE, w, h, draw){
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// all the beams as one mesh: each runs from the window down into the room, widening as it goes
function studioBeamGeometry(THREE, beams){
  const pos = [], uv = [], col = [], idx = [], rows = 8;
  for(const b of beams){
    const dir = new THREE.Vector3().subVectors(b.to, b.from);
    const across = new THREE.Vector3(-dir.y, dir.x, 0).normalize();   // flat towards the camera, which looks along -z
    const base = pos.length / 3;
    for(let j = 0; j <= rows; j++){
      const t = j / rows, half = b.width * (0.35 + 0.65 * t) / 2;
      for(const s of [0, 1]){
        const p = new THREE.Vector3().copy(b.from).addScaledVector(dir, t).addScaledVector(across, (s * 2 - 1) * half);
        pos.push(p.x, p.y, p.z); uv.push(s, 1 - t); col.push(b.strength, b.strength, b.strength);
      }
      if(j < rows){ const a = base + j * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); return g;
}

function buildLighting(THREE, renderer, scene, room, layout, quality){
  const group = new THREE.Group(); group.name = 'lights';
  const phone = quality === 'phone';
  const own = [];                                    // geometries, materials and textures to free on dispose
  const keep = o => (own.push(o), o);

  // film-like highlights keep the warm light from clipping
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const wc = room.window.centre;
  const zBack = room.bounds && room.bounds.zBack != null ? room.bounds.zBack : -160;

  // key: a soft cream spot from above and in front, so the sweater's front reads and it shades the mat.
  // Decay 0 so brightness doesn't depend on the room's size in cm.
  const main = new THREE.SpotLight(0xFFDDBA, 2.0, 0, 0.6, 0.9, 0);
  main.name = 'mainLight';
  main.castShadow = true;                            // the only light that does
  main.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  main.shadow.camera.near = 40; main.shadow.camera.far = 500;
  main.shadow.bias = -0.0005; main.shadow.normalBias = 0.6; main.shadow.radius = phone ? 2 : 6;
  group.add(main, main.target);

  // sun: low and amber from the window side; it gives the left edges their golden rim
  const sun = new THREE.DirectionalLight(0xFFAD66, 1.25);
  sun.name = 'sunLight';
  sun.position.set(wc[0], wc[1] * 0.85, wc[2] + 70);
  group.add(sun, sun.target);

  // fill: dim warm brown from above and below, so dark wood falls into shadow but stays readable
  const fill = new THREE.HemisphereLight(0xD8B092, 0x38261C, 1.2);
  fill.name = 'fillLight';
  group.add(fill);

  // wash: a wide, weak light over the back wall so the book spines can be told apart
  const wash = new THREE.SpotLight(0xFFC596, 1.25, 0, 0.8, 1, 0);
  wash.name = 'wallWash';
  wash.position.set(-30, 210, 110); wash.target.position.set(0, 60, zBack);
  group.add(wash, wash.target);

  // a pool of light round each lamp; a phone gets only the one away from the window
  const lamps = phone ? room.lamps.slice(-1) : room.lamps;
  const lampLights = lamps.map(p => {
    const l = new THREE.PointLight(0xFFA254, 1100, 220, 2);
    l.name = 'lampLight'; l.position.set(p[0], p[1] - 2, p[2] + 9); group.add(l); return l;
  });

  // window beams
  const beamTex = keep(studioLightTexture(THREE, 64, 128, g => {
    for(let x = 0; x < 64; x++){                     // soft across, fading out down the length
      const e = Math.sin(x / 63 * Math.PI) ** 2, gr = g.createLinearGradient(0, 0, 0, 128);
      gr.addColorStop(0, `rgba(255,255,255,${e})`); gr.addColorStop(0.55, `rgba(255,255,255,${e * 0.45})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(x, 0, 1, 128);
    }
  }));
  const at = (x, y, z) => new THREE.Vector3(x, y, z);
  const reach = -wc[0];                              // how far the window is from the table's middle
  const beams = [[30, -6, -0.12, -10, -20, 34, 1], [2, 10, -0.5, -30, 4, 26, 0.8], [-26, -4, -0.7, -40, 30, 20, 0.65], [46, 18, 0.12, 10, -40, 18, 0.45]]
    .map(([dy, dz, endX, endY, endZ, width, strength]) => ({from: at(wc[0] + 3, wc[1] + dy, wc[2] + dz), to: at(reach * endX, endY, endZ), width, strength}));
  const beamMat = keep(new THREE.MeshBasicMaterial({map: beamTex, color: 0xFFBE78, vertexColors: true, transparent: true, opacity: 0.14, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide}));
  const beam = new THREE.Mesh(keep(studioBeamGeometry(THREE, beams)), beamMat);
  beam.name = 'windowBeam'; beam.renderOrder = 2;
  group.add(beam);

  // dust motes, floating down the beams
  const count = phone ? 90 : 250, rnd = roomRand(91);
  const motes = Array.from({length: count}, () => ({beam: beams[(rnd() * beams.length) | 0], t: rnd(), side: rnd() - 0.5, depth: (rnd() - 0.5) * 30,
    speed: (0.6 + rnd()) * 0.000012, phase: rnd() * Math.PI * 2}));
  const positions = new Float32Array(count * 3);
  let time = 0;
  function placeDust(){
    motes.forEach((m, i) => {
      const {from, to, width} = m.beam, t = m.t, wobble = Math.sin(time * 0.0006 + m.phase) * 2.5;
      positions[i * 3] = from.x + (to.x - from.x) * t + wobble;
      positions[i * 3 + 1] = from.y + (to.y - from.y) * t + m.side * width * 1.4 + Math.cos(time * 0.0005 + m.phase) * 2;
      positions[i * 3 + 2] = from.z + (to.z - from.z) * t + m.depth;
    });
  }
  placeDust();
  const dustGeo = keep(new THREE.BufferGeometry());
  dustGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const dot = keep(studioLightTexture(THREE, 32, 32, g => {
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
  }));
  const dust = new THREE.Points(dustGeo, keep(new THREE.PointsMaterial({map: dot, color: 0xFFD49A, size: 1.3, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false})));
  dust.name = 'dust'; dust.frustumCulled = false; dust.renderOrder = 3;
  group.add(dust);

  function setTarget(pos){
    main.position.set(pos[0] - 25, pos[1] + 170, pos[2] + 120);
    for(const l of [main, sun]){ l.target.position.set(pos[0], pos[1], pos[2]); l.target.updateMatrixWorld(); }
    wash.target.updateMatrixWorld();
  }
  setTarget([0, 40, 0]);

  // true for as long as the dust is live: the studio only redraws while this says so
  function tick(dt){
    if(phone || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    time += dt;
    for(const m of motes) m.t = (m.t + m.speed * dt) % 1;
    placeDust();
    dustGeo.attributes.position.needsUpdate = true;
    return true;
  }

  if(window.studioDebug) window.studioDebug.lights = [main, sun, fill, ...lampLights].map(l => ({type: l.type, color: '#' + l.color.getHexString()}));

  return {group, setTarget, tick, dispose(){
    main.dispose();                                  // frees the shadow map
    own.forEach(o => o.dispose());
    group.clear();
  }};
}
