'use strict';
const GROUPS = [
  { id: 'compartir', name: 'Para compartir', cats: [57, 33, 29], photo: '426.webp' },
  { id: 'sandwiches', name: 'Sándwiches', cats: [26, 27, 28, 60], photo: '195.webp' },
  { id: 'platos', name: 'Platos', cats: [32], photo: 'ref-215.webp' },
  { id: 'postres', name: 'Postres', cats: [4], photo: 'ref-150.webp' },
  { id: 'cocteles', name: 'Cócteles', cats: [40, 36, 37, 38, 39, 41, 61, 42], photo: '235.webp' },
  { id: 'cervezas', name: 'Cervezas', cats: [51], photo: '413.webp' },
  { id: 'vinos', name: 'Vinos', cats: [44, 45], photo: '313.webp' },
  { id: 'destilados', name: 'Destilados', cats: [34, 46, 55], photo: '267.webp' },
  { id: 'sin-alcohol', name: 'Sin alcohol', cats: [58, 54], photo: '429.webp' },
];
const icon = (name) => `<svg class="ic" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const $ = (s) => document.querySelector(s),
  money = (n) =>
    new Intl.NumberFormat('es-CL', {
      style: 'currency',
      currency: 'CLP',
      maximumFractionDigits: 0,
    }).format(n),
  norm = (s) =>
    String(s || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      // La carta de origen mezcla ambas grafías: se buscan como la misma palabra.
      .replace(/souvignon/g, 'sauvignon')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim(),
  esc = (s) =>
    String(s ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
let menu,
  products = [],
  categories = new Map(),
  productMap = new Map(),
  serverState = { stock: [], featured: [472, 426, 362, 205], hours: null, images: {} },
  state = { category: 'all', sub: 'all', q: '', sort: 'rec', price: 'all' },
  saved = new Set(),
  compact = false,
  lastTrigger = null,
  detailPushed = false,
  detailId = null,
  toastTimer;
const WA_NUMBER = '56967119121';
// Categorías con alcohol (Ley 19.925): llevan advertencia y el pedido exige declarar mayoría de edad.
const ALCOHOL_CATS = new Set([34, 36, 37, 38, 39, 40, 41, 42, 44, 45, 46, 51, 55, 61]);
const isAlcohol = (p) => ALCOHOL_CATS.has(p.productCategoryId) && !/0°|sin alcohol/i.test(p.name);
// Frases del reglamento de advertencias de bebidas alcohólicas.
const WARNINGS = {
  cocteles: 'El consumo nocivo de alcohol daña tu salud.',
  cervezas: 'Todo consumo de alcohol limita la capacidad de conducir.',
  vinos: 'Todo consumo de alcohol es dañino durante el embarazo.',
  destilados: 'El consumo de alcohol en menores de 18 años se encuentra prohibido.',
};
const alcoholWarning = (list, group) =>
  list.some(isAlcohol)
    ? `<div class="alcohol-warning" role="note"><strong>Advertencia</strong><span>${WARNINGS[group] || WARNINGS.cocteles}</span></div>`
    : '';
const waLink = (text) => `https://wa.me/${WA_NUMBER}?text=${encodeURIComponent(text)}`;
const dialog = $('#product-dialog'),
  catNames = {
    'Bebidas.': 'Bebidas',
    Botella: 'Botellas de destilados',
    Botellas: 'Vinos por botella',
    Copas: 'Vinos por copa',
    Cocteles: 'Cócteles',
  };
const catLabel = (id) => catNames[categories.get(id)?.name] || categories.get(id)?.name || '',
  groupFor = (p) => GROUPS.find((g) => g.cats.includes(p.productCategoryId));
