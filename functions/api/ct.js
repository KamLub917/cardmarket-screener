const CT_API = 'https://api.cardtrader.com/api/v2';

const CM_LANG_TO_CT = {
  '1': 'en',
  '2': 'fr',
  '3': 'de',
  '4': 'es',
  '5': 'it',
  '6': 'zh-CN',
  '7': 'jp',
  '8': 'pt',
  '10': 'ko',
};

const CT_COND_TO_CM = {
  'mint': '1',
  'near mint': '2',
  'slightly played': '3',
  'moderately played': '4',
  'played': '6',
  'heavily played': '6',
  'poor': '7',
};

function normText(s) {
  return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function jsonRes(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function ctFetch(path, token, cacheSec = 0) {
  const url = `${CT_API}${path}`;
  if (cacheSec > 0 && typeof caches !== 'undefined') {
    const cacheKey = new Request(url, { method: 'GET' });
    const hit = await caches.default.match(cacheKey);
    if (hit) return await hit.json();
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) {
      const txt = await res.text();
      throw new Error(`CardTrader ${res.status}: ${txt.slice(0, 140)}`);
    }
    const data = await res.json();
    const toCache = new Response(JSON.stringify(data), {
      headers: { 'Content-Type': 'application/json', 'Cache-Control': `public, max-age=${cacheSec}` },
    });
    await caches.default.put(cacheKey, toCache);
    return data;
  }

  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`CardTrader ${res.status}: ${txt.slice(0, 140)}`);
  }
  return await res.json();
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  const token = (request.headers.get('X-CT-Token') || env.CARDTRADER_TOKEN || '').trim();
  if (!token) {
    return jsonRes({ ok: false, error: 'Missing CardTrader API token' }, 401);
  }

  const action = u.searchParams.get('action') || '';
  if (action === 'test') {
    try {
      const info = await ctFetch('/info', token, 0);
      return jsonRes({ ok: true, name: info.name || info.username || 'CardTrader' });
    } catch (err) {
      return jsonRes({ ok: false, error: err.message }, 401);
    }
  }

  const idProduct = (u.searchParams.get('idProduct') || '').trim();
  if (!/^\d+$/.test(idProduct)) {
    return jsonRes({ ok: false, error: 'Invalid numeric idProduct' }, 400);
  }

  const setName = u.searchParams.get('setName') || '';
  const cardName = u.searchParams.get('cardName') || '';
  const langCode = CM_LANG_TO_CT[u.searchParams.get('lang') || ''] || '';
  const foilOnly = u.searchParams.get('foil') === '1';

  try {
    const exps = await ctFetch('/expansions', token, 21600);
    const pkExps = Array.isArray(exps) ? exps.filter((e) => e.game_id === 5) : [];
    const targetSet = normText(setName);
    let matchedExp = pkExps.find((e) => normText(e.name) === targetSet);
    if (!matchedExp && targetSet) {
      matchedExp = pkExps.find((e) => normText(e.name).includes(targetSet) || targetSet.includes(normText(e.name)));
    }
    if (!matchedExp) {
      return jsonRes({ ok: false, error: `Expansion "${setName}" not matched on CardTrader` }, 404);
    }

    const bps = await ctFetch(`/blueprints/export?expansion_id=${matchedExp.id}`, token, 21600);
    const pidNum = Number(idProduct);
    let bp = Array.isArray(bps)
      ? bps.find((b) => Array.isArray(b.card_market_ids) && b.card_market_ids.includes(pidNum))
      : null;

    if (!bp && cardName && Array.isArray(bps)) {
      const targetCard = normText(cardName.split(/[\[(]/)[0]);
      bp = bps.find((b) => normText(b.name) === targetCard)
        || bps.find((b) => normText(b.name).includes(targetCard));
    }
    if (!bp) {
      return jsonRes({ ok: false, error: `Card #${idProduct} not mapped in CardTrader ${matchedExp.name}` }, 404);
    }

    let prodPath = `/marketplace/products?blueprint_id=${bp.id}`;
    if (langCode) prodPath += `&language=${encodeURIComponent(langCode)}`;
    const productsPayload = await ctFetch(prodPath, token, 0);
    const items = Array.isArray(productsPayload)
      ? productsPayload
      : (productsPayload[String(bp.id)] || []);

    const lowestByCond = {};
    const countsByCond = {};
    for (const item of items) {
      if (!item || !item.price) continue;
      if (foilOnly && item.properties_hash && item.properties_hash.pokemon_foil === false) continue;
      const cents = Number(item.price.cents);
      if (!cents || cents <= 0) continue;
      const eur = Math.round(cents) / 100;
      const rawCond = String(item.properties_hash?.condition || '').toLowerCase().trim();
      const cmId = CT_COND_TO_CM[rawCond];
      if (!cmId) continue;
      countsByCond[cmId] = (countsByCond[cmId] || 0) + 1;
      if (lowestByCond[cmId] === undefined || eur < lowestByCond[cmId]) {
        lowestByCond[cmId] = eur;
      }
    }

    return jsonRes({
      ok: true,
      source: 'cardtrader',
      blueprintId: bp.id,
      blueprintName: bp.name,
      expansion: matchedExp.name,
      offersCount: items.length,
      lowestByCond,
      countsByCond,
    });
  } catch (err) {
    return jsonRes({ ok: false, error: err.message }, 502);
  }
}
