<h1 align="center">claude-project-desk</h1>

<p align="center"><b>Önce plan, sonra Claude Code yapsın.</b><br>
Yazılı plana göre çalışan bir Claude Code skill'i ve her projenin ne durumda olduğunu gösteren bir Obsidian panosu.</p>

<p align="center">
  <a href="https://github.com/HIMURAw/claude-project-desk/releases/latest"><img alt="Sürüm" src="https://img.shields.io/github/v/release/HIMURAw/claude-project-desk?color=7c5cd6"></a>
  <a href="https://github.com/HIMURAw/claude-project-desk/actions/workflows/test.yml"><img alt="Testler" src="https://github.com/HIMURAw/claude-project-desk/actions/workflows/test.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="MIT lisansı" src="https://img.shields.io/badge/license-MIT-7c5cd6"></a>
</p>

<p align="center"><a href="#kurulum">Kurulum</a> · <a href="docs/dashboard.tr.md">Pano</a> · <a href="docs/method.tr.md">Yöntem</a> · <a href="README.md">English</a></p>

![Projeyi açmak, işi taşımak ve bir kararı onaylamak](docs/demo.webp)

Claude Code hızlıdır, ama bir hafta sonra ne yapıldığını, neden yapıldığını ve ne kaldığını kimse bilmez. Bu sistem her projeye bir
**masa** kurar: planı, açık işleri, kararları ve yapılan her şeyin kaydını tutan düz Markdown notlarından bir klasör. Claude yazar, sen okursun.

## Kurulum

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
```

Linux ya da macOS, `git` ve `python3` ister. Panonun hangi Obsidian kasasına gideceğini sorar; sonra Obsidian'ı yeniden başlat. Aynı satır
günceller. Sonra Claude Code'da:

| Sen dersin ki | Ne olur |
|---|---|
| *"masa kur"* | Var olan projen notlarını alır ve panoda görünür |
| *"beni sorgula"* (grill me) | Yeni proje, plan netleşene kadar tek tek sorularla başlar |
| *"hazırla, çıkacağım"*, sonra *"yap"* | Önce bütün sorular, sonra sen dönene kadar Claude tek başına çalışır |

<details>
<summary>Diğer kurulum yolları ve kaldırma</summary>

**Yalnız skill, Claude Code eklentisi olarak:** `/plugin install project-desk --marketplace HIMURAw/claude-project-desk`

**Yalnız pano, elle** (Windows'ta da): [son sürümdeki](https://github.com/HIMURAw/claude-project-desk/releases/latest) `main.js`,
`manifest.json` ve `styles.css` dosyalarını `<kasan>/.obsidian/plugins/project-dashboard/` içine kopyala, Ayarlar → Topluluk
eklentileri'nden **Project Dashboard**'u aç.

**Klondan:** `./install.sh --vault ~/Notes` (sormadan), `--no-vault` (yalnız skill), `--project ~/code/my-app` (tek proje için skill),
`--no-guard` (kancasız).

**Kaldırma:** `./install.sh --uninstall --vault ~/Notes`, klon yoksa:

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash -s -- --uninstall
```

Notların ve Claude Code'daki diğer ayarların yerinde kalır.

</details>

## Nasıl görünür

Her zamanki gibi bir şey istersin:

> total() adedi 0 olan ürünü bir sayıyor, düzelt. readme'de de yazım hatası var (recieve), sürümü de 1.2.1 yap

Claude işi yapar ve cevap vermeden önce defterde şunlar yazar. Gerçek bir denemeden (masa İngilizceydi; Türkçe masada Türkçe yazar):

- **Fix total() for quantity 0:** a zero quantity item now adds nothing; a missing quantity still counts as one. Checked: 2 tests pass. `c0bd659`
  - Files (2): `src/cart.js`, `test/cart.test.js`
- **Fix readme typo:** "recieve" is now "receive". Checked in the diff. `c0bd659`
  - Files (1): `README.md`
- **Bump version to 1.2.1:** version went from 1.2.0 to 1.2.1. Checked in the diff. `c0bd659`
  - Files (1): `package.json`

Cümleyi Claude yazar; dosyalar ve commit git'ten gelir.

## Skill

