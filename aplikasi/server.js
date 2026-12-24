// Pusat kendali lokal. Hanya bisa dibuka dari PC ini, tanpa pustaka tambahan.
const http = require('http'), fs = require('fs'), path = require('path');
const PORT = Number(process.env.PORT) || 4870;
const PUBLIK = path.join(__dirname, 'public');
const FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'data.json');
const AWAL = path.join(__dirname, 'data', 'awal.json');
const HOST = new Set(['localhost:' + PORT, '127.0.0.1:' + PORT]);
const tg = require('./telegram.js')(path.dirname(FILE), () => ambil());
const eks = require('./ekstensi.js')(path.dirname(FILE), tg, () => ambil(), require('./toko.js')(path.dirname(FILE)), f => { const d = ambil(), h = f(d); d.rev++; simpan(d); return h; });
const perbarui = require('./perbarui.js');
const ai = require('./ai.js')({ folder: path.dirname(FILE), tg, eks, ambil: () => ambil(), simpan: d => simpan(d) });
const JENIS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png' };

// Pemasangan baru dari GitHub belum punya data: tokonya mengikuti akun Shopee pertama yang tersambung.
const KOSONG = JSON.stringify({ rev: 1, produk: [], pasangan: {}, toko: [{ id: 't1', nama: 'Toko baru', baru: true, atur: {} }] });
const ambil = () => JSON.parse(fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8') : fs.existsSync(AWAL) ? fs.readFileSync(AWAL, 'utf8') : KOSONG);

function simpan(data) {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  if (fs.existsSync(FILE)) fs.copyFileSync(FILE, FILE + '.cadangan');
  fs.writeFileSync(FILE + '.baru', JSON.stringify(data, null, 1));
  fs.renameSync(FILE + '.baru', FILE);
}

function kirim(res, kode, isi, jenis = 'application/json; charset=utf-8') {
  res.writeHead(kode, { 'Content-Type': jenis, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY' });
  res.end(isi);
}
const json = (res, kode, o) => kirim(res, kode, JSON.stringify(o));

async function bacaIsi(req) {
  const bagian = []; let n = 0;
  for await (const b of req) { n += b.length; if (n > 20e6) throw new Error('Kiriman terlalu besar.'); bagian.push(b); }
  return JSON.parse(Buffer.concat(bagian).toString('utf8') || '{}');
}

async function telegram(req, res, aksi) {
  try {
    if (req.method === 'GET') {
      if (aksi === '') return json(res, 200, tg.status());
      const d = /^\/usulan\/([0-9a-f]+)$/.exec(aksi); if (d) return json(res, 200, tg.rincian(d[1]));
      const m = /^\/file\/([0-9a-f]+)$/.exec(aksi), f = m && tg.file(m[1]);
      if (!f) return json(res, 404, { pesan: 'File tidak ada.' });
      res.setHeader('Content-Disposition', "attachment; filename*=UTF-8''" + encodeURIComponent(f.nama));
      return kirim(res, 200, f.isi, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    }
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 405, { pesan: 'Tidak didukung.' });
    const b = await bacaIsi(req);
    if (aksi === '/token') await tg.token(b.token);
    else if (aksi === '/kode') tg.kode();
    else if (aksi === '/lepas') tg.lepas(!!b.semua);
    else if (aksi === '/usul') await tg.usul({ ...b, sesi: b.sesiId ? eks.untukUsul(b.sesiId, b.tokoId, b.langsung ? Date.now() : b.batas, b.namaFile) : null, otomatis: false });
    else if (aksi === '/ulang') tg.ulang(b.id);
    else if (aksi === '/setujui') await tg.jawab(b.id, 'setujui', b.pilih);
    else if (aksi === '/tolak') await tg.jawab(b.id, 'tolak');
    else if (aksi === '/batalNominasi') tg.batalNominasi(b.id, b.pilih);
    else if (aksi === '/diunggah') await tg.diunggah(b.id);
    else return json(res, 404, { pesan: 'Tidak ada.' });
    json(res, 200, tg.status());
  } catch (e) { json(res, e.kode || 500, { pesan: e.message }); }
}

async function ekstensi(req, res, aksi, cari) {
  try {
    if (aksi === '/excel' && req.method === 'GET') {
      const f = eks.excel(cari.get('id'));
      if (!f) return json(res, 404, { pesan: 'File tidak ada.' });
      res.setHeader('X-Nama', encodeURIComponent(f.nama));
      return kirim(res, 200, f.isi, 'application/octet-stream');
    }
    if (aksi === '' && req.method === 'GET') return json(res, 200, eks.status());
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 405, { pesan: 'Tidak didukung.' });
    if (aksi.startsWith('/kerja/')) {
      if (!eks.kunciCocok(req.headers['x-kunci'])) return json(res, 401, { pesan: 'Kode ekstensi tidak cocok. Salin ulang dari tab Ekstensi di aplikasi.' });
      return json(res, 200, await eks.kerja(aksi.slice(7), await bacaIsi(req)));
    }
    const b = await bacaIsi(req);
    if (aksi === '/akun') eks.pasangkan(b); else if (aksi === '/kunci') eks.gantiKunci(); else if (aksi === '/pantau') eks.pantau(b); else if (aksi === '/ulangi') eks.ulangi(b); else if (aksi === '/atur') eks.atur(b); else if (aksi === '/cara') eks.cara(b); else if (aksi === '/minta') { const teks = eks.minta(b.jenis, b.tokoId, 'aplikasi'); return json(res, 200, { ...eks.status(), teks }); } else return json(res, 404, { pesan: 'Tidak ada.' });
    json(res, 200, eks.status());
  } catch (e) { json(res, e.kode || 500, { pesan: e.message }); }
}

async function kecerdasan(req, res, aksi) {
  try {
    if (aksi === '' && req.method === 'GET') return json(res, 200, ai.status());
    if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 405, { pesan: 'Tidak didukung.' });
    const b = await bacaIsi(req);
    if (aksi === '/jalankan') return json(res, 200, { hasil: await ai.jalankan(b.nama, b.isi, 'Claude') });
    if (aksi === '/jarak') { await ai.jarak(b); return json(res, 200, ai.status()); }
    json(res, 404, { pesan: 'Tidak ada.' });
  } catch (e) { json(res, e.kode || 500, { pesan: e.message }); }
}

async function versi(req, res, aksi) {
  try {
    if (req.method === 'GET') return json(res, 200, await perbarui.cek(aksi === '/cek'));
    if (aksi !== '/pasang' || req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 405, { pesan: 'Tidak didukung.' });
    if (eks.status().proses.some(p => !p.selesai)) return json(res, 409, { pesan: 'Robot masih bekerja di Chrome. Tunggu sampai selesai, lalu update.' });
    const v = await perbarui.pasang(), sendiri = !!process.env.ACM_PELUNCUR; json(res, 200, { versi: v, sendiri });
    if (sendiri) setTimeout(() => process.exit(42), 500);
  } catch (e) { json(res, e.kode || 500, { pesan: e.message }); }
}

const server = http.createServer((req, res) => {
  // Menolak situs lain yang mencoba membaca atau mengubah data lewat browser.
  if (!HOST.has(req.headers.host)) return json(res, 403, { pesan: 'Alamat tidak diizinkan.' });
  const asal = req.headers.origin, dariEkstensi = req.url.startsWith('/api/ekstensi/kerja/') && /^chrome-extension:\/\/[a-p]{32}$/.test(asal || '');
  if (asal && !dariEkstensi && !HOST.has(asal.replace(/^http:\/\//, ''))) return json(res, 403, { pesan: 'Asal tidak diizinkan.' });
  const url = new URL(req.url, 'http://localhost');

  if (url.pathname === '/api/data') {
    try {
      if (req.method === 'GET') return json(res, 200, ambil());
      if (req.method !== 'PUT' || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 405, { pesan: 'Tidak didukung.' });
    } catch (e) { return json(res, 500, { pesan: 'File data tidak bisa dibaca: ' + e.message }); }
    const bagian = []; let n = 0;
    req.on('data', b => { n += b.length; if (n > 20e6) req.destroy(); else bagian.push(b); });
    req.on('end', () => {
      try {
        const baru = JSON.parse(Buffer.concat(bagian).toString('utf8'));
        if (!Array.isArray(baru.produk) || !Array.isArray(baru.toko) || !baru.toko.length || !baru.pasangan) return json(res, 400, { pesan: 'Data tidak lengkap.' });
        if (baru.rev !== ambil().rev) return json(res, 409, { pesan: 'Data sudah diubah di jendela lain.' });
        for (const t of ambil().toko) { const b = baru.toko.find(x => x.id === t.id); if (b && b.nama !== t.nama) tg.gantiNama(t.nama, b.nama); }
        baru.rev++;
        simpan(baru);
        json(res, 200, { rev: baru.rev });
      } catch (e) { json(res, 500, { pesan: 'Gagal menyimpan: ' + e.message }); }
    });
    return;
  }

  if (url.pathname === '/api/toko' && req.method === 'GET') return json(res, 200, eks.toko(url.searchParams.get('id')));

  if (url.pathname.startsWith('/api/versi')) return versi(req, res, url.pathname.slice(10));

  if (url.pathname.startsWith('/api/ai')) return kecerdasan(req, res, url.pathname.slice(7));

  if (url.pathname.startsWith('/api/telegram')) return telegram(req, res, url.pathname.slice(13));

  if (url.pathname.startsWith('/api/ekstensi')) return ekstensi(req, res, url.pathname.slice(13), url.searchParams);

  if (req.method !== 'GET') return json(res, 405, { pesan: 'Tidak didukung.' });
  const nama = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[\w-]+\.(html|js|css|png)$/.test(nama)) return json(res, 404, { pesan: 'Tidak ada.' });
  fs.readFile(path.join(PUBLIK, nama), (e, isi) => e ? json(res, 404, { pesan: 'Tidak ada.' }) : kirim(res, 200, isi, JENIS[path.extname(nama)]));
});
server.on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'Aplikasi sudah berjalan di http://localhost:' + PORT : e.message); process.exit(1); });
server.listen(PORT, '127.0.0.1', () => console.log('Aplikasi berjalan di http://localhost:' + PORT + '\nJangan tutup jendela ini selama aplikasi dipakai.'));
