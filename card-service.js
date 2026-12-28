const PokemonrCardService = (() => {
const POKEMON_API = 'https://api.tcgdex.net/v2/fr';
const POKEMON_API_EN = 'https://api.tcgdex.net/v2/en';
const POKEMON_TCG_API = 'https://api.pokemontcg.io/v2';
const VALO_TCG_API = 'https://api.valotcg.com';
const ONE_PIECE_API = 'https://optcgapi.com/api';
const MAX_POKEMON_MATCHES = 20;

class CardLookupError extends Error {
  constructor(message) {
    super(message);
    this.name = 'CardLookupError';
  }
}

function normalizeCode(input) {
  return String(input ?? '').trim().replace(/\s+/g, ' ');
}

function parseOnePieceId(code) {
  const match = code.toUpperCase().match(/^(OP|ST|EB|PRB)-?(\d{2})-(\d{3})$/);
  return match ? `${match[1]}${match[2]}-${match[3]}` : null;
}

function parseCardCode(input, game = 'auto') {
  const code = normalizeCode(input);
  if (!code) {
    throw new CardLookupError('Entrez un code de carte.');
  }

  const collector = code.match(/^(\d+)\s*\/\s*(\d+)$/);
  const onePieceId = parseOnePieceId(code);
  const detectedGame = collector ? 'pokemon' : onePieceId ? 'one-piece' : 'pokemon';
  const selectedGame = game === 'auto' ? detectedGame : game;

  if (selectedGame === 'pokemon') {
    if (collector) {
      return {
        game: 'pokemon',
        type: 'collector',
        number: Number(collector[1]),
        total: Number(collector[2]),
        code,
      };
    }
    if (/^[A-Za-z0-9]+-[A-Za-z0-9]+$/.test(code)) {
      return { game: 'pokemon', type: 'id', id: code, code };
    }
    throw new CardLookupError('Code Pokémon invalide. Utilisez par exemple 008/182 ou sv04-008.');
  }

  if (selectedGame === 'one-piece') {
    if (!onePieceId) {
      throw new CardLookupError('Code One Piece invalide. Utilisez par exemple OP01-001.');
    }
    return { game: 'one-piece', type: 'id', id: onePieceId, code };
  }

  throw new CardLookupError('Jeu non pris en charge.');
}

async function fetchJson(url, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url);
  } catch {
    throw new CardLookupError('Impossible de contacter le service de cartes.');
  }

  if (!response.ok) {
    if (response.status === 404) {
      throw new CardLookupError('Carte introuvable.');
    }
    throw new CardLookupError(`Le service de cartes a répondu avec une erreur (${response.status}).`);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new CardLookupError('Le service de cartes a retourné une réponse invalide.');
  }

  if (data && !Array.isArray(data) && typeof data.error === 'string') {
    throw new CardLookupError('Carte introuvable.');
  }
  return data;
}

function pokemonImage(detail) {
  if (!detail.image) {
    return null;
  }
  const image = detail.image.replace(/\/$/, '');
  return /\.(png|jpe?g|webp)$/i.test(image) ? image : `${image}/high.webp`;
}

function variantLabel(variant) {
  const labels = {
    normal: 'Normal',
    reverse: 'Reverse',
    holo: 'Holo',
    promo: 'Promo',
    unlimited: 'édition illimitée',
    shadowless: 'sans ombre',
    'first-edition': '1re édition',
    '1st-edition': '1re édition',
  };
  const parts = [];
  if (variant.type) {
    parts.push(labels[variant.type] || variant.type);
  }
  if (variant.subtype) {
    parts.push(labels[variant.subtype] || variant.subtype);
  }
  if (Array.isArray(variant.stamp)) {
    parts.push(...variant.stamp.map(stamp => labels[stamp] || stamp));
  }
  return parts.join(' · ') || 'Standard';
}

