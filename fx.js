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

  // Rebote del corazón, la foto que viaja al pedido y latido del total.
  const fly = (from, photo) => {
    const bar = document.getElementById('open-cart');
    if (!bar || !from.width || !Element.prototype.animate) return;
    const end = bar.getBoundingClientRect();
    if (!end.width) return;
    const dot = document.createElement('img');
    dot.className = 'fx-fly';
    dot.alt = '';
    dot.setAttribute('aria-hidden', 'true');
    dot.src = photo;
    document.body.append(dot);
    const x0 = from.left + from.width / 2 - 32,
      y0 = from.top + from.height / 2 - 32,
      x1 = end.left + 20,
      y1 = end.top + end.height / 2 - 32;
    dot.animate(
      [
        { transform: `translate(${x0}px, ${y0}px) scale(.6) rotate(0deg)`, opacity: 0.6 },
        { transform: `translate(${(x0 + x1) / 2}px, ${Math.min(y0, y1) - 110}px) scale(1.25) rotate(8deg)`, opacity: 1, offset: 0.4 },
        { transform: `translate(${x1}px, ${y1}px) scale(.3) rotate(-6deg)`, opacity: 0.5 },
      ],
      { duration: 780, easing: 'cubic-bezier(.45,.05,.25,1)' },
    ).onfinish = () => dot.remove();
  };
  document.addEventListener(
    'click',
    (e) => {
      if (calm.matches) return;
      const add = e.target.closest('[data-add]');
      if (add) {
        const from = add.getBoundingClientRect(),
          photo = add.closest('.product')?.querySelector('img');
        // En las hojas abiertas el diálogo tapa la barra del pedido: ahí no hace falta.
        if (photo && !add.closest('dialog')) setTimeout(() => fly(from, photo.currentSrc || photo.src), 0);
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

  // ── Acabado: brasas en la portada, profundidad al mover el mouse y títulos que entran. ──
  if (!moves()) return;
  const hero = document.querySelector('.hero2');
  if (hero) {
    const canvas = document.createElement('canvas');
    canvas.className = 'hero-embers';
    canvas.setAttribute('aria-hidden', 'true');
    hero.append(canvas);
    const ctx = canvas.getContext('2d');
    let w = 0,
      h = 0,
      dots = [],
      frame = 0,
      visible = true;
    const spawn = (anywhere) => ({
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : h + 10,
      r: 0.6 + Math.random() * 2.2,
      v: 0.15 + Math.random() * 0.45,
      drift: (Math.random() - 0.5) * 0.25,
      a: 0.2 + Math.random() * 0.6,
      t: Math.random() * 6.3,
    });
    const size = () => {
      const ratio = Math.min(devicePixelRatio || 1, 2);
      w = hero.clientWidth;
      h = hero.clientHeight;
      canvas.width = w * ratio;
      canvas.height = h * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      dots = Array.from({ length: Math.min(70, Math.round(w / 18)) }, () => spawn(true));
    };
    const draw = () => {
      frame = 0;
      if (!visible || document.hidden || calm.matches) return;
      ctx.clearRect(0, 0, w, h);
      for (let i = 0; i < dots.length; i++) {
        const d = dots[i];
        d.y -= d.v;
        d.t += 0.02;
        d.x += d.drift + Math.sin(d.t) * 0.12;
        if (d.y < -10) dots[i] = spawn(false);
        const glow = d.a * (0.65 + 0.35 * Math.sin(d.t * 2));
        ctx.fillStyle = `rgba(240,196,132,${glow * 0.18})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 4, 0, 6.3);
        ctx.fill();
        ctx.fillStyle = `rgba(255,222,170,${glow})`;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r * 0.8, 0, 6.3);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };
    const wake = () => {
      if (!frame) frame = requestAnimationFrame(draw);
    };
    size();
    addEventListener('resize', size, { passive: true });
    document.addEventListener('visibilitychange', wake);
    new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    }).observe(hero);
  }

  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    const visual = document.querySelector('.hero2-visual');
    hero?.addEventListener('pointermove', (e) => {
      const r = hero.getBoundingClientRect();
      visual?.querySelectorAll('.hero2-card').forEach((c) => {
        c.style.setProperty('--px', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        c.style.setProperty('--py', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
    });
    // Las fichas se inclinan y una luz sigue al cursor.
    document.addEventListener('pointermove', (e) => {
      const card = e.target.closest?.('.product');
      if (!card) return;
      const r = card.getBoundingClientRect(),
        x = (e.clientX - r.left) / r.width,
        y = (e.clientY - r.top) / r.height;
      card.style.setProperty('--mx', `${(x * 100).toFixed(1)}%`);
      card.style.setProperty('--my', `${(y * 100).toFixed(1)}%`);
      card.style.setProperty('--rx', `${((0.5 - y) * 5).toFixed(2)}deg`);
      card.style.setProperty('--ry', `${((x - 0.5) * 6).toFixed(2)}deg`);
    });
  }

  // Se observa el contenedor: el título está transparente hasta que entra.
  const titles = new Map();
  const titleSpy = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        titles.get(e.target).classList.add('in');
        titleSpy.unobserve(e.target);
      }
    },
    { threshold: 0.15 },
  );
  all('main section h2').forEach((h2) => {
    h2.classList.add('fx-title');
    titles.set(h2.parentElement, h2);
    titleSpy.observe(h2.parentElement);
  });

  // Al cambiar de categoría o filtro, la carta entra de nuevo.
  const menuBox = document.getElementById('menu-content');
  document.addEventListener('click', (e) => {
    if (!menuBox || !e.target.closest('[data-category],[data-price],[data-sub],[data-suggest]')) return;
    menuBox.classList.remove('fx-swap');
    void menuBox.offsetWidth;
    menuBox.classList.add('fx-swap');
  });
})();
