'use strict';
// Tab Telegram dan pengiriman usulan. Memakai fungsi dari app.js.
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
  tgs = j; return j;
}

function gambarTelegram() {
  const el = $('#tab-telegram');
  if (!tgs) { el.innerHTML = '<h2>Telegram</h2><p>Memuat…</p>'; segarkan(true); return; }
  tgTeks = JSON.stringify(tgs);
  let h = '<h2>Telegram</h2>';
  if (!tgs.bot) h += `<p>Usulan campaign dikirim ke Telegram, kamu tinggal menekan Setujui atau Tolak. Pasang sekali saja:</p>
    <ol class="langkah"><li>Di Telegram, buka <a href="https://t.me/BotFather" target="_blank" rel="noopener">@BotFather</a>, kirim <strong>/newbot</strong>, lalu ikuti petunjuknya. Buat bot baru khusus untuk aplikasi ini.</li>
    <li>BotFather memberi sebuah token. Salin, lalu tempel di bawah.</li><li>Jangan bagikan token itu ke siapa pun, termasuk ke chat AI. Pemegang token bisa mengendalikan bot.</li></ol>
    <form class="alat" id="formToken"><label>Token bot<input name="token" type="password" autocomplete="off" required style="width:min(420px,80vw)"></label><button class="utama">Sambungkan</button></form>
    <p class="kecil">Token disimpan di PC ini, di folder aplikasi, tanpa enkripsi.</p>`;
  else if (!tgs.orang) h += `<p>Bot <strong>@${esc(tgs.bot)}</strong> tersambung. Sekarang daftarkan akun Telegram yang boleh memberi keputusan.</p>
    ${tgs.kode ? `<ol class="langkah"><li>Buka <a href="https://t.me/${encodeURIComponent(tgs.bot)}?start=${tgs.kode.isi}" target="_blank" rel="noopener">@${esc(tgs.bot)}</a> di Telegram.</li><li>Tekan Start, atau kirim kode ini:<br><span class="kodebesar">${tgs.kode.isi}</span><br><span class="kecil">Berlaku sampai ${waktuTg(tgs.kode.sampai)}</span></li></ol>` : '<p>Kodenya sudah tidak berlaku.</p>'}
    <div class="alat"><button class="garis" data-tg="kode">Buat kode baru</button><button class="garis" data-tg="lepasSemua">Ganti bot</button></div>`;
  else h += `<p><span class="ok">Tersambung.</span> Bot @${esc(tgs.bot)} hanya menerima keputusan dari ${esc(tgs.orang)}. Selain tombol pada usulan, kamu bisa mengirim <strong>/cari</strong> untuk mencari campaign, <strong>/batal</strong> untuk membatalkan nominasi, <strong>/riset</strong> untuk membaca ulang toko, dan <strong>/status</strong>.</p>
    <p class="kecil">PC harus menyala dan jendela hitam "Automation Campaign" tetap terbuka supaya tombol di Telegram dijawab. Tab browser ini boleh ditutup.</p>
    <div class="alat"><button class="garis" data-tg="lepas">Ganti akun Telegram</button><button class="garis" data-tg="lepasSemua">Lepas bot</button></div>`;
  h += `<div class="galat" role="alert">${esc(tgGalat || tgs.masalah)}</div>`;
  if (tgs.usulan.length) h += `<h2 class="jarak">Riwayat usulan</h2><div class="scroll"><table><thead><tr><th>Campaign</th><th>Toko</th><th>Dikirim</th><th>Batas jawaban</th><th class="num">Dipilih</th><th>Status</th><th></th></tr></thead><tbody>${tgs.usulan.map(u => {
    const [k, l] = STATUS[u.status];
    return `<tr><td>${esc(u.campaign)}${u.sesi ? `<br><a class="kecil" href="${esc(u.sesi.url)}" target="_blank" rel="noopener">${esc(u.sesi.nama)}</a>` : ''}</td><td>${esc(u.toko)}</td><td class="kecil">${waktuTg(u.dibuat)}</td><td class="kecil">${waktuTg(u.batas)}</td><td class="num">${u.dipilih} dari ${u.jumlah}</td><td><span class="${k}">${l}</span>${u.sendiri ? '<br><span class="kecil">Disetujui otomatis</span>' : ''}${hasilShopee(u.shopee) ? '<br><span class="kecil">Shopee: ' + hasilShopee(u.shopee) + '</span>' : ''}${u.membatalkan ? '<br><span class="ask">Membatalkan ' + u.membatalkan + ' variasi</span>' : ''}${u.gagal ? '<br><span class="kecil">' + esc(u.gagal) + '</span>' : ''}</td><td><span class="tombol">${u.status === 'menunggu' ? `<button class="garis mini" data-tg="batal" data-id="${u.id}">Batalkan</button>` : ''}${u.file ? `<a href="/api/telegram/file/${u.id}">Unduh file</a>` : ''}${u.status === 'periksa' ? `<button class="garis mini" data-tg="ulang" data-id="${u.id}">Belum masuk, unggah ulang</button>` : ''}${['disetujui', 'periksa'].includes(u.status) ? `<button class="garis mini" data-tg="diunggah" data-id="${u.id}">Tandai sudah diunggah</button>` : ''}</span></td></tr>`;
  }).join('')}</tbody></table></div>`;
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
  gambarTelegram();
}

