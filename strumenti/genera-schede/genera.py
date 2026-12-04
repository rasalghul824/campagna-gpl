"""
Genera schede GPL compilate "a mano" con dati casuali, fotografate in modo
realistico, a partire dal modello PDF di Taz Petroli. Per ogni scheda scrive
la foto (NN.jpg) e il risultato atteso (NN.json) per `npm run valuta-lettura`.

Uso: python3 genera.py <cartella_uscita> [quante] [seme]
"""
import json, math, random, sys
from datetime import date, timedelta
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance

QUI = Path(__file__).parent
MODELLO = Image.open(QUI / "modello.png").convert("RGB")  # pdftoppm -r 200
FONT = sorted((QUI / "font").glob("*.ttf"))

# Geometria del modello a 200 dpi (righe e colonne rilevate dalle linee della tabella)
RIGHE_Y = [684, 771, 858, 948, 1035, 1123, 1212, 1300, 1387, 1477, 1565, 1652, 1742, 1829, 1917, 2004]
COL = {"data": (94, 344), "targa": (344, 621), "litri": (621, 944), "firma": (944, 1558)}
SCHEDA_XY = (265, 512)
TOTALE_Y = (2007, 2086)
OGGI = date(2026, 12, 4)

LETTERE_TARGA = "ABCDEFGHJKLMNPRSTVWXYZ"


def targa_casuale(r):
    l = lambda: r.choice(LETTERE_TARGA)
    return f"{l()}{l()}{r.randint(0, 999):03d}{l()}{l()}"


def scrivi_data(d, r):
    stile = r.choice(["gg/mm/aa", "gg/mm/aaaa", "g/m", "gg-mm-aa", "gg.mm.aa", "gg/mm"])
    g, m, a = d.day, d.month, d.year
    return {
        "gg/mm/aa": f"{g:02d}/{m:02d}/{a % 100:02d}",
        "gg/mm/aaaa": f"{g:02d}/{m:02d}/{a}",
        "g/m": f"{g}/{m}",
        "gg-mm-aa": f"{g:02d}-{m:02d}-{a % 100:02d}",
        "gg.mm.aa": f"{g:02d}.{m:02d}.{a % 100:02d}",
        "gg/mm": f"{g:02d}/{m:02d}",
    }[stile]


def scrivi_litri(v, r):
    if v == int(v) and r.random() < 0.6:
        return str(int(v))
    testo = f"{v:.2f}".rstrip("0").rstrip(".") if r.random() < 0.7 else f"{v:.2f}"
    return testo.replace(".", ",") if r.random() < 0.85 else testo


def scrivi_targa_riga(t, r):
    x = r.random()
    if x < 0.15:
        return f"{t[:2]} {t[2:5]} {t[5:]}"
    if x < 0.22:
        return f"{t[:2]}-{t[2:5]}-{t[5:]}"
    return t


def mano(draw_img, testo, x, y, font_path, size, inchiostro, r, ondulazione=2.0, larghezza_max=None):
    """Scrive un carattere alla volta con piccole irregolarità, come a mano."""
    font = ImageFont.truetype(str(font_path), size)
    # Chi scrive a mano restringe la scrittura se lo spazio è poco.
    while larghezza_max and font.getlength(testo) + len(testo) * 4 > larghezza_max and size > 26:
        size -= 2
        font = ImageFont.truetype(str(font_path), size)
    cx = x
    inclinazione = r.uniform(-1.5, 1.5)
    for i, ch in enumerate(testo):
        if ch == " ":
            cx += size * r.uniform(0.25, 0.4)
            continue
        s = size + r.randint(-3, 3)
        f = font if s == size else ImageFont.truetype(str(font_path), s)
        box = f.getbbox(ch)
        # Tutti i caratteri sulla stessa linea di base (la virgola resta in basso).
        w, h = box[2] - box[0] + 10, int(s * 1.6)
        strato = Image.new("RGBA", (w + 20, h + 20), (0, 0, 0, 0))
        ImageDraw.Draw(strato).text((10 - box[0], 10), ch, font=f, fill=inchiostro)
        strato = strato.rotate(r.uniform(-6, 6) + inclinazione, resample=Image.BICUBIC, expand=True)
        dy = r.uniform(-ondulazione, ondulazione) + i * inclinazione * 0.15
        draw_img.alpha_composite(strato, (int(cx), int(y + dy - 10)))
        cx += (box[2] - box[0]) + r.uniform(1, 6)
    return cx


