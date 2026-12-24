const $ = (id) => document.getElementById(id);

const CC_BASE = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1';
const WATCH_KEY = 'cm_restore_watchlist_v2';
const WATCH_V1_KEY = 'cm_restore_watchlist_v1';
const FILTER_KEY = 'cm_screener_filters_v1';
const IDB_NAME = 'cm_screener_db';
const IDB_STORE = 'kv';
const IDB_BUNDLE_KEY = 'catalog_bundle_v1';
const COND_MAP = {
  '1': { code: 'MT', label: 'Mint' },
  '2': { code: 'NM', label: 'Near Mint' },
  '3': { code: 'EX', label: 'Excellent' },
  '4': { code: 'GD', label: 'Good' },
  '5': { code: 'LP', label: 'Light Played' },
  '6': { code: 'PL', label: 'Played' },
  '7': { code: 'PO', label: 'Poor' },
};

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
  parsedBuckets: {},
  storageWarned: false,
  fetchTimer: null,
};

function notify(title, msg = '', opts = {}) {
  const host = $('toastHost');
  if (!host) return;
  const type = opts.type || 'info';
  const duration = opts.duration !== undefined ? opts.duration : (type === 'err' ? 0 : 4200);
  if (opts.key) {
    const prev = host.querySelector(`[data-tkey="${CSS.escape(opts.key)}"]`);
    if (prev) prev.remove();
  }
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  if (opts.key) el.dataset.tkey = opts.key;
  el.innerHTML = `
    <span class="toast-dot"></span>
    <div class="toast-body">
      <div class="toast-title">${escHtml(title)}</div>
      ${msg ? `<div class="toast-msg">${escHtml(msg)}</div>` : ''}
    </div>
    <div class="toast-acts">
      ${opts.actionLabel ? `<button type="button" class="toast-btn">${escHtml(opts.actionLabel)}</button>` : ''}
      <button type="button" class="toast-close" aria-label="Dismiss">&times;</button>
    </div>
  `;
  const close = () => { if (el.parentNode) el.remove(); };
  el.querySelector('.toast-close').onclick = close;
  if (opts.actionLabel && typeof opts.onAction === 'function') {
    el.querySelector('.toast-btn').onclick = () => { close(); opts.onAction(); };
  }
  host.appendChild(el);
  while (host.children.length > 4) host.firstElementChild.remove();
  if (duration > 0) setTimeout(close, duration);
}

function safeStorageGet(key) {
  try {
    return localStorage.getItem(key);
  } catch (e) {
    return null;
  }
}

function safeStorageSet(key, val) {
  try {
    localStorage.setItem(key, val);
    return true;
  } catch (e) {
    if (!state.storageWarned) {
      state.storageWarned = true;
      notify('Storage restricted', 'Private browsing/quota blocked localStorage; changes stay in memory this session.', { type: 'warn', key: 'storage' });
    }
    return false;
  }
}

function openCacheDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new Error('IndexedDB unavailable'));
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open error'));
  });
}

async function idbGetBundle() {
  try {
    const db = await openCacheDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const r = tx.objectStore(IDB_STORE).get(IDB_BUNDLE_KEY);
      r.onsuccess = () => resolve(r.result || null);
      r.onerror = () => resolve(null);
    });
  } catch (e) {
    return null;
  }
}

async function idbSaveBundle(bundle) {
  try {
    const db = await openCacheDb();
    await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(bundle, IDB_BUNDLE_KEY);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  } catch (e) {}
}

async function fetchJsonWithRetry(url, { tries = 3, timeoutMs = 15000 } = {}) {
  let lastErr = null;
  for (let i = 0; i < tries; i++) {
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!res.ok) throw new Error(`HTTP ${res.status} on ${url.split('?')[0]}`);
      return await res.json();
    } catch (err) {
      lastErr = err && err.name === 'AbortError' ? new Error(`Request timeout (${Math.round(timeoutMs / 1000)}s)`) : err;
      if (i + 1 < tries) await new Promise((r) => setTimeout(r, 600 * (i + 1)));
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr || new Error('Network request failed');
}

