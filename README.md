# Peta Sebaran Peserta Bimtek

Dashboard peta interaktif keikutsertaan kabupaten/kota (514 daerah) dalam Bimtek, untuk perencanaan tahun berikutnya.
Halaman statis (tanpa server): `index.html` membaca berkas CSV di folder `data/`.

## Memperbarui data secara berkala

1. Perbarui rekap Excel seperti biasa (sheet `sebaran` dan `daerah`).
2. Jalankan: `pip install openpyxl` lalu `python tools/pivot_ke_csv.py rekap.xlsx`.
   Skrip menimpa `data/peserta_per_daerah.csv` dan `data/peserta_non_kabkota.csv`, dan memberi tahu bila ada nama daerah yang tidak dikenal.
3. Bila ada instansi air minum baru, edit `data/instansi_air_minum.csv` (kolom `provinsi, nama_daerah, nama_instansi`).
4. Bila ada data kinerja BUMD tahun baru: `python tools/status_ke_csv.py kinerja_bumd_nasional.md`.
   Skrip menimpa `data/status_pdam.csv` dan memberi tahu bila ada BUMD yang tidak cocok dengan daftar daerah.
5. Commit dan push. GitHub Pages memperbarui halaman dalam beberapa menit.

Tanpa Python: CSV juga bisa diedit langsung. Kolomnya `provinsi, nama_daerah, tahun, jumlah_peserta`, dan nama daerah harus sama persis dengan `data/instansi_air_minum.csv`.

## Pengaturan

`config.js`: `tahunAwal` (data sebelum tahun ini diabaikan), `defaultTahunTerakhir` (pilihan awal), `kelasPeserta` (kelas warna mode jumlah peserta).

## Lapisan status kesehatan PDAM

Pilih "Status kesehatan PDAM" pada "Warnai peta menurut" untuk mewarnai peta menurut status.

Filter provinsi, keikutsertaan, status PDAM, skor kinerja PDAM, dan rata-rata peserta per tahun bisa dikombinasikan, apa pun pilihan warnanya. Bawaannya "Semua".
Contoh: "Belum pernah ikut" + "Sakit" menampilkan daerah dengan PDAM sakit yang tidak ikut pada tahun terpilih.
Peta (daerah di luar filter diredupkan), ringkasan angka, daftar, dan unduhan CSV mengikuti filter yang sama.
Klik judul kolom "Status PDAM" untuk mengurutkan dari nilai kinerja terendah.

- Sumber: Buku Kinerja BUMD Air Minum 2024 (Kementerian PU), evaluasi BPKP tahun buku 2023, 394 BUMD. Karena satu BUMD bisa melayani beberapa daerah, hasilnya 403 daerah berstatus.
- `data/status_pdam.csv`: `provinsi, nama_daerah, nama_bumd, tahun_buku, kategori, nilai`. Data keuangan di sumber sengaja tidak disalin.
- BUMD lintas daerah dan ejaan yang berbeda dipetakan lewat `KHUSUS` di `tools/status_ke_csv.py`. BUMD milik provinsi dipetakan ke daerah yang dilayani: PERUMDA Tirtanadi ke Kota Medan, PERUMDA Tirta Kepri ke Kota Tanjung Pinang dan Kab. Bintan.
- Daerah "tidak dinilai" berarti statusnya tidak diketahui, bukan sehat.

## Catatan data

- "Seberapa sering ikut" = persentase tahun ikut dari tahun yang dipilih. Satu tahun dihitung satu kali walau ada beberapa angkatan.
- "Rata-rata peserta per tahun" = total peserta dibagi jumlah tahun **terpilih** (bukan tahun ikut), dibulatkan satu desimal. Tahun tanpa peserta dihitung nol.
- Filter skor kinerja memakai kolom `nilai` di `data/status_pdam.csv`; batas penggeser mengikuti data. Daerah tanpa skor tampil pada rentang penuh dan dikeluarkan dari hasil begitu rentang dipersempit.
- Peserta tanpa daerah asal di rekap tidak dapat dipetakan.
- Berkas ini publik di GitHub Pages: hanya angka agregat per daerah. Jangan menaruh nama peserta, NIP, atau email.
- Batas wilayah: Alf-Anas/batas-administrasi-indonesia (pembaruan Juni 2023), disederhanakan. Pustaka: Leaflet, topojson-client, PapaParse (folder `vendor/`).
