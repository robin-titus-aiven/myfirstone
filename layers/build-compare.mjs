// Bundles compare.js (+ three) into a single self-contained platform-compare.html.
// Usage: node build-compare.mjs   (needs `three` and `esbuild` resolvable from NODE_PATH)
import { createRequire } from "node:module";
const req = createRequire((process.env.NODE_PATH || ".").split(":")[0] + "/");
const { build } = req("esbuild");
import { writeFileSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const out = await build({
  entryPoints: [join(HERE, "compare.js")],
  bundle: true, minify: true, format: "esm", target: "es2022", write: false,
  nodePaths: (process.env.NODE_PATH || "").split(":").filter(Boolean),
});
const js = out.outputFiles[0].text.replace(/<\/script/g, "<\\/script");
const font = readFileSync(join(HERE, "GeistMono-Regular.ttf")).toString("base64");

writeFileSync(join(HERE, "platform-compare.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Platform Layer Versions</title>
<style>
  @font-face{font-family:"Geist Mono";font-weight:400;src:url(data:font/ttf;base64,${font}) format("truetype")}
  *{box-sizing:border-box}
  html,body{margin:0;height:100%;background:#05080F;color:#9AA1AF;overflow:hidden;font:12px "Geist Mono",ui-monospace,monospace;text-transform:uppercase;letter-spacing:.06em}
  main{display:flex;flex-direction:column;height:100%;padding:16px;gap:12px}
  header{display:flex;justify-content:space-between;align-items:baseline;flex:none}
  h1{margin:0;font:inherit;color:#fff}
  .hint{color:#68696B}
  .view{position:relative;flex:1;min-height:0;border:1px solid #1F2430;border-radius:4px;overflow:hidden;background:#05080F}
  canvas{display:block;width:100%;height:100%;cursor:grab;touch-action:none}
  canvas:active{cursor:grabbing}
  .tag{position:absolute;left:14px;top:12px;pointer-events:none}
  .tag b{font-weight:400;color:#5FFA74}
  .tag span{display:block;margin-top:4px;color:#9AA1AF}
  .tag em{font-style:normal;color:#fff}
</style></head>
<body><main>
  <header><h1>Platform layer · two versions</h1><span class="hint">drag to rotate both · double-click to reset</span></header>
  <section class="view"><canvas id="v1"></canvas>
    <div class="tag"><b>Version 1</b> · <em>current</em><span>5 tiles · find, start, run, pay, scale</span></div></section>
  <section class="view"><canvas id="v2"></canvas>
    <div class="tag"><b>Version 2</b><span>7 tiles · control plane, identity, payment, iac &amp; api, console, web &amp; docs, sre</span></div></section>
</main>
<script type="module">${js}</script></body></html>
`);
console.log("wrote platform-compare.html");
