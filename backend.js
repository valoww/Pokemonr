const PokemonrBackend = (() => {
  const isFile = typeof location !== 'undefined' && location.protocol === 'file:';

  function valoError(status, data) {
    if (status === 401) {
      return new Error('Clé API ValoTCG invalide ou expirée.');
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
    if (isFile) {
      const response = await fetch(url, {
        headers: { Authorization: `Bearer ${apiKey}` },
      });
      const data = await response.json();
      if (!response.ok) {
        throw valoError(response.status, data);
      }
      return data;
    }

    const response = await fetch('/api/valo/proxy', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ path: `${parsed.pathname}${parsed.search}` }),
    });
    const data = await response.json();
    if (!response.ok) {
      throw valoError(response.status, data);
    }
    return data;
  }

  async function request(path, options = {}) {
    if (isFile) {
      throw new Error('Lancez npm start pour utiliser la collection, le cache et le scan.');
    }
    const response = await fetch(path, options);
    const data = await response.json();
    if (!response.ok) {
      throw new Error(data.error || 'Erreur du serveur local.');
    }
    return data;
  }

  function getCollection() {
    return request('/api/collection');
  }

  function addToCollection(card) {
    return request('/api/collection', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(card),
    });
  }

  function removeFromCollection(id) {
    return request(`/api/collection/${encodeURIComponent(id)}`, { method: 'DELETE' });
  }

  function scan(image) {
    return request('/api/scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image }),
    });
  }

  function clearCache() {
    return request('/api/cache', { method: 'DELETE' });
  }

  return {
    valoRequest,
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