const lokal = d => new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
async function bukaFormUsul() {
  const el = $('#kirimUsul');
  try { await panggil(''); } catch (e) { el.innerHTML = '<p class="galat">' + esc(e.message) + '</p>'; return; }
  if (!tgs.orang) return bukaTab('telegram');
  let sesi = [];
  try { sesi = (await ekstensiStatus()).sesi.filter(s => s.tokoId === toko().id); } catch { /* ekstensi tidak wajib */ }
  el.innerHTML = `<form class="alat" id="formUsul"><label>Sesi tujuan di Shopee<select name="sesi" style="max-width:min(440px,80vw)"><option value="">Tanpa ekstensi, aku unggah sendiri</option>${sesi.map(s => `<option value="${esc(s.id)}" data-sampai="${s.sampai}">${esc(s.nama)}, tutup ${waktuTg(s.sampai)}</option>`).join('')}</select></label><label>Nama campaign<input name="judul" maxlength="80" value="${esc(Biaya.CAMPAIGN[campaign].nama)}" style="width:min(380px,80vw)" required></label>
  <label>Dijawab paling lambat<input name="batas" type="datetime-local" value="${lokal(new Date(Date.now() + 3 * 3600e3))}" required></label><button class="utama">Kirim</button></form>
  <p class="kecil">${sesi.length ? 'Pilih sesi asal file Excel ini. Kalau nama filenya masih asli dari Shopee, sesinya dipilih dan diperiksa otomatis.' : 'Supaya bisa diunggah ekstensi, buka dulu halaman sesinya di Chrome.'}</p><p class="kecil">Isi waktunya sebelum nominasi di Shopee ditutup. Kalau tidak dijawab, usulan hangus dan tidak ada file yang dibuat.</p><div class="galat" role="alert"></div>`;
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
  else if (a === 'batal' && confirm('Batalkan usulan ini?')) jalankan('/batal', { id });
  else if (a === 'ulang' && confirm('Sudah dicek di Seller Centre bahwa produknya belum masuk? File akan siap diunggah lagi.')) jalankan('/ulang', { id });
  else if (a === 'diunggah') jalankan('/diunggah', { id });
});
document.addEventListener('submit', async e => {
  const f = e.target;
  if (f.id === 'formToken') { e.preventDefault(); const t = f.token.value; f.token.value = ''; await jalankan('/token', { token: t }); }
  if (f.id === 'formUsul') {
    e.preventDefault();
    const b = f.querySelector('button'), galat = $('#kirimUsul .galat'); b.disabled = true; galat.textContent = '';
    try {
      await tuntas();
      await panggil('/usul', { tokoId: toko().id, campaign, judul: f.judul.value, sesiId: f.sesi.value, namaFile, batas: new Date(f.batas.value).getTime(), file: await keBase64(isiFile), pilih: nilaiSemua().filter(terpilih).map(x => x.v.baris) });
      kabar('Usulan terkirim'); bukaTab('telegram');
    } catch (x) { galat.textContent = 'Usulan belum terkirim. ' + x.message; b.disabled = false; }
  }
});
