# claude-project-desk

**Claude Code ile önce plan, sonra kod.** Claude tek satır kod yazmadan önce seni sorguya çeker, her projeyi düz
Markdown dosyalarından oluşan bir masada tutar, her işten önce plan yapar, yapılan her işi deftere yazar ve sen yokken
bütün bir listeyi kendi başına bitirebilir. Bir Obsidian eklentisi masayı ilerleme panosuna çevirir.

[English](README.md)

![Örnek masanın panosu](docs/dashboard.webp)

## Neden

Yapay zekâ kodlama ajanıyla çalışmak hep aynı yerlerde bozulur: kimse "bitti"nin ne demek olduğunu bilmeden yapmaya
başlar, bir hafta sonra neyin neden değiştiği hatırlanmaz, "ne kadar iş yaptık?" sorusunun cevabı yoktur. Bu skill
prompt'u değil süreci düzeltir:

- **Karar verilmeden hiçbir şey yapılmaz.** Sorgu kapısı 11 dalda, her turda tek soru ve her soruda bir öneriyle
  sorar; ta ki projeyi hiç bilmeyen bir geliştirici yalnızca yazılı tutanakla v1'i yapabilecek hale gelene kadar.
- **Her iş önce plana yazılır,** küçük düzeltmeler ve yolda bulunan hatalar dahil: kodda ne var → ne değişecek →
  dosyalar → ne zaman bitmiş sayılır.
- **Yapılan her iş** silinmeyen, yalnız eklenen bir deftere yazılır: ne, neden, nasıl doğrulandı, commit.
- **Rakamlar ölçülür, tahmin edilmez.** İş raporu commit, satır ve test sayısını git'ten sayar.
- **"Ben yokken" modu:** Claude bütün sorularını baştan sorar, sen "yap" deyip çıkarsın, o soru sormadan listeyi
  bitirir ve dönünce rapor verir.

Bunu kendi projelerim için yaptım; Kasım 2026'dan beri her gün Claude Code ile bu şekilde çalışıyorum.

## Depoda ne var

| Yol | Ne |
|---|---|
| [`skills/project-desk/SKILL.md`](skills/project-desk/SKILL.md) | Claude Code skill'i: masa, çalışma döngüsü, ben yokken turu, kurallar |
| [`skills/project-desk/grill.md`](skills/project-desk/grill.md) | Sorgu kapısı: kurallar, 11 dallı karar ağacı, ayrıntı listesi, tutanak biçimi |
| [`skills/project-desk/new_desk.py`](skills/project-desk/new_desk.py) | Masa kurar (Python 3, bağımlılık yok) |
| [`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/) | Obsidian eklentisi: bütün projeler tek ekranda ve her projeye bir pano |
| [`examples/Desks/Recipe Box/`](examples/Desks/Recipe%20Box/) | Birkaç haftalık, doldurulmuş örnek bir masa |

## Kurulum

```bash
git clone https://github.com/HIMURAw/claude-project-desk
cd claude-project-desk
./install.sh                          # skill, bütün projeler için (~/.claude/skills)
./install.sh --project ~/code/my-app  # ya da yalnız bir proje için
./install.sh --vault ~/Notes          # artı Obsidian kasana pano eklentisi
```

Pano için Obsidian'da topluluk eklentilerinden **Project Dashboard**'u aç; Kanban panosu için
[Kanban](https://github.com/mgmeyers/obsidian-kanban) eklentisini kur. İkisi de şart değil: Obsidian olmadan masa düz
Markdown'dır ve yöntem aynı çalışır.

## Nasıl çalışır

### 1. Sorgu kapısı

*"grill me"* (ya da "beni sorgula") de veya yeni bir projeye başla. Claude 11 dalı sırayla, her turda tek soruyla kapatır:

dert · kullanan ve ödeyen · tek hedef · kapsam · akış · veri ve yetki · ekranlar ve metin · teknik · zaman ve bedel ·
pre-mortem · yarın sabah

Yedisi kritiktir (★). Belirsiz kelime kabul edilmez ("kullanıcılar" → kim, adı ne?), "bilmiyorum" son tarihli bir
göreve dönüşür, kodda ya da webde bulunabilecek cevap sorulmaz, aranır. Cevaplar geldikçe `Grill.md`'ye yazılır.
Kritik dallar kapanıp sen tutanağı okuyup "doğru" demeden repo, iskelet ya da kod yok.

### 2. Masa

Her projeye bir klasör: `Desk.md` (durum ve ` ```desk ` bloğu), `Kanban.md`, `Worklog.md` (yalnız eklenen iş defteri),
`Decisions.md`, `Later.md` (park edilen fikirler), `Notes.md` (senin notların), `Grill.md` (sorgu tutanağı).

Her projenin ilk hedefi aynıdır: yeni özellik değil, var olanın çalışması. Bu yüzden yeni masa, her birinin ölçülebilir
bir *bitti ölçüsü* olan yedi kategoriyle açılır: UI / UX · İşlev ve test · Güvenlik · Veri ve yedek · Performans ve yük ·
Yayın ve izleme · Belgeler.

### 3. Döngü

Claude'a bir iş listesi verince: ham listeni kaydeder, kodu okuyup plan yazar (önce kararlar, sonra yapım sırası, sonra
her madde için *kodda ne var → ne değişecek → dosyalar → bitti ölçüsü*), bütün kararları bir kerede önerisiyle sorar,
sırayla yapar (her madde Kanban'da commit'iyle işaretlenir ve deftere yazılır), her maddeyi testle ya da betikle
doğrular, kendi deneyemediğini "To test" şeridine koyar ve git'ten ölçülmüş bir **iş raporuyla** bitirir.

### 4. Sen yokken

Yapılacakları yaz. Claude her maddeyi `🟢 hazır`, `🟡 soru` ya da `🔵 sende` diye etiketler, bütün soruları bir kerede
sorar ve gereken izinleri (yayın, canlı sunucu) yalnız bu tur için ister. **"yap"** deyip çıkarsın; o, hazır maddelerin
hepsini sormadan yapar. Yolda geri alınabilir bir karar çıkarsa önerilen seçenekle devam edip onayına yazar, geri
alınamaz olanı atlar. Yayın, canlı veritabanı, ödeme, başkalarına mesaj ve silme açık izin olmadan asla yapılmaz.
Dönünce: neler bitti, neler sende, neler atlandı ve neden.

## Pano

Eklenti kasandaki ` ```desk ` bloğu olan her `Desk.md`'yi bulur: **Projeler** ekranında her proje bir kart (yapılan iş
ile geçen süre, kalan ya da geciken gün, acil maddeler, son hareketten beri geçen gün), karta basınca projenin panosu
(ilerleme, takvim, şu an yapılan, kategoriler, repodan commit grafiği ve satır sayısı, son defter kayıtları, Yapılıyor
şeridine görev ekleme kutusu).

![Bir projenin panosu](docs/project.webp)

![Ölçüler, etkinlik grafiği ve son defter kayıtları](docs/project-activity.webp)

Yöntem Türkçe başladı; eklenti Türkçe masaları da okur: `Masa.md`, `İş Defteri.md`, ` ```pano `, `Yapılıyor`,
`Bitti`, `**Bitti ölçüsü:**`.

## Teşekkür

Sorgu kapısının disiplini (her turda tek soru, her soruda öneri, sormak yerine aramak, yazılı tutanak) Matt Pocock'un
[grill-me](https://github.com/mattpocock/skills) skill'inden geliyor (MIT).

## Lisans

[MIT](LICENSE)
