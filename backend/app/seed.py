"""Create the Super Admin on the first start, from environment variables.

Usage:  python -m app.seed      (runs on every container start; see entrypoint.sh)

SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD (and optional SUPER_ADMIN_NAME) are a one-time bootstrap:
- a Super Admin already exists      -> nothing is read or changed (the variables can be removed);
- no Super Admin yet, variables set  -> an admin with that email is marked as the Super Admin (this
                                         upgrades databases from before migration 0004, without touching
                                         its password), otherwise a new Super Admin account is created;
- no Super Admin yet, variables unset -> a warning; nobody can manage admins until one is created.

To change the Super Admin's password later: their Profile page. Lost password, or a new name/email:
    python -m app.reset_super_admin --help
"""
import sys

from sqlalchemy import func, select, text

from app.core.config import settings
from app.core.security import hash_password
from app.database import SessionLocal
from app.models import Role, User


def seed_super_admin() -> None:
    with SessionLocal() as db:
        # Take SQLite's write lock now, so a second process starting at the same time waits here.
        db.execute(text("BEGIN IMMEDIATE"))

        current = db.scalar(select(User).where(User.is_super_admin.is_(True)))
        if current is not None:
            note = " (SUPER_ADMIN_* are ignored and can be removed)" if settings.SUPER_ADMIN_EMAIL else ""
            print(f"[seed] Super Admin {current.email} exists - nothing to do{note}.")
            return

        if not settings.SUPER_ADMIN_EMAIL or not settings.SUPER_ADMIN_PASSWORD:
            print(
                "[seed] WARNING: there is no Super Admin. Set SUPER_ADMIN_EMAIL and SUPER_ADMIN_PASSWORD "
                "and restart the backend to create one.",
                file=sys.stderr,
            )
            return
        if len(settings.SUPER_ADMIN_PASSWORD) < 8:
            print("[seed] SUPER_ADMIN_PASSWORD must be at least 8 characters.", file=sys.stderr)
            sys.exit(1)

        email = settings.SUPER_ADMIN_EMAIL.strip().lower()
        existing = db.scalar(select(User).where(func.lower(User.email) == email))
        if existing is not None:
            if existing.role != Role.ADMIN:
                # Never take over a lead/member account that happens to use this email.
                print(
                    f"[seed] {email} belongs to a {existing.role.value}, not an admin - no Super Admin created. "
                    "Use a different SUPER_ADMIN_EMAIL.",
                    file=sys.stderr,
                )
                return
            existing.is_super_admin = True
            existing.team_id = None
            existing.is_active = True
            db.commit()
            print(f"[seed] Marked existing admin {email} as the Super Admin (password unchanged).")
            return

        db.add(
            User(
                name=settings.SUPER_ADMIN_NAME,
                email=email,
                hashed_password=hash_password(settings.SUPER_ADMIN_PASSWORD),
                role=Role.ADMIN,
                is_active=True,
                is_super_admin=True,
            )
        )
        db.commit()
        print(f"[seed] Created Super Admin {email}. SUPER_ADMIN_* are no longer needed and can be removed.")


if __name__ == "__main__":
    seed_super_admin()