function notify(s) {
  $('#toast').textContent = s;
  $('#toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($('#toast').hidden = true), 3000);
}
function available(p) {
  const o = serverState.stock.find(
    (s) => s.id === p.id && (!s.expiresAt || Date.parse(s.expiresAt) > Date.now()),
  );
  return o ? o.state === 'available' : p.isAvailable;
}
function photo(p) {
  return serverState.images?.[p.id] || p.image;
}
function imageKind(p) {
  return serverState.images?.[p.id] ? 'uploaded' : p.imageKind;
}
const labels = {
  illustrative: 'Imagen ilustrativa',
  category: 'Referencia de categoría',
  manufacturer: 'Imagen de marca',
  ambient: 'Ambientación digital',
  reference: 'Presentación referencial',
};
// Las fotos hechas o editadas con IA se declaran siempre, además de la marca que ya traen.
const imageLabel = (p) => (p.aiGenerated && imageKind(p) !== 'uploaded' ? 'Imagen generada con IA' : labels[imageKind(p)]);
// Las listas usan una copia liviana (assets/sm/); si no existe, se vuelve a la imagen completa.
// Solo en la versión estática: el Worker privado no incluye las miniaturas para no engordar el artefacto.
const thumb = (s) => (STATIC_MODE && /^assets\/[^/]+\.webp$/.test(s) ? s.replace('assets/', 'assets/sm/') : s);
document.addEventListener(
  'error',
  (e) => {
    const i = e.target;
    if (i instanceof HTMLImageElement && i.dataset.full && i.getAttribute('src') !== i.dataset.full) i.src = i.dataset.full;
  },
  true,
);
function media(p, detail = false) {
  const kind = imageKind(p),
    src = photo(p),
    shown = detail ? src : thumb(src),
    label = imageLabel(p);
  return `<div class="${detail ? 'detail-photo-wrapper' : 'product-media'}${p.brandBottle && kind === 'manufacturer' ? ' brand-bottle' : ''}">${detail ? '<button type="button" class="detail-zoom" data-zoom aria-label="Ver la foto en grande">' : ''}<img class="${detail ? 'detail-photo' : 'product-photo'}" src="${esc(shown)}"${shown !== src ? ` data-full="${esc(src)}"` : ''} alt="${esc(kind === 'category' ? 'Referencia visual de ' + groupFor(p).name : p.name)}" width="800" height="1000" ${detail ? '' : 'loading="lazy" decoding="async"'}>${detail ? `<span class="zoom-badge">${icon('zoom')}</span></button>` : ''}${label ? `<span class="image-label">${label}</span>` : ''}</div>`;
}
function productCard(p) {
  return `<article class="product${available(p) ? '' : ' unavailable'}" data-product="${p.id}">${media(p).replace('<div class="', `<div data-open="${p.id}" class="`)}<div class="product-body"><button class="heart-button" data-save="${p.id}" aria-pressed="${saved.has(p.id)}" aria-label="${saved.has(p.id) ? 'Quitar de' : 'Guardar en'} mis favoritos: ${esc(p.name)}">${icon('heart')}</button><div class="product-meta"><span>${esc(catLabel(p.productCategoryId))}</span>${available(p) ? '' : '<span class="sold-out">Sin stock</span>'}</div><h4 data-open="${p.id}">${esc(p.name)}</h4><p>${esc(p.displayDescription)}</p><div class="product-bottom"><span class="product-price${p.price > 0 ? '' : ' unconfirmed'}">${p.price > 0 ? money(p.price) : 'Precio por confirmar'}</span><div class="product-actions"><button class="detail-button" data-open="${p.id}" aria-label="Ver detalle de ${esc(p.name)}">Ver detalle ${icon('arrow')}</button>${addControl(p)}</div></div></div></article>`;
}
function matches(p) {
  return norm(state.q)
    .split(' ')
    .filter(Boolean)
    .every((t) => p.searchText.includes(t));
}
// Rangos de precio (CLP). Solo usan el precio publicado; los productos sin precio quedan fuera al filtrar.
const PRICE_RANGES = {
  bajo: { label: 'Hasta $4.990', test: (n) => n > 0 && n < 5000 },
  medio: { label: '$5.000 a $9.990', test: (n) => n >= 5000 && n < 10000 },
  alto: { label: '$10.000 o más', test: (n) => n >= 10000 },
};
const SORTS = {
  rec: 'Orden de la carta',
  asc: 'Precio: de menor a mayor',
  desc: 'Precio: de mayor a menor',
  az: 'Nombre: A a Z',
};
const priceOk = (p) => state.price === 'all' || !!PRICE_RANGES[state.price]?.test(p.price);
// Ordena una copia: sin precio siempre al final.
function sortList(list) {
  if (state.sort === 'rec') return list;
  const byName = (a, b) => a.name.localeCompare(b.name, 'es');
  return [...list].sort((a, b) => {
    if (state.sort === 'az') return byName(a, b);
    const pa = a.price > 0 ? a.price : null,
      pb = b.price > 0 ? b.price : null;
    if (pa === null || pb === null) return pa === pb ? byName(a, b) : pa === null ? 1 : -1;
    return (state.sort === 'asc' ? pa - pb : pb - pa) || byName(a, b);
  });
}
const filtersActive = () => state.price !== 'all' || state.sort !== 'rec';
function visible() {
  return products.filter(
    (p) =>
      (state.category === 'all' ||
        (state.category === 'favoritos' && serverState.featured.includes(p.id)) ||
        (state.category === 'guardados' && saved.has(p.id)) ||
        groupFor(p)?.id === state.category) &&
      (state.sub === 'all' || String(p.productCategoryId) === state.sub) &&
      priceOk(p) &&
      matches(p),
  );
}
function categoryTitle() {
  return state.category === 'all'
    ? 'Toda la carta'
    : state.category === 'favoritos'
      ? 'Favoritos de la casa'
      : state.category === 'guardados'
        ? 'Mis favoritos'
        : GROUPS.find((g) => g.id === state.category)?.name || 'Toda la carta';
}
function writeURL(push = false) {
  const u = new URL(location.href);
  for (const [k, v] of Object.entries({
    categoria: state.category === 'all' ? '' : state.category,
    tipo: state.sub === 'all' ? '' : state.sub,
    q: state.q,
    precio: state.price === 'all' ? '' : state.price,
    orden: state.sort === 'rec' ? '' : state.sort,
  })) {
    if (v) u.searchParams.set(k, v);
    else u.searchParams.delete(k);
  }
  history[push ? 'pushState' : 'replaceState']({}, '', u);
}
function readURL() {
  const u = new URL(location.href),
    c = u.searchParams.get('categoria');
  state.category = ['favoritos', 'guardados', ...GROUPS.map((g) => g.id)].includes(c) ? c : 'all';
  state.q = (u.searchParams.get('q') || '').slice(0, 200);
  const t = u.searchParams.get('tipo');
  state.sub = t && GROUPS.find((g) => g.id === state.category)?.cats.includes(+t) ? t : 'all';
  const pr = u.searchParams.get('precio'),
    so = u.searchParams.get('orden');
  state.price = Object.hasOwn(PRICE_RANGES, pr) ? pr : 'all';
  state.sort = Object.hasOwn(SORTS, so) ? so : 'rec';
  $('#search').value = state.q;
  syncFilters();
}
// Refleja el estado de precio y orden en los controles.
function syncFilters() {
  $('#sort').value = state.sort;
  document
    .querySelectorAll('[data-price]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.price === state.price)));
  $('#clear-filters').hidden = !filtersActive();
}
// La versión estática (GitHub Pages) no tiene servidor: stock, horarios y fotos del panel no están activos.
const STATIC_MODE = !!document.querySelector('meta[name="se-static"]');
const reduceMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function scrollResults() {
  const e = $('.results-bar');
  window.scrollTo({
    top: window.scrollY + e.getBoundingClientRect().top - $('.menu-tools').offsetHeight - 16,
    behavior: reduceMotion() ? 'instant' : 'smooth',
  });
}
function choose(c) {
  state.category = c;
  state.sub = 'all';
  writeURL(true);
  render();
  scrollResults();
}
function reset() {
  state = { category: 'all', sub: 'all', q: '', sort: 'rec', price: 'all' };
  $('#search').value = '';
  syncFilters();
  writeURL(true);
  render();
  scrollResults();
}
function categoryCount(g) {
  return g.id === 'all'
    ? products.length
    : g.id === 'favoritos'
      ? serverState.featured.length
      : g.id === 'guardados'
        ? saved.size
        : products.filter((p) => g.cats.includes(p.productCategoryId)).length;
}
function buildNav() {
  const all = [
    { id: 'all', name: 'Toda la carta', chip: 'Todo', photo: '472.webp' },
    { id: 'favoritos', name: 'Favoritos de la casa', chip: 'Favoritos', icon: 'star', photo: '426.webp' },
    ...GROUPS,
    { id: 'guardados', name: 'Mis favoritos', chip: 'Guardados', icon: 'heart', photo: 'ambient-food-425.webp' },
  ];
  $('#category-nav').innerHTML = all
    .map((g) => {
      const count = categoryCount(g);
      return `<button data-category="${g.id}" aria-pressed="${state.category === g.id}"><img class="category-thumb" src="${thumb(`assets/${g.photo}`)}" data-full="assets/${g.photo}" alt="" width="60" height="60" loading="lazy"><span class="category-caption">${g.name}<small>${count} ${g.id === 'guardados' ? 'guardados' : 'productos'}</small></span></button>`;
    })
    .join('');
  $('#category-chips').innerHTML = all
    .map(
      (g) =>
        `<button class="chip" data-category="${g.id}" aria-pressed="${state.category === g.id}" aria-label="${g.name}: ${categoryCount(g)} ${g.id === 'guardados' ? 'guardados' : 'productos'}">${icon(g.icon || g.id)}${g.chip || g.name}<small aria-hidden="true">${categoryCount(g)}</small></button>`,
    )
    .join('');
}
// Mantiene visible la categoría activa dentro de la barra fija horizontal.
let chipsPlaced = false;
function centerActiveChip(instant = false) {
  const bar = $('#category-chips'),
    chip = bar.querySelector('[aria-pressed="true"]');
  if (!chip || bar.scrollWidth <= bar.clientWidth) return;
  bar.scrollTo({
    left: chip.offsetLeft - (bar.clientWidth - chip.offsetWidth) / 2,
    // La primera colocación (carga de la página) es instantánea: un desplazamiento suave se cancela mientras carga.
    behavior: instant === true || !chipsPlaced || reduceMotion() ? 'auto' : 'smooth',
  });
  chipsPlaced = true;
}
function subNav() {
  const g = GROUPS.find((g) => g.id === state.category),
    b = $('#subcategories');
  const ids = g?.cats.filter((id) => products.some((p) => p.productCategoryId === id)) || [];
  b.hidden = ids.length < 2;
  b.innerHTML =
    ids.length > 1
      ? [
          `<button data-sub="all" aria-pressed="${state.sub === 'all'}">Ver todos</button>`,
          ...ids.map(
            (id) =>
              `<button data-sub="${id}" aria-pressed="${state.sub === String(id)}">${esc(catLabel(id))}</button>`,
          ),
        ].join('')
      : '';
}
function renderFeatured() {
  const picks = serverState.featured.map((id) => productMap.get(id)).filter(Boolean);
  $('#featured-products').innerHTML = alcoholWarning(picks) + picks
    // Bajo el h2 de la sección, el nombre de cada ficha es un h3 (sin saltar niveles).
    .map((p) => productCard(p).replace('<h4 ', '<h4 aria-level="3" '))
    .join('');
  $('#favoritos').hidden = !serverState.featured.length;
}
function render() {
  if (!menu) return;
  const list = sortList(visible());
  document
    .querySelectorAll('[data-category]')
    .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.category === state.category)));
  centerActiveChip();
  syncFilters();
  $('#suggest').hidden = !!state.q;
  $('#clear-search').hidden = !state.q;
  const filtered = state.q || state.price !== 'all';
  $('#result-count').textContent =
    `${list.length} ${list.length === 1 ? 'producto' : 'productos'}${filtered ? (list.length === 1 ? ' encontrado' : ' encontrados') : ''}`;
  $('#selected-label').textContent = categoryTitle();
  subNav();
  const box = $('#menu-content');
  box.setAttribute('aria-busy', 'false');
  if (!list.length) {
    box.innerHTML = `<div class="empty"><h3>${state.category === 'guardados' && !saved.size ? 'TUS FAVORITOS, A UN TOQUE.' : 'NO ENCONTRAMOS COINCIDENCIAS'}</h3><p>${state.category === 'guardados' && !saved.size ? 'Toca el corazón de cualquier producto para guardarlo en este dispositivo.' : state.price !== 'all' ? 'Prueba con otro rango de precio, otra palabra o vuelve a toda la carta.' : 'Prueba con otra palabra o vuelve a toda la carta.'}</p><button class="button primary" data-reset>Explorar toda la carta</button></div>`;
    return;
  }
  if (['favoritos', 'guardados'].includes(state.category)) {
    box.innerHTML = `<section class="product-group"><div class="group-heading"><h3>${categoryTitle()}<small>${list.length}</small></h3></div>${alcoholWarning(list)}<div class="product-grid">${list.map(productCard).join('')}</div></section>`;
    return;
  }
  box.innerHTML = GROUPS.map((g) => {
    const ps = list.filter((p) => g.cats.includes(p.productCategoryId));
    return ps.length
      ? `<section class="product-group" aria-labelledby="group-${g.id}"><div class="group-heading"><h3 id="group-${g.id}">${icon(g.id)}${g.name}<small>${ps.length}</small></h3></div>${alcoholWarning(ps, g.id)}<div class="product-grid">${ps.map(productCard).join('')}</div></section>`
      : '';
  }).join('');
}
function optionRule(g) {
  if (g.minQuantity > 0 && g.maxQuantity > 0)
    return `Elige entre ${g.minQuantity} y ${g.maxQuantity}`;
  if (g.minQuantity > 0) return `Elige al menos ${g.minQuantity}`;
  return g.maxQuantity > 0 ? `Puedes elegir hasta ${g.maxQuantity}` : '';
}
function optionItem({ op, price }) {
  const out = available(op) ? '' : '<em class="tag-out">Sin stock</em>';
  return price > 0
    ? `<li><span>${esc(op.name)}${out}</span><b>+${money(price)}<span class="sr-only"> de recargo</span></b></li>`
    : `<li><span>${esc(op.name)}${out}</span></li>`;
}
function optionGroups(p) {
  const groups = (p.productGroups || [])
    .map((g) => {
      const opts = g.productGroupProducts
        .map((o) => ({ op: productMap.get(o.productId), price: o.price }))
        .filter((o) => o.op);
      if (!opts.length) return '';
      const free = opts.filter((o) => !(o.price > 0)),
        paid = opts.filter((o) => o.price > 0),
        rule = optionRule(g);
      return `<div class="option-group"><div class="option-head"><strong>${esc(g.name)}</strong>${rule ? `<span class="option-rule">${rule}</span>` : ''}</div>${free.length ? `<p class="option-sub">Sin recargo</p><ul class="option-list">${free.map(optionItem).join('')}</ul>` : ''}${paid.length ? `<p class="option-sub">Con recargo</p><ul class="option-list has-price">${paid.map(optionItem).join('')}</ul>` : ''}</div>`;
    })
    .join('');
  return groups
    ? `<section class="options-info" aria-labelledby="options-title"><h3 id="options-title">Opciones y suplementos</h3>${groups}<p class="option-note">Confirma tu elección con el equipo al pedir.</p></section>`
    : '';
}
function detailHTML(p) {
  const kind = imageKind(p),
    disclosure = p.aiGenerated && kind !== 'uploaded'
      ? 'Imagen generada o editada con inteligencia artificial. Es referencial: la presentación real puede variar.'
      :
      kind === 'illustrative'
        ? 'Imagen ilustrativa creada para esta demo. La presentación puede variar; los ingredientes y acompañamientos incluidos son únicamente los que confirma la descripción del restaurante.'
        : kind === 'ambient'
          ? 'Ambientación digital realizada a partir de una imagen de referencia del producto.'
          : kind === 'reference'
            ? 'Imagen de referencia de esta familia de preparación. La variedad, marca y presentación pueden variar.'
            : kind === 'category'
              ? 'La imagen ilustra la categoría y no representa la receta ni la porción exacta de este producto.'
              : kind === 'manufacturer'
                ? 'Imagen de referencia del producto. El servicio y la añada se confirman con el equipo.'
                : '';
  return `${media(p, true)}<div class="detail-inner"><div class="eyebrow">${esc(groupFor(p).name)} · ${esc(catLabel(p.productCategoryId))}</div><h2 id="detail-name">${esc(p.name)}</h2><div class="detail-pricebar"><span class="detail-price">${p.price > 0 ? money(p.price) : 'Precio por confirmar'}</span>${available(p) ? '' : '<span class="sold-out badge">Sin stock</span>'}</div>${alcoholWarning([p], groupFor(p).id)}<p class="description">${esc(p.displayDescription)}</p>${p.descriptionKind === 'name' ? '<p class="photo-disclosure">La carta no detalla una receta completa para este producto. Consulta ingredientes con el equipo.</p>' : ''}${p.descriptionSource ? `<p class="photo-disclosure">Nota del fabricante: <a href="${esc(p.descriptionSource)}" target="_blank" rel="noopener noreferrer">ver referencia ${icon('arrow')}</a></p>` : ''}${optionGroups(p)}${disclosure ? `<aside class="image-note"><strong>Sobre la imagen</strong><p>${disclosure}</p></aside>` : ''}<p class="detail-meta">${p.price > 0 ? 'Precio publicado en pesos chilenos.' : 'Precio a consultar con el equipo antes de pedir.'}</p><button class="favorite-in-detail" data-save="${p.id}" aria-pressed="${saved.has(p.id)}">${icon('heart')}<span>${saved.has(p.id) ? 'Guardado en' : 'Guardar en'} mis favoritos</span></button><div class="detail-sticky">${addControl(p, true)}<a class="button secondary" href="${esc(waLink(`Hola Santa Elena Restobar 👋 Vengo desde la carta digital y quisiera consultar por: ${p.name}.`))}" target="_blank" rel="noopener noreferrer">Consultar por WhatsApp ${icon('arrow')}</a></div></div>`;
}
function showProduct(id, push = true) {
  const p = productMap.get(+id);
  if (!p) return;
  lastTrigger = document.activeElement;
  detailId = p.id;
  $('#detail-content').innerHTML = detailHTML(p);
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
  $('.dialog-close').focus();
  if (push) {
    const u = new URL(location.href);
    u.searchParams.set('producto', p.id);
    history.pushState({}, '', u);
    detailPushed = true;
  }
}
// Transición compartida: la foto tocada crece hasta la ficha. Sin soporte, se abre normal.
function openWithMotion(trigger) {
  const id = trigger.dataset.open || trigger.dataset.heroProduct,
    from = (trigger.closest('.product, .gallery-tile, .hero2-card') || trigger).querySelector('img');
  if (!document.startViewTransition || reduceMotion() || !from || dialog.open || document.hidden)
    return showProduct(id);
  from.style.viewTransitionName = 'se-photo';
  dialog.classList.add('is-morphing');
  let big;
  const change = document.startViewTransition(() => {
    from.style.viewTransitionName = '';
    showProduct(id);
    big = $('#detail-content .detail-photo');
    if (big) big.style.viewTransitionName = 'se-photo';
  });
  change.finished.finally(() => {
    if (big) big.style.viewTransitionName = '';
    dialog.classList.remove('is-morphing');
  });
}
function closeProduct() {
  if (!dialog.open) return;
  dialog.close();
  detailId = null;
  if (detailPushed) {
    detailPushed = false;
    history.back();
  } else {
    const u = new URL(location.href);
    u.searchParams.delete('producto');
    history.replaceState({}, '', u);
  }
  if (lastTrigger?.isConnected) lastTrigger.focus({ preventScroll: true });
}
function toggleSave(id) {
  const focusRoot = $('#featured-products').contains(document.activeElement)
    ? '#featured-products'
    : '#menu-content';
  id = +id;
  if (saved.has(id)) saved.delete(id);
  else saved.add(id);
  try {
    localStorage.setItem('se-favorites', JSON.stringify([...saved]));
  } catch {}
  const y = window.scrollY;
  buildNav();
  render();
  renderFeatured();
  window.scrollTo({ top: y, behavior: 'instant' });
  if (dialog.open && detailId === id) {
    const b = $('#detail-content [data-save]');
    b.setAttribute('aria-pressed', String(saved.has(id)));
    b.querySelector('span').textContent = `${saved.has(id) ? 'Guardado en' : 'Guardar en'} mis favoritos`;
  }
  if (!dialog.open) $(focusRoot + ' [data-save="' + id + '"]')?.focus({ preventScroll: true });
  notify(saved.has(id) ? 'Guardado en tus favoritos' : 'Producto eliminado de tus favoritos');
}
function prefs() {
  const big = document.body.classList.contains('large-text');
  $('#text-size').setAttribute('aria-pressed', String(big));
  $('#text-size').setAttribute(
    'aria-label',
    big ? 'Volver al tamaño de texto normal' : 'Activar texto más grande',
  );
  $('#list-toggle').setAttribute('aria-pressed', String(compact));
  $('#list-toggle').setAttribute(
    'aria-label',
    compact ? 'Activar vista con fotografías grandes' : 'Activar vista compacta',
  );
  $('#list-toggle span').textContent = compact ? 'Vista con fotos' : 'Vista compacta';
  $('#menu-content').classList.toggle('compact', compact);
}
const DAYS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
function nowParts(date = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  });
  const p = Object.fromEntries(f.formatToParts(date).map((x) => [x.type, x.value]));
  return {
    day: new Date(Date.UTC(+p.year, +p.month - 1, +p.day)).getUTCDay(),
    minute: +p.hour * 60 + +p.minute,
  };
}
const mins = (s) => +s.split(':')[0] * 60 + +s.split(':')[1];
function opening() {
  const hours = serverState.hours;
  if (!hours) return { text: 'Horario de atención por confirmar', open: false };
  const { day, minute } = nowParts(),
    today = hours[day],
    prev = hours[(day + 6) % 7];
  if (prev && !prev.closed && mins(prev.close) < mins(prev.open) && minute < mins(prev.close))
    return { text: 'Abierto · Cerramos a las ' + prev.close, open: true };
  if (today && !today.closed) {
    const a = mins(today.open),
      b = mins(today.close);
    if (minute >= a && (b < a || minute < b))
      return { text: 'Abierto · Cerramos a las ' + today.close, open: true };
    if (minute < a) return { text: 'Hoy abrimos a las ' + today.open, open: false };
  }
  for (let n = 1; n <= 7; n++) {
    const h = hours[(day + n) % 7];
    if (h && !h.closed)
      return { text: 'Próxima apertura: ' + DAYS[(day + n) % 7] + ' ' + h.open, open: false };
  }
  return { text: 'Consulta la próxima apertura con el equipo', open: false };
}
const clockFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'America/Santiago',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});
const dateFormat = new Intl.DateTimeFormat('es-CL', {
  timeZone: 'America/Santiago',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
// Marcas del reloj analógico: se dibujan una sola vez.
function buildClockFace() {
  const g = document.getElementById('clock-ticks');
  if (!g || g.childElementCount) return;
  const NS = 'http://www.w3.org/2000/svg';
  for (let i = 0; i < 60; i++) {
    const major = i % 5 === 0,
      a = (i * Math.PI) / 30,
      r1 = major ? 76 : 83,
      r2 = 87,
      l = document.createElementNS(NS, 'line');
    l.setAttribute('x1', (100 + Math.sin(a) * r1).toFixed(2));
    l.setAttribute('y1', (100 - Math.cos(a) * r1).toFixed(2));
    l.setAttribute('x2', (100 + Math.sin(a) * r2).toFixed(2));
    l.setAttribute('y2', (100 - Math.cos(a) * r2).toFixed(2));
    if (major) l.setAttribute('class', 'major');
    g.appendChild(l);
  }
}
function setHand(id, deg) {
  document.getElementById(id)?.setAttribute('transform', `rotate(${deg.toFixed(2)} 100 100)`);
}
function clock() {
  const n = new Date(),
    t = {};
  for (const x of clockFormat.formatToParts(n)) t[x.type] = x.value;
  const h = +t.hour,
    m = +t.minute,
    sec = +t.second,
    el = $('#live-clock');
  el.querySelector('.hm').textContent = `${t.hour}:${t.minute}`;
  el.querySelector('.sec').textContent = `:${t.second}`;
  el.dateTime = n.toISOString();
  setHand('hand-h', ((h % 12) + m / 60 + sec / 3600) * 30);
  setHand('hand-m', (m + sec / 60) * 6);
  setHand('hand-s', sec * 6);
  const dateText = dateFormat.format(n);
  $('#live-date').textContent = dateText.charAt(0).toUpperCase() + dateText.slice(1);
  const s = opening();
  $('#opening-status').textContent = s.text;
  $('#opening-status').classList.toggle('is-open', s.open);
}
const HOURS_PENDING = $('#hours-list').innerHTML;
let locationShown = null;
function hours() {
  if (serverState.hours) {
    const { day } = nowParts();
    $('#hours-list').innerHTML = [1, 2, 3, 4, 5, 6, 0]
      .map(
        (d) =>
          `<div class="day-row${d === day ? ' today' : ''}"><span>${DAYS[d]}</span><strong>${serverState.hours[d].closed ? 'Cerrado' : serverState.hours[d].open + ' — ' + serverState.hours[d].close}</strong></div>`,
      )
      .join('');
  } else {
    $('#hours-list').innerHTML = HOURS_PENDING;
  }
  clock();
  if (serverState.locationPhoto && locationShown !== serverState.locationVersion) {
    locationShown = serverState.locationVersion;
    $('#location-visual').innerHTML =
      '<img src="media/location?v=' +
      encodeURIComponent(serverState.locationVersion || '1') +
      '" alt="Imagen del local proporcionada por administración" width="900" height="600" loading="lazy"><span>Santa Elena · Ubicación</span>';
  }
}
async function refreshState() {
  try {
    const r = await fetch('api/state', { cache: 'no-store' });
    if (!r.ok) return;
    const next = await r.json(),
      changed = JSON.stringify(next) !== JSON.stringify(serverState);
    serverState = next;
    if (!menu) return;
    // Sin cambios no se reconstruye la carta: así no se pierde el foco del teclado.
    if (!changed) return hours();
    const y = window.scrollY;
    buildNav();
    render();
    renderFeatured();
    hours();
    window.scrollTo({ top: y, behavior: 'instant' });
    if (dialog.open && detailId) {
      const p = productMap.get(detailId),
        stock = $('#detail-content .sold-out');
      if (!available(p) && !stock)
        $('#detail-content .detail-pricebar').insertAdjacentHTML(
          'beforeend',
          '<span class="sold-out badge">Sin stock</span>',
        );
      if (available(p) && stock) stock.remove();
    }
  } catch {}
}
let searchTimer;
$('#search').addEventListener('input', (e) => {
  state.q = e.target.value.slice(0, 200);
  $('#clear-search').hidden = !state.q;
  writeURL();
  // Espera una pausa al escribir: reconstruir 225 fichas por tecla es lento en móviles modestos.
  clearTimeout(searchTimer);
  searchTimer = setTimeout(render, 120);
});
$('#clear-search').onclick = () => {
  clearTimeout(searchTimer);
  state.q = '';
  $('#search').value = '';
  writeURL();
  render();
  $('#search').focus();
};
$('#reset').onclick = () => {
  clearTimeout(searchTimer);
  reset();
};
const chooseCategory = (e) => {
  const b = e.target.closest('[data-category]');
  if (b) choose(b.dataset.category);
};
$('#category-nav').onclick = chooseCategory;
$('#category-chips').onclick = chooseCategory;
// Flechas, Inicio y Fin recorren las categorías de la barra fija.
$('#category-chips').addEventListener('keydown', (e) => {
  const chips = [...e.currentTarget.querySelectorAll('button')],
    i = chips.indexOf(document.activeElement),
    to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: chips.length - 1 }[e.key];
  if (i < 0 || to === undefined) return;
  e.preventDefault();
  chips[(to + chips.length) % chips.length].focus();
});
// Filtro de precio, orden y sugerencias de búsqueda.
function applyFilters() {
  writeURL();
  render();
}
$('#price-filter').onclick = (e) => {
  const b = e.target.closest('[data-price]');
  if (!b) return;
  // Volver a tocar el rango activo lo quita.
  state.price = state.price === b.dataset.price ? 'all' : b.dataset.price;
  applyFilters();
};
$('#sort').onchange = (e) => {
  state.sort = Object.hasOwn(SORTS, e.target.value) ? e.target.value : 'rec';
  applyFilters();
};
$('#clear-filters').onclick = () => {
  state.price = 'all';
  state.sort = 'rec';
  applyFilters();
  $('#sort').focus();
};
$('#suggest').onclick = (e) => {
  const b = e.target.closest('[data-suggest]');
  if (!b) return;
  state.q = b.dataset.suggest;
  state.category = 'all';
  state.sub = 'all';
  $('#search').value = state.q;
  writeURL(true);
  render();
  scrollResults();
};
$('#subcategories').onclick = (e) => {
  const b = e.target.closest('[data-sub]');
  if (b) {
    state.sub = b.dataset.sub;
    writeURL(true);
    render();
    scrollResults();
  }
};
document.addEventListener('click', (e) => {
  if (cartClick(e)) return;
  const save = e.target.closest('[data-save]');
  if (save) {
    e.preventDefault();
    toggleSave(save.dataset.save);
    return;
  }
  const open = e.target.closest('[data-open],[data-hero-product]');
  if (open) {
    e.preventDefault();
    openWithMotion(open);
  }
  if (e.target.closest('[data-reset]')) reset();
  const go = e.target.closest('[data-go-category]');
  if (go) {
    e.preventDefault();
    choose(go.dataset.goCategory);
  }
  if (e.target.closest('[data-go-featured]')) {
    e.preventDefault();
    choose('favoritos');
  }
  if (e.target.closest('.top-nav a')) {
    $('#top-nav').classList.remove('is-open');
    $('#nav-toggle').setAttribute('aria-expanded', 'false');
  }
});

// ── Pedido por WhatsApp ────────────────────────────────────────────────────
// No cobra ni confirma nada: arma un mensaje con la selección y lo abre en WhatsApp.
const CART_KEY = 'se-cart',
  LAST_KEY = 'se-last-order',
  PREFS_KEY = 'se-order',
  CART_MAX_QTY = 20,
  CART_MAX_ITEMS = 40,
  cartDialog = $('#cart-dialog');
// Atajos del pedido. Las sugerencias son siempre comida o bebidas sin alcohol.
const SUGGEST_DRINKS = [429, 431, 432, 430, 280, 279, 330],
  SUGGEST_FOOD = [381, 425, 210, 362, 221],
  SUGGEST_START = [425, 381, 200, 429, 362, 280];
let cart = new Map(),
  cartNote = '',
  orderWhen = 'Lo antes posible',
  clearTimer,
  shownTotal = 0,
  totalFrame,
  totalTimer,
  drawn = new Set();
const cleanName = (p) => p.name.replace(/\s+/g, ' ').trim();
const canOrder = (p) => p.price > 0 && available(p);
const readStore = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const writeStore = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
};
const saveCart = () => writeStore(CART_KEY, [...cart]);
const validLines = (raw) =>
  (Array.isArray(raw) ? raw : [])
    .slice(0, CART_MAX_ITEMS)
    .filter(([id, q]) => productMap.has(id) && Number.isInteger(q) && q > 0)
    .map(([id, q]) => [id, Math.min(q, CART_MAX_QTY)]);
