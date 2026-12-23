# 2026 uçuşlarım

Yıl içindeki uçuşları dünya üzerinde canlandıran ve MP4 olarak indiren, tamamen statik bir site.

```
npm install
npm run dev      # geliştirme
npm test         # testler
npm run build    # dist/ klasörüne derler
```

## Görsel ve veri kaynakları

| Ne | Kaynak | Kullanım koşulu |
|---|---|---|
| Uydu görüntüsü (`src/assets/uydu-*.webp`) | NASA Earth Observatory, [Blue Marble: Next Generation, Temmuz 2004, topografya ve batimetri](https://visibleearth.nasa.gov/images/73751/july-blue-marble-next-generation-w-topography-and-bathymetry) | NASA içeriği ABD'de genel olarak telife tabi değildir; kaynak olarak NASA belirtilir ([NASA görsel kullanım kuralları](https://www.nasa.gov/nasa-brand-center/images-and-media/)) |
| Bulutlar (`src/assets/bulut-*.webp`) | NASA Goddard Space Flight Center, Reto Stöckli, [Blue Marble: Clouds](https://web.archive.org/web/20201230072358/https://visibleearth.nasa.gov/images/57747/blue-marble-clouds) (2001, MODIS) | NASA sayfasında eğitimcilerin, bilim insanlarının ve kamunun serbestçe kullanabileceği yazar; yukarıdaki kurallar geçerlidir |
| Ülke sınırları ve kıyılar | [Natural Earth](https://www.naturalearthdata.com/), `world-atlas` paketiyle | Kamu malı |
| Ülke bayrakları | [flag-icons](https://github.com/lipis/flag-icons), `flag-icons` paketiyle | MIT Lisansı, © 2013 Panayiotis Lipiridis (metni aşağıda) |
| Havalimanları | [OurAirports](https://ourairports.com/data/) | Kamu malı |

Görüntü: NASA Earth Observatory. NASA bu projeyi desteklemez ve onunla bir bağlantısı yoktur.
Google haritaları ya da görüntüleri kullanılmaz.

### Dokuların hazırlanması

Dokular depoda hazır durur. Yeniden üretmek için özgün dosyaları indirip şunları çalıştır (Python ve Pillow gerekir):

```
python scripts/build-textures.py uydu world.topo.bathy.200407.3x21600x10800.jpg
python scripts/build-textures.py bulut cloud_combined_8192.tif
```

- Uydu, 21600×10800: [NASA](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg)
- Bulut, 8192×4096: NASA'nın sunucusundan kalktığı için [Internet Archive'daki özgün kopya](https://web.archive.org/web/20231230035002id_/https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_8192.tif)
  (SHA-1, base32: `K7EFQ6TC6OUBAZZZMVA23FRS4UPSO5VE`)

Görseller 8192×4096 ve 4096×2048 boyutlarında saklanır. Renk ayarı, bulut saydamlığı ve gölgesi `src/lib/surface.ts` içindedir.

### flag-icons lisansı

```
The MIT License (MIT)

Copyright (c) 2013 Panayiotis Lipiridis

Permission is hereby granted, free of charge, to any person obtaining a copy of
this software and associated documentation files (the "Software"), to deal in
the Software without restriction, including without limitation the rights to
use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
of the Software, and to permit persons to whom the Software is furnished to do
so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
