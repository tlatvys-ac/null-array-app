// node compute.js <scene> <out.json> [fps]
// Runs Null Array's REAL generated expressions (through the AE stand-in in
// ../TheGriddler/test/mock-ae.js) for every layer and frame, and writes the
// projected card outlines for scene.html to draw. Scenes: hero (Morph through
// all four layouts), prox (a Proximity effector over a grid).
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const REPO = process.env.NULLARRAY_REPO || path.join(__dirname, '..', '..', '..', 'TheGriddler');
const { Layer, run, Expr, LIB } = require(path.join(REPO, 'test', 'mock-ae.js'));

// Compile each expression once (mock-ae calls vm.runInNewContext per evaluation).
const scripts = new Map();
vm.runInNewContext = (code, sandbox) => {
    let s = scripts.get(code);
    if (!s) { s = new vm.Script(code); scripts.set(code, s); }
    return s.runInNewContext(sandbox);
};

const [, , scene, out, fpsArg] = process.argv;
const FPS = +(fpsArg || 30);
const W = 1920, H = 1080, ZOOM = 2666.7;        // AE's default 50 mm view of a 1920x1080 comp

const ease = (x) => x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const lerp = (a, b, f) => a + (b - a) * f;

function roundedRect(w, h, r, n = 8) {
    const pts = [], c = [[w - r, r, -90], [w - r, h - r, 0], [r, h - r, 90], [r, r, 180]];
    for (const [cx, cy, a0] of c) for (let i = 0; i <= n; i++) {
        const a = (a0 + 90 * i / n) * Math.PI / 180;
        pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a), 0]);
    }
    return pts;
}
const project = (p) => { const s = ZOOM / (p[2] + ZOOM); return [W / 2 + (p[0] - W / 2) * s, H / 2 + (p[1] - H / 2) * s]; };

/** Grid with n members on null "Grid 1"; returns {ctrl, fx, layers, prox, frame(t) → layer states}. */
function makeGrid(mode, n, size) {
    const ctrl = new Layer('Grid 1', { position: [W / 2, H / 2, 0], anchorPoint: [50, 50, 0] });
    const names = { rect: 'Null Array Rectangular', radial: 'Null Array Radial', path: 'Null Array Path', sphere: 'Null Array Spherical', morph: 'Null Array Morph' };
    const racks = { main: names[mode] };
    const fx = { main: ctrl.addEffect(mode, racks.main) };
    if (mode === 'morph') {
        for (const [role, key, name] of [['rect', 'morphRect', 'Rectangular Morph'], ['radial', 'morphRadial', 'Radial Morph'], ['path', 'morphPath', 'Path Morph'], ['sphere', 'morphSphere', 'Spherical Morph']]) {
            racks[role] = name; fx[role] = ctrl.addEffect(key, name);
        }
    }
    const layers = { 'Grid 1': ctrl };
    const members = [];
    for (let i = 0; i < n; i++) {
        const L = new Layer('Card ' + (i + 1), { anchorPoint: [size / 2, size / 2, 0] });
        layers[L.name] = L; members.push(L);
    }
    const g = { ctrl, fx, layers, members, prox: [], racks };
    g.eval = (out, i, value, t) => run({ out, ctrl: 'Grid 1', index: i, count: n, mode, racks, prox: g.prox }, { layers, value, self: members[i], time: t }).result;
    g.state = (i, t) => ({
        position: g.eval('position', i, [0, 0, 0], t),
        orientation: g.eval('orientation', i, [0, 0, 0], t),
        rotation: [g.eval('rotX', i, 0, t), g.eval('rotY', i, 0, t), g.eval('rotZ', i, 0, t)],
        scale: g.eval('scale', i, [100, 100, 100], t),
        opacity: g.eval('opacity', i, 100, t)
    });
    return g;
}

const GREYS = ['#3B3B3B', '#474747', '#545454', '#616161', '#6E6E6E'];
const LIME = '#C4F04A';

/** Outline of every card at time t, far to near. */
function draw(g, t, size, colorOf) {
    const outline = roundedRect(size, size, size * 0.16);
    const cards = g.members.map((L, i) => {
        const s = g.state(i, t);
        const P = new Layer('p', { position: s.position, anchorPoint: L.anchorPoint, orientation: s.orientation, rotation: s.rotation, scale: s.scale });
        const world = outline.map((p) => P.toWorld(p));
        const normal = P.toWorldVec([0, 0, 1]);
        const z = world.reduce((a, p) => a + p[2], 0) / world.length;
        return { pts: world.map(project).map(([x, y]) => [+x.toFixed(1), +y.toFixed(1)]), z, back: normal[2] > 0 ? 0 : 1, fill: colorOf(i), op: +(s.opacity / 100).toFixed(3) };
    });
    cards.sort((a, b) => b.z - a.z);
    const c = g.ctrl.toWorld([50, 50, 0]);
    const nul = [[0, 0, 0], [100, 0, 0], [100, 100, 0], [0, 100, 0]].map((p) => project(g.ctrl.toWorld(p)).map((v) => +v.toFixed(1)));
    return { cards: cards.map(({ z, ...rest }) => rest), nul, center: project(c) };
}

