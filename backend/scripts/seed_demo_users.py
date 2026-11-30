"""Create development-only demo users in the local SQLite database.

Run from the backend directory:
    .\\.venv\\Scripts\\python.exe scripts\\seed_demo_users.py

Existing usernames are never overwritten. This script is for local prototyping;
do not use these accounts or data in any real deployment.
"""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402

from app.core.security import hash_password  # noqa: E402
from app.database.session import SessionLocal  # noqa: E402
from app.models.common import UserRole  # noqa: E402
from app.models.user import User  # noqa: E402

DEMO_USERS = [
    ("admin", "admin@schoolmove.local", "admin123", UserRole.ADMIN),
    ("driver", "driver@schoolmove.local", "driver123", UserRole.DRIVER),
    ("parent", "parent@schoolmove.local", "parent123", UserRole.GUARDIAN),
]


def main() -> None:
    created = 0
    with SessionLocal() as db:
        for username, email, password, role in DEMO_USERS:
            if db.scalar(select(User).where(User.username == username)) is not None:
                print(f"skip    {username} (already exists)")
                continue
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
            print(f"created {username} / {password} ({role.value})")
        db.commit()
    print(f"Done. {created} demo user(s) created.")


if __name__ == "__main__":
    main()
