# Hilmy Hafizh · Portfolio

Personal portfolio of Hilmy Hafizh, web developer.

A single static page set in a small cel-shaded seaside town. Scrolling walks through it from noon to night, and each project is a building.

Press **Play as the cat** (or open `/?play`) to walk, ride and deliver six parcels, one to each project, while the day turns to night.

## Files

| File | What it holds |
|---|---|
| `index.html` | All the content |
| `assets/css/site.css` | Styles for the page and the game's controls |
| `assets/js/site.js` | Start-up, scrolling, game controls, the closing card |
| `assets/js/town.js` | The 3D town, the camera and the cat |
| `assets/js/city.js` | Roads, downtown and the rooms behind the doors |
| `assets/js/sky.js` | The noon-to-night colours, lamps, lanterns, birds and leaves |
| `assets/js/courier.js` | The delivery round: parcels, shutters, confetti, fireworks |
| `assets/js/rides.js` | Vehicles, traffic, townspeople, the guiding light |
| `assets/js/map.js` | The corner map, the full map and its route line |
| `assets/js/places.js` | Place names shared by the map and the controls |
| `assets/js/hints.js` | The short prompts that teach the controls |
| `assets/js/sound.js` | Music and effects, all synthesised, off by default |

## How it works

- **No build step.** The browser runs the files as they are written. Three.js (r170) and Lenis (1.1.13) sit in `assets/vendor` and the fonts in `assets/fonts`, so nothing loads from another server.
- **The text never waits for the 3D for long.** If the town is not ready about six seconds after the page starts, the page opens anyway and the town joins when it is done.
- **It still works without the extras.** Without WebGL, the page shows its text on a plain sky. With reduced motion switched on, most movement is removed.

## Run locally

```bash
python -m http.server 5173
```

Then open http://127.0.0.1:5173/.

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`.

## Credits

Designed and directed by Hilmy Hafizh, with code written together with Claude (Anthropic).
