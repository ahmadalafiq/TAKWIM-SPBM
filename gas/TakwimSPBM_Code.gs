/**
 * ================================================================
 * SKRIP SYNC: Google Sheet <-> Firebase Realtime Database
 * Untuk: Takwim SPBM 2026 - PPD Subis
 * ================================================================
 *
 * CARA PASANG:
 * 1. Buka Google Sheet anda.
 * 2. Klik menu Extensions > Apps Script.
 * 3. Padam apa-apa kod sedia ada dalam TakwimSPBM_Code.gs, dan paste SEMUA
 *    kandungan fail ini.
 * 4. Tukar nilai FIREBASE_DATABASE_URL di bawah jika berbeza.
 * 5. Susunan lajur Sheet anda hendaklah ikut turutan (header sebenar):
 *    A=Timestamp | B=Email Address | C=PROGRAM | D=UNIT | E=PIC | F=TEMPAT
 *    G=TARIKH MULA | H=TARIKH TAMAT | I=SURAT
 *    (Lajur J akan digunakan skrip untuk simpan Firebase Key - biar kosong)
 * 6. Simpan (Ctrl+S / Cmd+S).
 *
 * ================================================================
 * BAHAGIAN 1: PUSH DATA SEDIA ADA KE FIREBASE (SEKALI SAHAJA)
 * ================================================================
 * Untuk jalankan:
 *  - Dalam editor Apps Script, pilih fungsi "pushSheetKeFirebase" dari
 *    dropdown di sebelah butang Run (▶), kemudian klik Run.
 *  - Google akan minta kebenaran (authorize) - klik "Allow".
 *  - Semak "Execution log" untuk lihat berapa rekod berjaya di-push.
 *
 * PENTING: Sebab 'write' rules Firebase dikunci untuk emel
 * @moe-dl.edu.my sahaja, anda perlu BUKA SEMENTARA rules write
 * kepada 'true' semasa jalankan skrip ini (rujuk arahan yang saya
 * bagi dalam chat), kemudian TUTUP balik (kunci) selepas siap.
 */

const FIREBASE_DATABASE_URL = 'https://takwimspbm-default-rtdb.asia-southeast1.firebasedatabase.app';
const FIREBASE_PATH = 'takwim_spbm';

// Lajur dalam Sheet (ikut header sebenar):
// A=Timestamp | B=Email Address | C=PROGRAM | D=UNIT | E=PIC | F=TEMPAT
// G=TARIKH MULA | H=TARIKH TAMAT | I=SURAT | J=Firebase Key (dijana skrip)
const COL = {
  TIMESTAMP: 1,
  EMAIL: 2,
  PROGRAM: 3,
  UNIT: 4,
  PIC: 5,
  TEMPAT: 6,
  TARIKH_MULA: 7,
  TARIKH_TAMAT: 8,
  SURAT: 9,
  FIREBASE_KEY: 10 // Lajur J - digunakan skrip untuk simpan rujukan key Firebase (jangan edit manual)
};

const BARIS_MULA_DATA = 2; // Baris 1 = header, data mula baris 2

function pushSheetKeFirebase() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const lastRow = sheet.getLastRow();

  if (lastRow < BARIS_MULA_DATA) {
    Logger.log('Tiada data untuk di-push.');
    return;
  }

  const data = sheet.getRange(BARIS_MULA_DATA, 1, lastRow - BARIS_MULA_DATA + 1, COL.FIREBASE_KEY).getValues();
  let berjaya = 0;
  let dilangkau = 0;

  for (let i = 0; i < data.length; i++) {
    const row = data[i];
    const program = row[COL.PROGRAM - 1];
    const firebaseKeySediaAda = row[COL.FIREBASE_KEY - 1];

    if (!program) continue; // langkau baris kosong

    if (firebaseKeySediaAda) {
      dilangkau++;
      continue; // dah pernah di-push sebelum ini
    }

    const payload = {
      program: program,
      tarikh_mula: formatTarikhUntukFirebase(row[COL.TARIKH_MULA - 1]),
      tarikh_tamat: formatTarikhUntukFirebase(row[COL.TARIKH_TAMAT - 1]),
      unit: row[COL.UNIT - 1],
      pic: row[COL.PIC - 1],
      tempat: row[COL.TEMPAT - 1]
    };

    const keyBaru = pushKeFirebase(payload);

    if (keyBaru) {
      sheet.getRange(BARIS_MULA_DATA + i, COL.FIREBASE_KEY).setValue(keyBaru);
      berjaya++;
    }
  }

  Logger.log('Selesai. Berjaya push: ' + berjaya + ' | Dilangkau (dah wujud): ' + dilangkau);
  SpreadsheetApp.getActiveSpreadsheet().toast(
    'Push selesai. Berjaya: ' + berjaya + ', Dilangkau: ' + dilangkau,
    'Sync Firebase'
  );
}

