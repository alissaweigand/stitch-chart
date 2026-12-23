/* ---------- the mat on the table, as one picture ---------- */
// The very mat the design screen shows at the fitted view: its sage, speckle, cm lines, edge and ruler, with no
// stitches or seams (the pieces are their own meshes). Corners are see-through. fit is matFit()'s answer; matCm the
// mat's box in cm from the board's centre; res texels per screen px.
function drawMatTexture(board, fit, matCm, res){
  const z = fit.zoom, cw = z, ch = z * aspect(board), W = (matCm.x1 - matCm.x0) * fit.p, H = (matCm.z1 - matCm.z0) * fit.p;
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(W * res)); c.height = Math.max(2, Math.round(H * res));
  const x = c.getContext('2d'); x.scale(c.width / W, c.height / H);
  const bx = -matCm.x0 * fit.p - board.cols * cw / 2, by = -matCm.z0 * fit.p - board.rows * ch / 2;   // the board's corner
  x.save(); x.beginPath(); x.roundRect(0, 0, W, H, MAT_R); x.clip();
  x.translate(bx, by); drawMat(x, board, cw, ch, {x0: -bx, x1: W - bx, y0: -by, y1: H - by});
  x.restore();
  matBorder(x, W, H, {bx, by, sx: board.gsts / 10 * cw, sy: board.grows / 10 * ch});
  return c;
}
// the soft shadow round the mat, on a canvas `edge` of its width wider on every side
function drawMatShadow(w, d){
  const W = 512, H = Math.max(16, Math.round(512 * d / w)), c = document.createElement('canvas'), edge = 24;
  c.width = W + 2 * edge; c.height = H + 2 * edge;
  const x = c.getContext('2d');
  x.shadowColor = 'rgba(10,4,0,.65)'; x.shadowBlur = 10; x.shadowOffsetX = c.width; x.shadowOffsetY = 3;
  x.fillRect(edge - c.width, edge, W, H);   // only the shadow lands on the canvas
  return {canvas: c, edge: edge / W};
}
