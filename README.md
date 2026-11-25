# Rantai — Sistem Pendukung Keputusan

Aplikasi SPK Supplier berbasis MERN (MongoDB, Express, React, Node.js) untuk membandingkan supplier. Aplikasi memakai satu penilaian tetap bernama **Seleksi Supplier**; Manajer mengatur kriteria dan bobot, Staf mengelola data supplier, lalu sistem memakai Fuzzy AHP Chang's Extent dan TOPSIS untuk menghasilkan peringkat.

## Fitur

- Admin mengelola akun, Staf SPK mengelola data yang akan dinilai, dan Manajer SPK mengelola kriteria serta data alternatif, bobot, perhitungan, dan laporan.
- Semua halaman penilaian menggunakan model **Seleksi Supplier** yang sama. Halaman Kelola Kriteria langsung membuka kriterianya; halaman alternatif, perhitungan, dan laporan tidak meminta pengguna memilih model lagi.
- Data supplier memiliki nama, deskripsi opsional, dan evaluasi dinamis—tidak memerlukan kolom khusus seperti alamat, telepon, atau email.
- Kriteria benefit/cost dapat berupa angka atau pilihan jawaban dengan skor numerik. Nilai evaluasi disimpan per alternatif-kriteria; menambah kriteria tidak memerlukan perubahan skema alternatif.
- Pembobotan Fuzzy AHP terpisah dari TOPSIS. Manajer membuat dan menyimpan bobot di **Kelola Kriteria**, lalu **Perhitungan SPK** menggunakan bobot tersimpan.
- Perbandingan kepentingan menggunakan radio button dan preview matriks TFN dinamis.
- Laporan menyimpan riwayat tiap perhitungan beserta tanggal dan waktu WIB (`Asia/Jakarta`), bobot Fuzzy AHP, nilai setiap alternatif per kriteria, dan ranking TOPSIS. Laporan dapat dicetak/disimpan ke PDF atau diekspor sebagai CSV yang dapat dibuka di Excel.
- Hak akses diperiksa di API, selain navigasi per peran pada antarmuka. Semua halaman responsif dan berbahasa Indonesia.

## Alur

| Halaman | Peran | Fungsi |
| --- | --- | --- |
| Kelola User | Admin | Mengelola akun pengguna. |
| Kelola Data Alternatif | Staf SPK | Mengelola supplier pada Seleksi Supplier, dengan ID berurutan `A01`, `A02`, dan seterusnya, lalu mengisi nilainya sesuai kriteria. Urutan daftar dari ID terkecil ke terbesar; ID terkecil yang kosong digunakan kembali setelah supplier dihapus. |
| Kelola Kriteria | Manajer SPK | Langsung membuka kriteria Seleksi Supplier; mengelola kriteria/pilihan, mengisi perbandingan Fuzzy AHP, lalu menyimpan bobot. |
| Perhitungan SPK | Manajer SPK | Menghitung peringkat supplier pada Seleksi Supplier memakai bobot tersimpan dan TOPSIS. |
| Laporan Hasil SPK | Manajer SPK | Melihat daftar riwayat perhitungan (setiap kali hitung tersimpan sebagai rekaman terpisah, termasuk tanggal, jumlah supplier, dan jumlah kriteria); membuka hasil pada halaman pratinjau tersendiri, mencetak/menyimpan PDF, mengekspor CSV untuk Excel, atau menghapus satu rekaman. |

## Memahami alur penilaian

Semua alur penilaian aplikasi ini menggunakan satu model **Seleksi Supplier**. Model ditentukan otomatis dan tidak perlu dipilih ulang saat membuka halaman. Kriteria, bobot, supplier beserta nilainya, hasil TOPSIS, dan riwayat laporan semuanya merujuk pada model yang sama.

1. Manajer membuka **Kelola Kriteria**; detail kriteria Seleksi Supplier langsung ditampilkan.
2. Manajer menambahkan kriteria, mengisi perbandingan, lalu menghitung dan menyimpan bobot Fuzzy AHP.
3. Staf membuka **Kelola Data Alternatif**, menambahkan supplier, dan mengisi nilainya untuk setiap kriteria Seleksi Supplier.
4. Manajer membuka **Perhitungan SPK**, menjalankan TOPSIS, lalu membuka laporan hasilnya. Tombol perhitungan bertuliskan **Hitung peringkat**.

