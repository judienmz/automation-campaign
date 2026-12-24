'use strict';
// Tab Persetujuan: memilih produk, menyetujui atau menolak, membatalkan nominasi, dan membaca laporan. Memakai fungsi dari app.js dan telegram-app.js.
let usTeks = '', usGalat = '', usBuka = null;
const rincianU = new Map(), centangU = new Map(); // id -> usulan lengkap, id -> Set nomor baris yang dicentang
const bacaU = async id => { const r = await fetch('/api/telegram/usulan/' + id), j = await r.json(); if (!r.ok) throw new Error(j.pesan); return j; };
const usulanToko = () => tgs.usulan.filter(u => u.toko === toko().nama);
const terpilihU = id => rincianU.get(id).barang.filter(x => x.boleh && centangU.get(id).has(x.baris));
// Dipakai juga di Hitungan campaign: yang tidak cocok boleh ikut, tetapi tidak pernah tanpa ditanya.
const yakinIkut = l => { const n = l.filter(x => x.status === 'lewati').length, rugi = l.filter(x => x.untung < 0).length; return !n || confirm(n + ' variasi yang tidak cocok ikut dicentang' + (rugi ? ', ' + rugi + ' di antaranya rugi di setiap pesanan' : '') + '. Harga yang sudah didaftarkan tidak bisa dinaikkan lagi di sesi itu. Tetap setujui?'); };

function tabelU(u, d) {
  const batal = u.status !== 'menunggu', pilih = centangU.get(u.id), bisa = x => batal ? x.bisaBatal : x.boleh, urut = { cocok: 0, cek: 1, lewati: 2 };
  const l = (batal ? d.barang.filter(x => x.pilih) : [...d.barang]).sort((a, b) => urut[a.status] - urut[b.status]), kotak = !batal || l.some(bisa);
  const uang = n => n == null ? 'Belum ada' : `<span class="${n < 0 ? 'no' : ''}">${rp(n)}</span>`;
  return `<div class="scroll"><table><thead><tr>${kotak ? `<th>${batal ? 'Batal' : 'Ikut'}</th>` : ''}<th>Produk</th><th class="num">Harga campaign</th><th class="num">Untung biasa</th><th class="num">Paling berat</th><th class="num">Stok promo</th><th>${batal ? 'Hasil Shopee' : 'Hasil hitungan'}</th></tr></thead><tbody>${l.map(x => `<tr>
    ${kotak ? `<td><input type="checkbox" data-ucentang="${u.id}" value="${x.baris}" aria-label="${batal ? 'Batalkan' : 'Ikutkan'} ${esc(x.nama + ' ' + x.variasi)}"${pilih.has(x.baris) ? ' checked' : ''}${bisa(x) ? '' : ' disabled'}></td>` : ''}
    <td class="nama"><b title="${esc(x.nama)}">${esc(x.nama)}</b><span class="kecil">${esc(x.variasi || 'Tanpa variasi')}</span></td><td class="num">${rp(x.harga || 0)}</td><td class="num">${uang(x.untung)}</td><td class="num">${uang(x.berat)}</td><td class="num">${x.stok}<br><span class="kecil">batas ${x.batasBeli || 'tidak ada'}</span></td>
    <td class="alasan">${batal ? (x.batal && x.batal.s !== 'gagal' ? '<span class="ask">Sedang dibatalkan</span>' : x.shopee ? `<span class="${{ setuju: 'ok', tunggu: 'ask' }[x.shopee.s] || 'no'}">${esc(x.shopee.teks)}</span>` : '<span class="kecil">Belum dibaca</span>') + (x.batal && x.batal.s === 'gagal' ? '<br><span class="kecil">Pembatalan gagal: ' + esc(x.batal.teks) + '</span>' : '') : `<span class="${LABEL[x.status][0]}">${LABEL[x.status][1]}</span>${x.alasan ? '<br><span class="kecil">' + esc(x.alasan) + '</span>' : ''}${x.kunci ? '<br><span class="kecil">Tidak bisa dicentang: ' + esc(x.kunci) + '</span>' : ''}`}</td></tr>`).join('')}</tbody></table></div>`;
}
const tulisTombol = id => { const l = terpilihU(id), n = l.filter(x => x.status === 'lewati').length; return 'Setujui ' + l.length + ' variasi' + (n ? ' (' + n + ' tidak cocok)' : ''); };

