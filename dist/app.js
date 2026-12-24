const $ = (id) => document.getElementById(id);

const CC_BASE = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1';
const WATCH_KEY = 'cm_restore_watchlist_v1';

const state = {
  meta: null,
  expansions: [],
  catalog: [],
  setDetailsCache: new Map(),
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

function escHtml(s) {
  return String(s || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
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
    scheduleQuery();
  });
  n.addEventListener('input', () => {
    const val = parseFloat(n.value);
    if (!Number.isNaN(val)) {
      r.value = String(maxClamp !== undefined ? Math.min(maxClamp, val) : val);
      paintSliderTrack(r);
    }
    scheduleQuery();
  });
}

function scheduleQuery(delay = 80) {
  clearTimeout(state.fetchTimer);
  state.fetchTimer = setTimeout(runQuery, delay);
}

async function bootData(bust = false) {
  const banner = $('syncBanner');
  banner.classList.remove('hidden');
  $('syncBar').style.width = '20%';
  $('syncMsg').textContent = 'Downloading Cardmarket catalog...';

  const q = bust ? `?t=${Date.now()}` : '';
  try {
    const [metaRes, expRes, catRes] = await Promise.all([
      fetch(`./data/meta.json${q}`),
      fetch(`./data/expansions.json${q}`),
      fetch(`./data/catalog.min.json${q}`),
    ]);
    if (!metaRes.ok || !expRes.ok || !catRes.ok) {
      throw new Error(`HTTP ${metaRes.status}/${expRes.status}/${catRes.status}`);
    }
    $('syncBar').style.width = '75%';
    $('syncMsg').textContent = 'Indexing cards & expansions...';

    const meta = await metaRes.json();
    const exps = await expRes.json();
    const packed = await catRes.json();

    const sets = packed.sets || [];
    const rows = packed.rows || [];
    const unpacked = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const a = rows[i];
      const s = sets[a[2]] || [];
      unpacked[i] = {
        id: a[0],
        name: a[1],
        nameLow: String(a[1] || '').toLowerCase(),
        eid: s[0] ?? -1,
        setId: s[1] || '',
        set: s[2] || '',
        setLow: String(s[2] || '').toLowerCase(),
        era: s[3] || '',
        cat: s[4] || 'other',
        year: s[5],
        date: s[6] || '',
        mapped: s[7] ? 1 : 0,
        ccId: a[3] || '',
        low: a[4],
        trend: a[5],
        avg: a[6],
        avg7: a[7],
        avg30: a[8],
        lowH: a[9],
        trendH: a[10],
        avgH: a[11],
        avg7H: a[12],
        avg30H: a[13],
      };
    }

    state.meta = meta;
    state.expansions = exps;
    state.catalog = unpacked;

    const minY = meta.minYear || 1995;
    const maxY = meta.maxYear || 2026;
    $('yearMin').min = minY; $('yearMin').max = maxY;
    $('yearMax').min = minY; $('yearMax').max = maxY;
    $('yearMinNum').min = minY; $('yearMinNum').max = maxY;
    $('yearMaxNum').min = minY; $('yearMaxNum').max = maxY;
    if (parseInt($('yearMin').value, 10) < minY) {
      $('yearMin').value = minY;
      $('yearMinNum').value = minY;
    }
    refreshAllSliders();

    const pgTime = (meta.priceGuideCreatedAt || '').slice(0, 16).replace('T', ' ');
    $('syncInfo').textContent = `${(meta.totalRecords || unpacked.length).toLocaleString()} singles · ${meta.totalExpansions || exps.length} sets · ${pgTime || 'ready'}`;

    renderCatalogChips();
    renderExpansions();
    banner.classList.add('hidden');
    runQuery();
  } catch (err) {
    $('syncBar').style.width = '100%';
    $('syncMsg').textContent = `Load error: ${err.message}`;
  }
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
      scheduleQuery(40);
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
    if (state.selectedCatalogs.size > 0 && !state.selectedCatalogs.has(e.cat ?? e.catalog)) return false;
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
      scheduleQuery(40);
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

