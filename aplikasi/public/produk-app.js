'use strict';
// Tab Produk & HPP: produk toko dari Shopee, dihubungkan ke SKU master. Memakai fungsi dari app.js.
let lihatHpp = 'produk', saringHpp = 'semua', cariHpp = '', skuBaru = null;
// Bentuknya disamakan dengan variasi dari Excel, supaya tebakan HPP bisa dipakai untuk keduanya.
function variasiToko() { return info.produk ? info.produk.daftar.flatMap(p => p.variasi.map(v => ({ kode: v.kode, kodeProduk: p.id, nama: p.nama, variasi: v.nama, sku: v.sku, harga: v.promo || v.harga, stok: v.stok }))) : []; }
const polosSku = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const skuSama = v => { const s = polosSku(v.sku); return s.length >= 4 ? data.produk.find(p => polosSku(p.sku) === s) : null; };
const keadaan = v => { const p = data.pasangan[v.kode], m = p && produk(p.sku); return !m ? 'belum' : !p.yakin || m.sumber === 'Contoh' ? 'pastikan' : 'siap'; };

function gambarHpp() {
  const v = variasiToko(), belum = v.filter(x => keadaan(x) === 'belum').length;
  $('#tab-hpp').innerHTML = `<h2>Produk &amp; HPP</h2>
  <p>HPP disimpan sekali di SKU master, lalu dihubungkan ke tiap variasi di tokomu. Satu SKU bisa dipakai banyak variasi dan banyak toko.</p>
  <div class="saring" role="group" aria-label="Tampilan"><button data-lihat="produk" aria-pressed="${lihatHpp === 'produk'}">Produk di toko${v.length ? ' (' + v.length + ')' : ''}</button><button data-lihat="sku" aria-pressed="${lihatHpp === 'sku'}">SKU master (${data.produk.length})</button></div>
  <div id="isiHpp">${lihatHpp === 'sku' ? gambarSku() : gambarProdukToko(v, belum)}</div>`;
}

function gambarProdukToko(v, belum) {
  if (!info.produk) return `<div class="kosong"><h3>Produk toko ini belum dibaca</h3><p>${info.akun ? 'Ekstensi membuka halaman Produk Saya di latar dan mengambil daftarnya, biasanya kurang dari semenit.' : 'Pasang ekstensi di profil Chrome toko ini dulu, lalu pasangkan akunnya.'}</p>${info.akun ? '<button class="utama" data-minta="toko">Baca produk toko</button>' : '<button class="garis" data-tab="ekstensi">Buka tab Ekstensi Chrome</button>'}${info.galat.produk ? '<p class="galat">' + esc(info.galat.produk) + '</p>' : ''}</div>`;
  const sama = v.filter(x => keadaan(x) === 'belum' && skuSama(x)), tebakan = v.filter(x => keadaan(x) === 'belum' && !skuSama(x) && tebakPasti(x)), pastikan = v.filter(x => keadaan(x) === 'pastikan').length;
  const q = cariHpp.toLowerCase(), cocok = x => (saringHpp === 'semua' || keadaan(x) === saringHpp) && (x.nama + ' ' + x.variasi + ' ' + x.sku + ' ' + (data.pasangan[x.kode] || {}).sku).toLowerCase().includes(q);
  const kelompok = info.produk.daftar.map(p => ({ p, l: v.filter(x => x.kodeProduk === p.id && cocok(x)) })).filter(x => x.l.length);
  return `<div class="alat"><label>Cari<input id="cari" type="search" value="${esc(cariHpp)}" placeholder="Nama, variasi, atau SKU"></label>
  <div class="saring rapat" role="group" aria-label="Saring variasi">${[['semua', 'Semua', v.length], ['belum', 'Belum terhubung', belum], ['pastikan', 'Perlu dipastikan', pastikan], ['siap', 'Siap', v.length - belum - pastikan]].map(([i, t, n]) => `<button data-saringhpp="${i}" aria-pressed="${saringHpp === i}">${t} (${n})</button>`).join('')}</div>
  <span class="kecil kanan">Dibaca ${waktuTg(info.produk.t)}${info.produk.lengkap ? '' : ', belum lengkap'} <button class="garis mini" data-minta="toko">Baca ulang</button></span></div>
  ${sama.length || tebakan.length ? `<div class="info"><span>${sama.length ? sama.length + ' variasi punya SKU yang sama dengan SKU master.' : ''} ${tebakan.length ? tebakan.length + ' variasi bisa ditebak dari namanya, tetap perlu kamu pastikan.' : ''}</span><span class="tombol">${sama.length ? `<button class="utama mini" id="hubungkanSama">Hubungkan ${sama.length} yang SKU-nya sama</button>` : ''}${tebakan.length ? `<button class="garis mini" id="hubungkanTebakan">Isi ${tebakan.length} dari tebakan</button>` : ''}</span></div>` : ''}
  ${kelompok.map(({ p, l }) => `<article class="produk"><header>${p.gambar ? `<img src="https://down-id.img.susercontent.com/file/${esc(p.gambar)}_tn" alt="" width="48" height="48" loading="lazy" referrerpolicy="no-referrer">` : ''}<div><b>${esc(p.nama)}</b><span class="kecil">ID ${esc(p.id)}</span></div></header>${l.map(barisVariasi).join('')}</article>`).join('') || '<p class="kosong">Tidak ada variasi di kelompok ini.</p>'}`;
}

