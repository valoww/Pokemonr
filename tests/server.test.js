const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const test = require('node:test');

const { createAppServer, parseOcrText } = require('../server.js');

test('parse le nom, le numéro et la date du texte OCR', () => {
  const result = parseOcrText('Mewtwo & Mew-GX\n242/236\nCopyright 1999-2000\nRare Rainbow');
  assert.equal(result.number, '242/236');
  assert.equal(result.date, '1999-2000');
  assert.match(result.name, /Mewtwo/);
});

test('sert la collection, le cache ValoTCG et le scan', async t => {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pokemonr-'));
  const valoKeyFile = path.join(dataDir, 'valotcg-api.txt');
  fs.writeFileSync(valoKeyFile, 'vd_test_example');
  const upstreamCalls = [];
  const server = createAppServer({
    dataDir,
    valoKeyFile,
    fetchImpl: async (url, options) => {
      upstreamCalls.push({ url, authorization: options.headers.Authorization });
      return new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      });
    },
    recognize: async () => 'Mewtwo & Mew-GX\n242/236\nCopyright 1999-2000',
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  const createdResponse = await fetch(`${base}/api/collection`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Carte test',
      code: '008/182',
      price: 1.23,
      currency: 'EUR',
      apiKey: 'vd_test_example',
    }),
  });
  assert.equal(createdResponse.status, 201);
  const created = await createdResponse.json();
  const collection = await (await fetch(`${base}/api/collection`)).json();
  assert.equal(collection.length, 1);
  assert.equal(collection[0].id, created.id);
  assert.ok(!fs.readFileSync(path.join(dataDir, 'collection.json'), 'utf8').includes('vd_test_example'));

  const removed = await fetch(`${base}/api/collection/${created.id}`, { method: 'DELETE' });
  assert.deepEqual(await removed.json(), []);

  const proxyPath = '/data/v1/analysis/identify?q=008%2F182&game=pokemon';
  const proxyResponse = await fetch(`${base}/api/valo/proxy`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ path: proxyPath }),
  });
  assert.equal(proxyResponse.status, 200);
  assert.equal(upstreamCalls[0].url, `https://api.valotcg.com${proxyPath}`);
  assert.equal(upstreamCalls[0].authorization, 'Bearer vd_test_example');
  const cacheRaw = fs.readFileSync(path.join(dataDir, 'valo-cache.json'), 'utf8');
  assert.equal(JSON.parse(cacheRaw).length, 1);
  assert.ok(!cacheRaw.includes('vd_test_example'));

  const cleared = await fetch(`${base}/api/cache`, { method: 'DELETE' });
  assert.equal(cleared.status, 200);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(dataDir, 'valo-cache.json'), 'utf8')), []);

  const image = `data:image/png;base64,${Buffer.from('image').toString('base64')}`;
  const scanResponse = await fetch(`${base}/api/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image }),
  });
  assert.equal(scanResponse.status, 200);
  const scan = await scanResponse.json();
  assert.equal(scan.number, '242/236');
  assert.equal(scan.date, '1999-2000');
});
