# -*- coding: utf-8 -*-
"""Genera los PDF institucionales de la documentación técnica de Nexus.

Cada documento sale con su portada, su código (NEX-DOC-0X), una ficha de
control, los diagramas Mermaid dibujados y un pie con «Página N de M». Además
se compone un volumen completo con portada general e índice.

    python tools/docs-a-pdf.py            # escribe docs/pdf/

Requisitos: Python con `markdown`, `pypdf` y `reportlab`, y Microsoft Edge
(o Chrome) para imprimir. Los diagramas usan Mermaid desde su CDN, así que hace
falta red al generar.

Por qué Edge y no una biblioteca de Python: el navegador ya sabe maquetar
tablas largas, partir páginas y dibujar los diagramas; una biblioteca de
maquetación pura obligaría a reimplementar todo eso para cinco documentos.
"""
import datetime
import html
import io
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile

import markdown
from pypdf import PdfReader, PdfWriter
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DOCS = os.path.join(RAIZ, 'docs')
SALIDA = os.path.join(DOCS, 'pdf')
FUENTES = os.path.join(RAIZ, 'flutter_app', 'assets', 'fonts')
LOGO = os.path.join(RAIZ, 'desktop', 'src-tauri', 'icons', '128x128@2x.png')
RUBRI = os.path.join(RAIZ, 'flutter_app', 'assets', 'rubri', 'neutral.webp')

INSTITUCION = 'Universitaria Tecnológica de Santander'
VERDE = '#0B5D3B'
LIMA = '#CAD225'

# (código, archivo, título corto para el pie, subtítulo de portada)
DOCUMENTOS = [
    ('NEX-DOC-01', 'DOCUMENTACION_TECNICA.md', 'Documentación técnica',
     'Referencia de entrada: stack, roles, modelo de datos, API, configuración y publicación'),
    ('NEX-DOC-02', 'ARQUITECTURA.md', 'Arquitectura',
     'Piezas del sistema, cómo se comunican y las decisiones que las ordenan'),
    ('NEX-DOC-03', 'ESTRUCTURA.md', 'Estructura del repositorio',
     'Mapa de carpetas y dónde va cada cosa nueva'),
    ('NEX-DOC-04', 'HISTORIA.md', 'Historia',
     'De la primera versión en Python a hoy, por etapas y versiones'),
    ('NEX-DOC-05', 'GUIA_DE_INSTALACION.md', 'Guía de instalación',
     'Usar, desarrollar y desplegar; variables, comandos y solución de problemas'),
    ('NEX-DOC-06', 'API.md', 'Referencia de la API',
     'Endpoints REST, WebSocket, reportes, riesgo y Rubri'),
]

MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio',
         'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']


def url_de(ruta):
    return 'file:///' + ruta.replace('\\', '/')


def version_actual():
    with io.open(os.path.join(RAIZ, 'desktop', 'package.json'), encoding='utf-8') as f:
        return json.load(f)['version']


def fecha_larga(d):
    return '%d de %s de %d' % (d.day, MESES[d.month - 1], d.year)


# ── Markdown → HTML ──────────────────────────────────────────────────────────

def preparar_markdown(md):
    """Separa el título (H1) y adapta lo que el PDF no puede seguir."""
    lineas = md.split('\n')
    titulo = None
    for i, linea in enumerate(lineas):
        if linea.startswith('# '):
            titulo = linea[2:].strip()
            del lineas[i]
            break
    cuerpo = '\n'.join(lineas)
    # Los diagramas Mermaid se dibujan en el navegador.
    cuerpo = re.sub(
        r'```mermaid\n(.*?)```',
        lambda m: '<pre class="mermaid">%s</pre>' % html.escape(m.group(1)),
        cuerpo, flags=re.S)
    # Un enlace a otro .md no lleva a ningún sitio dentro de un PDF: se deja el
    # texto con estilo de referencia.
    cuerpo = re.sub(r'\[([^\]]+)\]\((?!https?:)[^)]*\.(?:md|txt)(?:#[^)]*)?\)',
                    r'<span class="ref">\1</span>', cuerpo)
    cuerpo = re.sub(r'\[([^\]]+)\]\(#[^)]*\)', r'\1', cuerpo)
    # Avisos de GitHub (> [!NOTE]) a cita normal con etiqueta.
    cuerpo = re.sub(r'^> \[!(\w+)\]\s*$', lambda m: '> **%s.**' % m.group(1).capitalize(),
                    cuerpo, flags=re.M)
    return titulo, cuerpo


