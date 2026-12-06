/**
 * Web app Takwim SPBM: mohon akses -> kelulusan admin -> kod 6 digit -> peranti diingat 30 hari.
 * Fail ini diurus dari GitHub; jangan edit terus dalam editor Apps Script.
 *
 * Deployment: "Laksanakan sebagai: Saya", akses "Sesiapa sahaja (Anyone)".
 * Semua fungsi data menerima token sebagai parameter pertama dan memanggil wajibLogMasuk_(token).
 */

// ===== Tetapan =====
var DOMAIN_DIBENARKAN = ['moe-dl.edu.my'];
var SESI_JAM = 6;
var INGAT_HARI = 30;
var KOD_JAM = 24;         // kod pengesahan sah selama ini selepas diluluskan
var HAD_PERMINTAAN = 5;   // permohonan / hantar semula kod bagi setiap emel
var MAKS_PERANTI = 2;     // peranti aktif bagi setiap pengguna (admin dikecualikan)
var HAD_REKOD = 400;      // had rekod peranti (Script Properties terhad ~500 KB)
var HAD_MINIT = 15;       // dalam tempoh ini
var HAD_CUBAAN = 5;       // cubaan kod salah sebelum kod dibatalkan
var NAMA_SISTEM = 'Takwim SPBM PPD Subis';
// Akses kekal awal: sha256 emel (bukan emel sebenar, kerana repo awam). Dimasukkan sekali ke senarai
// Akses kekal (Script Property KEKAL_EMEL); selepas itu admin boleh tarik balik seperti akaun lain.
var KEKAL_ASAS = ['31e287291bf2a6079375909e147659d4a5adc94937cd90dedf8e6359f670aac9'];

function doGet() {
  return HtmlService.createHtmlOutputFromFile('TakwimSPBM_index')
    .setTitle('Takwim SPBM 2026 - PPD Subis')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
}

// ===== Akses: mohon -> kelulusan admin -> kod 6 digit -> peranti diingat 30 hari =====
// Rekod disimpan dalam Script Properties dengan kunci 'ak_' + sha256(emel|rahsia peranti).
// Rahsia peranti dijana oleh pelayar dan tidak pernah disimpan di pelayan.
// Admin: pemilik skrip (akaun yang menjalankan web app) + Script Property ADMIN_EMEL (dipisah koma).
function emelSah_(email) {
  email = String(email || '').toLowerCase().trim();
  var m = /^[^\s@]+@([^\s@]+)$/.exec(email);
  if (!m || DOMAIN_DIBENARKAN.indexOf(m[1]) < 0) return '';
  return email;
}

function ralatDomain_() {
  return new Error('AKSES DITOLAK: hanya emel @' + DOMAIN_DIBENARKAN.join(' atau @') + ' dibenarkan.');
}

function senaraiAdmin_() {
  var l = String(PropertiesService.getScriptProperties().getProperty('ADMIN_EMEL') || '')
    .split(/[,;\s]+/).map(emelSah_).filter(String);
  var pemilik = '';
  try { pemilik = emelSah_(Session.getEffectiveUser().getEmail()); } catch (e) {}
  if (pemilik && l.indexOf(pemilik) < 0) l.push(pemilik);
  return l;
}

function adalahAdmin_(em) {
  return !!em && senaraiAdmin_().indexOf(em) >= 0;
}

function hash_(s) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, s, Utilities.Charset.UTF_8)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}

function kunciAkses_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function bacaAkses_(h) {
  var raw = PropertiesService.getScriptProperties().getProperty('ak_' + h);
  try { return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
}

function simpanAkses_(h, rec) {
  PropertiesService.getScriptProperties().setProperty('ak_' + h, JSON.stringify(rec));
}

function semuaAkses_() {
  var all = PropertiesService.getScriptProperties().getProperties(), out = {};
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('ak_') !== 0) return;
    try { out[k.slice(3)] = JSON.parse(all[k]); } catch (e) {}
  });
  return out;
}

