import asyncio
import html
import httpx
import re
import xml.etree.ElementTree as ET
import email.utils
from urllib.parse import quote_plus
from datetime import datetime, timezone
from typing import List, Dict, Any
from config import settings


POLITICAL_EXCLUDE_KEYWORDS = (
    "assembly constituency",
    "lok sabha constituency",
    "rajya sabha",
    "member of legislative assembly",
    "member of the legislative assembly",
    "mla ",
    " mla",
    "political party",
    "election commission",
    "bye-election",
    "by-election",
    "member of parliament",
    "legislative council",
    "politician",
)


class RetrievalService:
    def __init__(self):
        self.headers = {
            "User-Agent": "ZenithianAI/1.0 (Location Content Transformation Platform; contact@zenithian.ai)"
        }

    def clean_text(self, text: str) -> str:
        if not text:
            return ""
        text = html.unescape(text)
        text = re.sub(r'<[^>]+>', '', text)
        text = html.unescape(text)
        text = re.sub(r'\s+', ' ', text).strip()
        return text

    def _is_political_content(self, title: str, text: str = "") -> bool:
        combined = f" {title} {text} ".lower()
        return any(kw in combined for kw in POLITICAL_EXCLUDE_KEYWORDS)

    def _is_location_relevant(self, location: str, title: str, text: str = "") -> bool:
        if not location or not location.strip():
            return True
        loc = location.strip().lower()
        combined = f"{title} {text}".lower()
        if re.search(rf'\b{re.escape(loc)}\b', combined):
            return True
        tokens = [t for t in re.split(r'\s+', loc) if len(t) > 3]
        if len(tokens) > 1 and all(re.search(rf'\b{re.escape(t)}\b', combined) for t in tokens):
            return True
        return False

    def format_pub_date(self, pub_date_raw: str) -> str:
        if not pub_date_raw:
            return "Recent"
        try:
            parsed_tuple = email.utils.parsedate_tz(pub_date_raw)
            if parsed_tuple:
                dt = datetime.fromtimestamp(email.utils.mktime_tz(parsed_tuple), tz=timezone.utc)
                return dt.strftime("%b %d, %Y")
        except Exception:
            pass
        return "Recent"

    async def fetch_wikimedia_images(
        self,
        location: str,
        state: str = "",
        country: str = ""
    ) -> List[Dict[str, Any]]:
        """
        Fetch real, verified public domain / Creative Commons images strictly relevant to the target location.
        Uses Wikipedia PageImages API + Wikimedia REST API.
        """
        if not location or not location.strip():
            return []

        images = []
        seen_urls = set()
        query = location.strip()
        encoded = quote_plus(query)

        # 1. Wikipedia Summary REST API for primary image
        summary_url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{encoded}"
        try:
            async with httpx.AsyncClient(timeout=8.0, headers=self.headers, follow_redirects=True) as client:
                res = await client.get(summary_url)
                if res.status_code == 200:
                    data = res.json()
                    if data.get("type") != "disambiguation":
                        title_str = data.get("title", location)
                        desc_str = data.get("description", "")
                        if not self._is_political_content(title_str, desc_str):
                            orig = data.get("originalimage", {})
                            thumb = data.get("thumbnail", {})
                            orig_url = orig.get("source") or thumb.get("source")
                            if orig_url and orig_url not in seen_urls:
                                seen_urls.add(orig_url)
                                images.append({
                                    "url": orig_url,
                                    "thumbnail": thumb.get("source") or orig_url,
                                    "title": f"{title_str} Overview",
                                    "source": "Wikimedia Commons",
                                    "description": desc_str or f"Main view of {location}"
                                })
        except Exception as e:
            print(f"[Retrieval] Wikipedia summary image error for {query}: {e}")

        # 2. Query Wikipedia Search API strictly matching target location
        search_url = "https://en.wikipedia.org/w/api.php"
        search_params = {
            "action": "query",
            "generator": "search",
            "gsrsearch": f'"{query}" {state}'.strip(),
            "gsrlimit": 6,
            "prop": "pageimages|pageterms",
            "pithumbsize": 800,
            "format": "json"
        }
        try:
            async with httpx.AsyncClient(timeout=8.0, headers=self.headers) as client:
                res = await client.get(search_url, params=search_params)
                if res.status_code == 200:
                    pages = res.json().get("query", {}).get("pages", {})
                    for _, page_data in pages.items():
                        thumbnail_info = page_data.get("thumbnail", {})
                        img_url = thumbnail_info.get("source")
                        title = self.clean_text(page_data.get("title", ""))
                        terms = self.clean_text(page_data.get("terms", {}).get("description", [""])[0])
                        if not title or self._is_political_content(title, terms):
                            continue
                        if not self._is_location_relevant(query, title, terms):
                            continue
                        if img_url and img_url not in seen_urls:
                            seen_urls.add(img_url)
                            images.append({
                                "url": img_url,
                                "thumbnail": img_url,
                                "title": title,
                                "source": "Wikimedia Commons",
                                "description": terms or f"Verified image of {title}"
                            })
        except Exception as e:
            print(f"[Retrieval] Wikipedia search images error for {query}: {e}")

        return images[:5]

    async def fetch_recent_events(
        self,
        location: str,
        timeframe: str = "7d",
        topic: str = "",
        state: str = "",
        country: str = ""
    ) -> List[Dict[str, Any]]:
        """
        Fetch live recent news articles & events strictly relevant to the target location.
        Filters out political/MLA stories and off-location articles.
        """
        if not location or not location.strip():
            return []

        loc_clean = location.strip()
        loc_str = f'"{loc_clean}" {state}'.strip() if state else f'"{loc_clean}"'
        query_topic = f"{loc_str} {topic}".strip() if topic else loc_str

        time_query_map = {
            "48h": "when:2d",
            "2d": "when:2d",
            "7d": "when:7d",
            "30d": "when:30d",
            "6m": "when:6m"
        }
        time_modifier = time_query_map.get(timeframe, "when:7d")

        rss_query = f"{query_topic} {time_modifier}"
        encoded_query = quote_plus(rss_query)
        rss_url = f"https://news.google.com/rss/search?q={encoded_query}&hl=en-US&gl=US&ceid=US:en"

        events = []

        try:
            async with httpx.AsyncClient(timeout=10.0, headers=self.headers, follow_redirects=True) as client:
                res = await client.get(rss_url)
                if res.status_code == 200:
                    root = ET.fromstring(res.text)
                    channel = root.find("channel")
                    if channel is not None:
                        items = channel.findall("item")
                        for item in items[:10]:
                            title_raw = item.findtext("title", "")
                            link = item.findtext("link", "")
                            pub_date_raw = item.findtext("pubDate", "")
                            description_raw = item.findtext("description", "")
                            source_elem = item.find("source")
                            publisher = self.clean_text(source_elem.text) if source_elem is not None and source_elem.text else ""

                            if not publisher and " - " in title_raw:
                                parts = title_raw.rsplit(" - ", 1)
                                title = self.clean_text(parts[0])
                                publisher = self.clean_text(parts[1])
                            else:
                                title = self.clean_text(title_raw)

                            if not publisher:
                                publisher = "News Source"

                            formatted_date = self.format_pub_date(pub_date_raw)
                            snippet = self.clean_text(description_raw)
                            if len(snippet) > 220:
                                snippet = snippet[:217] + "..."

                            if not title or not link:
                                continue
                            if self._is_political_content(title, snippet):
                                continue
                            if not self._is_location_relevant(loc_clean, title, snippet):
                                continue

                            events.append({
                                "title": title,
                                "publisher": publisher,
                                "pub_date": formatted_date,
                                "snippet": snippet or title,
                                "url": link,
                                "source_name": f"{publisher} ({formatted_date})",
                                "timeframe": timeframe
                            })
        except Exception as e:
            print(f"[Retrieval] Google News RSS fetch error for {rss_query}: {e}")

        # Fallback to Google Search API if configured and events < 3
        api_key = settings.GOOGLE_SEARCH_API_KEY or settings.GEMINI_API_KEY
        cx = settings.GOOGLE_SEARCH_CX
        if len(events) < 3 and api_key and cx:
            date_restrict_map = {"48h": "d2", "2d": "d2", "7d": "d7", "30d": "m1", "6m": "m6"}
            dr = date_restrict_map.get(timeframe, "d7")
            search_query = f'"{loc_clean}" {state} news'.strip()
            url = "https://www.googleapis.com/customsearch/v1"
            params = {
                "key": api_key,
                "cx": cx,
                "q": search_query,
                "dateRestrict": dr,
                "num": 5
            }
            try:
                async with httpx.AsyncClient(timeout=10.0, headers=self.headers) as client:
                    res = await client.get(url, params=params)
                    if res.status_code == 200:
                        items = res.json().get("items", [])
                        for item in items:
                            t = self.clean_text(item.get("title", ""))
                            snip = self.clean_text(item.get("snippet", ""))
                            lnk = item.get("link", "")
                            if not t or not lnk or any(e["url"] == lnk for e in events):
                                continue
                            if self._is_political_content(t, snip) or not self._is_location_relevant(loc_clean, t, snip):
                                continue
                            pub = "Google Search"
                            if " - " in t:
                                parts = t.rsplit(" - ", 1)
                                t = parts[0].strip()
                                pub = parts[1].strip()
                            events.append({
                                "title": t,
                                "publisher": pub,
                                "pub_date": "Recent",
                                "snippet": snip,
                                "url": lnk,
                                "source_name": f"{pub} (Recent)",
                                "timeframe": timeframe
                            })
            except Exception as e:
                print(f"[Retrieval] Google Search news fallback error: {e}")

        return events[:5]

    async def fetch_google_search(self, query: str, location_filter: str = "") -> List[Dict[str, Any]]:
        """
        Fetch live search results from Google Custom Search Engine API.
        Filters strictly by location relevance and excludes political/MLA clutter.
        """
        api_key = settings.GOOGLE_SEARCH_API_KEY or settings.GEMINI_API_KEY
        cx = settings.GOOGLE_SEARCH_CX

        if not api_key or not cx:
            return []

        url = "https://www.googleapis.com/customsearch/v1"
        params = {
            "key": api_key,
            "cx": cx,
            "q": query,
            "num": 4
        }

        results = []
        try:
            async with httpx.AsyncClient(timeout=10.0, headers=self.headers) as client:
                res = await client.get(url, params=params)
                if res.status_code == 200:
                    items = res.json().get("items", [])
                    for item in items:
                        title = self.clean_text(item.get("title", ""))
                        snippet = self.clean_text(item.get("snippet", ""))
                        link = item.get("link")
                        if not title or not snippet:
                            continue
                        if self._is_political_content(title, snippet):
                            continue
                        if location_filter and not self._is_location_relevant(location_filter, title, snippet):
                            continue
                        results.append({
                            "title": title,
                            "snippet": snippet,
                            "url": link,
                            "source_name": f"Google Search - {title}"
                        })
        except Exception as e:
            print(f"[Retrieval] Google Search API error for {query}: {e}")
        return results

    async def fetch_nominatim_geo(self, location: str, state: str, country: str) -> Dict[str, Any]:
        """Fetch geographical details and boundary GeoJSON from OpenStreetMap Nominatim."""
        query = f"{location}, {state}, {country}".strip(", ")
        url = "https://nominatim.openstreetmap.org/search"
        params = {
            "q": query,
            "format": "json",
            "addressdetails": 1,
            "polygon_geojson": 1,
            "polygon_threshold": 0.005,
            "limit": 1
        }
        try:
            async with httpx.AsyncClient(timeout=10.0, headers=self.headers) as client:
                res = await client.get(url, params=params)
                if res.status_code == 200 and len(res.json()) > 0:
                    data = res.json()[0]
                    address = data.get("address", {})
                    return {
                        "source": "OpenStreetMap Nominatim",
                        "url": f"https://www.openstreetmap.org/search?query={quote_plus(query)}",
                        "lat": data.get("lat"),
                        "lon": data.get("lon"),
                        "display_name": data.get("display_name"),
                        "type": data.get("type"),
                        "place_type": address.get("type") or data.get("class"),
                        "county": address.get("county") or address.get("state_district"),
                        "state": address.get("state"),
                        "country": address.get("country"),
                        "postcode": address.get("postcode"),
                        "boundingbox": data.get("boundingbox"),
                        "geojson": data.get("geojson"),
                    }
        except Exception as e:
            print(f"[Retrieval] Nominatim fetch error for {query}: {e}")
        return {}

    async def reverse_geocode_location(self, lat: float, lon: float) -> Dict[str, Any]:
        """Reverse geocode clicked map coordinates into a place name, address, and GeoJSON boundary."""
        url = "https://nominatim.openstreetmap.org/reverse"
        params = {
            "lat": lat,
            "lon": lon,
            "format": "json",
            "addressdetails": 1,
            "zoom": 14,
            "polygon_geojson": 1,
            "polygon_threshold": 0.005,
        }
        try:
            async with httpx.AsyncClient(timeout=10.0, headers=self.headers) as client:
                res = await client.get(url, params=params)
                if res.status_code == 200:
                    data = res.json()
                    if data.get("error"):
                        return {}
                    address = data.get("address", {})
                    place_name = (
                        address.get("city")
                        or address.get("town")
                        or address.get("village")
                        or address.get("suburb")
                        or address.get("municipality")
                        or address.get("county")
                        or address.get("state_district")
                        or data.get("name")
                        or "Selected Location"
                    )
                    return {
                        "source": "OpenStreetMap Nominatim",
                        "place_name": place_name,
                        "display_name": data.get("display_name"),
                        "lat": str(data.get("lat", lat)),
                        "lon": str(data.get("lon", lon)),
                        "type": data.get("type") or address.get("type") or "place",
                        "state": address.get("state") or "",
                        "country": address.get("country") or "",
                        "county": address.get("county") or address.get("state_district") or "",
                        "boundingbox": data.get("boundingbox"),
                        "geojson": data.get("geojson"),
                    }
        except Exception as e:
            print(f"[Retrieval] Nominatim reverse error for ({lat}, {lon}): {e}")
        return {}

    async def fetch_wikipedia_summary(self, title: str, state: str = "") -> Dict[str, Any]:
        """Fetch verified Wikipedia summary extract for the target location (skipping disambiguations/politics)."""
        candidates = [title.strip()]
        if state and state.strip():
            candidates.append(f"{title.strip()}, {state.strip()}")

        for cand in candidates:
            encoded_title = quote_plus(cand.replace(" ", "_"))
            url = f"https://en.wikipedia.org/api/rest_v1/page/summary/{encoded_title}"
            try:
                async with httpx.AsyncClient(timeout=10.0, headers=self.headers, follow_redirects=True) as client:
                    res = await client.get(url)
                    if res.status_code == 200:
                        data = res.json()
                        if data.get("type") == "disambiguation":
                            continue
                        page_title = self.clean_text(data.get("title", ""))
                        extract = self.clean_text(data.get("extract", ""))
                        if not extract:
                            continue
                        if self._is_political_content(page_title, extract):
                            continue
                        if not self._is_location_relevant(title, page_title, extract):
                            continue
                        return {
                            "title": page_title,
                            "extract": extract,
                            "url": data.get("content_urls", {}).get("desktop", {}).get("page", f"https://en.wikipedia.org/wiki/{encoded_title}"),
                            "description": self.clean_text(data.get("description", ""))
                        }
            except Exception as e:
                print(f"[Retrieval] Wikipedia fetch error for {cand}: {e}")
        return {}

    async def search_wikipedia(self, query: str, location_filter: str = "") -> List[Dict[str, Any]]:
        """
        Search Wikipedia for location-grounded information.
        Strictly filters out political/MLA pages and articles unrelated to location_filter.
        """
        url = "https://en.wikipedia.org/w/api.php"
        params = {
            "action": "query",
            "list": "search",
            "srsearch": query,
            "format": "json",
            "srlimit": 6
        }
        results = []
        try:
            async with httpx.AsyncClient(timeout=10.0, headers=self.headers) as client:
                res = await client.get(url, params=params)
                if res.status_code == 200:
                    search_items = res.json().get("query", {}).get("search", [])
                    for item in search_items:
                        title = self.clean_text(item.get("title", ""))
                        snippet = self.clean_text(item.get("snippet", ""))
                        if not title or not snippet:
                            continue
                        if self._is_political_content(title, snippet):
                            continue
                        if location_filter and not self._is_location_relevant(location_filter, title, snippet):
                            continue
                        results.append({
                            "title": title,
                            "snippet": snippet,
                            "pageid": item.get("pageid"),
                            "url": f"https://en.wikipedia.org/wiki/{quote_plus(title.replace(' ', '_'))}"
                        })
        except Exception as e:
            print(f"[Retrieval] Wikipedia search error for {query}: {e}")
        return results[:3]

    async def fetch_crime_and_drug_stats(self, location: str, state: str) -> Dict[str, Any]:
        """Query strictly location-matched crime, road traffic accident, and public safety records."""
        loc = location.strip()
        q1 = f'"{loc}" {state} road traffic accidents'.strip()
        q2 = f'"{loc}" {state} crime safety police'.strip()

        r1, r2 = await asyncio.gather(
            self.search_wikipedia(q1, location_filter=loc),
            self.search_wikipedia(q2, location_filter=loc),
            return_exceptions=True
        )

        snippets = []
        sources = []
        seen_titles = set()

        for label, res in [("Traffic & Road Safety", r1), ("Public Safety", r2)]:
            if isinstance(res, list) and res:
                for item in res:
                    if item["title"] in seen_titles:
                        continue
                    seen_titles.add(item["title"])
                    snippets.append(f"{label} ({item['title']}): {item['snippet']}")
                    sources.append({
                        "source_name": f"Wikipedia - {item['title']}",
                        "url": item['url'],
                        "status": "Available",
                        "category": "crime_and_safety"
                    })

        return {
            "summary": "\n".join(snippets) if snippets else "",
            "sources": sources
        }

    async def fetch_tourism_and_culture_details(self, location: str, state: str) -> Dict[str, Any]:
        """Fetch location-verified landmarks, tourism spots, and cultural heritage (excluding MLA/political data)."""
        loc = location.strip()
        q_tourist = f'"{loc}" {state} tourism landmarks places'.strip()
        q_culture = f'"{loc}" {state} history culture heritage'.strip()

        r_tourist_g, r_tourist_w, r_culture_g, r_culture_w = await asyncio.gather(
            self.fetch_google_search(q_tourist, location_filter=loc),
            self.search_wikipedia(q_tourist, location_filter=loc),
            self.fetch_google_search(q_culture, location_filter=loc),
            self.search_wikipedia(q_culture, location_filter=loc),
            return_exceptions=True
        )

        snippets = []
        sources = []
        seen_snippets = set()

        mapping = [
            ("Landmarks & Tourism", [r_tourist_g, r_tourist_w]),
            ("Culture & Heritage", [r_culture_g, r_culture_w]),
        ]

        for topic, results_pair in mapping:
            for res in results_pair:
                if isinstance(res, list) and res:
                    for item in res:
                        t = item.get("title") or item.get("source_name", "Source")
                        snip = self.clean_text(item.get("snippet", ""))
                        url = item.get("url")
                        if not snip or snip in seen_snippets:
                            continue
                        if not self._is_location_relevant(loc, t, snip) or self._is_political_content(t, snip):
                            continue
                        seen_snippets.add(snip)
                        snippets.append(f"{topic} ({t}): {snip}")
                        if url:
                            sources.append({
                                "source_name": f"{topic} - {t}",
                                "url": url,
                                "status": "Available",
                                "category": "tourism_and_culture"
                            })

        return {
            "summary": "\n".join(snippets[:4]) if snippets else "",
            "sources": sources
        }

    async def retrieve_location_data(
        self,
        location: str,
        state: str = "",
        country: str = "",
        categories: List[str] = None,
        include_recent_events: bool = False,
        recent_events_timeframe: str = "7d"
    ) -> Dict[str, Any]:
        """
        Main retrieval method fetching strictly location-relevant open data across requested categories.
        """
        if not location or not location.strip():
            return {
                "success": False,
                "error": "Location name is required for retrieval.",
                "retrieved_at": datetime.now(timezone.utc).isoformat()
            }

        location = location.strip()
        state = state.strip() if state else ""
        country = country.strip() if country else ""
        categories = categories or ["history", "geography"]

        retrieved_timestamp = datetime.now(timezone.utc).isoformat()
        sources_used = []
        category_data = {}
        unavailable_categories = []

        async def fetch_cat(category: str):
            cat_key = category.lower()
            if cat_key == "recent_events":
                return cat_key, category, None, []

            if cat_key == "trending":
                t_events = await self.fetch_recent_events(
                    location=location,
                    timeframe="48h",
                    state=state,
                    country=country
                )
                if t_events:
                    t_lines = ["Live Trending Highlights (Last 48 Hours):"]
                    cat_sources = []
                    for ev in t_events:
                        t_lines.append(f"• [{ev['publisher']} | {ev['pub_date']}] {ev['title']} - {ev['snippet']}")
                        cat_sources.append({
                            "source_name": f"Trending Citation - {ev['publisher']} ({ev['pub_date']})",
                            "url": ev['url'],
                            "retrieved_at": retrieved_timestamp,
                            "status": "Available",
                            "category": "trending",
                            "title": ev['title'],
                            "pub_date": ev['pub_date'],
                            "publisher": ev['publisher']
                        })
                    return cat_key, category, "\n".join(t_lines), cat_sources
                else:
                    return cat_key, category, f"No major breaking updates reported for {location} in the last 48 hours.", []

            cat_query = f'"{location}" {state} {cat_key}'.strip()
            cat_snippets = []
            cat_sources = []

            google_res, wiki_res = await asyncio.gather(
                self.fetch_google_search(cat_query, location_filter=location),
                self.search_wikipedia(cat_query, location_filter=location),
                return_exceptions=True
            )

            if isinstance(google_res, list) and google_res:
                for g_item in google_res:
                    cat_snippets.append(f"{g_item['title']}: {g_item['snippet']}")
                    cat_sources.append({
                        "source_name": g_item['source_name'],
                        "url": g_item['url'],
                        "retrieved_at": retrieved_timestamp,
                        "status": "Available",
                        "category": cat_key
                    })

            if isinstance(wiki_res, list) and wiki_res:
                for item in wiki_res:
                    cat_snippets.append(f"{item['title']}: {item['snippet']}")
                    cat_sources.append({
                        "source_name": f"Wikipedia - {item['title']}",
                        "url": item['url'],
                        "retrieved_at": retrieved_timestamp,
                        "status": "Available",
                        "category": cat_key
                    })

            if cat_snippets:
                unique = list(dict.fromkeys(cat_snippets))
                return cat_key, category, "\n".join(unique[:3]), cat_sources
            else:
                return cat_key, category, None, []

        # Run primary tasks concurrently (no MLA / political queries)
        recent_events_task = self.fetch_recent_events(location=location, timeframe=recent_events_timeframe, state=state, country=country) if include_recent_events else asyncio.sleep(0)
        geo_task = self.fetch_nominatim_geo(location, state, country)
        summary_task = self.fetch_wikipedia_summary(location, state)
        images_task = self.fetch_wikimedia_images(location=location, state=state, country=country)
        crime_drug_task = self.fetch_crime_and_drug_stats(location, state)
        tourism_task = self.fetch_tourism_and_culture_details(location, state)
        cat_tasks = [fetch_cat(cat) for cat in categories]

        results = await asyncio.gather(
            recent_events_task,
            geo_task,
            summary_task,
            images_task,
            crime_drug_task,
            tourism_task,
            asyncio.gather(*cat_tasks, return_exceptions=True),
            return_exceptions=True
        )

        recent_events = results[0] if include_recent_events and isinstance(results[0], list) else []
        geo_info = results[1] if isinstance(results[1], dict) else {}
        main_summary = results[2] if isinstance(results[2], dict) else {}
        images = results[3] if isinstance(results[3], list) else []
        crime_drug_info = results[4] if isinstance(results[4], dict) else {}
        tourism_info = results[5] if isinstance(results[5], dict) else {}
        cat_results = results[6] if isinstance(results[6], (tuple, list)) else []

        # Always place verified location overview first when Wikipedia summary exists
        if main_summary and main_summary.get("extract"):
            category_data["overview"] = f"{main_summary.get('title')}: {main_summary.get('extract')}"
            sources_used.append({
                "source_name": f"Wikipedia - {main_summary.get('title')}",
                "url": main_summary.get("url"),
                "retrieved_at": retrieved_timestamp,
                "status": "Available",
                "details": main_summary.get("description", "")
            })

        if geo_info and geo_info.get("source"):
            sources_used.append({
                "source_name": geo_info["source"],
                "url": geo_info["url"],
                "retrieved_at": retrieved_timestamp,
                "status": "Available",
                "details": f"Coordinates: {geo_info.get('lat')}, {geo_info.get('lon')} | Type: {geo_info.get('type')}"
            })

        if crime_drug_info and crime_drug_info.get("summary"):
            category_data["crime_and_safety"] = crime_drug_info.get("summary")
            sources_used.extend(crime_drug_info.get("sources", []))

        if tourism_info and tourism_info.get("summary"):
            category_data["tourism_and_culture"] = tourism_info.get("summary")
            sources_used.extend(tourism_info.get("sources", []))

        for cat_res in cat_results:
            if isinstance(cat_res, Exception) or not cat_res:
                continue
            cat_key, category_orig, content_text, cat_sources = cat_res
            if cat_key == "recent_events":
                continue
            if content_text:
                category_data[cat_key] = content_text
                sources_used.extend(cat_sources)
            else:
                if main_summary.get("extract") and cat_key in ["history", "geography", "overview", "infrastructure"]:
                    category_data[cat_key] = f"General Context ({main_summary.get('title')}): {main_summary.get('extract')}"
                else:
                    unavailable_categories.append(category_orig)

        recent_events_summary = ""
        if include_recent_events and recent_events:
            summary_lines = [f"Recent Events & Local News ({recent_events_timeframe}):"]
            for idx, ev in enumerate(recent_events, 1):
                summary_lines.append(f"{idx}. [{ev['publisher']} | {ev['pub_date']}] {ev['title']} - {ev['snippet']}")
                sources_used.append({
                    "source_name": f"News Citation - {ev['publisher']} ({ev['pub_date']})",
                    "url": ev['url'],
                    "retrieved_at": retrieved_timestamp,
                    "status": "Available",
                    "category": "recent_events",
                    "title": ev['title'],
                    "pub_date": ev['pub_date'],
                    "publisher": ev['publisher'],
                    "snippet": ev['snippet']
                })
            recent_events_summary = "\n".join(summary_lines)
            category_data["recent_events"] = recent_events_summary
        elif include_recent_events:
            recent_events_summary = f"No major recent updates reported for {location} in the selected timeframe ({recent_events_timeframe})."
            category_data["recent_events"] = recent_events_summary

        for img in images:
            sources_used.append({
                "source_name": f"Wikimedia Image - {img['title']}",
                "url": img['url'],
                "retrieved_at": retrieved_timestamp,
                "status": "Available",
                "category": "images",
                "details": img.get("description", "")
            })

        seen_urls = set()
        unique_sources = []
        for src in sources_used:
            url = src.get("url")
            if url and url not in seen_urls:
                seen_urls.add(url)
                unique_sources.append(src)

        return {
            "success": True,
            "location_query": {
                "location": location,
                "state": state,
                "country": country
            },
            "retrieved_at": retrieved_timestamp,
            "sources": unique_sources,
            "categories": category_data,
            "unavailable_categories": unavailable_categories,
            "total_sources_consulted": len(unique_sources),
            "geo_baseline": geo_info if geo_info else None,
            "recent_events": recent_events,
            "recent_events_summary": recent_events_summary,
            "include_recent_events": include_recent_events,
            "recent_events_timeframe": recent_events_timeframe,
            "images": images
        }

retrieval_service = RetrievalService()
