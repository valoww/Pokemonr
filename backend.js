const PokemonrBackend = (() => {
  const isFile = typeof location !== 'undefined' && location.protocol === 'file:';
  const collectionKey = 'pokemonr.collection';
  const cacheKey = 'pokemonr.valoCache';
  const memoryStorage = new Map();

  function readStorage(key, fallback) {
    if (memoryStorage.has(key)) {
      return memoryStorage.get(key);
    }
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  }

  function writeStorage(key, value) {
    memoryStorage.set(key, value);
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  function makeId() {
    if (globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function') {
      return globalThis.crypto.randomUUID();
    }
    return `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function sanitizeCard(card) {
    return {
      game: String(card.game || '').slice(0, 50),
      name: String(card.name || '').trim().slice(0, 200),
      setName: String(card.setName || '').slice(0, 200),
      code: String(card.code || '').slice(0, 100),
      rarity: String(card.rarity || '').slice(0, 100),
      variant: String(card.variant || '').slice(0, 100),
      image: String(card.image || '').slice(0, 1000),
      price: Number.isFinite(card.price) ? card.price : null,
      currency: String(card.currency || 'EUR').slice(0, 10),
      source: String(card.source || '').slice(0, 200),
    };
  }

  function valoError(status, data) {
    if (status === 401) {
      if (data?.error?.code === 'invalid_api_key' || data?.error?.code === 'api_key_expired') {
        return new Error('Clé API ValoTCG invalide ou expirée.');
      }
      return new Error(data?.error?.message || data?.error || 'Clé API ValoTCG requise.');
    }
    if (status === 403) {
      return new Error('Accès ValoTCG refusé pour cette clé.');
    }
    if (status === 429) {
      return new Error('Quota ValoTCG atteint. Réessayez plus tard.');
    }
    return new Error(data?.error?.message || data?.error || 'ValoTCG a répondu avec une erreur.');
  }

  async function valoRequest(url, apiKey) {
    const parsed = new URL(url);
    if (isFile && !apiKey) {
      throw new Error('Entrez une clé API ValoTCG ou utilisez npm start avec valotcg-api.txt.');
    }
    if (!isFile) {
      const headers = { 'Content-Type': 'application/json' };
      if (apiKey) {
        headers.Authorization = `Bearer ${apiKey}`;
      }
      const response = await fetch('/api/valo/proxy', {
        method: 'POST',
        headers,
        body: JSON.stringify({ path: `${parsed.pathname}${parsed.search}` }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw valoError(response.status, data);
      }
      return data;
    }

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
    const data = await response.json();
    if (!response.ok) {
      throw valoError(response.status, data);
    }
    const entries = readStorage(cacheKey, []);
    entries.push({
      path: `${parsed.pathname}${parsed.search}`,
      status: response.status,
      body: data,
      savedAt: new Date().toISOString(),
    });
    writeStorage(cacheKey, entries.slice(-200));
    return data;
  }

  async function request(path, options = {}) {
    const response = await fetch(path, options);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Erreur du serveur local.');
    }
    return data;
  }

  function getCollection() {
    if (!isFile) {
      return request('/api/collection');
    }
    return Promise.resolve(readStorage(collectionKey, []));
  }

  function addToCollection(card) {
    if (!isFile) {
      return request('/api/collection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(card),
      });
    }
    const item = { ...sanitizeCard(card), id: makeId(), addedAt: new Date().toISOString() };
    if (!item.name) {
      return Promise.reject(new Error('Le nom de la carte est requis.'));
    }
    const items = readStorage(collectionKey, []);
    items.push(item);
    writeStorage(collectionKey, items);
    return Promise.resolve(item);
  }

  function removeFromCollection(id) {
    if (!isFile) {
      return request(`/api/collection/${encodeURIComponent(id)}`, { method: 'DELETE' });
    }
    const items = readStorage(collectionKey, []).filter(item => item.id !== id);
    writeStorage(collectionKey, items);
    return Promise.resolve(items);
  }

  async function scan(image) {
    if (!isFile) {
      return request('/api/scan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image }),
      });
    }
    if (!globalThis.Tesseract || !globalThis.PokemonrOcr) {
      throw new Error('Le moteur OCR ne peut pas être chargé. Vérifiez votre connexion.');
    }
    const worker = await globalThis.Tesseract.createWorker('fra+eng');
    try {
      const { data } = await worker.recognize(image);
      return globalThis.PokemonrOcr.parseOcrText(data.text);
    } finally {
      await worker.terminate();
    }
  }

  function clearCache() {
    if (!isFile) {
      return request('/api/cache', { method: 'DELETE' });
    }
    writeStorage(cacheKey, []);
    return Promise.resolve({ ok: true });
  }

  function extractApiKey(text) {
    const match = String(text || '').match(/vd_(?:test|live)_[A-Za-z0-9_-]+/);
    return match ? match[0] : null;
  }

  return {
    valoRequest,
    extractApiKey,
    getCollection,
    addToCollection,
    removeFromCollection,
    scan,
    clearCache,
    isFile,
  };
})();

if (typeof module === 'object' && module.exports) {
  module.exports = PokemonrBackend;
} else {
  globalThis.PokemonrBackend = PokemonrBackend;
}
