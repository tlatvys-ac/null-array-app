# null-array-app

Download page for **Null Array** (grid layouts for After Effects, driven by
one null; formerly The Griddler), served by GitHub Pages at
https://tlatvys-ac.github.io/null-array-app/. Releases on this repo carry the
download: `NullArray_v<v>.zxp`. It's built in the private source repo
(`~/Documents/GitHub/TheGriddler`) by `build/package-release.sh`.

Built to the shared download-site rules (reference:
`refractlab-app/index.html`), with a glitch look in the panel's own colors:
lime `#C4F04A` on AE greys.

## Images

- `logo.svg` / `favicon.svg`: the panel's logo, a 3×3 array whose middle
  cell is the null (a lime outline), its rows sliced like a glitched frame.
  The same SVG is inlined in `TheGriddler/ae-extension/client/index.html`.
- The layout renders and videos come from Null Array's REAL expressions:
  `tools/shots/compute.js` runs the generated expressions for every layer and
  frame through the source repo's AE stand-in (`test/mock-ae.js`), and
  `scene.html` draws the projected cards (AE's default 50 mm view of a
  1920×1080 comp). The panel shots are the real panel on its browser dev host.
- Recipe (from `~/Documents/GitHub`: `python3 -m http.server 7498 --bind 127.0.0.1`;
  headless Chrome with `--remote-debugging-port=9412`), in `tools/shots`:
  1. `node compute.js hero .data/hero.json 30` and `node compute.js prox .data/prox.json 30`
  2. videos: `node render.mjs hero 756 425 /tmp/hf --frames` (and `prox`), then
     `ffmpeg -framerate 30 -i /tmp/hf/f%04d.png -c:v libx264 -crf 22 -preset slow -pix_fmt yuv420p -movflags +faststart -an hero.mp4`;
     posters are frame 90 (hero) and 36 (prox), JPEG
  3. layout tiles: `T=0.5|3|5.5|8 node render.mjs "hero&hud=0&crop=240,0,1440,1080" 540 405 out.png`
     (rect, radial, path, sphere)
  4. panel: `node render.mjs http://127.0.0.1:7498/TheGriddler/ae-extension/client/index.html 320 640 out.png`
     with `EVAL=` clicks (see git history of this README's commit for the exact ones)
  5. share image: `DPR=1 node render.mjs http://127.0.0.1:7498/null-array-app/tools/shots/og.html 1200 630 og.png` (JPEG q85);
     icons: `og.html?icon=1` at 32 and 64 with `TRANSPARENT=1`, and `?icon=1&bg=%23161616&pad=24` at 180
- Lossless originals are in `tools/originals/`.
- Encoding: `avifenc -q 72 -s 4 -y 420 --cicp 1/13/1 -r full`; fallback JPEG q85
  for the renders, PNG for the panel shots (smaller than JPEG for flat UI).
