# Hilmy Hafizh · Portfolio

Personal portfolio of Hilmy Hafizh, web developer.

A single static page set in a small cel-shaded seaside town. Scrolling walks through it from noon to night, and each project is a building.

- `index.html`: the content
- `assets/css/site.css`: page styles
- `assets/js/site.js`: scrolling, play mode controls
- `assets/js/rides.js`: play mode extras: vehicles, traffic, things to knock over, deliveries
- `assets/js/courier.js`: the delivery round: parcels, shop shutters, confetti and the fireworks at the end
- `assets/js/city.js`: the road network, downtown, and the rooms behind the doors
- `assets/js/map.js`: the corner map, the full map and its route line
- `assets/js/sound.js`: all sound, synthesised, off by default
- `assets/js/town.js`: the 3D town, drawn in code with Three.js, plus the free-roam cat

Three.js (r170) and Lenis (1.1.13) sit in `assets/vendor`, so the page needs no outside server. Fonts are self-hosted. If WebGL is missing, the page falls back to plain text on a sky.

## Run locally

```bash
python -m http.server 5173
```

Then open http://127.0.0.1:5173/.

Pushing to `main` deploys to GitHub Pages through `.github/workflows/deploy.yml`.
