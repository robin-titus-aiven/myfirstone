// Bundles main.js (+ three) into a single self-contained layers.html.
// Usage: node build.mjs   (needs `three` and `esbuild` resolvable from NODE_PATH or ./node_modules)
import { createRequire } from "node:module";
const req = createRequire((process.env.NODE_PATH || ".").split(":")[0] + "/");
const { build } = req("esbuild");
import { writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const out = await build({
  entryPoints: [join(HERE, "main.js")],
  bundle: true, minify: true, format: "esm", target: "es2022", write: false,
  nodePaths: (process.env.NODE_PATH || "").split(":").filter(Boolean),
});
const js = out.outputFiles[0].text.replace(/<\/script/g, "<\\/script");

const font = readFileSync(join(HERE, "GeistMono-Regular.ttf")).toString("base64");

writeFileSync(join(HERE, "layers.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Aiven Layers</title>
<style>
  @font-face{font-family:"Geist Mono";font-weight:400;src:url(data:font/ttf;base64,${font}) format("truetype")}
  html,body{margin:0;height:100%;background:#05080F;overflow:hidden}
  canvas{display:block;width:100vw;height:100vh;cursor:grab;touch-action:none}
  canvas:active{cursor:grabbing}
  .panel{position:fixed;right:14px;bottom:14px;width:196px;padding:11px 13px;background:#0B0F1A;border:1px solid #1F2430;border-radius:4px;font:10px "Geist Mono",ui-monospace,monospace;color:#9AA1AF;text-transform:uppercase;letter-spacing:.05em;max-height:calc(100vh - 28px);overflow:auto}
  .panel h2{margin:11px 0 5px;font:inherit;color:#fff}
  .panel h2:first-child{margin-top:0}
  .row{display:flex;justify-content:space-between;margin:8px 0 3px}
  .row b{font-weight:400;color:#5FFA74}
  input[type=range]{width:100%;margin:0;accent-color:#5FFA74;cursor:pointer}
  button{margin-top:6px;width:100%;padding:5px;background:transparent;color:#5FFA74;border:1px solid #5FFA74;border-radius:4px;font:inherit;text-transform:inherit;letter-spacing:inherit;cursor:pointer}
  button:hover:not(:disabled){background:#5FFA74;color:#05080F}
  button:disabled{opacity:.6;cursor:default}
  .switch{display:flex;justify-content:space-between;align-items:center;margin:0 0 4px;cursor:pointer}
  .switch input{position:absolute;opacity:0}
  .switch i{width:26px;height:14px;border-radius:7px;background:#1F2430;position:relative;transition:background .15s}
  .switch i::after{content:"";position:absolute;top:3px;left:3px;width:8px;height:8px;border-radius:50%;background:#9AA1AF;transition:transform .15s,background .15s}
  .switch input:checked+i{background:#5FFA74}
  .switch input:checked+i::after{transform:translateX(12px);background:#05080F}
  .switch input:focus-visible+i{outline:2px solid #5FFA74;outline-offset:2px}
  .hint{position:fixed;left:16px;bottom:12px;font:11px ui-monospace,Menlo,monospace;color:#9AA1AF}
</style></head>
<body><canvas id="c"></canvas>
<div class="panel">
  <h2>Animation</h2>
  <label class="switch"><span>Data flow <small>(F)</small></span><input id="flow" type="checkbox" checked><i></i></label>
  <label class="switch"><span>Sway</span><input id="sway" type="checkbox" checked><i></i></label>
  <h2>Layers</h2>
  <label class="switch"><span>Runtime</span><input id="vis-runtime" type="checkbox" checked><i></i></label>
  <label class="switch"><span>Data services</span><input id="vis-data" type="checkbox" checked><i></i></label>
  <label class="switch"><span>Platform</span><input id="vis-platform" type="checkbox" checked><i></i></label>
  <label class="switch"><span>Cloud providers</span><input id="vis-cloud" type="checkbox" checked><i></i></label>
  <h2>Color</h2>
  <label class="switch"><span>Runtime</span><input id="col-runtime" type="checkbox" checked><i></i></label>
  <label class="switch"><span>Data services</span><input id="col-data" type="checkbox" checked><i></i></label>
  <label class="switch"><span>Platform</span><input id="col-platform" type="checkbox" checked><i></i></label>
  <h2>Layer spacing</h2>
  <div class="row"><span>Runtime ↔ Data</span><b id="gap-top-v">3.0</b></div>
  <input id="gap-top" type="range" min="0.6" max="7" step="0.1" value="3">
  <div class="row"><span>Data ↔ Platform</span><b id="gap-plat-v">3.0</b></div>
  <input id="gap-plat" type="range" min="0.6" max="7" step="0.1" value="3">
  <div class="row"><span>Platform ↔ Cloud</span><b id="gap-cloud-v">3.0</b></div>
  <input id="gap-cloud" type="range" min="0.6" max="7" step="0.1" value="3">
  <button id="reset">Reset spacing</button>
  <button id="export">Export PNG</button></div><div class="hint">drag to rotate · double-click to reset</div>
<script type="module">${js}</script></body></html>
`);
console.log("wrote layers.html");
