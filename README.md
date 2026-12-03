# NOVA VISUAL

Web estática de NOVA VISUAL, publicada con GitHub Pages en https://novavisual.es

## Estructura

```
index.html        Página principal (solo contenido HTML)
gracias.html      Página tras enviar el formulario
css/styles.css    Todos los estilos
js/main.js        Menú móvil, acabados (hielo/agua/aurora), cifras animadas, galería y formulario
js/hero3d.js      Escena 3D de la portada (WebGL): logo en una lente de hielo, aros de cristal, cubitos y gotas;
                  cambia de tono al elegir un acabado (evento `nova:tint`)
assets/img/       Imágenes (logo, fondo de mármol y fotos de proyectos)
CNAME             Dominio personalizado (novavisual.es)
.nojekyll         Indica a GitHub Pages que sirva los archivos tal cual
```

No hay paso de compilación. La única dependencia es three.js 0.160.0, que se carga desde jsdelivr (ver el `importmap` en `index.html`). Si no carga o el navegador no tiene WebGL, la portada muestra la versión en CSS del logo.

Hay que servir la carpeta con un servidor (GitHub Pages o uno local): abriendo `index.html` directamente desde el disco, el navegador bloquea los módulos de JavaScript y la escena 3D no aparece.

## Formulario

Se envía con formsubmit.co a `novavisual.iaa@gmail.com` y redirige a `gracias.html`.

## Publicar

GitHub Pages publica la rama `main`. Hay que subir todos los archivos y carpetas de arriba, conservando su estructura.
