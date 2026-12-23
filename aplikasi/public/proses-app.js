'use strict';
// Progres kerja robot dan versi aplikasi. Memakai fungsi dari app.js.
let prosesKini = [], prosesAda = false, versiInfo = null, updateJalan = false;
const lamanya = ms => { const d = Math.floor(ms / 1000); return d < 60 ? d + ' detik' : Math.floor(d / 60) + ' menit ' + d % 60 + ' detik'; };
const putar = '<span class="putar" aria-hidden="true"></span>';
const TANDA = { beres: '✓', gagal: '!', nanti: '' };
// Bagiannya diperbarui di tempat, supaya animasinya tidak mulai dari awal tiap detik.
function gambarProses() {
  const w = $('#proses'); if (w) {
    const a = eksData && eksData.akun.find(a => a.nama === info.akun), p = prosesKini.find(p => p.tokoId === toko().id) || prosesKini.find(p => !p.tokoId);
    const nunggu = !p && a && a.minta;
    const bentuk = p ? p.akun + p.judul + p.fase.length : nunggu ? 'nunggu' : ''; w.hidden = !bentuk;
    if (w.dataset.bentuk !== bentuk) {
      w.dataset.bentuk = bentuk;
      w.innerHTML = !bentuk ? '' : `<div class="atas"><span class="lambang">${putar}</span><div><h3></h3><p class="kini"></p></div><span class="angkaPersen"></span></div><div class="bar" role="progressbar" aria-label="Kemajuan" aria-valuemin="0" aria-valuemax="100"><i></i></div><ol class="fase"></ol><p class="kecil lama"></p>`;
    }
    if (nunggu) { w.className = 'proses tunggu'; w.querySelector('h3').textContent = (nunggu.jenis === 'cari' ? 'Pencarian campaign' : 'Pembacaan toko') + ' akan dimulai'; w.querySelector('.kini').textContent = 'Menunggu Chrome toko ini, biasanya kurang dari satu menit.'; w.querySelector('.lama').textContent = Date.now() - a.dilihat > 90e3 ? 'Chrome toko ini sepertinya tertutup. Buka profilnya supaya bisa mulai.' : ''; }
    if (p) {
      w.className = 'proses' + (p.henti ? ' henti' : p.selesai ? ' beres' : '');
      w.querySelector('.lambang').innerHTML === '' || (w.querySelector('.lambang').dataset.s !== String(p.selesai) && (w.querySelector('.lambang').innerHTML = p.selesai ? '<span class="tanda">' + (p.henti ? '!' : '✓') + '</span>' : putar, w.querySelector('.lambang').dataset.s = String(p.selesai)));
      w.querySelector('h3').textContent = p.henti ? p.judul + ' berhenti' : p.selesai ? p.judul + ' selesai' : p.judul;
      w.querySelector('.kini').textContent = p.nama + (p.rinci ? '. ' + p.rinci : ''); w.querySelector('.angkaPersen').textContent = p.persen + '%';
      w.querySelector('.bar i').style.width = p.persen + '%'; w.querySelector('.bar').setAttribute('aria-valuenow', p.persen);
      const f = p.fase.map(f => `<li class="${f.s}"${f.galat ? ' title="' + esc(f.galat) + '"' : ''}><span class="bulat">${TANDA[f.s] ?? ''}</span>${esc(f.nama)}${f.galat ? '<small>' + esc(f.galat) + '</small>' : ''}</li>`).join(''); const el = w.querySelector('.fase'); if (el.dataset.f !== f) { el.dataset.f = f; el.innerHTML = f; }
      w.querySelector('.lama').textContent = (p.henti ? 'Berhenti setelah ' : p.selesai ? 'Selesai dalam ' : 'Berjalan ') + lamanya(p.lama) + (p.selesai ? '' : '. Tab Shopee yang terbuka jangan ditutup.');
    }
  }
  const k = $('#kerja'), l = prosesKini.filter(p => !p.selesai), bentuk = l.map(p => p.akun).join();
  if (k.dataset.b !== bentuk) { k.dataset.b = bentuk; k.innerHTML = l.map(() => `<button data-tab="beranda">${putar}<span><b></b><small></small><span class="bar"><i></i></span></span></button>`).join(''); }
  [...k.children].forEach((b, i) => { b.querySelector('b').textContent = l[i].toko; b.querySelector('small').textContent = l[i].nama + ', ' + l[i].persen + '%'; b.querySelector('i').style.width = l[i].persen + '%'; });
}
async function pantauProses() {
  if (!document.hidden && data) try {
    const s = await ekstensiStatus(), dulu = prosesAda; eksData = s; prosesKini = s.proses || []; prosesAda = prosesKini.some(p => !p.selesai); gambarProses();
    if (dulu !== prosesAda && tabAktif() === 'beranda') gambarBeranda(false);
  } catch { /* aplikasi sedang dibuka ulang */ }
  setTimeout(pantauProses, prosesAda ? 1000 : 3000);
}
setTimeout(pantauProses, 500);

async function muatVersi(paksa) {
  const r = await fetch('/api/versi' + (paksa ? '/cek' : '')).catch(() => null); if (!r || !r.ok) return; versiInfo = await r.json(); const v = versiInfo;
  $('#versi').innerHTML = v.baru ? `<div class="kabarVersi"><b>Versi ${esc(v.baru.versi)} tersedia</b><ul>${v.baru.catatan.map(c => '<li>' + esc(c) + '</li>').join('')}</ul><button class="utama" data-versi="pasang">Update</button></div>` : `<p>Versi ${esc(v.versi)}${v.repo ? ' <button data-versi="cek">Cek update</button>' : ''}</p>`;
  if (paksa) kabar(v.galat || (v.baru ? 'Versi ' + v.baru.versi + ' tersedia' : 'Sudah versi terbaru'), !!v.galat);
}
muatVersi(); setInterval(() => muatVersi(), 6 * 36e5);
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-versi]'); if (!b || updateJalan) return;
  if (b.dataset.versi === 'cek') return muatVersi(true);
  if (!confirm('Pasang versi ' + versiInfo.baru.versi + '? Aplikasi terbuka ulang sebentar. HPP, toko, dan bot tidak berubah.')) return;
  updateJalan = true; const ke = versiInfo.baru.versi;
  try {
    await tuntas(); $('#versi').innerHTML = '<div class="kabarVersi memasang">' + putar + '<span><b>Memasang versi ' + esc(ke) + '</b><small>Mengunduh dari GitHub</small></span></div>';
    const r = await fetch('/api/versi/pasang', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }), j = await r.json(); if (!r.ok) throw new Error(j.pesan);
    if (!j.sendiri) { $('#versi').innerHTML = '<div class="kabarVersi"><b>Update terpasang</b><p>Tutup jendela hitam aplikasi, lalu buka lagi Buka Aplikasi.cmd.</p></div>'; return; }
    $('#versi small').textContent = 'Membuka ulang aplikasi';
    for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 1000)); const v = await fetch('/api/versi').then(r => r.json(), () => null); if (v && i > 1) { if (v.versi === ke) return location.reload(); if (i > 20) throw new Error('Versi baru gagal dibuka, jadi versi lama dikembalikan.'); } }
    throw new Error('Aplikasi belum terbuka lagi. Buka Buka Aplikasi.cmd.');
  } catch (x) { updateJalan = false; await muatVersi(); kabar(x.message, true); }
});