// ===== Akses kekal: log masuk dengan emel sahaja, tanpa kod, tanpa had 30 hari / had peranti =====
function senaraiKekal_() {
  var raw = PropertiesService.getScriptProperties().getProperty('KEKAL_EMEL');
  try { var m = raw ? JSON.parse(raw) : {}; return m && typeof m === 'object' ? m : {}; } catch (e) { return {}; }
}

function simpanKekal_(m) {
  PropertiesService.getScriptProperties().setProperty('KEKAL_EMEL', JSON.stringify(m));
}

function adalahKekal_(em) {
  if (!em) return false;
  var m = senaraiKekal_();
  if (m[em]) return true;
  var h = hash_(em);
  if (KEKAL_ASAS.indexOf(h) < 0) return false;
  // Semai sekali sahaja: jika admin sudah tarik balik, jangan tambah semula.
  var props = PropertiesService.getScriptProperties(), disemai = [];
  try { disemai = JSON.parse(props.getProperty('KEKAL_DISEMAI') || '[]'); } catch (e) {}
  if (disemai.indexOf(h) >= 0) return false;
  return kunciAkses_(function () {
    var m2 = senaraiKekal_();
    m2[em] = { t: Date.now(), oleh: 'tetapan awal' };
    simpanKekal_(m2);
    disemai.push(h);
    props.setProperty('KEKAL_DISEMAI', JSON.stringify(disemai));
    return true;
  });
}

function aktif_(rec) {
  return !!(rec && rec.s === 'lulus' && rec.v && rec.exp > Date.now());
}

/** Bilangan peranti yang menggunakan slot pengguna: aktif, atau diluluskan dan kod masih sah. */
function kiraPeranti_(all, em, kecuali) {
  var now = Date.now(), n = 0;
  Object.keys(all).forEach(function (h) {
    var r = all[h];
    if (h === kecuali || !r || r.e !== em) return;
    if (aktif_(r) || (r.s === 'lulus' && !r.v && r.kx > now)) n++;
  });
  return n;
}

function ralatHad_(em) {
  return 'Emel ' + em + ' sudah digunakan pada ' + MAKS_PERANTI + ' peranti (had maksimum). ' +
    'Batalkan salah satu peranti di Pengurusan Akaun dahulu.';
}

function hadPermintaan_(em) {
  var cache = CacheService.getScriptCache(), now = Date.now();
  var rlKey = 'rl_' + em;
  var rl = JSON.parse(cache.get(rlKey) || 'null') || { n: 0, t0: now };
  if (rl.n >= HAD_PERMINTAAN) {
    var tunggu = Math.max(1, Math.ceil((rl.t0 + HAD_MINIT * 60000 - now) / 60000));
    throw new Error('Terlalu banyak permintaan. Cuba lagi dalam ' + tunggu + ' minit.');
  }
  rl.n++;
  cache.put(rlKey, JSON.stringify(rl), Math.max(1, Math.round((rl.t0 + HAD_MINIT * 60000 - now) / 1000)));
}

/**
 * Jana kod 6 digit, simpan dalam rekod dan emel kepada pengguna.
 * Kod juga dipaparkan kepada admin di Pengurusan Akaun (boleh dihantar melalui WhatsApp jika emel tidak sampai).
 * Pulangkan true jika emel dihantar.
 */
function hantarKod_(rec) {
  var kod = String(parseInt(Utilities.getUuid().replace(/-/g, '').slice(0, 12), 16) % 1000000);
  while (kod.length < 6) kod = '0' + kod;
  rec.k = kod; rec.kx = Date.now() + KOD_JAM * 3600000; rec.kc = 0;
  try {
    MailApp.sendEmail({
      to: rec.e,
      subject: 'Kod pengesahan ' + NAMA_SISTEM + ': ' + kod,
      body: 'Permohonan akses anda ke ' + NAMA_SISTEM + ' telah diluluskan.\n\nKod pengesahan anda ialah ' + kod +
        '.\n\nMasukkan kod ini SEKALI pada peranti yang anda gunakan semasa memohon. Kod sah selama ' + KOD_JAM +
        ' jam. Selepas itu peranti tersebut diingat selama ' + INGAT_HARI + ' hari dan anda hanya perlu log masuk dengan emel.' +
        '\n\nJangan kongsi kod ini dengan sesiapa. Jika anda tidak memohon akses, abaikan emel ini.',
      name: NAMA_SISTEM
    });
  } catch (e) { console.error('Emel kod kepada ' + rec.e + ' gagal: ' + e); return false; }
  return true;
}

