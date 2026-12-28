# Pokemonr

Application web pour retrouver l’image et une estimation de valeur d’une carte Pokémon ou One Piece à partir de son code, scanner une carte avec OCR et gérer une collection.

## Fonctionnalités

- Pokémon : codes collecteurs comme `008/182` et identifiants comme `sv04-008`.
- One Piece : codes comme `OP01-001`, `OP-01-001` et `ST01-001`.
- Affichage de toutes les correspondances et variantes, même sans prix.
- Images et prix fournis par TCGDex, Pokémon TCG API, OPTCG API et ValoTCG.
- Scan OCR avec Tesseract.js, prétraitement de l’image et propositions ValoTCG pour améliorer la reconnaissance du nom et du numéro.
- Collection persistée dans le navigateur ou côté backend, avec total des valeurs par devise.

Les prix sont indicatifs. Les prix ValoTCG doivent conserver la mention « Data: ValoTCG ». Le catalogue One Piece de certaines sources est en anglais.

## Utilisation simple

Ouvrez directement `index.html` dans votre navigateur : **aucune commande n’est nécessaire**. Une connexion Internet est nécessaire pour les API, les images et le chargement de Tesseract.js.

En mode fichier, la collection et le cache ValoTCG sont stockés dans le navigateur. Le scan OCR utilise Tesseract.js dans le navigateur. Le bouton Caméra affiche un aperçu live lorsque le navigateur l’autorise (localhost ou HTTPS) ; sinon, il ouvre la caméra native ou le choix de fichier. Le bouton Choisir un fichier reste toujours disponible.

## Clé API ValoTCG (optionnelle)

Ouvrez « Clé API ValoTCG (optionnelle) » dans l’application pour ajouter votre clé. ValoTCG est utilisé en secours lorsque les autres sources ne trouvent pas de prix. La clé n’est pas enregistrée et est effacée après chaque recherche.

Pour utiliser un fichier, copiez `valotcg-api.example.txt` sous le nom `valotcg-api.txt` et remplacez `VOTRE_CLE_ICI` par votre clé. Avec `npm start`, le backend lit automatiquement `valotcg-api.txt` à la racine et utilise la clé sans la renvoyer au navigateur. En ouverture directe de `index.html`, sélectionnez plutôt le fichier avec « Charger la clé depuis un fichier TXT ». Le fichier `valotcg-api.txt` est ignoré par Git : ne le committez pas avec votre clé réelle.

En mode fichier, les réponses ValoTCG sont conservées dans le stockage local du navigateur. Avec `npm start`, elles transitent par le backend et sont conservées dans `data/valo-cache.json`, sans la clé. Pour une clé live sur un site public, utilisez un backend sécurisé plutôt que le navigateur.

## Backend optionnel

```bash
npm install
npm start
```

Ouvrez ensuite `http://127.0.0.1:3000`. Le serveur écoute uniquement sur `127.0.0.1`. La collection est alors stockée dans `data/collection.json`.

## Tests

Node.js 22 ou plus récent est nécessaire.

```bash
npm test
```
