'use strict';
// Tab Telegram (opsional) dan pembuatan usulan dari Hitungan campaign. Memakai fungsi dari app.js.
let tgs = null, tgTeks = '', tgGalat = '';
const waktuTg = t => new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const STATUS = { menunggu: ['ask', 'Menunggu jawaban'], disetujui: ['ok', 'Disetujui, belum diunggah'], mengunggah: ['ask', 'Sedang diunggah'], periksa: ['ask', 'Terkirim, hasil belum pasti'], diunggah: ['ok', 'Sudah diunggah'], ditolak: ['no', 'Ditolak'], kedaluwarsa: ['no', 'Batas waktu lewat'], dibatalkan: ['no', 'Dibatalkan'] };

const hasilShopee = s => [['setuju', 'disetujui'], ['tunggu', 'menunggu'], ['tolak', 'ditolak'], ['batal', 'dibatalkan'], ['hilang', 'tidak ditemukan']].filter(([k]) => s[k]).map(([k, t]) => s[k] + ' ' + t).join(', ');

async function panggil(aksi, isi) {
  let r, j;
  try {
    r = await fetch('/api/telegram' + aksi, isi ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) } : {});
    j = await r.json();
  } catch { throw new Error('Aplikasi di PC tidak menjawab.'); }
  if (!r.ok) throw new Error(j.pesan);
  tgs = j; const n = j.usulan.filter(u => u.status === 'menunggu').length, l = $('#lencana'); l.textContent = n; l.hidden = !n; l.setAttribute('aria-label', n + ' menunggu');
  return j;
}

function gambarTelegram() {
  const el = $('#tab-telegram');
  if (!tgs) { el.innerHTML = '<h2>Telegram</h2><p>Memuat…</p>'; segarkan(true); return; }
  tgTeks = JSON.stringify(tgs);
  let h = '<h2>Telegram</h2>';
  if (!tgs.bot) h += `<p><strong>Tidak wajib.</strong> Semua bisa dikerjakan di aplikasi ini, lewat tab Persetujuan. Sambungkan Telegram kalau kamu juga mau menerima usulan dan laporan di HP, dan menjawabnya dari sana. Pasang sekali saja:</p>
    <ol class="langkah"><li>Di Telegram, buka <a href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a>, kirim <strong>/newbot</strong>, lalu ikuti petunjuknya. Buat bot baru khusus untuk aplikasi ini.</li>
    <li>BotFather memberi sebuah token. Salin, lalu tempel di bawah.</li><li>Jangan bagikan token itu ke siapa pun, termasuk ke chat AI. Pemegang token bisa mengendalikan bot.</li></ol>
    <form class="alat" id="formToken"><label>Token bot<input name="token" type="password" autocomplete="off" required style="width:min(420px,80vw)"></label><button class="utama">Sambungkan</button></form>
    <p class="kecil">Token disimpan di PC ini, di folder aplikasi, tanpa enkripsi.</p>`;
  else if (!tgs.orang) h += `<p>Bot <strong>@${esc(tgs.bot)}</strong> tersambung. Sekarang daftarkan akun Telegram yang boleh memberi keputusan.</p>
    ${tgs.kode ? `<ol class="langkah"><li>Buka <a href="https://t.me/${encodeURIComponent(tgs.bot)}?start=${tgs.kode.isi}" target="_blank" rel="noopener">@${esc(tgs.bot)}</a> di Telegram.</li><li>Tekan Start, atau kirim kode ini:<br><span class="kodebesar">${tgs.kode.isi}</span><br><span class="kecil">Berlaku sampai ${waktuTg(tgs.kode.sampai)}</span></li></ol>` : '<p>Kodenya sudah tidak berlaku.</p>'}
    <div class="alat"><button class="garis" data-tg="kode">Buat kode baru</button><button class="garis" data-tg="lepasSemua">Ganti bot</button></div>`;
  else h += `<p><span class="ok">Tersambung.</span> Bot @${esc(tgs.bot)} hanya menerima keputusan dari ${esc(tgs.orang)}. Selain tombol pada usulan, kamu bisa mengirim <strong>/cari</strong> untuk mencari campaign, <strong>/batal</strong> untuk membatalkan nominasi, <strong>/riset</strong> untuk membaca ulang toko, dan <strong>/status</strong>. Menjawab lewat aplikasi, di tab Persetujuan, tetap bisa.</p>
    <p class="kecil">PC harus menyala dan jendela hitam "Automation Campaign" tetap terbuka supaya tombol di Telegram dijawab. Tab browser ini boleh ditutup.</p>
    <div class="alat"><button class="garis" data-tg="lepas">Ganti akun Telegram</button><button class="garis" data-tg="lepasSemua">Lepas bot</button></div>`;
  h += `<div class="galat" role="alert">${esc(tgGalat || tgs.masalah)}</div>`;
  el.innerHTML = h;
}
GAMBAR.telegram = () => { tgGalat = ''; gambarTelegram(); if (tgs) segarkan(); };

async function segarkan(paksa) {
  try {
    await panggil('');
    if ($('#tab-telegram').hidden || (!paksa && JSON.stringify(tgs) === tgTeks) || $('#formToken input')?.value) return;
    gambarTelegram();
  } catch (e) { if (paksa) $('#tab-telegram').innerHTML = '<h2>Telegram</h2><p class="galat">' + esc(e.message) + '</p>'; }
}
setInterval(() => { if (!$('#tab-telegram').hidden && !document.hidden) segarkan(); }, 3000);

