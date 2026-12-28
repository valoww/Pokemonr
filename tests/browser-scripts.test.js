const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('l’application se charge sans modules ES', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.doesNotMatch(html, /type="module"/);
  assert.match(html, /id="valotcg-api-key"/);
  assert.match(html, /id="valotcg-api-file"/);
  assert.match(html, /type="password"/);
  assert.match(html, /id="card-image"/);
  assert.match(html, /id="camera-button"/);
  assert.match(html, /id="choose-file-button"/);
  assert.match(html, /id="camera-preview"/);
  assert.match(html, /id="collection-items"/);
  assert.match(html, /src="ocr-parser.js"/);
  assert.match(html, /tesseract\.js@7/);
  assert.ok(html.indexOf('src="ocr-parser.js"') < html.indexOf('src="backend.js"'));
  assert.ok(html.indexOf('src="card-service.js"') < html.indexOf('src="backend.js"'));
  assert.ok(html.indexOf('src="backend.js"') < html.indexOf('src="app.js"'));

  const context = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, 'card-service.js'), 'utf8'), context);
  assert.equal(typeof context.PokemonrCardService.lookupCard, 'function');
  assert.equal(typeof context.PokemonrCardService.parseCardCode, 'function');

  const backendContext = vm.createContext({});
  vm.runInContext(fs.readFileSync(path.join(root, 'backend.js'), 'utf8'), backendContext);
  assert.equal(typeof backendContext.PokemonrBackend.valoRequest, 'function');
  assert.equal(typeof backendContext.PokemonrBackend.scan, 'function');
});
