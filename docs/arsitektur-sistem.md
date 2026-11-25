# Arsitektur SPK Seleksi Supplier

Aplikasi MERN untuk satu alur penilaian tetap bernama **Seleksi Supplier**. Halaman kriteria, alternatif, perhitungan, dan laporan memakai model yang sama tanpa pemilihan model oleh pengguna. Perhitungan menggunakan Fuzzy AHP Chang's Extent dan TOPSIS.

## Identifikasi Aktor

Tabel berikut mengidentifikasi aktor yang terlibat dalam Sistem Pendukung Keputusan:

| No. | Aktor | Deskripsi |
| --- | --- | --- |
| 1 | Admin | Bertanggung jawab mengelola akun pengguna (user), termasuk menambah, melihat, mengubah, dan menghapus akun serta menetapkan role akses. |
| 2 | Manajer Pengadaan | Bertanggung jawab mengelola kriteria Seleksi Supplier, menentukan bobot kriteria menggunakan Fuzzy AHP, menjalankan perhitungan peringkat dengan TOPSIS, serta melihat dan mengelola laporan hasil perhitungan. |
| 3 | Staf Pengadaan | Bertanggung jawab mengelola supplier pada Seleksi Supplier, termasuk menambah, melihat, mengubah, dan menghapus supplier serta mengisi nilainya berdasarkan kriteria. |

## Identifikasi Use Case

Pada tahap ini dilakukan identifikasi use case yang terdapat dalam Sistem Pendukung Keputusan, sebagaimana ditunjukkan pada tabel berikut.

| No. | Use Case ID | Nama Use Case | Deskripsi | Aktor |
| --- | --- | --- | --- | --- |
| 1 | UC-01 | Kelola Data User | Admin melihat daftar user, menambah, mengubah, dan menghapus akun, serta menetapkan role akses. | Admin |
| 2 | UC-02 | Login | Pengguna masuk menggunakan username atau email dan kata sandi yang valid. Sistem menampilkan menu dan akses sesuai role akun. | Semua aktor (Admin, Staf Pengadaan, Manajer Pengadaan) |
| 3 | UC-03 | Kelola Data Kriteria | Manajer menyiapkan Seleksi Supplier, menambah, mengubah, atau menghapus kriteria, mengisi perbandingan berpasangan, lalu menghitung dan menyimpan bobot Fuzzy AHP. | Manajer Pengadaan |
| 4 | UC-04 | Kelola Data Alternatif | Staf Pengadaan menambah, melihat, mengubah, atau menghapus supplier dan mengisi nilai setiap kriteria Seleksi Supplier. ID alternatif berurutan (`A01`, `A02`, ...) dan daftar ditampilkan dari ID terkecil. | Staf Pengadaan |
| 5 | UC-05 | Perhitungan SPK | Manajer menghitung supplier pada Seleksi Supplier. Sistem memvalidasi bobot tersimpan dan kelengkapan nilai supplier, kemudian menghitung peringkat menggunakan TOPSIS. Setiap eksekusi disimpan sebagai rekaman perhitungan tersendiri. | Manajer Pengadaan |
| 6 | UC-06 | Laporan Hasil SPK | Manajer melihat riwayat perhitungan beserta tanggal/waktu WIB, jumlah alternatif dan kriteria; membuka pratinjau snapshot hasil, mengunduh atau mencetak PDF, mengekspor CSV untuk Excel, dan menghapus rekaman tertentu. | Manajer Pengadaan |

### Narasi Use Case UC-01 — Kelola Data User

| Elemen | Narasi |
| --- | --- |
| Use Case Name | Kelola Data User |
| Use Case ID | UC-01 |
| Actor | Admin |
| Description | Use case ini menggambarkan aktivitas Admin dalam melihat daftar user serta menambah, mengubah, atau menghapus akun pengguna dan menetapkan role aksesnya. |
| Pre Condition | Admin telah login ke sistem dengan role Admin. |
| Trigger | Admin membuka menu "Kelola Data User" untuk melihat atau mengelola akun pengguna. |

#### Typical Course of Event

| Actor Action | System Response |
| --- | --- |
| 1. Klik menu "Kelola Data User". | 2. Menampilkan daftar user beserta data dan aksi yang tersedia. |
| 3. Klik tombol "Tambah". | 4. Menampilkan form "Tambah user baru". |
| 5. Mengisi username, nama lengkap, email, nomor handphone, role akses (Admin, Manajer Pengadaan, atau Staf Pengadaan), dan kata sandi. |  |
| 6. Klik tombol "Simpan user". | 7. Memvalidasi kelengkapan dan format data, termasuk email, role akses, dan kata sandi.<br>8. Menyimpan akun user.<br>9. Menampilkan pesan "User berhasil ditambahkan." dan memperbarui daftar user. |

#### Alternative Course

