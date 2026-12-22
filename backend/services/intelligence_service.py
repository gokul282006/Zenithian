import asyncio
import json
import math
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import httpx

from config import settings
from services.ai_service import ai_service
from services.retrieval_service import retrieval_service


OVERPASS_ENDPOINTS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
)


class IntelligenceService:
    def __init__(self):
        self.headers = {
            "User-Agent": "TerraCiviqAI/2.0 (AI Location Intelligence Platform; contact@terraciviq.ai)"
        }

    def _categorize_osm_element(self, tags: Dict[str, str]) -> Optional[str]:
        amenity = (tags.get("amenity") or "").lower()
        railway = (tags.get("railway") or "").lower()
        man_made = (tags.get("man_made") or "").lower()
        power = (tags.get("power") or "").lower()
        landuse = (tags.get("landuse") or "").lower()
        natural = (tags.get("natural") or "").lower()
        waterway = (tags.get("waterway") or "").lower()

        if amenity in ("hospital", "clinic", "doctors", "pharmacy", "health_post"):
            return "healthcare"
        if amenity in ("school", "college", "university", "kindergarten"):
            return "education"
        if amenity in ("townhall", "police", "fire_station", "post_office", "courthouse", "public_building"):
            return "government"
        if amenity in ("bus_station", "ferry_terminal", "fuel") or railway in ("station", "halt"):
            return "transport"
        if man_made in ("water_tower", "water_works", "wastewater_plant") or power in ("substation", "plant") or landuse == "industrial":
            return "industry_utilities"
        if natural in ("water", "wetland") or waterway in ("river", "canal"):
            return "environment"
        return None

    def _haversine_m(self, lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        r = 6371000.0
        p1, p2 = math.radians(lat1), math.radians(lat2)
        dp = math.radians(lat2 - lat1)
        dl = math.radians(lon2 - lon1)
        a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
        return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))

    async def fetch_overpass_pois(
        self,
        lat: float,
        lon: float,
        radius_m: int = 8000
    ) -> Dict[str, Any]:
        """Fetch verified OpenStreetMap POIs (hospitals, schools, government, transit, industry, water) via Photon OSM Search + distance filter."""
        empty_counts = {
            "healthcare": 0,
            "education": 0,
            "government": 0,
            "transport": 0,
            "roads": 0,
            "industry_utilities": 0,
            "environment": 0,
        }
        if lat is None or lon is None:
            return {"available": False, "counts": empty_counts, "pois": [], "radius_m": radius_m}

        delta_lat = radius_m / 111320.0
        delta_lon = radius_m / max(111320.0 * abs(math.cos(math.radians(lat))), 10000.0)
        bbox_str = f"{lon - delta_lon:.5f},{lat - delta_lat:.5f},{lon + delta_lon:.5f},{lat + delta_lat:.5f}"

        category_queries = [
            ("healthcare", "hospital", "Hospital / Clinic"),
            ("education", "school", "School / College"),
            ("government", "police", "Gov / Emergency"),
            ("transport", "station", "Transit Node"),
            ("roads", "highway", "Road / Highway"),
            ("industry_utilities", "industrial", "Industry / Utility"),
            ("environment", "lake", "Water / Environment"),
        ]

        counts = dict(empty_counts)
        pois: List[Dict[str, Any]] = []
        seen_names = set()
        any_ok = False

        async def query_photon(client: httpx.AsyncClient, cat_key: str, q_term: str, default_sub: str):
            nonlocal any_ok
            try:
                res = await client.get(
                    "https://photon.komoot.io/api/",
                    params={"q": q_term, "bbox": bbox_str, "limit": 12},
                    timeout=7.0,
                )
                if res.status_code != 200:
                    return []
                any_ok = True
                matched = []
                for feat in res.json().get("features", []):
                    coords = (feat.get("geometry") or {}).get("coordinates") or []
                    props = feat.get("properties") or {}
                    if len(coords) < 2:
                        continue
                    el_lon, el_lat = float(coords[0]), float(coords[1])
                    dist = self._haversine_m(lat, lon, el_lat, el_lon)
                    if dist > radius_m:
                        continue
                    name = (props.get("name") or props.get("street") or default_sub).strip()
                    osm_val = str(props.get("osm_value") or default_sub).replace("_", " ").title()
                    matched.append({
                        "id": f"{cat_key}:{props.get('osm_id', len(matched))}",
                        "name": name,
                        "category": cat_key,
                        "subtype": osm_val,
                        "lat": el_lat,
                        "lon": el_lon,
                        "distance_km": round(dist / 1000, 1),
                    })
                return matched
            except Exception as e:
                print(f"[Intelligence] Photon POI error ({cat_key}): {e}")
                return []

        async with httpx.AsyncClient(timeout=10.0, headers=self.headers) as client:
            batches = await asyncio.gather(
                *[query_photon(client, cat_k, q_t, sub) for cat_k, q_t, sub in category_queries],
                return_exceptions=True
            )

        for batch in batches:
            if not isinstance(batch, list):
                continue
            for item in batch:
                key = f"{item['category']}:{item['name'].lower()}"
                if key in seen_names:
                    continue
                seen_names.add(key)
                counts[item["category"]] += 1
                if len(pois) < 60:
                    pois.append(item)

        return {
            "available": any_ok,
            "counts": counts,
            "pois": pois,
            "total_mapped": sum(counts.values()),
            "radius_m": radius_m,
            "source_url": f"https://www.openstreetmap.org/#map=14/{lat}/{lon}"
        }

    async def fetch_wikidata_profile(self, location: str, state: str = "") -> Dict[str, Any]:
        """Fetch grounded population, elevation, and area from Wikipedia -> Wikidata if explicitly stored."""
        profile = {
            "population": None,
            "population_year": None,
            "area_sq_km": None,
            "elevation_m": None,
            "wikidata_id": None,
            "wikidata_url": None,
        }
        if not location or not location.strip():
            return profile

        titles_to_try = [location.strip()]
        if state and state.strip():
            titles_to_try.append(f"{location.strip()}, {state.strip()}")

        try:
            async with httpx.AsyncClient(timeout=8.0, headers=self.headers) as client:
                qid = None
                for t in titles_to_try:
                    res = await client.get(
                        "https://en.wikipedia.org/w/api.php",
                        params={
                            "action": "query",
                            "titles": t,
                            "prop": "pageprops",
                            "ppprop": "wikibase_item",
                            "redirects": 1,
                            "format": "json"
                        }
                    )
                    if res.status_code == 200:
                        pages = res.json().get("query", {}).get("pages", {})
                        for p in pages.values():
                            q = (p.get("pageprops") or {}).get("wikibase_item")
                            if q:
                                qid = q
                                break
                    if qid:
                        break

                if not qid:
                    return profile

                profile["wikidata_id"] = qid
                profile["wikidata_url"] = f"https://www.wikidata.org/wiki/{qid}"

                wd = await client.get(
                    "https://www.wikidata.org/w/api.php",
                    params={
                        "action": "wbgetentities",
                        "ids": qid,
                        "props": "claims",
                        "format": "json"
                    }
                )
                if wd.status_code != 200:
                    return profile
                claims = wd.json().get("entities", {}).get(qid, {}).get("claims", {})

                # P1082 = population
                if claims.get("P1082"):
                    best_pop = claims["P1082"][-1]
                    val = best_pop.get("mainsnak", {}).get("datavalue", {}).get("value", {})
                    if isinstance(val, dict) and val.get("amount"):
                        profile["population"] = int(float(str(val["amount"]).lstrip("+")))
                    qualifiers = best_pop.get("qualifiers", {})
                    if qualifiers.get("P585"):
                        t_str = qualifiers["P585"][0].get("datavalue", {}).get("value", {}).get("time", "")
                        m = re.search(r'(\d{4})', t_str)
                        if m:
                            profile["population_year"] = m.group(1)

                # P2046 = area (square km or m2)
                if claims.get("P2046"):
                    val = claims["P2046"][-1].get("mainsnak", {}).get("datavalue", {}).get("value", {})
                    if isinstance(val, dict) and val.get("amount"):
                        num = float(str(val["amount"]).lstrip("+"))
                        unit = val.get("unit", "")
                        if "Q712226" in unit:  # sq km
                            profile["area_sq_km"] = round(num, 2)
                        elif num > 10000:  # m2
                            profile["area_sq_km"] = round(num / 1_000_000, 2)
                        else:
                            profile["area_sq_km"] = round(num, 2)

                # P2044 = elevation
                if claims.get("P2044"):
                    val = claims["P2044"][-1].get("mainsnak", {}).get("datavalue", {}).get("value", {})
                    if isinstance(val, dict) and val.get("amount"):
                        profile["elevation_m"] = round(float(str(val["amount"]).lstrip("+")), 1)
        except Exception as e:
            print(f"[Intelligence] Wikidata profile error for {location}: {e}")

        return profile

    def extract_historical_timeline(
        self,
        location: str,
        categories: Dict[str, str],
        recent_events: List[Dict[str, Any]],
        wikidata: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Extract strictly dated historical vs current milestones from retrieved sources."""
        milestones: List[Dict[str, Any]] = []
        seen_keys = set()

        text_blobs = [
            ("Historical Archive", categories.get("history", "")),
            ("Infrastructure & Geography", f"{categories.get('infrastructure', '')} {categories.get('geography', '')}"),
            ("Overview", categories.get("overview", "")),
        ]

        for source_label, blob in text_blobs:
            if not blob:
                continue
            for sent in re.split(r'(?<=[.!?])\s+', blob):
                m = re.search(r'\b(1[6-9]\d{2}|20[0-2]\d)\b', sent)
                if m and 25 <= len(sent) <= 240:
                    yr = int(m.group(1))
                    key = f"{yr}:{sent[:45].lower()}"
                    if key not in seen_keys:
                        seen_keys.add(key)
                        milestones.append({
                            "year": str(yr),
                            "sort_key": yr * 10000,
                            "event": sent.strip(),
                            "era": "Historical" if yr < 2020 else "Recent / Current",
                            "source": f"Wikipedia ({source_label})"
                        })

        if wikidata.get("population"):
            yr_str = wikidata.get("population_year") or "Recorded Census"
            yr_num = int(yr_str) if str(yr_str).isdigit() else 2011
            milestones.append({
                "year": str(yr_str),
                "sort_key": yr_num * 10000 + 50,
                "event": f"Recorded population for {location}: {wikidata['population']:,}.",
                "era": "Census / Demographics",
                "source": "Wikidata Registry"
            })

        for ev in (recent_events or [])[:5]:
            pub_d = ev.get("pub_date") or "Recent"
            m = re.search(r'(20\d{2})', pub_d)
            yr = int(m.group(1)) if m else 2026
            milestones.append({
                "year": pub_d,
                "sort_key": yr * 10000 + 900,
                "event": ev.get("title", ""),
                "era": "Current Developments",
                "source": ev.get("publisher", "Live News")
            })

        milestones.sort(key=lambda x: x["sort_key"])
        for item in milestones:
            item.pop("sort_key", None)

        return {
            "available": len(milestones) > 0,
            "milestones": milestones[:12],
            "note": (
                f"Extracted {len(milestones[:12])} dated records strictly from retrieved Wikipedia, Wikidata, and regional news."
                if milestones else
                f"No dated historical milestones were found in public extracts for {location}."
            )
        }

    async def detect_location_problems(
        self,
        location: str,
        retrieved: Dict[str, Any],
        overpass: Dict[str, Any]
    ) -> Dict[str, Any]:
        """
        Evidence-based AI Problem Detection Engine.
        Separates VERIFIED problems (directly backed by news/incidents/records) from
        SUSPECTED gaps (OpenStreetMap infrastructure deficits within scan radius).
        Never fabricates ungrounded local issues.
        """
        verified_problems: List[Dict[str, Any]] = []
        suspected_gaps: List[Dict[str, Any]] = []
        opportunities: List[Dict[str, Any]] = []

        events = retrieved.get("recent_events") or []
        categories = retrieved.get("categories") or {}
        counts = overpass.get("counts") or {}
        radius_km = round((overpass.get("radius_m") or 5000) / 1000, 1)

        # 1. Verified Problems from real retrieved news/incident feed
        for ev in events:
            cat = ev.get("category") or "Local Update"
            title = ev.get("title") or ""
            lower_t = f"{title} {ev.get('snippet', '')}".lower()

            if cat in ("Crime & Safety", "Traffic & Roads") or any(
                k in lower_t for k in ("accident", "killed", "death", "flood", "rain", "warning", "outage", "protest", "shortage", "contamination", "pollution", "fire")
            ):
                if any(k in lower_t for k in ("death", "killed", "fatal", "murder", "robbery", "cyclone", "severe", "fire")):
                    sev = "Critical"
                elif cat in ("Traffic & Roads", "Crime & Safety"):
                    sev = "High"
                else:
                    sev = "Moderate"

                if cat == "Traffic & Roads":
                    solution = "Conduct road-safety audit, install speed calming signage, medians, and emergency highway patrol coverage."
                    dept = "Highways Department & District Traffic Police"
                elif cat == "Crime & Safety":
                    solution = "Increase night patrolling, expand CCTV corridor coverage, and strengthen community alert desks."
                    dept = "District Superintendent of Police (SP) & Local Station"
                else:
                    solution = "Inspect civic drainage/utility infrastructure and publish timely public advisories."
                    dept = "District Collectorate & Municipal Administration"

                verified_problems.append({
                    "id": f"ver-{len(verified_problems)+1}",
                    "title": title,
                    "status": "Verified Evidence",
                    "domain": cat,
                    "severity": sev,
                    "evidence": f"[{ev.get('publisher', 'News Desk')} | {ev.get('pub_date', 'Recent')}] {ev.get('snippet') or title}",
                    "source_url": ev.get("url", ""),
                    "source_name": ev.get("publisher", "Regional News"),
                    "recommended_solution": solution,
                    "recommended_govt_action": f"Escalate to {dept} for rapid field inspection and public status update."
                })

        # 2. Suspected Infrastructure Gaps from live OpenStreetMap Overpass scan
        if overpass.get("available"):
            osm_url = overpass.get("source_url", "https://www.openstreetmap.org")
            if counts.get("healthcare", 0) <= 1:
                suspected_gaps.append({
                    "id": "susp-health",
                    "title": f"Low Mapped Healthcare Density ({counts.get('healthcare', 0)} facilities in {radius_km} km)",
                    "status": "Suspected / Mapping Gap",
                    "domain": "Healthcare Access",
                    "severity": "High" if counts.get("healthcare", 0) == 0 else "Moderate",
                    "evidence": f"OpenStreetMap Overpass query around {location} ({radius_km} km radius) returned {counts.get('healthcare', 0)} mapped hospitals/clinics.",
                    "source_url": osm_url,
                    "source_name": "OpenStreetMap Overpass API",
                    "recommended_solution": "Verify Primary Health Centre (PHC) and 108 ambulance standby coverage; update official GIS health directories.",
                    "recommended_govt_action": "Directorate of Public Health & District Medical Officer audit."
                })
            if counts.get("government", 0) == 0:
                suspected_gaps.append({
                    "id": "susp-gov",
                    "title": f"No Police / Fire / Civic Offices Mapped within {radius_km} km",
                    "status": "Suspected / Mapping Gap",
                    "domain": "Emergency & Civic Services",
                    "severity": "Moderate",
                    "evidence": f"OpenStreetMap Overpass returned 0 mapped police, fire station, or municipal office POIs inside {radius_km} km.",
                    "source_url": osm_url,
                    "source_name": "OpenStreetMap Overpass API",
                    "recommended_solution": "Verify nearest taluk police outpost and fire tender response time for this zone.",
                    "recommended_govt_action": "District Revenue & Fire Rescue Services mapping review."
                })
            if counts.get("transport", 0) == 0:
                suspected_gaps.append({
                    "id": "susp-trans",
                    "title": f"Limited Mapped Public Transit Nodes ({counts.get('transport', 0)} in {radius_km} km)",
                    "status": "Suspected / Mapping Gap",
                    "domain": "Roads & Connectivity",
                    "severity": "Moderate",
                    "evidence": f"Overpass scan detected 0 major railway/bus station POIs in {radius_km} km radius.",
                    "source_url": osm_url,
                    "source_name": "OpenStreetMap Overpass API",
                    "recommended_solution": "Assess last-mile feeder bus frequency and rural road connectivity.",
                    "recommended_govt_action": "State Transport Corporation & Rural Development Department."
                })

            if counts.get("education", 0) >= 3 or counts.get("industry_utilities", 0) >= 1:
                opportunities.append({
                    "title": f"Established Social & Industrial Base ({counts.get('education', 0)} Schools/Colleges, {counts.get('industry_utilities', 0)} Industrial/Utility Nodes)",
                    "evidence": "Verified OpenStreetMap POI distribution indicates active institutional or industrial clusters suitable for skill/infra upgrades.",
                    "source_url": osm_url
                })

        if categories.get("tourism_and_culture"):
            opportunities.append({
                "title": "Cultural & Local Heritage Potential",
                "evidence": categories["tourism_and_culture"][:240],
                "source_url": ""
            })

        ai_executive_brief = ""
        if ai_service.is_configured() and (verified_problems or suspected_gaps):
            try:
                summary_prompt = (
                    f"Analyze ONLY these grounded findings for {location}. Write 3 concise, action-oriented bullet points "
                    f"for planners clearly distinguishing VERIFIED issues from SUSPECTED OpenStreetMap coverage gaps. Never invent numbers.\n\n"
                    f"Verified Findings: {json.dumps(verified_problems[:4])}\n"
                    f"Suspected Gaps: {json.dumps(suspected_gaps[:3])}"
                )
                sys_p = "You are a strict evidence-grounded urban & rural planner. Cite no invented figures."
                if ai_service.gemini_key:
                    ai_executive_brief = await ai_service._call_gemini_api(sys_p, summary_prompt)
                else:
                    ai_executive_brief = await ai_service._call_openai_api(sys_p, summary_prompt)
            except Exception:
                ai_executive_brief = ""

        if not ai_executive_brief:
            ai_executive_brief = (
                f"Verified Findings: {len(verified_problems)} incident/civic issue(s) identified directly from regional reporting for {location}.\n"
                f"Suspected Coverage Gaps: {len(suspected_gaps)} potential infrastructure deficit(s) flagged via OpenStreetMap {radius_km} km scan (requires field confirmation).\n"
                f"Growth Opportunities: {len(opportunities)} local strength(s) documented in public records."
            )

        return {
            "location": location,
            "verified_problems": verified_problems[:6],
            "suspected_gaps": suspected_gaps[:4],
            "opportunities": opportunities[:3],
            "executive_brief": ai_executive_brief,
            "strict_grounding_notice": "Verified problems cite retrieved news/records directly. Suspected gaps reflect OpenStreetMap feature density and require field verification."
        }

    async def build_full_profile(
        self,
        location: str,
        state: str = "",
        country: str = "India",
        timeframe: str = "7d"
    ) -> Dict[str, Any]:
        """Central Location Knowledge Pipeline returning live profile, Overpass POIs, history, and AI problem detection."""
        retrieved, wikidata = await asyncio.gather(
            retrieval_service.retrieve_location_data(
                location=location,
                state=state,
                country=country,
                categories=["history", "geography", "education", "healthcare", "infrastructure", "tourism", "economy", "environment"],
                include_recent_events=True,
                recent_events_timeframe=timeframe
            ),
            self.fetch_wikidata_profile(location, state)
        )

        geo = retrieved.get("geo_baseline") or {}
        lat = float(geo["lat"]) if geo.get("lat") else None
        lon = float(geo["lon"]) if geo.get("lon") else None

        overpass = await self.fetch_overpass_pois(lat, lon, radius_m=5000)
        timeline = self.extract_historical_timeline(
            location=location,
            categories=retrieved.get("categories") or {},
            recent_events=retrieved.get("recent_events") or [],
            wikidata=wikidata
        )
        problems = await self.detect_location_problems(location, retrieved, overpass)

        unavailable_metrics = []
        if wikidata.get("population") is None:
            unavailable_metrics.append("Population (Wikidata P1082 unavailable)")
        if wikidata.get("area_sq_km") is None:
            unavailable_metrics.append("Area in sq km (Wikidata P2046 unavailable)")
        if wikidata.get("elevation_m") is None:
            unavailable_metrics.append("Elevation in meters (Wikidata P2044 unavailable)")
        if not overpass.get("available"):
            unavailable_metrics.append("OpenStreetMap POIs (service unreachable)")
        for cat_name in (retrieved.get("unavailable_categories") or []):
            unavailable_metrics.append(f"Category record: {cat_name}")

        retrieved_at = retrieved.get("retrieved_at") or datetime.now(timezone.utc).isoformat()
        sources_list = retrieved.get("sources") or []
        coverage_fields = [
            bool(geo),
            wikidata.get("population") is not None,
            wikidata.get("area_sq_km") is not None,
            wikidata.get("elevation_m") is not None,
            bool(overpass.get("available")),
            len(retrieved.get("recent_events") or []) > 0,
            len(sources_list) > 0,
        ]
        coverage_score = round((sum(coverage_fields) / len(coverage_fields)) * 100)

        return {
            "success": True,
            "location_query": retrieved.get("location_query"),
            "retrieved_at": retrieved_at,
            "freshness": {
                "retrieved_at": retrieved_at,
                "status": "Live",
                "sources_count": len(sources_list),
                "coverage_score": coverage_score,
                "providers": ["OpenStreetMap Nominatim", "Photon OSM", "Wikipedia REST", "Wikidata", "Google News RSS"],
            },
            "unavailable_metrics": unavailable_metrics,
            "geo_baseline": geo or None,
            "wikidata": wikidata,
            "overpass": overpass,
            "categories": retrieved.get("categories") or {},
            "unavailable_categories": retrieved.get("unavailable_categories") or [],
            "recent_events": retrieved.get("recent_events") or [],
            "news_scope_note": retrieved.get("news_scope_note") or "",
            "images": retrieved.get("images") or [],
            "sources": sources_list,
            "historical_timeline": timeline,
            "problem_detection": problems,
        }

    async def compare_locations(
        self,
        locations: List[str],
        state: str = "",
        country: str = "India"
    ) -> Dict[str, Any]:
        """Compare 2 to 3 locations side-by-side on verified demographics, Overpass infrastructure, and news."""
        clean_locs = [l.strip() for l in locations if l and l.strip()][:3]
        if len(clean_locs) < 2:
            return {"success": False, "error": "Provide at least 2 location names to compare."}

        profiles = await asyncio.gather(
            *[self.build_full_profile(loc, state, country, timeframe="30d") for loc in clean_locs],
            return_exceptions=True
        )

        comparison_rows = []
        for loc, prof in zip(clean_locs, profiles):
            if isinstance(prof, Exception) or not isinstance(prof, dict):
                comparison_rows.append({"location": loc, "error": "Retrieval failed"})
                continue

            wd = prof.get("wikidata") or {}
            ov = (prof.get("overpass") or {}).get("counts") or {}
            geo = prof.get("geo_baseline") or {}
            prob = prof.get("problem_detection") or {}

            missing_notes = []
            missing_fields = []
            if wd.get("population") is None:
                missing_notes.append("Verified census population unavailable in Wikidata")
                missing_fields.append("population")
            if wd.get("area_sq_km") is None:
                missing_fields.append("area_sq_km")
            if wd.get("elevation_m") is None:
                missing_fields.append("elevation_m")
            if not (prof.get("overpass") or {}).get("available"):
                missing_notes.append("OpenStreetMap POI scan unavailable")
                missing_fields.append("osm_pois")

            comparison_rows.append({
                "location": loc,
                "display_name": geo.get("display_name") or loc,
                "state": geo.get("state") or state,
                "lat": geo.get("lat"),
                "lon": geo.get("lon"),
                "population": wd.get("population"),
                "population_year": wd.get("population_year"),
                "area_sq_km": wd.get("area_sq_km"),
                "elevation_m": wd.get("elevation_m"),
                "healthcare_count": ov.get("healthcare", 0),
                "education_count": ov.get("education", 0),
                "government_count": ov.get("government", 0),
                "transport_count": ov.get("transport", 0),
                "roads_count": ov.get("roads", 0),
                "industry_utilities_count": ov.get("industry_utilities", 0),
                "environment_count": ov.get("environment", 0),
                "news_articles_count": len(prof.get("recent_events") or []),
                "verified_problems_count": len(prob.get("verified_problems") or []),
                "suspected_gaps_count": len(prob.get("suspected_gaps") or []),
                "missing_fields": missing_fields,
                "missing_notes": missing_notes,
                "overview_snippet": (prof.get("categories") or {}).get("overview", "")[:280],
            })

        ai_comparison = ""
        if ai_service.is_configured():
            try:
                sys_p = "You are a strict geospatial comparator. Compare locations ONLY using exact metrics provided; highlight missing data explicitly and never invent numbers."
                usr_p = f"Compare these locations side-by-side cleanly (Executive summary, Infrastructure gap winner/laggard, Missing data notes):\n{json.dumps(comparison_rows)}"
                if ai_service.gemini_key:
                    ai_comparison = await ai_service._call_gemini_api(sys_p, usr_p)
                else:
                    ai_comparison = await ai_service._call_openai_api(sys_p, usr_p)
            except Exception:
                ai_comparison = ""

        if not ai_comparison:
            lines = []
            for row in comparison_rows:
                pop_txt = f"{row['population']:,}" if row.get("population") else "Unavailable"
                lines.append(
                    f"- {row['location']}: Population {pop_txt} | Healthcare POIs: {row.get('healthcare_count', 0)} | "
                    f"Education POIs: {row.get('education_count', 0)} | Gov/Emergency POIs: {row.get('government_count', 0)} | "
                    f"Verified Issues: {row.get('verified_problems_count', 0)}"
                )
            ai_comparison = "Grounded Comparison Summary:\n" + "\n".join(lines)

        return {
            "success": True,
            "locations": clean_locs,
            "comparison": comparison_rows,
            "ai_summary": ai_comparison,
            "generated_at": datetime.now(timezone.utc).isoformat()
        }

    async def answer_assistant_question(
        self,
        location: str,
        question: str,
        state: str = "",
        country: str = "India",
        language: str = "English",
        conversation_history: Optional[List[Dict[str, str]]] = None,
        context_data: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """RAG-based Geo AI Research Assistant with multilingual output, history, and dated source citations."""
        if not question or not question.strip():
            return {"success": False, "answer": "Please enter a question.", "citations": []}

        supported_langs = ("English", "Tamil", "Hindi", "Telugu", "Malayalam")
        target_lang = language if language in supported_langs else "English"

        profile = context_data if isinstance(context_data, dict) and context_data.get("categories") else await self.build_full_profile(location, state, country)
        sources = profile.get("sources") or []
        categories = profile.get("categories") or {}
        overpass = profile.get("overpass") or {}
        problems = profile.get("problem_detection") or {}
        recent_events = profile.get("recent_events") or []
        retrieved_at = profile.get("retrieved_at") or datetime.now(timezone.utc).isoformat()

        kb_chunks = [
            f"TARGET LOCATION: {location}",
            f"DATA RETRIEVED AT: {retrieved_at}",
            f"VERIFIED COUNTS (5km OSM): {json.dumps(overpass.get('counts', {}))}",
            f"NAMED POIS SAMPLE: {json.dumps((overpass.get('pois') or [])[:25])}",
            f"WIKIDATA REGISTRY: {json.dumps(profile.get('wikidata') or {})}",
            f"VERIFIED PROBLEMS: {json.dumps(problems.get('verified_problems') or [])}",
            f"SUSPECTED GAPS: {json.dumps(problems.get('suspected_gaps') or [])}",
            f"RECENT NEWS HEADLINES: {json.dumps([{'title': e.get('title'), 'source': e.get('publisher') or e.get('source_name'), 'pub_date': e.get('pub_date'), 'url': e.get('url')} for e in recent_events[:8]])}",
        ]
        for k, v in categories.items():
            if v:
                kb_chunks.append(f"[{k.upper()}]: {str(v)[:900]}")

        citations: List[Dict[str, str]] = []
        seen_urls = set()
        for s in sources[:8]:
            u = s.get("url", "")
            if u and u not in seen_urls:
                seen_urls.add(u)
                citations.append({
                    "title": s.get("source_name") or s.get("title") or "Source",
                    "url": u,
                    "published_at": s.get("pub_date") or s.get("retrieved_at") or retrieved_at[:10],
                })
        for ev in recent_events[:5]:
            u = ev.get("url", "")
            if u and u not in seen_urls:
                seen_urls.add(u)
                citations.append({
                    "title": ev.get("title") or ev.get("publisher") or "News Article",
                    "url": u,
                    "published_at": ev.get("pub_date") or "Recent",
                })

        history_lines = []
        for turn in (conversation_history or [])[-8:]:
            role = "User" if turn.get("role") == "user" else "Assistant"
            text = str(turn.get("content") or turn.get("text") or "").strip()[:400]
            if text:
                history_lines.append(f"{role}: {text}")
        history_block = "\n".join(history_lines)

        answer = ""
        provider = "rag-extractive"
        if ai_service.is_configured():
            try:
                sys_p = (
                    "You are the TerraCiviq AI Geo AI Research Assistant. Answer strictly using the provided "
                    "Location Knowledge Base. Cite sources and publication dates clearly. Distinguish verified "
                    "facts vs suspected OpenStreetMap mapping gaps, and explicitly state when data is unavailable. "
                    f"Write your complete response in {target_lang}."
                )
                usr_p = (
                    (f"CONVERSATION HISTORY:\n{history_block}\n\n" if history_block else "")
                    + f"CURRENT QUESTION: {question}\n\nLOCATION KNOWLEDGE BASE:\n"
                    + "\n\n".join(kb_chunks)
                )
                if ai_service.gemini_key:
                    answer = await ai_service._call_gemini_api(sys_p, usr_p)
                    provider = "gemini"
                else:
                    answer = await ai_service._call_openai_api(sys_p, usr_p)
                    provider = "openai"
            except Exception:
                answer = ""

        if not answer:
            counts = overpass.get("counts") or {}
            pois = overpass.get("pois") or []
            q_low = question.lower()
            if "hospital" in q_low or "health" in q_low or "medical" in q_low:
                h_list = [p["name"] for p in pois if p["category"] == "healthcare"][:8]
                answer = f"Healthcare POIs mapped within 5 km of {location}: {counts.get('healthcare', 0)} found. " + (
                    f"Named facilities: {', '.join(h_list)}." if h_list else "No named hospitals appeared in OpenStreetMap for this radius."
                )
            elif "school" in q_low or "college" in q_low or "education" in q_low:
                e_list = [p["name"] for p in pois if p["category"] == "education"][:8]
                answer = f"Education POIs mapped within 5 km of {location}: {counts.get('education', 0)}. " + (
                    f"Institutions: {', '.join(e_list)}." if e_list else "Check district education portal for complete rural listings."
                )
            elif "road" in q_low or "highway" in q_low or "traffic" in q_low:
                r_list = [p["name"] for p in pois if p["category"] == "roads"][:8]
                answer = f"Road/highway features mapped within 5 km of {location}: {counts.get('roads', 0)}. " + (
                    f"Key corridors: {', '.join(r_list)}." if r_list else "No named highway nodes were returned in this radius."
                )
            elif "gap" in q_low or "problem" in q_low or "issue" in q_low:
                ver = problems.get("verified_problems") or []
                susp = problems.get("suspected_gaps") or []
                answer = (
                    f"Verified Issues ({len(ver)}): " + ("; ".join(v["title"] for v in ver[:3]) or "None reported in retrieved news") +
                    f"\nSuspected Coverage Gaps ({len(susp)}): " + ("; ".join(s["title"] for s in susp[:3]) or "None flagged.")
                )
            else:
                answer = (
                    f"Grounded Summary for {location} (retrieved {retrieved_at[:10]}):\n"
                    f"- Overview: {categories.get('overview', 'Not available')[:350]}\n"
                    f"- Mapped Infrastructure (5 km): Healthcare={counts.get('healthcare', 0)}, Education={counts.get('education', 0)}, "
                    f"Roads={counts.get('roads', 0)}, Gov/Emergency={counts.get('government', 0)}, Transit={counts.get('transport', 0)}."
                )
            if target_lang != "English":
                answer += f"\n\n(Note: Configure GEMINI_API_KEY on the server for full native {target_lang} generation.)"

        return {
            "success": True,
            "location": location,
            "question": question,
            "language": target_lang,
            "provider": provider,
            "answer": answer,
            "citations": citations[:12],
            "retrieved_at": retrieved_at,
            "answered_at": datetime.now(timezone.utc).isoformat()
        }


intelligence_service = IntelligenceService()