function maklumAdmin_(rec) {
  var url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) {}
  var admin = senaraiAdmin_();
  if (!admin.length) return;
  try {
    MailApp.sendEmail({
      to: admin.join(','),
      subject: 'Permohonan akses baharu: ' + rec.e,
      body: rec.e + ' memohon akses ke ' + NAMA_SISTEM + '.\n\nPeranti: ' + (rec.ua || 'tidak diketahui') +
        '\nMasa: ' + Utilities.formatDate(new Date(rec.t), 'Asia/Kuching', 'd/M/yyyy h:mm a') +
        '\n\nLulus atau tolak di halaman Pengurusan Akaun' + (url ? ': ' + url : '.'),
      name: NAMA_SISTEM
    });
  } catch (e) { console.error('Emel kepada admin gagal: ' + e); }
}

function buatSesi_(em, h) {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  CacheService.getScriptCache().put('tok_' + token, JSON.stringify({ e: em, h: h }), SESI_JAM * 3600);
  return { status: 'masuk', token: token, email: em, admin: adalahAdmin_(em), kekal: h === 'kekal' };
}

function semakPeranti_(peranti) {
  peranti = String(peranti || '');
  if (!/^[a-f0-9]{64}$/.test(peranti)) throw new Error('Pengenalan peranti tidak sah. Muat semula halaman.');
  return peranti;
}

/**
 * Log masuk dengan emel pada peranti ini.
 * mohon=true: hantar permohonan baharu jika peranti ini belum diluluskan / sudah tamat.
 * semula=true: hantar semula kod (selepas diluluskan, sebelum disahkan).
 * Status: masuk | menunggu | kod | ditolak | tiada
 */
function logMasuk(email, peranti, mohon, ua, semula) {
  var em = emelSah_(email);
  if (!em) throw ralatDomain_();
  semakPeranti_(peranti);
  if (adalahKekal_(em)) return buatSesi_(em, 'kekal');  // akses kekal: tiada kod / kelulusan
  var h = hash_(em + '|' + peranti);
  return kunciAkses_(function () {
    var rec = bacaAkses_(h), now = Date.now(), tamat = false;
    if (aktif_(rec)) return buatSesi_(em, h);
    if (rec && rec.s === 'lulus' && rec.v) {           // 30 hari sudah tamat
      PropertiesService.getScriptProperties().deleteProperty('ak_' + h);
      rec = null; tamat = true;
    }
    if (rec && rec.s === 'menunggu') return { status: 'menunggu', email: em, t: rec.t };
    if (rec && rec.s === 'ditolak') return { status: 'ditolak', email: em };
    if (rec && rec.s === 'lulus') {                     // diluluskan, kod belum dimasukkan
      var dihantar = false;
      if (semula === true || !(rec.kx > now)) {
        if (semula !== true) return { status: 'kod', email: em, luput: true };
        hadPermintaan_(em);
        hantarKod_(rec); simpanAkses_(h, rec); dihantar = true;
      }
      return { status: 'kod', email: em, kx: rec.kx, dihantar: dihantar };
    }
    if (mohon !== true) return { status: 'tiada', email: em, tamat: tamat };

    buangAksesTamat_();
    var semua = semuaAkses_();
    if (!adalahAdmin_(em) && kiraPeranti_(semua, em) >= MAKS_PERANTI) {
      return { status: 'had', email: em, maks: MAKS_PERANTI };
    }
    hadPermintaan_(em);
    if (Object.keys(semua).length >= HAD_REKOD) {
      throw new Error('Terlalu banyak permohonan tertunggak. Sila hubungi admin.');
    }
    rec = { id: Utilities.getUuid().replace(/-/g, '').slice(0, 16), e: em, s: 'menunggu', t: now,
      ua: String(ua || '').slice(0, 80) };
    if (adalahAdmin_(em)) {                              // admin tidak perlu menunggu kelulusan
      rec.s = 'lulus'; rec.lt = now; rec.oleh = 'automatik (admin)';
      if (!hantarKod_(rec)) throw new Error('Emel kod tidak dapat dihantar. Cuba lagi sebentar.');
      simpanAkses_(h, rec);
      return { status: 'kod', email: em, kx: rec.kx, dihantar: true };
    }
    simpanAkses_(h, rec);
    maklumAdmin_(rec);
    return { status: 'menunggu', email: em, t: now, baharu: true, tamat: tamat };
  });
}