- **Yapmadan önce sorar.** Her turda tek soru ve bir öneri; projeyi hiç bilmeyen biri tutanakla yapabilecek hale gelene kadar.
- **Planı açıkta yapar.** Kodda ne var, ne değişecek, ne zaman bitmiş sayılır. Hızlı düzeltme plan istemez; istersen `plan: her zaman`.
- **Yazmayı unutamaz.** Bir kanca projede neyin değiştiğini izler. Eksik varken Claude cevabını bitiremez, geri gönderilir. Oturum yarıda
  kapanırsa eksiği sonraki oturum tamamlar.
- **Sen yokken çalışır.** Açık iznin olmadan yayınlamaz, ödemez, silmez, kimseye mesaj atmaz.

## Pano

![Bir proje tek ekranda](docs/project.webp)

- **Her proje tek ekran:** ilerleme, sırada ne var, senden ne bekleniyor, son yapılanlar
- **Çalışma saati:** Claude oturumlarından ve commit'lerinden okunur, kalanı için sayaç
- **Kararlar:** Claude'un sen yokken verdikleri, tek tıkla onay
- **Canlı:** Claude'un eklediği iş yaklaşık 0,2 saniyede görünür
- **Rapor:** bugün, bu hafta ya da bu ay yapılanlar, göndermeye hazır

![İş ağacı ve açık bir iş](docs/task.webp)

- **İş ağacı:** altı bitmeyen iş kilitlidir. Sürükleyip sırala
- **Claude'a ver:** tek iş, birkaç iş ya da hazır olan her şey, tek mesaj olarak

Obsidian şart değil. Onsuz masa düz Markdown'dır ve yöntem aynı çalışır.

## Sorular

**Çok token harcar mı?** Günlük işte az. İki küçük işte bir koşu skill'le 0,072, onsuz 0,064 dolar tuttu (Sonnet 5.5, 6 ve 4 koşunun
ortalaması). Tek başına uzun çalışma daha pahalıdır, çünkü plan, kontrol ve rapor da yapar.

**Bilgisayarımdan bir şey çıkar mı?** Bunun üzerinden çıkmaz. Hesap, sunucu, izleme yok. Pano git'i ve Claude Code'un zaten tuttuğu oturum
dosyalarını okur, yalnız başlangıç ve bitiş saatlerini saklar. Kanca değişen dosyaların adını tutar, içeriğini asla.

**Pano kasamın dışında ne okur?** Üç şey; hepsi kendi bilgisayarında, çalışma saatini, commit'leri ve Claude'un o an ne yaptığını
göstermek için:

- **Claude Code'un oturum dosyaları ve mesaj listesi** (`~/.claude`): projede ne zaman çalışıldığını görmek için. Yalnız saatler saklanır.
  Ayarlardan saatleri kapatabilir ya da başka klasör seçebilirsin.
- **Git geçmişi:** masada yazdığın depolar ve yanlarındaki depolar; oradaki iş iki kez sayılmasın diye. Kendi `git`'inle okur, depoyu
  değiştirmez.
- **Skill'in durumu** (`~/.claude/project-desk`): Claude'un başladığı iş için.

Yalnız kasanın içine yazar, internete istek atmaz.

**Masası olmayan projelerde ne olur?** Kanca orada sessizdir.

**Notları kendim düzenleyebilir miyim?** Evet. Sen, Claude ve Kanban eklentisi aynı dosyalarda çalışır.

## Devamı

[Pano](docs/dashboard.tr.md) · [Yöntem](docs/method.tr.md) · [Örnek masa](examples/Desks/Recipe%20Box/) ·
[Değişiklikler](CHANGELOG.md) · [Katkı](CONTRIBUTING.md) · [Güvenlik](SECURITY.md) (son üçü İngilizce)

Bunu kendi projelerim için yaptım, her gün kullanıyorum. Anlaşılmayan ya da bozuk bir şey varsa
[bildir](https://github.com/HIMURAw/claude-project-desk/issues).

Soru sorma biçimi (her turda tek soru, her soruda öneri, sormak yerine aramak) Matt Pocock'un
[grill-me](https://github.com/mattpocock/skills) skill'inden geliyor (MIT). Bu proje de [MIT](LICENSE).
