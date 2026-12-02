/**
 * Web app Takwim SPBM: paparan index.html + tambah program melalui Apps Script.
 * Fail ini diurus dari GitHub; jangan edit terus dalam editor Apps Script.
 *
 * Deployment: "Laksanakan sebagai: Pengguna yang mengakses" dan akses "Sesiapa dengan akaun Google",
 * supaya emel pengguna (@moe-dl.edu.my atau @moe.gov.my) boleh dibaca terus oleh Apps Script.
 */
const DOMAIN_DIBENARKAN = ['moe-dl.edu.my', 'moe.gov.my'];

function emelPengguna_() {
  const e = String(Session.getActiveUser().getEmail() || '').toLowerCase().trim();
  const d = e.split('@')[1] || '';
  return DOMAIN_DIBENARKAN.indexOf(d) >= 0 ? e : '';
}

function doGet() {
  const email = emelPengguna_();
  let out;
  if (!email) {
    out = HtmlService.createHtmlOutput(
      '<div style="font-family:system-ui,sans-serif;max-width:460px;margin:60px auto;padding:24px;border:1px solid #e2e5ea;border-top:4px solid #b3261e;border-radius:12px">' +
      '<h2 style="margin:0 0 8px">Akses ditolak</h2><p style="color:#555;margin:0">Takwim SPBM PPD Subis hanya untuk akaun Google ' +
      '<b>@moe-dl.edu.my</b> atau <b>@moe.gov.my</b>. Log masuk dengan akaun rasmi anda dan buka semula pautan ini.</p></div>');
  } else {
    out = HtmlService.createHtmlOutputFromFile('index');
  }
  return out.setTitle('Takwim SPBM 2026 - PPD Subis')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

/** Dipanggil oleh paparan: emel pengguna semasa. */
function dapatPengguna() {
  const email = emelPengguna_();
  if (!email) throw new Error('Akses ditolak: hanya emel @moe-dl.edu.my atau @moe.gov.my.');
  return { email: email };
}

/** Dipanggil oleh paparan: tambah program ke Firebase. */
function tambahProgram(rec) {
  const email = emelPengguna_();
  if (!email) throw new Error('Akses ditolak: hanya emel @moe-dl.edu.my atau @moe.gov.my.');
  rec = rec || {};
  const t = (s, max) => String(s == null ? '' : s).trim().slice(0, max);
  const d = {
    program: t(rec.program, 300), tarikh_mula: t(rec.tarikh_mula, 10), tarikh_tamat: t(rec.tarikh_tamat, 10),
    unit: t(rec.unit, 100), pic: t(rec.pic, 600), tempat: t(rec.tempat, 300)
  };
  const tarikh = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.program || !d.unit || !d.tempat || !d.pic) throw new Error('Sila lengkapkan semua medan.');
  if (!tarikh.test(d.tarikh_mula) || !tarikh.test(d.tarikh_tamat)) throw new Error('Format tarikh tidak sah.');
  if (d.tarikh_tamat < d.tarikh_mula) throw new Error('Tarikh tamat tidak boleh lebih awal daripada tarikh mula.');
  d.direkod_oleh = email;
  d.direkod_pada = new Date().toISOString();

  const secret = PropertiesService.getScriptProperties().getProperty('FIREBASE_SECRET');
  let url = FIREBASE_DATABASE_URL + '/' + FIREBASE_PATH + '.json';
  if (secret) url += '?auth=' + encodeURIComponent(secret);
  const res = UrlFetchApp.fetch(url, {
    method: 'post', contentType: 'application/json', payload: JSON.stringify(d), muteHttpExceptions: true
  });
  const code = res.getResponseCode();
  if (code !== 200) {
    console.error('Firebase ' + code + ': ' + res.getContentText());
    throw new Error(code === 401 || code === 403
      ? 'Pangkalan data menolak penulisan. Admin perlu tetapkan FIREBASE_SECRET dalam Apps Script.'
      : 'Gagal menyimpan ke pangkalan data (' + code + ').');
  }
  return { key: JSON.parse(res.getContentText()).name };
}

/** Jalankan sekali dari editor selepas deploy untuk memberi kebenaran baharu (pencetus guna kebenaran ini). */
function sahkanKebenaran() {
  Logger.log('Pengguna: ' + Session.getActiveUser().getEmail());
  Logger.log('FIREBASE_SECRET ' + (PropertiesService.getScriptProperties().getProperty('FIREBASE_SECRET') ? 'ada' : 'TIADA'));
  Logger.log('Firebase dibaca: ' + UrlFetchApp.fetch(FIREBASE_DATABASE_URL + '/' + FIREBASE_PATH + '.json?shallow=true').getResponseCode());
}