const frames = [];
let meta = {};
if (scene === 'hero') {
    // 32 cards; Transition 1 → 2 → 3 → 4 → 1 with eased moves and holds, the null turning in 3D.
    const N = 32, SIZE = 104, DUR = 12;
    const g = makeGrid('morph', N, SIZE);
    g.fx.rect.columns.base = 8; g.fx.rect.spacingX.base = 150; g.fx.rect.spacingY.base = 150;
    g.fx.radial.spread.base = N; g.fx.radial.radius.base = 400;
    g.fx.path.shape.base = 5; g.fx.path.pathScaleX.base = 128; g.fx.path.pathScaleY.base = 128;
    g.fx.sphere.radius.base = 420; g.fx.sphere.orient.base = 2;   // Outward
    g.fx.main.scaleFront.base = 20; g.fx.main.scaleBack.base = -25;
    // Transition keys at t = 1..4 in "key time"; we remap clock time onto them with easing.
    g.fx.main.transition.keys = [[1, 1], [2, 2], [3, 3], [4, 4], [5, 1]];
    const plan = [[0, 1.1, 1], [1.1, 2.4, 'move'], [2.4, 3.6, 2], [3.6, 4.9, 'move'], [4.9, 6.1, 3], [6.1, 7.4, 'move'], [7.4, 8.9, 4], [8.9, 10.6, 'move'], [10.6, 12, 5]];
    const keyTime = (t) => {
        let k = 1;
        for (let j = 0; j < plan.length; j++) {
            const [a, b, v] = plan[j];
            if (t >= a && t <= b) {
                if (v === 'move') { const from = plan[j - 1][2]; return from + ease((t - a) / (b - a)); }
                return v;
            }
        }
        return k;
    };
    const label = (kt) => ['Rectangular', 'Radial', 'Path · Star', 'Spherical', 'Rectangular'][Math.round(kt) - 1];
    const colorOf = (i) => [3, 12, 22, 29].includes(i) ? LIME : GREYS[(i * 7 + 3) % GREYS.length];
    for (let f = 0; f < DUR * FPS; f++) {
        const t = f / FPS, kt = keyTime(t);
        const ph = (t / DUR) * Math.PI * 2;
        g.ctrl.rotation = [8 + 6 * Math.sin(ph), 24 * Math.sin(ph), 0];
        const tv = kt >= 5 ? 1 : (kt > 4 ? 4 + (1 - 4) * (kt - 4) : kt);
        frames.push({ ...draw(g, kt, SIZE, colorOf), hud: { rack: 'Null Array Morph', param: 'Transition', value: tv.toFixed(2), mode: label(kt) } });
    }
    meta = { dur: DUR };
} else if (scene === 'prox') {
    const N = 40, SIZE = 104, DUR = 8;
    const g = makeGrid('rect', N, SIZE);
    g.fx.main.columns.base = 8; g.fx.main.spacingX.base = 180; g.fx.main.spacingY.base = 180;
    const E = new Layer('Grid 1 Proximity 1 Effector 1', { position: [W / 2, H / 2, 0] });
    g.layers[E.name] = E;
    const p = g.ctrl.addEffect('prox', 'Proximity 1');
    p.radius.base = 120; p.falloff.base = 200;
    p.scaleOn.base = 1; p.scaleMin.base = 100; p.scaleMax.base = 140;
    p.rotOn.base = 1; p.rotMaxZ.base = 45;
    p.opOn.base = 1; p.opMin.base = 35;
    g.prox = [{ effect: 'Proximity 1', effectors: [E.name] }];
    const colorOf = (i) => [10, 21, 28].includes(i) ? LIME : GREYS[(i * 7 + 3) % GREYS.length];
    for (let f = 0; f < DUR * FPS; f++) {
        const t = f / FPS, a = (t / DUR) * Math.PI * 2;
        E.position = [W / 2 + 560 * Math.sin(a), H / 2 + 230 * Math.sin(2 * a), 0];
        const d = draw(g, t, SIZE, colorOf);
        const r = p.radius.base, fo = p.falloff.base;
        frames.push({ ...d, effector: { c: project(E.position), r, fo }, hud: { rack: 'Proximity 1', param: 'Scale · Rotation · Opacity', value: '', mode: 'Effector' } });
    }
    meta = { dur: DUR };
} else {
    throw new Error('unknown scene ' + scene);
}
fs.writeFileSync(out, JSON.stringify({ w: W, h: H, fps: FPS, ...meta, frames }));
console.log('wrote', frames.length, 'frames →', out, (fs.statSync(out).size / 1e6).toFixed(1), 'MB;', scripts.size, 'expressions');
