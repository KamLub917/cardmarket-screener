const $ = (id) => document.getElementById(id);

const state = {
  meta: null,
  expansions: [],
  selectedCatalogs: new Set(['english']),
  selectedExpIds: new Set(),
  items: [],
  totalHits: 0,
  watchlist: [],
  activeCard: null,
  fetchTimer: null,
};

function fmtEur(v) {
  if (v === null || v === undefined || Number.isNaN(v)) return '-';
  return '€' + Number(v).toFixed(2);
}

function splitCardName(raw) {
  const s = String(raw || '').trim();
  const m = s.match(/^([^\[\(]+?)\s*[\[\(](.+?)[\]\)]$/);
  if (!m) return { base: s, tags: '' };
  const tags = m[2].replace(/\s*\|\s*/g, ' · ').trim();
  return { base: m[1].trim(), tags };
}

function cmUrl(idProduct, minCond) {
  const en = $('englishOnlyLinks').checked ? '&language=1' : '';
  const mc = minCond ? `&minCondition=${minCond}` : '';
  return `https://www.cardmarket.com/en/Pokemon/Products?idProduct=${idProduct}${mc}${en}`;
}

function paintSliderTrack(r) {
  const min = parseFloat(r.min || '0');
  const max = parseFloat(r.max || '100');
  const val = parseFloat(r.value || '0');
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
  r.style.background = `linear-gradient(90deg, #1877db 0%, #2f92f6 ${pct}%, #171a1e ${pct}%, #171a1e 100%)`;
}

function refreshAllSliders() {
  document.querySelectorAll('input[type="range"]').forEach(paintSliderTrack);
}

function bindSliderPair(rangeId, numId, maxClamp) {
  const r = $(rangeId);
  const n = $(numId);
  paintSliderTrack(r);
  r.addEventListener('input', () => {
    n.value = r.value;
    paintSliderTrack(r);
    scheduleFetch();
  });
  n.addEventListener('input', () => {
    const val = parseFloat(n.value);
    if (!Number.isNaN(val)) {
      r.value = String(maxClamp !== undefined ? Math.min(maxClamp, val) : val);
      paintSliderTrack(r);
    }
    scheduleFetch();
  });
}

function scheduleFetch(delay = 140) {
  clearTimeout(state.fetchTimer);
  state.fetchTimer = setTimeout(loadCards, delay);
}

async function pollStatus() {
  try {
    const res = await fetch('/api/status');
    const data = await res.json();
    const sync = data.sync || {};
    const banner = $('syncBanner');
    if (sync.running) {
      banner.classList.remove('hidden');
      $('syncBar').style.width = `${sync.percent || 5}%`;
      $('syncMsg').textContent = sync.message || 'Syncing...';
      setTimeout(pollStatus, 900);
      return;
    }
    if (sync.error) {
      banner.classList.remove('hidden');
      $('syncMsg').textContent = `Sync error: ${sync.error}`;
      return;
    }
    banner.classList.add('hidden');
    if (data.ready) {
      await loadMeta();
      await loadCards();
    } else {
      setTimeout(pollStatus, 1000);
    }
  } catch (e) {
    setTimeout(pollStatus, 1500);
  }
}

async function loadMeta() {
  const res = await fetch('/api/meta');
  const data = await res.json();
  state.meta = data.meta || {};
  state.expansions = data.expansions || [];

  const minY = state.meta.minYear || 1995;
  const maxY = state.meta.maxYear || 2026;
  $('yearMin').min = minY; $('yearMin').max = maxY;
  $('yearMax').min = minY; $('yearMax').max = maxY;
  $('yearMinNum').min = minY; $('yearMinNum').max = maxY;
  $('yearMaxNum').min = minY; $('yearMaxNum').max = maxY;
  if (parseInt($('yearMin').value, 10) < minY) {
    $('yearMin').value = minY;
    $('yearMinNum').value = minY;
  }
  refreshAllSliders();

  const pgTime = (state.meta.priceGuideCreatedAt || '').slice(0, 16).replace('T', ' ');
  $('syncInfo').textContent = `${(state.meta.totalRecords || 0).toLocaleString()} singles · ${state.meta.totalExpansions || 0} sets · ${pgTime || 'ready'}`;

  renderCatalogChips();
  renderExpansions();
}

function renderCatalogChips() {
  const cats = (state.meta && state.meta.catalogs) || ['english'];
  const wrap = $('catalogChips');
  wrap.innerHTML = '';
  for (const c of cats) {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cat-chip' + (state.selectedCatalogs.has(c) ? ' on' : '');
    el.textContent = c;
    el.onclick = () => {
      if (state.selectedCatalogs.has(c)) state.selectedCatalogs.delete(c);
      else state.selectedCatalogs.add(c);
      renderCatalogChips();
      renderExpansions();
      scheduleFetch(80);
    };
    wrap.appendChild(el);
  }
}

function visibleExpansions() {
  const q = $('expSearch').value.trim().toLowerCase();
  const yMin = parseInt($('yearMinNum').value || '1995', 10);
  const yMax = parseInt($('yearMaxNum').value || '2030', 10);
  const incUnmapped = $('includeUnmapped').checked;

  return state.expansions.filter((e) => {
    if (!incUnmapped && !e.mapped) return false;
    if (state.selectedCatalogs.size > 0 && !state.selectedCatalogs.has(e.catalog)) return false;
    if (e.year !== null && e.year !== undefined) {
      if (e.year < yMin || e.year > yMax) return false;
    } else if (!incUnmapped) {
      return false;
    }
    if (q && !e.name.toLowerCase().includes(q) && !String(e.idExpansion).includes(q)) return false;
    return true;
  });
}

function renderExpansions() {
  const list = $('expList');
  const exps = visibleExpansions();
  $('expSelCount').textContent = state.selectedExpIds.size > 0 ? `(${state.selectedExpIds.size})` : `(${exps.length})`;

  list.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const e of exps.slice(0, 350)) {
    const row = document.createElement('div');
    row.className = 'exp-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = state.selectedExpIds.has(e.idExpansion);
    cb.onchange = () => {
      if (cb.checked) state.selectedExpIds.add(e.idExpansion);
      else state.selectedExpIds.delete(e.idExpansion);
      $('expSelCount').textContent = state.selectedExpIds.size > 0 ? `(${state.selectedExpIds.size})` : `(${exps.length})`;
      scheduleFetch(80);
    };
    const lbl = document.createElement('label');
    const nameSpan = document.createElement('span');
    nameSpan.className = 'exp-name';
    nameSpan.textContent = e.name;
    lbl.appendChild(cb);
    lbl.appendChild(nameSpan);

    const meta = document.createElement('span');
    meta.className = 'exp-meta';
    meta.textContent = `${e.year || '?'} · ${e.count}`;

    row.appendChild(lbl);
    row.appendChild(meta);
    frag.appendChild(row);
  }
  list.appendChild(frag);
}

function updateKpis() {
  const items = state.items;
  const circ = 138.2;
  $('kpiMatchedSub').textContent = (state.totalHits || 0).toLocaleString();
  $('kpiRangeSub').textContent = `${$('yearMinNum').value} – ${$('yearMaxNum').value}`;

  if (!items.length) {
    $('kpiTopRoi').textContent = '0%';
    $('kpiRoiArc').style.strokeDashoffset = String(circ);
    $('kpiBestProfit').textContent = '€0.00';
    $('kpiBestName').textContent = '-';
    $('kpiMedLow').textContent = '€0.00';
    $('kpiBars').innerHTML = '';
    return;
  }

  const rois = items.slice(0, 40).map((x) => x.roi).sort((a, b) => a - b);
  const medRoi = rois[Math.floor(rois.length / 2)] || 0;
  const ringPct = Math.min(100, (medRoi / 400) * 100);
  $('kpiTopRoi').textContent = `${Math.round(medRoi)}%`;
  $('kpiRoiArc').style.strokeDashoffset = String(circ - (circ * ringPct) / 100);

  const best = items.reduce((a, b) => (b.profit > a.profit ? b : a), items[0]);
  const bParts = splitCardName(best.name);
  $('kpiBestProfit').textContent = `+${fmtEur(best.profit)}`;
  $('kpiBestName').textContent = `${bParts.base} · ${best.set}`;

  const buys = items.slice(0, 60).map((x) => x.buy).sort((a, b) => a - b);
  const medBuy = buys[Math.floor(buys.length / 2)] || 0;
  $('kpiMedLow').textContent = fmtEur(medBuy);

  // Log-scaled spread bars so outliers don't flatten the rest of the curve
  const topBars = items.slice(0, 16);
  const maxLog = Math.max(...topBars.map((x) => Math.log10(Math.max(1, x.profit) + 1)), 0.5);
  $('kpiBars').innerHTML = topBars
    .map((x) => {
      const h = Math.max(16, Math.round((Math.log10(Math.max(1, x.profit) + 1) / maxLog) * 100));
      return `<div class="bar-col" style="height:${h}%" title="${escHtml(x.name)}: +${fmtEur(x.profit)}"></div>`;
    })
    .join('');
}

async function loadCards() {
  if (!state.meta) return;
  const params = new URLSearchParams({
    year_min: $('yearMinNum').value,
    year_max: $('yearMaxNum').value,
    min_profit: $('minProfitNum').value,
    min_roi: $('minRoiNum').value,
    min_low: $('minLowNum').value,
    max_low: $('maxLowNum').value,
    min_trend: $('minTrendNum').value,
    fee_pct: $('feePct').value,
    extra_cost: $('extraCost').value,
    resale_mode: $('resaleMode').value,
    variant: $('variantMode').value,
    exclude_outliers: $('excludeOutliers').checked ? '1' : '0',
    only_liquid: $('onlyLiquid').checked ? '1' : '0',
    include_unmapped: $('includeUnmapped').checked ? '1' : '0',
    search: $('cardSearch').value.trim(),
    sort: $('sortBy').value,
    dir: $('sortDir').value,
    limit: $('pageLimit').value,
  });

  if (state.selectedCatalogs.size > 0) {
    params.set('catalogs', Array.from(state.selectedCatalogs).join(','));
  }
  if (state.selectedExpIds.size > 0) {
    params.set('expansions', Array.from(state.selectedExpIds).join(','));
  }

  const res = await fetch(`/api/cards?${params.toString()}`);
  const data = await res.json();
  state.items = data.items || [];
  state.totalHits = data.total || 0;
  $('hitCountBadge').textContent = state.totalHits.toLocaleString();
  updateKpis();
  renderCardsTable();
}

function renderCardsTable() {
  const tbody = $('cardsBody');
  if (!state.items.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty">No cards match these sliders.</td></tr>';
    return;
  }

  tbody.innerHTML = '';
  const frag = document.createDocumentFragment();
  for (const c of state.items) {
    const tr = document.createElement('tr');
    const isHolo = c.variant === 'Holo';
    const parsed = splitCardName(c.name);
    tr.innerHTML = `
      <td>
        <div class="card-title-cell">
          <div class="card-title-row">
            <span class="card-main">${escHtml(parsed.base)}</span>
            ${isHolo ? '<span class="var-pill holo">Holo</span>' : ''}
          </div>
          ${parsed.tags ? `<div class="card-tags">${escHtml(parsed.tags)}</div>` : ''}
        </div>
      </td>
      <td>${escHtml(c.set)}</td>
      <td class="r muted">${c.year || '-'}</td>
      <td class="r">${fmtEur(c.buy)}</td>
      <td class="r">${fmtEur(c.resale)}</td>
      <td class="r muted">${fmtEur(c.avg7)} / ${fmtEur(c.avg30)}</td>
      <td class="r profit-num">+${fmtEur(c.profit)}</td>
      <td class="r roi-num">${c.roi.toFixed(1)}%</td>
      <td class="r">
        <div class="act-group">
          <a class="cond-link" href="${cmUrl(c.id, 4)}" target="_blank" rel="noopener">GD</a>
          <a class="cond-link" href="${cmUrl(c.id, 3)}" target="_blank" rel="noopener">EX</a>
          <a class="cond-link" href="${cmUrl(c.id, 2)}" target="_blank" rel="noopener">NM</a>
          <button class="cond-link verify-btn" data-verify="${c.id}">Verify</button>
        </div>
      </td>
    `;
    tr.querySelector('[data-verify]').onclick = () => openDrawer(c);
    frag.appendChild(tr);
  }
  tbody.appendChild(frag);
}

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

async function openDrawer(card) {
  state.activeCard = card;
  $('drawerBackdrop').classList.remove('hidden');
  const parsed = splitCardName(card.name);
  $('dTitle').textContent = `${parsed.base}${card.variant === 'Holo' ? ' (Holo)' : ''}`;
  $('dSub').textContent = `${card.set} · ${card.year || '?'} · idProduct=${card.id}`;
  $('dImg').classList.add('hidden');
  $('dNoImg').classList.remove('hidden');
  $('pasteOffers').value = '';
  $('parseStatus').textContent = '';

  $('dMetrics').innerHTML = `
    <div class="metric-box"><div class="lbl">Low</div><div class="val">${fmtEur(card.buy)}</div></div>
    <div class="metric-box"><div class="lbl">Trend</div><div class="val">${fmtEur(card.trend)}</div></div>
    <div class="metric-box"><div class="lbl">Avg 30d</div><div class="val">${fmtEur(card.avg30)}</div></div>
    <div class="metric-box"><div class="lbl">Avg 7d</div><div class="val">${fmtEur(card.avg7)}</div></div>
    <div class="metric-box"><div class="lbl">Est. Profit</div><div class="val">+${fmtEur(card.profit)}</div></div>
    <div class="metric-box"><div class="lbl">Est. ROI</div><div class="val blue-txt">${card.roi.toFixed(1)}%</div></div>
  `;

  $('dLinks').innerHTML = `
    <a class="cond-link" href="${cmUrl(card.id, '')}" target="_blank" rel="noopener">All Offers</a>
    <a class="cond-link" href="${cmUrl(card.id, 4)}" target="_blank" rel="noopener">Good (GD+)</a>
    <a class="cond-link" href="${cmUrl(card.id, 3)}" target="_blank" rel="noopener">Excellent (EX+)</a>
    <a class="cond-link" href="${cmUrl(card.id, 2)}" target="_blank" rel="noopener">Near Mint (NM+)</a>
  `;

  const existing = state.watchlist.find((w) => w.id === card.id);
  $('cGd').value = existing?.gdPrice ?? card.buy;
  $('cEx').value = existing?.exPrice ?? (card.avg30 || card.resale);
  $('cNm').value = existing?.nmPrice ?? card.resale;
  $('cNotes').value = existing?.notes ?? '';
  updateCalc();

  try {
    const res = await fetch(`/api/card_detail?idProduct=${card.id}`);
    const det = await res.json();
    if (det.image) {
      $('dImg').src = det.image;
      $('dImg').onload = () => {
        $('dImg').classList.remove('hidden');
        $('dNoImg').classList.add('hidden');
      };
    }
    if (det.rarity || det.number) {
      $('dSub').textContent = `${card.set} #${det.number || '?'} · ${det.rarity || ''} · ${card.year || '?'}`;
    }
  } catch (e) {}
}

function updateCalc() {
  const gd = parseFloat($('cGd').value) || 0;
  const ex = parseFloat($('cEx').value) || 0;
  const nm = parseFloat($('cNm').value) || 0;
  const fee = parseFloat($('feePct').value) || 0;
  const extra = parseFloat($('extraCost').value) || 0;

  const cost = gd + extra;
  const pEx = ex > 0 && gd > 0 ? ex * (1 - fee / 100) - cost : null;
  const pNm = nm > 0 && gd > 0 ? nm * (1 - fee / 100) - cost : null;
  const rEx = pEx !== null && cost > 0 ? (pEx / cost) * 100 : null;
  const rNm = pNm !== null && cost > 0 ? (pNm / cost) * 100 : null;

  $('cSummary').innerHTML = `
    <div>
      <div class="muted small-txt">GD &rarr; EX Net Profit</div>
      <div class="profit-num"><strong>${pEx !== null ? fmtEur(pEx) : '-'}</strong> ${rEx !== null ? `<span class="blue-txt">(${rEx.toFixed(1)}%)</span>` : ''}</div>
    </div>
    <div>
      <div class="muted small-txt">GD &rarr; NM Net Profit</div>
      <div class="profit-num"><strong>${pNm !== null ? fmtEur(pNm) : '-'}</strong> ${rNm !== null ? `<span class="blue-txt">(${rNm.toFixed(1)}%)</span>` : ''}</div>
    </div>
  `;
}

async function parsePastedOffers() {
  const text = $('pasteOffers').value.trim();
  if (!text) return;
  const res = await fetch('/api/parse_offers', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  const data = await res.json();
  const low = data.lowest || {};
  const cnt = data.counts || {};
  if (low.GD) $('cGd').value = low.GD;
  if (low.EX) $('cEx').value = low.EX;
  if (low.NM) $('cNm').value = low.NM;
  updateCalc();
  const parts = ['GD', 'EX', 'NM', 'LP', 'PL'].filter((k) => low[k]).map((k) => `${k}: ${fmtEur(low[k])} (${cnt[k]})`);
  $('parseStatus').textContent = parts.length ? parts.join(' · ') : 'No condition + € prices detected';
}

async function loadWatchlist() {
  const res = await fetch('/api/watchlist');
  const data = await res.json();
  state.watchlist = data.items || [];
  $('watchCountBadge').textContent = state.watchlist.length;
  renderWatchlist();
}

function renderWatchlist() {
  const tbody = $('watchBody');
  if (!state.watchlist.length) {
    tbody.innerHTML = '<tr><td colspan="9" class="empty">No verified cards saved yet.</td></tr>';
    return;
  }
  tbody.innerHTML = '';
  for (const w of state.watchlist) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><a class="cond-link" href="${cmUrl(w.id, '')}" target="_blank" rel="noopener">${escHtml(splitCardName(w.name).base)}</a></td>
      <td>${escHtml(w.set)} <span class="muted">(${w.year || '?'})</span></td>
      <td class="r">${fmtEur(w.gdPrice)}</td>
      <td class="r">${fmtEur(w.exPrice)}</td>
      <td class="r">${fmtEur(w.nmPrice)}</td>
      <td class="r profit-num">${fmtEur(w.profitEx)}</td>
      <td class="r profit-num">${fmtEur(w.profitNm)}</td>
      <td class="muted">${escHtml(w.notes)}</td>
      <td class="r"><button class="cond-link" data-del="${w.id}">Remove</button></td>
    `;
    tr.querySelector('[data-del]').onclick = async () => {
      const res = await fetch(`/api/watchlist?id=${w.id}`, { method: 'DELETE' });
      const data = await res.json();
      state.watchlist = data.items || [];
      $('watchCountBadge').textContent = state.watchlist.length;
      renderWatchlist();
    };
    tbody.appendChild(tr);
  }
}

async function saveWatch() {
  const c = state.activeCard;
  if (!c) return;
  const gd = parseFloat($('cGd').value) || 0;
  const ex = parseFloat($('cEx').value) || 0;
  const nm = parseFloat($('cNm').value) || 0;
  const fee = parseFloat($('feePct').value) || 0;
  const extra = parseFloat($('extraCost').value) || 0;
  const cost = gd + extra;
  const payload = {
    id: c.id,
    name: c.name,
    set: c.set,
    year: c.year,
    gdPrice: gd,
    exPrice: ex,
    nmPrice: nm,
    profitEx: ex > 0 && gd > 0 ? Number((ex * (1 - fee / 100) - cost).toFixed(2)) : null,
    profitNm: nm > 0 && gd > 0 ? Number((nm * (1 - fee / 100) - cost).toFixed(2)) : null,
    notes: $('cNotes').value.trim(),
  };
  const res = await fetch('/api/watchlist', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json();
  state.watchlist = data.items || [];
  $('watchCountBadge').textContent = state.watchlist.length;
  renderWatchlist();
  $('drawerBackdrop').classList.add('hidden');
}

function exportCsv() {
  if (!state.watchlist.length) return;
  const cols = ['id', 'name', 'set', 'year', 'gdPrice', 'exPrice', 'nmPrice', 'profitEx', 'profitNm', 'notes'];
  const lines = [cols.join(',')];
  for (const w of state.watchlist) {
    lines.push(cols.map((k) => `"${String(w[k] ?? '').replace(/"/g, '""')}"`).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cardmarket_verified_flips.csv';
  a.click();
}

