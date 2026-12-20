// Stitch Chart yarn search helper: a free Cloudflare Worker.
//
// The Stitch Chart website can't keep a search key secret (its code is public), and browsers won't let
// a website read the colours in other sites' photos. This helper does both jobs:
//   GET /search?q=Brand colour      ->  {results: [{title, url, site}]}   (Tavily web search, free plan)
//   GET /photo?page=<shop page>     ->  that page's main product photo
//   GET /image?u=<image address>    ->  that image
// It answers only the Stitch Chart website, so nobody else can use up your free searches.
// Your Tavily key is NOT in this file: add it in Cloudflare as a secret named TAVILY_KEY.

const ALLOWED_ORIGINS = ['https://alissaweigand.github.io', 'http://localhost:8766'];
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    if (!ALLOWED_ORIGINS.includes(origin)) return new Response('Not allowed', { status: 403, headers: { 'Access-Control-Allow-Origin': '*' } });   // readable, so the app can say why
    const cors = { 'Access-Control-Allow-Origin': origin, 'Vary': 'Origin' };
    const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    const url = new URL(request.url);
    try {
      if (url.pathname === '/search') return await search(url.searchParams.get('q') || '', env, json);
      if (url.pathname === '/photo') return await photo(url.searchParams.get('page'), cors, json);
      if (url.pathname === '/image') return await image(url.searchParams.get('u'), cors, json);
      return json({ error: 'not-found' }, 404);
    } catch (e) {
      return json({ error: 'upstream' }, 502);
    }
  }
};

async function search(q, env, json) {
  q = q.trim().slice(0, 200);
  if (!q) return json({ results: [] });
  const r = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${env.TAVILY_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: q + ' yarn', search_depth: 'basic', max_results: 8 })
  });
  if (r.status === 429 || r.status === 432) return json({ error: 'quota' }, 429);
  if (!r.ok) return json({ error: 'upstream' }, 502);
  const data = await r.json();
  const results = (data.results || []).slice(0, 8).map(x => ({ title: String(x.title || ''), url: String(x.url || ''), site: siteOf(x.url) }));
  return json({ results });
}

function siteOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return ''; } }
function webUrl(u, base) { try { const x = new URL(u, base); return /^https?:$/.test(x.protocol) ? x : null; } catch (e) { return null; } }

async function photo(page, cors, json) {
  const pageUrl = webUrl(page || '');
  if (!pageUrl) return json({ error: 'no-photo' }, 404);
  const r = await fetch(pageUrl.href, { headers: { 'Accept': 'text/html', 'User-Agent': 'Mozilla/5.0 (StitchChart yarn lookup)' }, redirect: 'follow' });
  if (!r.ok) return json({ error: 'no-photo' }, 404);
  const html = (await r.text()).slice(0, 600000);
  const meta = name => { const m = html.match(new RegExp(`<meta[^>]+(?:property|name)=["']${name}["'][^>]*>`, 'i')); const c = m && m[0].match(/content=["']([^"']+)["']/i); return c && c[1]; };
  let src = meta('og:image') || meta('og:image:url') || meta('twitter:image');
  if (!src) { const m = html.match(/<img[^>]+src=["']([^"']*product[^"']*)["']/i); src = m && m[1]; }
  const imgUrl = src && webUrl(src.replace(/&amp;/g, '&'), pageUrl.href);
  if (!imgUrl) return json({ error: 'no-photo' }, 404);
  return image(imgUrl.href, cors, json);
}

async function image(u, cors, json) {
  const imgUrl = webUrl(u || '');
  if (!imgUrl) return json({ error: 'no-photo' }, 404);
  const r = await fetch(imgUrl.href, { headers: { 'Accept': 'image/*' }, redirect: 'follow' });
  const type = r.headers.get('Content-Type') || '';
  if (!r.ok || !type.startsWith('image/')) return json({ error: 'no-photo' }, 404);
  const buf = await r.arrayBuffer();
  if (buf.byteLength > MAX_IMAGE_BYTES) return json({ error: 'no-photo' }, 404);
  return new Response(buf, { headers: { ...cors, 'Content-Type': type, 'Cache-Control': 'public, max-age=86400' } });
}
