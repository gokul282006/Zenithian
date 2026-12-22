import io
import os
import glob
import smtplib
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from urllib.parse import quote
from typing import List, Dict, Any, Optional
import json
from fastapi import FastAPI, HTTPException, Response, Depends, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel, Field

from config import settings
from services.retrieval_service import retrieval_service
from services.rag_service import rag_service
from services.ai_service import ai_service
from services.output_service import output_service
from services.social_service import social_service
from services.presentation_service import presentation_service
from services.intelligence_service import intelligence_service
from services.storage_service import storage_service, VALID_COMPLAINT_STATUSES
from services.security_middleware import SecurityAndTelemetryMiddleware
from services.auth_service import (
    get_approved_developer_emails,
    hash_password,
    is_developer_auth_configured,
    issue_developer_token,
    issue_user_token,
    sanitize_user_record,
    verify_developer_credentials,
    verify_developer_token,
    verify_password,
    verify_user_token,
)

app = FastAPI(
    title="TerraCiviq AI 2.0 — AI Location Intelligence & Decision Support Platform",
    version="2.0.0",
    description="Backend API for TerraCiviq AI 2.0 AI Location Intelligence, Overpass GIS Telemetry, Problem Detection, Location Comparison, Assistant & Document Studio"
)

security_middleware_instance: Optional[SecurityAndTelemetryMiddleware] = None

