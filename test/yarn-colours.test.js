// Reading a yarn's colours from a photo: solid, multicolour, pale-on-white, and busy backgrounds.
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, openApp, closeBrowser } = require('./helpers');

let server, pg;
before(async () => { server = await startServer(); pg = await openApp(); await pg.addScriptTag({ content: DE_SRC }); });
after(async () => { await pg.ctx.close(); await closeBrowser(); await server.close(); });

// CIEDE2000 colour difference, kept here (independent of the app) so the tests judge the app's answer.
const DE_SRC = `
window.hexLab = h => { const c = [1,3,5].map(i => parseInt(h.slice(i, i+2), 16) / 255).map(v => v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  const X = (c[0]*0.4124 + c[1]*0.3576 + c[2]*0.1805) / 0.95047, Y = c[0]*0.2126 + c[1]*0.7152 + c[2]*0.0722, Z = (c[0]*0.0193 + c[1]*0.1192 + c[2]*0.9505) / 1.08883;
  const f = t => t > 216/24389 ? Math.cbrt(t) : (24389/27 * t + 16) / 116; return [116*f(Y) - 16, 500*(f(X) - f(Y)), 200*(f(Y) - f(Z))]; };
window.de00 = (a, b) => { const [L1,a1,b1] = a, [L2,a2,b2] = b, rad = Math.PI/180, C1 = Math.hypot(a1,b1), C2 = Math.hypot(a2,b2), Cb = (C1+C2)/2,
  G = 0.5*(1 - Math.sqrt(Math.pow(Cb,7)/(Math.pow(Cb,7) + Math.pow(25,7)))), a1p = (1+G)*a1, a2p = (1+G)*a2, C1p = Math.hypot(a1p,b1), C2p = Math.hypot(a2p,b2);
  const h = (x,y) => { const v = Math.atan2(y,x)/rad; return v < 0 ? v + 360 : v; }, h1 = h(a1p,b1), h2 = h(a2p,b2);
  const dL = L2-L1, dC = C2p-C1p; let dh = h2-h1; if(C1p*C2p === 0) dh = 0; else if(dh > 180) dh -= 360; else if(dh < -180) dh += 360;
  const dH = 2*Math.sqrt(C1p*C2p)*Math.sin(dh*rad/2), Lb = (L1+L2)/2, Cbp = (C1p+C2p)/2; let hb = h1+h2; if(C1p*C2p !== 0){ hb = Math.abs(h1-h2) > 180 ? (h1+h2+360)/2 : (h1+h2)/2; if(hb >= 360) hb -= 360; }
  const T = 1 - 0.17*Math.cos((hb-30)*rad) + 0.24*Math.cos(2*hb*rad) + 0.32*Math.cos((3*hb+6)*rad) - 0.20*Math.cos((4*hb-63)*rad);
  const SL = 1 + 0.015*Math.pow(Lb-50,2)/Math.sqrt(20 + Math.pow(Lb-50,2)), SC = 1 + 0.045*Cbp, SH = 1 + 0.015*Cbp*T;
  const RT = -2*Math.sqrt(Math.pow(Cbp,7)/(Math.pow(Cbp,7) + Math.pow(25,7)))*Math.sin(60*Math.exp(-Math.pow((hb-275)/25,2))*rad);
  return Math.sqrt(Math.pow(dL/SL,2) + Math.pow(dC/SC,2) + Math.pow(dH/SH,2) + RT*(dC/SC)*(dH/SH)); };
window.deHex = (x, y) => de00(hexLab(x), hexLab(y));
window.makeImage = (draw) => { const c = document.createElement('canvas'); c.width = c.height = 200; const x = c.getContext('2d'); draw(x); return x.getImageData(0, 0, 200, 200); };`;

const run = (body) => pg.evaluate(new Function(`return (${body})();`));

test('extract-solid-on-white', async () => {
  const r = await run(`() => { const img = makeImage(x => { x.fillStyle = '#fff'; x.fillRect(0,0,200,200); x.fillStyle = '#2B3A6B'; x.beginPath(); x.arc(100,100,70,0,7); x.fill(); });
    const res = extractYarnColours(img); return { n: res.colours.length, de: deHex(res.colours[0].hex, '#2B3A6B'), multi: res.multi, sum: res.colours.reduce((a,c) => a + c.share, 0) }; }`);
  assert.equal(r.n, 1); assert.ok(r.de < 6, `ΔE ${r.de}`); assert.equal(r.multi, false); assert.ok(Math.abs(r.sum - 1) < 1e-6);
});

test('extract-multicolour', async () => {
  const r = await run(`() => { const src = ['#C8102E', '#F2C14E', '#2F5FB3'];
    const img = makeImage(x => { x.fillStyle = '#fff'; x.fillRect(0,0,200,200); x.save(); x.beginPath(); x.arc(100,100,80,0,7); x.clip(); src.forEach((c,i) => { x.fillStyle = c; x.fillRect(20 + i*54, 0, 54, 200); }); x.restore(); });
    const res = extractYarnColours(img); return { n: res.colours.length, multi: res.multi, worst: Math.max(...src.map(s => Math.min(...res.colours.map(c => deHex(c.hex, s))))) }; }`);
  assert.equal(r.n, 3); assert.equal(r.multi, true); assert.ok(r.worst < 8, `worst ΔE ${r.worst}`);
});

test('extract-low-contrast-returns-colour', async () => {
  const r = await run(`() => { const img = makeImage(x => { x.fillStyle = '#fff'; x.fillRect(0,0,200,200); x.fillStyle = '#F3EBDD'; x.beginPath(); x.arc(100,100,70,0,7); x.fill(); });
    const res = extractYarnColours(img); return { n: res.colours.length, best: Math.min(...res.colours.map(c => deHex(c.hex, '#F3EBDD'))) }; }`);
  assert.ok(r.n >= 1); assert.ok(r.best < 8, `ΔE ${r.best}`);
});

test('extract-ignores-background', async () => {
  const r = await run(`() => { let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    const img = makeImage(x => { for(let y = 0; y < 200; y += 4) for(let q = 0; q < 200; q += 4){ const g = 120 + rnd()*50; x.fillStyle = 'rgb(' + (g+25|0) + ',' + (g|0) + ',' + (g-20|0) + ')'; x.fillRect(q, y, 4, 4); }
      x.fillStyle = '#2B3A6B'; x.beginPath(); x.arc(100,100,70,0,7); x.fill(); });
    const res = extractYarnColours(img); const navy = res.colours.filter(c => deHex(c.hex, '#2B3A6B') < 10).reduce((a,c) => a + c.share, 0); return { navy }; }`);
  assert.ok(r.navy > 0.8, `navy share ${r.navy}`);
});
