/* ---------- the boarded ceiling ---------- */
// room.js calls roomCeiling; its helpers (roomAdd, woodCanvas...) are in room.js and books.js.

// Plain boards with a few cross beams, all one material: one draw call. No lamp reaches its underside, so it
// carries its own dim golden glow. The studio hides it while the camera is above it, or it would cover the mat.
function roomCeiling(THREE, plan, mats, ts){
  const gr = new THREE.Group(), {wallHalf, zBack, zFront} = plan, width = 2 * wallHalf, length = zFront - zBack;
  const map = roomTex(THREE, woodCanvas('#4A2A16', 'boards', ts / 2, 51), length / 130, width / 130);
  const mat = new THREE.MeshStandardMaterial({map, emissiveMap: map, emissive: new THREE.Color('#FFC890').multiplyScalar(0.42), roughness: 0.85});
  roomAdd(THREE, gr, new THREE.PlaneGeometry(length, width), mat, 0, ROOM_CEIL_Y, (zBack + zFront) / 2).rotation.set(Math.PI / 2, 0, Math.PI / 2);
  for(let z = zBack + 80; z < zFront; z += 95) roomAdd(THREE, gr, new THREE.BoxGeometry(width, 7, 10), mat, 0, ROOM_CEIL_Y - 3.5, z);
  return roomMerge(THREE, gr);
}
