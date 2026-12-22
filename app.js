(function () {
  'use strict';
  const CFG = window.PETA_CONFIG;
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  // Kategori: 0 belum pernah ikut (ada instansi); 1-4 = seberapa sering ikut, yaitu persentase tahun ikut
  // dari tahun yang dipilih (1: 1-25%, 2: 26-50%, 3: 51-75%, 4: 76-100%); 5 = belum pernah dan tidak ada instansi tercatat
  const FREQ_COLORS = [css('--f0'), css('--f1'), css('--f2'), css('--f3'), css('--f4'), css('--f-none')];
  const FREQ_LABELS = ['Belum pernah ikut', 'Jarang (1–25% tahun)', 'Kadang (26–50% tahun)', 'Sering (51–75% tahun)',
    'Hampir selalu (76–100% tahun)', 'Tidak ada instansi air minum tercatat'];
  // Status kesehatan PDAM, dari yang terburuk; 'none' = tidak ada BUMD yang dinilai di daerah itu
  const STATUS = {
    SAKIT: { label: 'Sakit', color: css('--s-sakit') },
    'KURANG SEHAT': { label: 'Kurang sehat', color: css('--s-kurang') },
    SEHAT: { label: 'Sehat', color: css('--s-sehat') },
    none: { label: 'Tidak dinilai', color: css('--s-none') }
  };
  const CAT_ORDER = [0, 5, 1, 2, 3, 4];
  const NO_INST = 5;
  const rateCat = (share) => (share <= 0 ? 0 : share <= 0.25 ? 1 : share <= 0.5 ? 2 : share <= 0.75 ? 3 : 4);
  // Ramp biru sekuensial (langkah 150, 300, 450, 550, 700) untuk jumlah peserta
  const PES_COLORS = ['#b6d5f8', '#6aabf1', '#257de0', '#1b64be', '#0e3d7e'];
  const fmt = new Intl.NumberFormat('id-ID');
  const pct = (x) => `${Math.round(x * 100)}%`;

  const state = { years: new Set(), prov: '', mode: 'freq', cat: 'all', status: '', q: '', sortK: 'nama', sortAsc: true };
  let features = [], byName = new Map(), instansi = new Map(), statusPdam = new Map(), nonKK = [], allYears = [], minYear, maxYear, layer, map, stats = new Map();

  const $ = (s) => document.querySelector(s);

  function parseCsv(url) {
    return new Promise((res, rej) => Papa.parse(url, {
      download: true, header: true, skipEmptyLines: true, dynamicTyping: false,
      complete: (r) => res(r.data), error: rej
    }));
  }
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

  async function init() {
    const [topo, rows, non, inst, stat] = await Promise.all([
      fetch(CFG.files.batas).then((r) => r.json()),
      parseCsv(CFG.files.peserta),
      parseCsv(CFG.files.nonKabKota).catch(() => []),
      parseCsv(CFG.files.instansi).catch(() => null),
      parseCsv(CFG.files.status).catch(() => [])
    ]);
    const obj = topo.objects[Object.keys(topo.objects)[0]];
    const gj = topojson.feature(topo, obj);
    features = gj.features;
    const nameIdx = new Map(features.map((f) => [norm(f.properties.nama), f.properties.nama]));

    const issues = [];
    rows.forEach((r, i) => {
      const nm = nameIdx.get(norm(r.nama_daerah));
      const th = parseInt(r.tahun, 10), n = parseInt(String(r.jumlah_peserta).replace(/\D/g, ''), 10);
      if (!nm) { issues.push(`baris ${i + 2}: daerah "${r.nama_daerah}" tidak dikenal`); return; }
      if (!th || isNaN(n)) { issues.push(`baris ${i + 2}: tahun atau jumlah peserta tidak valid`); return; }
      if (th < (CFG.tahunAwal || 0)) return;
      if (!byName.has(nm)) byName.set(nm, new Map());
      const m = byName.get(nm); m.set(th, (m.get(th) || 0) + n);
      minYear = Math.min(minYear || th, th); maxYear = Math.max(maxYear || th, th);
    });
    if (inst) {
      inst.forEach((r, i) => {
        const nm = nameIdx.get(norm(r.nama_daerah));
        if (!nm) { issues.push(`instansi baris ${i + 2}: daerah "${r.nama_daerah}" tidak dikenal`); return; }
        if (!instansi.has(nm)) instansi.set(nm, []);
        const v = String(r.nama_instansi || '').trim();
        if (v && v !== '-') instansi.get(nm).push(v);
      });
    }
    stat.forEach((r, i) => {
      const nm = nameIdx.get(norm(r.nama_daerah)), kat = String(r.kategori || '').trim().toUpperCase();
      const nilai = parseFloat(String(r.nilai).replace(',', '.'));
      if (!nm) { issues.push(`status baris ${i + 2}: daerah "${r.nama_daerah}" tidak dikenal`); return; }
      if (!['SAKIT', 'KURANG SEHAT', 'SEHAT'].includes(kat) || isNaN(nilai)) { issues.push(`status baris ${i + 2}: kategori atau nilai tidak valid`); return; }
      statusPdam.set(nm, { kat, nilai, bumd: r.nama_bumd, tahun: r.tahun_buku });
    });
    $('#status-year').textContent = [...new Set([...statusPdam.values()].map((s) => s.tahun))].sort().join(', ') || '-';
    nonKK = non.map((r) => ({ unit: r.unit, tahun: parseInt(r.tahun, 10), n: parseInt(r.jumlah_peserta, 10) || 0 }))
      .filter((r) => r.tahun >= (CFG.tahunAwal || 0));
    if (issues.length) {
      const el = $('#data-issues'); el.hidden = false;
      el.innerHTML = `<b>${issues.length} baris data dilewati</b> karena tidak cocok dengan daftar kabupaten/kota. Periksa ejaannya di CSV: ` +
        issues.slice(0, 10).map(escapeHtml).join('; ') + (issues.length > 10 ? '; …' : '');
    }
    for (let y = minYear; y <= maxYear; y++) allYears.push(y);
    $('#data-range').textContent = `${minYear}–${maxYear}`;

    const provs = [...new Set(features.map((f) => f.properties.prov))].sort((a, b) => a.localeCompare(b, 'id'));
    $('#prov').insertAdjacentHTML('beforeend', provs.map((p) => `<option>${escapeHtml(p)}</option>`).join(''));

    buildYears();
    buildMap();
    bind();
    setLast(CFG.defaultTahunTerakhir);
  }

  function escapeHtml(s) { return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function buildYears() {
    $('#years').innerHTML = allYears.slice().reverse().map((y) =>
      `<label class="${y < CFG.tahunDataLengkap ? 'old' : ''}" title="${y < CFG.tahunDataLengkap ? 'Data tahun ini kurang lengkap' : ''}"><input type="checkbox" value="${y}"> ${y}</label>`).join('');
  }

  function setLast(n) {
    state.years = new Set(n === 'all' ? allYears : allYears.filter((y) => y > maxYear - Number(n)));
    syncYears(); update();
    document.querySelectorAll('.quick button').forEach((b) => b.classList.toggle('active', b.dataset.last === String(n)));
  }
  function syncYears() {
    document.querySelectorAll('#years input').forEach((cb) => {
      cb.checked = state.years.has(+cb.value);
      cb.parentElement.classList.toggle('on', cb.checked);
    });
  }

  function bind() {
    document.querySelectorAll('.quick button').forEach((b) => b.addEventListener('click', () => setLast(b.dataset.last)));
    $('#years').addEventListener('change', (e) => {
      const y = +e.target.value; e.target.checked ? state.years.add(y) : state.years.delete(y);
      syncYears();
      document.querySelectorAll('.quick button').forEach((b) => b.classList.remove('active'));
      update();
    });
    $('#prov').addEventListener('change', (e) => { state.prov = e.target.value; update(); zoomProv(); });
    document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', (e) => { state.mode = e.target.value; update(); }));
    $('#cat').addEventListener('change', (e) => setFilter({ cat: e.target.value }));
    $('#status').addEventListener('change', (e) => setFilter({ status: e.target.value }));
    $('#reset').addEventListener('click', () => {
      state.prov = ''; $('#prov').value = '';
      state.q = ''; $('#q').value = '';
      setFilter({ cat: 'all', status: '' }); zoomProv();
    });
    $('#q').addEventListener('input', (e) => { state.q = norm(e.target.value); refresh(); });
    $('#dl').addEventListener('click', downloadCsv);
    document.querySelectorAll('#tbl th').forEach((th) => th.addEventListener('click', () => {
      const k = th.dataset.k;
      state.sortAsc = state.sortK === k ? !state.sortAsc : (k === 'nama' || k === 'prov' || k === 'nilai');
      state.sortK = k; renderTable();
    }));
  }

  function compute() {
    stats = new Map();
    for (const f of features) {
      const nm = f.properties.nama, m = byName.get(nm) || new Map();
      let freq = 0, pes = 0, last = null;
      for (const [y, n] of m) {
        if (n > 0 && state.years.has(y)) { freq++; pes += n; if (!last || y > last) last = y; }
      }
      let lastEver = null; for (const [y, n] of m) if (n > 0 && (!lastEver || y > lastEver)) lastEver = y;
      const inst = instansi.get(nm), sp = statusPdam.get(nm);
      const noInst = instansi.size > 0 && !(inst && inst.length) && !sp;
      const nY = state.years.size, share = nY ? freq / nY : 0;
      const cat = freq === 0 && noInst ? NO_INST : rateCat(share);
      stats.set(nm, { nama: nm, prov: f.properties.prov, freq, share, cat, noInst, inst: inst || [], sp, status: sp ? sp.kat : 'none', nilai: sp ? sp.nilai : null, peserta: pes, last, lastEver });
    }
  }

  function pesClass(n) {
    if (n <= 0) return -1;
    let c = 0; CFG.kelasPeserta.forEach((b, i) => { if (n >= b) c = i; });
    return c;
  }
  function colorFor(s) {
    if (state.mode === 'status') return STATUS[s.status].color;
    if (state.mode === 'freq' || s.cat === NO_INST) return FREQ_COLORS[s.cat];
    const c = pesClass(s.peserta); return c < 0 ? FREQ_COLORS[0] : PES_COLORS[c];
  }

  function buildMap() {
    map = L.map('map', { zoomSnap: 0.25, minZoom: 4, attributionControl: false }).setView([-2.5, 118], 5);
    // Tanpa peta dasar (tile) sengaja: tidak bergantung layanan luar yang butuh API key; laut = warna latar #map.
    layer = L.geoJSON({ type: 'FeatureCollection', features }, {
      style: () => ({ weight: 0.6, color: '#ffffff', fillOpacity: 0.9 }),
      onEachFeature: (f, l) => {
        l.bindTooltip(() => tipHtml(stats.get(f.properties.nama)), { sticky: true, className: 'tip' });
        l.on('click', () => l.bindPopup(popHtml(f.properties.nama), { maxWidth: 320 }).openPopup());
        l.on('mouseover', () => l.setStyle({ weight: 2, color: '#191919' }));
        l.on('mouseout', () => l.setStyle({ weight: 0.6, color: '#ffffff' }));
      }
    }).addTo(map);
    map.fitBounds(layer.getBounds(), { padding: [10, 10] });
  }

  const fmtNilai = (n) => n.toFixed(2).replace('.', ',');
  const statusText = (s) => (s.sp ? `${STATUS[s.status].label} (nilai ${fmtNilai(s.nilai)}, tahun buku ${escapeHtml(s.sp.tahun)})` : 'tidak dinilai');

  function tipHtml(s) {
    return `<b>${escapeHtml(s.nama)}</b><br>${escapeHtml(s.prov)}<br>` +
      (s.freq ? `Ikut ${s.freq} dari ${state.years.size} tahun (${pct(s.share)}) · ${fmt.format(s.peserta)} peserta` : '<b>Belum pernah ikut</b> pada tahun terpilih') +
      `<br>Status PDAM: ${statusText(s)}` +
      (s.noInst ? '<br><i>Tidak ada instansi air minum tercatat</i>' : '');
  }
  function popHtml(nm) {
    const s = stats.get(nm), m = byName.get(nm) || new Map();
    const ys = [...m.keys()].filter((y) => state.years.has(y) && m.get(y) > 0).sort((a, b) => b - a);
    const rows = ys.map((y) => `<tr><td>${y}</td><td class="num">${fmt.format(m.get(y))}</td></tr>`).join('');
    return `<div class="pop"><h3>${escapeHtml(nm)}</h3>${escapeHtml(s.prov)}<br>` +
      (s.freq ? `Ikut di <b>${s.freq} dari ${state.years.size}</b> tahun terpilih (${pct(s.share)}), <b>${fmt.format(s.peserta)}</b> peserta.` : '<b>Belum pernah ikut</b> pada tahun terpilih.') +
      (rows ? `<table><tr><th>Tahun</th><th class="num">Peserta</th></tr>${rows}</table>` : '') +
      `<br>Terakhir ikut (semua tahun): ${s.lastEver || 'tidak tercatat'}` +
      `<br>Status PDAM: <b>${statusText(s)}</b>${s.sp ? `<br>BUMD yang dinilai: ${escapeHtml(s.sp.bumd)}` : ''}` +
      `<br>Instansi air minum: ${s.inst.length ? s.inst.map(escapeHtml).join('; ') : '<i>tidak ada yang tercatat</i>'}</div>`;
  }

  function inProv(s) { return !state.prov || s.prov === state.prov; }

  // Filter yang sama dipakai peta, ringkasan, daftar, dan unduhan
  function matchCat(s) { return state.cat === 'all' || (state.cat === 'low' ? s.cat <= 1 : s.cat === +state.cat); }
  function matchStatus(s) { return !state.status || (state.status === 'buruk' ? ['SAKIT', 'KURANG SEHAT'].includes(s.status) : s.status === state.status); }
  function matchQ(s) { return !state.q || norm(s.nama).includes(state.q) || norm(s.prov).includes(state.q); }
  function inFilter(s) { return inProv(s) && matchCat(s) && matchStatus(s) && matchQ(s); }
  function setFilter(f) {
    Object.assign(state, f);
    $('#cat').value = state.cat; $('#status').value = state.status;
    refresh();
  }
  function refresh() { paint(); renderTiles(); renderTable(); }

  function paint() {
    layer.eachLayer((l) => {
      const s = stats.get(l.feature.properties.nama);
      l.setStyle({ fillColor: colorFor(s), fillOpacity: inFilter(s) ? 0.9 : 0.15 });
    });
  }

  function update() {
    compute();
    refresh();
    renderWarn(); renderLegend(); renderNonKK();
  }

  function zoomProv() {
    const ls = []; layer.eachLayer((l) => { if (!state.prov || l.feature.properties.prov === state.prov) ls.push(l); });
    if (ls.length) map.fitBounds(L.featureGroup(ls).getBounds(), { padding: [10, 10] });
  }

  function renderWarn() {
    const el = $('#warn'), ys = [...state.years];
    if (!ys.length) { el.hidden = false; el.textContent = 'Belum ada tahun yang dipilih. Semua daerah akan tampil sebagai "belum pernah ikut".'; return; }
    const old = ys.filter((y) => y < CFG.tahunDataLengkap);
    el.hidden = !old.length;
    if (old.length) el.textContent = `Perhatian: data tahun ${Math.min(...old)}–${Math.min(Math.max(...old), CFG.tahunDataLengkap - 1)} banyak yang tidak mencantumkan daerah asal peserta. ` +
      'Daerah yang tampil "belum pernah ikut" bisa saja sebenarnya pernah ikut pada tahun-tahun tersebut.';
  }

  // Tiap kotak menghitung menurut filter lain yang aktif, sehingga kategori di luar pilihan tetap bisa dibandingkan
  function renderStatusTiles() {
    const c = {}; let n = 0;
    for (const k in STATUS) c[k] = 0;
    for (const s of stats.values()) if (inProv(s) && matchCat(s) && matchQ(s)) { n++; c[s.status]++; }
    $('#tiles').innerHTML = Object.keys(STATUS).map((k) =>
      `<button type="button" class="tile${state.status === k ? ' on' : ''}" data-status="${k}"><div class="k"><span class="sw" style="background-color:${STATUS[k].color}"></span>${STATUS[k].label}</div>` +
      `<div class="v">${fmt.format(c[k])}</div><div class="k">dari ${fmt.format(n)} daerah</div></button>`).join('');
    document.querySelectorAll('.tile[data-status]').forEach((t) => t.addEventListener('click', () =>
      setFilter({ status: state.status === t.dataset.status ? '' : t.dataset.status })));
  }

  function renderTiles() {
    if (state.mode === 'status') { renderStatusTiles(); return; }
    const c = [0, 0, 0, 0, 0, 0]; let tot = 0, n = 0;
    for (const s of stats.values()) {
      if (inProv(s) && matchStatus(s) && matchQ(s)) { c[s.cat]++; n++; }
      if (inFilter(s)) tot += s.peserta;
    }
    const ys = [...state.years].sort();
    const per = ys.length ? (ys.length === 1 ? ys[0] : `${ys[0]}–${ys[ys.length - 1]}${ys.length !== ys[ys.length - 1] - ys[0] + 1 ? ' (sebagian)' : ''}`) : '-';
    $('#tiles').innerHTML = CAT_ORDER.map((i) => [c[i], i]).map(([v, i]) =>
      `<button type="button" class="tile${state.cat === String(i) ? ' on' : ''}" data-cat="${i}"><div class="k"><span class="sw" style="background-color:${FREQ_COLORS[i]}"></span>${FREQ_LABELS[i]}</div>` +
      `<div class="v">${fmt.format(v)}</div><div class="k">dari ${fmt.format(n)} daerah</div></button>`).join('') +
      `<div class="tile"><div class="k">Total peserta kab/kota</div><div class="v">${fmt.format(tot)}</div><div class="k">Tahun: ${per}</div></div>`;
    document.querySelectorAll('.tile[data-cat]').forEach((t) => t.addEventListener('click', () =>
      setFilter({ cat: state.cat === t.dataset.cat ? 'all' : t.dataset.cat })));
  }

  function renderLegend() {
    let h;
    if (state.mode === 'freq') {
      h = '<div class="t">Seberapa sering ikut</div>' + CAT_ORDER.map((i) => `<div class="row"><span class="sw" style="background-color:${FREQ_COLORS[i]}"></span>${FREQ_LABELS[i]}</div>`).join('');
    } else if (state.mode === 'status') {
      h = '<div class="t">Status kesehatan PDAM</div>' + Object.values(STATUS).map((v) => `<div class="row"><span class="sw" style="background-color:${v.color}"></span>${v.label}</div>`).join('');
    } else {
      const b = CFG.kelasPeserta;
      h = '<div class="t">Jumlah peserta</div>' + `<div class="row"><span class="sw" style="background:${FREQ_COLORS[0]}"></span>0 (belum pernah ikut)</div>` +
        `<div class="row"><span class="sw" style="background-color:${FREQ_COLORS[NO_INST]}"></span>0, tidak ada instansi tercatat</div>` +
        b.map((v, i) => `<div class="row"><span class="sw" style="background:${PES_COLORS[i]}"></span>${i < b.length - 1 ? `${v}–${b[i + 1] - 1}` : `${v} atau lebih`}</div>`).join('');
    }
    $('#legend').innerHTML = h;
  }

  function tableRows() {
    const r = [...stats.values()].filter(inFilter);
    const k = state.sortK, d = state.sortAsc ? 1 : -1;
    const val = (s) => (k === 'last' ? (s.lastEver || 0) : s[k]);
    r.sort((a, b) => {
      const x = val(a), y = val(b);
      if (x === null || y === null) return (x === null) - (y === null) || a.nama.localeCompare(b.nama, 'id'); // tanpa nilai selalu di bawah
      return (typeof x === 'string' ? x.localeCompare(y, 'id') : x - y) * d || a.nama.localeCompare(b.nama, 'id');
    });
    return r;
  }

  function renderTable() {
    const r = tableRows();
    const parts = [];
    if (state.cat !== 'all') parts.push(state.cat === 'low' ? 'Belum pernah atau jarang ikut' : FREQ_LABELS[+state.cat]);
    if (state.status) parts.push(`PDAM ${(state.status === 'buruk' ? 'Sakit atau kurang sehat' : STATUS[state.status].label).toLowerCase()}`);
    $('#tbl-title').textContent = `${parts.join(' · ') || 'Semua daerah'} (${fmt.format(r.length)})`;
    document.querySelectorAll('#tbl th').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.k === state.sortK);
      th.classList.toggle('asc', th.dataset.k === state.sortK && state.sortAsc);
    });
    $('#tbl tbody').innerHTML = r.map((s) =>
      `<tr data-n="${escapeHtml(s.nama)}"><td>${escapeHtml(s.nama)}</td><td>${escapeHtml(s.prov)}</td>` +
      `<td class="st"><span class="sw" style="background-color:${STATUS[s.status].color}"></span>${STATUS[s.status].label}${s.sp ? ' ' + fmtNilai(s.nilai) : ''}</td>` +
      `<td class="num">${s.freq}</td><td class="num">${pct(s.share)}</td><td class="num">${fmt.format(s.peserta)}</td><td class="num">${s.lastEver || '-'}</td></tr>`).join('') ||
      '<tr><td colspan="7">Tidak ada daerah.</td></tr>';
    document.querySelectorAll('#tbl tbody tr[data-n]').forEach((tr) => tr.addEventListener('click', () => {
      layer.eachLayer((l) => {
        if (l.feature.properties.nama === tr.dataset.n) {
          map.fitBounds(l.getBounds(), { maxZoom: 8 });
          l.bindPopup(popHtml(tr.dataset.n), { maxWidth: 320 }).openPopup();
        }
      });
    }));
  }

  function renderNonKK() {
    let t = 0; const by = {};
    for (const r of nonKK) if (state.years.has(r.tahun)) { t += r.n; by[r.unit] = (by[r.unit] || 0) + r.n; }
    $('#nonkk').textContent = t ? `${fmt.format(t)} peserta pada tahun terpilih (` +
      Object.entries(by).sort((a, b) => b[1] - a[1]).map(([u, n]) => `${u} ${fmt.format(n)}`).join(', ') + ')' : 'tidak ada pada tahun terpilih';
  }

  function downloadCsv() {
    const ys = [...state.years].sort();
    const head = ['nama_daerah', 'provinsi', 'tahun_ikut', 'persen_tahun_ikut', 'jumlah_peserta', 'terakhir_ikut_semua_tahun', 'instansi_air_minum', 'status_pdam', 'nilai_kinerja', 'tahun_buku_status'];
    const lines = [head.join(',')].concat(tableRows().map((s) =>
      [s.nama, s.prov, s.freq, pct(s.share), s.peserta, s.lastEver || '', s.inst.join('; '),
        s.sp ? s.status : '', s.sp ? s.nilai : '', s.sp ? s.sp.tahun : ''].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bimtek_${state.cat === 'all' ? 'semua' : state.cat === 'low' ? 'belum-jarang' : 'kategori' + state.cat}${state.status ? '_pdam-' + ({ buruk: 'sakit-kurang-sehat', none: 'tidak-dinilai' }[state.status] || state.status.toLowerCase().replace(' ', '-')) : ''}_${ys[0] || ''}-${ys[ys.length - 1] || ''}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  init().catch((e) => {
    document.body.insertAdjacentHTML('afterbegin', `<p class="warn" style="margin:16px 24px">Gagal memuat data: ${escapeHtml(e.message)}. ` +
      'Jika membuka file langsung dari komputer, jalankan lewat server lokal atau GitHub Pages.</p>');
    console.error(e);
  });
})();
