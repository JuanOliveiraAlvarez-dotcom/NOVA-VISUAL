# NOVA VISUAL

Web estática de NOVA VISUAL, publicada con GitHub Pages en https://novavisual.es

## Estructura

```
index.html            Página principal (solo contenido HTML)
gracias.html          Página tras enviar el formulario (FormSubmit redirige aquí)
privacidad.html       Política de privacidad (enlazada desde el formulario)
404.html              Página de error con la identidad de la marca (GitHub Pages la usa sola)
css/styles.css        Todos los estilos (portada, secciones, páginas secundarias)
js/main.js            Interacciones: menú, scroll, cursor, botones magnéticos, proyectos, formulario
js/hero3d.js          Escena WebGL de la portada: núcleo de cristal líquido + los tres aros NOVA
js/intro.js           Intro de entrada (primera visita): la insignia oficial como lente de cristal líquido que se abre en portal
vendor/three.custom.min.js  three.js 0.160.0 recortado a lo que usa la escena (licencia MIT incluida)
assets/fonts/         Inter e Inter Tight (woff2, alojadas aquí: sin peticiones a Google)
assets/img/           Logo, iconos, imagen para redes (og-image.jpg) y fotos de proyectos (1200 px + 640 px)
tools/three-entry.js  Lista de piezas de three.js que entran en vendor/three.custom.min.js
site.webmanifest, robots.txt, sitemap.xml
CNAME                 Dominio personalizado (novavisual.es)
.nojekyll             GitHub Pages sirve los archivos tal cual
```

No hay paso de compilación ni dependencias externas en tiempo de ejecución: todo se sirve desde el propio dominio.

Hay que abrir la web con un servidor (GitHub Pages o uno local, por ejemplo `python3 -m http.server`): abriendo `index.html` directamente desde el disco, el navegador bloquea los módulos de JavaScript y la escena 3D no aparece (se ve la versión estática).

## Cómo funciona la portada 3D

- Mientras carga, y en navegadores sin WebGL o con «ahorro de datos», se ve un póster estático (logo y palabra NOVA).
- La escena se carga cuando el navegador queda libre (`requestIdleCallback`) y aparece con un fundido.
- El cristal es un shader propio: refracción analítica contra el plano del fondo, aberración cromática, fresnel, reflejos de estudio e iridiscencia. No usa el modo «transmission» de three.js, que obliga a renderizar la escena dos veces.
- Calidad adaptativa: en móviles y equipos modestos se usa menos geometría y menos resolución; si el equipo no llega a ~40 fps, la resolución interna baja sola.
- Se detiene al salir de la portada/manifiesto, al cambiar de pestaña o con «reducir movimiento» (en ese caso se dibuja un único fotograma fijo).
- Los botones Hielo / Agua / Aurora cambian el material de la escena y el color de acento de toda la web; la elección se recuerda en el navegador.

### Regenerar three.js

Si hace falta otra pieza de three.js, se añade a `tools/three-entry.js` y se regenera:

```
npm pack three@0.160.0 && tar xzf three-0.160.0.tgz && mkdir -p node_modules && mv package node_modules/three
npx esbuild@0.28.2 tools/three-entry.js --bundle --format=esm --minify --legal-comments=eof --outfile=vendor/three.custom.min.js
```

## Logo e intro de entrada

- El logo oficial es `assets/img/logo.webp` (insignia circular). De él salen `logo-96.webp` (navegación), `logo-480.webp` (póster y páginas secundarias), `logo-1024.webp` (textura de la intro) y los iconos (`favicon-32/48.png`, `apple-touch-icon.png`, `icon-192/512.png`).
- La intro se ve solo en la primera visita y se repite pasados 30 días (clave `nova-intro` en `localStorage`). No aparece con «reducir movimiento», con ahorro de datos ni al entrar por un enlace directo (`#...`).
- Se puede saltar con el botón «Saltar intro», con un clic o toque, con la rueda del ratón o con Esc / Enter / espacio.
- Es un único shader WebGL sin three.js (~6 KB): mientras tanto la escena 3D de la portada se prepara detrás. Si WebGL o el logo tardan, hay una versión CSS; y en el peor caso la intro se retira sola.
- Para volver a verla: `https://novavisual.es/?intro`. Para revisar un instante concreto: `?intro&introt=2.5` (segundos).

## Formulario

Se envía con formsubmit.co a `novavisual.iaa@gmail.com` y redirige a `gracias.html`. Campos que llegan al correo: Nombre, Email, Empresa, Sector, Servicios (los que se marquen o el del botón «Solicitar este servicio»), Mensaje y Privacidad (aceptada). La validación se hace en el navegador, con mensajes en español.

## Enlaces directos a proyectos

`https://novavisual.es/#proyecto-brasa`, `#proyecto-iron` y `#proyecto-homes` abren directamente la vista del proyecto. El botón «atrás» del navegador la cierra.

## Publicar

GitHub Pages publica la rama `main`. Hay que subir todos los archivos y carpetas de arriba, conservando su estructura.

La versión anterior al rediseño se conserva en la rama `backup/main-2008dd8`.
