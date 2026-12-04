// NOVA VISUAL — interacciones.
// Un único bucle de scroll (requestAnimationFrame) alimenta todo lo que depende
// del desplazamiento: escena 3D, manifiesto, tarjetas apiladas, sectores,
// proceso, barra de progreso y parallax de imágenes. No se bloquea el scroll
// nativo en ningún momento.

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const mq = q => window.matchMedia(q);
const reduced = mq('(prefers-reduced-motion: reduce)').matches;
const fine = mq('(hover: hover) and (pointer: fine)').matches;
const root = document.documentElement;
// Las animaciones de entrada solo se activan si este archivo se ha cargado bien:
// si fallara, todo el contenido queda visible.
root.classList.add('js-ready');
let vw = innerWidth, vh = innerHeight;

/* ------------------------------------------------------------------ */
/* Texto partido en palabras (entradas tipográficas)                   */
/* ------------------------------------------------------------------ */
function splitWords(el, cls) {
  let i = 0;
  const walk = node => {
    Array.from(node.childNodes).forEach(ch => {
      if (ch.nodeType === 3) {
        const frag = document.createDocumentFragment();
        ch.textContent.split(/(\s+)/).forEach(part => {
          if (!part) return;
          if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
          frag.appendChild(cls(part, i++));
        });
        node.replaceChild(frag, ch);
      } else if (ch.nodeType === 1) walk(ch);
    });
  };
  el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());
  walk(el);
  Array.from(el.children).forEach(c => c.setAttribute('aria-hidden', 'true'));
  return i;
}
$$('[data-split]').forEach(el => splitWords(el, (word, i) => {
  const w = document.createElement('span'); w.className = 'w';
  const wi = document.createElement('span'); wi.className = 'wi'; wi.style.setProperty('--wi', i);
  wi.textContent = word; w.appendChild(wi); return w;
}));

const manifesto = $('[data-words]');
let mWords = [];
if (manifesto) {
  const hl = /^(Construimos|presencia\.)$/;
  splitWords(manifesto, word => {
    const s = document.createElement('span'); s.className = 'mw' + (hl.test(word) ? ' hl' : ''); s.textContent = word; return s;
  });
  mWords = $$('.mw', manifesto);
}

/* ------------------------------------------------------------------ */
/* Apariciones al entrar en pantalla                                   */
/* ------------------------------------------------------------------ */
const revealIO = new IntersectionObserver(entries => {
  entries.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-in'); revealIO.unobserve(en.target); } });
}, { rootMargin: '0px 0px -8% 0px', threshold: .12 });
const hero = $('.hero');
$$('[data-reveal],[data-split],.project').forEach(el => {
  if (hero && hero.contains(el)) return;
  revealIO.observe(el);
});
// La portada entra como una secuencia de cine al cargar.
// Si se está viendo la intro, la portada espera a que se abra el portal.
const introEl = $('#intro');
let introState = root.classList.contains('has-intro') && introEl ? 'playing' : 'none';
let heroShown = false;
function revealHero(delay) {
  if (heroShown || !hero) return;
  heroShown = true;
  setTimeout(() => $$('[data-reveal],[data-split]', hero).forEach(el => el.classList.add('is-in')), delay);
}
if (introState === 'none') requestAnimationFrame(() => revealHero(reduced ? 0 : 250));

/* ------------------------------------------------------------------ */
/* Cifras que cuentan                                                  */
/* ------------------------------------------------------------------ */
const numIO = new IntersectionObserver(entries => {
  entries.forEach(en => {
    if (!en.isIntersecting) return;
    numIO.unobserve(en.target);
    const el = en.target, to = Number(el.dataset.to) || 0;
    if (reduced || !to) { el.textContent = to; return; }
    const dur = 1100 + to * 90; let t0;
    const step = now => {
      t0 ??= now;
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = Math.round(to * (1 - Math.pow(1 - k, 4)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}, { threshold: .6 });
$$('.num[data-to]').forEach(el => { if (!reduced) el.textContent = '0'; numIO.observe(el); });

/* ------------------------------------------------------------------ */
/* Navegación: fondo, ocultación al bajar, sección actual, progreso    */
/* ------------------------------------------------------------------ */
const nav = $('#nav');
const progress = $('#progress');
let lastY = scrollY;

/* ------------------------------------------------------------------ */
/* Menú a pantalla completa                                            */
/* ------------------------------------------------------------------ */
const menuBtn = $('.menu-btn');
const menu = $('#menu');
let menuOpen = false;
function setMenu(open, focusBack = true) {
  if (open === menuOpen) return;
  menuOpen = open;
  menuBtn.setAttribute('aria-expanded', String(open));
  $('.menu-label', menuBtn).textContent = open ? 'Cerrar' : 'Menú';
  if (open) {
    menu.hidden = false;
    document.body.classList.add('is-locked');
    nav.classList.remove('is-hidden');
    requestAnimationFrame(() => requestAnimationFrame(() => menu.classList.add('is-open')));
    setTimeout(() => $('a', menu).focus({ preventScroll: true }), 300);
  } else {
    menu.classList.remove('is-open');
    document.body.classList.remove('is-locked');
    setTimeout(() => { if (!menuOpen) menu.hidden = true; }, reduced ? 0 : 800);
    if (focusBack) menuBtn.focus({ preventScroll: true });
  }
}
menuBtn.addEventListener('click', () => setMenu(!menuOpen));
menu.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false, false); });
document.addEventListener('keydown', e => {
  if (!menuOpen) return;
  if (e.key === 'Escape') setMenu(false);
  if (e.key === 'Tab') {
    const items = [menuBtn, ...$$('a', menu)];
    const i = items.indexOf(document.activeElement);
    if (e.shiftKey && i <= 0) { e.preventDefault(); items[items.length - 1].focus(); }
    else if (!e.shiftKey && i === items.length - 1) { e.preventDefault(); items[0].focus(); }
  }
});
addEventListener('resize', () => { if (innerWidth > 1100 && menuOpen) setMenu(false, false); });

/* ------------------------------------------------------------------ */
/* Material de la escena: hielo, agua, aurora                          */
/* ------------------------------------------------------------------ */
let nova = null;
const tintBtns = $$('.finish [data-tint]');
function applyTint(t, save) {
  if (t === 'hielo') delete root.dataset.tint; else root.dataset.tint = t;
  tintBtns.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tint === t)));
  if (save) { try { localStorage.setItem('nova-tint', t); } catch (e) { /* modo privado */ } }
  nova && nova.setTint(t);
}
const initialTint = root.dataset.tint || 'hielo';
applyTint(initialTint, false);
tintBtns.forEach(b => b.addEventListener('click', () => { applyTint(b.dataset.tint, true); nova && nova.pulse(); }));