def firma(img, x0, x1, y0, y1, inchiostro, r):
    d = ImageDraw.Draw(img)
    cx = r.uniform(x0 + 20, x0 + 120)
    cy = (y0 + y1) / 2 + r.uniform(-10, 10)
    punti = []
    lungh = r.uniform(150, 260)
    for t in np.linspace(0, 1, 60):
        punti.append((cx + t * lungh, cy + math.sin(t * r.uniform(8, 16)) * r.uniform(8, 20) + r.uniform(-3, 3)))
    d.line(punti, fill=inchiostro, width=r.randint(3, 5), joint="curve")


def timbro(img, x0, x1, y0, y1, r):
    colore = r.choice([(40, 60, 170), (110, 40, 140), (170, 30, 40)])
    w, h = r.randint(230, 300), r.randint(64, 78)
    strato = Image.new("RGBA", (w + 20, h + 20), (0, 0, 0, 0))
    d = ImageDraw.Draw(strato)
    alpha = r.randint(150, 220)
    d.rounded_rectangle((10, 10, w + 10, h + 10), radius=10, outline=colore + (alpha,), width=4)
    f = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 24)
    d.text((26, 18), "TAZ PETROLI S.R.L.", font=f, fill=colore + (alpha,))
    f2 = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", 18)
    d.text((26, 50), "Via dei Rutuli, 58 · GPL", font=f2, fill=colore + (alpha,))
    # inchiostro irregolare
    a = np.array(strato)
    maschera = np.random.default_rng(r.randint(0, 10**6)).random(a.shape[:2]) < r.uniform(0.05, 0.25)
    a[maschera, 3] = 0
    strato = Image.fromarray(a).rotate(r.uniform(-12, 12), expand=True, resample=Image.BICUBIC)
    px = int(r.uniform(x0 + 230, x1 - strato.width - 10))
    py = int((y0 + y1) / 2 - strato.height / 2 + r.uniform(-8, 8))
    img.alpha_composite(strato, (px, py))


def fotografa(scheda, r, difficolta):
    """Simula una foto col telefono: prospettiva, rotazione, luce, rumore, sfocatura, JPEG."""
    W, H = scheda.size
    margine = 140
    sfondo = Image.new("RGB", (W + 2 * margine, H + 2 * margine), r.choice([(120, 95, 70), (180, 180, 175), (70, 70, 75)]))
    sfondo.paste(scheda, (margine, margine))
    forza = {"normale": 0.025, "difficile": 0.05, "molto difficile": 0.07}[difficolta]
    w, h = sfondo.size
    sp = lambda: r.uniform(-forza, forza)
    dst = [(w * sp(), h * sp()), (w * (1 + sp()), h * sp()), (w * (1 + sp()), h * (1 + sp())), (w * sp(), h * (1 + sp()))]
    src = [(0, 0), (w, 0), (w, h), (0, h)]
    coeff = _coeff_prospettiva(dst, src)
    foto = sfondo.transform((w, h), Image.PERSPECTIVE, coeff, Image.BICUBIC, fillcolor=(60, 60, 60))
    foto = foto.rotate(r.uniform(-3, 3) * (2 if difficolta != "normale" else 1), resample=Image.BICUBIC, fillcolor=(60, 60, 60))

    a = np.asarray(foto).astype(np.float32)
    # luce non uniforme (ombra della mano o del telefono)
    yy, xx = np.mgrid[0:h, 0:w]
    ang = r.uniform(0, 2 * math.pi)
    grad = (np.cos(ang) * xx / w + np.sin(ang) * yy / h)
    ombra = {"normale": 0.15, "difficile": 0.3, "molto difficile": 0.45}[difficolta]
    a *= (1 - ombra * (grad - grad.min()) / (grad.max() - grad.min() + 1e-6))[..., None]
    a *= r.uniform(0.85, 1.05) if difficolta == "normale" else r.uniform(0.6, 0.9)
    a += np.random.default_rng(r.randint(0, 10**6)).normal(0, {"normale": 3, "difficile": 6, "molto difficile": 9}[difficolta], a.shape)
    a[..., 0] *= r.uniform(1.0, 1.06)  # luce calda
    foto = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8))
    sigma = {"normale": r.uniform(0, 0.8), "difficile": r.uniform(0.8, 1.5), "molto difficile": r.uniform(1.4, 2.0)}[difficolta]
    if sigma > 0.1:
        foto = foto.filter(ImageFilter.GaussianBlur(sigma))
    # come fa l'app: lato lungo 1600 px, JPEG
    scala = 1600 / max(foto.size)
    foto = foto.resize((int(foto.width * scala), int(foto.height * scala)), Image.LANCZOS)
    return foto