app.add_middleware(SecurityAndTelemetryMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEV_STORE_PATH = os.environ.get("DEV_STORE_PATH", "/tmp/zenithian_dev_store.json")
IN_MEMORY_HISTORY: List[Dict[str, Any]] = []
PRESENTATIONS_DB: Dict[str, Dict[str, Any]] = {}
COMPLAINTS_DB: List[Dict[str, Any]] = []
DEV_LOGIN_LOGS_DB: List[Dict[str, Any]] = []
VISITOR_LOGS_DB: List[Dict[str, Any]] = []
USERS_DB: Dict[str, Dict[str, Any]] = {}
DEFAULT_AI_CONFIG: Dict[str, Any] = {
    "primary_model": "gemini-3.5-flash-lite",
    "fallback_model": "gpt-4o-mini",
    "language": "English",
    "tone": "Informative",
    "detail_level": "Medium",
    "temperature": 0.7,
    "strict_grounding": True,
    "humanize_default": True,
    "updated_at": None,
    "updated_by": "system",
}
AI_CONFIG_DB: Dict[str, Any] = dict(DEFAULT_AI_CONFIG)


def _load_dev_store() -> None:
    try:
        if os.path.exists(DEV_STORE_PATH):
            with open(DEV_STORE_PATH, "r", encoding="utf-8") as fh:
                data = json.load(fh)
            if isinstance(data.get("complaints"), list):
                COMPLAINTS_DB[:] = data["complaints"][:100]
            if isinstance(data.get("login_logs"), list):
                DEV_LOGIN_LOGS_DB[:] = data["login_logs"][:200]
            if isinstance(data.get("visitor_logs"), list):
                VISITOR_LOGS_DB[:] = data["visitor_logs"][:500]
            if isinstance(data.get("users"), dict):
                USERS_DB.clear()
                USERS_DB.update(data["users"])
            if isinstance(data.get("ai_config"), dict):
                AI_CONFIG_DB.update({**DEFAULT_AI_CONFIG, **data["ai_config"]})
    except Exception:
        pass


def _save_dev_store() -> None:
    try:
        with open(DEV_STORE_PATH, "w", encoding="utf-8") as fh:
            json.dump(
                {
                    "complaints": COMPLAINTS_DB[:100],
                    "login_logs": DEV_LOGIN_LOGS_DB[:200],
                    "visitor_logs": VISITOR_LOGS_DB[:500],
                    "users": USERS_DB,
                    "ai_config": AI_CONFIG_DB,
                },
                fh,
            )
    except Exception:
        pass


def _extract_client_meta(request: Request) -> Dict[str, str]:
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = (forwarded.split(",")[0].strip() if forwarded else "") or request.headers.get("cf-connecting-ip", "") or request.headers.get("x-real-ip", "") or (request.client.host if request.client else "unknown")
    city = request.headers.get("cf-ipcity") or request.headers.get("x-vercel-ip-city") or ""
    region = request.headers.get("cf-region") or request.headers.get("x-vercel-ip-country-region") or ""
    country = request.headers.get("cf-ipcountry") or request.headers.get("x-vercel-ip-country") or ""
    location_parts = [p.strip() for p in [city, region, country] if p and p.strip()]
    return {
        "client_ip": ip,
        "approx_location": ", ".join(location_parts) if location_parts else "Unknown region",
        "user_agent": request.headers.get("user-agent", "Unknown")[:240],
    }


def _append_security_log(event: str, email: str, request: Request) -> None:
    meta = _extract_client_meta(request)
    entry = {
        "id": uuid.uuid4().hex[:10],
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "event": str(event)[:40],
        "email": str(email or "unknown")[:160],
        "ip": meta["client_ip"][:80],
        "location": meta["approx_location"][:160],
        "user_agent": meta["user_agent"][:240],
    }
    DEV_LOGIN_LOGS_DB.insert(0, entry)
    if len(DEV_LOGIN_LOGS_DB) > 200:
        DEV_LOGIN_LOGS_DB.pop()
    _save_dev_store()


def _extract_bearer_token(request: Request) -> str:
    auth_header = request.headers.get("authorization") or ""
    if auth_header.lower().startswith("bearer "):
        return auth_header[7:].strip()
    return ""


def _check_monitor_auth(request: Request) -> Dict[str, Any]:
    """
    Backend RBAC gate for all Developer Portal endpoints.
    Allows either:
      1. A valid server-to-server x-dev-monitor-key (when DEV_MONITOR_SECRET is configured)
      2. A valid HMAC-signed bearer token with role='developer' and approved=True
    Explicitly returns HTTP 403 Forbidden if a normal user token attempts developer access.
    """
    secret = (os.environ.get("DEV_MONITOR_SECRET") or "").strip()
    supplied_key = (request.headers.get("x-dev-monitor-key") or "").strip()
    if secret and supplied_key:
        import hmac as _hmac
        if _hmac.compare_digest(supplied_key, secret):
            return {"role": "developer", "email": "server-internal", "approved": True}

    token = _extract_bearer_token(request)
    if token:
        actor, err_kind = verify_developer_token(token)
        if not err_kind and actor:
            return actor
        if err_kind == "forbidden":
            _append_security_log("DEV_ACCESS_DENIED", actor.get("email", "user") if actor else "user", request)
            raise HTTPException(
                status_code=403,
                detail="Access denied — only approved developer accounts may access the Developer Portal.",
            )
        raise HTTPException(status_code=401, detail="Invalid or expired developer token.")

    raise HTTPException(status_code=401, detail="Authentication required — developer sign-in needed.")


_load_dev_store()
MONITORED_LOCATIONS_DB: List[Dict[str, Any]] = [
    {
        "id": "watch-musiri",
        "location": "Musiri",
        "state": "Tamil Nadu",
        "country": "India",
        "alerts_for": ["Traffic & Roads", "Crime & Safety", "Civic & Weather"],
        "last_checked": datetime.now(timezone.utc).isoformat(),
    },
    {
        "id": "watch-gummidipoondi",
        "location": "Gummidipoondi",
        "state": "Tamil Nadu",
        "country": "India",
        "alerts_for": ["Infrastructure", "Civic & Weather", "Crime & Safety"],
        "last_checked": datetime.now(timezone.utc).isoformat(),
    },
]

# --- SCHEMAS ---

class LocationRetrieveRequest(BaseModel):
    location: str = Field(..., example="Musiri")
    state: Optional[str] = Field("", example="Tamil Nadu")
    country: Optional[str] = Field("India", example="India")
    categories: List[str] = Field(
        default=["history", "geography", "education", "healthcare", "infrastructure", "tourism", "economy", "environment"]
    )
    include_recent_events: Optional[bool] = False
    recent_events_timeframe: Optional[str] = "7d"

class ContentGenerateRequest(BaseModel):
    location: str
    state: Optional[str] = ""
    country: Optional[str] = "India"
    categories: List[str]
    audience: str = "Public"
    language: str = "English"
    tone: str = "Informative"
    detail_level: str = "Medium"
    objective: str = "Information Sharing"
    output_format: str = "Report"
    include_recent_events: Optional[bool] = False
    recent_events_timeframe: Optional[str] = "7d"
    retrieved_context: Optional[str] = ""
    sources: Optional[List[Dict[str, Any]]] = []
    unavailable_categories: Optional[List[str]] = []

class MultiGenerateRequest(BaseModel):
    location: str
    state: Optional[str] = ""
    country: Optional[str] = "India"
    categories: List[str]
    audience: str = "Public"
    language: str = "English"
    tone: str = "Informative"
    detail_level: str = "Medium"
    objective: str = "Information Sharing"
    platforms: List[str] = Field(default=["linkedin", "facebook", "instagram", "powerpoint"])
    theme: Optional[str] = "zenithian_creative_flow"
    aspect_ratio: Optional[str] = "16:9"
    include_sources: Optional[bool] = True
    include_limitations: Optional[bool] = True
    include_recent_events: Optional[bool] = False
    recent_events_timeframe: Optional[str] = "7d"
    retrieved_context: Optional[str] = ""
    sources: Optional[List[Dict[str, Any]]] = []
    unavailable_categories: Optional[List[str]] = []
    images: Optional[List[Dict[str, Any]]] = []
    recent_events: Optional[List[Dict[str, Any]]] = []
    categories_content: Optional[Dict[str, Any]] = {}
    geo_baseline: Optional[Dict[str, Any]] = None
    tourism_and_culture: Optional[Dict[str, Any]] = None

class StoryboardRequest(BaseModel):
    title: Optional[str] = ""
    location: str
    categories: List[str] = ["history", "geography"]
    audience: str = "Public"
    objective: str = "Information Sharing"
    theme: str = "zenithian_creative_flow"
    include_recent_events: Optional[bool] = False
    recent_events_timeframe: Optional[str] = "7d"

class PPTXExportRequest(BaseModel):
    title: str
    location: str
    content: str
    categories: List[str]
    audience: str
    objective: str
    sources: List[Dict[str, Any]] = []
    unavailable_categories: List[str] = []
    images: List[Dict[str, Any]] = []
    chart_data: Optional[Dict[str, Any]] = None
    tourism_and_culture: Optional[Dict[str, Any]] = None
    recent_events: List[Dict[str, Any]] = []
    categories_content: Dict[str, Any] = {}
    geo_baseline: Optional[Dict[str, Any]] = None
    theme: Optional[str] = "zenithian_executive"
    aspect_ratio: Optional[str] = "16:9"

class VerifyOutputRequest(BaseModel):
    status: str = Field(..., example="Approved")
    notes: Optional[str] = ""

class IntelligenceProfileRequest(BaseModel):
    location: str = Field(..., example="Gummidipoondi")
    state: Optional[str] = ""
    country: Optional[str] = "India"
    timeframe: Optional[str] = "7d"

class IntelligenceCompareRequest(BaseModel):
    locations: List[str] = Field(..., min_length=2, max_length=3, example=["Gummidipoondi", "Ponneri", "Minjur"])
    state: Optional[str] = "Tamil Nadu"
    country: Optional[str] = "India"

class IntelligenceAssistantRequest(BaseModel):
    location: str = Field(..., example="Gummidipoondi")
    question: str = Field(..., min_length=2)
    state: Optional[str] = ""
    country: Optional[str] = "India"
    language: Optional[str] = "English"
    conversation_history: Optional[List[Dict[str, str]]] = []
    context_data: Optional[Dict[str, Any]] = None


class ComplaintVerifyRequest(BaseModel):
    note: Optional[str] = ""


class ComplaintAdminUpdateRequest(BaseModel):
    status: str = Field(..., example="Under Review")
    admin_notes: Optional[str] = ""

class MonitorLocationRequest(BaseModel):
    location: str = Field(..., example="Gummidipoondi")
    state: Optional[str] = "Tamil Nadu"
    country: Optional[str] = "India"
    alerts_for: List[str] = Field(default=["Crime & Safety", "Traffic & Roads", "Civic & Weather"])

class DocumentExportRequest(BaseModel):
    title: str
    location: str
    content: str
    audience: str = "Public"
    objective: str = "Report"
    sources: List[Dict[str, Any]] = []
    unavailable_categories: List[str] = []

class ComplaintSubmitRequest(BaseModel):
    emergency_type: str = Field(..., example="Robbery / Theft")
    severity: str = Field("Critical", example="Critical")
    location_name: str = Field(..., example="Musiri Bus Stand, Tiruchirappalli")
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    using_gps: bool = False
    incident_time: str = Field(..., example="2026-12-10 19:20")
    time_clues: Optional[str] = ""
    identification_clues: Optional[str] = ""
    description: str = Field(..., min_length=5)
    reporter_name: Optional[str] = ""
    reporter_phone: Optional[str] = ""
    reporter_email: Optional[str] = ""
    reporter_address: Optional[str] = ""
    recipient_name: Optional[str] = ""
    recipient_emails: List[str] = Field(default=[])
    recipient_roles: List[str] = Field(default=[])

# --- ENDPOINTS ---

@app.get("/api/health")
def health_check():
    return {
        "status": "online",
        "platform": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "ai_configured": ai_service.is_configured(),
        "supabase_configured": bool(settings.SUPABASE_URL and settings.SUPABASE_KEY),
        "data_sources": ["Wikipedia API", "OpenStreetMap Nominatim", "Wikidata"],
        "supported_platforms": ["linkedin", "facebook", "instagram", "powerpoint", "summary", "report", "email", "announcement"],
        "presentation_themes": [
            "zenithian_creative_flow",
            "zenithian_minimal_studio",
            "zenithian_future_grid",
            "zenithian_impact_story",
            "zenithian_executive"
        ]
    }

@app.get("/api/status")
def status_details():
    return {
        "status": "healthy",
        "services": {
            "retrieval_service": "Active (Wikipedia REST API & OpenStreetMap Nominatim)",
            "rag_service": "Active (TF-IDF Vector Chunker & Ranker)",
            "social_service": "Active (LinkedIn, Facebook, Instagram Synthesizer)",
            "presentation_service": "Active (5 Themes: Creative Flow, Minimal Studio, Future Grid, Impact Story, Executive)",
            "database": "Supabase PostgreSQL" if settings.SUPABASE_URL else "Local Memory Storage"
        }
    }

@app.post("/api/location/retrieve")
async def retrieve_location(req: LocationRetrieveRequest):
    if not req.location or not req.location.strip():
        raise HTTPException(status_code=400, detail="Location name cannot be empty.")

    result = await retrieval_service.retrieve_location_data(
        location=req.location,
        state=req.state or "",
        country=req.country or "",
        categories=req.categories,
        include_recent_events=req.include_recent_events or False,
        recent_events_timeframe=req.recent_events_timeframe or "7d"
    )

    if not result.get("success"):
        raise HTTPException(status_code=422, detail=result.get("error", "Data retrieval failed."))

    return result

@app.get("/api/location/reverse")
async def reverse_geocode(lat: float, lon: float):
    geo = await retrieval_service.reverse_geocode_location(lat=lat, lon=lon)
    if not geo:
        return {
            "success": True,
            "place_name": f"Selected Point ({lat:.3f}, {lon:.3f})",
            "display_name": f"Coordinates {lat:.4f}, {lon:.4f}",
            "lat": str(lat),
            "lon": str(lon),
            "state": "",
            "country": "",
            "geojson": None,
        }
    return {"success": True, **geo}

@app.post("/api/rag/process")
async def process_rag(retrieved_data: Dict[str, Any], objective: str = "Report", audience: str = "Public"):
    categories_dict = retrieved_data.get("categories", {})
    if not categories_dict:
        raise HTTPException(status_code=400, detail="No retrieved categories provided for RAG processing.")

    rag_result = rag_service.process_and_rank_context(
        retrieved_categories=categories_dict,
        target_objective=objective,
        target_audience=audience
    )
    return rag_result

@app.post("/api/content/generate")
async def generate_content(req: ContentGenerateRequest):
    context_str = req.retrieved_context
    sources = req.sources
    unavailable_cats = req.unavailable_categories

    if not context_str:
        retrieval_res = await retrieval_service.retrieve_location_data(
            location=req.location,
            state=req.state or "",
            country=req.country or "",
            categories=req.categories,
            include_recent_events=req.include_recent_events or False,
            recent_events_timeframe=req.recent_events_timeframe or "7d"
        )
        if retrieval_res.get("success"):
            rag_res = rag_service.process_and_rank_context(
                retrieved_categories=retrieval_res.get("categories", {}),
                target_objective=req.objective,
                target_audience=req.audience
            )
            context_str = rag_res.get("grounded_context")
            sources = retrieval_res.get("sources", [])
            unavailable_cats = retrieval_res.get("unavailable_categories", [])

    result = await ai_service.generate_content(
        location=req.location,
        state=req.state or "",
        country=req.country or "",
        categories=req.categories,
        audience=req.audience,
        language=req.language,
        tone=req.tone,
        detail_level=req.detail_level,
        objective=req.objective,
        output_format=req.output_format,
        retrieved_context=context_str or "No context retrieved.",
        sources=sources or [],
        unavailable_categories=unavailable_cats or []
    )
    return result

class TranslateContentRequest(BaseModel):
    title: Optional[str] = ""
    content: str
    target_language: str = "English"


@app.post("/api/content/translate")
async def translate_content(req: TranslateContentRequest):
    translated_content = await ai_service.translate_text(req.content, req.target_language)
    translated_title = (
        await ai_service.translate_text(req.title, req.target_language)
        if req.title
        else ""
    )
    return {
        "success": True,
        "title": translated_title,
        "content": translated_content,
        "language": req.target_language,
    }


class HumanizeContentRequest(BaseModel):
    title: Optional[str] = ""
    content: str
    language: Optional[str] = "English"


@app.post("/api/content/humanize")
async def humanize_content_endpoint(req: HumanizeContentRequest):
    return await ai_service.humanize_content(
        content=req.content,
        title=req.title or "",
        language=req.language or "English",
    )


@app.post("/api/presentations/storyboard")
def get_storyboard(req: StoryboardRequest):
    storyboard = presentation_service.generate_storyboard(
        title=req.title or f"Location Intelligence: {req.location}",
        location=req.location,
        categories=req.categories,
        audience=req.audience,
        objective=req.objective,
        theme=req.theme,
        include_recent_events=req.include_recent_events or False,
        recent_events_timeframe=req.recent_events_timeframe or "7d"
    )
    return {"success": True, "storyboard": storyboard}

@app.post("/api/content/multi-generate")
async def multi_generate_content(req: MultiGenerateRequest):
    context_str = req.retrieved_context or ""
    sources = list(req.sources or [])
    unavailable_cats = list(req.unavailable_categories or [])
    images = list(req.images or [])
    recent_events = list(req.recent_events or [])
    categories_content = dict(req.categories_content or {})
    geo_baseline = req.geo_baseline
    chart_data = None

    needs_retrieval = (
        not context_str
        or not images
        or (req.include_recent_events and not recent_events)
    )
    if needs_retrieval:
        retrieval_res = await retrieval_service.retrieve_location_data(
            location=req.location,
            state=req.state or "",
            country=req.country or "",
            categories=req.categories,
            include_recent_events=req.include_recent_events or False,
            recent_events_timeframe=req.recent_events_timeframe or "7d"
        )
        if retrieval_res.get("success"):
            if not categories_content:
                categories_content = retrieval_res.get("categories", {}) or {}
            rag_res = rag_service.process_and_rank_context(
                retrieved_categories=categories_content,
                target_objective=req.objective,
                target_audience=req.audience
            )
            if not context_str:
                context_str = rag_res.get("grounded_context") or ""
            if not sources:
                sources = retrieval_res.get("sources", [])
            if not unavailable_cats:
                unavailable_cats = retrieval_res.get("unavailable_categories", [])
            if not recent_events:
                recent_events = retrieval_res.get("recent_events", [])
            if not images:
                images = retrieval_res.get("images", [])
            if not geo_baseline:
                geo_baseline = retrieval_res.get("geo_baseline")

    if not images:
        images = await retrieval_service.fetch_location_images(
            location=req.location,
            state=req.state or "",
            country=req.country or "",
            geo_info=geo_baseline,
            recent_events=recent_events
        )

    chart_data = ai_service._extract_chart_data_from_context(context_str or "", req.location)
    tourism_data = req.tourism_and_culture or ai_service._extract_tourism_data(context_str or "", req.location)

    platform_outputs = {}

    for platform in req.platforms:
        p_lower = platform.lower()
        if p_lower == "linkedin":
            res = await social_service.generate_linkedin(
                location=req.location, categories=req.categories, audience=req.audience,
                language=req.language, tone=req.tone, objective=req.objective,
                context=context_str, sources=sources, unavailable_categories=unavailable_cats
            )
            platform_outputs["linkedin"] = res

        elif p_lower == "facebook":
            res = await social_service.generate_facebook(
                location=req.location, categories=req.categories, audience=req.audience,
                language=req.language, tone=req.tone, objective=req.objective,
                context=context_str, sources=sources, unavailable_categories=unavailable_cats
            )
            platform_outputs["facebook"] = res

        elif p_lower == "instagram":
            res = await social_service.generate_instagram(
                location=req.location, categories=req.categories, audience=req.audience,
                language=req.language, tone=req.tone, objective=req.objective,
                context=context_str, sources=sources, unavailable_categories=unavailable_cats
            )
            platform_outputs["instagram"] = res

        elif p_lower == "powerpoint" or p_lower == "presentation":
            pres = presentation_service.generate_presentation_file(
                title=f"Location Presentation: {req.location}",
                subtitle=f"Audience: {req.audience} | Objective: {req.objective}",
                location=req.location,
                content=context_str,
                categories=req.categories,
                audience=req.audience,
                objective=req.objective,
                sources=sources,
                unavailable_categories=unavailable_cats,
                theme=req.theme or "zenithian_creative_flow",
                aspect_ratio=req.aspect_ratio or "16:9",
                include_sources=req.include_sources if req.include_sources is not None else True,
                include_limitations=req.include_limitations if req.include_limitations is not None else True,
                recent_events=recent_events,
                include_recent_events=req.include_recent_events or False,
                recent_events_timeframe=req.recent_events_timeframe or "7d",
                images=images,
                chart_data=chart_data,
                tourism_and_culture=tourism_data,
                categories_content=categories_content,
                geo_baseline=geo_baseline
            )
            PRESENTATIONS_DB[pres["presentation_id"]] = pres
            platform_outputs["powerpoint"] = pres

    return {
        "success": True,
        "location": req.location,
        "selected_platforms": req.platforms,
        "theme": req.theme,
        "sources": sources,
        "unavailable_categories": unavailable_cats,
        "images": images,
        "chart_data": chart_data,
        "tourism_and_culture": tourism_data,
        "geo_baseline": geo_baseline,
        "outputs": platform_outputs
    }

@app.post("/api/social/linkedin/generate")
async def generate_linkedin(req: MultiGenerateRequest):
    req.platforms = ["linkedin"]
    res = await multi_generate_content(req)
    return res.get("outputs", {}).get("linkedin", {})

@app.post("/api/social/facebook/generate")
async def generate_facebook(req: MultiGenerateRequest):
    req.platforms = ["facebook"]
    res = await multi_generate_content(req)
    return res.get("outputs", {}).get("facebook", {})

@app.post("/api/social/instagram/generate")
async def generate_instagram(req: MultiGenerateRequest):
    req.platforms = ["instagram"]
    res = await multi_generate_content(req)
    return res.get("outputs", {}).get("instagram", {})

@app.post("/api/presentations/generate")
async def generate_presentation(req: MultiGenerateRequest):
    req.platforms = ["powerpoint"]
    res = await multi_generate_content(req)
    return res.get("outputs", {}).get("powerpoint", {})

@app.get("/api/presentations/{presentation_id}/download")
def download_presentation(presentation_id: str):
    pres = PRESENTATIONS_DB.get(presentation_id)
    if not pres or not os.path.exists(pres["file_path"]):
        files = glob.glob(os.path.join(presentation_service.storage_dir, f"*{presentation_id[:8]}*.pptx"))
        if files:
            file_path = files[0]
            filename = os.path.basename(file_path)
        else:
            raise HTTPException(status_code=404, detail="Presentation file not found. Please regenerate.")
    else:
        file_path = pres["file_path"]
        filename = pres["file_name"]

    return FileResponse(
        path=file_path,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        filename=filename
    )

@app.post("/api/export/pptx")
async def export_pptx(req: PPTXExportRequest):
    try:
        loc_parts = [p.strip() for p in req.location.split(",") if p.strip()]
        primary_loc = loc_parts[0] if loc_parts else req.location
        state_part = loc_parts[1] if len(loc_parts) > 1 else ""
        country_part = loc_parts[2] if len(loc_parts) > 2 else ""

        images = list(req.images or [])
        if not images:
            images = await retrieval_service.fetch_location_images(
                location=primary_loc,
                state=state_part,
                country=country_part,
                geo_info=req.geo_baseline,
                recent_events=req.recent_events
            )

        chart_data = req.chart_data or ai_service._extract_chart_data_from_context(req.content or "", primary_loc)
        tourism_data = req.tourism_and_culture or ai_service._extract_tourism_data(req.content or "", primary_loc)

        pptx_bytes = output_service.generate_pptx(
            title=req.title,
            location=primary_loc,
            content=req.content,
            categories=req.categories,
            audience=req.audience,
            objective=req.objective,
            sources=req.sources,
            unavailable_categories=req.unavailable_categories,
            images=images,
            chart_data=chart_data,
            tourism_and_culture=tourism_data,
            recent_events=req.recent_events,
            categories_content=req.categories_content,
            geo_baseline=req.geo_baseline,
            theme=req.theme or "zenithian_executive",
            aspect_ratio=req.aspect_ratio or "16:9",
        )

        safe_loc = primary_loc.replace(" ", "_")
        safe_aud = req.audience.replace(" ", "_")
        filename = f"TerraCiviq_{safe_loc}_{safe_aud}.pptx"

        return StreamingResponse(
            io.BytesIO(pptx_bytes),
            media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PPTX export failed: {str(e)}")

@app.get("/api/history")
def get_history():
    return {"history": IN_MEMORY_HISTORY}

@app.post("/api/history")
def save_history(item: Dict[str, Any]):
    import uuid
    from datetime import datetime, timezone
    item["id"] = item.get("id") or str(uuid.uuid4())
    item["created_at"] = item.get("created_at") or datetime.now(timezone.utc).isoformat()
    item["verification_status"] = item.get("verification_status") or "Source Supported"
    IN_MEMORY_HISTORY.insert(0, item)
    return {"success": True, "item": item}

@app.delete("/api/history/{item_id}")
def delete_history(item_id: str):
    global IN_MEMORY_HISTORY
    IN_MEMORY_HISTORY = [item for item in IN_MEMORY_HISTORY if item["id"] != item_id]
    return {"success": True, "deleted_id": item_id}

@app.post("/api/outputs/{output_id}/verify")
def verify_output(output_id: str, req: VerifyOutputRequest):
    for item in IN_MEMORY_HISTORY:
        if item.get("id") == output_id:
            item["verification_status"] = req.status
            item["verification_notes"] = req.notes
            return {"success": True, "item": item}
    return {"success": True, "output_id": output_id, "status": req.status}


@app.get("/api/complaints")
def list_complaints(request: Request):
    # Restrict full citizen complaint list from public callers when DEV_MONITOR_SECRET is set
    _check_monitor_auth(request)
    return {"complaints": COMPLAINTS_DB}


@app.post("/api/dev/log-login")
def log_developer_login(payload: Dict[str, Any], request: Request):
    _check_monitor_auth(request)
    entry = {
        "id": uuid.uuid4().hex[:10],
        "timestamp": payload.get("timestamp") or datetime.now(timezone.utc).isoformat(),
        "event": str(payload.get("event") or "LOGIN_ATTEMPT")[:40],
        "email": str(payload.get("email") or "unknown")[:160],
        "ip": str(payload.get("ip") or "unknown")[:80],
        "location": str(payload.get("location") or "Unknown region")[:160],
        "user_agent": str(payload.get("user_agent") or "Unknown")[:240],
    }
    DEV_LOGIN_LOGS_DB.insert(0, entry)
    if len(DEV_LOGIN_LOGS_DB) > 200:
        DEV_LOGIN_LOGS_DB.pop()
    _save_dev_store()
    return {"success": True}


@app.post("/api/dev/log-complaint")
def log_fallback_complaint(payload: Dict[str, Any], request: Request):
    _check_monitor_auth(request)
    if isinstance(payload.get("complaint"), dict):
        rec = payload["complaint"]
        if not any(c.get("case_id") == rec.get("case_id") for c in COMPLAINTS_DB):
            COMPLAINTS_DB.insert(0, rec)
            if len(COMPLAINTS_DB) > 100:
                COMPLAINTS_DB.pop()
            _save_dev_store()
    return {"success": True}


@app.post("/api/dev/log-visit")
def log_website_visit(payload: Dict[str, Any], request: Request):
    _check_monitor_auth(request)
    meta = _extract_client_meta(request)
    entry = {
        "id": uuid.uuid4().hex[:10],
        "timestamp": payload.get("timestamp") or datetime.now(timezone.utc).isoformat(),
        "path": str(payload.get("path") or "/")[:200],
        "referrer": str(payload.get("referrer") or "Direct")[:240],
        "ip": str(payload.get("ip") or meta["client_ip"])[:80],
        "location": str(payload.get("location") or meta["approx_location"])[:160],
        "user_agent": str(payload.get("user_agent") or meta["user_agent"])[:240],
    }
    VISITOR_LOGS_DB.insert(0, entry)
    if len(VISITOR_LOGS_DB) > 500:
        VISITOR_LOGS_DB.pop()
    _save_dev_store()
    return {"success": True}


def _get_live_telemetry(request: Request) -> Dict[str, Any]:
    # Locate middleware instance from FastAPI stack if available
    mw = getattr(request.app, "middleware_stack", None)
    depth = 0
    while mw is not None and depth < 10:
        if isinstance(mw, SecurityAndTelemetryMiddleware):
            return mw.snapshot_metrics()
        mw = getattr(mw, "app", None)
        depth += 1
    return {"total_requests": 0, "error_4xx": 0, "error_5xx": 0, "rate_limited": 0, "avg_latency_ms": 0.0, "recent_errors": []}


@app.get("/api/dev/activity")
def get_developer_activity(request: Request):
    _check_monitor_auth(request)
    safe_users = [sanitize_user_record(u) for u in USERS_DB.values()]
    safe_users.sort(key=lambda u: u.get("last_login_at") or u.get("created_at") or "", reverse=True)
    db_complaints = storage_service.list_complaints(limit=100, include_pii=True)
    merged_complaints = db_complaints if db_complaints else COMPLAINTS_DB
    return {
        "success": True,
        "complaints": merged_complaints,
        "login_logs": DEV_LOGIN_LOGS_DB,
        "visitor_logs": VISITOR_LOGS_DB,
        "users": safe_users,
        "approved_developers": get_approved_developer_emails(),
        "ai_config": AI_CONFIG_DB,
        "telemetry": _get_live_telemetry(request),
        "database": storage_service.get_db_stats(),
        "backups": storage_service.list_backups(),
        "server_time": datetime.now(timezone.utc).isoformat(),
    }


# --- USER AUTHENTICATION (ROLE: "user") & DEVELOPER RBAC ENDPOINTS ---

class UserRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=4, max_length=180)
    password: str = Field(..., min_length=8, max_length=128)


class UserLoginRequest(BaseModel):
    email: str
    password: str


class DevUserStatusRequest(BaseModel):
    status: str = Field(..., pattern="^(active|suspended)$")


class AiConfigUpdateRequest(BaseModel):
    primary_model: Optional[str] = None
    fallback_model: Optional[str] = None
    language: Optional[str] = None
    tone: Optional[str] = None
    detail_level: Optional[str] = None
    temperature: Optional[float] = Field(default=None, ge=0.0, le=1.5)
    strict_grounding: Optional[bool] = None
    humanize_default: Optional[bool] = None


@app.post("/api/auth/register", status_code=201)
def register_normal_user(req: UserRegisterRequest, request: Request):
    email = req.email.strip().lower()
    if "@" not in email or "." not in email.split("@")[-1]:
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if email in USERS_DB:
        raise HTTPException(status_code=409, detail="An account with this email already exists. Please sign in instead.")

    now = datetime.now(timezone.utc).isoformat()
    meta = _extract_client_meta(request)
    # Role is strictly hardcoded server-side — clients can never self-assign "developer"
    user_record = {
        "id": f"usr_{uuid.uuid4().hex[:12]}",
        "name": req.name.strip(),
        "email": email,
        "role": "user",
        "status": "active",
        "password_hash": hash_password(req.password),
        "created_at": now,
        "last_login_at": now,
        "last_ip": meta["client_ip"],
    }
    USERS_DB[email] = user_record
    _save_dev_store()
    _append_security_log("USER_REGISTERED", email, request)
    safe = sanitize_user_record(user_record)
    return {"success": True, "token": issue_user_token(safe), "user": safe}


@app.post("/api/auth/login")
def login_normal_user(req: UserLoginRequest, request: Request):
    email = req.email.strip().lower()
    # Approved developer check (timing-safe, env-var backed only)
    if is_developer_auth_configured() and verify_developer_credentials(email, req.password):
        _append_security_log("LOGIN_SUCCESS", email, request)
        return {
            "success": True,
            "token": issue_developer_token(email),
            "redirect": "/developer/dashboard",
            "user": {
                "id": f"dev:{email}",
                "email": email,
                "name": email.split("@")[0],
                "role": "developer",
                "approved": True,
            },
        }

    user_record = USERS_DB.get(email)
    if not user_record or not verify_password(req.password, user_record.get("password_hash", "")):
        _append_security_log("USER_LOGIN_FAILED", email, request)
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if user_record.get("status") == "suspended":
        _append_security_log("USER_LOGIN_BLOCKED", email, request)
        raise HTTPException(status_code=403, detail="This account has been suspended by an administrator.")

    meta = _extract_client_meta(request)
    user_record["last_login_at"] = datetime.now(timezone.utc).isoformat()
    user_record["last_ip"] = meta["client_ip"]
    _save_dev_store()
    _append_security_log("USER_LOGIN_SUCCESS", email, request)
    safe = sanitize_user_record(user_record)
    return {"success": True, "token": issue_user_token(safe), "user": safe}


@app.get("/api/auth/me")
def get_current_normal_user(request: Request):
    token = _extract_bearer_token(request)
    verified = verify_user_token(token)
    if not verified:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    record = USERS_DB.get(verified["email"].lower())
    if record and record.get("status") == "suspended":
        raise HTTPException(status_code=403, detail="Account suspended.")
    return {"authenticated": True, "user": sanitize_user_record(record) if record else verified}


@app.post("/api/auth/logout")
def logout_normal_user():
    return {"success": True}


@app.get("/api/auth")
def auth_unified_get(request: Request):
    token = _extract_bearer_token(request)
    verified = verify_user_token(token)
    if not verified:
        return {"authenticated": False}
    record = USERS_DB.get(verified["email"].lower())
    if record and record.get("status") == "suspended":
        return {"authenticated": False}
    return {"authenticated": True, "user": sanitize_user_record(record) if record else verified}


@app.post("/api/auth")
def auth_unified_post(payload: Dict[str, Any], request: Request, response: Response):
    action = str(payload.get("action") or "login").lower()
    if action == "logout":
        return {"success": True}
    if action == "register":
        req = UserRegisterRequest(
            name=str(payload.get("name") or ""),
            email=str(payload.get("email") or ""),
            password=str(payload.get("password") or ""),
        )
        response.status_code = 201
        return register_normal_user(req, request)
    if action == "login":
        req = UserLoginRequest(
            email=str(payload.get("email") or ""),
            password=str(payload.get("password") or ""),
        )
        return login_normal_user(req, request)
    raise HTTPException(status_code=400, detail="Unsupported auth action.")


@app.get("/api/dev-auth")
def dev_auth_get(request: Request):
    if not is_developer_auth_configured():
        raise HTTPException(status_code=503, detail="Developer authentication is not configured on the server.")
    token = _extract_bearer_token(request)
    if not token:
        return {"authenticated": False}
    actor, err_kind = verify_developer_token(token)
    if not err_kind and actor:
        return {"authenticated": True, "user": actor}
    if err_kind == "forbidden":
        _append_security_log("DEV_ACCESS_DENIED", actor.get("email", "user") if actor else "user", request)
        raise HTTPException(
            status_code=403,
            detail="Access denied — only approved developer accounts may access the Developer Portal.",
        )
    return {"authenticated": False}


@app.post("/api/dev-auth")
def dev_auth_post(payload: Dict[str, Any], request: Request):
    if not is_developer_auth_configured():
        raise HTTPException(status_code=503, detail="Developer authentication is not configured on the server.")
    email = str(payload.get("email") or "").strip().lower()
    password = str(payload.get("password") or "")
    if not email or not password:
        raise HTTPException(status_code=400, detail="Developer email and password are required.")
    if not verify_developer_credentials(email, password):
        _append_security_log("LOGIN_FAILED", email, request)
        raise HTTPException(status_code=401, detail="Invalid developer credentials or unapproved account.")
    _append_security_log("LOGIN_SUCCESS", email, request)
    token = issue_developer_token(email)
    return {
        "success": True,
        "token": token,
        "user": {
            "id": f"dev:{email}",
            "email": email,
            "name": email.split("@")[0],
            "role": "developer",
            "approved": True,
        },
    }


@app.get("/api/dev/users")
def list_registered_users(request: Request):
    _check_monitor_auth(request)
    safe_users = [sanitize_user_record(u) for u in USERS_DB.values()]
    safe_users.sort(key=lambda u: u.get("last_login_at") or u.get("created_at") or "", reverse=True)
    return {"success": True, "users": safe_users, "approved_developers": get_approved_developer_emails()}


@app.patch("/api/dev/users/{user_id}")
def update_user_status(user_id: str, req: DevUserStatusRequest, request: Request):
    actor = _check_monitor_auth(request)
    target = next((u for u in USERS_DB.values() if u.get("id") == user_id), None)
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    target["status"] = req.status
    _save_dev_store()
    _append_security_log(
        "USER_SUSPENDED" if req.status == "suspended" else "USER_ACTIVATED",
        f"{actor.get('email', 'dev')} -> {target.get('email')}",
        request,
    )
    return {"success": True, "user": sanitize_user_record(target)}


@app.get("/api/dev/ai-config")
def get_ai_config(request: Request):
    _check_monitor_auth(request)
    return {"success": True, "ai_config": AI_CONFIG_DB}


@app.put("/api/dev/ai-config")
def update_ai_config(req: AiConfigUpdateRequest, request: Request):
    actor = _check_monitor_auth(request)
    updates = {k: v for k, v in req.model_dump().items() if v is not None}
    AI_CONFIG_DB.update(updates)
    AI_CONFIG_DB["updated_at"] = datetime.now(timezone.utc).isoformat()
    AI_CONFIG_DB["updated_by"] = actor.get("email", "developer")
    _save_dev_store()
    _append_security_log("AI_CONFIG_UPDATED", actor.get("email", "developer"), request)
    return {"success": True, "ai_config": AI_CONFIG_DB}


@app.get("/api/dev/backups")
def list_db_backups(request: Request):
    _check_monitor_auth(request)
    return {"success": True, "backups": storage_service.list_backups(), "database": storage_service.get_db_stats()}


@app.post("/api/dev/backup")
def trigger_db_backup(request: Request):
    actor = _check_monitor_auth(request)
    info = storage_service.create_backup(created_by=actor.get("email", "developer"))
    _append_security_log("DB_BACKUP_CREATED", actor.get("email", "developer"), request)
    return {"success": True, "backup": info, "backups": storage_service.list_backups()}


@app.patch("/api/dev/complaints/{case_id}")
def admin_update_complaint(case_id: str, req: ComplaintAdminUpdateRequest, request: Request):
    actor = _check_monitor_auth(request)
    try:
        updated = storage_service.update_complaint_admin(
            case_id=case_id,
            status=req.status,
            admin_notes=req.admin_notes or "",
            actor_email=actor.get("email", "developer"),
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))
    if not updated:
        raise HTTPException(status_code=404, detail="Complaint tracking ID not found.")
    _append_security_log("COMPLAINT_REVIEWED", f"{actor.get('email', 'dev')} -> {case_id} ({req.status})", request)
    return {"success": True, "complaint": updated}


