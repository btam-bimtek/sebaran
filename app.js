(function () {
  'use strict';
  const CFG = window.PETA_CONFIG;
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  // Kategori: 0 belum pernah ikut (ada instansi); 1-4 = seberapa sering ikut, yaitu persentase tahun ikut
  // dari tahun yang dipilih (1: 1-25%, 2: 26-50%, 3: 51-75%, 4: 76-100%); 5 = belum pernah dan tidak ada instansi tercatat
  const FREQ_COLORS = [css('--f0'), css('--f1'), css('--f2'), css('--f3'), css('--f4'), css('--f-none')];
  const FREQ_LABELS = ['Belum pernah ikut', 'Jarang (1–25% tahun)', 'Kadang (26–50% tahun)', 'Sering (51–75% tahun)',
    'Hampir selalu (76–100% tahun)', 'Tidak ada instansi air minum tercatat'];
  const CAT_ORDER = [0, 5, 1, 2, 3, 4];
  const NO_INST = 5;
  const rateCat = (share) => (share <= 0 ? 0 : share <= 0.25 ? 1 : share <= 0.5 ? 2 : share <= 0.75 ? 3 : 4);
  // Ramp biru sekuensial (langkah 150, 300, 450, 550, 700) untuk jumlah peserta
  const PES_COLORS = ['#b6d5f8', '#6aabf1', '#257de0', '#1b64be', '#0e3d7e'];
  const fmt = new Intl.NumberFormat('id-ID');
  const pct = (x) => `${Math.round(x * 100)}%`;

  const state = { years: new Set(), prov: '', mode: 'freq', cat: '0', q: '', sortK: 'nama', sortAsc: true };
  let features = [], byName = new Map(), instansi = new Map(), nonKK = [], allYears = [], minYear, maxYear, layer, map, stats = new Map();

  const $ = (s) => document.querySelector(s);

  function parseCsv(url) {
    return new Promise((res, rej) => Papa.parse(url, {
      download: true, header: true, skipEmptyLines: true, dynamicTyping: false,
      complete: (r) => res(r.data), error: rej
    }));
  }
  const norm = (s) => String(s || '').trim().replace(/\s+/g, ' ').toLowerCase();

  async function init() {
    const [topo, rows, non, inst] = await Promise.all([
      fetch(CFG.files.batas).then((r) => r.json()),
      parseCsv(CFG.files.peserta),
      parseCsv(CFG.files.nonKabKota).catch(() => []),
      parseCsv(CFG.files.instansi).catch(() => null)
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
    $('#cat').addEventListener('change', (e) => { state.cat = e.target.value; renderTable(); });
    $('#q').addEventListener('input', (e) => { state.q = norm(e.target.value); renderTable(); });
    $('#dl').addEventListener('click', downloadCsv);
    document.querySelectorAll('#tbl th').forEach((th) => th.addEventListener('click', () => {
      const k = th.dataset.k;
      state.sortAsc = state.sortK === k ? !state.sortAsc : (k === 'nama' || k === 'prov');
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
      const inst = instansi.get(nm), noInst = instansi.size > 0 && !(inst && inst.length);
      const nY = state.years.size, share = nY ? freq / nY : 0;
      const cat = freq === 0 && noInst ? NO_INST : rateCat(share);
      stats.set(nm, { nama: nm, prov: f.properties.prov, freq, share, cat, noInst, inst: inst || [], peserta: pes, last, lastEver });
    }
  }

  function pesClass(n) {
    if (n <= 0) return -1;
    let c = 0; CFG.kelasPeserta.forEach((b, i) => { if (n >= b) c = i; });
    return c;
  }
  function colorFor(s) {
    if (state.mode === 'freq' || s.cat === NO_INST) return FREQ_COLORS[s.cat];
    const c = pesClass(s.peserta); return c < 0 ? FREQ_COLORS[0] : PES_COLORS[c];
  }

  function buildMap() {
    map = L.map('map', { zoomSnap: 0.25, minZoom: 4, attributionControl: true }).setView([-2.5, 118], 5);
    L.tileLayer('https://{s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap, &copy; CARTO', subdomains: 'abcd', maxZoom: 12
    }).addTo(map);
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

  function tipHtml(s) {
    return `<b>${escapeHtml(s.nama)}</b><br>${escapeHtml(s.prov)}<br>` +
      (s.freq ? `Ikut ${s.freq} dari ${state.years.size} tahun (${pct(s.share)}) · ${fmt.format(s.peserta)} peserta` : '<b>Belum pernah ikut</b> pada tahun terpilih') +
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
      `<br>Instansi air minum: ${s.inst.length ? s.inst.map(escapeHtml).join('; ') : '<i>tidak ada yang tercatat</i>'}</div>`;
  }

  function inProv(s) { return !state.prov || s.prov === state.prov; }

  function update() {
    compute();
    layer.eachLayer((l) => {
      const s = stats.get(l.feature.properties.nama);
      const on = inProv(s);
      l.setStyle({ fillColor: colorFor(s), fillOpacity: on ? 0.9 : 0.15 });
    });
    renderWarn(); renderTiles(); renderLegend(); renderTable(); renderNonKK();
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

  function renderTiles() {
    const c = [0, 0, 0, 0, 0, 0]; let tot = 0, n = 0;
    for (const s of stats.values()) if (inProv(s)) { c[s.cat]++; tot += s.peserta; n++; }
    const ys = [...state.years].sort();
    const per = ys.length ? (ys.length === 1 ? ys[0] : `${ys[0]}–${ys[ys.length - 1]}${ys.length !== ys[ys.length - 1] - ys[0] + 1 ? ' (sebagian)' : ''}`) : '-';
    $('#tiles').innerHTML = CAT_ORDER.map((i) => [c[i], i]).map(([v, i]) =>
      `<button type="button" class="tile" data-cat="${i}"><div class="k"><span class="sw" style="background-color:${FREQ_COLORS[i]}"></span>${FREQ_LABELS[i]}</div>` +
      `<div class="v">${fmt.format(v)}</div><div class="k">dari ${fmt.format(n)} daerah</div></button>`).join('') +
      `<div class="tile"><div class="k">Total peserta kab/kota</div><div class="v">${fmt.format(tot)}</div><div class="k">Tahun: ${per}</div></div>`;
    document.querySelectorAll('.tile[data-cat]').forEach((t) => t.addEventListener('click', () => {
      state.cat = t.dataset.cat; $('#cat').value = state.cat; renderTable();
    }));
  }

  function renderLegend() {
    let h;
    if (state.mode === 'freq') {
      h = '<div class="t">Seberapa sering ikut</div>' + CAT_ORDER.map((i) => `<div class="row"><span class="sw" style="background-color:${FREQ_COLORS[i]}"></span>${FREQ_LABELS[i]}</div>`).join('');
    } else {
      const b = CFG.kelasPeserta;
      h = '<div class="t">Jumlah peserta</div>' + `<div class="row"><span class="sw" style="background:${FREQ_COLORS[0]}"></span>0 (belum pernah ikut)</div>` +
        `<div class="row"><span class="sw" style="background-color:${FREQ_COLORS[NO_INST]}"></span>0, tidak ada instansi tercatat</div>` +
        b.map((v, i) => `<div class="row"><span class="sw" style="background:${PES_COLORS[i]}"></span>${i < b.length - 1 ? `${v}–${b[i + 1] - 1}` : `${v} atau lebih`}</div>`).join('');
    }
    $('#legend').innerHTML = h;
  }

  function tableRows() {
    let r = [...stats.values()].filter((s) => inProv(s) && (state.cat === 'all' || s.cat === +state.cat));
    if (state.q) r = r.filter((s) => norm(s.nama).includes(state.q) || norm(s.prov).includes(state.q));
    const k = state.sortK, d = state.sortAsc ? 1 : -1;
    const val = (s) => (k === 'last' ? (s.lastEver || 0) : s[k]);
    r.sort((a, b) => {
      const x = val(a), y = val(b);
      return (typeof x === 'string' ? x.localeCompare(y, 'id') : x - y) * d || a.nama.localeCompare(b.nama, 'id');
    });
    return r;
  }

  function renderTable() {
    const r = tableRows();
    const label = state.cat === 'all' ? 'Semua daerah' : FREQ_LABELS[+state.cat];
    $('#tbl-title').textContent = `${label} (${fmt.format(r.length)})`;
    document.querySelectorAll('#tbl th').forEach((th) => {
      th.classList.toggle('sorted', th.dataset.k === state.sortK);
      th.classList.toggle('asc', th.dataset.k === state.sortK && state.sortAsc);
    });
    $('#tbl tbody').innerHTML = r.map((s) =>
      `<tr data-n="${escapeHtml(s.nama)}"><td>${escapeHtml(s.nama)}</td><td>${escapeHtml(s.prov)}</td>` +
      `<td class="num">${s.freq}</td><td class="num">${pct(s.share)}</td><td class="num">${fmt.format(s.peserta)}</td><td class="num">${s.lastEver || '-'}</td></tr>`).join('') ||
      '<tr><td colspan="6">Tidak ada daerah.</td></tr>';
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
    const head = ['nama_daerah', 'provinsi', 'tahun_ikut', 'persen_tahun_ikut', 'jumlah_peserta', 'terakhir_ikut_semua_tahun', 'instansi_air_minum'];
    const lines = [head.join(',')].concat(tableRows().map((s) =>
      [s.nama, s.prov, s.freq, pct(s.share), s.peserta, s.lastEver || '', s.inst.join('; ')].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')));
    const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bimtek_${state.cat === 'all' ? 'semua' : 'kategori' + state.cat}_${ys[0] || ''}-${ys[ys.length - 1] || ''}.csv`;
    a.click(); URL.revokeObjectURL(a.href);
  }

  init().catch((e) => {
    document.body.insertAdjacentHTML('afterbegin', `<p class="warn" style="margin:16px 24px">Gagal memuat data: ${escapeHtml(e.message)}. ` +
      'Jika membuka file langsung dari komputer, jalankan lewat server lokal atau GitHub Pages.</p>');
    console.error(e);
  });
})();
