# BundesBirra · La Bundes

Web de BundesBirra, Liga Argentina de Beerpong: https://bundesbirra.vercel.app (beerrock.vercel.app redirige acá; Vercel publica solo cada push a `main`). Fecha 1: viernes 11 de diciembre, 19 hs, BABA Bar (Av. del Libertador 2629, Olivos). 16 equipos de 3, sin nombre de equipo; copas Oro, Plata y Bronce.

## Archivos

- `index.html`: la web pública (versión de preinscripción, sin datos simulados ni panel de control). Es la que publica Vercel.
- `mockup.html`: versión completa con datos de ejemplo (tabla, partidos, copas y mesa de control) para mostrar cómo funciona la noche del evento. Es la fuente de `index.html`.
- `build_index.py`: genera `index.html` a partir de `mockup.html`.
- `plantillas/Reglas_Beer_Pong.pdf`: reglas para imprimir.

## Cómo actualizar la web

1. Editá en `build_index.py`:
   - `FORM_URL`: link del Google Form de inscripción.
   - `PRECIO`: valor de la inscripción (vacío deja el que tiene `mockup.html`).
   - `SPOTIFY_TRACKS`: links de temas de Spotify; en cada visita suena uno al azar (lista vacía oculta el botón de música).
2. Corré `python3 build_index.py`.
3. Subí el `index.html` nuevo.

## Formulario de inscripción

- `formulario/crear_formulario.gs`: script de Google Apps Script que crea el Google Form y la planilla de respuestas. Para cada edición nueva, actualizar fecha y valores y ejecutarlo de nuevo.
- `formulario/vista-previa.html`: cómo queda el formulario, con el tipo de cada pregunta.

## Flier

- `flyer/flyer-post.html`: plantilla del flier para Instagram (1080 × 1350). Para una nueva edición se cambian los textos del bloque `DATOS` al final del archivo.
- `flyer/flyer-post.png`: el flier exportado en alta (2160 × 2700). Se regenera con `python3 flyer/exportar.py`.

## Torneo (página oculta)

- `/torneo/`: tabla general, partidos y copas de La Bundes. No tiene link en el menú y no se indexa.
- `/torneo/admin/`: panel de organizadores (clave compartida): check de equipos, resultados, copas, sorteo y simulación.
- `torneo/bundes.js`: equipos, sorteo, puntaje, tabla y copas. Por ahora los datos se guardan en el navegador (simulación); para compartirlos en vivo se reemplaza el bloque `Store` por Supabase.
