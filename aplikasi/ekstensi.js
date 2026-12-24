// Jalur untuk ekstensi Chrome: mengenali toko dan sesi, mencari campaign, menghitung Excel-nya,
// lalu menyerahkan file yang sudah disetujui.
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const Biaya = require('./public/biaya.js');
const salah = (pesan, kode = 400) => Object.assign(new Error(pesan), { kode });
const teks = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const esc = s => String(s ?? '').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const JAM = 36e5, HARI = 24 * JAM, DASAR = 'https://seller.shopee.co.id/portal/marketing/cmt-product/campaign/';
const ATUR = { hari: [7, 1, 60], jam: [4, 1, 24], maks: [6, 1, 20] }; // bawaan, terkecil, terbesar

// Versi ekstensi di folder. Ekstensi yang masih lama memuat ulang dirinya sendiri.
const MANIFES = path.join(process.env.EKSTENSI || path.join(__dirname, '..', 'ekstensi'), 'manifest.json');
const versiEkstensi = () => { try { return JSON.parse(fs.readFileSync(MANIFES, 'utf8')).version; } catch { return null; } };

module.exports = function buatEkstensi(folder, tg, ambilData, gudang, ubahData) {
  const F = path.join(folder, 'ekstensi.json'), UNDUHAN = path.join(folder, 'unduhan');
  let d = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : null;
  const simpan = () => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(F + '.baru', JSON.stringify(d, null, 1)); fs.renameSync(F + '.baru', F); };
  const kunciBaru = () => crypto.randomBytes(16).toString('hex');
  if (!d) { d = { kunci: kunciBaru(), akun: {}, sesi: [] }; simpan(); }
  d.program ||= []; d.atur = { hari: 7, jam: 4, maks: 6, ...d.atur };

  const namaAkun = a => { a = teks(a, 80); if (!/^[\w.\-:@]+$/.test(a) || a === '__proto__') throw salah('Nama akun Shopee tidak terbaca.'); return a; };
  const nomor = n => { n = String(n ?? ''); if (!/^\d{1,20}$/.test(n)) throw salah('Alamat campaign tidak terbaca.'); return n; };
  const akunAda = a => Object.hasOwn(d.akun, a) ? d.akun[a] : null;
  const tokoDari = a => { const x = akunAda(a), t = x && ambilData().toko.find(t => t.id === x.tokoId); return t || null; };
  const fileSesi = id => path.join(UNDUHAN, crypto.createHash('sha1').update(id).digest('hex') + '.xlsx');
  let jalan = null; // satu pencarian pada satu waktu, walau ada banyak profil Chrome
  // Yang sedang dikerjakan tiap profil Chrome, untuk ditampilkan di aplikasi dan di ikon ekstensi.
  const proses = new Map(), HILANG = 6 * 60e3;
  const FASE = {
    cari: { daftar: 'Daftar campaign', hasil: 'Hasil nominasi', toko: 'Data toko', program: 'Sesi campaign', sesi: 'Hitungan dan usulan' },
    toko: { produk: 'Produk', biaya: 'Program biaya', hemat: 'Hemat Biaya Kirim', affiliate: 'Komisi affiliate', voucher: 'Voucher', omzet: 'Penjualan', iklan: 'Biaya iklan' },
    hasil: { hasil: 'Hasil nominasi' }, batal: { batal: 'Pembatalan' }, unggah: { pasang: 'Pasang file', tunggu: 'Jawaban Shopee' }
  };
  const JUDUL = { cari: 'Mencari campaign', toko: 'Membaca toko', hasil: 'Membaca hasil nominasi', batal: 'Membatalkan nominasi', unggah: 'Mengunggah produk' };
  const jenisProses = j => Object.hasOwn(FASE, j) ? j : 'cari';
  const mulaiProses = (akun, jenis, x) => proses.set(akun, { akun, jenis: jenisProses(jenis), mulai: Date.now(), t: Date.now(), fase: '', nama: 'Membuka Seller Centre', rinci: '', beres: 0, sisa: 4, persen: 2, gagal: {}, selesai: 0, ...x });
  function majuProses(p, fase, nama, sisa) { p.beres += p.fase ? 1 : 0; Object.assign(p, { t: Date.now(), fase, nama, sisa, rinci: '' }); hitungPersen(p, 0); }
  function hitungPersen(p, bagian) { p.persen = Math.max(p.persen, Math.min(97, Math.round(100 * (p.beres + bagian) / (p.beres + 1 + p.sisa)))); }
  function akhiriProses(p, kata, gagal) { if (p) Object.assign(p, { selesai: Date.now(), t: Date.now(), nama: kata || 'Selesai', rinci: '', henti: !!gagal, persen: gagal ? p.persen : 100 }); }
  function daftarProses() {
    const kini = Date.now();
    return [...proses.values()].filter(p => p.selesai ? kini - p.selesai < 20e3 : kini - p.t < HILANG).map(p => {
      const kunci = Object.keys(FASE[p.jenis]), di = kunci.indexOf(p.fase), t = tokoDari(p.akun);
      return { akun: p.akun, toko: t ? t.nama : p.akun || 'Toko baru', tokoId: t ? t.id : null, judul: JUDUL[p.jenis], nama: p.nama, rinci: p.rinci, persen: p.persen, lama: (p.selesai || kini) - p.mulai, selesai: !!p.selesai, henti: !!p.henti,
        fase: kunci.map((k, i) => ({ nama: FASE[p.jenis][k], s: p.gagal[k] ? 'gagal' : p.selesai && !p.henti || i < di ? 'beres' : i === di && !p.selesai ? 'jalan' : 'nanti', galat: p.gagal[k] })) };
    });
  }
  const menit = t => Math.floor(t / 60000);
  const cara = x => x.cara || (x.pindai === false ? 'manual' : 'otomatis'); // versi lama menyimpan pilihan ini di ekstensi
  const akunToko = id => Object.keys(d.akun).filter(a => d.akun[a].tokoId === id).sort((a, b) => (d.akun[b].dilihat || 0) - (d.akun[a].dilihat || 0))[0];
  const HANGUS = 12 * JAM, diminta = x => x.minta && Date.now() - x.minta.t < HANGUS ? x.minta : null;

  function kenali(akun) {
    if (!akunAda(akun)) {
      // Dipasangkan sendiri hanya kalau nama tokonya jelas sama.
      const polos = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''), dipakai = new Set(Object.values(d.akun).map(x => x.tokoId));
      const cocok = ambilData().toko.filter(t => !dipakai.has(t.id) && polos(t.nama).length >= 5 && polos(akun).startsWith(polos(t.nama)));
      // Toko yang belum ada dibuatkan. Kalau masih ada toko tanpa akun, pengguna yang memilih, supaya tidak dobel.
      const sisa = ambilData().toko.filter(t => !dipakai.has(t.id)), kosong = sisa.filter(t => t.baru); let id = cocok.length === 1 ? cocok[0].id : null;
      if (!id && ubahData && (!sisa.length || kosong.length === 1)) id = ubahData(x => {
        const t = kosong.length ? x.toko.find(t => t.id === kosong[0].id) : { id: 't' + Date.now(), atur: {} };
        if (!kosong.length) x.toko.push(t); t.nama = akun; delete t.baru; return t.id;
      });
      d.akun[akun] = { tokoId: id };
    }
    d.akun[akun].dilihat = Date.now(); delete d.akun[akun].diam;
  }
  function jenisSesi(s) {
    if (!/\bVIP\b/i.test(s.nama)) return 'lain';
    return { 4: 'vipPuncak', 3: 'vipReguler3', 1: 'vipReguler' }[s.dukungan] || 'lain';
  }
  const program = s => d.program.find(p => p.id === s.id.slice(0, s.id.lastIndexOf('/')));
  const masihBuka = s => s.sampai && s.sampai > Date.now() + JAM && s.sampai < Date.now() + d.atur.hari * HARI;
  function perlu(s) {
    const p = program(s);
    if (!s.bisa || !p || !p.pantau || !masihBuka(s)) return false;
    if (s.paksa) return true;
    return !tg.usulanSesi(s.id) && (s.dicek || 0) < Date.now() - (s.galat ? 3 : 20) * JAM;
  }

  // Program yang semua sesinya sudah dicek dan selalu kosong berhenti dipantau, kecuali pengguna menyalakannya lagi.
  function matikanSepi(p) {
    if (!p || !p.pantau || p.tetap) return;
    const l = d.sesi.filter(s => program(s) === p);
    if (l.some(s => perlu(s) || s.galat) || !l.some(s => s.hasil) || l.some(s => s.hasil && s.hasil.variasi)) return;
    p.pantau = false; p.sepi = Date.now();
  }
  function ringkasToko(akun, mulai) {
    const { produk, riset, galat } = gudang.info(akun), t = tokoDari(akun), l = [];
    if (produk) { const v = produk.daftar.flatMap(p => p.variasi), pas = ambilData().pasangan, belum = v.filter(v => !pas[v.kode]).length; l.push(produk.daftar.length + ' produk, ' + v.length + ' variasi' + (belum ? ', ' + belum + ' belum punya HPP' : '')); }
    if (riset && riset.biaya) l.push('Program aktif: ' + (riset.biaya.daftar.filter(p => p.aktif).map(p => esc(p.nama) + ' ' + esc(p.biaya)).join(', ') || 'tidak ada'));
    if (riset && riset.affiliate) l.push('Komisi affiliate tertinggi ' + String(riset.affiliate.umum).replace('.', ',') + '%');
    if (riset && riset.voucher) l.push('Voucher berjalan: ' + (riset.voucher.daftar.map(v => esc(v.nama) + ' (' + esc(v.tipe) + ')').join(', ') || 'tidak ada'));
    const ik = Biaya.persenIklan(riset); if (ik) l.push(ik.biaya ? 'Biaya iklan 30 hari Rp' + ik.biaya.toLocaleString('id-ID') + (ik.semua != null ? ', ' + String(ik.semua).replace('.', ',') + '% dari semua penjualan' : '') : 'Tidak ada biaya iklan dalam 30 hari');
    const g = Object.entries(galat).map(([j, s]) => '• ' + gudang.LANGKAH[j].nama + ': ' + esc(s));
    return '<b>Toko ' + esc(t ? t.nama : akun) + ' sudah dibaca</b>\n' + l.map(x => '• ' + x).join('\n') + (g.length ? '\n\nGagal dibaca:\n' + g.join('\n') : '');
  }

  function ringkasan(akun, mulai, galat) {
    const l = d.sesi.filter(s => s.akun === akun && (s.dicek || 0) >= mulai && (s.galat || s.hasil)), t = tokoDari(akun);
    const nama = l => l.slice(0, 5).map(s => '• ' + esc(s.nama)).join('\n') + (l.length > 5 ? '\ndan ' + (l.length - 5) + ' lainnya' : '');
    const kirim = l.filter(s => !s.galat && s.hasil.dikirim), coba = l.filter(s => !s.galat && s.hasil.simulasi), tidak = l.filter(s => !s.galat && !s.hasil.dikirim && !s.hasil.simulasi), gagal = l.filter(s => s.galat);
    const tanpa = new Set(l.flatMap(s => (!s.galat && s.hasil.tanpaHpp) || [])).size;
    const gagalProgram = d.program.filter(p => p.akun === akun && p.galat && (p.dipindai || 0) >= mulai);
    const sepi = d.program.filter(p => p.akun === akun && !p.pantau && (p.sepi || 0) >= mulai);
    if (!l.length && !galat && !gagalProgram.length) return null;
    return '<b>' + (galat ? 'Pencarian campaign berhenti' : 'Pencarian campaign selesai') + '</b>\nToko ' + esc(t ? t.nama : akun)
      + (galat ? '\n\n' + esc(galat) : '')
      + (l.length ? '\n\n' + l.length + ' sesi dicek, ' + kirim.length + ' usulan dikirim.' : '')
      + (coba.length ? '\n\nMode Simulasi, usulan tidak dikirim:\n' + coba.slice(0, 5).map(s => '• ' + esc(s.nama) + ': ' + s.hasil.cocok + ' cocok, ' + s.hasil.cek + ' perlu dicek').join('\n') : '')
      + (tidak.length ? '\n\nTidak ada yang cocok, jadi tidak diusulkan:\n' + nama(tidak) + '\nKalau tetap mau ikut, buka Lihat hitungan di Beranda aplikasi, lalu centang sendiri.' : '')
      + (tanpa ? '\n\n' + tanpa + ' variasi belum punya HPP, jadi belum bisa diikutkan. Hubungkan lewat aplikasi, tab Produk & HPP.' : '')
      + (sepi.length ? '\n\nPantauan dimatikan karena selalu kosong:\n' + sepi.map(p => '• ' + esc(p.nama)).join('\n') : '')
      + (gagal.length + gagalProgram.length ? '\n\nGagal dibaca:\n' + [...gagal, ...gagalProgram].slice(0, 5).map(s => '• ' + esc(s.nama) + ': ' + esc(s.galat)).join('\n') : '');
  }
  async function laporkan(akun, mulai, galat) {
    const t = ringkasan(akun, mulai, galat); if (!t) return;
    // Gangguan yang sama, misalnya belum login, cukup dikabarkan sekali sehari.
    const x = akunAda(akun) || {};
    if (galat && x.lapor && x.lapor.galat === galat && x.lapor.t > Date.now() - 20 * JAM) return;
    if (galat) x.lapor = { galat, t: Date.now() }; else delete x.lapor;
    simpan();
    await tg.lapor(t);
  }

  const tutupCari = (akun, teks) => { const x = akunAda(akun); if (x) { x.cari = { t: Date.now(), teks }; simpan(); } };

  tg.infoToko(() => Object.entries(d.akun).filter(([a]) => tokoDari(a)).map(([a, x]) => {
    const u = tg.status().usulan.filter(u => u.toko === tokoDari(a).nama), n = s => u.filter(x => x.status === s).length;
    return '<b>' + esc(tokoDari(a).nama) + '</b>\n' + (x.cari ? 'Pencarian terakhir ' + new Date(x.cari.t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) + ': ' + esc(x.cari.teks) : 'Belum pernah mencari campaign.') + '\n' + n('menunggu') + ' menunggu jawaban, ' + n('disetujui') + ' menunggu diunggah, ' + n('periksa') + ' belum pasti.';
  }).join('\n\n'));

  tg.risetToko(id => { const a = akunToko(id); return a ? gudang.info(a).riset : null; });
  // Permintaan dari aplikasi, Telegram, atau AI. Dijalankan ekstensi pada ronda berikutnya.
  function minta(jenis, tokoId, dari) {
    if (!['cari', 'toko'].includes(jenis)) throw salah('Permintaan tidak dikenali.');
    const l = Object.entries(d.akun).filter(([a]) => { const t = tokoDari(a); return t && (!tokoId || t.id === tokoId); });
    if (!l.length) throw salah('Belum ada akun Shopee yang tersambung untuk toko ini. Pasang ekstensi di profil Chrome-nya dulu.');
    for (const [, x] of l) x.minta = { jenis, t: Date.now(), dari };
    simpan();
    const mati = l.filter(([, x]) => Date.now() - x.dilihat > 5 * 60e3).map(([a]) => tokoDari(a).nama);
    return (jenis === 'cari' ? 'Pencarian campaign' : 'Pembacaan toko') + ' diminta untuk ' + l.map(([a]) => tokoDari(a).nama).join(', ') + '. Mulai dalam satu menit.' + (mati.length ? ' Chrome toko ' + mati.join(', ') + ' sepertinya tertutup, jadi menunggu sampai dibuka.' : '');
  }
  tg.perintah(async jenis => { try { return minta(jenis, null, 'Telegram'); } catch (e) { return e.message; } });

  // Profil Chrome yang tertutup tidak bisa melapor sendiri, jadi dikabarkan dari sini, sekali saja.
  const DIAM = Number(process.env.DIAM) || 24 * JAM, HIDUP = Date.now();
  setInterval(() => {
    if (Date.now() - HIDUP < DIAM / 8) return;
    for (const [a, x] of Object.entries(d.akun)) {
      const t = tokoDari(a); if (!t || x.diam || cara(x) === 'manual' || Date.now() - x.dilihat < DIAM) continue;
      x.diam = true; simpan();
      tg.lapor('<b>Toko ' + esc(t.nama) + ' tidak terpantau</b>\nEkstensi di profil Chrome ' + esc(a) + ' sudah lebih dari sehari tidak terlihat. Buka profil itu supaya pencarian campaign jalan lagi.');
    }
  }, Math.min(10 * 60e3, DIAM / 4)).unref();

  const kerja = {
    // Halaman yang sedang dibuka di Seller Centre.
    async sesi(b) {
      const akun = namaAkun(b.akun); kenali(akun);
      if (b.campaignId) {
        const c = nomor(b.campaignId), n = nomor(b.sesiId), nama = teks(b.nama, 120), id = akun + '/' + c + '/' + n;
        if (!nama) throw salah('Sesi tidak terbaca.');
        const lama = d.sesi.find(x => x.id === id);
        const s = { ...lama, id, akun, url: DASAR + c + '/session/' + n, nama, sampai: Number.isFinite(b.sampai) ? b.sampai : null, bisa: !!b.bisa, dilihat: Date.now() };
        if ([1, 3, 4].includes(b.dukungan)) s.dukungan = b.dukungan;
        const buang = d.sesi.filter(x => x.sampai && x.sampai < Date.now() - 7 * HARI);
        for (const x of buang) fs.rmSync(fileSesi(x.id), { force: true });
        d.sesi = d.sesi.filter(x => x.id !== id && !buang.includes(x)).slice(-499); d.sesi.push(s);
      }
      simpan();
      const t = tokoDari(akun);
      return { toko: t && t.nama, tugas: tg.tugas(akun) };
    },
    async tugas(b) { const a = namaAkun(b.akun), ada = tokoDari(a); return { tugas: tg.tugas(a), periksa: ada ? tg.perluHasil(a, Infinity, cara(akunAda(a)) === 'manual').length : 0, batal: ada ? tg.tugasBatal(a).length : 0 }; },
    async ambil(b) {
      const akun = namaAkun(b.akun), id = String(b.id), u = tg.tugas(akun).find(u => u.id === id), r = await tg.ambil(id, akun);
      mulaiProses(akun, 'unggah', { id, fase: 'pasang', nama: 'Memasang file ' + (u ? u.campaign : ''), sisa: 1, persen: 15 }); return r;
    },
    async terpasang(b) { tg.terpasang(String(b.id), b.izin); const p = [...proses.values()].find(p => p.id === String(b.id)); if (p) majuProses(p, 'tunggu', 'Menunggu jawaban Shopee', 0); return {}; },
    async hasil(b) {
      const r = await tg.hasil(String(b.id), { izin: b.izin, hasil: b.hasil, teks: teks(b.teks, 600) });
      akhiriProses([...proses.values()].find(p => p.id === String(b.id)), { diunggah: 'Produk masuk nominasi Shopee', periksa: 'File terkirim, hasilnya belum pasti' }[r.status] || 'Belum terunggah', r.status !== 'diunggah'); return r;
    },
    async maju(b) {
      const p = proses.get(namaAkun(b.akun)); if (!p || p.selesai) return {};
      const n = Number(b.n) || 0, dari = Number(b.dari) || 0; p.t = Date.now(); if (jalan && jalan.akun === p.akun) jalan.t = p.t;
      p.rinci = teks(b.teks, 120) + (dari ? (b.teks ? ', ' : '') + Math.min(n, dari) + ' dari ' + dari : ''); if (dari) hitungPersen(p, Math.min(1, n / dari) * 0.95); return {};
    },
    async proses(b) { const a = b.akun ? namaAkun(b.akun) : ''; return { proses: daftarProses().find(p => p.akun === a) || null }; },
    // Tab ditutup atau ekstensi berhenti di tengah jalan.
    async henti(b) { const a = b.akun ? namaAkun(b.akun) : ''; if (jalan && jalan.akun === a) jalan = null; const p = proses.get(a) || proses.get(''); if (p && !p.selesai) akhiriProses(p, teks(b.teks, 200) || 'Berhenti sebelum selesai.', true); return {}; },
    async cek(b) {
      const x = b.akun && akunAda(namaAkun(b.akun));
      if (x) {
        const lama = x.dilihat, ubah = 'pindai' in b && !x.cara && x.pindai !== b.pindai; if (ubah) x.pindai = b.pindai; x.dilihat = Date.now(); delete x.diam; if (ubah || x.dilihat - lama > 10 * 60e3) simpan();
        const m = diminta(x), siap = tokoDari(b.akun);
        return { ok: true, versi: versiEkstensi(), jam: d.atur.jam, cara: cara(x), minta: m ? m.jenis : siap && cara(x) === 'otomatis' && !gudang.ada(b.akun) ? 'toko' : null };
      }
      return { ok: true, versi: versiEkstensi(), jam: d.atur.jam };
    },
    async mulai(b) {
      const akun = b.akun ? namaAkun(b.akun) : '';
      if (jalan && jalan.akun !== akun && Date.now() - jalan.t < 6 * 60e3) throw salah('Toko lain sedang dicari. Pencarian ini menunggu giliran.', 409);
      jalan = { akun, t: Date.now() }; mulaiProses(akun, b.jenis);
      const x = akun && akunAda(akun); if (x && x.minta && x.minta.jenis === b.jenis) { delete x.minta; simpan(); }
      return {};
    },
    async cara(b) { const x = akunAda(namaAkun(b.akun)); if (!x || !['otomatis', 'manual'].includes(b.cara)) throw salah('Akun belum dikenali. Cari campaign sekali dulu.'); x.cara = b.cara; simpan(); return {}; },
    async katalog(b) { return gudang.katalog(namaAkun(b.akun), b); },
    async riset(b) { return gudang.riset(namaAkun(b.akun), String(b.jenis), b.isi); },
    async batalMulai(b) { tg.mulaiBatal(String(b.id), namaAkun(b.akun), b.kode); return {}; },
    async batalSelesai(b) { await tg.akhiriBatal(String(b.id), namaAkun(b.akun), b.hasil, ''); return {}; },
    // Status tiap variasi yang terbaca di halaman sesi.
    async nominasi(b) {
      const akun = namaAkun(b.akun);
      return tg.nominasi(String(b.id), akun, { kode: b.kode, lengkap: !!b.lengkap });
    },

    /* pencarian campaign */
    async programKenal(b) { const a = namaAkun(b.akun); return { nama: d.program.filter(p => p.akun === a).map(p => p.nama) }; },
    async program(b) {
      const akun = namaAkun(b.akun), c = nomor(b.campaignId), id = akun + '/' + c, nama = teks(b.nama, 120), p = d.program.find(x => x.id === id);
      if (!nama) throw salah('Program tidak terbaca.');
      if (p) p.nama = nama; else d.program.push({ id, akun, campaignId: c, nama, pantau: true });
      simpan(); return {};
    },
    // Kartu sesi di halaman program. Yang dibuka hanya sesi baru yang masih dalam jangka waktu.
    async kartu(b) {
      const akun = namaAkun(b.akun), awal = akun + '/' + nomor(b.campaignId) + '/';
      const klik = (Array.isArray(b.kartu) ? b.kartu : []).slice(0, 200).map(k => {
        const s = d.sesi.find(x => x.id.startsWith(awal) && x.nama === teks(k.nama, 120) && x.sampai && menit(x.sampai) === menit(k.sampai));
        if (s && [1, 3, 4].includes(k.dukungan)) s.dukungan = k.dukungan;
        return !s && masihBuka({ sampai: k.sampai });
      });
      simpan(); return { klik };
    },
    async unduhan(b) {
      const akun = namaAkun(b.akun), id = akun + '/' + nomor(b.campaignId) + '/' + nomor(b.sesiId), s = d.sesi.find(x => x.id === id), t = tokoDari(akun);
      if (!s || !t) throw salah('Sesi atau toko tidak dikenali.');
      if (!String(b.nama).startsWith(b.sesiId + '_')) throw salah('File yang diunduh bukan milik sesi ini.');
      const isi = Buffer.from(String(b.file || ''), 'base64');
      fs.mkdirSync(UNDUHAN, { recursive: true }); fs.writeFileSync(fileSesi(id), isi);
      s.namaFile = teks(b.nama, 200);
      const sisa = s.sampai - Date.now(), batas = Math.min(s.sampai - Math.min(2 * JAM, sisa / 2), Date.now() + 3 * HARI);
      const hasil = await tg.usul({ tokoId: t.id, campaign: jenisSesi(s), batas, judul: s.nama, file: b.file, otomatis: true, sesi: { id: s.id, url: s.url, nama: s.nama, akun, sampai: s.sampai } });
      Object.assign(s, { hasil, dicek: Date.now() }); delete s.galat; delete s.paksa; matikanSepi(program(s)); simpan();
      return hasil;
    },
    // Menutup langkah sebelumnya dan memberi alamat berikutnya.
    async berikut(b) {
      const akun = namaAkun(b.akun), r = await this.langkah(b), jenis = jenisProses(b.jenis || (b.hanya ? 'hasil' : 'cari')), mulai = Number(b.mulai) || Date.now(), keFase = l => jenis === 'cari' && Object.hasOwn(gudang.LANGKAH, l) ? 'toko' : l;
      if (proses.has('')) { proses.set(akun, { ...proses.get(''), akun }); proses.delete(''); }
      const p = proses.get(akun); if (!p || p.jenis !== jenis) return r;
      if (b.galat && b.langkah) p.gagal[keFase(b.langkah)] = teks(b.galat, 200);
      if (r.selesai) { akhiriProses(p, r.teks, r.henti); return r; }
      const x = r.langkah === 'program' ? d.program.find(p => p.id === r.id) : r.langkah === 'sesi' ? d.sesi.find(s => s.id === r.id) : null;
      const sudah = d.sesi.filter(s => s.akun === akun && (s.dicek || 0) >= mulai).length, antre = d.sesi.filter(s => s.akun === akun && (s.dicek || 0) < mulai && perlu(s)).length;
      const sisa = jenis === 'batal' ? tg.tugasBatal(akun).length : jenis === 'toko' ? gudang.sisa(akun, mulai, true)
        : tg.perluHasil(akun, mulai, jenis === 'hasil' && cara(akunAda(akun)) === 'manual').length + (jenis === 'hasil' ? 0 : gudang.sisa(akun, mulai, false) + d.program.filter(p => p.akun === akun && p.pantau && (p.dipindai || 0) < mulai).length + Math.min(antre, Math.max(0, d.atur.maks - sudah)));
      majuProses(p, keFase(r.langkah), { hasil: 'Membaca hasil nominasi', batal: 'Membatalkan nominasi', program: 'Melihat sesi di ' + (x && x.nama), sesi: 'Menghitung ' + (x && x.nama) }[r.langkah] || 'Membaca ' + gudang.LANGKAH[r.langkah].nama, Math.max(0, sisa - 1));
      return r;
    },
    async langkah(b) {
      const akun = namaAkun(b.akun), mulai = Number(b.mulai) || Date.now(), galat = teks(b.galat, 300), jenis = b.jenis || (b.hanya ? 'hasil' : 'lama'), latar = ['hasil', 'batal'].includes(jenis);
      jalan = { akun, t: Date.now() };
      const x = b.langkah === 'program' ? d.program.find(p => p.id === b.id) : b.langkah === 'sesi' ? d.sesi.find(s => s.id === b.id) : null;
      if (x) { x[b.langkah === 'program' ? 'dipindai' : 'dicek'] = Date.now(); if (galat) x.galat = galat; else if (b.langkah === 'program') delete x.galat; delete x.paksa; simpan(); }
      const henti = b.langkah === 'daftar' && galat ? galat : !tokoDari(akun) ? 'Akun ' + akun + ' belum dipasangkan ke toko. Pilih tokonya di aplikasi, tab Ekstensi Chrome.' : '';
      if (henti) { jalan = null; if (!latar) { tutupCari(akun, henti); await laporkan(akun, mulai, henti); } return { selesai: true, henti: true, teks: henti }; }
      if (b.langkah === 'hasil' && b.id) tg.dicekHasil(String(b.id));
      if (b.langkah === 'batal' && b.id) await tg.akhiriBatal(String(b.id), akun, [], galat);
      if (Object.hasOwn(gudang.LANGKAH, b.langkah || '')) gudang.selesai(akun, b.langkah, galat);
      if (jenis === 'batal') {
        const t = tg.tugasBatal(akun)[0]; if (t) return { langkah: 'batal', ...t };
        jalan = null; return { selesai: true, teks: '' };
      }
      if (jenis !== 'toko') {
        const h = tg.perluHasil(akun, mulai, jenis === 'hasil' && cara(akunAda(akun)) === 'manual')[0];
        if (h) return { langkah: 'hasil', id: h.id, sesi: h.sesi.id, url: h.sesi.url };
      }
      if (jenis === 'hasil') { jalan = null; return { selesai: true, teks: '' }; }
      if (jenis !== 'lama') { const r = gudang.berikut(akun, mulai, jenis === 'toko'); if (r) return r; }
      if (jenis === 'toko') { jalan = null; await tg.lapor(ringkasToko(akun)); return { selesai: true, teks: 'Produk dan aturan toko sudah dibaca.' }; }
      const p = d.program.find(p => p.akun === akun && p.pantau && (p.dipindai || 0) < mulai);
      if (p) return { langkah: 'program', id: p.id, url: DASAR + p.campaignId };
      const sudah = d.sesi.filter(s => s.akun === akun && (s.dicek || 0) >= mulai).length;
      const antre = d.sesi.filter(s => s.akun === akun && (s.dicek || 0) < mulai && perlu(s)).sort((a, b) => !!b.paksa - !!a.paksa || a.sampai - b.sampai);
      if (antre.length && sudah < d.atur.maks) return { langkah: 'sesi', id: antre[0].id, url: antre[0].url };
      const kata = sudah + ' sesi dicek' + (antre.length ? ', ' + antre.length + ' lagi menyusul' : '') + '.';
      jalan = null; tutupCari(akun, kata); await laporkan(akun, mulai, '');
      return { selesai: true, lagi: antre.length > 0, teks: kata };
    }
  };

  return {
    kunciCocok(k) { const a = Buffer.from(String(k || '')), b = Buffer.from(d.kunci); return a.length === b.length && crypto.timingSafeEqual(a, b); },
    kerja: (aksi, b) => { if (!Object.hasOwn(kerja, aksi) || aksi === 'langkah') throw salah('Tidak ada.', 404); return kerja[aksi](b); },
    status: () => ({
      kunci: d.kunci, atur: d.atur, batasAtur: ATUR, proses: daftarProses(),
      akun: Object.entries(d.akun).map(([nama, x]) => ({ nama, tokoId: x.tokoId, dilihat: x.dilihat, cari: x.cari, diam: !!x.diam, cara: cara(x), minta: diminta(x), jalan: !!jalan && jalan.akun === nama && Date.now() - jalan.t < 6 * 60e3 })),
      program: d.program.map(p => ({ id: p.id, nama: p.nama, akun: p.akun, pantau: p.pantau, sepi: !p.pantau && d.sesi.some(s => program(s) === p && s.hasil) && !d.sesi.some(s => program(s) === p && s.hasil && s.hasil.variasi), dipindai: p.dipindai, galat: p.galat })),
      sesi: d.sesi.filter(s => s.bisa && s.sampai && s.sampai > Date.now()).sort((a, b) => a.sampai - b.sampai).map(s => ({
        id: s.id, nama: s.nama, sampai: s.sampai, akun: s.akun, tokoId: (akunAda(s.akun) || {}).tokoId, jenis: jenisSesi(s), dicek: s.dicek, galat: s.galat, paksa: !!s.paksa, ada: !!s.namaFile,
        hasil: s.hasil && { ...s.hasil, tanpaHpp: s.hasil.tanpaHpp.length }, usulan: tg.usulanSesi(s.id)
      }))
    }),
    pasangkan({ akun, tokoId }) {
      const x = akunAda(akun);
      if (!x || (tokoId && !ambilData().toko.some(t => t.id === tokoId))) throw salah('Akun atau toko tidak dikenali.');
      x.tokoId = tokoId || null; simpan();
    },
    pantau({ id, pantau }) { const p = d.program.find(x => x.id === id); if (!p) throw salah('Program tidak dikenali.'); p.pantau = !!pantau; if (pantau) p.tetap = true; delete p.sepi; simpan(); },
    cara({ akun, cara }) { const x = akunAda(akun); if (!x || !['otomatis', 'manual'].includes(cara)) throw salah('Akun tidak dikenali.'); x.cara = cara; simpan(); },
    minta,
    toko(id) { const a = akunToko(id); return { akun: a || null, ...(a ? gudang.info(a) : { produk: null, riset: null, galat: {} }) }; },
    async hitung(id) {
      const s = d.sesi.find(x => x.id === id), t = s && tokoDari(s.akun), f = t && this.excel(id);
      if (!f) throw salah('Hitungan sesi ini belum ada. Jalankan pencarian campaign dulu.');
      return { sesi: s, tokoId: t.id, jenis: jenisSesi(s), file: f.isi, namaFile: f.nama, barang: await tg.hitung(t.id, jenisSesi(s), f.isi) };
    },
    ulangi({ id }) { const s = d.sesi.find(x => x.id === id); if (!s) throw salah('Sesi tidak dikenali.'); s.paksa = true; simpan(); },
    atur({ nama, nilai }) {
      const x = Object.hasOwn(ATUR, nama) && ATUR[nama]; if (!x || !Number.isInteger(nilai) || nilai < x[1] || nilai > x[2]) throw salah('Isi angka bulat' + (x ? ' ' + x[1] + ' sampai ' + x[2] : '') + '.');
      d.atur[nama] = nilai; simpan();
    },
    excel(id) { const s = d.sesi.find(x => x.id === id); return s && s.namaFile && fs.existsSync(fileSesi(id)) ? { nama: s.namaFile, isi: fs.readFileSync(fileSesi(id)) } : null; },
    gantiKunci() { d.kunci = kunciBaru(); simpan(); },
    // Sesi tujuan sebuah usulan, diperiksa ulang di sini.
    untukUsul(id, tokoId, batas, namaFile) {
      const s = d.sesi.find(x => x.id === id);
      if (!s) throw salah('Sesi Shopee tidak dikenali. Buka lagi halaman sesinya di Chrome.');
      if ((akunAda(s.akun) || {}).tokoId !== tokoId) throw salah('Sesi itu milik toko lain.');
      if (!s.sampai || batas >= s.sampai) throw salah('Batas jawaban harus sebelum nominasi Shopee ditutup.');
      const asal = /^(\d{9,20})_/.exec(String(namaFile || '')); // Shopee menaruh ID sesi di awal nama file
      if (asal && asal[1] !== id.slice(id.lastIndexOf('/') + 1)) throw salah('File Excel ini berasal dari sesi lain. Pilih sesi yang sesuai.');
      return { id: s.id, url: s.url, nama: s.nama, akun: s.akun, sampai: s.sampai };
    }
  };
};
