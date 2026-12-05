"""Break-glass tool for the Super Admin account (needs access to the server / container).

    docker compose exec backend python -m app.reset_super_admin                  # new password (asked twice)
    docker compose exec backend python -m app.reset_super_admin --email new@x.com --name "New Name"
    docker compose exec backend python -m app.reset_super_admin --email new@x.com --keep-password
    echo 'NewPass123' | docker compose exec -T backend python -m app.reset_super_admin --password-stdin

Also re-activates the account if it was somehow deactivated. Changing the password or email logs out every
existing Super Admin session.
"""
import argparse
import getpass
import re
import sys

from sqlalchemy import func, select

from app.core.security import set_password
from app.database import SessionLocal
from app.models import User

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


def fail(msg: str) -> None:
    print(f"Error: {msg}", file=sys.stderr)
    sys.exit(1)


def read_password(from_stdin: bool) -> str:
    if from_stdin:
        password = sys.stdin.readline().rstrip("\n")
    else:
        if not sys.stdin.isatty():
            fail(
                "no interactive terminal to type the password into. Run this command in a terminal window "
                "(e.g. the macOS Terminal app), or pass the password with --password-stdin."
            )
        password = getpass.getpass("New Super Admin password: ")
        if getpass.getpass("Repeat it: ") != password:
            fail("passwords do not match")
    if not 8 <= len(password) <= 128:
        fail("password must be 8-128 characters")
    return password


def main() -> None:
    parser = argparse.ArgumentParser(description="Change the Super Admin's password, email or name.")
    parser.add_argument("--email", help="new login email")
    parser.add_argument("--name", help="new display name")
    parser.add_argument("--keep-password", action="store_true", help="do not change the password")
    parser.add_argument("--password-stdin", action="store_true", help="read the new password from standard input")
    args = parser.parse_args()

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.is_super_admin.is_(True)))
        if user is None:
            fail("there is no Super Admin yet. Set SUPER_ADMIN_EMAIL / SUPER_ADMIN_PASSWORD and restart the backend.")

        changed = []
        if args.email:
            email = args.email.strip().lower()
            if not EMAIL_RE.match(email):
                fail("that is not a valid email address")
            other = db.scalar(select(User).where(func.lower(User.email) == email, User.id != user.id))
            if other is not None:
                fail(f"{email} is already used by another account")
            if email != user.email:
                user.email = email
                changed.append("email")
        if args.name:
            name = args.name.strip()
            if not 2 <= len(name) <= 120:
                fail("name must be 2-120 characters")
            if name != user.name:
                user.name = name
                changed.append("name")
        if not args.keep_password:
            set_password(user, read_password(args.password_stdin))
            changed.append("password")
        elif "email" in changed:
            user.token_version += 1  # new login email: log out existing sessions too
        if not user.is_active:
            user.is_active = True
            changed.append("re-activated")

        db.commit()
        print(f"Super Admin {user.email}: " + (", ".join(changed) + " updated." if changed else "nothing changed."))


if __name__ == "__main__":
    main()
