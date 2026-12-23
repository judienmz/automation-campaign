# Automation Campaign

Robot yang membantu mendaftarkan produk ke campaign Shopee. Robot mencari campaign dan menghitung untungnya, kamu cukup menekan **Setujui** atau **Tolak** di Telegram.

**[Unduh aplikasi (ZIP)](https://github.com/judienmz/automation-campaign/archive/refs/heads/main.zip)** · [Cara pasang](#cara-pasang) · [Cara pakai](#cara-pakai) · [Update](#update) · [Kalau ada masalah](#kalau-ada-masalah)

> TikTok Shop belum didukung, masih segera hadir.

## Yang dikerjakan robot

1. Mencari campaign yang masih buka di Seller Centre.
2. Menghitung untung tiap variasi setelah HPP, biaya admin, biaya program, komisi affiliate, dan voucher yang kamu pilih.
3. Mengirim usulan ke Telegram: mana yang cocok, mana yang dilewati, dan alasannya.
4. Mengunggah yang kamu setujui, lalu melaporkan hasil dari Shopee.

Produk yang belum punya HPP tidak pernah didaftarkan.

## Yang perlu disiapkan

- PC atau laptop Windows 10 atau 11
- Google Chrome yang sudah login ke [Seller Centre Shopee](https://seller.shopee.co.id)
- Akun Telegram
- Daftar HPP produkmu

## Cara pasang

### 1. Pasang aplikasinya

1. Pasang [Node.js](https://nodejs.org) versi **LTS**. Klik Next sampai selesai.
2. [Unduh ZIP aplikasi](https://github.com/judienmz/automation-campaign/archive/refs/heads/main.zip).
3. Klik kanan file ZIP, pilih **Extract All**, lalu simpan di folder tetap, misalnya Documents. Foldernya jangan dipindah atau dihapus setelah ini, karena Chrome membaca ekstensi dari sana.
4. Buka folder hasil ekstrak, lalu klik dua kali **Buka Aplikasi.cmd**.

Aplikasinya terbuka di browser, di alamat http://localhost:4870. Jendela hitam yang ikut muncul jangan ditutup selama aplikasi dipakai. Tab browsernya boleh ditutup.

### 2. Sambungkan Telegram

1. Di Telegram, buka [@BotFather](https://t.me/BotFather), kirim `/newbot`, lalu ikuti petunjuknya.
2. Salin token yang diberikan BotFather.
3. Di aplikasi, buka tab **Telegram**, tempel tokennya, lalu klik **Sambungkan**.
4. Buka bot kamu lewat tautan yang muncul, lalu tekan **Start**.

Token itu seperti kata sandi, jadi jangan dibagikan ke siapa pun. Satu bot hanya untuk satu PC.

### 3. Pasang ekstensi Chrome

Lakukan di setiap profil Chrome yang berisi toko.

1. Buka `chrome://extensions`, lalu nyalakan **Mode developer** di kanan atas. Biarkan tetap menyala.
2. Klik **Muat yang belum dibuka** (Load unpacked), lalu pilih folder **ekstensi** di dalam folder aplikasi.
3. Di aplikasi, buka tab **Ekstensi Chrome**, lalu klik **Salin** di sebelah kode sambungan.
4. Klik ikon robot di pojok kanan atas Chrome, tempel kodenya, lalu klik **Sambungkan**. Kalau ikonnya tidak terlihat, klik gambar puzzle dulu.

Tunggu 2 sampai 5 menit. Robot mengenali tokomu, lalu membaca produk, program biaya, komisi affiliate, dan voucher. Ringkasannya dikirim ke Telegram.

### 4. Isi HPP dan aturan toko

1. Buka tab **Produk & HPP**. Di tiap variasi, klik **SKU baru** lalu isi HPP-nya, atau hubungkan ke SKU master yang sudah ada.
2. Untuk variasi paket, isi **Jumlah**. Contohnya, paket isi 3 diisi 3.
3. Buka tab **Aturan toko**. Periksa untung minimal, biaya kemasan, stok promo, dan batas beli.
4. Masih di tab itu, centang voucher yang mau ikut dihitung. Centang ini tidak mengubah voucher di Shopee.

## Cara pakai

1. Klik **Cari campaign sekarang** di Beranda atau di ikon robot, atau kirim `/cari` ke bot Telegram.
2. Tunggu usulannya masuk ke Telegram.
3. Tekan **Setujui**, **Tolak**, atau **Pilih satu-satu**. Usulan yang tidak dijawab sampai batas waktunya akan hangus.
4. Yang disetujui diunggah ke Shopee dengan salah satu cara ini:
   - Nyalakan **Unggah otomatis** di ikon robot, supaya langsung diunggah.
   - Atau buka halaman sesinya di Seller Centre, lalu klik **Unggah sekarang**.

Saat robot bekerja, tab Shopee yang dibukanya jangan ditutup.

### Otomatis atau manual

Pilih di Beranda untuk tiap toko:

- **Otomatis:** robot mencari sendiri tiap 4 jam. Jedanya bisa diubah.
- **Manual:** robot hanya mencari kalau kamu minta.

Di **Aturan toko** ada juga pilihan cara kerja robot: hanya simulasi, minta persetujuan di Telegram, atau otomatis penuh. Untuk awal, pakai **Simulasi** atau **Minta persetujuan**, sampai kamu yakin hitungannya benar.

### Perintah Telegram

| Perintah | Gunanya |
| --- | --- |
| `/cari` | Mencari campaign sekarang |
| `/status` | Melihat usulan yang menunggu jawaban |
| `/riset` | Membaca ulang produk dan biaya toko |
| `/batal` | Membatalkan nominasi yang sudah masuk |

### Arti ikon robot di Chrome

| Ikon | Artinya |
| --- | --- |
| Cincin berputar | Robot sedang bekerja |
| ✓ | Selesai |
| ! | Berhenti atau gagal. Klik ikonnya untuk melihat alasannya |
| Abu-abu | Aplikasi di PC belum dibuka |

## Update

Kalau ada versi baru, tombol **Update** muncul di kiri bawah aplikasi. Klik, lalu tunggu aplikasinya terbuka ulang. HPP, toko, dan bot tidak berubah, dan ekstensi memperbarui diri sendiri.

Untuk mengecek saat itu juga, klik **Cek update**.

## Pakai di lebih dari satu PC

- Tiap PC punya data dan bot Telegram sendiri. Datanya tidak saling tersambung.
- Untuk memindahkan HPP, buka **Produk & HPP**, lalu **SKU master**. Klik **Ekspor HPP** di PC lama dan **Impor HPP** di PC baru.
- Satu toko cukup dipasang di satu PC, supaya campaign yang sama tidak diusulkan dua kali.

## Kalau ada masalah

**Muncul peringatan Windows saat membuka aplikasi.** Windows memang memperingatkan file yang diunduh dari internet. Kalau kamu mengunduhnya dari halaman ini, klik **More info**, lalu **Run anyway**, atau klik **Run**.

**Jendela hitam menulis bahwa Node.js tidak ditemukan.** Pasang Node.js versi LTS, lalu buka lagi `Buka Aplikasi.cmd`.

**Ikon robot abu-abu atau ada tulisan "Aplikasi di PC belum berjalan".** Buka `Buka Aplikasi.cmd`, lalu biarkan jendela hitamnya terbuka.

**Tombol di Telegram tidak menjawab.** Pastikan PC menyala dan aplikasinya terbuka. Pastikan juga botnya tidak dipakai di PC lain.

**Robot berhenti karena Shopee meminta login atau verifikasi.** Selesaikan login atau verifikasinya sendiri di Chrome, lalu cari lagi. Robot tidak pernah mengisi kata sandi atau captcha.

**Produk tidak diusulkan.** Biasanya HPP-nya belum diisi, untungnya di bawah batasmu, atau produknya tidak memenuhi syarat campaign. Alasannya ada di Beranda, tombol **Lihat hitungan**.

**Ekstensi hilang atau mati.** Pastikan Mode developer masih menyala dan folder aplikasinya tidak dipindah.

## Data dan keamanan

- HPP, token bot, dan riwayat disimpan di PC kamu, di folder `aplikasi/data`. Usulan dan laporan dikirim lewat bot Telegram kamu sendiri.
- Jangan membagikan folder aplikasi yang sudah kamu pakai, karena isinya termasuk token bot. Kalau mau berbagi, kirim tautan halaman ini.
- Aplikasi tidak menyimpan kata sandi Shopee. Robot memakai Chrome yang sudah kamu login-kan.

## Perlu diketahui

Aplikasi ini bukan buatan Shopee dan tidak berafiliasi dengan Shopee. Tampilan dan aturan Shopee bisa berubah sewaktu-waktu, jadi periksa lagi harga dan hasil nominasi di Seller Centre. Pemakaiannya menjadi tanggung jawab masing-masing pengguna.