function tcgplayerPrice(pricing) {
  const candidates = [];
  const collect = value => {
    if (!value || typeof value !== 'object') {
      return;
    }
    for (const [key, priority] of [['marketPrice', 0], ['midPrice', 1], ['lowPrice', 2]]) {
      if (Number.isFinite(value[key])) {
        candidates.push({ price: value[key], priority });
      }
    }
    Object.values(value).forEach(collect);
  };
  collect(pricing);
  candidates.sort((a, b) => a.priority - b.priority);
  if (candidates.length === 0) {
    return null;
  }
  return {
    price: candidates[0].price,
    currency: pricing?.unit || 'USD',
    source: 'TCGplayer via TCGDex',
  };
}

function pokemonPrice(variant) {
  const cardmarket = variant.pricing?.cardmarket;
  const cardmarketPrice = cardmarket?.avg ?? cardmarket?.low;
  if (Number.isFinite(cardmarketPrice)) {
    return {
      price: cardmarketPrice,
      currency: cardmarket.unit || 'EUR',
      source: 'Cardmarket via TCGDex',
    };
  }
  return tcgplayerPrice(variant.pricing?.tcgplayer);
}

function hasPricedPokemonVariant(detail) {
  return Array.isArray(detail.variants_detailed)
    && detail.variants_detailed.some(variant => pokemonPrice(variant));
}

function pokemonResults(detail) {
  const set = detail.set ?? {};
  const total = set.cardCount?.official ?? set.cardCount?.total;
  const base = {
    game: 'pokemon',
    id: detail.id,
    name: detail.name,
    setName: set.name ?? '',
    code: total ? `${detail.localId}/${total}` : detail.localId,
    rarity: detail.rarity ?? '',
    image: pokemonImage(detail),
  };
  const variants = Array.isArray(detail.variants_detailed) ? detail.variants_detailed : [];
  if (variants.length === 0) {
    return [{ ...base, variant: 'Standard', price: null, currency: 'EUR', source: 'TCGDex' }];
  }

  return variants.map(variant => ({
    ...base,
    variant: variantLabel(variant),
    ...(pokemonPrice(variant) || { price: null, currency: 'EUR', source: 'TCGDex' }),
  }));
}

async function fetchPokemonDetail(id, fetchImpl) {
  let frenchDetail = null;
  try {
    frenchDetail = await fetchJson(`${POKEMON_API}/cards/${id}`, fetchImpl);
  } catch (error) {
    if (error.message !== 'Carte introuvable.') {
      throw error;
    }
  }

  if (frenchDetail && hasPricedPokemonVariant(frenchDetail)) {
    return frenchDetail;
  }

  try {
    const englishDetail = await fetchJson(`${POKEMON_API_EN}/cards/${id}`, fetchImpl);
    if (!frenchDetail || hasPricedPokemonVariant(englishDetail)) {
      return englishDetail;
    }
    return frenchDetail;
  } catch (error) {
    if (frenchDetail) {
      return frenchDetail;
    }
    throw error;
  }
}

async function pokemonTcgPrice(id, fetchImpl) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const payload = await fetchJson(`${POKEMON_TCG_API}/cards/${id}`, fetchImpl);
      const card = payload?.data;
      if (!card) {
        return null;
      }
      const cardmarket = card.cardmarket?.prices;
      const cardmarketPrice = cardmarket?.averageSellPrice ?? cardmarket?.lowPrice;
      if (Number.isFinite(cardmarketPrice)) {
        return {
          price: cardmarketPrice,
          currency: 'EUR',
          source: 'Cardmarket via Pokémon TCG API',
        };
      }
      const tcgplayerPrices = Object.values(card.tcgplayer?.prices || {});
      for (const key of ['market', 'mid', 'low']) {
        const match = tcgplayerPrices.find(prices => Number.isFinite(prices?.[key]));
        if (match) {
          return {
            price: match[key],
            currency: 'USD',
            source: 'TCGplayer via Pokémon TCG API',
          };
        }
      }
      return null;
    } catch {
      if (attempt === 1) {
        return null;
      }
    }
  }
  return null;
}

async function withPokemonFallbackPrice(detail, results, fetchImpl) {
  if (results.length === 0 || results.some(result => typeof result.price === 'number')) {
    return results;
  }
  const fallback = await pokemonTcgPrice(detail.id, fetchImpl);
  if (!fallback) {
    return results;
  }
  return [{ ...results[0], ...fallback }, ...results.slice(1)];
}

