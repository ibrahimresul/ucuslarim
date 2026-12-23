"""NASA görsellerini sitenin kullandığı iki boyuta küçültür (Pillow gerekir).

    python scripts/build-textures.py uydu <blue-marble.jpg>
    python scripts/build-textures.py bulut <cloud_combined_8192.tif>
    python scripts/build-textures.py isik <BlackMarble_2016_3km.jpg>

Sonuçlar depoda durduğu için sitenin derlenmesi bu betiğe ihtiyaç duymaz. Kaynaklar: README.md
"""
import sys
from pathlib import Path
from PIL import Image

Image.MAX_IMAGE_PIXELS = 21600 * 10800
OUT = Path(__file__).resolve().parent.parent / 'src' / 'assets'
# ad: (renk düzeni, 8192 kalitesi, 4096 kalitesi)
LAYERS = {'uydu': ('RGB', 91, 90), 'bulut': ('L', 80, 82), 'isik': ('L', 86, 88)}

name, path = sys.argv[1:3]
mode, *qualities = LAYERS[name]
source = Image.open(path).convert(mode)
assert source.width == 2 * source.height, 'eş dikdörtgensel (2:1) görsel bekleniyor'
for width, quality in zip((8192, 4096), qualities):
    target = OUT / f'{name}-{width}.webp'
    image = source if source.width == width else source.resize((width, width // 2), Image.Resampling.LANCZOS)
    image.save(target, 'WEBP', quality=quality, method=6)
    print(target.name, image.size, f'{target.stat().st_size / 1e6:.1f} MB')
