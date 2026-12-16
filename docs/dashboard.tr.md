# Pano

[← Geri](../README.tr.md) · [English](dashboard.md)

Eklenti Obsidian temanın kendi renklerini ve yazı tiplerini kullanır; Obsidian'ın diliyle açılır: Türkçe, İngilizce, Almanca, İspanyolca, Fransızca, Portekizce (Brezilya), Çince (basitleştirilmiş) ve Japonca. Kasandaki ` ```desk ` bloğu olan
her `Desk.md` bir projedir.

## Tek proje

![Bir proje tek ekranda](project.webp)

**İş ağacı.** `Kanban.md`'de sıradan girintili maddeler olarak durur; sen, Claude ve
[Kanban](https://github.com/mgmeyers/obsidian-kanban) eklentisi aynı dosyada çalışabilirsiniz:

```markdown
- [ ] **Paylaşım bağlantısı:** tarif hesapsız açılır, yalnız okunur
	Telefondaki misafir tarifi görüp değiştiremeyince bitmiş sayılır.
	- [x] **Bağlantı anahtarı:** her tarife rastgele, iptal edilebilir → ✅ `f2d90b4`
	- [ ] **Misafir sayfası:** uygulama çerçevesi olmadan tarif
		- [ ] **Sahip düğmelerini gizle:** düzenle yok, sil yok
```

- **Genel** tek ekrandır, aşağı inilmez: saatler, bölümlerin ilerlemesi, sırada ne var, senden ne bekleniyor, son yapılanlar.
  Neye basarsan oraya gider. Dar panelde düz sayfaya döner.
- Altında açık iş olan maddede onay kutusu yerine kilit durur ve neyi beklediği yazar.
- Bitmiş işin altına iş eklenince ya da alt iş yeniden açılınca üstündekiler de açılır.
- **Sırada** her zaman gerçekten başlanabilecek bir iştir: altında açık iş yok, senden beklenen bir şey yok.
- Bir işe basınca ne olduğu görünür: ayrıntısı, önce bitmesi gerekenler, boyutuyla commit'leri ve defterdeki kaydı. Oradan
  işaretler, düzenler, altına iş eklersin.
- **İşi fareyle sürükle:** iki satırın arasına bırakırsan sırası değişir, bir işin üstüne bırakırsan onun altına girer, bölüm
  başlığına bırakırsan o bölüme geçer. Altındaki işler de onunla gelir.
- **Sağ tık:** bugüne al, acil işaretle, taşı, sil ya da *Claude'a ver*; işi, ayrıntısını ve dosyalarını Claude Code'a yapıştırılacak
  bir mesaj olarak panoya koyar. Çift tıklayınca düzenlenir.
- **Ctrl+Z** son değişikliği geri alır; dosyayı arada başkası değiştirdiyse dokunmaz.
- **Birkaç iş birden:** Ctrl+tık bir iş ekler, Shift+tık oraya kadar hepsini seçer. Sonra hepsini Claude'a ver, bitir, bugüne al
  ya da sil. Tek geri al hepsini geri getirir.
- **Ekran görüntüsü yapıştır:** işi düzenlerken yapıştır ya da dosyayı üstüne bırak; kasana kaydedilir, ayrıntıda görünür.
- **Hazır işlerin hepsini Claude'a ver (ben yokken)** (⋯ menüsü): başlanabilecek her iş ve sensiz çalışmanın kuralları tek mesajda.
- **Hız:** ilerlemenin yanında, son iki haftadaki gibi giderse açık işlerin ne zaman biteceği yazar. Açık iş azalmıyorsa ya da
  geçmiş yetmiyorsa tarih verilmez.
- Her şey klavyeyle de yapılır; `?` listeyi gösterir.

![Bitmiş bir iş, commit'i ve defter kaydıyla](task.webp)

## Bütün projeler

Yine tek ekran: bütün projelerin saatleri, projeler ve hepsinden toplanan iki liste.

- **Bugün:** bugün için seçtiğin işler, altında her projenin sıradaki işi. İşe sağ tıklayıp bugüne al. `Kanban.md`'deki satıra
  `#bugün` yazılır, Claude da okur; iş bitene kadar kalır.
- **Sende:** senden beklenen her şey, kararlar dahil.
- Projeleri sürükleyip sırala; sağ tıkla hedef tarihini değiştir ya da rafa kaldır.
- `/` bütün projelerin işlerinde arar.
- Yeşil nokta, Claude'un o an çalıştığı projeyi gösterir.
- *Projeye iş ekle*, *Bütün projelerde ara*, *Rapor* ve sayaç komut olarak da var; istersen kısayol ver.

## Onayını bekleyen kararlar

Sen yokken Claude geri alınabilir kararları kendi verir ve `Decisions.md`'ye "onaylayacak" diye yazar. Pano bu satırları bulur,
**Sende** altında gösterir, tek tek onaylarsın. Onay yalnız o sözü değiştirir: "onayladı ✅ 2026-12-13".
Aynı fikirde değilsen **Cevap yaz**: yazdığın kararın yanına düşer, Claude bir sonraki mesajında okur ve ona göre davranır.

## Rapor

Bugün, son 7 ya da son 30 günde yapılanlar; tek proje ya da hepsi: saat, commit, defter kayıtları, sırada ne var, senden ne
bekleniyor. Kopyalayıp mesaja yapıştır ya da not olarak kaydet.

![Bütün projeler ve harcanan saatler](projects.webp)

## Saatler

GitHub'daki gibi, en çok bir yıllık bir ızgara; proje proje ve hepsi birlikte. Bir güne basınca o gün ne
yapıldığı görünür. Üç türlü okunur:

- **Çalışma:** projeye harcanan zaman, sen ve Claude birlikte. Tahmindir; Claude oturumlarından, mesajlarından ve
  commit'lerinden hesaplanır. İki iz arası 1,5 saatten kısaysa arada çalışıldığı sayılır (kodlama, deneme, test); o arada
  başka projedeysen sayılmaz. Öncesinde iz olmayan commit'e bir saat eklenir. Ortak depoda yalnız senin commit'lerin sayılır.
- **Sayaç:** iz bırakmayan iş için; telefonda deneme, toplantı, kâğıt. ⋯ yanındaki düğmeyle ya da `t` ile başlar, durum
  çubuğunda sayar, çalışma saatine eklenir. Üç saatten uzun çalıştıysa gerçekte ne kadar sürdüğünü sorar. Eski saatler ⋯
  menüsünden eklenir.
- **Claude:** yalnız Claude'un çalıştığı süre.
- **Commit:** sayısı.

Claude'un süresi Claude Code'un `~/.claude/projects` içindeki oturum dosyalarından ölçülür:

- mesajından Claude'un cevabının sonuna kadar geçen süre sayılır, arka planda koşan işini beklediği zaman da dahil; seni beklediği
  zaman sayılmaz;
- süre, o anda hangi projenin dosyalarına dokunuluyorsa ona yazılır; tek oturum birkaç projede çalışabilir;
- aynı anda açık oturumlar bir kez sayılır.

Hiçbir şey bilgisayarından çıkmaz. Yalnız başlangıç ve bitiş saatleri eklenti klasöründeki `hours.json`'da tutulur; Claude Code
eski oturum dosyalarını silse de (varsayılan 30 gün) ızgara kalır. Ondan önceki günler mesajlarının
(`history.jsonl`) ve commit'lerinin saatlerinden **tahmin edilir**, ölçülen günlerle ayarlanır; tahmin olduğu yazar, toplamın
önüne "≈" gelir. Ayarlardan kapatabilirsin.

## Projenin ayarları

Yalnız `title` şart. `repo` commit'leri ve saatleri, `end` hedef tarihi, `extra` elle eklediğin saati getirir. Herhangi bir nottaki
` ```projects ` bloğu bütün projeleri gösterir.

```desk
title: Recipe Box v1
subtitle: Ten home cooks save and share recipes every week
repo: ~/code/recipe-box
start: 2026-11-02
end: 2026-12-14
```

Yöntem Türkçe başladı; eklenti Türkçe masaları da okur: `Masa.md`, `İş Defteri.md`, ` ```pano `, `Yapılıyor`,
`Bitti`, `**Bitti ölçüsü:**`.
