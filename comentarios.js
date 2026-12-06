/*
 * comentarios.js — el buzón del Archivo: «me gusta» y comentarios (2026-12-05).
 *
 * Vive en la raíz del sitio (/comentarios.js) y lo cargan las piezas con:
 *   <script src="/comentarios.js" data-pieza="sisifo-despierto" defer></script>
 * Atributos:
 *   data-pieza     la ruta de la pieza, sin diagonales. Obligatorio.
 *   data-modo      "lectura" (ensayos, por defecto) o "app" (aplicaciones).
 *   data-endpoint  la URL /exec del Apps Script. Si falta, usa ENDPOINT.
 *   data-ancla     (modo app) selector del elemento ANTES del cual va el
 *                  recuadro fijo; en lectura es el pie de la página.
 *
 * CUÁNDO APARECE (Alex pidió «cuando alguien haya leído parte del artículo»):
 *   lectura: pasó el 35 % de la página y lleva 20 s con ella a la vista,
 *            o llegó al 90 %.
 *   app:     45 s a la vista, o tres clics dentro de la página.
 *   Además hay un recuadro fijo al final, que no se va aunque cierres el
 *   flotante. Si cierras el flotante (×), no vuelve en 7 días en esa pieza.
 *
 * DÓNDE APARECE (2026-12-06, Fase 3b):
 *   lectura: la píldora abajo a la derecha (en celular, a todo lo ancho).
 *   app:     una pestaña chica pegada al borde derecho, a media altura. Las
 *            apps llenan la pantalla y abajo tienen sus controles (la regla de
 *            La Inmensidad, los botones de Frecuencias): la píldora los tapaba.
 *            La pestaña no tapa nada; al tocarla se abre la píldora ahí mismo,
 *            y un clic fuera la vuelve a plegar.
 *   La página puede ajustarlo con variables CSS sobre #av-buzon, con sus
 *   propias media queries:
 *     --buzon-capa  z-index en reposo (45 por defecto: debajo de los modales
 *                   de las apps, que andan en 50–80). Con el panel abierto
 *                   sube a 1000.
 *     --buzon-alto  (app) altura de la pestaña; 50% por defecto.
 *   Ej.: #av-buzon{--buzon-capa:8}  → queda bajo las fichas de La Inmensidad.
 *
 * QUÉ MANDA: la pieza, el apartado que estabas leyendo, tu texto y, si quieres,
 * tu nombre y tu correo para avisos. Nada más: ni IP, ni navegador, ni cookies.
 * Solo Alex lo lee (pestaña Comentarios de su hoja); no se publica.
 *
 * EN LOCAL NO MANDA NADA: en localhost, 127.0.0.1, file:// o con
 * localStorage['av-buzon-prueba']='1', lo que se enviaría queda en la consola
 * y en window.__avBuzon. Así las vistas previas nunca ensucian la hoja.
 *
 * Todo vive dentro de un Shadow DOM: el CSS de la pieza no lo toca y él no
 * toca el de la pieza. Los colores sí los hereda (variables de «la madrugada»),
 * así que sigue el tema claro u oscuro sin hacer nada.
 */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbydAFZU9gQbTbA8Hx9k6OV9UeA_-c_7EbmQmuE9abYVbe0bLyEaxjbovTrZqA4tmyX3vw/exec';
  var PRIVACIDAD = 'https://alex-vazquez73.github.io/privacidad/';
  var DIAS_CERRADO = 7, MAX = 1000;

  var yo = document.currentScript;
  if (!yo || window.__avBuzonListo) return;
  var pieza = (yo.getAttribute('data-pieza') || '').replace(/^\/+|\/+$/g, '');
  if (!/^[a-z0-9-]{1,60}$/.test(pieza)) return;
  window.__avBuzonListo = true;
  var modo = yo.getAttribute('data-modo') === 'app' ? 'app' : 'lectura';
  var endpoint = yo.getAttribute('data-endpoint') || ENDPOINT;
  var h = location.hostname;
  var prueba = endpoint === 'prueba' || location.protocol === 'file:' ||
    h === 'localhost' || h === '127.0.0.1' || h === '[::1]' || /\.(localhost|test)$/.test(h) ||
    guardado('av-buzon-prueba') === '1';

  // ── memoria local (solo en este navegador) ────────────────────────────────
  function guardado(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function guarda(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var K_GUSTA = 'av-gusta:' + pieza, K_CIERRA = 'av-cierra:' + pieza, K_ULTIMO = 'av-buzon-ultimo';
  var leGusto = guardado(K_GUSTA) === '1';
  var cerrado = Number(guardado(K_CIERRA) || 0) > Date.now() - DIAS_CERRADO * 864e5;

  // ── envío ─────────────────────────────────────────────────────────────────
  // no-cors, como la suscripción de siempre: Apps Script no deja leer la
  // respuesta desde otro dominio, así que se confía en que llegó. El servidor
  // valida todo de nuevo; aquí solo se evita mandar basura.
  function enviar(datos) {
    if (prueba) {
      (window.__avBuzon = window.__avBuzon || []).push(datos);
      try { console.info('[buzón · prueba, no se envió]', datos); } catch (e) {}
      return Promise.resolve();
    }
    var b = new URLSearchParams();
    Object.keys(datos).forEach(function (k) { b.append(k, datos[k]); });
    return fetch(endpoint, { method: 'POST', mode: 'no-cors', body: b });
  }

  // El apartado que se está leyendo: el último encabezado que ya pasó por
  // arriba del primer tercio de la pantalla.
  function temaActual() {
    var hs = document.querySelectorAll('main h2, main h3, article h2, article h3'), t = '';
    for (var i = 0; i < hs.length; i++) {
      var r = hs[i].getBoundingClientRect();
      // (2026-12-06, Fase 2) un título escondido —dentro de un tramo plegado
      // de los ensayos-app— mide 0 y no cuenta como «ya leído».
      if (!r.height) continue;
      if (r.top < innerHeight * 0.35) t = hs[i].textContent;
      else break;
    }
    return t.replace(/\s+/g, ' ').trim().slice(0, 80);
  }

  // ── estilos ───────────────────────────────────────────────────────────────
  var CSS = [
    ':host{all:initial;--b-fondo:var(--surface,#F5F6F8);--b-tinta:var(--ink,#141A22);',
    '  --b-suave:var(--ink-soft,#58616F);--b-raya:var(--rule,#D2D8E0);--b-lampara:var(--lamp,#8A5E0F);',
    '  --b-brillo:var(--lamp-glow,rgba(216,162,74,.16));--b-suelo:var(--ground,#EBEDF1);',
    '  --b-serif:"Fraunces","Newsreader",Georgia,serif;--b-texto:"Newsreader",Georgia,serif;',
    '  --b-mono:"IBM Plex Mono",ui-monospace,monospace;}',
    '@media (prefers-color-scheme:dark){:host{--b-fondo:var(--surface,#151B23);--b-tinta:var(--ink,#E6E4DF);',
    '  --b-suave:var(--ink-soft,#98A0AC);--b-raya:var(--rule,#242C37);--b-lampara:var(--lamp,#D8A24A);',
    '  --b-suelo:var(--ground,#0E1218);}}',
    '@media print{:host{display:none!important}}',
    '*{box-sizing:border-box;}',
    'button,input,textarea{font:inherit;color:inherit;}',
    'button{cursor:pointer;}',
    ':focus-visible{outline:none;box-shadow:0 0 0 2px var(--b-lampara);}',
    '[hidden]{display:none!important;}',
    '.oculto{position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden;}',

    /* la píldora flotante */
    '.flota{position:fixed;right:1.15rem;bottom:calc(1.15rem + env(safe-area-inset-bottom,0px));z-index:var(--buzon-capa,45);',
    '  display:flex;flex-direction:column;align-items:flex-end;gap:.6rem;max-width:calc(100vw - 2.3rem);',
    '  opacity:0;transform:translateY(.6rem);pointer-events:none;visibility:hidden;',
    '  transition:opacity .35s ease,transform .35s ease,visibility 0s linear .35s;}',
    '.flota.ve{opacity:1;transform:none;pointer-events:auto;visibility:visible;transition-delay:0s;}',
    '.flota.abierto{z-index:1000;}',
    /* modo app: la píldora sale a media altura, junto a la pestaña */
    '.flota.app{top:var(--buzon-alto,50%);bottom:auto;right:.75rem;transform:translate(.6rem,-50%);}',
    '.flota.app.ve{transform:translate(0,-50%);}',
    '.pestana{position:fixed;right:0;top:var(--buzon-alto,50%);z-index:var(--buzon-capa,45);',
    '  display:flex;align-items:center;gap:.5rem;writing-mode:vertical-rl;',
    '  background:var(--b-fondo);color:var(--b-tinta);border:1px solid var(--b-raya);border-right:0;',
    '  border-radius:10px 0 0 10px;padding:.85rem .5rem;box-shadow:0 6px 24px rgba(0,0,0,.14);',
    '  font-family:var(--b-mono);font-size:.64rem;letter-spacing:.12em;white-space:nowrap;',
    '  opacity:0;transform:translate(100%,-50%);pointer-events:none;visibility:hidden;',
    '  transition:opacity .35s ease,transform .35s ease,color .2s,visibility 0s linear .35s;}',
    '.pestana.ve{opacity:1;transform:translate(0,-50%);pointer-events:auto;visibility:visible;transition-delay:0s;}',
    '.pestana:hover{color:var(--b-lampara);}',
    '.pestana .cor{font-size:.9rem;line-height:1;color:var(--b-lampara);}',
    '.pildora{display:flex;align-items:center;gap:.3rem;background:var(--b-fondo);color:var(--b-tinta);',
    '  border:1px solid var(--b-raya);border-radius:999px;padding:.3rem .35rem .3rem .95rem;',
    '  box-shadow:0 6px 24px rgba(0,0,0,.12);font-family:var(--b-mono);font-size:.7rem;letter-spacing:.06em;}',
    '.pildora .pre{color:var(--b-suave);margin-right:.25rem;white-space:nowrap;}',
    '.btn{display:inline-flex;align-items:center;gap:.4rem;background:transparent;border:1px solid var(--b-raya);',
    '  border-radius:999px;padding:.42rem .8rem;font-family:var(--b-mono);font-size:.7rem;letter-spacing:.06em;',
    '  white-space:nowrap;transition:border-color .2s,color .2s,background .2s;}',
    '.btn:hover{border-color:var(--b-suave);}',
    '.btn.gusta[aria-pressed="true"]{color:var(--b-lampara);border-color:var(--b-lampara);background:var(--b-brillo);cursor:default;}',
    '.btn .cor{font-size:.95rem;line-height:1;}',
    '.cierra{background:transparent;border:0;color:var(--b-suave);width:2rem;height:2rem;border-radius:50%;',
    '  font-size:1.05rem;line-height:1;}',
    '.cierra:hover{color:var(--b-tinta);background:var(--b-brillo);}',

    /* el panel para escribir */
    '.panel{width:22.5rem;max-width:100%;background:var(--b-fondo);color:var(--b-tinta);border:1px solid var(--b-raya);',
    '  border-radius:14px;padding:1.15rem 1.2rem 1rem;box-shadow:0 10px 40px rgba(0,0,0,.18);',
    '  font-family:var(--b-texto);font-size:1rem;line-height:1.45;max-height:calc(100dvh - 7rem);overflow:auto;}',
    '.panel .cab{display:flex;justify-content:space-between;align-items:flex-start;gap:.5rem;}',
    '.panel h2{font-family:var(--b-serif);font-weight:400;font-size:1.35rem;margin:0;line-height:1.2;}',
    '.sobre{font-family:var(--b-mono);font-size:.62rem;letter-spacing:.14em;text-transform:uppercase;',
    '  color:var(--b-lampara);margin:.35rem 0 .8rem;}',
    'textarea,input[type=text],input[type=email]{width:100%;background:var(--b-suelo);border:1px solid var(--b-raya);',
    '  border-radius:8px;padding:.6rem .7rem;font-family:var(--b-texto);font-size:1rem;}',
    'textarea{min-height:7.5rem;resize:vertical;line-height:1.45;}',
    'textarea:focus,input:focus{outline:none;border-color:var(--b-lampara);}',
    '.cuenta{font-family:var(--b-mono);font-size:.62rem;color:var(--b-suave);text-align:right;margin:.25rem 0 .6rem;}',
    '.fila{margin:0 0 .6rem;}',
    '.check{display:flex;gap:.5rem;align-items:flex-start;font-size:.92rem;color:var(--b-suave);cursor:pointer;margin:.2rem 0 .6rem;}',
    '.check input{margin:.25rem 0 0;accent-color:var(--b-lampara);}',
    '.acciones{display:flex;gap:.5rem;justify-content:flex-end;align-items:center;margin-top:.4rem;}',
    '.enviar{background:var(--b-lampara);color:var(--b-fondo);border:1px solid var(--b-lampara);border-radius:999px;',
    '  padding:.5rem 1.1rem;font-family:var(--b-mono);font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;}',
    '.enviar[disabled]{opacity:.45;cursor:default;}',
    '.nota{font-family:var(--b-mono);font-size:.6rem;letter-spacing:.04em;color:var(--b-suave);margin:.9rem 0 0;line-height:1.6;}',
    '.nota a{color:var(--b-suave);}',
    '.aviso{font-size:.92rem;color:var(--b-lampara);margin:.2rem 0 .4rem;min-height:1.2em;}',
    '.gracias{font-family:var(--b-serif);font-size:1.15rem;margin:.6rem 0 .2rem;}',

    /* el recuadro fijo al final de la pieza */
    '.fijo{display:block;margin:3.2rem 0 0;padding:1.3rem 0 0;border-top:1px solid var(--b-raya);',
    '  color:var(--b-tinta);font-family:var(--b-texto);}',
    '.fijo p{margin:0 0 .8rem;font-family:var(--b-serif);font-size:1.25rem;font-weight:400;}',
    '.fijo .sub{font-family:var(--b-texto);font-size:.98rem;color:var(--b-suave);margin:-.4rem 0 .9rem;}',
    '.fijo .botones{display:flex;gap:.5rem;flex-wrap:wrap;}',

    '@media (max-width:640px){',
    '  .flota{left:.75rem;right:.75rem;bottom:calc(.75rem + env(safe-area-inset-bottom,0px));max-width:none;align-items:stretch;}',
    '  .pildora{justify-content:space-between;padding-left:.8rem;}',
    '  .panel{width:auto;max-height:calc(100dvh - 6rem);}',
    /* en celular la pestaña adelgaza: el texto de las apps llega a 1rem del borde */
    '  .pestana{padding:.7rem .26rem;font-size:.56rem;gap:.35rem;letter-spacing:.1em;}',
    '  .pestana .cor{font-size:.78rem;}',
    '}',
    '@media (max-width:360px){.pildora .pre{display:none;}}',
    '@media (prefers-reduced-motion:reduce){.flota,.pestana{transition:none;}}'
  ].join('\n');

  function el(tag, attrs, hijos) {
    var e = document.createElement(tag);
    for (var k in attrs || {}) {
      if (k === 'text') e.textContent = attrs[k];
      else if (k === 'html') e.innerHTML = attrs[k];
      else e.setAttribute(k, attrs[k]);
    }
    (hijos || []).forEach(function (x) { if (x) e.appendChild(x); });
    return e;
  }

  // ── el flotante ───────────────────────────────────────────────────────────
  var host = el('div', { id: 'av-buzon' });
  var raiz = host.attachShadow({ mode: 'open' });
  raiz.appendChild(el('style', { text: CSS }));
  var flota = el('div', { class: 'flota' + (modo === 'app' ? ' app' : ''), role: 'region',
    'aria-label': 'Comentarios y me gusta' });
  raiz.appendChild(flota);

  // modo app: la pestaña del borde es el reposo; la píldora, la pestaña abierta
  var pestana = null, expandida = false;
  if (modo === 'app') {
    pestana = el('button', { type: 'button', class: 'pestana', 'aria-expanded': 'false',
      'aria-label': '¿Te sirvió? Dale me gusta o escríbeme' });
    raiz.appendChild(pestana);
    pestana.addEventListener('click', function () {
      expandida = true; revisa();
      var b = pildora.querySelector('button'); if (b) b.focus();
    });
  }
  function pliega() { if (!expandida || !panel.hidden) return; expandida = false; revisa(); }

  var botonesGusta = [];
  function botonGusta() {
    var b = el('button', { type: 'button', class: 'btn gusta' });
    botonesGusta.push(b);
    pintaGusta();
    b.addEventListener('click', function () {
      if (leGusto) return;
      leGusto = true; guarda(K_GUSTA, '1');
      enviar({ accion: 'megusta', pieza: pieza });
      pintaGusta(true);
    });
    return b;
  }
  function pintaGusta(recien) {
    botonesGusta.forEach(function (b) {
      b.setAttribute('aria-pressed', leGusto ? 'true' : 'false');
      b.innerHTML = '<span class="cor" aria-hidden="true">' + (leGusto ? '♥' : '♡') + '</span>' +
        (leGusto ? (recien ? 'Gracias' : 'Te gustó') : 'Me gustó');
    });
    if (pestana) pestana.innerHTML = '<span class="cor" aria-hidden="true">' + (leGusto ? '♥' : '♡') +
      '</span><span aria-hidden="true">¿Te sirvió?</span>';
  }

  var pildora = el('div', { class: 'pildora' });
  var bEscribe = el('button', { type: 'button', class: 'btn', 'aria-expanded': 'false', 'aria-controls': 'av-panel',
    html: '<span aria-hidden="true">✎</span>Escríbeme' });
  var bCierra = el('button', { type: 'button', class: 'cierra', 'aria-label': 'Cerrar (no vuelve en 7 días)', text: '×' });
  pildora.appendChild(el('span', { class: 'pre', text: '¿Te sirvió?' }));
  pildora.appendChild(botonGusta());
  pildora.appendChild(bEscribe);
  pildora.appendChild(bCierra);

  // el panel
  var panel = el('form', { class: 'panel', id: 'av-panel', hidden: '', novalidate: '' });
  panel.innerHTML =
    '<div class="cab"><h2 id="av-h">Escríbeme</h2>' +
    '<button type="button" class="cierra" data-cierra aria-label="Cerrar el panel">×</button></div>' +
    '<p class="sobre" data-sobre hidden></p>' +
    '<div data-form>' +
    '<label class="oculto" for="av-texto">Tu comentario</label>' +
    '<textarea id="av-texto" name="texto" maxlength="' + MAX + '" required ' +
    'placeholder="Qué te movió, en qué no estás de acuerdo, qué le falta…"></textarea>' +
    '<div class="cuenta" aria-hidden="true"><span data-cuenta>0</span> / ' + MAX + '</div>' +
    '<div class="fila"><label class="oculto" for="av-nombre">Tu nombre (opcional)</label>' +
    '<input id="av-nombre" name="nombre" type="text" maxlength="60" autocomplete="name" placeholder="Tu nombre (opcional)"></div>' +
    '<label class="check"><input type="checkbox" name="avisar" value="1"> Avísame por correo cuando publique algo nuevo</label>' +
    '<div class="fila" data-correo hidden><label class="oculto" for="av-correo">Tu correo</label>' +
    '<input id="av-correo" name="correo" type="email" maxlength="254" autocomplete="email" placeholder="tu@correo.com"></div>' +
    '<div class="oculto" aria-hidden="true"><label>No llenar<input name="web" tabindex="-1" autocomplete="off"></label></div>' +
    '<p class="aviso" role="status" aria-live="polite" data-aviso></p>' +
    '<div class="acciones"><button type="submit" class="enviar" data-enviar disabled>Enviar</button></div>' +
    '</div>' +
    '<div data-listo hidden><p class="gracias">Gracias. Lo leo yo, con calma.</p>' +
    '<p class="nota" style="margin-top:.4rem">Si dejaste tu correo, te aviso cuando haya algo nuevo. Nada más.</p></div>' +
    '<p class="nota">Solo yo lo leo; no se publica. Sin rastreo. <a href="' + PRIVACIDAD + '" target="_blank" rel="noopener">Aviso de privacidad</a></p>';
  panel.setAttribute('aria-labelledby', 'av-h');
  flota.appendChild(panel);
  flota.appendChild(pildora);

  var q = function (s) { return panel.querySelector(s); };
  var texto = q('#av-texto'), cuenta = q('[data-cuenta]'), bEnviar = q('[data-enviar]'),
      avisar = q('input[name=avisar]'), cajaCorreo = q('[data-correo]'), correo = q('#av-correo'),
      aviso = q('[data-aviso]'), sobre = q('[data-sobre]'), abiertoEn = 0, tema = '', vuelveA = null;

  texto.addEventListener('input', function () {
    cuenta.textContent = texto.value.length;
    bEnviar.disabled = texto.value.trim().length < 3;
  });
  avisar.addEventListener('change', function () {
    cajaCorreo.hidden = !avisar.checked;
    if (avisar.checked) correo.focus();
  });

  function abre(desde) {
    vuelveA = desde || bEscribe;
    tema = temaActual();
    sobre.textContent = tema ? 'Sobre: ' + tema : '';
    sobre.hidden = !tema;
    if (pestana) { expandida = true; pintaPestana(false); }
    muestra(true);
    flota.classList.add('abierto');
    panel.hidden = false;
    bEscribe.setAttribute('aria-expanded', 'true');
    pildora.hidden = true;
    abiertoEn = Date.now();
    setTimeout(function () { texto.focus(); }, 30);
  }
  function cierraPanel() {
    panel.hidden = true;
    flota.classList.remove('abierto');
    pildora.hidden = false;
    bEscribe.setAttribute('aria-expanded', 'false');
    if (!q('[data-listo]').hidden) {   // ya mandó uno: la próxima vez, en blanco
      texto.value = ''; cuenta.textContent = '0'; bEnviar.disabled = true;
      q('[data-form]').hidden = false; q('[data-listo]').hidden = true;
    }
    revisa();
    if (vuelveA && vuelveA.focus) vuelveA.focus();
  }
  bEscribe.addEventListener('click', function () { abre(bEscribe); });
  q('[data-cierra]').addEventListener('click', cierraPanel);
  raiz.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (!panel.hidden) cierraPanel();
    else if (expandida) { pliega(); if (pestana) pestana.focus(); }
  });
  bCierra.addEventListener('click', function () {
    guarda(K_CIERRA, String(Date.now()));
    cerrado = true;
    muestra(false);
    pintaPestana(false);
  });

  panel.addEventListener('submit', function (e) {
    e.preventDefault();
    var t = texto.value.trim();
    if (t.length < 3) { aviso.textContent = 'Escribe algo, aunque sea corto.'; return; }
    var quiere = avisar.checked, c = correo.value.trim();
    if (quiere && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(c)) {
      aviso.textContent = 'Revisa el correo, o quita la casilla de avisos.'; correo.focus(); return;
    }
    var ult = Number(guardado(K_ULTIMO) || 0);
    if (Date.now() - ult < 60e3) { aviso.textContent = 'Acabas de mandarme uno. Espera un minuto.'; return; }
    bEnviar.disabled = true; aviso.textContent = 'Enviando…';
    var datos = { accion: 'comentario', pieza: pieza, tema: tema, texto: t,
      nombre: q('#av-nombre').value.trim(), t: String(Date.now() - abiertoEn),
      web: panel.querySelector('input[name=web]').value };
    if (quiere) { datos.avisar = '1'; datos.correo = c; }
    enviar(datos).then(function () {
      guarda(K_ULTIMO, String(Date.now()));
      aviso.textContent = '';
      q('[data-form]').hidden = true;
      q('[data-listo]').hidden = false;
      q('[data-cierra]').focus();
    }, function () {
      bEnviar.disabled = false;
      aviso.textContent = 'No se pudo enviar. ¿Hay conexión? Inténtalo de nuevo.';
    });
  });

  // ── el recuadro fijo al final ────────────────────────────────────────────
  var anclaSel = yo.getAttribute('data-ancla') || (modo === 'lectura' ? 'main footer.end' : '');
  var ancla = anclaSel ? document.querySelector(anclaSel) : null, fijoVisible = false;
  if (ancla && ancla.parentNode) {
    var hostFijo = el('div', { id: 'av-buzon-fin' });
    var rf = hostFijo.attachShadow({ mode: 'open' });
    rf.appendChild(el('style', { text: CSS }));
    var bEscribe2 = el('button', { type: 'button', class: 'btn', html: '<span aria-hidden="true">✎</span>Escríbeme' });
    bEscribe2.addEventListener('click', function () { abre(bEscribe2); });
    rf.appendChild(el('section', { class: 'fijo', 'aria-label': 'Comentarios y me gusta' }, [
      el('p', { text: '¿Te sirvió?' }),
      el('div', { class: 'sub', text: 'Dímelo, o dime en qué no estás de acuerdo. Solo lo leo yo.' }),
      el('div', { class: 'botones' }, [botonGusta(), bEscribe2])
    ]));
    ancla.parentNode.insertBefore(hostFijo, ancla);
    // si el recuadro fijo está a la vista, el flotante sobra
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (es) {
        fijoVisible = es[0].isIntersecting;
        if (fijoVisible && panel.hidden) muestra(false);
        else revisa();
      }).observe(hostFijo);
    }
  }

  // ── cuándo aparece ────────────────────────────────────────────────────────
  var visto = 0, desde = document.hidden ? 0 : Date.now(), clics = 0, aparecio = false;
  function tiempo() { return visto + (desde ? Date.now() - desde : 0); }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { if (desde) visto += Date.now() - desde; desde = 0; }
    else desde = Date.now();
  });
  function avance() {
    var d = document.documentElement, m = d.scrollHeight - d.clientHeight;
    return m > 0 ? (d.scrollTop || document.body.scrollTop) / m : 1;
  }
  function toca() {
    if (modo === 'app') return tiempo() >= 45e3 || clics >= 3;
    var p = avance();
    return (p >= 0.35 && tiempo() >= 20e3) || p >= 0.9;
  }
  function muestra(si) { flota.classList.toggle('ve', !!si); }
  function pintaPestana(si) {
    if (!pestana) return;
    pestana.classList.toggle('ve', !!si);
    pestana.setAttribute('aria-expanded', expandida ? 'true' : 'false');
  }
  function revisa() {
    if (!panel.hidden) return;
    if (!aparecio && toca()) aparecio = true;
    var puede = aparecio && !cerrado && !fijoVisible;
    if (pestana) { muestra(puede && expandida); pintaPestana(puede && !expandida); }
    else muestra(puede);
  }
  addEventListener('scroll', revisa, { passive: true });
  if (modo === 'app') {
    // los clics fuera del buzón cuentan para que aparezca, y pliegan la píldora
    document.addEventListener('click', function (e) {
      if (host.contains(e.target)) return;
      clics++; pliega(); revisa();
    }, true);
  }
  var reloj = setInterval(function () { revisa(); if (aparecio || cerrado) clearInterval(reloj); }, 2000);

  document.body.appendChild(host);
  revisa();

  // para probar a mano desde la consola
  window.avBuzon = { abre: function () { abre(); }, muestra: function () { aparecio = true; cerrado = false; revisa(); },
                     expande: function () { aparecio = true; cerrado = false; expandida = true; revisa(); },
                     prueba: prueba };
})();
