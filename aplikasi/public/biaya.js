// Aturan biaya Shopee (Non-Star, Star, Star+) dan hitungan untung.
// Sumber: Pusat Edukasi Penjual Shopee, dicek 22 Desember 2026.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Biaya = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const DICEK = '22 Desember 2026';
  const EDU = 'https://seller.shopee.co.id/edu/article/';

  // Tarif Gratis Ongkir XTRA per 1 Desember 2026, kelompok A sampai H.
  const GOX = {
    biasa: { A: 1.5, B: 5, C: 6.5, D: 8.5, E: 9, F: 9.5, G: 10.5, H: 11 },
    khusus: { A: 3.5, B: 7, C: 8.5, D: 10.5, E: 11, F: 11.5, G: 12.5, H: 13 }
  };

  // [admin %, kelompok GOX, pengecualian per L3]. Kalau satu L2 punya beberapa tarif
  // dan L3-nya tidak dikenali, dipakai tarif yang lebih tinggi supaya hitungan tidak terlalu optimis.
  const KATEGORI = {
    'Kesehatan': {
      'Obat-obatan & Alat Kesehatan': [9.5, 'E'],
      'Perawatan Diri': [9.5, 'E', { 'Hand Sanitizer': [10, 'E'], 'Popok Dewasa': [9.5, 'D'], 'Perawatan Mata': [9.5, 'H'] }],
      'Kesehatan Seksual': [9, 'D'],
      'Suplemen Makanan': [9, 'E'],
      'Kesehatan Lainnya': [9, 'E']
    },
    'Perawatan & Kecantikan': { '*': [8.25, 'D'] },
    'Makanan & Minuman': {
      'Makanan Ringan': [10, 'E', { 'Permen': [9.5, 'E'], 'Cokelat': [9.5, 'E'] }],
      'Bahan Pokok': [9.5, 'E'],
      'Minuman': [9.5, 'E'],
      'Minuman Alkohol': [9.5, 'E'],
      'Set Hadiah & Hampers': [9.5, 'E'],
      'Makanan Instan': [9, 'E'],
      'Roti & Kue': [9, 'E'],
      'Susu & Olahan': [8.25, 'E', { 'Es Krim': [6.75, 'E'], 'Telur': [6.5, 'E'] }],
      'Bahan Baking': [6.75, 'E'],
      'Kebutuhan Memasak': [6.75, 'E'],
      'Makanan Segar & Beku': [6.75, 'E'],
      'Menu Sarapan': [6.75, 'E'],
      'Makanan & Minuman Lainnya': [9.5, 'E']
    },
    'Ibu & Bayi': {
      'Mainan': [10, 'H', { 'Boneka & Mainan Boneka': [8.25, 'H'], 'Boneka & Aksesoris': [8.25, 'H'], 'Mainan Bayi & Anak': [8.25, 'H'] }],
      'Keamanan Bayi': [9.5, 'D'],
      'Kesehatan Kehamilan': [9.5, 'D'],
      'Perlengkapan Ibu Hamil': [9.5, 'D'],
      'Perlengkapan Makan Bayi': [9.5, 'D'],
      'Perlengkapan Travelling Bayi': [9.5, 'D'],
      'Popok & Pispot': [9.5, 'D'],
      'Kamar Bayi': [8.25, 'D'],
      'Kesehatan Bayi': [8.25, 'D', { 'Vitamin & Suplemen Bayi': [6.5, 'D'] }],
      'Perlengkapan Mandi': [8.25, 'D'],
      'Set & Paket Hadiah': [8.25, 'D'],
      'Susu Formula & Makanan Bayi': [6.75, 'D'],
      'Ibu & Bayi Lainnya': [8.25, 'H']
    }
  };
  const TIDAK_DIKENAL = [10, 'H'];

  const TARIF = {
    prosesPesanan: 1250,
    goxMaks: 60000, goxMaksKhusus: 80000,
    promoXtra: 4.5, promoXtraMaks: 60000,
    promoXtraPlus: 6.5, promoXtraPlusMaks: 80000,
    liveVideo: 3, liveVideoDenganPromo: 2, liveVideoMaks: 20000,
    preOrder: 3,
    hematKirim: 520,
    pph: 0.5,
    ppnKomisi: 11
  };

  const PENGATURAN = {
    kemasan: 1000,
    untungPersen: 10,
    untungRupiah: 2000,
    stokPromo: 10,
    batasBeli: 2,
    gratisOngkir: true,
    promo: 'plus',          // tidak | xtra | plus
    live: true,
    video: true,
    hematKirim: false,
    preOrder: false,
    pph: true,
    affiliate: 10,          // persen komisi
    voucher: 0,             // persen harga, ditanggung penjual
    iklan: 0,               // persen harga, dipakai kalau tidak dibaca dari toko
    iklanDari: 'semua',     // semua (biaya iklan : semua penjualan) | iklan (: penjualan dari iklan) | manual
    dasar: 'affiliate',     // affiliate | normal
    mode: 'tanya',          // simulasi | tanya | otomatis
    maksHari: 20,           // variasi per hari yang boleh disetujui otomatis
    aturan: 'otomatis',     // otomatis (dari riset toko) | manual
    voucherPakai: [],       // kode voucher berjalan yang dipilih pengguna untuk ikut dihitung
    tarif: { ...TARIF }
  };

  // Pembagian diskon campaign. Dukungan Shopee tidak mengurangi uang penjual.
  const CAMPAIGN = {
    vipPuncak: { nama: 'Promosi VIP, hari puncak (tgl 15, 25, tanggal kembar)', penjualMin: 6, shopee: 4, stokMin: 5, batasMaks: 2, sumber: 'https://help.shopee.co.id/portal/4/article/203470' },
    vipReguler: { nama: 'Promosi VIP, hari biasa', penjualMin: 4, shopee: 1, stokMin: 5, batasMaks: 2, sumber: 'https://help.shopee.co.id/portal/4/article/203470' },
    vipReguler3: { nama: 'Promosi VIP, dukungan Shopee sampai 3%', penjualMin: 2, shopee: 3, stokMin: 5, batasMaks: 2, sumber: 'https://seller.shopee.co.id/edu/article/28075' },
    lain: { nama: 'Campaign lain (dukungan Shopee tidak diketahui)', penjualMin: 0, shopee: 0, stokMin: 1, batasMaks: 0, sumber: '' }
  };

  function tarifKategori(l1, l2, l3) {
    const grup = KATEGORI[l1];
    const baris = grup && (grup[l2] || grup['*']);
    if (!baris) return { admin: TIDAK_DIKENAL[0], gox: TIDAK_DIKENAL[1], dikenal: false };
    const khusus = baris[2] && baris[2][l3];
    const pakai = khusus || baris;
    return { admin: pakai[0], gox: pakai[1], dikenal: true };
  }

  const kunciVoucher = v => v.kode || v.nama;
  // Aturan yang berlaku: hasil riset toko kalau modenya otomatis, selain itu isian pengguna.
  function aturToko(atur, riset) {
    const a = { ...PENGATURAN, ...atur, tarif: { ...TARIF, ...(atur || {}).tarif } };
    if (a.aturan !== 'otomatis' || !riset) return a;
    if (riset.biaya) {
      const ikut = re => riset.biaya.daftar.find(p => p.aktif && re.test(p.nama));
      const plus = ikut(/^Promo XTRA\s*\+/i), xtra = ikut(/^Promo XTRA$/i), tarif = p => { const m = /^(\d+(?:,\d+)?)%/.exec(p.biaya); return m ? +m[1].replace(',', '.') : null; };
      a.gratisOngkir = !!ikut(/^Gratis Ongkir XTRA/i); a.promo = plus ? 'plus' : xtra ? 'xtra' : 'tidak'; a.live = !!ikut(/Live XTRA/i); a.video = !!ikut(/Video XTRA/i);
      if (plus && tarif(plus)) a.tarif.promoXtraPlus = tarif(plus); if (xtra && tarif(xtra)) a.tarif.promoXtra = tarif(xtra);
    }
    const hemat = riset.biaya && riset.biaya.daftar.some(p => p.aktif && /Hemat Biaya Kirim/i.test(p.nama));
    if (hemat || (riset.hemat && riset.hemat.aktif != null)) a.hematKirim = !!hemat || riset.hemat.aktif;
    if (riset.affiliate) { a.affiliate = riset.affiliate.umum; a.komisi = riset.affiliate; }
    const ik = persenIklan(riset); if (ik && a.iklanDari !== 'manual') { const n = ik[a.iklanDari] ?? ik.iklan ?? ik.semua; if (n != null) a.iklan = n; }
    if (riset.voucher) { a.voucher = 0; a.vouchers = riset.voucher.daftar.filter(v => a.voucherPakai.includes(kunciVoucher(v))); }
    return a;
  }
  // Biaya iklan dibagi penjualan pada 30 hari yang sama. null kalau belum terbaca atau tidak ada pembaginya.
  function persenIklan(riset) {
    const i = riset && riset.iklan, o = riset && riset.omzet; if (!i) return null;
    const bagi = n => !i.biaya ? 0 : n > 0 ? Math.min(99, Math.round(i.biaya / n * 1000) / 10) : null;
    return { biaya: i.biaya, omzet: o ? o.total : null, omzetIklan: i.penjualan, semua: o || !i.biaya ? bagi(o && o.total) : null, iklan: bagi(i.penjualan) };
  }
  // Komisi per produk. Produk di luar daftar komisi yang terbaca lengkap berarti tidak memberi komisi.
  const komisiProduk = (a, pid) => a.komisi && pid && pid in a.komisi.persen ? a.komisi.persen[pid] : a.komisi && pid && a.komisi.lengkap ? 0 : a.affiliate;
  // Pembeli hanya bisa memakai satu voucher toko per pesanan, jadi dipakai yang nilainya terbesar.
  function voucherTerbesar(a, harga, pid) {
    let hasil = null; const kini = Date.now();
    for (const v of a.vouchers || []) {
      if (v.min > harga || (v.sampai && v.sampai < kini) || (v.produk && !v.produk.includes(pid))) continue;
      const nilai = Math.min(harga, v.nilai || persen(harga, v.persen, v.maks));
      if (nilai > (hasil ? hasil.nilai : 0)) hasil = { nama: v.nama, tipe: v.tipe, nilai };
    }
    return hasil;
  }

  const persen = (dasar, p, maks) => {
    const n = Math.round(dasar * p / 100);
    return maks ? Math.min(n, maks) : n;
  };

  // Satu pesanan berisi satu barang: keadaan paling berat untuk biaya per pesanan.
  function hitung(harga, hpp, kategori, atur, opsi) {
    const o = opsi || {};
    const t = { ...TARIF, ...(atur.tarif || {}) };
    const k = tarifKategori(...kategori);
    const voucher = persen(harga, atur.voucher), vt = o.berat ? voucherTerbesar(atur, harga, o.pid) : null;
    const dasar = Math.max(0, harga - voucher - (vt ? vt.nilai : 0));
    const pos = [];
    const tambah = (grup, nama, ket, nilai, sumber) => { if (nilai > 0) pos.push({ grup, nama, ket: ket.replace(/(\d)\.(\d)/g, '$1,$2'), nilai, sumber }); };

    tambah('penjual', 'Voucher tokomu', atur.voucher + '% harga', voucher);
    tambah('wajib', 'Biaya administrasi', k.admin + '%' + (k.dikenal ? '' : ', tarif tertinggi karena kategori belum dikenal'), persen(dasar, k.admin), EDU + '15965');
    tambah('wajib', 'Biaya proses pesanan', 'tetap, per pesanan', t.prosesPesanan, EDU + '3489');
    if (atur.pph) tambah('wajib', 'PPh Pasal 22', t.pph + '%', persen(dasar, t.pph), EDU + '27810');
    if (atur.gratisOngkir) {
      const g = GOX[o.khusus ? 'khusus' : 'biasa'][k.gox];
      tambah('program', 'Gratis Ongkir XTRA', g + '%', persen(dasar, g, o.khusus ? t.goxMaksKhusus : t.goxMaks), EDU + '27684');
    }
    if (atur.promo === 'plus') tambah('program', 'Promo XTRA+', t.promoXtraPlus + '%', persen(dasar, t.promoXtraPlus, t.promoXtraPlusMaks), EDU + '3489');
    if (atur.promo === 'xtra') tambah('program', 'Promo XTRA', t.promoXtra + '%', persen(dasar, t.promoXtra, t.promoXtraMaks), EDU + '18196');
    if (atur.hematKirim) tambah('program', 'Hemat Biaya Kirim', 'tetap, per pesanan', t.hematKirim, EDU + '27904');
    if (atur.preOrder) tambah('program', 'Pre-order', t.preOrder + '%', persen(dasar, t.preOrder), EDU + '3489');
    if (o.berat) {
      if (atur.live || atur.video) {
        const p = atur.promo === 'tidak' ? t.liveVideo : t.liveVideoDenganPromo;
        const nama = atur.live && atur.video ? 'Live atau Video XTRA' : atur.live ? 'Live XTRA' : 'Video XTRA';
        tambah('kadang', nama, p + '%', persen(dasar, p, t.liveVideoMaks), EDU + '3489');
      }
      const km = komisiProduk(atur, o.pid);
      tambah('kadang', 'Komisi affiliate', km + '% + PPN ' + t.ppnKomisi + '%', Math.round(dasar * km / 100 * (1 + t.ppnKomisi / 100)), EDU + '11239');
      if (vt) tambah('voucher', 'Voucher "' + vt.nama + '"', vt.tipe, vt.nilai);
    }
    tambah('toko', 'Kemasan', 'per pesanan', atur.kemasan);
    tambah('toko', 'Biaya iklan', 'rata-rata ' + atur.iklan + '%', persen(harga, atur.iklan));

    const jumlah = g => pos.filter(p => g.includes(p.grup)).reduce((a, p) => a + p.nilai, 0);
    const shopee = jumlah(['wajib', 'program', 'kadang']);
    const total = jumlah(['penjual', 'wajib', 'program', 'kadang', 'toko', 'voucher']);
    const untung = hpp == null ? null : harga - total - hpp;
    return { harga, pos, shopee, total, untung, persen: untung == null ? null : untung / harga * 100, kategoriDikenal: k.dikenal, voucher: vt };
  }

  const lolos = (h, atur) => h.untung >= Math.max(atur.untungRupiah, h.harga * atur.untungPersen / 100);

  // Harga terendah yang masih memenuhi untung minimal.
  function hargaAman(hpp, kategori, atur, opsi) {
    if (hpp == null) return null;
    let lo = 1, hi = 100000000;
    if (!lolos(hitung(hi, hpp, kategori, atur, opsi), atur)) return null;
    while (lo < hi) {
      const m = Math.floor((lo + hi) / 2);
      if (lolos(hitung(m, hpp, kategori, atur, opsi), atur)) hi = m; else lo = m + 1;
    }
    return lo;
  }

  const rp = n => (n < 0 ? '−' : '') + 'Rp' + Math.abs(Math.round(n)).toLocaleString('id-ID');

  // v: {harga, hargaSekarang, stok, kategori}; modal: {hpp, contoh, yakin}; khusus: aturan per variasi
  function putuskan(v, modal, atur, campaign, khusus) {
    const x = khusus || {};
    const hpp = modal ? modal.hpp : null;
    const opsi = { khusus: !!x.ukuranKhusus, pid: v.kodeProduk };
    const normal = hitung(v.harga, hpp, v.kategori, atur, opsi);
    const berat = hitung(v.harga, hpp, v.kategori, atur, { ...opsi, berat: true });
    const sekarang = v.hargaSekarang ? hitung(v.hargaSekarang, hpp, v.kategori, atur, opsi) : null;
    const pakaiBerat = atur.dasar === 'affiliate';
    const aman = hargaAman(hpp, v.kategori, atur, { ...opsi, berat: pakaiBerat });
    const mauStok = x.stok != null ? x.stok : atur.stokPromo;
    // Stok yang benar-benar ditulis: dipaskan ke syarat Shopee kalau pengguna tetap mencentang variasi ini.
    const stok = Number.isInteger(mauStok) ? Math.min(v.stok, Math.max(mauStok, campaign.stokMin)) : campaign.stokMin;
    let batas = x.batas != null ? x.batas : atur.batasBeli;
    if (campaign.batasMaks && (batas === 0 || batas > campaign.batasMaks)) batas = campaign.batasMaks;

    const alasan = [];
    let status = 'cocok';
    const cek = a => { if (status !== 'lewati') status = 'cek'; alasan.push(a); };
    const lewati = a => { status = 'lewati'; alasan.push(a); };

    if (!(v.harga > 0)) lewati('harga campaign kosong');
    if (hpp == null) cek('HPP belum dipilih');
    else {
      if (!lolos(normal, atur)) lewati(normal.untung < 0 ? 'rugi ' + rp(-normal.untung) + ' per pesanan' : 'untung cuma ' + rp(normal.untung) + ' (' + normal.persen.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%), di bawah batasmu');
      else if (!lolos(berat, atur)) {
        const teks = (berat.untung < 0 ? 'rugi ' + rp(-berat.untung) + ' kalau terjual lewat affiliate' : 'untung tinggal ' + rp(berat.untung) + ' kalau lewat affiliate') + (berat.voucher ? ' dan memakai voucher ' + berat.voucher.nama : '');
        if (pakaiBerat) cek(teks); else alasan.push(teks);
      }
      if (modal.contoh) cek('HPP masih contoh');
      if (!modal.yakin) cek('pasangan HPP perlu dipastikan');
    }
    if (!normal.kategoriDikenal) cek('tarif kategori belum dikenal');
    // Yang tidak cocok tetap boleh dicentang pengguna. Terkunci hanya kalau memang tidak bisa didaftarkan.
    const kunci = hpp == null ? 'HPP belum dipilih' : !(v.harga > 0) ? 'harga campaign kosong' : v.stok < campaign.stokMin ? 'stok ' + v.stok + ', Shopee minta minimal ' + campaign.stokMin : '';
    const pas = kunci || stok === mauStok ? '' : ' (kalau dicentang, ditulis ' + stok + ')';
    if (!Number.isInteger(mauStok) || mauStok < campaign.stokMin) lewati('stok promo ' + mauStok + ', minimal ' + campaign.stokMin + pas);
    else if (v.stok < mauStok) lewati('stok ' + v.stok + ', kurang dari stok promo ' + mauStok + pas);

    return { status, alasan, normal, berat, sekarang, aman, stok, batas, kunci, bolehPilih: !kunci };
  }

  // Berapa kali HPP satu produk dipakai dalam variasi ini, misalnya "Beli 2 Dapat 3" = 3.
  // null kalau tulisannya tidak jelas, supaya tidak ditebak.
  const SATUAN = '(?:pcs|pc|box|pack|botol|tube|buah)';
  function isiTeks(s) {
    s = String(s || '').toLowerCase();
    const beli = /beli\s*(\d+)\s*(?:gratis|free|dap[ae]t)\s*(\d+)/.exec(s); if (beli) return /gratis|free/.test(beli[0]) ? +beli[1] + +beli[2] : +beli[2];
    if (/free|bonus|gratis|random|campur|mix|\d+\s*(?:rasa|varian)/.test(s)) return null;
    const n = new Set([...s.matchAll(new RegExp('(\\d+)[\\s-]*' + SATUAN + '\\b|\\b(?:isi|beli|pack)\\s*(\\d+)\\b', 'g'))].map(m => +(m[1] || m[2])));
    return n.size > 1 ? null : n.size ? [...n][0] : 0; // 0 = tidak disebut
  }
  function pengali(v, namaHpp) {
    let n = isiTeks(v.variasi); if (n === 0) n = isiTeks(v.nama);
    const isi = isiTeks(namaHpp);
    if (n == null || isi == null) return null;
    const k = (n || 1) / (isi || 1);
    return Number.isInteger(k) && k > 0 ? k : null;
  }

  return { pengali, aturToko, persenIklan, kunciVoucher, DICEK, EDU, GOX, KATEGORI, TARIF, PENGATURAN, CAMPAIGN, tarifKategori, hitung, hargaAman, putuskan, rp };
});