/* ------------------------------------------------------------------ */
/* Escena 3D: carga progresiva                                         */
/* ------------------------------------------------------------------ */
const stage = $('#stage');
const canvas = $('#nova3d');
const heroTop = $('.hero-top'), heroBottom = $('.hero-bottom');
function heroBox() {
  if (!heroTop || !heroBottom) return { x: 0, y: 0, w: vw, h: vh };
  const top = heroTop.getBoundingClientRect().bottom + scrollY;
  const bottom = heroBottom.getBoundingClientRect().top + scrollY;
  const wide = vw > 1100;
  // En escritorio el objeto ocupa el centro y desborda un poco sobre el titular.
  const gap = bottom - top;
  const extra = wide ? Math.min(40, vh * .04) : Math.max(40, Math.min(160, 300 - gap));
  // En móvil la zona crece hacia arriba y hacia abajo: el centro queda entre etiqueta y titular.
  return wide ? { x: 0, y: top, w: vw, h: gap + extra } : { x: 0, y: top - extra * .45, w: vw, h: Math.max(220, gap + extra) };
}
// Tarjeta gráfica: sin WebGL, o con WebGL por software (equipos sin aceleración,
// controladores antiguos en Windows…), se queda la versión estática.
// ?gl=1 fuerza la escena (solo para pruebas).
const GPU = (() => {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return { ok: false };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    const ext = gl.getExtension('WEBGL_lose_context'); ext && ext.loseContext();
    const soft = /swiftshader|basic render|llvmpipe|softpipe|software/i.test(name);
    const weak = /intel|mali-[gt]?[0-7]\d?\b|adreno[^\d]*[3-5]\d\d|powervr/i.test(name);
    return { ok: !soft || /[?&]gl=1/.test(location.search), weak, name };
  } catch (e) { return { ok: false }; }
})();
function webglOK() { return GPU.ok; }
async function startScene() {
  const conn = navigator.connection || {};
  if (!canvas || conn.saveData || !webglOK()) return;
  const mobile = mq('(max-width: 760px)').matches || mq('(pointer: coarse)').matches;
  const quality = (mobile || GPU.weak || (navigator.deviceMemory && navigator.deviceMemory <= 4) || (navigator.hardwareConcurrency || 8) <= 4) ? 'low' : 'high';
  try {
    if (document.fonts && document.fonts.load) await Promise.race([document.fonts.load('800 100px "Inter Tight"'), new Promise(r => setTimeout(r, 1500))]);
    const mod = await import('./hero3d.js?v=20261204j');
    nova = mod.createNova({ canvas, quality, reduced, hold: introState === 'playing' });
    if (!nova) return;
    nova.setTint(root.dataset.tint || 'hielo');
    nova.layout(heroBox());
    onScroll(true);
    requestAnimationFrame(() => { stage.classList.add('is-live'); root.classList.add('has-3d'); document.dispatchEvent(new Event('nova:layout')); });
    canvas.addEventListener('nova:lost', () => { stage.classList.remove('is-live'); root.classList.remove('has-3d'); nova = null; document.dispatchEvent(new Event('nova:layout')); });
  } catch (err) {
    console.warn('NOVA: escena 3D no disponible', err);
  }
}
// Se carga cuando el navegador está libre: la portada ya es visible con el póster.
const kick = () => ('requestIdleCallback' in window ? requestIdleCallback(startScene, { timeout: 900 }) : setTimeout(startScene, 200));

