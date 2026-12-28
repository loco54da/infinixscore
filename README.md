# INFINIXSCORE for Cloudflare Pages

This package serves the app and its sports-data endpoints on Cloudflare Pages. It does not require a separate Python server.

## Local preview
1. Install Node.js, then open a terminal in this folder.
2. Run `npm install`, then `npm run dev`.
3. Open the local address shown by Wrangler.

## Publish
Use Cloudflare Pages Git integration with this folder in a GitHub or GitLab repository. Select no framework, build command `exit 0`, and build output directory `public`. The `functions` directory must remain at the repository root. Alternatively use `npm run deploy` with Wrangler after signing in to Cloudflare. Dashboard drag-and-drop does not compile Pages Functions.

Optional provider settings in the Pages project environment are `API_FOOTBALL_KEY` and `YOUTUBE_API_KEY`. ESPN scores work without these. The extra football coverage and YouTube search require their respective provider accounts.

## Custom domain
After publishing, open the Pages project, select Custom domains, and add infinixscore.com. Cloudflare requires the apex domain to be on the same Cloudflare account. Review existing domain and email records before moving domain management.

## Preview limitations
Slip history, community posts, and chat are stored in the current browser. Shared community accounts and online sync are not implemented. Browser data can be lost if site data is cleared. Match detail availability depends on the data provider. No provider guarantees every football fixture worldwide. Confirm publication rights for included photos and crowd audio before launching publicly.

## Verification
Run `npm test` to check the Pages functions. The local Wrangler preview was also checked with the homepage, health endpoint, ESPN directory and live football scoreboard.
