# TreasureTrove design

**World:** a Bauhaus parts cabinet, printed like a 1990s technical comic. **Verb:** slide. **Object:** one red cabinet with 56 drawers, one per component group. A drawer is bare red while empty and painted once it holds a part, so the cabinet is also the overview of what you own.

## Rules

- Content on the left, cabinet on the right. On phones the cabinet stays on top and the content is a sheet that slides over it.
- Screens change like drawers: the paper panel pushes in to the left and the next one pulls out, while the cabinet moves to the drawer in question. No fades.
- The cabinet always answers: search pulls the matching drawers, pointing at a part pulls its drawer, taking or adding a piece flies between the button and the drawer.
- Corners are square. Only knobs are round, so the round minus and plus are the drawer knobs.
- One scroll-driven scene, on the front page: a part files itself, then two are taken.

## Tokens

| Token | Value | Use |
| --- | --- | --- |
| Butter | `#ebca68` | ground |
| Paper | `#f5f2e8` | content panel |
| Surface | `#fcfaf3` | fields |
| Ink | `#292a24` | text, 2px lines |
| Red | `#b8472c` | main action, knobs (4.9:1 with surface) |
| Sage, lilac | `#c4d6b0`, `#cdbedf` | drawer families |

Bricolage Grotesque for everything except part numbers, which are in DM Mono. Six text sizes, 14px smallest. Spacing steps: 4, 8, 12, 16, 24, 32, 48, 64, 96, 128.

## Pictures

All posters, part drawings and models are original, made in code for this project. Earlier posters were drawn from web photos and have been removed.

## Loading and speed

- The loading screen (`src/components/loader.tsx`) shows for two seconds on the first visit, or longer while the cabinet is not ready. On a refresh it leaves as soon as the cabinet is ready. It never appears between pages.
- It moves with CSS transforms only, so it stays smooth while the cabinet is being modelled behind it.
- All 56 drawers are one mesh. Shadows are redrawn only when a drawer or the held part moves.
- Behind the loading screen the scene times itself and picks the best of four quality levels the device draws smoothly. Without a usable graphics chip it falls back to the still picture.
