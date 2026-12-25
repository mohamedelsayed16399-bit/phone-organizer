# phone-organizer — منظّم ملفات الموبايل

Sort the files in your phone's storage from Termux. One file, no dependencies, Node 18+.
ترتيب ملفات الموبايل من Termux: ملف واحد، من غير أي مكتبات.

**It never deletes anything.** It only moves files, never overwrites, shows a preview first, and writes a journal before every move so `undo` can always put things back.
**الأداة مش بتمسح أي حاجة.** بتنقل بس، ومش بتستبدل ملف موجود، وبتعرض معاينة الأول، وبتكتب سجل قبل كل نقلة عشان `undo` يرجّع كل حاجة.

## Install (Termux) — التثبيت

```sh
pkg update -y && pkg install -y nodejs curl
termux-setup-storage
curl -fsSL https://raw.githubusercontent.com/mohamedelsayed16399-bit/phone-organizer/main/organize.js -o organize.js
node organize.js version
```

`node organize.js version` must print `1.2.0`. Optional extra check: `sha256sum organize.js` should print

```
7309dcfbbdb39029dfb6612d8a2cc70017877869698aeb70b63df6775bfcd457  organize.js
```

Tap **ALLOW** on the storage popup. Install Termux from F-Droid or GitHub releases, not the Play Store.

## Commands — الأوامر

| Command | What it does | بيعمل إيه |
|---|---|---|
| `node organize.js` | Preview, then asks before moving | معاينة، وبعدين بيسأل قبل النقل |
| `node organize.js --yes` | Move without asking | ينقل من غير سؤال |
| `node organize.js dupes` | Find exact duplicates (same content), report only | يكشف الملفات المكررة بالظبط |
| `node organize.js dupes --move-dupes` | Gather extra copies in `Duplicates-Review/` for you to check | يجمّع النسخ الزيادة عشان تراجعها |
| `node organize.js big` | Biggest files on the phone | أكبر الملفات |
| `node organize.js report` | File count and size per type (`stats` works too) | إحصائية لكل نوع |
| `node organize.js find TEXT` | Find files by name | تدوّر على ملف بالاسم |
| `node organize.js undo` | Put back everything from the last run (run again to retry failures) | يرجّع آخر عملية |
| `node organize.js undo --list` | List past runs | يعرض العمليات اللي فاتت |
| `node organize.js undo --run N` | Undo one specific run | يرجّع عملية معينة |
| `node organize.js update` | Download the newest version (keeps `organize.js.bak`) | ينزّل أحدث نسخة |
| `node organize.js help ar` | Help in Arabic | المساعدة بالعربي |

## Options — الخيارات

| Option | Meaning | المعنى |
|---|---|---|
| `--folder NAME` | Folder inside phone storage (default `Download`). Repeatable. | المجلد (الافتراضي Download)، ينفع يتكرر |
| `--deep` | Also look inside sub-folders | يدخل المجلدات الفرعية |
| `--flat` | No Year-Month level | من غير تقسيم السنة-الشهر |
| `--list` | Show every planned move in the preview | يعرض كل ملف هيتنقل |
| `--yes` | No confirmation prompt | من غير تأكيد |
| `--min-age MIN` | Skip files changed in the last MIN minutes (default 10) | يسيب الملفات الحديثة |
| `--only CATS` | Only these types, e.g. `--only Images,Videos` or `--only صور,فيديو` | أنواع معينة بس |
| `--exclude X` | Skip names ending in X, e.g. `--exclude .opus,.tmp` | يسيب امتدادات معينة |
| `--min-size KB` | `dupes`: ignore files under KB | تجاهل الملفات الصغيرة في dupes |
| `--top N` | How many files `big` (20) and `find` (50) show | عدد النتائج |
| `--json` | Machine-readable output (`report`, `big`, `dupes`) | مخرجات للبرامج |
| `--root PATH` | Use another storage root (for testing) | مجلد تجريبي |

## Where files go — الملفات بتروح فين

`<folder>/Organized/<Type>/<YYYY-MM>/<name>`

Types: `Images`, `Videos`, `Audio`, `Documents`, `Archives`, `Apps`, `Other`. The date comes from the file name (`IMG_20240315_…`, `2024-03-15`) or, if the name has no date, from the file's modified time.

الأنواع: صور، فيديو، صوت، مستندات، أرشيف، تطبيقات، أخرى. التاريخ بيتاخد من اسم الملف، ولو مفيش تاريخ في الاسم بيتاخد من وقت التعديل.

## What it leaves alone — بيسيب إيه في حاله

Hidden files and folders, unfinished downloads (`.crdownload`, `.part`, `.tmp`, `.opdownload`), files changed in the last 10 minutes, the `Android` folder, symlinks, and anything already inside `Organized` or `Duplicates-Review`. Only `Download` by default; photos in `DCIM` and app folders like WhatsApp are not touched unless you pass `--folder`.

## Safety: how undo works — الأمان

- A run only starts if the journal file can be written. If it cannot, nothing moves.
- Each move is written to the journal (and flushed to disk) **before** the file moves.
- Moves across drives (`/sdcard` to internal storage) copy, verify the size, then remove the original.
- `undo` restores everything; a file that cannot be restored stays in the journal so `undo` retries it next time.
- If the original name is taken by then, the restored file gets ` (1)` instead of overwriting.
- Old journals are pruned automatically, but a run that was not undone is never deleted.

## Test — الاختبار

`node test.js` runs 20 tests on a fake phone folder (nothing real is touched): preview safety, organize + exact undo, name collisions, long names, unreadable folders, duplicates (same size different content), `--only`/`--exclude`, `find`, `undo --list/--run`, journal pruning, and the updater.

## Limits — ملاحظات بصراحة

- Built and tested on a simulated phone folder on Linux. It has **not** been run on a real Android phone yet: run the preview first and read the list before adding `--yes`.
- The web page (`index.html`) is a preview-only simulator: it reads the files you pick in the browser and prints the plan. A browser cannot move files on Android, so the moving happens in Termux.
- No APK. This is a Termux script, not an Android app.

## License

MIT — see `LICENSE`.

<!-- muse-loop:2026-12-25_0229 -->
## ملاحظات تطوير (حلقة محاكاة ثابتة 2026-12-19)

- اعتماديات/روابط خارجية ظاهرة في النص: `github.com`، `raw.githubusercontent.com`. عند فشل أي منها (أوفلاين/حجب) تبقى الوظائف المحلية هي الأساس، ولا تُعتبر الميزة المعتمدة عليها متاحة.
- تنبيه صيانة: استخدام `innerHTML` موجود في الكود؛ أي تعديل عليه يحتاج مراجعة تعقيم المدخلات قبل الدمج (فحص ثابت، لا حكم على التعقيم الحالي).
- هذه الملاحظات من فحص نصي ثابت (static) في حلقة التطوير المستمر، وليست اختبار تشغيل.
<!-- /muse-loop -->
