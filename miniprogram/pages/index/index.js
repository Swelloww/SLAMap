const app = getApp()
const { parseExifGps } = require('../../utils/exif')
const { wgs84ToGcj02 } = require('../../utils/coords')

Page({
  data: {
    center: { lat: 35.86166, lng: 104.195397 },
    scale: 5,
    markers: [],
    allPhotos: [],
    showPanel: false,
    pendingFilePath: '',
    pendingLat: '',
    pendingLng: '',
    title: '',
    gpsStatus: '',
    uploading: false,
    selectedPhoto: null,
  },

  onLoad() {
    this.loadPhotos()
  },

  loadPhotos() {
    wx.request({
      url: `${app.globalData.API_BASE}/api/photos`,
      success: ({ data: photos }) => {
        const allPhotos = photos.map(p => ({ ...p, url: `${app.globalData.API_BASE}${p.url}` }))
        this.setData({ allPhotos }, () => this._recomputeMarkers())
      },
      fail: () => wx.showToast({ title: '加载失败，检查网络和 API_BASE', icon: 'none', duration: 3000 }),
    })
  },

  // 基于当前 scale 做网格聚合，scale 每增 1，格子边长缩小一半
  _recomputeMarkers() {
    const { scale, allPhotos } = this.data
    const gridDeg = 5 / Math.pow(2, scale - 5)

    const cells = {}
    allPhotos.forEach(p => {
      const gcj = wgs84ToGcj02(p.lat, p.lng)
      const ck = `${Math.floor(gcj.latitude / gridDeg)}_${Math.floor(gcj.longitude / gridDeg)}`
      if (!cells[ck]) cells[ck] = []
      cells[ck].push({ ...p, glat: gcj.latitude, glng: gcj.longitude })
    })

    const markers = []
    let cid = -1
    Object.values(cells).forEach(group => {
      if (group.length === 1) {
        const p = group[0]
        markers.push({
          id: p.id,
          latitude: p.glat,
          longitude: p.glng,
          title: p.title,
          width: 32,
          height: 32,
          callout: { content: p.title, color: '#333', fontSize: 12, borderRadius: 4, padding: 4, display: 'BYCLICK' },
        })
      } else {
        const lat = group.reduce((s, g) => s + g.glat, 0) / group.length
        const lng = group.reduce((s, g) => s + g.glng, 0) / group.length
        const key = group.length >= 10 ? '9p' : String(group.length)
        markers.push({
          id: cid--,
          latitude: lat,
          longitude: lng,
          iconPath: `/images/cluster_${key}.png`,
          width: 44,
          height: 44,
          anchor: { x: 0.5, y: 0.5 },
        })
      }
    })

    this.setData({ markers })
  },

  // 缩放或平移结束后重新聚合
  onRegionChange(e) {
    if (e.type !== 'end') return
    wx.createMapContext('map', this).getScale({
      success: ({ scale }) => {
        const s = Math.round(scale)
        if (s !== this.data.scale) {
          this.setData({ scale: s }, () => this._recomputeMarkers())
        }
      },
    })
  },

  openPanel() {
    this.setData({ showPanel: true, pendingFilePath: '', pendingLat: '', pendingLng: '', title: '', gpsStatus: '' })
  },

  closePanel() {
    this.setData({ showPanel: false })
  },

  choosePhoto() {
    wx.chooseImage({
      count: 1,
      sizeType: ['original'],
      sourceType: ['album', 'camera'],
      success: ({ tempFilePaths }) => {
        const path = tempFilePaths[0]
        this.setData({ pendingFilePath: path, gpsStatus: 'reading' })
        this._readExif(path)
      },
    })
  },

  _readExif(filePath) {
    wx.getFileSystemManager().readFile({
      filePath,
      success: ({ data }) => {
        console.log('file size:', data.byteLength)
        const gps = parseExifGps(data)
        console.log('gps:', JSON.stringify(gps))
        if (gps) {
          this.setData({
            pendingLat: String(gps.latitude.toFixed(7)),
            pendingLng: String(gps.longitude.toFixed(7)),
            gpsStatus: 'found',
          })
        } else {
          this.setData({ gpsStatus: 'not_found' })
        }
      },
      fail: (err) => {
        console.log('readFile fail:', err)
        this.setData({ gpsStatus: 'not_found' })
      },
    })
  },

  useCurrentLocation() {
    wx.getLocation({
      type: 'wgs84',
      success: ({ latitude, longitude }) => {
        this.setData({
          pendingLat: String(latitude.toFixed(7)),
          pendingLng: String(longitude.toFixed(7)),
        })
        wx.showToast({ title: '已获取当前位置', icon: 'success' })
      },
      fail: () => wx.showToast({ title: '获取位置失败', icon: 'none' }),
    })
  },

  onLatInput(e)   { this.setData({ pendingLat: e.detail.value }) },
  onLngInput(e)   { this.setData({ pendingLng: e.detail.value }) },
  onTitleInput(e) { this.setData({ title: e.detail.value }) },

  uploadPhoto() {
    const { pendingFilePath, pendingLat, pendingLng, title } = this.data
    if (!pendingFilePath) return wx.showToast({ title: '请先选择照片', icon: 'none' })
    if (!pendingLat || !pendingLng) return wx.showToast({ title: '请提供坐标', icon: 'none' })
    this.setData({ uploading: true })
    wx.uploadFile({
      url: `${app.globalData.API_BASE}/api/photos`,
      filePath: pendingFilePath,
      name: 'file',
      formData: { lat: pendingLat, lng: pendingLng, title: title || '' },
      success: ({ statusCode, data: raw }) => {
        const data = JSON.parse(raw)
        if (statusCode === 201) {
          wx.showToast({ title: '上传成功', icon: 'success' })
          const gcj = wgs84ToGcj02(data.lat, data.lng)
          const allPhotos = [...this.data.allPhotos, { ...data, url: `${app.globalData.API_BASE}${data.url}` }]
          this.setData({
            allPhotos,
            center: { lat: gcj.latitude, lng: gcj.longitude },
            scale: 14,
            showPanel: false,
          }, () => this._recomputeMarkers())
        } else {
          wx.showToast({ title: data.detail || '上传失败', icon: 'none' })
        }
      },
      fail: () => wx.showToast({ title: '网络错误', icon: 'none' }),
      complete: () => this.setData({ uploading: false }),
    })
  },

  onMarkerTap(e) {
    const { markerId } = e
    // 聚合点：点击后放大到该区域
    if (markerId < 0) {
      const cm = this.data.markers.find(m => m.id === markerId)
      if (cm) {
        this.setData({
          center: { lat: cm.latitude, lng: cm.longitude },
          scale: Math.min(this.data.scale + 3, 18),
        }, () => this._recomputeMarkers())
      }
      return
    }
    const photo = this.data.allPhotos.find(p => p.id === markerId)
    if (!photo) return
    wx.downloadFile({
      url: photo.url,
      success: ({ tempFilePath, statusCode }) => {
        this.setData({ selectedPhoto: { ...photo, localUrl: statusCode === 200 ? tempFilePath : photo.url } })
      },
      fail: () => this.setData({ selectedPhoto: { ...photo, localUrl: photo.url } }),
    })
  },

  closePopup() {
    this.setData({ selectedPhoto: null })
  },

  deletePhoto() {
    const { selectedPhoto } = this.data
    if (!selectedPhoto) return
    wx.showModal({
      title: '确认删除',
      content: '删除后不可恢复',
      confirmColor: '#c5221f',
      success: ({ confirm }) => {
        if (!confirm) return
        wx.request({
          url: `${app.globalData.API_BASE}/api/photos/${selectedPhoto.id}`,
          method: 'DELETE',
          success: ({ statusCode }) => {
            if (statusCode === 204) {
              const allPhotos = this.data.allPhotos.filter(p => p.id !== selectedPhoto.id)
              this.setData({ allPhotos, selectedPhoto: null }, () => this._recomputeMarkers())
              wx.showToast({ title: '已删除', icon: 'success' })
            } else {
              wx.showToast({ title: '删除失败', icon: 'none' })
            }
          },
          fail: () => wx.showToast({ title: '网络错误', icon: 'none' }),
        })
      },
    })
  },
})
