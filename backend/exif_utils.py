from PIL import Image
from PIL.ExifTags import TAGS, GPSTAGS


def extract_gps(file_path: str) -> tuple[float, float] | None:
    try:
        img = Image.open(file_path)
        exif_data = img._getexif()
        if exif_data is None:
            return None

        gps_ifd = None
        for tag_id, value in exif_data.items():
            if TAGS.get(tag_id) == "GPSInfo":
                gps_ifd = value
                break

        if not gps_ifd:
            return None

        gps = {GPSTAGS.get(k, k): v for k, v in gps_ifd.items()}

        lat = _dms_to_decimal(gps["GPSLatitude"], gps["GPSLatitudeRef"])
        lng = _dms_to_decimal(gps["GPSLongitude"], gps["GPSLongitudeRef"])
        return (lat, lng)

    except Exception:
        return None


def extract_datetime(file_path: str) -> str | None:
    try:
        img = Image.open(file_path)
        exif_data = img._getexif()
        if exif_data is None:
            return None
        for tag_id, value in exif_data.items():
            if TAGS.get(tag_id) == "DateTimeOriginal" and isinstance(value, str):
                # "2024:01:15 14:30:00" → "2024-01-15T14:30:00"
                return value[:10].replace(":", "-") + "T" + value[11:]
        return None
    except Exception:
        return None


def _dms_to_decimal(dms: tuple, ref: str) -> float:
    degrees = float(dms[0])
    minutes = float(dms[1])
    seconds = float(dms[2])
    decimal = degrees + minutes / 60.0 + seconds / 3600.0
    if ref in ("S", "W"):
        decimal = -decimal
    return decimal

    try:
        img = Image.open(file_path)
        exif_data = img._getexif()
        if exif_data is None:
            return None

        gps_ifd = None
        for tag_id, value in exif_data.items():
            if TAGS.get(tag_id) == "GPSInfo":
                gps_ifd = value
                break

        if not gps_ifd:
            return None

        gps = {GPSTAGS.get(k, k): v for k, v in gps_ifd.items()}

        lat = _dms_to_decimal(gps["GPSLatitude"], gps["GPSLatitudeRef"])
        lng = _dms_to_decimal(gps["GPSLongitude"], gps["GPSLongitudeRef"])
        return (lat, lng)

    except Exception:
        return None


def _dms_to_decimal(dms: tuple, ref: str) -> float:
    degrees = float(dms[0])
    minutes = float(dms[1])
    seconds = float(dms[2])
    decimal = degrees + minutes / 60.0 + seconds / 3600.0
    if ref in ("S", "W"):
        decimal = -decimal
    return decimal