function barisVariasi(x) {
  const p = data.pasangan[x.kode], m = p && produk(p.sku), k = keadaan(x), s = !m && (skuSama(x) || tebak(x));
  if (skuBaru === x.kode) return `<form class="vbaris baru" data-skubaru="${esc(x.kode)}"><label>Nama SKU master<input name="nama" required maxlength="150" value="${esc((x.nama.split(/ [-|] /)[0].slice(0, 60) + ' ' + x.variasi).trim())}"></label><label>SKU<input name="sku" required maxlength="100" value="${esc(x.sku && !skuSama(x) ? x.sku : '')}"></label><label>HPP (Rp)<input name="hpp" type="number" min="0" step="1" required></label><span class="tombol"><button class="utama mini">Simpan</button><button type="button" class="garis mini" data-bukabaru="">Batal</button></span></form>`;
  return `<div class="vbaris"><div><b>${esc(x.variasi || 'Tanpa variasi')}</b><span class="kecil">${x.sku ? 'SKU Shopee: ' + esc(x.sku) : 'SKU Shopee kosong'}</span><span class="kecil">${x.harga ? rp(x.harga) : 'Harga ?'}, stok ${x.stok.toLocaleString('id-ID')}</span></div>
  <label>SKU master<input list="daftarProduk" data-pasang="${esc(x.kode)}" value="${esc(m ? p.sku : '')}" placeholder="Ketik nama atau SKU"></label>
  <label class="sempit">Jumlah<input type="number" min="1" max="1000" step="1" data-kali="${esc(x.kode)}" value="${m ? p.kali || 1 : ''}"${m ? '' : ' disabled'}></label>
  <div class="hpp">${m ? `<b>${rp(m.hpp * (p.kali || 1))}</b><span class="kecil">${(p.kali || 1) > 1 ? rp(m.hpp) + ' × ' + p.kali : esc(m.nama)}</span>` : '<span class="kecil">Belum ada HPP</span>'}</div>
  <div class="aksi">${k === 'siap' ? '<span class="ok">Siap</span>' : k === 'pastikan' ? (m.sumber === 'Contoh' ? `<span class="ask">HPP contoh</span><button class="garis mini" data-asli="${esc(m.sku)}" data-yakini="${esc(x.kode)}">Pakai angka ini</button>` : `<button class="utama mini" data-yakin="${esc(x.kode)}">Ya, benar</button>`) : `${s ? `<button class="garis mini" data-usul="${esc(x.kode)}" data-sku="${esc(s.sku)}">Pakai ${esc(s.nama.slice(0, 28))}</button>` : ''}<button class="garis mini" data-bukabaru="${esc(x.kode)}">SKU baru</button>`}</div></div>`;
}

function gambarSku() {
  const q = cariHpp.toLowerCase(), l = data.produk.filter(p => (p.nama + ' ' + p.sku).toLowerCase().includes(q)), pakai = {};
  for (const p of Object.values(data.pasangan)) pakai[p.sku] = (pakai[p.sku] || 0) + 1;
  return `<div class="alat"><label>Cari<input id="cari" type="search" value="${esc(cariHpp)}" placeholder="Nama atau SKU"></label><span class="tombol kanan"><button class="garis" id="eksporHpp">Ekspor HPP</button><label class="garis tombolFile">Impor HPP<input type="file" id="imporHpp" accept=".json"></label></span></div>
  <details class="panel"><summary>Tambah SKU master</summary><form class="alat" id="baru"><label>Nama produk<input name="nama" required maxlength="150"></label><label>SKU<input name="sku" required maxlength="100"></label><label>HPP (Rp)<input name="hpp" type="number" min="0" step="1" required></label><button class="utama">Tambah</button></form></details>
  <div class="scroll"><table><thead><tr><th>Produk</th><th>SKU</th><th class="num">HPP satuan (Rp)</th><th class="num">Dipakai</th><th>Sumber</th><th></th></tr></thead><tbody>${l.map(p => `<tr><td>${esc(p.nama)}</td><td class="kecil">${esc(p.sku)}</td><td class="num"><input type="number" min="0" step="1" style="width:120px" data-hpp="${esc(p.sku)}" value="${p.hpp}" aria-label="HPP ${esc(p.nama)}"></td><td class="num">${pakai[p.sku] ? pakai[p.sku] + ' variasi' : '<span class="kecil">Belum</span>'}</td><td>${p.sumber === 'Contoh' ? '<span class="ask">Contoh</span>' : esc(p.sumber)}<br><span class="kecil">${tgl(p.tanggal)}</span></td><td><button class="garis mini" data-hapus="${esc(p.sku)}">Hapus</button></td></tr>`).join('') || '<tr><td colspan="6">SKU tidak ditemukan.</td></tr>'}</tbody></table></div>
  <p class="kecil">Ekspor menyimpan SKU master dan pasangannya ke satu file, untuk diimpor di PC lain.</p>`;
}
GAMBAR.hpp = () => { gambarHpp(); };