function loadCart() {
  for (const [id, q] of validLines(readStore(CART_KEY, []))) cart.set(id, q);
  const saved = readStore(PREFS_KEY, {});
  if (typeof saved.name === 'string') $('#order-name').value = saved.name.slice(0, 40);
  if (saved.mode === 'retiro') document.querySelector('input[name="order-mode"][value="retiro"]').checked = true;
  syncMode();
}
function stepperHTML(p, q) {
  return `<div class="stepper" role="group" aria-label="Cantidad de ${esc(cleanName(p))}"><button type="button" data-dec="${p.id}" aria-label="Quitar uno">${icon('minus')}</button><output>${q}</output><button type="button" data-inc="${p.id}" aria-label="Agregar uno">${icon('plus')}</button></div>`;
}
function addControl(p, big = false) {
  if (!canOrder(p)) return '';
  const q = cart.get(p.id) || 0;
  let inner;
  if (q) inner = stepperHTML(p, q) + (big ? `<button type="button" class="go-cart" data-order>Ver mi pedido ${icon('arrow')}</button>` : '');
  else
    inner = `<button type="button" class="add-button" data-add="${p.id}" aria-label="Agregar ${esc(cleanName(p))} a mi pedido">${icon('plus')}${big ? `Agregar al pedido · ${money(p.price)}` : 'Agregar'}</button>`;
  return `<div class="add-wrap${big ? ' big' : ''}${q ? ' has-qty' : ''}" data-addwrap="${p.id}">${inner}</div>`;
}
function refreshAddControls(id) {
  const p = productMap.get(id);
  document.querySelectorAll(`[data-addwrap="${id}"]`).forEach((w) => {
    const had = w.contains(document.activeElement),
      t = document.createElement('div');
    t.innerHTML = addControl(p, w.classList.contains('big'));
    const next = t.firstElementChild;
    w.replaceWith(next);
    if (had) (next.querySelector('[data-inc]') || next.querySelector('button'))?.focus({ preventScroll: true });
  });
}
const cartLines = () => [...cart].map(([id, q]) => ({ p: productMap.get(id), q })).filter((x) => x.p);
const needsAge = () => cartLines().some(({ p }) => canOrder(p) && isAlcohol(p));
const canSend = () => cartTotals().count > 0 && (!needsAge() || $('#age-ok').checked);
const orderMode = () => document.querySelector('input[name="order-mode"]:checked')?.value || 'mesa';
function syncMode() {
  const takeaway = orderMode() === 'retiro';
  $('#field-table').hidden = takeaway;
  $('#field-time').hidden = !takeaway;
}
function syncSend() {
  const send = $('#cart-send'),
    ok = canSend();
  $('#cart-alcohol').hidden = !needsAge();
  send.href = ok ? waLink(cartMessage()) : '#';
  send.setAttribute('aria-disabled', String(!ok));
  if (ok) {
    $('#age-error').hidden = true;
    $('#age-label').classList.remove('is-missing');
  }
}
function cartTotals() {
  let count = 0,
    total = 0;
  for (const { p, q } of cartLines())
    if (canOrder(p)) {
      count += q;
      total += p.price * q;
    }
  return { count, total };
}
function cartMessage() {
  const { total } = cartTotals(),
    clean = (s, max) => s.replace(/\s+/g, ' ').trim().slice(0, max),
    note = clean(cartNote, 240),
    name = clean($('#order-name').value, 40),
    table = clean($('#order-table').value, 4),
    items = cartLines()
      .filter(({ p }) => canOrder(p))
      .map(({ p, q }) => `• ${q} × ${cleanName(p)} — ${money(p.price * q)}`);
  return [
    'Hola Santa Elena Restobar 👋 Quisiera consultar por este pedido:',
    '',
    ...items,
    '',
    `Total referencial: ${money(total)}`,
    orderMode() === 'retiro' ? `Para retirar · ${orderWhen}` : `En el local${table ? ` · Mesa ${table}` : ''}`,
    ...(name ? [`Nombre: ${name}`] : []),
    ...(note ? [`Comentarios: ${note}`] : []),
    ...(needsAge() ? ['Declaro ser mayor de 18 años (el pedido incluye alcohol).'] : []),
    '',
    '¿Me confirman disponibilidad? ¡Gracias!',
  ].join('\n');
}
// El total "rueda" hasta el nuevo valor; el temporizador asegura la cifra final.
function rollTotal(to) {
  const el = $('#cart-bar-total'),
    from = shownTotal;
  shownTotal = to;
  cancelAnimationFrame(totalFrame);
  clearTimeout(totalTimer);
  if (reduceMotion() || !from || !to) return void (el.textContent = money(to));
  const start = performance.now();
  const step = (now) => {
    const k = Math.min(1, Math.max(0, (now - start) / 450));
    el.textContent = money(Math.round((from + (to - from) * (1 - (1 - k) ** 3)) / 100) * 100);
    if (k < 1) totalFrame = requestAnimationFrame(step);
  };
  totalFrame = requestAnimationFrame(step);
  totalTimer = setTimeout(() => {
    cancelAnimationFrame(totalFrame);
    el.textContent = money(to);
  }, 600);
}
const thumbImg = (p, size) => {
  const full = photo(p),
    src = thumb(full);
  return `<img src="${esc(src)}"${src !== full ? ` data-full="${esc(full)}"` : ''} alt="" width="${size}" height="${size}" loading="lazy">`;
};
function updateCartBar() {
  const { count, total } = cartTotals();
  $('#cart-bar').hidden = !count;
  document.body.classList.toggle('has-cart', count > 0);
  $('#cart-bar-count').textContent = count;
  rollTotal(total);
  $('#cart-bar-thumbs').innerHTML = cartLines()
    .slice(-3)
    .map(({ p }) => thumbImg(p, 36))
    .join('');
  document.querySelectorAll('[data-order-count]').forEach((b) => {
    b.textContent = count;
    b.hidden = !count;
  });
  $('#open-cart').setAttribute(
    'aria-label',
    `Ver mi pedido: ${count} ${count === 1 ? 'producto' : 'productos'}, total ${money(total)}`,
  );
}
const quickCard = (p) =>
  `<button type="button" class="quick" data-add="${p.id}" aria-label="Agregar ${esc(cleanName(p))}, ${money(p.price)}">${thumbImg(p, 120)}<span>${esc(cleanName(p))}</span><b>${money(p.price)}</b><i aria-hidden="true">${icon('plus')}</i></button>`;