def a_html(md):
    cuerpo = markdown.markdown(
        md, extensions=['tables', 'fenced_code', 'sane_lists', 'md_in_html'],
        output_format='html5')
    # La firma UTS (guion de marca y punto lima) delante de cada sección.
    return cuerpo.replace('<h2>', '<h2><span class="fh"><i></i><b></b></span>')


ESTILO = """
@font-face { font-family: Inter; font-weight: 400; src: url('{fuentes}/Inter-Regular.ttf'); }
@font-face { font-family: Inter; font-weight: 600; src: url('{fuentes}/Inter-SemiBold.ttf'); }
@font-face { font-family: Inter; font-weight: 700; src: url('{fuentes}/Inter-Bold.ttf'); }
@font-face { font-family: Inter; font-weight: 800; src: url('{fuentes}/Inter-ExtraBold.ttf'); }

@page { size: A4; margin: 20mm 17mm 22mm 17mm; }
@page :first { margin: 0; }
* { box-sizing: border-box; }
html { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { font-family: Inter, 'Segoe UI', sans-serif; font-size: 9.6pt; line-height: 1.55;
       color: #1E2621; margin: 0; }

/* Portada */
.portada { width: 210mm; height: 297mm; background: {verde}; color: #fff;
           padding: 24mm 22mm 20mm; display: flex; flex-direction: column;
           position: relative; overflow: hidden; page-break-after: always; }
.portada::after { content: ''; position: absolute; left: 0; right: 0; bottom: 0;
                  height: 4mm; background: {lima}; }
.marca { display: flex; align-items: center; gap: 5mm; }
.marca .baldosa { width: 18mm; height: 18mm; background: #fff; border-radius: 4mm;
                  display: flex; align-items: center; justify-content: center; }
.marca .baldosa img { width: 13mm; height: 13mm; }
.marca .nombre { font-weight: 700; font-size: 13pt; }
.marca .inst { font-size: 9pt; opacity: .8; }
.centro { margin-top: auto; margin-bottom: auto; }
.codigo { display: inline-block; background: {lima}; color: #1E2621; font-weight: 700;
          font-size: 9pt; padding: 1.2mm 3.5mm; border-radius: 1.5mm; letter-spacing: .3px; }
.portada h1 { font-size: 36pt; line-height: 1.1; margin: 7mm 0 5mm; font-weight: 800; }
.portada .sub { font-size: 13pt; line-height: 1.45; opacity: .9; max-width: 150mm; }
.firma { display: flex; align-items: center; gap: 2.2mm; margin-top: 9mm; }
.firma .guion { width: 16mm; height: 1.6mm; background: #fff; border-radius: 1mm; }
.firma .punto { width: 2.8mm; height: 2.8mm; background: {lima}; border-radius: 50%; }
.ficha { border-collapse: collapse; width: 100%; font-size: 8.8pt; margin-bottom: 6mm; }
.ficha td { padding: 2.2mm 3mm; border-top: 1px solid rgba(255,255,255,.22); vertical-align: top; }
.ficha td:first-child { opacity: .7; width: 34mm; }
.ficha tr:last-child td { border-bottom: 1px solid rgba(255,255,255,.22); }
.rubri { position: absolute; right: 20mm; top: 24mm; width: 38mm; }
.portada h1, .portada .sub { max-width: 165mm; }

/* Cuerpo */
.cuerpo h2 { color: {verde}; font-size: 16pt; font-weight: 700; margin: 9mm 0 3mm;
             padding-bottom: 2mm; border-bottom: 1.2px solid #DCE6DF;
             break-after: avoid; page-break-after: avoid; }
.cuerpo h2 .fh { display: inline-flex; align-items: center; gap: 1mm;
                margin-right: 2.4mm; vertical-align: middle; position: relative; top: -0.6mm; }
.cuerpo h2 .fh i { display: block; width: 6mm; height: 1.3mm; background: {verde}; border-radius: 1mm; }
.cuerpo h2 .fh b { display: block; width: 1.9mm; height: 1.9mm; background: {lima}; border-radius: 50%; }
.cuerpo h3 { font-size: 11.5pt; font-weight: 700; margin: 6mm 0 2mm; color: #1E2621;
             break-after: avoid; page-break-after: avoid; }
.cuerpo h4 { font-size: 10pt; font-weight: 600; margin: 5mm 0 1.5mm; }
.cuerpo p { margin: 0 0 2.6mm; }
.cuerpo ul, .cuerpo ol { margin: 0 0 3mm; padding-left: 5.5mm; }
.cuerpo li { margin: 0.8mm 0; }
.cuerpo li::marker { color: {verde}; }
.cuerpo strong { font-weight: 700; color: #14281D; }
.cuerpo a { color: {verde}; text-decoration: none; border-bottom: 0.6px solid #9DC4AE; }
.cuerpo .ref { color: {verde}; font-weight: 600; }
.cuerpo hr { border: 0; height: 0; margin: 5mm 0; }
.cuerpo code { font-family: Consolas, 'Cascadia Mono', monospace; font-size: 8.4pt;
               background: #EEF4F0; color: #0B4A30; padding: 0.3mm 1.1mm; border-radius: 1mm; }
.cuerpo pre { background: #F4F7F5; border: 1px solid #DCE6DF; border-left: 2.4px solid {verde};
              border-radius: 2mm; padding: 3mm 3.6mm; font-size: 7.9pt; line-height: 1.45;
              white-space: pre-wrap; word-break: break-word; break-inside: avoid; margin: 0 0 3.5mm; }
.cuerpo pre code { background: none; padding: 0; color: #1E2621; font-size: inherit; }
.cuerpo pre.mermaid svg { max-height: 175mm; max-width: 100%; height: auto; }
.cuerpo pre.mermaid { background: #fff; border: 1px solid #DCE6DF; border-left-width: 1px;
                      text-align: center; white-space: normal; padding: 4mm; }
.cuerpo table { border-collapse: separate; border-spacing: 0; width: 100%; margin: 1mm 0 4mm;
                font-size: 8.4pt; border: 1px solid #DCE6DF; border-radius: 2mm; overflow: hidden; }
.cuerpo thead { display: table-header-group; }
.cuerpo th { background: {verde}; color: #fff; font-weight: 600; text-align: left;
             padding: 2mm 2.6mm; }
.cuerpo td { padding: 1.7mm 2.6mm; border-top: 1px solid #E5ECE7; vertical-align: top;
             word-break: break-word; }
.cuerpo tr { break-inside: avoid; }
.cuerpo tbody tr:nth-child(even) td { background: #F6F9F7; }
.cuerpo td code { font-size: 7.8pt; }
.cuerpo blockquote { margin: 0 0 3.5mm; padding: 2.6mm 4mm; background: #F8FAEA;
                     border-left: 2.4px solid {lima}; border-radius: 0 2mm 2mm 0; color: #2B3A30; }
.cuerpo blockquote p:last-child { margin-bottom: 0; }
.cuerpo blockquote h3 { margin-top: 1mm; }

/* Índice del volumen completo */
.indice h2 { color: {verde}; font-size: 20pt; margin: 0 0 8mm; }
.indice .fila { display: flex; align-items: baseline; gap: 3mm; padding: 3.4mm 0;
                border-bottom: 1px solid #E5ECE7; }
.indice .cod { background: #EEF4F0; color: {verde}; font-weight: 700; font-size: 8.4pt;
               padding: 0.8mm 2.4mm; border-radius: 1.2mm; }
.indice .tit { font-weight: 700; font-size: 11pt; }
.indice .des { color: #5A6B60; font-size: 8.8pt; }
.indice .pag { margin-left: auto; font-weight: 700; color: {verde}; }
"""