function tambahSku(f) {
  const x = new FormData(f), sku = x.get('sku').trim(), nama = x.get('nama').trim(), hpp = Math.round(Number(x.get('hpp')));
  if (!sku || !nama) { kabar('Nama dan SKU wajib diisi.', true); return null; }
  if (produk(sku)) { kabar('SKU itu sudah ada. Ubah HPP-nya di SKU master.', true); return null; }
  data.produk.unshift({ sku, nama, hpp, sumber: 'Diisi manual', tanggal: hariIni() }); return sku;
}
document.addEventListener('click', e => {
  const b = e.target.closest('button'), d = b && b.dataset; if (!b || $('#tab-hpp').hidden) return;
  if (d.lihat) { lihatHpp = d.lihat; cariHpp = ''; gambarHpp(); }
  else if (b.id === 'eksporHpp') { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify({ jenis: 'hpp-automation-campaign', produk: data.produk, pasangan: data.pasangan }, null, 1)], { type: 'application/json' })); a.download = 'HPP ' + hariIni() + '.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
  else if (d.saringhpp) { saringHpp = d.saringhpp; gambarHpp(); }
  else if ('bukabaru' in d) { skuBaru = d.bukabaru || null; gambarHpp(); document.querySelector('[data-skubaru] [name=hpp]')?.focus(); }
  else if (b.id === 'hubungkanSama' || b.id === 'hubungkanTebakan') {
    for (const x of variasiToko().filter(x => keadaan(x) === 'belum')) {
      const s = skuSama(x), t = b.id === 'hubungkanSama' ? s && { sku: s.sku, kali: 1, yakin: true } : !s && tebakPasti(x);
      if (t) data.pasangan[x.kode] = t;
    }
    if (b.id === 'hubungkanTebakan') saringHpp = 'pastikan';
    simpan(); gambarHpp();
  }
});
document.addEventListener('submit', e => {
  const f = e.target; if (f.id !== 'baru' && !f.dataset.skubaru) return;
  e.preventDefault(); const sku = tambahSku(f); if (!sku) return;
  if (f.dataset.skubaru) { data.pasangan[f.dataset.skubaru] = { sku, kali: 1, yakin: true }; skuBaru = null; } else cariHpp = '';
  simpan(); gambarToko(); gambarHpp();
});
document.addEventListener('input', e => {
  if (e.target.id !== 'cari') return;
  cariHpp = e.target.value; gambarHpp();
  const c = $('#cari'); c.focus(); c.setSelectionRange(cariHpp.length, cariHpp.length);
});
document.addEventListener('error', e => { if (e.target.tagName === 'IMG' && e.target.closest('.produk')) e.target.remove(); }, true);
document.addEventListener('change', async e => {
  if (e.target.id !== 'imporHpp' || !e.target.files[0]) return;
  try {
    const j = JSON.parse(await e.target.files[0].text().catch(() => '')); if (j.jenis !== 'hpp-automation-campaign' || !Array.isArray(j.produk) || !j.pasangan) throw 0;
    const l = j.produk.filter(p => p && typeof p.sku === 'string' && p.sku && typeof p.nama === 'string' && Number.isFinite(p.hpp) && p.hpp >= 0), ganti = l.filter(p => produk(p.sku) && produk(p.sku).hpp !== p.hpp).length;
    if (!confirm('Impor ' + l.length + ' SKU?' + (ganti ? ' HPP ' + ganti + ' SKU yang sudah ada akan diganti.' : ''))) return gambarHpp();
    for (const p of l) { const x = { sku: p.sku.slice(0, 100), nama: p.nama.slice(0, 150), hpp: Math.round(p.hpp), sumber: String(p.sumber || 'Impor').slice(0, 40), tanggal: String(p.tanggal || hariIni()).slice(0, 10) }, ada = produk(p.sku); ada ? Object.assign(ada, x) : data.produk.push(x); }
    for (const [k, p] of Object.entries(j.pasangan)) if (/^\d{1,20}$/.test(k) && p && produk(p.sku) && !data.pasangan[k]) data.pasangan[k] = { sku: p.sku, kali: Number.isInteger(p.kali) && p.kali > 0 ? p.kali : 1, yakin: !!p.yakin };
    simpan(); gambarToko(); gambarHpp();
  } catch { kabar('File ini bukan hasil Ekspor HPP.', true); gambarHpp(); }
});
