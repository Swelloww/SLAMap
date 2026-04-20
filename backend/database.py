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
                notes         TEXT NOT NULL DEFAULT '',
                taken_time    TEXT,
                upload_time   TEXT NOT NULL
            )
        """)
        for col, defn in [("notes", "TEXT NOT NULL DEFAULT ''"), ("taken_time", "TEXT"), ("tag", "TEXT NOT NULL DEFAULT '风景'")]:
            try:
                conn.execute(f"ALTER TABLE photos ADD COLUMN {col} {defn}")
            except Exception:
                pass
        conn.commit()
    finally:
        conn.close()


def insert_photo(filename: str, original_name: str, lat: float, lng: float,
                 title: str, taken_time: str | None = None, tag: str = '风景') -> int:
    upload_time = datetime.now(timezone.utc).isoformat().replace("+00:00", "Z")
    conn = get_connection()
    try:
        cur = conn.execute(
            "INSERT INTO photos (filename, original_name, lat, lng, title, taken_time, upload_time, tag) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (filename, original_name, lat, lng, title, taken_time, upload_time, tag),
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


def update_photo_title(photo_id: int, title: str) -> bool:
    conn = get_connection()
    try:
        cur = conn.execute("UPDATE photos SET title = ? WHERE id = ?", (title, photo_id))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def update_photo_notes(photo_id: int, notes: str) -> bool:
    conn = get_connection()
    try:
        cur = conn.execute("UPDATE photos SET notes = ? WHERE id = ?", (notes, photo_id))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def update_photo_tag(photo_id: int, tag: str) -> bool:
    conn = get_connection()
    try:
        cur = conn.execute("UPDATE photos SET tag = ? WHERE id = ?", (tag, photo_id))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()
