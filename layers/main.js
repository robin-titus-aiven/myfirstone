import * as THREE from "three";
import { Line2 } from "three/examples/jsm/lines/Line2.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { LineGeometry } from "three/examples/jsm/lines/LineGeometry.js";

await document.fonts.load('400 40px "Geist Mono"').catch(() => {});

// Aiven brand tokens (aiven-brandos / colors_and_type.css)
const C = {
  bg: 0x05080f, elev: 0x0b0f1a, card: 0x11151f, border: 0x1f2430, borderStrong: 0x2b3242,
  muted: "#9aa1af",
  green: 0x5ffa74, kafka: 0xdf56f2, pg: 0x6f64ff, opensearch: 0x59d2f4,
  clickhouse: 0xfdcd12, datahub: 0x0ab060, valkey: 0x8a8aff,
};
const hex = (n) => "#" + n.toString(16).padStart(6, "0");
const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';

const LABEL = 72;         // one label size for every layer
const PITCH = 3;          // data grid pitch
const DATA_L = 9.9;       // data slab side
const TOP_L = DATA_L;   // runtime slab side, same footprint as the other layers
const TOP_Y = 3.0;        // runtime slab surface height
const PLAT_Y = -3.0;      // platform slab surface height
const DROP_Y = -6.0;      // cloud tiles height
const ELEV = 23 * Math.PI / 180;

// ---------- renderer / camera ----------
const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });   // transparent canvas; the page colour shows through
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setClearColor(C.bg, 0);
const scene = new THREE.Scene();
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
scene.add(new THREE.AmbientLight(0xffffff, 1.0));
const sun = new THREE.DirectionalLight(0xffffff, 0.22);
sun.position.set(-4, 10, 6);
scene.add(sun);

// ---------- helpers ----------
// plan-space (x, z) polygon -> shape; shape y = -z so that rotateX(-90deg) lands it on the ground plane
function roundedPoly(pts, r) {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i + n - 1) % n], p1 = pts[i], p2 = pts[(i + 1) % n];
    const a = new THREE.Vector2(p0[0] - p1[0], p0[1] - p1[1]).normalize();
    const b = new THREE.Vector2(p2[0] - p1[0], p2[1] - p1[1]).normalize();
    const ang = Math.acos(THREE.MathUtils.clamp(a.dot(b), -1, 1));
    const rr = Math.min(r, 0.49 * Math.min(Math.hypot(p0[0] - p1[0], p0[1] - p1[1]), Math.hypot(p2[0] - p1[0], p2[1] - p1[1])));
    const k = rr / Math.tan(ang / 2);
    const s1 = [p1[0] + a.x * k, p1[1] + a.y * k], s2 = [p1[0] + b.x * k, p1[1] + b.y * k];
    if (i === 0) s.moveTo(s1[0], -s1[1]); else s.lineTo(s1[0], -s1[1]);
    s.quadraticCurveTo(p1[0], -p1[1], s2[0], -s2[1]);
  }
  s.closePath();
  return s;
}

function slab(pts, r, y, h, topCol, sideCol, bevel = 0.03) {
  const g = new THREE.ExtrudeGeometry(roundedPoly(pts, r), { depth: h - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y - h + bevel, 0);
  return new THREE.Mesh(g, [new THREE.MeshBasicMaterial({ color: topCol }), new THREE.MeshLambertMaterial({ color: sideCol })]);
}

// flat outline of constant on-screen weight (a ring mesh), full-strength colour
function ring(outer, inner, r, y, color) {
  const sh = roundedPoly(outer, r);
  sh.holes.push(roundedPoly(inner, Math.max(r - 0.05, 0.02)));
  const g = new THREE.ShapeGeometry(sh, 10);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.position.y = y;
  return m;
}
function flat(pts, r, y, color) {
  const g = new THREE.ShapeGeometry(roundedPoly(pts, r), 10);
  g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }));
  m.position.y = y;
  return m;
}
const rect = (cx, cz, w, d) => [[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]];