function getCondInfo(elId, fallbackVal) {
  const val = $(elId)?.value || fallbackVal;
  return { val, ...(COND_MAP[val] || COND_MAP['4']) };
}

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

function applyCatalogBundle(meta, exps, packed) {
  if (!packed || !Array.isArray(packed.rows) || !packed.rows.length || !Array.isArray(exps)) {
    throw new Error('Catalog data invalid or empty');
  }
  const sets = packed.sets || [];
  const rows = packed.rows;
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

  state.meta = meta || {};
  state.expansions = exps;
  state.catalog = unpacked;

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
  $('syncInfo').textContent = `${(state.meta.totalRecords || unpacked.length).toLocaleString()} singles · ${state.meta.totalExpansions || exps.length} sets · ${pgTime || 'ready'}`;

  renderCatalogChips();
  renderExpansions();
  runQuery();
}

async function bootData(bust = false) {
  const banner = $('syncBanner');
  banner.classList.remove('hidden');
  $('syncBar').style.width = '20%';
  $('syncMsg').textContent = bust ? 'Reloading Cardmarket catalog...' : 'Downloading Cardmarket catalog...';

  const q = bust ? `?t=${Date.now()}` : '';
  try {
    const [meta, exps, packed] = await Promise.all([
      fetchJsonWithRetry(`./data/meta.json${q}`, { tries: 3, timeoutMs: 10000 }),
      fetchJsonWithRetry(`./data/expansions.json${q}`, { tries: 3, timeoutMs: 12000 }),
      fetchJsonWithRetry(`./data/catalog.min.json${q}`, { tries: 3, timeoutMs: 25000 }),
    ]);
    $('syncBar').style.width = '78%';
    $('syncMsg').textContent = 'Indexing cards & expansions...';

    applyCatalogBundle(meta, exps, packed);
    idbSaveBundle({ meta, exps, packed, savedAt: Date.now() });
    banner.classList.add('hidden');

    if (bust) {
      notify('Catalog reloaded', `${state.catalog.length.toLocaleString()} singles updated.`, { type: 'ok', key: 'boot' });
    } else {
      notify('Catalog ready', `${state.catalog.length.toLocaleString()} singles loaded.`, { type: 'ok', duration: 2800, key: 'boot' });
    }
  } catch (err) {
    const cached = await idbGetBundle();
    if (cached && cached.packed && Array.isArray(cached.packed.rows) && cached.packed.rows.length) {
      try {
        applyCatalogBundle(cached.meta, cached.exps, cached.packed);
        banner.classList.add('hidden');
        const pgTime = (cached.meta?.priceGuideCreatedAt || '').slice(0, 16).replace('T', ' ');
        notify('Network failed — offline cache loaded', `${err.message}. Using snapshot ${pgTime || 'cached'}.`, {
          type: 'warn',
          duration: 0,
          key: 'boot',
          actionLabel: 'Retry',
          onAction: () => bootData(true),
        });
        return;
      } catch (cacheErr) {}
    }

    $('syncBar').style.width = '100%';
    $('syncMsg').textContent = `Load error: ${err.message}`;
    $('cardsBody').innerHTML = `<tr><td colspan="9" class="empty">Failed to load catalog (${escHtml(err.message)}). <button type="button" class="cond-link verify-btn" id="btnRetryLoad">Retry</button></td></tr>`;
    const rbtn = $('btnRetryLoad');
    if (rbtn) rbtn.onclick = () => bootData(true);
    notify('Catalog load failed', err.message, {
      type: 'err',
      key: 'boot',
      actionLabel: 'Retry',
      onAction: () => bootData(true),
    });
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
    const yMin = parseInt($('yearMinNum').value || '1995', 10);
    const yMax = parseInt($('yearMaxNum').value || '2030', 10);
    const lMin = parseFloat($('minLowNum').value || '0') || 0;
    const lMax = parseFloat($('maxLowNum').value || '10000') || 10000;
    const hint = (yMin > yMax) ? 'Year Min is greater than Year Max. ' : (lMin > lMax ? 'Buy Min exceeds Buy Max. ' : '');
    tbody.innerHTML = `<tr><td colspan="9" class="empty">${escHtml(hint)}No cards match these sliders. <button type="button" class="cond-link verify-btn" id="btnResetInline">Reset Filters</button></td></tr>`;
    const rbtn = $('btnResetInline');
    if (rbtn) rbtn.onclick = resetFilters;
    return;
  }

  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');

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
            <a class="card-main" href="${cmUrl(c.id, '')}" target="_blank" rel="noopener" style="text-decoration:none" title="Open on Cardmarket">${escHtml(parsed.base)}</a>
            ${isHolo ? '<span class="var-pill holo">Holo</span>' : ''}
          </div>
          ${parsed.tags ? `<div class="card-tags">${escHtml(parsed.tags)}</div>` : ''}
        </div>
      </td>
      <td>${escHtml(c.set)}</td>
      <td class="r muted">${c.year || '-'}</td>
      <td class="r">${fmtEur(c.buy)}</td>
      <td class="r">${fmtEur(c.resale)}</td>
      <td class="r muted avg-stack"><div>${fmtEur(c.avg7)}</div><div>${fmtEur(c.avg30)}</div></td>
      <td class="r profit-num">+${fmtEur(c.profit)}</td>
      <td class="r roi-num">${c.roi.toFixed(1)}%</td>
      <td class="r" data-mstats="${escHtml(mStats)}">
        <div class="act-group">
          <a class="cond-link buy-act" href="${cmUrl(c.id, buyInfo.val)}" target="_blank" rel="noopener" title="Buy ${buyInfo.label} on Cardmarket">Buy ${buyInfo.code}</a>
          <a class="cond-link sell-act" href="${cmUrl(c.id, sellInfo.val)}" target="_blank" rel="noopener" title="Sell ${sellInfo.label} on Cardmarket">Sell ${sellInfo.code}</a>
          <a class="cond-link cm-act" href="${cmUrl(c.id, '')}" target="_blank" rel="noopener" title="Official Cardmarket page">Cardmarket ↗</a>
          <button class="cond-link verify-btn" data-verify="${c.id}">Verify</button>
        </div>
      </td>
    `;
    tr.querySelector('[data-verify]').onclick = () => openDrawer(c);
    frag.appendChild(tr);
  }
  tbody.appendChild(frag);
}

function syncDrawerConditionUi() {
  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');
  $('cBuyLbl').textContent = `Buy ${buyInfo.code} · ${buyInfo.label} (€)`;
  $('cSellLbl').textContent = `Sell ${sellInfo.code} · ${sellInfo.label} (€)`;

  if (state.activeCard) {
    const id = state.activeCard.id;
    $('dLinks').innerHTML = `
      <a class="cond-link cm-act" href="${cmUrl(id, '')}" target="_blank" rel="noopener">Official Cardmarket Page ↗</a>
      <a class="cond-link buy-act" href="${cmUrl(id, buyInfo.val)}" target="_blank" rel="noopener">Buy ${buyInfo.code} (${buyInfo.label})</a>
      <a class="cond-link sell-act" href="${cmUrl(id, sellInfo.val)}" target="_blank" rel="noopener">Sell ${sellInfo.code} (${sellInfo.label})</a>
    `;
    if (state.parsedBuckets[buyInfo.code] != null) $('cBuy').value = state.parsedBuckets[buyInfo.code];
    if (state.parsedBuckets[sellInfo.code] != null) $('cSell').value = state.parsedBuckets[sellInfo.code];
  }
  updateCalc();
}

async function openDrawer(card) {
  state.activeCard = card;
  state.parsedBuckets = {};
  $('drawerBackdrop').classList.remove('hidden');
  const parsed = splitCardName(card.name);
  $('dTitle').textContent = `${parsed.base}${card.variant === 'Holo' ? ' (Holo)' : ''}`;
  $('dSub').textContent = `${card.set} · ${card.year || '?'} · idProduct=${card.id}`;
  $('dImg').classList.add('hidden');
  $('dNoImg').classList.remove('hidden');
  $('pasteOffers').value = '';
  $('parseStatus').textContent = '';
  $('cCondBadges').innerHTML = '';

  $('dMetrics').innerHTML = `
    <div class="metric-box"><div class="lbl">Low</div><div class="val">${fmtEur(card.buy)}</div></div>
    <div class="metric-box"><div class="lbl">Trend</div><div class="val">${fmtEur(card.trend)}</div></div>
    <div class="metric-box"><div class="lbl">Avg 30d</div><div class="val">${fmtEur(card.avg30)}</div></div>
    <div class="metric-box"><div class="lbl">Avg 7d</div><div class="val">${fmtEur(card.avg7)}</div></div>
    <div class="metric-box"><div class="lbl">Est. Profit</div><div class="val">+${fmtEur(card.profit)}</div></div>
    <div class="metric-box"><div class="lbl">Est. ROI</div><div class="val blue-txt">${card.roi.toFixed(1)}%</div></div>
  `;

  const existing = state.watchlist.find((w) => w.id === card.id);
  $('cBuy').value = existing?.buyPrice ?? card.buy;
  $('cSell').value = existing?.sellPrice ?? card.resale;
  $('cNotes').value = existing?.notes ?? '';
  syncDrawerConditionUi();

  if (card.setId) {
    try {
      let setData = state.setDetailsCache.get(card.setId);
      if (!setData) {
        setData = await fetchJsonWithRetry(`${CC_BASE}/sets/${card.setId}.json`, { tries: 2, timeoutMs: 8000 });
        state.setDetailsCache.set(card.setId, setData);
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
            const img = $('dImg');
            img.onload = () => {
              if (state.activeCard && state.activeCard.id === card.id) {
                img.classList.remove('hidden');
                $('dNoImg').classList.add('hidden');
              }
            };
            img.onerror = () => {
              img.classList.add('hidden');
              $('dNoImg').classList.remove('hidden');
            };
            img.src = `https://img.cardcorpus.com/s1/480/${picId}.avif`;
          }
        }
      }
    } catch (e) {
      notify('Art lookup unavailable', `${e.message}. Metrics and Cardmarket links still work.`, { type: 'warn', duration: 3500, key: 'art' });
    }
  }
}

