// Membuat salinan bersih untuk PC lain: program dan daftar HPP saja, tanpa kunci bot, kode ekstensi, dan riwayat.
const fs = require('fs'), path = require('path'), R = path.join(__dirname, '..'), D = path.join(__dirname, 'data');
const w = new Date(), p = n => String(n).padStart(2, '0');
const tujuan = path.join(process.argv[2] || R, 'Untuk PC lain ' + w.getFullYear() + '-' + p(w.getMonth() + 1) + '-' + p(w.getDate()) + ' ' + p(w.getHours()) + p(w.getMinutes()) + p(w.getSeconds()));
const d = JSON.parse(fs.readFileSync(fs.existsSync(path.join(D, 'data.json')) ? path.join(D, 'data.json') : path.join(D, 'awal.json'), 'utf8'));
fs.mkdirSync(path.join(tujuan, 'aplikasi', 'data'), { recursive: true });
fs.cpSync(path.join(R, 'ekstensi'), path.join(tujuan, 'ekstensi'), { recursive: true });
fs.cpSync(path.join(__dirname, 'public'), path.join(tujuan, 'aplikasi', 'public'), { recursive: true });
for (const f of ['server.js', 'telegram.js', 'ekstensi.js', 'toko.js', 'ai.js', 'mcp.js', 'perbarui.js', 'jalankan.js', 'siapkan.js']) fs.copyFileSync(path.join(__dirname, f), path.join(tujuan, 'aplikasi', f));
fs.copyFileSync(path.join(R, 'versi.json'), path.join(tujuan, 'versi.json'));
for (const f of ['Buka Aplikasi.cmd', 'Siapkan untuk PC lain.cmd']) if (fs.existsSync(path.join(R, f))) fs.copyFileSync(path.join(R, f), path.join(tujuan, f));
// Toko kosong ini memakai nama akun Shopee pertama yang tersambung di PC sana.
fs.writeFileSync(path.join(tujuan, 'aplikasi', 'data', 'awal.json'), JSON.stringify({ rev: 1, produk: d.produk, pasangan: d.pasangan, toko: [{ id: 't1', nama: 'Toko baru', baru: true, atur: {} }] }, null, 1));
console.log('Selesai. Salin folder ini ke PC lain:\n' + tujuan);