/* ------------------------------------------------------------------ */
/* Órbita de redes: satélites de cristal alrededor de la cinta          */
/* ------------------------------------------------------------------ */
const orbit = $('#orbit');
if (orbit && hero) {
  const sats = $$('.sat', orbit);
  const ring = $('.orbit-ring', orbit);
  const O = { cx: 0, cy: 0, rx: 300, ry: 90, tilt: -.21, ang: 0, speed: .16, target: .16, px: 0, py: 0, on: true, raf: 0, last: 0 };
  const placeOrbit = () => {
    const b = heroBox();
    const hr = hero.getBoundingClientRect();
    const top = hr.top + scrollY;
    const wide = vw > 760;
    O.cx = b.x + b.w / 2;
    O.cy = b.y + b.h / 2 - top;
    // Con la escena 3D, los iconos viajan sobre el anillo de cristal que rodea el medallón
    const g = nova && nova.orbitPx && nova.orbitPx();
    if (g) {
      O.rx = g.r; O.ry = g.r * Math.sin(g.incl); O.tilt = -g.roll; O.coin = g.coin;
    } else {
      O.rx = wide ? Math.min(b.w * .3, b.h * .95, 460) : Math.min(vw / 2 - 34, 190);
      O.ry = O.rx * (wide ? .3 : .34);
      O.tilt = wide ? -.21 : -.16;
      const po = $('.poster-orb');
      O.coin = po ? po.offsetWidth / 2 : 0;
    }
    orbit.style.setProperty('--ox', O.cx + 'px');
    orbit.style.setProperty('--oy', O.cy + 'px');
    orbit.style.setProperty('--orx', O.rx + 'px');
    orbit.style.setProperty('--ory', O.ry + 'px');
    orbit.style.setProperty('--otilt', (O.tilt * 180 / Math.PI).toFixed(2) + 'deg');
  };
  const draw = () => {
    const n = sats.length, c = Math.cos(O.tilt), sn = Math.sin(O.tilt);
    sats.forEach((el, i) => {
      const a = O.ang + i * Math.PI * 2 / n;
      const x = Math.cos(a) * O.rx, y = Math.sin(a) * O.ry;
      const front = (Math.sin(a) + 1) / 2; // 1 = delante (abajo), 0 = detrás (arriba)
      const X = O.cx + x * c - y * sn + O.px * (8 + front * 14);
      const Y = O.cy + x * sn + y * c + O.py * (6 + front * 10);
      const sc = .66 + front * .56;
      el.style.transform = `translate3d(${X.toFixed(1)}px,${Y.toFixed(1)}px,0) scale(${sc.toFixed(3)})`;
      // detrás del medallón: se ocultan tras su volumen (y reaparecen al salir por el otro lado)
      let hide = 0;
      if (front < .5 && O.coin && el !== document.activeElement) {
        const d = Math.hypot(X - O.cx, Y - O.cy), half = (el.firstElementChild.offsetWidth || 60) * sc / 2;
        hide = Math.min(1, Math.max(0, (O.coin + half * .6 - d) / (half * 1.2)));
      }
      el.style.opacity = ((.35 + front * .65) * (1 - hide)).toFixed(3);
      el.style.visibility = hide > .98 ? 'hidden' : '';
      el.style.filter = front < .45 ? `blur(${((.45 - front) * 4).toFixed(2)}px)` : 'none';
      el.style.zIndex = front > .5 ? 2 : 1;
    });
    ring.style.setProperty('--oa', ((O.ang * 180 / Math.PI + 90) % 360).toFixed(1) + 'deg');
  };
  const tick = now => {
    O.raf = requestAnimationFrame(tick);
    const dt = Math.min((now - (O.last || now)) / 1000, .05);
    O.last = now;
    O.speed += (O.target - O.speed) * Math.min(1, dt * 3);
    O.ang += O.speed * dt;
    draw();
  };
  const run = on => {
    on = on && !reduced && !document.hidden;
    if (on && !O.raf) { O.last = 0; O.raf = requestAnimationFrame(tick); }
    if (!on && O.raf) { cancelAnimationFrame(O.raf); O.raf = 0; }
  };
  // Al pasar por encima (o con el teclado) la órbita se frena para poder pulsar
  sats.forEach(el => {
    el.addEventListener('pointerenter', () => (O.target = 0));
    el.addEventListener('pointerleave', () => (O.target = .16));
    el.addEventListener('focus', () => { O.target = 0; O.speed = 0; });
    el.addEventListener('blur', () => (O.target = .16));
  });
  if (fine) hero.addEventListener('pointermove', e => { O.px = e.clientX / vw * 2 - 1; O.py = e.clientY / vh * 2 - 1; if (reduced) draw(); }, { passive: true });
  new IntersectionObserver(([en]) => { O.on = en.isIntersecting; run(O.on); }).observe(hero);
  document.addEventListener('visibilitychange', () => run(O.on));
  addEventListener('resize', () => { placeOrbit(); draw(); });
  document.addEventListener('nova:layout', () => { placeOrbit(); draw(); });
  O.ang = -Math.PI / 2 + .6;
  placeOrbit();
  draw();
  run(true);
  if (document.fonts) document.fonts.ready.then(() => { placeOrbit(); draw(); });
}

