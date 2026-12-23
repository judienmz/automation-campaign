// Mengecek dan memasang versi baru dari GitHub. Hanya file program yang diganti; data toko dan hasil tidak disentuh.
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const AKAR = path.join(__dirname, '..'), LAMA = path.join(__dirname, 'data', 'versi-lama'), TANDA = path.join(LAMA, 'tanda.json');
const MENTAH = process.env.ACM_MENTAH || 'https://raw.githubusercontent.com', UNDUH = process.env.ACM_UNDUH || 'https://codeload.github.com';
const salah = (pesan, kode = 400) => Object.assign(new Error(pesan), { kode });
const baca = d => { const v = JSON.parse(fs.readFileSync(path.join(d, 'versi.json'), 'utf8')); if (!/^\d+\.\d+\.\d+$/.test(v.versi)) throw salah('Nomor versi tidak terbaca.'); return v; };
const lebihBaru = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false; };
// Berkas .cmd tidak ikut diganti karena sedang dipakai saat aplikasi berjalan.
function berkas(d) {
  const l = ['versi.json'];
  for (const [f, pola] of [['aplikasi', /^[\w-]+\.js$/], ['aplikasi/public', /^[\w-]+\.(html|js|css|png)$/], ['ekstensi', /^[\w-]+\.(json|html|js|png)$/]]) for (const x of fs.readdirSync(path.join(d, f), { withFileTypes: true })) if (x.isFile() && pola.test(x.name) && !x.name.startsWith('tes')) l.push(f + '/' + x.name);
  return l;
}
const salin = (dari, ke, l) => { for (const f of l) { fs.mkdirSync(path.dirname(path.join(ke, f)), { recursive: true }); fs.copyFileSync(path.join(dari, f), path.join(ke, f)); } };
async function ambil(url, kata) {
  let r; try { r = await fetch(url, { signal: AbortSignal.timeout(90e3), cache: 'no-store' }); } catch { throw salah('GitHub tidak bisa dihubungi. Cek internet, lalu coba lagi.'); }
  if (!r.ok) throw salah(kata + ' tidak ditemukan di GitHub. Pastikan repo-nya publik.'); return r;
}
let terakhir = null;
async function cek(paksa) {
  const v = baca(AKAR), dasar = { versi: v.versi, repo: v.repo, catatan: v.catatan || [] };
  if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo || '')) return dasar;
  if (paksa || !terakhir || Date.now() - terakhir.t > 6 * 36e5) {
    try { const b = await (await ambil(MENTAH + '/' + v.repo + '/main/versi.json', 'Versi terbaru')).json(); terakhir = { t: Date.now(), versi: /^\d+\.\d+\.\d+$/.test(b.versi) ? b.versi : null, catatan: (Array.isArray(b.catatan) ? b.catatan : []).slice(0, 10).map(x => String(x).slice(0, 200)) }; }
    catch (e) { terakhir = { t: Date.now(), galat: e.message }; }
  }
  return { ...dasar, dicek: terakhir.t, galat: terakhir.galat, baru: terakhir.versi && lebihBaru(terakhir.versi, v.versi) ? { versi: terakhir.versi, catatan: terakhir.catatan } : null };
}
async function pasang() {
  const v = baca(AKAR); if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo || '')) throw salah('Alamat GitHub belum diatur.');
  const kerja = path.join(__dirname, 'data', 'unduhan-versi'); fs.rmSync(kerja, { recursive: true, force: true }); fs.mkdirSync(kerja, { recursive: true });
  try {
    fs.writeFileSync(path.join(kerja, 'baru.zip'), Buffer.from(await (await ambil(UNDUH + '/' + v.repo + '/zip/refs/heads/main', 'File program')).arrayBuffer()));
    fs.mkdirSync(path.join(kerja, 'isi'));
    try { execFileSync(path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe'), ['-xf', path.join(kerja, 'baru.zip'), '-C', path.join(kerja, 'isi')], { windowsHide: true, stdio: 'ignore' }); } catch { throw salah('File dari GitHub tidak bisa dibuka.'); }
    const sumber = path.join(kerja, 'isi', fs.readdirSync(path.join(kerja, 'isi'))[0] || ''), b = baca(sumber); if (!lebihBaru(b.versi, v.versi)) throw salah('Aplikasi ini sudah versi terbaru.');
    const l = berkas(sumber); for (const f of ['aplikasi/server.js', 'aplikasi/public/index.html', 'ekstensi/manifest.json']) if (!l.includes(f)) throw salah('Isi versi baru tidak lengkap, jadi tidak dipasang.');
    for (const f of l.filter(f => f.endsWith('.js'))) try { execFileSync(process.execPath, ['--check', path.join(sumber, f)], { windowsHide: true, stdio: 'ignore' }); } catch { throw salah('Versi baru rusak di ' + f + ', jadi tidak dipasang.'); }
    fs.rmSync(LAMA, { recursive: true, force: true }); salin(AKAR, LAMA, berkas(AKAR)); fs.writeFileSync(TANDA, JSON.stringify({ t: Date.now(), dari: v.versi, ke: b.versi }));
    try { salin(sumber, AKAR, l); } catch (e) { salin(LAMA, AKAR, berkas(LAMA)); throw salah('Gagal mengganti file, versi lama dikembalikan. ' + e.message); }
    terakhir = null; return b.versi;
  } finally { fs.rmSync(kerja, { recursive: true, force: true }); }
}
// Versi yang baru dipasang langsung gagal menyala: kembalikan yang lama.
function pulihkan() {
  if (!fs.existsSync(TANDA) || Date.now() - JSON.parse(fs.readFileSync(TANDA, 'utf8')).t > 120e3) return false;
  fs.rmSync(TANDA); salin(LAMA, AKAR, berkas(LAMA)); return true;
}
module.exports = { cek, pasang, pulihkan, lebihBaru };
