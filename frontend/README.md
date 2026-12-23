# AgentProbe frontend

## Requirements

- Node.js and npm

## Install

From this directory, install the dependencies:

```sh
npm install
```

## Run locally

```sh
npm run dev
```

Set `VITE_API_URL` in a `.env` file to the API origin before running or
building the frontend. There is no default API origin:

```dotenv
VITE_API_URL=
```

## Build

```sh
npm run build
```

The production files are written to `dist/`.

## Deployment

Deploy the `frontend/` directory to Vercel or Netlify and set `VITE_API_URL`
to the deployed API origin. The Vercel rewrite serves the SPA entry point for
application routes.
