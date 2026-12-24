// Usulan, keputusan, dan laporan. Keputusan bisa dari aplikasi atau dari bot Telegram (opsional).
// Token disimpan di data/rahasia.json pada PC ini dan tidak pernah dikirim ke layar aplikasi.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Biaya = require('./public/biaya.js'), Excel = require('./public/excel.js');
const { rp } = Biaya;
const BASE = process.env.TELEGRAM_API || 'https://api.telegram.org';
const PER_HALAMAN = 8, UMUR_KODE = 10 * 60e3, MAKS_SALAH = 5, MACET = Number(process.env.MACET) || 5 * 60e3, JEDA_HASIL = Number(process.env.JEDA_HASIL) || 2 * 60e3;

const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const potong = (s, n) => { const a = [...s]; return a.length > n ? a.slice(0, n - 1).join('') + '…' : s; };
const waktu = t => new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const tidur = ms => new Promise(r => setTimeout(r, ms));
const salah = (pesan, kode = 400) => Object.assign(new Error(pesan), { kode });

module.exports = function buatTelegram(folder, ambilData) {
  const F = { rahasia: path.join(folder, 'rahasia.json'), usulan: path.join(folder, 'usulan.json'), laporan: path.join(folder, 'laporan.json'), asli: path.join(folder, 'usulan'), hasil: path.join(folder, '..', 'hasil') };
  if (process.env.DATA_FILE) F.hasil = path.join(folder, 'hasil');
  const muat = (f, kosong) => fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : kosong;
  const tulis = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f + '.baru', JSON.stringify(o, null, 1)); fs.renameSync(f + '.baru', f); };

  let r = muat(F.rahasia, {}), daftar = muat(F.usulan, []), laporan = muat(F.laporan, []);
  let sambungan = 0, masalah = '', kode = null;
  const simpanR = () => tulis(F.rahasia, r), simpanU = () => tulis(F.usulan, daftar);

  async function api(metode, isi = {}, batas = 15000, token = r.token) {
    let j;
    try {
      const res = await fetch(BASE + '/bot' + token + '/' + metode, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi), signal: AbortSignal.timeout(batas) });
      j = await res.json();
    } catch { throw salah('Telegram tidak bisa dihubungi. Periksa internet PC ini.', 502); } // pesan asli bisa memuat token
    if (!j.ok) throw Object.assign(salah('Telegram menolak: ' + j.description, 502), { tg: j.error_code, jeda: j.parameters && j.parameters.retry_after });
    return j.result;
  }
  const siap = () => !!(r.token && r.userId);
  const kirim = async (teks, tombol) => !siap() ? {} : api('sendMessage', { chat_id: r.chatId, text: teks, parse_mode: 'HTML', link_preview_options: { is_disabled: true }, ...(tombol ? { reply_markup: { inline_keyboard: tombol } } : {}) });
  async function ubah(u, teks, tombol, pesanId = u.pesanId) {
    if (!siap() || !pesanId) return;
    try { await api('editMessageText', { chat_id: r.chatId, message_id: pesanId, text: teks, parse_mode: 'HTML', reply_markup: { inline_keyboard: tombol || [] } }); }
    catch (e) { if (!/not modified/.test(e.message)) throw e; }
  }

  /* ---------- isi pesan ---------- */
  const nama = x => esc(potong(x.nama, 42)) + (x.variasi ? ' (' + esc(potong(x.variasi, 28)) + ')' : '');
  const dipilih = u => u.barang.filter(x => x.pilih);
  // Urutan di layar pilih: cocok, perlu dicek, lalu yang tidak cocok tetapi boleh dipaksakan.
  const bisa = u => ['cocok', 'cek', 'lewati'].flatMap(s => u.barang.map((x, i) => ({ x, i })).filter(o => o.x.boleh && o.x.status === s));
  const tulisSetuju = u => { const l = dipilih(u), n = l.filter(x => x.status === 'lewati').length; return 'Setujui ' + l.length + ' variasi' + (n ? ' (' + n + ' tidak cocok)' : ''); };
  const berat = x => 'lewat affiliate ' + (x.voucher ? 'dan voucher ' : '');
  function ringkas(u, akhir) {
    const grup = (judul, l, isi) => l.length ? '\n\n<b>' + judul + ' (' + l.length + ')</b>\n' + l.slice(0, 6).map(isi).join('\n') + (l.length > 6 ? '\ndan ' + (l.length - 6) + ' lainnya, lihat di aplikasi' : '') : '';
    const uang = x => x.untung == null ? 'untung belum bisa dihitung' : 'untung ' + rp(x.untung) + ', ' + berat(x) + rp(x.berat);
    const s = t => u.barang.filter(x => x.status === t);
    return '<b>' + (akhir ? '' : 'Usulan campaign: ') + esc(potong(u.campaign, 80)) + '</b>\nToko ' + esc(u.toko) + (u.sesi ? '\nSesi Shopee: ' + esc(u.sesi.nama) : '') + '\n' + (akhir || 'Dijawab paling lambat ' + waktu(u.batas))
      + grup('Cocok', s('cocok'), x => '• ' + nama(x) + '\n   ' + rp(x.harga) + ', ' + uang(x))
      + grup('Perlu dicek', s('cek'), x => '• ' + nama(x) + '\n   ' + rp(x.harga) + ', ' + uang(x) + '\n   ' + esc(potong(x.alasan, 80)))
      + grup('Tidak cocok', s('lewati'), x => '• ' + nama(x) + '\n   ' + esc(potong(x.alasan, 80))) + (!akhir && s('lewati').some(x => x.boleh) ? '\nTetap mau ikut? Centang lewat Pilih satu-satu.' : '');
  }
  const cb = (u, a, n) => 'u:' + u.id + ':' + a + (n != null ? ':' + n : '');
  function tombolUtama(u) {
    const n = dipilih(u).length, b = [];
    if (n) b.push([{ text: tulisSetuju(u), callback_data: cb(u, 'ya') }]);
    b.push([...(u.barang.some(x => x.boleh) ? [{ text: 'Pilih satu-satu', callback_data: cb(u, 'hal', 0) }] : []), { text: 'Tolak', callback_data: cb(u, 'tidak') }]);
    return b;
  }
  function layarPilih(u, hal) {
    const l = bisa(u), maks = Math.max(0, Math.ceil(l.length / PER_HALAMAN) - 1);
    hal = Math.min(Math.max(0, hal), maks);
    const isi = l.slice(hal * PER_HALAMAN, (hal + 1) * PER_HALAMAN);
    const teks = '<b>Pilih yang mau diikutkan</b>\n' + esc(potong(u.campaign, 80)) + ', toko ' + esc(u.toko) + (maks ? '\nHalaman ' + (hal + 1) + ' dari ' + (maks + 1) : '') + '\n\n'
      + isi.map((o, k) => (hal * PER_HALAMAN + k + 1) + '. ' + (o.x.status === 'lewati' ? '⚠️ ' : '') + nama(o.x) + ': ' + rp(o.x.harga) + ', untung ' + rp(o.x.untung) + ', ' + berat(o.x) + rp(o.x.berat) + (o.x.alasan ? '. ' + esc(potong(o.x.alasan, 90)) : '')).join('\n');
    const b = isi.map((o, k) => [{ text: (o.x.pilih ? '✅ ' : '⬜ ') + (hal * PER_HALAMAN + k + 1) + '. ' + potong(o.x.variasi || o.x.nama, 30), callback_data: cb(u, 'alih', o.i) }]);
    if (maks) b.push([...(hal ? [{ text: 'Sebelumnya', callback_data: cb(u, 'hal', hal - 1) }] : []), ...(hal < maks ? [{ text: 'Berikutnya', callback_data: cb(u, 'hal', hal + 1) }] : [])]);
    const n = dipilih(u).length;
    b.push([{ text: 'Kembali', callback_data: cb(u, 'kembali') }, ...(n ? [{ text: tulisSetuju(u), callback_data: cb(u, 'ya') }] : [])]);
    return [teks, b];
  }

  /* ---------- keputusan ---------- */
  const sibuk = new Set(); let infoToko = () => '', risetToko = () => null, perintah = async () => '';
  function tutup(u, status) { u.status = status; u.selesai = Date.now(); simpanU(); fs.rmSync(path.join(F.asli, u.id + '.xlsx'), { force: true }); }
  async function kabari(fn) { try { await fn(); } catch (e) { masalah = 'Keputusan tersimpan, tetapi pesan Telegram gagal: ' + e.message; } }
  // Laporan selalu tersimpan untuk dibaca di aplikasi. Telegram hanya salinannya.
  function lapor(teks, tombol) {
    const [judul, ...isi] = teks.replace(/<\/?b>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').split('\n');
    laporan = [{ t: Date.now(), judul, teks: isi.join('\n').trim() }, ...laporan].slice(0, 40); tulis(F.laporan, laporan);
    return kabari(() => kirim(teks, tombol));
  }
  // Usulan yang belum sampai ke Telegram, karena baru disambungkan atau internetnya putus, dikirim menyusul.
  let menyusul = false;
  async function susulkan() {
    if (!siap() || menyusul) return; menyusul = true;
    try {
      for (const u of daftar.filter(u => u.status === 'menunggu' && !u.pesanId && !sibuk.has(u.id) && Date.now() < u.batas)) {
        u.pesanId = (await kirim(ringkas(u), tombolUtama(u))).message_id; simpanU();
        if (u.status !== 'menunggu') await ubah(u, ringkas(u, 'Sudah diputuskan di aplikasi'));
      }
      if (/^Usulan tersimpan/.test(masalah)) masalah = '';
    } catch (e) { masalah = 'Usulan tersimpan di aplikasi, tetapi belum sampai ke Telegram: ' + e.message; }
    finally { menyusul = false; }
  }

  async function setujui(u, cara) {
    const sendiri = cara === 'otomatis';
    const l = dipilih(u);
    if (!l.length) throw salah('Belum ada variasi yang dipilih.');
    const buku = await Excel.baca(fs.readFileSync(path.join(F.asli, u.id + '.xlsx')));
    const isi = await Excel.tulis(buku, new Map(l.map(x => [x.baris, { harga: x.harga, stok: x.stok, batas: x.batasBeli }])));
    fs.mkdirSync(F.hasil, { recursive: true });
    const d = new Date(), p = n => String(n).padStart(2, '0');
    u.file = 'Disetujui - ' + u.toko.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) + ' - ' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' - ' + u.id + '.xlsx';
    fs.writeFileSync(path.join(F.hasil, u.file), isi);
    tutup(u, 'disetujui');
    await kabari(() => ubah(u, ringkas(u, '✅ Disetujui ' + (sendiri ? 'otomatis ' : cara ? 'dari aplikasi ' : '') + waktu(u.selesai) + ', ' + l.length + ' variasi')));
    await lapor('<b>Laporan: ' + l.length + ' variasi disetujui' + (sendiri ? ' otomatis' : '') + '</b>\nToko ' + esc(u.toko) + ', ' + esc(potong(u.campaign, 80)) + '\n\n' + l.slice(0, 20).map(x => '• ' + nama(x) + ': ' + rp(x.harga) + ', stok ' + x.stok + ', batas ' + (x.batasBeli || 'tidak ada')).join('\n') + (l.length > 20 ? '\ndan ' + (l.length - 20) + ' lainnya' : '') + (u.sesi ? '\n\n<b>Produk belum terdaftar.</b> File menunggu diunggah lewat ekstensi Chrome ke sesi ' + esc(u.sesi.nama) + ', paling lambat ' + waktu(u.sesi.sampai) + '. Hasilnya akan dilaporkan di sini.' : '\n\nFile untuk Shopee sudah siap di aplikasi, tab Persetujuan. <b>Produk belum terdaftar</b> sampai file itu diunggah ke Shopee.'));
  }
  async function akhiri(u, status, tulisan) { tutup(u, status); await kabari(() => ubah(u, ringkas(u, tulisan))); }

  async function klik(q) {
    let balas = '';
    try {
      if (!r.userId || q.from.id !== r.userId) { balas = 'Akun ini tidak terdaftar.'; return; }
      const [, id, aksi, n] = /^u:([0-9a-f]+):(\w+)(?::(\d+))?$/.exec(q.data || '') || [];
      const u = daftar.find(x => x.id === id);
      if (!u) { balas = 'Usulan tidak ditemukan.'; return; }
      if (/^b[a-z]$/.test(aksi)) { balas = await klikBatal(u, aksi, +n || 0, q.message && q.message.message_id); return; }
      if (u.status !== 'menunggu' || sibuk.has(id)) { balas = 'Usulan ini sudah ' + (u.status === 'menunggu' ? 'diproses' : u.status) + '.'; return; }
      if (Date.now() > u.batas) { balas = 'Batas waktunya sudah lewat.'; await akhiri(u, 'kedaluwarsa', '⌛ Batas waktu lewat, tidak didaftarkan'); return; }
      sibuk.add(id);
      try {
        if (aksi === 'ya') { await setujui(u); balas = 'Disetujui'; }
        else if (aksi === 'tidak') { await akhiri(u, 'ditolak', '❌ Ditolak ' + waktu(Date.now())); balas = 'Ditolak'; }
        else if (aksi === 'hal') await ubah(u, ...layarPilih(u, +n));
        else if (aksi === 'kembali') await ubah(u, ringkas(u), tombolUtama(u));
        else if (aksi === 'alih' && u.barang[n] && u.barang[n].boleh) {
          u.barang[n].pilih = !u.barang[n].pilih; simpanU();
          const urut = bisa(u).findIndex(o => o.i === +n);
          await ubah(u, ...layarPilih(u, Math.floor(urut / PER_HALAMAN)));
        }
      } finally { sibuk.delete(id); }
    } catch (e) { balas = 'Gagal: ' + potong(e.message, 150); }
    finally { await api('answerCallbackQuery', { callback_query_id: q.id, text: balas }).catch(() => {}); }
  }

  async function pesan(m) {
    if (!m.chat || m.chat.type !== 'private' || !m.from) return;
    const teks = (m.text || '').trim();
    if (r.userId) {
      if (m.from.id !== r.userId) return;
      if (/^\/cari\b/i.test(teks)) return void await kirim(esc(await perintah('cari')));
      if (/^\/riset\b/i.test(teks)) return void await kirim(esc(await perintah('toko')));
      if (/^\/batal\b/i.test(teks)) {
        const b = daftar.filter(u => bisaBatal(u).length).slice(-20);
        return void await kirim(b.length ? '<b>Batalkan nominasi</b>\nPilih campaign-nya. Yang bisa dibatalkan hanya variasi yang masih menunggu konfirmasi Shopee.' : 'Tidak ada nominasi yang bisa dibatalkan. Shopee hanya menyediakan pembatalan untuk variasi yang masih menunggu konfirmasinya.', b.map(u => [{ text: potong(u.sesi.nama, 40) + ' (' + bisaBatal(u).length + ')', callback_data: cb(u, 'bl', 0) }]));
      }
      const l = daftar.filter(u => u.status === 'menunggu');
      const info = infoToko();
      await kirim((l.length ? '<b>Menunggu jawabanmu (' + l.length + ')</b>\n' + l.map(u => '• ' + esc(potong(u.campaign, 80)) + ', toko ' + esc(u.toko) + ', sampai ' + waktu(u.batas)).join('\n') : 'Tidak ada usulan yang menunggu jawaban.') + (info ? '\n\n' + info : '') + '\n\n/cari untuk mencari campaign sekarang\n/batal untuk membatalkan nominasi\n/riset untuk membaca ulang produk dan aturan toko');
      return;
    }
    if (!kode || Date.now() > kode.sampai) return;
    const isi = teks.replace(/^\/start\s*/, '');
    if (!/^\d+$/.test(isi)) return;
    if (isi !== kode.isi) { if (++kode.salah >= MAKS_SALAH) kode = null; return; }
    kode = null;
    Object.assign(r, { userId: m.from.id, chatId: m.chat.id, orang: [m.from.first_name, m.from.last_name].filter(Boolean).join(' ') });
    simpanR();
    await kirim('Tersambung. Usulan campaign akan masuk ke sini.\nKetik /status untuk melihat usulan yang menunggu.');
    susulkan();
  }

  /* ---------- unggah lewat ekstensi ---------- */
  // Sekali file terpasang di Shopee, tidak pernah diulang otomatis supaya tidak terkirim dua kali.
  function akhiriUnggah(u, hasil, ket) {
    const terpasang = u.terpasang;
    delete u.mulai; delete u.izin;
    if (hasil === 'masuk' && terpasang) { u.status = 'diunggah'; delete u.gagal; }
    else if (terpasang) { u.status = 'periksa'; u.gagal = ket; }
    else { u.status = 'disetujui'; u.gagal = ket || 'Tidak diketahui.'; }
    simpanU();
    const kepala = { diunggah: '✅ Produk masuk nominasi Shopee', periksa: '📤 File sudah dikirim, hasilnya belum pasti', disetujui: '❌ Belum terunggah' }[u.status];
    const kaki = { diunggah: 'Shopee masih meninjau nominasinya. Hasil akhirnya dikabarkan di sini.', periksa: 'Ekstensi akan membuka lagi sesinya untuk memastikan, lalu mengabari di sini. File tidak diunggah ulang sendiri.', disetujui: 'Belum ada yang dikirim ke Shopee. Buka halaman sesinya, lalu tekan Unggah sekarang.' }[u.status];
    lapor('<b>' + kepala + '</b>\nToko ' + esc(u.toko) + ', ' + esc(u.sesi.nama) + '\n' + dipilih(u).length + ' variasi dalam file' + (ket ? '\n\nKeterangan: ' + esc(potong(ket, 500)) : '') + '\n\n' + kaki + '\n' + esc(u.sesi.url));
    return { status: u.status };
  }
  const cariUnggah = (id, status) => { const u = daftar.find(x => x.id === id); if (!u || !u.sesi || u.status !== status) throw salah('Tugas ini sudah tidak tersedia.', 409); return u; };

  // Izin sekali pakai: hanya tab yang mengambil file yang boleh melaporkan hasilnya.
  const milik = (id, izin) => { const u = cariUnggah(id, 'mengunggah'); if (!izin || u.izin !== izin) throw salah('File ini sedang dikerjakan tab lain.', 409); return u; };

  /* ---------- membatalkan nominasi ---------- */
  // Hanya variasi yang masih menunggu Shopee. Yang sudah disetujui tidak punya tombol Batalkan di Seller Centre.
  const bisaBatal = u => ['diunggah', 'periksa'].includes(u.status) && u.sesi && Date.now() < u.sesi.sampai ? dipilih(u).filter(x => x.shopee && x.shopee.s === 'tunggu' && !(x.batal && x.batal.s !== 'gagal')) : [];
  const URUNG = 'Setelah dibatalkan, variasi yang sama tidak bisa dinominasikan lagi di sesi ini.';
  function layarBatal(u, hal) {
    const l = bisaBatal(u), maks = Math.max(0, Math.ceil(l.length / PER_HALAMAN) - 1), n = l.filter(x => x.tandai).length; hal = Math.min(hal, maks);
    const isi = l.slice(hal * PER_HALAMAN, (hal + 1) * PER_HALAMAN), no = k => hal * PER_HALAMAN + k + 1;
    return ['<b>Pilih nominasi yang mau dibatalkan</b>\n' + esc(u.sesi.nama) + ', toko ' + esc(u.toko) + (maks ? '\nHalaman ' + (hal + 1) + ' dari ' + (maks + 1) : '') + '\n\n' + isi.map((x, k) => no(k) + '. ' + nama(x) + ': ' + rp(x.harga)).join('\n') + '\n\n' + URUNG,
      [...isi.map((x, k) => [{ text: (x.tandai ? '✅ ' : '⬜ ') + no(k) + '. ' + potong(x.variasi || x.nama, 30), callback_data: cb(u, 'bt', u.barang.indexOf(x)) }]),
        ...(maks ? [[...(hal ? [{ text: 'Sebelumnya', callback_data: cb(u, 'bl', hal - 1) }] : []), ...(hal < maks ? [{ text: 'Berikutnya', callback_data: cb(u, 'bl', hal + 1) }] : [])]] : []),
        [{ text: 'Tutup', callback_data: cb(u, 'bx') }, ...(n ? [{ text: 'Batalkan ' + n + ' variasi', callback_data: cb(u, 'bk') }] : [])]]];
  }
  async function klikBatal(u, aksi, n, pesanId) {
    const l = bisaBatal(u), pilih = l.filter(x => x.tandai);
    if (aksi === 'bo' && !pilih.length) return 'Pembatalan ini sudah dikirim.';
    if (aksi === 'bx' || !l.length) { for (const x of u.barang) delete x.tandai; simpanU(); await ubah(u, aksi === 'bx' ? 'Pembatalan ditutup. Tidak ada yang berubah.' : 'Tidak ada nominasi yang bisa dibatalkan lagi di sesi ini.', [], pesanId); return ''; }
    if (aksi === 'bl') await ubah(u, ...layarBatal(u, n), pesanId);
    else if (aksi === 'bt') {
      const x = u.barang[n]; if (!l.includes(x)) return 'Variasi ini tidak bisa dibatalkan.';
      x.tandai = !x.tandai; simpanU(); await ubah(u, ...layarBatal(u, Math.floor(l.indexOf(x) / PER_HALAMAN)), pesanId);
    } else if (aksi === 'bk') {
      if (!pilih.length) return 'Belum ada yang dipilih.';
      await ubah(u, '<b>Batalkan ' + pilih.length + ' nominasi?</b>\n' + esc(u.sesi.nama) + ', toko ' + esc(u.toko) + '\n\n' + pilih.slice(0, 30).map(x => '• ' + nama(x) + ': ' + rp(x.harga)).join('\n') + '\n\n' + URUNG, [[{ text: 'Kembali', callback_data: cb(u, 'bl', 0) }, { text: 'Ya, batalkan ' + pilih.length, callback_data: cb(u, 'bo', pilih.length) }]], pesanId);
    } else if (aksi === 'bo') {
      if (!pilih.length || pilih.length !== n) return 'Pilihannya berubah. Ulangi dari awal.';
      for (const x of pilih) { x.batal = { s: 'minta', t: Date.now() }; delete x.tandai; } simpanU();
      await ubah(u, '<b>Pembatalan ' + pilih.length + ' variasi dikirim</b>\n' + esc(u.sesi.nama) + '\nEkstensi mengerjakannya sekitar satu menit lagi, selama profil Chrome toko ' + esc(u.toko) + ' terbuka. Hasilnya dikabarkan di sini.', [], pesanId); return 'Dikirim';
    }
    return '';
  }
  const barangBatal = (u, s) => u.barang.filter(x => x.batal && x.batal.s === s);
  const cariBatal = (id, akun) => { const u = daftar.find(x => x.id === id && x.sesi && x.sesi.akun === akun); if (!u) throw salah('Pembatalan ini tidak dikenali.', 409); return u; };
  // hasil: [{kode, hasil: 'batal' | 'gagal' | 'cek', teks}]. Yang belum pasti dibaca ulang, tidak pernah diklik ulang sendiri.
  async function hasilBatal(u, hasil, galat) {
    const ada = new Map((Array.isArray(hasil) ? hasil : []).map(h => [String(h.kode), h])), l = [...barangBatal(u, 'minta'), ...barangBatal(u, 'proses')], jadi = [], tidak = [];
    for (const x of l) {
      const h = ada.get(String(x.kode)) || { hasil: 'gagal', teks: (x.batal.s === 'proses' ? 'Hasilnya belum pasti. ' : '') + (galat || 'Berhenti sebelum selesai.') };
      if (h.hasil === 'batal') { x.shopee = { s: 'batal', teks: 'Dibatalkan', harga: null }; delete x.batal; jadi.push(x); }
      else { x.batal = { s: 'gagal', teks: String(h.teks || 'Tidak diketahui.').slice(0, 200) }; tidak.push(x); }
    }
    if (!l.length) return;
    u.dicekHasil = 0; simpanU();
    await lapor('<b>' + (jadi.length ? '✅ ' + jadi.length + ' nominasi dibatalkan' : '❌ Nominasi belum dibatalkan') + '</b>\nToko ' + esc(u.toko) + ', ' + esc(u.sesi.nama) + (jadi.length ? '\n' + jadi.map(x => '• ' + nama(x)).join('\n') : '') + (tidak.length ? '\n\n<b>Belum berhasil (' + tidak.length + ')</b>\n' + tidak.map(x => '• ' + nama(x) + ': ' + esc(x.batal.teks)).join('\n') + '\n\nCek di Seller Centre, atau ulangi pembatalannya.' : '') + '\n\n' + esc(u.sesi.url));
  }

  /* ---------- hasil peninjauan Shopee ---------- */
  const golongan = t => /batal/i.test(t) ? 'batal' : /setuju/i.test(t) ? 'setuju' : /tolak/i.test(t) ? 'tolak' : 'tunggu';
  // Usulan yang hasilnya perlu dibaca lagi di halaman sesinya.
  function perluHasil(akun, sebelum = Infinity, sekali = false) {
    const kini = Date.now();
    return daftar.filter(u => ['diunggah', 'periksa'].includes(u.status) && u.sesi && u.sesi.akun === akun && !u.tuntas && !(sekali && u.dicekHasil) && kini < u.sesi.sampai + 3 * 864e5
      && (u.dicekHasil || 0) < sebelum && kini - (u.terpasangPada || 0) > JEDA_HASIL && kini - (u.dicekHasil || 0) > (u.status === 'periksa' && (u.cobaHasil || 0) < 2 ? JEDA_HASIL : 3 * 36e5));
  }
  async function nominasi(id, akun, { kode, lengkap }) {
    const u = daftar.find(x => x.id === id);
    if (!u || !u.sesi || u.sesi.akun !== akun || !['diunggah', 'periksa'].includes(u.status)) throw salah('Usulan ini tidak menunggu hasil.', 409);
    const l = dipilih(u), ada = new Map((Array.isArray(kode) ? kode : []).slice(0, 2000).map(k => [String(k.kode), k])), lama = l.map(x => x.shopee ? x.shopee.s : '').join();
    u.dicekHasil = Date.now(); u.cobaHasil = (u.cobaHasil || 0) + 1;
    const kembali = l.some(x => x.shopee && x.shopee.s === 'batal' && ada.has(String(x.kode)) && golongan(String(ada.get(String(x.kode)).status)) !== 'batal');
    for (const x of l) {
      const k = ada.get(String(x.kode));
      if (k) x.shopee = { s: golongan(String(k.status)), teks: String(k.status).slice(0, 80), harga: Number(k.harga) || null };
      else if (lengkap && u.cobaHasil >= 2 && !(x.shopee && x.shopee.s === 'batal')) x.shopee = { s: x.batal ? 'batal' : 'hilang', teks: 'Tidak ada di halaman sesi', harga: null };
    }
    const kel = s => l.filter(x => x.shopee && x.shopee.s === s), beda = l.filter(x => x.shopee && x.shopee.harga && x.shopee.harga !== x.harga);
    const pasti = l.some(x => x.shopee && (x.shopee.harga === x.harga || x.shopee.s === 'batal')), dulu = u.status;
    if (pasti) { u.status = 'diunggah'; delete u.gagal; }
    else if (l.every(x => x.shopee)) { u.status = 'periksa'; u.gagal = beda.length ? 'Harga di Shopee berbeda dengan yang disetujui.' : 'Variasi dari file ini tidak ada di halaman sesi.'; }
    u.tuntas = l.every(x => x.shopee && ['setuju', 'tolak', 'batal'].includes(x.shopee.s));
    simpanU();
    const baru = l.map(x => x.shopee ? x.shopee.s : '').join() !== lama;
    if (baru && (dulu === 'periksa' || kembali || l.some(x => x.shopee && !['tunggu', 'batal'].includes(x.shopee.s)) || beda.length)) {
      const grup = (j, l) => l.length ? '\n\n<b>' + j + ' (' + l.length + ')</b>\n' + l.slice(0, 15).map(x => '• ' + nama(x) + ': ' + rp(x.harga) + (beda.includes(x) ? ', di Shopee tertulis ' + rp(x.shopee.harga) : '')).join('\n') + (l.length > 15 ? '\ndan ' + (l.length - 15) + ' lainnya' : '') : '';
      await lapor('<b>Hasil nominasi Shopee</b>\nToko ' + esc(u.toko) + ', ' + esc(u.sesi.nama) + grup('✅ Disetujui Shopee', kel('setuju')) + grup('⏳ Menunggu konfirmasi Shopee', kel('tunggu')) + grup('❌ Ditolak Shopee', kel('tolak')) + grup('🚫 Dibatalkan', kel('batal')) + grup('⚠️ Tidak ditemukan di sesi', kel('hilang')) + '\n\n' + esc(u.sesi.url), bisaBatal(u).length ? [[{ text: 'Batalkan nominasi', callback_data: cb(u, 'bl', 0) }]] : undefined);
    }
    return { status: u.status };
  }

  /* ---------- mendengarkan Telegram ---------- */
  async function dengar() {
    const saya = ++sambungan; let offset = 0, tunggu = 1000;
    while (saya === sambungan && r.token) {
      try {
        const l = await api('getUpdates', { offset, timeout: 25, allowed_updates: ['message', 'callback_query'] }, 40000);
        if (saya !== sambungan) return;
        if (/^(Telegram|Token|Bot)/.test(masalah)) masalah = '';
        tunggu = 1000;
        for (const x of l) {
          offset = x.update_id + 1;
          try { if (x.callback_query) await klik(x.callback_query); else if (x.message) await pesan(x.message); }
          catch (e) { masalah = e.message; }
        }
      } catch (e) {
        if (saya !== sambungan) return;
        if (e.tg === 401 || e.tg === 404) { masalah = 'Token tidak berlaku lagi. Tempel token baru.'; return; }
        masalah = e.tg === 409 ? 'Bot ini sedang dipakai program lain. Pakai bot khusus untuk aplikasi ini.' : e.message;
        await tidur(e.jeda ? e.jeda * 1000 : tunggu); tunggu = Math.min(tunggu * 2, 60000);
      }
    }
  }
  const jam = setInterval(() => {
    susulkan();
    for (const u of daftar) if (u.status === 'menunggu' && Date.now() > u.batas && !sibuk.has(u.id)) akhiri(u, 'kedaluwarsa', '⌛ Batas waktu lewat, tidak didaftarkan');
    for (const u of daftar) if (u.status === 'mengunggah' && Date.now() - u.mulai > MACET) akhiriUnggah(u, 'gagal', 'Halaman Shopee tertutup atau berhenti sebelum selesai.');
    for (const u of daftar) if (u.sesi && ((barangBatal(u, 'proses').length && !u.barang.some(x => x.batal && x.batal.s === 'proses' && Date.now() - x.batal.t < MACET)) || (barangBatal(u, 'minta').length && Date.now() > u.sesi.sampai))) hasilBatal(u, [], 'Nominasi ditutup atau halaman Shopee berhenti lebih dulu.');
  }, Number(process.env.JEDA_CEK) || 30000);
  jam.unref();
  if (r.token) dengar();

  // Dihitung dari data tersimpan, bukan memakai angka kiriman layar.
  function hitungBarang(buku, t, c) {
    const data = ambilData(), atur = Biaya.aturToko(t.atur, risetToko(t.id));
    return { atur, barang: buku.variasi.map(v => {
      const p = data.pasangan[v.kode], m = p && data.produk.find(x => x.sku === p.sku);
      const k = Biaya.putuskan(v, m && m.hpp != null ? { hpp: m.hpp * (p.kali || 1), yakin: p.yakin, contoh: m.sumber === 'Contoh' } : null, atur, c, (t.khusus || {})[v.kode]);
      return { baris: v.baris, nama: v.nama, variasi: v.variasi, kode: v.kode, harga: v.harga, stok: k.stok, batasBeli: k.batas, untung: k.normal.untung, berat: k.berat.untung, ...(k.berat.voucher ? { voucher: k.berat.voucher.nama } : {}), status: k.status, alasan: k.alasan.join('; '), boleh: k.bolehPilih, ...(k.kunci ? { kunci: k.kunci } : {}), hpp: !!m };
    }) };
  }

  /* ---------- dipakai layar aplikasi ---------- */
  const cariU = id => { const u = daftar.find(x => x.id === id); if (!u) throw salah('Usulan tidak ditemukan.', 404); return u; };
  return {
    // Satu usulan lengkap dengan variasinya, untuk dipilih di aplikasi.
    rincian(id) {
      const u = cariU(id), b = new Set(bisaBatal(u));
      return { id: u.id, status: u.status, batas: u.batas, barang: u.barang.map(x => ({ ...x, bisaBatal: b.has(x) })) };
    },
    // Keputusan dari aplikasi. Yang lebih dulu menjawab yang berlaku, dari sini atau dari Telegram.
    async jawab(id, aksi, pilih) {
      const u = cariU(id);
      if (u.status !== 'menunggu' || sibuk.has(id)) throw salah('Usulan ini sudah ' + (u.status === 'menunggu' ? 'diproses' : u.status) + '.', 409);
      if (Date.now() > u.batas) { await akhiri(u, 'kedaluwarsa', '⌛ Batas waktu lewat, tidak didaftarkan'); throw salah('Batas waktunya sudah lewat.', 409); }
      sibuk.add(id);
      try {
        if (aksi === 'tolak') return await akhiri(u, 'ditolak', '❌ Ditolak dari aplikasi ' + waktu(Date.now()));
        const mau = new Set(Array.isArray(pilih) ? pilih : []);
        if (!u.barang.some(x => x.boleh && mau.has(x.baris))) throw salah('Belum ada variasi yang dipilih.');
        for (const x of u.barang) x.pilih = !!x.boleh && mau.has(x.baris);
        await setujui(u, 'aplikasi');
      } finally { sibuk.delete(id); }
    },
    // Pembatalan nominasi dari aplikasi, dikerjakan ekstensi seperti yang dari Telegram.
    batalNominasi(id, baris) {
      const u = cariU(id), mau = new Set(Array.isArray(baris) ? baris : []), l = bisaBatal(u).filter(x => mau.has(x.baris));
      if (!l.length || l.length !== mau.size) throw salah('Pilihannya berubah. Muat ulang, lalu pilih lagi.', 409);
      for (const x of l) { x.batal = { s: 'minta', t: Date.now() }; delete x.tandai; } simpanU();
    },
    status: () => ({
      laporan, bot: r.token ? r.bot : null, orang: r.userId ? r.orang : null, masalah,
      kode: kode && Date.now() < kode.sampai ? { isi: kode.isi, sampai: kode.sampai } : null,
      usulan: daftar.slice(-50).reverse().map(u => ({ id: u.id, toko: u.toko, campaign: u.campaign, dibuat: u.dibuat, batas: u.batas, selesai: u.selesai, status: u.status, file: !!u.file, sesi: u.sesi && { nama: u.sesi.nama, url: u.sesi.url, sampai: u.sesi.sampai }, gagal: u.gagal, jumlah: u.barang.length, dipilih: dipilih(u).length, sendiri: !!u.sendiri,
        shopee: dipilih(u).reduce((o, x) => { if (x.shopee) o[x.shopee.s] = (o[x.shopee.s] || 0) + 1; return o; }, {}), membatalkan: barangBatal(u, 'minta').length + barangBatal(u, 'proses').length }))
    }),
    async token(t) {
      t = String(t || '').trim();
      if (!/^\d{5,}:[\w-]{30,}$/.test(t)) throw salah('Bentuk token tidak sesuai. Salin seluruh token dari BotFather.');
      let saya;
      try { saya = await api('getMe', {}, 15000, t); } catch (e) { throw e.tg ? salah('Token ditolak Telegram. Salin ulang dari BotFather.') : e; }
      const sama = r.bot === saya.username;
      r = sama ? { ...r, token: t } : { token: t, bot: saya.username };
      masalah = ''; simpanR(); dengar();
      if (!r.userId) this.kode();
    },
    kode() {
      if (!r.token) throw salah('Pasang token bot dulu.');
      if (r.userId) throw salah('Akun Telegram sudah tersambung.');
      kode = { isi: String(crypto.randomInt(1e7, 1e8)), sampai: Date.now() + UMUR_KODE, salah: 0 };
    },
    lepas(semua) {
      for (const u of daftar) delete u.pesanId; simpanU(); // usulan yang menunggu tetap bisa diputuskan di aplikasi
      if (semua) { sambungan++; r = {}; } else { delete r.userId; delete r.chatId; delete r.orang; }
      kode = null; masalah = ''; simpanR();
      if (!semua && r.token) this.kode();
    },
    // Hitungan satu file tanpa mengirim apa pun.
    async hitung(tokoId, campaign, file) {
      const t = ambilData().toko.find(x => x.id === tokoId); if (!t) throw salah('Toko tidak dikenali.');
      return hitungBarang(await Excel.baca(file), t, Biaya.CAMPAIGN[campaign]).barang;
    },
    async usul({ tokoId, campaign, batas, judul, file, pilih, sesi, otomatis, langsung }) {
      const data = ambilData(), t = data.toko.find(x => x.id === tokoId), c = Object.hasOwn(Biaya.CAMPAIGN, campaign) && Biaya.CAMPAIGN[campaign];
      if (!t || !c) throw salah('Toko atau campaign tidak dikenali.');
      if (langsung) batas = Date.now();
      else if (!(batas > Date.now() + 60000)) throw salah('Batas jawaban harus di waktu yang akan datang.');
      const byte = Buffer.from(String(file || ''), 'base64'), sidik = crypto.createHash('sha256').update(tokoId + campaign).update(byte).update(sesi ? sesi.id : '').digest('hex');
      if (daftar.some(u => u.status === 'menunggu' && u.sidik === sidik)) throw salah('Usulan untuk file ini masih menunggu. Putuskan di tab Persetujuan.');
      if (langsung && sesi && ['menunggu', 'disetujui', 'mengunggah'].includes(this.usulanSesi(sesi.id))) throw salah('Sesi ini masih punya usulan yang berjalan. Selesaikan dulu di tab Persetujuan.');
      const buku = await Excel.baca(byte), mau = new Set(pilih || []), { atur, barang } = hitungBarang(buku, t, c);
      for (const x of barang) x.pilih = x.boleh && (otomatis ? x.status === 'cocok' : mau.has(x.baris));
      if (!barang.length && !otomatis) throw salah('Tidak ada produk di file ini.');
      if (langsung && !barang.some(x => x.pilih)) throw salah('Belum ada variasi yang dipilih.');
      const n = s => barang.filter(x => x.status === s).length, hasil = { variasi: barang.length, cocok: n('cocok'), cek: n('cek'), lewati: n('lewati'), tanpaHpp: barang.filter(x => !x.hpp).map(x => x.kode), dikirim: barang.some(x => x.boleh && x.status !== 'lewati') };
      if (otomatis && atur.mode === 'simulasi' && hasil.dikirim) Object.assign(hasil, { dikirim: false, simulasi: true });
      if (otomatis && !hasil.dikirim) return hasil;
      const u = { id: crypto.randomBytes(5).toString('hex'), sidik, tokoId: t.id, toko: t.nama, campaign: String(judul || '').trim().slice(0, 80) || c.nama, dibuat: Date.now(), batas, status: 'menunggu', ...(sesi ? { sesi } : {}), barang };
      fs.mkdirSync(F.asli, { recursive: true });
      fs.writeFileSync(path.join(F.asli, u.id + '.xlsx'), byte);
      daftar.push(u);
      if (langsung) {
        sibuk.add(u.id);
        try { await setujui(u, 'aplikasi'); return hasil; }
        catch (e) { daftar = daftar.filter(x => x !== u); fs.rmSync(path.join(F.asli, u.id + '.xlsx'), { force: true }); throw e; }
        finally { sibuk.delete(u.id); }
      }
      simpanU(); await susulkan();
      if (otomatis && atur.mode === 'otomatis' && hasil.cocok) {
        // Hanya yang "Cocok". Kalau melewati batas harian, usulan tetap menunggu jawaban biasa.
        const hari = new Date().toDateString(), terpakai = daftar.filter(x => x.sendiri && x.tokoId === t.id && new Date(x.dibuat).toDateString() === hari).reduce((a, x) => a + dipilih(x).length, 0);
        if (terpakai + hasil.cocok <= atur.maksHari && !sibuk.has(u.id) && u.status === 'menunggu') {
          sibuk.add(u.id);
          try { await setujui(u, 'otomatis'); u.sendiri = true; simpanU(); hasil.sendiri = true; }
          catch (e) { masalah = 'Persetujuan otomatis gagal: ' + e.message; }
          finally { sibuk.delete(u.id); }
        }
      }
      return hasil;
    },
    perluHasil, nominasi,
    dicekHasil(id) { const u = daftar.find(x => x.id === id); if (u) { u.dicekHasil = Date.now(); simpanU(); } },
    infoToko: f => { infoToko = f; }, risetToko: f => { risetToko = f; }, perintah: f => { perintah = f; },
    tugasBatal: akun => daftar.filter(u => u.sesi && u.sesi.akun === akun && Date.now() < u.sesi.sampai && barangBatal(u, 'minta').length).map(u => ({ id: u.id, sesi: u.sesi.id, url: u.sesi.url, kode: barangBatal(u, 'minta').map(x => String(x.kode)) })),
    // Dicatat sebelum tombol Batalkan ditekan, supaya tidak pernah ditekan dua kali.
    mulaiBatal(id, akun, kode) { const x = barangBatal(cariBatal(id, akun), 'minta').find(x => String(x.kode) === String(kode)); if (!x) throw salah('Pembatalan ini sudah dikerjakan.', 409); x.batal = { s: 'proses', t: Date.now() }; simpanU(); },
    akhiriBatal: (id, akun, hasil, galat) => hasilBatal(cariBatal(id, akun), hasil, galat),
    gantiNama(lama, baru) { for (const u of daftar) if (u.toko === lama) u.toko = baru; simpanU(); },
    lapor,
    // Sesi yang sudah pernah diputuskan atau masih menunggu tidak diusulkan lagi, kecuali diminta.
    usulanSesi: id => { const u = [...daftar].reverse().find(u => u.sesi && u.sesi.id === id && u.status !== 'kedaluwarsa'); return u ? u.status : null; },
    async diunggah(id) {
      const u = daftar.find(x => x.id === id);
      if (!u || !['disetujui', 'periksa'].includes(u.status)) throw salah('Usulan ini tidak bisa ditandai.');
      u.status = 'diunggah'; delete u.gagal; simpanU();
      await lapor('<b>Laporan: file sudah diunggah</b>\nToko ' + esc(u.toko) + ', ' + esc(u.campaign) + '\n' + dipilih(u).length + ' variasi, ditandai manual di aplikasi. Hasil peninjauan Shopee dicek di Seller Centre.');
    },
    ulang(id) { const u = cariUnggah(id, 'periksa'); u.status = 'disetujui'; u.terpasang = false; for (const k of ['gagal', 'tuntas', 'dicekHasil', 'cobaHasil']) delete u[k]; for (const x of u.barang) { delete x.shopee; delete x.batal; } simpanU(); },
    tugas: akun => daftar.filter(u => u.status === 'disetujui' && u.sesi && u.sesi.akun === akun && Date.now() < u.sesi.sampai).map(u => ({ id: u.id, sesi: u.sesi.id, url: u.sesi.url, campaign: u.campaign, dipilih: dipilih(u).length, gagal: u.gagal })),
    ambil(id, akun) {
      const u = cariUnggah(id, 'disetujui');
      if (u.sesi.akun !== akun) throw salah('File ini milik toko lain.', 403);
      if (Date.now() >= u.sesi.sampai) throw salah('Nominasi sesi ini sudah ditutup.');
      const f = this.file(id); if (!f) throw salah('File yang disetujui tidak ditemukan di folder hasil.');
      u.status = 'mengunggah'; u.mulai = Date.now(); u.izin = crypto.randomBytes(8).toString('hex'); u.terpasang = false; delete u.gagal; simpanU();
      return { id, izin: u.izin, sesi: u.sesi, nama: f.nama, jumlah: dipilih(u).length, file: f.isi.toString('base64') };
    },
    terpasang(id, izin) { const u = milik(id, izin); u.terpasang = true; u.mulai = u.terpasangPada = Date.now(); simpanU(); },
    hasil(id, { izin, hasil, teks }) {
      // Tanpa izin berarti gagal sebelum file diambil, misalnya Seller Centre meminta login.
      return izin ? akhiriUnggah(milik(id, izin), hasil, teks) : akhiriUnggah(Object.assign(cariUnggah(id, 'disetujui'), { terpasang: false }), 'gagal', teks);
    },
    file(id) {
      const u = daftar.find(x => x.id === id && x.file);
      return u && fs.existsSync(path.join(F.hasil, u.file)) ? { nama: u.file, isi: fs.readFileSync(path.join(F.hasil, u.file)) } : null;
    }
  };
};
