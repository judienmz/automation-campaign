// Penghubung antara halaman Shopee dan aplikasi di PC ini.
importScripts('lambang.js');
const PUSAT = 'http://127.0.0.1:4870';
const DAFTAR = 'https://seller.shopee.co.id/portal/marketing/cmt/campaign?source=3';
const BATAS_BUKA = 3 * 60e3, BATAS_LANGKAH = 5 * 60e3, SUSUL = 30 * 60e3;

async function panggil(aksi, isi = {}) {
  const { kunci } = await chrome.storage.local.get('kunci');
  if (!kunci) throw new Error('Ekstensi belum disambungkan. Klik ikonnya, lalu tempel kode dari aplikasi.');
  let r, j;
  try {
    r = await fetch(PUSAT + '/api/ekstensi/kerja/' + aksi, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Kunci': kunci }, body: JSON.stringify(isi) });
    j = await r.json();
  } catch { throw new Error('Aplikasi di PC belum berjalan. Buka lewat Buka Aplikasi.cmd.'); }
  if (!r.ok) throw new Error(j.pesan);
  return j;
}
// Satu pekerjaan latar pada satu waktu: {tab, jenis:'unggah', id, mulai, diambil} atau {tab, jenis:'pindai', kerja, mulai, denyut, no, langkah}
// kerja: 'cari' (campaign baru), 'toko' (produk dan aturan), 'hasil' (status nominasi), 'batal' (membatalkan nominasi)
const bacaTugas = async () => (await chrome.storage.session.get('tugas')).tugas || null;
const simpanTugas = tugas => chrome.storage.session.set({ tugas });
const hapusTugas = () => chrome.storage.session.remove('tugas');
const tutup = tab => chrome.tabs.remove(tab).catch(() => {});

// Yang membuka tab bergiliran, supaya dua pekerjaan tidak mulai bersamaan dan meninggalkan tab.
let giliran = Promise.resolve();
const bergilir = f => (giliran = giliran.then(f, f));

/* ---------- pencarian campaign ---------- */
async function mulaiPindai(kerja = 'cari') {
  if (await bacaTugas()) throw new Error('Masih ada pekerjaan yang berjalan. Coba lagi sebentar.');
  const { akun } = await chrome.storage.local.get('akun'), kini = Date.now();
  if (kerja !== 'cari' && kerja !== 'toko' && !akun) throw new Error('Akun Shopee belum dikenali.');
  await panggil('mulai', { akun, jenis: kerja });
  let langkah = { langkah: 'daftar' }, url = DAFTAR;
  // Profil baru: akunnya dikenali dulu dari halaman daftar campaign.
  if (kerja !== 'cari' && akun) { langkah = await panggil('berikut', { akun, mulai: kini, jenis: kerja }); if (langkah.selesai) return; url = langkah.url; }
  const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
  await simpanTugas({ tab: tab.id, jenis: 'pindai', kerja, mulai: kini, denyut: Date.now(), no: 1, langkah });
  if (kerja === 'cari') await chrome.storage.local.set({ pindaiTerakhir: kini, pindaiHasil: 'Sedang mencari…' });
  if (kerja === 'toko') await chrome.storage.local.set({ pindaiHasil: 'Sedang membaca toko…' });
  await chrome.tabs.update(tab.id, { url: url + '#acm' });
}
async function selesaiPindai(t, teks, lagi, putus) {
  await hapusTugas(); await tutup(t.tab);
  if (putus) await panggil('henti', { akun: (await chrome.storage.local.get('akun')).akun, teks }).catch(() => {});
  if (t.kerja === 'toko') return chrome.storage.local.set({ pindaiHasil: teks });
  if (t.kerja !== 'cari') return;
  const { jam = 4 } = await panggil('cek').catch(() => ({}));
  await chrome.storage.local.set({ pindaiHasil: teks, pindaiTerakhir: lagi ? Date.now() - jam * 36e5 + SUSUL : Date.now() });
}
async function lanjut(no, galat, akunHalaman) {
  const t = await bacaTugas();
  if (!t || t.jenis !== 'pindai' || t.no !== no) return;
  await simpanTugas({ ...t, no: no + 1, tersimpan: 0, langkah: null, denyut: Date.now() });
  const akun = akunHalaman || (await chrome.storage.local.get('akun')).akun;
  if (!akun) return selesaiPindai(t, galat || 'Akun Shopee tidak terbaca.', false, true);
  let r;
  try { r = await panggil('berikut', { akun, mulai: t.mulai, langkah: t.langkah.langkah, id: t.langkah.id, galat, jenis: t.kerja }); }
  catch (e) { return selesaiPindai(t, e.message, false, true); }
  if (r.selesai) return selesaiPindai(t, r.teks, r.lagi);
  await simpanTugas({ ...t, no: no + 1, tersimpan: 0, langkah: r, denyut: Date.now() });
  await chrome.tabs.update(t.tab, { url: r.url + '#acm' }).catch(() => selesaiPindai(t, 'Tab pencarian ditutup.', false, true));
}

const AKSI = {
  async sesi(b, tab) {
    const j = await panggil('sesi', b), t = await bacaTugas();
    if (b.akun) await chrome.storage.local.set({ akun: b.akun, toko: j.toko });
    return { ...j, otomatis: t && t.jenis === 'unggah' && t.tab === tab && !t.diambil ? t.id : null };
  },
  async ambil(b, tab) {
    const t = await bacaTugas();
    if (t && t.jenis === 'unggah' && t.tab === tab) await simpanTugas({ ...t, diambil: true });
    return panggil('ambil', b);
  },
  terpasang: b => panggil('terpasang', b),
  async hasil(b, tab) {
    const j = await panggil('hasil', b), t = await bacaTugas();
    if (t && t.jenis === 'unggah' && t.tab === tab) {
      await hapusTugas();
      if (j.status !== 'periksa') setTimeout(() => tutup(tab), 1500);
    }
    return j;
  },
  async kerjaan(b, tab) { const t = await bacaTugas(); return t && t.jenis === 'pindai' && t.tab === tab && t.langkah ? { no: t.no, ...t.langkah } : null; },
  async langkahSelesai({ no, galat, akun }) { lanjut(no, galat, akun).catch(() => {}); return {}; },
  // Jeda dari sini tidak diperlambat Chrome seperti di tab yang tersembunyi.
  tunggu: ({ ms }) => new Promise(r => setTimeout(() => r({}), Math.min(ms, 5000))),
  maju: b => panggil('maju', b).catch(() => ({})),
  async proses() { return panggil('proses', { akun: (await chrome.storage.local.get('akun')).akun }); },
  katalog: b => panggil('katalog', b), 
  // Mengirim hasil adalah hal terakhir di tiap langkah data toko. Dicatat, supaya tab yang macet sesudahnya tidak dianggap gagal.
  async riset(b, tab) {
    const j = await panggil('riset', b), t = await bacaTugas();
    if (t && t.jenis === 'pindai' && t.tab === tab && t.langkah && t.langkah.langkah === b.jenis) await simpanTugas({ ...t, tersimpan: Date.now() });
    return j;
  },
  batalMulai: b => panggil('batalMulai', b), batalSelesai: b => panggil('batalSelesai', b),
  async cara({ cara }) { return panggil('cara', { akun: (await chrome.storage.local.get('akun')).akun, cara }); },
  programKenal: b => panggil('programKenal', b), program: b => panggil('program', b), kartu: b => panggil('kartu', b), unduhan: b => panggil('unduhan', b), nominasi: b => panggil('nominasi', b),
  async pindaiSekarang({ kerja }) { await bergilir(() => mulaiPindai(kerja === 'toko' ? 'toko' : 'cari')); return {}; },
  async sambung({ kunci }) {
    const lama = await chrome.storage.local.get('kunci');
    await chrome.storage.local.set({ kunci });
    try {
      const j = await panggil('cek');
      if (!(await chrome.storage.local.get('akun')).akun) bergilir(() => mulaiPindai('toko')).catch(e => chrome.storage.local.set({ pindaiHasil: e.message }));
      return j;
    } catch (e) { await (lama.kunci ? chrome.storage.local.set(lama) : chrome.storage.local.remove('kunci')); throw e; }
  },
  cek: async () => panggil('cek', { akun: (await chrome.storage.local.get('akun')).akun })
};

chrome.runtime.onMessage.addListener((m, dari, balas) => {
  const f = Object.hasOwn(AKSI, m.aksi) && AKSI[m.aksi]; if (!f || dari.id !== chrome.runtime.id) return;
  Promise.resolve().then(() => f(m.isi || {}, dari.tab && dari.tab.id)).then(hasil => balas({ hasil }), e => balas({ galat: e.message }));
  return true;
});

// Tiap setengah menit: rapikan pekerjaan yang macet, kerjakan yang sudah diputuskan atau diminta, lalu cari campaign
// kalau caranya otomatis dan sudah waktunya. Dalam cara manual, pencarian hanya jalan kalau diminta.
const ronda = () => bergilir(putaran);
async function putaran() {
  const t = await bacaTugas();
  if (t) {
    const ada = await chrome.tabs.get(t.tab).then(() => true, () => false);
    if (t.jenis === 'pindai') {
      if (!ada) return selesaiPindai(t, 'Tab Shopee ditutup sebelum selesai. Jalankan lagi.', false, true);
      if (t.tersimpan && Date.now() - t.tersimpan > 20e3) return lanjut(t.no, '');
      if (Date.now() - t.denyut > BATAS_LANGKAH) return t.langkah ? lanjut(t.no, 'Halaman Seller Centre tidak menjawab. Mungkin Shopee meminta login atau verifikasi.') : selesaiPindai(t, 'Pencarian terputus.', false, true);
      return;
    }
    if (ada && Date.now() - t.mulai < BATAS_BUKA) return;
    await hapusTugas();
    // Kalau file sudah diambil, aplikasi di PC yang menutup tugasnya setelah batas waktu.
    if (!t.diambil) await panggil('hasil', { id: t.id, hasil: 'gagal', teks: 'Halaman Seller Centre tidak terbuka. Mungkin Shopee meminta login atau verifikasi.' });
    return;
  }
  const { kunci, otomatis, akun, pindai, pindaiTerakhir = 0 } = await chrome.storage.local.get(['kunci', 'otomatis', 'akun', 'pindai', 'pindaiTerakhir']);
  if (!kunci) return;
  let kabar; try { kabar = await panggil('cek', { akun, ...(pindai === false ? { pindai } : {}) }); } catch (e) { kabarHubung(false).catch(() => {}); throw e; }
  kabarHubung(true).catch(() => {});
  const { jam, cara, minta, versi } = kabar;
  // Folder ekstensi sudah diperbarui oleh aplikasi: muat ulang sendiri, sekali untuk tiap versi.
  if (versi && versi !== chrome.runtime.getManifest().version && (await chrome.storage.local.get('versiDicoba')).versiDicoba !== versi) { await chrome.storage.local.set({ versiDicoba: versi }); return chrome.runtime.reload(); }
  const j = akun ? await panggil('tugas', { akun }) : null;
  if (otomatis && j) {
    const x = j.tugas.find(x => !x.gagal);
    if (x && x.url.startsWith('https://seller.shopee.co.id/portal/marketing/')) {
      const tab = await chrome.tabs.create({ url: 'about:blank', active: false });
      await simpanTugas({ tab: tab.id, jenis: 'unggah', id: x.id, mulai: Date.now() });
      await chrome.tabs.update(tab.id, { url: x.url + '#acm' });
      return;
    }
  }
  if (j && j.batal) return mulaiPindai('batal');
  if (minta) return mulaiPindai(minta);
  if (j && j.periksa) return mulaiPindai('hasil');
  if (cara === 'otomatis' && Date.now() - pindaiTerakhir > jam * 36e5) await mulaiPindai();
}
chrome.alarms.get('ronda').then(a => (a && a.periodInMinutes === 0.5) || chrome.alarms.create('ronda', { periodInMinutes: 0.5 }));
chrome.alarms.onAlarm.addListener(a => { if (a.name === 'ronda') ronda().catch(() => {}); });
