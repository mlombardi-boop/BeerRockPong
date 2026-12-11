"""Arma index.html (versión pública de BundesBirra para Vercel) a partir de mockup.html.
También regenera bundesbirra-demo.html (el mockup completo, con datos simulados, como documento descargable).

Uso: python3 build_index.py
Antes de publicar: poner el link real del Google Form en FORM_URL y el valor en PRECIO.
"""
import re
from pathlib import Path

FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSe2-UFo3NuBwShoPakJW8BhoWTfUJuiqe88d8PO619on25b4Q/viewform"
PRECIO = ""  # vacío deja el valor que tiene mockup.html; si no, reemplaza el texto de los dos lugares
# Temas de Spotify (Compartir → Copiar enlace). En cada visita suena uno al azar; lista vacía oculta el botón de música.
SPOTIFY_TRACKS = [
    "https://open.spotify.com/intl-es/track/6UdCeS92BsXBNoITIxVqdi",  # Los Chicos - Andrés Calamaro
    "https://open.spotify.com/track/7DWlu0RSXcUxRXSm4xSBjS",
    "https://open.spotify.com/track/6sTKR2dcVI7Oalwyxtfede",
    "https://open.spotify.com/track/0LTPPsp9xmM92ZT6pGvsrz",
    "https://open.spotify.com/track/6ZahpCyZGFcisp28CWohSe",
]

here = Path(__file__).parent
src = (here / "mockup.html").read_text()

HEAD = ('<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'
        '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
        '<meta name="description" content="BundesBirra: la liga argentina de beerpong. Equipos de 3, tres partidos asegurados, copas Oro, Plata y Bronce y after. Fecha 1 en BABA Bar, Olivos.">\n'
        '<meta name="theme-color" content="#D6162E">\n'
        '<link rel="icon" href="/torneo/escudo.svg">\n'
        '<link rel="preload" href="/torneo/fonts/bebas-neue-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>\n'
        '<style>body{margin:0}img{max-width:100%}[hidden]{display:none!important}</style>\n')


def as_document(page):
    marker = '<header class="top">'
    if page.count(marker) != 1:
        raise SystemExit("No encontré el header para separar <head> y <body>")
    return HEAD + page.replace(marker, "</head>\n<body>\n" + marker) + "\n</body>\n</html>\n"


(here / "bundesbirra-demo.html").write_text(as_document(src))

s = src
s = s.replace('<title>BundesBirra</title>', '<title>BundesBirra · Liga argentina de beerpong</title>', 1)


