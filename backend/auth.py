"""Salted PBKDF2 password hashing, SQLite user store, and HMAC-SHA256 signed tokens."""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
import sqlite3
import time
from pathlib import Path
from typing import Any

from fastapi import Depends, HTTPException, Request, status

ROOT_DIR = Path(__file__).resolve().parent.parent
AUTH_DB_PATH = ROOT_DIR / "data" / "auth.db"
TOKEN_TTL_SECONDS = 60 * 60 * 24  # 24 hours


def _get_secret() -> bytes:
    secret = os.getenv("AUTH_SECRET", "").strip()
    if not secret:
        # Derive deterministic fallback from OPENROUTER_API_KEY or fixed dev key so restarts preserve sessions locally
        secret = os.getenv("OPENROUTER_API_KEY", "").strip() or "apex-plant-os-dev-secret-change-in-prod"
    return hashlib.sha256(secret.encode("utf-8")).digest()


def hash_password(password: str, salt: str | None = None) -> str:
    salt_bytes = bytes.fromhex(salt) if salt else os.urandom(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt_bytes, 120_000)
    return f"{salt_bytes.hex()}${dk.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, hash_hex = stored.split("$", 1)
        expected = hash_password(password, salt=salt_hex)
        return hmac.compare_digest(expected, f"{salt_hex}${hash_hex}")
    except Exception:
        return False


def create_access_token(username: str, role: str, display_name: str) -> str:
    payload = {
        "sub": username,
        "role": role,
        "name": display_name,
        "exp": int(time.time()) + TOKEN_TTL_SECONDS,
    }
    raw = json.dumps(payload, separators=(",", ":"), sort_keys=True).encode("utf-8")
    b64 = base64.urlsafe_b64encode(raw).decode("ascii").rstrip("=")
    sig = hmac.new(_get_secret(), b64.encode("ascii"), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(sig).decode("ascii").rstrip("=")
    return f"{b64}.{sig_b64}"


def verify_access_token(token: str) -> dict[str, Any] | None:
    if not token or "." not in token:
        return None
    try:
        b64, sig_b64 = token.split(".", 1)
        expected_sig = hmac.new(_get_secret(), b64.encode("ascii"), hashlib.sha256).digest()
        expected_b64 = base64.urlsafe_b64encode(expected_sig).decode("ascii").rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_b64):
            return None
        padded = b64 + "=" * (-len(b64) % 4)
        payload = json.loads(base64.urlsafe_b64decode(padded.encode("ascii")).decode("utf-8"))
        if int(payload.get("exp", 0)) < int(time.time()):
            return None
        return payload
    except Exception:
        return None


def init_auth_db() -> None:
    AUTH_DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    default_pw = os.getenv("AUTH_DEFAULT_PASSWORD", "Apex@2026")
    with sqlite3.connect(AUTH_DB_PATH) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                password_hash TEXT NOT NULL,
                role TEXT NOT NULL,
                display_name TEXT NOT NULL,
                created_at TEXT NOT NULL
            )
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if count == 0:
            seeds = [
                ("manager", default_pw, "Manager", "Ananya R. · Plant Manager"),
                ("supervisor", default_pw, "Supervisor", "Rajesh K. · Shift Supervisor"),
                ("maintenance", default_pw, "Maintenance", "Vikram S. · Maintenance Lead"),
            ]
            now_str = time.strftime("%Y-%m-%d %H:%M:%S")
            for uname, pw, role, dname in seeds:
                conn.execute(
                    "INSERT INTO users (username, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?)",
                    (uname, hash_password(pw), role, dname, now_str),
                )
        conn.commit()


def authenticate_user(username: str, password: str) -> dict[str, Any] | None:
    clean_user = (username or "").strip().lower()
    if not clean_user or not password:
        return None
    with sqlite3.connect(AUTH_DB_PATH) as conn:
        row = conn.execute(
            "SELECT username, password_hash, role, display_name FROM users WHERE username = ?",
            (clean_user,),
        ).fetchone()
    if not row or not verify_password(password, row[1]):
        return None
    return {"username": row[0], "role": row[2], "display_name": row[3]}


def register_user(username: str, password: str, role: str = "Supervisor", display_name: str | None = None) -> dict[str, Any]:
    clean_user = (username or "").strip().lower()
    if len(clean_user) < 3 or len(password) < 6:
        raise ValueError("Username must be >= 3 chars and password >= 6 chars")
    valid_role = role if role in {"Manager", "Supervisor", "Maintenance"} else "Supervisor"
    dname = (display_name or clean_user.title()).strip()
    now_str = time.strftime("%Y-%m-%d %H:%M:%S")
    with sqlite3.connect(AUTH_DB_PATH) as conn:
        existing = conn.execute("SELECT 1 FROM users WHERE username = ?", (clean_user,)).fetchone()
        if existing:
            raise ValueError("Username already exists")
        conn.execute(
            "INSERT INTO users (username, password_hash, role, display_name, created_at) VALUES (?, ?, ?, ?, ?)",
            (clean_user, hash_password(password), valid_role, dname, now_str),
        )
        conn.commit()
    return {"username": clean_user, "role": valid_role, "display_name": dname}


def require_auth(request: Request) -> dict[str, Any]:
    auth_header = request.headers.get("Authorization", "")
    token = ""
    if auth_header.lower().startswith("bearer "):
        token = auth_header[7:].strip()
    elif request.query_params.get("token"):
        token = request.query_params.get("token", "").strip()

    user = verify_access_token(token)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    return user