function updateCalc() {
  const buy = parseFloat($('cBuy').value) || 0;
  const sell = parseFloat($('cSell').value) || 0;
  const fee = parseFloat($('feePct').value) || 0;
  const extra = parseFloat($('extraCost').value) || 0;
  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');

  const cost = buy + extra;
  const netProfit = sell > 0 && buy > 0 ? sell * (1 - fee / 100) - cost : null;
  const roi = netProfit !== null && cost > 0 ? (netProfit / cost) * 100 : null;
  const rawGap = sell > 0 && buy > 0 ? sell - buy : null;

  $('cSummary').innerHTML = `
    <div>
      <div class="muted small-txt">${buyInfo.code} &rarr; ${sellInfo.code} Net Profit</div>
      <div class="profit-num"><strong>${netProfit !== null ? fmtEur(netProfit) : '-'}</strong> ${roi !== null ? `<span class="blue-txt">(${roi.toFixed(1)}%)</span>` : ''}</div>
    </div>
    <div>
      <div class="muted small-txt">Gross Margin (${buyInfo.code} vs ${sellInfo.code})</div>
      <div class="profit-num"><strong>${rawGap !== null ? fmtEur(rawGap) : '-'}</strong> <span class="muted">after ${fee}% + €${extra.toFixed(2)}</span></div>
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
  if (!text) {
    notify('Nothing to extract', 'Paste Cardmarket offers text or HTML first.', { type: 'warn', key: 'parse' });
    return;
  }
  const data = parseCardmarketOffersLocal(text);
  const low = data.lowest || {};
  const cnt = data.counts || {};
  state.parsedBuckets = low;

  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');
  if (low[buyInfo.code] != null) $('cBuy').value = low[buyInfo.code];
  if (low[sellInfo.code] != null) $('cSell').value = low[sellInfo.code];
  updateCalc();

  const order = ['PO', 'PL', 'LP', 'GD', 'EX', 'NM', 'MT'];
  const badges = order.filter((k) => low[k] != null);
  $('cCondBadges').innerHTML = badges
    .map((k) => `<span class="var-pill">${k}: ${fmtEur(low[k])} (${cnt[k]})</span>`)
    .join('');
  if (badges.length) {
    const summary = `Extracted ${badges.length} states (${buyInfo.code}/${sellInfo.code} applied)`;
    $('parseStatus').textContent = summary;
    notify('Condition prices extracted', badges.map((k) => `${k} ${fmtEur(low[k])}`).join(' · '), { type: 'ok', duration: 3200, key: 'parse' });
  } else {
    $('parseStatus').textContent = 'No condition + € prices detected';
    notify('Extraction failed', 'No Cardmarket conditions (GD/EX/NM/etc.) + € prices found in pasted text.', { type: 'err', duration: 5000, key: 'parse' });
  }
}

function loadWatchlist() {
  try {
    let raw = safeStorageGet(WATCH_KEY);
    if (!raw) raw = safeStorageGet(WATCH_V1_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    state.watchlist = Array.isArray(parsed) ? parsed.map((w) => {
      if (w.buyPrice !== undefined) return w;
      const bp = w.gdPrice ?? 0;
      const sp = w.nmPrice ?? w.exPrice ?? 0;
      const pr = w.profitNm ?? w.profitEx ?? null;
      return { id: w.id, name: w.name, set: w.set, year: w.year, buyCond: 'GD', sellCond: w.nmPrice ? 'NM' : 'EX', buyPrice: bp, sellPrice: sp, profit: pr, roi: null, notes: w.notes || '' };
    }) : [];
  } catch (e) {
    state.watchlist = [];
    notify('Watchlist load error', 'Stored watchlist JSON was invalid and reset.', { type: 'err', key: 'watch' });
  }
  $('watchCountBadge').textContent = state.watchlist.length;
  renderWatchlist();
}

function persistWatchlist() {
  safeStorageSet(WATCH_KEY, JSON.stringify(state.watchlist));
  $('watchCountBadge').textContent = state.watchlist.length;
  renderWatchlist();
}

function renderWatchlist() {
  const tbody = $('watchBody');
  if (!state.watchlist.length) {
    tbody.innerHTML = '<tr><td colspan="8" class="empty">No verified cards saved yet.</td></tr>';
    return;
  }
  tbody.innerHTML = '';
  for (const w of state.watchlist) {
    const tr = document.createElement('tr');
    const bCode = w.buyCond || 'GD';
    const sCode = w.sellCond || 'NM';
    const bCodeId = Object.keys(COND_MAP).find((k) => COND_MAP[k].code === bCode) || '4';
    const sCodeId = Object.keys(COND_MAP).find((k) => COND_MAP[k].code === sCode) || '2';
    tr.innerHTML = `
      <td><a class="cond-link cm-act" href="${cmUrl(w.id, '')}" target="_blank" rel="noopener">${escHtml(splitCardName(w.name).base)}</a></td>
      <td>${escHtml(w.set)} <span class="muted">(${w.year || '?'})</span></td>
      <td class="r"><a class="cond-link buy-act" href="${cmUrl(w.id, bCodeId)}" target="_blank" rel="noopener">${bCode} ${fmtEur(w.buyPrice)}</a></td>
      <td class="r"><a class="cond-link sell-act" href="${cmUrl(w.id, sCodeId)}" target="_blank" rel="noopener">${sCode} ${fmtEur(w.sellPrice)}</a></td>
      <td class="r profit-num">${fmtEur(w.profit)}</td>
      <td class="r roi-num">${w.roi != null ? w.roi.toFixed(1) + '%' : '-'}</td>
      <td class="muted">${escHtml(w.notes)}</td>
      <td class="r">
        <div class="act-group">
          <a class="cond-link cm-act" href="${cmUrl(w.id, '')}" target="_blank" rel="noopener">Cardmarket ↗</a>
          <button class="cond-link" data-del="${w.id}">Remove</button>
        </div>
      </td>
    `;
    tr.querySelector('[data-del]').onclick = () => {
      state.watchlist = state.watchlist.filter((x) => x.id !== w.id);
      persistWatchlist();
      notify('Removed from Watchlist', splitCardName(w.name).base, { type: 'info', duration: 2500, key: 'watch' });
    };
    tbody.appendChild(tr);
  }
}

function saveWatch() {
  const c = state.activeCard;
  if (!c) return;
  const buy = parseFloat($('cBuy').value);
  const sell = parseFloat($('cSell').value);
  if (Number.isNaN(buy) || Number.isNaN(sell) || buy <= 0 || sell <= 0) {
    notify('Invalid Buy / Sell price', 'Enter positive Buy and Sell prices before saving.', { type: 'err', key: 'save' });
    return;
  }
  const fee = parseFloat($('feePct').value) || 0;
  const extra = parseFloat($('extraCost').value) || 0;
  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');
  const cost = buy + extra;
  const profit = Number((sell * (1 - fee / 100) - cost).toFixed(2));
  const roi = cost > 0 ? Number(((profit / cost) * 100).toFixed(1)) : null;
  const payload = {
    id: c.id,
    name: c.name,
    set: c.set,
    year: c.year,
    buyCond: buyInfo.code,
    sellCond: sellInfo.code,
    buyPrice: buy,
    sellPrice: sell,
    profit,
    roi,
    notes: $('cNotes').value.trim(),
  };
  state.watchlist = [payload, ...state.watchlist.filter((x) => x.id !== c.id)];
  persistWatchlist();
  $('drawerBackdrop').classList.add('hidden');
  notify('Saved to Watchlist', `${splitCardName(c.name).base} (${buyInfo.code} → ${sellInfo.code}: ${profit >= 0 ? '+' : ''}${fmtEur(profit)})`, { type: 'ok', key: 'save' });
}

function exportCsv() {
  if (!state.watchlist.length) {
    notify('Watchlist empty', 'Save at least one verified flip before exporting.', { type: 'warn', key: 'csv' });
    return;
  }
  const cols = ['id', 'name', 'set', 'year', 'buyCond', 'buyPrice', 'sellCond', 'sellPrice', 'profit', 'roi', 'notes'];
  const lines = [cols.join(',')];
  for (const w of state.watchlist) {
    lines.push(cols.map((k) => `"${String(w[k] ?? '').replace(/"/g, '""')}"`).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cardmarket_verified_flips.csv';
  a.click();
  notify('CSV exported', `${state.watchlist.length} verified flip(s) downloaded.`, { type: 'ok', duration: 2800, key: 'csv' });
}

