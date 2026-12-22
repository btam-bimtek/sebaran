#!/usr/bin/env python3
"""Ubah data kinerja BUMD air minum (Markdown) menjadi data/status_pdam.csv untuk dashboard.

Pemakaian:
    python tools/status_ke_csv.py kinerja_bumd_nasional.md

Yang diambil hanya nama BUMD, kategori, dan nilai kinerja tahun terakhir. Data keuangan
di berkas sumber sengaja tidak disalin karena situs ini publik.
"""
import csv, os, re, sys

DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data')
KATEGORI = {'SEHAT', 'KURANG SEHAT', 'SAKIT'}

# BUMD yang namanya tidak langsung menunjuk satu kabupaten/kota, atau yang ejaannya berbeda.
# Kunci: potongan nama BUMD di sumber. Nilai: nama_daerah di data/daftar_daerah.csv.
KHUSUS = {
    # Milik pemerintah provinsi; dipetakan ke daerah yang dilayani.
    'Tirtanadi Provinsi Sumatera Utara': ['Kota Medan'],
    'Tirta Kepri Provinsi Kepulauan Riau': ['Kota Tanjung Pinang', 'Kab. Bintan'],
    'PAM JAYA': ['Kota Jakarta Pusat', 'Kota Jakarta Utara', 'Kota Jakarta Barat',
                 'Kota Jakarta Selatan', 'Kota Jakarta Timur', 'Kab. Kepulauan Seribu'],
    'Tirta Asasta Kota Depok': ['Kota Depok'],
    # Sumber menulis "Kota Banjar", yang dimaksud Kota Banjarbaru (Kalimantan Selatan).
    'Intan Banjar': ['Kab. Banjar', 'Kota Banjarbaru'],
    'Giri Menang': ['Kab. Lombok Barat', 'Kota Mataram'],
    'Robongholo Nanwani': ['Kab. Jayapura', 'Kota Jayapura'],
    'Kabupaten Pohuwato': ['Kab. Pahuwato'],
    # Kab. Maluku Tenggara Barat berganti nama menjadi Kepulauan Tanimbar (2019).
    'Kabupaten Kepulauan Tanimbar': ['Kab. Maluku Tenggara Barat'],
}


def kunci(s):
    return re.sub(r'[^a-z]', '', s.lower())


def baca_sumber(path):
    """Hasilkan (nama BUMD, tahun buku, kategori, nilai) untuk tiap BUMD."""
    nama, tahun, nilai = None, None, None
    with open(path, encoding='utf-8') as f:
        for baris in f:
            sel = [x.strip(' *') for x in baris.strip().strip('|').split('|')]
            if m := re.match(r'#### \d+\. (.+)', baris):
                nama = m[1].strip()
            elif sel[0] == 'Indikator':
                tahun = sel[-1]
            elif sel[0] == 'TOTAL NILAI KINERJA':
                nilai = sel[-1].replace(',', '.')
            elif sel[0] == 'KATEGORI' and nama:
                yield nama, tahun, sel[-1], nilai
                nama = None


def main(path):
    with open(os.path.join(DATA, 'daftar_daerah.csv'), newline='', encoding='utf-8-sig') as f:
        daerah = list(csv.DictReader(f))
    prov = {d['nama_daerah']: d['provinsi'] for d in daerah}
    indeks = {kunci(d['jenis'] + d['daerah']): d['nama_daerah'] for d in daerah}

    hasil, gagal, n = {}, [], 0
    for nama, tahun, kategori, nilai in baca_sumber(path):
        n += 1
        tujuan = next((v for k, v in KHUSUS.items() if k in nama), None)
        if not tujuan:
            m = re.search(r'(Kabupaten|Kota) .+$', nama)
            cocok = indeks.get(kunci(m[0])) if m else None
            tujuan = [cocok] if cocok else []
        if not tujuan or kategori not in KATEGORI:
            gagal.append(f'{nama} ({kategori})')
            continue
        for d in tujuan:
            if d in hasil:
                sys.exit(f'Dua BUMD untuk {d}: {hasil[d][2]} dan {nama}')
            hasil[d] = [prov[d], d, nama, tahun, kategori, nilai]

    with open(os.path.join(DATA, 'status_pdam.csv'), 'w', newline='', encoding='utf-8') as f:
        w = csv.writer(f)
        w.writerow(['provinsi', 'nama_daerah', 'nama_bumd', 'tahun_buku', 'kategori', 'nilai'])
        w.writerows(sorted(hasil.values()))
    print(f'{n} BUMD dibaca, {n - len(gagal)} cocok, {len(hasil)} daerah berstatus.')
    if gagal:
        print('PERIKSA: tidak cocok dan dilewati (tambahkan ke KHUSUS):', '; '.join(gagal))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    main(sys.argv[1])
