/**
 * Web app Takwim SPBM: log masuk kod 6 digit melalui emel + "Ingat peranti ini 30 hari".
 * Fail ini diurus dari GitHub; jangan edit terus dalam editor Apps Script.
 *
 * Deployment: "Laksanakan sebagai: Saya", akses "Sesiapa sahaja (Anyone)".
 * Semua fungsi data menerima token sebagai parameter pertama dan memanggil wajibLogMasuk_(token).
 */

// ===== Tetapan =====
var DOMAIN_DIBENARKAN = ['moe-dl.edu.my'];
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
    if (em && emelSah_(em)) return em;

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
  d.unit = normUnit_(d.unit);
  if (senaraiUnit_().indexOf(d.unit) < 0) throw new Error('Unit "' + d.unit + '" tiada dalam senarai. Tambah unit itu dahulu melalui Urus unit.');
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
  return fbLaluan_(FIREBASE_PATH + (kunci ? '/' + kunci : ''), kaedah, badan);
}

function fbLaluan_(laluan, kaedah, badan) {
  var url = FIREBASE_DATABASE_URL + '/' + laluan + '.json';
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

// ===== Unit (senarai disimpan di Firebase: takwim_unit) =====
var UNIT_PATH = 'takwim_unit';

function normUnit_(s) {
  return String(s == null ? '' : s).trim().replace(/\s+/g, ' ').toUpperCase().slice(0, 100);
}

/** Senarai unit tersusun: unit tersimpan + unit yang masih digunakan oleh program. */
function senaraiUnit_(program) {
  if (!program) program = fb_('get') || {};
  var u = fbLaluan_(UNIT_PATH, 'get'), ada = {};
  if (u && typeof u === 'object') {
    (Array.isArray(u) ? u : Object.keys(u).map(function (k) { return u[k]; }))
      .forEach(function (x) { x = normUnit_(x); if (x) ada[x] = 1; });
  }
  var simpan = !u;
  Object.keys(kiraUnit_(program)).forEach(function (n) { if (!ada[n]) { ada[n] = 1; simpan = true; } });
  var l = Object.keys(ada).sort();
  if (simpan && l.length) fbLaluan_(UNIT_PATH, 'put', l);
  return l;
}

function simpanUnit_(l) {
  l = l.filter(function (x, i, a) { return x && a.indexOf(x) === i; }).sort();
  fbLaluan_(UNIT_PATH, 'put', l.length ? l : null);
}

function kiraUnit_(program) {
  var c = {};
  Object.keys(program || {}).forEach(function (k) {
    var n = normUnit_(program[k] && program[k].unit);
    if (n) c[n] = (c[n] || 0) + 1;
  });
  return c;
}

function maklumatUnit_() {
  var p = fb_('get') || {};
  return { unit: senaraiUnit_(p), kiraan: kiraUnit_(p) };
}

function kunciUnit_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function senaraiUnit(token) {
  wajibLogMasuk_(token);
  return maklumatUnit_();
}

function tambahUnit(token, nama) {
  wajibLogMasuk_(token);
  var n = normUnit_(nama);
  if (!n) throw new Error('Sila tulis nama unit.');
  return kunciUnit_(function () {
    var l = senaraiUnit_();
    if (l.indexOf(n) >= 0) throw new Error('Unit ' + n + ' sudah ada.');
    l.push(n);
    simpanUnit_(l);
    var m = maklumatUnit_();
    m.mesej = 'Unit ' + n + ' ditambah.';
    return m;
  });
}

/** Tukar nama unit dan kemas kini semua program yang menggunakannya. Nama yang sudah wujud = gabungkan. */
function namaSemulaUnit(token, lama, baru) {
  var email = wajibLogMasuk_(token);
  var L = normUnit_(lama), B = normUnit_(baru);
  if (!B) throw new Error('Sila tulis nama unit baharu.');
  return kunciUnit_(function () {
    var p = fb_('get') || {};
    var l = senaraiUnit_(p);
    if (l.indexOf(L) < 0) throw new Error('Unit ' + L + ' tiada lagi. Muat semula halaman.');
    var gabung = L !== B && l.indexOf(B) >= 0;
    if (L !== B) {
      l = l.filter(function (x) { return x !== L; });
      l.push(B);
      simpanUnit_(l);
    }
    var kemas = {}, n = 0, masa = new Date().toISOString();
    Object.keys(p).forEach(function (k) {
      var u = p[k] && p[k].unit;
      if (normUnit_(u) === L && u !== B) {
        kemas[k + '/unit'] = B;
        kemas[k + '/dikemaskini_oleh'] = email;
        kemas[k + '/dikemaskini_pada'] = masa;
        n++;
      }
    });
    if (n) fb_('patch', kemas);
    var m = maklumatUnit_();
    m.mesej = (gabung ? 'Unit ' + L + ' digabungkan ke dalam ' + B : 'Unit ' + L + ' dinamakan semula kepada ' + B) +
      '. ' + n + ' program dikemas kini.';
    return m;
  });
}

function buangUnit(token, nama) {
  wajibLogMasuk_(token);
  var n = normUnit_(nama);
  return kunciUnit_(function () {
    var p = fb_('get') || {};
    var c = kiraUnit_(p)[n] || 0;
    if (c) throw new Error('Unit ' + n + ' masih digunakan oleh ' + c + ' program. Namakan semula atau gabungkan dengan unit lain dahulu.');
    var l = senaraiUnit_(p);
    if (l.indexOf(n) < 0) throw new Error('Unit ' + n + ' tiada lagi. Muat semula halaman.');
    simpanUnit_(l.filter(function (x) { return x !== n; }));
    var m = maklumatUnit_();
    m.mesej = 'Unit ' + n + ' dibuang.';
    return m;
  });
}
