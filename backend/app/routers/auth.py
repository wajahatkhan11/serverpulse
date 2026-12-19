"""Authentication and initial bootstrap admin setup endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from backend.app.database import db_transaction, utc_now_iso
from backend.app.schemas import AuthTokenResponse, LoginRequest, SetupAdminRequest
from backend.app.security import create_access_token, get_current_user, hash_password, verify_password

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


@router.get("/status")
def auth_bootstrap_status() -> dict:
    with db_transaction() as conn:
        user_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
    return {"initialized": user_count > 0, "user_count": int(user_count)}


@router.post("/setup", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def setup_initial_admin(payload: SetupAdminRequest) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        existing_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        if existing_count > 0:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Initial administrator setup has already been completed.",
            )
        pw_hash = hash_password(payload.password)
        cursor = conn.execute(
            """
            INSERT INTO users (username, password_hash, role, full_name, is_active, created_at, last_login_at)
            VALUES (?, ?, 'admin', ?, 1, ?, ?)
            """,
            (payload.username, pw_hash, payload.full_name, now, now),
        )
        user_id = cursor.lastrowid
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('admin_bootstrap', 'info', ?, ?)
            """,
            (f"Initial administrator '{payload.username}' configured.", now),
        )

    token, expires_in = create_access_token(subject=payload.username, role="admin")
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": {
            "id": user_id,
            "username": payload.username,
            "role": "admin",
            "full_name": payload.full_name,
        },
    }


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
def register_user(payload: SetupAdminRequest) -> dict:
    """Create a new ServerPulse user account (first user becomes admin, subsequent users become operator)."""
    now = utc_now_iso()
    with db_transaction() as conn:
        dup = conn.execute("SELECT id FROM users WHERE username = ?", (payload.username,)).fetchone()
        if dup is not None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"Username '{payload.username}' is already registered.",
            )
        existing_count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
        assigned_role = "admin" if existing_count == 0 else "operator"
        pw_hash = hash_password(payload.password)
        cursor = conn.execute(
            """
            INSERT INTO users (username, password_hash, role, full_name, is_active, created_at, last_login_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)
            """,
            (payload.username, pw_hash, assigned_role, payload.full_name, now, now),
        )
        user_id = cursor.lastrowid
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('user_registered', 'info', ?, ?)
            """,
            (f"New {assigned_role} account '{payload.username}' signed up.", now),
        )

    token, expires_in = create_access_token(subject=payload.username, role=assigned_role)
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": {
            "id": user_id,
            "username": payload.username,
            "role": assigned_role,
            "full_name": payload.full_name,
        },
    }


@router.post("/login", response_model=AuthTokenResponse)
def login(payload: LoginRequest) -> dict:
    now = utc_now_iso()
    with db_transaction() as conn:
        row = conn.execute(
            "SELECT id, username, password_hash, role, full_name, is_active FROM users WHERE username = ?",
            (payload.username,),
        ).fetchone()
        if row is None or not row["is_active"] or not verify_password(payload.password, row["password_hash"]):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username or password.",
            )
        conn.execute("UPDATE users SET last_login_at = ? WHERE id = ?", (now, row["id"]))
        conn.execute(
            """
            INSERT INTO audit_events (event_type, severity, summary, created_at)
            VALUES ('user_login', 'info', ?, ?)
            """,
            (f"User '{row['username']}' signed in.", now),
        )

    token, expires_in = create_access_token(subject=row["username"], role=row["role"])
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": {
            "id": row["id"],
            "username": row["username"],
            "role": row["role"],
            "full_name": row["full_name"],
        },
    }


@router.get("/me")
def current_user_profile(user: dict = Depends(get_current_user)) -> dict:
    return {"user": user}
