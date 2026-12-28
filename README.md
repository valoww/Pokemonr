# Pokemonr

Application web pour retrouver l’image et une estimation de valeur d’une carte Pokémon ou One Piece à partir de son code, scanner une carte avec OCR et gérer une collection.

## Fonctionnalités

- Pokémon : codes collecteurs comme `008/182` et identifiants comme `sv04-008`.
- One Piece : codes comme `OP01-001`, `OP-01-001` et `ST01-001`.
- Affichage de toutes les correspondances et variantes, même sans prix.
- Images et prix fournis par TCGDex, Pokémon TCG API, OPTCG API et ValoTCG.
- Scan OCR avec Tesseract.js pour détecter un nom, un numéro et une date lorsque possible.
- Collection persistée côté backend et total des valeurs par devise.

Les prix sont indicatifs. Les prix ValoTCG doivent conserver la mention « Data: ValoTCG ». Le catalogue One Piece de certaines sources est en anglais.

## Clé API ValoTCG (optionnelle)

Ouvrez « Clé API ValoTCG (optionnelle) » dans l’application pour ajouter votre clé. ValoTCG est utilisé en secours lorsque les autres sources ne trouvent pas de prix. La clé n’est pas enregistrée et est effacée après chaque recherche.

Avec `npm start`, les appels ValoTCG transitent par le backend local et les réponses sont conservées dans `data/valo-cache.json`, sans la clé. En ouvrant directement `index.html`, l’appel ValoTCG est fait depuis le navigateur. Pour une clé live sur un site public, utilisez un backend sécurisé plutôt que le navigateur.

## Lancer localement

```bash
npm install
npm start
```

Ouvrez ensuite `http://127.0.0.1:3000`. Le serveur écoute uniquement sur `127.0.0.1`.

La collection est stockée dans `data/collection.json`. Vous pouvez aussi ouvrir directement `index.html` pour la recherche de base, mais la collection, le cache et le scan nécessitent le serveur.

## Tests

Node.js 22 ou plus récent est nécessaire.

```bash
npm test
```
