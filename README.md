# Deadseed

A top-down online zombie survival game that runs in the browser, for up to 12 players.

**[Play it here](https://d32r0bitv3tjls.cloudfront.net)**. You'll need to make a free account.

![A fight in the countryside](docs/screenshots/fight.png)

- Four squads of up to three, on a new random map every match
- Capture bases to score points. Take them all, or have the most points after 10 minutes, to win
- Bases have doors to break down and repair, and zombies attack whoever is in front
- Works with a mouse and keyboard, or on a phone
- All the art is drawn by code

| ![The menu](docs/screenshots/menu.png) | ![A squad in its base](docs/screenshots/base.png) | ![The neon city](docs/screenshots/city.png) |
| :------------------------------------: | :-----------------------------------------------: | :-----------------------------------------: |
|                The menu                |                A squad in its base                |                The neon city                |

## How it works

The server runs the game at 30 updates a second and decides everything. Browsers predict their own
player's movement, so it feels instant, and are never sent anything their player can't see.

On AWS, each match gets its own Lambda MicroVM, which starts on demand and shuts down afterwards.

Built with TypeScript, Phaser, Colyseus and SST.

| Folder             | What's in it                               |
| ------------------ | ------------------------------------------ |
| `packages/client`  | The browser game                           |
| `packages/server`  | Runs a match                               |
| `packages/lobby`   | Finds and starts matches                   |
| `packages/players` | Names and stats                            |
| `packages/shared`  | Rules that the browser and server both use |
| `infra`            | Everything on AWS                          |

## Run it locally

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173. Each browser tab is a different player.

## Deploy it

Needs an AWS account, and AWS credentials on your machine.

```sh
pnpm install
pnpm sst secret set AlertEmail you@example.com --stage dev   # gets the spending alerts
pnpm sst deploy --stage dev
```

It prints the game's address when it's done. To delete everything:

```sh
pnpm sst remove --stage dev
```

## For developers

Architecture notes live in [docs/architecture.md](docs/architecture.md).
