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

## 3. Döngü

Claude'a bir iş listesi verince: ham listeni kaydeder, kodu okuyup plan yazar (önce kararlar, sonra yapım sırası, sonra
her madde için *kodda ne var → ne değişecek → dosyalar → bitti ölçüsü*), bütün kararları bir kerede önerisiyle sorar,
sırayla yapar (her madde Kanban'da commit'iyle işaretlenir ve deftere yazılır), her maddeyi testle ya da betikle
doğrular, kendi deneyemediğini "To test" şeridine koyar ve git'ten ölçülmüş bir **iş raporuyla** bitirir.

## 4. Sen yokken

Yapılacakları yaz. Claude her maddeyi `🟢 hazır`, `🟡 soru` ya da `🔵 sende` diye etiketler, bütün soruları bir kerede
sorar ve gereken izinleri (yayın, canlı sunucu) yalnız bu tur için ister. **"yap"** deyip çıkarsın; o, hazır maddelerin
hepsini sormadan yapar. Yolda geri alınabilir bir karar çıkarsa önerilen seçenekle devam edip onayına yazar, geri
alınamaz olanı atlar. Yayın, canlı veritabanı, ödeme, başkalarına mesaj ve silme açık izin olmadan asla yapılmaz.
Dönünce: neler bitti, neler sende, neler atlandı ve neden.
