const assert = require('node:assert/strict');
const test = require('node:test');

const { lookupCard, parseCardCode } = require('../card-service.js');

function jsonResponse(data, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => data,
  };
}

function pokemonDetail(id, localId, name, setId, setName, price) {
  return {
    id,
    localId,
    name,
    rarity: 'Common',
    image: `https://assets.tcgdex.net/fr/${setId}/${localId}`,
    set: {
      id: setId,
      name: setName,
      cardCount: { official: 182, total: 266 },
    },
    variants_detailed: [
      {
        type: 'normal',
        pricing: { cardmarket: { avg: price, unit: 'EUR' } },
      },
    ],
  };
}

test('parse les codes Pokémon et One Piece', () => {
  assert.deepEqual(parseCardCode('008/182'), {
    game: 'pokemon',
    type: 'collector',
    number: 8,
    total: 182,
    code: '008/182',
  });
  assert.equal(parseCardCode('sv04-008').id, 'sv04-008');
  assert.equal(parseCardCode('OP-01-001').id, 'OP01-001');
  assert.equal(parseCardCode('ST01-001').game, 'one-piece');
  assert.throws(() => parseCardCode(''), /Entrez un code/);
  assert.throws(() => parseCardCode('abc', 'one-piece'), /Code One Piece invalide/);
});

test('filtre les cartes Pokémon par numéro et total d’extension', async () => {
  const sets = [
    { id: 'sv04', cardCount: { official: 182, total: 266 } },
    { id: 'sv10', cardCount: { official: 182, total: 244 } },
    { id: 'base1', cardCount: { official: 102, total: 102 } },
  ];
  const summaries = [
    { id: 'sv04-008', localId: '008' },
    { id: 'sv10-008', localId: '008' },
    { id: 'base1-8', localId: '8' },
  ];
  const details = {
    'sv04-008': pokemonDetail('sv04-008', '008', 'Bounsweet', 'sv04', 'Paradox Rift', 0.03),
    'sv10-008': pokemonDetail('sv10-008', '008', "Cynthia's Roserade", 'sv10', 'Destined Rivals', 0.05),
  };
  const mockFetch = async url => {
    if (url.endsWith('/sets')) {
      return jsonResponse(sets);
    }
    if (url.includes('/cards?localId=')) {
      return jsonResponse(summaries);
    }
    const id = url.split('/').pop();
    return details[id] ? jsonResponse(details[id]) : jsonResponse({}, 404);
  };

  const results = await lookupCard('008/182', 'auto', mockFetch);
  assert.deepEqual(results.map(result => result.id).sort(), ['sv04-008', 'sv10-008']);
  assert.equal(results[0].image, 'https://assets.tcgdex.net/fr/sv04/008/high.webp');
  assert.equal(results[0].price, 0.03);
  assert.equal(results[0].currency, 'EUR');
});

test('normalise les codes One Piece et retourne les variantes', async () => {
  const mockFetch = async url => {
    assert.equal(url, 'https://optcgapi.com/api/sets/card/OP01-001/');
    return jsonResponse([
      {
        card_set_id: 'OP01-001',
        card_name: 'Roronoa Zoro (001)',
        set_name: 'Romance Dawn',
        rarity: 'L',
        card_image_id: 'OP01-001',
        card_image: 'https://optcgapi.com/media/static/Card_Images/OP01-001.jpg',
        market_price: 1.41,
      },
      {
        card_set_id: 'OP01-001',
        card_name: 'Roronoa Zoro (001) (Parallel)',
        set_name: 'Romance Dawn',
        rarity: 'L',
        card_image_id: 'OP01-001_p1',
        card_image: 'https://optcgapi.com/media/static/Card_Images/OP01-001_p1.jpg',
        market_price: 644.09,
      },
    ]);
  };

  const results = await lookupCard('OP-01-001', 'auto', mockFetch);
  assert.equal(results.length, 2);
  assert.equal(results[0].price, 1.41);
  assert.equal(results[0].currency, 'USD');
  assert.equal(results[1].variant, 'Parallel');
});

test('signale une carte One Piece introuvable', async () => {
  const mockFetch = async () => jsonResponse({ error: 'Card not found.' });
  await assert.rejects(
    () => lookupCard('OP01-999', 'auto', mockFetch),
    /Carte introuvable/,
  );
});

test('utilise TCGplayer et conserve les variantes sans prix Pokémon', async () => {
  const detail = {
    id: 'base1-4',
    localId: '4',
    name: 'Charizard',
    rarity: 'Rare',
    image: 'https://assets.tcgdex.net/fr/base/base1/4',
    set: { name: 'Base', cardCount: { official: 102, total: 102 } },
    variants_detailed: [
      {
        type: 'normal',
        pricing: { tcgplayer: { unit: 'USD', normal: { marketPrice: 1.23 } } },
      },
      { type: 'holo', subtype: 'Copyright 1999-2000' },
    ],
  };
  const mockFetch = async () => jsonResponse(detail);

  const results = await lookupCard('base1-4', 'pokemon', mockFetch);
  assert.equal(results.length, 2);
  assert.equal(results[0].price, 1.23);
  assert.equal(results[0].currency, 'USD');
  assert.match(results[0].source, /TCGplayer/);
  assert.equal(results[1].price, null);
});