1. Tambah user:
   - 1a. Jika input tidak lengkap atau tidak valid, sistem menampilkan pesan kesalahan pada form; data tidak disimpan dan form tetap terbuka agar dapat diperbaiki, lalu Admin mengulangi langkah 5–6. Termasuk jika username atau email sudah digunakan, format email salah, atau kata sandi tidak memenuhi ketentuan 8–255 karakter.
   - 1b. Jika Admin menekan tombol "Batal" pada form, sistem menutup form tanpa menyimpan perubahan dan daftar user tetap seperti semula.
2. Ubah user:
   - 2a. Admin klik tombol "Edit" pada baris user.
   - 2b. Sistem menampilkan form "Edit user" dengan data user terisi.
   - 2c. Admin mengubah username, nama lengkap, email, nomor handphone, atau role akses (Admin, Manajer Pengadaan, atau Staf Pengadaan) sesuai kebutuhan. Kata sandi boleh dikosongkan jika tidak ingin menggantinya.
   - 2d. Admin klik tombol "Simpan Perubahan".
   - 2e. Sistem memvalidasi dan menyimpan perubahan, menampilkan pesan "User berhasil diperbarui.", lalu memperbarui daftar user.
   - 2e.1. Jika input tidak valid, sistem menampilkan pesan kesalahan; data tidak disimpan dan form tetap terbuka agar dapat diperbaiki.
   - 2e.2. Jika Admin mencoba mengubah role akses akunnya sendiri, sistem menolak perubahan role dan menampilkan pesan kesalahan.
   - 2f. Jika Admin menekan tombol "Batal" pada form, sistem menutup form tanpa menyimpan perubahan.
3. Hapus user:
   - 3a. Admin klik tombol "Hapus" pada baris user.
   - 3b. Sistem menampilkan dialog "Yakin Hapus?" dengan tombol "Batal" dan "OK".
   - 3c. Jika Admin memilih "Batal", dialog ditutup dan data user tidak berubah.
   - 3d. Jika Admin memilih "OK", sistem menghapus akun user yang dipilih, menampilkan pesan "Akun [nama user] berhasil dihapus.", lalu memperbarui daftar user.
   - 3d.1. Jika Admin mencoba menghapus akunnya sendiri, sistem menolak penghapusan dan menampilkan pesan kesalahan.

| Elemen | Narasi |
| --- | --- |
| Conclusion | Data user berhasil ditambahkan, diubah, atau dihapus; daftar user menampilkan data terbaru. |
| Post Condition | Perubahan akun tersimpan dan dapat digunakan sesuai role aksesnya. Jika proses dibatalkan atau validasi gagal, data tidak berubah. |

### Narasi Use Case UC-02 — Login

| Elemen | Narasi |
| --- | --- |
| Use Case Name | Login |
| Use Case ID | UC-02 |
| Actor | Admin, Staf Pengadaan, Manajer Pengadaan |
| Description | Pengguna masuk ke aplikasi menggunakan username atau email dan kata sandi. Sistem memberikan akses sesuai role akun. |
| Pre Condition | Pengguna memiliki akun yang terdaftar. |
| Trigger | Pengguna membuka aplikasi atau token autentikasi yang tersimpan tidak valid atau telah kedaluwarsa. |

#### Typical Course of Event

| Actor Action | System Response |
| --- | --- |
| 1. Membuka halaman aplikasi. | 2. Menampilkan form Login dengan kolom "Username atau email" dan "Kata sandi". |
| 3. Mengisi username atau email dan kata sandi. |  |
| 4. Klik tombol "Masuk". | 5. Memeriksa kredensial pengguna.<br>6. Menerbitkan token autentikasi dan menampilkan halaman awal serta menu sesuai role. |

#### Alternative Course

1. Jika username/email atau kata sandi tidak valid, sistem menampilkan pesan "Username atau kata sandi tidak valid." dan pengguna tetap berada di halaman Login.
2. Jika token autentikasi yang tersimpan tidak valid atau telah kedaluwarsa, sistem menghapus token dan meminta pengguna masuk kembali.

| Elemen | Narasi |
| --- | --- |
| Conclusion | Pengguna berhasil masuk dan memperoleh akses sesuai role. |
| Post Condition | Pengguna berada di workspace sesuai role: Admin, Staf Pengadaan, atau Manajer Pengadaan. |

### Narasi Use Case UC-03 — Kelola Data Kriteria

| Elemen | Narasi |
| --- | --- |
| Use Case Name | Kelola Data Kriteria |
| Use Case ID | UC-03 |
| Actor | Manajer Pengadaan |
| Description | Manajer Pengadaan menyiapkan penilaian Seleksi Supplier, mengelola kriteria, menyimpan perbandingan berpasangan, lalu menghitung dan menyimpan bobot Fuzzy AHP. |
| Pre Condition | Manajer Pengadaan sudah login melalui UC-02 Login. |
| Trigger | Manajer Pengadaan perlu menyiapkan atau memperbarui kriteria dan bobot penilaian. |