/** Masukkan kod 6 digit (sekali) selepas permohonan diluluskan. */
function sahkanKod(email, peranti, kod) {
  var em = emelSah_(email);
  if (!em) throw ralatDomain_();
  semakPeranti_(peranti);
  if (adalahKekal_(em)) return buatSesi_(em, 'kekal');
  var h = hash_(em + '|' + peranti);
  return kunciAkses_(function () {
    var rec = bacaAkses_(h), now = Date.now();
    if (aktif_(rec)) return buatSesi_(em, h);
    if (!rec || rec.s !== 'lulus' || rec.v) throw new Error('Tiada permohonan yang diluluskan untuk emel ini pada peranti ini.');
    if (!rec.k || !(rec.kx > now)) throw new Error('Kod sudah tamat tempoh atau dibatalkan. Tekan "Hantar semula kod".');
    if (String(kod || '').replace(/\D/g, '') !== rec.k) {
      rec.kc = (rec.kc || 0) + 1;
      if (rec.kc >= HAD_CUBAAN) {
        rec.k = ''; rec.kx = 0; simpanAkses_(h, rec);
        throw new Error('Kod salah ' + HAD_CUBAAN + ' kali. Kod dibatalkan. Tekan "Hantar semula kod".');
      }
      simpanAkses_(h, rec);
      throw new Error('Kod salah. Baki cubaan: ' + (HAD_CUBAAN - rec.kc) + '.');
    }
    delete rec.k; delete rec.kx; delete rec.kc;
    rec.v = true; rec.vt = now; rec.exp = now + INGAT_HARI * 86400000;
    simpanAkses_(h, rec);
    return buatSesi_(em, h);
  });
}

/** Buang rekod tamat: peranti lepas 30 hari, permohonan/penolakan lama, dan token sistem lama (dev_) yang tamat. */
function buangAksesTamat_() {
  var props = PropertiesService.getScriptProperties(), all = props.getProperties(), now = Date.now();
  var lama = now - INGAT_HARI * 86400000;
  Object.keys(all).forEach(function (k) {
    if (k.indexOf('ak_') !== 0 && k.indexOf('dev_') !== 0) return;
    var v = null;
    try { v = JSON.parse(all[k]); } catch (e) {}
    var buang = k.indexOf('dev_') === 0 ? !(v && v.exp > now) :
      !v || (v.v ? !(v.exp > now) : (v.lt || v.dt || v.t || 0) < lama);
    if (buang) props.deleteProperty(k);
  });
}

function wajibLogMasuk_(token) {
  token = String(token || '');
  if (/^[a-f0-9]{64}$/.test(token)) {
    var cache = CacheService.getScriptCache();
    var s = null;
    try { s = JSON.parse(cache.get('tok_' + token) || 'null'); } catch (e) {}
    if (s && s.h && emelSah_(s.e)) {
      if (s.h === 'kekal' ? adalahKekal_(s.e) : aktif_(bacaAkses_(s.h))) return s.e;   // admin mungkin telah membatalkan / tarik balik
      cache.remove('tok_' + token);
    }
  }
  throw new Error('SESI_TAMAT: sila log masuk semula.');
}

function wajibAdmin_(token) {
  var em = wajibLogMasuk_(token);
  if (!adalahAdmin_(em)) throw new Error('Halaman ini untuk admin sahaja.');
  return em;
}

