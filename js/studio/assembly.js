/* ---------- the pieces as 3D meshes that lift off the mat and join ---------- */
// Lane 4 (Task 4). Scaffold stub with the agreed shape.
function buildAssembly(THREE, board, layout, opts){
  const group = new THREE.Group(); group.name = 'assembly';
  return {group, setT(t){}, setHover(y){}, setRound(key, r){}, setInsideOut(on){}, seamKeys: [],
    seamMid(key){ return new THREE.Vector3(); }, seamNormal(key){ return new THREE.Vector3(0, 0, 1); },
    seamGap(key){ return 0; }, pieces: [], centre: [0, 40, 0], radius: 30, dispose(){}};
}
