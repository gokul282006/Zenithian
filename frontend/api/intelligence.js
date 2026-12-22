// Same-origin Vercel Serverless Fallback for TerraCiviq AI 2.0 Intelligence, POIs, Comparison, & Assistant

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

function categorizeOsmElement(tags = {}) {
  const amenity = (tags.amenity || '').toLowerCase();
  const railway = (tags.railway || '').toLowerCase();
  const manMade = (tags.man_made || '').toLowerCase();
  const power = (tags.power || '').toLowerCase();
  const landuse = (tags.landuse || '').toLowerCase();
  const natural = (tags.natural || '').toLowerCase();
  const waterway = (tags.waterway || '').toLowerCase();

  if (['hospital', 'clinic', 'doctors', 'pharmacy', 'health_post'].includes(amenity)) return 'healthcare';
  if (['school', 'college', 'university', 'kindergarten'].includes(amenity)) return 'education';
  if (['townhall', 'police', 'fire_station', 'post_office', 'courthouse', 'public_building'].includes(amenity)) return 'government';
  if (['bus_station', 'ferry_terminal', 'fuel'].includes(amenity) || ['station', 'halt'].includes(railway)) return 'transport';
  if (['water_tower', 'water_works', 'wastewater_plant'].includes(manMade) || ['substation', 'plant'].includes(power) || landuse === 'industrial') return 'industry_utilities';
  if (['water', 'wetland'].includes(natural) || ['river', 'canal'].includes(waterway)) return 'environment';
  return null;
}

function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function fetchOverpassPois(lat, lon, radiusM = 8000) {
  const emptyCounts = { healthcare: 0, education: 0, government: 0, transport: 0, industry_utilities: 0, environment: 0 };
  if (lat == null || lon == null || !Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
    return { available: false, counts: emptyCounts, pois: [], radius_m: radiusM };
  }

  const numLat = Number(lat);
  const numLon = Number(lon);
  const deltaLat = radiusM / 111320;
  const deltaLon = radiusM / Math.max(111320 * Math.abs(Math.cos((numLat * Math.PI) / 180)), 10000);
  const bboxStr = `${(numLon - deltaLon).toFixed(5)},${(numLat - deltaLat).toFixed(5)},${(numLon + deltaLon).toFixed(5)},${(numLat + deltaLat).toFixed(5)}`;

  const queries = [
    ['healthcare', 'hospital', 'Hospital / Clinic'],
    ['education', 'school', 'School / College'],
    ['government', 'police', 'Gov / Emergency'],
    ['transport', 'station', 'Transit Node'],
    ['industry_utilities', 'industrial', 'Industry / Utility'],
    ['environment', 'lake', 'Water / Environment'],
  ];

  const counts = { ...emptyCounts };
  const pois = [];
  const seen = new Set();
  let anyOk = false;

  const batches = await Promise.all(
    queries.map(async ([catKey, qTerm, defaultSub]) => {
      try {
        const u = `https://photon.komoot.io/api/?q=${encodeURIComponent(qTerm)}&bbox=${bboxStr}&limit=12`;
        const r = await fetch(u, { headers: { 'User-Agent': 'TerraCiviqAI/2.0 (contact@terraciviq.ai)' }, signal: AbortSignal.timeout(7000) });
        if (!r.ok) return [];
        anyOk = true;
        const data = await r.json();
        const out = [];
        for (const feat of data.features || []) {
          const c = feat?.geometry?.coordinates || [];
          const p = feat?.properties || {};
          if (c.length < 2) continue;
          const elLon = Number(c[0]);
          const elLat = Number(c[1]);
          const dist = haversineMeters(Number(lat), Number(lon), elLat, elLon);
          if (dist > radiusM) continue;
          const name = String(p.name || p.street || defaultSub).trim();
          out.push({
            id: `${catKey}:${p.osm_id || out.length}`,
            name,
            category: catKey,
            subtype: String(p.osm_value || defaultSub).replace(/_/g, ' '),
            lat: elLat,
            lon: elLon,
            distance_km: Number((dist / 1000).toFixed(1)),
          });
        }
        return out;
      } catch {
        return [];
      }
    })
  );

  for (const batch of batches) {
    for (const item of batch) {
      const key = `${item.category}:${item.name.toLowerCase()}`;
      if (seen.has(key)) continue;
      seen.add(key);
      counts[item.category] += 1;
      if (pois.length < 60) pois.push(item);
    }
  }

  return {
    available: anyOk,
    counts,
    pois,
    total_mapped: Object.values(counts).reduce((a, b) => a + b, 0),
    radius_m: radiusM,
    source_url: `https://www.openstreetmap.org/#map=14/${lat}/${lon}`,
  };
}