function semakToken(token) {
  var em = wajibLogMasuk_(token);
  return { email: em, admin: adalahAdmin_(em), kekal: adalahKekal_(em) };
}

/** Tamatkan sesi. Peranti kekal diingat: log masuk semula dengan emel sahaja. */
function logKeluar(token) {
  token = String(token || '');
  if (token) CacheService.getScriptCache().remove('tok_' + token);
  return { keluar: true };
}

// ===== Pengurusan Akaun (admin sahaja) =====
function senaraiAkaun_() {
  var all = semuaAkses_(), now = Date.now(), kira = {}, kekal = senaraiKekal_();
  return Object.keys(all).map(function (h) {
    var r = all[h];
    if (!(r.e in kira)) kira[r.e] = kiraPeranti_(all, r.e);
    return { id: r.id, n: kira[r.e], maks: adalahAdmin_(r.e) || kekal[r.e] ? 0 : MAKS_PERANTI, kk: !!kekal[r.e], e: r.e, s: r.s, t: r.t, ua: r.ua || '', lt: r.lt || 0, dt: r.dt || 0, oleh: r.oleh || '',
      v: !!r.v, exp: r.exp || 0, tamat: !!(r.v && !(r.exp > now)), kodLuput: !!(r.s === 'lulus' && !r.v && !(r.kx > now)),
      // Kod dipaparkan kepada admin sahaja (senaraiAkaun dilindungi wajibAdmin_).
      kod: r.s === 'lulus' && !r.v && r.kx > now ? r.k || '' : '', kx: r.kx || 0 };
  }).sort(function (a, b) { return b.t - a.t; });
}

function cariAkaun_(id) {
  id = String(id || '');
  var all = semuaAkses_();
  for (var h in all) if (all[h].id === id) return { h: h, rec: all[h] };
  throw new Error('Rekod ini sudah tiada. Muat semula senarai.');
}

/** Jawapan standard Pengurusan Akaun: senarai peranti + senarai akses kekal. */
function balasAkaun_(mesej) {
  var m = senaraiKekal_(), admin = senaraiAdmin_();
  var kekal = Object.keys(m).map(function (e) {
    return { e: e, t: m[e].t || 0, oleh: m[e].oleh || '', admin: admin.indexOf(e) >= 0 };
  }).sort(function (a, b) { return a.e < b.e ? -1 : 1; });
  return { akaun: senaraiAkaun_(), kekal: kekal, mesej: mesej || '' };
}

function senaraiAkaun(token) {
  adalahKekal_(wajibAdmin_(token));   // semai akses kekal awal jika admin itu sendiri
  return balasAkaun_();
}

/** Tambah akaun baharu sebagai Akses kekal, atau tukar akaun sedia ada kepada Akses kekal. */
function tambahKekal(token, email) {
  var admin = wajibAdmin_(token);
  var em = emelSah_(email);
  if (!em) throw new Error('Emel tidak sah. Hanya emel @' + DOMAIN_DIBENARKAN.join(' atau @') + ' dibenarkan.');
  return kunciAkses_(function () {
    var m = senaraiKekal_();
    if (m[em]) throw new Error(em + ' sudah mempunyai Akses kekal.');
    if (Object.keys(m).length >= 200) throw new Error('Senarai Akses kekal sudah penuh (200).');
    m[em] = { t: Date.now(), oleh: admin };
    simpanKekal_(m);
    // Permohonan yang belum selesai untuk emel ini tidak diperlukan lagi.
    var props = PropertiesService.getScriptProperties(), all = semuaAkses_();
    Object.keys(all).forEach(function (h) {
      var r = all[h];
      if (r && r.e === em && !r.v) props.deleteProperty('ak_' + h);
    });
    return balasAkaun_(em + ' kini mempunyai Akses kekal. Log masuk dengan emel sahaja pada mana-mana peranti.');
  });
}