#### Typical Course of Event

| Actor Action | System Response |
| --- | --- |
| 1. Klik menu "Kelola Data Kriteria". | 2. Menampilkan halaman kriteria. |
| 3. Klik tombol "Tambah kriteria". | 4. Menampilkan form tambah kriteria. |
| 5. Mengisi data kriteria. |  |
| 6. Klik tombol "Simpan". | 7. Memvalidasi input.<br>8. Menyimpan data kriteria, memperbarui daftar, dan menampilkan pesan sukses. |
| 9. Mengisi perbandingan tingkat kepentingan setiap pasangan kriteria pada skala 1–9. | 10. Menyimpan nilai perbandingan secara otomatis.<br>11. Memperbarui preview matriks TFN. |
| 12. Klik tombol "Hitung bobot kriteria". | 13. Menghitung data.<br>14. Menampilkan preview bobot Fuzzy AHP. |
| 15. Klik tombol "Simpan bobot kriteria". | 16. Menyimpan bobot.<br>17. Menampilkan status bobot terbaru. |

#### Alternative Course

1a. Jika penilaian Seleksi Supplier belum tersedia, sistem menampilkan tombol "Siapkan Seleksi Supplier". Manajer menyiapkan penilaian, lalu sistem menampilkan halaman kriteria.
8. Jika input tambah kriteria tidak valid, sistem menampilkan pesan kesalahan dan kembali ke form pada langkah 4.
3a. Manajer klik tombol "Edit" pada kriteria.
4a. Sistem menampilkan form edit kriteria dengan data yang sudah terisi.
5a. Manajer mengubah data kriteria.
6a. Manajer klik tombol "Simpan Perubahan".
7a. Sistem memvalidasi input.
8a. Sistem menyimpan data kriteria.
9a. Sistem menampilkan pesan sukses dan memperbarui daftar kriteria.
8a.1. Jika input tidak valid atau perubahan tipe input/pilihan tidak diperbolehkan karena sudah digunakan oleh nilai alternatif, sistem menampilkan pesan kesalahan dan kembali ke form pada langkah 4a.
3b. Manajer klik tombol "Hapus" pada kriteria.
4b. Sistem menampilkan dialog "Yakin Hapus?".
5b. Manajer memilih konfirmasi "OK".
6b. Sistem menghapus data kriteria, nilai alternatif terkait, dan perbandingan yang terkait.
7b. Sistem menampilkan pesan sukses dan memperbarui daftar kriteria.
5b.1. Jika Manajer memilih "Batal", sistem menutup dialog dan kembali ke langkah 2 tanpa mengubah data.
10a. Jika penyimpanan nilai perbandingan gagal, sistem menampilkan pesan kesalahan; nilai tersebut tidak dianggap tersimpan dan Manajer dapat mencoba kembali.
12a. Jika jumlah kriteria kurang dari dua, sistem menonaktifkan tombol "Hitung bobot kriteria".
13a. Jika perhitungan preview bobot gagal, sistem menampilkan pesan kesalahan dan tidak menampilkan preview.
16a. Jika penyimpanan bobot gagal, sistem menampilkan pesan kesalahan dan bobot tidak ditandai terbaru.
17a. Jika perbandingan berubah setelah bobot tersimpan, sistem menandai status bobot belum terbaru; Manajer perlu menghitung dan menyimpan bobot kembali.

| Elemen | Narasi |
| --- | --- |
| Conclusion | Kriteria Seleksi Supplier, perbandingan tingkat kepentingan, dan bobot Fuzzy AHP berhasil dikelola. |
| Post Condition | Bobot Fuzzy AHP tersimpan dan dapat digunakan pada UC-05. |

### Narasi Use Case UC-04 — Kelola Data Alternatif

| Elemen | Narasi |
| --- | --- |
| Use Case Name | Kelola Data Alternatif |
| Use Case ID | UC-04 |
| Actor | Staf Pengadaan |
| Description | Use case ini menggambarkan aktivitas Staf Pengadaan dalam melihat daftar supplier dan mengelola data supplier beserta nilai evaluasinya pada kriteria Seleksi Supplier. |
| Pre Condition | Staf Pengadaan sudah login melalui UC-02. Penilaian Seleksi Supplier dan kriteria sudah disiapkan oleh Manajer Pengadaan. |
| Trigger | Staf Pengadaan membuka menu "Kelola Data Alternatif" untuk melihat atau mengelola supplier. |

#### Typical Course of Event