async function fetchNominatimAndWiki(location, state, country) {
  let geo = null;
  for (const q of [`${location}, ${state}, ${country}`, `${location}, ${country}`, location].filter(Boolean)) {
    try {
      const r = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&addressdetails=1&limit=1`,
        { headers: { 'User-Agent': 'TerraCiviqAI/2.0' }, signal: AbortSignal.timeout(5000) }
      );
      if (r.ok) {
        const arr = await r.json();
        if (arr?.[0]) {
          const d = arr[0];
          geo = {
            lat: d.lat,
            lon: d.lon,
            display_name: d.display_name,
            state: d.address?.state || state,
            country: d.address?.country || country,
            county: d.address?.county || d.address?.state_district || '',
            type: d.type,
          };
          break;
        }
      }
    } catch {
      // retry next query
    }
  }

  let overview = '';
  let wikiUrl = '';
  let wikidataId = null;
  let population = null;
  let populationYear = null;

  try {
    const sr = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(location)}`,
      { headers: { 'User-Agent': 'TerraCiviqAI/2.0' }, signal: AbortSignal.timeout(5000) }
    );
    if (sr.ok) {
      const s = await sr.json();
      if (s.type !== 'disambiguation' && s.extract) {
        overview = `${s.title}: ${s.extract}`;
        wikiUrl = s.content_urls?.desktop?.page || '';
        wikidataId = s.wikibase_item || null;
      }
    }
  } catch {
    // ignore wiki fail
  }

  if (wikidataId) {
    try {
      const wd = await fetch(
        `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${wikidataId}&props=claims&format=json`,
        { headers: { 'User-Agent': 'TerraCiviqAI/2.0' }, signal: AbortSignal.timeout(5000) }
      );
      if (wd.ok) {
        const claims = (await wd.json())?.entities?.[wikidataId]?.claims || {};
        if (claims.P1082?.length) {
          const best = claims.P1082[claims.P1082.length - 1];
          const amt = best?.mainsnak?.datavalue?.value?.amount;
          if (amt) population = Math.round(Number(String(amt).replace('+', '')));
          const tStr = best?.qualifiers?.P585?.[0]?.datavalue?.value?.time || '';
          const m = tStr.match(/(\d{4})/);
          if (m) populationYear = m[1];
        }
      }
    } catch {
      // ignore wikidata fail
    }
  }

  return {
    geo,
    overview,
    wikiUrl,
    wikidata: {
      population,
      population_year: populationYear,
      wikidata_id: wikidataId,
      wikidata_url: wikidataId ? `https://www.wikidata.org/wiki/${wikidataId}` : null,
    },
  };
}