function evalVariant(low, trend, avg, avg7, avg30, resaleMode, feePct, extraCost, excludeOutliers, onlyLiquid) {
  if (low === null || low === undefined || low <= 0) return null;
  if (onlyLiquid && (avg7 === null || avg7 === undefined || avg30 === null || avg30 === undefined)) return null;

  let resale = null;
  if (resaleMode === 'trend') resale = trend;
  else if (resaleMode === 'avg30') resale = avg30 ?? trend;
  else if (resaleMode === 'avg7') resale = avg7 ?? trend;
  else resale = (trend != null && avg30 != null) ? Math.min(trend, avg30) : (trend ?? avg30);

  if (resale === null || resale === undefined || resale <= 0) return null;
  if (excludeOutliers && avg30 != null && trend != null && trend > avg30 * 2.5) return null;

  const netSale = resale * (1 - feePct / 100);
  const profit = netSale - low - extraCost;
  const totalCost = low + extraCost;
  const roi = totalCost > 0 ? (profit / totalCost) * 100 : 0;

  return {
    buy: Math.round(low * 100) / 100,
    resale: Math.round(resale * 100) / 100,
    trend,
    avg,
    avg7,
    avg30,
    spread: Math.round((resale - low) * 100) / 100,
    profit: Math.round(profit * 100) / 100,
    roi: Math.round(roi * 10) / 10,
  };
}

