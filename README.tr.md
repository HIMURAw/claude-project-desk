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

## Ne var

**Skill**, Claude Code'un seninle çalışma şeklini değiştirir:

- **Yapmadan önce sorar.** Her turda tek soru ve bir öneri; projeyi hiç bilmeyen bir geliştirici yazılı tutanakla yapabilecek
  hale gelene kadar.
- **Her işi planlar,** küçük düzeltmeler dahil: kodda ne var, ne değişecek, ne zaman bitmiş sayılır.
- **Her şeyi yazar,** bir yazım hatasını bile: ne yapıldı, neden, nasıl doğrulandı, hangi dosyalar, hangi commit.
- **Unutamaz.** Bir kanca projede neyin değiştiğini izler. Yazılmamış bir şey varken Claude cevabını bitiremez, geri gönderilir;
  oturum yarıda kapanırsa eksiği sonraki oturum tamamlar.
- **Sen yokken çalışır.** Bütün sorular baştan; "yap" deyip çıkarsın. Açık iznin olmadan yayınlamaz, ödemez, silmez, kimseye
  mesaj atmaz.

**Pano** bunu Obsidian'da gösterir:

| | |
|---|---|
| **Her proje tek ekran** | İlerleme, saatler, sırada ne var, senden ne bekleniyor, son yapılanlar. Aşağı inilmez. |
| **İş ağacı** | İstediğin derinlikte alt iş. Altı bitmeyen iş kilitlidir. Sürükleyip sırala. |
| **Çalışma saati** | GitHub'daki gibi yıllık ızgara; Claude oturumlarından ve commit'lerinden okunur. Kalanı için sayaç. |
| **Bugün ve Sende** | Bugünün listesi ve senden beklenen her şey, bütün projelerden. |
| **Kararlar** | Claude'un sen yokken verdiği kararlar; tek tıkla onayla. |
| **Claude'a ver** | Tek iş, birkaç iş ya da hazır olan her şey, ayrıntılarıyla bir mesaj olarak. |
| **Rapor** | Bugün, bu hafta ya da bu ay yapılanlar, göndermeye hazır. |
| **Düz Markdown** | Her şey kasandaki bir not. Sen, Claude ve Kanban eklentisi aynı dosyada çalışır. |

![Bir proje tek ekranda](docs/project.webp)

## Kurulum

```bash
curl -fsSL https://raw.githubusercontent.com/HIMURAw/claude-project-desk/main/install.sh | bash
```

Skill'i ve bekçisini Claude Code'a kurar, Obsidian kasalarını listeler ve panoyu seçtiğin kasaya koyar. Obsidian'ı yeniden başlat, sol
şeritteki pano simgesine bas. Güncellemek için aynı satırı yeniden çalıştır. `git` ve `python3` ister; Linux ve macOS.

Sonra Claude Code'da *"grill me"* (beni sorgula) de ya da panoda **Yeni proje**'ye bas.

<details>
<summary>Diğer kurulum yolları</summary>

**Yalnız skill ve bekçisi, Claude Code eklentisi olarak:**

```
/plugin install project-desk --marketplace HIMURAw/claude-project-desk
```

**Yalnız pano, elle** (Windows'ta da): [`obsidian-plugin/project-dashboard/`](obsidian-plugin/project-dashboard/)
içindeki `main.js`, `manifest.json` ve `styles.css` dosyalarını `<kasan>/.obsidian/plugins/project-dashboard/` içine kopyala,
Ayarlar → Topluluk eklentileri'nden **Project Dashboard**'u aç.

**Klondan:** `./install.sh --vault ~/Notes` (sormadan), `--no-vault` (yalnız skill), `--project ~/code/my-app` (tek proje için
skill), `--no-guard` (kancasız; sonradan `desk.py guard off` ile de kapanır).

</details>

Obsidian şart değil: onsuz masa düz Markdown'dır ve yöntem aynı çalışır.

## Gizlilik

Hiçbir şey bilgisayarından çıkmaz. Pano git'i ve Claude Code'un zaten tuttuğu oturum dosyalarını okur, yalnız başlangıç ve bitiş
saatlerini saklar. Bekçi yalnız değişen dosyaların adını `~/.claude/project-desk` içinde tutar, içeriğini asla; masası olmayan
projede sessizdir. Hesap, sunucu, izleme yok.

## Devamı

- [Pano](docs/dashboard.tr.md): bütün özellikler, klavye, saatlerin nasıl hesaplandığı
- [Yöntem](docs/method.tr.md): sorgu kapısı, masa, bekçi, döngü, ben yokken turu
- [Örnek masa](examples/Desks/Recipe%20Box/), projenin birkaç hafta sonrası
- [Değişiklikler](CHANGELOG.md) · [Katkı](CONTRIBUTING.md) (İngilizce)

Bunu kendi projelerim için yaptım, her gün kullanıyorum. Anlaşılmayan ya da bozuk bir şey varsa
[bildir](https://github.com/HIMURAw/claude-project-desk/issues).

## Teşekkür

Sorgu kapısının disiplini (her turda tek soru, her soruda öneri, sormak yerine aramak, yazılı tutanak) Matt Pocock'un
[grill-me](https://github.com/mattpocock/skills) skill'inden geliyor (MIT).

## Lisans

[MIT](LICENSE)