def sub(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        raise SystemExit(f"Esperaba {count} y encontré {n}: {old[:60]!r}")
    s = s.replace(old, new)


form = f'href="{FORM_URL}" target="_blank" rel="noopener"'

# Navegación: sin Admin y sin punto "en vivo"
sub('      <a href="#admin" data-nav="admin">Admin</a>\n', "")
sub('<a href="#torneo" data-nav="torneo"><i class="live-dot" aria-hidden="true"></i>Torneo activo</a>',
    '<a href="#torneo" data-nav="torneo">Torneo activo</a>')

# Ticker con la info del evento en lugar de resultados
sub('<div class="ticker" aria-label="Últimos resultados">', '<div class="ticker" aria-label="Datos del evento">')
sub('<div class="tag"><i class="live-dot" aria-hidden="true"></i>En vivo</div>', '<div class="tag">Fecha 1</div>')

# Agenda: el fixture se publica antes de la fecha, no está en esta versión
sub('3 partidos por equipo, en 3 mesas. Los cruces ya están sorteados en la página.',
    '3 partidos por equipo, en 3 mesas. Los cruces están en Torneo activo.')

# Botones de inscripción al formulario
sub('<a class="btn primary" href="#inicio" id="cta-insc">Inscribí tu equipo</a>',
    f'<a class="btn primary" {form}>Inscribí tu equipo</a>')
sub('<a class="btn primary insc-btn" href="#inicio">Inscribí tu equipo</a>',
    f'<a class="btn primary" {form}>Inscribí tu equipo</a>')
sub('<a class="btn ghost" href="#torneo">Ver torneo en vivo</a>', '<a class="btn ghost" href="#reglamento">Ver reglamento</a>')
sub('        <div class="cupo-big">No te quedes afuera</div>\n',
    f'        <div class="cupo-big">No te quedes afuera</div>\n        <a class="btn primary" {form} style="justify-content:center;margin-top:6px">Inscribirme</a>\n')
if PRECIO:
    s = re.sub(r"<span class=\"precio\">[^<]*</span>", f"<span class=\"precio\">{PRECIO}</span>", s)

# Torneo activo: pantalla previa al evento
s = re.sub(r'(<section class="view" id="v-torneo" hidden>).*?(</section>)',
    lambda m: m.group(1) + f'''
  <div class="eyebrow">Fecha 1 · BABA Bar · Viernes 11/12 · 19 hs</div>
  <h2>Torneo <span style="color:var(--orange)">activo</span></h2>
  <div class="op" style="margin-top:18px;max-width:720px">
    <b>Arranca el viernes 11/12 a las 19 hs</b>
    <p class="muted" style="margin:0">Esa noche vas a ver acá, en vivo, la tabla general, los partidos de cada mesa, las llaves de las copas Oro, Plata y Bronce, y todos los equipos.</p>
    <div class="cta" style="margin-top:8px"><a class="btn primary" {form}>Inscribí tu equipo</a><a class="btn ghost" href="#reglamento">Ver reglamento</a></div>
  </div>
''' + m.group(2), s, count=1, flags=re.S)

# Sin sección Admin
s, n = re.subn(r'<!-- ADMIN -->\n<section class="view" id="v-admin" hidden>.*?</section>\n', '', s, count=1, flags=re.S)
if n != 1:
    raise SystemExit("No encontré la sección Admin")
sub("const VIEWS=['inicio','torneo','ediciones','reglamento','admin'];", "const VIEWS=['inicio','torneo','ediciones','reglamento'];")
sub("  if(b.id==='cta-insc'||b.classList.contains('insc-btn')){e.preventDefault();toast('En la web real abre el formulario de inscripción y el pago');return}\n", "")

# Arranque: sin datos simulados
sub("renderEdiciones();\nrenderAll();\nroute();", """const INFO=['Viernes 11/12','BABA Bar','19 hs','3 partidos asegurados','No se suspende por lluvia','After','No te quedes afuera'];
$('#ticker').innerHTML=INFO.concat(INFO).map(x=>`<span><b>${esc(x)}</b></span>`).join('');
$('#eds').innerHTML=`<div class="edcard"><div class="big">#1</div><div><div class="status-line" style="margin:0 0 6px"><span class="pill warn">Inscripciones abiertas</span><span class="pill">Equipos de 3</span></div><h3>Fecha inaugural</h3><p class="muted" style="margin:4px 0 0">BABA Bar · Viernes 11 de diciembre · 19 hs</p></div></div>`;
route();""")

# Botón flotante de música con el reproductor de Spotify (abierto al cargar, tema al azar)
if SPOTIFY_TRACKS:
    uris = []
    for link in SPOTIFY_TRACKS:
        m = re.search(r"open\.spotify\.com/(?:intl-[a-z]+/)?track/([A-Za-z0-9]+)", link)
        if not m:
            raise SystemExit(f"No es el link de un tema de Spotify: {link}")
        uris.append(f"spotify:track:{m.group(1)}")
    uris_js = "[" + ",".join(f"'{u}'" for u in uris) + "]"
    height = 80
    s += f'''
<style>
.music-btn{{position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:40;width:56px;height:56px;border-radius:50%;border:0;background:var(--orange);color:#fff;display:grid;place-items:center;box-shadow:0 8px 24px rgba(0,0,0,.45)}}
.music-btn[aria-expanded="true"]{{background:var(--sky);color:var(--night)}}
.music-card{{position:fixed;right:calc(16px + env(safe-area-inset-right,0px));bottom:calc(84px + env(safe-area-inset-bottom,0px));z-index:40;width:min(340px,calc(100vw - 32px));background:var(--court);border:1px solid var(--line);border-radius:14px;padding:8px;box-shadow:0 14px 34px rgba(0,0,0,.5)}}
.music-card .mh{{display:flex;justify-content:space-between;align-items:center;padding:2px 4px 8px}}
.music-card .mh button{{border:0;background:none;color:var(--muted);font-size:24px;line-height:1;padding:0 4px}}
.music-card iframe{{display:block;width:100%;height:{height}px;border:0;border-radius:12px}}
</style>
<div class="music-card" id="music-card" hidden><div class="mh"><span class="lbl">Música para la previa</span><button id="music-close" aria-label="Cerrar reproductor">×</button></div><div id="music-slot"><div id="sp-embed"></div></div></div>
<button class="music-btn" id="music-btn" aria-label="Música" aria-expanded="false" aria-controls="music-card"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M9 3v11.6A3.5 3.5 0 1 0 11 18V8h7V3H9Z"/></svg></button>
<script>
/* El reproductor arranca cerrado y en pausa: el visitante abre el botón de música y le da play. */
(()=>{{const btn=document.getElementById('music-btn'),card=document.getElementById('music-card');const URIS={uris_js};
const toggle=open=>{{card.hidden=!open;btn.setAttribute('aria-expanded',open)}};
btn.addEventListener('click',()=>toggle(card.hidden));
document.getElementById('music-close').addEventListener('click',()=>toggle(false));
window.onSpotifyIframeApiReady=api=>{{
  api.createController(document.getElementById('sp-embed'),{{uri:URIS[Math.floor(Math.random()*URIS.length)],width:'100%',height:{height}}},c=>{{}});
}};
const sc=document.createElement('script');sc.src='https://open.spotify.com/embed/iframe-api/v1';sc.async=true;document.head.appendChild(sc);
}})();
</script>
'''

# Cupo completo: los botones de inscripción pasan a "Cupo completo" (sin link) y se avisa en la portada
CUPO_COMPLETO = True
if CUPO_COMPLETO:
    s, n = re.subn(r'<a class="btn primary" ' + re.escape(form) + r'([^>]*)>(?:Inscribí tu equipo|Inscribirme)</a>',
                   lambda m: '<span class="btn lleno" aria-disabled="true"' + ''.join(re.findall(r' style="[^"]*"', m.group(1))) + '>Cupo completo</span>', s)
    if n != 4:
        raise SystemExit(f"Esperaba 4 botones de inscripción y encontré {n}")
    sub('        <div class="lbl">Preinscripción</div>\n        <div class="cupo-big">No te quedes afuera</div>',
        '        <div class="lbl">Fecha 1</div>\n        <div class="cupo-big">Cupo completo</div>')
    sub("'After','No te quedes afuera'];", "'After','Cupo completo'];")
    sub('<span class="pill warn">Inscripciones abiertas</span>', '<span class="pill warn">Cupo completo</span>')
    sub('      <p class="lede">Vení con tu equipo a competir.', '      <div class="cupo-stamp">Cupo completo</div>\n      <p class="lede">Vení con tu equipo a competir.')
    # Una sola mención en la portada (sello) + el dato en la ficha; sin botones repetidos
    sub('<div class="cupo-stamp">Cupo completo</div>', '<div class="cupo-stamp">Fecha 1 · Cupo completo</div>')
    sub('        <span class="btn lleno" aria-disabled="true">Cupo completo</span>\n        <a class="btn ghost" href="#reglamento">', '        <a class="btn ghost" href="#reglamento">')
    sub('<dt>Inscripción</dt><dd>A confirmar</dd>', '<dt>Inscripción</dt><dd>Cerrada · 16 equipos</dd>')
    s, k = re.subn(r'\n      <div class="cupo">\n        <div class="lbl">Fecha 1</div>.*?</span>\n      </div>', '', s, count=1, flags=re.S)
    s, k2 = re.subn(r'\n  <div class="sec">\n    <div class="insc">.*?</div>\n  </div>\n', '\n', s, count=1, flags=re.S)
    s, k3 = re.subn(r'<span class="btn lleno" aria-disabled="true">Cupo completo</span>(<a class="btn ghost" href="#reglamento">)', r'\1', s)
    if (k, k2, k3) != (1, 1, 1):
        raise SystemExit(f"Limpieza de cupo: {k},{k2},{k3}")
    sub("'After','Cupo completo'];", "'After','16 equipos'];")
    s += """
<style>
.btn.lleno{background:#2A2A2A;color:#fff;cursor:default;opacity:.85}
@media (min-width:821px){.next-card{grid-template-columns:auto 1fr}}
.btn.lleno:hover{background:#2A2A2A}
.cupo-stamp{display:inline-block;margin:6px 0 10px;padding:6px 14px;border:3px solid var(--orange);color:var(--orange);border-radius:8px;font-family:var(--f-display);font-size:clamp(22px,6vw,34px);line-height:1;letter-spacing:.04em;text-transform:uppercase;transform:rotate(-3deg)}
</style>
"""

# Torneo activo: lo prende el admin (/torneo/admin, Ajustes). Prendido, "Torneo activo" lleva a /torneo con la tabla y los partidos en vivo
s += """
<style>
.live-banner{display:flex;align-items:center;gap:12px;flex-wrap:wrap;justify-content:space-between;background:var(--orange);color:#fff;border-radius:12px;padding:14px 16px;margin:0 0 18px;text-decoration:none;font-weight:700}
.live-banner .live-dot{background:#fff}
.live-banner span{display:flex;align-items:center;gap:10px}
.live-banner b{background:#fff;color:var(--orange);border-radius:8px;padding:6px 12px;white-space:nowrap}
</style>
<script>
(async()=>{
  const BAN='<a class="live-banner" href="/torneo/"><span><i class="live-dot" aria-hidden="true"></i>Fecha 1 en vivo · tabla, partidos y copas</span><b>Ver torneo</b></a>';
  const ini=document.getElementById('v-inicio');
  let pre=null;
  try{if(localStorage.getItem('bb_activo')==='1'&&ini){ini.insertAdjacentHTML('afterbegin',BAN);pre=ini.firstElementChild}}catch(e){}
  try{
    const r=await fetch('https://fvoycopsewvurlyzniwg.supabase.co/rest/v1/torneo?id=eq.1&select=activo:state->activo',{headers:{apikey:'sb_publishable_cyMMYAmDNKS0sLFAXQu6DQ_2Ku678ia'},cache:'no-store'});
    const [x]=await r.json();
    const on=!!(x&&x.activo===true);
    try{localStorage.setItem('bb_activo',on?'1':'0')}catch(e){}
    if(!on){if(pre)pre.remove();return}
    document.querySelectorAll('a[href="#torneo"]').forEach(a=>{a.href='/torneo/';a.removeAttribute('data-nav')});
    const nav=document.querySelector('nav.main a[href="/torneo/"]');
    if(nav&&!nav.querySelector('.live-dot'))nav.insertAdjacentHTML('afterbegin','<i class="live-dot" aria-hidden="true"></i>');
    if(ini&&!pre)ini.insertAdjacentHTML('afterbegin',BAN);
    if(location.hash==='#torneo')location.replace('/torneo/');
    addEventListener('hashchange',()=>{if(location.hash==='#torneo')location.href='/torneo/'});
  }catch(e){}
})();
</script>
"""

# Piel "La Bundes": la misma estética que /torneo (crema, rojo y negro, Bebas Neue, cabecera en diagonal).
# Es una capa aparte al final: con PIEL_BUNDES = False la web vuelve a verse como antes.
PIEL_BUNDES = True
if PIEL_BUNDES:
    s += """
<style>
@font-face{font-family:"Bebas Neue";font-weight:400;font-display:swap;src:url(/torneo/fonts/bebas-neue-latin-400-normal.woff2) format("woff2")}
:root{
  --night:#F4EFE6; --court:#FFFDF8; --court-2:#EAE2D3; --line:#DED4C3;
  --sky:#121212; --sky-soft:rgba(18,18,18,.07); --orange:#D6162E; --orange-soft:#FCE6E9;
  --ink:#121212; --muted:#6F675B; --live:#D6162E;
  --f-display:"Bebas Neue","Oswald","Arial Narrow",sans-serif;
}
body{background:var(--night)}
h1,h2,h3{letter-spacing:.015em;line-height:.88}
h2{font-size:clamp(40px,6vw,56px)}
h3{font-size:26px}
.eyebrow{color:var(--orange);font-weight:700}

/* cabecera roja con diagonal negra, como el torneo */
header.top{background:var(--orange);border-bottom:0;backdrop-filter:none;overflow:hidden}
header.top::before{content:"";position:absolute;right:-60px;top:0;height:100%;width:44%;background:var(--ink);transform:skewX(-18deg);transform-origin:bottom;pointer-events:none}
header.top .top-row{position:relative;z-index:1}
.brand b{font-family:var(--f-display);font-size:38px;color:#fff;letter-spacing:.02em}
.brand b span{color:var(--ink)}
.avatar{background:#fff;border-radius:6px;padding:3px;height:42px}
nav.main a{font-family:var(--f-display);font-weight:400;font-size:21px;letter-spacing:.05em;color:rgba(255,255,255,.72);border-radius:0;padding:8px 12px 5px;border-bottom:4px solid transparent}
nav.main a:hover{color:#fff}
nav.main a.on{background:transparent;color:#fff;border-bottom-color:#fff}
nav.main .live-dot{background:#fff;box-shadow:0 0 0 0 rgba(255,255,255,.6)}
@media (max-width:640px){.brand b{font-size:32px}nav.main a{font-size:19px;padding-inline:10px}}
.ticker{background:var(--ink)}
.ticker .tag{background:var(--orange)}

/* botones y etiquetas */
.btn{font-family:var(--f-display);font-weight:400;font-size:22px;letter-spacing:.05em;border-radius:4px;padding:11px 18px 8px}
.btn.primary{background:var(--orange)} .btn.primary:hover{background:#A80F23}
.btn.ghost{color:var(--ink);box-shadow:inset 0 0 0 2px var(--ink)}
.pill{border-radius:0;transform:skewX(-12deg);background:var(--ink);color:#fff;border:0}
.pill.warn,.pill.live{background:var(--orange);color:#fff;border:0}
.live-banner{background:var(--ink);border-radius:8px;border-left:6px solid var(--orange)}
.live-banner b{background:var(--orange);color:#fff;font-family:var(--f-display);font-weight:400;font-size:20px;letter-spacing:.04em;border-radius:4px}
.cupo-stamp{border-color:var(--orange);color:var(--orange);font-size:clamp(28px,7vw,42px);padding:6px 14px 3px}

/* tarjetas: fondo papel y filete rojo a la izquierda */
.next-card,.step,.copa-tile,.score-ex div,.edcard,.rules,.insc,.tcard,.op{background:var(--court);border-color:var(--line)}
.step,.score-ex div{border-left:5px solid var(--orange)}
.next-card .ed,.edcard .big{color:var(--orange)}
.stats{background:var(--ink);border:0}
.stats div{border-color:#2E2E2E}
.stats b{color:#fff;font-size:54px}
.stats span{color:#A79F92}
.copa-tile b,.copa-pick button,.edcard .champs small{font-size:24px;letter-spacing:.04em}
.tl::before{border-color:var(--orange)}
.tl time{color:var(--orange);font-family:var(--f-display);font-weight:400;font-size:26px;letter-spacing:.03em}
.tl b{font-family:var(--f-display);font-weight:400;font-size:24px;letter-spacing:.04em}
.slogan{color:var(--ink)}
.rule h3{color:var(--ink)}
.rule.imp{background:var(--orange-soft)}
.rn{background:var(--orange)}
footer.foot{background:var(--ink);color:#A79F92;border-top:4px solid var(--orange)}
footer.foot a{color:#fff}
footer.foot .muted{color:#A79F92}
</style>
"""

(here / "index.html").write_text(as_document(s))
print("index.html y bundesbirra-demo.html listos")
