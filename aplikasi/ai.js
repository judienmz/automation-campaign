// Isi alat MCP, dan pintu jarak jauh untuk ChatGPT (mati kecuali dinyalakan pengguna).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const Biaya = require('./public/biaya.js'), { ALAT, tangani } = require('./mcp.js');
const PORT = Number(process.env.PORT_AI) || 4872, HARI = 864e5;
const salah = (pesan, kode = 400) => Object.assign(new Error(pesan), { kode });
const waktu = t => t ? new Date(t).toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : null;
const hariIni = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(x => String(x).padStart(2, '0')).join('-'); };

module.exports = function buatAi({ folder, tg, eks, ambil, simpan }) {
  const F = path.join(folder, 'ai.json');
  let d = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : { nyala: false, kunci: '' }, pintu = null, galat = '';
  const catatan = [];
  const tulis = () => { fs.mkdirSync(folder, { recursive: true }); fs.writeFileSync(F, JSON.stringify(d)); };
  const ubah = f => { const x = ambil(), h = f(x); x.rev++; simpan(x); return h; };
  const polos = s => String(s).toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  function pilihToko(nama) {
    const l = ambil().toko; if (!nama) return l;
    const h = l.filter(t => polos(t.nama) === polos(nama)); const x = h.length ? h : l.filter(t => polos(t.nama).includes(polos(nama)));
    if (!x.length) throw salah('Toko "' + nama + '" tidak ada. Yang ada: ' + l.map(t => t.nama).join(', ') + '.');
    return x;
  }
  const satuToko = nama => { const l = pilihToko(nama); if (nama && l.length > 1) throw salah('Nama toko kurang jelas: ' + l.map(t => t.nama).join(', ') + '.'); return nama ? l[0].id : null; };
  const barisProduk = (t, data) => ((eks.toko(t.id).produk || {}).daftar || []).flatMap(p => p.variasi.map(v => {
    const q = data.pasangan[v.kode], m = q && data.produk.find(x => x.sku === q.sku);
    return { toko: t.nama, kode: v.kode, produk: p.nama, variasi: v.nama, sku_shopee: v.sku, harga: v.promo || v.harga, stok: v.stok, sku_master: m ? m.sku : null, jumlah: m ? q.kali || 1 : null, hpp: m ? m.hpp * (q.kali || 1) : null, sudah_dipastikan: m ? !!q.yakin : null };
  }));
  const sesiToko = nama => { const id = new Set(pilihToko(nama).map(t => t.id)); return eks.status().sesi.filter(s => id.has(s.tokoId)); };
  const namaToko = id => (ambil().toko.find(t => t.id === id) || {}).nama || null;
  const rapikan = b => ({ kode: b.kode, produk: b.nama, variasi: b.variasi, harga: b.harga, untung_biasa: b.untung, untung_terberat: b.berat, voucher: b.voucher, hasil: { cocok: 'cocok', cek: 'perlu dicek', lewati: 'tidak cocok' }[b.status], alasan: b.alasan || undefined, bisa_dipilih: b.boleh, terkunci_karena: b.kunci });

  const ISI = {
    ringkasan() {
      const data = ambil(), s = eks.status(), t = tg.status();
      return { telegram: t.orang ? 'tersambung' : 'tidak dipakai (opsional)', toko: data.toko.map(k => {
        const i = eks.toko(k.id), a = s.akun.find(a => a.nama === i.akun), at = Biaya.aturToko(k.atur, i.riset), v = barisProduk(k, data), n = st => t.usulan.filter(u => u.toko === k.nama && u.status === st).length;
        return {
          nama: k.nama, akun_shopee: i.akun, pencarian: a ? { cara: a.cara, sedang_berjalan: a.jalan, terakhir: a.cari ? waktu(a.cari.t) + ': ' + a.cari.teks : 'belum pernah', chrome_terlihat: waktu(a.dilihat) } : 'ekstensi belum dipasang',
          aturan: { sumber: at.aturan === 'otomatis' && i.riset ? 'dibaca dari toko' : 'diisi manual', cara_kerja: at.mode, untung_minimal: at.untungPersen + '% dan Rp' + at.untungRupiah, gratis_ongkir_xtra: at.gratisOngkir, promo_xtra: at.promo, komisi_affiliate_persen: at.affiliate, biaya_iklan_persen: at.iklan, voucher_berjalan: ((i.riset && i.riset.voucher && i.riset.voucher.daftar) || []).map(v => ({ nama: v.nama, tipe: v.tipe, ikut_dihitung: (at.vouchers || []).includes(v) })) },
          campaign_buka: s.sesi.filter(x => x.tokoId === k.id).length, usulan_menunggu_jawaban: n('menunggu'), menunggu_diunggah: n('disetujui'), variasi: v.length, variasi_tanpa_hpp: v.filter(x => x.hpp == null).length
        };
      }) };
    },
    daftar_campaign({ toko, hari }) {
      return sesiToko(toko).filter(s => !hari || s.sampai < Date.now() + hari * HARI).map(s => ({ id: s.id, nama: s.nama, toko: namaToko(s.tokoId), nominasi_ditutup: waktu(s.sampai), dicek: waktu(s.dicek) || 'belum', hasil: s.hasil ? { cocok: s.hasil.cocok, perlu_dicek: s.hasil.cek, tidak_cocok: s.hasil.lewati, tanpa_hpp: s.hasil.tanpaHpp } : undefined, usulan: s.usulan || 'belum ada', gagal: s.galat }));
    },
    async rincian_campaign({ id }) { const h = await eks.hitung(String(id)); return { sesi: h.sesi.nama, toko: namaToko(h.tokoId), nominasi_ditutup: waktu(h.sesi.sampai), variasi: h.barang.map(rapikan) }; },
    cari_campaign({ toko }, dari) { return eks.minta('cari', satuToko(toko), dari); },
    baca_toko({ toko }, dari) { return eks.minta('toko', satuToko(toko), dari); },
    async kirim_usulan({ id, kode }) {
      const h = await eks.hitung(String(id)), mau = kode && new Set(kode.map(String)), s = h.sesi;
      if (['menunggu', 'disetujui', 'mengunggah'].includes(tg.usulanSesi(s.id))) throw salah('Sesi ini sudah punya usulan yang masih berjalan.');
      const pilih = h.barang.filter(b => b.boleh && (mau ? mau.has(String(b.kode)) : b.status === 'cocok')), tak = mau ? [...mau].filter(k => !pilih.some(b => String(b.kode) === k)) : [];
      if (tak.length) throw salah('Kode ini tidak bisa dipilih: ' + tak.join(', ') + '.');
      if (!h.barang.some(b => b.boleh)) throw salah('Tidak ada variasi yang bisa diusulkan di sesi ini.');
      const sisa = s.sampai - Date.now(), batas = Math.min(s.sampai - Math.min(2 * 36e5, sisa / 2), Date.now() + 3 * HARI);
      await tg.usul({ tokoId: h.tokoId, campaign: h.jenis, batas, judul: s.nama, file: h.file.toString('base64'), pilih: pilih.map(b => b.baris), sesi: eks.untukUsul(s.id, h.tokoId, batas, h.namaFile), otomatis: false });
      return 'Usulan dibuat dengan ' + pilih.length + ' variasi dicentang. Belum terdaftar sampai pemilik toko menyetujuinya di aplikasi (tab Persetujuan)' + (tg.status().orang ? ' atau di Telegram' : '') + ', sebelum ' + waktu(batas) + '.';
    },
    daftar_usulan({ toko }) {
      const n = new Set(pilihToko(toko).map(t => t.nama));
      return tg.status().usulan.filter(u => n.has(u.toko)).slice(0, 30).map(u => ({ campaign: u.campaign, toko: u.toko, status: u.status, dikirim: waktu(u.dibuat), dipilih: u.dipilih, dari: u.jumlah, hasil_shopee: Object.keys(u.shopee).length ? { disetujui: u.shopee.setuju, menunggu: u.shopee.tunggu, ditolak: u.shopee.tolak, dibatalkan: u.shopee.batal, tidak_ditemukan: u.shopee.hilang } : undefined, keterangan: u.gagal }));
    },
    daftar_produk({ toko, cari, tanpa_hpp }) {
      const data = ambil(), q = String(cari || '').toLowerCase(), l = pilihToko(toko).flatMap(t => barisProduk(t, data));
      if (!l.length) throw salah('Daftar produk belum dibaca. Jalankan baca_toko dulu.');
      const h = l.filter(x => (!tanpa_hpp || x.hpp == null) && [x.produk, x.variasi, x.sku_shopee, x.sku_master].join(' ').toLowerCase().includes(q));
      return { jumlah: h.length, variasi: h.slice(0, 150) };
    },
    daftar_hpp({ cari }) { const q = String(cari || '').toLowerCase(), h = ambil().produk.filter(p => (p.nama + ' ' + p.sku).toLowerCase().includes(q)); return { jumlah: h.length, sku: h.slice(0, 200).map(({ sku, nama, hpp, sumber, tanggal }) => ({ sku, nama, hpp, sumber, diperbarui: tanggal })) }; },
    ubah_hpp({ sku, hpp, nama }, dari) {
      sku = String(sku).trim().slice(0, 100); if (!sku || !Number.isInteger(hpp) || hpp < 0 || hpp > 1e8) throw salah('SKU atau HPP tidak sah.');
      return ubah(x => {
        const p = x.produk.find(p => p.sku === sku), baru = { hpp, sumber: 'Lewat ' + dari, tanggal: hariIni() };
        if (p) { const lama = p.hpp; Object.assign(p, baru); return 'HPP ' + p.nama + ' diubah dari Rp' + lama + ' menjadi Rp' + hpp + '. Dipakai ' + Object.values(x.pasangan).filter(q => q.sku === sku).length + ' variasi.'; }
        nama = String(nama || '').trim().slice(0, 150); if (!nama) throw salah('SKU "' + sku + '" belum ada. Isi nama untuk membuatnya, atau cek ejaannya lewat daftar_hpp.');
        x.produk.unshift({ sku, nama, ...baru }); return 'SKU baru ' + sku + ' dibuat dengan HPP Rp' + hpp + '.';
      });
    },
    hubungkan_produk({ kode, sku, jumlah }) {
      if (!/^\d{1,20}$/.test(String(kode)) || !Number.isInteger(jumlah) || jumlah < 1 || jumlah > 1000) throw salah('Kode atau jumlah tidak sah.');
      return ubah(x => {
        const p = x.produk.find(p => p.sku === sku), v = x.toko.flatMap(t => barisProduk(t, x)).find(v => v.kode === String(kode));
        if (!p) throw salah('SKU master tidak ditemukan.'); if (!v) throw salah('Kode variasi tidak ada di daftar produk toko.');
        x.pasangan[v.kode] = { sku, kali: jumlah, yakin: true }; return v.produk + (v.variasi ? ' (' + v.variasi + ')' : '') + ' terhubung ke ' + p.nama + ', HPP Rp' + p.hpp * jumlah + '.';
      });
    }
  };
  async function jalankan(nama, isi, dari) {
    if (!ALAT.some(a => a.name === nama)) throw salah('Alat tidak dikenal.', 404);
    const c = { t: Date.now(), dari, nama: ALAT.find(a => a.name === nama).title, ok: true }; catatan.unshift(c); catatan.length = Math.min(catatan.length, 20);
    try { return await ISI[nama](isi || {}, dari); } catch (e) { c.ok = false; c.teks = e.message; throw e; }
  }

  // Pintu terpisah dari aplikasi: yang bisa dibuka dari luar hanya alamat MCP berkunci ini, bukan layar aplikasinya.
  function buka() {
    return new Promise(selesai => {
      pintu = http.createServer(async (q, s) => {
        const kirim = (kode, o) => { s.writeHead(kode, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }); s.end(o ? JSON.stringify(o) : ''); };
        const a = crypto.createHash('sha256').update(new URL(q.url, 'http://x').pathname).digest(), b = crypto.createHash('sha256').update('/mcp/' + d.kunci).digest();
        if (!crypto.timingSafeEqual(a, b)) return kirim(404);
        if (q.method !== 'POST') return kirim(405);
        try {
          const l = []; let n = 0; for await (const x of q) { n += x.length; if (n > 1e6) return kirim(413); l.push(x); }
          let m; try { m = JSON.parse(Buffer.concat(l).toString('utf8')); } catch { return kirim(400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: 'JSON tidak sah.' } }); }
          const r = await tangani(m, (nama, isi) => jalankan(nama, isi, 'ChatGPT')); r ? kirim(200, r) : kirim(202);
        } catch { if (!s.headersSent) kirim(500); }
      });
      pintu.on('error', e => { galat = e.code === 'EADDRINUSE' ? 'Port ' + PORT + ' sedang dipakai program lain.' : e.message; pintu = null; selesai(); });
      pintu.listen(PORT, '127.0.0.1', () => { galat = ''; selesai(); });
    });
  }
  if (d.nyala) buka();

  return {
    jalankan,
    status: () => ({ nyala: d.nyala, alamat: d.nyala ? 'http://127.0.0.1:' + PORT : null, jalur: d.nyala ? '/mcp/' + d.kunci : null, galat, node: process.execPath, file: path.join(__dirname, 'mcp.js'), alat: ALAT.map(a => ({ nama: a.title, tulis: !a.annotations.readOnlyHint })), catatan }),
    async jarak({ nyala, ganti }) {
      if (nyala != null) d.nyala = !!nyala;
      if (!d.kunci || ganti) d.kunci = crypto.randomBytes(24).toString('hex');
      tulis();
      if (d.nyala && !pintu) await buka(); else if (!d.nyala && pintu) { pintu.close(); pintu.closeAllConnections(); pintu = null; }
    }
  };
};
