# API Apps Script: log masuk kod emel

Paparan (`index.html`) dihoskan di Vercel. Semua bacaan dan tambah program kini melalui
Web app Apps Script ini, yang menyemak token log masuk dahulu, kemudian membaca/menulis
Firebase Realtime Database (`takwim_spbm`).

- Hanya emel `@moe-dl.edu.my` dan `@moe.gov.my` boleh log masuk (kod 6 digit melalui emel).
- Hanya emel bermula `ppd-y044` boleh menambah program (`AWALAN_PENULIS` dalam `Code.gs`).
- "Ingat peranti ini" menyimpan token 30 hari dalam Script Properties.

## Langkah pemasangan

1. Buka https://script.google.com > Projek baharu (guna akaun pemilik projek Firebase `takwimspbm`).
2. Tampal `Code.gs`. Di Tetapan projek, tandakan "Tunjukkan fail manifes appsscript.json", kemudian tampal `appsscript.json`.
3. Pilih fungsi `ujiEmel` > Jalankan > Benarkan. Semak emel ujian diterima dan Log menunjukkan "Firebase OK".
   - Jika Firebase gagal (403/401): Firebase console > Tetapan projek > Akaun perkhidmatan > Rahsia pangkalan data,
     salin rahsia, dan simpan dalam Apps Script > Tetapan projek > Sifat skrip sebagai `FIREBASE_SECRET`.
4. Deploy > Deployment baharu > Web app, "Laksanakan sebagai: Saya", akses "Sesiapa sahaja (Anyone)". Salin URL `/exec`.
5. Tampal URL itu dalam `index.html` pada `const URL_WEBAPP="..."`, commit ke `main`; Vercel akan deploy sendiri.
6. Selepas log masuk berfungsi, kunci Firebase supaya data tidak boleh dibaca terus:
   Firebase console > Realtime Database > Peraturan: `{"rules": {".read": false, ".write": false}}` > Terbitkan.

Untuk perubahan kod seterusnya: Deploy > Urus deployment > Edit > Versi baharu (URL kekal sama).
Untuk melog keluar semua peranti: jalankan `logKeluarSemuaPeranti` dari editor.