function init() {
  bindSliderPair('yearMin', 'yearMinNum');
  bindSliderPair('yearMax', 'yearMaxNum');
  bindSliderPair('minProfit', 'minProfitNum', 250);
  bindSliderPair('minRoi', 'minRoiNum', 500);
  bindSliderPair('minLow', 'minLowNum', 200);
  bindSliderPair('maxLow', 'maxLowNum', 1000);
  bindSliderPair('minTrend', 'minTrendNum', 500);

  ['yearMin', 'yearMax', 'yearMinNum', 'yearMaxNum', 'includeUnmapped'].forEach((id) => {
    $(id).addEventListener('input', () => renderExpansions());
  });

  document.querySelectorAll('[data-ymin]').forEach((btn) => {
    btn.onclick = () => {
      $('yearMin').value = btn.dataset.ymin;
      $('yearMinNum').value = btn.dataset.ymin;
      $('yearMax').value = btn.dataset.ymax;
      $('yearMaxNum').value = btn.dataset.ymax;
      refreshAllSliders();
      renderExpansions();
      scheduleFetch(50);
    };
  });

  document.querySelectorAll('#variantSeg .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      $('variantMode').value = btn.dataset.val;
      scheduleFetch(40);
    };
  });

  ['feePct', 'extraCost', 'resaleMode', 'excludeOutliers', 'onlyLiquid', 'includeUnmapped', 'cardSearch', 'sortBy', 'sortDir', 'pageLimit'].forEach((id) => {
    $(id).addEventListener('input', () => scheduleFetch());
    $(id).addEventListener('change', () => scheduleFetch(40));
  });
  $('englishOnlyLinks').addEventListener('change', () => renderCardsTable());

  $('expSearch').addEventListener('input', renderExpansions);
  $('btnExpNone').onclick = () => { state.selectedExpIds.clear(); renderExpansions(); scheduleFetch(40); };
  $('btnExpVis').onclick = () => {
    for (const e of visibleExpansions()) state.selectedExpIds.add(e.idExpansion);
    renderExpansions();
    scheduleFetch(40);
  };
  $('btnCatEn').onclick = () => {
    state.selectedCatalogs = new Set(['english']);
    renderCatalogChips();
    renderExpansions();
    scheduleFetch(40);
  };
  $('btnCatAll').onclick = () => {
    state.selectedCatalogs = new Set();
    renderCatalogChips();
    renderExpansions();
    scheduleFetch(40);
  };

  $('btnSync').onclick = async () => {
    await fetch('/api/sync', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ force: true }) });
    pollStatus();
  };

  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.onclick = () => {
      document.querySelectorAll('.tab-btn').forEach((x) => x.classList.remove('active'));
      b.classList.add('active');
      const isScr = b.dataset.tab === 'screener';
      $('viewScreener').classList.toggle('hidden', !isScr);
      $('viewWatchlist').classList.toggle('hidden', isScr);
    };
  });

  $('dClose').onclick = () => $('drawerBackdrop').classList.add('hidden');
  $('drawerBackdrop').onclick = (ev) => { if (ev.target === $('drawerBackdrop')) $('drawerBackdrop').classList.add('hidden'); };
  ['cGd', 'cEx', 'cNm'].forEach((id) => $(id).addEventListener('input', updateCalc));
  $('btnParseOffers').onclick = parsePastedOffers;
  $('btnSaveWatch').onclick = saveWatch;
  $('btnExportCsv').onclick = exportCsv;

  loadWatchlist();
  pollStatus();
}

init();
