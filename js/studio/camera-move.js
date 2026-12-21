/* ---------- the camera path from above the mat to eye level ---------- */
// Lane 1 (Task 1). Pure: t 0..1, layout, aspect -> where the camera is.
function studioCameraAt(t, layout, aspect){
  return {pos: [0, 300, 0], target: [0, 0, 0], up: [0, 0, -1], fov: 35};
}