/* ------------------------------------------------------------------ */
/* Intro de entrada (solo la primera visita; ver el script del <head>) */
/* ------------------------------------------------------------------ */
function endIntro() {
  if (introState === 'done') return;
  introState = 'done';
  root.classList.remove('has-intro');
  root.style.overflow = '';
  if (introEl && introEl.isConnected) introEl.remove();
  revealHero(0);
  if (nova) nova.reveal(); else kick();
}
if (introState === 'playing') {
  import('./intro.js?v=20261204j').then(m => m.runIntro({
    el: introEl,
    tint: root.dataset.tint || 'hielo',
    onReveal() { introState = 'revealed'; revealHero(60); nova && nova.reveal(); },
    onDone: endIntro
  })).catch(endIntro);
  // Red de seguridad: pase lo que pase, la intro no bloquea la web
  setTimeout(endIntro, 9000);
} else if (canvas) { if (document.readyState === 'complete') kick(); else addEventListener('load', kick, { once: true }); }

// Tocar la portada agita el líquido
hero && hero.addEventListener('pointerdown', e => { if (!e.target.closest('a,button')) nova && nova.pulse(); });

/* ------------------------------------------------------------------ */
/* Bucle de scroll                                                     */
/* ------------------------------------------------------------------ */
const track = $('.manifesto-track');
const cards = $$('.stack .card');
const cardIns = cards.map(c => $('.card-in', c));
const services = $('#servicios');
const sectorItems = $$('.sector-list li');
const steps = $('#steps');
const stepItems = $$('.step');
const projectsMedia = $$('.project-media img');
let ticking = false, stageOn = true;
const navMark = $('.nav .mark');

function onScroll(force) {
  if (ticking && !force) return;
  ticking = true;
  requestAnimationFrame(() => {
    ticking = false;
    const y = scrollY;
    const max = document.documentElement.scrollHeight - vh;
    progress && progress.style.setProperty('--p', max > 0 ? (y / max).toFixed(4) : 0);
    // La insignia de la navegación gira con el scroll, como un disco
    navMark && navMark.style.setProperty('--spin', (y * .045).toFixed(1) + 'deg');

    // Navegación
    nav.classList.toggle('is-solid', y > 30);
    if (!menuOpen) {
      if (y > vh * .7 && y > lastY + 6) nav.classList.add('is-hidden');
      else if (y < lastY - 6 || y < vh * .5) nav.classList.remove('is-hidden');
    }
    lastY = y;

    // Portada y manifiesto → escena 3D
    const heroP = hero ? clamp(y / (hero.offsetHeight || vh)) : 1;
    let storyP = 0, stageO = 1;
    if (track) {
      const r = track.getBoundingClientRect();
      storyP = clamp((vh - r.top) / (r.height));
      // Manifiesto: palabras que se encienden
      const k = clamp((-r.top + vh * .25) / (r.height - vh * .8));
      const on = Math.round(k * mWords.length * 1.08);
      mWords.forEach((w, i) => w.classList.toggle('on', i < on));
      stageO = clamp((r.bottom - vh * .35) / (vh * .5));
    }
    if (stage) {
      stage.style.setProperty('--stage-o', stageO.toFixed(3));
      const visible = stageO > .001;
      if (visible !== stageOn) {
        stageOn = visible;
        stage.style.setProperty('--stage-v', visible ? 'visible' : 'hidden');
        nova && nova.setActive(visible);
      }
    }
    nova && nova.setScroll(heroP, storyP);

    // Tarjetas de servicios apiladas
    if (!reduced && services) {
      const sr = services.getBoundingClientRect();
      if (sr.top < vh && sr.bottom > 0) {
        cards.forEach((c, i) => {
          const next = cards[i + 1];
          if (!next) return;
          const ct = c.getBoundingClientRect().top;
          const nt = next.getBoundingClientRect().top;
          const k = clamp(1 - (nt - ct) / (cardIns[i].offsetHeight || 1));
          cardIns[i].style.setProperty('--s', (1 - k * .07).toFixed(4));
          cardIns[i].style.setProperty('--b', (1 - k * .55).toFixed(4));
        });
      }
    }

    // Sectores: se ilumina el que cruza el centro
    sectorItems.forEach(li => {
      const r = li.getBoundingClientRect();
      const c = r.top + r.height / 2;
      li.classList.toggle('on', c > vh * .3 && c < vh * .7);
    });

    // Proceso: la línea avanza con el scroll
    if (steps) {
      const r = steps.getBoundingClientRect();
      const p = clamp((vh * .7 - r.top) / (r.height + vh * .1));
      steps.style.setProperty('--p', p.toFixed(4));
      stepItems.forEach((s, i) => s.classList.toggle('on', p > i / stepItems.length + .02));
    }

    // Parallax interior de las imágenes de proyectos
    if (!reduced) projectsMedia.forEach(img => {
      const r = img.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      const off = (r.top + r.height / 2 - vh / 2) / vh;
      img.style.setProperty('--py', (off * -4).toFixed(2) + '%');
    });
  });
}
addEventListener('scroll', () => onScroll(), { passive: true });
let rzT;
addEventListener('resize', () => {
  clearTimeout(rzT);
  rzT = setTimeout(() => {
    const changedW = innerWidth !== vw;
    vw = innerWidth; vh = innerHeight;
    // En móvil la barra del navegador cambia la altura: solo se recoloca si cambia el ancho.
    if (nova && (changedW || fine)) { nova.layout(heroBox()); document.dispatchEvent(new Event('nova:layout')); }
    onScroll(true);
  }, 120);
});
onScroll(true);

