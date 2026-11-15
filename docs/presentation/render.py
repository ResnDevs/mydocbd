# Rough slide renderer for QA: shapes, pictures and wrapped text with the
# real Office fonts, flagging any text whose wrapped height exceeds its box.
import sys, io
from pptx import Presentation
from pptx.util import Emu
from PIL import Image, ImageDraw, ImageFont

FD = '/Applications/Microsoft PowerPoint.app/Contents/Resources/DFonts/'
BN = '/System/Library/Fonts/KohinoorBangla.ttc'
S = 120  # px per inch
pres = Presentation(sys.argv[1])
W, H = int(pres.slide_width / 914400 * S), int(pres.slide_height / 914400 * S)
THEME = {'dk1': '1B2140', 'lt1': 'FFFFFF', 'dk2': '1E2A5E', 'lt2': 'EEF2FA', 'accent1': '1E2A5E', 'accent2': '0E9F9A', 'tx1': '1B2140', 'tx2': '1E2A5E', 'bg1': 'FFFFFF', 'bg2': 'EEF2FA'}
px = lambda e: int(Emu(e).inches * S)

def font(face, size, bold, italic, text):
    if any('ঀ' <= ch <= '৿' for ch in text):
        return ImageFont.truetype(BN, size)
    fam = 'Cambria' if face and 'Cambria' in face else 'Calibri'
    name = {('Calibri', 0, 0): 'Calibri.ttf', ('Calibri', 1, 0): 'Calibrib.ttf', ('Calibri', 0, 1): 'Calibrii.ttf', ('Calibri', 1, 1): 'Calibriz.ttf',
            ('Cambria', 0, 0): 'Cambria.ttc', ('Cambria', 1, 0): 'Cambriab.ttf', ('Cambria', 0, 1): 'Cambriai.ttf', ('Cambria', 1, 1): 'Cambriaz.ttf'}[(fam, int(bool(bold)), int(bool(italic)))]
    return ImageFont.truetype(FD + name, size)

def color_of(obj, default):
    try:
        c = obj.color
        if c.type is None: return default
        if c.type == 1: return '#' + str(c.rgb)
        return '#' + THEME.get(str(c.theme_color).split('.')[-1].split(' ')[0].lower().replace('text_1','tx1').replace('text_2','tx2').replace('background_1','bg1').replace('background_2','bg2'), default.lstrip('#'))
    except Exception:
        return default

def wrap(draw, text, f, width):
    lines, cur = [], ''
    for word in text.split(' '):
        t = (cur + ' ' + word).strip()
        if draw.textlength(t, font=f) <= width or not cur: cur = t
        else: lines.append(cur); cur = word
    lines.append(cur)
    return lines

issues = []
for n, slide in enumerate(pres.slides, 1):
    bg = '#FFFFFF'
    try:
        fill = slide.slide_layout.slide_master if False else None
        lay = slide.slide_layout
        if lay.background.fill.type is not None: bg = '#' + str(lay.background.fill.fore_color.rgb)
    except Exception: pass
    img = Image.new('RGB', (W, H), bg); d = ImageDraw.Draw(img)
    shapes = list(slide.slide_layout.shapes) + list(slide.shapes)
    for sh in shapes:
        if sh.left is None: continue
        x, y, w, h = px(sh.left), px(sh.top), px(sh.width), px(sh.height)
        if sh.shape_type == 13:
            pic = Image.open(io.BytesIO(sh.image.blob)).convert('RGB').resize((max(w,1), max(h,1)))
            img.paste(pic, (x, y)); continue
        try:
            if sh.fill.type == 1:
                c = color_of(sh.fill.fore_color and sh.fill, '#DDDDDD')
                try: c = '#' + str(sh.fill.fore_color.rgb)
                except Exception: c = '#' + THEME.get('lt2')
                st = sh.auto_shape_type if hasattr(sh, 'auto_shape_type') else None
                if 'OVAL' in str(st): d.ellipse([x, y, x + w, y + h], fill=c)
                else: d.rounded_rectangle([x, y, x + w, y + h], radius=12, fill=c)
        except Exception: pass
        if sh.has_text_frame and sh.text_frame.text.strip():
            if sh.is_placeholder and sh in slide.slide_layout.shapes: continue
            cy = y
            for p in sh.text_frame.paragraphs:
                runs = p.runs
                if not runs: continue
                t = ''.join(r.text for r in runs)
                r = runs[0]
                size = int((r.font.size.pt if r.font.size else 18) * S / 72)
                f = font(r.font.name, size, r.font.bold, r.font.italic, t)
                col = color_of(r.font, '#1B2140')
                bullet = 18 if p._p.pPr is not None and p._p.pPr.find('{http://schemas.openxmlformats.org/drawingml/2006/main}buChar') is not None else 0
                for line in wrap(d, t, f, w - bullet):
                    d.text((x + bullet, cy), line, font=f, fill=col)
                    cy += int(size * 1.2)
                cy += int(size * 0.35)
            if cy - y > h * 1.05 + 6:
                issues.append(f'slide {n}: text overflows "{sh.text_frame.text[:50]}" ({(cy-y)/S:.2f}in > {h/S:.2f}in)')
            if x + w > W + 2 or y + h > H + 2:
                issues.append(f'slide {n}: shape off-slide "{sh.name}"')
    img.save(f'render-{n:02d}.png')
print(len(pres.slides), 'slides'); print('\n'.join(issues) or 'no overflow found')
