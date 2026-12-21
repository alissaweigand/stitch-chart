/* ---------- the library work room ---------- */
// Lane 2 (Task 2). Walls, bookcases, desk with the gold mirror, window, floor, table.
function buildRoom(THREE, renderer, layout, quality){
  const group = new THREE.Group(); group.name = 'room';
  const mirror = {centre: [0, 45, -300], w: 50, h: 70, mesh: null, refresh(scene, target){}};
  return {group, table: {w: layout.tableW, d: layout.tableD, topY: 0}, mirror,
    window: {centre: [-250, 120, -80], w: 90, h: 160}, pendant: [0, 150, 0],
    bounds: {xMin: -250, xMax: 250, zBack: -300, ceilingY: 224}, dispose(){}};
}