| Actor Action | System Response |
| --- | --- |
| 1. Klik menu "Kelola Data Alternatif". | 2. Menampilkan daftar supplier, deskripsi, nilai setiap kriteria, serta aksi yang tersedia. |
| 3. Klik tombol "Tambah". | 4. Menampilkan form tambah alternatif baru beserta kolom evaluasi untuk setiap kriteria aktif. |
| 5. Mengisi nama supplier, deskripsi (opsional), dan nilai setiap kriteria. Nilai dapat berupa angka positif atau pilihan jawaban sesuai tipe kriteria. |  |
| 6. Klik tombol "Simpan Alternatif". | 7. Memvalidasi nama supplier dan memastikan nilai evaluasi valid serta tersedia untuk setiap kriteria.<br>8. Menyimpan data supplier, membuat ID alternatif berurutan, dan menyimpan evaluasinya.<br>9. Memperbarui daftar dan menampilkan pesan sukses. |

#### Alternative Course

1a. Jika penilaian Seleksi Supplier belum tersedia, sistem menampilkan informasi bahwa Staf perlu menghubungi Manajer Pengadaan untuk menyiapkannya.
1b. Jika belum ada kriteria, sistem menampilkan informasi bahwa Manajer Pengadaan perlu menambahkan kriteria; form supplier tidak dapat disimpan.
2a. Jika input tidak valid atau nilai suatu kriteria belum diisi, sistem menampilkan pesan kesalahan, tidak menyimpan data, dan membiarkan form terbuka agar Staf dapat memperbaikinya.
3a. Staf klik tombol "Edit" pada alternatif.
4a. Sistem menampilkan form edit alternatif dengan nama supplier, deskripsi, dan evaluasi yang telah tersimpan.
5a. Staf mengubah data yang diperlukan dan klik tombol "Simpan Perubahan".
6a. Sistem memvalidasi nama dan seluruh evaluasi.
7a. Jika data valid, sistem memperbarui supplier dan evaluasinya, memperbarui daftar, lalu menampilkan pesan sukses.
7a.1. Jika input tidak valid, sistem menampilkan pesan kesalahan; data tidak disimpan dan form tetap terbuka agar dapat diperbaiki.
3b. Staf klik tombol "Hapus" pada alternatif.
4b. Sistem menampilkan dialog "Yakin Hapus?" dengan tombol "Batal" dan "OK".
5b. Staf memilih "OK".
6b. Sistem menghapus supplier beserta evaluasi terkait, memperbarui daftar, dan menampilkan pesan sukses.
5b.1. Jika Staf memilih "Batal", sistem menutup dialog tanpa menghapus data.

| Elemen | Narasi |
| --- | --- |
| Conclusion | Data supplier dan evaluasinya berhasil ditambahkan, diubah, atau dihapus pada Seleksi Supplier. |
| Post Condition | Data supplier dan nilai evaluasi terbaru tersimpan dan tersedia untuk proses perhitungan UC-05. Jika proses dibatalkan atau validasi gagal, data tidak berubah. |

### Narasi Use Case UC-05 — Perhitungan SPK

| Elemen | Narasi |
| --- | --- |
| Use Case Name | Perhitungan SPK |
| Use Case ID | UC-05 |
| Actor | Manajer Pengadaan |
| Description | Manajer Pengadaan menghitung peringkat supplier pada Seleksi Supplier menggunakan bobot Fuzzy AHP yang tersimpan dan metode TOPSIS. Sistem menyimpan rekaman hasil perhitungan untuk dilihat pada Laporan Hasil SPK. |
| Pre Condition | Manajer Pengadaan sudah login melalui UC-02. Penilaian Seleksi Supplier tersedia, memiliki sedikitnya dua kriteria dan dua supplier, bobot Fuzzy AHP terbaru telah tersimpan, serta seluruh supplier memiliki nilai evaluasi yang valid untuk setiap kriteria. |
| Trigger | Manajer Pengadaan membuka menu "Perhitungan SPK" untuk menghitung peringkat supplier. |

#### Typical Course of Event

| Actor Action | System Response |
| --- | --- |
| 1. Klik menu "Perhitungan SPK". | 2. Menampilkan halaman Perhitungan SPK, status bobot, prasyarat perhitungan, dan tombol "Hitung peringkat". |
| 3. Klik tombol "Hitung peringkat". | 4. Memeriksa bobot Fuzzy AHP terbaru, jumlah kriteria dan supplier, serta kelengkapan nilai evaluasi.<br>5. Menghitung peringkat supplier menggunakan TOPSIS.<br>6. Menyimpan rekaman hasil perhitungan beserta data yang diperlukan untuk laporan.<br>7. Menampilkan pesan berhasil dan membuka detail hasil pada halaman Laporan Hasil SPK. |

#### Alternative Course

