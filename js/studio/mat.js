/* ---------- the mat's lines as a texture for the table ---------- */
// Sage mat with 1 cm and 10 cm lines, no stitches or seams (the pieces are their own meshes). sizeCm is the area the
// canvas covers and origin where the board's top left corner lies in it, both in cm; the lines start from that corner,
// as they do on the chart. Left out, it is the board with a 1 cm border all round.
function drawMatTexture(board, pxPerCm, sizeCm, origin){
  const size = sizeCm || {w: board.cols * 10 / board.gsts + 2, h: board.rows * 10 / board.grows + 2}, o = origin || {x: 1, y: 1};
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round(size.w * pxPerCm)); c.height = Math.max(2, Math.round(size.h * pxPerCm));
  const x = c.getContext('2d');
  x.fillStyle = MAT; x.fillRect(0, 0, c.width, c.height);
  const lines = (color, major) => {
    x.strokeStyle = color; x.lineWidth = Math.max(1, pxPerCm / 8); x.beginPath();
    for(let k = Math.ceil(-o.x - 1e-6); k <= size.w - o.x + 1e-6; k++){ if((k % 10 === 0) !== major) continue; const X = (o.x + k) * pxPerCm; x.moveTo(X, 0); x.lineTo(X, c.height); }
    for(let k = Math.ceil(-o.y - 1e-6); k <= size.h - o.y + 1e-6; k++){ if((k % 10 === 0) !== major) continue; const Y = (o.y + k) * pxPerCm; x.moveTo(0, Y); x.lineTo(c.width, Y); }
    x.stroke();
  };
  lines(MAT_MINOR, false); lines(MAT_MAJOR, true);
  return c;
}