const pickable = (ids) =>
  ids
    .map((id) => productMap.get(id))
    .filter((p) => p && canOrder(p) && !cart.has(p.id))
    .slice(0, 6);
// Según lo que ya hay: falta bebida → bebidas; falta comida → para picar; si no, algo dulce.
function suggestions() {
  const groups = new Set(cartLines().map(({ p }) => groupFor(p)?.id)),
    has = (...ids) => ids.some((id) => groups.has(id));
  if (!has('sin-alcohol', 'cocteles', 'cervezas', 'vinos', 'destilados'))
    return { title: '¿Algo para tomar?', list: pickable(SUGGEST_DRINKS) };
  if (!has('compartir', 'sandwiches', 'platos'))
    return { title: '¿Algo para picar?', list: pickable(SUGGEST_FOOD) };
  const sweet = products.filter((p) => groupFor(p)?.id === 'postres').map((p) => p.id);
  return { title: '¿Cerramos con algo dulce?', list: pickable(sweet) };
}
function renderCart() {
  const f = document.activeElement,
    key = f?.dataset?.inc ? ['inc', f.dataset.inc] : f?.dataset?.dec ? ['dec', f.dataset.dec] : null,
    lines = cartLines(),
    { count, total } = cartTotals();
  $('#cart-list').innerHTML = lines
    .map(({ p, q }) => {
      const ok = canOrder(p);
      return `<li class="cart-item${ok ? '' : ' is-off'}${drawn.has(p.id) ? '' : ' is-new'}">${thumbImg(p, 64)}<div class="cart-item-info"><strong>${esc(cleanName(p))}</strong><span>${ok ? money(p.price * q) + (q > 1 ? ` <small>${money(p.price)} c/u</small>` : '') : 'No disponible por ahora'}</span></div>${ok ? stepperHTML(p, q) : ''}<button type="button" class="cart-remove" data-remove="${p.id}" aria-label="Quitar ${esc(cleanName(p))} del pedido">${icon('close')}</button></li>`;
    })
    .join('');
  drawn = new Set(lines.map(({ p }) => p.id));
  $('#cart-done').hidden = true;
  $('#cart-empty').hidden = lines.length > 0;
  $('#cart-body').hidden = !lines.length;
  if (lines.length) {
    const s = suggestions();
    $('#upsell').hidden = !s.list.length;
    $('#upsell-title').textContent = s.title;
    $('#upsell-list').innerHTML = s.list.map(quickCard).join('');
  } else {
    $('#quick-empty').innerHTML = pickable(SUGGEST_START).map(quickCard).join('');
    $('#repeat-order').hidden = !validLines(readStore(LAST_KEY, [])).length;
  }
  $('#cart-total').textContent = money(total);
  $('#cart-count-label').textContent = `${count} ${count === 1 ? 'producto' : 'productos'}`;
  syncSend();
  if (key) ($(`#cart-list [data-${key[0]}="${key[1]}"]`) || $('#cart-dialog .dialog-close'))?.focus({ preventScroll: true });
}
function setQty(id, q, announce = false) {
  const p = productMap.get(id);
  if (!p || !canOrder(p)) return;
  q = Math.max(0, Math.min(CART_MAX_QTY, q));
  if (q && !cart.has(id) && cart.size >= CART_MAX_ITEMS)
    return notify('Tu pedido ya tiene muchos productos distintos. Envíalo y arma otro.');
  const grew = q > (cart.get(id) || 0);
  if (q) cart.set(id, q);
  else cart.delete(id);
  saveCart();
  refreshAddControls(id);
  updateCartBar();
  if (cartDialog.open) renderCart();
  if (grew) navigator.vibrate?.(12);
  if (announce && !cartDialog.open) notify(`${cleanName(p)} agregado a tu pedido`);
}
function emptyCart() {
  cart.clear();
  saveCart();
  document.querySelectorAll('[data-addwrap]').forEach((w) => refreshAddControls(+w.dataset.addwrap));
  updateCartBar();
  renderCart();
}
function openCart() {
  if (dialog.open) closeProduct();
  drawn = new Set(cart.keys());
  renderCart();
  if (!cartDialog.open) cartDialog.showModal();
  cartDialog.scrollTop = 0;
}
// Pantalla final: recuerda que falta tocar "enviar" dentro de WhatsApp.
function showSent(link) {
  $('#done-resend').href = link;
  $('#cart-body').hidden = true;
  $('#cart-empty').hidden = true;
  $('#cart-done').hidden = false;
  cartDialog.scrollTop = 0;
  $('#done-title').focus({ preventScroll: true });
}
function cartClick(e) {
  const t = e.target.closest(
    '[data-add],[data-inc],[data-dec],[data-remove],#open-cart,[data-order],[data-repeat],[data-when],[data-note],[data-new-order],[data-cart-back],[data-cart-clear],[data-cart-close]',
  );
  if (!t) return false;
  e.preventDefault();
  const d = t.dataset,
    id = +(d.add || d.inc || d.dec || d.remove);
  if (d.add !== undefined) {
    const inSheet = cartDialog.contains(t);
    setQty(id, 1, true);
    if (inSheet) $(`#cart-list [data-inc="${id}"]`)?.focus({ preventScroll: true });
  } else if (d.inc !== undefined) setQty(id, (cart.get(id) || 0) + 1);
  else if (d.dec !== undefined) setQty(id, (cart.get(id) || 0) - 1);
  else if (d.remove !== undefined) setQty(id, 0);
  else if (t.id === 'open-cart' || d.order !== undefined) openCart();
  else if (d.repeat !== undefined) {
    for (const [last, q] of validLines(readStore(LAST_KEY, []))) setQty(last, q);
  } else if (d.when !== undefined) {
    orderWhen = d.when;
    t.parentElement.querySelectorAll('[data-when]').forEach((b) => b.setAttribute('aria-pressed', String(b === t)));
    syncSend();
  } else if (d.note !== undefined) {
    // Los atajos escriben en el comentario y se pueden quitar tocándolos de nuevo.
    const parts = $('#cart-note').value.split('·').map((s) => s.trim()).filter(Boolean),
      at = parts.indexOf(d.note);
    if (at < 0) parts.push(d.note);
    else parts.splice(at, 1);
    cartNote = $('#cart-note').value = parts.join(' · ').slice(0, 240);
    t.setAttribute('aria-pressed', String(at < 0));
    syncSend();
  } else if (d.newOrder !== undefined) {
    emptyCart();
    cartDialog.close();
  } else if (d.cartBack !== undefined) renderCart();
  else if (d.cartClose !== undefined) cartDialog.close();
  else if (d.cartClear !== undefined) {
    // Dos toques: el primero pide confirmación, así no se borra por accidente.
    if (d.armed) {
      emptyCart();
      delete d.armed;
      t.textContent = 'Vaciar pedido';
    } else {
      d.armed = '1';
      t.textContent = 'Toca de nuevo para vaciar';
      clearTimeout(clearTimer);
      clearTimer = setTimeout(() => {
        delete d.armed;
        t.textContent = 'Vaciar pedido';
      }, 3500);
    }
  }
  return true;
}
$('#cart-note').addEventListener('input', (e) => {
  cartNote = e.target.value;
  document
    .querySelectorAll('[data-note]')
    .forEach((b) => b.setAttribute('aria-pressed', String(cartNote.includes(b.dataset.note))));
  syncSend();
});
for (const id of ['#order-name', '#order-table'])
  $(id).addEventListener('input', () => {
    writeStore(PREFS_KEY, { name: $('#order-name').value.slice(0, 40), mode: orderMode() });
    syncSend();
  });