@app.get("/api/dev-monitor")
def dev_monitor_unified_get(request: Request):
    actor = _check_monitor_auth(request)
    meta = _extract_client_meta(request)
    safe_users = [sanitize_user_record(u) for u in USERS_DB.values()]
    safe_users.sort(key=lambda u: u.get("last_login_at") or u.get("created_at") or "", reverse=True)
    db_complaints = storage_service.list_complaints(limit=100, include_pii=True)
    return {
        "success": True,
        "complaints": db_complaints if db_complaints else COMPLAINTS_DB,
        "login_logs": DEV_LOGIN_LOGS_DB,
        "visitor_logs": VISITOR_LOGS_DB,
        "users": safe_users,
        "approved_developers": get_approved_developer_emails(),
        "ai_config": AI_CONFIG_DB,
        "telemetry": _get_live_telemetry(request),
        "database": storage_service.get_db_stats(),
        "backups": storage_service.list_backups(),
        "server_time": datetime.now(timezone.utc).isoformat(),
        "current_session": {
            "ip": meta["client_ip"],
            "location": meta["approx_location"],
            "userAgent": meta["user_agent"],
            "email": actor.get("email"),
        },
    }


@app.patch("/api/dev-monitor")
@app.post("/api/dev-monitor")
def dev_monitor_unified_mutate(payload: Dict[str, Any], request: Request):
    actor = _check_monitor_auth(request)
    action = str(payload.get("action") or "")
    if action == "update_user_status":
        user_id = str(payload.get("user_id") or "")
        status = str(payload.get("status") or "")
        return update_user_status(user_id, DevUserStatusRequest(status=status), request)
    if action == "update_ai_config":
        cfg = payload.get("config") or {}
        return update_ai_config(AiConfigUpdateRequest(**cfg), request)
    if action == "update_complaint_status":
        case_id = str(payload.get("case_id") or "")
        req = ComplaintAdminUpdateRequest(
            status=str(payload.get("status") or ""),
            admin_notes=str(payload.get("admin_notes") or ""),
        )
        return admin_update_complaint(case_id, req, request)
    if action == "create_backup":
        return trigger_db_backup(request)
    raise HTTPException(status_code=400, detail="Unknown developer action.")


