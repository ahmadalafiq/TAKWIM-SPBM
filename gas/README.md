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

## Tambah program melalui Apps Script (emel terus)

Web app dilaksanakan sebagai **pengguna yang mengakses** dengan akses **sesiapa dengan akaun Google**
(`gas/appsscript.json`). `doGet` hanya memaparkan takwim kepada akaun `@moe-dl.edu.my` dan `@moe.gov.my`;
`tambahProgram` menyemak domain sekali lagi dan merekod `direkod_oleh` daripada emel Google pengguna.

Sekali sahaja selepas deploy:
1. **FIREBASE_SECRET:** Firebase console > Tetapan projek > Akaun perkhidmatan > Rahsia pangkalan data > tunjuk & salin.
   Apps Script > Tetapan projek > Sifat skrip > Tambah: `FIREBASE_SECRET` = rahsia tadi.
2. **Benarkan semula:** dalam editor Apps Script, pilih fungsi `sahkanKebenaran` > Jalankan > Benarkan
   (pencetus `tarikDataBaruDariFirebase` perlukan kebenaran baharu ini).

Pengguna kali pertama akan nampak skrin kebenaran Google (lihat emel, sambung ke perkhidmatan luar,
Sheet); mereka klik Benarkan sekali sahaja.
