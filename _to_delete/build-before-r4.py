#!/usr/bin/env python3
"""Centro Español Eindhoven — сборка сайта (NL в корне, EN /en/, ES /es/).
Запуск (из любой папки):  python3 sites/centro-espanol-eindhoven/_notes/build.py
Что делает:
 1. Фильм: _notes/frames/k1..k7.png -> public/assets/film/k*.webp (+ -m.webp портрет для mobile);
           _notes/clips/c1..c6.mp4 -> public/assets/film/c*.mp4 (H.264, каждый кадр ключевой -g 1, для скраба) + c*.webm (VP9) + c*-m.mp4.
    Есть кадр, нет клипа -> на сайте плавный ken-burns/crossfade между кадрами. Нет кадра -> тёплый градиент-атмосфера.
    Повторный запуск подхватывает новые кадры/клипы (перекодирует только то, что новее результата). ffmpeg обязателен только для медиа.
 2. Vendor (three, gsap, lenis, motion-kit) из tools/vendor -> public/assets/vendor.
 3. Все страницы × 3 языка, 404, sitemap.xml, robots.txt, _headers; версии ?v= по содержимому файлов.
Флаги: --no-media (не трогать фильм), --force-media (перекодировать всё).
"""
import hashlib, html, json, os, re, shutil, subprocess, sys

N = os.path.dirname(os.path.abspath(__file__))
SITE_DIR = os.path.dirname(N)
PUB = os.path.join(SITE_DIR, 'public')
ROOT = os.path.abspath(os.path.join(SITE_DIR, '..', '..'))
VENDOR = os.path.join(ROOT, 'tools', 'vendor')
SITE = 'https://centro-espanol-eindhoven.krasnovaanastasiia.workers.dev'  # домен: поменять здесь и пересобрать
TEL, TEL_H, WA = '+31402521708', '040 252 1708', '31402521708'
ADDR1, ADDR2 = 'Hugo de Grootplein 47A', '5652 LL Eindhoven'
OSM = 'https://www.openstreetmap.org/search?query=Hugo%20de%20Grootplein%2047A%20Eindhoven'
GMAPS = 'https://www.google.com/maps/search/?api=1&query=Hugo+de+Grootplein+47A+5652+LL+Eindhoven'
AMAPS = 'https://maps.apple.com/?q=Hugo+de+Grootplein+47A,+5652+LL+Eindhoven'
FOCUS = {i: 0.5 for i in range(1, 8)}
# Плохая середина клипа: (a, b) секунд — вырезается, стык закрывает crossfade 0.25 с. Проверено кадрами 11.12: c4 морфинг мидий, c5 смаз стакана.
CLIP_CUT = {4: (0.6, 1.3), 5: (0.62, 1.18)}
XF = 0.25
# Хорошее только начало клипа: берём [0, X] с, дальше crossfade 0.4 с в кадр k(i+1) (раунд 2 критика: c2 морф шторы после 1.2 с, c3 «лампа-гриб»)
CLIP_HEAD = {2: 0.88, 3: 0.8}  # горизонтальный центр портретного кропа для mobile (0..1) по кадру
ARGS = set(sys.argv[1:])

# ───────────────────────── 1. ФИЛЬМ ─────────────────────────
FILM_OUT = os.path.join(PUB, 'assets', 'film')

def newer(src, dst):
    return '--force-media' in ARGS or not os.path.exists(dst) or os.path.getmtime(src) > os.path.getmtime(dst)

def ff(args):
    r = subprocess.run(['ffmpeg', '-y', '-hide_banner', '-loglevel', 'error'] + args, capture_output=True, text=True)
    if r.returncode:
        print('  ffmpeg ошибка:', r.stderr.strip()[-300:])
    return r.returncode == 0

def portrait_crop(fx):
    # 3:4 портрет из ландшафта, центр по fx
    return f"crop='min(iw,ih*3/4)':ih:'(iw-min(iw,ih*3/4))*{fx}':0"

def stale(paths):
    # источник исчез (например, клип перегенерируется) -> старый результат уезжает в _notes/_to_delete/film_stale, сайт берёт ken-burns
    dst = os.path.join(N, '_to_delete', 'film_stale'); moved = 0
    for p in paths:
        if os.path.exists(p):
            os.makedirs(dst, exist_ok=True); b = os.path.basename(p); t = os.path.join(dst, b); k = 1
            while os.path.exists(t): t = os.path.join(dst, f'{k}_{b}'); k += 1
            shutil.move(p, t); moved += 1
    if moved: print(f'  убрано устаревших файлов: {moved} -> _notes/_to_delete/film_stale')

