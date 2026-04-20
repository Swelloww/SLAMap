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

  function buildClusterIcon(cluster) {
    const counts = {};
    cluster.getAllChildMarkers().forEach(m => {
      const tag = (m._photoData && m._photoData.tag) || '风景';
      counts[tag] = (counts[tag] || 0) + 1;
    });
    const total = Object.values(counts).reduce((a, b) => a + b, 0);
    const tags = Object.keys(counts);
    const r = 20, cx = 24, cy = 24, size = 48;

    let svgParts = '';
    if (tags.length === 1) {
      svgParts = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${TAG_COLORS[tags[0]] || '#888'}"/>`;
    } else {
      let startAngle = -Math.PI / 2;
      tags.forEach(tag => {
        const slice = (counts[tag] / total) * 2 * Math.PI;
        const endAngle = startAngle + slice;
        const x1 = cx + r * Math.cos(startAngle);
        const y1 = cy + r * Math.sin(startAngle);
        const x2 = cx + r * Math.cos(endAngle);
        const y2 = cy + r * Math.sin(endAngle);
        const large = slice > Math.PI ? 1 : 0;
        svgParts += `<path d="M${cx},${cy} L${x1},${y1} A${r},${r} 0 ${large},1 ${x2},${y2} Z" fill="${TAG_COLORS[tag] || '#888'}"/>`;
        startAngle = endAngle;
      });
    }

    const html = `<svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 2px 4px rgba(0,0,0,.35))">
      ${svgParts}
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="white" stroke-width="2"/>
      <circle cx="${cx}" cy="${cy}" r="11" fill="white"/>
      <text x="${cx}" y="${cy}" text-anchor="middle" dominant-baseline="central" font-size="10" font-weight="600" fill="#333" font-family="sans-serif">${total}</text>
    </svg>`;

    return L.divIcon({ className: '', html, iconSize: [size, size], iconAnchor: [cx, cy] });
  }

  const clusterGroup = L.markerClusterGroup({ maxClusterRadius: 60, iconCreateFunction: buildClusterIcon });
  map.addLayer(clusterGroup);
  window.clusterGroup = clusterGroup;

  const markerMap = {};
  window.markerMap = markerMap;

  const TAG_COLORS = { '风景': '#4caf50', '人物': '#1a73e8', '街拍': '#ff9800' };
  function createTagIcon(tag) {
    const color = TAG_COLORS[tag] || '#888';
    return L.divIcon({
      className: '',
      html: `<div style="width:22px;height:28px;position:relative">
        <svg viewBox="0 0 22 28" xmlns="http://www.w3.org/2000/svg" style="width:22px;height:28px;filter:drop-shadow(0 2px 3px rgba(0,0,0,.4))">
          <path d="M11 0C4.9 0 0 4.9 0 11c0 7.7 11 17 11 17s11-9.3 11-17c0-6.1-4.9-11-11-11z" fill="${color}"/>
          <circle cx="11" cy="11" r="4.5" fill="white" opacity="0.9"/>
        </svg>
      </div>`,
      iconSize: [22, 28],
      iconAnchor: [11, 28],
      popupAnchor: [0, -28],
    });
  }

  const activeFilters = new Set(['风景', '人物', '街拍']);
  document.querySelectorAll('.tag-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const tag = btn.dataset.tag;
      if (activeFilters.has(tag)) {
        activeFilters.delete(tag);
        btn.classList.remove('active');
      } else {
        activeFilters.add(tag);
        btn.classList.add('active');
      }
      Object.values(markerMap).forEach(m => {
        const t = m._photoData.tag || '风景';
        if (activeFilters.has(t)) clusterGroup.addLayer(m);
        else clusterGroup.removeLayer(m);
      });
    });
  });

  const photos = await fetch('/api/photos').then(r => r.json());
  photos.forEach(addPhotoMarker);
  window.addPhotoMarker = addPhotoMarker;

  function buildPopupContent(photo) {
    const t = photo.taken_time
      ? '拍摄于 ' + photo.taken_time.slice(0, 16).replace('T', ' ')
      : (photo.upload_time ? '上传于 ' + photo.upload_time.slice(0, 10) : '');
    const notes = photo.notes || '';
    const tag = photo.tag || '风景';
    const tagColor = TAG_COLORS[tag] || '#888';
    const tagOptions = ['风景', '人物', '街拍'].map(v =>
      `<option value="${v}"${v === tag ? ' selected' : ''}>${v}</option>`
    ).join('');
    return `
      <div class="photo-popup">
        <img src="${photo.url}" class="popup-img" alt="${escapeHtml(photo.title)}" loading="lazy">
        <div class="popup-body">
          <div class="popup-title-row">
            <div class="popup-title" id="pt-${photo.id}">${escapeHtml(photo.title)}</div>
            <span class="popup-tag-badge" id="ptb-${photo.id}" style="background:${tagColor}" onclick="startEditTag(${photo.id})">${tag}</span>
          </div>
          <div class="popup-edit-row" id="pe-${photo.id}">
            <input class="popup-edit-input" id="pi-${photo.id}" value="${escapeHtml(photo.title)}"
              onkeydown="if(event.key==='Enter')saveTitle(${photo.id});if(event.key==='Escape')cancelEditTitle(${photo.id})">
            <div class="popup-edit-actions">
              <button class="popup-edit-save" onclick="saveTitle(${photo.id})">保存</button>
              <button class="popup-edit-cancel" onclick="cancelEditTitle(${photo.id})">取消</button>
            </div>
          </div>
          <div class="popup-tag-edit" id="pte-${photo.id}">
            <select class="popup-tag-select" id="pts-${photo.id}">${tagOptions}</select>
            <div class="popup-edit-actions">
              <button class="popup-edit-save" onclick="saveTag(${photo.id})">保存</button>
              <button class="popup-edit-cancel" onclick="cancelEditTag(${photo.id})">取消</button>
            </div>
          </div>
          <div class="popup-notes-view" id="pnv-${photo.id}" onclick="startEditNotes(${photo.id})">
            ${notes ? escapeHtml(notes) : '<span class="popup-notes-placeholder">点击添加注释…</span>'}
          </div>
          <div class="popup-notes-edit" id="pne-${photo.id}">
            <textarea class="popup-notes-input" id="pni-${photo.id}">${escapeHtml(notes)}</textarea>
            <div class="popup-edit-actions">
              <button class="popup-edit-save" onclick="saveNotes(${photo.id})">保存</button>
              <button class="popup-edit-cancel" onclick="cancelEditNotes(${photo.id})">取消</button>
            </div>
          </div>
          <div class="popup-meta">
            <span class="popup-date">${t}</span>
            <a class="popup-link" href="${photo.url}" target="_blank">查看原图 →</a>
          </div>
          <div class="popup-coords">${photo.lat.toFixed(5)}, ${photo.lng.toFixed(5)}</div>
        </div>
        <div class="popup-divider"></div>
        <div class="popup-actions">
          <button class="popup-edit-btn" onclick="startEditTitle(${photo.id})">编辑名称</button>
          <button class="popup-delete" onclick="deletePhoto(${photo.id})">删除</button>
        </div>
      </div>
    `;
  }

  function addPhotoMarker(photo) {
    const [lat, lng] = wgs84ToGcj02(photo.lat, photo.lng);
    const marker = L.marker([lat, lng], { icon: createTagIcon(photo.tag || '风景') });
    marker._photoData = { ...photo };
    markerMap[photo.id] = marker;
    const popup = L.popup({ maxWidth: 280, className: 'photo-popup-wrap' })
      .setContent(buildPopupContent(photo));
    clusterGroup.addLayer(marker.bindPopup(popup));
  }

  window.startEditTitle = function(id) {
    document.getElementById(`pt-${id}`).style.display = 'none';
    const row = document.getElementById(`pe-${id}`);
    row.style.display = 'flex';
    document.getElementById(`pi-${id}`).focus();
  };
  window.cancelEditTitle = function(id) {
    document.getElementById(`pt-${id}`).style.display = '';
    document.getElementById(`pe-${id}`).style.display = 'none';
  };
  window.saveTitle = async function(id) {
    const newTitle = document.getElementById(`pi-${id}`).value.trim();
    if (!newTitle) return;
    const form = new FormData();
    form.append('title', newTitle);
    const res = await fetch(`/api/photos/${id}`, { method: 'PATCH', body: form });
    if (!res.ok) { alert('保存失败'); return; }
    const data = await res.json();
    const marker = markerMap[id];
    marker._photoData.title = data.title;
    marker.getPopup().setContent(buildPopupContent(marker._photoData));
    cancelEditTitle(id);
  };

  window.startEditNotes = function(id) {
    document.getElementById(`pnv-${id}`).style.display = 'none';
    document.getElementById(`pne-${id}`).style.display = 'block';
    document.getElementById(`pni-${id}`).focus();
  };
  window.cancelEditNotes = function(id) {
    document.getElementById(`pnv-${id}`).style.display = '';
    document.getElementById(`pne-${id}`).style.display = 'none';
  };
  window.saveNotes = async function(id) {
    const notes = document.getElementById(`pni-${id}`).value;
    const form = new FormData();
    form.append('notes', notes);
    const res = await fetch(`/api/photos/${id}`, { method: 'PATCH', body: form });
    if (!res.ok) { alert('保存失败'); return; }
    const data = await res.json();
    const marker = markerMap[id];
    marker._photoData.notes = data.notes;
    marker.getPopup().setContent(buildPopupContent(marker._photoData));
    cancelEditNotes(id);
  };

  window.startEditTag = function(id) {
    document.getElementById(`ptb-${id}`).style.display = 'none';
    document.getElementById(`pte-${id}`).style.display = 'block';
  };
  window.cancelEditTag = function(id) {
    document.getElementById(`ptb-${id}`).style.display = '';
    document.getElementById(`pte-${id}`).style.display = 'none';
  };
  window.saveTag = async function(id) {
    const newTag = document.getElementById(`pts-${id}`).value;
    const form = new FormData();
    form.append('tag', newTag);
    const res = await fetch(`/api/photos/${id}`, { method: 'PATCH', body: form });
    if (!res.ok) { alert('保存失败'); return; }
    const data = await res.json();
    const marker = markerMap[id];
    marker._photoData.tag = data.tag;
    marker.setIcon(createTagIcon(data.tag));
    marker.getPopup().setContent(buildPopupContent(marker._photoData));
  };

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
