// Revisión estática de calidad, accesibilidad y consistencia de la carta digital.
// Sin dependencias: lee public/ (o la carpeta que se pase con --dir) y reporta errores y avisos.
// Uso: node scripts/quality-check.mjs [--dir public] [--strict]
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const dirArg = args.includes('--dir') ? args[args.indexOf('--dir') + 1] : 'public';
const dir = resolve(root, dirArg);
const strict = args.includes('--strict');
const errors = [];
const warns = [];
const err = (m) => errors.push(m);
const warn = (m) => warns.push(m);
const read = (f) => readFileSync(join(dir, f), 'utf8');

const html = read('index.html');
const css = readdirSync(dir)
  .filter((f) => f.endsWith('.css') && f !== 'admin.css')
  .map((f) => read(f))
  .join('\n');
const js = read('app.js');

// ── Documento ─────────────────────────────────────────────────────────────
if (!/<html[^>]*\blang="es(-[A-Z]{2})?"/.test(html)) err('Falta lang="es-…" en <html>.');
if (!/<meta name="viewport"/.test(html)) err('Falta meta viewport.');
const title = html.match(/<title>([^<]*)<\/title>/)?.[1] || '';
if (!title) err('Falta <title>.');
else if (title.length > 70) warn(`El título mide ${title.length} caracteres (recomendado ≤ 70).`);
const desc = html.match(/<meta name="description" content="([^"]*)"/)?.[1] || '';
if (!desc) err('Falta meta description.');
else if (desc.length > 170) warn(`La meta description mide ${desc.length} caracteres (recomendado ≤ 160).`);
if ((html.match(/<h1[\s>]/g) || []).length !== 1) err('Debe haber exactamente un <h1>.');
if (!/<main[\s>]/.test(html)) err('Falta el landmark <main>.');
if (!/class="skip"/.test(html)) err('Falta el enlace "saltar al contenido".');

// ── Seguridad por CSP: sin estilos ni scripts en línea ───────────────────
if (/\sstyle="/.test(html)) err('Hay atributos style="" en el HTML (la CSP los bloquea).');
if (/<style[\s>]/.test(html)) err('Hay un bloque <style> en el HTML (la CSP lo bloquea).');
if (/\son[a-z]+="/i.test(html)) err('Hay manejadores en línea (onclick=…) en el HTML.');
for (const m of html.matchAll(/<script\b([^>]*)>/g))
  if (!/\bsrc=/.test(m[1]) && !/application\/ld\+json/.test(m[1])) err('Hay un <script> en línea.');

// ── Identificadores y referencias ────────────────────────────────────────
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]);
const dup = ids.filter((x, i) => ids.indexOf(x) !== i);
if (dup.length) err(`Ids duplicados: ${[...new Set(dup)].join(', ')}`);
// Ids que se generan con JavaScript y no están en el HTML estático.
const dynamic = new Set(['detail-name', 'detail-desc']);
const dynamicPrefix = /^group-/;
for (const m of html.matchAll(/\b(aria-labelledby|aria-describedby|aria-controls)="([^"]+)"/g))
  for (const id of m[2].split(/\s+/))
    if (!ids.includes(id) && !dynamic.has(id) && !dynamicPrefix.test(id) && !js.includes(id))
      err(`${m[1]} apunta a #${id}, que no existe.`);
for (const m of html.matchAll(/<label[^>]*\bfor="([^"]+)"/g))
  if (!ids.includes(m[1])) err(`<label for="${m[1]}"> no tiene un campo con ese id.`);
for (const m of html.matchAll(/\bhref="#([^"]+)"/g))
  if (!ids.includes(m[1])) err(`El enlace interno #${m[1]} no tiene destino.`);

// ── Campos de formulario con nombre accesible ────────────────────────────
for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) {
  const a = m[2];
  if (/type="(hidden|submit|button)"/.test(a)) continue;
  const id = a.match(/\bid="([^"]+)"/)?.[1];
  const named =
    /aria-label(ledby)?=/.test(a) || (id && new RegExp(`<label[^>]*\\bfor="${id}"`).test(html));
  if (!named) err(`Campo <${m[1]}${id ? ' #' + id : ''}> sin etiqueta accesible.`);
}