function runQuery() {
  if (!state.catalog.length) return;

  const yearMin = parseInt($('yearMinNum').value || '1995', 10);
  const yearMax = parseInt($('yearMaxNum').value || '2030', 10);
  const minProfit = parseFloat($('minProfitNum').value || '0') || 0;
  const minRoi = parseFloat($('minRoiNum').value || '0') || 0;
  const minLow = parseFloat($('minLowNum').value || '0') || 0;
  const maxLow = parseFloat($('maxLowNum').value || '10000') || 10000;
  const minTrend = parseFloat($('minTrendNum').value || '0') || 0;
  const feePct = Math.max(0, Math.min(50, parseFloat($('feePct').value || '5') || 0));
  const extraCost = Math.max(0, parseFloat($('extraCost').value || '0') || 0);
  const resaleMode = $('resaleMode').value;
  const variantMode = $('variantMode').value;
  const excludeOutliers = $('excludeOutliers').checked;
  const onlyLiquid = $('onlyLiquid').checked;
  const includeUnmapped = $('includeUnmapped').checked;
  const search = $('cardSearch').value.trim().toLowerCase();
  const sortBy = $('sortBy').value;
  const desc = $('sortDir').value !== 'asc';
  const limit = parseInt($('pageLimit').value || '200', 10) || 200;

  const hasCatFilter = state.selectedCatalogs.size > 0;
  const hasExpFilter = state.selectedExpIds.size > 0;

  const hits = [];
  const cat = state.catalog;
  for (let i = 0; i < cat.length; i++) {
    const r = cat[i];
    if (!includeUnmapped && !r.mapped) continue;
    if (r.year != null) {
      if (r.year < yearMin || r.year > yearMax) continue;
    } else if (!includeUnmapped) {
      continue;
    }
    if (hasCatFilter && !state.selectedCatalogs.has(r.cat)) continue;
    if (hasExpFilter && !state.selectedExpIds.has(r.eid)) continue;
    if (search && !r.nameLow.includes(search) && !r.setLow.includes(search)) continue;

    let stdRes = null;
    let holoRes = null;
    if (variantMode === 'standard' || variantMode === 'best') {
      stdRes = evalVariant(r.low, r.trend, r.avg, r.avg7, r.avg30, resaleMode, feePct, extraCost, excludeOutliers, onlyLiquid);
    }
    if (variantMode === 'holo' || variantMode === 'best') {
      holoRes = evalVariant(r.lowH, r.trendH, r.avgH, r.avg7H, r.avg30H, resaleMode, feePct, extraCost, excludeOutliers, onlyLiquid);
    }

    let chosen = null;
    let chosenLabel = 'Normal';
    if (variantMode === 'standard') chosen = stdRes;
    else if (variantMode === 'holo') { chosen = holoRes; chosenLabel = 'Holo'; }
    else if (stdRes && holoRes) {
      if (holoRes.profit > stdRes.profit) { chosen = holoRes; chosenLabel = 'Holo'; }
      else chosen = stdRes;
    } else if (stdRes) chosen = stdRes;
    else if (holoRes) { chosen = holoRes; chosenLabel = 'Holo'; }

    if (!chosen) continue;
    if (chosen.buy < minLow || chosen.buy > maxLow) continue;
    if (chosen.resale < minTrend) continue;
    if (chosen.profit < minProfit) continue;
    if (chosen.roi < minRoi) continue;

    hits.push({
      id: r.id, name: r.name, eid: r.eid, setId: r.setId, ccId: r.ccId,
      set: r.set, era: r.era, cat: r.cat, year: r.year, date: r.date,
      variant: chosenLabel, ...chosen,
    });
  }

  const mul = desc ? -1 : 1;
  hits.sort((a, b) => {
    if (sortBy === 'name') return a.name.localeCompare(b.name) * (desc ? -1 : 1);
    let va, vb;
    if (sortBy === 'roi') { va = a.roi; vb = b.roi; }
    else if (sortBy === 'spread') { va = a.spread; vb = b.spread; }
    else if (sortBy === 'resale') { va = a.resale; vb = b.resale; }
    else if (sortBy === 'buy') { va = a.buy; vb = b.buy; }
    else if (sortBy === 'year') {
      va = a.year ?? (desc ? -1 : 9999);
      vb = b.year ?? (desc ? -1 : 9999);
    } else { va = a.profit; vb = b.profit; }
    return (va - vb) * mul;
  });

  state.totalHits = hits.length;
  state.items = hits.slice(0, limit);
  $('hitCountBadge').textContent = state.totalHits.toLocaleString();
  updateKpis();
  renderCardsTable();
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

  const topBars = items.slice(0, 16);
  const maxLog = Math.max(...topBars.map((x) => Math.log10(Math.max(1, x.profit) + 1)), 0.5);
  $('kpiBars').innerHTML = topBars
    .map((x) => {
      const h = Math.max(16, Math.round((Math.log10(Math.max(1, x.profit) + 1) / maxLog) * 100));
      return `<div class="bar-col" style="height:${h}%" title="${escHtml(x.name)}: +${fmtEur(x.profit)}"></div>`;
    })
    .join('');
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
    const mStats = `Low ${fmtEur(c.buy)} · Resale ${fmtEur(c.resale)} · ${c.year || '?'}`;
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
      <td class="r" data-mstats="${escHtml(mStats)}">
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

  if (card.setId) {
    try {
      let setData = state.setDetailsCache.get(card.setId);
      if (!setData) {
        const res = await fetch(`${CC_BASE}/sets/${card.setId}.json`);
        if (res.ok) {
          setData = await res.json();
          state.setDetailsCache.set(card.setId, setData);
        }
      }
      if (setData && Array.isArray(setData.cards)) {
        let cinfo = card.ccId ? setData.cards.find((x) => String(x.id || '') === String(card.ccId)) : null;
        if (!cinfo) {
          const baseQ = parsed.base.toLowerCase();
          const matches = setData.cards.filter((x) => (x.name || '').trim().toLowerCase() === baseQ || (x.englishName || '').trim().toLowerCase() === baseQ);
          if (matches.length) {
            cinfo = matches.sort((a, b) => {
              const sa = ((a.rarity || '').toLowerCase().includes('secret') ? 2 : 0) + ((a.rarity || '').toLowerCase().includes('holo') ? 1 : 0);
              const sb = ((b.rarity || '').toLowerCase().includes('secret') ? 2 : 0) + ((b.rarity || '').toLowerCase().includes('holo') ? 1 : 0);
              return sb - sa;
            })[0];
          }
        }
        if (cinfo) {
          const numObj = cinfo.number;
          const numStr = (typeof numObj === 'object' && numObj) ? (numObj.printed || numObj.short || cinfo.id) : (numObj || cinfo.id);
          if (cinfo.rarity || numStr) {
            $('dSub').textContent = `${card.set} #${numStr} · ${cinfo.rarity || ''} · ${card.year || '?'}`;
          }
          const picId = cinfo.picture?.front?.image || cinfo.picture?.image || (typeof cinfo.picture === 'string' ? cinfo.picture : null);
          if (picId) {
            $('dImg').src = `https://img.cardcorpus.com/s1/480/${picId}.avif`;
            $('dImg').onload = () => {
              $('dImg').classList.remove('hidden');
              $('dNoImg').classList.add('hidden');
            };
          }
        }
      }
    } catch (e) {}
  }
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

function parseEuro(text) {
  if (!text) return null;
  const cleaned = text.replace(/\u00a0/g, ' ').replace(/EUR|€/gi, '').trim();
  const m = cleaned.match(/(\d[\d\s.,]*)/);
  if (!m) return null;
  let num = m[1].replace(/\s+/g, '');
  if (num.includes(',') && num.includes('.')) {
    num = num.lastIndexOf(',') > num.lastIndexOf('.')
      ? num.replace(/\./g, '').replace(',', '.')
      : num.replace(/,/g, '');
  } else if (num.includes(',')) {
    const parts = num.split(',');
    num = parts[parts.length - 1].length <= 2 ? num.replace(',', '.') : num.replace(/,/g, '');
  }
  const v = parseFloat(num);
  return (!Number.isNaN(v) && v > 0 && v < 1000000) ? Math.round(v * 100) / 100 : null;
}

function parseCardmarketOffersLocal(rawText) {
  const condAliases = [
    ['NM', ['near mint', 'nm']],
    ['EX', ['excellent', 'ex']],
    ['GD', ['good', 'gd']],
    ['LP', ['light played', 'lightly played', 'lp']],
    ['PL', ['played', 'pl']],
    ['PO', ['poor', 'po']],
    ['MT', ['mint', 'mt']],
  ];
  const buckets = { NM: [], EX: [], GD: [], LP: [], PL: [], PO: [], MT: [] };

  const matchCond = (chunk) => {
    const low = String(chunk || '').toLowerCase().replace(/\s+/g, ' ').trim();
    for (const [code, aliases] of condAliases) {
      for (const a of aliases) {
        const re = new RegExp(`(?<![a-z])${a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![a-z])`);
        if (re.test(low)) return code;
      }
    }
    return null;
  };

  if (rawText.includes('<') && rawText.includes('>')) {
    const doc = new DOMParser().parseFromString(rawText, 'text/html');
    const rows = doc.querySelectorAll('.table-body .row, .article-row, tr');
    rows.forEach((row) => {
      const txt = row.textContent || '';
      if (!/€|\beur\b/i.test(txt)) return;
      const condEl = row.querySelector('.product-condition, [data-original-title], .badge');
      const condTxt = condEl
        ? [condEl.textContent, condEl.getAttribute('data-original-title'), condEl.getAttribute('title')].filter(Boolean).join(' ')
        : '';
      const code = matchCond(condTxt) || matchCond(txt);
      const priceEl = row.querySelector('.price-container, .color-primary, td.col_price');
      let pVal = priceEl ? parseEuro(priceEl.textContent) : null;
      if (pVal === null) {
        const m = txt.match(/(\d[\d.,]*\s*€|€\s*\d[\d.,]*)/);
        if (m) pVal = parseEuro(m[0]);
      }
      if (code && pVal !== null) buckets[code].push(pVal);
    });
  }

  if (!Object.values(buckets).some((arr) => arr.length > 0)) {
    const lines = rawText.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const priceRe = /(?:€\s*\d[\d.]*(?:[.,]\d{2})?|\d[\d.]*[.,]\d{2}\s*€)/;
    const hasPrice = lines.map((ln) => priceRe.test(ln) || ln.includes('€'));
    for (let i = 0; i < lines.length; i++) {
      if (!hasPrice[i]) continue;
      const m = lines[i].match(priceRe);
      const val = m ? parseEuro(m[0]) : null;
      if (val === null) continue;
      let code = matchCond(lines[i]);
      if (!code) {
        for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
          if (hasPrice[j]) break;
          code = matchCond(lines[j]);
          if (code) break;
        }
      }
      if (code) buckets[code].push(val);
    }
  }

  const lowest = {};
  const counts = {};
  for (const k of Object.keys(buckets)) {
    lowest[k] = buckets[k].length ? Math.round(Math.min(...buckets[k]) * 100) / 100 : null;
    counts[k] = buckets[k].length;
  }
  return { lowest, counts };
}

