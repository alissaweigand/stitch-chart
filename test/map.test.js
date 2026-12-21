// MAP.md must stay in step with the code: every file listed, no stale paths.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');

test('map-names-every-file', () => {
  const map = fs.readFileSync(path.join(root, 'MAP.md'), 'utf8');
  const files = ['index.html', 'sw.js',
    ...['js', 'js/studio', 'css', 'helper'].flatMap(d => fs.readdirSync(path.join(root, d)).filter(f => /\.(js|css)$/.test(f)).map(f => `${d}/${f}`))];
  for (const f of files) assert.ok(map.includes(f), `MAP.md does not mention ${f}`);
  for (const m of map.matchAll(/\b((?:js|css|helper|test)\/(?:[\w-]+\/)?[\w.-]+\.(?:js|css|json))\b/g))
    assert.ok(fs.existsSync(path.join(root, m[1])), `MAP.md mentions ${m[1]}, which does not exist`);
});
