// Data toko yang dibaca ekstensi: daftar produk dan hasil riset aturan (program, komisi, voucher).
const fs = require('fs'), path = require('path');
const salah = (pesan, kode = 400) => Object.assign(new Error(pesan), { kode });
const teks = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const angka = (n, maks = 1e10) => { n = Number(n); return Number.isFinite(n) && n >= 0 && n <= maks ? n : null; };
const kode = n => { n = String(n ?? ''); return /^\d{1,20}$/.test(n) ? n : null; };
const PORTAL = 'https://seller.shopee.co.id/portal/', PER_HALAMAN = 48, MAKS_HALAMAN = 40, SEGAR = 20 * 36e5;

const LANGKAH = {
  produk: { nama: 'daftar produk', url: PORTAL + 'product/list/live/all?page=1&size=' + PER_HALAMAN },
  biaya: { nama: 'program toko', url: PORTAL + 'seller-programmes/program-management' },
  hemat: { nama: 'Hemat Biaya Kirim', url: PORTAL + 'seller-programmes/sfi' },
  affiliate: { nama: 'komisi affiliate', url: PORTAL + 'web-seller-affiliate/open_campaign' },
  voucher: { nama: 'voucher toko', url: PORTAL + 'marketing/vouchers/list' },
  omzet: { nama: 'penjualan 30 hari', url: 'https://seller.shopee.co.id/datacenter/overview' },
  iklan: { nama: 'biaya iklan', get url() { const [a, b] = bulanLalu(); return PORTAL + 'marketing/pas/index?type=new_cpc_homepage&view_mode=classic&from=' + a + '&to=' + b + '&group=custom'; } }
};
// 30 hari yang berakhir kemarin (WIB), sama dengan pilihan "30 hari sebelumnya" di Performa Toko.
const bulanLalu = () => { const nol = Math.floor((Date.now() / 1000 + 7 * 3600) / 86400) * 86400 - 7 * 3600; return [nol - 30 * 86400, nol - 1]; };

