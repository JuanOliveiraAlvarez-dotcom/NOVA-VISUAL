/* NOVA VISUAL · De dónde llega cada solicitud.
   Al entrar en la web se anota, solo en esta pestaña (sessionStorage «nova-origen», se borra al cerrarla),
   la web desde la que llegas y la primera página que ves. Si escribes por el formulario, se envía con tu mensaje.
   No usa cookies ni se manda a nadie más. */
(function () {
  'use strict';
  var KEY = 'nova-origen';
  function read() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  var o = read();
  if (!o) {
    var ref = '';
    try {
      var r = document.referrer ? new URL(document.referrer) : null;
      if (r && r.hostname !== location.hostname) ref = r.hostname.replace(/^www\./, '');
    } catch (e) {}
    var q = new URLSearchParams(location.search);
    o = {
      desde: ref || 'directo',
      entrada: location.pathname.replace(/^\/$/, '/inicio') || '/inicio',
      campana: ['utm_source', 'utm_medium', 'utm_campaign'].map(function (k) { return (q.get(k) || '').slice(0, 40); }).filter(Boolean).join(' / ')
    };
    try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  }
  function fill() {
    var f = document.getElementById('f-origen');
    if (!f || !o) return;
    f.value = ['Llegó desde ' + o.desde, 'entró por ' + o.entrada, o.campana ? 'campaña ' + o.campana : ''].filter(Boolean).join(' · ').slice(0, 280);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fill); else fill();
})();
