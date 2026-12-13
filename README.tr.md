# claude-project-desk

**Claude Code ile önce plan, sonra kod.** Claude tek satır kod yazmadan önce seni sorguya çeker, her projeyi düz
Markdown dosyalarından oluşan bir masada tutar, her işten önce plan yapar, yapılan her işi deftere yazar ve sen yokken
bütün bir listeyi kendi başına bitirebilir. Bir Obsidian eklentisi her projeyi iş ağacı olarak, yanında o
projeye harcanan saatlerin yıllık ızgarasıyla gösterir.

[English](README.md)

![Bir proje: ilerlemesi ve iş ağacı](docs/project.webp)

## Neden

Yapay zekâ kodlama ajanıyla çalışmak hep aynı yerlerde bozulur: kimse "bitti"nin ne demek olduğunu bilmeden yapmaya
başlar, bir hafta sonra neyin neden değiştiği hatırlanmaz, "ne kadar iş yaptık?" sorusunun cevabı yoktur. Bu skill
prompt'u değil süreci düzeltir:

- **Karar verilmeden hiçbir şey yapılmaz.** Sorgu kapısı 11 dalda, her turda tek soru ve her soruda bir öneriyle
  sorar; ta ki projeyi hiç bilmeyen bir geliştirici yalnızca yazılı tutanakla v1'i yapabilecek hale gelene kadar.
- **Her iş önce plana yazılır,** küçük düzeltmeler ve yolda bulunan hatalar dahil: kodda ne var → ne değişecek →
  dosyalar → ne zaman bitmiş sayılır.
- **İş bir ağaçtır, altı bitmeyen iş kapanmaz.** Bir işin altına istediğin derinlikte alt iş eklenir; biri açıkken üstteki iş
  kilitlidir.
- **Yapılan her iş** silinmeyen, yalnız eklenen bir deftere yazılır: ne, neden, nasıl doğrulandı, commit.
- **Rakamlar ölçülür.** İş raporu commit, satır ve test sayısını git'ten sayar; Claude'un saati kendi oturum dosyalarından
  gelir, yalnız tahmin edilebilenin tahmin olduğu yazar.
- **"Ben yokken" modu:** Claude bütün sorularını baştan sorar, sen "yap" deyip çıkarsın, o soru sormadan listeyi
  bitirir ve dönünce rapor verir.

Bunu kendi projelerim için yaptım; Kasım 2026'dan beri her gün Claude Code ile bu şekilde çalışıyorum.

## Depoda ne var