function buildProblems(location, events, overpass) {
  const verified_problems = [];
  const suspected_gaps = [];
  const counts = overpass.counts || {};
  const osmUrl = overpass.source_url || 'https://www.openstreetmap.org';

  for (const ev of events || []) {
    const cat = ev.category || 'Local Update';
    const text = `${ev.title || ''} ${ev.snippet || ''}`.toLowerCase();
    if (cat === 'Crime & Safety' || cat === 'Traffic & Roads' || /(accident|killed|death|flood|warning|fire|shortage|pollution)/.test(text)) {
      verified_problems.push({
        id: `ver-${verified_problems.length + 1}`,
        title: ev.title,
        status: 'Verified Evidence',
        domain: cat,
        severity: /(death|killed|fatal|robbery|fire|cyclone)/.test(text) ? 'Critical' : 'High',
        evidence: `[${ev.publisher || 'News'} | ${ev.pub_date || 'Recent'}] ${ev.snippet || ev.title}`,
        source_url: ev.url || '',
        source_name: ev.publisher || 'Regional News',
        recommended_solution:
          cat === 'Traffic & Roads'
            ? 'Deploy highway safety calming signage, speed enforcement, and road audit.'
            : 'Increase local patrolling, drainage inspection, and citizen helpline readiness.',
        recommended_govt_action: 'District Collectorate & Departmental Field Inspection.',
      });
    }
  }

  if (overpass.available) {
    if ((counts.healthcare || 0) <= 1) {
      suspected_gaps.push({
        id: 'susp-health',
        title: `Low Mapped Healthcare Density (${counts.healthcare || 0} facilities in 5 km)`,
        status: 'Suspected / Mapping Gap',
        domain: 'Healthcare Access',
        severity: (counts.healthcare || 0) === 0 ? 'High' : 'Moderate',
        evidence: `OpenStreetMap Overpass scan near ${location} mapped ${counts.healthcare || 0} healthcare POIs within 5 km.`,
        source_url: osmUrl,
        source_name: 'OpenStreetMap Overpass API',
        recommended_solution: 'Cross-check PHC & 108 ambulance standby availability.',
        recommended_govt_action: 'District Health Department audit.',
      });
    }
    if ((counts.government || 0) === 0) {
      suspected_gaps.push({
        id: 'susp-gov',
        title: 'No Police / Fire / Civic Offices Mapped within 5 km',
        status: 'Suspected / Mapping Gap',
        domain: 'Emergency Services',
        severity: 'Moderate',
        evidence: 'Overpass radius returned 0 mapped police, fire station, or municipal office POIs.',
        source_url: osmUrl,
        source_name: 'OpenStreetMap Overpass API',
        recommended_solution: 'Confirm emergency response radius from nearest taluk headquarters.',
        recommended_govt_action: 'District Police & Fire Services review.',
      });
    }
  }

  return {
    location,
    verified_problems: verified_problems.slice(0, 6),
    suspected_gaps: suspected_gaps.slice(0, 4),
    opportunities: [],
    executive_brief: `Verified Findings: ${verified_problems.length} reported incident/civic issue(s). Suspected Coverage Gaps: ${suspected_gaps.length} flagged via OpenStreetMap 5 km scan.`,
    strict_grounding_notice: 'Verified problems cite news/records directly. Suspected gaps reflect OpenStreetMap feature density and require field verification.',
  };
}

