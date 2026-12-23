/* ---------- roundness arrows on the joined seams ---------- */
// One brass arrow per seam, on a short stem from the seam. Pull it out for a rounder seam, push it in for a more
// cornered one; saved in board.seamRound (missing key = 0.7). Every seam that can be seen has its arrow, the ones on
// the outline too. No arrow's track may come near another's, or two would read as one chain.
const SEAM_HIT = 48, SEAM_CLEAR = 15, SEAM_PULL = 120;
// which way each kind of seam's arrow points on screen; x is "away from the middle of the piece"
const SEAM_AIM = {shoulder: [.28, -.96], armhole: [.9, -.43], side: [1, 0], underarm: [.38, .92]};
const SEAM_TURNS = [0, -18, 18, -36, 36, -55, 55, -80, 80].map(d => d * Math.PI / 180);
const SVG_NS = 'http://www.w3.org/2000/svg';

function seamKind(key){
  if(key === 'A' || key === 'B') return 'shoulder';
  if(key === 'C' || key === 'D') return 'armhole';
  return /-sleeve$/.test(key) ? 'underarm' : 'side';
}
// how far the segments a0-a1 and b0-b1 are from each other
function seamApart(a0, a1, b0, b1){
  const toSeg = (p, s, e) => {
    const dx = e[0] - s[0], dy = e[1] - s[1], t = Math.max(0, Math.min(1, ((p[0] - s[0]) * dx + (p[1] - s[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(p[0] - s[0] - t * dx, p[1] - s[1] - t * dy);
  };
  const side = (s, e, p) => Math.sign((e[0] - s[0]) * (p[1] - s[1]) - (e[1] - s[1]) * (p[0] - s[0]));
  if(side(a0, a1, b0) * side(a0, a1, b1) < 0 && side(b0, b1, a0) * side(b0, b1, a1) < 0) return 0;
  return Math.min(toSeg(a0, b0, b1), toSeg(a1, b0, b1), toSeg(b0, a0, a1), toSeg(b1, a0, a1));
}

function mountSeamHandles(layer, assembly, camera, board, onChange){
  const DEFAULT = 0.7, STEP = 0.1, SAVE_MS = 300;
  const clamp = r => Math.round(Math.min(1, Math.max(0, r)) * 100) / 100;   // 2 decimals: no 0.6000000001 in saved boards
  const items = [];
  let shown = true, lastSave = 0;
  const toggle = document.getElementById('studioHandles');
  if(toggle) toggle.hidden = !assembly.seamKeys.length;

  const svg = (tag, attrs, parent) => {
    const el = document.createElementNS(SVG_NS, tag);
    for(const k in attrs) el.setAttribute(k, attrs[k]);
    if(parent) parent.appendChild(el);
    return el;
  };
  const art = svg('svg', {class: 'seam-art', 'aria-hidden': 'true'});
  const brass = svg('linearGradient', {id: 'seamBrass', x1: 0, y1: 0, x2: 0, y2: 1}, svg('defs', {}, art));
  [['0', '#FFE6A8'], ['1', '#CE9836']].forEach(([offset, c]) => svg('stop', {offset, 'stop-color': c}, brass));
  const chip = document.createElement('div');
  chip.className = 'seam-chip'; chip.hidden = true; chip.setAttribute('aria-hidden', 'true');
  layer.append(art, chip);

  const roundOf = key => { const v = board.seamRound && board.seamRound[key]; return typeof v === 'number' ? v : DEFAULT; };
  // the seam in the wearer's words: her right is the piece's own -x (the front faces +z)
  function nameOf(key){
    const p = assembly.seamMid(key).clone(); if(assembly.group) assembly.group.worldToLocal(p);
    const kind = seamKind(key), side = p.x < -.5 ? 'right ' : p.x > .5 ? 'left ' : '';
    const name = `${side}${kind} seam`;
    return name[0].toUpperCase() + name.slice(1);
  }
  function say(it){
    const pc = Math.round(it.r * 100);
    it.input.value = pc; it.input.setAttribute('aria-valuetext', `${pc} percent rounded`);
  }
  function apply(it, r, save){
    r = clamp(r); it.r = r; say(it);
    assembly.setRound(it.key, r);
    // Only touched keys are written, so an old pattern gains just the seams edited.
    if(!board.seamRound) board.seamRound = {};
    board.seamRound[it.key] = r;
    // touch() saves the whole pattern, so a drag does it at most every 300 ms and once more on release.
    const now = performance.now();
    if(save === 'now' || now - lastSave >= SAVE_MS){ lastSave = now; touch(); }
    if(onChange) onChange(it.key, r);
    update();
  }

  assembly.seamKeys.forEach(key => {
    const el = document.createElement('div');
    el.className = 'seam-handle'; el.dataset.key = key; el.hidden = true;
    // a real slider, unseen: VoiceOver swipes work on it, and focusing it rings the arrow
    const input = document.createElement('input');
    Object.assign(input, {type: 'range', min: 0, max: 100, step: 10, className: 'seam-range'});
    input.setAttribute('aria-label', nameOf(key));
    el.appendChild(input);
    const g = svg('g', {class: 'seam-mark', 'data-key': key, visibility: 'hidden'}, art);
    const it = {key, el, input, g, kind: seamKind(key), r: roundOf(key), drag: null, focus: false, pick: null, at: null,
      track: svg('path', {class: 'seam-track'}, g),
      stemEdge: svg('path', {class: 'seam-edge'}, g), stem: svg('path', {class: 'seam-stem'}, g),
      head: svg('path', {class: 'seam-arrow'}, g), dot: svg('circle', {class: 'seam-dot', r: 4.5}, g)};
    say(it);
    input.addEventListener('keydown', e => {
      const to = {ArrowUp: it.r + STEP, ArrowRight: it.r + STEP, ArrowDown: it.r - STEP, ArrowLeft: it.r - STEP, Home: 0, End: 1}[e.key];
      if(to === undefined) return;
      e.preventDefault(); apply(it, to, 'now');
    });
    input.addEventListener('input', () => apply(it, input.value / 100, 'now'));
    input.addEventListener('focus', () => { it.focus = true; update(); });
    input.addEventListener('blur', () => { it.focus = false; update(); });
    // Drag along the arrow; its direction is fixed for the length of the drag.
    el.addEventListener('pointerdown', e => {
      e.preventDefault(); e.stopPropagation();   // the sweater must not turn
      if(it.drag || !it.at) return;
      it.drag = {x: e.clientX, y: e.clientY, r: it.r, id: e.pointerId, dir: it.at.dir, moved: false};
      try { el.setPointerCapture(e.pointerId); } catch(_){}
      el.classList.add('dragging'); update();
    });
    el.addEventListener('pointermove', e => {
      const d = it.drag; if(!d || e.pointerId !== d.id) return;
      d.moved = true; apply(it, d.r + ((e.clientX - d.x) * d.dir[0] + (e.clientY - d.y) * d.dir[1]) / SEAM_PULL);
    });
    const end = e => {
      const d = it.drag; if(!d || e.pointerId !== d.id) return;
      it.drag = null; el.classList.remove('dragging');
      if(d.moved){ lastSave = performance.now(); touch(); }
      update();
    };
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => el.addEventListener(t, end));
    layer.appendChild(el); items.push(it);
  });

  // ---- where each arrow goes
  const small = () => typeof studioSmallScreen === 'function' && studioSmallScreen();
  // sizes: the gap from the seam to the arrow's tail at 0, how far the tail travels, and the arrow's own length
  const sizes = () => small() ? {gap: 6, travel: 16, len: 20} : {gap: 14, travel: 30, len: 26};
  // the buttons on screen, in the layer's own coordinates
  function fixed(){
    const o = layer.getBoundingClientRect();
    return ['studioBack', 'studioBar'].map(id => document.getElementById(id)).filter(e => e && e.offsetWidth)
      .map(e => { const r = e.getBoundingClientRect(); return [r.left - o.left - 4, r.top - o.top - 4, r.right - o.left + 4, r.bottom - o.top + 4]; });
  }
  // the side and underarm seams run on past their middle, so their dots can slide down them, clear of each other
  function slides(kind){
    if(kind === 'side') return small() ? [-20, -28, -12, 0, 12, 24] : [0, -16, -28, 16, 30];
    if(kind === 'underarm') return small() ? [14, 22, 0, 30, 40, 50] : [0, 14, 28];
    return [0];
  }
  // an arrow for the seam at (x, y): its dot slid `down` the seam, turned `turn` from the usual aim
  function place(it, x, y, out, down, turn, s){
    const [ax, ay] = SEAM_AIM[it.kind], c = Math.cos(turn * out), n = Math.sin(turn * out);
    const dir = [ax * out * c - ay * n, ax * out * n + ay * c];
    const dot = it.kind === 'underarm' ? [x + ax * out * down, y + ay * down] : [x, y + down];
    const on = d => [dot[0] + dir[0] * d, dot[1] + dir[1] * d], tail = s.gap + s.travel * it.r;
    return {dir, dot, down, turn, tail: on(tail), mid: on(tail + s.len / 2), tip: on(tail + s.len), end: on(s.gap + s.travel + s.len)};
  }
  // how badly a place gets in the way: 0 is clear
  function faults(p, taken, buttons, w, h){
    const half = SEAM_HIT / 2, [x, y] = p.mid;
    let bad = 0;
    if(x < half + 2 || y < half + 2 || x > w - half - 2 || y > h - half - 2) bad += 100;
    buttons.forEach(r => { if(x + half > r[0] && x - half < r[2] && y + half > r[1] && y - half < r[3]) bad += 100; });
    taken.forEach(q => {
      if(Math.abs(x - q.mid[0]) < SEAM_HIT + 1 && Math.abs(y - q.mid[1]) < SEAM_HIT + 1) bad += 50;
      // the whole track, so an arrow still has room when it is pulled right out
      bad += Math.max(0, SEAM_CLEAR - seamApart(p.dot, p.end, q.dot, q.end));
    });
    return bad;
  }
  function choose(it, x, y, out, taken, buttons, w, h, s){
    if(it.drag) return place(it, x, y, out, it.pick.down, 0, s);
    const tries = it.pick ? [it.pick] : [];   // keep last frame's place while it is clear, so arrows don't jump about
    SEAM_TURNS.forEach(turn => slides(it.kind).forEach(down => tries.push({down, turn})));   // sliding is better than turning
    let best = null, least = Infinity;
    for(const t of tries){
      const p = place(it, x, y, out, t.down, t.turn, s), bad = faults(p, taken, buttons, w, h);
      if(bad < least){ best = p; least = bad; }
      if(!bad) break;
    }
    it.pick = {down: best.down, turn: best.turn};
    return best;
  }

  const xy = p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  function draw(it, p, s){
    const [ux, uy] = p.dir, at = (d, side) => [p.tail[0] + ux * d - uy * side, p.tail[1] + uy * d + ux * side];
    const neck = s.len - 12, w = small() ? 7 : 8;
    it.head.setAttribute('d', 'M' + [at(0, 2.8), at(neck, 2.8), at(neck - 2, w), at(s.len, 0), at(neck - 2, -w), at(neck, -2.8), at(0, -2.8)].map(xy).join('L') + 'Z');
    const stem = `M${xy(p.dot)}L${xy(p.tail)}`;
    it.stem.setAttribute('d', stem); it.stemEdge.setAttribute('d', stem);
    it.track.setAttribute('d', `M${xy(p.dot)}L${xy(p.end)}`);
    it.dot.setAttribute('cx', p.dot[0].toFixed(1)); it.dot.setAttribute('cy', p.dot[1].toFixed(1));
    it.el.style.transform = `translate(${(p.mid[0] - SEAM_HIT / 2).toFixed(1)}px,${(p.mid[1] - SEAM_HIT / 2).toFixed(1)}px)`;
    it.g.classList.toggle('active', !!(it.drag || it.focus));
  }
  function update(){
    const w = layer.clientWidth, h = layer.clientHeight, s = sizes();
    camera.updateMatrixWorld();
    const seen = items.map(it => {
      const p = assembly.seamMid(it.key), n = assembly.seamNormal(it.key);
      const vx = p.x - camera.position.x, vy = p.y - camera.position.y, vz = p.z - camera.position.z;
      // 0.45 rather than 0: the side seams are on the outline from straight ahead and still need their arrows
      const towards = (n.x * vx + n.y * vy + n.z * vz) / (Math.hypot(vx, vy, vz) || 1);
      const q = p.clone().project(camera);
      const on = shown && (towards < .45 || !!it.drag) && q.z < 1 && Math.abs(q.x) <= 1.1 && Math.abs(q.y) <= 1.1;
      it.el.hidden = !on; it.g.setAttribute('visibility', on ? 'visible' : 'hidden');
      if(!on){ it.at = null; it.pick = null; }
      return {it, on, x: (q.x + 1) / 2 * w, y: (1 - q.y) / 2 * h};
    });
    const live = seen.filter(v => v.on);
    const centre = assembly.group ? (assembly.group.position.clone().project(camera).x + 1) / 2 * w
      : seen.reduce((t, v) => t + v.x, 0) / (seen.length || 1);
    const buttons = live.length ? fixed() : [], taken = [];
    // The arrow in hand is placed first, so the others make way for it and never push it; the underarm arrows last,
    // because their seams are long and they can slide out of the way.
    live.sort((a, b) => !!b.it.drag - !!a.it.drag || (a.it.kind === 'underarm') - (b.it.kind === 'underarm')).forEach(v => {
      const it = v.it, out = v.x < centre - 1 ? -1 : 1;
      it.at = choose(it, v.x, v.y, out, taken, buttons, w, h, s);
      taken.push(it.at); draw(it, it.at, s);
    });
    const hot = items.find(it => it.at && it.drag) || items.find(it => it.at && it.focus);
    chip.hidden = !hot;
    if(hot){
      const pc = Math.round(hot.r * 100);
      chip.textContent = pc <= 0 ? 'Cornered' : pc >= 100 ? 'Very rounded' : `Rounded ${pc}%`;
      const cw = chip.offsetWidth, ch = chip.offsetHeight, [x, y] = hot.at.mid;
      // above the finger and above the seam's dot, so it hides neither; below only at the top of the screen
      const top = Math.min(y - SEAM_HIT / 2, hot.at.dot[1] - 8) - ch - 4;
      chip.style.transform = `translate(${Math.max(4, Math.min(w - cw - 4, x - cw / 2)).toFixed(1)}px,${(top > 4 ? top : y + SEAM_HIT / 2 + 4).toFixed(1)}px)`;
    }
    if(window.studioDebug) studioDebug.handles = layout();
  }
  function layout(){
    return items.map(it => it.at
      ? {key: it.key, visible: true, x: it.at.mid[0], y: it.at.mid[1], dot: it.at.dot, tip: it.at.tip, r: it.r}
      : {key: it.key, visible: false, r: it.r});
  }
  function setVisible(on){ shown = !!on; update(); }
  function dispose(){ items.forEach(it => it.el.remove()); items.length = 0; art.remove(); chip.remove(); }
  return {update, setVisible, dispose, layout};
}
