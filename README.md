# Peta Sebaran Peserta Bimtek

Dashboard peta interaktif keikutsertaan kabupaten/kota (514 daerah) dalam Bimtek, untuk perencanaan tahun berikutnya.
Halaman statis (tanpa server): `index.html` membaca berkas CSV di folder `data/`.

## Memperbarui data secara berkala

1. Perbarui rekap Excel seperti biasa (sheet `sebaran` dan `daerah`).
2. Jalankan: `pip install openpyxl` lalu `python tools/pivot_ke_csv.py rekap.xlsx`.
   Skrip menimpa `data/peserta_per_daerah.csv` dan `data/peserta_non_kabkota.csv`, dan memberi tahu bila ada nama daerah yang tidak dikenal.
3. Bila ada instansi air minum baru, edit `data/instansi_air_minum.csv` (kolom `provinsi, nama_daerah, nama_instansi`).
4. Commit dan push. GitHub Pages memperbarui halaman dalam beberapa menit.

Tanpa Python: CSV juga bisa diedit langsung. Kolomnya `provinsi, nama_daerah, tahun, jumlah_peserta`, dan nama daerah harus sama persis dengan `data/instansi_air_minum.csv`.

## Pengaturan

`config.js`: `tahunAwal` (data sebelum tahun ini diabaikan), `defaultTahunTerakhir` (pilihan awal), `kelasPeserta` (kelas warna mode jumlah peserta).

## Catatan data

- "Seberapa sering ikut" = persentase tahun ikut dari tahun yang dipilih. Satu tahun dihitung satu kali walau ada beberapa angkatan.
- Peserta tanpa daerah asal di rekap tidak dapat dipetakan.
- Berkas ini publik di GitHub Pages: hanya angka agregat per daerah. Jangan menaruh nama peserta, NIP, atau email.
- Batas wilayah: Alf-Anas/batas-administrasi-indonesia (pembaruan Juni 2023), disederhanakan. Pustaka: Leaflet, topojson-client, PapaParse (folder `vendor/`).
