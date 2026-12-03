// NOVA VISUAL — interacciones de la web.
(function () {
  'use strict';

  // ---------- Galería de proyectos ----------
  var img = function (name) { return 'assets/img/' + name + '.webp'; };
  var PROJECTS = {
    brasa: {
      title: 'BRASA MADRID', cat: 'Restauración',
      desc: 'Dirección visual conceptual para una marca gastronómica.',
      imgs: [img('brasa-1'), img('brasa-2'), img('brasa-3'), img('brasa-4')]
    },
    iron: {
      title: 'IRON MADRID', cat: 'Fitness',
      desc: 'Una identidad visual cruda, humana y real para un espacio de entrenamiento.',
      imgs: [img('iron-1'), img('iron-2'), img('iron-3')]
    },
    homes: {
      title: 'NOVA HOMES', cat: 'Inmobiliaria',
      desc: 'Una propuesta limpia y sofisticada para presentar propiedades y marca.',
      imgs: [img('homes-1'), img('homes-2'), img('homes-3')]
    }
  };

  var modal = document.getElementById('modal');
  var mcat = document.getElementById('mcat');
  var mtitle = document.getElementById('mtitle');
  var mdesc = document.getElementById('mdesc');
  var gallery = document.getElementById('gallery');
  var galleryNav = document.getElementById('galleryNav');
  var galleryCount = document.getElementById('galleryCount');

  function openProject(id) {
    var p = PROJECTS[id];
    if (!p) return;
    mcat.textContent = p.cat;
    mtitle.textContent = p.title;
    mdesc.textContent = p.desc;
    gallery.innerHTML = p.imgs.map(function (src, i) {
      return '<img id="g' + i + '" src="' + src + '" alt="' + p.title + ' — imagen ' + (i + 1) + '">';
    }).join('');
    galleryNav.innerHTML = p.imgs.map(function (src, i) {
      return '<button type="button" class="' + (i === 0 ? 'active' : '') + '" data-gallery-index="' + i + '"><img src="' + src + '" alt=""></button>';
    }).join('');
    galleryCount.textContent = p.imgs.length + ' imágenes · Selección completa';
    modal.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeProject() {
    modal.classList.remove('open');
    document.body.style.overflow = '';
  }

  function showImage(i) {
    var el = document.getElementById('g' + i);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    Array.prototype.forEach.call(galleryNav.children, function (b, n) {
      b.classList.toggle('active', n === i);
    });
  }

  // Un único manejador por proyecto (los <button> ya funcionan con ratón, táctil y teclado).
  document.querySelectorAll('.project[data-project]').forEach(function (card) {
    card.addEventListener('click', function () { openProject(card.getAttribute('data-project')); });
  });
  galleryNav.addEventListener('click', function (e) {
    var b = e.target.closest('[data-gallery-index]');
    if (b) showImage(Number(b.getAttribute('data-gallery-index')));
  });
  modal.addEventListener('click', function (e) { if (e.target === modal) closeProject(); });
  modal.querySelector('.close').addEventListener('click', closeProject);
  modal.querySelector('.modalcta').addEventListener('click', closeProject);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeProject(); });

  // ---------- Escena 3D: sigue suavemente al ratón ----------
  var scene = document.getElementById('hero3d');
  if (scene && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    var tx = 0, ty = 0, cx = 0, cy = 0;
    window.addEventListener('mousemove', function (e) {
      if (window.innerWidth < 900) return;
      tx = (e.clientX / window.innerWidth - 0.5) * 10;
      ty = (e.clientY / window.innerHeight - 0.5) * 7;
    }, { passive: true });
    (function tick() {
      cx += (tx - cx) * 0.045;
      cy += (ty - cy) * 0.045;
      scene.style.transform = 'translate3d(' + cx + 'px,' + cy + 'px,0) rotateX(' + (-cy * 0.18) + 'deg) rotateY(' + (cx * 0.18) + 'deg)';
      requestAnimationFrame(tick);
    })();
  }

  var calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Menú en móvil ----------
  var menuBtn = document.querySelector('.menu-btn');
  var menu = document.getElementById('mobile-menu');
  function setMenu(open) {
    menuBtn.setAttribute('aria-expanded', String(open));
    menuBtn.setAttribute('aria-label', open ? 'Cerrar menú' : 'Abrir menú');
    menu.hidden = !open;
  }
  if (menuBtn && menu) {
    menuBtn.addEventListener('click', function () { setMenu(menu.hidden); });
    menu.addEventListener('click', function (e) { if (e.target.closest('a')) setMenu(false); });
    window.addEventListener('resize', function () { if (window.innerWidth > 900) setMenu(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
  }

  // ---------- Acabado de la escena: hielo, agua o aurora ----------
  // Cambia el color de brillo de toda la página (--glow) y avisa a la escena 3D.
  var finish = document.querySelectorAll('.finish [data-tint]');
  finish.forEach(function (b) {
    b.addEventListener('click', function () {
      var tint = b.getAttribute('data-tint');
      finish.forEach(function (o) { o.setAttribute('aria-pressed', String(o === b)); });
      document.body.setAttribute('data-tint', tint);
      window.dispatchEvent(new CustomEvent('nova:tint', { detail: tint }));
    });
  });

  // ---------- Cifras que cuentan al aparecer ----------
  var nums = document.querySelectorAll('.num[data-to]');
  function countUp(el) {
    var to = Number(el.getAttribute('data-to')) || 0;
    if (calm || to === 0) { el.textContent = to; return; }
    var t0 = null, dur = 900 + to * 90;
    (function step(now) {
      if (t0 === null) t0 = now;
      var k = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(step);
    })(performance.now());
  }
  if ('IntersectionObserver' in window) {
    nums.forEach(function (el) { el.textContent = '0'; });
    var numIO = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { countUp(en.target); numIO.unobserve(en.target); }
      });
    }, { threshold: 0.6 });
    nums.forEach(function (el) { numIO.observe(el); });
  }

  // ---------- La palabra gigante se queda atrás al hacer scroll ----------
  var giant = document.getElementById('giant');
  if (giant && !calm) {
    var ticking = false;
    window.addEventListener('scroll', function () {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(function () {
        var y = Math.min(window.scrollY, 900);
        giant.style.transform = 'translate3d(0,' + (y * 0.35) + 'px,0) scale(' + (1 + y / 4000) + ')';
        giant.style.opacity = String(1 - y / 1100);
        ticking = false;
      });
    }, { passive: true });
  }

  // ---------- Formulario: evita envíos dobles ----------
  var form = document.getElementById('contactForm');
  if (form) form.addEventListener('submit', function () {
    var button = form.querySelector('button[type="submit"]');
    if (button) { button.disabled = true; button.textContent = 'Enviando…'; }
  });
})();
