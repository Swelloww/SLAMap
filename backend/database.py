import sqlite3
from datetime import datetime, timezone
from backend import config


def get_connection() -> sqlite3.Connection:
    conn = sqlite3.connect(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db() -> None:
    conn = get_connection()
    try:
        conn.execute("""
            CREATE TABLE IF NOT EXISTS photos (
                id            INTEGER PRIMARY KEY AUTOINCREMENT,
                filename      TEXT NOT NULL,
                original_name TEXT NOT NULL,
                lat           REAL NOT NULL,
                lng           REAL NOT NULL,
                title         TEXT NOT NULL DEFAULT '',
                upload_time   TEXT NOT NULL
            )
        """)
        conn.commit()
    finally:
        conn.close()


def insert_photo(filename: str, original_name: str, lat: float, lng: float, title: str) -> int:
    upload_time = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    conn = get_connection()
    try:
        cur = conn.execute(
            "INSERT INTO photos (filename, original_name, lat, lng, title, upload_time) VALUES (?, ?, ?, ?, ?, ?)",
            (filename, original_name, lat, lng, title, upload_time),
        )
        conn.commit()
        return cur.lastrowid
    finally:
        conn.close()


def get_all_photos() -> list[dict]:
    conn = get_connection()
    try:
        rows = conn.execute("SELECT * FROM photos ORDER BY upload_time DESC").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def get_photo_by_id(photo_id: int) -> dict | None:
    conn = get_connection()
    try:
        row = conn.execute("SELECT * FROM photos WHERE id = ?", (photo_id,)).fetchone()
        return dict(row) if row else None
    finally:
        conn.close()


def delete_photo(photo_id: int) -> bool:
    conn = get_connection()
    try:
        cur = conn.execute("DELETE FROM photos WHERE id = ?", (photo_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()
