# INFINIXSCORE for Cloudflare Workers

This package serves the app and its sports-data endpoints on Cloudflare Workers. It does not require a separate Python server.

## Local preview
1. Install Node.js, then open a terminal in this folder.
2. Run `npm install`, then `npm run dev`.
3. Open the local address shown by Wrangler.

## Publish
Connect this repository to Cloudflare Workers Builds. Use branch `main`, leave the build command blank, and set the deploy command to `npx wrangler deploy`. The Wrangler configuration serves `public` and routes API requests through `worker.js`. For manual deployment, run `npm run deploy` after signing in to Cloudflare.

Optional provider settings in the Worker environment are `API_FOOTBALL_KEY` and `YOUTUBE_API_KEY`. ESPN scores work without these. The extra football coverage and YouTube search require their respective provider accounts.

## Custom domain
After publishing, open the Worker project, select Custom domains, and add infinixscore.com. Cloudflare requires the apex domain to be on the same Cloudflare account. Review existing domain and email records before moving domain management.

## Preview limitations
Slip history, community posts, and chat are stored in the current browser. Shared community accounts and online sync are not implemented. Browser data can be lost if site data is cleared. Match detail availability depends on the data provider. No provider guarantees every football fixture worldwide. Confirm publication rights for included photos and crowd audio before launching publicly.

## Verification
Run `npm test` to check the API functions. The local Wrangler preview was also checked with the homepage, health endpoint, ESPN directory and live football scoreboard.
