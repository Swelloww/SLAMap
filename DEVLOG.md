# 开发日志 · 2026-04-17

## 项目概述

照片地图 Web 应用 + 微信小程序。在地图上标记拍摄地点，上传照片后自动出现标记点，点击查看原图。

---

## 技术选型

| 模块 | 方案 |
|------|------|
| 地图底图 | 天地图（Tianditu）WMTS 瓦片 |
| 前端 | 纯 HTML + Leaflet.js + 原生 JS |
| 后端 | Python FastAPI + SQLite |
| EXIF 读取 | 后端 Pillow；前端 exifr（浏览器）/ 自写解析器（小程序）|
| 坐标系 | 存储 WGS-84，展示时转换为 GCJ-02 |
| Python 环境 | conda，环境名 `slam` |

---

## Phase 1 · 基础框架

### 目录结构

```
slam/
├── backend/
│   ├── main.py        # FastAPI 路由
│   ├── database.py    # SQLite CRUD
│   ├── exif_utils.py  # EXIF GPS 提取
│   └── config.py      # 环境变量配置
├── frontend/
│   ├── index.html
│   ├── map.js         # 地图初始化 + 标记点
│   ├── upload.js      # 上传面板（Phase 2）
│   └── style.css
├── miniprogram/       # 微信小程序（Phase 3）
└── requirements.txt
```

### 后端 API

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/config` | 返回天地图 API Key |
| GET | `/api/photos` | 列出所有照片 |
| POST | `/api/photos` | 上传照片（EXIF GPS 或手动坐标）|
| DELETE | `/api/photos/{id}` | 删除照片 |

GPS 优先级：EXIF → 手动传入 lat/lng → HTTP 422

### 启动命令

```bash
conda activate slam
export TIANDITU_API_KEY="..."
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

---

## 踩坑记录

### 1. `uploads/` 目录不存在导致启动失败

**现象**：`RuntimeError: Directory '...uploads' does not exist`

**原因**：`StaticFiles` 在模块加载时执行，此时 `startup` 事件里的 `os.makedirs` 还没跑。

**修复**：将 `os.makedirs(config.UPLOAD_DIR, exist_ok=True)` 提前到模块级别（`app = FastAPI()` 之后）。

---

### 2. 浏览器 OpaqueResponseBlocking 阻止瓦片加载

**现象**：地图空白，控制台报 `OpaqueResponseBlocking`。

**原因**：天地图返回 403 JSON（鉴权失败），浏览器将非图片类型响应标记为 opaque 并阻止。

**过程**：
- 尝试后端瓦片代理（httpx）→ 遇到 SOCKS 代理问题
- 加 `trust_env=False` 绕过系统代理 → 还是 403
- 天地图报错 `301020`（sk 码错误）：尝试多种 sk 计算公式（`MD5(tk+t)`，毫秒时间戳，反转顺序）均无效
- 改白名单为"无限制"后错误变为 `301018`（key 类型不支持）
- 发现问题根源：控制台"安全密钥"开关与白名单配置冲突

**最终修复**：
1. 天地图控制台关闭"安全密钥"验证
2. 白名单设为"无限制"
3. 回退为浏览器直接请求天地图（去掉后端代理），CORS 问题消失

---

### 3. 手机照片读不到 GPS

**现象**：后端 Pillow EXIF 提取返回 None。

**原因**：照片经微信传输后 EXIF 信息（包括 GPS）被自动抹除。

**修复**：在前端选文件后立即用 `exifr` 库读取本地文件的 EXIF（文件未上传前，数据完整）。GPS 坐标自动填入表单字段随 `multipart/form-data` 一起上传，后端 EXIF 提取失败时使用表单字段的坐标作为备用。

---

### 4. 坐标系偏移

**现象**：标记点与实际位置偏移 50–500m。

**原因**：
- EXIF GPS 使用 WGS-84（国际标准）
- 天地图、腾讯地图均使用 GCJ-02（国测局坐标，中国法规要求）
- 两者存在非线性偏移

**修复**：数据库继续存储 WGS-84（保持原始精度），前端（网页版 + 小程序）展示时统一执行 WGS-84 → GCJ-02 转换。

---

## Phase 2 · 网页前端上传 UI

- 右上角蓝色 **＋** 按钮，点击打开右侧滑出面板
- 选图后立即用 `exifr`（CDN ES Module）读取 GPS
  - 找到 GPS：绿色提示，坐标自动填入
  - 未找到：橙色提示，手动坐标栏自动展开
- 上传成功后无需刷新，地图直接新增标记并跳转到该位置

---

## Phase 3 · 微信小程序

### 文件结构

```
miniprogram/
├── app.js               # 全局 API_BASE（改为局域网 IP）
├── app.json             # 页面注册 + 权限声明
├── pages/index/
│   ├── index.js         # 地图 + 上传逻辑
│   ├── index.wxml       # UI 模板
│   └── index.wxss       # 样式
└── utils/
    ├── coords.js        # WGS-84 → GCJ-02 转换
    └── exif.js          # 自写 JPEG EXIF GPS 解析器（ArrayBuffer）
```

### 上传流程

1. 点击悬浮 **＋** 按钮 → 底部面板滑出
2. 选照片（相册或相机）→ 读前 128KB 解析 EXIF GPS
3. GPS 找到：自动填入坐标；未找到：可用"当前位置"或手动输入
4. 上传 → 成功后地图新增标记，跳转到对应位置

### 注意事项

- `app.js` 中 `API_BASE` 需改为本机局域网 IP（`ip addr | grep 192.168`）
- 微信开发者工具 → 详情 → 勾选"不校验合法域名"（本地开发）
- 微信小程序 `<map>` 使用腾讯地图（GCJ-02），`coords.js` 负责坐标转换

---

## 待完成

- [ ] Phase 3（已规划）：`<input capture="environment">` 直接调起手机相机
- [ ] 照片缩略图生成（Pillow `thumbnail()`），加快 popup 加载速度
- [ ] 小程序发布：备案域名 + HTTPS + 微信公众平台配置