// Grayscale palette: what a layer's colours become when its Color switch is off. These are exactly
// the cloud layer's own colours: card tiles, a border-strong hairline, elevated slabs.
const GREY = { tile: C.card, line: C.borderStrong, slabTop: C.elev, slabSide: 0x1e2536, label: 0x9aa1af };
function greyTo(obj, top, side = top) {
  [].concat(obj.material).forEach((m, i) => { m.userData.grey = i === 0 ? top : side; });
  return obj;
}

// dark card tile with a hairline outline; `grey` opts it into the grayscale palette
function outlinedTile(parent, cx, cz, size, y, fill, line, w = 0.05, grey = false) {
  const t = slab(rect(cx, cz, size, size), 0.12, y + 0.04, 0.04, fill, fill, 0.008);
  const r = ring(rect(cx, cz, size, size), rect(cx, cz, size - 2 * w, size - 2 * w), 0.12, y + 0.052, line);
  if (grey) { greyTo(t, GREY.tile); greyTo(r, GREY.line); }
  parent.add(t, r);
}

const sprites = [];
const lineMats = [];   // flow streak materials, kept in sync with the canvas size
function anchor(s, x, y, z, lift = 0.6) {
  s.userData = { p: new THREE.Vector3(x, y, z), lift: 0 };   // lift unused: labels get their depth from the surface
  sprites.push(s);
  return s;
}
const labelGeo = new THREE.PlaneGeometry(1, 1);
function spriteFrom(c, w, h) {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  // The quad faces the camera (so type stays upright), but each pixel takes the depth of the
  // horizontal surface it lies on. Slabs above then occlude labels exactly as they occlude the tile.
  const mat = new THREE.ShaderMaterial({
    uniforms: { map: { value: tex }, size: { value: new THREE.Vector2(w, h) }, gray: { value: 0 }, greyColor: { value: new THREE.Color(0x9aa1af) } },
    transparent: true, depthTest: true, depthWrite: false,
    vertexShader: `
      uniform vec2 size;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        vUv = uv;
        vec4 c = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
        vec2 off = position.xy * size;
        vec3 n = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);     // world up, in view space
        float z = c.z - dot(n.xy, off) / n.z;                                   // where this pixel meets the surface
        vDepth = (projectionMatrix * vec4(c.xy + off, z, 1.0)).z * 0.5 + 0.5 - 0.0002;
        gl_Position = projectionMatrix * vec4(c.xy + off, c.z, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D map;
      uniform float gray;
      uniform vec3 greyColor;
      varying vec2 vUv;
      varying float vDepth;
      void main() {
        vec4 t = texture2D(map, vUv);
        if (t.a < 0.01) discard;
        t.rgb = mix(t.rgb, greyColor, gray);
        gl_FragColor = t;
        gl_FragDepth = vDepth;
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(labelGeo, mat);
  m.renderOrder = 3;
  return m;
}
function textSprite(lines, color, { size = 62, w = 4.4, spacing = 3 } = {}) {
  const cw = 1024, ch = 256;
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.fillStyle = color;
  g.font = `400 ${size}px ${MONO}`;
  g.letterSpacing = spacing + "px";
  g.textAlign = "center"; g.textBaseline = "middle";
  const lh = size * 1.3;
  lines.forEach((t, i) => g.fillText(t, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * lh));
  return spriteFrom(c, w, w * ch / cw);
}

// title with a smaller caption underneath (platform tiles)
function titledSprite(title, caption, color) {
  const cw = 1024, ch = 320, SUB = 46, SUBLH = 60;
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.textAlign = "center"; g.textBaseline = "middle";
  const total = LABEL * 1.3 + 8 + caption.length * SUBLH;
  let y = (ch - total) / 2 + LABEL * 0.65;
  g.fillStyle = color;
  g.font = `400 ${LABEL}px ${MONO}`;
  g.letterSpacing = "3px";
  g.fillText(title, cw / 2, y);
  g.fillStyle = C.muted;
  g.font = `400 ${SUB}px ${MONO}`;
  g.letterSpacing = "0px";
  y += LABEL * 0.65 + 8 + SUBLH / 2;
  for (const line of caption) { g.fillText(line, cw / 2, y); y += SUBLH; }
  return spriteFrom(c, 4.4, 4.4 * ch / cw);
}

// simplified brand marks in neutral grey
function logoSprite(kind) {
  const cw = 1024, ch = 256;
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.fillStyle = C.muted; g.strokeStyle = C.muted;
  g.textBaseline = "middle"; g.textAlign = "center";
  const sans = (px, wt = 500) => `${wt} ${px}px "Inter", "Helvetica Neue", Arial, sans-serif`;
  const cx = cw / 2, cy = ch / 2;
  if (kind === "aws") {
    g.font = sans(120, 600); g.fillText("aws", cx, cy - 18);
    g.lineWidth = 9; g.lineCap = "round";
    g.beginPath(); g.moveTo(cx - 95, cy + 44); g.quadraticCurveTo(cx, cy + 92, cx + 90, cy + 40); g.stroke();
    g.beginPath(); g.moveTo(cx + 90, cy + 40); g.lineTo(cx + 68, cy + 36); g.moveTo(cx + 90, cy + 40); g.lineTo(cx + 84, cy + 62); g.stroke();
  } else if (kind === "google") {
    g.font = sans(92, 400); g.fillText("Google Cloud", cx, cy);
  } else if (kind === "azure") {
    const x0 = cx - 250, y0 = cy - 62, q = 50, gap = 6;
    for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) g.fillRect(x0 + i * (q + gap), y0 + j * (q + gap), q, q);
    g.textAlign = "left"; g.font = sans(84, 400);
    g.fillText("Microsoft", x0 + 150, cy - 34); g.fillText("Azure", x0 + 150, cy + 50);
  } else if (kind === "oracle") {
    g.font = sans(98, 500); g.fillText("ORACLE", cx, cy - 22);
    g.font = sans(62, 400); g.textAlign = "left"; g.fillText("Cloud", cx - 215, cy + 62);
  } else if (kind === "do") {
    g.lineWidth = 14; g.beginPath(); g.arc(cx - 238, cy, 38, -Math.PI * 0.2, Math.PI * 1.55); g.stroke();
    g.fillRect(cx - 276, cy + 20, 26, 26); g.fillRect(cx - 276, cy + 52, 18, 18);
    g.beginPath(); g.arc(cx - 238, cy, 18, 0, 7); g.fill();
    g.textAlign = "left"; g.font = sans(92, 500); g.fillText("DigitalOcean", cx - 170, cy);
  }
  return spriteFrom(c, 2.9, 2.9 * ch / cw);
}

// ---------- layers ----------
const world = new THREE.Group();
scene.add(world);
const cell = (i, j) => [(i - 1) * PITCH, -(j - 1) * PITCH];  // +x = down-right on screen, -z = up-right

// cloud layer: a big slab of the same thickness, carrying neutral provider tiles
const cloud = new THREE.Group();
world.add(cloud);
cloud.add(slab(rect(0, 0, DATA_L, DATA_L), 0.45, DROP_Y, 0.42, C.elev, 0x1e2536, 0.04));
cloud.add(ring(rect(0, 0, DATA_L, DATA_L), rect(0, 0, DATA_L - 0.09, DATA_L - 0.09), 0.45, DROP_Y + 0.002, C.borderStrong));
for (const [i, j, k] of [[0, 0, "aws"], [1, 0, "google"], [2, 0, "azure"], [2, 1, "oracle"], [2, 2, "do"]]) {
  const [x, z] = cell(i, j);
  outlinedTile(cloud, x, z, 2.7, DROP_Y, C.card, C.borderStrong, 0.03);
  cloud.add(anchor(logoSprite(k), x, DROP_Y + 0.06, z));
}

// data layer: each service takes its assigned product colour
const data = new THREE.Group();
world.add(data);
const Dh = DATA_L / 2;
data.add(slab(rect(0, 0, DATA_L, DATA_L), 0.45, 0, 0.42, C.elev, 0x1e2536, 0.04));
data.add(ring(rect(0, 0, DATA_L, DATA_L), rect(0, 0, DATA_L - 0.09, DATA_L - 0.09), 0.45, 0.002, C.borderStrong));
const SERVICES = [
  [0, 0, "OPENSEARCH", C.opensearch], [1, 0, "KAFKA", C.kafka], [2, 0, "PG", C.pg],
  [1, 1, "DATAHUB", C.datahub], [2, 1, "VALKEY", C.valkey], [2, 2, "CLICKHOUSE", C.clickhouse],
  [0, 1], [0, 2], [1, 2],
];
for (const [i, j, name, col] of SERVICES) {
  const [x, z] = cell(i, j);
  if (!name) { outlinedTile(data, x, z, 2.7, 0, C.elev, C.border, 0.03); continue; }
  outlinedTile(data, x, z, 2.7, 0, C.card, col, 0.05, true);
  data.add(anchor(textSprite([name], hex(col), { size: LABEL }), x, 0.06, z));
}

// runtime layer: Aiven Green
const top = new THREE.Group();
world.add(top);
const T = TOP_L / 2, w0 = 0.09;
const LSHAPE = (t) => [[-t, -t], [t, -t], [t, 0], [0, 0], [0, t], [-t, t]];
const LINSET = (t, w) => [[-t + w, -t + w], [t - w, -t + w], [t - w, w], [w, w], [w, t - w], [-t + w, t - w]];
top.add(slab(LSHAPE(T), 0.45, TOP_Y, 0.42, C.borderStrong, 0x1e2536, 0.04));
top.add(flat(LINSET(T, w0), 0.4, TOP_Y + 0.002, C.elev));
// same edge padding and tile gap as the data layer (tile 2.7 on pitch 3)
const GAP = PITCH - 2.7, PAD = T - (PITCH + 1.35);
const ts = T - PAD - GAP / 2, q = GAP / 2 + ts / 2;
for (const [x, z, lines] of [[-q, -q, ["MCP", "SERVER"]], [-q, q, ["AIVEN", "RUNTIME"]], [q, -q, ["OBSERVABILITY"]]]) {
  outlinedTile(top, x, z, ts, TOP_Y, C.card, C.green, 0.045, true);
  top.add(anchor(textSprite(lines, hex(C.green), { size: LABEL }), x, TOP_Y + 0.1, z));
}

// platform layer: the Aiven Platform. A green slab carrying four dark tiles, one per stage.
const platform = new THREE.Group();
world.add(platform);
platform.add(greyTo(slab(rect(0, 0, DATA_L, DATA_L), 0.45, PLAT_Y, 0.42, C.green, 0x2a8f3d, 0.04), GREY.slabTop, GREY.slabSide));
// rim line: the slab's own green in colour (so unseen), the cloud layer's rim in grayscale
platform.add(greyTo(ring(rect(0, 0, DATA_L, DATA_L), rect(0, 0, DATA_L - 0.09, DATA_L - 0.09), 0.45, PLAT_Y + 0.002, C.green), GREY.line));
// Five of the data layer's 2.7 tiles along the front edges, under OpenSearch, Kafka, PG, Valkey and
// ClickHouse, read in order from the left corner round the front: Find, Start, Run, Pay, Scale.
const PLAT = [
  [0, 0, "FIND", ["website, docs,", "console"]],
  [1, 0, "START", ["sign-up, identity,", "control plane"]],
  [2, 0, "RUN", ["fleet, clouds, SRE"]],
  [2, 1, "PAY", ["billing, metering,", "FinOps"]],
  [2, 2, "SCALE", ["storage, compute,", "networking"]],
].map(([i, j, title, caption]) => ({ pos: cell(i, j), title, caption }));
for (const { pos: [x, z], title, caption } of PLAT) {
  outlinedTile(platform, x, z, 2.7, PLAT_Y, 0x090c14, 0x090c14, 0.03, true);   // outline only appears in grayscale
  platform.add(anchor(titledSprite(title, caption, hex(C.green)), x, PLAT_Y + 0.1, z, 1.4));
}

// ---------- controls: layer visibility and distance between layers ----------
const layers = { runtime: top, data, platform, cloud };

// colour <-> grayscale for a whole layer: tagged materials swap to their grayscale palette and back
function setGray(group, gray) {
  group.traverse((o) => {
    if (!o.material) return;
    for (const m of [].concat(o.material)) {
      if (m.isShaderMaterial) { m.uniforms.gray.value = gray ? 1 : 0; continue; }
      if (m.userData.grey === undefined) continue;
      m.userData.col ??= m.color.clone();
      if (gray) m.color.setHex(m.userData.grey); else m.color.copy(m.userData.col);
    }
  });
}
for (const k of ["runtime", "data", "platform"]) {   // the cloud layer is always grayscale
  const el = document.getElementById("col-" + k);
  el.addEventListener("change", () => setGray(layers[k], !el.checked));
}
for (const [k, g] of Object.entries(layers)) {
  const el = document.getElementById("vis-" + k);
  el.addEventListener("change", () => { g.visible = el.checked; });
}
let gapTop = TOP_Y, gapPlat = -PLAT_Y, gapCloud = PLAT_Y - DROP_Y;   // runtime>data, data>platform, platform>cloud
const sliders = [
  ["gap-top", (v) => (gapTop = v), TOP_Y],
  ["gap-plat", (v) => (gapPlat = v), -PLAT_Y],
  ["gap-cloud", (v) => (gapCloud = v), PLAT_Y - DROP_Y],
];
for (const [id, set, def] of sliders) {
  const el = document.getElementById(id), out = document.getElementById(id + "-v");
  const apply = () => { set(+el.value); out.textContent = (+el.value).toFixed(1); resize(); };
  el.addEventListener("input", apply);
  document.getElementById("reset").addEventListener("click", () => { el.value = def; apply(); });
}

// ---------- view ----------
let az = Math.PI / 4, azTarget = az, baseAz = az, userT = 0, drag = null;
const camDist = 30;

const swayToggle = document.getElementById("sway");   // the slow side-to-side camera sway

function place() {
  const sway = userT > 0 || !swayToggle.checked ? 0 : Math.sin(performance.now() / 2600) * 0.07;
  const a = az + sway;
  camera.position.set(Math.sin(a) * Math.cos(ELEV) * camDist, Math.sin(ELEV) * camDist, Math.cos(a) * Math.cos(ELEV) * camDist);
  camera.lookAt(0, (gapTop - gapPlat - gapCloud) / 2 - 0.1, 0);   // centre of the stack
}

function resize() {
  const w = innerWidth, hgt = innerHeight;
  renderer.setSize(w, hgt, false);
  for (const m of lineMats) m.resolution.set(w, hgt);
  const ext = gapTop + gapPlat + gapCloud - 9;   // growth over the default stack height
  const viewH = Math.max(13, 17.8 + ext * 0.95), viewW = 21.0 + Math.max(0, ext) * 0.2;
  const asp = w / hgt;
  let vh = viewH, vw = viewH * asp;
  if (vw < viewW) { vw = viewW; vh = viewW / asp; }
  camera.left = -vw / 2; camera.right = vw / 2; camera.top = vh / 2; camera.bottom = -vh / 2;
  camera.updateProjectionMatrix();
}
addEventListener("resize", resize);
resize();

canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, az }; userT = 1; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener("pointermove", (e) => { if (drag) az = drag.az - (e.clientX - drag.x) * 0.006; });
canvas.addEventListener("pointerup", () => { drag = null; });
canvas.addEventListener("dblclick", () => { az = baseAz; userT = 0; });

// ---------- data flow ----------
// Neutral dashed guides link tiles; a tiny dot travels along them and leaves a trace that fades. Vertical channels join each
// provider tile to the tile above it, and each service to the runtime tile(s) above it. Horizontal channels
// join neighbouring services on the data layer. Everything is neutral grey and depth-tested,
// so the opaque slabs hide whatever lies beneath them.
const flow = new THREE.Group();
scene.add(flow);
const FLOW_GREY = 0x4f5156;               // flow stays neutral so it never competes with the layers
const FLOW_T = 4.6;                       // seconds per cycle
const HEAD = 0.13, TRAIL_PX = 1.5;       // dot size (world) and trail thickness (px)
const TAIL = 1.7;                        // longest visible trace behind the dot (world)
const TRAVEL = 0.62, FADE = 0.3;          // share of the cycle spent travelling / fading the trace out
const unit = new LineGeometry().setPositions([0, 0, 0, 1, 0, 0]);
function streak(color) {
  const m = new LineMaterial({ color, linewidth: TRAIL_PX, depthTest: true, depthWrite: false, transparent: true });
  m.resolution.set(innerWidth, innerHeight);
  lineMats.push(m);
  const trail = new Line2(unit, m);
  trail.renderOrder = 2;
  trail.visible = false;
  flow.add(trail);
  const head = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, depthTest: true, depthWrite: false, transparent: true }));
  head.renderOrder = 2;
  head.visible = false;
  flow.add(head);
  return { trail, head };
}
function dot(color) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, depthTest: true, depthWrite: false, transparent: true }));
  m.renderOrder = 1;
  m.scale.setScalar(0.1);
  flow.add(m);
  return m;
}
const dotTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d");
  g.fillStyle = "#fff";
  g.beginPath(); g.arc(32, 32, 28, 0, Math.PI * 2); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();

const named = SERVICES.filter((r) => r[2]);
const channels = [];
const LAYER = {   // each layer's group and the height flows attach to (layer gaps are live)
  runtime: { g: top, y: () => gapTop + 0.1 },
  data: { g: data, y: () => 0.08 },
  platform: { g: platform, y: () => -gapPlat + 0.08 },
  cloud: { g: cloud, y: () => -(gapPlat + gapCloud) + 0.08 },
};
let phaseN = 0;
// a, b: (out: Vector3) => void filling the end points each frame. lo / hi: the layers it joins.
function channel(a, b, back, lo, hi) {
  const guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]),
    new THREE.LineDashedMaterial({ color: C.borderStrong, dashSize: 0.14, gapSize: 0.14, depthTest: true }));
  guide.renderOrder = 1;
  flow.add(guide);
  channels.push({ a, b, guide, phase: (phaseN++ * 0.137) % 1, la: LAYER[lo].g, lb: LAYER[hi].g, ends: [dot(C.borderStrong), dot(C.borderStrong)], fwd: streak(FLOW_GREY), back: back ? streak(FLOW_GREY) : null });
}
const vert = (x, z, lo, hi) => [(o) => o.set(x, LAYER[lo].y(), z), (o) => o.set(x, LAYER[hi].y(), z)];

// vertical channels sit at the centre of the overlap of two tiles' footprints
const sq = (cx, cz, h) => ({ cx, cz, h });
const T_CLOUD = [[0, 0], [1, 0], [2, 0], [2, 1], [2, 2]].map(([i, j]) => sq(...cell(i, j), 1.35));
const T_DATA = named.map(([i, j]) => sq(...cell(i, j), 1.35));
const T_PLAT = PLAT.map(({ pos: [x, z] }) => sq(x, z, 1.35));
const T_RUN = [[-q, -q], [-q, q], [q, -q]].map(([x, z]) => sq(x, z, ts / 2));
function links(lowT, upT, lo, hi, back, mode) {
  const found = [];
  lowT.forEach((l, li) => upT.forEach((u, ui) => {
    const x0 = Math.max(l.cx - l.h, u.cx - u.h), x1 = Math.min(l.cx + l.h, u.cx + u.h);
    const z0 = Math.max(l.cz - l.h, u.cz - u.h), z1 = Math.min(l.cz + l.h, u.cz + u.h);
    if (x1 - x0 > 0.5 && z1 - z0 > 0.5) found.push({ li, ui, x: (x0 + x1) / 2, z: (z0 + z1) / 2, area: (x1 - x0) * (z1 - z0) });
  }));
  const key = mode === "perLow" ? "li" : mode === "perUp" ? "ui" : null;
  const keep = key ? [...new Set(found.map((f) => f[key]))].map((k) => found.filter((f) => f[key] === k).sort((p, r) => r.area - p.area)[0]) : found;
  for (const f of keep) channel(...vert(f.x, f.z, lo, hi), back, lo, hi);
}
links(T_CLOUD, T_PLAT, "cloud", "platform", false, "perLow");   // provider -> platform
links(T_PLAT, T_DATA, "platform", "data", false, "perUp");      // platform -> service
links(T_DATA, T_RUN, "data", "runtime", true, "all");           // service <-> runtime
// service -> neighbouring service on the data layer
const LINKS = [[2, 0, 1, 0], [1, 0, 0, 0], [1, 0, 1, 1], [1, 1, 2, 1], [2, 0, 2, 1], [2, 1, 2, 2]];   // [from i,j, to i,j]
for (const [fi, fj, ti, tj] of LINKS) {
  const [fx, fz] = cell(fi, fj), [tx, tz] = cell(ti, tj);
  const dx = Math.sign(tx - fx), dz = Math.sign(tz - fz);
  const [lo, hi] = [0.9, PITCH - 0.9];
  channel((o) => o.set(fx + dx * lo, 0.1, fz + dz * lo), (o) => o.set(fx + dx * hi, 0.1, fz + dz * hi), false, "data", "data");
}

const smooth = (u) => u * u * (3 - 2 * u);
const pop = (u) => smooth(Math.min(1, u * 6, (1 - u) * 6));   // grow in, shrink out
const A = new THREE.Vector3(), B = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), X = new THREE.Vector3(1, 0, 0);
function runStreak(f, g, from, to) {
  // g: position in this packet's cycle, 0..1. Travel first, then the trace fades out.
  const { head, trail } = f;
  if (g > TRAVEL + FADE) { head.visible = trail.visible = false; return; }
  D.subVectors(to, from);
  const span = D.length();
  D.divideScalar(span);
  const moving = g < TRAVEL, u = moving ? g / TRAVEL : 1;
  head.visible = moving;
  if (moving) {
    head.position.copy(from).addScaledVector(D, span * smooth(u));
    head.scale.setScalar(HEAD * pop(u));
  }
  const headAt = span * smooth(u), tailAt = Math.max(0, headAt - TAIL), len = headAt - tailAt;
  trail.visible = len > 0.02;
  trail.position.copy(from).addScaledVector(D, tailAt);
  trail.quaternion.setFromUnitVectors(X, D);
  trail.scale.set(len, 1, 1);
  trail.material.opacity = moving ? 0.3 * Math.min(1, u * 8) : 0.3 * (1 - smooth((g - TRAVEL) / FADE));
}
function updateFlow(sec) {
  for (const c of channels) {
    const on = c.la.visible && c.lb.visible;   // a channel needs both of its layers
    c.guide.visible = c.ends[0].visible = c.ends[1].visible = on;
    if (!on) { for (const f of [c.fwd, c.back]) if (f) f.head.visible = f.trail.visible = false; continue; }
    c.a(A); c.b(B);
    const pos = c.guide.geometry.attributes.position;
    pos.setXYZ(0, A.x, A.y, A.z); pos.setXYZ(1, B.x, B.y, B.z); pos.needsUpdate = true;
    c.guide.computeLineDistances();
    c.ends[0].position.copy(A); c.ends[1].position.copy(B);
    const ph = (sec / FLOW_T + c.phase) % 1;
    runStreak(c.fwd, ph, A, B);
    if (c.back) runStreak(c.back, (ph + 0.5) % 1, B, A);
  }
}

// toggle (off when the viewer prefers reduced motion)
const flowToggle = document.getElementById("flow");
flowToggle.checked = !matchMedia("(prefers-reduced-motion: reduce)").matches;
const syncFlow = () => { flow.visible = flowToggle.checked; };
flowToggle.addEventListener("change", syncFlow);
addEventListener("keydown", (e) => { if (e.key === "f" || e.key === "F") { flowToggle.checked = !flowToggle.checked; syncFlow(); } });
syncFlow();

// ---------- export: the scene exactly as it is on screen, as a transparent PNG ----------
async function savePng(blob) {
  const dl = await window.claude?.use?.("downloads");          // the viewer's save dialog when framed in claude.ai
  if (dl) return dl.save({ filename: "aiven-layers.png", data: blob });
  const a = document.createElement("a");                        // plain download anywhere else
  a.href = URL.createObjectURL(blob); a.download = "aiven-layers.png"; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function exportPng() {
  const w = innerWidth, h = innerHeight, keep = renderer.getPixelRatio();
  renderer.setPixelRatio(3);                                    // 3x for crisp type
  renderer.setSize(w, h, false);
  renderer.render(scene, camera);
  const full = document.createElement("canvas");               // copy before the buffer is cleared
  full.width = canvas.width; full.height = canvas.height;
  const g = full.getContext("2d");
  g.drawImage(canvas, 0, 0);
  renderer.setPixelRatio(keep);                                 // back to the live view
  renderer.setSize(w, h, false);
  renderer.render(scene, camera);
  // crop to the model, with a little air
  const { data, width, height } = g.getImageData(0, 0, full.width, full.height);
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) for (let x = 0, i = y * width * 4 + 3; x < width; x++, i += 4) {
    if (data[i] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < 0) throw new Error("nothing to export");
  const pad = Math.round(0.03 * Math.max(x1 - x0, y1 - y0));
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(width - 1, x1 + pad); y1 = Math.min(height - 1, y1 + pad);
  const out = document.createElement("canvas");
  out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext("2d").drawImage(full, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  const blob = await new Promise((res) => out.toBlob(res, "image/png"));
  await savePng(blob);
}
const exportBtn = document.getElementById("export");
exportBtn.addEventListener("click", async () => {
  const label = exportBtn.textContent;
  exportBtn.disabled = true; exportBtn.textContent = "Exporting…";
  try { await exportPng(); exportBtn.textContent = "Saved"; }
  catch (e) { exportBtn.textContent = e?.code === "declined" ? label : "Export failed"; }
  setTimeout(() => { exportBtn.textContent = label; exportBtn.disabled = false; }, 1800);
});

function tick(t) {
  const s = t / 1000;
  top.position.y = gapTop - TOP_Y;
  platform.position.y = -gapPlat - PLAT_Y;
  cloud.position.y = -(gapPlat + gapCloud) - DROP_Y;
  place();
  if (flow.visible) updateFlow(s);
  const dir = camera.position.clone().normalize();
  for (const sp of sprites) {
    sp.position.copy(sp.userData.p).addScaledVector(dir, sp.userData.lift);
  }
  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}
requestAnimationFrame(tick);