@app.post("/api/complaints/submit")
async def submit_complaint(req: ComplaintSubmitRequest, request: Request):
    import httpx
    client_meta = _extract_client_meta(request)
    case_id = f"ZNT-EMG-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid.uuid4().hex[:6].upper()}"
    submitted_at = datetime.now(timezone.utc).isoformat()
    clean_recipients = list(dict.fromkeys([e.strip() for e in (req.recipient_emails or []) if e and "@" in e]))
    if not clean_recipients:
        clean_recipients = ["dgpcontrol@tn.gov.in", "collrtry@nic.in"]

    clean_roles = req.recipient_roles or []
    target_heading = req.recipient_name.strip() if req.recipient_name and req.recipient_name.strip() else (", ".join(clean_roles) if clean_roles else "Higher Government Authority")

    coords_str = f"{req.latitude:.6f}, {req.longitude:.6f}" if (req.latitude is not None and req.longitude is not None) else "Not pinned"
    maps_link = f"https://www.google.com/maps?q={req.latitude},{req.longitude}" if (req.latitude is not None and req.longitude is not None) else "Not available"

    email_subject = f"[{req.severity.upper()} ESCALATION | {case_id}] {req.emergency_type} reported at {req.location_name}"
    email_body = (
        f"OFFICIAL CITIZEN EMERGENCY ESCALATION REPORT\n"
        f"==================================================\n"
        f"Case Reference ID  : {case_id}\n"
        f"Submitted At (UTC) : {submitted_at}\n"
        f"Emergency Category : {req.emergency_type}\n"
        f"Priority / Severity: {req.severity}\n\n"
        f"FORWARDED TO (TARGET AUTHORITY / RECIPIENT)\n"
        f"--------------------------------------------------\n"
        f"Recipient Authority: {target_heading}\n"
        f"Target Email(s)    : {', '.join(clean_recipients)}\n\n"
        f"COMPLAINANT / USER DETAILS (FROM)\n"
        f"--------------------------------------------------\n"
        f"Full Name          : {req.reporter_name or 'Not specified'}\n"
        f"Mobile / Phone     : {req.reporter_phone or 'Not provided'}\n"
        f"Email Address      : {req.reporter_email or 'Not provided'}\n"
        f"Address / Locality : {req.reporter_address or 'Not specified'}\n\n"
        f"INCIDENT LOCATION & GPS COORDINATES\n"
        f"--------------------------------------------------\n"
        f"Reported Location  : {req.location_name}\n"
        f"GPS Verified       : {'Yes (Device GPS)' if req.using_gps else 'Manual / Map Selection'}\n"
        f"Coordinates        : {coords_str}\n"
        f"Google Maps Link   : {maps_link}\n\n"
        f"TIME & IDENTIFICATION CLUES\n"
        f"--------------------------------------------------\n"
        f"Incident Time      : {req.incident_time}\n"
        f"Time Window Clues  : {req.time_clues or 'Not specified'}\n"
        f"Identification Clues (Vehicle / Suspect / Landmarks):\n"
        f"{req.identification_clues or 'Not specified'}\n\n"
        f"INCIDENT DESCRIPTION\n"
        f"--------------------------------------------------\n"
        f"{req.description}\n\n"
        f"Generated via TerraCiviq AI Location Intelligence & Emergency Escalation Portal\n"
    )

    resend_key = os.getenv("RESEND_API_KEY", "").strip()
    smtp_host = os.getenv("SMTP_HOST", "").strip()
    smtp_port = int(os.getenv("SMTP_PORT", "587") or 587)
    smtp_user = os.getenv("SMTP_USER", "").strip()
    smtp_pass = os.getenv("SMTP_PASS", "").strip()
    smtp_from = os.getenv("SMTP_FROM", smtp_user or "alerts@terraciviq.ai").strip()

    smtp_configured = bool((smtp_host and smtp_user and smtp_pass) or resend_key)
    smtp_dispatched = False
    forward_status = f"User & Incident Dossier Ready — Forward to {target_heading}"
    forward_note = f"Click 'Send via Gmail Web' or 'Open Mail App' to transmit all complainant details directly to {', '.join(clean_recipients)}."

    if resend_key:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                r = await client.post(
                    "https://api.resend.com/emails",
                    headers={"Authorization": f"Bearer {resend_key}", "Content-Type": "application/json"},
                    json={
                        "from": os.getenv("RESEND_FROM", "TerraCiviq AI Alerts <onboarding@resend.dev>"),
                        "to": clean_recipients,
                        "reply_to": req.reporter_email if (req.reporter_email and "@" in req.reporter_email) else None,
                        "subject": email_subject,
                        "text": email_body,
                    },
                )
                if r.status_code in (200, 201):
                    smtp_dispatched = True
                    forward_status = f"Forwarded via Email API to {', '.join(clean_recipients)}"
                    forward_note = f"User details and incident report were automatically forwarded to {', '.join(clean_recipients)}."
        except Exception as e:
            forward_note = f"Email API dispatch failed ({str(e)}). Use Gmail Web or Mail App button below."

    if not smtp_dispatched and smtp_host and smtp_user and smtp_pass:
        try:
            msg = EmailMessage()
            msg["Subject"] = email_subject
            msg["From"] = smtp_from
            msg["To"] = ", ".join(clean_recipients)
            if req.reporter_email and "@" in req.reporter_email:
                msg["Reply-To"] = req.reporter_email
            msg.set_content(email_body)

            with smtplib.SMTP(smtp_host, smtp_port, timeout=8) as server:
                server.starttls()
                server.login(smtp_user, smtp_pass)
                server.send_message(msg)
            smtp_dispatched = True
            forward_status = f"Forwarded via Server SMTP to {', '.join(clean_recipients)}"
            forward_note = f"Complainant details and emergency dossier transmitted via {smtp_host} to {', '.join(clean_recipients)}."
        except Exception as e:
            forward_status = "SMTP Relay Unavailable — Instant Email Dispatch Ready"
            forward_note = f"SMTP relay failed ({str(e)}). Use Send via Gmail Web or Open Mail App below."

    mailto_url = (
        f"mailto:{','.join(clean_recipients)}"
        f"?subject={quote(email_subject)}"
        f"&body={quote(email_body)}"
    )
    gmail_url = (
        f"https://mail.google.com/mail/?view=cm&fs=1"
        f"&to={quote(','.join(clean_recipients))}"
        f"&su={quote(email_subject)}"
        f"&body={quote(email_body)}"
    )

    record = {
        "case_id": case_id,
        "submitted_at": submitted_at,
        "emergency_type": req.emergency_type,
        "severity": req.severity,
        "location_name": req.location_name,
        "latitude": req.latitude,
        "longitude": req.longitude,
        "using_gps": req.using_gps,
        "incident_time": req.incident_time,
        "time_clues": req.time_clues,
        "identification_clues": req.identification_clues,
        "description": req.description,
        "reporter_name": req.reporter_name or "Not specified",
        "reporter_phone": req.reporter_phone or "",
        "reporter_email": req.reporter_email or "",
        "reporter_address": req.reporter_address or "",
        "recipient_name": target_heading,
        "recipient_emails": clean_recipients,
        "recipient_roles": clean_roles,
        "smtp_configured": smtp_configured,
        "smtp_dispatched": smtp_dispatched,
        "forward_status": forward_status,
        "forward_note": forward_note,
        "email_subject": email_subject,
        "email_body": email_body,
        "mailto_url": mailto_url,
        "gmail_url": gmail_url,
        "client_ip": client_meta["client_ip"],
        "approx_location": client_meta["approx_location"],
        "user_agent": client_meta["user_agent"],
    }
    record = storage_service.save_complaint(record)
    COMPLAINTS_DB.insert(0, record)
    if len(COMPLAINTS_DB) > 100:
        COMPLAINTS_DB.pop()
    _save_dev_store()

    return {
        "success": True,
        "complaint": record,
        "disclaimer": "TerraCiviq AI is an independent civic intelligence platform and is not directly integrated with government dispatch systems. For life-threatening emergencies, dial 112 (Police), 101 (Fire), or 108 (Ambulance).",
    }


