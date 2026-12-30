"""Seed initial admin and employee accounts (including demo accounts)."""
import os
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

from app.db import get_connection
from app.services.auth import hash_password


def upsert_user(email: str, name: str, password: str, role: str) -> None:
    password_hash = hash_password(password)
    with get_connection() as conn:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO users (email, name, password_hash, role, is_active)
                VALUES (%s, %s, %s, %s, true)
                ON CONFLICT (email) DO UPDATE SET
                    name = EXCLUDED.name,
                    password_hash = EXCLUDED.password_hash,
                    role = EXCLUDED.role,
                    is_active = true,
                    updated_at = NOW()
                RETURNING id, email, role;
                """,
                (email.strip().lower(), name.strip(), password_hash, role),
            )
            row = cur.fetchone()
            print(f"Upserted {row['role']} user: {row['email']} (id={row['id']})")


def main() -> None:
    admin_email = os.getenv("DEMO_ADMIN_EMAIL", "admin@sop-assistant.local")
    admin_password = os.getenv("DEMO_ADMIN_PASSWORD", "AdminDemo123!")
    employee_email = os.getenv("DEMO_EMPLOYEE_EMAIL", "employee@sop-assistant.local")
    employee_password = os.getenv("DEMO_EMPLOYEE_PASSWORD", "EmployeeDemo123!")

    upsert_user(admin_email, "Demo Admin", admin_password, "admin")
    upsert_user(employee_email, "Demo Employee", employee_password, "employee")


if __name__ == "__main__":
    main()
