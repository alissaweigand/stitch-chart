// Keeps Stitch Chart working offline. Your designs are not stored here;
// they live in the browser's own storage (and on GitHub if sync is on).
const CACHE = 'stitch-chart-v32';
const SHELL = [
  './', './index.html', './css/app.css', './css/studio.css', './css/studio-handles.css', './css/pattern-import.css', './css/files-glass.css', './css/board-frame.css', './css/name-popup.css', './css/glass.css', './manifest.webmanifest',
  './js/core.js', './js/yarns.js', './js/yarn-colours.js', './js/stitch-texture.js', './js/board.js', './js/joins.js', './js/mat-art.js', './js/board-draw.js', './js/seams.js', './js/library.js', './js/editor.js', './js/pieces-ui.js', './js/pictures.js', './js/knit.js', './js/backup.js', './js/sync.js', './js/print.js', './js/view3d.js', './js/split.js', './js/studio/camera-move.js', './js/studio/mat.js', './js/studio/layout.js', './js/studio/books.js', './js/studio/textures.js', './js/studio/room.js', './js/studio/room-ceiling.js', './js/studio/room-table.js', './js/studio/room-extras.js', './js/studio/room-yarn.js', './js/studio/room-cat.js', './js/studio/room-decor.js', './js/studio/armchair.js', './js/studio/mirror.js', './js/studio/lighting.js', './js/studio/garment-shape.js', './js/studio/garment-trim.js', './js/studio/pose.js', './js/studio/assembly.js', './js/studio/seam-handles.js', './js/studio/post.js', './js/studio/handoff.js', './js/studio/studio.js', './js/studio/warm.js', './js/files-panel.js', './js/bottom-bar.js', './js/settings-drawer.js', './js/name-popup.js', './js/home.js', './js/pattern/extract.js', './js/pattern/glossary.js', './js/pattern/shape.js', './js/pattern/read.js', './js/pattern/rebuild.js', './js/pattern/questions-panel.js', './js/pattern/import-ui.js', './js/main.js',
  './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'
];

// Big files that rarely change (three.js, the wood pictures) get their own cache, which a CACHE bump keeps, so they
// aren't downloaded again with every new version. Cached copies are used first: give a changed picture a new name.
const KEEP = 'stitch-chart-keep-v1';
const THREE_URL = 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';   // as in js/view3d.js
const EXTRAS = [THREE_URL, './wood/mahogany-color.jpg', './wood/mahogany-normal.jpg'];
const kept = url => url.href === THREE_URL || (url.origin === location.origin && url.pathname.includes('/wood/'));
// one at a time and forgiving: unlike a page file, a missing extra must not stop the app installing
const keepExtras = () => caches.open(KEEP).then(c => Promise.all(EXTRAS.map(u => c.match(u).then(r => r || c.add(u)).catch(() => {}))));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(keepExtras).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== KEEP).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (kept(url)) {
    e.respondWith(caches.open(KEEP).then(c => c.match(e.request).then(r => r || fetch(e.request).then(res => { if (res.ok) c.put(e.request, res.clone()); return res; }))));
  } else if (url.origin === location.origin) {
    // Network first, so a new version shows up as soon as it's online; the cached copy covers offline.
    e.respondWith(
      fetch(e.request)
        .then(res => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return res; })
        .catch(() => caches.match(e.request).then(r => r || caches.match('./index.html')))
    );
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.match(e.request).then(r => r || fetch(e.request).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return res; })));
  }
  // Everything else (including api.github.com for sync) goes straight to the network.
});
