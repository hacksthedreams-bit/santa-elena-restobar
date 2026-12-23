// Genera public/privacidad.html, public/terminos.html y la identificación del pie de index.html
// a partir de negocio.json. Uso: npm run legal
// Son textos base preparados para Chile; antes de abrir al público debe revisarlos un abogado.
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const n = JSON.parse(readFileSync(join(root, 'negocio.json'), 'utf8'));

export const PENDING_FIELDS = ['razonSocial', 'rut', 'domicilioLegal', 'representanteLegal', 'correo'];

const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const value = (v) => (v ? esc(v) : '<span class="legal-pending">Pendiente de informar por el restaurante</span>');
const date = new Intl.DateTimeFormat('es-CL', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
  new Date(n.vigencia + 'T12:00:00Z'),
);
const incomplete = PENDING_FIELDS.some((k) => !n[k]) || n.preciosIncluyenIva !== true;
const phone = n.telefono.replace(/[^\d]/g, '');
const wa = `<a href="https://wa.me/${phone}" target="_blank" rel="noopener noreferrer">WhatsApp ${esc(n.telefono)}</a>`;
const mail = n.correo ? `<a href="mailto:${esc(n.correo)}">${esc(n.correo)}</a>` : value('');

const identity = `<dl>
<dt>Nombre de fantasía</dt><dd>${esc(n.nombreFantasia)}</dd>
<dt>Razón social</dt><dd>${value(n.razonSocial)}</dd>
<dt>RUT</dt><dd>${value(n.rut)}</dd>
<dt>Domicilio legal</dt><dd>${value(n.domicilioLegal)}</dd>
<dt>Representante legal</dt><dd>${value(n.representanteLegal)}</dd>
<dt>Local de atención</dt><dd>${esc(n.direccionLocal)}</dd>
<dt>Correo</dt><dd>${mail}</dd>
<dt>Teléfono</dt><dd>${wa}</dd>
</dl>`;

const page = (title, description, body) => `<!doctype html>
<html lang="es-CL"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,follow"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data:; style-src 'self'; script-src 'none'; object-src 'none'; base-uri 'self'; form-action 'none'"><title>${title} · Santa Elena Restobar</title><meta name="description" content="${description}"><link rel="stylesheet" href="style.css"><link rel="stylesheet" href="upgrade.css"><link rel="stylesheet" href="fx.css"></head>
<body><main class="legal-page">
<a class="button secondary" href="./">Volver a la carta</a>
<h1>${title}</h1>
<p class="legal-date">Versión ${esc(n.version)} · vigente desde el ${date}</p>
${incomplete ? '<p class="legal-pending">Documento en preparación: faltan datos que debe entregar el restaurante.</p>\n' : ''}${body}
<p class="legal-links"><a href="./">La carta</a><a href="privacidad.html">Política de privacidad</a><a href="terminos.html">Términos y condiciones</a><a href="https://www.sernac.cl/" target="_blank" rel="noopener noreferrer">SERNAC</a></p>
</main></body></html>
`;

const privacy = page(
  'Política de privacidad',
  'Qué datos trata la carta digital de Santa Elena Restobar y cómo ejercer tus derechos.',
  `<h2>1. Responsable de los datos</h2>
${identity}
<h2>2. Lo que este sitio no hace</h2>
<p>No pide crear una cuenta, no recibe pagos, no usa cookies propias, ni herramientas de analítica o publicidad, y no tiene un servidor que reciba lo que escribes en sus formularios.</p>
<h2>3. Datos que quedan en tu equipo</h2>
<p>Tus favoritos, el pedido que estás armando, tu último pedido enviado, el nombre y la forma de entrega que hayas escrito, el tamaño de texto y el tipo de vista se guardan en el almacenamiento local de tu navegador. No se envían al restaurante. Puedes borrarlos cuando quieras limpiando los datos del sitio en tu navegador.</p>
<h2>4. Reservas y pedidos por WhatsApp</h2>
<p>El nombre, la fecha, la hora, el número de personas y los comentarios que escribas se usan en tu propio dispositivo para redactar un mensaje. El restaurante solo los recibe si tú envías ese mensaje por WhatsApp. En ese caso recibe además tu número y el nombre de tu perfil.</p>
<p><strong>Finalidad:</strong> responder tu consulta y gestionar tu reserva o pedido. No se usan para publicidad sin tu autorización ni se venden.</p>
<p><strong>Base:</strong> tu consentimiento al enviar el mensaje y la gestión de lo que solicitas. No incluyas datos sensibles (por ejemplo, de salud) si no son necesarios.</p>
<p><strong>Conservación:</strong> ${n.plazoConservacionMensajes ? esc(n.plazoConservacionMensajes) : 'el tiempo necesario para atender la solicitud y cumplir obligaciones legales'}.</p>
<h2>5. Servicios de terceros</h2>
<p><strong>WhatsApp (Meta)</strong> transporta los mensajes que decidas enviar. <strong>GitHub Pages</strong> aloja el sitio y puede registrar datos técnicos de la conexión, como la dirección IP. <strong>Google Maps</strong> solo se carga si pulsas “Cargar mapa”; desde ese momento Google puede guardar cookies y recibir datos de tu conexión. Los enlaces a Instagram, Google Maps y otras páginas abren sitios con sus propias políticas. Algunos de estos proveedores procesan datos fuera de Chile.</p>
<h2>6. Tus derechos</h2>
<p>De acuerdo con la Ley N° 19.628, puedes pedir acceso a tus datos, su rectificación, su eliminación o su bloqueo, y retirar tu consentimiento. La Ley N° 21.719, cuya entrada en vigencia quedó fijada para el 15 de octubre de 2027 (Ley N° 21.855), amplía estos derechos, entre ellos la oposición y la portabilidad, y crea la Agencia de Protección de Datos Personales.</p>
<p>Para ejercerlos escribe a ${mail} o por ${wa}, indicando qué solicitas. Responderemos dentro de los plazos legales y sin costo.</p>
<h2>7. Menores de edad</h2>
<p>La información y los pedidos de bebidas alcohólicas están dirigidos solo a personas mayores de 18 años.</p>
<h2>8. Cambios</h2>
<p>Si esta política cambia, se publicará aquí con una nueva versión y fecha.</p>`,
);

