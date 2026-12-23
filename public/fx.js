'use strict';
// Detalles de movimiento. La carta funciona igual sin este archivo; todo se apaga con "reducir movimiento".
(() => {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const moves = () => !calm.matches && 'IntersectionObserver' in window;
  const all = (s, root = document) => root.querySelectorAll(s);

  // Las fotos aparecen con un fundido y dejan un brillo mientras cargan.
  const settle = (img) => img.closest('.fx-loading')?.classList.remove('fx-loading');
  const watchImage = (img) => {
    if (!img.complete) img.parentElement.classList.add('fx-loading');
  };
  for (const type of ['load', 'error'])
    document.addEventListener(type, (e) => e.target instanceof HTMLImageElement && settle(e.target), true);

  // Las fichas entran escalonadas, una sola vez: al filtrar o guardar favoritos no vuelven a parpadear.
  const shown = new Set();
  let batch = 0,
    batchTimer;
  const cards =
    'IntersectionObserver' in window
      ? new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              if (!e.isIntersecting) continue;
              e.target.style.setProperty('--fx-delay', `${Math.min(batch++, 7) * 55}ms`);
              e.target.classList.add('fx-in');
              shown.add(e.target.dataset.fxKey);
              cards.unobserve(e.target);
            }
            clearTimeout(batchTimer);
            batchTimer = setTimeout(() => (batch = 0), 80);
          },
          { rootMargin: '0px 0px -4% 0px' },
        )
      : null;

  const decorate = (root) => {
    all('.product-media img, .gallery-tile img', root).forEach(watchImage);
    if (!moves()) return;
    all('.product, .gallery-tile', root).forEach((card) => {
      const key = root.id + ':' + (card.dataset.product || card.dataset.open);
      if (shown.has(key)) return;
      card.dataset.fxKey = key;
      card.classList.add('fx-card');
      cards.observe(card);
    });
  };
  for (const id of ['menu-content', 'featured-products', 'gallery-track']) {
    const root = document.getElementById(id);
    if (!root) continue;
    new MutationObserver(() => decorate(root)).observe(root, { childList: true });
    decorate(root);
  }

  // Cabecera compacta al bajar y barra de avance de lectura.
  const header = document.querySelector('.header');
  const bar = document.createElement('span');
  bar.className = 'fx-progress';
  bar.setAttribute('aria-hidden', 'true');
  header?.append(bar);
  let queued = false;
  const onScroll = () => {
    queued = false;
    const max = document.documentElement.scrollHeight - innerHeight;
    header?.classList.toggle('is-scrolled', scrollY > 12);
    bar.style.setProperty('transform', `scaleX(${max > 0 ? Math.min(scrollY / max, 1) : 0})`);
  };
  addEventListener(
    'scroll',
    () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(onScroll);
    },
    { passive: true },
  );
  onScroll();

  // Marca en el menú superior la sección que se está viendo.
  if ('IntersectionObserver' in window) {
    const links = new Map([...all('.top-nav a[href^="#"]')].map((a) => [a.getAttribute('href').slice(1), a]));
    const spy = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const link = links.get(e.target.id);
          if (e.isIntersecting) link?.setAttribute('aria-current', 'true');
          else link?.removeAttribute('aria-current');
        }
      },
      { rootMargin: '-35% 0px -60% 0px' },
    );
    for (const id of links.keys()) {
      const section = document.getElementById(id);
      if (section) spy.observe(section);
    }
  }

  // Rebote del corazón, punto que viaja al pedido y latido del total.
  const fly = (from) => {
    const to = document.getElementById('open-cart');
    if (!to || !from.width || !to.getBoundingClientRect().width || !Element.prototype.animate) return;
    const end = to.getBoundingClientRect(),
      dot = document.createElement('span');
    dot.className = 'fx-dot';
    dot.setAttribute('aria-hidden', 'true');
    document.body.append(dot);
    const x0 = from.left + from.width / 2,
      y0 = from.top + from.height / 2,
      x1 = end.left + 28,
      y1 = end.top + end.height / 2;
    dot.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(1)`, opacity: 1 },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 70}px) scale(1.15)`, opacity: 1, offset: 0.45 },
        { transform: `translate(${x1}px, ${y1}px) scale(.35)`, opacity: 0.4 },
      ],
      { duration: 620, easing: 'cubic-bezier(.4,.1,.3,1)' },
    ).onfinish = () => dot.remove();
  };
  document.addEventListener(
    'click',
    (e) => {
      if (calm.matches) return;
      const add = e.target.closest('[data-add]');
      if (add) {
        const from = add.getBoundingClientRect();
        // En la ficha abierta el diálogo tapa la barra del pedido: ahí basta con el aviso.
        if (!add.closest('dialog')) setTimeout(() => fly(from), 0);
      }
      const save = e.target.closest('[data-save]');
      if (save) {
        const id = save.dataset.save;
        setTimeout(() => all(`[data-save="${id}"][aria-pressed="true"]`).forEach((b) => b.classList.add('fx-pop')), 0);
      }
    },
    true,
  );
  const count = document.getElementById('cart-bar-count');
  if (count)
    new MutationObserver(() => {
      const button = document.getElementById('open-cart');
      button.classList.remove('fx-bump');
      void button.offsetWidth;
      button.classList.add('fx-bump');
    }).observe(count, { childList: true });

  // Foto a pantalla completa desde la ficha del producto.
  const zoom = document.getElementById('zoom-dialog');
  if (zoom) {
    const big = zoom.querySelector('img');
    document.addEventListener('click', (e) => {
      const trigger = e.target.closest('[data-zoom]');
      if (!trigger) return;
      const img = trigger.querySelector('img');
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      zoom.querySelector('figcaption').textContent = trigger.parentElement.querySelector('.image-label')?.textContent || '';
      zoom.showModal();
    });
    zoom.addEventListener('click', () => zoom.close());
    addEventListener('popstate', () => zoom.open && zoom.close());
  }
})();
