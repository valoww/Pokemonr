const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const STATIC_FILES = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/index.html', ['index.html', 'text/html; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/card-service.js', ['card-service.js', 'text/javascript; charset=utf-8']],
  ['/backend.js', ['backend.js', 'text/javascript; charset=utf-8']],
  ['/styles.css', ['styles.css', 'text/css; charset=utf-8']],
]);

function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2));
}

function sendJson(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limit) {
        reject(new Error('Payload trop volumineux.'));
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function readJsonBody(req, limit = 1024 * 1024) {
  const text = await readBody(req, limit);
  try {
    return JSON.parse(text || '{}');
  } catch {
    const error = new Error('JSON invalide.');
    error.status = 400;
    throw error;
  }
}

function parseOcrText(text) {
  const lines = String(text || '')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  let number = null;
  let date = null;

  for (const line of lines) {
    const collector = line.match(/\b(\d{1,3}\s*\/\s*\d{1,3})\b/);
    const onePiece = line.match(/\b((?:OP|ST|EB|PRB)-?\d{2}-?\d{3})\b/i);
    if (collector) {
      number = collector[1].replace(/\s/g, '');
      break;
    }
    if (onePiece) {
      number = onePiece[1].toUpperCase();
      break;
    }
  }

  for (const line of lines) {
    const iso = line.match(/\b(\d{4}-\d{2}-\d{2})\b/);
    const french = line.match(/\b(\d{2}\/\d{2}\/\d{4})\b/);
    const copyright = line.match(/Copyright\s+(\d{4})(?:-(\d{4}))?/i);
    if (iso) {
      date = iso[1];
      break;
    }
    if (french) {
      date = french[1];
      break;
    }
    if (copyright) {
      date = copyright[2] ? `${copyright[1]}-${copyright[2]}` : copyright[1];
      break;
    }
  }

  const excluded = /copyright|your turn|once per turn|activate:|attack|weakness|retreat|don!!/i;
  const name = lines
    .filter(line => /[A-Za-zÀ-ÿ]/.test(line) && !excluded.test(line) && line.length <= 60)
    .filter(line => !number || !line.includes(number))
    .sort((a, b) => b.length - a.length)[0] || null;

  return { text: String(text || ''), name, number, date };
}

async function recognizeWithTesseract(buffer, cachePath) {
  const Tesseract = require('tesseract.js');
  const worker = await Tesseract.createWorker('fra+eng', Tesseract.OEM.LSTM_ONLY, { cachePath });
  try {
    const { data } = await worker.recognize(buffer);
    return data.text;
  } finally {
    await worker.terminate();
  }
}

function isAllowedValoPath(pathname) {
  return pathname === '/data/v1/analysis/identify'
    || /^\/data\/v1\/cards\/\d+\/prices$/.test(pathname);
}

function createAppServer(options = {}) {
  const dataDir = options.dataDir || path.join(__dirname, 'data');
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  fs.mkdirSync(dataDir, { recursive: true });
  const recognize = options.recognize || (buffer => recognizeWithTesseract(buffer, dataDir));
  const collectionFile = path.join(dataDir, 'collection.json');
  const cacheFile = path.join(dataDir, 'valo-cache.json');

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1');

      if (req.method === 'GET' && url.pathname === '/api/health') {
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'GET' && url.pathname === '/api/collection') {
        sendJson(res, 200, readJson(collectionFile, []));
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/collection') {
        const body = await readJsonBody(req);
        if (!body || typeof body.name !== 'string' || !body.name.trim()) {
          sendJson(res, 400, { error: 'Le nom de la carte est requis.' });
          return;
        }
        const item = {
          id: crypto.randomUUID(),
          game: String(body.game || '').slice(0, 50),
          name: body.name.trim().slice(0, 200),
          setName: String(body.setName || '').slice(0, 200),
          code: String(body.code || '').slice(0, 100),
          rarity: String(body.rarity || '').slice(0, 100),
          variant: String(body.variant || '').slice(0, 100),
          image: String(body.image || '').slice(0, 1000),
          price: Number.isFinite(body.price) ? body.price : null,
          currency: String(body.currency || 'EUR').slice(0, 10),
          source: String(body.source || '').slice(0, 200),
          addedAt: new Date().toISOString(),
        };
        const items = readJson(collectionFile, []);
        items.push(item);
        writeJson(collectionFile, items);
        sendJson(res, 201, item);
        return;
      }

      if (req.method === 'DELETE' && url.pathname.startsWith('/api/collection/')) {
        const id = decodeURIComponent(url.pathname.slice('/api/collection/'.length));
        const items = readJson(collectionFile, []).filter(item => item.id !== id);
        writeJson(collectionFile, items);
        sendJson(res, 200, items);
        return;
      }

      if (req.method === 'DELETE' && url.pathname === '/api/cache') {
        writeJson(cacheFile, []);
        sendJson(res, 200, { ok: true });
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/valo/proxy') {
        const authorization = req.headers.authorization || '';
        if (!authorization.startsWith('Bearer ')) {
          sendJson(res, 401, { error: 'Clé API ValoTCG requise.' });
          return;
        }
        const body = await readJsonBody(req);
        let target;
        try {
          const parsed = new URL(String(body.path || ''), 'https://api.valotcg.com');
          if (parsed.origin !== 'https://api.valotcg.com' || !isAllowedValoPath(parsed.pathname)) {
            sendJson(res, 400, { error: 'Chemin ValoTCG non autorisé.' });
            return;
          }
          target = `${parsed.pathname}${parsed.search}`;
        } catch {
          sendJson(res, 400, { error: 'Chemin ValoTCG invalide.' });
          return;
        }

        const response = await fetchImpl(`https://api.valotcg.com${target}`, {
          headers: { Authorization: authorization },
        });
        const text = await response.text();
        if (response.ok) {
          try {
            const entries = readJson(cacheFile, []);
            entries.push({
              path: target,
              status: response.status,
              body: JSON.parse(text),
              savedAt: new Date().toISOString(),
            });
            writeJson(cacheFile, entries.slice(-200));
          } catch {}
        }
        res.writeHead(response.status, {
          'Content-Type': response.headers.get('content-type') || 'application/json; charset=utf-8',
        });
        res.end(text);
        return;
      }

      if (req.method === 'POST' && url.pathname === '/api/scan') {
        const body = await readJsonBody(req, 12 * 1024 * 1024);
        const match = /^data:image\/(?:png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(body.image || '');
        if (!match) {
          sendJson(res, 400, { error: 'Image PNG, JPEG ou WebP requise.' });
          return;
        }
        const buffer = Buffer.from(match[1], 'base64');
        if (buffer.length > 8 * 1024 * 1024) {
          sendJson(res, 400, { error: 'Image trop volumineuse.' });
          return;
        }
        const text = await recognize(buffer);
        sendJson(res, 200, parseOcrText(text));
        return;
      }

      if (req.method === 'GET' && STATIC_FILES.has(url.pathname)) {
        const [file, contentType] = STATIC_FILES.get(url.pathname);
        res.writeHead(200, { 'Content-Type': contentType });
        fs.createReadStream(path.join(__dirname, file)).pipe(res);
        return;
      }

      sendJson(res, 404, { error: 'Route introuvable.' });
    } catch (error) {
      sendJson(res, error.status || 500, { error: error.status ? error.message : 'Erreur interne du serveur.' });
    }
  });

  return server;
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  const server = createAppServer();
  server.listen(port, '127.0.0.1', () => {
    console.log(`Pokemonr disponible sur http://127.0.0.1:${port}`);
  });
}

module.exports = { createAppServer, parseOcrText };
