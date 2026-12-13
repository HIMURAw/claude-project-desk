# Yöntem

[← Geri](../README.tr.md) · [English](method.md)

## 1. Sorgu kapısı

*"grill me"* (ya da "beni sorgula") de veya yeni bir projeye başla. Claude 11 dalı sırayla, her turda tek soruyla kapatır:

dert · kullanan ve ödeyen · tek hedef · kapsam · akış · veri ve yetki · ekranlar ve metin · teknik · zaman ve bedel ·
pre-mortem · yarın sabah

Yedisi kritiktir (★). Belirsiz kelime kabul edilmez ("kullanıcılar" → kim, adı ne?), "bilmiyorum" son tarihli bir
göreve dönüşür, kodda ya da webde bulunabilecek cevap sorulmaz, aranır. Cevaplar geldikçe `Grill.md`'ye yazılır.
Kritik dallar kapanıp sen tutanağı okuyup "doğru" demeden repo, iskelet ya da kod yok.

## 2. Masa

Her projeye bir klasör: `Desk.md` (durum ve ` ```desk ` bloğu), `Kanban.md` (iş ağacı), `Worklog.md` (yalnız eklenen iş defteri),
`Decisions.md`, `Later.md` (park edilen fikirler), `Notes.md` (senin notların), `Grill.md` (sorgu tutanağı).

Her projenin ilk hedefi aynıdır: yeni özellik değil, var olanın çalışması. Bu yüzden yeni masa, her birinin ölçülebilir
bir *bitti ölçüsü* olan yedi kategoriyle açılır: UI / UX · İşlev ve test · Güvenlik · Veri ve yedek · Performans ve yük ·
Yayın ve izleme · Belgeler.

## 3. Hiçbir şey kaybolmaz

Claude'a "deftere yaz" demek, unuttuğu güne kadar işe yarar. Bu yüzden kayıt onun hafızasına bırakılmaz:

- **Notları tek araç yazar.** `desk.py done "İş"` işi işaretler, tarihini yazar, Claude'un anlattığını git'in gördüğü dosya ve
  commit'lerle deftere ekler. Altı açık işi kapatmaz. `desk.py did` panoda olmayan küçük işler için aynısını yapar.
- **Bir bekçi projeyi izler.** Claude Code'un kancaları hangi dosyaların düzenlendiğini, komutların neyi değiştirdiğini söyler. İki
  mesaj arasında senin yaptığın değişiklikler ve çekilen commit'ler sayılmaz.
- **Önce plan.** Başlatılmış iş yokken dörtten çok dosya değişirse Claude'a hemen söylenir. Masa bloğunda `plan: her zaman`
  yazıyorsa ilk dosyada söylenir.
- **Kayıt yoksa cevap bitmez.** Yazılmamış iş varken bitirmek isterse listeyle geri gönderilir. İki hatırlatmadan sonra da anlatmazsa
  masa, kaydı dosya ve commit listesinden kendisi yazar. Oturum kapanır ya da çökerse de aynısı olur.
- **`desk.py check`** altı açıkken kapatılmış işleri ve kimsenin yazmadığı commit'leri bulur.

Kayıttan sonra atılan commit kendiliğinden o kayda ve işe bağlanır. Bekçi için masa bloğunda `repo:` ve git gerekir. Açıp kapatmak:
`desk.py guard on`, `desk.py guard off`.

## 4. Döngü

Claude'a bir iş listesi verince: ham listeni kaydeder, kodu okuyup plan yazar (önce kararlar, sonra yapım sırası, sonra
her madde için *kodda ne var → ne değişecek → dosyalar → bitti ölçüsü*), bütün kararları bir kerede önerisiyle sorar,
sırayla yapar (her madde Kanban'da commit'iyle işaretlenir ve deftere yazılır), her maddeyi testle ya da betikle
doğrular, kendi deneyemediğini "To test" şeridine koyar ve git'ten ölçülmüş bir **iş raporuyla** bitirir.

## 5. Sen yokken

Yapılacakları yaz. Claude her maddeyi `🟢 hazır`, `🟡 soru` ya da `🔵 sende` diye etiketler, bütün soruları bir kerede
sorar ve gereken izinleri (yayın, canlı sunucu) yalnız bu tur için ister. **"yap"** deyip çıkarsın; o, hazır maddelerin
hepsini sormadan yapar. Yolda geri alınabilir bir karar çıkarsa önerilen seçenekle devam edip onayına yazar, geri
alınamaz olanı atlar. Yayın, canlı veritabanı, ödeme, başkalarına mesaj ve silme açık izin olmadan asla yapılmaz.
Dönünce: neler bitti, neler sende, neler atlandı ve neden.