function pushKeFirebase(payload) {
  const url = FIREBASE_DATABASE_URL + '/' + FIREBASE_PATH + '.json';
  const options = {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify(payload),
    muteHttpExceptions: true
  };

  const response = UrlFetchApp.fetch(url, options);
  const code = response.getResponseCode();

  if (code === 200) {
    const json = JSON.parse(response.getContentText());
    return json.name; // 'name' ialah key unik yang Firebase jana (push key)
  } else {
    Logger.log('RALAT push (' + code + '): ' + response.getContentText());
    return null;
  }
}

function formatTarikhUntukFirebase(nilai) {
  if (!nilai) return '';
  if (Object.prototype.toString.call(nilai) === '[object Date]') {
    return Utilities.formatDate(nilai, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return String(nilai);
}

/**
 * ================================================================
 * BAHAGIAN 2: SYNC DATA BARU DARI FIREBASE KE SHEET (BERKALA)
 * ================================================================
 * Fungsi ini GET semua data dari Firebase, dan tambah row baru dalam
 * Sheet untuk mana-mana rekod yang belum wujud (dikenal pasti melalui
 * Firebase key di lajur J). Ini juga akan tangkap rekod yang ditambah
 * terus melalui halaman web (bukan dari Sheet).
 *
 * CARA AKTIFKAN AUTO-SYNC BERKALA:
 * 1. Dalam editor Apps Script, klik ikon jam (Triggers) di sebelah kiri.
 * 2. Klik "+ Add Trigger".
 * 3. Choose function: tarikDataBaruDariFirebase
 * 4. Event source: Time-driven
 * 5. Type: Minutes timer -> Every 5 minutes (atau ikut keperluan anda)
 * 6. Save.
 */

function tarikDataBaruDariFirebase() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
  const lastRow = sheet.getLastRow();

  // Peta Firebase key -> nombor baris dalam Sheet
  const barisIkutKey = {};
  if (lastRow >= BARIS_MULA_DATA) {
    const keyColumn = sheet.getRange(BARIS_MULA_DATA, COL.FIREBASE_KEY, lastRow - BARIS_MULA_DATA + 1, 1).getValues();
    keyColumn.forEach((r, i) => { if (r[0]) barisIkutKey[r[0]] = BARIS_MULA_DATA + i; });
  }

  // Tarik semua data dari Firebase (guna FIREBASE_SECRET jika ada)
  let url = FIREBASE_DATABASE_URL + '/' + FIREBASE_PATH + '.json';
  const rahsia = typeof rahsiaFirebase_ === 'function' ? rahsiaFirebase_() : '';
  if (rahsia) url += '?auth=' + encodeURIComponent(rahsia);
  const response = UrlFetchApp.fetch(url, { muteHttpExceptions: true });

  if (response.getResponseCode() !== 200) {
    Logger.log('RALAT tarik data (' + response.getResponseCode() + ')');
    return;
  }

  const semuaData = JSON.parse(response.getContentText());
  if (!semuaData) {
    Logger.log('Tiada data di Firebase.');
    return;
  }

  const rowsBaru = [];
  let dikemaskini = 0;

  Object.keys(semuaData).forEach(key => {
    const item = semuaData[key] || {};
    const baris = barisIkutKey[key];

    if (!baris) {
      rowsBaru.push([
        new Date(),                                  // A: Timestamp - masa rekod disync ke Sheet
        item.direkod_oleh || '(dari laman web)',     // B: Email Address
        item.program || '',                          // C: PROGRAM
        item.unit || '',                             // D: UNIT
        item.pic || '',                              // E: PIC
        item.tempat || '',                           // F: TEMPAT
        item.tarikh_mula || '',                      // G: TARIKH MULA
        item.tarikh_tamat || '',                     // H: TARIKH TAMAT
        '',                                          // I: SURAT - tiada lampiran dari web
        key                                          // J: Firebase Key (rujukan dalaman)
      ]);
      return;
    }

    // Program yang diedit melalui web app: salin perubahan ke baris sedia ada (C-H)
    if (!item.dikemaskini_pada) return;
    const baru = [item.program || '', item.unit || '', item.pic || '', item.tempat || '',
      item.tarikh_mula || '', item.tarikh_tamat || ''];
    const julat = sheet.getRange(baris, COL.PROGRAM, 1, 6);
    const lama = julat.getValues()[0].map((v, j) => j >= 4 ? formatTarikhUntukFirebase(v) : String(v));
    if (lama.join('\u0001') !== baru.join('\u0001')) {
      julat.setValues([baru]);
      dikemaskini++;
    }
  });

  if (rowsBaru.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsBaru.length, COL.FIREBASE_KEY).setValues(rowsBaru);
  }

  Logger.log('Sync selesai. Rekod baru: ' + rowsBaru.length + ' | Rekod diedit dikemas kini: ' + dikemaskini);
}
