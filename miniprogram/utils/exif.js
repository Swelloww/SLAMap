/**
 * 从 JPEG ArrayBuffer 中提取 GPS 坐标（WGS-84）
 * 只读前 128KB，足够覆盖 EXIF 段
 */

function parseExifGps(buffer) {
  const view = new DataView(buffer)
  if (view.byteLength < 4) return null
  if (view.getUint16(0, false) !== 0xFFD8) return null // not JPEG

  let offset = 2
  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xFF) break
    const marker = view.getUint8(offset + 1)
    if (marker === 0xDA) break // Start of Scan — no more metadata

    const segLen = view.getUint16(offset + 2, false)

    if (marker === 0xE1) { // APP1
      const result = _tryParseApp1(view, offset + 4, segLen - 2)
      if (result) return result
    }

    offset += 2 + segLen
  }
  return null
}

function _tryParseApp1(view, start, len) {
  if (start + 6 > view.byteLength) return null
  // Check "Exif\0\0"
  const magic = String.fromCharCode(
    view.getUint8(start), view.getUint8(start + 1),
    view.getUint8(start + 2), view.getUint8(start + 3)
  )
  if (magic !== 'Exif') return null

  const tiff = start + 6
  if (tiff + 8 > view.byteLength) return null

  const byteOrder = view.getUint16(tiff, false)
  const le = byteOrder === 0x4949

  const ifd0Off = view.getUint32(tiff + 4, le)
  const ifd0Abs = tiff + ifd0Off
  if (ifd0Abs + 2 > view.byteLength) return null

  const numEntries = view.getUint16(ifd0Abs, le)
  let gpsIfdOff = null

  for (let i = 0; i < numEntries; i++) {
    const e = ifd0Abs + 2 + i * 12
    if (e + 12 > view.byteLength) break
    if (view.getUint16(e, le) === 0x8825) {
      gpsIfdOff = view.getUint32(e + 8, le)
      break
    }
  }
  if (gpsIfdOff === null) return null

  const gpsAbs = tiff + gpsIfdOff
  if (gpsAbs + 2 > view.byteLength) return null

  const numGps = view.getUint16(gpsAbs, le)
  const gps = {}

  for (let i = 0; i < numGps; i++) {
    const e = gpsAbs + 2 + i * 12
    if (e + 12 > view.byteLength) break
    const tag = view.getUint16(e, le)

    if (tag === 1 || tag === 3) { // LatRef / LngRef
      gps[tag] = String.fromCharCode(view.getUint8(e + 8))
    } else if (tag === 2 || tag === 4) { // Latitude / Longitude
      const valOff = tiff + view.getUint32(e + 8, le)
      if (valOff + 24 > view.byteLength) continue
      const deg = view.getUint32(valOff, le) / view.getUint32(valOff + 4, le)
      const min = view.getUint32(valOff + 8, le) / view.getUint32(valOff + 12, le)
      const sec = view.getUint32(valOff + 16, le) / view.getUint32(valOff + 20, le)
      gps[tag] = deg + min / 60 + sec / 3600
    }
  }

  if (gps[2] == null || gps[4] == null) return null
  return {
    latitude:  gps[1] === 'S' ? -gps[2] : gps[2],
    longitude: gps[3] === 'W' ? -gps[4] : gps[4]
  }
}

module.exports = { parseExifGps }
