const POLITICAL_EXCLUDE = [
  'assembly constituency',
  'lok sabha constituency',
  'rajya sabha',
  'member of legislative assembly',
  'member of the legislative assembly',
  'mla ',
  ' mla',
  'political party',
  'election commission',
  'election result',
  'assembly election',
  'lok sabha election',
  'bye-election',
  'by-election',
  'vote counting',
  'winning candidate',
  'member of parliament',
  'legislative council',
  'politician',
  'எம்.எல்.ஏ',
  'தேர்தல்',
  'முதல்வர்',
  'அமைச்சர்',
];

const DIRECTORY_AND_ENTERTAINMENT_NOISE = [
  'pin code',
  'pincode',
  'postal code',
  'zip code',
  'starting with alphabet',
  'find doctors in',
  'population census',
  'std code',
  'ifsc code',
  'english dub',
  'anime review',
  'episode review',
  'vampire dies',
  'manga chapter',
  'box office collection',
  'movie review',
];

function decodeEntities(str = '') {
  return String(str)
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getTagText(block, tagName) {
  const re = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const m = block.match(re);
  return m ? m[1] : '';
}

function isNoise(title, snippet = '') {
  const combined = ` ${title} ${snippet} `.toLowerCase();
  return (
    POLITICAL_EXCLUDE.some((kw) => combined.includes(kw)) ||
    DIRECTORY_AND_ENTERTAINMENT_NOISE.some((kw) => combined.includes(kw))
  );
}

function escapeRegExp(s = '') {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isLocationRelevant(location, title, snippet = '', extraAliases = []) {
  const loc = (location || '').trim().toLowerCase();
  if (!loc) return true;
  const combined = `${title} ${snippet}`;
  const combinedLower = combined.toLowerCase();

  const wordRe = new RegExp(`\\b${escapeRegExp(loc)}\\b`, 'i');
  if (wordRe.test(combinedLower)) return true;

  const tokens = loc.split(/\s+/).filter((t) => t.length > 3);
  if (
    tokens.length > 1 &&
    tokens.every((t) => new RegExp(`\\b${escapeRegExp(t)}\\b`, 'i').test(combinedLower))
  ) {
    return true;
  }

  for (const alias of extraAliases) {
    const clean = (alias || '').trim();
    if (clean.length >= 3 && combined.includes(clean)) return true;
  }
  return false;
}

function classifyCategory(title, snippet = '') {
  const text = `${title} ${snippet}`.toLowerCase();
  if (
    /(accident|crash|collision|traffic|highway|road|bridge|bus|train|railway|pothole|விபத்து|மோதல்|சாலை|பேருந்து|ரயில்|பலி)/.test(
      text
    )
  ) {
    return 'Traffic & Roads';
  }
  if (
    /(crime|police|arrest|murder|robbery|theft|drug|ganja|seized|assault|pocso|fraud|fire|rescue|கொலை|திருட்டு|போலீஸ்|கைது|கஞ்சா|தீ|மோசடி)/.test(
      text
    )
  ) {
    return 'Crime & Safety';
  }
  if (
    /(rain|flood|water|weather|reservoir|dam|cauvery|power|hospital|health|school|college|மழை|வெள்ளம்|காவிரி|அணை|மருத்துவமனை|மின்சாரம்)/.test(
      text
    )
  ) {
    return 'Civic & Weather';
  }
  return 'Local Update';
}

function formatDate(raw = '') {
  if (!raw) return 'Recent';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return 'Recent';
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

function extractBingRealUrl(link = '') {
  try {
    const u = new URL(link);
    if (u.hostname.includes('bing.com') && u.searchParams.get('url')) {
      return decodeURIComponent(u.searchParams.get('url'));
    }
  } catch {
    // ignore malformed URL
  }
  return link;
}

function coordsToTileUrl(latVal, lonVal, zoom = 13) {
  const lat = Number(latVal);
  const lon = Number(lonVal);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return '';
  const clamped = Math.max(Math.min(lat, 85), -85);
  const latRad = (clamped * Math.PI) / 180;
  const n = 2 ** zoom;
  const x = Math.floor(((lon + 180) / 360) * n);
  const y = Math.floor(((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n);
  return `https://a.basemaps.cartocdn.com/rastertiles/voyager/${zoom}/${x}/${y}.png`;
}

function parseRssXml(xmlText, locClean, matchedTf, feedKind, extraAliases = []) {
  const items = [];
  const itemMatches = xmlText.match(/<item>[\s\S]*?<\/item>/gi) || [];

  for (const block of itemMatches.slice(0, 14)) {
    const titleRaw = getTagText(block, 'title');
    const linkRaw = decodeEntities(getTagText(block, 'link'));
    const pubDateRaw = decodeEntities(getTagText(block, 'pubDate'));
    const descRaw = getTagText(block, 'description');

    let publisher = decodeEntities(
      getTagText(block, 'News:Source') || getTagText(block, 'source')
    );
    let imageUrl = (getTagText(block, 'News:Image') || '').trim();
    if (!imageUrl) {
      const mediaM = block.match(/<(?:media:content|enclosure)[^>]+url=["']([^"']+)["']/i);
      if (mediaM) imageUrl = mediaM[1];
    }
    if (!imageUrl && descRaw) {
      const imgM = descRaw.match(/<img[^>]+src=["']([^"']+)["']/i);
      if (imgM) imageUrl = imgM[1];
    }

    imageUrl = imageUrl.replace(/&amp;/g, '&');
    if (imageUrl.startsWith('http://www.bing.com/th') || imageUrl.startsWith('https://www.bing.com/th')) {
      imageUrl = imageUrl.replace(/^http:\/\//i, 'https://');
      if (!imageUrl.includes('&w=')) imageUrl = `${imageUrl}&w=520&h=300&c=14`;
    } else if (imageUrl.startsWith('http://')) {
      imageUrl = imageUrl.replace(/^http:\/\//i, 'https://');
    }

    let title = decodeEntities(titleRaw);
    if (!publisher && title.includes(' - ')) {
      const idx = title.lastIndexOf(' - ');
      publisher = title.slice(idx + 3).trim();
      title = title.slice(0, idx).trim();
    }
    if (!publisher) publisher = 'Regional News';

    const snippet = decodeEntities(descRaw).slice(0, 220);
    const url = extractBingRealUrl(linkRaw);
    const pubDate = formatDate(pubDateRaw);
    const pubTs = Number.isNaN(Date.parse(pubDateRaw)) ? 0 : Date.parse(pubDateRaw);

    if (!title || !url || title.split(/\s+/).length < 3) continue;
    if (isNoise(title, snippet)) continue;
    if (!isLocationRelevant(locClean, title, snippet, extraAliases)) continue;

    items.push({
      title,
      publisher,
      pub_date: pubDate,
      pub_ts: pubTs,
      snippet: snippet || title,
      url,
      image_url: imageUrl,
      image_is_fallback: false,
      category: classifyCategory(title, snippet),
      source_name: `${publisher} (${pubDate})`,
      timeframe: matchedTf,
      feed: feedKind,
    });
  }
  return items;
}

async function resolveTamilAlias(location) {
  try {
    const u = `https://en.wikipedia.org/w/api.php?action=query&titles=${encodeURIComponent(location)}&prop=langlinks&lllang=ta&redirects=1&format=json&origin=*`;
    const res = await fetch(u, { signal: AbortSignal.timeout(3500) });
    if (!res.ok) return '';
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const taRaw = pages[0]?.langlinks?.[0]?.['*'] || '';
    if (!taRaw) return '';
    const clean = taRaw.replace(/\s*\([^)]*\)/g, '').split(',')[0].trim();
    return clean.length >= 3 ? clean : '';
  } catch {
    return '';
  }
}

async function fetchNominatimDistrictAndCoords(location, state, country) {
  const candidates = [
    [location, state, country].filter(Boolean).join(', '),
    [location, country].filter(Boolean).join(', '),
    location,
  ].filter((v, i, a) => v && a.indexOf(v) === i);

  for (const q of candidates) {
    try {
      const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&addressdetails=1&limit=1`;
      const res = await fetch(url, {
        headers: { 'User-Agent': 'TerraCiviqAI/2.0 (Location Intelligence)' },
        signal: AbortSignal.timeout(4500),
      });
      if (!res.ok) continue;
      const arr = await res.json();
      if (Array.isArray(arr) && arr.length > 0) {
        const d = arr[0];
        const addr = d.address || {};
        return {
          lat: d.lat,
          lon: d.lon,
          district: (addr.county || addr.state_district || '').replace(/\s+district$/i, '').trim(),
          state: addr.state || state || '',
          country: addr.country || country || 'India',
        };
      }
    } catch {
      // try next candidate
    }
  }
  return { lat: null, lon: null, district: '', state: state || '', country: country || 'India' };
}

async function fetchWikimediaImages(location, state) {
  try {
    const q = encodeURIComponent(`${location} ${state || ''}`.trim());
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${q}&gsrlimit=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=960&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const imgs = [];
    for (const p of pages) {
      const ii = p?.imageinfo?.[0];
      const rawUrl = ii?.thumburl || ii?.url;
      const u = rawUrl ? rawUrl.split('?')[0] : '';
      if (u && /\.(jpg|jpeg|png|webp)/i.test(u) && !/flag_of_|coat_of_arms|locator_map/i.test(u)) {
        const altUrl = u.includes('thumb.wikimedia.org/wikipedia/commons/thumb/')
          ? u.replace('thumb.wikimedia.org', 'upload.wikimedia.org')
          : u;
        imgs.push({
          title: (p.title || location).replace(/^File:/, '').replace(/\.[^.]+$/, ''),
          url: altUrl,
          thumbnail: u,
          source: 'Wikimedia Commons',
          description: '',
        });
      }
    }
    return imgs.slice(0, 5);
  } catch {
    return [];
  }
}

async function fetchUnsplashImages(location, state, country) {
  const key = (process.env.UNSPLASH_ACCESS_KEY || '').trim();
  if (!key || !location) return [];
  try {
    const q = encodeURIComponent(`${location} ${state || ''} ${country || ''}`.trim());
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${q}&per_page=4&orientation=landscape&content_filter=high`,
      {
        headers: { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' },
        signal: AbortSignal.timeout(5000),
      }
    );
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.results || [])
      .map((item) => ({
        title: `${location} — ${(item.alt_description || item.description || 'Visual view').slice(0, 48)}`,
        url: item.urls?.regular || item.urls?.small || '',
        thumbnail: item.urls?.small || item.urls?.regular || '',
        source: 'Unsplash',
        description: item.user?.name ? `Photo by ${item.user.name} on Unsplash` : 'Unsplash Photo',
      }))
      .filter((x) => x.url);
  } catch {
    return [];
  }
}

async function fetchOpenverseImages(location, state) {
  try {
    const q = encodeURIComponent(`${location} ${state || ''}`.trim());
    const res = await fetch(`https://api.openverse.org/v1/images/?q=${q}&page_size=6`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.results || [])
      .filter((it) => it.url && !/\.svg(\?|$)/i.test(it.url) && isLocationRelevant(location, it.title || '', ''))
      .slice(0, 3)
      .map((it) => ({
        title: (it.title || location).slice(0, 70),
        url: it.url,
        thumbnail: it.thumbnail || it.url,
        source: 'Openverse',
        description: it.creator ? `CC visual by ${it.creator}` : 'Openverse CC Photo',
      }));
  } catch {
    return [];
  }
}

async function queryEventsForPlace(targetLoc, st, ctry, timeframe) {
  const tfMap = { '48h': 'when:2d', '2d': 'when:2d', '7d': 'when:7d', '30d': 'when:30d', '6m': 'when:6m', open: '' };
  const steps = [timeframe, '7d', '30d', 'open'].filter((v, i, a) => a.indexOf(v) === i);
  const anchor = st || ctry;
  const locExpr = anchor ? `"${targetLoc}" ${anchor}` : `"${targetLoc}"`;
  const headers = { 'User-Agent': 'TerraCiviqAI/2.0 (Location Intelligence Portal)' };

  const taAlias = await resolveTamilAlias(targetLoc);
  const aliases = taAlias ? [taAlias] : [];
  const taQuery = taAlias || targetLoc;

  const events = [];
  const seenTitles = new Set();
  const seenUrls = new Set();

  const addUnique = (arr) => {
    for (const ev of arr) {
      const key = ev.title.toLowerCase().replace(/[^a-z0-9\u0b80-\uffff]+/g, '').slice(0, 65);
      if (!key || seenTitles.has(key) || seenUrls.has(ev.url)) continue;
      seenTitles.add(key);
      seenUrls.add(ev.url);
      events.push(ev);
    }
  };

  const fetchXml = async (u) => {
    try {
      const r = await fetch(u, { headers, signal: AbortSignal.timeout(7000) });
      return r.ok ? await r.text() : '';
    } catch {
      return '';
    }
  };

  const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(`"${targetLoc}" ${st || ''} news`.trim())}&mkt=en-IN&cc=IN&format=rss`;
  const taUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`"${taQuery}"`)}&hl=ta&gl=IN&ceid=IN:ta`;

  for (let i = 0; i < steps.length; i++) {
    const tf = steps[i];
    const mod = tfMap[tf] ?? 'when:7d';
    const gInUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`${locExpr} ${mod}`.trim())}&hl=en-IN&gl=IN&ceid=IN:en`;

    const jobs = [fetchXml(gInUrl)];
    if (i === 0) {
      jobs.push(fetchXml(bingUrl));
      if (!ctry || /india/i.test(ctry) || /tamil/i.test(st) || taAlias) {
        jobs.push(fetchXml(taUrl));
      } else {
        jobs.push(Promise.resolve(''));
      }
    }

    const [gXml, bingXml = '', taXml = ''] = await Promise.all(jobs);
    if (i === 0 && bingXml) addUnique(parseRssXml(bingXml, targetLoc, 'recent', 'bing_news', aliases));
    if (gXml) addUnique(parseRssXml(gXml, targetLoc, tf, 'google_en_in', aliases));
    if (i === 0 && taXml) addUnique(parseRssXml(taXml, targetLoc, 'regional', 'google_ta_in', aliases).slice(0, 4));

    if (events.length >= 6) break;
  }

  return events;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
  const location = String(req.query?.location || 'Musiri').trim();
  const state = String(req.query?.state || '').trim();
  const country = String(req.query?.country || 'India').trim();
  const timeframe = String(req.query?.timeframe || '7d').trim();
  const reqLat = req.query?.lat ? Number(req.query.lat) : null;
  const reqLon = req.query?.lon ? Number(req.query.lon) : null;

  if (!location) {
    return res.status(400).json({ success: false, recent_events: [], images: [] });
  }

  const [geoMeta, initialEvents, wikiImgs, unsplashImgs, openverseImgs] = await Promise.all([
    fetchNominatimDistrictAndCoords(location, state, country),
    queryEventsForPlace(location, state, country, timeframe),
    fetchWikimediaImages(location, state),
    fetchUnsplashImages(location, state, country),
    fetchOpenverseImages(location, state),
  ]);

  let events = [...initialEvents];
  const seenImgSet = new Set();
  let images = [];
  for (const it of [...wikiImgs, ...unsplashImgs, ...openverseImgs]) {
    if (it.url && !seenImgSet.has(it.url)) {
      seenImgSet.add(it.url);
      images.push(it);
    }
  }
  images = images.slice(0, 6);
  let newsScopeNote = '';

  const resolvedState = geoMeta.state || state;
  const resolvedCountry = geoMeta.country || country;
  const resolvedDistrict = geoMeta.district;

  if (images.length === 0) {
    const regionForImg = resolvedDistrict || resolvedState;
    if (regionForImg) {
      images = await fetchWikimediaImages(regionForImg, resolvedState);
    }
  }

  if (events.length < 2) {
    const fallbacks = [resolvedDistrict, resolvedState].filter(
      (r, idx, arr) => r && r.toLowerCase() !== location.toLowerCase() && arr.indexOf(r) === idx
    );
    for (const region of fallbacks) {
      const regEvents = await queryEventsForPlace(region, resolvedState, resolvedCountry, timeframe);
      if (regEvents.length > 0) {
        const seenUrls = new Set(events.map((e) => e.url));
        for (const ev of regEvents) {
          if (!seenUrls.has(ev.url)) {
            events.push({ ...ev, scope: 'region_fallback', scope_label: region });
          }
        }
        newsScopeNote = `No direct local news matched "${location}"; showing verified regional coverage for ${region}.`;
        if (events.length >= 3) break;
      }
    }
  }

  const lat = reqLat || geoMeta.lat;
  const lon = reqLon || geoMeta.lon;
  const mapTileUrl = coordsToTileUrl(lat, lon, 13);

  events.sort((a, b) => (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0) || (b.pub_ts || 0) - (a.pub_ts || 0));

  const trimmed = events.slice(0, 8).map((ev, idx) => {
    const copy = { ...ev };
    delete copy.pub_ts;
    if (!copy.image_url) {
      if (images.length > 0) {
        const fallback = images[idx % images.length];
        copy.image_url = fallback.thumbnail || fallback.url || '';
        copy.image_is_fallback = true;
      } else if (mapTileUrl) {
        copy.image_url = mapTileUrl;
        copy.image_is_fallback = true;
      }
    }
    return copy;
  });

  return res.status(200).json({
    success: true,
    location,
    timeframe,
    news_scope_note: newsScopeNote,
    recent_events: trimmed,
    images,
  });
}