def _coeff_prospettiva(pa, pb):
    m = []
    for p1, p2 in zip(pa, pb):
        m.append([p1[0], p1[1], 1, 0, 0, 0, -p2[0] * p1[0], -p2[0] * p1[1]])
        m.append([0, 0, 0, p1[0], p1[1], 1, -p2[1] * p1[0], -p2[1] * p1[1]])
    A = np.array(m, dtype=np.float64)
    B = np.array(pb, dtype=np.float64).reshape(8)
    return np.linalg.solve(A, B).tolist()


def genera(n, r):
    difficolta = "normale" if n < 20 else ("difficile" if n < 27 else "molto difficile")
    targa = targa_casuale(r)
    font = r.choice(FONT)
    inchiostro = r.choice([(20, 30, 90, 255), (25, 25, 25, 255), (15, 40, 120, 255)])
    size = r.randint(44, 54)

    scheda = MODELLO.copy().convert("RGBA")
    mano(scheda, targa if r.random() < 0.8 else f"{targa[:2]} {targa[2:5]} {targa[5:]}", *SCHEDA_XY, font, size, inchiostro, r)
    if r.random() < 0.3:
        mano(scheda, r.choice(["Rossi M.", "Bianchi", "Taxi 12", "Furgone"]), 1180, 512, font, size - 6, inchiostro, r)

    quante = r.randint(3, 15)
    posizioni = list(range(1, quante + 1))
    if n in (5, 13, 22) and quante >= 6:  # righe saltate: una riga lasciata vuota
        posizioni.remove(r.randint(2, quante - 1))
    d = OGGI - timedelta(days=r.randint(25, 60))
    righe, totale = [], 0.0
    for pos in posizioni:
        d = min(OGGI, d + timedelta(days=r.randint(1, 4)))
        litri = round(r.uniform(15, 68) * (2 if r.random() < 0.6 else 1)) / (2 if r.random() < 0.6 else 1)
        litri = round(min(litri, 75), 2)
        y0, y1 = RIGHE_Y[pos - 1], RIGHE_Y[pos]
        base = y0 + (y1 - y0 - size) / 2 - 4
        testo_data = scrivi_data(d, r)
        testo_litri = scrivi_litri(litri, r)
        lx = lambda c, m: COL[c][1] - COL[c][0] - m - 12
        mx = r.randint(12, 24)
        mano(scheda, testo_data, COL["data"][0] + mx, base, font, size - 4, inchiostro, r, larghezza_max=lx("data", mx))
        mx = r.randint(10, 20)
        mano(scheda, scrivi_targa_riga(targa, r), COL["targa"][0] + mx, base, font, size - 8, inchiostro, r, larghezza_max=lx("targa", mx))
        mano(scheda, testo_litri, COL["litri"][0] + r.randint(30, 80), base, font, size, inchiostro, r)
        con_firma = r.random() < 0.92
        con_timbro = r.random() < 0.75
        if con_firma:
            firma(scheda, *COL["firma"], y0, y1, inchiostro, r)
        if con_timbro:
            timbro(scheda, *COL["firma"], y0, y1, r)
        totale += litri
        righe.append({"riga": pos, "data": d.isoformat(), "litri": testo_litri, "timbro": con_firma or con_timbro, "scritto": {"data": testo_data}})

    if r.random() < 0.7:
        mano(scheda, scrivi_litri(round(totale, 2), r), COL["litri"][0] + 40, TOTALE_Y[0] + 14, font, size, inchiostro, r)

    foto = fotografa(scheda.convert("RGB"), r, difficolta)
    atteso = {"targa": targa, "difficolta": difficolta, "font": font.stem, "righe": righe}
    return foto, atteso


if __name__ == "__main__":
    uscita = Path(sys.argv[1])
    quante = int(sys.argv[2]) if len(sys.argv) > 2 else 30
    seme = int(sys.argv[3]) if len(sys.argv) > 3 else 2026
    uscita.mkdir(parents=True, exist_ok=True)
    r = random.Random(seme)
    for n in range(quante):
        foto, atteso = genera(n, r)
        foto.save(uscita / f"{n + 1:02d}.jpg", quality=82)
        (uscita / f"{n + 1:02d}.json").write_text(json.dumps(atteso, ensure_ascii=False, indent=2))
        print(f"{n + 1:02d} {atteso['targa']} {len(atteso['righe'])} righe {atteso['difficolta']} {atteso['font']}")