// ── Imágenes ──────────────────────────────────────────────────────────────
for (const m of html.matchAll(/<img\b([^>]*)>/g)) {
  const a = m[1];
  const src = a.match(/\bsrc="([^"]*)"/)?.[1] || '';
  if (!/\balt=/.test(a)) err(`Imagen sin atributo alt: ${src}`);
  if (!/\bwidth=/.test(a) || !/\bheight=/.test(a)) warn(`Imagen sin width/height (provoca saltos de diseño): ${src}`);
}
if (!/<img[^>]*fetchpriority="high"/.test(html)) warn('Ninguna imagen del hero usa fetchpriority="high".');

// ── Enlaces externos ──────────────────────────────────────────────────────
for (const m of html.matchAll(/<a\b([^>]*)>/g)) {
  const a = m[1];
  if (/target="_blank"/.test(a) && !/rel="[^"]*noopener/.test(a))
    err(`Enlace con target=_blank sin rel="noopener": ${a.match(/href="([^"]*)"/)?.[1]}`);
  if (/href="https?:\/\/(wa\.link|linktr\.ee)/.test(a)) err('Quedan enlaces a wa.link/linktr.ee.');
}

// ── Recursos referenciados existen ───────────────────────────────────────
const refs = new Set();
for (const m of html.matchAll(/\b(?:src|href)="((?!https?:|#|mailto:|tel:|\?|\/)[^"?#]+)/g)) refs.add(m[1]);
for (const m of css.matchAll(/url\(\s*['"]?((?!data:|https?:)[^'")?#]+)/g)) refs.add(m[1]);
for (const r of refs) if (!existsSync(join(dir, r))) err(`No existe el recurso referenciado: ${r}`);
for (const css of ['style.css', 'upgrade.css', 'polish.css', 'cart.css', 'fx.css'])
  if (!new RegExp(`href="${css.replace('.', '\\.')}(\\?[^"]*)?"`).test(html)) err(`index.html no enlaza ${css}.`);

// ── Hojas de estilo: foco visible y movimiento reducido ──────────────────
if (!/prefers-reduced-motion/.test(css)) err('Ninguna hoja respeta prefers-reduced-motion.');
if (!/:focus-visible/.test(css)) err('No hay estilos :focus-visible.');
// outline:none solo es aceptable si otro estilo (p. ej. :focus-within del contenedor) marca el foco.
if (/outline\s*:\s*(none|0)\b/.test(css) && !/:focus-within/.test(css))
  warn('Hay reglas con outline:none y ningún :focus-within que marque el foco.');

// ── Carta (menu.json) ─────────────────────────────────────────────────────
const menu = JSON.parse(read('menu.json'));
const products = menu.products || [];
const seen = new Set();
let noPrice = 0;
const noImage = [];
for (const p of products) {
  if (seen.has(p.id)) err(`Producto con id repetido: ${p.id}`);
  seen.add(p.id);
  if (!p.name?.trim()) err(`Producto ${p.id} sin nombre.`);
  if (!Number.isInteger(p.price) || p.price < 0) err(`Producto ${p.id} (${p.name}) con precio inválido: ${p.price}`);
  if (p.price === 0) noPrice++;
  if (!p.displayDescription?.trim()) err(`Producto ${p.id} (${p.name}) sin descripción.`);
  if (!p.image) err(`Producto ${p.id} (${p.name}) sin imagen.`);
  else if (!existsSync(join(dir, p.image))) noImage.push(`${p.id}:${p.image}`);
  if (!p.imageKind) err(`Producto ${p.id} (${p.name}) sin imageKind (rótulo de la imagen).`);
}
if (noImage.length) err(`Imágenes de productos que no existen (${noImage.length}): ${noImage.slice(0, 5).join(', ')}…`);
if (noPrice) warn(`${noPrice} producto(s) sin precio publicado (se muestran como "Precio por confirmar").`);
const texts = new Map();
for (const p of products.filter((x) => x.descriptionKind === 'name')) {
  const k = p.displayDescription.trim().toLowerCase();
  texts.set(k, (texts.get(k) || 0) + 1);
}
const repeated = [...texts.values()].filter((n) => n > 1).length;
if (repeated) warn(`${repeated} descripción(es) redactadas se repiten entre productos.`);

// ── Resultado ─────────────────────────────────────────────────────────────
const label = dirArg.replace(/\\/g, '/');
for (const w of warns) console.log(`  aviso   ${w}`);
for (const e of errors) console.log(`  ERROR   ${e}`);
console.log(
  `Calidad (${label}): ${products.length} productos · ${ids.length} ids · ${refs.size} recursos · ${errors.length} error(es) · ${warns.length} aviso(s)`,
);
process.exit(errors.length || (strict && warns.length) ? 1 : 0);
