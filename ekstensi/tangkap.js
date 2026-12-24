// Berjalan di dalam halaman Shopee. Tugasnya hanya aktif saat ekstensi bekerja: membuat halaman tetap tersusun
// di tab latar, menyimpan daftar produk, voucher, penjualan, dan biaya iklan yang dimuat halaman itu sendiri, dan mengambil Excel daftar produk. File yang dibuat halaman diteruskan ke ekstensi, jadi folder Downloads tidak penuh.
(() => {
  // Tab yang dibuka ekstensi berada di latar, dan Chrome tidak menggambar halaman di sana. Tanpa ini,
  // kartu yang baru muncul saat digulir dan animasi dialog tidak pernah selesai. Tab lain tidak disentuh.
  if (location.hash === '#acm') {
    const gambar = window.requestAnimationFrame.bind(window), batal = window.cancelAnimationFrame.bind(window), semu = new Set();
    window.requestAnimationFrame = f => {
      if (!document.hidden) return gambar(f);
      const id = setTimeout(() => { semu.delete(id); f(performance.now()); }, 16); semu.add(id); return id;
    };
    window.cancelAnimationFrame = id => { if (semu.delete(id)) clearTimeout(id); else batal(id); };
    window.IntersectionObserver = class extends IntersectionObserver {
      #panggil;
      constructor(f, o) { super(f, o); this.#panggil = f; }
      observe(target) {
        super.observe(target);
        if (!document.hidden) return;
        setTimeout(() => {
          const k = target.getBoundingClientRect();
          this.#panggil([{ target, isIntersecting: true, intersectionRatio: 1, boundingClientRect: k, intersectionRect: k, rootBounds: null, time: performance.now() }], this);
        }, 0);
      }
    };
    // Hanya jawaban yang memang diminta halaman. Ekstensi tidak mengirim permintaan sendiri ke Shopee.
    const PERLU = /\/((?:get|search)_product_list|voucher\/list|traffic-sources|get_time_graph)\/?(\?|$)/, simpanan = [];
    const simpan = (url, isi, kirim) => { try { simpanan.push({ url: String(url), kirim: typeof kirim === 'string' ? kirim : '', isi: typeof isi === 'string' ? JSON.parse(isi) : isi }); } catch { /* bukan JSON */ } };
    const ambil = window.fetch, bukaX = XMLHttpRequest.prototype.open, kirimX = XMLHttpRequest.prototype.send, badan = new WeakMap();
    window.fetch = async function (a, b) {
      const r = await ambil.call(this, a, b), url = String(a && a.url || a);
      if (PERLU.test(url)) r.clone().text().then(t => simpan(url, t, b && b.body), () => {});
      return r;
    };
    XMLHttpRequest.prototype.open = function (m, url, ...x) {
      if (PERLU.test(String(url))) this.addEventListener('load', () => simpan(url, this.responseType === '' || this.responseType === 'text' ? this.responseText : this.response, badan.get(this)));
      return bukaX.call(this, m, url, ...x);
    };
    XMLHttpRequest.prototype.send = function (b) { badan.set(this, b); return kirimX.call(this, b); };
    document.addEventListener('acm-minta', () => document.dispatchEvent(new CustomEvent('acm-data', { detail: JSON.stringify(simpanan) })));
  }
  let lepas = null;
  document.addEventListener('acm-siap', () => {
    if (lepas) lepas();
    const blob = new Map(), A = HTMLAnchorElement.prototype, buat = URL.createObjectURL;
    URL.createObjectURL = function (b) { const u = buat.call(URL, b); if (b instanceof Blob) blob.set(u, b); return u; };
    A.click = function () {
      const b = blob.get(this.href), nama = this.download;
      if (!b || !/\.xlsx$/i.test(nama)) return HTMLElement.prototype.click.call(this);
      lepas();
      const r = new FileReader();
      r.onload = () => document.dispatchEvent(new CustomEvent('acm-file', { detail: JSON.stringify({ nama, file: r.result.slice(r.result.indexOf(',') + 1) }) }));
      r.readAsDataURL(b);
    };
    const jam = setTimeout(() => lepas && lepas(), 90000);
    lepas = () => { clearTimeout(jam); URL.createObjectURL = buat; delete A.click; lepas = null; };
  });
})();
