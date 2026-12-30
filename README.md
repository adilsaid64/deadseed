# Deadseed

A top-down online zombie survival game. So far, players can join a match by code, explore a dark,
random world together, and shoot the zombies that come for them on land and in water.

## Run it

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm dev            # then open http://localhost:5173 in two windows
pnpm dev:slow       # the same, with 100 ms of added delay
pnpm check          # lint, types, tests and build
pnpm test:browser   # two real browsers playing together
pnpm format         # tidy the code
```

The browser tests need a one-time `pnpm exec playwright install --with-deps --only-shell chromium`.

## What's where

- `packages/shared`: only the rules both sides need. Browsers download this, so nothing private. No screen, network, clock or `Math.random()`
- `packages/server`: runs a match and decides everything, in three parts
  - `game`: the match, map, zombies and health. Knows nothing about the network. Its `tuning.ts` holds
    the numbers browsers shouldn't see
  - `connection`: lets players in with Colyseus, and sends each one only what they can see
  - `hosting`: starts and stops a match when AWS, or the local lobby, says so

  None of its code can reach a browser: the build fails if it does
- `packages/lobby`: creates matches and lets players in. Runs matches as local processes for now;
  `MatchHost` is where AWS will plug in
- `packages/client`: the browser game, made with Phaser. All art is drawn by code