function saveFilters() {
  const obj = {
    yearMin: $('yearMinNum').value,
    yearMax: $('yearMaxNum').value,
    minProfit: $('minProfitNum').value,
    minRoi: $('minRoiNum').value,
    minLow: $('minLowNum').value,
    maxLow: $('maxLowNum').value,
    minTrend: $('minTrendNum').value,
    feePct: $('feePct').value,
    extraCost: $('extraCost').value,
    resaleMode: $('resaleMode').value,
    variantMode: $('variantMode').value,
    buyCond: $('buyCond').value,
    sellCond: $('sellCond').value,
    excludeOutliers: $('excludeOutliers').checked,
    onlyLiquid: $('onlyLiquid').checked,
    englishOnlyLinks: $('englishOnlyLinks').checked,
    includeUnmapped: $('includeUnmapped').checked,
    sortBy: $('sortBy').value,
    sortDir: $('sortDir').value,
    pageLimit: $('pageLimit').value,
    catalogs: Array.from(state.selectedCatalogs),
  };
  safeStorageSet(FILTER_KEY, JSON.stringify(obj));
}

function restoreFilters() {
  try {
    const raw = safeStorageGet(FILTER_KEY);
    if (!raw) return;
    const obj = JSON.parse(raw);
    if (!obj || typeof obj !== 'object') return;
    const pairs = [
      ['yearMin', 'yearMinNum', obj.yearMin],
      ['yearMax', 'yearMaxNum', obj.yearMax],
      ['minProfit', 'minProfitNum', obj.minProfit],
      ['minRoi', 'minRoiNum', obj.minRoi],
      ['minLow', 'minLowNum', obj.minLow],
      ['maxLow', 'maxLowNum', obj.maxLow],
      ['minTrend', 'minTrendNum', obj.minTrend],
    ];
    for (const [rid, nid, val] of pairs) {
      if (val != null && val !== '') { $(rid).value = val; $(nid).value = val; }
    }
    if (obj.feePct != null) $('feePct').value = obj.feePct;
    if (obj.extraCost != null) $('extraCost').value = obj.extraCost;
    if (obj.resaleMode) $('resaleMode').value = obj.resaleMode;
    if (obj.variantMode) {
      $('variantMode').value = obj.variantMode;
      document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => {
        x.classList.toggle('active', x.dataset.val === obj.variantMode);
      });
    }
    if (obj.buyCond) $('buyCond').value = obj.buyCond;
    if (obj.sellCond) $('sellCond').value = obj.sellCond;
    if (typeof obj.excludeOutliers === 'boolean') $('excludeOutliers').checked = obj.excludeOutliers;
    if (typeof obj.onlyLiquid === 'boolean') $('onlyLiquid').checked = obj.onlyLiquid;
    if (typeof obj.englishOnlyLinks === 'boolean') $('englishOnlyLinks').checked = obj.englishOnlyLinks;
    if (typeof obj.includeUnmapped === 'boolean') $('includeUnmapped').checked = obj.includeUnmapped;
    if (obj.sortBy) $('sortBy').value = obj.sortBy;
    if (obj.sortDir) $('sortDir').value = obj.sortDir;
    if (obj.pageLimit) $('pageLimit').value = obj.pageLimit;
    if (Array.isArray(obj.catalogs)) state.selectedCatalogs = new Set(obj.catalogs);
    refreshAllSliders();
  } catch (e) {}
}