| Yol | Ne |
|---|---|
| [`skills/project-desk/SKILL.md`](skills/project-desk/SKILL.md) | Claude Code skill'i: masa, çalışma döngüsü, ben yokken turu, kurallar |
| [`skills/project-desk/grill.md`](skills/project-desk/grill.md) | Sorgu kapısı: kurallar, 11 dallı karar ağacı, ayrıntı listesi, tutanak biçimi |
| [`skills/project-desk/new_desk.py`](skills/project-desk/new_desk.py) | Masa kurar (Python 3, bağımlılık yok) |
| [`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/) | Obsidian eklentisi: bütün projeler tek ekranda; her birinin iş ağacı, saatleri ve commit'leri |
| [`examples/Desks/Recipe Box/`](examples/Desks/Recipe%20Box/) | Birkaç haftalık, doldurulmuş örnek bir masa |

## Kurulum

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
```

Skill'i Claude Code'a kurar, Obsidian kasalarını listeler ve panoyu seçtiğin kasaya koyar. Obsidian'ı yeniden başlat, sol
şeritteki pano simgesine bas. Güncellemek için aynı satırı yeniden çalıştır. `git` ve `python3` ister; Linux ve macOS.

Sonra Claude Code'da *"grill me"* (beni sorgula) de ya da panoda **Yeni proje**'ye bas.

<details>
<summary>Diğer kurulum yolları</summary>

**Yalnız skill, Claude Code eklentisi olarak** (Windows'ta da):

```
/plugin install project-desk --marketplace HIMURAw/claude-project-desk
```

**Yalnız pano, elle** (Windows'ta da): [`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/)
içindeki `main.js`, `manifest.json` ve `styles.css` dosyalarını `<kasan>/.obsidian/plugins/project-dashboard/` içine kopyala,
Ayarlar → Topluluk eklentileri'nden **Project Dashboard**'u aç.

**Klondan:** `./install.sh --vault ~/Notes` (sormadan), `--no-vault` (yalnız skill), `--project ~/code/my-app` (tek proje için
skill).

</details>

Obsidian şart değil: onsuz masa düz Markdown'dır ve yöntem aynı çalışır.

## Nasıl çalışır

### 1. Sorgu kapısı

*"grill me"* (ya da "beni sorgula") de veya yeni bir projeye başla. Claude 11 dalı sırayla, her turda tek soruyla kapatır:

dert · kullanan ve ödeyen · tek hedef · kapsam · akış · veri ve yetki · ekranlar ve metin · teknik · zaman ve bedel ·
pre-mortem · yarın sabah

Yedisi kritiktir (★). Belirsiz kelime kabul edilmez ("kullanıcılar" → kim, adı ne?), "bilmiyorum" son tarihli bir
göreve dönüşür, kodda ya da webde bulunabilecek cevap sorulmaz, aranır. Cevaplar geldikçe `Grill.md`'ye yazılır.
Kritik dallar kapanıp sen tutanağı okuyup "doğru" demeden repo, iskelet ya da kod yok.

### 2. Masa

Her projeye bir klasör: `Desk.md` (durum ve ` ```desk ` bloğu), `Kanban.md` (iş ağacı), `Worklog.md` (yalnız eklenen iş defteri),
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

Eklenti Obsidian temanın kendi renklerini ve yazı tiplerini kullanır; Türkçe ve İngilizcedir. Kasandaki ` ```desk ` bloğu olan
her `Desk.md` bir projedir.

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
- **Sağ tık:** acil işaretle, taşı, sil ya da *Claude'a ver*; işi, ayrıntısını ve dosyalarını Claude Code'a yapıştırılacak
  bir mesaj olarak panoya koyar. Çift tıklayınca düzenlenir.
- **Ctrl+Z** son değişikliği geri alır; dosyayı arada başkası değiştirdiyse dokunmaz.
- Ok tuşları ağaçta gezer, Boşluk işaretler, Enter açar, Alt+↑/↓ işi taşır.

![Bitmiş bir iş, commit'i ve defter kaydıyla](docs/task.webp)

**Bütün projeler.** Sürükleyip istediğin sıraya koy; sağ tıkla hedef tarihini değiştir ya da projeyi rafa kaldır. *Projeye iş
ekle* komutu her nottan çalışır, istersen kısayol ver.

![Bütün projeler ve harcanan saatler](docs/hours.webp)

**Saatler.** GitHub'daki gibi, en çok bir yıllık bir ızgara; proje proje ve hepsi birlikte. Bir güne basınca o gün ne
yapıldığı görünür. Üç türlü okunur:

- **Çalışma:** projeye harcanan zaman, sen ve Claude birlikte. Tahmindir; Claude oturumlarından, mesajlarından ve
  commit'lerinden hesaplanır. İki iz arası 1,5 saatten kısaysa arada çalışıldığı sayılır (kodlama, deneme, test); o arada
  başka projedeysen sayılmaz. Öncesinde iz olmayan commit'e bir saat eklenir. Ortak depoda yalnız senin commit'lerin sayılır.
  Toplantı gibi iz bırakmayan saatler ⋯ menüsünden eklenir.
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

**Projeyi tanıtan blok:** yalnız `title` şart. `repo` commit'leri ve saatleri, `end` hedef tarihi, `extra` elle eklediğin saati getirir. Herhangi bir nottaki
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

## Teşekkür

Sorgu kapısının disiplini (her turda tek soru, her soruda öneri, sormak yerine aramak, yazılı tutanak) Matt Pocock'un
[grill-me](https://github.com/mattpocock/skills) skill'inden geliyor (MIT).

## Lisans

[MIT](LICENSE)
