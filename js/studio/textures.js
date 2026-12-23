/* ---------- the studio's picture files, and freeing materials ---------- */
// The building steps run without waiting, so warm.js awaits loadStudioTextures first and they read studioTextures.
// A picture that can't be loaded (missing, or offline and not cached) is null: draw that surface instead.
let studioTextures = {}, studioTextureLoad = null;
const STUDIO_TEXTURE_WAIT = 6000;   // ms
const STUDIO_TEXTURES = {
  // name: [file, is it a colour picture, widest on a computer, widest on a phone]; wood/LICENSE.txt has the source
  mahogany: ['wood/mahogany-color.jpg', true, 1024, 512],
  mahoganyNormal: ['wood/mahogany-normal.jpg', false, 512, 512],
};

async function studioTexture(THREE, [file, colour, full, small], quality){
  const img = new Image(); img.src = file;
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(no, STUDIO_TEXTURE_WAIT); });   // don't hold 3D up for a hung download
  try { await Promise.race([img.decode(), late]); } catch(e){ return null; } finally { clearTimeout(timer); }
  let source = img;
  const width = quality === 'phone' ? small : full;
  if(img.naturalWidth > width){   // a smaller copy saves graphics memory
    source = document.createElement('canvas'); source.width = source.height = width;   // the pictures are square
    source.getContext('2d').drawImage(img, 0, 0, width, width);
  }
  const t = new THREE.Texture(source);
  if(colour) t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

// -> a promise of {mahogany, mahoganyNormal}, kept until dropStudioTextures (3D torn down)
function loadStudioTextures(THREE, quality){
  if(studioTextureLoad) return studioTextureLoad;
  const names = Object.keys(STUDIO_TEXTURES);
  const load = studioTextureLoad = Promise.all(names.map(n => studioTextures[n] || studioTexture(THREE, STUDIO_TEXTURES[n], quality))).then(list => {
    const out = Object.fromEntries(names.map((n, i) => [n, list[i]]));
    if(studioTextureLoad === load){
      studioTextures = out;
      if(list.includes(null)) studioTextureLoad = null;   // try again next time, for the missing ones only
    } else list.forEach(t => t && t.dispose());   // 3D was torn down while these loaded
    return out;
  });
  return load;
}

function dropStudioTextures(){
  Object.values(studioTextures).forEach(t => t && t.dispose());
  studioTextures = {}; studioTextureLoad = null;
}

// frees a material and every picture on it; not envMap, which is the gold's, shared and kept per renderer
function disposeMaterial(m){
  for(const [key, value] of Object.entries(m)) if(key !== 'envMap' && value && value.isTexture) value.dispose();
  m.dispose();
}