MERMAID = """
<script src="https://cdn.jsdelivr.net/npm/mermaid@11/dist/mermaid.min.js"></script>
<script>
  mermaid.initialize({ startOnLoad: true, securityLevel: 'loose', theme: 'base',
    themeVariables: { fontFamily: 'Inter, Segoe UI, sans-serif', fontSize: '13px',
      primaryColor: '#E8F2EC', primaryBorderColor: '#0B5D3B', primaryTextColor: '#1E2621',
      lineColor: '#0B5D3B', secondaryColor: '#F8FAEA', tertiaryColor: '#F4F7F5',
      clusterBkg: '#F6F9F7', clusterBorder: '#9DC4AE' } });
</script>
"""


def documento_html(portada, cuerpo):
    estilo = (ESTILO.replace('{fuentes}', url_de(FUENTES))
              .replace('{verde}', VERDE).replace('{lima}', LIMA))
    return ('<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">'
            '<style>%s</style>%s</head><body>%s%s</body></html>'
            % (estilo, MERMAID if 'class="mermaid"' in cuerpo else '', portada, cuerpo))


def portada_html(codigo, titulo, subtitulo, version, fecha, con_rubri=False):
    filas = [
        ('Código', codigo),
        ('Sistema', 'UTS Nexus Académico · versión %s' % version),
        ('Fecha', fecha),
        ('Institución', INSTITUCION),
        ('Elaboró', 'Grupo CIAI'),
        ('Clasificación', 'Uso interno · documentación técnica'),
    ]
    ficha = ''.join('<tr><td>%s</td><td>%s</td></tr>' % (html.escape(a), html.escape(b))
                    for a, b in filas)
    rubri = '<img class="rubri" src="%s" alt="">' % url_de(RUBRI) if con_rubri else ''
    return """
<section class="portada">
  <div class="marca">
    <div class="baldosa"><img src="{logo}" alt=""></div>
    <div><div class="nombre">UTS Nexus Académico</div><div class="inst">{inst}</div></div>
  </div>
  {rubri}
  <div class="centro">
    <span class="codigo">{codigo}</span>
    <h1>{titulo}</h1>
    <div class="sub">{sub}</div>
    <div class="firma"><span class="guion"></span><span class="punto"></span></div>
  </div>
  <table class="ficha">{ficha}</table>
</section>""".format(logo=url_de(LOGO), inst=html.escape(INSTITUCION), rubri=rubri,
                     codigo=html.escape(codigo), titulo=html.escape(titulo),
                     sub=html.escape(subtitulo), ficha=ficha)


