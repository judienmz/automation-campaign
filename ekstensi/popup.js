let siap = false, sibuk = false;
const el = id => document.getElementById(id);
const minta = async (aksi, isi) => { const r = await chrome.runtime.sendMessage({ aksi, isi }); if (r.galat) throw new Error(r.galat); return r.hasil; };
function status(teks, kelas) { el('status').textContent = teks; el('status').className = kelas; }
async function periksa() {
  const s = await chrome.storage.local.get(['otomatis', 'akun', 'toko', 'pindaiHasil']);
  el('otomatis').checked = !!s.otomatis;
  el('toko').textContent = s.toko || s.akun || 'Automation Campaign'; el('akun').textContent = s.toko && s.akun && s.toko !== s.akun ? s.akun : s.akun ? 'Automation Campaign' : '';
  el('pindaiHasil').textContent = s.pindaiHasil ? 'Terakhir: ' + s.pindaiHasil : '';
  let c = null;
  try { c = await minta('cek'); status('Tersambung.' + (s.akun ? s.toko ? '' : ' Akun ' + s.akun + ' belum dipasangkan ke toko. Pilih di aplikasi.' : ' Akun toko sedang dikenali. Pastikan profil ini sudah login ke Seller Centre.'), 'ok'); }
  catch (e) { status(e.message, 'no'); }
  el('cari').disabled = !c; el('baca').disabled = !c; el('cara').hidden = !c || !c.cara; if (!c) el('kode').open = true; siap = !!c; tataAksi();
  if (c && c.cara) {
    document.querySelector('[name=cara][value=' + c.cara + ']').checked = true;
    el('ketCara').textContent = c.cara === 'otomatis' ? 'Mencari sendiri tiap ' + c.jam + ' jam selama Chrome terbuka.' : 'Hanya mencari kalau kamu minta.';
  }
}
const mulai = kerja => async () => { try { await minta('pindaiSekarang', { kerja }); periksa(); } catch (e) { el('pindaiHasil').textContent = e.message; } };
el('cari').onclick = mulai('cari'); el('baca').onclick = mulai('toko');
el('cara').onchange = async e => { try { await minta('cara', { cara: e.target.value }); await periksa(); } catch (x) { status(x.message, 'no'); } };
chrome.storage.onChanged.addListener((x, area) => { if (area === 'local' && x.pindaiHasil) periksa(); });
el('otomatis').onchange = e => chrome.storage.local.set({ otomatis: e.target.checked });
el('sambung').onsubmit = async e => {
  e.preventDefault();
  try { await minta('sambung', { kunci: el('kunci').value.trim() }); el('kunci').value = ''; periksa(); } catch (x) { status(x.message, 'no'); }
};
// Saat robot bekerja, tombolnya diganti kartu progres.
function tataAksi() { document.querySelector('.aksi').hidden = !siap || sibuk; el('kabar').hidden = siap && !el('proses').hidden; el('setelan').hidden = !siap || sibuk; el('kode').hidden = siap && !el('proses').hidden; }
async function gambarProses() {
  const p = await minta('proses').then(r => r.proses, () => null), k = el('proses'); sibuk = !!p && !p.selesai; k.hidden = !p; tataAksi(); if (!p) return;
  k.className = 'kotak' + (p.henti ? ' henti' : p.selesai ? ' beres' : '');
  el('judul').textContent = p.judul + (p.henti ? ' berhenti' : p.selesai ? ' selesai' : ''); el('kini').textContent = p.nama + (p.rinci ? '. ' + p.rinci : ''); el('angka').textContent = p.persen + '%';
  k.querySelector('.bar i').style.width = p.persen + '%'; k.querySelector('.bar').setAttribute('aria-valuenow', p.persen);
  const bentuk = JSON.stringify(p.fase); if (k.dataset.f !== bentuk) { k.dataset.f = bentuk; el('fase').replaceChildren(...p.fase.map(f => { const l = document.createElement('li'); l.className = f.s; l.textContent = f.nama; if (f.galat) l.title = f.galat; return l; })); }
}
el('versi').textContent = 'Versi ' + chrome.runtime.getManifest().version;
// Tanda seru di ikon hilang setelah dilihat.
chrome.action.getBadgeText({}).then(t => t && chrome.action.setBadgeText({ text: '' })).catch(() => {});
periksa(); gambarProses(); setInterval(gambarProses, 1000);
