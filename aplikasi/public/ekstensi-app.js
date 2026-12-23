'use strict';
// Tab Ekstensi Chrome. Memakai fungsi dari app.js.
let eksGalat = '';
async function ekstensiStatus(aksi = '', isi) {
  const r = await fetch('/api/ekstensi' + aksi, isi ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) } : {});
  const j = await r.json(); if (!r.ok) throw new Error(j.pesan);
  return j;
}
let eksTeks = '', eksData = null;
function hasilSesi(x) {
  if (x.paksa) return 'Dicek ulang pada pencarian berikutnya';
  if (x.galat) return '<span class="no">Gagal</span><br><span class="kecil">' + esc(x.galat) + '</span>';
  if (!x.hasil) return '<span class="kecil">Belum dihitung</span>';
  const h = x.hasil;
  return (h.simulasi ? 'Simulasi, tidak dikirim' : x.usulan ? `<span class="${STATUS[x.usulan][0]}">${STATUS[x.usulan][1]}</span>` : '<span class="kecil">Tidak diusulkan</span>') + `<br><span class="kecil">${h.cocok} cocok, ${h.cek} perlu dicek, ${h.lewati} dilewati${h.tanpaHpp ? ', ' + h.tanpaHpp + ' tanpa HPP' : ''}</span>`;
}
async function bukaHitungan(id) {
  const x = eksData.sesi.find(s => s.id === id), r = await fetch('/api/ekstensi/excel?id=' + encodeURIComponent(id));
  if (!r.ok) throw new Error((await r.json()).pesan);
  if (x.tokoId && x.tokoId !== toko().id) { tokoId = x.tokoId; gambarToko(); }
  campaign = x.jenis; bukaTab('campaign');
  await bacaFile(new File([await r.arrayBuffer()], decodeURIComponent(r.headers.get('X-Nama'))));
}
async function gambarEkstensi(paksa = true) {
  const el = $('#tab-ekstensi'); let s;
  try { s = await ekstensiStatus(); } catch (e) { el.innerHTML = '<h2>Ekstensi Chrome</h2><p class="galat">' + esc(e.message) + '</p>'; return; }
  const teks = JSON.stringify({ ...s, proses: 0 }); if (!paksa && teks === eksTeks) return; eksTeks = teks; eksData = s;
  const buka = el.querySelector('details') ? el.querySelector('details').open : !s.akun.length, pc = [...el.querySelectorAll('.pc')].map(x => x.open);
  el.innerHTML = `<h2>Ekstensi Chrome</h2><p>Mencari campaign, mengunduh Excel-nya, mengirim usulan ke Telegram, lalu mengunggah yang kamu setujui. Dipasang di tiap profil Chrome yang berisi toko. Mode otomatis atau manual diatur per toko di Beranda.</p>
  <details${buka ? ' open' : ''}><summary>Pasang di profil Chrome lain, di PC ini</summary><ol class="langkah">
  <li>Buka profil Chrome toko itu, lalu login ke <strong>seller.shopee.co.id</strong>. Aplikasi dan bot Telegram tidak perlu dipasang lagi.</li>
  <li>Buka <strong>chrome://extensions</strong> di profil Chrome toko itu, lalu nyalakan <strong>Mode developer</strong> di kanan atas. Biarkan tetap menyala, supaya ekstensi bisa memperbarui diri.</li>
  <li>Klik <strong>Muat yang belum dibuka</strong> (Load unpacked), lalu pilih folder <strong>ekstensi</strong> di dalam folder Automation Campaign Marketplace.</li>
  <li>Klik ikon ekstensi Automation Campaign, tempel kode ini, lalu Sambungkan:<br><code class="kunci">${esc(s.kunci)}</code> <button class="garis mini" data-eks="salin">Salin</button></li>
  <li>Tunggu 2 sampai 5 menit. Ekstensi mengenali akunnya, membuat toko di aplikasi, lalu membaca <strong>produk, program biaya, komisi affiliate, dan voucher</strong> sendiri. Ringkasannya dikirim ke Telegram.</li>
  <li>Pilih toko itu di kiri atas, lalu isi yang tidak bisa dibaca dari Shopee: <strong>HPP</strong> di tab Produk &amp; HPP (SKU yang sama dengan toko lain cukup dihubungkan), serta <strong>untung minimal</strong> dan <strong>voucher yang dihitung</strong> di tab Aturan toko.</li>
  <li>Klik <strong>Cari campaign sekarang</strong> di Beranda. Usulan pertama masuk ke Telegram.</li>
  <li>Kalau mau langsung terunggah setelah disetujui, nyalakan <strong>Unggah otomatis</strong> di ikon ekstensi profil itu.</li></ol>
  <p class="kecil">Kalau tokonya sudah kamu buat lebih dulu lewat Tambah toko dan namanya berbeda dengan akun Shopee, pasangkan sekali di tabel di bawah.</p></details>
  <details class="pc"><summary>Pindah ke PC lain</summary><p>Untuk memindahkan semuanya, termasuk HPP, riwayat, dan bot Telegram.</p><ol class="langkah">
  <li>Tutup jendela hitam aplikasi di PC lama, dan jangan dijalankan lagi di sana.</li>
  <li>Salin seluruh folder <strong>Automation Campaign Marketplace</strong> ke PC baru, misalnya lewat flashdisk. Folder ini berisi kunci bot Telegram, jadi jangan dikirim ke orang lain.</li>
  <li>Di PC baru, pasang <strong>Node.js</strong> versi LTS dari <a href="https://nodejs.org" target="_blank" rel="noopener">nodejs.org</a>, lalu buka <strong>Buka Aplikasi.cmd</strong>.</li>
  <li>Pasang ekstensi di tiap profil Chrome dengan panduan di atas. Tokonya langsung dikenali dan kodenya tetap sama.</li></ol></details>
  <details class="pc"><summary>Pasang di PC kedua</summary><p>Tiap PC punya aplikasi, data, dan bot sendiri. Datanya tidak saling tersambung, jadi HPP yang diubah di satu PC tidak ikut berubah di PC lain.</p><ol class="langkah">
${versiInfo && versiInfo.repo ? `<li>Di PC lain, buka <a href="https://github.com/${esc(versiInfo.repo)}" target="_blank" rel="noopener">github.com/${esc(versiInfo.repo)}</a>, klik Code, lalu Download ZIP, dan ekstrak.</li>
  <li>Di PC ini, tekan <strong>Ekspor HPP</strong> di tab Produk &amp; HPP bagian SKU master. Impor file itu di PC lain setelah aplikasinya terbuka.</li>` : '<li>Di PC ini, buka <strong>Siapkan untuk PC lain.cmd</strong>, lalu salin folder yang muncul ke PC lain. Isinya program dan daftar HPP, tanpa kunci bot dan tanpa riwayat.</li>'}
  <li>Pasang <strong>Node.js</strong> versi LTS dari <a href="https://nodejs.org" target="_blank" rel="noopener">nodejs.org</a>, lalu buka <strong>Buka Aplikasi.cmd</strong> di folder itu.</li>
  <li>Di tab Telegram, sambungkan <strong>bot baru</strong> dari @BotFather. Satu bot hanya bisa dipakai satu PC. Kalau dipakai berdua, tombol Setujui bisa tidak terbaca.</li>
  <li>Pasang ekstensi di profil Chrome-nya dengan panduan pertama, memakai kode dari aplikasi di PC itu.</li>
  <li>Satu toko cukup dipasang di satu PC. Kalau di dua-duanya, campaign yang sama bisa diusulkan dua kali.</li></ol></details>
  <h2 class="jarak">Akun Shopee yang dikenali</h2>
  ${s.akun.length ? `<div class="scroll"><table><thead><tr><th>Akun Shopee</th><th>Toko di aplikasi</th><th>Cara mencari</th><th>Pencarian terakhir</th><th>Terakhir terlihat</th></tr></thead><tbody>${s.akun.map(a => `<tr><td>${esc(a.nama)}</td><td><select data-akun="${esc(a.nama)}" aria-label="Toko untuk ${esc(a.nama)}"><option value="">Pilih toko</option>${data.toko.map(t => `<option value="${esc(t.id)}"${t.id === a.tokoId ? ' selected' : ''}>${esc(t.nama)}</option>`).join('')}${a.tokoId ? '' : '<option value="+">Buat toko baru</option>'}</select></td><td>${a.cara === 'otomatis' ? 'Otomatis' : 'Manual'}</td><td class="kecil">${a.cari ? waktuTg(a.cari.t) + '<br>' + esc(a.cari.teks) : 'Belum'}</td><td class="kecil">${waktuTg(a.dilihat)}${a.diam ? '<br><span class="no">Tidak terpantau</span>' : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p>Belum ada. Pasang ekstensi dengan panduan di atas.</p>'}
  <h2 class="jarak">Pengaturan pencarian</h2><div class="dua">${[['jam', 'Mode otomatis mencari setiap', 'Selama Chrome dan aplikasi ini terbuka', 'jam'], ['hari', 'Ambil sesi yang ditutup dalam', 'Sesi yang masih jauh menunggu gilirannya', 'hari'], ['maks', 'Paling banyak per pencarian', 'Sisanya dilanjutkan pada pencarian berikutnya', 'sesi']].map(([k, n, t, u]) => `<label class="baris"><span class="teks">${n}<small>${t}</small></span><input type="number" data-eksatur="${k}" min="${s.batasAtur[k][1]}" max="${s.batasAtur[k][2]}" value="${s.atur[k]}"><span class="unit">${u}</span></label>`).join('')}</div>
  ${s.program.length ? `<h2 class="jarak">Program campaign</h2><p class="kecil">Program yang semua sesinya kosong dimatikan sendiri. Kalau kamu nyalakan lagi, program itu tidak akan dimatikan otomatis.</p><div class="scroll"><table><thead><tr><th>Pantau</th><th>Program</th><th>Akun</th><th>Terakhir dilihat</th></tr></thead><tbody>${s.program.map(p => `<tr><td><input type="checkbox" data-pantau="${esc(p.id)}" aria-label="Pantau ${esc(p.nama)}"${p.pantau ? ' checked' : ''}></td><td>${esc(p.nama)}${p.sepi ? '<br><span class="kecil">Dimatikan, tidak pernah ada produkmu yang memenuhi syarat</span>' : ''}${p.galat ? '<br><span class="kecil">' + esc(p.galat) + '</span>' : ''}</td><td>${esc(p.akun)}</td><td class="kecil">${p.dipindai ? waktuTg(p.dipindai) : 'Belum'}</td></tr>`).join('')}</tbody></table></div>` : ''}
  <div class="galat" role="alert">${esc(eksGalat)}</div>
  <p class="jarak"><button class="garis" data-eks="kunci">Ganti kode sambungan</button></p>`;
  el.querySelectorAll('.pc').forEach((x, i) => { x.open = !!pc[i]; });
}
GAMBAR.ekstensi = () => { eksGalat = ''; gambarEkstensi(); };
setInterval(() => { if (!$('#tab-ekstensi').hidden && !document.hidden && !['SELECT', 'INPUT'].includes(document.activeElement?.tagName)) gambarEkstensi(false); }, 3000);
document.addEventListener('click', async e => {
  const h = e.target.closest('[data-hitungan],[data-ulangi]');
  if (h) { try { if (h.dataset.hitungan) return await bukaHitungan(h.dataset.hitungan); await ekstensiStatus('/ulangi', { id: h.dataset.ulangi }); eksGalat = ''; } catch (x) { eksGalat = x.message; } return gambarBeranda(); }
  const a = e.target.closest('[data-eks]')?.dataset.eks; if (!a) return;
  if (a === 'salin') { try { await navigator.clipboard.writeText($('.kunci').textContent); kabar('Kode disalin'); } catch { kabar('Tidak bisa menyalin. Blok kodenya lalu tekan Ctrl+C.', true); } }
  if (a === 'kunci' && confirm('Ganti kode? Semua ekstensi yang sudah tersambung harus diisi kode baru.')) { try { await ekstensiStatus('/kunci', {}); eksGalat = ''; } catch (x) { eksGalat = x.message; } gambarEkstensi(); }
});
document.addEventListener('change', async e => {
  const el = e.target, k = el.dataset;
  if (k.pantau || k.eksatur) {
    try { await ekstensiStatus(...(k.pantau ? ['/pantau', { id: k.pantau, pantau: el.checked }] : ['/atur', { nama: k.eksatur, nilai: Number(el.value) }])); eksGalat = ''; kabar('Tersimpan'); } catch (x) { eksGalat = x.message; }
    el.blur(); return gambarEkstensi();
  }
  if (!k.akun) return;
  try {
    let id = el.value;
    if (id === '+') {
      const nama = (prompt('Nama toko', k.akun) || '').trim(); if (!nama) { el.blur(); return gambarEkstensi(); }
      id = 't' + Date.now(); data.toko.push({ id, nama, atur: structuredClone(Biaya.PENGATURAN) }); simpan();
    }
    await tuntas(); await ekstensiStatus('/akun', { akun: k.akun, tokoId: id }); eksGalat = ''; gambarToko();
    kabar(el.value === '+' ? 'Toko dibuat. Aturannya ada di tab Aturan toko.' : 'Tersimpan');
  } catch (x) { eksGalat = x.message; }
  e.target.blur(); gambarEkstensi();
});
