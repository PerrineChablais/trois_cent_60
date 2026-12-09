# trois cent 60 — intégration frontend

Intégration des pages **Accueil** et **Article** du média équestre *trois cent 60*,
en mobile (360–578 px) et en desktop (1200 px et plus), d'après le fichier Figma
« Livrables – composants ». Le projet repose sur le starterkit eikon (Parcel, SCSS,
PostHTML).

**Le site ne contient aucun JavaScript** : toutes les interactions sont faites en
HTML et CSS.

## Commandes

```
npm install       # installer les dépendances
npm run dev       # serveur de développement (http://localhost:1234)
npm run build     # version de production dans dist/
npm run images    # régénérer les images optimisées depuis assets/photos
```

`npm run dev` écrit dans `.dev/` et `npm run build` dans `dist/`, pour que les
fichiers du serveur de développement ne se mélangent pas à la version de production.
Il n'y a qu'un seul point d'entrée, `src/index.html` : Parcel trouve `article.html`
en suivant les liens.

## Structure

```
src/
├── index.html, article.html   pages (étendent layouts/base.html)
├── layouts/base.html          <head> (métadonnées, Open Graph), en-tête, pied de page
├── components/                composants HTML réutilisables (posthtml-include)
│   ├── header, menu, footer, share
│   ├── card                   carte d'article (variantes via la classe cls)
│   ├── tag, section-heading, load-more
├── svg/                       icônes, insérées dans le HTML (posthtml-inline-svg)
├── img/                       images générées par npm run images (ne pas modifier à la main)
├── fonts/                     Libre Caslon (woff2, sous-ensembles latins)
└── scss/
    ├── abstracts/             variables, fonctions, mixins (aucun CSS produit)
    ├── base/                  @font-face, reset, variables CSS, typographie
    ├── layout/                structure du site, grilles
    ├── components/            un fichier par bloc BEM
    └── pages/                 réglages propres à chaque page
assets/photos/                 photos sources en haute définition
scripts/build-images.mjs       chaîne de traitement des images
```

## Méthodologie CSS

- **BEM** : `.bloc__element--modificateur` (`.card__title`, `.card--row`…), un bloc par
  fichier SCSS.
- **Mobile first** : les styles de base visent le mobile. Les mixins `mq(tablet)`
  (580 px) et `mq(desktop)` (1200 px) ajoutent les variantes plus larges.
- **Variables** : les couleurs, les disciplines (CSO, Dressage, CCI, Voltige, Attelage,
  Life), les points de rupture et les largeurs sont dans `abstracts/_variables.scss`.
  Les espacements des sections sont des variables CSS (`--section-top`,
  `--section-gap`…), réglées par page.
- Les **filets pointillés** de la maquette (5 px / 5 px) sont dessinés en dégradé CSS
  (mixin `dashed`), car `border-style: dashed` ne permet pas de régler la longueur des
  traits.
- **Survol des liens** : le lien s'estompe (opacité réduite de 30 %, transition de
  0,2 s) au lieu d'être souligné. Le mixin `hover-fade` l'applique partout ; sur les
  cartes et les liens du menu, seul le contenu s'estompe, les filets restent nets.
  Exception : dans la navigation, chaque rubrique prend au survol la couleur de sa
  discipline (boucle sur la map `$disciplines`, comme les étiquettes).
- Largeur de contenu limitée à 1360 px, centrée au-delà (mixin `gutter`).

## Interactions sans JavaScript

| Interaction | Technique |
| --- | --- |
| Menu mobile (burger, recherche) | attribut `popover` + `popovertarget` ; fermeture avec la croix, la touche Échap ou un clic à l'extérieur |
| Panneau « Partager » | `popover` avec des liens de partage (e-mail, WhatsApp, Facebook, LinkedIn) |
| « Charger plus d'articles » | `<details>` / `<summary>` + `.section:has(.load-more[open])` qui affiche les cartes masquées |
| Apparition des contenus au défilement | `animation-timeline: view()` (voir ci-dessous) |
| Halos colorés qui flottent en arrière-plan | animations CSS `@keyframes` (voir ci-dessous) |
| Cartes entièrement cliquables | lien étiré (`.card__link::after`), focus visible sur toute la carte via `:has()` |

## Halos animés

Les halos de couleur de la maquette sont des formes floues (`.halos__blob`,
dégradés radiaux) qui dérivent et se déforment lentement derrière le contenu,
uniquement en CSS (`components/_halos.scss`) :

