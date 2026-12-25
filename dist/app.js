const $ = (id) => document.getElementById(id);

const CC_BASE = 'https://raw.githubusercontent.com/cardcorpus/pokemon-card-dataset/main/v1';
const WATCH_KEY = 'cm_restore_watchlist_v2';
const WATCH_V1_KEY = 'cm_restore_watchlist_v1';
const FAV_KEY = 'cm_screener_favorites_v1';
const VERIFIED_COND_KEY = 'cm_verified_conds_v1';
const CT_TOKEN_KEY = 'cm_ct_token_v1';
const FILTER_KEY = 'cm_screener_filters_v1';
const THEME_KEY = 'cm_screener_theme_v1';
const LANG_KEY = 'cm_screener_lang_v1';
const IDB_NAME = 'cm_screener_db';
const IDB_STORE = 'kv';
const IDB_BUNDLE_KEY = 'catalog_bundle_v1';

const REGION_PRESETS = {
  all: { label: 'ALL', lang: '', cats: [] },
  eng: { label: 'ENG', lang: '1', cats: ['english'], unmapped: false },
  jap: { label: 'JAP', lang: '7', cats: ['japanese'], unmapped: false },
  ita: { label: 'ITA', lang: '5', cats: ['english', 'french'], unmapped: false },
  fra: { label: 'FRA', lang: '2', cats: ['english', 'french'], unmapped: false },
  ger: { label: 'GER', lang: '3', cats: ['english', 'french'], unmapped: false },
  esp: { label: 'ESP', lang: '4', cats: ['english', 'french'], unmapped: false },
  por: { label: 'POR', lang: '8', cats: ['english', 'french'], unmapped: false },
  kor: { label: 'KOR', lang: '10', cats: ['english', 'other'], unmapped: true },
  zh:  { label: 'ZH',  lang: '6', cats: ['zh-hans'], unmapped: false },
};

const COND_ORDER = ['1', '2', '3', '4', '5', '6', '7'];
const COND_MAP = {
  '1': { code: 'MT', en: 'Mint', fr: 'Neuve', factor: 1.25 },
  '2': { code: 'NM', en: 'Near Mint', fr: 'Presque neuve', factor: 1.00 },
  '3': { code: 'EX', en: 'Excellent', fr: 'Excellente', factor: 0.85 },
  '4': { code: 'GD', en: 'Good', fr: 'Bonne', factor: 0.70 },
  '5': { code: 'LP', en: 'Light Played', fr: 'Légèrement jouée', factor: 0.55 },
  '6': { code: 'PL', en: 'Played', fr: 'Jouée', factor: 0.40 },
  '7': { code: 'PO', en: 'Poor', fr: 'Médiocre', factor: 0.25 },
};

const I18N = {
  en: {
    brandTitle: 'Cardmarket Screener',
    tabScreener: 'Screener',
    tabFavorites: 'Favorites',
    tabWatchlist: 'Watchlist',
    themeLight: 'Light',
    themeDark: 'Dark',
    btnFilters: 'Filters',
    btnReset: 'Reset',
    btnReload: 'Reload',
    btnDone: 'Done',
    btnAll: 'All',
    btnClear: 'Clear',
    btnExportCsv: 'Export CSV',
    secEra: 'Release Era',
    lblYearMin: 'Year Min',
    lblYearMax: 'Year Max',
    secSpread: 'Spread & Floor',
    lblMinProfit: 'Min Net Profit (€)',
    lblMinRoi: 'Min ROI (%)',
    lblBuyMin: 'Buy Min (€)',
    lblBuyMax: 'Buy Max (€)',
    lblMinResale: 'Min Resale (€)',
    lblFee: 'Fee (%)',
    lblRestore: 'Restore (€)',
    secValuation: 'Valuation',
    lblBenchmark: 'Resale Benchmark',
    lblBuyBasis: 'Buy Price Basis',
    optBuyLow: 'Cardmarket Low (Cheapest)',
    optBuyGrade: 'Est. Grade % (PO 25%..MT 125%)',
    lblVariant: 'Variant',
    varNormal: 'Normal',
    varBest: 'Best',
    lblLinkLang: 'Cardmarket Link Language',
    optAllLang: 'All Languages',
    swOutliers: 'Filter spike outliers (≤2.5x)',
    swLiquid: 'Require Avg7 & Avg30',
    swUnmapped: 'Unmapped sets',
    secRegion: 'Card Region / Language',
    btnLiveSync: ' Live',
    liveModalTitle: '⚡ Live Condition Price Sources',
    liveModalSub: 'Cardmarket blocks automated bots with Cloudflare Turnstile — use either clean option below:',
    bmTitle: '1. 1-Click Cardmarket Tab Capture (Exact 1:1 Prices)',
    bmDesc: 'Drag this button to your bookmarks bar (or copy it on phone). When viewing any card on Cardmarket, click the bookmark to send all MT/NM/EX/GD/LP/PL/PO floors back here.',
    btnCopyBm: 'Copy Code',
    ctTitle: '2. CardTrader EU API v2 (Free Bearer Token)',
    ctDesc: 'Free CardTrader account token (200 req/10s) fetches live EUR seller floors per condition via our Cloudflare proxy without CAPTCHAs.',
    btnTestCt: 'Save & Test',
    secExpansions: 'Expansions',
    phExpSearch: 'Filter expansion...',
    phCardSearch: 'Search card or set...',
    phFavSearch: 'Filter favorites...',
    kpiSpread: 'Top Spread',
    kpiFloor: 'Median Floor',
    kpiSample: 'Sample',
    kpiMatchedLbl: 'matched singles',
    lblBuyShort: 'Buy',
    lblSellShort: 'Sell',
    sortProfit: 'Est. Profit',
    sortRoi: 'ROI %',
    sortSpread: 'Raw Spread',
    sortResale: 'Resale Value',
    sortBuy: 'Buy Low',
    sortYear: 'Release Year',
    sortName: 'Card Name',
    sortDesc: 'Desc',
    sortAsc: 'Asc',
    thCard: 'Card',
    thSet: 'Expansion',
    thYear: 'Year',
    thLow: 'Low',
    thResale: 'Resale',
    thAvg: 'Avg 7 / 30',
    thProfit: 'Net Profit',
    thActions: 'Buy / Sell / Cardmarket',
    thNotes: 'Notes',
    thWatchAct: 'Actions',
    favHeading: 'Favorite Cards',
    favSub: 'Tap any row to expand card photo, full prices, and live condition links.',
    favEmpty: 'No favorite cards starred yet. Click ★ on any card.',
    watchHeading: 'Verified Flip Watchlist',
    watchSub: 'Saved Buy / Sell targets stored locally on this device.',
    watchEmpty: 'No verified cards saved yet.',
    priceTitle: 'Official Cardmarket Prices',
    condTitle: 'Conditions & Restore Pricing',
    condNote: 'Official Cardmarket feed gives aggregate Low / Avg / Trend only. Grade values show EU curve estimates (~%) and recalculate live if you enter verified Cardmarket prices.',
    openCond: 'Live ↗',
    buyBadge: 'BUY',
    sellBadge: 'SELL',
    saveFlip: 'Save to Watchlist',
    notesPh: 'Inspection / condition notes...',
    noArt: 'No Artwork',
    loadingArt: 'Loading image...',
    detailsBtn: 'Details',
    hideBtn: 'Close',
    colMetric: 'Metric',
    colNormal: 'Normal',
    colHolo: 'Holo / Rev',
    mLow: 'Low (Cheapest)',
    mAvg1: 'Avg 1d',
    mAvg7: 'Avg 7d',
    mAvg30: 'Avg 30d',
    mTrend: 'Trend',
    mAvgAll: 'Overall Avg',
    mProfit: 'Est. Net Profit',
    mRoi: 'Est. ROI',
  },
  fr: {
    brandTitle: 'Cardmarket Screener',
    tabScreener: 'Analyse',
    tabFavorites: 'Favoris',
    tabWatchlist: 'Suivi',
    themeLight: 'Clair',
    themeDark: 'Sombre',
    btnFilters: 'Filtres',
    btnReset: 'Réinit.',
    btnReload: 'Actualiser',
    btnDone: 'OK',
    btnAll: 'Tous',
    btnClear: 'Vider',
    btnExportCsv: 'Exporter CSV',
    secEra: 'Époque de sortie',
    lblYearMin: 'Année Min',
    lblYearMax: 'Année Max',
    secSpread: 'Marge & Plancher',
    lblMinProfit: 'Profit Net Min (€)',
    lblMinRoi: 'ROI Min (%)',
    lblBuyMin: 'Achat Min (€)',
    lblBuyMax: 'Achat Max (€)',
    lblMinResale: 'Revente Min (€)',
    lblFee: 'Frais (%)',
    lblRestore: 'Restaur. (€)',
    secValuation: 'Évaluation',
    lblBenchmark: 'Référence Revente',
    lblBuyBasis: 'Base Prix Achat',
    optBuyLow: 'Min Cardmarket (Moins cher)',
    optBuyGrade: 'Est. État % (PO 25%..MT 125%)',
    lblVariant: 'Variante',
    varNormal: 'Normale',
    varBest: 'Meilleure',
    lblLinkLang: 'Langue des liens Cardmarket',
    optAllLang: 'Toutes les langues',
    swOutliers: 'Filtrer les pics (≤2.5x)',
    swLiquid: 'Exiger Moy7 & Moy30',
    swUnmapped: 'Sets non mappés',
    secRegion: 'Région / Langue',
    btnLiveSync: ' Direct',
    liveModalTitle: '⚡ Sources de Prix par État',
    liveModalSub: 'Cardmarket bloque les robots via Cloudflare Turnstile — utilisez une des deux méthodes sûres :',
    bmTitle: '1. Capture Onglet Cardmarket en 1 Clic (Prix 1:1 exacts)',
    bmDesc: 'Glissez ce bouton dans vos favoris (ou copiez sur mobile). Sur une fiche Cardmarket ouverte, cliquez dessus pour importer MT/NM/EX/GD/LP/PL/PO ici.',
    btnCopyBm: 'Copier Code',
    ctTitle: '2. API CardTrader EU v2 (Jeton Gratuit)',
    ctDesc: 'Un jeton CardTrader gratuit (200 req/10s) récupère les prix EUR en direct par état via notre proxy Cloudflare sans CAPTCHA.',
    btnTestCt: 'Tester & Enreg.',
    secExpansions: 'Extensions',
    phExpSearch: 'Filtrer une extension...',
    phCardSearch: 'Chercher carte ou set...',
    phFavSearch: 'Filtrer les favoris...',
    kpiSpread: 'Top Marge',
    kpiFloor: 'Plancher Médian',
    kpiSample: 'Résultats',
    kpiMatchedLbl: 'cartes trouvées',
    lblBuyShort: 'Achat',
    lblSellShort: 'Vente',
    sortProfit: 'Profit Est.',
    sortRoi: 'ROI %',
    sortSpread: 'Écart Brut',
    sortResale: 'Prix Revente',
    sortBuy: 'Prix Min',
    sortYear: 'Année',
    sortName: 'Nom',
    sortDesc: 'Décr.',
    sortAsc: 'Crois.',
    thCard: 'Carte',
    thSet: 'Extension',
    thYear: 'Année',
    thLow: 'Min',
    thResale: 'Revente',
    thAvg: 'Moy 7 / 30',
    thProfit: 'Profit Net',
    thActions: 'Achat / Vente / Cardmarket',
    thNotes: 'Notes',
    thWatchAct: 'Actions',
    favHeading: 'Cartes Favorites',
    favSub: 'Touchez une carte pour voir sa photo, ses prix officiels et ses états en direct.',
    favEmpty: 'Aucune carte en favori. Cliquez sur ★ sur une carte.',
    watchHeading: 'Suivi Achats / Reventes',
    watchSub: 'Cibles enregistrées localement sur cet appareil.',
    watchEmpty: 'Aucune carte enregistrée.',
    priceTitle: 'Prix Officiels Cardmarket',
    condTitle: 'États & Prix Restauration',
    condNote: "Le flux officiel Cardmarket fournit Min / Moy / Tendance globaux. Chaque ligne affiche une estimation (~%) et se recalcule en direct si vous saisissez un prix vérifié.",
    openCond: 'Voir ↗',
    buyBadge: 'ACHAT',
    sellBadge: 'VENTE',
    saveFlip: 'Ajouter au suivi',
    notesPh: 'Notes état / défauts...',
    noArt: 'Pas d\'image',
    loadingArt: 'Chargement...',
    detailsBtn: 'Détails',
    hideBtn: 'Fermer',
    colMetric: 'Indice',
    colNormal: 'Normale',
    colHolo: 'Holo / Rev',
    mLow: 'Min (Moins cher)',
    mAvg1: 'Moy 1j',
    mAvg7: 'Moy 7j',
    mAvg30: 'Moy 30j',
    mTrend: 'Tendance',
    mAvgAll: 'Moy. Globale',
    mProfit: 'Profit Net Est.',
    mRoi: 'ROI Est.',
  },
};