def head_clip(i, src):
    X = CLIP_HEAD[i]; nxt = next((os.path.join(N, 'frames', f'k{i + 1}.{e}') for e in ('png', 'jpg', 'webp') if os.path.exists(os.path.join(N, 'frames', f'k{i + 1}.{e}'))), None)
    if not nxt: return src
    d = os.path.join(N, 'clips', '_cut'); os.makedirs(d, exist_ok=True); out = os.path.join(d, f'c{i}_head_{X}.mp4')
    if newer(src, out) or newer(nxt, out):
        print(f'  клип c{i}: беру 0–{X} с + crossfade в k{i + 1}')
        r = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', src], capture_output=True, text=True)
        try: w, h = (int(v) for v in r.stdout.strip().split(',')[:2])
        except Exception: w, h = 1280, 720
        ok = ff(['-i', src, '-loop', '1', '-t', '1', '-i', nxt, '-filter_complex',
                 f'[0:v]trim=0:{X},setpts=PTS-STARTPTS,fps=24,scale={w}:{h},setsar=1,format=yuv420p[a];'
                 f'[1:v]fps=24,scale={w}:{h}:force_original_aspect_ratio=increase,crop={w}:{h},setsar=1,format=yuv420p,trim=0:0.6,setpts=PTS-STARTPTS[b];'
                 f'[a][b]xfade=transition=fade:duration=0.4:offset={X - 0.4:.2f},format=yuv420p[v]', '-map', '[v]', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', out])
        if not ok: return src
    return out

def cut_clip(i, src):
    if i in CLIP_HEAD: return head_clip(i, src)
    if i not in CLIP_CUT: return src
    a, b = CLIP_CUT[i]; d = os.path.join(N, 'clips', '_cut'); os.makedirs(d, exist_ok=True)
    out = os.path.join(d, f'c{i}_cut_{a}-{b}.mp4')
    if newer(src, out):
        print(f'  клип c{i}: вырезаю {a}–{b} с, стык crossfade {XF} с')
        ok = ff(['-i', src, '-filter_complex', f'[0:v]split[x][y];[x]trim=0:{a + XF / 2},setpts=PTS-STARTPTS[p];[y]trim=start={b - XF / 2},setpts=PTS-STARTPTS[q];'
                 f'[p][q]xfade=transition=fade:duration={XF}:offset={a - XF / 2},format=yuv420p[v]', '-map', '[v]', '-c:v', 'libx264', '-crf', '14', '-preset', 'fast', out])
        if not ok: return src
    return out

def build_film():
    os.makedirs(FILM_OUT, exist_ok=True)
    have_ff = shutil.which('ffmpeg') is not None
    man = {'k': [None] * 7, 'c': [None] * 6}
    for i in range(1, 8):
        src = next((os.path.join(N, 'frames', f'k{i}.{e}') for e in ('png', 'jpg', 'jpeg', 'webp') if os.path.exists(os.path.join(N, 'frames', f'k{i}.{e}'))), None)
        d, m = os.path.join(FILM_OUT, f'k{i}.webp'), os.path.join(FILM_OUT, f'k{i}-m.webp')
        if src and have_ff and '--no-media' not in ARGS:
            if newer(src, d):
                print(f'  кадр k{i} -> webp'); ff(['-i', src, '-vf', 'scale=1600:-2:flags=lanczos', '-c:v', 'libwebp', '-quality', '80', d])
            if newer(src, m):
                ff(['-i', src, '-vf', portrait_crop(FOCUS[i]) + ',scale=780:1040:flags=lanczos', '-c:v', 'libwebp', '-quality', '78', m])
        if not src and '--no-media' not in ARGS: stale([d, m])
        if os.path.exists(d):
            man['k'][i - 1] = {'d': f'/assets/film/k{i}.webp', 'm': f'/assets/film/k{i}-m.webp' if os.path.exists(m) else f'/assets/film/k{i}.webp'}
    for i in range(1, 7):
        src = next((os.path.join(N, 'clips', f'c{i}.{e}') for e in ('mp4', 'mov', 'webm') if os.path.exists(os.path.join(N, 'clips', f'c{i}.{e}'))), None)
        o_mp4, o_webm, o_m = (os.path.join(FILM_OUT, f'c{i}{s}') for s in ('.mp4', '.webm', '-m.mp4'))
        if not src and '--no-media' not in ARGS: stale([o_mp4, o_webm, o_m])
        if src and have_ff and '--no-media' not in ARGS:
            src = cut_clip(i, src)
            if newer(src, o_mp4):
                print(f'  клип c{i} -> mp4 (-g 1)')
                ff(['-i', src, '-an', '-vf', 'scale=1280:-2:flags=lanczos,fps=24,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '25',
                    '-g', '1', '-keyint_min', '1', '-sc_threshold', '0', '-movflags', '+faststart', o_mp4])
            if newer(src, o_webm):
                print(f'  клип c{i} -> webm')
                ff(['-i', src, '-an', '-vf', 'scale=1280:-2:flags=lanczos,fps=24', '-c:v', 'libvpx-vp9', '-b:v', '0', '-crf', '38', '-g', '1',
                    '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', o_webm])
            if newer(src, o_m):
                ff(['-i', src, '-an', '-vf', portrait_crop(0.5) + ',scale=540:720:flags=lanczos,fps=24,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow',
                    '-crf', '27', '-g', '1', '-keyint_min', '1', '-sc_threshold', '0', '-movflags', '+faststart', o_m])
        if os.path.exists(o_mp4):
            man['c'][i - 1] = {'mp4': f'/assets/film/c{i}.mp4', 'webm': f'/assets/film/c{i}.webm' if os.path.exists(o_webm) else None,
                               'm': f'/assets/film/c{i}-m.mp4' if os.path.exists(o_m) else f'/assets/film/c{i}.mp4'}
    if not have_ff:
        print('  ffmpeg не найден: медиа фильма не обновлены')
    print(f"  фильм: кадров {sum(1 for x in man['k'] if x)}/7, клипов {sum(1 for x in man['c'] if x)}/6")
    return man

# ───────────────────────── 2. VENDOR ─────────────────────────
VENDOR_FILES = ['three.module.min.js', 'lenis.min.js', 'motion-kit.js', 'motion-kit.css', 'gsap/gsap.min.js', 'gsap/ScrollTrigger.min.js', 'gsap/Flip.min.js',
                'gsap/SplitText.min.js', 'three-addons/environments/RoomEnvironment.js', 'three-addons/geometries/RoundedBoxGeometry.js',
                'three-addons/postprocessing/EffectComposer.js', 'three-addons/postprocessing/RenderPass.js', 'three-addons/postprocessing/ShaderPass.js',
                'three-addons/postprocessing/OutputPass.js', 'three-addons/postprocessing/MaskPass.js', 'three-addons/postprocessing/Pass.js',
                'three-addons/postprocessing/UnrealBloomPass.js', 'three-addons/shaders/CopyShader.js', 'three-addons/shaders/OutputShader.js',
                'three-addons/shaders/LuminosityHighPassShader.js']

def copy_vendor():
    for f in VENDOR_FILES:
        s, d = os.path.join(VENDOR, f), os.path.join(PUB, 'assets', 'vendor', f)
        if os.path.exists(s):
            os.makedirs(os.path.dirname(d), exist_ok=True)
            if not os.path.exists(d) or open(s, 'rb').read() != open(d, 'rb').read():
                shutil.copy2(s, d)
        elif not os.path.exists(d):
            print('  нет vendor-файла', f)

def ver(path):
    p = os.path.join(PUB, path.lstrip('/'))
    return path + '?v=' + (hashlib.md5(open(p, 'rb').read()).hexdigest()[:8] if os.path.exists(p) else '0')

# ───────────────────────── 3. ДАННЫЕ ─────────────────────────
LANGS = ['nl', 'en', 'es']
PFX = {'nl': '', 'en': '/en', 'es': '/es'}
SLUG = {'nl': {'home': '', 'kaart': 'kaart', 'club': 'club', 'contact': 'contact'},
        'en': {'home': '', 'kaart': 'menu', 'club': 'club', 'contact': 'contact'},
        'es': {'home': '', 'kaart': 'carta', 'club': 'club', 'contact': 'contacto'}}
RT = {'home': 'CASA', 'kaart': 'LA CARTA', 'club': 'EL CLUB', 'contact': 'CONTACTO'}

def url(lang, page, frag=''):
    s = SLUG[lang][page]
    return (PFX[lang] + '/' + (s + '/' if s else '')) + frag

CATS = [  # id, ES-название, подпись NL/EN/ES, иконка
    ('calientes', 'Tapas calientes', {'nl': 'warm uit de keuken', 'en': 'hot from the kitchen', 'es': 'recién salidas de la cocina'}, 'cazuela'),
    ('frias', 'Tapas frías', {'nl': 'koud, om te delen', 'en': 'cold, for sharing', 'es': 'frías, para compartir'}, 'tabla'),
    ('mar', 'Del mar', {'nl': 'vis & zeevruchten', 'en': 'fish & seafood', 'es': 'pescado y marisco'}, 'concha'),
    ('arroces', 'Arroces', {'nl': 'paella — vraag ernaar', 'en': 'paella — ask for it', 'es': 'paella — pregunta'}, 'paellera'),
    ('bebidas', 'Bebidas', {'nl': 'sangria, wijn, bier', 'en': 'sangria, wine, beer', 'es': 'sangría, vino, cerveza'}, 'jarra'),
    ('postres', 'Postres & café', {'nl': 'zoet & koffie', 'en': 'sweet & coffee', 'es': 'dulce y café'}, 'flan'),
]
D = lambda nl, en, es: {'nl': nl, 'en': en, 'es': es}
DISHES = {
    'calientes': [('gambas', 'Gambas al ajillo', D('garnalen in knoflookolie', 'prawns in garlic oil', 'gambas en aceite de ajo')),
                  ('bravas', 'Patatas bravas', D('gebakken aardappel, pittige saus', 'fried potatoes, spicy sauce', 'patatas fritas, salsa picante')),
                  ('tortilla', 'Tortilla española', D('Spaanse aardappelomelet', 'Spanish potato omelette', 'tortilla de patatas')),
                  ('croquetas', 'Croquetas', D('romige kroketjes', 'creamy croquettes', 'croquetas cremosas')),
                  ('albondigas', 'Albóndigas', D('gehaktballetjes in tomatensaus', 'meatballs in tomato sauce', 'albóndigas en salsa de tomate')),
                  ('chorizo', 'Chorizo al vino', D('chorizo in rode wijn', 'chorizo in red wine', 'chorizo al vino tinto')),
                  ('padron', 'Pimientos de padrón', D('gebakken groene pepertjes', 'blistered green peppers', 'pimientos fritos con sal'))],
    'frias': [('aceitunas', 'Aceitunas', D('olijven', 'olives', 'aceitunas aliñadas')),
              ('jamon', 'Jamón serrano', D('gedroogde ham', 'cured ham', 'jamón curado')),
              ('manchego', 'Queso manchego', D('schapenkaas uit La Mancha', "sheep's cheese from La Mancha", 'queso de oveja de La Mancha')),
              ('boquerones', 'Boquerones en vinagre', D('ansjovis in azijn', 'anchovies in vinegar', 'boquerones en vinagre')),
              ('ensaladilla', 'Ensaladilla rusa', D('Spaanse aardappelsalade', 'Spanish potato salad', 'ensaladilla de patata')),
              ('pan', 'Pan con tomate', D('brood met tomaat en olie', 'bread with tomato and oil', 'pan con tomate y aceite'))],
    'mar': [('calamares', 'Calamares a la romana', D('gefrituurde inktvisringen', 'fried squid rings', 'calamares rebozados')),
            ('mejillones', 'Mejillones', D('mosselen', 'mussels', 'mejillones')),
            ('pulpo', 'Pulpo a la gallega', D('octopus met paprika', 'octopus with paprika', 'pulpo con pimentón')),
            ('pescaito', 'Pescaíto frito', D('gefrituurde visjes', 'fried small fish', 'pescado frito'))],
    'arroces': [('paella', 'Paella', D('vraag of en wanneer er paella is', 'ask whether and when there is paella', 'pregunta si hay paella y cuándo'))],
    'bebidas': [('sangria', 'Sangría', D('per glas of in de kan', 'by the glass or the jug', 'por copa o en jarra')),
                ('vino', 'Vino tinto / blanco', D('rode of witte wijn', 'red or white wine', 'tinto o blanco')),
                ('cerveza', 'Cerveza', D('bier', 'beer', 'cerveza')),
                ('refrescos', 'Refrescos', D('frisdrank', 'soft drinks', 'refrescos'))],
    'postres': [('flan', 'Flan', D('karamelpudding', 'caramel custard', 'flan con caramelo')),
                ('crema', 'Crema catalana', D('room met gebrande suiker', 'custard with burnt sugar', 'crema con azúcar quemado')),
                ('cafe', 'Café solo / con leche', D('espresso of met melk', 'espresso or with milk', 'solo o con leche'))],
}
PARTS = [  # 3D-выноски: категория (или club), заголовок, деталь
    ('calientes', 'Tapas calientes', D('gambas al ajillo · bravas · tortilla', 'gambas al ajillo · bravas · tortilla', 'gambas al ajillo · bravas · tortilla')),
    ('frias', 'Tapas frías', D('jamón · manchego · aceitunas', 'jamón · manchego · aceitunas', 'jamón · manchego · aceitunas')),
    ('mar', 'Del mar', D('mejillones · pulpo · calamares', 'mejillones · pulpo · calamares', 'mejillones · pulpo · calamares')),
    ('arroces', 'Arroces', D('paella — vraag ernaar', 'paella — ask for it', 'paella — pregunta')),
    ('bebidas', 'Bebidas', D('sangria in de kan · vino · cerveza', 'sangria by the jug · vino · cerveza', 'sangría en jarra · vino · cerveza')),
    ('postres', 'Postres & café', D('flan · crema catalana · café', 'flan · crema catalana · café', 'flan · crema catalana · café')),
    ('club', 'El club', D('Hugo de Grootplein 47A', 'Hugo de Grootplein 47A', 'Hugo de Grootplein 47A')),
]

T = {  # интерфейс и тексты
 'nl': dict(
  nav=['Home', 'Kaart', 'Club', 'Contact'], call=f'Bel {TEL_H}', call_s='Bel', menu='Menu', close='Sluiten', skip='Naar de inhoud',
  status_open='Nu open tot 00:00', status_today='Vandaag open om {t}', status_fri='Open vrijdag om 17:00',
  stamp='ABIERTO · vr 17–00 · za/zo 12–00',
  days=['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo'], days_l=['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'],
  closed='dicht', hours_note='Openingstijden volgens online vermeldingen — bel even om zeker te zijn.',
  rating='Google ± 4,5 ★ · ruim <b data-count="200">200</b> reviews', rating_src='Openbare beoordelingen, geen citaten. Stand december 2026.',
  ft_cta='Het rolluik is *open.*', ft_menu='Bekijk de kaart', ft_rights='© Centro Español Eindhoven · site door ITty Company',
  ft_addr='Adres', ft_open='Open', ft_go='Ga naar', ft_lang='Taal', sfeer="Sfeerbeelden, geen foto's van de zaak.",
  title_home='Centro Español Eindhoven — Spaans restaurant & tapas in Strijp',
  desc_home='Spaanse keuken, tapas en sangria aan het Hugo de Grootplein 47A. Vr 17–00, za–zo 12–00. Bel 040 252 1708.',
  # film
  ch=[('17:00 · STRIJP, EINDHOVEN', 'Vrijdag, vijf uur. / Het rolluik gaat *omhoog.*', 'Spaanse keuken, tapas en sangria aan het Hugo de Grootplein. Alleen vrijdag, zaterdag en zondag — dan wel tot middernacht.'),
      ('17:01', 'Het rolluik gaat *omhoog.*', 'Open op vrijdag 17–24, zaterdag en zondag 12–24. Maandag tot en met donderdag dicht.'),
      ('17:30', 'Tafels gedekt. / *Lampen aan.*', 'Witte kleden, houten stoelen, de bar achterin. Het kan er luid en druk zijn — in het weekend is reserveren slim.'),
      ('19:00', 'Tapas, / *warm uit de keuken.*', 'Huisgemaakt, zoals in Spanje: kleine borden om te delen. Bijvoorbeeld gambas al ajillo, patatas bravas of tortilla.'),
      ('20:30', 'Iets van de *zee.*', 'Vis en zeevruchten horen erbij. Vraag wat er vandaag is.'),
      ('22:00', 'Sangria / *in de kan.*', 'Door gasten vaak genoemd. Wijn, bier en koffie staan ook klaar.'),
      ('00:00', 'Sobremesa. / *Tot volgend weekend.*', 'Koffie, flan, nog een glas sangria. Om 00:00 gaat het rolluik dicht — vrijdag om 17:00 weer open.')],
  cta_build='Stel je tafel samen', scroll='scroll',
  mesa_lbl='LA MESA · 3D', mesa_h='Zeven borden, / *één tafel.*', mesa_p='Scroll: het rolluik gaat op en de tafel valt uiteen. Tik een bord aan — zo vind je het in de kaart.',
  mesa_go='naar de kaart', mesa_nogl='Je browser toont geen 3D. De kaart werkt gewoon.',
  when_lbl='WANNEER', when_h='Drie dagen. / *Tot middernacht.*', when_p='Vr 17–00 · Za 12–00 · Zo 12–00 · Ma–do dicht. Reserveren is slim in het weekend.',
  zes_lbl='DE KAART IN ZES', zes_h='Wat komt er / *op tafel?*', zes_p='Een voorbeeld van wat een Spaanse kaart brengt. De echte kaart en prijzen hoor je in de zaak.', zes_go='Bekijk',
  gast_lbl='WAT GASTEN WAARDEREN', gast_h='Wat gasten / *noemen.*',
  gast=['Gezellig', 'Huisgemaakte tapas', 'Betaalbaar', 'Vriendelijke bediening', 'De sangria', 'Luid & druk — muziek en tv aan'],
  prak_lbl='PRAKTISCH', prak_h='Goed om te *weten.*',
  prak=[('Contant meenemen', 'Pinnen is misschien niet mogelijk — te bevestigen.'), ('Vr 17–24 · za/zo 12–24', 'Maandag tot en met donderdag dicht.'),
        ('Rolstoeltoegankelijk', 'Volgens online vermeldingen.'), ('Reserveren aanbevolen', 'Zeker op zaterdag en zondag.')],
  # kaart
  title_kaart='La carta — Centro Español Eindhoven', desc_kaart='Voorbeeld van de Spaanse kaart: tapas, del mar, paella, sangria. Stel je tafel samen en bel of app.',
  k_h='La *carta.*', k_lead='Wat je hier ziet is een voorbeeld van een Spaanse kaart — de echte kaart en prijzen hoor je in de zaak. Stel je bestelling samen en bel of app ons.',
  k_hint='Draai aan de tafel — tik een bord aan.', k_all='Alles', tag='voorbeeld · te bevestigen · prijs op aanvraag', add='+ op tafel', note_ph='notitie (bijv. zonder ui)',
  cart_h='Jouw *tafel.*', cart_empty='Je tafel is nog leeg. Begin met iets kleins — tapas zijn om te delen.', cart_n='Aantal personen',
  here='Hier eten', away='Afhalen (te bevestigen)', day='Dag', time='Tijd', name='Naam', remark='Opmerking', choose='kies…',
  total='Totaal: prijs op aanvraag — we bevestigen telefonisch.', b_call=f'Bel {TEL_H}', b_wa='WhatsApp (te bevestigen)', b_wa_n='als WhatsApp beschikbaar is — te bevestigen',
  b_copy='Kopieer bestelling', copied='Gekopieerd ✓', err_name='Vul je naam in.', err_day='Kies een dag en tijd.', err_empty='Zet eerst iets op tafel.',
  my_table='Jouw tafel', clear='Leegmaken', remove='verwijder',
  msg='Hola! Bestelling/reservering Centro Español — {dag} {tijd}, {n} personen, {mode}: {lijst}. Naam: {naam}. Opmerking: {opm}',
  allerg_h='Allergieën?', allerg_p='Vraag het in de zaak of bel even — we vertellen je wat erin zit.',
  paella_h='Paella?', paella_p='Of en wanneer er paella is, hoor je telefonisch. Vraag het ruim van tevoren.',
  # club
  title_club='Over ons — Centro Español Eindhoven', desc_club='Een Spaanse plek in Strijp: eten, drinken en samen aan tafel. Geen poespas — borden op tafel, sangria in de kan.',
  c_h='Een Spaans / *centrum.*', c_lead='Centro Español, ook bekend als Spaans Centrum, is een Spaanse plek in Strijp: eten, drinken en samen aan tafel. Geen poespas — borden op tafel, sangria in de kan.',
  c_hk_lbl='DE HUISKAMER', c_hk_h='Lange tafels. / *Muziek aan.*',
  c_hk_p='Lange tafels, muziek, de tv aan. Op vrijdagavond kan het luid en druk zijn. Wie het rustiger wil, komt op zaterdag of zondag rond 12:00, als het rolluik net open is.',
  c_hm_lbl='HUISGEMAAKT', c_hm=[('Om te delen', 'Gambas al ajillo, patatas bravas, tortilla: kleine borden in het midden van de tafel.'), ('Vers gemaakt', 'Spaanse keuken van vers gemaakte gerechten en tapas.'),
                                ('Van de zee', 'Vis en zeevruchten horen erbij — vraag wat er vandaag is.')],
  c_num_lbl='IN CIJFERS', c_num=[('200', '+', 'Google-reviews, gemiddeld ± 4,5 ★'), ('3', '', 'dagen per week open: vr, za, zo'), ('12', ':00', 'in het weekend gaat het rolluik al op')],
  c_ev_lbl='EVENEMENTEN', c_ev_h='Iets te *vieren?*', c_ev_p=f'Of benieuwd naar wat er speelt? Vraag in de zaak of bel {TEL_H}.',
  # contact
  title_contact='Contact & reserveren — Centro Español Eindhoven', desc_contact='Hugo de Grootplein 47A, 5652 LL Eindhoven. Vr 17–00, za–zo 12–00. Reserveren: bel 040 252 1708.',
  ct_h='Ven a / *la mesa.*', ct_lead='Vr 17–24, za en zo 12–24. Bel voor een tafel — in het weekend is reserveren slim.',
  ct_addr_lbl='ADRES', ct_maps='Open in kaart', ct_osm='OpenStreetMap', ct_g='Google Maps', ct_a='Apple Kaarten', ct_hours_lbl='OPENINGSTIJDEN', ct_today='vandaag',
  ct_res_lbl='RESERVEREN', ct_res_h='Tafel *reserveren.*', ct_res_p='Vul in, kies bel, WhatsApp of kopiëren. De site verstuurt zelf niets — je bevestigt telefonisch.',
  ct_prak=['Reserveren aanbevolen', 'Rolstoeltoegankelijk', 'Neem contant mee (te bevestigen)'],
  res_msg='Hola! Reservering Centro Español — {dag} {tijd}, {n} personen. Naam: {naam}. Opmerking: {opm}',
  title_404='Gesloten — Centro Español', e404_h='Gesloten.', e404_p='Achter dit rolluik is niets. Probeer de kaart of ga terug naar huis.', e404_home='Naar home',
 ),
 'en': dict(
  nav=['Home', 'Menu', 'Club', 'Contact'], call=f'Call {TEL_H}', call_s='Call', menu='Menu', close='Close', skip='Skip to content',
  status_open='Open now until midnight', status_today='Opens today at {t}', status_fri='Opens Friday at 5 pm',
  stamp='ABIERTO · Fri 5pm–12 · Sat/Sun 12–12',
  days=['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'], days_l=['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'],
  closed='closed', hours_note='Opening hours from online listings — please call to be sure.',
  rating='Google ± 4.5 ★ · over <b data-count="200">200</b> reviews', rating_src='Public ratings, no quotes. As of December 2026.',
  ft_cta='The shutter is *up.*', ft_menu='See the menu', ft_rights='© Centro Español Eindhoven · site by ITty Company',
  ft_addr='Address', ft_open='Open', ft_go='Go to', ft_lang='Language', sfeer='Mood images, not photos of the restaurant.',
  title_home='Centro Español Eindhoven — Spanish restaurant & tapas', desc_home='Spanish home cooking, tapas and sangria on Hugo de Grootplein 47A, Eindhoven. Fri 5 pm–midnight, Sat–Sun noon–midnight. Call 040 252 1708.',
  ch=[('5 PM · STRIJP, EINDHOVEN', "Friday, five o'clock. / The shutter goes *up.*", 'Spanish home cooking, tapas and sangria on Hugo de Grootplein. Friday, Saturday and Sunday only — until midnight.'),
      ('5:01 PM', 'The shutter goes *up.*', 'Open Friday 5 pm–midnight, Saturday and Sunday noon–midnight. Monday to Thursday closed.'),
      ('5:30 PM', 'Tables laid. / *Lamps on.*', 'White cloths, wooden chairs, the bar at the back. It can get loud and busy — at weekends, book ahead.'),
      ('7 PM', 'Tapas, / *hot from the kitchen.*', 'Home-made, the Spanish way: small plates to share. Think gambas al ajillo, patatas bravas or tortilla.'),
      ('8:30 PM', 'Something from the *sea.*', "Fish and seafood belong here. Ask what's on today."),
      ('10 PM', 'Sangria / *by the jug.*', 'Often mentioned by guests. Wine, beer and coffee are ready too.'),
      ('MIDNIGHT', 'Sobremesa. / *See you next weekend.*', 'Coffee, flan, one more glass of sangria. At midnight the shutter comes down — Friday at 5 pm it goes up again.')],
  cta_build='Build your table', scroll='scroll',
  mesa_lbl='LA MESA · 3D', mesa_h='Seven plates, / *one table.*', mesa_p='Scroll: the shutter goes up and the table comes apart. Tap a plate to find it on the menu.',
  mesa_go='to the menu', mesa_nogl="Your browser doesn't show 3D. The menu works as usual.",
  when_lbl='WHEN', when_h='Three days. / *Until midnight.*', when_p='Fri 5 pm–midnight · Sat & Sun noon–midnight · Mon–Thu closed (to be confirmed). Booking is smart at weekends.',
  zes_lbl='THE MENU IN SIX', zes_h='What comes / *to the table?*', zes_p='An example of what a Spanish menu brings. The real menu and prices are in the restaurant.', zes_go='See',
  gast_lbl='WHAT GUESTS APPRECIATE', gast_h='What guests / *mention.*',
  gast=['Cosy', 'Home-made tapas', 'Affordable', 'Friendly service', 'The sangria', 'Loud & busy — music and TV on'],
  prak_lbl='PRACTICAL', prak_h='Good to *know.*',
  prak=[('Bring cash', 'Card payment may not be possible — to be confirmed.'), ('Fri 5–12 · Sat/Sun 12–12', 'Closed Monday to Thursday.'),
        ('Wheelchair accessible', 'According to online listings.'), ('Booking recommended', 'Especially on Saturday and Sunday.')],
  title_kaart='La carta — menu · Centro Español Eindhoven', desc_kaart='Example of the Spanish menu: tapas, seafood, paella, sangria. Build your table, then call or message.',
  k_h='La *carta.*', k_lead='This is an example of a Spanish menu — the real menu and prices are in the restaurant. Build your order, then call or message us.',
  k_hint='Spin the table — tap a plate.', k_all='All', tag='example · to be confirmed · price on request', add='+ to the table', note_ph='note (e.g. no onion)',
  cart_h='Your *table.*', cart_empty='Your table is still empty. Start with something small — tapas are for sharing.', cart_n='Number of people',
  here='Eat in', away='Take away (to be confirmed)', day='Day', time='Time', name='Name', remark='Note', choose='choose…',
  total='Total: price on request — we confirm by phone.', b_call=f'Call {TEL_H}', b_wa='WhatsApp (to be confirmed)', b_wa_n='if WhatsApp is available — to be confirmed',
  b_copy='Copy order', copied='Copied ✓', err_name='Please fill in your name.', err_day='Choose a day and time.', err_empty='Put something on the table first.',
  my_table='Your table', clear='Clear', remove='remove',
  msg='Hola! Order/booking Centro Español — {dag} {tijd}, {n} people, {mode}: {lijst}. Name: {naam}. Note: {opm}',
  allerg_h='Allergies?', allerg_p="Ask in the restaurant or give us a call — we'll tell you what's in it.",
  paella_h='Paella?', paella_p='Whether and when there is paella, you hear by phone. Ask well ahead.',
  title_club='About — Centro Español Eindhoven', desc_club='A Spanish place in Strijp: food, drinks and sitting together. No fuss — plates on the table, sangria in the jug.',
  c_h='A Spanish / *centre.*', c_lead='Centro Español, also known as Spaans Centrum, is a Spanish place in Strijp: food, drinks and sitting together. No fuss — plates on the table, sangria in the jug.',
  c_hk_lbl='THE LIVING ROOM', c_hk_h='Long tables. / *Music on.*',
  c_hk_p='Long tables, music, the TV on. Friday nights can be loud and busy. If you want it quieter, come on Saturday or Sunday around noon, just after the shutter goes up.',
  c_hm_lbl='HOME-MADE', c_hm=[('For sharing', 'Gambas al ajillo, patatas bravas, tortilla: small plates in the middle of the table.'), ('Freshly made', 'Spanish cooking: freshly made dishes and tapas.'),
                               ('From the sea', "Fish and seafood belong here — ask what's on today.")],
  c_num_lbl='IN NUMBERS', c_num=[('200', '+', 'Google reviews, around 4.5 ★ on average'), ('3', '', 'days a week open: Fri, Sat, Sun'), ('12', ':00', 'at weekends the shutter goes up at noon')],
  c_ev_lbl='EVENTS', c_ev_h='Something to *celebrate?*', c_ev_p=f"Or curious about what's on? Ask in the restaurant or call {TEL_H}.",
  title_contact='Contact & booking — Centro Español Eindhoven', desc_contact='Hugo de Grootplein 47A, 5652 LL Eindhoven. Fri 5 pm–midnight, Sat–Sun noon–midnight. Book: call 040 252 1708.',
  ct_h='Come to / *the table.*', ct_lead='Fri 5 pm–midnight, Sat & Sun noon–midnight. Call for a table — at weekends, book ahead.',
  ct_addr_lbl='ADDRESS', ct_maps='Open in maps', ct_osm='OpenStreetMap', ct_g='Google Maps', ct_a='Apple Maps', ct_hours_lbl='OPENING HOURS', ct_today='today',
  ct_res_lbl='BOOK', ct_res_h='Book a *table.*', ct_res_p="Fill in, then call, WhatsApp or copy. The site sends nothing itself — you confirm by phone.",
  ct_prak=['Booking recommended', 'Wheelchair accessible', 'Bring cash (to be confirmed)'],
  res_msg='Hola! Booking Centro Español — {dag} {tijd}, {n} people. Name: {naam}. Note: {opm}',
  title_404='Closed — Centro Español', e404_h='Closed.', e404_p="There's nothing behind this shutter. Try the menu or go back home.", e404_home='Go home',
 ),
 'es': dict(
  nav=['Inicio', 'Carta', 'Club', 'Contacto'], call=f'Llama al {TEL_H}', call_s='Llamar', menu='Menú', close='Cerrar', skip='Ir al contenido',
  status_open='Abierto hasta las 00:00', status_today='Hoy abre a las {t}', status_fri='Abre el viernes a las 17:00',
  stamp='ABIERTO · vie 17–00 · sáb/dom 12–00',
  days=['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'], days_l=['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'],
  closed='cerrado', hours_note='Horario según información en línea — llama para confirmar.',
  rating='Google ± 4,5 ★ · más de <b data-count="200">200</b> reseñas', rating_src='Valoraciones públicas, sin citas. Diciembre de 2026.',
  ft_cta='La persiana está *arriba.*', ft_menu='Ver la carta', ft_rights='© Centro Español Eindhoven · web de ITty Company',
  ft_addr='Dirección', ft_open='Abierto', ft_go='Ir a', ft_lang='Idioma', sfeer='Imágenes de ambiente, no fotos del local.',
  title_home='Centro Español Eindhoven — restaurante español y tapas', desc_home='Cocina casera española, tapas y sangría en el Hugo de Grootplein 47A, Eindhoven. Vie 17–00, sáb–dom 12–00. Llama al 040 252 1708.',
  ch=[('17:00 · STRIJP, EINDHOVEN', 'Viernes, cinco de la tarde. / Sube la *persiana.*', 'Cocina casera española, tapas y sangría en el Hugo de Grootplein. Solo viernes, sábado y domingo — hasta medianoche.'),
      ('17:01', 'Sube la *persiana.*', 'Abierto viernes 17–24, sábado y domingo 12–24. De lunes a jueves, cerrado.'),
      ('17:30', 'Mesas puestas. / *Luces encendidas.*', 'Manteles blancos, sillas de madera, la barra al fondo. Puede haber ruido y mucha gente — el finde, mejor reservar.'),
      ('19:00', 'Tapas, / *recién salidas de la cocina.*', 'Caseras, como en España: platitos para compartir. Por ejemplo gambas al ajillo, patatas bravas o tortilla.'),
      ('20:30', 'Algo del *mar.*', 'El pescado y el marisco no pueden faltar. Pregunta qué hay hoy.'),
      ('22:00', 'Sangría / *en jarra.*', 'Los clientes la mencionan a menudo. También hay vino, cerveza y café.'),
      ('00:00', 'Sobremesa. / *Hasta el próximo finde.*', 'Café, flan, otra copa de sangría. A las 00:00 baja la persiana — el viernes a las 17:00 vuelve a subir.')],
  cta_build='Monta tu mesa', scroll='baja',
  mesa_lbl='LA MESA · 3D', mesa_h='Siete platos, / *una mesa.*', mesa_p='Baja: sube la persiana y la mesa se abre en piezas. Toca un plato para encontrarlo en la carta.',
  mesa_go='a la carta', mesa_nogl='Tu navegador no muestra 3D. La carta funciona igual.',
  when_lbl='CUÁNDO', when_h='Tres días. / *Hasta medianoche.*', when_p='Vie 17–00 · Sáb y dom 12–00 · Lun–jue cerrado (por confirmar). El finde, mejor reservar.',
  zes_lbl='LA CARTA EN SEIS', zes_h='¿Qué llega / *a la mesa?*', zes_p='Un ejemplo de lo que trae una carta española. La carta real y los precios, en el local.', zes_go='Ver',
  gast_lbl='LO QUE VALORAN LOS CLIENTES', gast_h='Lo que *comentan.*',
  gast=['Acogedor', 'Tapas caseras', 'Precio asequible', 'Trato amable', 'La sangría', 'Ruido y ambiente — música y tele'],
  prak_lbl='PRÁCTICO', prak_h='Bueno *saberlo.*',
  prak=[('Trae efectivo', 'Puede que no se acepte tarjeta — por confirmar.'), ('Vie 17–24 · sáb/dom 12–24', 'De lunes a jueves, cerrado.'),
        ('Accesible en silla de ruedas', 'Según información en línea.'), ('Se recomienda reservar', 'Sobre todo sábado y domingo.')],
  title_kaart='La carta — Centro Español Eindhoven', desc_kaart='Ejemplo de carta española: tapas, del mar, paella, sangría. Monta tu mesa y llama o escribe.',
  k_h='La *carta.*', k_lead='Esto es un ejemplo de carta española — la carta real y los precios, en el local. Monta tu pedido y llámanos o escríbenos.',
  k_hint='Gira la mesa — toca un plato.', k_all='Todo', tag='ejemplo · por confirmar · precio en el local', add='+ a la mesa', note_ph='nota (p. ej. sin cebolla)',
  cart_h='Tu *mesa.*', cart_empty='Tu mesa aún está vacía. Empieza con algo pequeño — las tapas son para compartir.', cart_n='Número de personas',
  here='Comer aquí', away='Para llevar (por confirmar)', day='Día', time='Hora', name='Nombre', remark='Comentario', choose='elige…',
  total='Total: precio en el local — lo confirmamos por teléfono.', b_call=f'Llama al {TEL_H}', b_wa='WhatsApp (por confirmar)', b_wa_n='si WhatsApp está disponible — por confirmar',
  b_copy='Copiar pedido', copied='Copiado ✓', err_name='Escribe tu nombre.', err_day='Elige día y hora.', err_empty='Primero pon algo en la mesa.',
  my_table='Tu mesa', clear='Vaciar', remove='quitar',
  msg='¡Hola! Pedido/reserva Centro Español — {dag} {tijd}, {n} personas, {mode}: {lijst}. Nombre: {naam}. Comentario: {opm}',
  allerg_h='¿Alergias?', allerg_p='Pregunta en el local o llámanos — te contamos qué lleva cada plato.',
  paella_h='¿Paella?', paella_p='Si hay paella y cuándo, te lo decimos por teléfono. Pregunta con tiempo.',
  title_club='Sobre nosotros — Centro Español Eindhoven', desc_club='Un rincón español en Strijp: comer, beber y sentarse juntos. Sin complicaciones — platos en la mesa, sangría en la jarra.',
  c_h='Un centro / *español.*', c_lead='Centro Español, también conocido como Spaans Centrum, es un rincón español en Strijp: comer, beber y sentarse juntos. Sin complicaciones — platos en la mesa, sangría en la jarra.',
  c_hk_lbl='EL SALÓN', c_hk_h='Mesas largas. / *Música puesta.*',
  c_hk_p='Mesas largas, música, la tele encendida. El viernes por la noche puede haber ruido y mucha gente. Si lo quieres más tranquilo, ven el sábado o el domingo hacia las 12:00, recién subida la persiana.',
  c_hm_lbl='CASERO', c_hm=[('Para compartir', 'Gambas al ajillo, patatas bravas, tortilla: platitos en el centro de la mesa.'), ('Hecho al momento', 'Cocina española de platos y tapas recién hechos.'),
                           ('Del mar', 'El pescado y el marisco no faltan — pregunta qué hay hoy.')],
  c_num_lbl='EN CIFRAS', c_num=[('200', '+', 'reseñas en Google, media ± 4,5 ★'), ('3', '', 'días a la semana: vie, sáb, dom'), ('12', ':00', 'el finde la persiana sube a mediodía')],
  c_ev_lbl='EVENTOS', c_ev_h='¿Algo que *celebrar?*', c_ev_p=f'¿O quieres saber qué hay? Pregunta en el local o llama al {TEL_H}.',
  title_contact='Contacto y reservas — Centro Español Eindhoven', desc_contact='Hugo de Grootplein 47A, 5652 LL Eindhoven. Vie 17–00, sáb–dom 12–00. Reservas: llama al 040 252 1708.',
  ct_h='Ven a / *la mesa.*', ct_lead='Vie 17–24, sáb y dom 12–24. Llama para reservar mesa — el finde, mejor reservar.',
  ct_addr_lbl='DIRECCIÓN', ct_maps='Abrir en el mapa', ct_osm='OpenStreetMap', ct_g='Google Maps', ct_a='Apple Mapas', ct_hours_lbl='HORARIO', ct_today='hoy',
  ct_res_lbl='RESERVAR', ct_res_h='Reservar *mesa.*', ct_res_p='Rellena, y elige llamar, WhatsApp o copiar. La web no envía nada — se confirma por teléfono.',
  ct_prak=['Se recomienda reservar', 'Accesible en silla de ruedas', 'Trae efectivo (por confirmar)'],
  res_msg='¡Hola! Reserva Centro Español — {dag} {tijd}, {n} personas. Nombre: {naam}. Comentario: {opm}',
  title_404='Cerrado — Centro Español', e404_h='Cerrado.', e404_p='Detrás de esta persiana no hay nada. Prueba la carta o vuelve al inicio.', e404_home='Al inicio',
 ),
}
STAMPS = ['€', '24', '\u267F\uFE0E', '\u260E\uFE0E']
HOURS = [None, None, None, None, ('17:00', '00:00'), ('12:00', '00:00'), ('12:00', '00:00')]

# ───────────────────────── 4. ШАБЛОНЫ ─────────────────────────
e = html.escape
AC, ACT = ' aria-current="page"', ' aria-current="true"'

def em(s):
    return re.sub(r'\*(.+?)\*', r'<em>\1</em>', e(s, quote=False))

def ph(text, tag='h2', cls='', manual=False):
    lines = ''.join(f'<span class="ln"><span class="tx">{em(x.strip())}</span></span>' for x in text.split(' / '))
    return f'<{tag} class="ph{" ph-manual" if manual else ""} {cls}">{lines}</{tag}>'

def lbl(s):
    return f'<p class="lbl">{e(s)}</p>'

ICONS = {
 'cazuela': '<path d="M8 30h48l-4 14c-1 4-4 6-8 6H20c-4 0-7-2-8-6z"/><path d="M4 30h56"/><path d="M20 24c0-4 4-4 4-8M32 24c0-4 4-4 4-8M44 24c0-4 4-4 4-8"/>',
 'tabla': '<rect x="6" y="28" width="46" height="14" rx="3"/><path d="M52 35h8"/><path d="M12 28l8-10 8 10M30 28c2-6 10-6 12 0"/><circle cx="46" cy="24" r="3"/>',
 'concha': '<path d="M32 12C18 12 8 24 10 40l22 12 22-12c2-16-8-28-22-28z"/><path d="M32 12v40M21 15l5 35M43 15l-5 35M13 26l15 24M51 26L36 50"/>',
 'paellera': '<ellipse cx="32" cy="36" rx="22" ry="9"/><path d="M10 36v4c0 5 10 9 22 9s22-4 22-9v-4"/><path d="M2 34h8M54 34h8"/><circle cx="26" cy="34" r="2"/><circle cx="36" cy="32" r="2"/><path d="M40 37l5-2"/>',
 'jarra': '<path d="M18 14h24l-2 6c4 4 6 10 6 16 0 9-4 14-14 14S18 45 18 36c0-6 2-12 6-16z"/><path d="M44 24c6 0 8 4 8 8s-3 8-8 8"/><path d="M21 32h22"/><circle cx="30" cy="40" r="4"/>',
 'flan': '<path d="M20 26h24l4 16H16z"/><path d="M20 26c2-3 22-3 24 0"/><ellipse cx="32" cy="44" rx="24" ry="5"/>',
 'club': '<path d="M10 50V18l22-8 22 8v32"/><path d="M14 22h36M14 28h36M14 34h36"/><path d="M28 44h8"/>',
}

def icon(name, cls='ic'):
    return f'<svg class="{cls}" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">{ICONS[name]}</svg>'

def other_lang_urls(page):
    return {l: url(l, page) for l in LANGS}

def head(lang, page, title, desc, extra=''):
    alts = ''.join(f'<link rel="alternate" hreflang="{l}" href="{SITE}{u}">' for l, u in other_lang_urls(page).items()) if page != '404' else ''
    canon = f'<link rel="canonical" href="{SITE}{url(lang, page)}">' if page != '404' else '<meta name="robots" content="noindex">'
    return f'''<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>{e(title)}</title>
<meta name="description" content="{e(desc)}">
{canon}{alts}
<meta name="theme-color" content="#1E1612">
<meta property="og:type" content="website"><meta property="og:title" content="{e(title)}"><meta property="og:description" content="{e(desc)}">
<meta property="og:image" content="{SITE}/assets/img/og.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:locale" content="{ {'nl': 'nl_NL', 'en': 'en_GB', 'es': 'es_ES'}[lang] }"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/RozhaOne-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/Epilogue-VF-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{ver('/assets/vendor/motion-kit.css')}">
<link rel="stylesheet" href="{ver('/assets/css/site.css')}">
<script type="importmap">{{"imports":{{"three":"/assets/vendor/three.module.min.js","three/addons/":"/assets/vendor/three-addons/"}}}}</script>
<script>document.documentElement.classList.add('js');window.CE_V={{"film":"{ver('/assets/js/film.js')[len('/assets/js/film.js'):]}","mesa":"{ver('/assets/js/mesa.js')[len('/assets/js/mesa.js'):]}"}};</script>
{extra}
</head>'''

def jsonld(lang):
    d = {"@context": "https://schema.org", "@type": "Restaurant", "name": "Centro Español", "alternateName": "Spaans Centrum",
         "url": SITE + url(lang, 'home'), "telephone": TEL, "image": SITE + "/assets/img/og.jpg",
         "address": {"@type": "PostalAddress", "streetAddress": ADDR1, "postalCode": "5652 LL", "addressLocality": "Eindhoven", "addressCountry": "NL"},
         "openingHours": ["Fr 17:00-24:00", "Sa-Su 12:00-24:00"], "servesCuisine": ["Spanish", "Tapas"], "acceptsReservations": True}
    return f'<script type="application/ld+json">{json.dumps(d, ensure_ascii=False)}</script>'

def header(lang, page):
    t = T[lang]; pages = ['home', 'kaart', 'club', 'contact']
    nav = ''.join(f'<a href="{url(lang, p)}" data-rt="{RT[p]}"{AC if p == page else ""}>{e(n)}</a>' for p, n in zip(pages, t['nav']))
    langs = ''.join(f'<a href="{url(l, page if page != "404" else "home")}" hreflang="{l}" lang="{l}"{ACT if l == lang else ""} data-rt="{RT.get(page, "CASA")}">{l.upper()}</a>' for l in LANGS)
    mnav = ''.join(f'<a href="{url(lang, p)}" data-rt="{RT[p]}"><small>0{i + 1}</small>{e(n)}</a>' for i, (p, n) in enumerate(zip(pages, t['nav'])))
    return f'''<a class="skip" href="#main">{e(t['skip'])}</a>
<header class="hd" data-hd>
 <a class="hd-logo" href="{url(lang, 'home')}" data-rt="CASA" aria-label="Centro Español — {e(t['nav'][0])}"><img src="/assets/logo.svg" alt="Centro Español" width="146" height="50"></a>
 <nav class="hd-nav" aria-label="Menu">{nav}</nav>
 <span class="hd-status" data-status data-t='{e(json.dumps({k: t[k] for k in ("status_open", "status_today", "status_fri")}, ensure_ascii=False))}'><i></i><b>{e(t['status_fri'])}</b></span>
 <div class="hd-lang">{langs}</div>
 <a class="btn btn-call hd-call" href="tel:{TEL}" data-cursor="llama"><span>{e(t['call'])}</span></a>
 <button class="hd-burger" type="button" aria-expanded="false" aria-controls="mnav"><span>{e(t['menu'])}</span><i></i><i></i><i></i></button>
 <i class="hd-prog" aria-hidden="true"></i>
</header>
<div class="mnav" id="mnav" hidden>
 <nav aria-label="Menu">{mnav}</nav>
 <div class="mnav-foot"><a class="btn btn-call" href="tel:{TEL}" data-cursor="llama">{e(t['call'])}</a><div class="hd-lang">{langs}</div><p>{e(t['stamp'])}</p></div>
</div>
<div class="rolluik" aria-hidden="true"><div class="rl-title" data-rl-title>CASA</div><div class="rl-stamp">{e(t['stamp'])}</div><i class="rl-handle"></i></div>
<div class="palillo" aria-hidden="true"><svg viewBox="0 0 60 60"><line x1="30" y1="30" x2="58" y2="58" stroke="#C9A36B" stroke-width="2.2" stroke-linecap="round"/><ellipse cx="30" cy="30" rx="9" ry="7.5" fill="none" stroke="#4B5628" stroke-width="5"/><circle cx="30" cy="30" r="2.6" fill="#8E1B2C"/></svg><span class="pal-t"></span></div>'''

def hours_rows(lang, today_cls=False):
    t = T[lang]; rows = ''
    for i, h in enumerate(HOURS):
        v = f'{h[0]}–{h[1]}' if h else t['closed']
        rows += f'<li class="{"open" if h else "shut"}" data-day="{i}"><span class="d">{e(t["days_l"][i])}</span><span class="h">{e(v)}</span></li>'
    return rows

def footer(lang, page):
    t = T[lang]; pages = ['home', 'kaart', 'club', 'contact']
    nav = ''.join(f'<a href="{url(lang, p)}" data-rt="{RT[p]}">{e(n)}</a>' for p, n in zip(pages, t['nav']))
    langs = ''.join(f'<a href="{url(l, page if page != "404" else "home")}" hreflang="{l}" data-rt="{RT.get(page, "CASA")}">{ {"nl": "Nederlands", "en": "English", "es": "Español"}[l] }</a>' for l in LANGS)
    return f'''<footer class="ft is-dark" data-bg="#1A1210" data-fg="#F3EDE2">
 <div class="ft-cta wrap">
  {ph(t['ft_cta'], 'h2', 'ft-h')}
  <div class="ft-btns" data-reveal="right"><a class="btn btn-big" href="tel:{TEL}" data-magnetic data-cursor="llama">{e(t['call'])}</a><a class="btn btn-ghost" href="{url(lang, 'kaart')}" data-rt="LA CARTA" data-cursor="kaart">{e(t['ft_menu'])}</a></div>
 </div>
 <div class="ft-grid wrap" data-reveal="up" data-stagger>
  <div><p class="lbl">{e(t['ft_addr'])}</p><p>{ADDR1}<br>{ADDR2}<br><a href="tel:{TEL}" data-cursor="llama">+31 40 252 1708</a></p></div>
  <div><p class="lbl">{e(t['ft_open'])}</p><ul class="ft-hours">{hours_rows(lang)}</ul><p class="small">{e(t['hours_note'])}</p></div>
  <div><p class="lbl">{e(t['ft_go'])}</p><nav class="ft-nav">{nav}</nav></div>
  <div><p class="lbl">{e(t['ft_lang'])}</p><nav class="ft-nav">{langs}</nav></div>
 </div>
 <div class="ft-mark" aria-hidden="true"><div class="ft-word">CENTRO <span>ESPAÑOL</span></div><div class="ft-shutter" data-ftshutter><i class="rl-handle"></i></div></div>
 <div class="ft-legal wrap"><span>{e(t['ft_rights'])}</span><span>{e(t['stamp'])}</span></div>
</footer>'''

def scripts(page_js=''):
    return f'''<script src="{ver('/assets/vendor/lenis.min.js')}" defer></script>
<script src="{ver('/assets/vendor/gsap/gsap.min.js')}" defer></script>
<script src="{ver('/assets/vendor/gsap/ScrollTrigger.min.js')}" defer></script>
<script src="{ver('/assets/vendor/gsap/Flip.min.js')}" defer></script>
<script type="module" src="{ver('/assets/js/site.js')}"></script>{page_js}'''

def page(lang, pg, title, desc, body, extra_head='', page_js='', body_cls=''):
    return (head(lang, pg, title, desc, extra_head) + f'\n<body class="pg-{pg} {body_cls}" data-lang="{lang}">\n' + header(lang, pg) +
            f'\n<main id="main">\n{body}\n</main>\n' + footer(lang, pg) + '\n' + scripts(page_js) + '\n</body>\n</html>\n')

# ---------- HOME ----------
POS = ['bl', 'br', 'cl', 'bl', 'br', 'tr', 'cc']

def home(lang, film):
    t = T[lang]; caps = ''
    for i, (meta, h, p) in enumerate(t['ch']):
        tag = 'h1' if i == 0 else 'h2'
        cta = ''
        if i == 0:
            cta = (f'<div class="cap-cta"><a class="btn btn-big" href="tel:{TEL}" data-magnetic data-cursor="llama">{e(t["call"])}</a>'
                   f'<a class="btn btn-ghost btn-big" href="{url(lang, "kaart")}" data-rt="LA CARTA" data-cursor="kaart">{e(t["cta_build"])}</a></div>')
        caps += (f'<article class="cap cap-{POS[i]}{" is-on" if i == 0 else ""}" data-ch="{i}"><p class="lbl">0{i + 1} / 07 · {e(meta)}</p>'
                 f'{ph(h, tag, "cap-h", manual=True)}<p class="cap-p">{e(p)}</p>{cta}</article>')
    slats = ''.join('<i></i>' for _ in range(7))
    labels = ''.join(f'<a class="mlab" data-i="{i}" href="{url(lang, "club") if c == "club" else url(lang, "kaart", "#" + c)}" data-rt="{"EL CLUB" if c == "club" else "LA CARTA"}" data-cursor="pinchar">'
                     f'<span class="mlab-n">0{i + 1}</span><b>{e(n)}</b><span>{e(d[lang])}</span></a>' for i, (c, n, d) in enumerate(PARTS))
    week = ''
    for i, h in enumerate(HOURS):
        week += (f'<li class="day {"open" if h else "shut"}" data-day="{i}"><span class="day-n">{e(t["days"][i])}</span><div class="day-win">'
                 f'<span class="day-in">{e(f"{h[0]} – {h[1]}") if h else ""}</span><div class="day-sh"><span>{"" if h else e(t["closed"].upper())}</span><i class="rl-handle"></i></div></div></li>')
    zes = ''.join(f'<a class="zcard" href="{url(lang, "kaart", "#" + c)}" data-rt="LA CARTA" data-tilt data-cursor="pinchar"><span class="z-n">0{i + 1}</span>{icon(ic, "ic z-ic")}'
                  f'<b>{e(n)}</b><span class="z-s">{e(sub[lang])}</span><span class="z-l">{" · ".join(e(x[1]) for x in DISHES[c][:3])}</span><span class="z-go">{e(t["zes_go"])} →</span></a>'
                  for i, (c, n, sub, ic) in enumerate(CATS))
    g1 = ''.join(f'<span>{e(x)}</span><i>✶</i>' for x in t['gast'])
    g2 = ''.join(f'<span>{e(x)}</span><i>✶</i>' for x in reversed(t['gast']))
    prak_ic = ['M12 20h40v26H12z M12 28h40 M20 38h8', 'M14 48V20h16a10 10 0 0 1 0 20H14', 'M30 14a4 4 0 1 0 0 .1 M30 22v14h14l6 12 M22 30a14 14 0 1 0 18 18', 'M14 16h36v34H14z M14 26h36 M22 10v10 M42 10v10 M22 36h8']
    prak = ''.join(f'<div class="nap nap-{i}" data-tilt><svg class="ic" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="{prak_ic[i]}"/></svg>'
                   f'<b>{e(a)}</b><p>{e(b)}</p><span class="stamp">{STAMPS[i]}</span></div>' for i, (a, b) in enumerate(t['prak']))
    film_json = json.dumps(film, separators=(',', ':'))
    body = f'''<div class="pre" data-pre aria-hidden="true"><div class="pre-slats">{''.join('<i></i>' for _ in range(12))}</div><div class="pre-in"><img src="/assets/logo.svg" alt="" width="220" height="76"><div class="pre-n"><b data-pre-n>000</b><span>%</span></div><p>{e(t['stamp'])}</p></div><i class="rl-handle"></i></div>
<section class="film is-dark" id="film" data-film aria-label="Persiana arriba">
 <div class="film-stage">
  <canvas class="film-cv" aria-hidden="true"></canvas><div class="film-vig" aria-hidden="true"></div><div class="film-grain" aria-hidden="true"></div>
  <div class="film-clock" aria-hidden="true"><b data-clock>17:00</b><span data-chn>01 / 07</span><span class="fc-slats">{slats}</span></div>
  <div class="film-caps">{caps}</div>
  <p class="film-note">{e(t['sfeer'])}</p>
  <div class="film-hint" aria-hidden="true"><span>{e(t['scroll'])}</span><i></i></div>
  <div class="film-roll" aria-hidden="true"><i class="rl-handle"></i></div>
  <div class="film-close" aria-hidden="true">{''.join('<i></i>' for _ in range(8))}</div>
 </div>
</section>
<script>window.FILM={film_json};</script>
<section class="mesa is-dark" id="mesa" data-mesa="scroll" data-bg="#1A1210" data-fg="#F3EDE2">
 <div class="mesa-stage">
  <canvas class="mesa-cv" aria-hidden="true"></canvas>
  <svg class="mesa-lines" aria-hidden="true"></svg>
  <div class="mesa-head">{lbl(t['mesa_lbl'])}{ph(t['mesa_h'])}<p>{e(t['mesa_p'])}</p></div>
  <nav class="mesa-labels" aria-label="La Mesa">{labels}</nav>
  <div class="mesa-panel" aria-live="polite"><span class="mp-n" data-mp-n>01 / 07</span><b data-mp-t>{e(PARTS[0][1])}</b><span data-mp-d>{e(PARTS[0][2][lang])}</span><a data-mp-a href="{url(lang, 'kaart', '#calientes')}" data-rt="LA CARTA">{e(t['mesa_go'])} →</a></div>
  <p class="mesa-nogl">{e(t['mesa_nogl'])}</p>
  <div class="mesa-iris" aria-hidden="true"></div>
 </div>
</section>
<section class="when" id="wanneer" data-bg="#F3EDE2" data-fg="#1E1612">
 <div class="wrap when-in">
  <div class="when-head">{lbl(t['when_lbl'])}{ph(t['when_h'])}<p data-reveal="up">{e(t['when_p'])}</p><p class="when-live"><span class="hd-status big" data-status data-t='{e(json.dumps({k: t[k] for k in ("status_open", "status_today", "status_fri")}, ensure_ascii=False))}'><i></i><b>{e(t['status_fri'])}</b></span></p></div>
  <ol class="week" data-week data-reveal="up" data-stagger>{week}</ol>
  <p class="small">{e(t['hours_note'])}</p>
 </div>
 <svg class="tear" viewBox="0 0 1440 40" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H1440V22{''.join(f'L{1440 - k * 30 - 15} {38 if k % 2 == 0 else 22}' for k in range(48))}L0 22Z"/></svg>
</section>
<section class="zes" data-horizontal data-bg="#FBF8F2" data-fg="#1E1612" aria-label="{e(t['zes_lbl'])}">
 <div class="track">
  <div class="zes-head">{lbl(t['zes_lbl'])}{ph(t['zes_h'])}<p>{e(t['zes_p'])}</p></div>
  {zes}
 </div>
</section>
<section class="gasten is-dark" data-bg="#8E1B2C" data-fg="#F3EDE2">
 <div class="wrap g-head">{lbl(t['gast_lbl'])}{ph(t['gast_h'])}<div class="g-badge" data-reveal="scale"><span class="g-star">★</span><p>{t['rating']}</p><small>{e(t['rating_src'])}</small></div></div>
 <div class="g-row" data-in="left"><div class="g-mq" data-marquee="38">{g1}</div></div>
 <div class="g-row g-rev" data-in="right"><div class="g-mq" data-marquee="46">{g2}</div></div>
</section>
<section class="prak" data-bg="#F3EDE2" data-fg="#1E1612">
 <div class="wrap"><div class="prak-head">{lbl(t['prak_lbl'])}{ph(t['prak_h'])}</div><div class="naps">{prak}</div></div>
</section>'''
    return page(lang, 'home', t['title_home'], t['desc_home'], body, extra_head=jsonld(lang) + (f'<link rel="preload" as="image" href="{film["k"][0]["d"]}" media="(min-width: 761px)" fetchpriority="high"><link rel="preload" as="image" href="{film["k"][0]["m"]}" media="(max-width: 760px)" fetchpriority="high">' if film['k'][0] else ''),
                body_cls='is-locked has-pre')

# ---------- KAART ----------
def kaart(lang):
    t = T[lang]
    chips = f'<button class="chip is-on" data-f="all">{e(t["k_all"])}</button>' + ''.join(f'<button class="chip" data-f="{c}">{e(n)}</button>' for c, n, _, _ in CATS)
    cards = ''
    for c, n, sub, ic in CATS:
        cards += f'<h2 class="cat-h" id="{c}" data-cat="{c}">{icon(ic)}<span>{e(n)}</span><small>{e(sub[lang])}</small></h2>'
        for did, name, d in DISHES[c]:
            cards += (f'<article class="dish" data-cat="{c}" data-id="{did}" data-name="{e(name)}"><div class="dish-top">{icon(ic, "ic dish-ic")}<span class="dish-tag">{e(t["tag"])}</span></div>'
                      f'<h3>{e(name)}</h3><p>{e(d[lang])}</p><div class="dish-act"><button class="btn btn-add" type="button" data-add data-cursor="plus">{e(t["add"])}</button>'
                      f'<span class="qty" hidden><button type="button" data-dec aria-label="−">−</button><b data-q>0</b><button type="button" data-inc aria-label="+">+</button></span></div></article>')
    msg = json.dumps({k: t[k] for k in ('msg', 'copied', 'err_name', 'err_day', 'err_empty', 'here', 'away', 'remove', 'note_ph', 'days_l', 'choose')}, ensure_ascii=False)
    body = f'''<section class="k-hero is-dark" data-bg="#1A1210" data-fg="#F3EDE2">
 <div class="k-hero-txt">{lbl('LA CARTA · ' + t['tag'].upper())}{ph(t['k_h'], 'h1')}<p class="lead">{e(t['k_lead'])}</p><a class="btn btn-big" href="#tafel" data-magnetic>{e(t['my_table'])} ↓</a></div>
 <div class="k-hero-3d" data-mesa="idle"><canvas class="mesa-cv" aria-hidden="true"></canvas><span class="k3d-tip" data-tip></span><p class="k3d-hint">{e(t['k_hint'])}</p><p class="mesa-nogl">{e(t['mesa_nogl'])}</p></div>
</section>
<div class="k-body" data-bg="#F3EDE2" data-fg="#1E1612">
 <div class="chips" role="toolbar" aria-label="Filter">{chips}</div>
 <div class="k-grid wrap">
  <div class="dishes" data-dishes>{cards}
   <div class="k-notes"><div class="knote" data-reveal="left"><b>{e(t['paella_h'])}</b><p>{e(t['paella_p'])}</p></div><div class="knote alt" data-reveal="right"><b>{e(t['allerg_h'])}</b><p>{e(t['allerg_p'])}</p></div></div>
  </div>
  <aside class="cart" id="tafel" aria-label="{e(t['my_table'])}">
   <div class="cart-in">
    {ph(t['cart_h'], 'h2', 'cart-h')}
    <p class="cart-empty" data-empty>{e(t['cart_empty'])}</p>
    <ul class="cart-list" data-list></ul>
    <form class="cart-form" data-form novalidate>
     <div class="row2"><label>{e(t['cart_n'])}<input type="number" name="n" min="1" max="40" value="2" inputmode="numeric"></label>
     <fieldset class="seg"><legend class="sr">{e(t['here'])}</legend><label><input type="radio" name="mode" value="here" checked><span>{e(t['here'])}</span></label><label><input type="radio" name="mode" value="away"><span>{e(t['away'])}</span></label></fieldset></div>
     <div class="row2"><label>{e(t['day'])}<select name="dag" data-days required><option value="">{e(t['choose'])}</option></select></label><label>{e(t['time'])}<select name="tijd" data-times required><option value="">{e(t['choose'])}</option></select></label></div>
     <label>{e(t['name'])}<input type="text" name="naam" autocomplete="name" required maxlength="60"></label>
     <label>{e(t['remark'])}<textarea name="opm" rows="2" maxlength="300"></textarea></label>
     <p class="cart-total">{e(t['total'])}</p>
     <p class="form-err" data-err role="alert"></p>
     <div class="cart-btns"><a class="btn btn-big" href="tel:{TEL}" data-cursor="llama">{e(t['b_call'])}</a><button class="btn btn-ghost" type="button" data-wa>{e(t['b_wa'])}</button><button class="btn btn-ghost" type="button" data-copy>{e(t['b_copy'])}</button></div>
     <p class="small">WhatsApp: {e(t['b_wa_n'])}.</p>
     <button class="linkbtn" type="button" data-clear>{e(t['clear'])}</button>
    </form>
   </div>
  </aside>
 </div>
 <button class="cart-fab" type="button" data-fab aria-controls="tafel"><span>{e(t['my_table'])}</span><b data-count-cart>0</b></button>
</div>
<script>window.CART_T={msg};window.CART_WA="{WA}";</script>'''
    return page(lang, 'kaart', t['title_kaart'], t['desc_kaart'], body, page_js=f'\n<script type="module" src="{ver("/assets/js/kaart.js")}"></script>')

# ---------- CLUB ----------
def club(lang, film):
    t = T[lang]
    k3 = (film['k'][2] or {}).get('d')
    media = f'<img src="{k3}" alt="" loading="lazy" width="1600" height="914">' if k3 else '<div class="atmos" aria-hidden="true"></div>'
    stack = ''.join(f'<div class="card c{i}"><span class="card-n">0{i + 1}</span><h3>{e(a)}</h3><p>{e(b)}</p>{icon(["cazuela", "tabla", "concha"][i], "ic card-ic")}</div>' for i, (a, b) in enumerate(t['c_hm']))
    nums = ''.join(f'<div class="num"><b><span data-count="{n}">{n}</span>{e(s)}</b><p>{e(d)}</p></div>' for n, s, d in t['c_num'])
    body = f'''<section class="c-hero">
 <div class="wrap">{lbl('EL CLUB · STRIJP')}{ph(t['c_h'], 'h1', 'c-h1')}</div>
 <div class="c-media" data-clip><div class="c-media-in" data-speed="-0.12">{media}</div><span class="c-cap">{e(t['sfeer'])}</span></div>
 <p class="wrap lead c-lead" data-reveal="up">{e(t['c_lead'])}</p>
</section>
<section class="c-hk is-dark" data-bg="#2A1418" data-fg="#F3EDE2">
 <div class="wrap c-split"><div class="c-sticky">{lbl(t['c_hk_lbl'])}{ph(t['c_hk_h'])}</div><p class="fill" data-fill>{e(t['c_hk_p'])}</p></div>
</section>
<section class="c-hm" data-bg="#F3EDE2" data-fg="#1E1612">
 <div class="wrap">{lbl(t['c_hm_lbl'])}<div class="stack" data-stack>{stack}</div></div>
</section>
<section class="c-num" data-bg="#E3B23C" data-fg="#1E1612">
 <div class="wrap">{lbl(t['c_num_lbl'])}<div class="nums" data-reveal="up" data-stagger>{nums}</div></div>
</section>
<section class="c-ev" data-bg="#F3EDE2" data-fg="#1E1612">
 <div class="wrap"><div class="ticket" data-reveal="scale">{lbl(t['c_ev_lbl'])}{ph(t['c_ev_h'])}<p>{e(t['c_ev_p'])}</p><a class="btn btn-big" href="tel:{TEL}" data-magnetic data-cursor="llama">{e(t['call'])}</a></div></div>
</section>'''
    return page(lang, 'club', t['title_club'], t['desc_club'], body)

# ---------- CONTACT ----------
def contact(lang):
    t = T[lang]
    prak = ''.join(f'<li>{e(x)}</li>' for x in t['ct_prak'])
    msg = json.dumps({k: t[k] for k in ('res_msg', 'copied', 'err_name', 'err_day', 'days_l', 'choose')}, ensure_ascii=False)
    body = f'''<section class="ct-hero is-dark" data-bg="#1E1612" data-fg="#F3EDE2">
 <div class="wrap">{lbl('CONTACTO · STRIJP')}{ph(t['ct_h'], 'h1', 'ct-h1')}<p class="lead">{e(t['ct_lead'])}</p>
 <p class="ct-live"><span class="hd-status big" data-status data-t='{e(json.dumps({k: t[k] for k in ("status_open", "status_today", "status_fri")}, ensure_ascii=False))}'><i></i><b>{e(t['status_fri'])}</b></span></p></div>
 <div class="ct-slats" aria-hidden="true">{''.join('<i></i>' for _ in range(10))}</div>
</section>
<section class="ct-info" data-bg="#F3EDE2" data-fg="#1E1612">
 <div class="wrap ct-grid">
  <div class="addr-ticket" data-reveal="scale">{lbl(t['ct_addr_lbl'])}<address><b>Centro Español</b><br>{ADDR1}<br>{ADDR2}</address>
   <a class="ct-tel" href="tel:{TEL}" data-cursor="llama">+31 40 252 1708</a>
   <div class="maps"><span class="small">{e(t['ct_maps'])}:</span><a href="{OSM}" target="_blank" rel="noopener">{e(t['ct_osm'])} ↗</a><a href="{GMAPS}" target="_blank" rel="noopener">{e(t['ct_g'])} ↗</a><a href="{AMAPS}" target="_blank" rel="noopener">{e(t['ct_a'])} ↗</a></div>
   <ul class="ct-prak">{prak}</ul></div>
  <div class="ct-hours">{lbl(t['ct_hours_lbl'])}<ul class="hours-sh" data-hours data-today="{e(t['ct_today'])}">{hours_rows(lang)}</ul><p class="small">{e(t['hours_note'])}</p></div>
 </div>
</section>
<section class="ct-res is-dark" id="reserveren" data-bg="#8E1B2C" data-fg="#F3EDE2">
 <div class="wrap ct-res-grid">
  <div>{lbl(t['ct_res_lbl'])}{ph(t['ct_res_h'])}<p>{e(t['ct_res_p'])}</p></div>
  <form class="res-form" data-res novalidate>
   <label>{e(t['name'])}<input type="text" name="naam" autocomplete="name" required maxlength="60"></label>
   <div class="row2"><label>{e(t['day'])}<select name="dag" data-days required><option value="">{e(t['choose'])}</option></select></label><label>{e(t['time'])}<select name="tijd" data-times required><option value="">{e(t['choose'])}</option></select></label></div>
   <label>{e(t['cart_n'])}<input type="number" name="n" min="1" max="40" value="2" inputmode="numeric"></label>
   <label>{e(t['remark'])}<textarea name="opm" rows="2" maxlength="300"></textarea></label>
   <p class="form-err" data-err role="alert"></p>
   <div class="cart-btns"><a class="btn btn-big btn-light" href="tel:{TEL}" data-cursor="llama">{e(t['call_s'])} {TEL_H}</a><button class="btn btn-ghost" type="button" data-wa>{e(t['b_wa'])}</button><button class="btn btn-ghost" type="button" data-copy>{e(t['b_copy'])}</button></div>
   <p class="small">WhatsApp: {e(t['b_wa_n'])}.</p>
  </form>
 </div>
</section>
<script>window.RES_T={msg};window.CART_WA="{WA}";</script>'''
    return page(lang, 'contact', t['title_contact'], t['desc_contact'], body, page_js=f'\n<script type="module" src="{ver("/assets/js/kaart.js")}"></script>')

def e404():
    t = T['nl']; te = T['en']
    body = f'''<section class="e404 is-dark" data-bg="#1E1612" data-fg="#F3EDE2">
 <div class="e404-sh" data-e404 aria-hidden="true">{''.join('<i></i>' for _ in range(14))}<i class="rl-handle"></i></div>
 <div class="wrap e404-in">{lbl('404 · CERRADO')}{ph(t['e404_h'], 'h1')}<p class="lead">{e(t['e404_p'])}</p><p class="small" lang="en">{e(te['e404_p'])}</p>
 <div class="ft-btns"><a class="btn btn-big" href="/" data-rt="CASA">{e(t['e404_home'])}</a><a class="btn btn-ghost" href="/kaart/" data-rt="LA CARTA">La carta</a><a class="btn btn-ghost" href="tel:{TEL}">{e(t['call'])}</a></div></div>
</section>'''
    return page('nl', '404', t['title_404'], t['e404_p'], body)

# ───────────────────────── 5. ЗАПИСЬ ─────────────────────────
def write(rel, s):
    p = os.path.join(PUB, rel)
    os.makedirs(os.path.dirname(p), exist_ok=True)
    open(p, 'w', encoding='utf-8').write(s)

def main():
    print('Centro Español build')
    film = build_film() if '--no-media' not in ARGS else build_film()
    copy_vendor()
    for lang in LANGS:
        base = PFX[lang].lstrip('/')
        j = lambda *a: os.path.join(base, *a) if base else os.path.join(*a)
        write(j('index.html'), home(lang, film))
        write(j(SLUG[lang]['kaart'], 'index.html'), kaart(lang))
        write(j(SLUG[lang]['club'], 'index.html'), club(lang, film))
        write(j(SLUG[lang]['contact'], 'index.html'), contact(lang))
    write('404.html', e404())
    urls = [url(l, p) for l in LANGS for p in ('home', 'kaart', 'club', 'contact')]
    write('sitemap.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
          ''.join(f' <url><loc>{SITE}{u}</loc></url>\n' for u in urls) + '</urlset>\n')
    write('robots.txt', f'User-agent: *\nAllow: /\nSitemap: {SITE}/sitemap.xml\n')
    write('_headers', '/assets/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n/assets/film/*\n  Cache-Control: public, max-age=86400\n/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n')
    print(f'  страниц: {len(urls) + 1} -> {PUB}')

if __name__ == '__main__':
    main()