/** Tarik balik Akses kekal. Sesi kekal yang sedang dibuka tamat serta-merta. */
function tarikKekal(token, email) {
  wajibAdmin_(token);
  var em = String(email || '').toLowerCase().trim();
  return kunciAkses_(function () {
    var m = senaraiKekal_();
    if (!m[em]) throw new Error(em + ' tiada dalam senarai Akses kekal. Muat semula senarai.');
    delete m[em];
    simpanKekal_(m);
    return balasAkaun_('Akses kekal ' + em + ' ditarik balik. Pengguna ini perlu memohon akses biasa (dengan kod) untuk log masuk semula.');
  });
}

function lulusAkaun(token, id) {
  var admin = wajibAdmin_(token);
  return kunciAkses_(function () {
    var f = cariAkaun_(id), rec = f.rec;
    if (rec.v) throw new Error(rec.e + ' sudah aktif pada peranti ini.');
    if (!adalahAdmin_(rec.e) && kiraPeranti_(semuaAkses_(), rec.e, f.h) >= MAKS_PERANTI) throw new Error(ralatHad_(rec.e));
    rec.s = 'lulus'; rec.lt = Date.now(); rec.oleh = admin; delete rec.dt;
    var ok = hantarKod_(rec);
    simpanAkses_(f.h, rec);
    return balasAkaun_(ok
      ? 'Diluluskan. Kod ' + rec.k + ' dihantar ke ' + rec.e + '. Kod juga dipaparkan di sini.'
      : 'Diluluskan, tetapi emel gagal. Hantar kod ' + rec.k + ' kepada pengguna melalui WhatsApp.');
  });
}

function tolakAkaun(token, id) {
  var admin = wajibAdmin_(token);
  return kunciAkses_(function () {
    var f = cariAkaun_(id), rec = f.rec;
    if (rec.v) throw new Error('Peranti ini sudah aktif. Gunakan "Batalkan akses".');
    rec.s = 'ditolak'; rec.dt = Date.now(); rec.oleh = admin;
    delete rec.k; delete rec.kx; delete rec.kc;
    simpanAkses_(f.h, rec);
    try {
      MailApp.sendEmail({ to: rec.e, subject: 'Permohonan akses ' + NAMA_SISTEM + ' ditolak',
        body: 'Permohonan akses anda ke ' + NAMA_SISTEM + ' tidak diluluskan. Sila hubungi admin PPD Subis jika ini satu kesilapan.',
        name: NAMA_SISTEM });
    } catch (e) { console.error('Emel penolakan gagal: ' + e); }
    return balasAkaun_('Permohonan ' + rec.e + ' ditolak.');
  });
}

/** Padam rekod: batalkan akses peranti aktif, atau benarkan pengguna yang ditolak memohon semula. */
function padamAkaun(token, id) {
  wajibAdmin_(token);
  return kunciAkses_(function () {
    var f = cariAkaun_(id);
    PropertiesService.getScriptProperties().deleteProperty('ak_' + f.h);
    return balasAkaun_('Rekod ' + f.rec.e + ' dipadam.');
  });
}

/** Jalankan dari editor untuk membatalkan akses SEMUA peranti (semua pengguna perlu mohon semula). */
function logKeluarSemuaPeranti() {
  var props = PropertiesService.getScriptProperties();
  var n = 0;
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf('ak_') === 0 || k.indexOf('dev_') === 0) { props.deleteProperty(k); n++; }
  });
  Logger.log(n + ' rekod peranti dipadam. Sesi semasa (maksimum ' + SESI_JAM + ' jam) tamat apabila disemak.');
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

function sahkanRekod_(rec, units) {
  rec = rec || {};
  var t = function (s, max) { return String(s == null ? '' : s).trim().slice(0, max); };
  var d = {
    program: t(rec.program, 300), tarikh_mula: t(rec.tarikh_mula, 10), tarikh_tamat: t(rec.tarikh_tamat, 10),
    unit: t(rec.unit, 100), pic: t(rec.pic, 600), tempat: t(rec.tempat, 300)
  };
  var tarikh = /^\d{4}-\d{2}-\d{2}$/;
  if (!d.program || !d.unit || !d.tempat || !d.pic) throw new Error('Sila lengkapkan semua medan.');
  d.unit = normUnit_(d.unit);
  if ((units || senaraiUnit_()).indexOf(d.unit) < 0) throw new Error('Unit "' + d.unit + '" tiada dalam senarai. Tambah unit itu dahulu melalui Urus unit.');
  if (!tarikh.test(d.tarikh_mula) || !tarikh.test(d.tarikh_tamat)) throw new Error('Format tarikh tidak sah.');
  if (d.tarikh_tamat < d.tarikh_mula) throw new Error('Tarikh tamat tidak boleh lebih awal daripada tarikh mula.');
  return d;
}

