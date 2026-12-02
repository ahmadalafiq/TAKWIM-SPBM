/**
 * Takwim SPBM PPD Subis: API Apps Script dengan log masuk kod 6 digit melalui emel.
 *
 * Paparan (index.html) dihoskan di GitHub Pages dan memanggil API ini melalui fetch POST.
 * Data program kekal dalam Firebase Realtime Database; skrip ini membaca dan menulisnya
 * bagi pihak pengguna yang sudah log masuk.
 *
 * Deploy: Web app, "Laksanakan sebagai: Saya", akses "Sesiapa sahaja (Anyone)".
 */

// ===== Tetapan =====
var DOMAIN_DIBENARKAN = ['moe.gov.my', 'moe-dl.edu.my'];
var SESI_JAM = 6;
var INGAT_HARI = 30;
var KOD_MINIT = 10;
var HAD_PERMINTAAN = 5;      // permintaan kod bagi setiap emel
var HAD_MINIT = 15;          // dalam tempoh ini
var HAD_CUBAAN = 5;          // cubaan kod salah sebelum kod dibatalkan

// Hanya emel bermula dengan awalan ini boleh menambah program. Kosongkan [] untuk benarkan semua pengguna log masuk.
var AWALAN_PENULIS = ['ppd-y044'];

var FIREBASE_URL = 'https://takwimspbm-default-rtdb.asia-southeast1.firebasedatabase.app';
var FIREBASE_LALUAN = 'takwim_spbm';
var NAMA_SISTEM = 'Takwim SPBM PPD Subis';

// ===== Pintu masuk API =====
var FUNGSI_AWAM = {
  mintaKod: function (b) { return mintaKod(b.args[0]); },
  sahkanKod: function (b) { return sahkanKod(b.args[0], b.args[1], b.args[2]); },
  semakToken: function (b) { return semakToken(b.token); },
  logKeluar: function (b) { return logKeluar(b.token); },
  senaraiProgram: function (b) { return senaraiProgram(b.token); },
  tambahProgram: function (b) { return tambahProgram(b.token, b.args[0]); }
};

function doPost(e) {
  var out;
  try {
    var b = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (!b || typeof b.fn !== 'string' || !Object.prototype.hasOwnProperty.call(FUNGSI_AWAM, b.fn)) {
      throw new Error('Fungsi tidak dibenarkan.');
    }
    b.args = Array.isArray(b.args) ? b.args : [];
    b.token = typeof b.token === 'string' ? b.token : '';
    out = { ok: true, data: FUNGSI_AWAM[b.fn](b) };
  } catch (err) {
    out = { ok: false, error: String((err && err.message) || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, mesej: NAMA_SISTEM + ' API' }))
    .setMimeType(ContentService.MimeType.JSON);
}

// ===== Log masuk =====
function emelSah_(email) {
  email = String(email || '').toLowerCase().trim();
  var m = /^[^\s@]+@([^\s@]+)$/.exec(email);
  if (!m || DOMAIN_DIBENARKAN.indexOf(m[1]) < 0) return '';
  return email;
}

function bolehTambah_(email) {
  if (!AWALAN_PENULIS.length) return true;
  return AWALAN_PENULIS.some(function (p) { return email.indexOf(String(p).toLowerCase()) === 0; });
}

function mintaKod(email) {
  var em = emelSah_(email);
  if (!em) throw new Error('AKSES DITOLAK: hanya emel @' + DOMAIN_DIBENARKAN.join(' atau @') + ' dibenarkan.');
  var cache = CacheService.getScriptCache();
  var now = Date.now();

  var rlKey = 'rl_' + em;
  var rl = JSON.parse(cache.get(rlKey) || 'null') || { n: 0, t0: now };
  if (rl.n >= HAD_PERMINTAAN) {
    var tunggu = Math.max(1, Math.ceil((rl.t0 + HAD_MINIT * 60000 - now) / 60000));
    throw new Error('Terlalu banyak permintaan kod. Cuba lagi dalam ' + tunggu + ' minit.');
  }
  rl.n++;
  var baki = Math.max(1, Math.round((rl.t0 + HAD_MINIT * 60000 - now) / 1000));
  cache.put(rlKey, JSON.stringify(rl), baki);

  var kod = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 1000000);
  while (kod.length < 6) kod = '0' + kod;
  cache.put('kod_' + em, JSON.stringify({ k: kod, c: 0 }), KOD_MINIT * 60);

  MailApp.sendEmail({
    to: em,
    subject: 'Kod log masuk ' + NAMA_SISTEM + ': ' + kod,
    body: 'Kod log masuk anda ialah ' + kod + '.\n\nKod ini sah selama ' + KOD_MINIT +
      ' minit. Jangan kongsi kod ini dengan sesiapa.\n\nJika anda tidak meminta kod ini, abaikan emel ini.',
    name: NAMA_SISTEM
  });
  return { dihantar: true, email: em };
}

function sahkanKod(email, kod, ingat) {
  var em = emelSah_(email);
  if (!em) throw new Error('AKSES DITOLAK: hanya emel @' + DOMAIN_DIBENARKAN.join(' atau @') + ' dibenarkan.');
  var cache = CacheService.getScriptCache();
  var key = 'kod_' + em;
  var rec = JSON.parse(cache.get(key) || 'null');
  if (!rec) throw new Error('Kod tiada atau sudah tamat tempoh. Sila minta kod baharu.');

  if (String(kod || '').replace(/\D/g, '') !== rec.k) {
    rec.c++;
    if (rec.c >= HAD_CUBAAN) {
      cache.remove(key);
      throw new Error('Kod salah ' + HAD_CUBAAN + ' kali. Kod dibatalkan, sila minta kod baharu.');
    }
    cache.put(key, JSON.stringify(rec), KOD_MINIT * 60);
    throw new Error('Kod salah. Baki cubaan: ' + (HAD_CUBAAN - rec.c) + '.');
  }
  cache.remove(key);

  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  cache.put('tok_' + token, em, SESI_JAM * 3600);

  var props = PropertiesService.getScriptProperties();
  buangPerantiTamat_(props);
  if (ingat === true) {
    props.setProperty('dev_' + token, JSON.stringify({ e: em, exp: Date.now() + INGAT_HARI * 86400000 }));
  }
  return { token: token, email: em, bolehTambah: bolehTambah_(em) };
}

