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
| Şehir ışıkları (`src/assets/isik-*.webp`) | NASA Earth Observatory, Joshua Stevens; Suomi NPP VIIRS verisi: Miguel Román, NASA GSFC. [Earth at Night: Black Marble 2016](https://web.archive.org/web/20211207062818/https://visibleearth.nasa.gov/images/144898/earth-at-night-black-marble-2016-color-maps) | NASA görseli; yukarıdaki kurallar geçerlidir |
| Ülke sınırları ve kıyılar | [Natural Earth](https://www.naturalearthdata.com/), `world-atlas` paketiyle | Kamu malı |
| Havalimanları | [OurAirports](https://ourairports.com/data/) | Kamu malı |

Görüntü: NASA Earth Observatory. NASA bu projeyi desteklemez ve onunla bir bağlantısı yoktur.
Google haritaları ya da görüntüleri kullanılmaz.

### Dokuların hazırlanması

Dokular depoda hazır durur. Yeniden üretmek için özgün dosyaları indirip şunları çalıştır (Python ve Pillow gerekir):

```
python scripts/build-textures.py uydu world.topo.bathy.200407.3x21600x10800.jpg
python scripts/build-textures.py bulut cloud_combined_8192.tif
python scripts/build-textures.py isik BlackMarble_2016_3km.jpg
```

- Uydu, 21600×10800: [NASA](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/bmng/bmng-topography-bathymetry/july/world.topo.bathy.200407.3x21600x10800.jpg)
- Bulut, 8192×4096: NASA'nın sunucusundan kalktığı için [Internet Archive'daki özgün kopya](https://web.archive.org/web/20231230035002id_/https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/cloud_combined_8192.tif)
  (SHA-1, base32: `K7EFQ6TC6OUBAZZZMVA23FRS4UPSO5VE`)
- Işık, 13500×6750: [NASA](https://assets.science.nasa.gov/content/dam/science/esd/eo/images/imagerecords/144000/144898/BlackMarble_2016_3km.jpg)

Görseller 8192×4096 ve 4096×2048 boyutlarında saklanır. Renk ayarı, bulut saydamlığı ve gölgesi `src/lib/surface.ts` içindedir.
