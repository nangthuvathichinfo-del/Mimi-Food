// Gói JS của dist-gate1 vào ai-check.html thành một file tự chạy: dist-gate1/mimi-ai-check.html.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = "dist-gate1";
let html = readFileSync(join(dir, "ai-check.html"), "utf8");
html = html.replace(/<script type="module" crossorigin src="\.?\/?([^"]+)"><\/script>/g, (_, src) => {
  const js = readFileSync(join(dir, src), "utf8").replace(/<\/script/gi, "<\\/script");
  return `<script type="module">${js}</script>`;
});
writeFileSync(join(dir, "mimi-ai-check.html"), html);
console.log("dist-gate1/mimi-ai-check.html", Math.round(html.length / 1024), "KB");
