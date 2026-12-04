# Hos Takwim di Google Apps Script (auto dari GitHub)

Kod disimpan di GitHub. Setiap kali `main` berubah (`index.html` atau folder `gas/`),
GitHub Action **Deploy ke Apps Script** menghantar kod ke projek Apps Script
**TAKWIM SPBM** (Script ID `118h8MCZdUQb6kR1aw2IS8r1uBvwoZL7nyLQyR-vjIGZCDozPvzssZd51`)
dan mengemas kini deployment web app sedia ada, jadi URL kekal sama.

- `index.html` di akar repo = paparan web app (dihantar sebagai `index.html` dalam Apps Script).
- `gas/` = fail pelayan Apps Script (`Code.gs`, `appsscript.json`, dll.), termasuk skrip
  penyegerak Sheet ↔ Firebase dan fungsi `tarikDataBaruDariFirebase` yang digunakan oleh pencetus.

## Pengamanan
- Deploy **tidak akan berjalan** sehingga `gas/Code.gs` wujud dalam repo (elak skrip penyegerak terpadam).
- Sebelum push, Action membandingkan fail dalam Apps Script dengan fail dalam repo. Jika ada fail
  di Apps Script yang tiada dalam repo, deploy dihentikan supaya tiada apa-apa yang terpadam.
- Jika rahsia `CLASPRC_JSON` belum ditetapkan, Action hanya memberi amaran dan tidak berbuat apa-apa.

## Persediaan (sekali sahaja)

1. **Hidupkan Apps Script API:** buka https://script.google.com/home/usersettings dan hidupkan
   "Google Apps Script API".
2. **Log masuk clasp di komputer anda** (perlukan Node.js):
   ```
   npx @google/clasp@2.4.2 login
   ```
   Pilih akaun `@moe-dl.edu.my` yang memiliki projek TAKWIM SPBM dan klik Benarkan.
   Satu fail `.clasprc.json` akan dicipta dalam folder rumah anda
   (Windows: `C:\Users\<nama>\.clasprc.json`, Mac: `~/.clasprc.json`).
3. **Simpan sebagai GitHub Secret:** repo > Settings > Secrets and variables > Actions >
   New repository secret. Nama: `CLASPRC_JSON`, nilai: seluruh kandungan `.clasprc.json`.
   Fail ini seperti kata laluan, jangan kongsi di tempat lain.
4. **Tetapkan ID deployment web app** (supaya URL kekal): Apps Script > Deploy > Urus deployment,
   salin "Deployment ID" deployment aktif. Simpan sebagai secret `GAS_DEPLOYMENT_ID`.
   (Jika tidak ditetapkan, kod hanya dikemas kini pada Head; pencetus tetap guna Head.)
5. **Tarik kod sedia ada ke GitHub:** tab Actions > **Tarik kod dari Apps Script** > Run workflow.
   Ia mencipta cabang `gas-tarik` dengan `Code.gs` dan `appsscript.json` dari Apps Script.
   Semak dan merge ke `main` (atau minta Claude buat).
6. Selepas itu, setiap perubahan di `main` akan dihantar sendiri. Untuk hantar secara manual:
   Actions > **Deploy ke Apps Script** > Run workflow.

## Log masuk kod 6 digit melalui emel

Web app dilaksanakan sebagai **Saya** dengan akses **Sesiapa sahaja** (`gas/appsscript.json`).
Pengguna log masuk dengan kod 6 digit yang dihantar ke emel `@moe-dl.edu.my` sahaja,
dengan pilihan "Ingat peranti ini selama 30 hari". Semua data (`senaraiProgram`, `tambahProgram`)
melalui `wajibLogMasuk_(token)` di `gas/Web.gs`; Firebase dibaca/ditulis oleh Apps Script
menggunakan Script Property `FIREBASE_SECRET`.

Sekali sahaja selepas deploy:
1. Dalam editor Apps Script, pilih fungsi **`ujiEmel`** > Jalankan > Benarkan. Semak emel ujian diterima
   dan Log menunjukkan "Firebase OK" serta "FIREBASE_SECRET ada". (Pencetus penyegerak juga perlukan kebenaran ini.)
2. Untuk log keluar semua peranti: jalankan `logKeluarSemuaPeranti`.

## Nota: jangan tulis `//` dalam rentetan JavaScript di index.html

Apps Script (HtmlService) menganggap `//` sebagai permulaan komen walaupun ia berada dalam rentetan, contohnya `'https://...'`. Baki baris itu dibuang dan halaman jadi kosong (ralat "Invalid or unexpected token"). Bina URL dengan `['https:','','hos.com','laluan'].join('/')`. URL dalam atribut HTML seperti `<link href="https://...">` tidak terjejas.

## Import program dari Excel / CSV

Bar sisi > **Import Excel / CSV**. Pengguna muat turun templat (`Program`, `Unit`, `Tempat`, `Tarikh Mula`,
`Tarikh Tamat`, `PIC`), pilih fail, semak pratonton yang boleh diedit, kemudian simpan.
- `importProgram` (Web.gs) menyimpan semua baris dalam satu tulisan Firebase. Jika satu baris tidak sah, tiada apa-apa disimpan.
- Setiap import dilog di Firebase `takwim_import/<id>` (siapa, bila, fail, kunci program baharu, salinan asal program yang dikemas kini).
- Program baharu ditanda `import_id`, `import_oleh`, `import_pada` dan dipaparkan dengan tag "Import".
- `batalImport` memadam program baharu daripada import itu, memulihkan program yang dikemas kini, dan membuang baris berkaitan dalam Sheet Responses.