- au chargement, chaque forme est exactement à sa position Figma, puis elle se met
  en mouvement ;
- chaque forme combine un trajet (`translate`) et une déformation (`scale` +
  `rotate`) de durées différentes et premières entre elles (5 à 17 s). Leur
  combinaison ne se répète qu'après plusieurs heures, le mouvement paraît donc
  aléatoire ;
- les déplacements sont exprimés en % de la taille de la forme, donc proportionnés
  en mobile comme en desktop ;
- seules des propriétés calculées par la carte graphique sont animées : pas de
  recalcul de la mise en page, et la page garde la même hauteur ;
- les dégradés sont lisses, sans grain : leur opacité suit une courbe en cosinus
  calculée par Sass (21 étapes), sans anneau ni bord visible, avec la même intensité
  moyenne que la maquette ;
- le halo orange du haut ne remonte jamais sous le lien « S'abonner » (orange), pour
  qu'il reste lisible ;
- si l'utilisateur a activé « réduire les animations » dans son système
  (`prefers-reduced-motion`), les halos restent immobiles.

## Animations au défilement

`components/_scroll-reveal.scss`, en CSS seulement (`animation-timeline: view()`) :
l'animation avance avec le défilement de la page et recule si l'on remonte.

- titres de section, cartes, texte de l'article et colonnes du pied de page
  apparaissent en montant légèrement (fondu + 32 px) ;
- les photos s'ouvrent en rideau, de haut en bas (`clip-path`). Elles ne sont pas
  agrandies, pour que la trame reste nette ;
- la signature « trois cent 60 » du pied de page monte depuis le bas ;
- le contenu visible au chargement s'affiche tout de suite ;
- **amélioration progressive** : Chrome, Edge et Safari 26+ animent ; dans les
  navigateurs qui ne connaissent pas encore la propriété (Firefox), le bloc
  `@supports` est ignoré et tout s'affiche normalement ;
- aucune animation si « réduire les animations » est activé ;
- les propriétés sont écrites une par une (mixin `scroll-animation`) : le
  minifieur CSS de Parcel supprime sinon `animation` + `animation-timeline`.

## Images

Les photos de la maquette passent par un **shader de trame** (dithering) dans Figma.
Un shader ne peut pas être exporté vers le web, et le recalculer dans le navigateur
demanderait du JavaScript ou du WebGL. La trame est donc **calculée à l'avance** par
`scripts/build-images.mjs` (sharp) :

- recadrages relevés dans Figma ;
- trame ordonnée de Bayer 16 × 16, un point = un pixel CSS ;
- export en WebP sans perte (la trame se compresse très bien : 3 à 20 Ko par image) ;
- `image-rendering: pixelated` pour garder la trame nette.

Chaque carte charge l'image adaptée à l'écran grâce à `<picture>` :
`-m` (mobile, taille exacte), `-t` (403–1199 px) et `-d` (desktop). Les photos en
couleur de la page Article utilisent `srcset` / `sizes` (402 à 1800 px).

## Accessibilité et SEO

- Hiérarchie des titres : un seul `h1` par page (masqué visuellement sur l'accueil),
  `h2` pour les sections, `h3` pour les cartes.
- Lien d'évitement « Aller au contenu », repères `header` / `nav` / `main` / `footer`,
  zones tactiles de 44 px en mobile, focus visible.
- Textes alternatifs décrivant chaque photo ; logo : « trois cent 60 – retour à
  l'accueil ».
- Métadonnées : `description`, `theme-color`, favicons, Open Graph (titre,
  description, image 1200 × 630 avec texte alternatif) et Twitter Card ;
  `article:published_time` et `article:section` sur la page Article.
- Respect de `prefers-reduced-motion`.

## Navigateurs

Testé dans Chrome (et Chromium) de 360 à 1920 px. `popover` et `:has()` sont pris en
charge par les deux dernières versions de Chrome, Firefox et Safari (voir
`browserslist` dans `package.json`).

## Points ouverts

- **Adresse du site** : les liens de partage utilisent pour l'instant l'adresse
  provisoire `https://www.troiscent60.example/article.html`. `og:url` et
  `link rel="canonical"` seront ajoutés une fois le domaine connu.
- Les pages hors périmètre (disciplines, connexion, abonnement, mentions légales…)
  pointent vers `#`.
- Les articles affichés par « Charger plus » reprennent des contenus existants, faute
  de contenus supplémentaires dans la maquette.
