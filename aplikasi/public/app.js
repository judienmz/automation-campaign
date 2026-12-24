'use strict';
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const { rp } = Biaya;
const pct = n => n == null ? '' : n.toLocaleString('id-ID', { maximumFractionDigits: 1 }) + '%';
const hariIni = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };
const tgl = s => s ? s.split('-').reverse().join('/') : '';

let data, tokoId, buku, isiFile, gagalSimpan = false, namaFile, campaign = 'vipPuncak', saring = 'semua', terbuka = null;
let info = { akun: null, produk: null, riset: null, galat: {} }; // yang dibaca ekstensi dari toko ini
let pilihan = new Map(); // baris -> true/false, hanya kalau diubah pengguna

const toko = () => data.toko.find(t => t.id === tokoId) || data.toko[0];
const atur = () => toko().atur;                                  // isian pengguna
const berlaku = () => Biaya.aturToko(toko().atur, info.riset);    // yang dipakai menghitung
const produk = sku => data.produk.find(p => p.sku === sku);

/* ---------- simpan ---------- */
let jeda, antre = Promise.resolve();
let kabarJam;
const kabar = (t, salah) => { const s = $('#status'); s.textContent = t; s.classList.toggle('salah', !!salah); s.classList.remove('lama'); clearTimeout(kabarJam); if (!salah) kabarJam = setTimeout(() => s.classList.add('lama'), 4000); };
function simpan() {
  kabar('Menyimpan…');
  clearTimeout(jeda);
  jeda = setTimeout(() => {
    jeda = null;
    antre = antre.then(async () => {
      try {
        const r = await fetch('/api/data', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
        const j = await r.json();
        gagalSimpan = !r.ok;
        if (!r.ok) return kabar(j.pesan + (r.status === 409 ? ' Muat ulang halaman ini, lalu ulangi perubahan terakhir.' : ''), true);
        data.rev = j.rev;
        if (!jeda) kabar('Tersimpan');
      } catch { gagalSimpan = true; kabar('Belum tersimpan. Aplikasi di PC tidak menjawab.', true); }
    });
  }, 350);
}
async function tuntas() {
  while (jeda) await new Promise(r => setTimeout(r, 100));
  await antre;
  if (gagalSimpan) throw new Error('Perubahan terakhir belum tersimpan. Muat ulang halaman ini dulu.');
}
addEventListener('beforeunload', e => { if (jeda) e.preventDefault(); });

/* ---------- campaign ---------- */
function modalUntuk(v) {
  const p = data.pasangan[v.kode], m = p && produk(p.sku);
  return m && m.hpp != null ? { hpp: m.hpp * (p.kali || 1), satuan: m.hpp, kali: p.kali || 1, yakin: p.yakin, contoh: m.sumber === 'Contoh', nama: m.nama, sku: m.sku } : null;
}
const nilaiSemua = () => buku.variasi.map(v => {
  const m = modalUntuk(v);
  return { v, m, k: Biaya.putuskan(v, m, berlaku(), Biaya.CAMPAIGN[campaign], (toko().khusus || {})[v.kode]) };
});
const terpilih = x => x.k.bolehPilih && (pilihan.has(x.v.baris) ? pilihan.get(x.v.baris) : x.k.status === 'cocok');

// Tebakan pasangan HPP dari kata yang sama. Hanya usulan, pengguna yang memutuskan.
function tebak(v, minimal = 0.6) {
  const kata = s => new Set(s.toLowerCase().match(/[a-z0-9]{3,}/g) || []);
  const a = kata(v.nama + ' ' + v.variasi); let hasil = null, skor = 0;
  for (const p of data.produk) {
    const b = [...kata(p.nama)]; if (!b.length) continue;
    const s = b.filter(x => a.has(x)).length / b.length;
    if (s > skor) { skor = s; hasil = p; }
  }
  return skor >= minimal ? hasil : null;
}
const kaliUntuk = (kode, sku) => { const v = (buku && buku.variasi.find(v => v.kode === kode)) || variasiToko().find(v => v.kode === kode); return (v && Biaya.pengali(v, produk(sku).nama)) || 1; };
// Untuk isian massal: semua kata nama HPP harus ada, dan jumlah isinya harus jelas.
// Kata pada variasi yang dikenal di daftar HPP, misalnya rasa, juga harus cocok.
function tebakPasti(v) {
  const p = tebak(v, 1), kali = p && Biaya.pengali(v, p.nama); if (!kali) return null;
  const kata = s => (s.toLowerCase().match(/[a-z]{3,}/g) || []).filter(x => !/^(pcs|box|pack|isi|beli|dapat|dapet|tanpa|dus|salep)$/.test(x)), punya = new Set(kata(p.nama)), semua = new Set(data.produk.flatMap(x => kata(x.nama)));
  return kata(v.variasi).every(x => punya.has(x) || !semua.has(x)) ? { sku: p.sku, kali, yakin: false } : null;
}

const LABEL = { cocok: ['ok', 'Cocok'], cek: ['ask', 'Perlu dicek'], lewati: ['no', 'Tidak cocok'] };

function gambarCampaign() {
  const el = $('#tab-campaign');
  const c = Biaya.CAMPAIGN[campaign];
  let h = `<h2>Hitungan campaign</h2>
  <p>Untung tiap variasi di harga campaign. Dari Beranda, tekan Lihat hitungan pada sesinya. Bisa juga memasukkan sendiri file "Daftar Produk" dari Shopee (Daftarkan Lewat Excel, pilih rekomendasi harga).</p>
  <label class="unggah" id="unggah"><input type="file" id="file" accept=".xlsx"><strong>${buku ? esc(namaFile) : 'Pilih file Excel dari Shopee'}</strong><br><span class="kecil">${buku ? buku.variasi.length + ' variasi terbaca. Klik untuk mengganti file.' : 'atau seret filenya ke kotak ini'}</span></label>
  <div id="galat" class="galat" role="alert"></div>`;
  if (buku) {
    const semua = nilaiSemua(), n = { semua: semua.length, cocok: 0, cek: 0, lewati: 0 };
    semua.forEach(x => n[x.k.status]++);
    const tanpaHpp = semua.filter(x => !x.m), tertebak = tanpaHpp.filter(x => tebakPasti(x.v));
    h += `<div class="alat"><label>Jenis campaign<select id="jenis">${Object.entries(Biaya.CAMPAIGN).map(([i, x]) => `<option value="${i}"${i === campaign ? ' selected' : ''}>${esc(x.nama)}</option>`).join('')}</select></label></div>
    <p class="kecil">${c.shopee ? `Diskon campaign ini dibagi: kamu menanggung minimal ${c.penjualMin}%, Shopee menambah sampai ${c.shopee}% untuk produk non-elektronik. Bagian Shopee tidak mengurangi uangmu. <a href="${c.sumber}" target="_blank" rel="noopener">Aturan Shopee</a>` : 'Seluruh diskon dianggap kamu yang menanggung, supaya hitungannya aman.'}</p>
    <div class="saring" role="group" aria-label="Saring hasil">${[['semua', 'Semua'], ['cocok', 'Cocok'], ['cek', 'Perlu dicek'], ['lewati', 'Tidak cocok']].map(([i, t]) => `<button data-saring="${i}" aria-pressed="${saring === i}">${t} (${n[i]})</button>`).join('')}</div>
    ${tanpaHpp.length ? `<div class="alat"><span>${tanpaHpp.length} variasi belum punya HPP.${tertebak.length ? ` ${tertebak.length} bisa ditebak dari nama produknya.` : ' Pilih HPP-nya lewat Lihat rincian, atau sekaligus di tab Produk &amp; HPP.'}</span>${tertebak.length ? `<button class="garis mini" id="tebakSemua">Isi ${tertebak.length} HPP dari tebakan</button>` : ''}</div>` : ''}
    <div class="scroll"><table><thead><tr><th><span aria-label="Ikutkan">Ikut</span></th><th>Produk</th><th class="num">Harga campaign</th><th class="num">HPP</th><th class="num">Potongan Shopee</th><th class="num">Untung biasa</th><th class="num">Paling berat</th><th class="num">Harga aman</th><th>Hasil</th></tr></thead><tbody>`;
    const tampil = semua.filter(x => saring === 'semua' || x.k.status === saring);
    for (const x of tampil) {
      const { v, m, k } = x, [kelas, label] = LABEL[k.status];
      const uang = r => r.untung == null ? 'Belum ada' : `<span class="${r.untung < 0 ? 'no' : ''}">${rp(r.untung)}</span><br><span class="kecil">${pct(r.persen)}</span>`;
      h += `<tr><td><input type="checkbox" data-pilih="${v.baris}" aria-label="Ikutkan ${esc(v.nama + ' ' + v.variasi)}"${terpilih(x) ? ' checked' : ''}${k.bolehPilih ? '' : ' disabled title="' + esc(k.kunci) + '"'}></td>
      <td class="nama"><b title="${esc(v.nama)}">${esc(v.nama)}</b><span class="kecil">${esc(v.variasi || 'Tanpa variasi')}</span><br><button class="garis mini" data-buka="${v.baris}" aria-expanded="${terbuka === v.baris}">${terbuka === v.baris ? 'Tutup rincian' : 'Lihat rincian'}</button></td>
      <td class="num">${rp(v.harga || 0)}<br><span class="kecil">sekarang ${v.hargaSekarang ? rp(v.hargaSekarang) : '?'}</span></td>
      <td class="num">${m ? rp(m.hpp) + (m.contoh ? '<br><span class="ask">contoh</span>' : '') + (m.yakin ? '' : `<br><span class="kecil namahpp">${esc(m.nama)}${m.kali > 1 ? ', ' + rp(m.satuan) + ' × ' + m.kali : ''}</span><button class="garis mini" data-yakin="${esc(v.kode)}">Ya, benar</button>`) : 'Belum ada'}</td>
      <td class="num">${rp(k.normal.shopee)}<br><span class="kecil">${pct(k.normal.shopee / v.harga * 100)}</span></td>
      <td class="num">${uang(k.normal)}</td><td class="num" title="Lewat affiliate${k.berat.voucher ? ' dan voucher ' + esc(k.berat.voucher.nama) : ''}">${uang(k.berat)}</td><td class="num">${k.aman == null ? (m ? 'Tidak ada' : 'Belum ada') : rp(k.aman)}</td>
      <td class="alasan"><span class="${kelas}">${label}</span>${k.alasan.length ? '<br><span class="kecil">' + esc(k.alasan.join('; ')) + '</span>' : ''}${k.kunci && m ? '<br><span class="kecil">Tidak bisa dicentang: ' + esc(k.kunci) + '</span>' : ''}</td></tr>`;
      if (terbuka === v.baris) h += `<tr class="rinci"><td colspan="9">${rincian(x, c)}</td></tr>`;
    }
    if (!tampil.length) h += '<tr><td colspan="9">Tidak ada produk di kelompok ini.</td></tr>';
    const ikut = semua.filter(terpilih), paksa = ikut.filter(x => x.k.status === 'lewati').length;
    h += `</tbody></table></div><div class="kaki"><span>${ikut.length} variasi dipilih${paksa ? `, <span class="no">${paksa} tidak cocok</span>` : ''}. Yang tidak cocok tetap boleh dicentang. Belum ada yang didaftarkan sampai file diunggah ke Shopee.</span><span class="tombol"><button class="garis" id="unduh"${ikut.length ? '' : ' disabled'}>Buat file untuk Shopee (${ikut.length})</button><button class="utama" id="keTelegram"${ikut.length ? '' : ' disabled'}>Lanjut mendaftarkan (${ikut.length})</button></span></div><div id="kirimUsul"></div>`;
  }
  el.innerHTML = h;
}

function rincian({ v, m, k }, c) {
  const kh = (toko().khusus || {})[v.kode] || {}, p = data.pasangan[v.kode];
  const diskon = v.hargaSekarang ? v.hargaSekarang - v.harga : 0;
  const judul = { penjual: 'Diskon tambahan darimu', wajib: 'Potongan wajib Shopee', program: 'Program Shopee yang kamu ikuti', toko: 'Biaya tokomu' };
  const baris = l => l.map(x => `<tr><td>${x.sumber ? `<a href="${x.sumber}" target="_blank" rel="noopener">${esc(x.nama)}</a>` : esc(x.nama)}</td><td>${esc(x.ket)}</td><td class="num">${rp(-x.nilai)}</td></tr>`).join('');
  let t = `<table><tbody><tr class="grup"><td colspan="3">Harga campaign</td></tr>
  <tr><td>Harga jual sekarang</td><td></td><td class="num">${v.hargaSekarang ? rp(v.hargaSekarang) : 'Tidak ada'}</td></tr>
  <tr><td>Diskon campaign, kamu yang menanggung</td><td>${v.hargaSekarang ? pct(diskon / v.hargaSekarang * 100) : ''}</td><td class="num">${rp(-diskon)}</td></tr>
  <tr class="total"><td>Uang masuk sebelum potongan</td><td></td><td class="num">${rp(v.harga)}</td></tr>`;
  if (c.shopee) t += `<tr><td>Dukungan Shopee, tidak memotong uangmu</td><td>sampai ${c.shopee}%</td><td class="num">${rp(v.harga * c.shopee / 100)}</td></tr>`;
  for (const g of ['penjual', 'wajib', 'program', 'toko']) { const l = k.normal.pos.filter(x => x.grup === g); if (l.length) t += '<tr class="grup"><td colspan="3">' + judul[g] + '</td></tr>' + baris(l); }
  t += `<tr><td>HPP</td><td>${m ? esc(m.nama) + (m.kali > 1 ? ', ' + rp(m.satuan) + ' × ' + m.kali : '') : 'belum dipilih'}</td><td class="num">${m ? rp(-m.hpp) : ''}</td></tr><tr class="total"><td>Untung biasa</td><td>${pct(k.normal.persen)}</td><td class="num">${k.normal.untung == null ? 'Belum ada' : rp(k.normal.untung)}</td></tr>`;
  const berat = k.berat.pos.filter(x => ['kadang', 'voucher'].includes(x.grup)), turun = k.normal.total + berat.reduce((a, x) => a + x.nilai, 0) - k.berat.total;
  t += `<tr class="grup"><td colspan="3">Kalau terjual lewat Live, Video, atau affiliate${k.berat.voucher ? ', dan pembeli memakai voucher' : ''}</td></tr>${baris(berat)}${turun > 0 ? `<tr><td>Potongan persen ikut turun</td><td>karena harganya terpotong voucher</td><td class="num">+${rp(turun)}</td></tr>` : ''}<tr class="total"><td>Untung paling berat</td><td>${pct(k.berat.persen)}</td><td class="num">${k.berat.untung == null ? 'Belum ada' : rp(k.berat.untung)}</td></tr></tbody></table>`;
  const usul = !p && tebak(v);
  return `<div class="kartu"><div>${t}<p class="kecil">Dihitung untuk satu pesanan berisi satu variasi ini.${k.sekarang && k.sekarang.untung != null ? ' Di harga sekarang, untung biasanya ' + rp(k.sekarang.untung) + '.' : ''}</p></div>
  <div class="isian"><h3>Modal</h3>
  <label>Produk HPP <input list="daftarProduk" data-pasang="${esc(v.kode)}" value="${esc(p ? p.sku : '')}" placeholder="Ketik nama atau SKU"></label>
  ${usul ? `<div class="baris"><span class="kecil">Mungkin: ${esc(usul.nama)}, ${rp(usul.hpp)}${kaliUntuk(v.kode, usul.sku) > 1 ? ' × ' + kaliUntuk(v.kode, usul.sku) : ''}</span><button class="garis mini" data-usul="${esc(v.kode)}" data-sku="${esc(usul.sku)}">Pakai ini</button></div>` : ''}
  ${m ? `<label>HPP satuan (Rp) <input type="number" min="0" step="1" data-hpp="${esc(m.sku)}" value="${m.satuan}"></label><label>Jumlah dalam variasi ini <input type="number" min="1" max="1000" step="1" data-kali="${esc(v.kode)}" value="${m.kali}"></label><p class="kecil">Sumber: ${esc(produk(m.sku).sumber)}. Mengubah HPP satuan berlaku untuk semua variasi yang memakai produk ini.</p>` : ''}
  ${p && !p.yakin ? `<div class="baris"><span class="ask">Apakah pasangan HPP ini benar?</span><button class="garis mini" data-yakin="${esc(v.kode)}">Ya, benar</button></div>` : ''}
  ${m && m.contoh ? `<div class="baris"><span class="ask">Angka ini masih contoh.</span><button class="garis mini" data-asli="${esc(m.sku)}">Pakai sebagai HPP asli</button></div>` : ''}
  <h3 style="margin-top:12px">Khusus variasi ini</h3>
  <label>Stok promo <input type="number" min="1" step="1" data-khusus="stok" data-kode="${esc(v.kode)}" value="${kh.stok ?? ''}" placeholder="${berlaku().stokPromo}"></label>
  <label>Batas beli per pembeli <input type="number" min="0" step="1" data-khusus="batas" data-kode="${esc(v.kode)}" value="${kh.batas ?? ''}" placeholder="${berlaku().batasBeli}"></label>
  <label>Barang besar (5 kg, 60 cm, atau 20.000 cm³ ke atas) <input type="checkbox" data-khusus="ukuranKhusus" data-kode="${esc(v.kode)}"${kh.ukuranKhusus ? ' checked' : ''}></label>
  <p class="kecil">Kosongkan untuk mengikuti pengaturan toko. Yang akan ditulis: stok ${k.stok}, batas ${k.batas === 0 ? '0 (tidak dibatasi)' : k.batas}. Stok tersedia ${v.stok}.</p></div></div>`;
}

async function bacaFile(f) {
  if (!f) return;
  try {
    const mentah = await f.arrayBuffer(), b = await Excel.baca(mentah);
    if (!b.variasi.length) throw new Error('Tidak ada produk di file ini.');
    buku = b; isiFile = mentah; namaFile = f.name; pilihan = new Map(); terbuka = null; saring = 'semua';
    gambarCampaign();
  } catch (e) { $('#galat').textContent = 'File tidak bisa dibaca. ' + e.message; }
}

async function unduh() {
  const ikut = nilaiSemua().filter(terpilih);
  try {
    const isi = await Excel.tulis(buku, new Map(ikut.map(x => [x.v.baris, { harga: x.v.harga, stok: x.k.stok, batas: x.k.batas }])));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([isi], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
    a.download = 'Siap unggah - ' + toko().nama.replace(/[\\/:*?"<>|]/g, '') + ' - ' + hariIni() + '.xlsx';
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    kabar('File dibuat: ' + ikut.length + ' variasi');
  } catch (e) { $('#galat').textContent = 'File gagal dibuat. ' + e.message; }
}

/* ---------- HPP ---------- */
function ubahHpp(sku, teks) {
  const n = Number(teks), p = produk(sku);
  if (teks === '' || !Number.isFinite(n) || n < 0) { kabar('HPP harus angka 0 atau lebih.', true); return false; }
  if (n !== p.hpp) Object.assign(p, { hpp: Math.round(n), sumber: 'Diisi manual', tanggal: hariIni() });
  simpan(); return true;
}

/* ---------- pengaturan ---------- */
const E = Biaya.EDU;
function gambarAtur() {
  const a = atur(), t = a.tarif;
  const angka = (k, nama, ket, unit, maks) => `<div class="baris"><label class="teks" for="a-${k}">${nama}<small>${ket}</small></label><input type="number" id="a-${k}" data-atur="${k}" min="0"${maks ? ` max="${maks}"` : ''} step="${unit === '%' ? 'any' : 1}" value="${k.startsWith('tarif.') ? t[k.slice(6)] : a[k]}"><span class="unit">${unit}</span></div>`;
  const saklar = (k, nama, ket) => `<div class="baris"><label class="teks" for="a-${k}">${nama}<small>${ket}</small></label><input type="checkbox" id="a-${k}" data-atur="${k}"${a[k] ? ' checked' : ''}><span class="unit"></span></div>`;
  const s = (n, teks) => `<a href="${E + n}" target="_blank" rel="noopener">${teks}</a>`, auto = a.aturan === 'otomatis';
  const manual = () => `<h3 class="jarak">Program yang diikuti toko</h3><p class="kecil">Cek di Seller Centre, menu Pengelolaan Program Saya. Biayanya kena di semua pesanan, walau pembeli tidak memakai vouchernya.</p><div class="dua">
  ${saklar('gratisOngkir', 'Gratis Ongkir XTRA', '1,5% sampai 11%, mengikuti kategori, maksimal Rp60.000 per produk. ' + s(27684, 'Aturan Shopee'))}
  <div class="baris"><label class="teks" for="a-promo">Promo XTRA<small>Maksimal Rp60.000, atau Rp80.000 untuk XTRA+. ${s(18196, 'Aturan Shopee')}</small></label><select id="a-promo" data-atur="promo">${[['tidak', 'Tidak ikut'], ['xtra', 'Promo XTRA, ' + t.promoXtra + '%'], ['plus', 'Promo XTRA+, ' + t.promoXtraPlus + '%']].map(([v, n]) => `<option value="${v}"${a.promo === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
  ${saklar('live', 'Shopee Live XTRA', '2% kalau ikut Promo XTRA, 3% kalau tidak')}
  ${saklar('video', 'Shopee Video XTRA', '2% kalau ikut Promo XTRA, 3% kalau tidak')}
  ${saklar('hematKirim', 'Hemat Biaya Kirim (Rp520 per pesanan)', 'Menanggung ongkir retur karena kesalahan penjual. ' + s(27904, 'Aturan Shopee'))}
  ${angka('affiliate', 'Komisi affiliate', 'Shopee menambah PPN 11% dari komisi, jadi 10% menjadi 11,1%. ' + s(11239, 'Aturan Shopee'), '%', 80)}
  ${angka('voucher', 'Voucher toko', 'Rata-rata nilai voucher tokomu yang bisa dipakai bersama harga campaign', '%', 99)}
  </div>`;
  $('#tab-atur').innerHTML = `<h2>Aturan toko ${esc(toko().nama)}</h2><button class="garis mini" id="gantiNama">Ganti nama toko</button><p>Menentukan variasi mana yang dianggap cocok. Perubahan langsung tersimpan untuk toko ini.</p>
  <div class="panel"><h3>Keputusan robot</h3><div class="dua">
  <div class="baris"><label class="teks" for="a-mode">Cara kerja robot<small>Untuk campaign yang ditemukan sendiri oleh ekstensi</small></label><select id="a-mode" data-atur="mode">${[['simulasi', 'Simulasi, hanya menghitung'], ['tanya', 'Minta persetujuanku dulu'], ['otomatis', 'Otomatis penuh']].map(([v, n]) => `<option value="${v}"${a.mode === v ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
  ${angka('maksHari', 'Batas otomatis penuh', 'Kalau sehari lebih dari ini, sisanya menunggu persetujuanmu', 'variasi')}
  ${angka('untungPersen', 'Untung minimal', 'Persen dari harga jual', '%', 99)}
  ${angka('untungRupiah', 'Untung minimal dalam rupiah', 'Dipakai kalau hasilnya lebih besar dari persen di atas', 'Rp')}
  <div class="baris"><label class="teks" for="a-dasar">Dasar keputusan<small>Pilihan pertama paling aman, karena pesanan affiliate dan voucher bisa datang kapan saja</small></label><select id="a-dasar" data-atur="dasar"><option value="affiliate"${a.dasar === 'affiliate' ? ' selected' : ''}>Tetap untung di kondisi terberat</option><option value="normal"${a.dasar === 'normal' ? ' selected' : ''}>Untung di penjualan biasa</option></select></div>
  ${angka('stokPromo', 'Stok promo', 'Stok yang dikunci untuk campaign, per variasi', 'pcs')}
  ${angka('batasBeli', 'Batas pembelian per pembeli', '0 berarti tidak dibatasi. Promosi VIP tetap paling banyak 2', 'pcs')}
  </div></div>
  <div class="panel"><div class="kepala"><div><h3>Biaya, komisi, dan voucher</h3><p class="kecil">${auto ? 'Dibaca dari Seller Centre tokomu, lalu diperbarui di setiap pencarian campaign.' : 'Kamu yang mengisi. Robot tidak mengubahnya.'}</p></div>
  <div class="pilih" role="group" aria-label="Sumber aturan"><button data-aturan="otomatis" aria-pressed="${auto}">Otomatis dari toko</button><button data-aturan="manual" aria-pressed="${!auto}">Manual</button></div></div>
  ${auto ? gambarRiset(a) : manual()}
  <h3 class="jarak">Selalu kena</h3><div class="dua">
  <div class="baris"><span class="teks">Biaya administrasi<small>2,5% sampai 10%, mengikuti kategori produk. ${s(15965, 'Tabel Shopee')}</small></span><span>Otomatis</span><span class="unit"></span></div>
  ${angka('tarif.prosesPesanan', 'Biaya proses pesanan', 'Biaya tetap untuk setiap pesanan selesai. ' + s(3489, 'Aturan Shopee'), 'Rp')}
  ${saklar('pph', 'PPh Pasal 22 (0,5%)', 'Matikan hanya kalau surat pernyataan omzet sampai Rp500 juta sudah diterima Shopee. ' + s(27810, 'Aturan Shopee'))}
  ${saklar('preOrder', 'Produk pre-order (3%)', 'Nyalakan kalau produknya pre-order')}
  ${angka('kemasan', 'Biaya kemasan', 'Kardus, bubble wrap, lakban. Per pesanan', 'Rp')}
  </div>
  ${gambarIklan(a, auto, angka)}
  <p class="kecil">Berlaku untuk toko Non-Star, Star, dan Star+, bukan Shopee Mall. Tarif dicek ke halaman resmi Shopee pada ${Biaya.DICEK}. Belum dihitung: ongkir retur, denda, cicilan SPayLater XTRA, dan KomisiXTRA Khusus.</p></div>
  <button class="garis" id="bawaan">Kembalikan semua ke bawaan sistem</button>`;
}
// Biaya iklan: dibaca dari Iklan Shopee dan Performa Toko, atau diisi sendiri.
function gambarIklan(a, auto, angka) {
  const r = auto && info.riset || {}, i = Biaya.persenIklan(r), cara = i ? a.iklanDari : 'manual', isi = angka('iklan', 'Biaya iklan', 'Total biaya iklan dibagi total penjualan pada periode yang sama, dikali 100', '%', 99);
  if (!i) return `<h3 class="jarak">Biaya iklan</h3><div class="dua">${isi}</div>${auto && info.akun ? '<p class="kecil">Belum terbaca dari toko, jadi memakai angka ini. Tekan Baca ulang sekarang di atas.</p>' : ''}`;
  const pilih = [['semua', 'Dari semua penjualan', i.semua, i.omzet == null ? 'Total penjualan belum terbaca' : rp(i.biaya) + ' dibagi ' + rp(i.omzet) + '. Biaya iklan ditanggung rata oleh semua pesanan.'], ['iklan', 'Dari penjualan iklan saja', i.iklan, rp(i.biaya) + ' dibagi ' + rp(i.omzetIklan) + '. Lebih berat, seolah semua pesanan datang dari iklan.'], ['manual', 'Isi sendiri', null, 'Pakai angkamu, misalnya 0 kalau iklan sedang berhenti.']];
  return `<h3 class="jarak">Biaya iklan</h3><p class="kecil">Dibaca ${waktuTg(r.iklan.t)}, dari 30 hari terakhir${r.iklan.lengkap ? '' : '. Sebagian jenis iklan tidak terbaca'}. Dikurangkan dari untung setiap variasi.</p>
  <div class="tiga">${pilih.map(([v, n, p, ket]) => `<label class="centang"><input type="radio" name="iklanDari" data-atur="iklanDari" value="${v}"${cara === v ? ' checked' : ''}${v !== 'manual' && p == null ? ' disabled' : ''}><span><b>${n}${p == null ? '' : ': ' + pct(p)}</b><small>${ket}</small></span></label>`).join('')}</div>${cara === 'manual' ? `<div class="dua">${isi}</div>` : ''}`;
}
// Hasil riset toko. Kalau belum ada, isian manual tetap dipakai supaya hitungan tidak kosong.
function gambarRiset(a) {
  const r = info.riset || {}, b = berlaku(), galat = Object.entries(info.galat || {}).filter(([j]) => j !== 'produk'), jam = x => x ? 'Dibaca ' + waktuTg(x.t) : 'Belum dibaca';
  if (!info.riset) return `<div class="kosong"><p>${info.akun ? 'Toko ini belum dibaca. Sampai selesai, hitungan memakai isian manual terakhir.' : 'Pasang ekstensi di profil Chrome toko ini dulu. Sampai itu, hitungan memakai isian manual.'}</p>${info.akun ? '<button class="utama" data-minta="toko">Baca toko sekarang</button>' : '<button class="garis" data-tab="ekstensi">Buka tab Ekstensi Chrome</button>'}</div>`;
  const komisi = {}; if (r.affiliate) for (const p of (info.produk ? info.produk.daftar : [])) { const n = r.affiliate.persen[p.id] ?? (r.affiliate.lengkap ? 0 : null); if (n != null) (komisi[n] ||= []).push(p.nama); }
  const nilai = v => v.nilai ? rp(v.nilai) : pct(v.persen) + (v.maks ? ', maksimal ' + rp(v.maks) : '');
  return `<div class="tiga"><div><h4>Program toko</h4><p class="kecil">${jam(r.biaya)}</p>${r.biaya ? '<ul class="daftar">' + (r.biaya.daftar.map(p => `<li><span>${esc(p.nama)}</span><span class="${p.aktif ? 'ok' : 'kecil'}">${p.aktif ? esc(p.biaya) || 'Aktif' : esc(p.status) || 'Tidak aktif'}</span></li>`).join('') || '<li>Tidak ikut program apa pun</li>') + `<li><span>Hemat Biaya Kirim</span><span class="${b.hematKirim ? 'ok' : 'kecil'}">${b.hematKirim ? rp(b.tarif.hematKirim) + ' per pesanan' : 'Tidak ikut'}</span></li></ul>` : ''}</div>
  <div><h4>Komisi affiliate</h4><p class="kecil">${jam(r.affiliate)}</p>${r.affiliate ? '<ul class="daftar">' + (Object.entries(komisi).sort((x, y) => y[0] - x[0]).map(([n, l]) => `<li><span>${l.length === 1 ? esc(l[0].slice(0, 40)) : l.length + ' produk'}</span><span>${pct(+n)}</span></li>`).join('') || `<li><span>Tertinggi</span><span>${pct(r.affiliate.umum)}</span></li>`) + '</ul><p class="kecil">Tiap produk dihitung dengan komisinya sendiri, ditambah PPN 11%.</p>' : ''}</div>
  </div>
  ${gambarVoucher(r.voucher, a, nilai, jam)}
  ${galat.length ? '<p class="galat">Gagal dibaca: ' + galat.map(([, g]) => esc(g)).join(' ') + '</p>' : ''}<p><button class="garis mini" data-minta="toko">Baca ulang sekarang</button></p>`;
}

// Voucher dipisah menurut jangkauannya. Hanya yang dicentang yang ikut dihitung.
function gambarVoucher(rv, a, nilai, jam) {
  const jenis = v => v.produk ? 0 : /Live|Video|Terbatas|Baru|Berulang|Pengikut|tertentu/i.test(v.tipe) ? 2 : 1, nama = id => ((info.produk ? info.produk.daftar : []).find(p => p.id === id) || {}).nama || 'ID ' + id;
  const grup = [['Voucher produk', 'Hanya mengurangi untung produk yang tertulis'], ['Voucher toko', 'Berlaku untuk semua produk'], ['Voucher khusus', 'Hanya untuk Live, Video, atau pembeli tertentu']];
  const isi = v => `<label class="centang"><input type="checkbox" data-voucher="${esc(Biaya.kunciVoucher(v))}"${a.voucherPakai.includes(Biaya.kunciVoucher(v)) ? ' checked' : ''}><span><b>${esc(v.nama)}</b> ${nilai(v)}<small>${esc(v.tipe)}${v.min ? ', minimal belanja ' + rp(v.min) : ''}, sampai ${waktuTg(v.sampai)}</small>${v.produk ? '<small>' + v.produk.slice(0, 5).map(p => esc(nama(p).slice(0, 60))).join('<br>') + (v.produk.length > 5 ? '<br>dan ' + (v.produk.length - 5) + ' produk lain' : '') + '</small>' : ''}</span></label>`;
  return `<h4>Voucher yang sedang berjalan</h4><p class="kecil">${jam(rv)}${rv && !rv.lengkap ? ', belum lengkap' : ''}. Centang voucher yang mau ikut dihitung di untung paling berat. Yang tidak dicentang hanya ditampilkan. Kalau beberapa voucher cocok untuk satu produk, dipakai yang nilainya terbesar.</p>${rv ? `<div class="tiga">${grup.map(([n, ket], i) => { const l = rv.daftar.filter(v => jenis(v) === i); return `<div><b>${n}</b><p class="kecil">${ket}</p>${l.map(isi).join('') || '<p class="kecil">Tidak ada yang berjalan.</p>'}</div>`; }).join('')}</div>` : ''}`;
}
document.addEventListener('change', e => {
  const k = e.target.dataset.voucher; if (!k) return;
  const a = atur(); a.voucherPakai = a.voucherPakai.filter(x => x !== k); if (e.target.checked) a.voucherPakai.push(k);
  simpan(); e.target.blur();
});
function ubahAtur(el) {
  const k = el.dataset.atur, a = atur();
  let v = el.type === 'checkbox' ? el.checked : el.value;
  if (k === 'mode' && v === 'otomatis' && !confirm('Nyalakan otomatis penuh untuk ' + toko().nama + '? Variasi berstatus Cocok disetujui tanpa menunggu jawabanmu, paling banyak ' + a.maksHari + ' per hari. Supaya langsung terunggah, nyalakan juga Unggah otomatis di ikon ekstensi.')) { el.value = a.mode; return; }
  if (el.type === 'number') {
    v = Number(el.value);
    if (el.value === '' || !Number.isFinite(v) || v < 0 || (el.max && v > +el.max)) return kabar('Angka tidak valid, perubahan belum disimpan.', true);
    if (el.step === '1') { v = Math.round(v); el.value = v; }
  }
  if (k.startsWith('tarif.')) a.tarif[k.slice(6)] = v; else a[k] = v;
  simpan(); if (k === 'iklanDari') gambarAtur();
}

/* ---------- umum ---------- */
function gambarToko() {
  $('#toko').innerHTML = data.toko.map(t => `<option value="${esc(t.id)}"${t.id === toko().id ? ' selected' : ''}>${esc(t.nama)}</option>`).join('');
  $('#daftarProduk').innerHTML = data.produk.map(p => `<option value="${esc(p.sku)}">${esc(p.nama)}, ${rp(p.hpp)}</option>`).join('');
}
const GAMBAR = { campaign: gambarCampaign, atur: gambarAtur };
const tabAktif = () => document.querySelector('nav [aria-selected=true]')?.dataset.tab || 'beranda';
async function muatInfo() {
  const id = toko().id, r = await fetch('/api/toko?id=' + encodeURIComponent(id)).catch(() => null);
  if (!r || !r.ok || id !== toko().id) return false;
  const j = await r.json(), ubah = JSON.stringify(j) !== JSON.stringify(info); info = j; return ubah;
}
function bukaTab(n) {
  for (const b of document.querySelectorAll('nav [data-tab]')) {
    b.setAttribute('aria-selected', b.dataset.tab === n);
    $('#tab-' + b.dataset.tab).hidden = b.dataset.tab !== n;
  }
  gambarToko(); GAMBAR[n](); scrollTo(0, 0);
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.tab) bukaTab(d.tab);
  else if (d.aturan) { atur().aturan = d.aturan; simpan(); gambarAtur(); }
  else if (d.saring) { saring = d.saring; gambarCampaign(); }
  else if (d.buka) { terbuka = terbuka === +d.buka ? null : +d.buka; gambarCampaign(); }
  else if (d.usul) { data.pasangan[d.usul] = { sku: d.sku, kali: kaliUntuk(d.usul, d.sku), yakin: true }; simpan(); GAMBAR[tabAktif()](); }
  else if (d.yakin) { data.pasangan[d.yakin].yakin = true; simpan(); GAMBAR[tabAktif()](); }
  else if (d.asli) { Object.assign(produk(d.asli), { sumber: 'Diisi manual', tanggal: hariIni() }); if (d.yakini) data.pasangan[d.yakini].yakin = true; simpan(); GAMBAR[tabAktif()](); }
  else if (d.hapus) {
    if (!confirm('Hapus ' + produk(d.hapus).nama + ' dari daftar HPP aplikasi ini?')) return;
    data.produk = data.produk.filter(p => p.sku !== d.hapus);
    for (const [k, p] of Object.entries(data.pasangan)) if (p.sku === d.hapus) delete data.pasangan[k];
    simpan(); GAMBAR[tabAktif()]();
  }
  else if (b.id === 'tebakSemua') {
    // Ditandai belum yakin, jadi tetap "Perlu dicek" sampai kamu menekan "Ya, benar".
    for (const x of nilaiSemua()) { const t = !x.m && tebakPasti(x.v); if (t) data.pasangan[x.v.kode] = t; }
    simpan(); gambarCampaign();
  }
  else if (b.id === 'unduh') unduh();
  else if (b.id === 'bawaan') { if (confirm('Kembalikan semua pengaturan ' + toko().nama + ' ke bawaan sistem?')) { toko().atur = structuredClone(Biaya.PENGATURAN); simpan(); gambarAtur(); } }
  else if (b.id === 'gantiNama') { const n = (prompt('Nama toko', toko().nama) || '').trim().slice(0, 60); if (n && n !== toko().nama) { toko().nama = n; simpan(); gambarToko(); gambarAtur(); } }
  else if (b.id === 'tambahToko') {
    const nama = (prompt('Nama toko baru') || '').trim(); if (!nama) return;
    const id = 't' + Date.now();
    data.toko.push({ id, nama, atur: structuredClone(Biaya.PENGATURAN) });
    gantiToko(id); simpan();
  }
});

function gantiToko(id) {
  tokoId = id; buku = null; terbuka = null; pilihan = new Map(); info = { akun: null, produk: null, riset: null, galat: {} };
  bukaTab(tabAktif()); muatInfo().then(u => u && GAMBAR[tabAktif()]());
}

document.addEventListener('change', e => {
  const el = e.target, d = el.dataset;
  if (el.id === 'file') bacaFile(el.files[0]);
  else if (el.id === 'jenis') { campaign = el.value; gambarCampaign(); }
  else if (el.id === 'toko') gantiToko(el.value);
  else if (d.pilih) { pilihan.set(+d.pilih, el.checked); gambarCampaign(); }
  else if (d.atur) ubahAtur(el);
  else if (d.hpp != null) { ubahHpp(d.hpp, el.value); GAMBAR[tabAktif()](); gambarToko(); }
  else if (d.pasang) {
    const sku = el.value.trim();
    if (!sku) delete data.pasangan[d.pasang];
    else if (produk(sku)) data.pasangan[d.pasang] = { sku, kali: kaliUntuk(d.pasang, sku), yakin: true };
    else return kabar('Pilih produk dari daftar, atau tambahkan dulu di tab Produk & HPP.', true);
    simpan(); GAMBAR[tabAktif()]();
  }
  else if (d.kali) {
    const n = Number(el.value); if (!Number.isInteger(n) || n < 1 || n > 1000) return kabar('Isi angka bulat, minimal 1.', true);
    Object.assign(data.pasangan[d.kali], { kali: n, yakin: true }); simpan(); GAMBAR[tabAktif()]();
  }
  else if (d.khusus) {
    const semua = toko().khusus ||= {}, x = semua[d.kode] ||= {};
    if (el.type === 'checkbox') x[d.khusus] = el.checked;
    else if (el.value === '') delete x[d.khusus];
    else { const n = Number(el.value); if (!Number.isInteger(n) || n < +el.min) return kabar('Isi angka bulat, minimal ' + el.min + '.', true); x[d.khusus] = n; }
    simpan(); gambarCampaign();
  }
});
for (const n of ['dragover', 'drop']) document.addEventListener(n, e => {
  e.preventDefault();
  const k = e.target.closest && e.target.closest('#unggah');
  $('#unggah')?.classList.toggle('seret', n === 'dragover' && !!k);
  if (n === 'drop' && k) bacaFile(e.dataTransfer.files[0]);
});