# ── Impresión y pie de página ────────────────────────────────────────────────

def navegador():
    for ruta in [
        r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
        r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
        r'C:\Program Files\Google\Chrome\Application\chrome.exe',
        shutil.which('msedge') or '', shutil.which('google-chrome') or '',
        shutil.which('chromium') or '',
    ]:
        if ruta and os.path.exists(ruta):
            return ruta
    sys.exit('No se encontró Edge ni Chrome para imprimir los PDF.')


def dibujar_diagramas(entrada, perfil):
    """Dibuja los Mermaid una vez y deja el HTML con los SVG ya hechos.

    Imprimir directamente la página con Mermaid dejaba los diagramas en blanco:
    el SVG existe, pero la captura de impresión no siempre lo pinta. Con el DOM
    volcado y sin scripts, lo que se imprime es estático.
    """
    volcado = subprocess.run([
        navegador(), '--headless=new', '--disable-gpu', '--user-data-dir=' + perfil,
        '--allow-file-access-from-files', '--virtual-time-budget=25000',
        '--dump-dom', url_de(entrada),
    ], check=True, capture_output=True, timeout=180).stdout.decode('utf-8')
    volcado = volcado.replace('\r\n', '\n')
    if '<svg' not in volcado:
        sys.exit('Mermaid no dibujó los diagramas de %s (¿sin red?)' % entrada)
    estatico = re.sub(r'<script\b[^>]*>.*?</script>', '', volcado, flags=re.S)
    with io.open(entrada, 'w', encoding='utf-8', newline='\n') as f:
        f.write('<!DOCTYPE html>' + estatico)


