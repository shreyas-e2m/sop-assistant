from typing import Optional

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import Cookie, Header, HTTPException, Request, Response
from itsdangerous import BadSignature, SignatureExpired, URLSafeTimedSerializer

from app.config import settings
from app.db import get_connection

SESSION_COOKIE_NAME = "sop_session"

_ph = PasswordHasher()
_serializer = URLSafeTimedSerializer(settings.session_secret, salt="sop-session-v1")


def hash_password(password: str) -> str:
    """Hash a plaintext password with Argon2."""
    return _ph.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    """Verify a plaintext password against an Argon2 hash."""
    try:
        return _ph.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def create_session_token(user_id: int, role: str) -> str:
    """Create a signed session token for the given user."""
    return _serializer.dumps({"uid": user_id, "role": role})


def decode_session_token(token: str) -> Optional[dict]:
    """Verify and decode a signed session token."""
    try:
        data = _serializer.loads(token, max_age=settings.session_max_age_seconds)
        if not isinstance(data, dict) or "uid" not in data:
            return None
        return data
    except (BadSignature, SignatureExpired):
        return None


def set_session_cookie(response: Response, token: str) -> None:
    """Attach the HTTP-only session cookie to the response."""
    samesite = settings.cookie_samesite.lower()
    if samesite not in {"lax", "strict", "none"}:
        samesite = "lax"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=token,
        max_age=settings.session_max_age_seconds,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=samesite,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    """Clear the HTTP-only session cookie."""
    samesite = settings.cookie_samesite.lower()
    if samesite not in {"lax", "strict", "none"}:
        samesite = "lax"
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        httponly=True,
        secure=settings.cookie_secure,
        samesite=samesite,
        path="/",
    )


def get_current_user_optional(
    sop_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> Optional[dict]:
    """Return the authenticated user dict if a valid session cookie is present, else None."""
    if not sop_session:
        return None
    payload = decode_session_token(sop_session)
    if not payload:
        return None

    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                SELECT id, email, name, role, is_active
                FROM users
                WHERE id = %s;
                """,
                (payload["uid"],),
            )
            user = cur.fetchone()
            if not user or not user["is_active"]:
                return None
            return {
                "id": user["id"],
                "email": user["email"],
                "name": user["name"],
                "role": user["role"],
            }


def require_authenticated_user(
    request: Request,
    sop_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
) -> dict:
    """Require any authenticated user (admin or employee)."""
    user = get_current_user_optional(sop_session=sop_session)
    if not user:
        raise HTTPException(status_code=401, detail="Authentication required.")
    return user


def require_admin(
    sop_session: Optional[str] = Cookie(default=None, alias=SESSION_COOKIE_NAME),
    x_admin_key: Optional[str] = Header(default=None, alias="X-Admin-Key"),
    authorization: Optional[str] = Header(default=None),
) -> dict:
    """Require an authenticated admin user or a valid ADMIN_API_KEY."""
    user = get_current_user_optional(sop_session=sop_session)
    if user:
        if user["role"] != "admin":
            raise HTTPException(status_code=403, detail="Admin access required.")
        return user

    if settings.admin_api_key:
        token = x_admin_key
        if not token and authorization and authorization.lower().startswith("bearer "):
            token = authorization[7:].strip()
        if token and token == settings.admin_api_key:
            return {"id": 0, "email": "api-key@system", "name": "API Key Admin", "role": "admin"}

    raise HTTPException(status_code=401, detail="Admin authentication required.")
