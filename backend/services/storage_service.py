import json
import math
import os
import shutil
import sqlite3
import threading
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional


DB_PATH = os.environ.get(
    "ZENITHIAN_DB_PATH",
    os.path.join(os.path.dirname(os.path.dirname(__file__)), "storage", "zenithian.db"),
)
BACKUP_DIR = os.environ.get(
    "ZENITHIAN_BACKUP_DIR",
    os.path.join(os.path.dirname(DB_PATH), "backups"),
)

VALID_COMPLAINT_STATUSES = (
    "Submitted",
    "Under Review",
    "Community Verified",
    "Escalated",
    "Resolved",
    "Rejected",
)


def _haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


class StorageService:
    """
    Persistent SQLite database (WAL mode) with backup snapshots for TerraCiviq.
    Stores complaints (with tracking IDs, status workflow, duplicate detection,
    community verifications, and audit history), generated history, watchlist,
    registered users, AI configuration, visitor logs, and security audit logs.
    """

    def __init__(self, db_path: str = DB_PATH):
        self.db_path = db_path
        self._lock = threading.RLock()
        os.makedirs(os.path.dirname(self.db_path), exist_ok=True)
        os.makedirs(BACKUP_DIR, exist_ok=True)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=10.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT UNIQUE NOT NULL,
                    role TEXT NOT NULL DEFAULT 'user',
                    status TEXT NOT NULL DEFAULT 'active',
                    password_hash TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    last_login_at TEXT,
                    last_ip TEXT
                );

                CREATE TABLE IF NOT EXISTS kv_config (
                    key TEXT PRIMARY KEY,
                    value_json TEXT NOT NULL,
                    updated_at TEXT NOT NULL,
                    updated_by TEXT
                );

                CREATE TABLE IF NOT EXISTS complaints (
                    case_id TEXT PRIMARY KEY,
                    emergency_type TEXT NOT NULL,
                    severity TEXT NOT NULL,
                    status TEXT NOT NULL DEFAULT 'Submitted',
                    duplicate_of TEXT,
                    verification_count INTEGER NOT NULL DEFAULT 0,
                    location_name TEXT NOT NULL,
                    latitude REAL,
                    longitude REAL,
                    using_gps INTEGER NOT NULL DEFAULT 0,
                    incident_time TEXT,
                    time_clues TEXT,
                    identification_clues TEXT,
                    description TEXT NOT NULL,
                    reporter_name TEXT,
                    reporter_phone TEXT,
                    reporter_email TEXT,
                    reporter_address TEXT,
                    recipient_name TEXT,
                    recipient_emails_json TEXT,
                    recipient_roles_json TEXT,
                    smtp_configured INTEGER NOT NULL DEFAULT 0,
                    smtp_dispatched INTEGER NOT NULL DEFAULT 0,
                    forward_status TEXT,
                    forward_note TEXT,
                    email_subject TEXT,
                    email_body TEXT,
                    mailto_url TEXT,
                    gmail_url TEXT,
                    client_ip TEXT,
                    approx_location TEXT,
                    user_agent TEXT,
                    admin_notes TEXT DEFAULT '',
                    audit_history_json TEXT NOT NULL DEFAULT '[]',
                    submitted_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS complaint_verifications (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    case_id TEXT NOT NULL,
                    verifier_key TEXT NOT NULL,
                    note TEXT,
                    verified_at TEXT NOT NULL,
                    UNIQUE(case_id, verifier_key),
                    FOREIGN KEY(case_id) REFERENCES complaints(case_id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS security_logs (
                    id TEXT PRIMARY KEY,
                    timestamp TEXT NOT NULL,
                    event TEXT NOT NULL,
                    email TEXT,
                    ip TEXT,
                    location TEXT,
                    user_agent TEXT
                );

                CREATE TABLE IF NOT EXISTS visitor_logs (
                    id TEXT PRIMARY KEY,
                    timestamp TEXT NOT NULL,
                    path TEXT NOT NULL,
                    referrer TEXT,
                    ip TEXT,
                    location TEXT,
                    user_agent TEXT
                );

                CREATE TABLE IF NOT EXISTS output_history (
                    id TEXT PRIMARY KEY,
                    title TEXT,
                    location_name TEXT,
                    output_format TEXT,
                    payload_json TEXT NOT NULL,
                    verification_status TEXT DEFAULT 'Needs Review',
                    verification_notes TEXT DEFAULT '',
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS watchlist (
                    id TEXT PRIMARY KEY,
                    location TEXT NOT NULL UNIQUE,
                    state TEXT DEFAULT '',
                    country TEXT DEFAULT 'India',
                    alerts_for_json TEXT NOT NULL,
                    last_checked TEXT NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_complaints_submitted ON complaints(submitted_at DESC);
                CREATE INDEX IF NOT EXISTS idx_security_ts ON security_logs(timestamp DESC);
                CREATE INDEX IF NOT EXISTS idx_visitor_ts ON visitor_logs(timestamp DESC);
                CREATE INDEX IF NOT EXISTS idx_history_ts ON output_history(created_at DESC);
                """
            )
            conn.commit()

    # ---------- BACKUP ----------

    def create_backup(self, created_by: str = "developer") -> Dict[str, Any]:
        os.makedirs(BACKUP_DIR, exist_ok=True)
        ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
        backup_name = f"zenithian_backup_{ts}.db"
        dest = os.path.join(BACKUP_DIR, backup_name)
        with self._lock:
            src_conn = self._connect()
            try:
                dst_conn = sqlite3.connect(dest)
                try:
                    src_conn.backup(dst_conn)
                finally:
                    dst_conn.close()
            finally:
                src_conn.close()
        size_bytes = os.path.getsize(dest)
        return {
            "filename": backup_name,
            "path": dest,
            "size_bytes": size_bytes,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "created_by": created_by,
        }

    def list_backups(self) -> List[Dict[str, Any]]:
        if not os.path.isdir(BACKUP_DIR):
            return []
        files = []
        for fn in sorted(os.listdir(BACKUP_DIR), reverse=True):
            if fn.endswith(".db"):
                full = os.path.join(BACKUP_DIR, fn)
                stat = os.stat(full)
                files.append({
                    "filename": fn,
                    "size_bytes": stat.st_size,
                    "created_at": datetime.fromtimestamp(stat.st_mtime, tz=timezone.utc).isoformat(),
                })
        return files[:20]

    def get_db_stats(self) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            counts = {}
            for tbl in ("users", "complaints", "security_logs", "visitor_logs", "output_history", "watchlist"):
                counts[tbl] = conn.execute(f"SELECT COUNT(*) FROM {tbl}").fetchone()[0]
        size_bytes = os.path.getsize(self.db_path) if os.path.exists(self.db_path) else 0
        return {
            "engine": "SQLite (WAL)",
            "size_bytes": size_bytes,
            "counts": counts,
            "backup_count": len(self.list_backups()),
        }

    # ---------- COMPLAINTS (CIVIC INTELLIGENCE) ----------

    def find_duplicate_complaint(
        self,
        emergency_type: str,
        location_name: str,
        latitude: Optional[float],
        longitude: Optional[float],
    ) -> Optional[str]:
        """Detect likely duplicate reports of the same incident type near the same location."""
        loc_norm = (location_name or "").strip().lower()
        loc_tokens = {t for t in loc_norm.replace(",", " ").split() if len(t) >= 4}
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                """
                SELECT case_id, emergency_type, location_name, latitude, longitude, submitted_at
                FROM complaints
                WHERE lower(emergency_type) = lower(?) AND status NOT IN ('Rejected')
                ORDER BY submitted_at DESC
                LIMIT 40
                """,
                (emergency_type,),
            ).fetchall()

        now = datetime.now(timezone.utc)
        for row in rows:
            try:
                sub = datetime.fromisoformat(str(row["submitted_at"]).replace("Z", "+00:00"))
                if (now - sub).total_seconds() > 72 * 3600:
                    continue
            except Exception:
                continue

            if (
                latitude is not None
                and longitude is not None
                and row["latitude"] is not None
                and row["longitude"] is not None
            ):
                if _haversine_km(latitude, longitude, float(row["latitude"]), float(row["longitude"])) <= 1.5:
                    return row["case_id"]

            other_loc = (row["location_name"] or "").strip().lower()
            if loc_norm and other_loc and (loc_norm == other_loc or loc_norm in other_loc or other_loc in loc_norm):
                return row["case_id"]
            other_tokens = {t for t in other_loc.replace(",", " ").split() if len(t) >= 4}
            if loc_tokens and other_tokens:
                overlap = len(loc_tokens & other_tokens) / max(len(loc_tokens | other_tokens), 1)
                if overlap >= 0.6:
                    return row["case_id"]
        return None

    def _row_to_complaint(self, row: sqlite3.Row, include_pii: bool = True) -> Dict[str, Any]:
        audit = json.loads(row["audit_history_json"] or "[]")
        rec: Dict[str, Any] = {
            "case_id": row["case_id"],
            "emergency_type": row["emergency_type"],
            "severity": row["severity"],
            "status": row["status"],
            "duplicate_of": row["duplicate_of"],
            "verification_count": row["verification_count"],
            "location_name": row["location_name"],
            "latitude": row["latitude"],
            "longitude": row["longitude"],
            "using_gps": bool(row["using_gps"]),
            "incident_time": row["incident_time"],
            "description": row["description"],
            "submitted_at": row["submitted_at"],
            "updated_at": row["updated_at"],
            "admin_notes": row["admin_notes"] or "",
            "audit_history": audit,
            "government_integration": False,
        }
        if include_pii:
            rec.update({
                "time_clues": row["time_clues"] or "",
                "identification_clues": row["identification_clues"] or "",
                "reporter_name": row["reporter_name"] or "Not specified",
                "reporter_phone": row["reporter_phone"] or "",
                "reporter_email": row["reporter_email"] or "",
                "reporter_address": row["reporter_address"] or "",
                "recipient_name": row["recipient_name"] or "",
                "recipient_emails": json.loads(row["recipient_emails_json"] or "[]"),
                "recipient_roles": json.loads(row["recipient_roles_json"] or "[]"),
                "smtp_configured": bool(row["smtp_configured"]),
                "smtp_dispatched": bool(row["smtp_dispatched"]),
                "forward_status": row["forward_status"] or "",
                "forward_note": row["forward_note"] or "",
                "email_subject": row["email_subject"] or "",
                "email_body": row["email_body"] or "",
                "mailto_url": row["mailto_url"] or "",
                "gmail_url": row["gmail_url"] or "",
                "client_ip": row["client_ip"] or "unknown",
                "approx_location": row["approx_location"] or "Unknown region",
                "user_agent": row["user_agent"] or "Unknown",
            })
        return rec

    def save_complaint(self, record: Dict[str, Any]) -> Dict[str, Any]:
        now = record.get("submitted_at") or datetime.now(timezone.utc).isoformat()
        duplicate_of = self.find_duplicate_complaint(
            record.get("emergency_type", ""),
            record.get("location_name", ""),
            record.get("latitude"),
            record.get("longitude"),
        )
        audit = [
            {
                "timestamp": now,
                "action": "SUBMITTED",
                "actor": "citizen",
                "note": (
                    f"Complaint logged with tracking ID {record['case_id']}."
                    + (f" Flagged as possible duplicate of {duplicate_of}." if duplicate_of else "")
                ),
            }
        ]
        record["status"] = "Submitted"
        record["duplicate_of"] = duplicate_of
        record["verification_count"] = 0
        record["admin_notes"] = ""
        record["audit_history"] = audit
        record["updated_at"] = now
        record["government_integration"] = False

        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO complaints (
                    case_id, emergency_type, severity, status, duplicate_of, verification_count,
                    location_name, latitude, longitude, using_gps, incident_time, time_clues,
                    identification_clues, description, reporter_name, reporter_phone,
                    reporter_email, reporter_address, recipient_name, recipient_emails_json,
                    recipient_roles_json, smtp_configured, smtp_dispatched, forward_status,
                    forward_note, email_subject, email_body, mailto_url, gmail_url,
                    client_ip, approx_location, user_agent, admin_notes, audit_history_json,
                    submitted_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["case_id"],
                    record["emergency_type"],
                    record["severity"],
                    record["status"],
                    duplicate_of,
                    0,
                    record["location_name"],
                    record.get("latitude"),
                    record.get("longitude"),
                    1 if record.get("using_gps") else 0,
                    record.get("incident_time"),
                    record.get("time_clues") or "",
                    record.get("identification_clues") or "",
                    record["description"],
                    record.get("reporter_name") or "Not specified",
                    record.get("reporter_phone") or "",
                    record.get("reporter_email") or "",
                    record.get("reporter_address") or "",
                    record.get("recipient_name") or "",
                    json.dumps(record.get("recipient_emails") or []),
                    json.dumps(record.get("recipient_roles") or []),
                    1 if record.get("smtp_configured") else 0,
                    1 if record.get("smtp_dispatched") else 0,
                    record.get("forward_status") or "",
                    record.get("forward_note") or "",
                    record.get("email_subject") or "",
                    record.get("email_body") or "",
                    record.get("mailto_url") or "",
                    record.get("gmail_url") or "",
                    record.get("client_ip") or "unknown",
                    record.get("approx_location") or "Unknown region",
                    record.get("user_agent") or "Unknown",
                    "",
                    json.dumps(audit),
                    now,
                    now,
                ),
            )
            conn.commit()
        return record

    def list_complaints(self, limit: int = 100, include_pii: bool = True) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM complaints ORDER BY submitted_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        return [self._row_to_complaint(r, include_pii=include_pii) for r in rows]

    def get_complaint_public(self, case_id: str) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM complaints WHERE upper(case_id) = upper(?)",
                (case_id.strip(),),
            ).fetchone()
        if not row:
            return None
        return self._row_to_complaint(row, include_pii=False)

    def verify_complaint(self, case_id: str, verifier_key: str, note: str = "") -> Dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM complaints WHERE upper(case_id) = upper(?)",
                (case_id.strip(),),
            ).fetchone()
            if not row:
                return {"found": False}
            real_id = row["case_id"]
            try:
                conn.execute(
                    "INSERT INTO complaint_verifications (case_id, verifier_key, note, verified_at) VALUES (?, ?, ?, ?)",
                    (real_id, verifier_key, note[:240], now),
                )
            except sqlite3.IntegrityError:
                return {"found": True, "already_verified": True, "complaint": self._row_to_complaint(row, include_pii=False)}

            new_count = int(row["verification_count"]) + 1
            new_status = row["status"]
            audit = json.loads(row["audit_history_json"] or "[]")
            audit.append({
                "timestamp": now,
                "action": "COMMUNITY_VERIFIED",
                "actor": "community",
                "note": f"Community corroboration added ({new_count} total)." + (f" Note: {note[:160]}" if note else ""),
            })
            if new_status == "Submitted" and new_count >= 2:
                new_status = "Community Verified"
                audit.append({
                    "timestamp": now,
                    "action": "STATUS_AUTO_UPDATED",
                    "actor": "system",
                    "note": "Status upgraded to Community Verified after 2+ independent corroborations.",
                })
            conn.execute(
                "UPDATE complaints SET verification_count = ?, status = ?, audit_history_json = ?, updated_at = ? WHERE case_id = ?",
                (new_count, new_status, json.dumps(audit), now, real_id),
            )
            conn.commit()
            updated = conn.execute("SELECT * FROM complaints WHERE case_id = ?", (real_id,)).fetchone()
        return {"found": True, "already_verified": False, "complaint": self._row_to_complaint(updated, include_pii=False)}

    def update_complaint_admin(
        self,
        case_id: str,
        status: str,
        admin_notes: str,
        actor_email: str,
    ) -> Optional[Dict[str, Any]]:
        if status not in VALID_COMPLAINT_STATUSES:
            raise ValueError(f"Invalid status. Must be one of: {', '.join(VALID_COMPLAINT_STATUSES)}")
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM complaints WHERE upper(case_id) = upper(?)", (case_id.strip(),)).fetchone()
            if not row:
                return None
            audit = json.loads(row["audit_history_json"] or "[]")
            note_text = f"Status changed from '{row['status']}' to '{status}'."
            if admin_notes and admin_notes.strip():
                note_text += f" Reviewer note: {admin_notes.strip()[:300]}"
            audit.append({
                "timestamp": now,
                "action": "ADMIN_REVIEW",
                "actor": actor_email,
                "note": note_text,
            })
            conn.execute(
                "UPDATE complaints SET status = ?, admin_notes = ?, audit_history_json = ?, updated_at = ? WHERE case_id = ?",
                (status, (admin_notes or "").strip()[:500], json.dumps(audit), now, row["case_id"]),
            )
            conn.commit()
            updated = conn.execute("SELECT * FROM complaints WHERE case_id = ?", (row["case_id"],)).fetchone()
        return self._row_to_complaint(updated, include_pii=True)

    # ---------- HISTORY ----------

    def save_history_item(self, item: Dict[str, Any]) -> Dict[str, Any]:
        item_id = item.get("id") or f"out_{uuid.uuid4().hex[:10]}"
        now = item.get("created_at") or datetime.now(timezone.utc).isoformat()
        item["id"] = item_id
        item["created_at"] = now
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT OR REPLACE INTO output_history
                (id, title, location_name, output_format, payload_json, verification_status, verification_notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    item_id,
                    str(item.get("title") or "")[:200],
                    str(item.get("location_name") or item.get("location") or "")[:140],
                    str(item.get("output_format") or "report")[:40],
                    json.dumps(item),
                    str(item.get("verification_status") or "Needs Review"),
                    str(item.get("verification_notes") or ""),
                    now,
                ),
            )
            conn.commit()
        return item

    def list_history(self, limit: int = 100) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM output_history ORDER BY created_at DESC LIMIT ?",
                (limit,),
            ).fetchall()
        out = []
        for r in rows:
            try:
                data = json.loads(r["payload_json"])
            except Exception:
                data = {}
            data["id"] = r["id"]
            data["verification_status"] = r["verification_status"]
            data["verification_notes"] = r["verification_notes"]
            out.append(data)
        return out

    def update_history_verification(self, output_id: str, status: str, notes: str = "") -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM output_history WHERE id = ?", (output_id,)).fetchone()
            if not row:
                return None
            conn.execute(
                "UPDATE output_history SET verification_status = ?, verification_notes = ? WHERE id = ?",
                (status, notes, output_id),
            )
            conn.commit()
            data = json.loads(row["payload_json"])
            data["id"] = output_id
            data["verification_status"] = status
            data["verification_notes"] = notes
            return data

    # ---------- WATCHLIST ----------

    def list_watchlist(self) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute("SELECT * FROM watchlist ORDER BY last_checked DESC").fetchall()
        return [
            {
                "id": r["id"],
                "location": r["location"],
                "state": r["state"],
                "country": r["country"],
                "alerts_for": json.loads(r["alerts_for_json"] or "[]"),
                "last_checked": r["last_checked"],
            }
            for r in rows
        ]

    def upsert_watchlist(self, location: str, state: str, country: str, alerts_for: List[str]) -> Dict[str, Any]:
        loc_clean = location.strip()
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            existing = conn.execute(
                "SELECT * FROM watchlist WHERE lower(location) = lower(?)", (loc_clean,)
            ).fetchone()
            if existing:
                item_id = existing["id"]
                conn.execute(
                    "UPDATE watchlist SET state = ?, country = ?, alerts_for_json = ?, last_checked = ? WHERE id = ?",
                    (state, country, json.dumps(alerts_for), now, item_id),
                )
            else:
                item_id = f"watch-{uuid.uuid4().hex[:8]}"
                conn.execute(
                    "INSERT INTO watchlist (id, location, state, country, alerts_for_json, last_checked) VALUES (?, ?, ?, ?, ?, ?)",
                    (item_id, loc_clean, state, country, json.dumps(alerts_for), now),
                )
            conn.commit()
        return {
            "id": item_id,
            "location": loc_clean,
            "state": state,
            "country": country,
            "alerts_for": alerts_for,
            "last_checked": now,
        }

    def delete_watchlist(self, item_id: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM watchlist WHERE id = ?", (item_id,))
            conn.commit()


storage_service = StorageService()
