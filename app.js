const { lookupCard } = globalThis.PokemonrCardService;
const backend = globalThis.PokemonrBackend;

const form = document.querySelector('#search-form');
const input = document.querySelector('#card-code');
const game = document.querySelector('#game');
const valotcgApiKey = document.querySelector('#valotcg-api-key');
const valotcgApiFile = document.querySelector('#valotcg-api-file');
const valotcgFileStatus = document.querySelector('#valotcg-file-status');
const button = document.querySelector('#search-button');
const status = document.querySelector('#status');
const results = document.querySelector('#results');
const imageInput = document.querySelector('#card-image');
const cameraFileInput = document.querySelector('#camera-file-input');
const cameraButton = document.querySelector('#camera-button');
const chooseFileButton = document.querySelector('#choose-file-button');
const cameraPanel = document.querySelector('#camera-panel');
const cameraPreview = document.querySelector('#camera-preview');
const captureButton = document.querySelector('#capture-button');
const cancelCameraButton = document.querySelector('#cancel-camera-button');
const scanStatus = document.querySelector('#scan-status');
const scanResult = document.querySelector('#scan-result');
const collectionItems = document.querySelector('#collection-items');
const collectionStatus = document.querySelector('#collection-status');
const collectionTotal = document.querySelector('#collection-total');
const clearCacheButton = document.querySelector('#clear-cache-button');
let cameraStream = null;

function formatCurrency(price, currency) {
  return new Intl.NumberFormat('fr-FR', {
    style: 'currency',
    currency: currency || 'USD',
  }).format(price);
}

function formatPrice(result) {
  if (typeof result.price !== 'number') {
    return 'Prix indisponible';
  }
  return formatCurrency(result.price, result.currency);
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
  const addButton = textElement('button', 'add-collection-button', 'Ajouter à la collection');
  addButton.type = 'button';
  addButton.addEventListener('click', () => addCardToCollection(result));
  content.append(addButton);
  article.append(content);
  return article;
}

async function addCardToCollection(card) {
  try {
    collectionStatus.dataset.state = 'loading';
    collectionStatus.textContent = 'Ajout à la collection…';
    await backend.addToCollection(card);
    await loadCollection();
    collectionStatus.dataset.state = 'success';
    collectionStatus.textContent = `« ${card.name} » a été ajouté à la collection.`;
  } catch (error) {
    collectionStatus.dataset.state = 'error';
    collectionStatus.textContent = error.message;
  }
}

function renderCollection(items) {
  collectionItems.replaceChildren();
  const totals = new Map();

  if (items.length === 0) {
    collectionStatus.dataset.state = 'success';
    collectionStatus.textContent = 'Collection vide.';
    collectionTotal.textContent = '';
    return;
  }

  items.forEach(item => {
    const article = document.createElement('article');
    article.className = 'collection-item';
    const content = document.createElement('div');
    content.append(textElement('h3', '', item.name));
    const meta = [item.code, item.setName, item.variant].filter(Boolean).join(' · ');
    if (meta) {
      content.append(textElement('p', 'card-meta', meta));
    }
    content.append(textElement(
      'p',
      'card-price',
      typeof item.price === 'number' ? formatCurrency(item.price, item.currency) : 'Prix indisponible',
    ));
    const removeButton = textElement('button', 'secondary-button', 'Retirer');
    removeButton.type = 'button';
    removeButton.addEventListener('click', async () => {
      try {
        await backend.removeFromCollection(item.id);
        await loadCollection();
      } catch (error) {
        collectionStatus.dataset.state = 'error';
        collectionStatus.textContent = error.message;
      }
    });
    article.append(content, removeButton);
    collectionItems.append(article);

    if (typeof item.price === 'number') {
      const currency = item.currency || 'EUR';
      totals.set(currency, (totals.get(currency) || 0) + item.price);
    }
  });

  collectionStatus.dataset.state = 'success';
  collectionStatus.textContent = `${items.length} carte(s) dans la collection.`;
  collectionTotal.textContent = [...totals.entries()]
    .map(([currency, total]) => `${currency} : ${formatCurrency(total, currency)}`)
    .join(' · ');
}

async function loadCollection() {
  try {
    const items = await backend.getCollection();
    renderCollection(items);
  } catch (error) {
    collectionStatus.dataset.state = 'error';
    collectionStatus.textContent = error.message;
  }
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
      valoRequest: backend.valoRequest,
      allowStoredValoKey: !backend.isFile,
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
    valotcgFileStatus.textContent = '';
    valotcgFileStatus.dataset.state = '';
  }
});

