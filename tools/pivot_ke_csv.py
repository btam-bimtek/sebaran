#!/usr/bin/env python3
"""Ubah rekap Excel (pivot "sebaran" + sheet "daerah") menjadi CSV untuk dashboard.

Pemakaian:
    pip install openpyxl
    python tools/pivot_ke_csv.py rekap.xlsx

Keluaran (menimpa berkas di folder data/):
    data/peserta_per_daerah.csv   provinsi, nama_daerah, tahun, jumlah_peserta
    data/peserta_non_kabkota.csv  unit Pusat/Regional/dll yang bukan kabupaten/kota
Berkas data/instansi_air_minum.csv tidak diubah (edit manual bila ada instansi baru).
"""
import csv, sys, os
import openpyxl

# Koreksi ejaan yang diketahui. Tambahkan baris baru di sini bila ada salah ketik di rekap.
KOREKSI = {
    'kab. Barito Kuala': 'Kab. Barito Kuala',
    'Kab. Pagar Alam': 'Kota Pagar Alam',
    'Kab. Pato': 'Kab. Pati',
}

def main(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    rows = list(wb['sebaran'].iter_rows(min_row=4, values_only=True))
    hdr = rows[0]
    prov = {r[2]: r[3] for r in wb['daerah'].iter_rows(min_row=2, values_only=True) if r[0]}
    agg, other, unknown = {}, [], set()
    for r in rows[1:]:
        if not r[0] or r[0] in ('Grand Total', '(blank)'):
            continue
        nama = KOREKSI.get(r[0], r[0])
        for tahun, n in zip(hdr[1:-1], r[1:-1]):
            if not n:
                continue
            if nama in prov:
                agg[(nama, tahun)] = agg.get((nama, tahun), 0) + n
            else:
                other.append((nama, tahun, n))
                if not nama.startswith(('Pusat', 'Regional')):
                    unknown.add(nama)
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
    with open(os.path.join(out, 'peserta_per_daerah.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['provinsi', 'nama_daerah', 'tahun', 'jumlah_peserta'])
        for (nama, tahun), n in sorted(agg.items(), key=lambda x: (prov[x[0][0]], x[0][0], x[0][1])):
            w.writerow([prov[nama], nama, tahun, n])
    with open(os.path.join(out, 'peserta_non_kabkota.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f); w.writerow(['unit', 'tahun', 'jumlah_peserta'])
        w.writerows(other)
    print(f'{len(agg)} baris daerah-tahun, total {sum(agg.values())} peserta.')
    if unknown:
        print('PERIKSA: nama berikut tidak ada di sheet "daerah" dan dilewati:', ', '.join(sorted(unknown)))

if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