function parsePastedOffers() {
  const text = $('pasteOffers').value.trim();
  if (!text) return;
  const data = parseCardmarketOffersLocal(text);
  const low = data.lowest || {};
  const cnt = data.counts || {};
  if (low.GD) $('cGd').value = low.GD;
  if (low.EX) $('cEx').value = low.EX;
  if (low.NM) $('cNm').value = low.NM;
  updateCalc();
  const parts = ['GD', 'EX', 'NM', 'LP', 'PL'].filter((k) => low[k]).map((k) => `${k}: ${fmtEur(low[k])} (${cnt[k]})`);
  $('parseStatus').textContent = parts.length ? parts.join(' · ') : 'No condition + € prices detected';
}

function loadWatchlist() {
  try {
    const raw = localStorage.getItem(WATCH_KEY);
    state.watchlist = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(state.watchlist)) state.watchlist = [];
  } catch (e) {
    state.watchlist = [];
  }
  $('watchCountBadge').textContent = state.watchlist.length;
  renderWatchlist();
}

function persistWatchlist() {
  try {
    localStorage.setItem(WATCH_KEY, JSON.stringify(state.watchlist));
  } catch (e) {}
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
    tr.querySelector('[data-del]').onclick = () => {
      state.watchlist = state.watchlist.filter((x) => x.id !== w.id);
      persistWatchlist();
    };
    tbody.appendChild(tr);
  }
}

