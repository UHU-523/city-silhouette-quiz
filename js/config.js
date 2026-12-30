// 全局配置（改动后刷新页面生效）
window.APP_CONFIG = {
  // 百度地图「JS API 浏览器类型」AK（开发时填入；上线摘除，官方替换）
  baiduAK: "",

  // 地图初始视野：中国中心
  center: { lng: 104.0, lat: 35.6 },
  zoom: 5,

  // 坐标系：GCJ02（与 cities.js 边界数据一致）
  coordSystem: "gcj02",

  // 玩法规则
  timeLimit: 60,      // 限时（秒）
  baseScore: 10,      // 答对基础分
  comboBonus: 2,      // 每连击一次额外加分
};

// 四档难度（从易到难）
window.DIFFICULTY = {
  beginner: { id: "beginner", label: "入门", desc: "四选一 + 特色提示", mode: "choice" },
  easy:     { id: "easy", label: "字提示", desc: "提示城市名中的一个字", mode: "fill", hint: "char" },
  normal:   { id: "normal", label: "省提示", desc: "提示所在省份", mode: "fill", hint: "province" },
  hard:     { id: "hard", label: "盲猜", desc: "无任何提示", mode: "fill", hint: "none" },
};