async function lookupPokemonCollector(parsed, fetchImpl) {
  const [sets, summaries] = await Promise.all([
    fetchJson(`${POKEMON_API_EN}/sets`, fetchImpl),
    fetchJson(`${POKEMON_API_EN}/cards?localId=${parsed.number}`, fetchImpl),
  ]);

  if (!Array.isArray(sets) || !Array.isArray(summaries)) {
    throw new CardLookupError('Le service Pokémon a retourné une réponse invalide.');
  }

  const setsById = new Map(sets.map(set => [set.id, set]));
  const matches = summaries.filter(summary => {
    const separator = summary.id.lastIndexOf('-');
    const set = setsById.get(summary.id.slice(0, separator));
    return set
      && Number(summary.localId) === parsed.number
      && (set.cardCount?.official === parsed.total || set.cardCount?.total === parsed.total);
  });

  if (matches.length === 0) {
    throw new CardLookupError(`Aucune carte Pokémon ne correspond à ${parsed.code}.`);
  }
  if (matches.length > MAX_POKEMON_MATCHES) {
    throw new CardLookupError('Trop de correspondances. Utilisez le code complet de l’extension, par exemple sv04-008.');
  }

  const details = await Promise.all(
    matches.map(match => fetchPokemonDetail(match.id, fetchImpl)),
  );
  const results = await Promise.all(
    details.map(detail => withPokemonFallbackPrice(detail, pokemonResults(detail), fetchImpl)),
  );
  return results.flat();
}

async function lookupPokemonId(parsed, fetchImpl) {
  const detail = await fetchPokemonDetail(parsed.id, fetchImpl);
  return withPokemonFallbackPrice(detail, pokemonResults(detail), fetchImpl);
}

async function lookupOnePiece(parsed, fetchImpl) {
  const endpoint = parsed.id.startsWith('ST') ? 'decks' : 'sets';
  const data = await fetchJson(`${ONE_PIECE_API}/${endpoint}/card/${parsed.id}/`, fetchImpl);
  if (!Array.isArray(data) || data.length === 0) {
    throw new CardLookupError(`Aucune carte One Piece ne correspond à ${parsed.code}.`);
  }

  const numericPrice = value => {
    if (value === null || value === undefined || value === '') {
      return null;
    }
    const price = Number(value);
    return Number.isFinite(price) ? price : null;
  };
  const results = data.map(variant => {
    const imageId = variant.card_image_id || parsed.id;
    const marketPrice = numericPrice(variant.market_price);
    const inventoryPrice = numericPrice(variant.inventory_price);
    return {
      game: 'one-piece',
      id: variant.card_set_id || parsed.id,
      name: variant.card_name || parsed.id,
      setName: variant.set_name || variant.set_id || '',
      code: variant.card_set_id || parsed.id,
      rarity: variant.rarity || '',
      variant: /parallel/i.test(variant.card_name || '') ? 'Parallel' : 'Standard',
      image: variant.card_image
        || `https://en.onepiece-cardgame.com/images/cardlist/card/${imageId}.png`,
      price: marketPrice ?? inventoryPrice,
      currency: 'USD',
      source: marketPrice !== null
        ? 'OPTCG API'
        : inventoryPrice !== null ? 'Prix inventaire via OPTCG API' : 'OPTCG API',
    };
  });
  return results;
}

async function fetchValoJson(url, apiKey, fetchImpl) {
  let response;
  try {
    response = await fetchImpl(url, {
      headers: { Authorization: `Bearer ${apiKey}` },
    });
  } catch {
    throw new CardLookupError('Impossible de contacter ValoTCG.');
  }

  if (!response.ok) {
    if (response.status === 401) {
      throw new CardLookupError('Clé API ValoTCG invalide ou expirée.');
    }
    if (response.status === 403) {
      throw new CardLookupError('Accès ValoTCG refusé pour cette clé.');
    }
    if (response.status === 429) {
      throw new CardLookupError('Quota ValoTCG atteint. Réessayez plus tard.');
    }
    throw new CardLookupError(`ValoTCG a répondu avec une erreur (${response.status}).`);
  }

  try {
    return await response.json();
  } catch {
    throw new CardLookupError('ValoTCG a retourné une réponse invalide.');
  }
}