@app.get("/api/complaints/track/{case_id}")
def track_complaint_status(case_id: str):
    """Public non-PII status tracker for a complaint tracking ID."""
    found = storage_service.get_complaint_public(case_id)
    if not found:
        raise HTTPException(status_code=404, detail="No complaint found with that tracking ID.")
    return {
        "success": True,
        "complaint": found,
        "disclaimer": "Independent civic record — not directly connected to official government dispatch.",
    }


@app.post("/api/complaints/{case_id}/verify")
def verify_complaint_community(case_id: str, req: ComplaintVerifyRequest, request: Request):
    """Allow citizens to corroborate a reported civic incident once per IP/session."""
    meta = _extract_client_meta(request)
    import hashlib as _hl
    verifier_key = _hl.sha256(f"{meta['client_ip']}:{meta['user_agent'][:80]}".encode("utf-8")).hexdigest()[:24]
    res = storage_service.verify_complaint(case_id, verifier_key, note=req.note or "")
    if not res.get("found"):
        raise HTTPException(status_code=404, detail="Complaint tracking ID not found.")
    if res.get("already_verified"):
        return {
            "success": True,
            "already_verified": True,
            "message": "Your corroboration for this complaint is already recorded.",
            "complaint": res["complaint"],
        }
    return {
        "success": True,
        "already_verified": False,
        "message": "Thank you — community verification recorded.",
        "complaint": res["complaint"],
    }


