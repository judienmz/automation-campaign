// Bekerja di halaman sesi campaign Seller Centre. Tidak mengetik password dan tidak melewati verifikasi.
(() => {
  if (window.top !== window) return;
  const JALUR = /^\/portal\/marketing\/cmt-product\/campaign\/(\d+)\/session\/(\d+)/;
  let bekerja = false, rincian = '';
  const tidur = ms => bekerja ? minta('tunggu', { ms }).catch(() => new Promise(r => setTimeout(r, ms))) : new Promise(r => setTimeout(r, ms));
  const rapi = s => (s || '').replace(/\s+/g, ' ').trim();
  const terlihat = e => e.getClientRects().length > 0;
  const cari = (s, f) => [...document.querySelectorAll(s)].find(f);
  async function tunggu(f, ms) { const akhir = Date.now() + ms; for (;;) { const x = f(); if (x) return x; if (Date.now() > akhir) return null; await tidur(300); } }
  async function minta(aksi, isi) {
    if (!chrome.runtime?.id) throw new Error('Ekstensi baru diperbarui. Muat ulang halaman ini.');
    const r = await chrome.runtime.sendMessage({ aksi, isi });
    if (!r) throw new Error('Ekstensi tidak menjawab. Muat ulang halaman ini.');
    if (r.galat) throw new Error(r.galat);
    return r.hasil;
  }

  // Kabar kemajuan untuk aplikasi dan kotak kecil di halaman. Tidak pernah menahan pekerjaan.
  const maju = (teks, n, dari) => { rincian = teks + (dari ? ' (' + n + ' dari ' + dari + ')' : ''); gambar(); const akun = akunHalaman(); if (akun) minta('maju', { akun, teks, n, dari }).catch(() => {}); };

  /* ---------- membaca halaman ---------- */
  const akunHalaman = () => rapi(document.querySelector('.account-info .subaccount-name, .subaccount-name')?.textContent);
  const tombolExcel = () => cari('button', b => rapi(b.textContent) === 'Daftarkan Lewat Excel' && terlihat(b) && !b.disabled);
  function bacaSesi() {
    const m = JALUR.exec(location.pathname); if (!m) return null;
    const akun = akunHalaman(), nama = rapi(document.querySelector('[class*="SessionInfoCard---sessionName"]')?.textContent);
    if (!akun || !nama) return null;
    const baris = cari('li', e => /^PERIODE NOMINASI/i.test(rapi(e.textContent)));
    const t = baris && /~\s*(\d\d)-(\d\d)-(\d{4}) (\d\d:\d\d:\d\d)/.exec(rapi(baris.textContent));
    return { akun, campaignId: m[1], sesiId: m[2], nama, sampai: t ? Date.parse(`${t[3]}-${t[2]}-${t[1]}T${t[4]}+07:00`) : null, bisa: !!tombolExcel() };
  }
  function hitungTab() {
    const o = {};
    for (const e of document.querySelectorAll('[class*="tabs-tab"]')) { const m = /^(Menunggu Didaftarkan|Dinominasikan|Menunggu Konfirmasi|Ditolak) \((\d+)\)$/.exec(rapi(e.textContent)); if (m) o[m[1]] = +m[2]; }
    return o;
  }
  const inputFile = () => cari('input[type="file"][accept*=".xlsx"]', e => /Daftarkan Produk dari Excel/.test(kotak(e)?.textContent || ''));
  function kotak(e) { while (e && e !== document.body) { if (/Daftarkan Produk dari Excel/.test(e.textContent)) return e; e = e.parentElement; } return null; }

  /* ---------- mengunggah ---------- */
  async function unggah(id) {
    if (bekerja) return; bekerja = true;
    let izin = null;
    try {
      tulis('Memeriksa halaman…');
      const s = await tunggu(() => { const x = bacaSesi(); return x && x.bisa ? x : null; }, 45000);
      if (!s) throw new Error('Tombol "Daftarkan Lewat Excel" tidak ditemukan. Nominasi mungkin sudah ditutup, atau Shopee meminta login.');
      const t = await minta('ambil', { id, akun: s.akun }); izin = t.izin;
      if (t.sesi.id !== `${s.akun}/${s.campaignId}/${s.sesiId}`) throw new Error('Halaman ini bukan sesi yang disetujui.');
      if (t.sesi.nama !== s.nama) throw new Error('Nama sesi berubah menjadi "' + s.nama + '".');
      const awal = await tunggu(() => { const x = hitungTab(); return 'Dinominasikan' in x && 'Menunggu Didaftarkan' in x ? x : null; }, 15000);
      if (!awal) throw new Error('Jumlah produk di halaman tidak terbaca. Tampilan Shopee mungkin berubah.');
      tulis('Membuka dialog Excel…');
      if (!inputFile()) tombolExcel().click();
      const input = await tunggu(inputFile, 15000);
      if (!input) throw new Error('Dialog unggah Excel tidak terbuka. Tampilan Shopee mungkin berubah.');
      const sebelum = rapi(kotak(input).textContent);
      const byte = Uint8Array.from(atob(t.file), c => c.charCodeAt(0)), dt = new DataTransfer();
      dt.items.add(new File([byte], t.nama, { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      await minta('terpasang', { id, izin }); // dicatat sebelum dipasang supaya tidak pernah terkirim dua kali
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
      tulis('File terpasang. Menunggu jawaban Shopee…');
      const hasil = await amati(awal, sebelum);
      const j = await minta('hasil', { id, izin, ...hasil });
      tulis(j.status === 'diunggah' ? 'Selesai. ' + hasil.teks : 'File sudah dipasang. Cek hasilnya di halaman ini: ' + hasil.teks, j.status !== 'diunggah');
    } catch (e) {
      let p = e.message;
      await minta('hasil', { id, izin, hasil: 'gagal', teks: p }).catch(x => { if (x.message !== p) p += ' ' + x.message; });
      tulis(p, true);
    } finally { bekerja = false; tugas = []; gambar(); }
  }

  // Hanya menyatakan "masuk" kalau jumlah Dinominasikan benar-benar naik.
  async function amati(awal, sebelum) {
    const akhir = Date.now() + 90000; let teks = '', berubah = Date.now();
    while (Date.now() < akhir) {
      await tidur(500);
      const kini = hitungTab(), naik = n => (kini[n] ?? 0) - (awal[n] ?? 0);
      if (naik('Dinominasikan') > 0) return { hasil: 'masuk', teks: `Dinominasikan naik dari ${awal.Dinominasikan} ke ${kini.Dinominasikan}.` };
      const d = cari('[class*="modal"],[role="dialog"]', e => terlihat(e) && /Excel|upload|unggah|gagal|berhasil/i.test(e.textContent));
      const pesan = [d, ...document.querySelectorAll('[class*="toast"],[class*="message__"],[class*="notification"],[role="alert"]')].filter(e => e && terlihat(e) && !panel.contains(e)).map(e => rapi(e.innerText)).filter(t => t && !/^\d+\+?$/.test(t)).join(' | ').slice(0, 500);
      if (pesan !== teks) { teks = pesan; berubah = Date.now(); }
      if (naik('Menunggu Didaftarkan') > 0 && Date.now() - berubah > 5000) return { hasil: 'cek', teks: `${naik('Menunggu Didaftarkan')} produk masuk ke Menunggu Didaftarkan, belum dikirim ke Shopee. ${lain(teks, sebelum)}`.trim() };
      if (lain(teks, sebelum) && Date.now() - berubah > 15000) break;
    }
    return { hasil: 'cek', teks: lain(teks, sebelum) ? 'Tulisan Shopee: ' + lain(teks, sebelum) : 'Shopee tidak menampilkan hasil yang bisa dibaca.' };
  }
  const lain = (teks, sebelum) => rapi(teks) === sebelum ? '' : rapi(teks.replace(sebelum, ''));

  /* ---------- mencari campaign dan mengunduh Excel ---------- */
  const PROGRAM = /^\/portal\/marketing\/cmt-product\/campaign\/(\d+)\/?$/;
  const K_PROGRAM = '[class*="CampaignGridItemWrapper---itemWrapper"]', K_SESI = '[class*="SessionGridItemWrapper---itemWrapper"]';
  const BULAN = { jan: 0, feb: 1, mar: 2, apr: 3, mei: 4, jun: 5, jul: 6, ags: 7, agu: 7, agt: 7, sep: 8, okt: 9, nov: 10, des: 11 };
  const semua = s => [...document.querySelectorAll(s)];
  const judul = k => rapi(k.querySelector('.ellipsis-text-wrapper, [class*="ellipsis-text-wrapper"]')?.textContent).split('丨')[0].trim();
  const klikTombol = k => { const b = [...k.querySelectorAll('button')].pop(); if (!b) throw new Error('Tombol pada kartu campaign tidak ditemukan.'); b.click(); };
  // Menunggu sampai jumlah kartu berhenti berubah.
  async function kartuSiap(s) {
    if (!await tunggu(() => semua(s).length, 40000)) return [];
    for (let lama = -1; semua(s).length !== lama;) { lama = semua(s).length; await tidur(1200); }
    for (const k of semua(s).filter(k => !rapi(k.textContent))) { k.scrollIntoView(); window.dispatchEvent(new Event('scroll')); await tidur(500); }
    return semua(s).filter(k => rapi(k.textContent));
  }
  async function wajibAkun() {
    const a = await tunggu(akunHalaman, 40000);
    if (!a) throw new Error('Akun toko tidak terbaca di Seller Centre. Mungkin Shopee meminta login atau verifikasi.');
    return a;
  }
  const LANGKAH = {
    async daftar(k, akun) {
      await minta('sesi', { akun });
      const kenal = new Set((await minta('programKenal', { akun })).nama);
      const ambil = async () => {
        await kartuSiap(K_PROGRAM);
        const saring = cari('button', b => rapi(b.textContent) === 'Promo Produk & Voucher Shopee' && terlihat(b));
        if (saring) { saring.click(); await tidur(2000); }
        return (await kartuSiap(K_PROGRAM)).filter(x => rapi(x.textContent).startsWith('Promo Produk & Voucher Shopee'));
      };
      const l = await ambil();
      if (!l.length) throw new Error('Daftar promosi Shopee tidak terbaca. Tampilannya mungkin berubah.');
      const baru = l.map(judul).filter(n => n && !kenal.has(n) && !/voucher/i.test(n)).slice(0, 15);
      for (const nama of baru) {
        maju('Mengenali program baru', baru.indexOf(nama) + 1, baru.length);
        const x = (semua(K_PROGRAM).length ? semua(K_PROGRAM) : await ambil()).find(x => judul(x) === nama) || (await ambil()).find(x => judul(x) === nama);
        if (!x) continue;
        klikTombol(x);
        const m = await tunggu(() => PROGRAM.exec(location.pathname), 15000);
        if (m) await minta('program', { akun, campaignId: m[1], nama });
        if (!/\/cmt\/campaign/.test(location.pathname)) { history.back(); await tunggu(() => /\/cmt\/campaign/.test(location.pathname), 15000); }
        await kartuSiap(K_PROGRAM);
      }
    },
    async program(k, akun) {
      const m = await tunggu(() => PROGRAM.exec(location.pathname), 15000);
      if (!m) throw new Error('Halaman program tidak terbuka.');
      const baca = x => {
        const t = rapi(x.textContent), w = /Nominasi Berakhir\s*:\s*(\d{1,2}) ([A-Za-z]{3})[a-z]* (\d{4}) (\d\d):(\d\d)/.exec(t), d = /Dukungan hingga (\d+)%/.exec(t), b = w && BULAN[w[2].toLowerCase()];
        return { nama: judul(x), sampai: w && b != null ? Date.UTC(+w[3], b, +w[1], +w[4] - 7, +w[5]) : null, dukungan: d ? +d[1] : null, produk: t.startsWith('Produk') };
      };
      const l = (await kartuSiap(K_SESI)).map(baca).filter(x => x.produk && x.nama && x.sampai);
      if (!l.length) return;
      const { klik } = await minta('kartu', { akun, campaignId: m[1], kartu: l });
      const buka = l.filter((_, i) => klik[i]);
      for (const x of buka) {
        maju('Membuka sesi baru', buka.indexOf(x) + 1, buka.length);
        const kartu = semua(K_SESI).find(k => { const y = baca(k); return y.nama === x.nama && y.sampai === x.sampai; });
        if (!kartu) continue;
        klikTombol(kartu);
        const s = await tunggu(() => { const s = bacaSesi(); return s && s.sampai ? s : null; }, 20000);
        if (s) { await tunggu(tombolExcel, 5000); await minta('sesi', { ...bacaSesi(), dukungan: x.dukungan }); }
        if (!PROGRAM.test(location.pathname)) { history.back(); await tunggu(() => PROGRAM.test(location.pathname), 15000); }
        await kartuSiap(K_SESI);
      }
    },
    async sesi(k, akun) {
      const s = await tunggu(() => { const x = bacaSesi(); return x && x.bisa ? x : null; }, 45000);
      if (!s) { const x = bacaSesi(); if (x) await minta('sesi', x); throw new Error('Tombol "Daftarkan Lewat Excel" tidak ada. Nominasi mungkin sudah ditutup.'); }
      if (k.id !== `${akun}/${s.campaignId}/${s.sesiId}`) throw new Error('Halaman sesi atau akun tidak sesuai.');
      await minta('sesi', s);
      maju('Menyiapkan Excel dari Shopee', 1, 3); if (!inputFile()) tombolExcel().click();
      const tombol = await tunggu(() => cari('button', b => rapi(b.textContent) === 'Download Daftar Produk' && terlihat(b)), 15000);
      if (!tombol) throw new Error('Dialog Excel tidak terbuka. Tampilan Shopee mungkin berubah.');
      await tidur(600); tombol.click();
      const pilihan = await tunggu(() => cari('input[type="radio"]', r => /^Isi dengan Rekomendasi Harga/.test(rapi(r.closest('label')?.textContent))), 15000);
      if (!pilihan) throw new Error('Pilihan rekomendasi harga Shopee tidak ditemukan.');
      if (!pilihan.checked) { pilihan.click(); await tidur(400); if (!pilihan.checked) throw new Error('Rekomendasi harga Shopee tidak bisa dipilih.'); }
      let dialog = pilihan; while (dialog && ![...dialog.querySelectorAll('button')].some(b => rapi(b.textContent) === 'Download')) dialog = dialog.parentElement;
      const unduh = dialog && [...dialog.querySelectorAll('button')].find(b => rapi(b.textContent) === 'Download');
      if (!unduh) throw new Error('Tombol Download tidak ditemukan.');
      let file = null; const terima = e => { file = JSON.parse(e.detail); };
      document.addEventListener('acm-file', terima, { once: true });
      document.dispatchEvent(new CustomEvent('acm-siap'));
      maju('Mengunduh Excel', 2, 3); unduh.click();
      await tunggu(() => file, 80000);
      document.removeEventListener('acm-file', terima);
      if (!file) throw new Error('Shopee tidak memberikan file Excel.');
      maju('Menghitung untung dan mengirim usulan', 3, 3);
      await minta('unduhan', { akun, campaignId: s.campaignId, sesiId: s.sesiId, nama: file.nama, file: file.file });
    }
  };
  /* ---------- membaca hasil nominasi ---------- */
  const tabHasil = nama => semua('[class*="tabs-tab"]').filter(e => rapi(e.textContent).replace(/ \(\d+\)$/, '') === nama).pop();
  // Kode dan nama variasi menempel kalau dibaca sekaligus, jadi tiap potongan teks diberi jarak.
  const berjarak = e => { const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), l = []; while (w.nextNode()) l.push(w.currentNode.data); return rapi(l.join(' ')); };
  function barisHasil() {
    const kepala = cari('thead', t => /Status Nominasi/.test(t.textContent)); if (!kepala) return [];
    const kolom = [...kepala.querySelectorAll('th')].map(t => rapi(t.textContent)), iS = kolom.findIndex(t => t.startsWith('Status Nominasi')), iH = kolom.findIndex(t => t.startsWith('Harga Diskon'));
    return semua('tr').filter(r => !r.querySelector('tr') && r.children.length === kolom.length).map(r => ({ m: /^Kode\s*:?\s*(\d{6,})\b/.exec(berjarak(r.children[0])), r })).filter(x => x.m && iS >= 0)
      .map(({ m, r }) => ({ tr: r, kode: m[1], status: rapi(r.children[iS].textContent), harga: +(/Rp\s*([\d.]+)/.exec(rapi(r.children[iH]?.textContent)) || [0, '0'])[1].replace(/\./g, '') }));
  }
  const jejak = () => barisHasil().map(b => b.kode + b.status).join();
  // Menunggu tabel berganti dari isi sebelumnya dan berhenti berubah.
  async function tabelSiap(sebelum) {
    let lama = null;
    return tunggu(() => { const j = jejak(), ok = j && j !== sebelum && j === lama; lama = j; return ok; }, 15000);
  }
  LANGKAH.hasil = async (k, akun) => {
    const s = await tunggu(bacaSesi, 45000);
    if (!s || k.sesi !== `${akun}/${s.campaignId}/${s.sesiId}`) throw new Error('Halaman sesi untuk membaca hasil tidak terbuka.');
    let lama = ''; const stabil = await tunggu(() => { const x = hitungTab(), j = JSON.stringify(x), ok = 'Dinominasikan' in x && 'Ditolak' in x && j === lama; lama = j; return ok; }, 20000);
    if (!stabil) throw new Error('Jumlah produk di halaman sesi tidak terbaca.');
    await tidur(2000);
    const jumlah = hitungTab(), hasil = new Map(); let lengkap = true;
    // Urutannya disengaja: kalau satu variasi ada di dua tab, yang dipakai adalah Dinominasikan.
    for (const nama of ['Ditolak', 'Menunggu Konfirmasi', 'Dinominasikan']) {
      if (!jumlah[nama]) continue;
      const t = tabHasil(nama), aktif = semua('[class*="tabs-tab"]').some(e => e.contains(t) && /active/.test(e.className) && rapi(e.textContent) === rapi(t.textContent));
      let dulu = aktif ? '' : jejak(), produk = 0;
      if (!aktif) t.click();
      for (let hal = 0; hal < 30; hal++) {
        if (!await tabelSiap(dulu)) { lengkap = false; break; }
        for (const b of barisHasil()) hasil.set(b.kode, b);
        produk += semua('[class*="ProductTable---itemRow"]').length; maju('Tab ' + nama, Math.min(produk, jumlah[nama]), jumlah[nama]); dulu = jejak();
        const lanjut = cari('[class*="pagination"] [class*="next"]', e => terlihat(e) && !e.disabled && !/disabled/.test(e.className));
        if (produk >= jumlah[nama] || !lanjut) break;
        lanjut.click();
      }
      if (produk < jumlah[nama]) lengkap = false;
    }
    await minta('nominasi', { akun, id: k.id, kode: [...hasil.values()].map(({ kode, status, harga }) => ({ kode, status, harga })), lengkap });
  };

  /* ---------- membaca produk dan aturan toko ---------- */
  function tangkapan(re) {
    let l = []; const f = e => { l = JSON.parse(e.detail); };
    document.addEventListener('acm-data', f); document.dispatchEvent(new CustomEvent('acm-minta')); document.removeEventListener('acm-data', f);
    return l.filter(x => re.test(x.url) && x.isi && (x.isi.data || x.isi.result)).map(x => ({ cari: new URL(x.url, location.origin).searchParams, data: x.isi.data || x.isi.result, kirim: x.kirim }));
  }
  const barisTeks = () => document.body.innerText.split('\n').map(rapi).filter(Boolean);
  // Shopee punya dua cara memuat daftar produk. Yang lama memakai nomor halaman (get_product_list). Yang baru, urutan
  // "Rekomendasi", memakai penunjuk (search_product_list) dan selalu mulai dari depan, jadi halaman berikutnya harus diklik.
  LANGKAH.produk = async (k, akun) => {
    const hal = +(/[?&]page=(\d+)/.exec(k.url) || [0, 1])[1];
    const isi = re => tangkapan(re).filter(x => Array.isArray(x.data.products) && (x.cari.get('list_type') || 'live_all') === 'live_all');
    const lama = () => isi(/\/get_product_list/).filter(x => +(x.cari.get('page_number') || 1) === hal).pop(), baru = c => isi(/\/search_product_list/).filter(x => (x.cari.get('cursor') || '') === c).pop();
    const kirim = async (r, n) => {
      const total = r.data.page_info ? r.data.page_info.total : r.data.products.length; maju('Produk terbaca', Math.min(n * 48, total), total);
      return minta('katalog', { akun, hal: n, total, produk: r.data.products.map(p => ({ id: p.id, nama: p.name, gambar: p.cover_image, variasi: (p.model_list || []).map(m => ({ kode: m.id, nama: m.name, sku: m.sku || p.parent_sku, harga: m.price_detail && m.price_detail.origin_price, promo: m.price_detail && m.price_detail.promotion_price, stok: m.stock_detail && m.stock_detail.total_available_stock })) })) });
    };
    if (!await tunggu(() => lama() || baru(''), 60000)) throw new Error('Daftar produk tidak terbaca. Shopee sedang lambat atau tampilannya berubah.');
    if (lama()) return void await kirim(lama(), hal);
    for (let r = baru(''), n = 1; ; n++) {
      if (!(await kirim(r, n)).lanjut) return;
      const c = (r.data.page_info || {}).cursor, tombol = c && await tunggu(() => cari('[class*="pager"] [class*="next"]', e => terlihat(e) && !e.disabled && !/disabled/.test(e.className)), 10000);
      if (tombol) { await tidur(1200); tombol.click(); r = await tunggu(() => baru(c), 30000); }
      if (!tombol || !r) throw new Error('Daftar produk halaman ' + (n + 1) + ' tidak terbaca.');
    }
  };
  LANGKAH.biaya = async (k, akun) => {
    let lama = ''; const siap = await tunggu(() => { const b = barisTeks(), j = b.join('|'), ok = /Program Opsional yang Kamu Daftar|Rekomendasi Program untuk Bergabung/.test(j) && j === lama; lama = j; return ok ? b : null; }, 60000);
    if (!siap) throw new Error('Halaman Pengelolaan Program Saya tidak terbaca.');
    await tidur(1500);
    const b = barisTeks(), mulai = b.indexOf('Program Opsional yang Kamu Daftar'), akhir = b.indexOf('Rekomendasi Program untuk Bergabung'), l = mulai < 0 ? [] : b.slice(mulai, akhir > mulai ? akhir : undefined);
    const no = l.map((x, i) => /^Terdaftar sejak/i.test(l[i + 1] || '') ? i : -1).filter(i => i >= 0);
    if (mulai >= 0 && !no.length) throw new Error('Isi tabel program toko tidak terbaca.');
    await minta('riset', { akun, jenis: 'biaya', isi: { program: no.map((i, n) => {
      const x = l.slice(i, no[n + 1]), status = x.find(t => /^(Aktif|Tidak Aktif|Nonaktif|Berakhir|Dihentikan|Ditangguhkan|Menunggu.*)$/i.test(t)) || '';
      return { nama: x[0], sejak: x[1].replace(/^Terdaftar sejak:?\s*/i, ''), status, aktif: !/tidak|non|akhir|henti|tangguh|tunggu/i.test(status), biaya: (x.find(t => /\d+(,\d+)?\s*%/.test(t) && !/s\.d\.|penjualan/i.test(t)) || '').replace(/^.*?:\s*/, '') };
    }) } });
  };
  LANGKAH.hemat = async (k, akun) => {
    if (!await tunggu(() => /Program Hemat Biaya Kirim/.test(document.body.innerText), 30000)) throw new Error('Halaman Hemat Biaya Kirim tidak terbaca.');
    await tidur(2500); const t = semua('button').filter(terlihat).map(b => rapi(b.textContent));
    await minta('riset', { akun, jenis: 'hemat', isi: { aktif: t.some(x => /^(Daftarkan Sekarang|Daftar Sekarang|Gabung Program)$/i.test(x)) ? false : t.some(x => /berhenti|keluar dari program|nonaktifkan/i.test(x)) ? true : null } });
  };
  LANGKAH.affiliate = async (k, akun) => {
    const jumlah = () => { const m = /Produk dengan Komisi \((\d+)\)/.exec(document.body.textContent); return m && { n: +m[1] }; };
    // Shopee menampilkan 0 dulu sebelum datanya dimuat, jadi 0 baru dipercaya setelah ditunggu lama.
    await tunggu(jumlah, 60000); await tunggu(() => (jumlah() || {}).n > 0, 25000); const total = jumlah();
    if (!total) throw new Error('Halaman komisi affiliate tidak terbaca. Shopee sedang lambat, atau toko mungkin belum ikut Affiliate Marketing Solution.');
    const baris = () => semua('tr').filter(r => /ID Produk/.test(r.textContent));
    if (total.n) await tunggu(() => baris().length, 20000);
    // Tabelnya bertambah sendiri tiap kali digulir ke bawah.
    for (let diam = 0, lama = -1; baris().length < total.n && diam < 6;) { const n = baris().length; diam = n === lama ? diam + 1 : 0; lama = n; maju('Komisi produk', n, total.n); baris().at(-1)?.scrollIntoView({ block: 'end' }); window.dispatchEvent(new Event('scroll')); await tidur(1200); }
    const persen = {}, l = baris();
    for (const r of l) { const t = berjarak(r), id = /ID Produk\s*:?\s*(\d+)/.exec(t), p = [...r.children].map(c => rapi(c.textContent)).find(x => /^\d+([.,]\d+)?%$/.test(x)); if (id && p && !/Telah Berakhir/.test(t)) persen[id[1]] = parseFloat(p.replace(',', '.')); }
    if (total.n && !Object.keys(persen).length) throw new Error('Tabel komisi affiliate tidak terbaca.');
    await minta('riset', { akun, jenis: 'affiliate', isi: { persen, lengkap: l.length >= total.n, kosong: total.n === 0 } });
  };
  LANGKAH.voucher = async (k, akun) => {
    const tab = await tunggu(() => tangkapan(/voucher\/list/).length && cari('*', e => !e.children.length && rapi(e.textContent) === 'Berjalan' && terlihat(e)), 60000);
    if (!tab) throw new Error('Daftar voucher toko tidak terbaca.');
    const jalan = () => tangkapan(/voucher\/list/).filter(x => x.cari.get('promotion_type') === '2' && Array.isArray(x.data.voucher_list));
    tab.click();
    if (!await tunggu(() => jalan().length, 20000)) throw new Error('Voucher yang sedang berjalan tidak terbaca.');
    const isi = new Map(), tipe = new Map(); let total = 0;
    for (let hal = 0; hal < 20; hal++) {
      await tidur(1500);
      for (const x of jalan()) { total = x.data.total_count || 0; for (const v of x.data.voucher_list) isi.set(String(v.voucher_id), v); }
      maju('Voucher berjalan', isi.size, total);
      for (const r of semua('tr')) { const t = berjarak(r), m = /Kode\s*:\s*(\S+)/.exec(t), n = /Voucher (Toko|Produk|Terbatas|Live|Video|Pembeli Baru|Pembelian Berulang|Pengikut\S*)/i.exec(t.slice(m ? m.index : 0)); if (m && n) tipe.set(m[1], n[0] + (/Semua Pembeli/.test(t) ? '' : ', pembeli tertentu')); }
      const lanjut = cari('[class*="pager"] [class*="next"], [class*="pagination"] [class*="next"]', e => terlihat(e) && !e.disabled && !/disabled/.test(e.className));
      if (isi.size >= total || !lanjut) break;
      const n = jalan().length; lanjut.click(); await tunggu(() => jalan().length > n, 10000);
    }
    await minta('riset', { akun, jenis: 'voucher', isi: { lengkap: isi.size >= total, voucher: [...isi.values()].map(v => {
      const a = v.rule || {}, dugaan = a.voucher_landing_page === 8 ? 'Voucher Live' : a.voucher_landing_page === 64 ? 'Voucher Video' : a.hide ? 'Voucher Terbatas' : a.items ? 'Voucher Produk' : 'Voucher Toko';
      return { nama: v.name, kode: v.voucher_code, tipe: tipe.get(String(v.voucher_code)) || dugaan, nilai: v.value, persen: v.discount, maks: v.max_value, min: v.min_price, mulai: v.start_time * 1000, sampai: v.end_time * 1000, produk: a.items ? a.items.map(i => i.itemid) : null };
    }) } });
  };

  // Total penjualan toko 30 hari, dari halaman Performa Toko.
  LANGKAH.omzet = async (k, akun) => {
    const daun = re => cari('span,div,li', e => !e.children.length && re.test(rapi(e.textContent)));
    const judul = () => { const e = daun(/^Periode Data$/); return e && terlihat(e) && e; };
    if (!await tunggu(judul, 60000)) throw new Error('Halaman Performa Toko tidak terbaca.');
    await tidur(2500); judul().click();
    const pilihan = await tunggu(() => daun(/^30 hari sebelumnya/i), 10000);
    if (!pilihan) throw new Error('Pilihan "30 hari sebelumnya" tidak ditemukan di Performa Toko.');
    await tidur(600); pilihan.click();
    const r = await tunggu(() => tangkapan(/traffic-sources\/?(\?|$)/).filter(x => x.cari.get('period') === 'past30days' && x.data.overview && x.data.overview.total_sales != null).pop(), 30000);
    if (!r) throw new Error('Total penjualan 30 hari tidak terbaca.');
    await minta('riset', { akun, jenis: 'omzet', isi: { total: r.data.overview.total_sales } });
  };
  // Biaya iklan pada tanggal yang sama. Iklan Produk, Iklan Toko+, dan Iklan Live dijumlahkan. Tidak ada iklan yang diubah.
  LANGKAH.iklan = async (k, akun) => {
    const q = new URL(k.url).searchParams, dari = +q.get('from'), sampai = +q.get('to');
    const baca = () => {
      const o = {};
      for (const x of tangkapan(/get_time_graph/)) { let b; try { b = JSON.parse(x.kirim); } catch { continue; } if (b.start_time === dari && b.end_time === sampai && x.data.report_aggregate) o[(b.filter_params || {}).campaign_type || b.campaign_type] = x.data.report_aggregate; }
      return o;
    };
    const jumlah = () => Object.keys(baca()).length;
    if (!await tunggu(jumlah, 60000)) throw new Error('Biaya iklan tidak terbaca. Kalau toko ini belum pernah memakai Iklan Shopee, isi persennya sendiri di Aturan toko.');
    let lengkap = true;
    for (const nama of ['Iklan Toko+', 'Iklan Live']) {
      const tab = cari('span,div', e => !e.children.length && rapi(e.textContent) === nama && terlihat(e)); if (!tab) { lengkap = false; continue; }
      const n = jumlah(); maju(nama); tab.click(); if (!await tunggu(() => jumlah() > n, 12000)) lengkap = false;
    }
    const l = Object.values(baca()), total = f => l.reduce((a, x) => a + (Number(x[f]) || 0), 0) / 1e5; // Shopee menulis Rp1 sebagai 100000
    await minta('riset', { akun, jenis: 'iklan', isi: { biaya: total('cost'), penjualan: total('broad_gmv'), dari, sampai, lengkap } });
  };

  /* ---------- membatalkan nominasi ---------- */
  LANGKAH.batal = async (k, akun) => {
    const s = await tunggu(bacaSesi, 45000);
    if (!s || k.sesi !== `${akun}/${s.campaignId}/${s.sesiId}`) throw new Error('Halaman sesi untuk membatalkan tidak terbuka.');
    if (!await tunggu(() => 'Dinominasikan' in hitungTab(), 20000)) throw new Error('Jumlah produk di halaman sesi tidak terbaca.');
    await tidur(2000);
    const hasil = [], sisa = new Set(k.kode.map(String)), baris = kode => barisHasil().find(b => b.kode === kode);
    const dialog = () => semua('[class*="modal"],[role="dialog"],[class*="popover"],[class*="popconfirm"]').filter(e => terlihat(e) && /batalkan/i.test(e.textContent)).map(e => [...e.querySelectorAll('button')].filter(b => terlihat(b) && /^(ya\b.*|konfirmasi|ok|oke|batalkan( nominasi)?)$/i.test(rapi(b.textContent)))).find(l => l.length);
    const t = tabHasil('Dinominasikan'); if (t) t.click(); await tidur(1500);
    for (let hal = 0; hal < 30 && sisa.size; hal++) {
      let lama = null; await tunggu(() => { const j = jejak(), ok = j && j === lama; lama = j; return ok; }, 15000);
      for (const kode of [...sisa]) {
        const b = baris(kode); if (!b) continue; sisa.delete(kode);
        const catat = (h, teks) => hasil.push({ kode, hasil: h, teks });
        // Tombol di baris variasi ini saja, bukan tombol Batalkan milik seluruh produk.
        const tombol = [...b.tr.querySelectorAll('button,a')].filter(e => rapi(e.textContent) === 'Batalkan' && !e.disabled);
        if (tombol.length !== 1) { catat('gagal', 'Shopee tidak menampilkan tombol Batalkan. Statusnya: ' + b.status + '.'); continue; }
        if (dialog()) { catat('gagal', 'Ada dialog lain yang terbuka di halaman Shopee.'); continue; }
        maju('Membatalkan variasi', hasil.length + 1, k.kode.length);
        try { await minta('batalMulai', { akun, id: k.id, kode }); } catch (e) { catat('gagal', e.message); continue; }
        tombol[0].click();
        const lepas = () => { const x = baris(kode); return !x || /batal/i.test(x.status); };
        const ya = await tunggu(() => dialog() || (lepas() && ['langsung']), 8000);
        if (!ya) { catat('cek', 'Dialog konfirmasi Shopee tidak muncul.'); continue; }
        if (ya[0] !== 'langsung') { await tidur(500); (ya.find(b => /primary/.test(b.className)) || ya.at(-1)).click(); }
        // Tabel sempat kosong saat dimuat ulang, jadi hilangnya baris dipastikan dua kali.
        let bersih = false; for (let i = 0; i < 4 && !bersih; i++) { if (!await tunggu(() => lepas() && !dialog(), 10000)) break; await tidur(2500); bersih = lepas(); }
        catat(...(bersih ? ['batal', ''] : ['cek', 'Shopee belum menampilkan hasilnya. Cek di Seller Centre.']));
        await tidur(1200);
      }
      const lanjut = cari('[class*="pagination"] [class*="next"]', e => terlihat(e) && !e.disabled && !/disabled/.test(e.className));
      if (!sisa.size || !lanjut) break; const dulu = jejak(); lanjut.click(); await tabelSiap(dulu);
    }
    for (const kode of sisa) hasil.push({ kode, hasil: 'gagal', teks: 'Tidak ditemukan di tab Dinominasikan.' });
    await minta('batalSelesai', { akun, id: k.id, hasil });
  };
  let nomorTerakhir = 0;
  const AMAN_ULANG = ['produk', 'biaya', 'hemat', 'affiliate', 'voucher', 'omzet', 'iklan']; // hanya membaca
  async function kerjakan(k) {
    if (bekerja || k.no === nomorTerakhir) return;
    bekerja = true; nomorTerakhir = k.no; let galat = '', akun = '';
    tulis(({ hasil: 'Sedang membaca hasil nominasi.', batal: 'Sedang membatalkan nominasi.', sesi: 'Sedang mencari campaign.', program: 'Sedang mencari campaign.', daftar: 'Sedang mencari campaign.' }[k.langkah] || 'Sedang membaca data toko.') + ' Jangan tutup tab ini.');
    try { akun = await wajibAkun(); await LANGKAH[k.langkah](k, akun); } catch (e) { galat = e.message; }
    // Halaman data toko kadang macet saat Shopee lambat. Dimuat ulang sekali sebelum dianggap gagal.
    const tanda = 'acm-ulang-' + k.no;
    if (galat && /tidak (terbaca|ditemukan)/.test(galat) && AMAN_ULANG.includes(k.langkah) && !sessionStorage.getItem(tanda)) {
      sessionStorage.setItem(tanda, '1'); history.replaceState(null, '', k.url + '#acm'); return location.reload();
    }
    bekerja = false; rincian = '';
    await minta('langkahSelesai', { no: k.no, galat, akun }).catch(() => {});
  }

  /* ---------- kotak kecil di halaman ---------- */
  const panel = document.createElement('div'), akar = panel.attachShadow({ mode: 'closed' });
  panel.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483000;display:none';
  akar.innerHTML = '<style>.kotak{font:14px/1.45 "Segoe UI",sans-serif;color:#26305e;background:#fff;border:1px solid #d5def5;border-radius:14px;box-shadow:0 8px 28px #0b145038;width:300px;overflow:hidden}.kepala{display:flex;gap:10px;align-items:center;background:#0b1450;color:#fff;font-weight:600;padding:10px 14px}.kepala span:nth-child(2){flex:1}.isi{padding:12px 14px 14px}[hidden]{display:none!important}button{font:inherit;font-weight:600;border:0;border-radius:9px;background:#0a50e8;color:#fff;padding:8px 14px;margin-top:10px;cursor:pointer}button:focus-visible{outline:3px solid #ff9f0a}p{margin:0;overflow-wrap:anywhere}p+p{margin-top:6px}.no{color:#b3261e}.titik{width:10px;height:10px;border-radius:50%;background:#6fd3a0;flex:none}.putar{width:18px;height:18px;flex:none;box-sizing:border-box;border-radius:50%;border:3px solid #4a57ab;border-top-color:#fff;animation:p .9s linear infinite}.bar{height:7px;background:#dfe8ff}.bar i{display:block;height:100%;width:2%;background:#0a50e8;transition:width .7s ease-out}@keyframes p{to{transform:rotate(1turn)}}@media(prefers-reduced-motion:reduce){.putar{animation-duration:4s}.bar i{transition:none}}</style><div class="kotak"><div class="kepala"><span class="titik"></span><span>Automation Campaign</span><span class="angka"></span></div><div class="bar" hidden><i></i></div><div class="isi" role="status"></div></div>';
  const isi = akar.querySelector('.isi'), bar = akar.querySelector('.bar'), angka = akar.querySelector('.angka');
  // Persennya dihitung aplikasi, jadi sama dengan yang tampil di aplikasi dan di ikon.
  setInterval(async () => { if (!bekerja) return; const p = (await minta('proses').catch(() => ({}))).proses; if (p && bekerja) { bar.firstChild.style.width = p.persen + '%'; angka.textContent = p.persen + '%'; } }, 1500);
  let tugas = [], toko = null, galat = '', kata = '', kataSalah = false; rincian = '';
  function tulis(t, salah) { kata = t; kataSalah = !!salah; gambar(); }
  function gambar() {
    const s = JALUR.test(location.pathname) || bekerja; panel.style.display = s ? '' : 'none'; if (!s) return;
    if (!panel.isConnected) document.documentElement.append(panel);
    isi.replaceChildren();
    const tambah = (tag, teks, kelas) => { const e = document.createElement(tag); e.textContent = teks; if (kelas) e.className = kelas; isi.append(e); return e; };
    akar.querySelector('.kepala').firstChild.className = bekerja ? 'putar' : 'titik'; bar.hidden = !bekerja; if (!bekerja) angka.textContent = '';
    if (galat) tambah('p', galat, 'no');
    else if (!sesi) { if (!kata) tambah('p', 'Membaca halaman…'); }
    else if (!toko) tambah('p', `Akun ${sesi.akun} belum dipasangkan. Buka aplikasi, tab Ekstensi Chrome, lalu pilih tokonya.`);
    else if (!tugas.length && !kata) tambah('p', sesi.bisa && sesi.sampai ? 'Sesi ini dikenali dan bisa dipilih saat mengirim usulan.' : 'Nominasi sesi ini sudah ditutup.');
    if (!bekerja && !galat) for (const x of tugas) {
      tambah('p', `${x.dipilih} variasi sudah disetujui untuk sesi ini.`);
      if (x.gagal) tambah('p', 'Percobaan terakhir: ' + x.gagal, 'no');
      tambah('button', 'Unggah sekarang').onclick = e => { if (e.isTrusted) unggah(x.id); };
    }
    if (kata) tambah('p', kata, kataSalah ? 'no' : '');
    if (bekerja && rincian) tambah('p', rincian);
  }

  /* ---------- memantau halaman ---------- */
  let sesi = null, kunciLama = '', terakhir = 0, tanya = 5;
  async function pantau() {
    if (bekerja) return;
    if (tanya > 0) { tanya--; try { const k = await minta('kerjaan'); if (k) { tanya = 0; return kerjakan(k); } } catch { /* belum disambungkan */ } }
    if (!JALUR.test(location.pathname)) { if (sesi) { sesi = null; kunciLama = ''; tugas = []; kata = ''; } gambar(); return; }
    const s = bacaSesi(), k = JSON.stringify(s);
    if (k === kunciLama && Date.now() - terakhir < 8000) return;
    if (sesi && s && s.sesiId !== sesi.sesiId) kata = '';
    sesi = s; kunciLama = k; terakhir = Date.now();
    if (!s) return gambar();
    try {
      const j = await minta('sesi', s); galat = ''; toko = j.toko;
      tugas = j.tugas.filter(x => x.sesi === `${s.akun}/${s.campaignId}/${s.sesiId}`);
      if (j.otomatis) { unggah(j.otomatis); return; }
    } catch (e) { galat = e.message; }
    gambar();
  }
  setInterval(pantau, 1500); pantau();
})();