function selectValoPrice(prices) {
  if (!Array.isArray(prices)) {
    return null;
  }
  const available = prices.filter(price => price.status === 'available' && Number.isFinite(price.amount));
  const rank = price => {
    if (price.source === 'cardmarket' && price.metric === 'trend') {
      return 0;
    }
    if (price.source === 'cardmarket' && price.metric === 'avg_30d') {
      return 1;
    }
    if (price.currency === 'EUR') {
      return 2;
    }
    if (price.source === 'cardmarket') {
      return 3;
    }
    return 4;
  };
  available.sort((a, b) => rank(a) - rank(b));
  return available[0] || null;
}

async function lookupValoTCG(parsed, apiKey, fetchImpl, valoRequest, allowStoredKey = false) {
  if (apiKey && !/^vd_(test|live)_/.test(apiKey)) {
    throw new CardLookupError('Format de clé API ValoTCG invalide.');
  }
  if (!apiKey && !allowStoredKey) {
    throw new CardLookupError('Une clé API ValoTCG est requise.');
  }

  const request = valoRequest || ((url, key) => fetchValoJson(url, key, fetchImpl));
  const game = parsed.game === 'one-piece' ? 'onepiece' : 'pokemon';
  let query = parsed.code;
  if (parsed.type === 'id') {
    query = parsed.game === 'pokemon' ? parsed.id.split('-').pop() : parsed.id;
  }
  const identifyUrl = `${VALO_TCG_API}/data/v1/analysis/identify?q=${encodeURIComponent(query)}&game=${game}`;
  const identified = await request(identifyUrl, apiKey);
  const candidates = Array.isArray(identified.candidates) ? identified.candidates.slice(0, 3) : [];
  const results = await Promise.all(candidates.map(async candidate => {
    const card = candidate.card;
    if (!card || card.card_id === null || card.card_id === undefined) {
      return null;
    }
    const priceData = await request(
      `${VALO_TCG_API}/data/v1/cards/${encodeURIComponent(card.card_id)}/prices`,
      apiKey,
    );
    const quote = selectValoPrice(priceData.prices) || {};
    return {
      game: parsed.game,
      id: String(card.card_id),
      name: card.name || card.name_en || query,
      setName: card.edition?.name || '',
      code: card.printed_number || card.number || query,
      rarity: card.rarity || '',
      variant: quote.variant || 'Standard',
      image: card.image_url || null,
      price: Number.isFinite(quote.amount) ? quote.amount : null,
      currency: quote.currency || 'EUR',
      source: quote.source ? `Data: ValoTCG · ${quote.source}` : 'Data: ValoTCG',
    };
  }));
  return results.filter(Boolean);
}

async function lookupCard(input, game = 'auto', fetchImpl = globalThis.fetch, options = {}) {
  const parsed = parseCardCode(input, game);
  let results;
  if (parsed.game === 'pokemon') {
    results = parsed.type === 'collector'
      ? await lookupPokemonCollector(parsed, fetchImpl)
      : await lookupPokemonId(parsed, fetchImpl);
  } else {
    results = await lookupOnePiece(parsed, fetchImpl);
  }
  const hasPricedResults = results.some(result => typeof result.price === 'number');
  const canUseValo = options.valotcgApiKey || options.allowStoredValoKey;
  if (hasPricedResults || !canUseValo) {
    return results;
  }
  const valoResults = await lookupValoTCG(
    parsed,
    options.valotcgApiKey || '',
    fetchImpl,
    options.valoRequest,
    options.allowStoredValoKey,
  );
  return valoResults.length > 0 ? valoResults : results;
}

return { CardLookupError, parseCardCode, lookupCard };
})();

if (typeof module === 'object' && module.exports) {
  module.exports = PokemonrCardService;
} else {
  globalThis.PokemonrCardService = PokemonrCardService;
}
