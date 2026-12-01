// Compiles App.vue (a Vapor component with two root nodes) for SSR with vize and with Vue,
// renders both with Vue's renderToString, then hydrates vize's HTML with Vue's Vapor runtime.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const require = createRequire(import.meta.url);
const props = { first: "first" };
mkdirSync("out", { recursive: true });

// 1. vize: SSR, Vapor.
execFileSync("npx", ["vize", "build", "--ssr", "--vapor", "-o", "out/vize-ssr", "App.vue"], { stdio: "ignore" });
// 2. Vue: SSR, Vapor (compiler-sfc, as @vitejs/plugin-vue does).
const sfc = require("vue/compiler-sfc");
const { descriptor } = sfc.parse(readFileSync("App.vue", "utf8"), { filename: "App.vue" });
const vueSsr = sfc.compileScript(descriptor, { id: "app", inlineTemplate: true, vapor: true, templateOptions: { ssr: true } });
writeFileSync("out/vue-ssr.mjs", vueSsr.content);

const { createSSRApp } = require("vue");
const { renderToString } = require("vue/server-renderer");
const render = async (file) => renderToString(createSSRApp((await import(pathToFileURL(file).href)).default, props));
const vizeHtml = await render("out/vize-ssr/App.js");
const vueHtml = await render("out/vue-ssr.mjs");
console.log("vize server HTML:", vizeHtml);
console.log("Vue  server HTML:", vueHtml);

// 3. Hydrate vize's HTML with Vue's Vapor runtime (client code compiled by Vue).
// Vue's browser build with Vapor; Node's "vue" entry has no Vapor exports.
const vaporBuild = pathToFileURL(require.resolve("vue/dist/vue.runtime-with-vapor.esm-browser.js")).href;
const vueClient = sfc.compileScript(descriptor, { id: "app", inlineTemplate: true, vapor: true });
writeFileSync("out/vue-client.mjs", vueClient.content.replaceAll("from 'vue'", `from '${vaporBuild}'`));
const client = (await import(pathToFileURL("out/vue-client.mjs").href)).default;
async function hydrate(label, html) {
  const dom = new JSDOM(`<div id="app">${html}</div>`);
  for (const name of ["window", "document", "Node", "Element", "HTMLElement", "Comment", "Text", "DocumentFragment", "MutationObserver"]) {
    globalThis[name] = name === "window" ? dom.window : name === "document" ? dom.window.document : dom.window[name];
  }
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(" "));
  const { createVaporSSRApp } = await import(vaporBuild);
  createVaporSSRApp(client, props).mount("#app");
  console.warn = warn;
  const mismatches = warnings.filter((w) => w.includes("Hydration"));
  console.log(`Hydrating ${label}: ${mismatches.length ? mismatches.join("\n") : "no mismatch"}`);
  return mismatches.length;
}
const vizeMismatches = await hydrate("vize's HTML", vizeHtml);
const vueMismatches = await hydrate("Vue's HTML ", vueHtml);

process.exitCode = vizeHtml === vueHtml && vizeMismatches === 0 && vueMismatches === 0 ? 0 : 1;