function resetFilters() {
  const defaults = [
    ['yearMin', 'yearMinNum', '1995'],
    ['yearMax', 'yearMaxNum', '2010'],
    ['minProfit', 'minProfitNum', '10'],
    ['minRoi', 'minRoiNum', '35'],
    ['minLow', 'minLowNum', '2'],
    ['maxLow', 'maxLowNum', '200'],
    ['minTrend', 'minTrendNum', '15'],
  ];
  for (const [rid, nid, v] of defaults) { $(rid).value = v; $(nid).value = v; }
  $('feePct').value = '5.0';
  $('extraCost').value = '2.5';
  $('resaleMode').value = 'conservative';
  $('variantMode').value = 'standard';
  document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => x.classList.toggle('active', x.dataset.val === 'standard'));
  $('buyCond').value = '4';
  $('sellCond').value = '2';
  $('excludeOutliers').checked = true;
  $('onlyLiquid').checked = true;
  $('englishOnlyLinks').checked = true;
  $('includeUnmapped').checked = false;
  $('cardSearch').value = '';
  $('expSearch').value = '';
  $('sortBy').value = 'profit';
  $('sortDir').value = 'desc';
  $('pageLimit').value = '200';
  state.selectedCatalogs = new Set(['english']);
  state.selectedExpIds.clear();
  refreshAllSliders();
  renderCatalogChips();
  renderExpansions();
  saveFilters();
  runQuery();
  notify('Filters reset', 'Restored default era and profit sliders.', { type: 'info', duration: 2500, key: 'reset' });
}

