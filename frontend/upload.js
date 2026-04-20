import exifr from 'https://cdn.jsdelivr.net/npm/exifr/dist/full.esm.js';

document.getElementById('upload-toggle').addEventListener('click', () => {
  document.getElementById('upload-panel').classList.add('open');
});

document.getElementById('panel-close').addEventListener('click', () => {
  document.getElementById('upload-panel').classList.remove('open');
});

document.getElementById('file-input').addEventListener('change', async function () {
  const file = this.files[0];
  if (!file) return;

  // 预览
  const wrap = document.getElementById('preview-wrap');
  const img = document.getElementById('preview-img');
  img.src = URL.createObjectURL(file);
  wrap.hidden = false;

  // 前端直接读 EXIF GPS（文件还在本地，未经任何处理）
  const gpsMsg = document.getElementById('gps-status');
  gpsMsg.textContent = '正在读取 GPS…';
  gpsMsg.className = '';

  try {
    const exif = await exifr.parse(file, ['DateTimeOriginal', 'GPSLatitude', 'GPSLongitude']);
    if (exif?.GPSLatitude != null && exif?.GPSLongitude != null) {
      document.getElementById('lat-input').value = exif.GPSLatitude.toFixed(7);
      document.getElementById('lng-input').value = exif.GPSLongitude.toFixed(7);
      gpsMsg.textContent = `✓ GPS 已读取：${exif.GPSLatitude.toFixed(5)}, ${exif.GPSLongitude.toFixed(5)}`;
      gpsMsg.className = 'success';
    } else {
      document.getElementById('lat-input').value = '';
      document.getElementById('lng-input').value = '';
      gpsMsg.textContent = '未找到 GPS 信息，请手动填写坐标';
      gpsMsg.className = 'warn';
      document.querySelector('details').open = true;
    }
    if (exif?.DateTimeOriginal instanceof Date) {
      document.getElementById('file-input')._takenTime = exif.DateTimeOriginal.toISOString();
    } else {
      document.getElementById('file-input')._takenTime = null;
    }
  } catch {
    gpsMsg.textContent = '读取 EXIF 失败，请手动填写坐标';
    gpsMsg.className = 'warn';
    document.querySelector('details').open = true;
  }
});

document.getElementById('upload-form').addEventListener('submit', async function (e) {
  e.preventDefault();

  const fileInput = document.getElementById('file-input');
  const titleInput = document.getElementById('title-input');
  const latInput = document.getElementById('lat-input');
  const lngInput = document.getElementById('lng-input');
  const btn = document.getElementById('submit-btn');
  const msg = document.getElementById('upload-msg');

  if (!fileInput.files[0]) return;

  const formData = new FormData();
  formData.append('file', fileInput.files[0]);
  if (titleInput.value.trim()) formData.append('title', titleInput.value.trim());
  formData.append('tag', document.getElementById('tag-input').value);
  if (latInput.value) formData.append('lat', latInput.value);
  if (lngInput.value) formData.append('lng', lngInput.value);
  const takenTime = document.getElementById('file-input')._takenTime;
  if (takenTime) formData.append('taken_time', takenTime);

  btn.disabled = true;
  btn.textContent = '上传中…';
  msg.textContent = '';
  msg.className = '';

  try {
    const resp = await fetch('/api/photos', { method: 'POST', body: formData });
    const data = await resp.json();

    if (!resp.ok) {
      msg.textContent = data.detail || '上传失败';
      msg.className = 'error';
      return;
    }

    msg.textContent = `上传成功（坐标来源：${data.gps_source === 'exif' ? 'EXIF' : '手动'}）`;
    msg.className = 'success';

    window.addPhotoMarker(data);
    window.map.setView([data.lat, data.lng], Math.max(window.map.getZoom(), 12));

    this.reset();
    document.getElementById('preview-wrap').hidden = true;
    document.getElementById('preview-img').src = '';
    document.getElementById('gps-status').textContent = '';
    document.querySelector('details').open = false;

  } catch {
    msg.textContent = '网络错误，请重试';
    msg.className = 'error';
  } finally {
    btn.disabled = false;
    btn.textContent = '上传';
  }
});
