// Peluncur: menyalakan aplikasi lagi setelah update, dan mengembalikan versi lama kalau versi baru gagal menyala.
const path = require('path'), { spawn } = require('child_process'), { pulihkan } = require('./perbarui.js');
(function nyala() {
  const mulai = Date.now(), p = spawn(process.execPath, [path.join(__dirname, 'server.js')], { stdio: 'inherit', env: { ...process.env, ACM_PELUNCUR: '1' } });
  p.on('exit', kode => {
    if (kode === 42) { console.log('Update terpasang, aplikasi dibuka ulang.'); return nyala(); }
    if (kode && Date.now() - mulai < 15e3 && pulihkan()) { console.log('Versi baru gagal dibuka, versi lama dikembalikan.'); return nyala(); }
    process.exit(kode || 0);
  });
})();
