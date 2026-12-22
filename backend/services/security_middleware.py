import threading
import time
from collections import defaultdict, deque
from typing import Any, Deque, Dict, List, Tuple
from fastapi import Request
from fastapi.responses import JSONResponse
from starlette.middleware.base import BaseHTTPMiddleware


# Rate limit buckets: (path_prefix, max_requests, window_seconds)
RATE_LIMIT_RULES: List[Tuple[str, int, int]] = [
    ("/api/dev-auth", 20, 60),
    ("/api/auth/login", 25, 60),
    ("/api/auth/register", 15, 60),
    ("/api/auth", 60, 60),
    ("/api/complaints/submit", 15, 60),
    ("/api/complaints/", 40, 60),
    ("/api/dev/log-visit", 300, 60),
    ("/api/dev/log-login", 120, 60),
    ("/api/dev/activity", 120, 60),
    ("/api/zen-ai", 45, 60),
    ("/api/", 240, 60),
]


class SecurityAndTelemetryMiddleware(BaseHTTPMiddleware):
    """
    Production middleware adding:
      - Standard HTTP security headers (nosniff, DENY frame, strict referrer, Permissions-Policy)
      - In-memory sliding-window rate limiting (HTTP 429 + Retry-After)
      - Lightweight API request/error/latency telemetry for Developer Portal System Monitoring
    """

    def __init__(self, app):
        super().__init__(app)
        self._lock = threading.Lock()
        self._hits: Dict[str, Deque[float]] = defaultdict(deque)
        self.metrics: Dict[str, Any] = {
            "total_requests": 0,
            "error_5xx": 0,
            "error_4xx": 0,
            "rate_limited": 0,
            "avg_latency_ms": 0.0,
            "recent_errors": deque(maxlen=40),
        }
        self._latencies: Deque[float] = deque(maxlen=200)

    def _client_ip(self, request: Request) -> str:
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[0].strip()
        return request.headers.get("x-real-ip") or (request.client.host if request.client else "unknown")

    def _match_rule(self, path: str) -> Tuple[str, int, int]:
        for prefix, max_req, window in RATE_LIMIT_RULES:
            if path.startswith(prefix):
                return prefix, max_req, window
        return "", 0, 0

    def snapshot_metrics(self) -> Dict[str, Any]:
        with self._lock:
            avg_ms = round(sum(self._latencies) / len(self._latencies), 1) if self._latencies else 0.0
            return {
                "total_requests": self.metrics["total_requests"],
                "error_4xx": self.metrics["error_4xx"],
                "error_5xx": self.metrics["error_5xx"],
                "rate_limited": self.metrics["rate_limited"],
                "avg_latency_ms": avg_ms,
                "recent_errors": list(self.metrics["recent_errors"]),
            }

    async def dispatch(self, request: Request, call_next):
        path = request.url.path
        prefix, max_req, window = self._match_rule(path)

        # Apply sliding-window rate limit for API paths (skip health check)
        if prefix and not path.startswith("/api/health") and request.method != "OPTIONS":
            ip = self._client_ip(request)
            bucket_key = f"{ip}:{prefix}"
            now = time.monotonic()
            with self._lock:
                dq = self._hits[bucket_key]
                while dq and now - dq[0] > window:
                    dq.popleft()
                if len(dq) >= max_req:
                    self.metrics["rate_limited"] += 1
                    retry_after = max(1, int(window - (now - dq[0])))
                    return JSONResponse(
                        status_code=429,
                        content={
                            "success": False,
                            "detail": "Rate limit exceeded. Please wait briefly before retrying.",
                            "retry_after_seconds": retry_after,
                        },
                        headers={"Retry-After": str(retry_after)},
                    )
                dq.append(now)

        start = time.perf_counter()
        try:
            response = await call_next(request)
        except Exception as exc:
            elapsed_ms = (time.perf_counter() - start) * 1000
            with self._lock:
                self.metrics["total_requests"] += 1
                self.metrics["error_5xx"] += 1
                self._latencies.append(elapsed_ms)
                self.metrics["recent_errors"].appendleft({
                    "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                    "method": request.method,
                    "path": path,
                    "status": 500,
                    "error": type(exc).__name__,
                })
            raise

        elapsed_ms = (time.perf_counter() - start) * 1000
        if path.startswith("/api/"):
            with self._lock:
                self.metrics["total_requests"] += 1
                self._latencies.append(elapsed_ms)
                if response.status_code >= 500:
                    self.metrics["error_5xx"] += 1
                    self.metrics["recent_errors"].appendleft({
                        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        "method": request.method,
                        "path": path,
                        "status": response.status_code,
                        "error": "HTTP 5xx",
                    })
                elif response.status_code >= 400 and response.status_code != 401:
                    self.metrics["error_4xx"] += 1

        # Security headers
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        response.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=(self)")
        return response
