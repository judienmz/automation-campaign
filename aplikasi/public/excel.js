// Membaca dan menulis file Excel "Daftar Produk" dari Shopee tanpa pustaka luar.
// Isi file asli dipertahankan; hanya baris terpilih dan tiga kolom isian yang berubah.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Excel = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const enc = new TextEncoder(), dec = new TextDecoder('utf-8');
  const MAKS_ISI = 200 * 1024 * 1024;

  async function pompa(bytes, stream) {
    const r = new Blob([bytes]).stream().pipeThrough(stream).getReader();
    const bagian = []; let n = 0;
    for (;;) {
      const { done, value } = await r.read();
      if (done) break;
      n += value.length;
      if (n > MAKS_ISI) throw new Error('Isi file terlalu besar.');
      bagian.push(value);
    }
    const out = new Uint8Array(n); let p = 0;
    for (const b of bagian) { out.set(b, p); p += b.length; }
    return out;
  }

  async function bukaZip(buf) {
    const u = new Uint8Array(buf), d = new DataView(u.buffer, u.byteOffset, u.byteLength);
    let e = u.length - 22;
    while (e >= 0 && d.getUint32(e, true) !== 0x06054b50) e--;
    if (e < 0) throw new Error('Ini bukan file .xlsx yang utuh.');
    const jumlah = d.getUint16(e + 10, true); let p = d.getUint32(e + 16, true);
    const isi = new Map();
    for (let i = 0; i < jumlah; i++) {
      if (d.getUint32(p, true) !== 0x02014b50) throw new Error('File .xlsx rusak.');
      const metode = d.getUint16(p + 10, true), ukuran = d.getUint32(p + 20, true);
      const a = d.getUint16(p + 28, true), b = d.getUint16(p + 30, true), c = d.getUint16(p + 32, true), lokal = d.getUint32(p + 42, true);
      const nama = dec.decode(u.subarray(p + 46, p + 46 + a));
      const mulai = lokal + 30 + d.getUint16(lokal + 26, true) + d.getUint16(lokal + 28, true);
      const data = u.subarray(mulai, mulai + ukuran);
      if (!nama.endsWith('/')) isi.set(nama, metode === 0 ? data.slice() : metode === 8 ? await pompa(data, new DecompressionStream('deflate-raw')) : null);
      p += 46 + a + b + c;
    }
    return isi;
  }

  let tabel;
  function crc(u) {
    if (!tabel) tabel = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
    let c = 0xffffffff;
    for (const x of u) c = tabel[(c ^ x) & 255] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  async function buatZip(isi) {
    const potong = [], pusat = []; let pos = 0;
    for (const [nama, data] of isi) {
      const n = enc.encode(nama), padat = await pompa(data, new CompressionStream('deflate-raw')), c = crc(data);
      const kepala = (pusatkah) => {
        const h = new DataView(new ArrayBuffer(pusatkah ? 46 : 30)); let q = 0;
        const s = v => { h.setUint16(q, v, true); q += 2; }, l = v => { h.setUint32(q, v, true); q += 4; };
        l(pusatkah ? 0x02014b50 : 0x04034b50); if (pusatkah) s(20);
        s(20); s(0x0800); s(8); s(0); s(0x21); l(c); l(padat.length); l(data.length); s(n.length); s(0);
        if (pusatkah) { s(0); s(0); s(0); l(0); l(pos); }
        return new Uint8Array(h.buffer);
      };
      pusat.push(kepala(true), n);
      const k = kepala(false);
      potong.push(k, n, padat); pos += k.length + n.length + padat.length;
    }
    const ukuran = pusat.reduce((a, b) => a + b.length, 0);
    const z = new DataView(new ArrayBuffer(22));
    z.setUint32(0, 0x06054b50, true); z.setUint16(8, isi.size, true); z.setUint16(10, isi.size, true);
    z.setUint32(12, ukuran, true); z.setUint32(16, pos, true);
    const semua = [...potong, ...pusat, new Uint8Array(z.buffer)];
    const out = new Uint8Array(semua.reduce((a, b) => a + b.length, 0)); let q = 0;
    for (const b of semua) { out.set(b, q); q += b.length; }
    return out;
  }

  const buka = s => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (_, e) =>
    e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : +e.slice(1)) : { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[e.toLowerCase()]);
  const teks = x => [...x.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => buka(m[1])).join('');
  const RE_BARIS = /<row\b[^>]*?(?:\/>|>[\s\S]*?<\/row>)/g;
  const RE_SEL = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
  const attr = (s, n) => { const m = s.match(new RegExp('\\b' + n + '="([^"]*)"')); return m ? m[1] : null; };

  function isiSel(at, dalam, bersama) {
    if (dalam == null) return '';
    const t = attr(at, 't');
    if (t === 'inlineStr') return teks(dalam);
    const v = dalam.match(/<v>([\s\S]*?)<\/v>/);
    if (!v) return '';
    return t === 's' ? (bersama[+v[1]] ?? '') : buka(v[1]);
  }

  const angka = s => { const n = Number(String(s).trim()); return s !== '' && Number.isFinite(n) ? n : null; };

  const WAJIB = ['Nama Produk', 'Kode Produk', 'Kode Variasi', 'Harga Diskon', 'Stok Promo', 'Batas Pembelian'];

  async function baca(buf) {
    const zip = await bukaZip(buf);
    const jalur = 'xl/worksheets/sheet1.xml';
    if (!zip.get(jalur)) throw new Error('Lembar pertama tidak ditemukan di file ini.');
    const xml = dec.decode(zip.get(jalur));
    const ss = zip.get('xl/sharedStrings.xml') ? dec.decode(zip.get('xl/sharedStrings.xml')) : '';
    const bersama = [...ss.matchAll(/<si\b[^>]*?(?:\/>|>([\s\S]*?)<\/si>)/g)].map(m => m[1] ? teks(m[1]) : '');
    const kolom = {}, variasi = [];
    for (const [b] of xml.matchAll(RE_BARIS)) {
      const no = +attr(b.slice(0, b.indexOf('>')), 'r'), sel = {};
      for (const m of b.matchAll(RE_SEL)) sel[attr(m[1], 'r').replace(/\d+/, '')] = isiSel(m[1], m[2], bersama);
      if (no === 1) {
        for (const [h, n] of Object.entries(sel)) if (n) kolom[n.trim()] = h;
        const hilang = WAJIB.filter(n => !kolom[n]);
        if (hilang.length) throw new Error('Format file tidak dikenali. Kolom yang tidak ada: ' + hilang.join(', ') + '.');
        continue;
      }
      if (no < 4) continue;
      const a = n => (kolom[n] && sel[kolom[n]]) || '';
      if (!a('Kode Variasi')) continue;
      variasi.push({
        baris: no, nama: a('Nama Produk'), variasi: a('Nama Variasi'), kodeProduk: a('Kode Produk'), kode: a('Kode Variasi'),
        kategori: [a('Kategori Shopee L1'), a('Kategori Shopee L2'), a('Kategori Shopee L3')],
        terjual: angka(a('Penjualan')), hargaSekarang: angka(a('Harga Saat Ini')),
        harga: angka(a('Rekomendasi Harga Diskon')) || angka(a('Harga Diskon')), stok: angka(a('Stok')) || 0
      });
    }
    if (!Object.keys(kolom).length) throw new Error('Judul kolom tidak ditemukan di baris pertama.');
    return { zip, jalur, kolom, variasi };
  }

  // pilihan: Map baris -> {harga, stok, batas}
  async function tulis(buku, pilihan) {
    const zip = new Map(buku.zip);
    const xml = dec.decode(zip.get(buku.jalur));
    const isi = { [buku.kolom['Harga Diskon']]: 'harga', [buku.kolom['Stok Promo']]: 'stok', [buku.kolom['Batas Pembelian']]: 'batas' };
    let berikut = 4;
    let baru = xml.replace(RE_BARIS, b => {
      const no = +attr(b.slice(0, b.indexOf('>')), 'r');
      if (no < 4) return b;
      const p = pilihan.get(no);
      if (!p) return '';
      const n = berikut++;
      const ada = new Set();
      const hasil = b.replace(RE_SEL, (semua, at, dalam) => {
        const h = attr(at, 'r').replace(/\d+/, '');
        const at2 = at.replace(/\br="[^"]*"/, 'r="' + h + n + '"');
        if (!isi[h]) return dalam == null ? '<c' + at2 + '/>' : '<c' + at2 + '>' + dalam + '</c>';
        ada.add(h);
        return '<c' + at2.replace(/\s*\bt="[^"]*"/, '') + ' t="str"><v>' + p[isi[h]] + '</v></c>';
      }).replace(/^(<row\b[^>]*?\br=")\d+"/, '$1' + n + '"');
      if (ada.size !== 3) throw new Error('Kolom isian di baris ' + no + ' tidak lengkap.');
      return hasil;
    });
    // Shopee menulis angka sebagai teks bersama, jadi formatnya disamakan.
    let ss = dec.decode(zip.get('xl/sharedStrings.xml') || enc.encode('<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"></sst>'));
    if (zip.has('xl/sharedStrings.xml')) {
      let jumlah = [...ss.matchAll(/<si\b[^>]*?(?:\/>|>[\s\S]*?<\/si>)/g)].length, tambahan = ''; const nomor = {};
      baru = baru.replace(/ t="str"><v>(\d+)<\/v>/g, (_, v) => {
        if (!(v in nomor)) { nomor[v] = jumlah++; tambahan += '<si><t>' + v + '</t></si>'; }
        return ' t="s"><v>' + nomor[v] + '</v>';
      });
      const dipakai = [...baru.matchAll(/<c\b[^>]*\bt="s"/g)].length;
      ss = ss.replace('</sst>', tambahan + '</sst>').replace(/\buniqueCount="\d+"/, 'uniqueCount="' + jumlah + '"').replace(/\bcount="\d+"/, 'count="' + dipakai + '"');
      zip.set('xl/sharedStrings.xml', enc.encode(ss));
    }
    zip.set(buku.jalur, enc.encode(baru));
    return buatZip(zip);
  }

  return { baca, tulis, bukaZip };
});