def imprimir(html_texto, destino, temporal):
    entrada = os.path.join(temporal, os.path.basename(destino) + '.html')
    with io.open(entrada, 'w', encoding='utf-8') as f:
        f.write(html_texto)
    perfil = os.path.join(temporal, 'perfil')
    if 'class="mermaid"' in html_texto:
        dibujar_diagramas(entrada, perfil)
    subprocess.run([
        navegador(), '--headless=new', '--disable-gpu', '--no-pdf-header-footer',
        '--user-data-dir=' + perfil, '--allow-file-access-from-files',
        '--virtual-time-budget=25000', '--run-all-compositor-stages-before-draw',
        '--print-to-pdf=' + destino, url_de(entrada),
    ], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=180)
    if not os.path.exists(destino):
        sys.exit('El navegador no produjo %s' % destino)


def registrar_fuentes():
    pdfmetrics.registerFont(TTFont('Inter', os.path.join(FUENTES, 'Inter-Regular.ttf')))
    pdfmetrics.registerFont(TTFont('Inter-Bold', os.path.join(FUENTES, 'Inter-Bold.ttf')))


def sellar(origen, destino, rotulo, desde=1):
    """Añade el pie (código · título, institución, Página N de M) a cada página
    salvo las portadas (las primeras `desde` páginas no se numeran)."""
    lector = PdfReader(origen)
    total = len(lector.pages)
    escritor = PdfWriter()
    for n, pagina in enumerate(lector.pages):
        if n >= desde or callable(rotulo):
            texto = rotulo(n) if callable(rotulo) else rotulo
            if texto is not None:
                ancho = float(pagina.mediabox.width)
                capa = io.BytesIO()
                c = canvas.Canvas(capa, pagesize=(ancho, float(pagina.mediabox.height)))
                margen = 17 * 72 / 25.4
                y = 11 * 72 / 25.4
                c.setStrokeColor(HexColor('#DCE6DF'))
                c.setLineWidth(0.6)
                c.line(margen, y + 11, ancho - margen, y + 11)
                c.setFillColor(HexColor(LIMA))
                c.circle(margen + 2, y + 11, 1.6, stroke=0, fill=1)
                c.setFont('Inter-Bold', 7.2)
                c.setFillColor(HexColor(VERDE))
                c.drawString(margen, y, texto)
                c.setFont('Inter', 7.2)
                c.setFillColor(HexColor('#6B7A70'))
                c.drawRightString(ancho - margen, y, '%s  ·  Página %d de %d'
                                  % (INSTITUCION, n + 1, total))
                c.save()
                capa.seek(0)
                pagina.merge_page(PdfReader(capa).pages[0])
        escritor.add_page(pagina)
    # Las fuentes y el logo se repiten en cada documento del volumen: sin esto
    # el completo pesa siete veces la misma Inter.
    escritor.compress_identical_objects(remove_duplicates=True, remove_unreferenced=True)
    with open(destino, 'wb') as f:
        escritor.write(f)


def nombre_archivo(codigo, titulo):
    plano = (titulo.replace('á', 'a').replace('é', 'e').replace('í', 'i')
             .replace('ó', 'o').replace('ú', 'u').replace('ñ', 'n'))
    return '%s_%s.pdf' % (codigo, re.sub(r'[^A-Za-z0-9]+', '_', plano).strip('_'))


# ── Programa ─────────────────────────────────────────────────────────────────

