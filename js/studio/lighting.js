/* ---------- warm light for the room ---------- */
// Lane 3 (Task 3). One warm light over the piece, softer window daylight, low warm fill.
// Nothing here is white: the lamp is about 2700 K, and the daylight is cream, not blue.
function buildLighting(THREE, renderer, scene, room, layout, quality){
  const group = new THREE.Group(); group.name = 'lights';
  const phone = quality === 'phone';
  const own = [];                                    // geometries, materials and textures to free on dispose
  const keep = o => (own.push(o), o);

  // film-like highlights keep the warm light from clipping to white
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const [px, py, pz] = room.pendant;

  // main: a lamp just under the shade. Decay 0 so the piece's brightness doesn't depend on the room's size in cm.
  const main = new THREE.SpotLight(0xFFC58A, 3.4, 0, 1.0, 0.7, 0);
  main.name = 'mainLight';
  // a little in front of the piece so its front, which faces the camera, catches the light (straight down only grazed it)
  main.position.set(px, py - 6, pz + 35);
  main.castShadow = true;                            // the only light that does
  main.shadow.mapSize.set(phone ? 512 : 1024, phone ? 512 : 1024);
  main.shadow.camera.near = 4; main.shadow.camera.far = Math.max(300, py + 100);
  main.shadow.bias = -0.0004; main.shadow.normalBias = 0.4; main.shadow.radius = phone ? 2 : 4;
  group.add(main, main.target);

  // window: soft daylight from the left wall, high and weaker than the lamp
  const win = new THREE.DirectionalLight(0xFFE3B0, 1.0);
  win.name = 'windowLight';
  const wc = room.window.centre;
  win.position.set(wc[0], wc[1], wc[2]);
  group.add(win, win.target);

  // fill: warm brown from above and below, so dark wood falls into warm shadow but stays readable
  // strong enough that the bookcases and desk read in the whole room, still warm and dim beside the lamp
  const fill = new THREE.HemisphereLight(0xC49A6A, 0x4A3020, 2.1);
  fill.name = 'fillLight';
  group.add(fill);

  // wash: a soft, wide warm light over the back wall, so the shelves and the mirror's desk glow like a lit library
  const zb = room.bounds && room.bounds.zBack != null ? room.bounds.zBack : -300;
  const wash = new THREE.SpotLight(0xFFCFA0, 1.6, 0, 0.75, 1, 0);
  wash.name = 'wallWash';
  wash.position.set(0, py + 40, pz + 60); wash.target.position.set(0, 40, zb);
  group.add(wash, wash.target);

  // pendant shade: brass cone with a glowing warm inside, hung from a thin cord
  const brass = keep(new THREE.MeshStandardMaterial({color: 0xB88A3A, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide}));
  const glow = keep(new THREE.MeshBasicMaterial({color: 0xFFD9A0}));
  const cordMat = keep(new THREE.MeshStandardMaterial({color: 0x1A1210, roughness: 0.9}));
  const shade = new THREE.Group(); shade.name = 'pendantShade'; shade.position.set(px, py, pz);
  const cone = new THREE.Mesh(keep(new THREE.CylinderGeometry(3, 11, 9, 28, 1, true)), brass); cone.position.y = -1;
  const bulb = new THREE.Mesh(keep(new THREE.SphereGeometry(3.2, 16, 12)), glow); bulb.position.y = -3.5;
  const cord = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.25, 0.25, Math.max(10, (room.bounds && room.bounds.ceilingY ? room.bounds.ceilingY : py + 60) - py), 6)), cordMat);
  cord.position.y = cord.geometry.parameters.height / 2 + 3.5;
  shade.add(cone, bulb, cord); group.add(shade);

  // window beam: two crossed additive sheets slanting from the window down to the far side of the table
  const bc = document.createElement('canvas'); bc.width = 32; bc.height = 128;
  const bx = bc.getContext('2d'), g = bx.createLinearGradient(0, 0, 0, 128);
  g.addColorStop(0, 'rgba(255,220,160,0.9)'); g.addColorStop(0.6, 'rgba(255,200,130,0.45)'); g.addColorStop(1, 'rgba(255,200,130,0)');
  bx.fillStyle = g; bx.fillRect(0, 0, 32, 128);
  const sides = bx.createLinearGradient(0, 0, 32, 0);   // soft edges across the sheet
  sides.addColorStop(0, 'rgba(0,0,0,1)'); sides.addColorStop(0.5, 'rgba(0,0,0,0)'); sides.addColorStop(1, 'rgba(0,0,0,1)');
  bx.globalCompositeOperation = 'destination-out'; bx.fillStyle = sides; bx.fillRect(0, 0, 32, 128);
  const beamTex = keep(new THREE.CanvasTexture(bc)); beamTex.colorSpace = THREE.SRGBColorSpace;
  const beamMat = keep(new THREE.MeshBasicMaterial({map: beamTex, color: 0xFFD9A8, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false}));
  const from = new THREE.Vector3(wc[0] + 2, wc[1], wc[2]), to = new THREE.Vector3(wc[0] * -0.35, -76, wc[2] * 0.3 + 40);
  const dir = to.clone().sub(from), len = dir.length();
  const beamGeo = keep(new THREE.PlaneGeometry(room.window.w * 0.9, len));
  const beam = new THREE.Group(); beam.name = 'windowBeam';
  for(let i = 0; i < 2; i++){
    const m = new THREE.Mesh(beamGeo, beamMat); m.name = 'windowBeam'; m.rotation.y = i * Math.PI / 2; m.renderOrder = 2;
    const holder = new THREE.Group(); holder.add(m); beam.add(holder);
    holder.position.copy(from).addScaledVector(dir, 0.5);
    // plane's +y runs along the ray (gradient is bright at the window end: canvas top is +y, uv y = 1)
    holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().negate().normalize());
  }
  group.add(beam);

  function setTarget(pos){
    main.target.position.set(pos[0], pos[1], pos[2]);
    win.target.position.set(pos[0], pos[1], pos[2]);
    main.target.updateMatrixWorld(); win.target.updateMatrixWorld();
  }
  setTarget([0, 40, 0]);

  if(window.studioDebug) window.studioDebug.lights = [main, win, fill].map(l => ({type: l.type, color: '#' + l.color.getHexString()}));

  return {group, setTarget, dispose(){
    if(main.shadow.map) main.shadow.map.dispose();
    own.forEach(o => o.dispose && o.dispose());
    group.clear();
  }};
}