# --- TERRACIVIQ AI 2.0: INTELLIGENCE, PROBLEM DETECTION, COMPARE, ASSISTANT, PDF/DOCX & MONITORING ---

@app.post("/api/intelligence/profile")
async def intelligence_profile(req: IntelligenceProfileRequest):
    if not req.location.strip():
        raise HTTPException(status_code=400, detail="Location is required")
    return await intelligence_service.build_full_profile(
        location=req.location.strip(),
        state=(req.state or "").strip(),
        country=(req.country or "India").strip(),
        timeframe=req.timeframe or "7d"
    )


@app.get("/api/intelligence/pois")
async def intelligence_pois(lat: float, lon: float, radius_m: int = 5000):
    return await intelligence_service.fetch_overpass_pois(lat=lat, lon=lon, radius_m=radius_m)


@app.post("/api/intelligence/compare")
async def intelligence_compare(req: IntelligenceCompareRequest):
    res = await intelligence_service.compare_locations(
        locations=req.locations,
        state=(req.state or "").strip(),
        country=(req.country or "India").strip()
    )
    if not res.get("success"):
        raise HTTPException(status_code=400, detail=res.get("error", "Comparison failed"))
    return res


@app.post("/api/intelligence/assistant")
async def intelligence_assistant(req: IntelligenceAssistantRequest):
    return await intelligence_service.answer_assistant_question(
        location=req.location.strip(),
        question=req.question.strip(),
        state=(req.state or "").strip(),
        country=(req.country or "India").strip(),
        language=req.language or "English",
        conversation_history=req.conversation_history or [],
        context_data=req.context_data
    )