document.querySelectorAll('input[name="order-mode"]').forEach((r) =>
  r.addEventListener('change', () => {
    writeStore(PREFS_KEY, { name: $('#order-name').value.slice(0, 40), mode: orderMode() });
    syncMode();
    syncSend();
  }),
);
cartDialog.addEventListener('click', (e) => {
  if (e.target === cartDialog) cartDialog.close();
});
$('#age-ok').addEventListener('change', syncSend);
$('#cart-send').addEventListener('click', (e) => {
  if (canSend()) {
    writeStore(LAST_KEY, [...cart]);
    const link = e.currentTarget.href;
    // Se espera a que el navegador abra WhatsApp antes de cambiar la hoja.
    setTimeout(() => showSent(link), 250);
    return;
  }
  e.preventDefault();
  if (needsAge() && !$('#age-ok').checked) {
    $('#age-error').hidden = false;
    $('#age-label').classList.add('is-missing');
    $('#age-ok').focus();
  }
});
// El mapa de Google se carga solo si la persona lo pide.
$('#load-map')?.addEventListener('click', () => {
  const frame = document.createElement('iframe');
  frame.title = 'Ubicación indicada por Santa Elena Restobar en Batuco';
  frame.src = 'https://maps.google.com/maps?q=-33.2325396,-70.7709506&z=16&output=embed';
  frame.referrerPolicy = 'no-referrer-when-downgrade';
  $('#map-consent').replaceWith(frame);
  frame.focus();
});