const iva =
  n.preciosIncluyenIva === true
    ? 'e incluyen IVA'
    : '<span class="legal-pending">(pendiente de confirmar por el restaurante que incluyen IVA)</span>';

const terms = page(
  'Términos y condiciones',
  'Condiciones de uso de la carta digital, pedidos y reservas de Santa Elena Restobar.',
  `<h2>1. Quién ofrece los productos</h2>
${identity}
<h2>2. Qué es este sitio</h2>
<p>Es la carta digital del restaurante. Aquí puedes revisar productos y precios y preparar un mensaje de pedido o de reserva. <strong>En este sitio no se paga ni se confirma ninguna compra.</strong> El pedido o la reserva quedan confirmados solo cuando el equipo te responde por WhatsApp aceptándolos, o cuando se toma tu pedido en el local. Guarda esa conversación: es tu respaldo.</p>
<h2>3. Precios</h2>
<p>Los precios están en pesos chilenos ${iva}. El “total referencial” es la suma de los precios publicados. Las opciones con recargo se indican en la ficha de cada producto. Cualquier costo adicional se te informa antes de que confirmes. La propina es voluntaria.</p>
<h2>4. Disponibilidad y fotografías</h2>
<p>La disponibilidad puede cambiar durante el día. Las fotografías son referenciales y la presentación puede variar; las ilustrativas y las generadas o editadas con inteligencia artificial están rotuladas. Si tienes alergias o restricciones alimentarias, consulta los ingredientes con el equipo antes de pedir.</p>
<h2>5. Pago, entrega y tiempos</h2>
<p>${n.mediosDePago ? 'Medios de pago: ' + esc(n.mediosDePago) + '. ' : 'Los medios de pago se informan al confirmar. '}La forma de retiro o atención y el tiempo estimado se acuerdan por WhatsApp antes de confirmar el pedido.</p>
<h2>6. Reservas</h2>
<p>Enviar la solicitud no garantiza la mesa: la reserva vale cuando el equipo la confirma. Si no vas a asistir, avísanos.</p>
<h2>7. Cambios, cancelaciones y retracto</h2>
<p>Puedes cancelar o modificar tu pedido sin costo antes de que el equipo comience a prepararlo. Por tratarse de alimentos y bebidas preparados para consumo inmediato y de reservas para una fecha determinada, no se ofrece derecho a retracto (artículo 3 bis letra b de la Ley N° 19.496).</p>
<p>Esto no limita tus derechos legales: si un producto no corresponde a lo pedido o no está en buen estado, puedes exigir su reposición o la devolución de lo pagado.</p>
<h2>8. Bebidas alcohólicas</h2>
<p>Está prohibido vender o suministrar alcohol a menores de 18 años (Ley N° 19.925). El equipo puede pedirte la cédula de identidad y negar la venta si no la presentas. El consumo nocivo de alcohol daña tu salud. Si bebes, no conduzcas.</p>
<h2>9. Consultas y reclamos</h2>
<p>Escribe a ${mail} o por ${wa}. También puedes recurrir al <a href="https://www.sernac.cl/" target="_blank" rel="noopener noreferrer">SERNAC</a> o al Juzgado de Policía Local competente.</p>
<h2>10. Ley aplicable</h2>
<p>Estas condiciones se rigen por las leyes de Chile, en especial la Ley N° 19.496 sobre Protección de los Derechos de los Consumidores.</p>`,
);

writeFileSync(join(root, 'public/privacidad.html'), privacy);
writeFileSync(join(root, 'public/terminos.html'), terms);

const id = n.razonSocial && n.rut ? `${esc(n.razonSocial)} · RUT ${esc(n.rut)} · ` : '';
const indexPath = join(root, 'public/index.html');
const index = readFileSync(indexPath, 'utf8');
const marker = /<!--legal-id-->[\s\S]*?<!--\/legal-id-->/;
if (!marker.test(index)) throw new Error('index.html no tiene la marca <!--legal-id-->.');
writeFileSync(
  indexPath,
  index.replace(marker, () => `<!--legal-id--><p class="legal-id">${id}${esc(n.direccionLocal)} · ${esc(n.telefono)}${n.correo ? ' · ' + esc(n.correo) : ''}</p><!--/legal-id-->`),
);
const missing = [...PENDING_FIELDS.filter((k) => !n[k]), ...(n.preciosIncluyenIva === true ? [] : ['preciosIncluyenIva'])];
console.log(`Páginas legales generadas.${missing.length ? ' Faltan en negocio.json: ' + missing.join(', ') + '.' : ''}`);
