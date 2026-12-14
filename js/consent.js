/* NOVA VISUAL · Aviso de cookies y Google Analytics.
   Analytics solo se carga si la persona pulsa «Aceptar». Hasta entonces no se envía nada a Google.
   La elección se guarda en este navegador (localStorage «nova-consent») durante 12 meses. */
(function () {
  'use strict';
  var GA_ID = 'G-84LBHXBGZB'; // ID de medición de Google Analytics 4 de novavisual.es. Solo se carga si el visitante acepta.
  var KEY = 'nova-consent', VERSION = 1, MAX_AGE = 365 * 24 * 3600 * 1000;
  var enabled = /^G-[A-Z0-9]{6,12}$/.test(GA_ID) && GA_ID !== 'G-XXXXXXXXXX';

  function read() {
    try {
      var c = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (c && c.v === VERSION && Date.now() - c.t < MAX_AGE) return c;
    } catch (e) {}
    return null;
  }
  function save(analytics) {
    try { localStorage.setItem(KEY, JSON.stringify({ v: VERSION, analytics: !!analytics, t: Date.now() })); } catch (e) {}
  }

  var loaded = false;
  function loadAnalytics() {
    if (!enabled || loaded) return;
    loaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'granted' });
    window.gtag('js', new Date());
    window.gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false });
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(s);
    // Solicitud enviada: la página de gracias solo se ve después de mandar el formulario.
    if (/\/gracias(\.html)?$/.test(location.pathname)) window.gtag('event', 'generate_lead', { form: 'contacto' });
  }

  function clearAnalyticsCookies() {
    var host = location.hostname.replace(/^www\./, '');
    document.cookie.split(';').forEach(function (c) {
      var name = c.split('=')[0].trim();
      if (/^_ga/.test(name)) {
        ['', host, '.' + host].forEach(function (d) {
          document.cookie = name + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : '');
        });
      }
    });
  }

  var box;
  function close() {
    if (!box) return;
    box.classList.remove('is-open');
    var b = box; box = null;
    setTimeout(function () { b.remove(); }, 400);
  }
  function choose(analytics) {
    var before = read();
    save(analytics);
    close();
    if (analytics) loadAnalytics();
    else {
      clearAnalyticsCookies();
      if (before && before.analytics && loaded) location.reload(); // para dejar de medir en esta misma visita
    }
  }

  function open() {
    if (box) return;
    box = document.createElement('section');
    box.className = 'nv-cookies';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'false');
    box.setAttribute('aria-labelledby', 'nv-cookies-t');
    box.innerHTML =
      '<p class="nv-cookies-t" id="nv-cookies-t">Cookies de estadística</p>' +
      '<p class="nv-cookies-p">Si aceptas, usamos Google Analytics para saber cuántas personas visitan la web y qué páginas leen. ' +
      'No las usamos para publicidad. Puedes cambiar de opinión cuando quieras desde «Cookies», al pie de cada página. ' +
      '<a href="cookies.html">Más información</a></p>' +
      '<div class="nv-cookies-a">' +
      '<button type="button" class="btn btn-ghost btn-sm" data-c="no">Rechazar</button>' +
      '<button type="button" class="btn btn-ghost btn-sm" data-c="si">Aceptar</button>' +
      '</div>';
    box.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]');
      if (b) choose(b.getAttribute('data-c') === 'si');
    });
    document.body.appendChild(box);
    requestAnimationFrame(function () { requestAnimationFrame(function () { box && box.classList.add('is-open'); }); });
  }

  function init() {
    // Enlace «Cookies» del pie: vuelve a abrir el aviso.
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-cookie-settings]');
      if (!a) return;
      e.preventDefault();
      if (enabled) open(); else location.href = 'cookies.html';
    });
    if (!enabled) return;
    var c = read();
    if (!c) open();
    else if (c.analytics) loadAnalytics();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
