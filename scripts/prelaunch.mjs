// Puerta previa al lanzamiento público: separa lo que ya está listo de lo que aún depende del restaurante.
// No publica nada. Uso: npm run prelaunch
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (f) => readFileSync(join(root, f), 'utf8');
const rows = []; // [estado, texto]
const ok = (t) => rows.push(['LISTO', t]);
const bloquea = (t) => rows.push(['FALTA', t]);
const revisar = (t) => rows.push(['REVISAR', t]);

// 1. Calidad técnica
const q = spawnSync(process.execPath, [join(root, 'scripts/quality-check.mjs')], { encoding: 'utf8' });
if (q.status === 0) ok('Revisión de calidad sin errores (npm run quality).');
else bloquea('La revisión de calidad tiene errores: ejecuta npm run quality.');

// 2. Contenido que debe confirmar el restaurante
const html = read('public/index.html');
if (/Horario por confirmar/.test(html)) bloquea('Horarios de atención: la página dice "Horario por confirmar". El restaurante debe entregarlos.');
else ok('Horarios de atención publicados.');
const menu = JSON.parse(read('public/menu.json'));
const sinPrecio = menu.products.filter((p) => !(p.price > 0));
if (sinPrecio.length) revisar(`Productos sin precio: ${sinPrecio.map((p) => p.name).join(', ')}. Confirmar precio o retirarlos.`);
else ok('Todos los productos tienen precio.');
revisar('Textos nuevos (hero, "Quiénes somos", descripciones redactadas): el restaurante debe aprobarlos.');
revisar('Instagram @santaelena_restobar: confirmar que es la cuenta oficial (no se pudo verificar sin iniciar sesión).');
revisar('WhatsApp +56 9 6711 9121: confirmar que es el número que atiende pedidos y reservas.');
revisar('Fotos: las marcadas como ilustrativas/de referencia deberían reemplazarse por fotos reales del local cuando existan.');

// 3. Cumplimiento legal (Chile)
const negocio = JSON.parse(read('negocio.json'));
const faltan = ['razonSocial', 'rut', 'domicilioLegal', 'representanteLegal', 'correo'].filter((k) => !negocio[k]);
if (faltan.length) bloquea(`Identificación legal incompleta en negocio.json: ${faltan.join(', ')} (luego: npm run legal).`);
else ok('Identificación legal completa.');
if (negocio.preciosIncluyenIva === true) ok('El restaurante confirmó que los precios incluyen IVA.');
else bloquea('Falta confirmar que los precios publicados incluyen IVA (Ley 19.496, art. 30): negocio.json → preciosIncluyenIva.');
if (['privacidad.html', 'terminos.html'].every((f) => existsSync(join(root, 'public', f)))) ok('Política de privacidad y términos generados.');
else bloquea('Faltan las páginas legales (npm run legal).');
revisar('Un abogado debe revisar privacidad, términos (incluida la exclusión de retracto) y las advertencias de alcohol (tamaño y logo MINSAL en piezas publicitarias).');
revisar('El local debe tener patente de alcoholes vigente, el aviso de alcohol en el local y una carta física además del QR.');
revisar('Fotos de marcas ("Imagen de marca") y fotos generadas con IA: confirmar que se pueden usar comercialmente.');

// 4. Piezas técnicas del lanzamiento público
const og = join(root, 'public/assets/og-image.jpg');
if (existsSync(og) && statSync(og).size > 10_000) ok('Imagen para compartir en redes (og-image.jpg) presente.');
else bloquea('Falta public/assets/og-image.jpg (npm run thumbs).');
const bp = read('scripts/build-pages.mjs');
if (/--public/.test(bp) && /sitemap\.xml/.test(bp) && /application\/ld\+json/.test(bp)) ok('El build público genera sin noindex, robots.txt, sitemap.xml y datos estructurados (JSON-LD).');
else bloquea('El build público no incluye robots/sitemap/JSON-LD.');
if (/noindex/.test(html)) ok('Hoy el sitio sigue con noindex (correcto hasta la aprobación).');
else revisar('El HTML fuente ya no tiene noindex: verifica que esto sea intencional.');

const w = Math.max(...rows.map((r) => r[0].length));
for (const [s, t] of rows) console.log(`${s.padEnd(w)}  ${t}`);
const falta = rows.filter((r) => r[0] === 'FALTA').length;
console.log(
  falta
    ? `\nAún no se puede abrir al público: ${falta} punto(s) por resolver.`
    : '\nSin bloqueos técnicos. Revisa los puntos "REVISAR" con el restaurante y luego: npm run build:pages:publico',
);
process.exit(0);