/* ------------------------------------------------------------------ */
/* Animaciones CSS de las tarjetas: solo cuando se ven                 */
/* ------------------------------------------------------------------ */
const cardIO = new IntersectionObserver(es => es.forEach(en => en.target.classList.toggle('in-view', en.isIntersecting)), { rootMargin: '10% 0px' });
$$('.card,.door,.room-art,.room-next-art').forEach(c => cardIO.observe(c));

/* ------------------------------------------------------------------ */
/* Puntero: cursor propio, botones magnéticos, luz en tarjetas         */
/* ------------------------------------------------------------------ */
if (fine) {
  root.classList.add('has-cursor');
  const cur = $('.cursor'), ring = $('.cursor-ring'), dot = $('.cursor-dot'), label = $('.cursor-label');
  let mx = -100, my = -100, rx = -100, ry = -100, cRaf = 0;
  const run = () => {
    rx += (mx - rx) * (reduced ? 1 : .2);
    ry += (my - ry) * (reduced ? 1 : .2);
    ring.style.transform = `translate3d(${rx}px,${ry}px,0)`;
    cRaf = Math.abs(mx - rx) + Math.abs(my - ry) > .3 ? requestAnimationFrame(run) : 0;
  };
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    mx = e.clientX; my = e.clientY;
    dot.style.transform = `translate3d(${mx}px,${my}px,0)`;
    cur.classList.remove('is-hidden');
    if (!cRaf) cRaf = requestAnimationFrame(run);
  }, { passive: true });
  document.addEventListener('pointerleave', () => cur.classList.add('is-hidden'));
  document.addEventListener('pointerover', e => {
    const t = e.target;
    const lab = t.closest('[data-cursor]');
    const txt = t.closest('input,textarea,select');
    cur.classList.toggle('is-label', !!lab);
    label.textContent = lab ? lab.dataset.cursor : '';
    cur.classList.toggle('is-text', !!txt);
    cur.classList.toggle('is-link', !lab && !txt && !!t.closest('a,button,label'));
  });

  if (!reduced) {
    $$('[data-magnetic]').forEach(el => {
      const strength = el.classList.contains('btn-sm') ? .25 : .32;
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
        el.style.transition = 'transform .15s linear';
        el.style.transform = `translate(${dx * strength}px,${dy * strength * 1.2}px)`;
      });
      el.addEventListener('pointerleave', () => {
        el.style.transition = 'transform .8s cubic-bezier(.16,1,.3,1)';
        el.style.transform = '';
      });
    });

    $$('[data-tilt]').forEach(el => {
      const art = $('.obj', el);
      el.addEventListener('pointermove', e => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
        if (art) art.parentElement.style.transform = `translate3d(${(px - .5) * 26}px,${(py - .5) * 20}px,0) rotateY(${(px - .5) * 14}deg) rotateX(${(.5 - py) * 12}deg)`;
      });
      el.addEventListener('pointerleave', () => { if (art) art.parentElement.style.transform = ''; });
    });
  }

  $$('.project-media').forEach(m => m.addEventListener('pointermove', e => {
    const r = m.getBoundingClientRect();
    m.style.setProperty('--mx', (e.clientX - r.left) + 'px');
    m.style.setProperty('--my', (e.clientY - r.top) + 'px');
  }));

  // La luz de la portada sigue al puntero
  hero && hero.addEventListener('pointermove', e => {
    hero.style.setProperty('--hx', (e.clientX / innerWidth * 100).toFixed(1) + '%');
    hero.style.setProperty('--hy', (e.clientY / innerHeight * 100).toFixed(1) + '%');
  }, { passive: true });

  const footer = $('.footer-word');
  footer && footer.addEventListener('pointermove', e => {
    const r = footer.getBoundingClientRect();
    footer.style.setProperty('--mx', ((e.clientX - r.left) / r.width * 100).toFixed(1) + '%');
    footer.style.setProperty('--my', ((e.clientY - r.top) / r.height * 100).toFixed(1) + '%');
  });
}

