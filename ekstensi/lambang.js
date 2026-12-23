// Ikon di pojok Chrome: cincin progres saat bekerja, centang saat selesai, tanda seru saat gagal, pudar saat aplikasi belum terhubung.
const UKURAN = [16, 32, 48];
let bahanIkon = null, putaranIkon = null, persenIkon = 2, sudutIkon = 0;
const bacaIkon = () => bahanIkon || (bahanIkon = fetch(chrome.runtime.getURL('ikon-48.png')).then(r => r.blob()).then(b => createImageBitmap(b)));

function lukisIkon(k, gambar, n, { persen, sudut, pudar } = {}) {
  k.clearRect(0, 0, n, n); k.imageSmoothingQuality = 'high';
  if (persen == null) { if (pudar) { k.filter = 'grayscale(1)'; k.globalAlpha = 0.75; } k.drawImage(gambar, 0, 0, n, n); k.filter = 'none'; k.globalAlpha = 1; return; }
  const tebal = n * 0.13, r = (n - tebal) / 2, c = n / 2, atas = -Math.PI / 2, garis = (dari, sampai, warna) => { k.beginPath(); k.arc(c, c, r, dari, sampai); k.lineWidth = tebal; k.lineCap = 'round'; k.strokeStyle = warna; k.stroke(); };
  k.save(); k.beginPath(); k.arc(c, c, r - tebal * 0.9, 0, 7); k.clip(); const s = n * 0.8; k.drawImage(gambar, (n - s) / 2, (n - s) / 2, s, s); k.restore();
  garis(0, Math.PI * 2, '#c3d3ff'); garis(atas, atas + Math.PI * 2 * Math.max(0.04, persen / 100), '#0a50e8'); garis(sudut, sudut + 0.35, '#ff9f0a');
}
async function pasangIkon(cara) {
  const g = await bacaIkon(), imageData = {};
  for (const n of UKURAN) { const k = new OffscreenCanvas(n, n).getContext('2d'); lukisIkon(k, g, n, cara); imageData[n] = k.getImageData(0, 0, n, n); }
  await chrome.action.setIcon({ imageData });
}
const lencana = async (teks, warna, judul) => { await chrome.action.setBadgeText({ text: teks }); if (teks) { await chrome.action.setBadgeBackgroundColor({ color: warna }); await chrome.action.setBadgeTextColor({ color: '#ffffff' }); } await chrome.action.setTitle({ title: 'Automation Campaign' + (judul ? '\n' + judul : '') }); };
const prosesIkon = async () => { try { return (await panggil('proses', { akun: (await chrome.storage.local.get('akun')).akun })).proses; } catch { return null; } };

function mulaiIkon() {
  if (putaranIkon) return;
  let n = 0; persenIkon = 2; lencana('', '', 'Robot sedang bekerja').catch(() => {});
  putaranIkon = setInterval(async () => {
    sudutIkon += 0.5; pasangIkon({ persen: persenIkon, sudut: sudutIkon }).catch(() => {});
    if (n++ % 8 === 0) { const p = await prosesIkon(); if (p && putaranIkon) { persenIkon = p.persen; chrome.action.setTitle({ title: 'Automation Campaign\n' + p.judul + ', ' + p.persen + '%\n' + p.nama }).catch(() => {}); } }
  }, 250);
}
async function berhentiIkon() {
  clearInterval(putaranIkon); putaranIkon = null; await pasangIkon();
  // Kabar akhirnya dicatat aplikasi sesaat setelah tab ditutup.
  await new Promise(r => setTimeout(r, 1200)); if (putaranIkon) return;
  const p = await prosesIkon(); if (!p || !p.selesai) return lencana('');
  await lencana(p.henti ? '!' : '✓', p.henti ? '#b3261e' : '#0b7a45', p.nama);
  if (!p.henti) setTimeout(() => { if (!putaranIkon) lencana('').catch(() => {}); }, 20e3);
}
// Dipanggil tiap ronda, supaya terlihat kalau aplikasi di PC belum berjalan.
let hubungIkon = null;
async function kabarHubung(ya) {
  if (putaranIkon || hubungIkon === ya) return; hubungIkon = ya; await pasangIkon({ pudar: !ya });
  if (!ya) await lencana('', '', 'Aplikasi di PC belum terhubung'); else if (!await chrome.action.getBadgeText({})) await lencana('');
}
chrome.storage.session.onChanged.addListener(x => { if (x.tugas) (x.tugas.newValue ? Promise.resolve(mulaiIkon()) : berhentiIkon()).catch(() => {}); });
chrome.storage.session.get('tugas').then(x => { if (x.tugas) mulaiIkon(); });