valotcgApiFile.addEventListener('change', async () => {
  const file = valotcgApiFile.files[0];
  if (!file) {
    return;
  }
  try {
    const apiKey = backend.extractApiKey(await file.text());
    if (!apiKey) {
      throw new Error('Aucune clé ValoTCG valide dans ce fichier.');
    }
    valotcgApiKey.value = apiKey;
    valotcgFileStatus.dataset.state = 'success';
    valotcgFileStatus.textContent = 'Clé chargée depuis le fichier local.';
  } catch (error) {
    valotcgFileStatus.dataset.state = 'error';
    valotcgFileStatus.textContent = error.message;
  } finally {
    valotcgApiFile.value = '';
  }
});

function readImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function setScanBusy(busy) {
  cameraButton.disabled = busy;
  chooseFileButton.disabled = busy;
  captureButton.disabled = busy;
}

async function scanImage(image) {
  setScanBusy(true);
  scanStatus.dataset.state = 'loading';
  scanStatus.textContent = 'Reconnaissance OCR en cours…';
  scanResult.replaceChildren();

  try {
    const scan = await backend.scan(image);
    const detected = [
      scan.name ? `Nom : ${scan.name}` : null,
      scan.number ? `Numéro : ${scan.number}` : null,
      scan.date ? `Date : ${scan.date}` : null,
    ].filter(Boolean);
    scanStatus.dataset.state = 'success';
    scanStatus.textContent = detected.length > 0
      ? `${detected.join(' · ')}. Cliquez sur Rechercher.`
      : 'Texte reconnu, mais aucun nom ou numéro n’a été détecté.';
    scanResult.append(textElement('pre', '', scan.text));
    if (scan.number || scan.name) {
      input.value = scan.number || scan.name;
    }
  } catch (error) {
    scanStatus.dataset.state = 'error';
    scanStatus.textContent = error.message;
  } finally {
    setScanBusy(false);
  }
}

async function scanFile(file) {
  if (!file) {
    scanStatus.dataset.state = 'error';
    scanStatus.textContent = 'Choisissez d’abord une image de carte.';
    return;
  }
  try {
    await scanImage(await readImage(file));
  } catch (error) {
    scanStatus.dataset.state = 'error';
    scanStatus.textContent = error.message;
  }
}

imageInput.addEventListener('change', async () => {
  const file = imageInput.files[0];
  imageInput.value = '';
  await scanFile(file);
});

cameraFileInput.addEventListener('change', async () => {
  const file = cameraFileInput.files[0];
  cameraFileInput.value = '';
  await scanFile(file);
});

chooseFileButton.addEventListener('click', () => imageInput.click());

function stopCamera() {
  if (cameraStream) {
    cameraStream.getTracks().forEach(track => track.stop());
    cameraStream = null;
  }
  cameraPreview.srcObject = null;
  cameraPanel.hidden = true;
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    cameraFileInput.click();
    return;
  }
  try {
    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
    cameraPreview.srcObject = cameraStream;
    await cameraPreview.play();
    cameraPanel.hidden = false;
    scanStatus.dataset.state = 'success';
    scanStatus.textContent = 'Caméra prête. Cadrez la carte puis cliquez sur Capturer et scanner.';
  } catch {
    stopCamera();
    cameraFileInput.click();
  }
}

cameraButton.addEventListener('click', startCamera);
cancelCameraButton.addEventListener('click', stopCamera);

captureButton.addEventListener('click', async () => {
  if (!cameraStream) {
    return;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = cameraPreview.videoWidth;
    canvas.height = cameraPreview.videoHeight;
    if (!canvas.width || !canvas.height) {
      throw new Error('La caméra n’est pas encore prête.');
    }
    canvas.getContext('2d').drawImage(cameraPreview, 0, 0);
    const image = canvas.toDataURL('image/jpeg', 0.9);
    stopCamera();
    await scanImage(image);
  } catch (error) {
    scanStatus.dataset.state = 'error';
    scanStatus.textContent = error.message;
  }
});

clearCacheButton.addEventListener('click', async () => {
  try {
    await backend.clearCache();
    collectionStatus.dataset.state = 'success';
    collectionStatus.textContent = 'Cache ValoTCG vidé.';
  } catch (error) {
    collectionStatus.dataset.state = 'error';
    collectionStatus.textContent = error.message;
  }
});

loadCollection();