async function jalankan(aksi, isi) {
  tgGalat = '';
  try { await panggil(aksi, isi); } catch (e) { tgGalat = e.message; }
  if (!$('#tab-usulan').hidden) { usGalat = tgGalat; segarkanUsulan(true); } else gambarTelegram();
}

const lokal = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
async function bukaFormUsul() {
  const el = $('#kirimUsul');
  try { await panggil(''); } catch (e) { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; return; }
  let sesi = [];
  try { sesi = (await ekstensiStatus()).sesi.filter(s => s.tokoId === toko().id); } catch { /* ekstensi tidak wajib */ }
  el.innerHTML = `<form class="alat" id="formUsul"><label>Sesi tujuan di Shopee<select name="sesi" style="max-width:min(440px,80vw)"><option value="">Tanpa ekstensi, aku unggah sendiri</option>${sesi.map(s => `<option value="${esc(s.id)}" data-sampai="${s.sampai}">${esc(s.nama)}, tutup ${waktuTg(s.sampai)}</option>`).join('')}</select></label><label>Nama campaign<input name="judul" maxlength="80" value="${esc(Biaya.CAMPAIGN[campaign].nama)}" style="width:min(380px,80vw)" required></label>
  <label>Kalau diputuskan nanti, paling lambat<input name="batas" type="datetime-local" value="${lokal(new Date(Date.now() + 3 * 3600e3))}" required></label><span class="tombol"><button class="utama" value="langsung">Setujui sekarang</button><button class="garis" value="nanti">${tgs.orang ? 'Kirim usulan ke Telegram' : 'Simpan sebagai usulan'}</button></span></form>
  <p class="kecil">${sesi.length ? 'Pilih sesi asal file Excel ini. Kalau nama filenya masih asli dari Shopee, sesinya dipilih dan diperiksa otomatis.' : 'Supaya bisa diunggah ekstensi, buka dulu halaman sesinya di Chrome.'}</p><p class="kecil">Setujui sekarang langsung membuat file untuk diunggah ke Shopee. Usulan yang tidak dijawab sampai batas waktunya akan hangus.</p><div class="galat" role="alert"></div>`;
  $('#formUsul').sesi.onchange = e => { const f = e.target.form, o = e.target.selectedOptions[0], s = +o.dataset.sampai; if (s) { f.judul.value = o.text.split(', tutup ')[0].slice(0, 80); f.batas.value = lokal(new Date(Math.min(Date.now() + 3 * 3600e3, s - 30 * 60e3))); } };
  const asal = /^(\d{9,20})_/.exec(namaFile), pas = asal && sesi.findIndex(s => s.id.endsWith('/' + asal[1]));
  if (asal && pas >= 0) { $('#formUsul').sesi.selectedIndex = pas + 1; $('#formUsul').sesi.dispatchEvent(new Event('change')); }
  el.scrollIntoView({ block: 'nearest' });
}

const keBase64 = b => new Promise((ya, tidak) => { const f = new FileReader(); f.onload = () => ya(f.result.split(',')[1]); f.onerror = tidak; f.readAsDataURL(new Blob([b])); });

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.id === 'keTelegram') return bukaFormUsul();
  const a = b.dataset.tg, id = b.dataset.id; if (!a) return;
  if (a === 'kode') jalankan('/kode', {});
  else if (a === 'lepas' && confirm('Lepas akun Telegram ini? Kamu perlu mendaftarkan akun lagi.')) jalankan('/lepas', {});
  else if (a === 'lepasSemua' && confirm('Lepas bot ini dari aplikasi? Token akan dihapus dari PC ini.')) jalankan('/lepas', { semua: true });
  else if (a === 'ulang' && confirm('Sudah dicek di Seller Centre bahwa produknya belum masuk? File akan siap diunggah lagi.')) jalankan('/ulang', { id });
  else if (a === 'diunggah') jalankan('/diunggah', { id });
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'formToken') { e.preventDefault(); const t = f.token.value; f.token.value = ''; await jalankan('/token', { token: t }); }
  if (f.id === 'formUsul') {
    e.preventDefault();
    const langsung = e.submitter?.value === 'langsung', ikut = nilaiSemua().filter(terpilih), tombol = f.querySelectorAll('button'), galat = $('#kirimUsul .galat'), kunci = x => tombol.forEach(b => { b.disabled = x; });
    if (langsung && !yakinIkut(ikut.map(x => ({ status: x.k.status, untung: x.k.normal.untung })))) return;
    kunci(true); galat.textContent = '';
    try {
      await tuntas();
      await panggil('/usul', { tokoId: toko().id, campaign, judul: f.judul.value, sesiId: f.sesi.value, namaFile, batas: new Date(f.batas.value).getTime(), file: await keBase64(isiFile), pilih: ikut.map(x => x.v.baris), langsung });
      kabar(langsung ? 'Disetujui. Belum terdaftar sampai filenya diunggah.' : 'Usulan tersimpan'); bukaTab('usulan');
    } catch (x) { galat.textContent = 'Belum berhasil. ' + x.message; kunci(false); }
  }
});
