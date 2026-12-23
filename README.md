# Automation Campaign

Mendaftarkan produk ke campaign Shopee dari PC sendiri: ekstensi Chrome mencari campaign, aplikasi menghitung untungnya, dan kamu cukup menyetujui lewat Telegram.

## Pasang

1. Pasang [Node.js](https://nodejs.org) versi LTS.
2. Klik **Code**, lalu **Download ZIP**, dan ekstrak ke folder yang tidak akan dipindah, misalnya Documents.
3. Buka `Buka Aplikasi.cmd`. Aplikasinya terbuka di http://localhost:4870.
4. Di tab Telegram, sambungkan bot dari @BotFather. Satu bot untuk satu PC.
5. Di tab Ekstensi Chrome, ikuti panduan pasang di tiap profil Chrome toko.
6. HPP dari PC lain bisa dipindah lewat Ekspor dan Impor HPP di tab Produk & HPP.

## Update

Kalau ada versi baru, tombol **Update** muncul di kiri bawah aplikasi. HPP, toko, dan bot tidak berubah. Ekstensi memuat ulang sendiri dalam satu menit. Biarkan **Mode developer** di `chrome://extensions` tetap menyala, karena tanpa itu Chrome mematikan ekstensinya.

## Data

HPP, kunci bot, dan riwayat hanya tersimpan di folder `aplikasi/data` di PC masing-masing dan tidak ikut diunggah ke sini.
