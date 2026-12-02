import * as THREE from "three";

await document.fonts.load('400 40px "Geist Mono"').catch(() => {});

// Aiven brand tokens (aiven-brandos / colors_and_type.css), as in the main illustration
const C = { green: 0x5ffa74, muted: "#9aa1af" };
const hex = (n) => "#" + n.toString(16).padStart(6, "0");
const MONO = '"Geist Mono", ui-monospace, Menlo, monospace';
const LABEL = 72;
const PITCH = 3, TILE = 2.7, SLAB_L = 9.9, THICK = 0.42;
const ELEV = 23 * Math.PI / 180;
const cell = (i, j) => [(i - 1) * PITCH, -(j - 1) * PITCH];   // +x = down-right on screen, -z = up-right

// ---------- geometry helpers (same as the main illustration) ----------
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
const rect = (cx, cz, w, d) => [[cx - w / 2, cz - d / 2], [cx + w / 2, cz - d / 2], [cx + w / 2, cz + d / 2], [cx - w / 2, cz + d / 2]];

// title with an optional smaller caption underneath
function label(title, caption = []) {
  const cw = 1024, ch = 320, SUB = 46, SUBLH = 60;
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.textAlign = "center"; g.textBaseline = "middle";
  const lines = title.split("\n"), TLH = LABEL * 1.2;
  const total = lines.length * TLH + (caption.length ? 8 + caption.length * SUBLH : 0);
  let y = (ch - total) / 2 + TLH / 2;
  g.fillStyle = hex(C.green);
  g.font = `400 ${LABEL}px ${MONO}`;
  g.letterSpacing = "3px";
  for (const t of lines) { g.fillText(t, cw / 2, y); y += TLH; }
  y += -TLH / 2 - 0;
  g.fillStyle = C.muted;
  g.font = `400 ${SUB}px ${MONO}`;
  g.letterSpacing = "0px";
  y += 8 + SUBLH / 2;
  for (const line of caption) { g.fillText(line, cw / 2, y); y += SUBLH; }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));   // one layer only: nothing to hide behind
  s.scale.set(4.4, 4.4 * ch / cw, 1);
  s.renderOrder = 2;
  return s;
}

// ---------- the two versions ----------
const V1 = [   // current
  [0, 0, "FIND", ["website, docs,", "console"]],
  [1, 0, "START", ["sign-up, identity,", "control plane"]],
  [2, 0, "RUN", ["fleet, clouds, SRE"]],
  [2, 1, "PAY", ["billing, metering,", "FinOps"]],
  [2, 2, "SCALE", []],
];
const V2 = [   // Control Plane in the middle, the back corner left open
  [1, 1, "CONTROL\nPLANE", []],
  [0, 0, "WEBSITE", []],       // customer-facing tiles along the front
  [1, 0, "DOCS", []],
  [2, 0, "CONSOLE", []],
  [2, 1, "IDENTITY", []],      // account tiles down the right
  [2, 2, "PAYMENT", []],
  [1, 2, "IAC & API", []],     // operator tiles at the back
  [0, 1, "SRE", []],
];

const views = [];
let az = Math.PI / 4;

function makeView(canvas, tiles) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setClearColor(0x05080f);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
  scene.add(new THREE.AmbientLight(0xffffff, 1.0));
  const sun = new THREE.DirectionalLight(0xffffff, 0.22);
  sun.position.set(-4, 10, 6);
  scene.add(sun);

  scene.add(slab(rect(0, 0, SLAB_L, SLAB_L), 0.45, 0, THICK, C.green, 0x2a8f3d, 0.04));
  for (const [i, j, title, caption] of tiles) {
    const [x, z] = cell(i, j);
    scene.add(Object.assign(slab(rect(x, z, TILE, TILE), 0.15, 0.05, 0.05, 0x090c14, 0x090c14, 0.01)));
    const l = label(title, caption);
    l.position.set(x, 0.1, z);
    scene.add(l);
  }

  const v = { renderer, camera, scene, canvas };
  v.fit = () => {
    const box = canvas.parentElement.getBoundingClientRect();
    const w = Math.max(1, box.width), h = Math.max(1, box.height);
    renderer.setSize(w, h, false);
    const asp = w / h, viewH = 7.6, viewW = 15.6;
    let vw = viewH * asp, vh = viewH;
    if (vw < viewW) { vw = viewW; vh = viewW / asp; }
    camera.left = -vw / 2; camera.right = vw / 2; camera.top = vh / 2; camera.bottom = -vh / 2;
    camera.updateProjectionMatrix();
    v.draw();
  };
  v.draw = () => {
    camera.position.set(Math.sin(az) * Math.cos(ELEV) * 30, Math.sin(ELEV) * 30, Math.cos(az) * Math.cos(ELEV) * 30);
    camera.lookAt(0, -0.05, 0);
    renderer.render(scene, camera);
  };
  views.push(v);
  new ResizeObserver(v.fit).observe(canvas.parentElement);
  v.fit();
  return v;
}

makeView(document.getElementById("v1"), V1);
makeView(document.getElementById("v2"), V2);

// one drag rotates both, so the versions can be compared from the same angle
let drag = null;
const redraw = () => views.forEach((v) => v.draw());
for (const v of views) {
  v.canvas.addEventListener("pointerdown", (e) => { drag = { x: e.clientX, az }; v.canvas.setPointerCapture(e.pointerId); });
  v.canvas.addEventListener("pointermove", (e) => { if (drag) { az = drag.az - (e.clientX - drag.x) * 0.006; redraw(); } });
  v.canvas.addEventListener("pointerup", () => { drag = null; });
  v.canvas.addEventListener("dblclick", () => { az = Math.PI / 4; redraw(); });
}
