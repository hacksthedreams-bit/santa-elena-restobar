"""Realza las fotos de la carta: luz, contraste, color, nitidez y viñeta suave.

Herramienta de desarrollo (no corre en producción). Requiere Pillow y numpy:
    python scripts/enhance-images.py

No agrega, quita ni inventa nada en las fotos: solo ajusta tono y nitidez, para que el producto se vea
como se ve en la mesa, sin engañar (Ley 19.496, art. 28). Los originales se guardan una sola vez en
source-evidence/imagenes-originales/ y el script siempre parte de ellos, así que se puede repetir sin
acumular efectos. Las marcas de "contenido generado por IA" no se recortan ni se tapan.
"""
import json
import shutil
from pathlib import Path

import numpy as np
from PIL import Image, ImageEnhance, ImageFilter

ASSETS = Path('public/assets')
ORIGINALS = Path('source-evidence/imagenes-originales')

# Fotos apagadas (publicadas o de referencia) reciben un ajuste más decidido que las ya ambientadas.
PROFILES = {
    'strong': dict(levels=0.75, target=88, sat=1.12, warm=0.025, clarity=22, sharp=85, vignette=0.24),
    'soft': dict(levels=0.25, target=62, sat=1.05, warm=0.008, clarity=10, sharp=55, vignette=0.12),
}


def luminance(a: np.ndarray) -> np.ndarray:
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def vignette(a: np.ndarray, amount: float) -> np.ndarray:
    h, w, _ = a.shape
    y, x = np.ogrid[-1:1:h * 1j, -1:1:w * 1j]
    r = np.sqrt(x * x + y * y) / np.sqrt(2)
    fall = 1 - amount * np.clip((r - 0.45) / 0.55, 0, 1) ** 1.6
    return a * fall[..., None]


def enhance(im: Image.Image, p: dict) -> Image.Image:
    a = np.asarray(im.convert('RGB'), dtype=np.float32)

    # 1. Niveles: estira negros y blancos según los percentiles reales, con fuerza parcial.
    lum = luminance(a)
    lo, hi = np.percentile(lum, (0.5, 99.4))
    if hi - lo > 40:
        stretched = (a - lo) * (255.0 / (hi - lo))
        a = a + (np.clip(stretched, 0, 255) - a) * p['levels']

    # 2. Levanta los medios tonos de las fotos oscuras sin quemar las luces.
    med = float(np.median(luminance(a)))
    if 4 < med < p['target']:
        gamma = max(0.78, np.log(p['target'] / 255) / np.log(med / 255))
        a = 255 * np.power(np.clip(a, 0, 255) / 255, gamma)

    # 3. Calidez leve, coherente con la paleta dorada del sitio.
    a[..., 0] *= 1 + p['warm']
    a[..., 2] *= 1 - p['warm']
    out = Image.fromarray(np.clip(a, 0, 255).astype(np.uint8), 'RGB')

    # 4. Color, claridad local y nitidez.
    out = ImageEnhance.Color(out).enhance(p['sat'])
    out = out.filter(ImageFilter.UnsharpMask(radius=18, percent=p['clarity'], threshold=2))
    out = out.filter(ImageFilter.UnsharpMask(radius=1.2, percent=p['sharp'], threshold=3))

    # 5. Viñeta para llevar la mirada al producto.
    arr = vignette(np.asarray(out, dtype=np.float32), p['vignette'])
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB')


def main() -> None:
    menu = json.load(open('public/menu.json', encoding='utf8'))
    kinds = {}
    for p in menu['products']:
        path = p.get('image', '')
        if path.startswith('assets/') and not Path(path).name.startswith('stage-'):
            kinds[Path(path).name] = p['imageKind']
    ORIGINALS.mkdir(parents=True, exist_ok=True)
    done = 0
    for name, kind in sorted(kinds.items()):
        src, keep = ASSETS / name, ORIGINALS / name
        if not keep.exists():
            shutil.copy2(src, keep)
        profile = PROFILES['strong' if kind in ('published', 'reference') else 'soft']
        with Image.open(keep) as im:
            out = enhance(im, profile)
        out.save(ASSETS / name, 'WEBP', quality=86, method=6)
        done += 1
    print(f'Imágenes realzadas: {done} (originales en {ORIGINALS.as_posix()}).')


if __name__ == '__main__':
    main()
