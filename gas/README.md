# Hos Takwim di Google Apps Script (auto dari GitHub)

Kod disimpan di GitHub. Setiap kali `main` berubah (`TakwimSPBM_Index.html` atau folder `gas/`),
GitHub Action **Deploy ke Apps Script** menghantar kod ke projek Apps Script
**TAKWIM SPBM** (Script ID `118h8MCZdUQb6kR1aw2IS8r1uBvwoZL7nyLQyR-vjIGZCDozPvzssZd51`)
dan mengemas kini deployment web app sedia ada, jadi URL kekal sama.

- `TakwimSPBM_Index.html` di akar repo = paparan web app (dihantar sebagai `index` dalam Apps Script).
- `gas/` = fail pelayan Apps Script (`TakwimSPBM_Code.gs` dihantar sebagai `Code`, `Web.gs`, `appsscript.json`, dll.), termasuk skrip
  penyegerak Sheet ↔ Firebase dan fungsi `tarikDataBaruDariFirebase` yang digunakan oleh pencetus.

## Pengamanan
- Deploy **tidak akan berjalan** sehingga `gas/TakwimSPBM_Code.gs` wujud dalam repo (elak skrip penyegerak terpadam).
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

## Log masuk: mohon akses, kelulusan admin, kod 6 digit

Web app dilaksanakan sebagai **Saya** dengan akses **Sesiapa sahaja** (`gas/appsscript.json`).
Aliran (kod dalam `gas/Web.gs`):

1. Pengguna masukkan emel DELIMa (`@moe-dl.edu.my` sahaja) dan tekan **Log masuk / mohon akses**.
   Pelayar menjana pengenalan peranti rawak (disimpan dalam pelayar). Permohonan masuk ke senarai
   admin, dan admin menerima emel makluman.
2. Admin buka **Pengurusan Akaun** (bar sisi, hanya kelihatan kepada admin) dan tekan **Lulus** atau **Tolak**.
3. Selepas lulus, kod 6 digit (sah 24 jam) dihantar ke emel pengguna. Pengguna masukkan kod itu sekali.
   Kod yang sama dipaparkan kepada admin di Pengurusan Akaun (butang **Salin mesej**), supaya admin boleh
   menghantarnya melalui WhatsApp jika emel tidak sampai. Jika emel gagal, kelulusan tetap disimpan.
4. Peranti diingat 30 hari. Selepas log keluar, log masuk semula dengan emel sahaja.
5. Emel yang sama pada peranti lain = permohonan baharu yang perlu diluluskan. Setiap pengguna boleh
   menggunakan sehingga **2 peranti** (`MAKS_PERANTI`); peranti ke-3 ditolak sehingga admin membatalkan satu peranti.
   Admin tiada had.
6. Selepas 30 hari, pengguna perlu mohon akses semula.

**Admin** = pemilik skrip (akaun yang menjalankan web app) dan sebarang emel dalam Script Property
`ADMIN_EMEL` (dipisah koma). Admin tidak perlu menunggu kelulusan: kod dihantar terus.
Admin boleh **Batalkan akses** peranti aktif, atau **Padam** rekod yang ditolak supaya pengguna boleh memohon semula.

Rekod peranti disimpan dalam Script Properties (`ak_...`), bukan Firebase. Fungsi editor
`logKeluarSemuaPeranti` memadam semua rekod (semua pengguna perlu mohon semula).

Sekali sahaja selepas deploy pertama: dalam editor Apps Script, jalankan **`ujiEmel`** > Benarkan.

## Nota: jangan tulis `//` dalam rentetan JavaScript di TakwimSPBM_Index.html

Apps Script (HtmlService) menganggap `//` sebagai permulaan komen walaupun ia berada dalam rentetan, contohnya `'https://...'`. Baki baris itu dibuang dan halaman jadi kosong (ralat "Invalid or unexpected token"). Bina URL dengan `['https:','','hos.com','laluan'].join('/')`. URL dalam atribut HTML seperti `<link href="https://...">` tidak terjejas.

## Import program dari Excel / CSV

Bar sisi > **Import Excel / CSV**. Pengguna muat turun templat (`Program`, `Unit`, `Tempat`, `Tarikh Mula`,
`Tarikh Tamat`, `PIC`), pilih fail, semak pratonton yang boleh diedit, kemudian simpan.
- `importProgram` (Web.gs) menyimpan semua baris dalam satu tulisan Firebase. Jika satu baris tidak sah, tiada apa-apa disimpan.
- Setiap import dilog di Firebase `takwim_import/<id>` (siapa, bila, fail, kunci program baharu, salinan asal program yang dikemas kini).
- Program baharu ditanda `import_id`, `import_oleh`, `import_pada` dan dipaparkan dengan tag "Import".
- `batalImport` memadam program baharu daripada import itu, memulihkan program yang dikemas kini, dan membuang baris berkaitan dalam Sheet Responses.

## Akses kekal (tanpa kod)

Akaun **Akses kekal** log masuk dengan emel sahaja pada mana-mana peranti: tiada kod 6 digit,
tiada had 30 hari dan tiada had peranti. Senarai disimpan dalam Script Property `KEKAL_EMEL`.

- Admin urus di **Pengurusan Akaun > Akses kekal**: tambah emel baharu, atau tekan **Jadikan kekal**
  pada akaun sedia ada. Lencana **Kekal** dipaparkan. **Tarik balik** menamatkan sesi kekal serta-merta.
- Hanya emel `@moe-dl.edu.my` dibenarkan.
- `KEKAL_ASAS` dalam `gas/Web.gs` menyimpan sha256 emel akses kekal awal (bukan emel sebenar, kerana
  repo awam). Ia dimasukkan ke senarai sekali sahaja; jika admin tarik balik, ia tidak ditambah semula.
- Risiko: tiada rahsia diperlukan, jadi sesiapa yang tahu emel akaun kekal boleh log masuk sebagai akaun itu.