1a. Jika penilaian Seleksi Supplier belum tersedia, sistem menampilkan informasi "Penilaian belum tersedia" dan tombol "Buka Kelola Data Kriteria". Manajer memilih tombol tersebut untuk menyiapkan penilaian.
2a. Jika bobot belum tersedia atau sudah tidak sesuai dengan kriteria terkini, sistem menonaktifkan tombol "Hitung peringkat" dan menampilkan pesan agar Manajer menghitung serta menyimpan bobot terbaru melalui UC-03 Kelola Data Kriteria.
4a. Jika jumlah kriteria kurang dari dua, jumlah supplier kurang dari dua, bobot tidak valid, atau nilai evaluasi supplier tidak lengkap/tidak valid, sistem menampilkan pesan kesalahan dan tidak menyimpan rekaman perhitungan.
5a. Jika proses perhitungan atau penyimpanan rekaman gagal, sistem menampilkan pesan kesalahan dan tidak membuka detail hasil sebagai perhitungan berhasil.

| Elemen | Narasi |
| --- | --- |
| Conclusion | Peringkat supplier berhasil dihitung menggunakan TOPSIS dan rekaman hasil perhitungan tersimpan. |
| Post Condition | Rekaman hasil perhitungan tersedia pada UC-06 Laporan Hasil SPK sebagai riwayat dan detail perhitungan. |

### Narasi Use Case UC-06 — Laporan Hasil SPK

| Elemen | Narasi |
| --- | --- |
| Use Case Name | Laporan Hasil SPK |
| Use Case ID | UC-06 |
| Actor | Manajer Pengadaan |
| Description | Manajer Pengadaan melihat riwayat perhitungan Seleksi Supplier, membuka detail hasil yang tersimpan, mengunduh laporan sebagai PDF atau CSV, dan menghapus rekaman perhitungan yang dipilih. |
| Pre Condition | Manajer Pengadaan sudah login melalui UC-02. Penilaian Seleksi Supplier tersedia. Riwayat dan detail hasil ditampilkan jika sudah ada rekaman perhitungan. |
| Trigger | Manajer Pengadaan klik menu "Laporan Hasil SPK". |

#### Typical Course of Event

| Actor Action | System Response |
| --- | --- |
| 1. Klik menu "Laporan Hasil SPK". | 2. Menampilkan riwayat perhitungan Seleksi Supplier, meliputi waktu perhitungan, jumlah alternatif, jumlah kriteria, dan rekomendasi teratas. |
| 3. Klik tombol "Lihat hasil perhitungan" pada rekaman yang dipilih. | 4. Memuat dan menampilkan detail hasil berupa bobot Fuzzy AHP, nilai alternatif untuk setiap kriteria, dan peringkat TOPSIS. |
| 5. Klik tombol "Unduh PDF". | 6. Membuka dialog cetak browser agar laporan dapat dicetak atau disimpan sebagai PDF. |
| 7. Klik tombol "Ekspor Excel (CSV)". | 8. Mengunduh laporan dalam format CSV yang dapat dibuka di Excel. |

#### Alternative Course

1a. Jika penilaian belum tersedia, sistem menampilkan informasi "Belum ada penilaian" dan bahwa laporan akan tersedia setelah penilaian dibuat dan perhitungan dijalankan.
2a. Jika belum ada riwayat perhitungan, sistem menampilkan informasi "Belum ada riwayat perhitungan" dan tombol "Buka Perhitungan SPK".
4a. Jika rekaman yang dipilih tidak ditemukan atau gagal dimuat, sistem menampilkan pesan kesalahan dan tombol untuk kembali ke riwayat.
4b. Jika detail nilai kriteria tidak tersimpan pada rekaman lama, sistem menampilkan peringkat yang tersedia dan informasi bahwa rincian nilai tiap kriteria tidak tersedia untuk perhitungan lama.
1b. Jika Manajer ingin menghapus rekaman, Manajer klik tombol "Hapus" pada rekaman yang dipilih.
2b. Sistem menampilkan dialog konfirmasi penghapusan.
3b. Jika Manajer memilih "Ya, hapus", sistem menghapus rekaman yang dipilih saja, memuat ulang riwayat, dan menampilkan pesan sukses.
3b.1. Jika Manajer memilih "Batal", sistem menutup dialog dan rekaman tidak dihapus.

| Elemen | Narasi |
| --- | --- |
| Conclusion | Manajer berhasil meninjau, mencetak atau mengekspor laporan hasil SPK, atau menghapus rekaman perhitungan yang dipilih. |
| Post Condition | Riwayat perhitungan dan snapshot tetap tersimpan, kecuali rekaman yang secara eksplisit dihapus. Rekaman perhitungan lainnya tidak berubah. |

## Halaman dan hak akses

