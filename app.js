const { lookupCard } = globalThis.PokemonrCardService;

const form = document.querySelector('#search-form');
const input = document.querySelector('#card-code');
const game = document.querySelector('#game');
const valotcgApiKey = document.querySelector('#valotcg-api-key');
const button = document.querySelector('#search-button');
const status = document.querySelector('#status');
const results = document.querySelector('#results');

function formatPrice(result) {
  if (typeof result.price !== 'number') {
    return 'Prix indisponible';
  }
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: result.currency || 'USD',
  }).format(result.price);
}

function textElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) {
    element.className = className;
  }
  element.textContent = text;
  return element;
}

function createResultElement(result) {
  const article = document.createElement('article');
  article.className = 'card-result';

  if (result.image) {
    const image = document.createElement('img');
    image.src = result.image;
    image.alt = `Carte ${result.name}`;
    image.loading = 'lazy';
    article.append(image);
  } else {
    article.append(textElement('div', 'image-placeholder', 'Image indisponible'));
  }

  const content = document.createElement('div');
  content.className = 'card-content';
  content.append(textElement('h2', '', result.name));

  const meta = [result.setName, result.code, result.rarity].filter(Boolean).join(' · ');
  if (meta) {
    content.append(textElement('p', 'card-meta', meta));
  }
  if (result.variant) {
    content.append(textElement('p', 'card-variant', result.variant));
  }

  content.append(textElement('p', 'card-price', formatPrice(result)));
  if (result.source) {
    content.append(textElement('p', 'card-source', `Source : ${result.source}`));
  }
  article.append(content);
  return article;
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  button.disabled = true;
  status.dataset.state = 'loading';
  status.textContent = 'Recherche en cours…';
  results.replaceChildren();

  try {
    const cards = await lookupCard(input.value, game.value, globalThis.fetch, {
      valotcgApiKey: valotcgApiKey.value.trim(),
    });
    status.dataset.state = 'success';
    status.textContent = cards.length === 1 ? '1 résultat.' : `${cards.length} résultats.`;
    cards.forEach(card => results.append(createResultElement(card)));
  } catch (error) {
    status.dataset.state = 'error';
    status.textContent = error.message || 'Une erreur est survenue.';
  } finally {
    button.disabled = false;
    valotcgApiKey.value = '';
  }
});