/* ------------------------------------------------------------------ */
/* Proyectos: vista a pantalla completa con transición desde la tarjeta */
/* ------------------------------------------------------------------ */
const img = (n, w, h) => ({ src: `assets/img/${n}.webp`, w, h });
const PROJECTS = {
  brasa: { title: 'BRASA MADRID', cat: 'Restauración · Concepto', desc: 'Dirección visual conceptual para una marca gastronómica.', imgs: [img('brasa-1', 1200, 1200), img('brasa-2', 1200, 1200), img('brasa-3', 1200, 1200), img('brasa-4', 1200, 1200)] },
  iron: { title: 'IRON MADRID', cat: 'Fitness · Concepto', desc: 'Una identidad visual cruda, humana y real para un espacio de entrenamiento.', imgs: [img('iron-1', 1200, 1200), img('iron-2', 1200, 1200), img('iron-3', 1200, 1141)] },
  homes: { title: 'NOVA HOMES', cat: 'Inmobiliaria · Concepto', desc: 'Una propuesta limpia y sofisticada para presentar propiedades y marca.', imgs: [img('homes-1', 1200, 1141), img('homes-2', 1200, 1141), img('homes-3', 1200, 1141)] }
};
const caseEl = $('#case');
if (caseEl) {
  const ORDER = Object.keys(PROJECTS);
  const caseScroll = $('#caseScroll'), gallery = $('#caseGallery');
  let current = null, opener = null, pushed = false, closing = false;
  const galleryIO = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { en.target.classList.add('is-in'); galleryIO.unobserve(en.target); } }), { root: caseScroll, threshold: .08 });

  function fillCase(id) {
    const p = PROJECTS[id];
    current = id;
    $('#caseCat').textContent = p.cat;
    $('#case-title').textContent = p.title;
    $('#caseDesc').textContent = p.desc;
    $('#caseMeta').textContent = `${p.imgs.length} imágenes · Selección completa`;
    gallery.innerHTML = p.imgs.map((im, i) =>
      `<figure><img src="${im.src}" width="${im.w}" height="${im.h}" alt="${p.title} — imagen ${i + 1} de ${p.imgs.length}" ${i > 1 ? 'loading="lazy"' : ''} decoding="async"></figure>`).join('');
    $$('figure', gallery).forEach(f => galleryIO.observe(f));
    const next = ORDER[(ORDER.indexOf(id) + 1) % ORDER.length];
    $('#caseNextName').textContent = PROJECTS[next].title;
    caseScroll.scrollTop = 0;
  }
  function insetsFrom(el) {
    const r = el ? el.getBoundingClientRect() : { top: vh / 2, left: vw / 2, right: vw / 2, bottom: vh / 2 };
    caseEl.style.setProperty('--ct', Math.max(0, r.top) + 'px');
    caseEl.style.setProperty('--cl', Math.max(0, r.left) + 'px');
    caseEl.style.setProperty('--cr', Math.max(0, vw - r.right) + 'px');
    caseEl.style.setProperty('--cb', Math.max(0, vh - r.bottom) + 'px');
  }
  function openCase(id, from, push) {
    if (!PROJECTS[id]) return;
    if (current && !caseEl.hidden && !closing) { fillCase(id); return; }
    if (closing) return;
    opener = from || null;
    fillCase(id);
    insetsFrom(from && $('.project-media', from));
    caseEl.hidden = false;
    document.body.classList.add('is-locked');
    void caseEl.offsetWidth;
    caseEl.classList.add('is-open');
    if (push) { history.pushState({ nova: id }, '', '#proyecto-' + id); pushed = true; }
    setTimeout(() => $('.case-close').focus({ preventScroll: true }), reduced ? 0 : 450);
  }
  function closeCase(after) {
    if (caseEl.hidden || closing) return;
    closing = true;
    const card = opener || $(`.project[data-project="${current}"]`);
    const media = card && $('.project-media', card);
    const r = media && media.getBoundingClientRect();
    insetsFrom(r && r.bottom > 0 && r.top < vh ? media : null);
    caseEl.classList.remove('is-open');
    document.body.classList.remove('is-locked');
    const done = () => { closing = false; caseEl.hidden = true; current = null; card && card.focus({ preventScroll: true }); after && after(); };
    reduced ? done() : setTimeout(done, 900);
  }
  function requestClose(after) {
    if (pushed && history.state && history.state.nova) { pushed = false; history.back(); closeCase(after); }
    else { closeCase(after); history.replaceState(null, '', location.pathname + location.search); }
  }
  $$('.project[data-project]').forEach(card => card.addEventListener('click', e => {
    e.preventDefault();
    openCase(card.dataset.project, card, true);
  }));
  $('.case-close').addEventListener('click', () => requestClose());
  $('#caseNext').addEventListener('click', () => {
    const next = ORDER[(ORDER.indexOf(current) + 1) % ORDER.length];
    caseScroll.style.opacity = '0';
    setTimeout(() => {
      fillCase(next);
      if (pushed) history.replaceState({ nova: next }, '', '#proyecto-' + next);
      opener = $(`.project[data-project="${next}"]`);
      caseScroll.style.transition = 'opacity .5s'; caseScroll.style.opacity = '1';
      $('.case-close').focus({ preventScroll: true });
    }, reduced ? 0 : 250);
  });
  addEventListener('popstate', () => {
    const m = location.hash.match(/^#proyecto-(\w+)/);
    if (m && PROJECTS[m[1]]) openCase(m[1], $(`.project[data-project="${m[1]}"]`), false);
    else if (!caseEl.hidden) { pushed = false; closeCase(); }
  });
  document.addEventListener('keydown', e => {
    if (caseEl.hidden) return;
    if (e.key === 'Escape') requestClose();
    if (e.key === 'Tab') {
      const f = $$('button,a[href]', caseEl);
      const i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && i === f.length - 1) { e.preventDefault(); f[0].focus(); }
    }
  });
  // Enlace directo a un proyecto (novavisual.es/trabajos.html#proyecto-brasa)
  const deep = location.hash.match(/^#proyecto-(\w+)/);
  if (deep && PROJECTS[deep[1]]) openCase(deep[1], null, false);
}

