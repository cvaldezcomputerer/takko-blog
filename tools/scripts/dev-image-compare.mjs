// Dev-only before/after page for trial image edits (e.g. two agents covering
// kids' faces and names). Each subfolder of tools/image-edit-trial/ is one
// "version" holding edited copies under the original filenames, plus an
// optional NOTES.md. The page lines every photo of a post up against each
// version: GET /__dev/image-compare?slug=<post-slug>
//
// Served from the Node dev process by dev-editor-integration.mjs, not as an
// Astro page: page SSR runs in workerd, which cannot list folders.

import fs from "node:fs";
import path from "node:path";

export const COMPARE_ENDPOINT = "/__dev/image-compare";
const FILE_ENDPOINT = "/__dev/image-compare/file";
const TRIAL_DIR = () => path.resolve(process.cwd(), "tools/image-edit-trial");
const IMAGE_DIR = () => path.resolve(process.cwd(), "src/assets/images/blog");
const IMAGE_EXT = /\.(jpe?g|png|webp|avif|gif)$/i;
const MIME = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", avif: "image/avif", gif: "image/gif" };

/** @param {string} s */
const esc = (s) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** @param {string} dir */
const listImages = (dir) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => IMAGE_EXT.test(f)).sort() : []);

/** Versions are the trial subfolders, minus scratch ones like _work. */
function listVersions() {
  const dir = TRIAL_DIR();
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith("_") && !d.name.startsWith("."))
    .map((d) => d.name)
    .sort();
}

/** @param {string} root @param {string} file */
function fileUrl(root, file) {
  const abs = path.join(root, file);
  const v = Math.round(fs.statSync(abs).mtimeMs);
  return `${FILE_ENDPOINT}?p=${encodeURIComponent(path.relative(process.cwd(), abs))}&v=${v}`;
}

/** Pull the design tokens (:root and .dark blocks) out of global.css. */
function tokenCss() {
  const css = fs.readFileSync(path.resolve(process.cwd(), "src/styles/global.css"), "utf-8");
  const block = (/** @type {string} */ sel) => {
    const start = css.search(new RegExp(`^${sel.replace(".", "\\.")}\\s*\\{`, "m"));
    if (start < 0) return "";
    return css.slice(start, css.indexOf("\n}", start) + 2);
  };
  return `${block(":root")}\n${block(".dark")}`;
}

