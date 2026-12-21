# Niko Cruz

[nikocruz.com](https://nikocruz.com) opens the interactive portfolio in [v2](v2). The site is a collection of small 3D models. Visitors can use a pointer, touch, WASD or the arrow keys. Enter opens a model, I switches to the text list and Escape goes back.

**Agents and contributors** should use Toe Beans as the design system. Read [AGENTS.md](AGENTS.md) and the [model and texture guide](https://github.com/TheCruzControll/toe-beans/tree/main/models) before changing UI or adding objects.

## Working on the site

Use Node 22.13 or later and npm. Run these commands from the repository root.

```sh
npm ci
npm test
npm run dev
```

The homepage is [v2/public/index.html](v2/public/index.html). Update the shelf text and links in [items.js](v2/public/items.js) and [shelf.js](v2/public/shelf.js). The 3D models, animations and fallbacks ship with the page. The GitHub laptop gets the public contribution calendar from [the Worker](v2/worker.mjs). It needs no GitHub token.

## Shared design system

[Toe Beans](https://github.com/TheCruzControll/toe-beans) owns the brand assets, font files, design tokens and 3D collection. Run `npm run theme` to generate the local theme by itself. Development, tests, builds and deployments run this step automatically. The public URLs stay the same. The Worker serves the CSS and assets directly, without a client-side React dependency or a third-party asset request.

The build generates `models.js`, `trinkets.js`, `motion.js`, `stage.js` and the PNG posters from `toe-beans-ui/static`. Edit shared meshes, paint and gestures in Toe Beans. The photo gallery, idle videos, text, navigation and input handling belong to this site. For the installed style references, open `node_modules/toe-beans-ui/models/README.md`.

Keep the shelf layout and site-specific contrast in [shelf.css](v2/public/shelf.css). Change shared values upstream. The generated files listed in .gitignore are replaced on each build.

To upgrade, set `TOE_BEANS_REV` to a reviewed full commit hash and run the following from the repo root.

```sh
npm install --save-dev "https://codeload.github.com/TheCruzControll/toe-beans/tar.gz/${TOE_BEANS_REV}"
npm ci
npm run build
```

Commit package.json and package-lock.json together. To roll back, revert that dependency update and run `npm ci` and `npm run build` again. The separate v1 archive keeps its own assets.

## Release

Push or merge to `main` to publish [nikocruz.com](https://nikocruz.com). Cloudflare Workers Builds runs `npm run build` from the repository root. Once the tests and Wrangler dry run pass, Cloudflare runs `npx wrangler deploy --env=""` to deploy `nikocruz-site` automatically.

To verify a release, open **Builds** on `nikocruz-site` in Cloudflare and match the production build’s commit SHA to GitHub. For an optional staging check before merging, run `npm run deploy:staging` from your branch.

Only `v2/public` is served as static assets. The Worker handles `/api/github` and redirects old bookmarks. The former hillside service is still bound for rollback. V2 makes no calls to it.

## Archive

[v1](v1) preserves the complete previous site from [d7fc0a2](https://github.com/TheCruzControll/nikocruz.com/commit/d7fc0a2a2358c5b16a86cfbcf4c129b8cc8730a0). To run it locally, change into that directory before following [its original instructions](v1/README.md). To revert a release, use Cloudflare’s version history for the site Worker. The archive is outside the public directory.

The build copies all three font licenses to [v2/public](v2/public). The three League of Legends portraits on the Boris cards belong to Riot Games.