@app.get("/api/monitoring")
def list_monitored_locations():
    items = storage_service.list_watchlist()
    return {"watchlist": items if items else MONITORED_LOCATIONS_DB}


@app.post("/api/monitoring")
def add_monitored_location(req: MonitorLocationRequest):
    loc_clean = req.location.strip()
    if not loc_clean:
        raise HTTPException(status_code=400, detail="Location name is required")
    item = storage_service.upsert_watchlist(
        location=loc_clean,
        state=req.state or "",
        country=req.country or "India",
        alerts_for=req.alerts_for or ["Crime & Safety", "Traffic & Roads", "Civic & Weather"],
    )
    return {"success": True, "item": item, "watchlist": storage_service.list_watchlist()}


@app.delete("/api/monitoring/{item_id}")
def remove_monitored_location(item_id: str):
    storage_service.delete_watchlist(item_id)
    global MONITORED_LOCATIONS_DB
    MONITORED_LOCATIONS_DB = [m for m in MONITORED_LOCATIONS_DB if m["id"] != item_id]
    return {"success": True, "deleted_id": item_id, "watchlist": storage_service.list_watchlist()}


@app.post("/api/monitoring/scan")
async def scan_monitored_locations():
    import asyncio
    async def scan_one(entry: Dict[str, Any]):
        evs = await retrieval_service.fetch_recent_events(
            location=entry["location"],
            timeframe="7d",
            state=entry.get("state", ""),
            country=entry.get("country", "India")
        )
        entry["last_checked"] = datetime.now(timezone.utc).isoformat()
        return {
            "id": entry["id"],
            "location": entry["location"],
            "state": entry.get("state", ""),
            "last_checked": entry["last_checked"],
            "alerts_count": len(evs),
            "alerts": evs[:4],
        }

    scans = await asyncio.gather(*[scan_one(m) for m in MONITORED_LOCATIONS_DB[:6]])
    return {"success": True, "scans": scans}


