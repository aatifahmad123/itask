"""The logged-in user's own profile: photo and password."""
import base64
import binascii
import re

from fastapi import HTTPException, status
from sqlalchemy.orm import Session

from app.core.security import set_password, verify_password
from app.models import User
from app.schemas import AVATAR_MAX_BYTES

# Built-in avatars served by the frontend from public/avatars/. Stored as their path, not copied.
PRESET_AVATARS = {f"/avatars/{name}.png" for name in ("fox", "deer", "koala", "owl", "shark", "cat", "raccoon")}

_DATA_URL_RE = re.compile(r"^data:image/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$")

# File signatures, so the stored data really is the image type it claims to be.
_MAGIC = {
    "png": lambda b: b.startswith(b"\x89PNG\r\n\x1a\n"),
    "jpeg": lambda b: b.startswith(b"\xff\xd8\xff"),
    "webp": lambda b: b[:4] == b"RIFF" and b[8:12] == b"WEBP",
}


def set_avatar(db: Session, user: User, data_url: str) -> User:
    """`data_url` is either one of PRESET_AVATARS or an uploaded image as a data URL."""
    if data_url in PRESET_AVATARS:
        user.avatar = data_url
        db.commit()
        db.refresh(user)
        return user
    m = _DATA_URL_RE.match(data_url)
    if not m:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Photo must be a PNG, JPEG or WebP image")
    kind, payload = m.groups()
    try:
        raw = base64.b64decode(payload, validate=True)
    except (binascii.Error, ValueError):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Photo data is not valid")
    if len(raw) > AVATAR_MAX_BYTES:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Photo is too large")
    if not _MAGIC[kind](raw):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Photo data does not match its image type")
    user.avatar = data_url
    db.commit()
    db.refresh(user)
    return user


def remove_avatar(db: Session, user: User) -> User:
    user.avatar = None
    db.commit()
    db.refresh(user)
    return user


def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
    """Logs out every session of the user, including the caller's (their token_version changes)."""
    if not verify_password(current_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
    if current_password == new_password:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "New password must be different from the current one")
    set_password(user, new_password)
    db.commit()