function buangPerantiTamat_(props) {
  var all = props.getProperties(), now = Date.now();
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('dev_') !== 0) return;
    var v = null;
    try { v = JSON.parse(all[k]); } catch (e) {}
    if (!v || !(v.exp > now)) props.deleteProperty(k);
  });
}

function wajibLogMasuk_(token) {
  token = String(token || '');
  if (/^[a-f0-9]{64}$/.test(token)) {
    var cache = CacheService.getScriptCache();
    var em = cache.get('tok_' + token);
    if (em) return em;

    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty('dev_' + token);
    if (raw) {
      var v = null;
      try { v = JSON.parse(raw); } catch (e) {}
      if (v && v.exp > Date.now() && emelSah_(v.e)) {
        cache.put('tok_' + token, v.e, Math.max(1, Math.min(SESI_JAM * 3600, Math.floor((v.exp - Date.now()) / 1000))));
        return v.e;
      }
      props.deleteProperty('dev_' + token);
    }
  }
  throw new Error('SESI_TAMAT: sila log masuk semula.');
}

function semakToken(token) {
  var em = wajibLogMasuk_(token);
  return { email: em, bolehTambah: bolehTambah_(em) };
}

function logKeluar(token) {
  token = String(token || '');
  if (token) {
    CacheService.getScriptCache().remove('tok_' + token);
    PropertiesService.getScriptProperties().deleteProperty('dev_' + token);
  }
  return { keluar: true };
}

/** Jalankan dari editor untuk melog keluar semua peranti yang diingati. */
function logKeluarSemuaPeranti() {
  var props = PropertiesService.getScriptProperties();
  var n = 0;
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf('dev_') === 0) { props.deleteProperty(k); n++; }
  });
  Logger.log(n + ' peranti dilog keluar. Sesi semasa (maksimum ' + SESI_JAM + ' jam) akan tamat sendiri.');
  return n;
}

/** Jalankan sekali dari editor untuk memberi kebenaran (emel + Firebase) dan menguji. */
function ujiEmel() {
  var me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(me, 'Ujian emel ' + NAMA_SISTEM, 'Emel ujian berjaya. Log masuk kod emel sudah boleh digunakan.');
  var n = Object.keys(fb_(FIREBASE_LALUAN, 'get') || {}).length;
  Logger.log('Emel ujian dihantar kepada ' + me + '. Firebase OK: ' + n + ' program dijumpai.');
}

// ===== Data (semua melalui wajibLogMasuk_) =====
function senaraiProgram(token) {
  wajibLogMasuk_(token);
  return senaraiProgram_();
}

function tambahProgram(token, rec) {
  var em = wajibLogMasuk_(token);
  if (!bolehTambah_(em)) throw new Error('Akaun ini tidak dibenarkan menambah program.');
  return tambahProgram_(rec, em);
}

function senaraiProgram_() {
  return fb_(FIREBASE_LALUAN, 'get') || {};
}

function tambahProgram_(rec, email) {
  rec = rec || {};
  var t = function (s, max) { return String(s == null ? '' : s).trim().slice(0, max); };
  var d = { program: t(rec.program, 300), tarikh_mula: t(rec.tarikh_mula, 10), tarikh_tamat: t(rec.tarikh_tamat, 10),
    unit: t(rec.unit, 100), pic: t(rec.pic, 600), tempat: t(rec.tempat, 300) };
  var tarikh = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.program || !d.unit || !d.tempat || !d.pic) throw new Error('Sila lengkapkan semua medan.');
  if (!tarikh.test(d.tarikh_mula) || !tarikh.test(d.tarikh_tamat)) throw new Error('Format tarikh tidak sah.');
  if (d.tarikh_tamat < d.tarikh_mula) throw new Error('Tarikh tamat tidak boleh lebih awal daripada tarikh mula.');
  d.direkod_oleh = email;
  d.direkod_pada = new Date().toISOString();
  var r = fb_(FIREBASE_LALUAN, 'post', d);
  return { key: r && r.name };
}

/**
 * Panggil Firebase Realtime Database melalui REST.
 * Jika Script Property FIREBASE_SECRET wujud, ia digunakan; jika tidak, token OAuth pemilik skrip
 * digunakan (pemilik skrip mesti pemilik/editor projek Firebase).
 */
function fb_(laluan, kaedah, badan) {
  var url = FIREBASE_URL + '/' + laluan + '.json';
  var opt = { method: kaedah || 'get', muteHttpExceptions: true, contentType: 'application/json' };
  var secret = PropertiesService.getScriptProperties().getProperty('FIREBASE_SECRET');
  if (secret) url += '?auth=' + encodeURIComponent(secret);
  else opt.headers = { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() };
  if (badan !== undefined) opt.payload = JSON.stringify(badan);
  var res = UrlFetchApp.fetch(url, opt);
  var kod = res.getResponseCode();
  if (kod >= 300) {
    console.error('Firebase ' + kod + ': ' + res.getContentText());
    throw new Error('Pangkalan data tidak dapat dicapai (' + kod + '). Sila maklumkan pentadbir.');
  }
  return JSON.parse(res.getContentText() || 'null');
}