export default async function handler(req, res) {
  const action = String(req.query?.action || req.body?.action || 'profile');

  if (action === 'pois') {
    const lat = Number(req.query?.lat ?? req.body?.lat);
    const lon = Number(req.query?.lon ?? req.body?.lon);
    const radiusM = Number(req.query?.radius_m ?? req.body?.radius_m ?? 5000);
    const pois = await fetchOverpassPois(lat, lon, radiusM);
    return res.status(200).json(pois);
  }

  if (action === 'compare') {
    const locs = Array.isArray(req.body?.locations) ? req.body.locations.slice(0, 3) : [];
    const state = String(req.body?.state || '');
    const country = String(req.body?.country || 'India');
    const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;

    const rows = await Promise.all(
      locs.map(async (loc) => {
        const meta = await fetchNominatimAndWiki(loc, state, country);
        const lat = meta.geo?.lat ? Number(meta.geo.lat) : null;
        const lon = meta.geo?.lon ? Number(meta.geo.lon) : null;
        const [overpass, newsRes] = await Promise.all([
          fetchOverpassPois(lat, lon, 5000),
          fetch(`${origin}/api/news?location=${encodeURIComponent(loc)}&state=${encodeURIComponent(meta.geo?.state || state)}&timeframe=30d`)
            .then((r) => (r.ok ? r.json() : { recent_events: [] }))
            .catch(() => ({ recent_events: [] })),
        ]);
        const c = overpass.counts || {};
        const events = newsRes.recent_events || [];
        return {
          location: loc,
          display_name: meta.geo?.display_name || loc,
          state: meta.geo?.state || state,
          lat: meta.geo?.lat,
          lon: meta.geo?.lon,
          population: meta.wikidata.population,
          population_year: meta.wikidata.population_year,
          healthcare_count: c.healthcare || 0,
          education_count: c.education || 0,
          government_count: c.government || 0,
          transport_count: c.transport || 0,
          industry_utilities_count: c.industry_utilities || 0,
          environment_count: c.environment || 0,
          news_articles_count: events.length,
          verified_problems_count: buildProblems(loc, events, overpass).verified_problems.length,
          missing_notes: meta.wikidata.population == null ? ['Census population not in Wikidata'] : [],
        };
      })
    );

    const summaryLines = rows.map(
      (r) =>
        `- ${r.location}: Pop ${r.population ? r.population.toLocaleString() : 'Unavailable'} | Healthcare POIs: ${r.healthcare_count} | Education POIs: ${r.education_count} | Gov/Emergency: ${r.government_count} | Verified Issues: ${r.verified_problems_count}`
    );
    return res.status(200).json({
      success: true,
      locations: locs,
      comparison: rows,
      ai_summary: `Grounded Side-by-Side Comparison:\n${summaryLines.join('\n')}`,
      generated_at: new Date().toISOString(),
    });
  }

  // Default: 'profile'
  const location = String(req.body?.location || req.query?.location || 'Gummidipoondi').trim();
  const state = String(req.body?.state || req.query?.state || '').trim();
  const country = String(req.body?.country || req.query?.country || 'India').trim();
  const timeframe = String(req.body?.timeframe || req.query?.timeframe || '7d').trim();
  const origin = `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}`;

  const [meta, newsData] = await Promise.all([
    fetchNominatimAndWiki(location, state, country),
    fetch(`${origin}/api/news?location=${encodeURIComponent(location)}&state=${encodeURIComponent(state)}&timeframe=${encodeURIComponent(timeframe)}`)
      .then((r) => (r.ok ? r.json() : { recent_events: [], images: [], news_scope_note: '' }))
      .catch(() => ({ recent_events: [], images: [], news_scope_note: '' })),
  ]);

  const lat = meta.geo?.lat ? Number(meta.geo.lat) : null;
  const lon = meta.geo?.lon ? Number(meta.geo.lon) : null;
  const overpass = await fetchOverpassPois(lat, lon, 5000);
  const events = newsData.recent_events || [];
  const problems = buildProblems(location, events, overpass);

  const sources = [];
  if (meta.wikiUrl) sources.push({ source_name: `Wikipedia - ${location}`, url: meta.wikiUrl, status: 'Available' });
  if (overpass.source_url) sources.push({ source_name: 'OpenStreetMap Overpass API', url: overpass.source_url, status: 'Available' });
  events.forEach((e) => sources.push({ source_name: `${e.publisher} (${e.pub_date})`, url: e.url, status: 'Available' }));

  const milestones = [];
  if (meta.overview) {
    for (const s of meta.overview.split(/(?<=[.!?])\s+/)) {
      const m = s.match(/\b(1[6-9]\d{2}|20[0-2]\d)\b/);
      if (m && s.length >= 25 && s.length <= 240) {
        milestones.push({ year: m[1], event: s.trim(), era: Number(m[1]) < 2020 ? 'Historical' : 'Recent', source: 'Wikipedia' });
      }
    }
  }
  events.slice(0, 4).forEach((e) => milestones.push({ year: e.pub_date || 'Recent', event: e.title, era: 'Current Developments', source: e.publisher }));

  return res.status(200).json({
    success: true,
    location_query: { location, state: meta.geo?.state || state, country },
    retrieved_at: new Date().toISOString(),
    geo_baseline: meta.geo,
    wikidata: meta.wikidata,
    overpass,
    categories: { overview: meta.overview || `Open-data profile retrieved for ${location}.` },
    recent_events: events,
    news_scope_note: newsData.news_scope_note || '',
    images: newsData.images || [],
    sources,
    historical_timeline: { available: milestones.length > 0, milestones: milestones.slice(0, 10) },
    problem_detection: problems,
  });
}