@app.post("/api/export/pdf")
async def export_pdf(req: DocumentExportRequest):
    try:
        pdf_bytes = output_service.generate_pdf(
            title=req.title,
            location=req.location,
            content=req.content,
            audience=req.audience,
            objective=req.objective,
            sources=req.sources,
            unavailable_categories=req.unavailable_categories
        )
        filename = f"TerraCiviq_{req.location.replace(' ', '_')}_Report.pdf"
        return StreamingResponse(
            io.BytesIO(pdf_bytes),
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"PDF export failed: {str(e)}")


@app.post("/api/export/docx")
async def export_docx(req: DocumentExportRequest):
    try:
        docx_bytes = output_service.generate_docx(
            title=req.title,
            location=req.location,
            content=req.content,
            audience=req.audience,
            objective=req.objective,
            sources=req.sources,
            unavailable_categories=req.unavailable_categories
        )
        filename = f"TerraCiviq_{req.location.replace(' ', '_')}_Report.docx"
        return StreamingResponse(
            io.BytesIO(docx_bytes),
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"DOCX export failed: {str(e)}")

class ZenAIChatMessage(BaseModel):
    role: str
    content: str


class ZenAIChatRequest(BaseModel):
    messages: List[ZenAIChatMessage]
    mode: Optional[str] = "fast"
    language: Optional[str] = "English"
    web_search: Optional[bool] = False
    user_location: Optional[Dict[str, Any]] = None


@app.post("/api/zen-ai/chat")
async def zen_ai_chat(req: ZenAIChatRequest):
    import httpx
    clean_msgs = [
        {"role": m.role if m.role in ("user", "assistant") else "user", "content": (m.content or "").strip()}
        for m in (req.messages or [])
        if (m.content or "").strip()
    ][-16:]
    if not clean_msgs:
        raise HTTPException(status_code=400, detail="Please send at least one message.")

    last_user = next((m["content"] for m in reversed(clean_msgs) if m["role"] == "user"), "")
    if not last_user:
        raise HTTPException(status_code=400, detail="User message cannot be empty.")

    lang = req.language or "English"
    mode = req.mode if req.mode in ("fast", "research", "location") else "fast"
    loc = req.user_location or {}
    loc_str = ""
    if loc.get("name"):
        loc_str = f"\nUser's current approximate location: {loc.get('name')}, {loc.get('state', '')}, {loc.get('country', '')}."

    import re as _re
    q_norm = _re.sub(r"[!.,?]+", " ", last_user.lower()).strip()
    is_greeting = bool(_re.match(r"^(hi+|hello+|hey+|helo+|hlo|yo|hola|sup|hai+|gm|gn|good\s*(morning|afternoon|evening|night)|vanakkam|namaste|how are you|who are you|help)$", q_norm))

    sources: List[Dict[str, str]] = []
    grounding_blocks: List[str] = []
    if not is_greeting and len(q_norm) >= 3 and (req.web_search or (not settings.GEMINI_API_KEY and not settings.OPENAI_API_KEY)):
        try:
            async with httpx.AsyncClient(timeout=6.0, headers={"User-Agent": "ZenAI/1.0 (TerraCiviq AI)"}) as client:
                sr = await client.get(
                    "https://en.wikipedia.org/w/api.php",
                    params={"action": "query", "list": "search", "srsearch": last_user[:80], "srlimit": 2, "format": "json"},
                )
                if sr.status_code == 200:
                    for hit in (sr.json().get("query", {}).get("search") or [])[:2]:
                        title = hit.get("title", "")
                        if not title:
                            continue
                        sum_r = await client.get(f"https://en.wikipedia.org/api/rest_v1/page/summary/{quote(title.replace(' ', '_'))}")
                        if sum_r.status_code == 200:
                            sdata = sum_r.json()
                            extract = (sdata.get("extract") or "").strip()
                            page_url = (sdata.get("content_urls", {}).get("desktop", {}).get("page") or "")
                            if extract:
                                sources.append({"title": f"Wikipedia — {sdata.get('title') or title}", "url": page_url, "snippet": extract[:200]})
                                grounding_blocks.append(f"[Wikipedia: {sdata.get('title') or title}] ({page_url})\n{extract}")
        except Exception:
            pass

    mode_rule = (
        "Mode: Research. Synthesize thoroughly and cite source URLs when provided."
        if mode == "research"
        else "Mode: Location Expert. Focus on geography, infrastructure, history, and local context."
        if mode == "location"
        else "Mode: Fast. Be concise, accurate, and clearly structured with Markdown."
    )
    grounding_text = "\n\n".join(grounding_blocks)[:4500]
    system_prompt = (
        "You are Zen AI, the flagship conversational AI assistant built into the TerraCiviq AI platform. "
        "Help users with coding, writing, learning, analysis, research, math, and location intelligence. "
        "Use clean Markdown formatting and fenced code blocks with language tags for code. "
        f"Reply in {lang}. {mode_rule}{loc_str}"
        + (f"\n\n--- LIVE VERIFIED CONTEXT ---\n{grounding_text}\n--- END CONTEXT ---" if grounding_text else "")
    )

    if settings.GEMINI_API_KEY:
        contents = [
            {"role": "model" if m["role"] == "assistant" else "user", "parts": [{"text": m["content"]}]}
            for m in clean_msgs
        ]
        for model_name in ("gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"):
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={settings.GEMINI_API_KEY}"
                async with httpx.AsyncClient(timeout=30.0) as client:
                    r = await client.post(
                        url,
                        json={
                            "systemInstruction": {"parts": [{"text": system_prompt}]},
                            "contents": contents,
                            "generationConfig": {"temperature": 0.7, "topP": 0.92, "maxOutputTokens": 2048},
                        },
                    )
                if r.status_code == 200:
                    text = "".join(
                        p.get("text", "")
                        for p in r.json().get("candidates", [{}])[0].get("content", {}).get("parts", [])
                    ).strip()
                    if text:
                        return {"success": True, "reply": text, "model": f"Zen AI · {model_name}", "provider": "gemini", "sources": sources}
            except Exception:
                continue

    if settings.OPENAI_API_KEY:
        try:
            async with httpx.AsyncClient(timeout=40.0) as client:
                r = await client.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}", "Content-Type": "application/json"},
                    json={
                        "model": "gpt-4o-mini",
                        "messages": [{"role": "system", "content": system_prompt}] + clean_msgs,
                        "temperature": 0.7,
                        "max_tokens": 2048,
                    },
                )
            if r.status_code == 200:
                text = (r.json().get("choices", [{}])[0].get("message", {}).get("content") or "").strip()
                if text:
                    return {"success": True, "reply": text, "model": "Zen AI · GPT-4o-mini", "provider": "openai", "sources": sources}
        except Exception:
            pass

    if is_greeting:
        return {
            "success": True,
            "reply": (
                "Hello! I'm **Zen AI**. How can I help you today?\n\n"
                "Ask me to look up any **topic**, explore **cities and districts**, check **recent regional news**, or calculate quick math."
            ),
            "model": "Zen AI · Open-Data Mode",
            "provider": "open-data",
            "sources": [],
        }

    if sources:
        bullets = "\n\n".join(
            f"- **{s['title']}**" + (f" — [Open Source]({s['url']})" if s.get("url") else "") + f"\n  {s.get('snippet', '')}"
            for s in sources
        )
        return {
            "success": True,
            "reply": (
                f"Here is what I retrieved from verified open sources for **\"{last_user[:90]}\"**:\n\n{bullets}\n\n"
                "> *Running in **Zen AI Open-Data Mode**. Configure `GEMINI_API_KEY` or `OPENAI_API_KEY` on the server to unlock full ChatGPT/Gemini-class chat and coding.*"
            ),
            "model": "Zen AI · Open-Data Mode",
            "provider": "open-data",
            "sources": sources,
        }

    return {
        "success": True,
        "reply": (
            f"I couldn't find verified open-data extracts for **\"{last_user[:90]}\"**.\n\n"
            "Configure `GEMINI_API_KEY` or `OPENAI_API_KEY` in the backend environment to enable full generative chat, coding, and multilingual answers."
        ),
        "model": "Zen AI · Open-Data Mode",
        "provider": "open-data",
        "sources": [],
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)