| Halaman | Hak akses | Fungsi |
| --- | --- | --- |
| Login | Semua aktor | Autentikasi dan pemuatan workspace berdasarkan peran. |
| Kelola Data User | Admin | CRUD akun pengguna. |
| Kelola Data Alternatif | Staf Pengadaan | Menambah/mengubah/menghapus supplier ber-ID `A01`, `A02`, ... dalam urutan numerik dan mengisi evaluasi untuk kriteria Seleksi Supplier. ID terkecil yang kosong digunakan kembali. |
| Kelola Data Kriteria | Manajer Pengadaan | Langsung membuka Seleksi Supplier; mengelola kriteria, opsi jawaban, perbandingan, dan bobot. |
| Perhitungan SPK | Manajer Pengadaan | Memvalidasi kesiapan Seleksi Supplier, lalu memeringkat supplier dengan TOPSIS. |
| Laporan Hasil SPK | Manajer Pengadaan | Menelusuri riwayat bertanggal dan berwaktu WIB (`Asia/Jakarta`) dengan jumlah alternatif dan kriteria, membuka snapshot hasil, mencetak PDF, mengekspor CSV yang kompatibel dengan Excel, atau menghapus satu rekaman. |

Hak akses mengikuti tiga role tetap: **Admin** mengelola user; **Staf Pengadaan** mengelola data alternatif; **Manajer Pengadaan** mengelola kriteria, menjalankan perhitungan, dan melihat laporan. Login tersedia untuk semua role. ID yang ditampilkan berformat berurutan (`U01`, `U02`, dan seterusnya); migrasi memperbarui ID tampil tanpa mengubah `_id` internal maupun referensi riwayat. Role menentukan hak akses sekaligus ditampilkan bersama nama lengkap di navbar.

Seluruh halaman penilaian memakai satu model **Seleksi Supplier**. Pada **Kelola Data Kriteria**, Manajer langsung mengatur kriteria; pada **Kelola Data Alternatif**, Staf menambah supplier dan mengisi nilainya. ID alternatif dimulai dari `A01`. Halaman **Perhitungan SPK** memakai bobot serta data dari model yang sama tanpa pemilihan ulang.

```mermaid
flowchart TD
    Login["Login"] --> Role{"Peran"}
    Role -->|Admin| Users["Kelola Data User"]
    Role -->|Staf Pengadaan| Alternatives["Kelola Data Alternatif<br/>Seleksi Supplier"]
    Role -->|Manajer Pengadaan| Criteria["Kelola Data Kriteria<br/>Seleksi Supplier"]
    Criteria --> Weights["Bandingkan kriteria<br/>Hitung dan simpan bobot Fuzzy AHP"]
    Weights --> Calculation["Perhitungan SPK"]
    Alternatives --> Calculation
    Calculation --> Valid{"Minimal dua alternatif,<br/>dua kriteria, evaluasi lengkap?"}
    Valid -->|Tidak| Error["Tampilkan validasi"]
    Valid -->|Ya| TOPSIS["Hitung peringkat TOPSIS"]
    TOPSIS --> Report["Laporan Hasil SPK"]
    Report --> CSV["Unduh laporan CSV"]
```

## Komponen dan alur data

Use case Login memakai `client/src/loginView.jsx`, `server/src/authController.js`, `server/src/usersModel.js`, dan collection `users`. Use case Kelola Data User memakai `client/src/usersView.jsx`, `server/src/usersController.js`, model dan collection yang sama. Dengan demikian login dan kelola user masing-masing memiliki satu aktor, satu View, satu Controller, satu Model, dan satu tabel, serta berbagi penyimpanan user.

Model `DecisionModel` dan `CriterionWeight` berada di `server/src/supportingModels.js`. Use case Perhitungan SPK memakai `client/src/perhitunganView.jsx`, `server/src/perhitunganController.js`, `server/src/perhitunganModel.js`, dan collection `perhitungan`. Controller perhitungan juga menyediakan fingerprint input yang digunakan saat menyimpan bobot Fuzzy AHP.

Use case Laporan Hasil SPK memakai `client/src/laporanView.jsx`, `server/src/laporanController.js`, `server/src/laporanModel.js`, dan collection `laporan`. Dokumen laporan merupakan snapshot hasil perhitungan yang disimpan terpisah; data lama dari collection `perhitungan` disalin ke `laporan` secara idempoten tanpa menghapus sumbernya. Perhitungan baru menyimpan rekaman ke kedua collection, sedangkan penghapusan laporan menghapus rekaman yang cocok dari keduanya.

Use case Kelola Data Kriteria memakai `client/src/kriteriaView.jsx`, `server/src/kriteriaController.js`, `server/src/kriteriaModel.js`, dan collection `kriteria`. Bobot Fuzzy AHP disimpan terpisah untuk proses perhitungan. `id_kriteria` menjadi ID resmi dan unik pada model, API, dan UI; nilainya sama dengan `_id` internal yang diwajibkan MongoDB. Respons kriteria hanya menampilkan `id_kriteria`, bukan `_id` atau `id`. Saat server dijalankan, dokumen lama diisi/dirapikan dengan `id_kriteria` berdasarkan `_id` tanpa mengubah relasi yang sudah tersimpan.

