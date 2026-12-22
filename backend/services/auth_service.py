import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple


USER_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60  # 7 days
DEV_TOKEN_TTL_SECONDS = 12 * 60 * 60       # 12 hours

_EPHEMERAL_FALLBACK_SECRET = secrets.token_hex(32)


def _b64url_encode(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(data: str) -> bytes:
    padding = "=" * (-len(data) % 4)
    return base64.urlsafe_b64decode(data + padding)


def _safe_equal(a: str, b: str) -> bool:
    ha = hashlib.sha256(str(a or "").encode("utf-8")).digest()
    hb = hashlib.sha256(str(b or "").encode("utf-8")).digest()
    return hmac.compare_digest(ha, hb)


def hash_password(password: str, salt: Optional[str] = None) -> str:
    """Hash a password using scrypt with a random per-user salt."""
    salt_hex = salt or secrets.token_hex(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=bytes.fromhex(salt_hex),
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return f"scrypt${salt_hex}${derived.hex()}"


def verify_password(password: str, stored_hash: str) -> bool:
    """Timing-safe verification of a password against a stored scrypt hash."""
    try:
        scheme, salt_hex, expected_hex = stored_hash.split("$", 2)
        if scheme != "scrypt":
            return False
        derived = hashlib.scrypt(
            password.encode("utf-8"),
            salt=bytes.fromhex(salt_hex),
            n=2**14,
            r=8,
            p=1,
            dklen=32,
        )
        return hmac.compare_digest(derived.hex(), expected_hex)
    except Exception:
        return False


def get_approved_developer_emails() -> List[str]:
    """Return normalized list of approved developer emails from env."""
    combined: List[str] = []
    single = (os.environ.get("DEV_EMAIL") or "").strip().lower()
    if single:
        combined.append(single)
    multi = (os.environ.get("DEV_EMAILS") or "").strip()
    if multi:
        for part in multi.split(","):
            em = part.strip().lower()
            if em and em not in combined:
                combined.append(em)
    return combined


def is_developer_auth_configured() -> bool:
    return bool(get_approved_developer_emails() and (os.environ.get("DEV_PASSWORD") or ""))


def get_user_signing_secret() -> str:
    explicit = (os.environ.get("USER_SESSION_SECRET") or "").strip()
    if explicit:
        return explicit
    # Derive distinct secret from DEV_SESSION_SECRET if set, otherwise process-local secret
    base = (os.environ.get("DEV_SESSION_SECRET") or os.environ.get("DEV_MONITOR_SECRET") or "").strip()
    if base:
        return hashlib.sha256(f"{base}:zenithian-user-jwt-v1".encode("utf-8")).hexdigest()
    return hashlib.sha256(f"{_EPHEMERAL_FALLBACK_SECRET}:zenithian-user-jwt-v1".encode("utf-8")).hexdigest()


def get_developer_signing_secret() -> str:
    explicit = (os.environ.get("DEV_SESSION_SECRET") or "").strip()
    if explicit:
        return explicit
    emails = ",".join(get_approved_developer_emails())
    pw = os.environ.get("DEV_PASSWORD") or ""
    if emails and pw:
        return hashlib.sha256(f"{emails}:{pw}:terraciviq-dev-session-v1".encode("utf-8")).hexdigest()
    return hashlib.sha256(f"{_EPHEMERAL_FALLBACK_SECRET}:terraciviq-dev-session-v1".encode("utf-8")).hexdigest()


def _sign_token(payload: Dict[str, Any], secret: str) -> str:
    encoded = _b64url_encode(json.dumps(payload, separators=(",", ":")).encode("utf-8"))
    sig = hmac.new(secret.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    return f"{encoded}.{_b64url_encode(sig)}"


def _decode_token(token: str, secret: str) -> Optional[Dict[str, Any]]:
    if not token or not isinstance(token, str) or "." not in token:
        return None
    parts = token.split(".")
    if len(parts) != 2:
        return None
    encoded, sig = parts
    expected_sig = _b64url_encode(
        hmac.new(secret.encode("utf-8"), encoded.encode("ascii"), hashlib.sha256).digest()
    )
    if not _safe_equal(sig, expected_sig):
        return None
    try:
        payload = json.loads(_b64url_decode(encoded).decode("utf-8"))
        if not isinstance(payload, dict):
            return None
        exp = payload.get("exp")
        if not exp or time.time() * 1000 > float(exp):
            return None
        return payload
    except Exception:
        return None


def issue_user_token(user: Dict[str, Any]) -> str:
    now_ms = int(time.time() * 1000)
    payload = {
        "sub": user["id"],
        "email": user["email"],
        "name": user.get("name") or user["email"].split("@")[0],
        "role": "user",
        "iat": now_ms,
        "exp": now_ms + USER_TOKEN_TTL_SECONDS * 1000,
    }
    return _sign_token(payload, get_user_signing_secret())


def issue_developer_token(email: str) -> str:
    now_ms = int(time.time() * 1000)
    payload = {
        "sub": f"dev:{email.lower()}",
        "email": email,
        "name": email.split("@")[0],
        "role": "developer",
        "approved": True,
        "iat": now_ms,
        "exp": now_ms + DEV_TOKEN_TTL_SECONDS * 1000,
    }
    return _sign_token(payload, get_developer_signing_secret())


def verify_user_token(token: str) -> Optional[Dict[str, Any]]:
    payload = _decode_token(token, get_user_signing_secret())
    if not payload or payload.get("role") != "user" or not payload.get("email"):
        return None
    return {
        "id": payload.get("sub"),
        "email": payload["email"],
        "name": payload.get("name") or payload["email"].split("@")[0],
        "role": "user",
    }


def verify_developer_token(token: str) -> Tuple[Optional[Dict[str, Any]], str]:
    """
    Validate a developer bearer token.
    Returns (user_dict, error_kind) where error_kind is:
      ""          -> valid approved developer
      "forbidden" -> valid normal user token attempted developer access (HTTP 403)
      "unauthorized" -> missing, invalid, expired, or unapproved token (HTTP 401)
    """
    if not token:
        return None, "unauthorized"

    if is_developer_auth_configured():
        dev_payload = _decode_token(token, get_developer_signing_secret())
        if dev_payload:
            email = str(dev_payload.get("email") or "").strip().lower()
            approved_list = get_approved_developer_emails()
            if (
                dev_payload.get("role") == "developer"
                and dev_payload.get("approved") is True
                and any(_safe_equal(email, allowed) for allowed in approved_list)
            ):
                return (
                    {
                        "id": dev_payload.get("sub") or f"dev:{email}",
                        "email": dev_payload["email"],
                        "name": dev_payload.get("name") or email.split("@")[0],
                        "role": "developer",
                        "approved": True,
                    },
                    "",
                )
            return None, "forbidden"

    # Check if caller presented a valid normal user token -> explicitly return 403 Forbidden
    user_payload = _decode_token(token, get_user_signing_secret())
    if user_payload and user_payload.get("role") == "user":
        return (
            {
                "id": user_payload.get("sub"),
                "email": user_payload.get("email"),
                "role": "user",
            },
            "forbidden",
        )

    return None, "unauthorized"


def verify_developer_credentials(email: str, password: str) -> bool:
    if not is_developer_auth_configured():
        return False
    norm_email = str(email or "").strip().lower()
    approved_list = get_approved_developer_emails()
    expected_password = os.environ.get("DEV_PASSWORD") or ""
    # Always compare against every approved email without short-circuiting early
    email_ok = False
    for allowed in approved_list:
        if _safe_equal(norm_email, allowed):
            email_ok = True
    password_ok = _safe_equal(password, expected_password)
    return email_ok and password_ok


def sanitize_user_record(user: Dict[str, Any]) -> Dict[str, Any]:
    """Strip password hashes and internal secrets before returning to clients or developer UI."""
    return {
        "id": user.get("id"),
        "name": user.get("name") or "",
        "email": user.get("email") or "",
        "role": "user",
        "status": user.get("status") or "active",
        "created_at": user.get("created_at") or datetime.now(timezone.utc).isoformat(),
        "last_login_at": user.get("last_login_at"),
        "last_ip": user.get("last_ip") or "unknown",
    }