function kartuU(u) {
  const d = rincianU.get(u.id); if (!d) return '';
  const n = s => d.barang.filter(x => x.status === s).length;
  return `<div class="panel"><div class="kepala"><div><h3>${esc(u.campaign)}</h3><p class="kecil">${n('cocok')} cocok, ${n('cek')} perlu dicek, ${n('lewati')} tidak cocok. Dijawab paling lambat ${waktuTg(u.batas)}, ${hariLagi(u.batas)}.${u.sesi ? ` <a href="${esc(u.sesi.url)}" target="_blank" rel="noopener">Buka sesi di Shopee</a>` : ''}</p></div>
  <div class="tombol"><button class="garis mini" data-usemua="cocok" data-id="${u.id}">Centang yang cocok</button><button class="garis mini" data-usemua="" data-id="${u.id}">Kosongkan</button></div></div>
  ${tabelU(u, d)}
  <div class="kakiU"><span class="kecil">Yang tidak cocok tetap boleh kamu centang.</span><span class="tombol"><button class="garis" data-ujawab="tolak" data-id="${u.id}">Tolak</button><button class="utama" data-ujawab="setujui" data-id="${u.id}"${terpilihU(u.id).length ? '' : ' disabled'}>${tulisTombol(u.id)}</button></span></div></div>`;
}

function barisU(u) {
  const [k, l] = STATUS[u.status], d = usBuka === u.id && rincianU.get(u.id);
  return `<tr><td>${esc(u.campaign)}${u.sesi ? `<br><a class="kecil" href="${esc(u.sesi.url)}" target="_blank" rel="noopener">${esc(u.sesi.nama)}</a>` : ''}</td><td class="kecil">${waktuTg(u.dibuat)}</td><td class="num">${u.dipilih} dari ${u.jumlah}</td><td><span class="${k}">${l}</span>${u.sendiri ? '<br><span class="kecil">Disetujui otomatis</span>' : ''}${hasilShopee(u.shopee) ? '<br><span class="kecil">Shopee: ' + hasilShopee(u.shopee) + '</span>' : ''}${u.membatalkan ? '<br><span class="ask">Membatalkan ' + u.membatalkan + ' variasi</span>' : ''}${u.gagal ? '<br><span class="kecil">' + esc(u.gagal) + '</span>' : ''}</td><td><span class="tombol">${u.dipilih ? `<button class="garis mini" data-urinci="${u.id}" aria-expanded="${!!d}">${d ? 'Tutup' : 'Rincian'}</button>` : ''}${u.file ? `<a href="/api/telegram/file/${u.id}">Unduh file</a>` : ''}${u.status === 'periksa' ? `<button class="garis mini" data-tg="ulang" data-id="${u.id}">Belum masuk, unggah ulang</button>` : ''}${['disetujui', 'periksa'].includes(u.status) ? `<button class="garis mini" data-tg="diunggah" data-id="${u.id}">Tandai sudah diunggah</button>` : ''}</span></td></tr>
  ${d ? `<tr class="rinci"><td colspan="5">${tabelU(u, d)}${d.barang.some(x => x.bisaBatal) ? `<div class="kakiU"><span class="kecil">Yang bisa dibatalkan hanya variasi yang masih menunggu konfirmasi Shopee.</span><button class="garis" data-ubatal="${u.id}"${centangU.get(u.id).size ? '' : ' disabled'}>Batalkan nominasi</button></div>` : ''}</td></tr>` : ''}`;
}

function gambarUsulan() {
  const el = $('#tab-usulan'), l = usulanToko(), tunggu = l.filter(u => u.status === 'menunggu'), lama = l.filter(u => u.status !== 'menunggu'), lain = tgs.usulan.filter(u => u.status === 'menunggu' && u.toko !== toko().nama);
  const buka = el.querySelector('details')?.open;
  el.innerHTML = `<h2>Persetujuan</h2><p>Pilih produk yang mau diikutkan, lalu setujui.${tgs.orang ? ' Usulan yang sama juga ada di Telegram. Jawaban pertama yang berlaku, dari sini atau dari sana.' : ''}</p>
  <div class="galat" role="alert">${esc(usGalat)}</div>
  ${lain.length ? `<p class="info"><span>${lain.length} usulan menunggu di toko lain: ${esc([...new Set(lain.map(u => u.toko))].join(', '))}. Ganti toko di kiri atas untuk membukanya.</span></p>` : ''}
  ${tunggu.map(kartuU).join('') || '<div class="kosong"><p>Tidak ada usulan yang menunggu. Usulan baru muncul setelah pencarian campaign. Bisa juga memilih sendiri lewat Lihat hitungan di Beranda.</p></div>'}
  ${lama.length ? `<h3 class="jarak">Riwayat</h3><div class="scroll"><table><thead><tr><th>Campaign</th><th>Dibuat</th><th class="num">Dipilih</th><th>Status</th><th></th></tr></thead><tbody>${lama.map(barisU).join('')}</tbody></table></div>` : ''}
  ${tgs.laporan.length ? `<details class="jarak"${buka ? ' open' : ''}><summary>Laporan robot (${tgs.laporan.length})</summary><ul class="laporan">${tgs.laporan.map(x => `<li><b>${esc(x.judul)}</b><span class="kecil">${waktuTg(x.t)}</span><p>${esc(x.teks)}</p></li>`).join('')}</ul></details>` : ''}`;
}

