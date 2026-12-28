const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function createFileContext(overrides = {}) {
  const values = new Map();
  const localStorage = {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
  };
  const context = vm.createContext({
    location: { protocol: 'file:' },
    localStorage,
    URL,
    console,
    ...overrides,
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'ocr-parser.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'backend.js'), 'utf8'), context);
  return { context, values };
}

test('le mode fichier gère la collection sans serveur', async () => {
  const { context } = createFileContext();
  const backend = context.PokemonrBackend;
  const item = await backend.addToCollection({
    name: 'Carte test',
    code: '008/182',
    price: 1.23,
    currency: 'EUR',
    apiKey: 'vd_test_example',
  });
  const items = await backend.getCollection();
  assert.equal(items.length, 1);
  assert.equal(items[0].name, 'Carte test');
  assert.ok(!JSON.stringify(items).includes('vd_test_example'));
  await backend.removeFromCollection(item.id);
  assert.equal((await backend.getCollection()).length, 0);
});

test('le mode fichier conserve le cache ValoTCG sans la clé', async () => {
  const { context, values } = createFileContext({
    fetch: async () => ({
      ok: true,
      status: 200,
      json: async () => ({ items: [] }),
    }),
  });
  const backend = context.PokemonrBackend;
  const data = await backend.valoRequest(
    'https://api.valotcg.com/data/v1/analysis/identify?q=008%2F182&game=pokemon',
    'vd_test_example',
  );
  assert.equal(data.items.length, 0);
  const cacheRaw = values.get('pokemonr.valoCache');
  assert.equal(JSON.parse(cacheRaw).length, 1);
  assert.ok(!cacheRaw.includes('vd_test_example'));
  await backend.clearCache();
  assert.deepEqual(JSON.parse(values.get('pokemonr.valoCache')), []);
});

test('le scan navigateur utilise Tesseract et le parseur OCR', async () => {
  const { context } = createFileContext({
    Tesseract: {
      createWorker: async () => ({
        recognize: async () => ({
          data: { text: 'Mewtwo & Mew-GX\n242/236\nCopyright 1999-2000' },
        }),
        terminate: async () => {},
      }),
    },
  });
  const scan = await context.PokemonrBackend.scan('data:image/png;base64,AA==');
  assert.equal(scan.number, '242/236');
  assert.equal(scan.date, '1999-2000');
  assert.match(scan.name, /Mewtwo/);
});

test('extrait la clé ValoTCG d’un fichier TXT', () => {
  const { context } = createFileContext();
  const backend = context.PokemonrBackend;
  assert.equal(backend.extractApiKey('VOTRE_CLE_ICI\nvd_test_example'), 'vd_test_example');
  assert.equal(backend.extractApiKey('VOTRE_CLE_ICI'), null);
});