Use case Kelola Data Alternatif memakai `client/src/alternatifView.jsx`, `server/src/alternatifController.js`, `server/src/alternatifModel.js`, dan satu collection MongoDB `alternatif`. Nilai evaluasi kriteria disimpan sebagai array di dalam dokumen alternatif. Saat startup, data lama dari `suppliers` dan `supplier_evaluations` disalin serta diverifikasi sebelum collection lama dihapus.

Data contoh development memulai penilaian dengan empat kriteria: **Kualitas** (benefit), **Biaya** (cost), **Ketepatan waktu** (benefit), dan **Keandalan** (benefit). Daftar ini bukan pilihan baku yang dikunci; Manajer Pengadaan dapat menambah, mengubah, atau menghapus kriteria sesuai kebutuhan penilaian supplier.

```mermaid
classDiagram
    class User {
      String id_users
      String username
      String nama_lengkap
      String role
    }
    class DecisionModel {
      ObjectId id
      String name
      String objectName
      String createdBy
    }
    class Alternative {
      String id
      String name
      String description
      ObjectId decisionModel
      Evaluation[] evaluations
    }
    class Criterion {
      ObjectId id
      ObjectId decisionModel
      String name
      String type
      String inputType
      CriterionOption[] options
      PairwiseJudgment[] pairwise
    }
    class CriterionWeight {
      String id
      ObjectId decisionModel
      String criteriaFingerprint
      Weight[] weights
    }
    class Perhitungan {
      ObjectId decisionModel
      String calculatedBy
      String inputFingerprint
      Weight[] weights
      CriterionSnapshot[] reportCriteria
      AlternativeSnapshot[] reportAlternatives
      Ranking[] rankings
    }
    DecisionModel "1" --> "0..*" Criterion
    DecisionModel "1" --> "0..*" Alternative
    DecisionModel "1" --> "0..1" CriterionWeight
    DecisionModel "1" --> "0..*" Perhitungan
    User "1" --> "0..*" Perhitungan
    Alternative ..> Criterion : evaluations refer to criteria
    Perhitungan ..> Alternative : menghasilkan ranking
```

Alur evaluasi:

1. Model **Seleksi Supplier** disiapkan sebagai satu-satunya penilaian pada alur utama aplikasi.
2. Manajer membuat kriteria benefit/cost. Kriteria numeric menerima angka positif; kriteria enum menyediakan opsi dengan skor numerik positif.
3. Manajer mengisi perbandingan berpasangan skala 1–9 melalui radio button. Matriks TFN menampilkan TFN pilihan dan TFN reciprocal secara langsung. Bobot dihitung dan disimpan untuk Seleksi Supplier.
4. Staf menambah supplier dan mengisi tepat satu evaluasi untuk setiap kriteria aktif. Skor opsi enum menjadi nilai evaluasi numerik.
5. TOPSIS memeriksa setidaknya dua kriteria dan supplier serta nilai evaluasi lengkap, memakai bobot Fuzzy AHP yang fingerprint-nya masih sesuai.
6. Setelah TOPSIS selesai, sistem membuka **Laporan Hasil SPK**. Setiap hasil tersimpan sebagai riwayat bertanggal, dengan salinan bobot, ranking, dan nilai setiap supplier untuk tiap kriteria. Manajer dapat memilih perhitungan lama, mencetak/menyimpan tampilan sebagai PDF, atau mengekspor CSV untuk dibuka di Excel. Tombol hitung bertuliskan **Hitung peringkat**.

## API inti

