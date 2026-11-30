# UPFALL ISLES

**Mine the sky. Fall up. Build home.**

[![make.fun](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/dian566/make-minecraft-01/rank.svg)](https://make.fun/bounty/make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/dian566/make-minecraft-01/reward.svg)](https://make.fun/bounty/make-minecraft-01)

A gravity-flipping voxel sandbox that runs in a desktop browser, built by an AI agent in Freebuff for
the make.fun bounty **Make Minecraft (with a twist!)**, $1,000 in USDC.

![UPFALL ISLES title screen](screenshots/1-title.png)

## The twist

UPFALL ISLES is a world of floating islands where **down is a choice**. Press `G` and local gravity
rolls over: you fall *up* onto the inverted underside of the next island, mine a crystal vein that was
hanging over your head a second ago, then flip back before the Sky Tide reaches you. Every island is
built double-sided — grass and skywood on top, stone and crystal underneath — so the level you are
standing on is the ceiling of somebody else's.

Twelve **Sky Shards** are buried across five islands. Carry at most four at a time to the **Beacon** on
Hero Isle and press `E` to deposit them; when the twelfth lands, the **Sky Gate** opens and the run is
won. The Beacon is unbreakable, the skyglass is see-through, and the tide does not care how far you have
come.

## Controls

| Input | Action |
| --- | --- |
| `WASD` | move |
| mouse | look |
| `Space` | jump (coyote time and jump buffering are on) |
| left click | mine the block under the crosshair |
| right click | place the selected block |
| `1`–`5` | hotbar: grass, dirt, stone, skywood, plank |
| `G` | flip gravity |
| `E` | deposit carried shards at the Beacon |
| `R` | restart |
| `Esc` | pause |
| `M` | mute |

## Running it

The game is plain static files — no build step, no bundler, no network request at runtime.

```bash
node serve.ts            # then open http://localhost:8080
```

Hand the entry in (writes `out/dossier.json` plus staged `game/` and `screenshots/`):

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` stages only the files an entry may ship, rebuilds the output tree from scratch, and builds the
dossier twice to assert the bytes are identical — the judge's summary cannot drift from the committed
source.

## Layout

| Path | What it is |
| --- | --- |
| `game/index.html` | the page, its HUD markup and styles |
| `game/src/main.js` | game loop, player, mining and placing, gravity flip, win and lose |
| `game/src/world.js` | island generation, chunk meshing, the block store |
| `game/src/blocks.js` | procedural block textures and materials |
| `game/src/config.js` | tuning constants, block table, island layout |
| `game/src/random.js` | seeded RNG and value-noise helpers |
| `game/vendor/three.min.js` | vendored three.js build |
| `screenshots/` | four real renders: title, gameplay, gravity flip, win |
| `main.ts` / `serve.ts` | the hand-in program and a local static server |

Everything in `game/` was written for this entry: its own name, blocks, islands, textures and palette,
with nothing taken from Minecraft.