/* ------------------------------------------------------------------ */
/* Formulario (FormSubmit): validación en español y sin envíos dobles   */
/* ------------------------------------------------------------------ */
const form = $('#contactForm');
if (form) {
  form.noValidate = true;
  const pickBoxes = $$('#pick input');
  const services = $('#f-servicios');
  const syncServices = () => { services.value = pickBoxes.filter(b => b.checked).map(b => b.value).join(', '); };
  pickBoxes.forEach(b => b.addEventListener('change', syncServices));
  const pre = new URLSearchParams(location.search).get('servicio');
  const preBox = pre && pickBoxes.find(b => b.value === pre);
  if (preBox) { preBox.checked = true; syncServices(); }

  const rules = [
    ['f-nombre', 'e-nombre', el => el.value.trim() ? '' : 'Escribe tu nombre.'],
    ['f-email', 'e-email', el => !el.value.trim() ? 'Escribe tu email.' : (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(el.value.trim()) ? '' : 'Revisa el email: parece incompleto.')],
    ['f-mensaje', 'e-mensaje', el => el.value.trim().length >= 5 ? '' : 'Cuéntanos brevemente qué necesitas.'],
    ['f-privacidad', 'e-privacidad', el => el.checked ? '' : 'Necesitamos tu conformidad con la política de privacidad.']
  ].map(([f, e, test]) => ({ el: document.getElementById(f), err: document.getElementById(e), test }));
  const check = r => {
    const msg = r.test(r.el);
    r.err.textContent = msg;
    r.el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    const field = r.el.closest('.field'); field && field.classList.toggle('is-bad', !!msg);
    return !msg;
  };
  rules.forEach(r => {
    r.el.addEventListener('blur', () => { if (r.el.value || r.el.type === 'checkbox') check(r); });
    r.el.addEventListener('input', () => { if (r.el.getAttribute('aria-invalid') === 'true') check(r); });
    r.el.addEventListener('change', () => { if (r.el.type === 'checkbox') check(r); });
  });
  form.addEventListener('submit', e => {
    const bad = rules.filter(r => !check(r));
    if (bad.length) { e.preventDefault(); bad[0].el.focus(); return; }
    syncServices();
    const btn = $('button[type="submit"]', form);
    btn.disabled = true;
    $('span', btn).textContent = 'Enviando…';
  });
  // Si el visitante vuelve atrás desde FormSubmit, el botón vuelve a estar activo.
  addEventListener('pageshow', () => {
    const btn = $('button[type="submit"]', form);
    btn.disabled = false; $('span', btn).textContent = 'Solicitar propuesta';
  });
}

/* ------------------------------------------------------------------ */
/* Puertas de la portada: aparecen escalonadas al entrar en pantalla   */
/* ------------------------------------------------------------------ */
const doorList = $('.door-list');
if (doorList) {
  const io = new IntersectionObserver(([en]) => { if (en.isIntersecting) { doorList.classList.add('is-in'); io.disconnect(); } }, { threshold: .12 });
  io.observe(doorList);
}

