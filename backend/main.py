import os
import uuid
from pathlib import Path

import httpx
from fastapi import FastAPI, UploadFile, File, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse, Response

from backend import config, database
from backend.exif_utils import extract_gps, extract_datetime

app = FastAPI()

os.makedirs(config.UPLOAD_DIR, exist_ok=True)


@app.on_event("startup")
async def startup():
    database.init_db()


@app.get("/api/config")
def get_config():
    return {"tianditu_api_key": config.TIANDITU_API_KEY}


@app.get("/api/photos")
def list_photos():
    photos = database.get_all_photos()
    for p in photos:
        p["url"] = f"/uploads/{p['filename']}"
    return photos


@app.get("/api/photos/{photo_id}")
def get_photo(photo_id: int):
    photo = database.get_photo_by_id(photo_id)
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    photo["url"] = f"/uploads/{photo['filename']}"
    return photo


@app.post("/api/photos", status_code=201)
async def upload_photo(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    lat: float | None = Form(default=None),
    lng: float | None = Form(default=None),
    taken_time: str | None = Form(default=None),
    tag: str = Form(default='风景'),
):
    ext = Path(file.filename).suffix.lower()
    if ext not in config.ALLOWED_EXTENSIONS:
        raise HTTPException(status_code=422, detail=f"Unsupported file type: {ext}")

    stored_filename = f"{uuid.uuid4().hex}_{file.filename}"
    file_path = os.path.join(config.UPLOAD_DIR, stored_filename)

    content = await file.read()
    if len(content) > config.MAX_FILE_SIZE_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds {config.MAX_FILE_SIZE_MB}MB limit")

    with open(file_path, "wb") as f:
        f.write(content)

    gps_source = "manual"
    coords = extract_gps(file_path)
    if coords:
        lat, lng = coords
        gps_source = "exif"
    elif lat is None or lng is None:
        os.remove(file_path)
        raise HTTPException(
            status_code=422,
            detail="No GPS data found in EXIF and no coordinates provided"
        )

    final_title = title.strip() or file.filename
    if not taken_time:
        taken_time = extract_datetime(file_path)
    photo_id = database.insert_photo(stored_filename, file.filename, lat, lng, final_title, taken_time, tag)
    photo = database.get_photo_by_id(photo_id)
    photo["url"] = f"/uploads/{photo['filename']}"
    photo["gps_source"] = gps_source
    return JSONResponse(status_code=201, content=photo)


@app.patch("/api/photos/{photo_id}")
async def update_photo(
    photo_id: int,
    title: str | None = Form(default=None),
    notes: str | None = Form(default=None),
    tag: str | None = Form(default=None),
):
    photo = database.get_photo_by_id(photo_id)
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")
    if title is not None:
        database.update_photo_title(photo_id, title.strip() or photo["original_name"])
    if notes is not None:
        database.update_photo_notes(photo_id, notes)
    if tag is not None:
        database.update_photo_tag(photo_id, tag)
    photo = database.get_photo_by_id(photo_id)
    photo["url"] = f"/uploads/{photo['filename']}"
    return photo


@app.delete("/api/photos/{photo_id}")
def delete_photo(photo_id: int):
    photo = database.get_photo_by_id(photo_id)
    if not photo:
        raise HTTPException(status_code=404, detail="Photo not found")

    file_path = os.path.join(config.UPLOAD_DIR, photo["filename"])
    try:
        os.remove(file_path)
    except FileNotFoundError:
        pass

    database.delete_photo(photo_id)
    return Response(status_code=204)


app.mount("/uploads", StaticFiles(directory=config.UPLOAD_DIR), name="uploads")
app.mount("/", StaticFiles(directory=str(Path(__file__).parent.parent / "frontend"), html=True), name="frontend")