const state = {
  meta: null,
  expansions: [],
  catalog: [],
  byId: new Map(),
  setDetailsCache: new Map(),
  cardArtCache: new Map(),
  selectedCatalogs: new Set(['english']),
  selectedExpIds: new Set(),
  items: [],
  totalHits: 0,
  favorites: [],
  favIds: new Set(),
  verifiedConds: {},
  watchlist: [],
  expandedId: null,
  expandedScope: null,
  theme: 'dark',
  lang: 'en',
  storageWarned: false,
  fetchTimer: null,
};

function t(key) {
  return (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;
}

function notify(title, msg = '', opts = {}) {
  const host = $('toastHost');
  if (!host) return;
  const type = opts.type || 'info';
  const duration = opts.duration !== undefined ? opts.duration : (type === 'err' ? 0 : 3800);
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
  const info = COND_MAP[val] || COND_MAP['4'];
  const label = state.lang === 'fr' ? info.fr : info.en;
  return { val, code: info.code, label };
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
  const lang = $('linkLang')?.value ?? '1';
  const langQ = lang ? `&language=${encodeURIComponent(lang)}` : '';
  const mc = minCond ? `&minCondition=${minCond}` : '';
  return `https://www.cardmarket.com/en/Pokemon/Products?idProduct=${idProduct}${mc}${langQ}`;
}

function paintSliderTrack(r) {
  const min = parseFloat(r.min || '0');
  const max = parseFloat(r.max || '100');
  const val = parseFloat(r.value || '0');
  const pct = max > min ? Math.max(0, Math.min(100, ((val - min) / (max - min)) * 100)) : 0;
  const well = getComputedStyle(document.documentElement).getPropertyValue('--well').trim() || '#171a1e';
  const blueHi = getComputedStyle(document.documentElement).getPropertyValue('--blue-hi').trim() || '#2f92f6';
  const blueLo = getComputedStyle(document.documentElement).getPropertyValue('--blue').trim() || '#1877db';
  r.style.background = `linear-gradient(90deg, ${blueLo} 0%, ${blueHi} ${pct}%, ${well} ${pct}%, ${well} 100%)`;
}

function refreshAllSliders() {
  document.querySelectorAll('input[type="range"]').forEach(paintSliderTrack);
}

function applyTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  const meta = $('metaThemeColor');
  if (meta) meta.setAttribute('content', state.theme === 'light' ? '#e7ecf3' : '#1e2125');
  const icon = $('themeIcon');
  const lbl = $('themeLabel');
  if (icon) icon.innerHTML = state.theme === 'dark' ? '&#9788;' : '&#9790;';
  if (lbl) lbl.textContent = state.theme === 'dark' ? t('themeLight') : t('themeDark');
  safeStorageSet(THEME_KEY, state.theme);
  refreshAllSliders();
}

function applyLanguage(lang) {
  state.lang = lang === 'fr' ? 'fr' : 'en';
  document.documentElement.lang = state.lang;
  if ($('btnLangToggle')) $('btnLangToggle').textContent = state.lang.toUpperCase();

  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.dataset.i18n;
    if (k) el.textContent = t(k);
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const k = el.dataset.i18nPh;
    if (k) el.setAttribute('placeholder', t(k));
  });

  if ($('themeLabel')) {
    $('themeLabel').textContent = state.theme === 'dark' ? t('themeLight') : t('themeDark');
  }

  for (const selId of ['buyCond', 'sellCond']) {
    const sel = $(selId);
    if (!sel) continue;
    Array.from(sel.options).forEach((opt) => {
      const info = COND_MAP[opt.value];
      if (info) opt.textContent = `${info.code} · ${state.lang === 'fr' ? info.fr : info.en}`;
    });
  }

  safeStorageSet(LANG_KEY, state.lang);
  updateColHeaders();
  if (state.catalog.length) runQuery();
  else renderCardsTable();
  renderFavorites();
  renderWatchlist();
}