/** @param {string} slug */
function renderPage(slug) {
  const beforeDir = path.join(IMAGE_DIR(), slug);
  const befores = listImages(beforeDir);
  const versions = listVersions().map((name) => {
    const dir = path.join(TRIAL_DIR(), name);
    const notesPath = path.join(dir, "NOTES.md");
    const notes = fs.existsSync(notesPath) ? fs.readFileSync(notesPath, "utf-8") : "";
    return { name, dir, files: new Set(listImages(dir)), notes };
  });

  /** Lines of a version's NOTES.md that mention this file. @param {string} notes @param {string} file */
  const notesFor = (notes, file) => {
    const stem = file.replace(/\.[^.]+$/, "");
    return notes.split("\n").filter((l) => l.includes(stem)).map((l) => l.replace(/^[\s*-]+/, "").trim());
  };

  const cards = befores
    .map((file) => {
      const before = fileUrl(beforeDir, file);
      const edited = versions.some((v) => v.files.has(file));
      const cols = versions
        .map((v) => {
          const lines = notesFor(v.notes, file);
          const note = lines.length ? `<ul class="notes">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "";
          if (!v.files.has(file)) {
            return `<div class="col"><h3>${esc(v.name)} <span class="tag">unchanged</span></h3>
              <div class="frame unchanged"><img src="${before}" alt="" loading="lazy"></div>${note}</div>`;
          }
          const after = fileUrl(v.dir, file);
          return `<div class="col"><h3>${esc(v.name)} <span class="tag on">edited</span></h3>
            <a class="frame" href="${after}" target="_blank" data-before="${before}" data-after="${after}">
              <img src="${after}" alt="${esc(v.name)} edit of ${esc(file)}" loading="lazy"></a>${note}</div>`;
        })
        .join("");
      return `<section class="card${edited ? " is-edited" : ""}" id="${esc(file)}">
        <h2>${esc(file)}</h2>
        <div class="row" style="--cols:${versions.length + 1}">
          <div class="col"><h3>before</h3><a class="frame" href="${before}" target="_blank"><img src="${before}" alt="original ${esc(file)}" loading="lazy"></a></div>
          ${cols}
        </div></section>`;
    })
    .join("\n");

  const editedCount = befores.filter((f) => versions.some((v) => v.files.has(f))).length;
  const summary = versions
    .map((v) => `<details><summary>${esc(v.name)} notes · ${v.files.size} edited</summary><pre>${esc(v.notes || "(no NOTES.md yet)")}</pre></details>`)
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Image compare · ${esc(slug)}</title>
<script>try{if(localStorage.getItem("theme")==="dark")document.documentElement.classList.add("dark")}catch{}</script>
<style>
${tokenCss()}
body { margin: 0; background: var(--background); color: var(--text); font: 16px/1.5 system-ui, sans-serif; }
header { position: sticky; top: 0; z-index: 2; background: var(--secondary); border-bottom: 1px solid var(--border); padding: var(--space-3) var(--space-4); display: flex; flex-wrap: wrap; gap: var(--space-3); align-items: center; }
header h1 { font-size: 1.1rem; margin: 0; }
header .meta { color: var(--text-muted); font-size: 0.9rem; }
header label { margin-left: auto; font-size: 0.9rem; display: flex; gap: var(--space-2); align-items: center; }
main { max-width: 1500px; margin: 0 auto; padding: var(--space-4); }
.summary { display: grid; gap: var(--space-2); margin-bottom: var(--space-5); }
details { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius); padding: var(--space-2) var(--space-3); }
summary { cursor: pointer; font-weight: 600; text-transform: capitalize; }
pre { white-space: pre-wrap; font-size: 0.85rem; margin: var(--space-2) 0 0; }
.card { background: var(--surface); border: 1px solid var(--border); border-radius: var(--radius-md); padding: var(--space-3); margin-bottom: var(--space-5); }
.card h2 { font-size: 1rem; margin: 0 0 var(--space-2); }
.row { display: grid; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); gap: var(--space-3); }
.col h3 { font-size: 0.85rem; margin: 0 0 var(--space-1); text-transform: capitalize; display: flex; gap: var(--space-2); align-items: center; }
.tag { font-size: 0.7rem; font-weight: 500; text-transform: none; padding: 0 var(--space-2); border-radius: var(--radius-pill); background: var(--border); color: var(--text-muted); }
.tag.on { background: var(--success-bg); color: var(--success-strong); }
.frame { display: block; border-radius: var(--radius); overflow: hidden; background: rgba(var(--gray), 0.15); }
.frame img { display: block; width: 100%; height: auto; }
.frame.unchanged img { opacity: 0.35; }
.frame[data-before] { cursor: zoom-in; }
.notes { margin: var(--space-1) 0 0; padding-left: var(--space-4); font-size: 0.8rem; color: var(--text-muted); }
.hint { color: var(--text-muted); font-size: 0.85rem; margin: 0 0 var(--space-4); }
body.edited-only .card:not(.is-edited) { display: none; }
@media (max-width: 800px) { .row { grid-template-columns: 1fr; } header label { margin-left: 0; } }
</style></head>
<body class="edited-only">
<header>
  <h1>Image compare · ${esc(slug)}</h1>
  <span class="meta">${befores.length} photos · ${editedCount} edited by at least one version · versions: ${versions.map((v) => esc(v.name)).join(", ") || "none yet"}</span>
  <label><input type="checkbox" id="all"> show unchanged photos</label>
</header>
<main>
  <p class="hint">Press and hold an edited image to flash the original. Click to open full size.</p>
  <div class="summary">${summary}</div>
  ${cards || `<p>No images found in src/assets/images/blog/${esc(slug)}/</p>`}
</main>
<script>
document.getElementById("all").addEventListener("change", (e) => document.body.classList.toggle("edited-only", !e.target.checked));
for (const a of document.querySelectorAll(".frame[data-before]")) {
  const img = a.querySelector("img");
  let held = false, timer;
  const show = () => { held = true; img.src = a.dataset.before; };
  const hide = () => { clearTimeout(timer); if (held) img.src = a.dataset.after; };
  a.addEventListener("pointerdown", () => { held = false; timer = setTimeout(show, 150); });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) a.addEventListener(ev, hide);
  a.addEventListener("click", (e) => { if (held) { e.preventDefault(); held = false; } });
  a.addEventListener("contextmenu", (e) => e.preventDefault());
}
</script>
</body></html>`;
}

/**
 * Connect handler. Returns true when it answered the request.
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 */
export function handleImageCompare(req, res) {
  if (req.method !== "GET") return false;
  const [url, query = ""] = (req.url || "").split("?");
  const params = new URLSearchParams(query);

  if (url === FILE_ENDPOINT) {
    // Only files inside the trial folder or the blog image folder.
    const abs = path.resolve(process.cwd(), params.get("p") ?? "");
    const allowed = [TRIAL_DIR(), IMAGE_DIR()].some((root) => abs.startsWith(root + path.sep));
    if (!allowed || !IMAGE_EXT.test(abs) || !fs.existsSync(abs)) {
      res.statusCode = 404;
      res.end("Not found");
      return true;
    }
    const ext = /** @type {keyof typeof MIME} */ (path.extname(abs).slice(1).toLowerCase());
    res.setHeader("Content-Type", MIME[ext] ?? "application/octet-stream");
    res.setHeader("Cache-Control", "no-cache");
    fs.createReadStream(abs).pipe(res);
    return true;
  }

  if (url === COMPARE_ENDPOINT || url === COMPARE_ENDPOINT + "/") {
    const slug = params.get("slug") ?? "";
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    if (!/^[A-Za-z0-9_-]+$/.test(slug)) {
      res.statusCode = 400;
      res.end(`Add ?slug=<post-slug>, e.g. ${COMPARE_ENDPOINT}?slug=first-second-grader-creations`);
      return true;
    }
    res.end(renderPage(slug));
    return true;
  }
  return false;
}
