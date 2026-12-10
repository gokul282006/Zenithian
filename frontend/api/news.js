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

const DIRECTORY_NOISE = [
  'pin code',
  'pincode',
  'postal code',
  'zip code',
  'starting with alphabet',
  'find doctors in',
  'population census',
  'std code',
  'ifsc code',
];

function isDirectoryNoise(title = '', snippet = '') {
  const combined = `${title} ${snippet}`.toLowerCase();
  return DIRECTORY_NOISE.some((kw) => combined.includes(kw));
}

function isPolitical(title, snippet = '') {
  const combined = ` ${title} ${snippet} `.toLowerCase();
  return POLITICAL_EXCLUDE.some((kw) => combined.includes(kw));
}

function isLocationRelevant(location, title, snippet = '') {
  const loc = (location || '').trim().toLowerCase();
  if (!loc) return true;
  const combined = `${title} ${snippet}`.toLowerCase();
  return combined.includes(loc);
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

function parseRssXml(xmlText, locClean, matchedTf, feedKind, skipLocRegex = false) {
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
    if (isPolitical(title, snippet) || isDirectoryNoise(title, snippet)) continue;
    if (!skipLocRegex && !isLocationRelevant(locClean, title, snippet)) continue;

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

async function fetchWikimediaImages(location, state) {
  try {
    const q = encodeURIComponent(`${location} ${state || ''}`.trim());
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${q}&gsrlimit=6&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=640&format=json&origin=*`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return [];
    const data = await res.json();
    const pages = Object.values(data?.query?.pages || {});
    const imgs = [];
    for (const p of pages) {
      const ii = p?.imageinfo?.[0];
      const u = ii?.thumburl || ii?.url;
      if (u && /\.(jpg|jpeg|png|webp)/i.test(u)) {
        imgs.push({
          title: (p.title || location).replace(/^File:/, '').replace(/\.[^.]+$/, ''),
          url: ii.url || u,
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

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 's-maxage=180, stale-while-revalidate=300');
  const location = String(req.query?.location || 'Musiri').trim();
  const state = String(req.query?.state || '').trim();
  const country = String(req.query?.country || 'India').trim();
  const timeframe = String(req.query?.timeframe || '7d').trim();

  if (!location) {
    return res.status(400).json({ success: false, recent_events: [], images: [] });
  }

  const tfMap = { '48h': 'when:2d', '2d': 'when:2d', '7d': 'when:7d', '30d': 'when:30d', '6m': 'when:6m', open: '' };
  const steps = [timeframe, '7d', '30d', 'open'].filter((v, i, a) => a.indexOf(v) === i);
  const locExpr = state ? `"${location}" ${state}` : `"${location}"`;
  const broadExpr = `${location} ${state || country}`.trim();

  const headers = { 'User-Agent': 'ZenithianAI/2.0 (Location Intelligence Portal)' };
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

  const imagesPromise = fetchWikimediaImages(location, state);
  const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(`"${location}" ${state || ''} news`.trim())}&mkt=en-IN&cc=IN&format=rss`;
  const taUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(location)}&hl=ta&gl=IN&ceid=IN:ta`;

  const fetchXml = async (u) => {
    try {
      const r = await fetch(u, { headers, signal: AbortSignal.timeout(7000) });
      return r.ok ? await r.text() : '';
    } catch {
      return '';
    }
  };

  for (let i = 0; i < steps.length; i++) {
    const tf = steps[i];
    const mod = tfMap[tf] ?? 'when:7d';
    const gInUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(`${locExpr} ${mod}`.trim())}&hl=en-IN&gl=IN&ceid=IN:en`;

    const jobs = [fetchXml(gInUrl)];
    if (i === 0) {
      jobs.push(fetchXml(bingUrl));
      if (!country || /india/i.test(country) || /tamil/i.test(state) || tf === '48h' || tf === '7d') {
        jobs.push(fetchXml(taUrl));
      } else if (broadExpr) {
        jobs.push(Promise.resolve(''));
      }
    }

    const [gXml, bingXml = '', taXml = ''] = await Promise.all(jobs);
    if (i === 0 && bingXml) addUnique(parseRssXml(bingXml, location, 'recent', 'bing_news', false));
    if (gXml) addUnique(parseRssXml(gXml, location, tf, 'google_en_in', false));
    if (i === 0 && taXml) addUnique(parseRssXml(taXml, location, 'regional', 'google_ta_in', true).slice(0, 4));

    if (events.length >= 6) break;
  }

  const images = await imagesPromise;
  events.sort((a, b) => (b.image_url ? 1 : 0) - (a.image_url ? 1 : 0) || (b.pub_ts || 0) - (a.pub_ts || 0));

  const trimmed = events.slice(0, 8).map((ev, idx) => {
    const copy = { ...ev };
    delete copy.pub_ts;
    if (!copy.image_url && images.length > 0) {
      const fallback = images[idx % images.length];
      copy.image_url = fallback.thumbnail || fallback.url || '';
      copy.image_is_fallback = true;
    }
    return copy;
  });

  return res.status(200).json({
    success: true,
    location,
    timeframe,
    recent_events: trimmed,
    images,
  });
}
