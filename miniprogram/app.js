App({
  globalData: {
    // 开发时改为本机局域网 IP，手机和电脑需在同一 WiFi
    // 查看方法：ip addr | grep 192.168  或  ifconfig
    API_BASE: 'http://192.168.1.102:8000'
  }
})
