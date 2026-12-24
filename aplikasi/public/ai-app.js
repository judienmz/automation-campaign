'use strict';
// Tab Claude & ChatGPT: cara menyambungkan MCP. Memakai fungsi dari app.js.
let aiTeks = '', aiAlamat = '';
async function aiMinta(aksi = '', isi) {
  const r = await fetch('/api/ai' + aksi, isi ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(isi) } : {}), j = await r.json();
  if (!r.ok) throw new Error(j.pesan); return j;
}
async function gambarAi(paksa = true) {
  const el = $('#tab-ai'); let s;
  try { s = await aiMinta(); } catch (e) { el.innerHTML = '<h2>Claude &amp; ChatGPT</h2><p class="galat">' + esc(e.message) + '</p>'; return; }
  const teks = JSON.stringify(s); if (!paksa && teks === aiTeks) return; aiTeks = teks;
  const json = JSON.stringify({ mcpServers: { 'automation-campaign': { command: s.node, args: [s.file] } } }, null, 2), cli = `claude mcp add automation-campaign --scope user -- "${s.node}" "${s.file}"`;
  const penuh = /^https:\/\/[\w.-]+(:\d+)?\/?$/.test(aiAlamat) && s.jalur ? aiAlamat.replace(/\/$/, '') + s.jalur : '';
  el.innerHTML = `<h2>Claude &amp; ChatGPT</h2><p>Setelah tersambung, kamu bisa memberi perintah dari chat, misalnya "campaign apa yang tutup minggu ini?", "cari campaign sekarang", atau "HPP Calmita jadi 30 ribu".</p>
  <div class="info"><span><b>Pendaftaran tetap menunggu persetujuanmu di aplikasi atau Telegram.</b> Dari chat, AI bisa melihat data, menyuruh mencari, mengubah HPP, dan mengirim usulan. AI tidak bisa menyetujui, mengunggah, atau membatalkan nominasi.</span></div>
  <div class="panel"><h3>Claude di PC ini</h3><p>Langsung tersambung tanpa lewat internet. Aplikasi ini harus terbuka.</p>
  <h4>Aplikasi Claude Desktop</h4><ol class="langkah"><li>Buka Settings, lalu Developer, lalu Edit Config.</li><li>Tempel isi ini ke file yang terbuka. Kalau di sana sudah ada "mcpServers", tambahkan bagian "automation-campaign" saja.<pre>${esc(json)}</pre><button class="garis mini" data-salin="${esc(json)}">Salin</button></li><li>Tutup Claude sepenuhnya, lalu buka lagi.</li></ol>
  <h4>Claude Code</h4><p>Jalankan sekali di terminal:</p><pre>${esc(cli)}</pre><button class="garis mini" data-salin="${esc(cli)}">Salin</button></div>
  <div class="panel"><div class="kepala"><div><h3>ChatGPT</h3><p>ChatGPT hanya bisa memakai alamat internet, tidak bisa langsung ke PC ini. Menurut OpenAI, server MCP sendiri tersedia di ChatGPT Business, Enterprise, dan Edu lewat web. <a href="https://help.openai.com/en/articles/12584461-developer-mode-and-mcp-connectors" target="_blank" rel="noopener">Aturan OpenAI</a></p></div>
  <label class="centang"><input type="checkbox" data-aijarak${s.nyala ? ' checked' : ''}><span>Buka pintu untuk ChatGPT</span></label></div>
  ${s.galat ? '<p class="galat">' + esc(s.galat) + '</p>' : ''}
  ${s.nyala ? `<ol class="langkah"><li>Buat alamat https yang mengarah ke <code>${esc(s.alamat)}</code>, misalnya dengan Cloudflare Tunnel:<pre>cloudflared tunnel --url ${esc(s.alamat)}</pre><button class="garis mini" data-salin="cloudflared tunnel --url ${esc(s.alamat)}">Salin</button></li>
  <li><label>Tempel alamat https yang diberikan<input id="aiAlamat" value="${esc(aiAlamat)}" placeholder="https://contoh.trycloudflare.com" style="width:min(420px,100%);display:block;margin-top:4px"></label></li>
  <li>Di ChatGPT web, buka chatgpt.com/plugins, tekan tombol tambah, pilih Add custom MCP server, lalu isi alamat ini dengan pilihan No authentication:<pre>${penuh ? esc(penuh) : 'Isi dulu alamat di langkah 2'}</pre>${penuh ? `<button class="garis mini" data-salin="${esc(penuh)}">Salin</button>` : ''}</li></ol>
  <p class="kecil">Alamat lengkap itu sama dengan kunci: siapa pun yang memilikinya bisa melihat data toko dan mengubah HPP. Jangan dibagikan. Kalau terlanjur bocor, <button class="garis mini" data-aikunci>Ganti kuncinya</button></p>` : '<p class="kecil">Sekarang tertutup. Tidak ada yang bisa masuk dari internet.</p>'}</div>
  <h3 class="jarak">Yang bisa dilakukan AI</h3><ul class="daftar batas">${s.alat.map(a => `<li><span>${esc(a.nama)}</span><span class="${a.tulis ? 'ask' : 'kecil'}">${a.tulis ? 'Memberi perintah' : 'Hanya melihat'}</span></li>`).join('')}</ul>
  <h3 class="jarak">Perintah terakhir</h3>${s.catatan.length ? `<ul class="daftar batas">${s.catatan.map(c => `<li><span>${esc(c.nama)}<small>${esc(c.dari)}, ${waktuTg(c.t)}${c.teks ? '. ' + esc(c.teks) : ''}</small></span><span class="${c.ok ? 'ok' : 'no'}">${c.ok ? 'Berhasil' : 'Gagal'}</span></li>`).join('')}</ul>` : '<p class="kecil">Belum ada.</p>'}`;
}
GAMBAR.ai = () => gambarAi();
setInterval(() => { if (!$('#tab-ai').hidden && !document.hidden && document.activeElement?.tagName !== 'INPUT') gambarAi(false); }, 4000);
document.addEventListener('click', async e => {
  const s = e.target.closest('[data-salin]'), k = e.target.closest('[data-aikunci]');
  if (s) { try { await navigator.clipboard.writeText(s.dataset.salin); kabar('Disalin'); } catch { kabar('Tidak bisa menyalin. Blok teksnya lalu tekan Ctrl+C.', true); } }
  if (k && confirm('Ganti kunci? Sambungan ChatGPT yang lama berhenti bekerja.')) { try { await aiMinta('/jarak', { ganti: true }); } catch (x) { kabar(x.message, true); } gambarAi(); }
});
document.addEventListener('change', async e => {
  if (e.target.id === 'aiAlamat') { aiAlamat = e.target.value.trim(); gambarAi(); }
  if ('aijarak' in e.target.dataset) {
    if (e.target.checked && !confirm('Buka pintu untuk ChatGPT? Data toko bisa dibaca dari internet oleh siapa pun yang memegang alamat rahasianya, selama tunnel kamu jalankan.')) { e.target.checked = false; return; }
    try { await aiMinta('/jarak', { nyala: e.target.checked }); } catch (x) { kabar(x.message, true); } e.target.blur(); gambarAi();
  }
});
