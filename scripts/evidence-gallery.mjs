// A page with the screenshots of a change, desktop beside phone, to review it
// at a glance (see "Evidencias" in CLAUDE.md). One self-contained HTML file.
//
//   node scripts/evidence-gallery.mjs <folder>
//
// The folder holds the screenshots and `gallery.json`:
//   { "title": "…", "note": "…", "sections": [
//     { "title": "…", "text": "…", "desktop": "01-d.png", "mobile": "01-m.png" },
//     { "title": "…", "before": "a.png", "after": "b.png", "phone": true } ] }
// An .mp4 or a .gif works too (an animation: it plays on its own, over and over).
// Any image may be missing; "labels": ["…", "…"] names a pair that isn't
// before / now. It writes <folder>/index.html.
import fs from "node:fs";
import path from "node:path";

const folder = process.argv[2];
if (!folder) {
  console.error("node scripts/evidence-gallery.mjs <folder>");
  process.exit(1);
}
const { title, note = "", sections } = JSON.parse(
  fs.readFileSync(path.join(folder, "gallery.json"), "utf8"),
);
const esc = (s = "") =>
  s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const figure = (file, label, size) => {
  if (!file) return "";
  if (/\.mp4$/i.test(file)) {
    const video = fs.readFileSync(path.resolve(folder, file)).toString("base64");
    return `<figure class="${size}"><video controls autoplay loop muted playsinline src="data:video/mp4;base64,${video}"></video><figcaption>${esc(label)}</figcaption></figure>`;
  }
  const type = /\.jpe?g$/i.test(file) ? "jpeg" : /\.gif$/i.test(file) ? "gif" : "png";
  const data = fs.readFileSync(path.resolve(folder, file)).toString("base64");
  return `<figure class="${size}"><img alt="${esc(label)}" src="data:image/${type};base64,${data}"><figcaption>${esc(label)}</figcaption></figure>`;
};
const body = sections
  .map((s) => {
    const pair = s.phone ? "phone" : "half";
    return `<section><h2>${esc(s.title)}</h2><p>${esc(s.text)}</p><div class="row">${
      figure(s.desktop, "Escritorio", "desktop") +
      figure(s.mobile, "Móvil", "phone") +
      figure(s.before, s.labels?.[0] ?? "Antes", pair) +
      figure(s.after, s.labels?.[1] ?? "Ahora", pair)
    }</div></section>`;
  })
  .join("\n");

fs.writeFileSync(
  path.join(folder, "index.html"),
  `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>${esc(title)}</title>
<style>
body{margin:0;padding:32px 24px;background:#1b0a33;color:#f6eefc;font:16px/1.5 system-ui}
main{max-width:1240px;margin:auto}h1{margin:0 0 4px}h2{margin:48px 0 2px}p{margin:0 0 14px;color:#cdbbe6}
.row{display:flex;gap:18px;align-items:flex-start}figure{margin:0}
.desktop{flex:1 1 0;min-width:0}.half{flex:1 1 0;min-width:0}.phone{width:24.2%}
img,video{display:block;width:100%;border-radius:10px}img{cursor:zoom-in}figcaption{margin-top:6px;font-size:13px;color:#cdbbe6}
.zoom{position:fixed;inset:0;background:#000d;display:grid;place-items:center;cursor:zoom-out}
.zoom img{width:auto;max-width:96vw;max-height:96vh;cursor:zoom-out}
@media(max-width:640px){.row{flex-wrap:wrap}.desktop,.half{flex-basis:100%}.phone{width:60%}}
</style></head><body><main><h1>${esc(title)}</h1><p>${esc(note)}</p>
${body}
</main><script>
document.querySelectorAll("figure img").forEach((img) => {
  img.onclick = () => {
    const box = document.createElement("div");
    box.className = "zoom";
    box.append(img.cloneNode());
    box.onclick = () => box.remove();
    document.body.append(box);
  };
});
</script></body></html>
`,
);
console.log(path.resolve(folder, "index.html"));
