# Photo Map Web App — Implementation Plan

## Context

Build a web application displaying a world map (China-focused) with Tianditu tiles. Users can upload photos at GPS coordinates; photos appear as clickable map markers with popup previews. Phase 1: backend API only. Phase 2: frontend upload UI.

---

## Tech Stack

- **Map**: Tianditu (天地图) WMTS tiles via Leaflet.js
- **Backend**: Python FastAPI + SQLite (stdlib `sqlite3`)
- **Frontend**: Plain HTML + vanilla JS + Leaflet.js (CDN)
- **Python env**: conda (new environment named `slam`)

---

## Directory Structure

```
/home/swellow/codeproject/slam/
├── backend/
│   ├── main.py          # FastAPI app, all routes
│   ├── database.py      # SQLite init + CRUD helpers
│   ├── exif_utils.py    # EXIF GPS extraction via Pillow
│   ├── config.py        # API key, paths (read from env vars)
│   └── uploads/         # Photo files (created at runtime)
├── frontend/
│   ├── index.html       # Single-page app shell
│   ├── map.js           # Leaflet init, Tianditu tiles, markers
│   ├── upload.js        # Phase 2: upload form logic
│   └── style.css        # Map layout + popup styles
└── requirements.txt
```

---

## SQLite Schema

```sql
CREATE TABLE IF NOT EXISTS photos (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    filename      TEXT NOT NULL,        -- UUID-prefixed stored filename
    original_name TEXT NOT NULL,
    lat           REAL NOT NULL,        -- WGS84 decimal degrees
    lng           REAL NOT NULL,
    title         TEXT NOT NULL DEFAULT '',
    upload_time   TEXT NOT NULL         -- ISO 8601 UTC string
);
```

---

## Backend API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/config` | Returns Tianditu API key to frontend |
| `GET` | `/api/photos` | List all photos (id, lat, lng, title, url) |
| `POST` | `/api/photos` | Upload photo; extract EXIF GPS or use manual coords |
| `DELETE` | `/api/photos/{id}` | Delete photo record + file |
| `GET` | `/uploads/{filename}` | Serve photo file (StaticFiles mount) |
| `GET` | `/` | Serve frontend (StaticFiles mount, html=True) |

**POST /api/photos — multipart/form-data fields:**
- `file` (required): photo binary
- `title` (optional): defaults to original filename
- `lat`, `lng` (optional): used only if EXIF has no GPS

**GPS resolution order:** EXIF GPS → manual lat/lng → HTTP 422

---

## Key Implementation Details

### `config.py`
- `TIANDITU_API_KEY = os.environ.get("TIANDITU_API_KEY", "")`
- Key served via `/api/config` — never hard-coded in static JS files

### `exif_utils.py`
- Use `PIL.Image._getexif()` + `PIL.ExifTags.GPSTAGS`
- Convert DMS rational tuples → decimal degrees
- Return `(lat, lng)` or `None`; caller handles `None`

### `map.js` — Tianditu tile URLs
```javascript
// Subdomains t0–t7, Web Mercator tileset 'w'
`https://t{s}.tianditu.gov.cn/vec_w/wmts?SERVICE=WMTS&REQUEST=GetTile
 &VERSION=1.0.0&LAYER=vec&STYLE=default&TILEMATRIXSET=w&FORMAT=tiles
 &TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TK}`
```
- Layer `vec` = vector base, `cva` = Chinese labels overlay
- Map centered: `[35.86, 104.19]`, zoom 5
- Markers loaded from `GET /api/photos`, popup shows thumbnail + title

### Static file serving
- Mount `/uploads` → `backend/uploads/`
- Mount `/` → `frontend/` (html=True, serves index.html at root)
- Both from same `uvicorn` process → no CORS config needed

---

## Environment Setup & Run

```bash
# 1. Create conda environment
conda create -n slam python=3.11 -y
conda activate slam

# 2. Install dependencies
pip install -r requirements.txt

# 3. Set Tianditu API key (register at tianditu.gov.cn)
export TIANDITU_API_KEY="your_key_here"

# 4. Run
cd /home/swellow/codeproject/slam
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
# Open: http://localhost:8000
```

### `requirements.txt`
```
fastapi>=0.111.0
uvicorn[standard]>=0.29.0
python-multipart>=0.0.9
Pillow>=10.3.0
```

---

## Phase 1 Testing (curl)

```bash
# Upload with manual coords
curl -X POST http://localhost:8000/api/photos \
  -F "file=@/path/to/photo.jpg" \
  -F "lat=39.9042" -F "lng=116.4074" -F "title=Beijing"

# List all photos
curl http://localhost:8000/api/photos
```

---

## Phase 2 — Frontend Upload UI (future)

Add panel to `index.html` + implement `upload.js`:
- File input, title field, optional lat/lng fields
- POST via `fetch()` as `multipart/form-data`
- On success: add new `L.marker` to map without page reload

## Phase 3 — Mobile Camera Upload (future)

- `<input type="file" accept="image/*" capture="environment">` 直接调起手机相机
- 针对移动端优化布局（响应式）

---

## Verification

1. Open `http://localhost:8000` → China map loads with Tianditu tiles
2. Zoom to level 15+ → villages and town names visible
3. `POST /api/photos` with test photo → marker appears on map at correct coordinates
4. Click marker → popup shows photo thumbnail + title