function rahsiaFirebase_() {
  var p = PropertiesService.getScriptProperties();
  return p.getProperty('FIREBASE_SECRET') || p.getProperty('FIREBASE_SECRET.') || '';
}

/** Baca/tulis Firebase (FIREBASE_DATABASE_URL dan FIREBASE_PATH dari TakwimSPBM_Code.gs). */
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

// ===== Import program dari Excel/CSV (log setiap import di Firebase: takwim_import) =====
var IMPORT_PATH = 'takwim_import';
var IMPORT_MAKS = 500;
var AKSARA_KUNCI = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
var KUNCI_SAH = /^[A-Za-z0-9_-]{1,64}$/;

/** Kunci gaya Firebase push (20 aksara, tertib ikut masa kemudian ikut nombor baris). */
function kunciBaru_(t, i) {
  var s = '', k, r = Utilities.getUuid().replace(/-/g, '');
  for (k = 0; k < 8; k++) { s = AKSARA_KUNCI.charAt(t % 64) + s; t = Math.floor(t / 64); }
  for (k = 2; k >= 0; k--) s += AKSARA_KUNCI.charAt(Math.floor(i / Math.pow(64, k)) % 64);
  for (k = 0; k < 9; k++) s += AKSARA_KUNCI.charAt(parseInt(r.substr(k * 2, 2), 16) % 64);
  return s;
}

/**
 * Simpan banyak program sekali gus. rows: [{program, unit, tempat, tarikh_mula, tarikh_tamat, pic, baris, kemaskini?}]
 * kemaskini = kunci program sedia ada yang mahu dikemas kini (pendua). Semua atau tiada: jika satu baris
 * tidak sah, tiada apa-apa disimpan.
 */
function importProgram(token, rows, fail) {
  var email = wajibLogMasuk_(token);
  if (!Array.isArray(rows) || !rows.length) throw new Error('Tiada baris untuk diimport.');
  if (rows.length > IMPORT_MAKS) throw new Error('Maksimum ' + IMPORT_MAKS + ' baris bagi setiap import.');
  return kunciUnit_(function () {
    var p = fb_('get') || {};
    var units = senaraiUnit_(p);
    var t = Date.now(), masa = new Date(t).toISOString(), id = kunciBaru_(t, 0);
    var up = {}, baru = [], lama = {}, ralat = [];
    rows.forEach(function (r, i) {
      var label = 'Baris ' + ((r && r.baris) || i + 1) + ': ', d;
      try { d = sahkanRekod_(r, units); } catch (e) { ralat.push(label + e.message); return; }
      var k = String((r && r.kemaskini) || '');
      if (k) {
        if (!KUNCI_SAH.test(k) || !p[k]) { ralat.push(label + 'program asal untuk dikemas kini sudah tiada.'); return; }
        if (lama[k]) { ralat.push(label + 'program yang sama dikemas kini dua kali.'); return; }
        lama[k] = p[k];
        Object.keys(d).forEach(function (f) { up[FIREBASE_PATH + '/' + k + '/' + f] = d[f]; });
        up[FIREBASE_PATH + '/' + k + '/dikemaskini_oleh'] = email;
        up[FIREBASE_PATH + '/' + k + '/dikemaskini_pada'] = masa;
      } else {
        var key = kunciBaru_(t, i + 1);
        d.direkod_oleh = email; d.direkod_pada = masa;
        d.import_id = id; d.import_oleh = email; d.import_pada = masa;
        up[FIREBASE_PATH + '/' + key] = d;
        baru.push(key);
      }
    });
    if (ralat.length) {
      throw new Error('Tiada program disimpan. ' + ralat.slice(0, 5).join(' ') +
        (ralat.length > 5 ? ' (dan ' + (ralat.length - 5) + ' ralat lagi)' : ''));
    }
    up[IMPORT_PATH + '/' + id] = {
      oleh: email, pada: masa, fail: String(fail || '').slice(0, 200),
      n_baru: baru.length, n_kemas: Object.keys(lama).length,
      baru: baru.length ? baru : null, lama: Object.keys(lama).length ? lama : null
    };
    fbLaluan_('', 'patch', up); // satu tulisan atomik: program + log import
    return { id: id, baru: baru.length, kemas: Object.keys(lama).length };
  });
}

