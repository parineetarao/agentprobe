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

By default, the frontend expects the API at `http://127.0.0.1:8000`. Set
`VITE_API_URL` in a `.env` file to point to a different API origin:

```dotenv
VITE_API_URL=http://127.0.0.1:8000
```

## Build

```sh
npm run build
```

The production files are written to `dist/`.

## Deployment

Deploy the `frontend/` directory to Vercel or Netlify, set `VITE_API_URL` to
the deployed API origin, and configure the host to serve `index.html` for
application routes so client-side routing works.