function saveWatch() {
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
  state.watchlist = [payload, ...state.watchlist.filter((x) => x.id !== c.id)];
  persistWatchlist();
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

function toggleMobileFilters(open) {
  if (open) $('sidebar').scrollTop = 0;
  $('sidebar').classList.toggle('open', open);
  $('sidebarBackdrop').classList.toggle('hidden', !open);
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
      scheduleQuery(20);
    };
  });

  document.querySelectorAll('#variantSeg .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      $('variantMode').value = btn.dataset.val;
      scheduleQuery(20);
    };
  });

  ['feePct', 'extraCost', 'resaleMode', 'excludeOutliers', 'onlyLiquid', 'includeUnmapped', 'cardSearch', 'sortBy', 'sortDir', 'pageLimit'].forEach((id) => {
    $(id).addEventListener('input', () => scheduleQuery());
    $(id).addEventListener('change', () => scheduleQuery(20));
  });
  $('englishOnlyLinks').addEventListener('change', () => renderCardsTable());

  $('expSearch').addEventListener('input', renderExpansions);
  $('btnExpNone').onclick = () => { state.selectedExpIds.clear(); renderExpansions(); scheduleQuery(20); };
  $('btnExpVis').onclick = () => {
    for (const e of visibleExpansions()) state.selectedExpIds.add(e.idExpansion);
    renderExpansions();
    scheduleQuery(20);
  };
  $('btnCatEn').onclick = () => {
    state.selectedCatalogs = new Set(['english']);
    renderCatalogChips();
    renderExpansions();
    scheduleQuery(20);
  };
  $('btnCatAll').onclick = () => {
    state.selectedCatalogs = new Set();
    renderCatalogChips();
    renderExpansions();
    scheduleQuery(20);
  };

  $('btnReloadData').onclick = () => bootData(true);
  $('btnMobileFilters').onclick = () => toggleMobileFilters(true);
  $('btnCloseFilters').onclick = () => toggleMobileFilters(false);
  $('sidebarBackdrop').onclick = () => toggleMobileFilters(false);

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
  bootData(false);
}

init();