module.exports = function buatToko(folder) {
  const F = path.join(folder, 'toko.json');
  let d = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { akun: {} };
  const simpan = () => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(F + '.baru', JSON.stringify(d)); fs.renameSync(F + '.baru', F); };
  const punya = a => Object.hasOwn(d.akun, a) ? d.akun[a] : null;
  const milik = a => punya(a) || (d.akun[a] = { produk: null, riset: {}, coba: {}, galat: {} });
  // Versi 1.3.0 bisa menyimpan komisi kosong karena membaca terlalu cepat. Hasil itu dibuang supaya dibaca ulang.
  for (const x of Object.values(d.akun)) { const a = x.riset.affiliate; if (a && !a.kosong && !Object.keys(a.persen).length) { delete x.riset.affiliate; delete x.coba.affiliate; } }
  const sementara = new Map(); // akun -> halaman produk yang sudah terkumpul

  const bersihkan = {
    biaya: b => ({
      daftar: (Array.isArray(b.program) ? b.program : []).slice(0, 30).map(p => ({ nama: teks(p.nama, 60), status: teks(p.status, 40), aktif: !!p.aktif, biaya: teks(p.biaya, 80), sejak: teks(p.sejak, 40) })).filter(p => p.nama)
    }),
    hemat: b => ({ aktif: typeof b.aktif === 'boolean' ? b.aktif : null }),
    affiliate: b => {
      const persen = {};
      for (const [id, p] of Object.entries(b.persen || {}).slice(0, 5000)) if (kode(id) && angka(p, 100) != null) persen[id] = angka(p, 100);
      return { persen, lengkap: !!b.lengkap, kosong: !!b.kosong };
    },
    omzet: b => { const total = angka(b.total, 1e13); if (total == null) throw salah('Total penjualan tidak terbaca.'); return { total }; },
    iklan: b => { const biaya = angka(b.biaya, 1e12), penjualan = angka(b.penjualan, 1e13); if (biaya == null || penjualan == null) throw salah('Biaya iklan tidak terbaca.'); return { biaya: Math.round(biaya), penjualan: Math.round(penjualan), dari: angka(b.dari, 1e11), sampai: angka(b.sampai, 1e11), lengkap: !!b.lengkap }; },
    voucher: b => ({
      lengkap: !!b.lengkap,
      daftar: (Array.isArray(b.voucher) ? b.voucher : []).slice(0, 200).map(v => ({
        nama: teks(v.nama, 60), kode: teks(v.kode, 40), tipe: teks(v.tipe, 40) || 'Voucher', nilai: angka(v.nilai) || 0, persen: angka(v.persen, 100) || 0, maks: angka(v.maks) || 0, min: angka(v.min) || 0,
        mulai: angka(v.mulai, 1e14) || 0, sampai: angka(v.sampai, 1e14) || 0, produk: Array.isArray(v.produk) ? v.produk.map(kode).filter(Boolean).slice(0, 2000) : null
      }))
    })
  };

  return {
    LANGKAH,
    // Langkah riset berikutnya untuk satu pencarian. Tiap langkah dicoba sekali saja per pencarian.
    berikut(akun, mulai, paksa) {
      const x = milik(akun);
      for (const [j, l] of Object.entries(LANGKAH)) {
        const s = sementara.get(akun);
        if (j === 'produk' && s && s.lanjut) return { langkah: j, id: j, url: l.url.replace('page=1', 'page=' + (s.hal + 1)) };
        if ((x.coba[j] || 0) >= mulai) continue;
        const t = j === 'produk' ? x.produk && x.produk.t : x.riset[j] && x.riset[j].t;
        if (paksa || !t || t < Date.now() - SEGAR) return { langkah: j, id: j, url: l.url };
      }
      return null;
    },
    // Berapa langkah lagi yang akan dibuka, untuk menghitung progres.
    sisa(akun, mulai, paksa) {
      const x = milik(akun);
      return Object.keys(LANGKAH).filter(j => { const t = j === 'produk' ? x.produk && x.produk.t : x.riset[j] && x.riset[j].t; return (x.coba[j] || 0) < mulai && (paksa || !t || t < Date.now() - SEGAR); }).length;
    },
    selesai(akun, j, galat) {
      if (!Object.hasOwn(LANGKAH, j)) return;
      const x = milik(akun), s = sementara.get(akun);
      if (galat) x.galat[j] = galat; else delete x.galat[j];
      if (j === 'produk' && s && s.lanjut && !galat) return;
      if (j === 'produk') sementara.delete(akun);
      x.coba[j] = Date.now(); simpan();
    },
    katalog(akun, b) {
      const hal = angka(b.hal, MAKS_HALAMAN), total = angka(b.total, 1e6);
      if (!hal || total == null || !Array.isArray(b.produk)) throw salah('Daftar produk tidak terbaca.');
      let s = sementara.get(akun); if (hal === 1 || !s) { s = { isi: new Map() }; sementara.set(akun, s); }
      const lama = s.isi.size;
      for (const p of b.produk.slice(0, 200)) {
        const id = kode(p.id); if (!id) continue;
        s.isi.set(id, { id, nama: teks(p.nama, 200), gambar: /^[\w-]{10,80}$/.test(p.gambar) ? p.gambar : '', variasi: (Array.isArray(p.variasi) ? p.variasi : []).slice(0, 100).map(v => ({ kode: kode(v.kode), nama: teks(v.nama, 100), sku: teks(v.sku, 100), harga: angka(v.harga), promo: angka(v.promo), stok: angka(v.stok) || 0 })).filter(v => v.kode) });
      }
      s.hal = hal; s.lanjut = s.isi.size < total && s.isi.size > lama && hal < MAKS_HALAMAN;
      if (!s.lanjut) { milik(akun).produk = { t: Date.now(), total, lengkap: s.isi.size >= total, daftar: [...s.isi.values()] }; simpan(); }
      return { lanjut: s.lanjut };
    },
    riset(akun, j, isi) {
      if (!Object.hasOwn(bersihkan, j)) throw salah('Riset tidak dikenali.');
      milik(akun).riset[j] = { t: Date.now(), ...bersihkan[j](isi || {}) }; simpan(); return {};
    },
    ada: akun => { const x = punya(akun); return !!x && Object.keys(x.coba).length > 0; },
    info(akun) {
      const x = punya(akun); if (!x) return { produk: null, riset: null, galat: {} };
      const riset = Object.keys(x.riset).length ? structuredClone(x.riset) : null, a = riset && riset.affiliate;
      if (a) { // komisi tertinggi di antara produk yang sedang dijual
        const jual = x.produk ? x.produk.daftar.map(p => a.persen[p.id]).filter(n => n != null) : [];
        a.umum = Math.max(0, ...(jual.length ? jual : Object.values(a.persen)));
      }
      return { produk: x.produk, riset, galat: x.galat };
    }
  };
};