def main():
    os.makedirs(SALIDA, exist_ok=True)
    registrar_fuentes()
    version = version_actual()
    fecha = fecha_larga(datetime.date.today())
    temporal = tempfile.mkdtemp(prefix='nexus-pdf-')
    try:
        crudos = []
        for codigo, archivo, corto, subtitulo in DOCUMENTOS:
            with io.open(os.path.join(DOCS, archivo), encoding='utf-8') as f:
                titulo, cuerpo_md = preparar_markdown(f.read())
            titulo = titulo or corto
            cuerpo = '<main class="cuerpo">%s</main>' % a_html(cuerpo_md)
            crudo = os.path.join(temporal, codigo + '.pdf')
            imprimir(documento_html(portada_html(codigo, titulo, subtitulo, version, fecha),
                                    cuerpo), crudo, temporal)
            final = os.path.join(SALIDA, nombre_archivo(codigo, corto))
            sellar(crudo, final, '%s · %s' % (codigo, corto))
            paginas = len(PdfReader(crudo).pages)
            crudos.append((codigo, corto, subtitulo, crudo, paginas))
            print('  %s  %-28s %3d páginas' % (codigo, corto, paginas))

        # Volumen completo: portada general + índice + los seis documentos.
        def frente(inicios):
            filas = ''.join(
                '<div class="fila"><span class="cod">%s</span><div><div class="tit">%s</div>'
                '<div class="des">%s</div></div><span class="pag">%s</span></div>'
                % (c, html.escape(t), html.escape(s), inicios.get(c, ''))
                for c, t, s, _, _ in crudos)
            indice = ('<main class="cuerpo indice"><h2>Contenido</h2>%s'
                      '<p style="margin-top:8mm;color:#5A6B60;font-size:8.6pt">Cada documento '
                      'conserva su portada y su código. La versión editable vive en '
                      '<code>docs/</code> del repositorio; este volumen se genera con '
                      '<code>python tools/docs-a-pdf.py</code>.</p></main>' % filas)
            portada = portada_html('NEX-DOC-00', 'Documentación de UTS Nexus Académico',
                                   'Volumen completo: documentación técnica, arquitectura, '
                                   'estructura, historia, instalación y API',
                                   version, fecha, con_rubri=True)
            return documento_html(portada, indice)

        frente_pdf = os.path.join(temporal, 'frente.pdf')
        imprimir(frente({}), frente_pdf, temporal)
        inicio = len(PdfReader(frente_pdf).pages) + 1
        inicios = {}
        for codigo, _, _, _, paginas in crudos:
            inicios[codigo] = inicio
            inicio += paginas
        imprimir(frente(inicios), frente_pdf, temporal)

        unido = os.path.join(temporal, 'completo.pdf')
        escritor = PdfWriter()
        for ruta in [frente_pdf] + [c[3] for c in crudos]:
            for pagina in PdfReader(ruta).pages:
                escritor.add_page(pagina)
        with open(unido, 'wb') as f:
            escritor.write(f)

        # En el volumen, las portadas (la general y la de cada documento) van sin pie.
        portadas = {0} | {inicios[c] - 1 for c in inicios}
        rotulos = {}
        for codigo, corto, _, _, paginas in crudos:
            for p in range(inicios[codigo] - 1, inicios[codigo] - 1 + paginas):
                rotulos[p] = '%s · %s' % (codigo, corto)

        def rotulo(n):
            if n in portadas:
                return None
            return rotulos.get(n, 'NEX-DOC-00 · Documentación de UTS Nexus Académico')

        completo = os.path.join(SALIDA, 'NEX-DOC-00_Documentacion_completa.pdf')
        sellar(unido, completo, rotulo, desde=0)
        print('  NEX-DOC-00  %-28s %3d páginas' % ('Volumen completo', len(PdfReader(completo).pages)))
    finally:
        shutil.rmtree(temporal, ignore_errors=True)


if __name__ == '__main__':
    main()