function updateColHeaders() {
  const buyBasis = $('buyBasis')?.value || 'low';
  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');
  if ($('thBuyCol')) $('thBuyCol').textContent = buyBasis === 'grade' ? `${t('lblBuyShort')} (~${buyInfo.code})` : t('thLow');
  if ($('thSellCol')) $('thSellCol').textContent = `${t('lblSellShort')} (~${sellInfo.code})`;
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
  const byId = new Map();
  for (let i = 0; i < rows.length; i++) {
    const a = rows[i];
    const s = sets[a[2]] || [];
    const rec = {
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
      avg1: a[14] ?? null,
      avg1H: a[15] ?? null,
    };
    unpacked[i] = rec;
    byId.set(rec.id, rec);
  }

  state.meta = meta || {};
  state.expansions = exps;
  state.catalog = unpacked;
  state.byId = byId;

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
  renderFavorites();
}

function renderSkeletonRows(count = 8) {
  const tbody = $('cardsBody');
  if (!tbody) return;
  const rows = [];
  for (let i = 0; i < count; i++) {
    rows.push(`<tr class="skel-row"><td colspan="9"><div class="skel-line${i % 3 === 1 ? ' short' : ''}"></div></td></tr>`);
  }
  tbody.innerHTML = rows.join('');
}

async function bootData(bust = false) {
  const banner = $('syncBanner');
  banner.classList.remove('hidden');
  document.body.classList.add('is-loading');
  renderSkeletonRows(9);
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
    document.body.classList.remove('is-loading');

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
        document.body.classList.remove('is-loading');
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

    document.body.classList.remove('is-loading');
    $('syncBar').style.width = '100%';
    $('syncMsg').textContent = `Load error: ${err.message}`;
    $('cardsBody').innerHTML = `<tr><td colspan="9" class="empty">Failed to load catalog (${escHtml(err.message)}). <button type="button" class="cond-link expand-btn" id="btnRetryLoad">Retry</button></td></tr>`;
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
      if ($('regionLang')) $('regionLang').value = 'custom';
      document.querySelectorAll('#regionBtns .reg-btn').forEach((b) => b.classList.remove('on'));
      renderCatalogChips();
      renderExpansions();
      saveFilters();
      scheduleQuery(40);
    };
    wrap.appendChild(el);
  }
}

function applyRegion(regKey, trigger = true) {
  const preset = REGION_PRESETS[regKey] || REGION_PRESETS.eng;
  if ($('regionLang')) $('regionLang').value = regKey;
  if ($('linkLang')) $('linkLang').value = preset.lang;
  if ($('regionBadge')) $('regionBadge').textContent = preset.lang ? `${preset.label} · ?lang=${preset.lang}` : 'ALL';
  document.querySelectorAll('#regionBtns .reg-btn').forEach((b) => {
    b.classList.toggle('on', b.dataset.reg === regKey);
  });
  state.selectedCatalogs = new Set(preset.cats);
  if (typeof preset.unmapped === 'boolean' && $('includeUnmapped')) {
    $('includeUnmapped').checked = preset.unmapped;
  }
  state.selectedExpIds.clear();
  renderCatalogChips();
  renderExpansions();
  if (trigger) {
    saveFilters();
    runQuery();
    renderFavorites();
    renderWatchlist();
  }
}

function buildBookmarkletCode() {
  const origin = typeof window !== 'undefined' && window.location.origin.startsWith('http')
    ? window.location.origin
    : 'https://pokeflip-eu.pages.dev';
  const fn = function (dest) {
    const id = new URLSearchParams(location.search).get('idProduct') || (location.href.match(/idProduct=(\d+)/) || [])[1];
    if (!id) { alert('Open a Cardmarket card product page first (idProduct=...).'); return; }
    const rules = [['2', /\b(near\s*mint|nm)\b/i], ['3', /\b(excellent|ex)\b/i], ['4', /\b(good|gd)\b/i], ['5', /\b(light(?:ly)?\s*played|lp)\b/i], ['6', /\b(played|pl)\b/i], ['7', /\b(poor|po)\b/i], ['1', /\b(mint|mt)\b/i]];
    const out = {};
    document.querySelectorAll('.article-row, .table-body .row, tr').forEach((r) => {
      const txt = r.textContent || '';
      const pm = txt.match(/(\d[\d.,]*\s*€|€\s*\d[\d.,]*)/);
      if (!pm) return;
      let num = pm[0].replace(/[^\d.,]/g, '');
      if (num.includes(',') && num.includes('.')) num = num.lastIndexOf(',') > num.lastIndexOf('.') ? num.replace(/\./g, '').replace(',', '.') : num.replace(/,/g, '');
      else if (num.includes(',')) num = num.replace(',', '.');
      const v = parseFloat(num);
      if (!v || v <= 0) return;
      const cel = r.querySelector('.product-condition, [data-original-title], .badge');
      const ctxt = cel ? ((cel.getAttribute('data-original-title') || '') + ' ' + (cel.getAttribute('title') || '') + ' ' + cel.textContent) : txt;
      for (const [k, re] of rules) {
        if (re.test(ctxt)) { if (!out[k] || v < out[k]) out[k] = Math.round(v * 100) / 100; break; }
      }
    });
    if (!Object.keys(out).length) { alert('No condition offers detected on this Cardmarket page.'); return; }
    const url = dest + '#cmfill=' + id + ':' + encodeURIComponent(JSON.stringify(out));
    window.open(url, '_blank');
  };
  return 'javascript:(' + fn.toString() + ')(' + JSON.stringify(origin + '/') + ')';
}

function checkHashImport() {
  const h = window.location.hash || '';
  if (!h.startsWith('#cmfill=')) return;
  try {
    const raw = h.slice('#cmfill='.length);
    const sep = raw.indexOf(':');
    if (sep <= 0) return;
    const id = parseInt(raw.slice(0, sep), 10);
    const data = JSON.parse(decodeURIComponent(raw.slice(sep + 1)));
    if (!id || !data || typeof data !== 'object') return;
    let applied = 0;
    for (const [k, v] of Object.entries(data)) {
      if (COND_MAP[k] && Number(v) > 0) {
        setVerifiedCondPrice(id, k, v);
        applied++;
      }
    }
    if (applied > 0) {
      state.expandedId = id;
      state.expandedScope = 'screener';
      history.replaceState(null, '', window.location.pathname + window.location.search);
      runQuery();
      renderFavorites();
      notify('Live Cardmarket prices synced', `Loaded ${applied} condition tier(s) for #${id}.`, { type: 'ok', key: 'cmfill' });
    }
  } catch (e) {}
}