function toggleMobileFilters(open) {
  if (open) $('sidebar').scrollTop = 0;
  $('sidebar').classList.toggle('open', open);
  $('sidebarBackdrop').classList.toggle('hidden', !open);
}

function init() {
  window.addEventListener('error', (ev) => {
    notify('Runtime error', ev.message || 'Unexpected script failure.', { type: 'err', key: 'runtime' });
  });
  window.addEventListener('unhandledrejection', (ev) => {
    const msg = ev.reason?.message || String(ev.reason || 'Async operation failed');
    notify('Request failed', msg, { type: 'err', key: 'promise' });
  });
  window.addEventListener('offline', () => {
    notify('Offline', 'Using cached data; Cardmarket external links need internet.', { type: 'warn', key: 'net' });
  });
  window.addEventListener('online', () => {
    notify('Back online', 'Network connection restored.', { type: 'ok', duration: 2500, key: 'net' });
  });

  bindSliderPair('yearMin', 'yearMinNum');
  bindSliderPair('yearMax', 'yearMaxNum');
  bindSliderPair('minProfit', 'minProfitNum', 250);
  bindSliderPair('minRoi', 'minRoiNum', 500);
  bindSliderPair('minLow', 'minLowNum', 200);
  bindSliderPair('maxLow', 'maxLowNum', 1000);
  bindSliderPair('minTrend', 'minTrendNum', 500);
  restoreFilters();

  ['yearMin', 'yearMax', 'yearMinNum', 'yearMaxNum', 'includeUnmapped'].forEach((id) => {
    $(id).addEventListener('input', () => { renderExpansions(); saveFilters(); });
  });

  document.querySelectorAll('[data-ymin]').forEach((btn) => {
    btn.onclick = () => {
      $('yearMin').value = btn.dataset.ymin;
      $('yearMinNum').value = btn.dataset.ymin;
      $('yearMax').value = btn.dataset.ymax;
      $('yearMaxNum').value = btn.dataset.ymax;
      refreshAllSliders();
      renderExpansions();
      saveFilters();
      scheduleQuery(20);
    };
  });

  document.querySelectorAll('#variantSeg .seg-btn').forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => x.classList.remove('active'));
      btn.classList.add('active');
      $('variantMode').value = btn.dataset.val;
      saveFilters();
      scheduleQuery(20);
    };
  });

  ['yearMin', 'yearMax', 'yearMinNum', 'yearMaxNum', 'minProfit', 'minProfitNum', 'minRoi', 'minRoiNum', 'minLow', 'minLowNum', 'maxLow', 'maxLowNum', 'minTrend', 'minTrendNum', 'feePct', 'extraCost', 'resaleMode', 'excludeOutliers', 'onlyLiquid', 'includeUnmapped', 'cardSearch', 'sortBy', 'sortDir', 'pageLimit'].forEach((id) => {
    $(id).addEventListener('input', () => { saveFilters(); scheduleQuery(); });
    $(id).addEventListener('change', () => { saveFilters(); scheduleQuery(20); });
  });
  $('englishOnlyLinks').addEventListener('change', () => {
    saveFilters();
    renderCardsTable();
    syncDrawerConditionUi();
    renderWatchlist();
  });
  ['buyCond', 'sellCond'].forEach((id) => {
    $(id).addEventListener('change', () => {
      saveFilters();
      renderCardsTable();
      syncDrawerConditionUi();
    });
  });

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
    saveFilters();
    scheduleQuery(20);
  };
  $('btnCatAll').onclick = () => {
    state.selectedCatalogs = new Set();
    renderCatalogChips();
    renderExpansions();
    saveFilters();
    scheduleQuery(20);
  };

  $('btnReloadData').onclick = () => bootData(true);
  $('btnResetFilters').onclick = resetFilters;
  $('btnResetMobile').onclick = () => { toggleMobileFilters(false); resetFilters(); };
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
  ['cBuy', 'cSell'].forEach((id) => $(id).addEventListener('input', updateCalc));
  $('btnParseOffers').onclick = parsePastedOffers;
  $('btnSaveWatch').onclick = saveWatch;
  $('btnExportCsv').onclick = exportCsv;

  loadWatchlist();
  bootData(false);
}

init();
