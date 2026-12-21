/* ---------- warm light for the room ---------- */
// Lane 3 (Task 3). Main warm light above the piece, window daylight, low warm fill, tone mapping.
function buildLighting(THREE, renderer, scene, room, layout, quality){
  const group = new THREE.Group(); group.name = 'lights';
  return {group, setTarget(pos){}, dispose(){}};
}