| Endpoint | Akses | Kegunaan |
| --- | --- | --- |
| `GET /api/users` | Admin | Melihat daftar user dengan pencarian dan pagination. |
| `POST /api/users` | Admin | Membuat user dengan `id_users` otomatis sebagai satu-satunya ID. |
| `PATCH /api/users/:id_users` | Admin | Memperbarui data user berdasarkan `id_users`. |
| `DELETE /api/users/:id_users` | Admin | Menghapus user berdasarkan `id_users`. |
| `/api/decision-models` | Staf baca; Manajer kelola | Endpoint model generik; antarmuka utama menggunakan model Seleksi Supplier yang dipilih otomatis. |
| `GET /api/alternatives?modelId=...` | Staf Pengadaan | Daftar supplier Seleksi Supplier dengan pagination. |
| `POST /api/alternatives` | Staf Pengadaan | Membuat supplier dan evaluasi untuk Seleksi Supplier. |
| `PUT /api/alternatives/:id` | Staf Pengadaan | Mengubah supplier dan evaluasi untuk Seleksi Supplier. |
| `DELETE /api/alternatives/:id?modelId=...` | Staf Pengadaan | Menghapus supplier dan evaluasi terkait dari Seleksi Supplier. |
| `/api/criteria` dan `/api/criteria/weights` | Staf baca; Manajer kelola | Kriteria, perbandingan, preview, dan bobot Seleksi Supplier. |
| `POST /api/calculations` | Manajer | Menghitung ranking TOPSIS pada Seleksi Supplier. |
| `GET /api/calculations?modelId=...` | Manajer | Mendaftar riwayat perhitungan Seleksi Supplier, termasuk jumlah kriteria dan supplier pada tiap rekaman. |
| `GET /api/calculations/history/:id?modelId=...` | Manajer | Mengambil rincian snapshot satu perhitungan, termasuk matriks nilai alternatif/kriteria. |
| `DELETE /api/calculations/history/:id?modelId=...` | Manajer | Menghapus satu rekaman perhitungan tanpa mengubah kriteria atau alternatif. |
| `GET /api/calculations/latest?modelId=...` | Manajer | Mengambil hasil terbaru yang input-nya belum berubah untuk penilaian aktif. |

Semua endpoint menerapkan autentikasi token dan pemeriksaan role di server. UI hanya menampilkan menu yang sesuai peran; pembatasan server tetap menjadi kontrol akses sebenarnya.

ID user yang digunakan aplikasi adalah `id_users` (contoh `U01`) dan menjadi satu-satunya ID user. MongoDB menyimpan nilainya pada field wajib `_id`; aplikasi memetakan field tersebut ke `id_users`, sehingga tidak ada field ID user kedua di collection `users`.

## Penyimpanan MongoDB dan kompatibilitas

Data Seleksi Supplier disimpan pada collection `decisionmodels`. Setiap dokumen kriteria, alternatif, bobot, dan perhitungan merujuk ke ID model utama, sehingga query dan perhitungan seluruh halaman tetap memakai data yang sama. Bobot memakai ID model sebagai `_id`.
API menggunakan endpoint `/api/alternatives`. Migrasi mempertahankan ID supplier internal, ID tampilan, nama, profil, penilaian, dan evaluasi yang tersimpan. Collection lama `suppliers` dan `supplier_evaluations` baru dihapus setelah dokumen alternatif berhasil disalin dan jumlahnya diverifikasi.

| Data | Collection fisik saat ini | Isi utama |
| --- | --- | --- |
| User | `users` | `id_users` sebagai satu-satunya ID/PK, username, nama lengkap, email, nomor handphone, role dan hash kata sandi. |
| Alternatif | `alternatif` | ID internal stabil, ID tampilan berurutan per penilaian (`A01`, `A02`, ...), profil supplier, serta evaluasi kriteria tertanam. |
| Penilaian | `decisionmodels` | Nama penilaian, nama objek, pembuat. |
| Kriteria | `kriteria` | ID penilaian, arah benefit/cost, input angka/enum, opsi, perbandingan. |
| Bobot | `criterionweights` | Satu set bobot tersimpan per penilaian. |
| Hasil perhitungan | `perhitungan` | ID penilaian, waktu, snapshot bobot/kriteria/nilai alternatif, ranking, dan fingerprint input. Data perhitungan lama disalin dari `calculations` tanpa menghapus koleksi sumber. |
| Laporan hasil SPK | `laporan` | Snapshot bobot/kriteria/nilai alternatif, ranking, ID penilaian, dan waktu. Riwayat lama dimigrasikan dari `perhitungan` secara idempoten; sumber tidak dihapus. |

Halaman dan endpoint penetapan alternatif tidak disediakan karena bukan bagian dari use case diagram. Data collection `determinations` dari versi lama, bila ada, tidak dihapus oleh perubahan ini; riwayat tersebut tidak lagi ditampilkan pada aplikasi baru.

## Algoritme

- TFN skala: 1 `(1,1,1)`, 2 `(1,2,3)`, 3 `(2,3,4)`, 4 `(3,4,5)`, 5 `(4,5,6)`, 6 `(5,6,7)`, 7 `(6,7,8)`, 8 `(7,8,9)`, 9 `(8,9,10)`. TFN inverse `(1/U, 1/M, 1/L)`.
- Fuzzy AHP Chang's Extent: synthetic extent `Sᵢ = (rowL/grandU, rowM/grandM, rowU/grandL)`, degree of possibility, minimum `d'`, lalu normalisasi `Wᵢ = d'ᵢ / Σd'`.
- TOPSIS: normalisasi vektor, bobot tersimpan, solusi ideal berdasarkan benefit/cost, jarak Euclidean, dan skor preferensi `D⁻ / (D⁺ + D⁻)`.

## Validasi

```sh
npm --prefix server test
npm run build
```
