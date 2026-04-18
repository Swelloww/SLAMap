(async function () {
  const { tianditu_api_key: TK } = await fetch('/api/config').then(r => r.json());

  // WGS-84 → GCJ-02（天地图也使用 GCJ-02）
  const PI = Math.PI, A = 6378245.0, EE = 0.00669342162296594323;
  function inChina(lat, lng) { return lng > 72 && lng < 138 && lat > 0.8 && lat < 56; }
  function tLat(x, y) {
    let r = -100 + 2*x + 3*y + 0.2*y*y + 0.1*x*y + 0.2*Math.sqrt(Math.abs(x));
    r += (20*Math.sin(6*x*PI) + 20*Math.sin(2*x*PI)) * 2/3;
    r += (20*Math.sin(y*PI) + 40*Math.sin(y/3*PI)) * 2/3;
    r += (160*Math.sin(y/12*PI) + 320*Math.sin(y*PI/30)) * 2/3;
    return r;
  }
  function tLng(x, y) {
    let r = 300 + x + 2*y + 0.1*x*x + 0.1*x*y + 0.1*Math.sqrt(Math.abs(x));
    r += (20*Math.sin(6*x*PI) + 20*Math.sin(2*x*PI)) * 2/3;
    r += (20*Math.sin(x*PI) + 40*Math.sin(x/3*PI)) * 2/3;
    r += (150*Math.sin(x/12*PI) + 300*Math.sin(x/30*PI)) * 2/3;
    return r;
  }
  function wgs84ToGcj02(lat, lng) {
    if (!inChina(lat, lng)) return [lat, lng];
    let dlat = tLat(lng-105, lat-35), dlng = tLng(lng-105, lat-35);
    const rad = lat/180*PI, s = Math.sin(rad);
    const m = 1 - EE*s*s, sq = Math.sqrt(m);
    dlat = dlat*180 / ((A*(1-EE))/(m*sq) * PI);
    dlng = dlng*180 / (A/sq * Math.cos(rad) * PI);
    return [lat+dlat, lng+dlng];
  }

  function tileUrl(layer) {
    return (
      `https://t{s}.tianditu.gov.cn/${layer}_w/wmts` +
      `?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0` +
      `&LAYER=${layer}&STYLE=default&TILEMATRIXSET=w` +
      `&FORMAT=tiles&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&tk=${TK}`
    );
  }

  const map = L.map('map').setView([35.86166, 104.195397], 5);
  window.map = map;

  L.tileLayer(tileUrl('vec'), {
    subdomains: ['0','1','2','3','4','5','6','7'],
    maxZoom: 18,
    attribution: '© <a href="https://www.tianditu.gov.cn" target="_blank">天地图</a>',
  }).addTo(map);

  L.tileLayer(tileUrl('cva'), {
    subdomains: ['0','1','2','3','4','5','6','7'],
    maxZoom: 18,
  }).addTo(map);

  const clusterGroup = L.markerClusterGroup({ maxClusterRadius: 60 });
  map.addLayer(clusterGroup);
  window.clusterGroup = clusterGroup;

  const markerMap = {};
  window.markerMap = markerMap;

  const photos = await fetch('/api/photos').then(r => r.json());
  photos.forEach(addPhotoMarker);
  window.addPhotoMarker = addPhotoMarker;

  function addPhotoMarker(photo) {
    const [lat, lng] = wgs84ToGcj02(photo.lat, photo.lng);
    const date = photo.upload_time ? photo.upload_time.slice(0, 10) : '';
    const popup = L.popup({ maxWidth: 240 }).setContent(`
      <div class="photo-popup">
        <img src="${photo.url}" alt="${escapeHtml(photo.title)}" loading="lazy">
        <div class="popup-title">${escapeHtml(photo.title)}</div>
        <div class="popup-date">${date}</div>
        <a class="popup-link" href="${photo.url}" target="_blank">查看原图</a>
        <div class="popup-coords">${photo.lat.toFixed(5)}, ${photo.lng.toFixed(5)}</div>
        <button class="popup-delete" onclick="deletePhoto(${photo.id})">删除</button>
      </div>
    `);
    const marker = L.marker([lat, lng]).bindPopup(popup);
    clusterGroup.addLayer(marker);
    markerMap[photo.id] = marker;
  }

  window.deletePhoto = async function(id) {
    if (!confirm('确认删除这张照片？')) return;
    const res = await fetch(`/api/photos/${id}`, { method: 'DELETE' });
    if (res.ok) {
      const marker = markerMap[id];
      if (marker) { clusterGroup.removeLayer(marker); delete markerMap[id]; }
    } else {
      alert('删除失败');
    }
  };

  function escapeHtml(str) {
    return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  }
})();
