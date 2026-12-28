# Pokemonr

Application web pour retrouver l’image et une estimation de valeur d’une carte Pokémon ou One Piece à partir de son code.

## Fonctionnalités

- Pokémon : codes collecteurs comme `008/182` et identifiants comme `sv04-008`.
- One Piece : codes comme `OP01-001`, `OP-01-001` et `ST01-001`.
- Détection automatique du jeu ou choix explicite.
- Affichage des variantes lorsque plusieurs sont disponibles.
- Images et prix fournis par TCGDex pour Pokémon et OPTCG API pour One Piece.

Les prix sont indicatifs : Pokémon utilise Cardmarket en EUR, avec TCGplayer en USD et l’API officielle Pokémon TCG en secours ; One Piece utilise le prix marché puis le prix d’inventaire OPTCG en USD. Les variantes sans prix sont masquées lorsqu’une variante chiffrée est disponible. Le catalogue One Piece de la source est en anglais.

## Clé API ValoTCG (optionnelle)

Ouvrez « Clé API ValoTCG (optionnelle) » dans l’application pour ajouter votre clé. ValoTCG est utilisé en secours lorsque les autres sources ne trouvent pas de prix. La clé est envoyée directement à ValoTCG avec l’en-tête `Authorization: Bearer`, n’est pas enregistrée et est effacée après chaque recherche. Les prix affichés doivent conserver la mention « Data: ValoTCG ». Pour une clé live sur un site public, utilisez un backend plutôt que le navigateur.

## Lancer localement

Ouvrez directement `index.html` dans votre navigateur : aucun serveur n’est nécessaire.

Vous pouvez aussi lancer un serveur local :

```bash
python3 -m http.server 8080
```

Puis ouvrez `http://localhost:8080`.

## Tests

Node.js 22 ou plus récent est nécessaire, sans installer de dépendances.

```bash
npm test
```