/** Senarai import terkini (20), dengan bilangan program import yang masih ada. */
function senaraiImport(token) {
  wajibLogMasuk_(token);
  var L = fbLaluan_(IMPORT_PATH, 'get') || {}, p = fb_('get') || {};
  return Object.keys(L).sort().reverse().slice(0, 20).map(function (id) {
    var x = L[id] || {};
    return {
      id: id, oleh: x.oleh || '', pada: x.pada || '', fail: x.fail || '',
      n_baru: x.n_baru || 0, n_kemas: x.n_kemas || 0,
      ada: (x.baru || []).filter(function (k) { return !!p[k]; }).length,
      dibatal_oleh: x.dibatal_oleh || '', dibatal_pada: x.dibatal_pada || ''
    };
  });
}

/** Batal satu import: padam program baharu daripadanya dan pulihkan program yang dikemas kini. */
function batalImport(token, id) {
  var email = wajibLogMasuk_(token);
  id = String(id || '');
  if (!KUNCI_SAH.test(id)) throw new Error('Rujukan import tidak sah.');
  return kunciUnit_(function () {
    var log = fbLaluan_(IMPORT_PATH + '/' + id, 'get');
    if (!log) throw new Error('Import ini tiada lagi. Muat semula halaman.');
    if (log.dibatal_pada) throw new Error('Import ini sudah dibatalkan oleh ' + log.dibatal_oleh + '.');
    var p = fb_('get') || {}, up = {}, padam = [], pulih = 0, masa = new Date().toISOString();
    (log.baru || []).forEach(function (k) {
      if (p[k]) { up[FIREBASE_PATH + '/' + k] = null; padam.push(k); }
    });
    Object.keys(log.lama || {}).forEach(function (k) {
      if (!p[k]) return;
      var o = JSON.parse(JSON.stringify(log.lama[k]));
      o.dikemaskini_oleh = email; o.dikemaskini_pada = masa;
      up[FIREBASE_PATH + '/' + k] = o;
      pulih++;
    });
    up[IMPORT_PATH + '/' + id + '/dibatal_oleh'] = email;
    up[IMPORT_PATH + '/' + id + '/dibatal_pada'] = masa;
    fbLaluan_('', 'patch', up);
    var sheet = buangBarisSheet_(padam);
    return { padam: padam.length, pulih: pulih, sheet: sheet };
  });
}

/** Buang baris Sheet "Responses" yang memegang kunci Firebase yang dipadam (lajur J). */
function buangBarisSheet_(keys) {
  if (!keys.length) return 0;
  try {
    var sh = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    var last = sh.getLastRow();
    if (last < BARIS_MULA_DATA) return 0;
    var v = sh.getRange(BARIS_MULA_DATA, COL.FIREBASE_KEY, last - BARIS_MULA_DATA + 1, 1).getValues();
    var set = {}, n = 0, i = v.length - 1;
    keys.forEach(function (k) { set[k] = 1; });
    while (i >= 0) {
      if (!set[v[i][0]]) { i--; continue; }
      var j = i;
      while (j - 1 >= 0 && set[v[j - 1][0]]) j--;
      sh.deleteRows(BARIS_MULA_DATA + j, i - j + 1);
      n += i - j + 1;
      i = j - 1;
    }
    return n;
  } catch (e) {
    console.warn('Baris Sheet tidak dapat dibuang: ' + e.message);
    return -1;
  }
}