test('utilise le prix inventaire One Piece et conserve les variantes sans prix', async () => {
  const mockFetch = async () => jsonResponse([
    {
      card_set_id: 'OP01-001',
      card_name: 'Roronoa Zoro (001)',
      market_price: null,
      inventory_price: 0.85,
    },
    {
      card_set_id: 'OP01-001',
      card_name: 'Roronoa Zoro (001) (Parallel)',
      market_price: null,
      inventory_price: null,
    },
  ]);

  const results = await lookupCard('OP01-001', 'auto', mockFetch);
  assert.equal(results.length, 2);
  assert.equal(results[0].price, 0.85);
  assert.match(results[0].source, /inventaire/);
  assert.equal(results[1].price, null);
});

test('essaie le catalogue anglais si le français n’a aucun prix', async () => {
  const frenchDetail = pokemonDetail('base1-4', '4', 'Charizard', 'base1', 'Base', 0.03);
  frenchDetail.variants_detailed = [{ type: 'normal' }];
  const englishDetail = pokemonDetail('base1-4', '4', 'Charizard EN', 'base1', 'Base Set', 0.03);
  const mockFetch = async url => jsonResponse(url.includes('/fr/') ? frenchDetail : englishDetail);

  const results = await lookupCard('base1-4', 'pokemon', mockFetch);
  assert.equal(results[0].name, 'Charizard EN');
  assert.equal(results[0].price, 0.03);
});

test('utilise Pokémon TCG API quand TCGDex n’a aucun prix', async () => {
  const detail = pokemonDetail('sm12-242', '242', 'Magnéti', 'sm12', 'Cosmic Eclipse', 0.03);
  detail.variants_detailed = [{ type: 'normal' }];
  const mockFetch = async url => {
    if (url === 'https://api.pokemontcg.io/v2/cards/sm12-242') {
      return jsonResponse({ data: { cardmarket: { prices: { averageSellPrice: 13.58 } } } });
    }
    return jsonResponse(detail);
  };

  const results = await lookupCard('sm12-242', 'pokemon', mockFetch);
  assert.equal(results.length, 1);
  assert.equal(results[0].price, 13.58);
  assert.equal(results[0].currency, 'EUR');
  assert.match(results[0].source, /Pokémon TCG API/);
});

test('utilise ValoTCG en secours avec la clé fournie', async () => {
  const mockFetch = async (url, options) => {
    if (url.startsWith('https://optcgapi.com/')) {
      return jsonResponse([
        {
          card_set_id: 'OP01-001',
          card_name: 'Roronoa Zoro (001)',
          market_price: null,
          inventory_price: null,
        },
      ]);
    }
    if (url.startsWith('https://api.valotcg.com/data/v1/analysis/identify')) {
      assert.equal(options.headers.Authorization, 'Bearer vd_test_example');
      assert.match(url, /q=OP01-001/);
      assert.match(url, /game=onepiece/);
      return jsonResponse({
        candidates: [
          {
            card: {
              card_id: 123,
              name: 'Monkey.D.Luffy',
              number: '001',
              printed_number: '001',
              edition: { name: 'Romance Dawn' },
              image_url: 'https://cdn.valotcg.com/luffy.webp',
            },
          },
          {
            card: {
              card_id: 456,
              name: 'Another Card',
              number: '002',
              printed_number: '002',
              edition: { name: 'Romance Dawn' },
            },
          },
        ],
      });
    }
    if (url === 'https://api.valotcg.com/data/v1/cards/123/prices') {
      assert.equal(options.headers.Authorization, 'Bearer vd_test_example');
      return jsonResponse({
        prices: [
          { source: 'cardmarket', metric: 'low', amount: 9.99, currency: 'EUR', status: 'available' },
          { source: 'cardmarket', metric: 'trend', amount: 12.34, currency: 'EUR', status: 'available' },
        ],
      });
    }
    if (url === 'https://api.valotcg.com/data/v1/cards/456/prices') {
      return jsonResponse({ prices: [] });
    }
    return jsonResponse({}, 404);
  };

  const results = await lookupCard('OP01-001', 'auto', mockFetch, {
    valotcgApiKey: 'vd_test_example',
  });
  assert.equal(results.length, 2);
  assert.equal(results[0].price, 12.34);
  assert.equal(results[0].currency, 'EUR');
  assert.match(results[0].source, /Data: ValoTCG/);
  assert.equal(results[1].price, null);
});
