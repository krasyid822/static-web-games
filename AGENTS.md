# Static Web Games

Repositori ini berisi proyek-proyek game berbasis web statis.

## Environment & Hosting
- Seluruh proyek harus berbasis web statis (**HTML, CSS, dan JavaScript**) yang dapat dihosting langsung di **GitHub Pages** tanpa runtime server-side.

## Aturan Halaman Direktori & Konfigurasi Subdirektori
- Direktori utama dan subdirektori kategori (seperti `uno/`) memiliki `index.html` sebagai halaman direktori yang memuat aset bersama dari `_assets/directory.css` dan `_assets/directory.js` dengan konfigurasi `window.DIRECTORY_CONFIG`, bukan menduplikasi kode tampilan direktori.
- Untuk subdirektori kategori, muat aset menggunakan path relatif ke root (mis. `../_assets/directory.css` dan `../_assets/directory.js`), lalu atur `path: '<nama-subdirektori>'` (mis. `path: 'uno'`) dan `fallbackFolders` pada `window.DIRECTORY_CONFIG`.
- Direktori proyek game (seperti `uno/number-one-for-family-fun/`) memiliki `index.html` sendiri sebagai aplikasi game.
- Folder aset internal (seperti `_assets/`) tidak memerlukan `index.html`.

## Isolasi Struktur Direktori
- Tidak ada struktur folder baku yang kaku untuk setiap game.
- Prinsip utamanya adalah **isolasi satu arah**: direktori di level bawah/anak harus terisolasi dan tidak bergantung atau berinteraksi ke direktori induknya (kecuali halaman direktori kategori yang memuat aset bersama `_assets/`), sedangkan direktori induk boleh mengakses dan menautkan direktori di bawahnya.