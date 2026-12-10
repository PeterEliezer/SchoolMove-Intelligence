"""Create local development accounts in the SQLite database.

Run from the backend directory:
    .\\.venv\\Scripts\\python.exe scripts\\seed_dev_users.py

Existing usernames are never overwritten. A one-time password is generated for
each new account and printed once. These accounts are for local development only;
use administrator-created accounts in any real deployment.
"""

import secrets
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.database.session import SessionLocal  # noqa: E402
from app.models.common import UserRole  # noqa: E402
from app.models.user import User  # noqa: E402

DEV_USERS = [
    ("admin", "admin@schoolmove.local", UserRole.ADMIN),
    ("driver", "driver@schoolmove.local", UserRole.DRIVER),
    ("parent", "parent@schoolmove.local", UserRole.GUARDIAN),
]


def main() -> None:
    created = 0
    with SessionLocal() as db:
        for username, email, role in DEV_USERS:
            if db.scalar(select(User).where(User.username == username)) is not None:
                print(f"skip    {username} (already exists)")
                continue
            password = secrets.token_urlsafe(12)
            db.add(
                User(
                    username=username,
                    email=email,
                    password_hash=hash_password(password),
                    role=role,
                    is_active=True,
                )
            )
            created += 1
            print(f"created {username:8} ({role.value:12}) password: {password}")
        db.commit()
    print(f"Done. {created} local account(s) created. Record the passwords now; they are shown only once.")


if __name__ == "__main__":
    main()