/* ------------------------------------------------------------------ */
/* Transición entre salas: el cristal se abre desde el punto pulsado,  */
/* aparece el nombre de la sala y la página nueva se abre como portal  */
/* (ver el script del <head> de cada página y .warp en styles.css).    */
/* ------------------------------------------------------------------ */
const ROOMS = { 'servicios.html': ['01', 'Servicios'], 'trabajos.html': ['02', 'Trabajos'], 'sectores.html': ['03', 'Sectores'], 'proceso.html': ['04', 'Proceso'], 'contacto.html': ['05', 'Contacto'], '': ['', 'NOVA VISUAL'], 'index.html': ['', 'NOVA VISUAL'] };
const warp = $('#warp');
const roomOf = a => {
  if (!a || a.target || a.hasAttribute('download')) return null;
  const u = new URL(a.href, location.href);
  if (u.origin !== location.origin) return null;
  const file = u.pathname.split('/').pop();
  if (!(file in ROOMS)) return null;
  // mismo documento (solo cambia el #): sin transición
  if (u.pathname === location.pathname && u.search === location.search) return null;
  return { url: u.href, info: ROOMS[file] };
};
// La sala siguiente se descarga al pasar por encima: al pulsar ya está lista
const prefetched = new Set();
const prefetch = e => {
  const r = roomOf(e.target.closest && e.target.closest('a[href]'));
  if (!r) return;
  const url = r.url.split('#')[0];
  if (prefetched.has(url)) return;
  prefetched.add(url);
  const l = document.createElement('link'); l.rel = 'prefetch'; l.href = url; document.head.appendChild(l);
};
document.addEventListener('pointerover', prefetch, { passive: true });
document.addEventListener('touchstart', prefetch, { passive: true });
document.addEventListener('focusin', prefetch);
let warping = false;
// Nombre de la sala letra a letra (cada letra entra con su propio retraso)
function setWarpName(txt) {
  const el = $('.warp-name', warp);
  el.textContent = '';
  el.classList.add('split');
  el.setAttribute('aria-label', txt);
  [...txt].forEach((ch, i) => {
    const s = document.createElement('span');
    s.textContent = ch === ' ' ? ' ' : ch;
    s.style.setProperty('--l', i);
    el.appendChild(s);
  });
}
function warpTo(url, info, x, y, door) {
  if (warping) return;
  warping = true;
  $('.warp-num', warp).textContent = info[0];
  setWarpName(info[1]);
  warp.style.setProperty('--wx', x + 'px');
  warp.style.setProperty('--wy', y + 'px');
  root.classList.toggle('warp-in', false);
  if (door) door.classList.add('is-opening');
  try { sessionStorage.setItem('nova-warp', '1'); } catch (err) { /* modo privado */ }
  nova && nova.pulse();
  requestAnimationFrame(() => warp.classList.add('is-on'));
  setTimeout(() => { location.href = url; }, door ? 820 : 700);
}
if (warp && !reduced) {
  document.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || warping) return;
    const a = e.target.closest('a[href]');
    const r = roomOf(a);
    if (!r) return;
    e.preventDefault();
    const door = a.closest('.door');
    const box = (door || a).getBoundingClientRect();
    warpTo(r.url, r.info, e.clientX || box.left + box.width / 2, e.clientY || box.top + box.height / 2, door);
  });
  // La propia capa ya hace de transición: se evita el fundido del navegador encima
  addEventListener('pageswap', e => { if (warping && e.viewTransition) e.viewTransition.skipTransition(); });
}
// En las salas, ← y → pasan a la sala anterior o siguiente
const ORDER_ROOMS = ['servicios.html', 'trabajos.html', 'sectores.html', 'proceso.html', 'contacto.html'];
const here = ORDER_ROOMS.indexOf(location.pathname.split('/').pop());
if (here > -1) document.addEventListener('keydown', e => {
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || menuOpen) return;
  if (e.target.closest('input,textarea,select,[contenteditable]')) return;
  const cs = $('#case'); if (cs && !cs.hidden) return;
  const f = ORDER_ROOMS[(here + (e.key === 'ArrowRight' ? 1 : ORDER_ROOMS.length - 1)) % ORDER_ROOMS.length];
  const url = new URL(f, location.href).href;
  if (warp && !reduced) warpTo(url, ROOMS[f], e.key === 'ArrowRight' ? vw * .85 : vw * .15, vh / 2, null);
  else location.href = url;
});

/* ------------------------------------------------------------------ */
/* Cabecera de sala: profundidad con el puntero y con el scroll        */
/* ------------------------------------------------------------------ */
const roomHero = $('.room-hero');
if (roomHero && !reduced) {
  if (fine) roomHero.addEventListener('pointermove', e => {
    roomHero.style.setProperty('--px', (e.clientX / vw * 2 - 1).toFixed(3));
    roomHero.style.setProperty('--py', (e.clientY / vh * 2 - 1).toFixed(3));
  }, { passive: true });
  let rq = 0;
  const rs = () => { rq = 0; const k = clamp(scrollY / (roomHero.offsetHeight || vh)); roomHero.style.setProperty('--rp', k.toFixed(3)); };
  addEventListener('scroll', () => { if (!rq) rq = requestAnimationFrame(rs); }, { passive: true });
  rs();
}
// Sectores: cada fila se descubre de izquierda a derecha, una detrás de otra
const sectorRows = $$('.rooms .sector-list li');
if (sectorRows.length && !reduced) {
  // (se mide con la posición: una fila recortada del todo no cuenta como visible para IntersectionObserver)
  let pending = sectorRows.slice(), sq = 0;
  const reveal = () => {
    sq = 0;
    let n = 0;
    pending = pending.filter(li => {
      if (li.getBoundingClientRect().top > vh * .88) return true;
      li.style.setProperty('--d', n++ * 90 + 'ms'); li.classList.add('is-in'); return false;
    });
    if (!pending.length) removeEventListener('scroll', onRows);
  };
  const onRows = () => { if (!sq) sq = requestAnimationFrame(reveal); };
  sectorRows.forEach(li => li.classList.add('pre'));
  addEventListener('scroll', onRows, { passive: true });
  requestAnimationFrame(reveal);
}
// Al volver con «atrás» (caché del navegador) la página no debe quedar tapada
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  warping = false;
  if (warp) warp.classList.toggle('is-on', false);
  root.classList.toggle('warp-in', false);
  $$('.door.is-opening').forEach(d => d.classList.toggle('is-opening', false));
  try { sessionStorage.setItem('nova-warp', ''); } catch (err) { /* modo privado */ }
  if (menuOpen) setMenu(false, false);
});
// La llegada por portal termina sola; luego se retira la capa
if (root.classList.contains('warp-in')) setTimeout(() => root.classList.toggle('warp-in', false), 1500);
