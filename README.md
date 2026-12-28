# Night-shift handover

A TanStack Start service that turns structured front-desk events and prose logs into a prioritized morning handover with original evidence. The browser demo uses Vouch's supplied Lumen Boutique Hotel fixtures.

Live [browser demo](https://vouch-tech-assessment.vercel.app/) and API at `POST https://vouch-tech-assessment.vercel.app/handover`.

## Run locally

Use Node.js 22.22 or newer and npm.

```sh
npm ci
npm run dev
```

Open [the browser demo](http://localhost:3000). Choose a handover morning and open **View sources** on an item to inspect its evidence.

## Generate a handover with curl

Run this from the project root. Change `morningDate` to `2026-05-29` or `2026-05-30` to inspect either assessment morning. For local development, use `http://localhost:3000/handover`.

```sh
jq -n \
  --slurpfile feed data/events.json \
  --rawfile proseText data/night-logs.md \
  --arg morningDate 2026-05-30 \
  '{hotel: $feed[0].hotel, events: $feed[0].events, proseText: $proseText, morningDate: $morningDate}' |
  curl -fsS https://vouch-tech-assessment.vercel.app/handover \
    -H 'Content-Type: application/json' \
    --data-binary @-
```

`POST /handover` returns `morningDate`, prioritized `items`, original `sources` keyed by reference, and `warnings`. Invalid requests return `400`. An empty feed returns `200` with a verification warning. Generation failures return `500`. See [PRD.md](PRD.md) for the contract and [design.md](design.md) for the browser design.

## Verify and build

```sh
npm test
npm run lint
npm exec --no -- tsc --noEmit
npm run build
node .output/server/index.mjs
```

The Nitro build serves the page at `/` and the API at `/handover`. Use the host's Node build environment to run `npm ci` and `npm run build`, then start the generated server.
