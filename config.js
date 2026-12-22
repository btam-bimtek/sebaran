// Pengaturan dashboard. Ubah nilai di sini tanpa menyentuh app.js.
window.PETA_CONFIG = {
  // Data sebelum tahun ini diabaikan seluruhnya (banyak peserta tanpa daerah asal).
  tahunAwal: 2012,
  // Tahun sebelum ini diberi peringatan "data kurang lengkap" (tidak berlaku selama sama dengan tahunAwal).
  tahunDataLengkap: 2012,
  // Pilihan tahun saat halaman pertama kali dibuka: jumlah tahun terakhir.
  defaultTahunTerakhir: 5,
  // Batas kelas warna untuk mode "Jumlah peserta" (nilai bawah tiap kelas, selain 0).
  kelasPeserta: [1, 5, 10, 20, 40],
  files: {
    peserta: 'data/peserta_per_daerah.csv',
    nonKabKota: 'data/peserta_non_kabkota.csv',
    instansi: 'data/instansi_air_minum.csv',
    status: 'data/status_pdam.csv',
    batas: 'data/kabkota.topo.json'
  }
};
