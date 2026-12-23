/* ---------- the work table ---------- */
// room.js calls roomTable; its helpers (roomAdd, roomBox, legGeometry) are in room.js and books.js.
// The top wears the design screen's own mahogany (tableWood, js/mat-art.js): same boards, same size.

function roomTable(THREE, tableW, tableD, mats){
  const gr = new THREE.Group();
  const box = (bw, bh, bd, x, y, z, m, bevel) => roomAdd(THREE, gr, roomBox(THREE, bw, bh, bd, bevel), m, x, y, z, true);
  const top = box(tableW, 5, tableD, 0, -2.5, 0, tableTop(THREE, tableW, tableD), 1.8);
  // the photo lies flat over the whole top: left to right, far to near
  const pos = top.geometry.attributes.position, uv = top.geometry.attributes.uv;
  for(let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / tableW + 0.5, 0.5 - pos.getZ(i) / tableD);
  box(tableW - 4, 1.8, tableD - 4, 0, -5.8, 0, mats.wood, 0.8);
  box(tableW - 14, 9, tableD - 14, 0, -11, 0, mats.wood, 1);
  for(const sx of [-1, 1]) for(const sz of [-1, 1]){
    const x = sx * (tableW / 2 - 9), z = sz * (tableD / 2 - 9);
    box(9, 12, 9, x, -13, z, mats.wood, 1.2);
    roomAdd(THREE, gr, legGeometry(THREE, 3.6, -19 - ROOM_FLOOR_Y), mats.wood, x, ROOM_FLOOR_Y, z, true);
  }
  return roomMerge(THREE, gr);
}
// the top's own material; room.dispose frees it and its pictures with the rest of the table
function tableTop(THREE, w, d){
  const images = {color: studioTextures.mahogany && studioTextures.mahogany.image, normal: studioTextures.mahoganyNormal && studioTextures.mahoganyNormal.image};
  const res = Math.min(12, (studioSmallScreen() ? 2048 : 4096) / Math.max(w, d));
  const tex = (art, colour) => {
    const t = new THREE.CanvasTexture(art);
    if(colour) t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8; return t;
  };
  const bumps = tableWood(w, d, res, images, true);
  const m = new THREE.MeshStandardMaterial({map: tex(tableWood(w, d, res, images), true), normalMap: bumps && tex(bumps), roughness: 0.5});
  if(bumps) m.normalScale.set(0.6, 0.6);
  m.name = 'tableTop';
  return m;
}
