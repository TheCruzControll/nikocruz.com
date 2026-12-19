# Niko Cruz

[nikocruz.com](https://nikocruz.com) opens the interactive portfolio in [v2](v2). The site is a collection of small 3D models. Visitors can use a pointer, touch, WASD or the arrow keys. Enter opens a model, I switches to the text list and Escape goes back.

## Working on the site

Use Node 22.13 or later and npm. Run these commands from the repository root.

```sh
npm ci
npm test
npm run dev
```

The homepage is [v2/public/index.html](v2/public/index.html). Update the shelf text and links in [items.js](v2/public/items.js) and [shelf.js](v2/public/shelf.js). The 3D models, animations and fallbacks ship with the page. The GitHub laptop gets the public contribution calendar from [the Worker](v2/worker.mjs). It needs no GitHub token.

## Release

Root commands target v2. Only `v2/public` is served as static assets. The Worker handles `/api/github` and redirects old bookmarks.

```sh
npm run build
npm run deploy:staging
# Check the staged site before sending traffic to the new version.
npm run deploy
```

The deployment targets are `nikocruz-site-staging` and `nikocruz-site`. The existing production custom domain stays attached to the latter. The former hillside service is still bound for rollback. V2 makes no calls to it.

## Archive

[v1](v1) preserves the complete previous site from [d7fc0a2](https://github.com/TheCruzControll/nikocruz.com/commit/d7fc0a2a2358c5b16a86cfbcf4c129b8cc8730a0). To run it locally, change into that directory before following [its original instructions](v1/README.md). To revert a release, use Cloudflare’s version history for the site Worker. The archive is outside the public directory.

The font licenses are in [v2/public](v2/public). The three League of Legends portraits on the Boris cards belong to Riot Games.
