/**
 * Web app Takwim SPBM: log masuk kod 6 digit melalui emel + "Ingat peranti ini 30 hari".
 * Fail ini diurus dari GitHub; jangan edit terus dalam editor Apps Script.
 *
 * Deployment: "Laksanakan sebagai: Saya", akses "Sesiapa sahaja (Anyone)".
 * Semua fungsi data menerima token sebagai parameter pertama dan memanggil wajibLogMasuk_(token).
 */

// ===== Tetapan =====
var DOMAIN_DIBENARKAN = ['moe.gov.my', 'moe-dl.edu.my'];
var SESI_JAM = 6;
var INGAT_HARI = 30;
var KOD_MINIT = 10;
var HAD_PERMINTAAN = 5;   // permintaan kod bagi setiap emel
var HAD_MINIT = 15;       // dalam tempoh ini
var HAD_CUBAAN = 5;       // cubaan kod salah sebelum kod dibatalkan
var NAMA_SISTEM = 'Takwim SPBM PPD Subis';

function doGet() {
  return HtmlService.createHtmlOutputFromFile('index')
    .setTitle('Takwim SPBM 2026 - PPD Subis')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ===== Log masuk =====
function emelSah_(email) {
  email = String(email || '').toLowerCase().trim();
  var m = /^[^\s@]+@([^\s@]+)$/.exec(email);
  if (!m || DOMAIN_DIBENARKAN.indexOf(m[1]) < 0) return '';
  return email;
}

function ralatDomain_() {
  return new Error('AKSES DITOLAK: hanya emel @' + DOMAIN_DIBENARKAN.join(' atau @') + ' dibenarkan.');
}

function mintaKod(email) {
  var em = emelSah_(email);
  if (!em) throw ralatDomain_();
  var cache = CacheService.getScriptCache();
  var now = Date.now();

  var rlKey = 'rl_' + em;
  var rl = JSON.parse(cache.get(rlKey) || 'null') || { n: 0, t0: now };
  if (rl.n >= HAD_PERMINTAAN) {
    var tunggu = Math.max(1, Math.ceil((rl.t0 + HAD_MINIT * 60000 - now) / 60000));
    throw new Error('Terlalu banyak permintaan kod. Cuba lagi dalam ' + tunggu + ' minit.');
  }
  rl.n++;
  cache.put(rlKey, JSON.stringify(rl), Math.max(1, Math.round((rl.t0 + HAD_MINIT * 60000 - now) / 1000)));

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
  if (!em) throw ralatDomain_();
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
  return { token: token, email: em };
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
  return { email: wajibLogMasuk_(token) };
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

/** Jalankan SEKALI dari editor dan klik Benarkan (kebenaran MailApp; pencetus penyegerak juga perlukannya). */
function ujiEmel() {
  var me = Session.getEffectiveUser().getEmail();
  MailApp.sendEmail(me, 'Ujian emel ' + NAMA_SISTEM, 'Emel ujian berjaya. Log masuk kod emel sudah boleh digunakan.');
  var n = Object.keys(fb_('get') || {}).length;
  Logger.log('Emel ujian dihantar kepada ' + me + '. Firebase OK: ' + n + ' program. FIREBASE_SECRET ' +
    (rahsiaFirebase_() ? 'ada' : 'TIADA'));
}

// ===== Data (semua melalui wajibLogMasuk_) =====
function senaraiProgram(token) {
  wajibLogMasuk_(token);
  return fb_('get') || {};
}

function tambahProgram(token, rec) {
  var email = wajibLogMasuk_(token);
  return tambahProgram_(rec, email);
}

/** Kemas kini program sedia ada (mana-mana pengguna log masuk). */
function kemaskiniProgram(token, key, rec) {
  var email = wajibLogMasuk_(token);
  key = String(key || '');
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(key)) throw new Error('Rujukan program tidak sah.');
  if (!fb_('get', undefined, key)) throw new Error('Program ini sudah tiada. Muat semula halaman.');
  var d = sahkanRekod_(rec);
  d.dikemaskini_oleh = email;
  d.dikemaskini_pada = new Date().toISOString();
  fb_('patch', d, key);
  return { key: key };
}

function tambahProgram_(rec, email) {
  var d = sahkanRekod_(rec);
  d.direkod_oleh = email;
  d.direkod_pada = new Date().toISOString();
  var r = fb_('post', d);
  return { key: r && r.name };
}

function sahkanRekod_(rec) {
  rec = rec || {};
  var t = function (s, max) { return String(s == null ? '' : s).trim().slice(0, max); };
  var d = {
    program: t(rec.program, 300), tarikh_mula: t(rec.tarikh_mula, 10), tarikh_tamat: t(rec.tarikh_tamat, 10),
    unit: t(rec.unit, 100), pic: t(rec.pic, 600), tempat: t(rec.tempat, 300)
  };
  var tarikh = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.program || !d.unit || !d.tempat || !d.pic) throw new Error('Sila lengkapkan semua medan.');
  if (!tarikh.test(d.tarikh_mula) || !tarikh.test(d.tarikh_tamat)) throw new Error('Format tarikh tidak sah.');
  if (d.tarikh_tamat < d.tarikh_mula) throw new Error('Tarikh tamat tidak boleh lebih awal daripada tarikh mula.');
  return d;
}

function rahsiaFirebase_() {
  var p = PropertiesService.getScriptProperties();
  return p.getProperty('FIREBASE_SECRET') || p.getProperty('FIREBASE_SECRET.') || '';
}

/** Baca/tulis Firebase (FIREBASE_DATABASE_URL dan FIREBASE_PATH dari Code.gs). */
function fb_(kaedah, badan, kunci) {
  var url = FIREBASE_DATABASE_URL + '/' + FIREBASE_PATH + (kunci ? '/' + kunci : '') + '.json';
  var secret = rahsiaFirebase_();
  if (secret) url += '?auth=' + encodeURIComponent(secret);
  var opt = { method: kaedah || 'get', muteHttpExceptions: true, contentType: 'application/json' };
  if (badan !== undefined) opt.payload = JSON.stringify(badan);
  var res = UrlFetchApp.fetch(url, opt);
  var code = res.getResponseCode();
  if (code >= 300) {
    console.error('Firebase ' + code + ': ' + res.getContentText());
    throw new Error(code === 401 || code === 403
      ? 'Pangkalan data menolak akses. Admin perlu semak FIREBASE_SECRET dalam Apps Script.'
      : 'Pangkalan data tidak dapat dicapai (' + code + ').');
  }
  return JSON.parse(res.getContentText() || 'null');
}

/** SEMENTARA (ujian Head sahaja): rekod ralat paparan. */
function laporRalat(m) {
  var t = String(new Date().getTime() % 100000), x = String(m).replace(/[^A-Za-z0-9]+/g, '_').slice(0, 200);
  var p = PropertiesService.getScriptProperties();
  for (var i = 0; i * 40 < x.length; i++) p.setProperty('R' + t + '_' + i + '_' + x.slice(i * 40, i * 40 + 40), '1');
}
