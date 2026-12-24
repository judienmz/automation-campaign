'use strict';
// Beranda: keadaan toko, yang perlu dikerjakan, dan campaign yang masih buka. Dimuat terakhir, jadi juga memulai aplikasi.
let berandaTeks = '', permintaan = '';
const akunIni = () => eksData && eksData.akun.find(a => a.nama === info.akun);
const hariLagi = t => { const j = (t - Date.now()) / 36e5; return j < 24 ? Math.max(1, Math.floor(j)) + ' jam lagi' : Math.floor(j / 24) + ' hari lagi'; };

async function gambarBeranda(paksa = true) {
  const el = $('#tab-beranda'), id = toko().id;
  try { [eksData] = await Promise.all([ekstensiStatus(), panggil(''), muatInfo()]); } catch (e) { el.innerHTML = '<h2>' + esc(toko().nama) + '</h2><p class="galat">' + esc(e.message) + '</p>'; return; }
  if (el.hidden || id !== toko().id) return;
  const teks = JSON.stringify([id, { ...eksData, proses: 0, akun: eksData.akun.map(a => ({ ...a, dilihat: Math.floor(a.dilihat / 6e5) })) }, tgs, info, data.rev, permintaan]); if (!paksa && teks === berandaTeks) return; berandaTeks = teks;
  const a = akunIni(), v = variasiToko(), belum = v.filter(x => keadaan(x) === 'belum').length, pastikan = v.filter(x => keadaan(x) === 'pastikan').length;
  const u = tgs.usulan.filter(x => x.toko === toko().nama), n = s => u.filter(x => x.status === s).length, sesi = eksData.sesi.filter(s => s.tokoId === id), aktif = eksData.program.filter(p => a && p.akun === a.nama && !p.pantau && p.sepi);
  const jauh = a && Date.now() - a.dilihat > 10 * 60e3, tugas = [];
  const tambah = (judul, ket, tombol) => tugas.push(`<li><div><b>${judul}</b><span class="kecil">${ket}</span></div>${tombol}</li>`);
  if (!a) tambah('Pasang ekstensi Chrome', 'Di profil Chrome tempat toko ini login.', '<button class="utama mini" data-tab="ekstensi">Cara pasang</button>');
  if (a && !info.produk) tambah('Baca produk dan aturan toko', 'Supaya HPP dan biaya mengikuti keadaan tokomu.', '<button class="utama mini" data-minta="toko">Baca sekarang</button>');
  if (n('menunggu')) tambah(n('menunggu') + ' usulan menunggu jawaban', 'Pilih produknya, lalu setujui atau tolak sebelum batas waktunya.', '<button class="utama mini" data-tab="usulan">Putuskan</button>');
  if (n('disetujui')) tambah(n('disetujui') + ' usulan belum diunggah', 'Nyalakan Unggah otomatis di ikon ekstensi, atau unggah dari halaman sesinya.', '<button class="garis mini" data-tab="usulan">Lihat</button>');
  if (belum) tambah(belum + ' variasi belum punya HPP', 'Belum bisa diikutkan campaign apa pun.', '<button class="garis mini" data-kehpp="belum">Hubungkan</button>');
  if (pastikan) tambah(pastikan + ' pasangan HPP perlu dipastikan', 'Sampai dipastikan, hasilnya selalu "Perlu dicek".', '<button class="garis mini" data-kehpp="pastikan">Periksa</button>');
  const cari = !a ? 'Belum tersambung' : a.jalan ? 'Robot sedang bekerja' : a.minta ? (a.minta.jenis === 'cari' ? 'Pencarian' : 'Pembacaan toko') + ' diminta, menunggu Chrome' : a.cari ? waktuTg(a.cari.t) + '. ' + esc(a.cari.teks) : 'Belum pernah mencari';
  el.innerHTML = `<div class="kepala"><div><h2>${esc(toko().nama)}</h2><p>${cari}</p></div>
  ${a ? `<div class="tombol"><button class="utama" data-minta="cari"${a.minta || a.jalan ? ' disabled' : ''}>Cari campaign sekarang</button></div>` : ''}</div>
  <div id="proses" class="proses" hidden></div>
  <dl class="angka"><div><dt>Campaign masih buka</dt><dd>${sesi.length}</dd></div><div><dt>Menunggu jawabanmu</dt><dd class="${n('menunggu') ? 'ask' : ''}">${n('menunggu')}</dd></div><div><dt>Menunggu Shopee</dt><dd>${u.reduce((x, y) => x + (y.shopee.tunggu || 0), 0)} <small>variasi</small></dd></div><div><dt>Disetujui Shopee</dt><dd class="ok">${u.reduce((x, y) => x + (y.shopee.setuju || 0), 0)} <small>variasi</small></dd></div></dl>
  ${a ? `<div class="panel tipis"><div class="kepala"><div><h3>Cara mencari campaign</h3><p class="kecil">${a.cara === 'otomatis' ? 'Mencari sendiri tiap ' + eksData.atur.jam + ' jam selama Chrome toko ini terbuka.' : 'Hanya mencari kalau kamu klik di sini, di ikon ekstensi, ' + (tgs.orang ? 'mengirim /cari di Telegram, ' : '') + 'atau menyuruh Claude dan ChatGPT.'}${jauh ? ' <span class="ask">Chrome toko ini terakhir terlihat ' + waktuTg(a.dilihat) + '.</span>' : ''}</p></div><div class="pilih" role="group" aria-label="Cara mencari"><button data-cara="otomatis" aria-pressed="${a.cara === 'otomatis'}">Otomatis</button><button data-cara="manual" aria-pressed="${a.cara === 'manual'}">Manual</button></div></div></div>` : ''}
  <h3 class="jarak">Yang perlu kamu lakukan</h3>${tugas.length ? '<ul class="tugas">' + tugas.join('') + '</ul>' : '<p class="ok">Semua beres.</p>'}
  <h3 class="jarak">Campaign yang masih buka</h3>
  ${sesi.length ? `<div class="scroll"><table><thead><tr><th>Sesi</th><th>Nominasi ditutup</th><th>Hasil hitungan</th><th></th></tr></thead><tbody>${sesi.map(x => `<tr><td class="nama"><b title="${esc(x.nama)}">${esc(x.nama)}</b></td><td>${hariLagi(x.sampai)}<br><span class="kecil">${waktuTg(x.sampai)}</span></td><td>${hasilSesi(x)}</td><td><span class="tombol">${x.usulan === 'menunggu' ? '<button class="utama mini" data-tab="usulan">Putuskan</button>' : ''}${x.ada ? `<button class="garis mini" data-hitungan="${esc(x.id)}">Lihat hitungan</button>` : ''}${x.dicek ? `<button class="garis mini" data-ulangi="${esc(x.id)}"${x.paksa ? ' disabled' : ''}>Cek ulang</button>` : ''}</span></td></tr>`).join('')}</tbody></table></div><p class="kecil">Lihat hitungan untuk memilih sendiri produknya, termasuk yang tidak cocok. Cek ulang membuat usulan baru pada pencarian berikutnya, misalnya setelah HPP atau aturan toko diubah.</p>` : '<p class="kosong">Belum ada. Jalankan pencarian campaign.</p>'}
  ${aktif.length ? '<p class="kecil">Tidak dipantau karena selalu kosong: ' + aktif.map(p => esc(p.nama)).join(', ') + '. Bisa dinyalakan lagi di tab Ekstensi Chrome.</p>' : ''}
  <div class="galat" role="alert">${esc(eksGalat)}</div>`;
  prosesKini = eksData.proses || []; gambarProses();
}
GAMBAR.beranda = () => { eksGalat = ''; gambarBeranda(); };
setInterval(() => { if (!$('#tab-beranda').hidden && !document.hidden) gambarBeranda(false); }, 4000);
// Data yang diubah lewat AI atau dibaca ekstensi langsung tampil, selama tidak ada yang sedang diketik.
setInterval(async () => {
  if (document.hidden || jeda || !data) return;
  const baru = await fetch('/api/data').then(r => r.json()).catch(() => null), ubah = await muatInfo(), ketik = ['INPUT', 'SELECT'].includes(document.activeElement?.tagName) && document.activeElement.id !== 'toko';
  const lain = baru && baru.rev > data.rev && !jeda; if (lain) terima(baru);
  if ((lain || ubah) && !ketik && ['hpp', 'atur'].includes(tabAktif())) { gambarToko(); GAMBAR[tabAktif()](); }
}, 6000);

document.addEventListener('click', async e => {
  const b = e.target.closest('button'), d = b && b.dataset; if (!b) return;
  if (d.kehpp) { lihatHpp = 'produk'; saringHpp = d.kehpp; cariHpp = ''; return bukaTab('hpp'); }
  if (!d.minta && !d.cara) return;
  try {
    if (d.minta) { permintaan = (await ekstensiStatus('/minta', { jenis: d.minta, tokoId: toko().id })).teks; kabar(permintaan); setTimeout(() => { permintaan = ''; }, 60e3); }
    else await ekstensiStatus('/cara', { akun: info.akun, cara: d.cara });
  } catch (x) { kabar(x.message, true); }
  if (tabAktif() === 'beranda') gambarBeranda();
});

function terima(j) {
  data = j;
  for (const t of data.toko) t.atur = { ...Biaya.PENGATURAN, ...t.atur, tarif: { ...Biaya.TARIF, ...(t.atur || {}).tarif } };
}
fetch('/api/data').then(async r => {
  const j = await r.json(); if (!r.ok) throw new Error(j.pesan);
  terima(j); bukaTab('beranda');
}).catch(e => { $('main').textContent = 'Data tidak bisa dimuat. ' + e.message; });