// ── Galería de la carta ────────────────────────────────────────────────────
// Solo productos con imagen publicada por el restaurante.
// ── Reserva por WhatsApp ───────────────────────────────────────────────────
// No reserva nada: arma un mensaje con la solicitud y lo abre en WhatsApp para que el equipo confirme.
const rsSend = $('#reserve-send'),
  rsError = $('#reserve-error'),
  rsLong = new Intl.DateTimeFormat('es-CL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  rsToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Santiago' }).format(new Date());
function reserveData() {
  const v = (id) => $(id).value.trim();
  return {
    name: v('#rs-name').replace(/\s+/g, ' ').slice(0, 60),
    date: v('#rs-date'),
    time: v('#rs-time'),
    people: Number(v('#rs-people')),
    reason: v('#rs-reason'),
    note: v('#rs-note').replace(/\s+/g, ' ').slice(0, 240),
  };
}
// Devuelve el primer problema (campo + texto) o null si la solicitud está completa.
function reserveProblem(d) {
  if (!d.name) return ['#rs-name', 'Escribe tu nombre para que el equipo sepa a quién responder.'];
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date) || Number.isNaN(Date.parse(d.date)))
    return ['#rs-date', 'Elige la fecha en que te gustaría venir.'];
  if (d.date < rsToday()) return ['#rs-date', 'La fecha ya pasó: elige hoy o un día futuro.'];
  if (!/^\d{2}:\d{2}$/.test(d.time)) return ['#rs-time', 'Indica una hora aproximada.'];
  if (!Number.isInteger(d.people) || d.people < 1 || d.people > 60)
    return ['#rs-people', 'Indica entre 1 y 60 personas. Para más, cuéntanos en los comentarios.'];
  return null;
}
function reserveMessage(d) {
  const day = rsLong.format(new Date(d.date + 'T12:00:00Z'));
  return [
    'Hola Santa Elena Restobar 👋 Quisiera solicitar una reserva desde la carta digital:',
    '',
    `• Nombre: ${d.name}`,
    `• Fecha: ${day.charAt(0).toUpperCase() + day.slice(1)}`,
    `• Hora aproximada: ${d.time}`,
    `• Personas: ${d.people}`,
    d.reason ? `• Motivo: ${d.reason}` : null,
    d.note ? `• Comentarios: ${d.note}` : null,
    '',
    '¿Me confirman disponibilidad? Gracias.',
  ]
    .filter((l) => l !== null)
    .join('\n');
}
function updateReserve() {
  const d = reserveData();
  rsSend.href = reserveProblem(d) ? '#' : waLink(reserveMessage(d));
  if (!rsError.hidden && !reserveProblem(d)) rsError.hidden = true;
}
$('#reserve-form').addEventListener('input', updateReserve);
$('#reserve-form').addEventListener('submit', (e) => e.preventDefault());
rsSend.addEventListener('click', (e) => {
  const problem = reserveProblem(reserveData());
  if (!problem) return;
  e.preventDefault();
  rsError.textContent = problem[1];
  rsError.hidden = false;
  $(problem[0]).focus();
});
$('#rs-date').min = rsToday();
updateReserve();

