# TeamDesk

An independent copy of the Saint Xavier basketball stats application source. This repository is separate from [Stxavierbkbstats-](https://github.com/asherplichta11-sys/Stxavierbkbstats-); commits here do not change the St. X repository or production site.

## Repository setup

- The code snapshot is based on source commit `07208f14d89153e333ecfec2ec75e6f494714c49`.
- Production account records and the St. X live content database are not included.
- `data/content.json` is a clean empty seed. Create your own roster, games, staff, and program content.
- Do not connect this repository to the St. X Vercel project or its Blob store.
- Configure a separate Vercel project, separate Blob storage, and unique environment variables before deploying.

## Local development

1. Install Node.js 20 or newer.
2. Run `npm install`.
3. Set the required environment variables in your local environment; do not commit secrets or `.env` files.
4. Run `npm start` for the local server.

Available scripts: `npm run check`, `npm run lint`, `npm test`, and `npm run build`.

This is a source snapshot, not a live-data export. Treat any subsequent production storage and credentials as private.
