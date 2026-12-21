/* ---------- the board's mat as a texture for the table ---------- */
// Sage mat with 1 cm and 10 cm lines, no stitches or seams (the pieces are their own meshes). The canvas is the
// board plus a 1 cm border all round, so it is exactly layout.matW x layout.matD cm. Board row 0 is the top edge.
function drawMatTexture(board, pxPerCm){
  const wCm = board.cols * 10 / board.gsts, hCm = board.rows * 10 / board.grows;
  const c = document.createElement('canvas');
  c.width = Math.max(2, Math.round((wCm + 2) * pxPerCm)); c.height = Math.max(2, Math.round((hCm + 2) * pxPerCm));
  const x = c.getContext('2d');
  x.fillStyle = MAT; x.fillRect(0, 0, c.width, c.height);
  const ox = pxPerCm, oy = pxPerCm;   // the 1 cm border
  const lines = (color, major) => {
    x.strokeStyle = color; x.lineWidth = Math.max(1, pxPerCm / 8); x.beginPath();
    for(let k = 0; k <= wCm + 1e-6; k++){ if((k % 10 === 0) !== major) continue; const X = ox + k * pxPerCm; x.moveTo(X, oy); x.lineTo(X, oy + hCm * pxPerCm); }
    for(let k = 0; k <= hCm + 1e-6; k++){ if((k % 10 === 0) !== major) continue; const Y = oy + k * pxPerCm; x.moveTo(ox, Y); x.lineTo(ox + wCm * pxPerCm, Y); }
    x.stroke();
  };
  lines(MAT_MINOR, false); lines(MAT_MAJOR, true);
  return c;
}
