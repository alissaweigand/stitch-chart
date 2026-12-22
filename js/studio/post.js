/* ---------- the finish on the studio's picture ---------- */
// Studio v2 lane B adds bloom, grade and vignette here. Until then it draws the scene straight to the screen.
function createPost(THREE, renderer, scene, camera, quality){
  return {bloom: false, render(){ renderer.render(scene, camera); }, setSize(w, h){}, dispose(){}, note(ms){}};
}