// Solo comida y bebidas sin alcohol: la galería es una pieza promocional.
const GALLERY_IDS = [425, 362, 429, 363, 196, 213, 431, 206, 475, 432, 200, 430];
function renderGallery() {
  const track = $('#gallery-track');
  if (!track) return;
  track.innerHTML = GALLERY_IDS.map((id) => productMap.get(id))
    .filter(Boolean)
    .map((p) => {
      const src = photo(p),
        t = thumb(src);
      return `<button type="button" class="gallery-tile" data-open="${p.id}" aria-label="Ver ${esc(p.name.trim())}"><img src="${esc(t)}"${t !== src ? ` data-full="${esc(src)}"` : ''} alt="${esc(p.name.trim())}" width="560" height="700" loading="lazy" decoding="async"><span>${esc(p.name.trim())}${imageLabel(p) ? `<small>${imageLabel(p)}</small>` : ''}</span></button>`;
    })
    .join('');
}
$('.dialog-close').onclick = closeProduct;
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeProduct();
});
dialog.addEventListener('click', (e) => {
  if (e.target === dialog) {
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
      closeProduct();
  }
});
$('#list-toggle').onclick = () => {
  compact = !compact;
  try {
    localStorage.setItem('se-compact', compact ? '1' : '0');
  } catch {}
  prefs();
};
$('#text-size').onclick = () => {
  document.body.classList.toggle('large-text');
  try {
    localStorage.setItem(
      'se-large-text',
      document.body.classList.contains('large-text') ? '1' : '0',
    );
  } catch {}
  prefs();
  notify(
    document.body.classList.contains('large-text')
      ? 'Texto más grande activado'
      : 'Tamaño de texto normal',
  );
};
$('#nav-toggle').onclick = () => {
  const o = $('#top-nav').classList.toggle('is-open');
  $('#nav-toggle').setAttribute('aria-expanded', String(o));
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && $('#top-nav').classList.contains('is-open')) {
    $('#top-nav').classList.remove('is-open');
    $('#nav-toggle').setAttribute('aria-expanded', 'false');
    $('#nav-toggle').focus();
  }
});
$('#copy-address').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('#address-text').textContent);
    notify('Dirección copiada');
  } catch {
    notify('No se pudo copiar. Selecciona la dirección y cópiala manualmente.');
  }
};
$('#mobile-search').onclick = () => {
  $('#search').scrollIntoView({ block: 'center', behavior: 'instant' });
  $('#search').focus({ preventScroll: true });
};
window.addEventListener('popstate', () => {
  if (!menu) return;
  readURL();
  render();
  const id = new URL(location.href).searchParams.get('producto');
  if (id && productMap.has(+id)) showProduct(id, false);
  else if (dialog.open) {
    dialog.close();
    detailId = null;
    detailPushed = false;
  }
});
try {
  compact = localStorage.getItem('se-compact') === '1';
  document.body.classList.toggle('large-text', localStorage.getItem('se-large-text') === '1');
  const f = JSON.parse(localStorage.getItem('se-favorites') || '[]');
  if (Array.isArray(f)) saved = new Set(f.filter(Number.isInteger));
} catch {}
prefs();
buildClockFace();
clock();
setInterval(clock, 1000);
(async () => {
  try {
    const [mr, sr, session] = await Promise.all([
      fetch('menu.json', { cache: 'no-store' }),
      STATIC_MODE ? null : fetch('api/state'),
      STATIC_MODE ? null : fetch('api/session'),
    ]);
    if (!mr.ok) throw Error('menu');
    menu = await mr.json();
    for (const p of menu.products) {
      p.sourceName = p.name;
      p.name = (p.displayName || p.name).replace(/\s+/g, ' ').trim();
    }
    if (sr?.ok) serverState = await sr.json();
    if (session?.ok && (await session.json()).canManage) $('#admin-link').hidden = false;
    categories = new Map(menu.categories.map((c) => [c.id, c]));
    productMap = new Map(menu.products.map((p) => [p.id, p]));
    products = menu.products
      .map((p) => ({
        ...p,
        searchText: norm(
          [
            p.name,
            p.sourceName,
            p.sourceName.replace(/souvignon/gi, 'Sauvignon'),
            p.displayDescription,
            catLabel(p.productCategoryId),
            groupFor(p)?.name,
          ].join(' '),
        ),
      }))
      .sort((a, b) => {
        const ga = groupFor(a),
          gb = groupFor(b);
        return (
          GROUPS.indexOf(ga) - GROUPS.indexOf(gb) ||
          ga.cats.indexOf(a.productCategoryId) - gb.cats.indexOf(b.productCategoryId) ||
          (a.position || 0) - (b.position || 0)
        );
      });
    readURL();
    buildNav();
    render();
    renderFeatured();
    renderGallery();
    loadCart();
    updateCartBar();
    hours();
    // Al cargar la tipografía cambian los anchos: se vuelve a centrar la categoría activa.
    document.fonts?.ready.then(() => centerActiveChip(true));
    const hp = productMap.get(425);
    if (hp) {
      $('#hero-photo').src = photo(hp);
      $('#hero-photo').alt =
        'Tabla La Picadera · ' +
        (imageKind(hp) === 'published'
          ? 'Imagen de la carta'
          : 'Ambientación digital de la imagen de carta');
      // La etiqueta visible identifica imágenes ilustrativas o ambientadas, igual que en las fichas.
      const heroLabel = imageLabel(hp);
      $('#hero-label').textContent = heroLabel || '';
      $('#hero-label').hidden = !heroLabel;
      $('#hero-price').textContent = hp.price > 0 ? money(hp.price) : 'Precio por confirmar';
      $('#hero-price').hidden = false;
    }
    for (const [sel, id] of [
      ['#hero-side-a', 362],
      ['#hero-side-b', 196],
    ]) {
      const sp = productMap.get(id);
      if (sp && $(sel)) {
        $(sel).src = photo(sp);
        $(sel).alt = sp.name;
      }
    }
    if ($('#hero-count')) $('#hero-count').textContent = menu.products.length;
    const id = new URL(location.href).searchParams.get('producto');
    if (id) showProduct(id, false);
    if (!reduceMotion() && 'IntersectionObserver' in window) {
      document.body.classList.add('motion-ready');
      const io = new IntersectionObserver(
        (entries) => {
          entries.forEach((e) => {
            if (e.isIntersecting) {
              e.target.classList.add('is-visible');
              io.unobserve(e.target);
            }
          });
        },
        { threshold: 0.08 },
      );
      document.querySelectorAll('.reveal').forEach((e) => io.observe(e));
    }
    if (!STATIC_MODE) {
      setInterval(() => {
        if (!document.hidden) refreshState();
      }, 30000);
      document.addEventListener('visibilitychange', () => {
        if (!document.hidden) refreshState();
      });
    }
  } catch {
    $('#result-count').textContent = 'No se pudo cargar la carta';
    $('#menu-content').setAttribute('aria-busy', 'false');
    $('#menu-content').innerHTML =
      '<div class="empty"><h3>NO SE PUDO CARGAR LA CARTA</h3><p>Intenta recargar o consulta la carta de origen.</p><a class="button primary" href="https://menu.fu.do/boragourmet/qr-menu" target="_blank" rel="noopener noreferrer">Abrir carta de origen</a></div>';
  }
})();