async function fetchCardTraderForCard(card, btnEl) {
  const token = (safeStorageGet(CT_TOKEN_KEY) || '').trim();
  if (!token) {
    $('syncModalBackdrop')?.classList.remove('hidden');
    notify('CardTrader token needed', 'Add a free CardTrader Bearer token or use the Cardmarket bookmarklet.', { type: 'info', key: 'ct' });
    return;
  }
  const origTxt = btnEl ? btnEl.textContent : '';
  if (btnEl) { btnEl.disabled = true; btnEl.textContent = '...'; }
  try {
    const lang = $('linkLang')?.value || '';
    const qs = new URLSearchParams({
      idProduct: String(card.id),
      setName: card.set || '',
      cardName: card.name || '',
      lang,
      foil: card.variant === 'Holo' ? '1' : '0',
    });
    const res = await fetch(`./api/ct?${qs.toString()}`, { headers: { 'X-CT-Token': token } });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    const map = data.lowestByCond || {};
    let count = 0;
    for (const [cid, val] of Object.entries(map)) {
      if (COND_MAP[cid] && Number(val) > 0) {
        setVerifiedCondPrice(card.id, cid, val);
        count++;
      }
    }
    if (count > 0) {
      runQuery();
      renderFavorites();
      notify('CardTrader EU offers synced', `${splitCardName(card.name).base}: ${count} grade(s) from ${data.offersCount} live offers.`, { type: 'ok', key: 'ct' });
    } else {
      notify('No CardTrader offers', `0 live EUR listings found for ${splitCardName(card.name).base} (${lang ? 'filtered lang' : 'all'}).`, { type: 'warn', key: 'ct' });
    }
  } catch (err) {
    notify('CardTrader sync failed', err.message, { type: 'err', key: 'ct' });
  } finally {
    if (btnEl && btnEl.isConnected) { btnEl.disabled = false; btnEl.textContent = origTxt; }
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

function loadVerifiedConds() {
  try {
    const raw = safeStorageGet(VERIFIED_COND_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    state.verifiedConds = (parsed && typeof parsed === 'object') ? parsed : {};
  } catch (e) {
    state.verifiedConds = {};
  }
}

function setVerifiedCondPrice(cardId, condVal, rawVal) {
  const num = parseFloat(rawVal);
  if (!state.verifiedConds[cardId]) state.verifiedConds[cardId] = {};
  if (!Number.isNaN(num) && num > 0) {
    state.verifiedConds[cardId][condVal] = Math.round(num * 100) / 100;
  } else {
    delete state.verifiedConds[cardId][condVal];
    if (!Object.keys(state.verifiedConds[cardId]).length) delete state.verifiedConds[cardId];
  }
  safeStorageSet(VERIFIED_COND_KEY, JSON.stringify(state.verifiedConds));
}

function evalVariant(cardId, low, trend, avg, avg7, avg30, resaleMode, feePct, extraCost, excludeOutliers, onlyLiquid, buyCondVal, sellCondVal, buyBasis) {
  if (low === null || low === undefined || low <= 0) return null;
  if (onlyLiquid && (avg7 === null || avg7 === undefined || avg30 === null || avg30 === undefined)) return null;

  let bench = null;
  if (resaleMode === 'trend') bench = trend;
  else if (resaleMode === 'avg30') bench = avg30 ?? trend;
  else if (resaleMode === 'avg7') bench = avg7 ?? trend;
  else bench = (trend != null && avg30 != null) ? Math.min(trend, avg30) : (trend ?? avg30);

  if (bench === null || bench === undefined || bench <= 0) return null;
  if (excludeOutliers && avg30 != null && trend != null && trend > avg30 * 2.5) return null;

  const buyFactor = COND_MAP[buyCondVal]?.factor ?? 0.70;
  const sellFactor = COND_MAP[sellCondVal]?.factor ?? 1.00;
  const verMap = state.verifiedConds[cardId];
  const verBuy = verMap?.[buyCondVal];
  const verSell = verMap?.[sellCondVal];

  const buyPrice = (verBuy != null && verBuy > 0)
    ? verBuy
    : (buyBasis === 'grade' ? Math.max(low, bench * buyFactor) : low);
  const sellPrice = (verSell != null && verSell > 0)
    ? verSell
    : (bench * sellFactor);

  const buySrc = (verBuy != null && verBuy > 0) ? 'verified' : (buyBasis === 'grade' ? 'est' : 'low');
  const sellSrc = (verSell != null && verSell > 0) ? 'verified' : (sellFactor === 1 ? 'bench' : 'est');

  const netSale = sellPrice * (1 - feePct / 100);
  const profit = netSale - buyPrice - extraCost;
  const totalCost = buyPrice + extraCost;
  const roi = totalCost > 0 ? (profit / totalCost) * 100 : 0;

  return {
    buy: Math.round(buyPrice * 100) / 100,
    resale: Math.round(sellPrice * 100) / 100,
    bench: Math.round(bench * 100) / 100,
    buySrc,
    sellSrc,
    spread: Math.round((sellPrice - buyPrice) * 100) / 100,
    profit: Math.round(profit * 100) / 100,
    roi: Math.round(roi * 10) / 10,
  };
}

function enrichRawRecord(r, chosenLabel = 'Normal', evalRes = null) {
  const feePct = Math.max(0, Math.min(50, parseFloat($('feePct')?.value || '5') || 0));
  const extraCost = Math.max(0, parseFloat($('extraCost')?.value || '0') || 0);
  const resaleMode = $('resaleMode')?.value || 'conservative';
  const buyCondVal = $('buyCond')?.value || '4';
  const sellCondVal = $('sellCond')?.value || '2';
  const buyBasis = $('buyBasis')?.value || 'low';
  const fallback = evalRes || (
    chosenLabel === 'Holo'
      ? evalVariant(r.id, r.lowH, r.trendH, r.avgH, r.avg7H, r.avg30H, resaleMode, feePct, extraCost, false, false, buyCondVal, sellCondVal, buyBasis)
      : evalVariant(r.id, r.low, r.trend, r.avg, r.avg7, r.avg30, resaleMode, feePct, extraCost, false, false, buyCondVal, sellCondVal, buyBasis)
  ) || evalVariant(r.id, r.low ?? r.lowH, r.trend ?? r.trendH, r.avg ?? r.avgH, r.avg7 ?? r.avg7H, r.avg30 ?? r.avg30H, resaleMode, feePct, extraCost, false, false, buyCondVal, sellCondVal, buyBasis)
    || { buy: r.low ?? r.lowH ?? 0, resale: r.trend ?? r.avg30 ?? 0, bench: r.trend ?? r.avg30 ?? 0, buySrc: 'low', sellSrc: 'bench', spread: 0, profit: 0, roi: 0 };

  return {
    id: r.id, name: r.name, eid: r.eid, setId: r.setId, ccId: r.ccId,
    set: r.set, era: r.era, cat: r.cat, year: r.year, date: r.date,
    variant: chosenLabel,
    low: r.low, avg: r.avg, trend: r.trend, avg1: r.avg1 ?? null, avg7: r.avg7, avg30: r.avg30,
    lowH: r.lowH, avgH: r.avgH, trendH: r.trendH, avg1H: r.avg1H ?? null, avg7H: r.avg7H, avg30H: r.avg30H,
    ...fallback,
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
  const buyCondVal = $('buyCond')?.value || '4';
  const sellCondVal = $('sellCond')?.value || '2';
  const buyBasis = $('buyBasis')?.value || 'low';
  const excludeOutliers = $('excludeOutliers').checked;
  const onlyLiquid = $('onlyLiquid').checked;
  const includeUnmapped = $('includeUnmapped').checked;
  const search = $('cardSearch').value.trim().toLowerCase();
  const sortBy = $('sortBy').value;
  const desc = $('sortDir').value !== 'asc';
  const limit = parseInt($('pageLimit').value || '200', 10) || 200;

  updateColHeaders();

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
      stdRes = evalVariant(r.id, r.low, r.trend, r.avg, r.avg7, r.avg30, resaleMode, feePct, extraCost, excludeOutliers, onlyLiquid, buyCondVal, sellCondVal, buyBasis);
    }
    if (variantMode === 'holo' || variantMode === 'best') {
      holoRes = evalVariant(r.id, r.lowH, r.trendH, r.avgH, r.avg7H, r.avg30H, resaleMode, feePct, extraCost, excludeOutliers, onlyLiquid, buyCondVal, sellCondVal, buyBasis);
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

    hits.push(enrichRawRecord(r, chosenLabel, chosen));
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

function buildRowHtml(c, isExpanded) {
  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');
  const isHolo = c.variant === 'Holo';
  const isFav = state.favIds.has(c.id);
  const parsed = splitCardName(c.name);
  const activeAvg7 = isHolo ? (c.avg7H ?? c.avg7) : c.avg7;
  const activeAvg30 = isHolo ? (c.avg30H ?? c.avg30) : c.avg30;
  const mStats = `${t('thLow')} ${fmtEur(c.buy)} · ${t('thResale')} ${fmtEur(c.resale)} · ${c.year || '?'}`;

  const buyBadge = c.buySrc === 'verified' ? '<span class="ver-tag">&#10003;</span>' : (c.buySrc === 'est' ? '<span class="est-tag">~</span>' : '');
  const sellBadge = c.sellSrc === 'verified' ? '<span class="ver-tag">&#10003;</span>' : (c.sellSrc === 'est' ? '<span class="est-tag">~</span>' : '');

  return `
    <td>
      <div class="card-title-wrap">
        <button type="button" class="star-btn ${isFav ? 'on' : ''}" data-star="${c.id}" aria-label="Toggle favorite" title="${isFav ? 'Remove favorite' : 'Add to favorites'}">${isFav ? '&#9733;' : '&#9734;'}</button>
        <div class="card-title-cell">
          <div class="card-title-row">
            <span class="card-main">${escHtml(parsed.base)}</span>
            ${isHolo ? '<span class="var-pill holo">Holo</span>' : ''}
            <span class="exp-caret" aria-hidden="true">${isExpanded ? '&#9652;' : '&#9662;'}</span>
          </div>
          ${parsed.tags ? `<div class="card-tags">${escHtml(parsed.tags)}</div>` : ''}
        </div>
      </div>
    </td>
    <td>${escHtml(c.set)}</td>
    <td class="r muted">${c.year || '-'}</td>
    <td class="r">${fmtEur(c.buy)}${buyBadge}</td>
    <td class="r">${fmtEur(c.resale)}${sellBadge}</td>
    <td class="r muted avg-stack"><div>${fmtEur(activeAvg7)}</div><div>${fmtEur(activeAvg30)}</div></td>
    <td class="r profit-num">${c.profit >= 0 ? '+' : ''}${fmtEur(c.profit)}</td>
    <td class="r roi-num">${c.roi.toFixed(1)}%</td>
    <td class="r" data-mstats="${escHtml(mStats)}">
      <div class="act-group">
        <a class="cond-link buy-act" href="${cmUrl(c.id, buyInfo.val)}" target="_blank" rel="noopener">${t('lblBuyShort')} ${buyInfo.code}</a>
        <a class="cond-link sell-act" href="${cmUrl(c.id, sellInfo.val)}" target="_blank" rel="noopener">${t('lblSellShort')} ${sellInfo.code}</a>
        <a class="cond-link cm-act" href="${cmUrl(c.id, '')}" target="_blank" rel="noopener">Cardmarket ↗</a>
        <button type="button" class="cond-link expand-btn" data-toggle="${c.id}">${isExpanded ? t('hideBtn') : t('detailsBtn')}</button>
      </div>
    </td>
  `;
}

function applyCardArtToDom(expandRoot, cached) {
  const img = expandRoot.querySelector('.exp-art-img');
  const noImg = expandRoot.querySelector('.card-art-placeholder');
  const subEl = expandRoot.querySelector('.exp-sub');
  if (cached.sub && subEl) subEl.textContent = cached.sub;
  if (cached.picUrl && img) {
    const showImg = () => {
      if (expandRoot.isConnected) {
        img.classList.remove('hidden');
        if (noImg) noImg.classList.add('hidden');
      }
    };
    img.onload = showImg;
    img.onerror = () => {
      img.classList.add('hidden');
      if (noImg) {
        noImg.classList.remove('is-loading');
        noImg.innerHTML = escHtml(t('noArt'));
        noImg.classList.remove('hidden');
      }
    };
    img.src = cached.picUrl;
    if (img.complete && img.naturalWidth > 0) showImg();
  } else if (noImg) {
    noImg.classList.remove('is-loading');
    noImg.innerHTML = escHtml(t('noArt'));
  }
}

async function populateExpandArt(expandRoot, card) {
  const cached = state.cardArtCache.get(card.id);
  if (cached) {
    applyCardArtToDom(expandRoot, cached);
    return;
  }

  const noImg = expandRoot.querySelector('.card-art-placeholder');
  const parsed = splitCardName(card.name);

  if (!card.setId) {
    state.cardArtCache.set(card.id, { sub: null, picUrl: null });
    if (noImg) {
      noImg.classList.remove('is-loading');
      noImg.innerHTML = escHtml(t('noArt'));
    }
    return;
  }
  try {
    let setData = state.setDetailsCache.get(card.setId);
    if (!setData) {
      setData = await fetchJsonWithRetry(`${CC_BASE}/sets/${card.setId}.json`, { tries: 2, timeoutMs: 8000 });
      state.setDetailsCache.set(card.setId, setData);
    }
    let resolvedSub = null;
    let resolvedPic = null;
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
          resolvedSub = `${card.set} #${numStr}${cinfo.rarity ? ' · ' + cinfo.rarity : ''} · ${card.year || '?'} · id=${card.id}`;
        }
        const picId = cinfo.picture?.front?.image || cinfo.picture?.image || (typeof cinfo.picture === 'string' ? cinfo.picture : null);
        if (picId) resolvedPic = `https://img.cardcorpus.com/s1/480/${picId}.avif`;
      }
    }
    const result = { sub: resolvedSub, picUrl: resolvedPic };
    state.cardArtCache.set(card.id, result);
    if (expandRoot.isConnected) applyCardArtToDom(expandRoot, result);
  } catch (e) {
    if (expandRoot.isConnected && noImg) {
      noImg.classList.remove('is-loading');
      noImg.innerHTML = escHtml(t('noArt'));
    }
  }
}

function buildExpandTr(card, scope) {
  const parsed = splitCardName(card.name);
  const buyInfo = getCondInfo('buyCond', '4');
  const sellInfo = getCondInfo('sellCond', '2');
  const isFav = state.favIds.has(card.id);
  const existingWatch = state.watchlist.find((w) => w.id === card.id);
  const hasHolo = card.lowH != null || card.trendH != null || card.avg30H != null || card.avg7H != null || card.avg1H != null || card.avgH != null;

  const trExp = document.createElement('tr');
  trExp.className = 'expand-row';
  trExp.dataset.expandId = String(card.id);

  const verMap = state.verifiedConds[card.id] || {};
  const benchBase = card.bench || card.resale || 0;

  const condRowsHtml = COND_ORDER.map((cid) => {
    const info = COND_MAP[cid];
    const lbl = state.lang === 'fr' ? info.fr : info.en;
    const isBuy = cid === buyInfo.val;
    const isSell = cid === sellInfo.val;
    const pct = Math.round((info.factor || 1) * 100);
    const estPrice = benchBase > 0 ? Math.round(benchBase * (info.factor || 1) * 100) / 100 : null;
    const verVal = verMap[cid];
    const hasVer = verVal != null && verVal > 0;
    return `
      <div class="cond-row ${isBuy || isSell ? 'is-active' : ''}">
        <div class="cond-row-l">
          <span class="cond-code">${info.code}</span>
          <span class="cond-name">${escHtml(lbl)}</span>
          <span class="cond-pct">${pct}%</span>
          ${isBuy ? `<span class="var-pill buy-tag">${t('buyBadge')}</span>` : ''}
          ${isSell ? `<span class="var-pill sell-tag">${t('sellBadge')}</span>` : ''}
          ${hasVer ? '<span class="ver-tag">&#10003;</span>' : ''}
        </div>
        <div class="cond-row-r">
          <span class="cond-est" title="Estimated from Cardmarket benchmark (~${pct}%)">${estPrice != null ? '~' + fmtEur(estPrice) : '-'}</span>
          <input type="number" step="0.01" min="0" class="neu-well cond-ver-in" data-cond="${cid}" value="${hasVer ? verVal : ''}" placeholder="Live €" title="Enter verified Cardmarket price (€)" />
          <a class="cond-link" href="${cmUrl(card.id, cid)}" target="_blank" rel="noopener">${t('openCond')}</a>
        </div>
      </div>
    `;
  }).join('');

  trExp.innerHTML = `
    <td colspan="9">
      <div class="expand-card">
        <div class="expand-head">
          <div class="expand-head-left">
            <h3>${escHtml(parsed.base)}${card.variant === 'Holo' ? ' (Holo)' : ''}</h3>
            <div class="muted exp-sub">${escHtml(card.set)} · ${card.year || '?'} · id=${card.id}</div>
          </div>
          <div class="expand-head-acts">
            <button type="button" class="btn small neu-raised star-btn ${isFav ? 'on' : ''}" data-star="${card.id}" style="width:auto;padding:4px 10px;gap:5px">
              <span>${isFav ? '&#9733;' : '&#9734;'}</span>
              <span>${t('tabFavorites')}</span>
            </button>
            <a class="cond-link cm-act" href="${cmUrl(card.id, '')}" target="_blank" rel="noopener">Cardmarket ↗</a>
            <button type="button" class="btn small neu-raised exp-close">${t('hideBtn')}</button>
          </div>
        </div>

        <div class="expand-grid">
          <div class="exp-art-col">
            <div class="card-art-wrap neu-well">
              <img alt="${escHtml(parsed.base)}" class="card-art exp-art-img hidden" />
              <div class="card-art-placeholder is-loading"><div class="spinner"></div><span>${t('loadingArt')}</span></div>
            </div>
          </div>

          <div class="exp-panel-box neu-raised">
            <div class="exp-panel-title">
              <span>${t('priceTitle')}</span>
              <span class="var-pill ${card.variant === 'Holo' ? 'holo' : ''}">${card.variant || 'Normal'}</span>
            </div>
            <table class="pg-table">
              <thead>
                <tr>
                  <th>${t('colMetric')}</th>
                  <th class="r">${t('colNormal')}</th>
                  ${hasHolo ? `<th class="r">${t('colHolo')}</th>` : ''}
                </tr>
              </thead>
              <tbody>
                <tr><td>${t('mLow')}</td><td class="r">${fmtEur(card.low)}</td>${hasHolo ? `<td class="r">${fmtEur(card.lowH)}</td>` : ''}</tr>
                <tr><td>${t('mAvg1')}</td><td class="r">${fmtEur(card.avg1)}</td>${hasHolo ? `<td class="r">${fmtEur(card.avg1H)}</td>` : ''}</tr>
                <tr><td>${t('mAvg7')}</td><td class="r">${fmtEur(card.avg7)}</td>${hasHolo ? `<td class="r">${fmtEur(card.avg7H)}</td>` : ''}</tr>
                <tr><td>${t('mAvg30')}</td><td class="r">${fmtEur(card.avg30)}</td>${hasHolo ? `<td class="r">${fmtEur(card.avg30H)}</td>` : ''}</tr>
                <tr><td>${t('mTrend')}</td><td class="r">${fmtEur(card.trend)}</td>${hasHolo ? `<td class="r">${fmtEur(card.trendH)}</td>` : ''}</tr>
                <tr><td>${t('mAvgAll')}</td><td class="r">${fmtEur(card.avg)}</td>${hasHolo ? `<td class="r">${fmtEur(card.avgH)}</td>` : ''}</tr>
                <tr>
                  <td><strong>${t('mProfit')}</strong></td>
                  <td class="r profit-num" colspan="${hasHolo ? 2 : 1}">${card.profit >= 0 ? '+' : ''}${fmtEur(card.profit)} <span class="roi-num">(${card.roi.toFixed(1)}%)</span></td>
                </tr>
              </tbody>
            </table>
          </div>

          <div class="exp-panel-box neu-raised exp-conds-col">
            <div class="exp-panel-title">
              <span>${t('condTitle')}</span>
              <div style="display:flex;gap:6px;align-items:center">
                <button type="button" class="mini-btn exp-sync-ct" title="Fetch CardTrader live EU offers / Sync setup">&#9889; Live</button>
                <span class="blue-txt">${buyInfo.code} &rarr; ${sellInfo.code}</span>
              </div>
            </div>
            <div class="cond-matrix">${condRowsHtml}</div>
            <div class="cond-note">${t('condNote')}</div>
          </div>
        </div>

        <div class="exp-watch-bar neu-well">
          <label class="field">
            <span>${t('lblBuyShort')} ${buyInfo.code} (€)</span>
            <input type="number" step="0.01" min="0" class="neu-well exp-buy-in" value="${existingWatch?.buyPrice ?? card.buy}" />
          </label>
          <label class="field">
            <span>${t('lblSellShort')} ${sellInfo.code} (€)</span>
            <input type="number" step="0.01" min="0" class="neu-well exp-sell-in" value="${existingWatch?.sellPrice ?? card.resale}" />
          </label>
          <div class="exp-calc-res neu-raised"></div>
          <label class="field">
            <span>${t('thNotes')}</span>
            <input type="text" class="neu-well exp-notes-in" value="${escHtml(existingWatch?.notes || '')}" placeholder="${t('notesPh')}" />
          </label>
          <button type="button" class="btn blue small exp-save-watch">${t('saveFlip')}</button>
        </div>
      </div>
    </td>
  `;

  const buyIn = trExp.querySelector('.exp-buy-in');
  const sellIn = trExp.querySelector('.exp-sell-in');
  const notesIn = trExp.querySelector('.exp-notes-in');
  const calcOut = trExp.querySelector('.exp-calc-res');

  const refreshMiniCalc = () => {
    const b = parseFloat(buyIn.value) || 0;
    const s = parseFloat(sellIn.value) || 0;
    const fee = parseFloat($('feePct')?.value || '5') || 0;
    const extra = parseFloat($('extraCost')?.value || '0') || 0;
    const cost = b + extra;
    const net = b > 0 && s > 0 ? s * (1 - fee / 100) - cost : null;
    const roi = net !== null && cost > 0 ? (net / cost) * 100 : null;
    calcOut.innerHTML = net !== null
      ? `<span class="profit-num">${net >= 0 ? '+' : ''}${fmtEur(net)}</span> <span class="roi-num">(${roi.toFixed(1)}%)</span>`
      : '<span class="muted">-</span>';
  };
  refreshMiniCalc();
  buyIn.addEventListener('input', refreshMiniCalc);
  sellIn.addEventListener('input', refreshMiniCalc);

  trExp.querySelector('.exp-save-watch').onclick = () => {
    const b = parseFloat(buyIn.value);
    const s = parseFloat(sellIn.value);
    if (Number.isNaN(b) || Number.isNaN(s) || b <= 0 || s <= 0) {
      notify('Invalid Buy / Sell price', 'Enter positive Buy and Sell prices before saving.', { type: 'err', key: 'save' });
      return;
    }
    const fee = parseFloat($('feePct')?.value || '5') || 0;
    const extra = parseFloat($('extraCost')?.value || '0') || 0;
    const cost = b + extra;
    const profit = Number((s * (1 - fee / 100) - cost).toFixed(2));
    const roi = cost > 0 ? Number(((profit / cost) * 100).toFixed(1)) : null;
    const payload = {
      id: card.id, name: card.name, set: card.set, year: card.year,
      buyCond: buyInfo.code, sellCond: sellInfo.code,
      buyPrice: b, sellPrice: s, profit, roi,
      notes: notesIn.value.trim(),
    };
    state.watchlist = [payload, ...state.watchlist.filter((x) => x.id !== card.id)];
    persistWatchlist();
    notify('Saved to Watchlist', `${parsed.base} (${buyInfo.code} → ${sellInfo.code}: ${profit >= 0 ? '+' : ''}${fmtEur(profit)})`, { type: 'ok', key: 'save' });
  };

  trExp.querySelectorAll('.cond-ver-in').forEach((inp) => {
    inp.onclick = (ev) => ev.stopPropagation();
    inp.addEventListener('change', () => {
      const cid = inp.dataset.cond;
      setVerifiedCondPrice(card.id, cid, inp.value);
      const valNum = parseFloat(inp.value);
      if (cid === buyInfo.val && !Number.isNaN(valNum) && valNum > 0) {
        buyIn.value = valNum;
        refreshMiniCalc();
      }
      if (cid === sellInfo.val && !Number.isNaN(valNum) && valNum > 0) {
        sellIn.value = valNum;
        refreshMiniCalc();
      }
      runQuery();
      renderFavorites();
      notify('Verified price saved', `${parsed.base} (${COND_MAP[cid]?.code})`, { type: 'ok', duration: 2200, key: 'verprice' });
    });
  });

  trExp.querySelector('.exp-sync-ct').onclick = (ev) => {
    ev.stopPropagation();
    fetchCardTraderForCard(card, ev.currentTarget);
  };

  trExp.querySelector(`[data-star]`).onclick = (ev) => {
    ev.stopPropagation();
    toggleFavorite(card);
  };
  trExp.querySelector('.exp-close').onclick = () => {
    state.expandedId = null;
    state.expandedScope = null;
    if (scope === 'favorites') renderFavorites();
    else renderCardsTable();
  };

  return trExp;
}

function toggleExpand(card, scope) {
  if (state.expandedId === card.id && state.expandedScope === scope) {
    state.expandedId = null;
    state.expandedScope = null;
  } else {
    state.expandedId = card.id;
    state.expandedScope = scope;
  }
  if (scope === 'favorites') renderFavorites();
  else renderCardsTable();
}

function attachCardRowHandlers(tr, card, scope) {
  tr.querySelector('[data-star]').onclick = (ev) => {
    ev.stopPropagation();
    toggleFavorite(card);
  };
  tr.querySelectorAll('a.cond-link').forEach((a) => {
    a.onclick = (ev) => ev.stopPropagation();
  });
  tr.querySelector('[data-toggle]').onclick = (ev) => {
    ev.stopPropagation();
    toggleExpand(card, scope);
  };
  tr.onclick = () => toggleExpand(card, scope);
}

function renderCardsTable() {
  const tbody = $('cardsBody');
  if (!tbody) return;
  if (!state.items.length) {
    const yMin = parseInt($('yearMinNum').value || '1995', 10);
    const yMax = parseInt($('yearMaxNum').value || '2030', 10);
    const lMin = parseFloat($('minLowNum').value || '0') || 0;
    const lMax = parseFloat($('maxLowNum').value || '10000') || 10000;
    const isGradeBuy = $('buyBasis')?.value === 'grade';
    const hint = (yMin > yMax) ? 'Year Min > Year Max. ' : (lMin > lMax ? 'Buy Min > Buy Max. ' : (isGradeBuy ? 'Est. Grade Buy narrows spreads (try lower Min ROI % or Cardmarket Low). ' : ''));
    tbody.innerHTML = `<tr><td colspan="9" class="empty">${escHtml(hint)}No matching cards. ${isGradeBuy ? '<button type="button" class="cond-link expand-btn" id="btnUseLowInline">Use Cardmarket Low</button> ' : ''}<button type="button" class="cond-link expand-btn" id="btnResetInline">${t('btnReset')}</button></td></tr>`;
    const rbtn = $('btnResetInline');
    if (rbtn) rbtn.onclick = resetFilters;
    const lbtn = $('btnUseLowInline');
    if (lbtn) lbtn.onclick = () => { $('buyBasis').value = 'low'; saveFilters(); runQuery(); renderFavorites(); };
    return;
  }

  tbody.innerHTML = '';
  const frag = document.createDocumentFragment();
  let expPending = null;
  for (const c of state.items) {
    const isExp = state.expandedId === c.id && state.expandedScope === 'screener';
    const tr = document.createElement('tr');
    tr.className = 'card-row' + (isExp ? ' expanded' : '');
    tr.dataset.id = String(c.id);
    tr.innerHTML = buildRowHtml(c, isExp);
    attachCardRowHandlers(tr, c, 'screener');
    frag.appendChild(tr);
    if (isExp) {
      const trExp = buildExpandTr(c, 'screener');
      frag.appendChild(trExp);
      expPending = [trExp, c];
    }
  }
  tbody.appendChild(frag);
  if (expPending) populateExpandArt(expPending[0], expPending[1]);
}

function loadFavorites() {
  try {
    const raw = safeStorageGet(FAV_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    state.favorites = Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    state.favorites = [];
  }
  state.favIds = new Set(state.favorites.map((x) => x.id));
  if ($('favCountBadge')) $('favCountBadge').textContent = state.favorites.length;
  renderFavorites();
}

function persistFavorites() {
  state.favIds = new Set(state.favorites.map((x) => x.id));
  safeStorageSet(FAV_KEY, JSON.stringify(state.favorites));
  if ($('favCountBadge')) $('favCountBadge').textContent = state.favorites.length;
  renderCardsTable();
  renderFavorites();
}

function toggleFavorite(card) {
  const baseName = splitCardName(card.name).base;
  if (state.favIds.has(card.id)) {
    state.favorites = state.favorites.filter((x) => x.id !== card.id);
    if (state.expandedScope === 'favorites' && state.expandedId === card.id) {
      state.expandedId = null;
      state.expandedScope = null;
    }
    persistFavorites();
    notify(state.lang === 'fr' ? 'Retiré des favoris' : 'Removed from Favorites', baseName, { type: 'info', duration: 2200, key: 'fav' });
  } else {
    state.favorites = [card, ...state.favorites.filter((x) => x.id !== card.id)];
    persistFavorites();
    notify(state.lang === 'fr' ? 'Ajouté aux favoris ★' : 'Added to Favorites ★', baseName, { type: 'ok', duration: 2400, key: 'fav' });
  }
  document.querySelectorAll(`.star-btn[data-star="${card.id}"]`).forEach((b) => {
    b.classList.remove('pop');
    void b.offsetWidth;
    b.classList.add('pop');
  });
}

function renderFavorites() {
  const tbody = $('favBody');
  if (!tbody) return;
  const q = ($('favSearch')?.value || '').trim().toLowerCase();
  const list = state.favorites
    .map((f) => {
      const live = state.byId.get(f.id);
      return live ? enrichRawRecord(live, f.variant || 'Normal') : f;
    })
    .filter((f) => !q || String(f.name || '').toLowerCase().includes(q) || String(f.set || '').toLowerCase().includes(q));

  if (!list.length) {
    tbody.innerHTML = `<tr><td colspan="9" class="empty">${escHtml(t('favEmpty'))}</td></tr>`;
    return;
  }

  tbody.innerHTML = '';
  const frag = document.createDocumentFragment();
  let expPending = null;
  for (const c of list) {
    const isExp = state.expandedId === c.id && state.expandedScope === 'favorites';
    const tr = document.createElement('tr');
    tr.className = 'card-row' + (isExp ? ' expanded' : '');
    tr.dataset.id = String(c.id);
    tr.innerHTML = buildRowHtml(c, isExp);
    attachCardRowHandlers(tr, c, 'favorites');
    frag.appendChild(tr);
    if (isExp) {
      const trExp = buildExpandTr(c, 'favorites');
      frag.appendChild(trExp);
      expPending = [trExp, c];
    }
  }
  tbody.appendChild(frag);
  if (expPending) populateExpandArt(expPending[0], expPending[1]);
}

function exportFavoritesCsv() {
  if (!state.favorites.length) {
    notify('Favorites empty', 'Star at least one card before exporting.', { type: 'warn', key: 'favcsv' });
    return;
  }
  const cols = ['id', 'name', 'set', 'year', 'variant', 'buy', 'resale', 'profit', 'roi'];
  const lines = [cols.join(',')];
  for (const f of state.favorites) {
    const live = state.byId.get(f.id);
    const item = live ? enrichRawRecord(live, f.variant || 'Normal') : f;
    lines.push(cols.map((k) => `"${String(item[k] ?? '').replace(/"/g, '""')}"`).join(','));
  }
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'cardmarket_favorites.csv';
  a.click();
  notify('CSV exported', `${state.favorites.length} favorite card(s) downloaded.`, { type: 'ok', duration: 2600, key: 'favcsv' });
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
  if (!tbody) return;
  if (!state.watchlist.length) {
    tbody.innerHTML = `<tr><td colspan="8" class="empty">${escHtml(t('watchEmpty'))}</td></tr>`;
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
          <button type="button" class="cond-link" data-del="${w.id}">Remove</button>
        </div>
      </td>
    `;
    tr.querySelector('[data-del]').onclick = () => {
      state.watchlist = state.watchlist.filter((x) => x.id !== w.id);
      persistWatchlist();
      notify('Removed from Watchlist', splitCardName(w.name).base, { type: 'info', duration: 2400, key: 'watch' });
    };
    tbody.appendChild(tr);
  }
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
  notify('CSV exported', `${state.watchlist.length} verified flip(s) downloaded.`, { type: 'ok', duration: 2600, key: 'csv' });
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
    buyBasis: $('buyBasis').value,
    variantMode: $('variantMode').value,
    buyCond: $('buyCond').value,
    sellCond: $('sellCond').value,
    regionLang: $('regionLang')?.value || 'eng',
    linkLang: $('linkLang').value,
    excludeOutliers: $('excludeOutliers').checked,
    onlyLiquid: $('onlyLiquid').checked,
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
    if (obj.buyBasis) $('buyBasis').value = obj.buyBasis;
    if (obj.variantMode) {
      $('variantMode').value = obj.variantMode;
      document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => {
        x.classList.toggle('active', x.dataset.val === obj.variantMode);
      });
    }
    if (obj.buyCond) $('buyCond').value = obj.buyCond;
    if (obj.sellCond) $('sellCond').value = obj.sellCond;
    if (obj.regionLang && REGION_PRESETS[obj.regionLang]) {
      applyRegion(obj.regionLang, false);
    } else if (obj.linkLang !== undefined) {
      $('linkLang').value = String(obj.linkLang);
    } else if (typeof obj.englishOnlyLinks === 'boolean') {
      $('linkLang').value = obj.englishOnlyLinks ? '1' : '';
    }
    if (typeof obj.excludeOutliers === 'boolean') $('excludeOutliers').checked = obj.excludeOutliers;
    if (typeof obj.onlyLiquid === 'boolean') $('onlyLiquid').checked = obj.onlyLiquid;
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
  $('buyBasis').value = 'low';
  $('variantMode').value = 'standard';
  document.querySelectorAll('#variantSeg .seg-btn').forEach((x) => x.classList.toggle('active', x.dataset.val === 'standard'));
  $('buyCond').value = '4';
  $('sellCond').value = '2';
  $('excludeOutliers').checked = true;
  $('onlyLiquid').checked = true;
  $('includeUnmapped').checked = false;
  $('cardSearch').value = '';
  $('expSearch').value = '';
  $('sortBy').value = 'profit';
  $('sortDir').value = 'desc';
  $('pageLimit').value = '200';
  applyRegion('eng', false);
  state.expandedId = null;
  state.expandedScope = null;
  refreshAllSliders();
  saveFilters();
  runQuery();
  renderFavorites();
  renderWatchlist();
  notify('Filters reset', 'Restored default era and profit sliders.', { type: 'info', duration: 2400, key: 'reset' });
}

function toggleMobileFilters(open) {
  if (open) $('sidebar').scrollTop = 0;
  $('sidebar').classList.toggle('open', open);
  $('sidebarBackdrop').classList.toggle('hidden', !open);
}

function switchTab(tabName) {
  document.querySelectorAll('.tab-btn').forEach((x) => x.classList.toggle('active', x.dataset.tab === tabName));
  $('viewScreener').classList.toggle('hidden', tabName !== 'screener');
  $('viewFavorites').classList.toggle('hidden', tabName !== 'favorites');
  $('viewWatchlist').classList.toggle('hidden', tabName !== 'watchlist');
  if (tabName === 'favorites') renderFavorites();
  if (tabName === 'watchlist') renderWatchlist();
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

  applyTheme(safeStorageGet(THEME_KEY) || 'dark');
  applyLanguage(safeStorageGet(LANG_KEY) || 'en');

  $('btnThemeToggle').onclick = () => applyTheme(state.theme === 'dark' ? 'light' : 'dark');
  $('btnLangToggle').onclick = () => applyLanguage(state.lang === 'en' ? 'fr' : 'en');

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

  ['yearMin', 'yearMax', 'yearMinNum', 'yearMaxNum', 'minProfit', 'minProfitNum', 'minRoi', 'minRoiNum', 'minLow', 'minLowNum', 'maxLow', 'maxLowNum', 'minTrend', 'minTrendNum', 'feePct', 'extraCost', 'resaleMode', 'buyBasis', 'excludeOutliers', 'onlyLiquid', 'includeUnmapped', 'cardSearch', 'sortBy', 'sortDir', 'pageLimit'].forEach((id) => {
    $(id).addEventListener('input', () => { saveFilters(); scheduleQuery(); });
    $(id).addEventListener('change', () => { saveFilters(); scheduleQuery(20); });
  });
  ['buyCond', 'sellCond'].forEach((id) => {
    $(id).addEventListener('change', () => {
      saveFilters();
      runQuery();
      renderFavorites();
    });
  });

  document.querySelectorAll('#regionBtns .reg-btn').forEach((btn) => {
    btn.onclick = () => applyRegion(btn.dataset.reg, true);
  });

  $('expSearch').addEventListener('input', renderExpansions);
  $('favSearch').addEventListener('input', renderFavorites);
  $('btnExpNone').onclick = () => { state.selectedExpIds.clear(); renderExpansions(); scheduleQuery(20); };
  $('btnExpVis').onclick = () => {
    for (const e of visibleExpansions()) state.selectedExpIds.add(e.idExpansion);
    renderExpansions();
    scheduleQuery(20);
  };

  $('btnLiveSync').onclick = () => $('syncModalBackdrop')?.classList.remove('hidden');
  $('btnCloseSyncModal').onclick = () => $('syncModalBackdrop')?.classList.add('hidden');
  $('syncModalBackdrop').onclick = (ev) => {
    if (ev.target === $('syncModalBackdrop')) $('syncModalBackdrop').classList.add('hidden');
  };
  if ($('bmLink')) $('bmLink').href = buildBookmarkletCode();
  $('btnCopyBm').onclick = async () => {
    const code = buildBookmarkletCode();
    try {
      await navigator.clipboard.writeText(code);
      notify('Bookmarklet copied', 'Save as a browser bookmark and run on any Cardmarket card tab.', { type: 'ok', key: 'bm' });
    } catch (e) {
      notify('Drag button or copy link', 'Copy the Grab CM Prices link URL to add it as a bookmark.', { type: 'info', key: 'bm' });
    }
  };
  const savedCt = safeStorageGet(CT_TOKEN_KEY) || '';
  if ($('ctTokenIn')) $('ctTokenIn').value = savedCt;
  if ($('ctStatus')) $('ctStatus').textContent = savedCt ? 'Token saved' : 'Not configured';
  $('btnTestCt').onclick = async () => {
    const tok = ($('ctTokenIn').value || '').trim();
    if (!tok) { notify('Enter token', 'Paste your CardTrader Bearer token first.', { type: 'warn', key: 'ct' }); return; }
    $('ctStatus').textContent = 'Testing...';
    try {
      const res = await fetch('./api/ct?action=test', { headers: { 'X-CT-Token': tok } });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
      safeStorageSet(CT_TOKEN_KEY, tok);
      $('ctStatus').textContent = `Connected (${data.name})`;
      notify('CardTrader connected', `Live EU pricing active for ${data.name}.`, { type: 'ok', key: 'ct' });
    } catch (err) {
      $('ctStatus').textContent = 'Auth error';
      notify('CardTrader test failed', err.message, { type: 'err', key: 'ct' });
    }
  };
  $('btnClearCt').onclick = () => {
    safeStorageSet(CT_TOKEN_KEY, '');
    if ($('ctTokenIn')) $('ctTokenIn').value = '';
    if ($('ctStatus')) $('ctStatus').textContent = 'Not configured';
    notify('Token cleared', '', { type: 'info', key: 'ct' });
  };
  window.addEventListener('hashchange', checkHashImport);

  $('btnReloadData').onclick = () => bootData(true);
  $('btnResetFilters').onclick = resetFilters;
  $('btnResetMobile').onclick = () => { toggleMobileFilters(false); resetFilters(); };
  $('btnMobileFilters').onclick = () => toggleMobileFilters(true);
  $('btnCloseFilters').onclick = () => toggleMobileFilters(false);
  $('sidebarBackdrop').onclick = () => toggleMobileFilters(false);

  document.querySelectorAll('.tab-btn').forEach((b) => {
    b.onclick = () => switchTab(b.dataset.tab);
  });

  $('btnExportCsv').onclick = exportCsv;
  $('btnExportFavCsv').onclick = exportFavoritesCsv;
  $('btnClearFavs').onclick = () => {
    if (!state.favorites.length) return;
    state.favorites = [];
    if (state.expandedScope === 'favorites') {
      state.expandedId = null;
      state.expandedScope = null;
    }
    persistFavorites();
    notify(state.lang === 'fr' ? 'Favoris vidés' : 'Favorites cleared', '', { type: 'info', duration: 2200, key: 'fav' });
  };

  loadVerifiedConds();
  loadFavorites();
  loadWatchlist();
  checkHashImport();
  bootData(false);
}

init();
