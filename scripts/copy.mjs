// Aplica a public/menu.json la redacción de scripts/textos.json y las marcas de la carta.
// - Solo cambia la presentación: displayDescription, displayName (ortografía), aiGenerated e imagen de
//   botellas. Nombres, precios, ids y la descripción original quedan intactos.
// - Regla de oro: no se inventan recetas, ingredientes, porciones ni cifras.
// - Idempotente. Uso: node scripts/copy.mjs   (npm run polish:menu)
import fs from 'node:fs/promises';

const menu = JSON.parse(await fs.readFile('public/menu.json', 'utf8'));
const { productos, ia } = JSON.parse(await fs.readFile('scripts/textos.json', 'utf8'));
const generated = new Set(ia);

// Botellas compuestas con scripts/stage-bottles.py a partir de la imagen que ya usaba cada producto.
const staged = {
  317: 'stage-crystal', 342: 'stage-crystal', 440: 'stage-purple',
  335: 'stage-brut', 336: 'stage-brut', 320: 'stage-gold', 290: 'stage-mistral-manzana',
};

let changed = 0;
const missing = [];
for (const p of menu.products) {
  const entry = productos[p.id];
  if (!entry) missing.push(`${p.id} ${p.name}`);
  else {
    const [text, name] = entry;
    if (p.displayDescription !== text || (p.displayName || '') !== (name || '')) changed++;
    p.displayDescription = text;
    if (name && name !== p.name) p.displayName = name;
    else delete p.displayName;
  }
  if (generated.has(p.id)) p.aiGenerated = true;
  else delete p.aiGenerated;
  if (staged[p.id]) {
    p.image = `assets/${staged[p.id]}.webp`;
    delete p.brandBottle;
  }
}

await fs.writeFile('public/menu.json', JSON.stringify(menu));
console.log(`Productos actualizados: ${changed}. Con imagen generada por IA: ${menu.products.filter((p) => p.aiGenerated).length}.`);
if (missing.length) {
  console.error('Sin texto en scripts/textos.json:', missing.join(' · '));
  process.exitCode = 1;
}