async function segarkanUsulan(paksa) {
  const el = $('#tab-usulan'), id = toko().id;
  try {
    await panggil(''); const teks = JSON.stringify([id, tgs]); if (!paksa && teks === usTeks) return;
    await Promise.all(usulanToko().filter(u => u.status === 'menunggu' || u.id === usBuka).map(async u => {
      const d = await bacaU(u.id), dulu = rincianU.get(u.id); rincianU.set(u.id, d);
      // Centang di layar ini dipertahankan, kecuali pilihannya diubah dari Telegram atau keadaannya berganti.
      if (!dulu || dulu.status !== d.status || JSON.stringify(dulu.barang.map(x => x.pilih)) !== JSON.stringify(d.barang.map(x => x.pilih))) centangU.set(u.id, new Set(d.status === 'menunggu' ? d.barang.filter(x => x.pilih).map(x => x.baris) : []));
    }));
    if (el.hidden || id !== toko().id) return;
    usTeks = teks; gambarUsulan();
  } catch (e) { if (paksa && !el.hidden) el.innerHTML = '<h2>Persetujuan</h2><p class="galat">' + esc(e.message) + '</p>'; }
}
GAMBAR.usulan = () => { usGalat = ''; if (!tgs) $('#tab-usulan').innerHTML = '<h2>Persetujuan</h2><p>Memuat…</p>'; segarkanUsulan(true); };
setInterval(() => { if (!$('#tab-usulan').hidden && !document.hidden) segarkanUsulan(); }, 3000);

document.addEventListener('change', e => {
  const id = e.target.dataset.ucentang; if (!id) return;
  const s = centangU.get(id); if (e.target.checked) s.add(+e.target.value); else s.delete(+e.target.value);
  const b = document.querySelector(`[data-ujawab=setujui][data-id="${id}"]`), c = document.querySelector(`[data-ubatal="${id}"]`);
  if (b) { b.textContent = tulisTombol(id); b.disabled = !terpilihU(id).length; } if (c) c.disabled = !s.size;
});
document.addEventListener('click', async e => {
  const b = e.target.closest('button'), d = b && b.dataset; if (!b) return;
  if (d.usemua != null) { centangU.set(d.id, new Set(rincianU.get(d.id).barang.filter(x => x.boleh && x.status === d.usemua).map(x => x.baris))); return gambarUsulan(); }
  if (d.urinci) { usBuka = usBuka === d.urinci ? null : d.urinci; return segarkanUsulan(true); }
  if (!d.ujawab && !d.ubatal) return;
  const id = d.id || d.ubatal, pilih = [...centangU.get(id)];
  if (d.ujawab === 'setujui' && !yakinIkut(terpilihU(id))) return;
  if (d.ujawab === 'tolak' && !confirm('Tolak usulan ini? Sesi ini tidak diusulkan lagi, kecuali kamu menekan Cek ulang di Beranda.')) return;
  if (d.ubatal && !confirm('Batalkan ' + pilih.length + ' nominasi? Setelah dibatalkan, variasi yang sama tidak bisa dinominasikan lagi di sesi ini.')) return;
  b.disabled = true; usGalat = '';
  try {
    await panggil(d.ubatal ? '/batalNominasi' : '/' + d.ujawab, { id, ...(d.ujawab === 'tolak' ? {} : { pilih }) });
    kabar(d.ubatal ? 'Pembatalan dikirim. Dikerjakan ekstensi sekitar satu menit lagi.' : d.ujawab === 'tolak' ? 'Usulan ditolak' : 'Disetujui. Belum terdaftar sampai filenya diunggah.');
    if (d.ubatal) centangU.set(id, new Set());
  } catch (x) { usGalat = x.message; }
  segarkanUsulan(true);
});
