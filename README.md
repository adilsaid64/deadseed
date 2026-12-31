# Deadseed

A top-down online zombie survival game. Press Play to join whichever match has room, or
start a new one. Friends can meet with a code. Players explore a dark, random world together, and shoot
the zombies that come for them on land and in water. Guns, ammo and medkits lie in the buildings. Each player has a bag that holds five things, and collects ammo by walking
over it. Each squad has a base, whose doors only open for them. Anyone else has to break one down
while the squad repairs it. Stay inside an enemy's base with none of them in it, and it becomes yours.
Bases that nobody holds are full of zombies, which have to be cleared out first. Waves of
zombies attack the bases of whoever is in front, each one bigger than the last. Holding more than one
base earns points. A match ends when one squad has every base, or after 10 minutes, when the most
points wins. A squad with no rivals always plays the full 10 minutes.

## Run it

Needs Node 22 and pnpm.

```sh
pnpm install
pnpm dev            # then open http://localhost:5173 in two windows
pnpm dev:slow       # the same, with 100 ms of added delay
MATCH_SECONDS=60 pnpm dev   # the same, with one-minute matches
MAP=city pnpm dev   # the same, always in the neon city (or town, frozen, dust or marsh)
pnpm check          # lint, types, tests and build
pnpm test:browser   # two real browsers playing together
pnpm format         # tidy the code
```

On your own machine there is no signing in. Each browser tab is its own player, and names and
stats are kept in your temporary folder.

The browser tests need a one-time `pnpm exec playwright install --with-deps --only-shell chromium`.

## What's where

- `packages/shared`: only the rules both sides need. Browsers download this, so nothing private. No screen, network, clock or `Math.random()`
- `packages/server`: runs a match and decides everything, in three parts
  - `game`: the match, squads, map, doors, zombies and health. Knows nothing about the network. Its
    `tuning.ts` holds the numbers browsers shouldn't see
  - `connection`: lets players in with Colyseus, gives each account one place, and sends each one
    only what they can see
  - `hosting`: starts and stops a match when AWS, or the local lobby, says so

  None of this, `players` or `lobby` can reach a browser: the build fails if it does
- `packages/players`: remembers everyone's name and stats, from one match to the next. The lobby and
  matches both use it
- `packages/lobby`: finds or starts matches, lets players in, and answers for their name and stats. `local`
  runs matches as processes on your machine, and `aws` runs them in MicroVMs. Both use the same
  `LobbyService`
- `packages/client`: the browser game, made with Phaser. All art is drawn by code
- `infra` and `sst.config.ts`: everything the game uses on AWS

## Put it on AWS

Everything runs in London, and costs next to nothing while nobody plays. Anyone with an email address
can make an account. `infra/limits.ts` caps how many matches can run, and for how long.

1. Log in to the right AWS account, and check which one it is:

   ```sh
   aws sts get-caller-identity
   ```

   If you use a named profile, put `AWS_PROFILE=its-name` before every command here.
2. Say where to email if spending gets high. This is stored in your AWS account, not in the repo:

   ```sh
   pnpm sst secret set AlertEmail you@example.com --stage dev
   ```

3. Deploy. It prints two addresses: `game`, and `players`, where you can see and remove people:

   ```sh
   pnpm sst deploy --stage dev
   ```

4. Open the `game` address and make an account. Amazon emails a code to check the address, and sends at
   most 50 emails a day, so on a busy day some people will have to wait for the next one.

   You can also invite someone, who gets a temporary password by email:

   ```sh
   pnpm invite someone@example.com
   ```

Someone who refreshes the page or loses their connection has a minute to come back as the same player.
A match shuts down 45 seconds after it ends, soon after everyone has gone, or after two minutes if nobody ever joined. AWS ends any
match after 30 minutes, whatever happens. To see which are running:

```sh
aws lambda-microvms list-microvms --region eu-west-2
```

To see what a deploy would change, run `pnpm sst diff --stage dev`. To delete all of it, players
included, run `pnpm sst remove --stage dev`. A stage called `production` can't be deleted by accident.

After changing `infra`, run `pnpm typecheck:aws`. It needs no AWS login.