Dokumentasi alur, diagram, model keputusan, dan penyimpanan ada di [docs/arsitektur-sistem.md](./docs/arsitektur-sistem.md).

## Menjalankan secara lokal

Persyaratan: Node.js 20+ dan MongoDB lokal atau URI Atlas.

1. Pasang dependensi:

   ```sh
   npm install
   npm --prefix server install
   npm --prefix client install
   ```

2. Salin `server/.env.example` ke `server/.env`. Isi `MONGODB_URI` dan `JWT_SECRET` (acak, minimal 24 karakter); jangan commit kredensial.
3. Jalankan frontend dan API:

   ```sh
   npm run dev
   ```

4. Buka `http://localhost:5174`. API tersedia di `http://localhost:4000`. Frontend memakai port 5174 agar tidak bertabrakan dengan layanan development lain yang biasa memakai 5173; CORS juga mengizinkan port fallback Vite lokal.

Jika API berada di host lain, atur `VITE_API_URL` pada `client/.env` dan `CLIENT_ORIGIN` pada `server/.env`.

## Akun demo

Pada database lokal/non-produksi baru, akun dan data contoh dibuat satu kali:

| Peran | Username | Kata sandi |
| --- | --- | --- |
| Admin | `admin` | `Admin123!` |
| Staf SPK | `staff` | `Staff123!` |
| Manajer SPK | `manager` | `Manager123!` |

Data contoh terdiri dari empat kriteria dan tiga supplier dalam penilaian Seleksi Supplier. Ganti kata sandi demo dan rahasia JWT sebelum deployment. Produksi tidak membuat akun/data demo; untuk admin pertama, atur `BOOTSTRAP_ADMIN_USERNAME`, `BOOTSTRAP_ADMIN_EMAIL`, dan `BOOTSTRAP_ADMIN_PASSWORD` (minimal 16 karakter), lalu hapus variabel bootstrap setelah akun dibuat.

## Penyimpanan dan kompatibilitas

API menggunakan `/api/decision-models` dan `/api/alternatives`; antarmuka memilih model Supplier utama secara otomatis dan mengirim ID yang sama pada semua halaman terkait. Model dan rekaman lama tidak dihapus; model lain yang tersimpan tidak ditampilkan dalam alur utama. Untuk menjaga kompatibilitas database, alternatif tetap disimpan pada collection lama `suppliers` dan evaluasinya pada `supplier_evaluations`. Saat migrasi membuat model baru untuk data lama, namanya **Seleksi Supplier**.

Pengguna disimpan di `users`; penilaian di `decisionmodels`; kriteria di `criteria`; bobot di `criterionweights`; dan perhitungan/laporan di `calculations`. Evaluasi menghubungkan ID objek/alternatif dengan ID kriteria dan nilai numerik. Opsi kriteria enum juga menyimpan ID dan label pilihan yang dipilih, sementara skor opsi menjadi nilai TOPSIS.

Hak akses menggunakan tiga role tetap: Admin mengelola user, Staf Pengadaan mengelola data alternatif, dan Manajer Pengadaan mengelola kriteria, perhitungan, serta laporan. ID user ditampilkan seperti `U01`, `U02`, dan seterusnya. Saat membuat akun, sistem memakai ID terkecil yang sedang kosong, sehingga ID akun yang dihapus dapat digunakan kembali. Akun yang sudah ada dinomori ulang saat migrasi pertama tanpa mengganti ID internal yang menjadi referensi. Role akses dipilih saat Admin mengelola akun, sekaligus menjadi jabatan yang ditampilkan bersama nama lengkap pada navbar.

## Model keputusan

- Skala perbandingan TFN mengikuti tabel yang diberikan: 1 → (1,1,1), 2 → (1,2,3), 3 → (2,3,4), 4 → (3,4,5), 5 → (4,5,6), 6 → (5,6,7), 7 → (6,7,8), 8 → (7,8,9), 9 → (8,9,10). TFN inverse adalah `(1/U, 1/M, 1/L)`.
- Bobot mengikuti Fuzzy AHP Chang's Extent: synthetic extent, degree of possibility, minimum `d'`, lalu normalisasi `Wᵢ = d'ᵢ / Σd'`.
- TOPSIS memakai normalisasi vektor, bobot Fuzzy AHP yang sudah disimpan, arah benefit/cost, dan skor kedekatan solusi ideal.

## Pengujian

```sh
npm --prefix server test
npm run build
```
