// 几何判定：点是否在多边形 / 城市范围内
// 坐标均为 [lng, lat]

// 射线法：判断点是否在单个多边形（环）内
window.pointInPolygon = function (point, ring) {
  const x = point[0], y = point[1];
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
};

// 判断点是否在城市范围内（city.bounds 为 MultiPolygon 结构）
// bounds: [ polygon, ... ]，polygon: [ outerRing, holeRing, ... ]
window.pointInCity = function (point, city) {
  if (!city || !city.bounds) return false;
  for (const poly of city.bounds) {
    if (!poly || !poly.length) continue;
    const outer = poly[0];
    if (!window.pointInPolygon(point, outer)) continue;
    // 检查是否落在内环（洞）里
    let inHole = false;
    for (let i = 1; i < poly.length; i++) {
      if (window.pointInPolygon(point, poly[i])) { inHole = true; break; }
    }
    if (!inHole) return true;
  }
  return false;
};

// 特殊城市的专名映射（自治州/地区/盟/林区/特别行政区等后缀不规范，手动列出）
const SHORT_NAME_MAP = {
  "兴安盟": "兴安", "锡林郭勒盟": "锡林郭勒", "阿拉善盟": "阿拉善",
  "延边朝鲜族自治州": "延边", "大兴安岭地区": "大兴安岭",
  "恩施土家族苗族自治州": "恩施", "神农架林区": "神农架",
  "湘西土家族苗族自治州": "湘西",
  "白沙黎族自治县": "白沙", "昌江黎族自治县": "昌江", "乐东黎族自治县": "乐东",
  "陵水黎族自治县": "陵水", "保亭黎族苗族自治县": "保亭", "琼中黎族苗族自治县": "琼中",
  "阿坝藏族羌族自治州": "阿坝", "甘孜藏族自治州": "甘孜", "凉山彝族自治州": "凉山",
  "黔西南布依族苗族自治州": "黔西南", "黔东南苗族侗族自治州": "黔东南", "黔南布依族苗族自治州": "黔南",
  "楚雄彝族自治州": "楚雄", "红河哈尼族彝族自治州": "红河", "文山壮族苗族自治州": "文山",
  "西双版纳傣族自治州": "西双版纳", "大理白族自治州": "大理", "德宏傣族景颇族自治州": "德宏",
  "怒江傈僳族自治州": "怒江", "迪庆藏族自治州": "迪庆", "阿里地区": "阿里",
  "临夏回族自治州": "临夏", "甘南藏族自治州": "甘南", "海北藏族自治州": "海北",
  "黄南藏族自治州": "黄南", "海南藏族自治州": "海南", "果洛藏族自治州": "果洛",
  "玉树藏族自治州": "玉树", "海西蒙古族藏族自治州": "海西", "昌吉回族自治州": "昌吉",
  "博尔塔拉蒙古自治州": "博尔塔拉", "巴音郭楞蒙古自治州": "巴音郭楞", "阿克苏地区": "阿克苏",
  "克孜勒苏柯尔克孜自治州": "克孜勒苏", "喀什地区": "喀什", "和田地区": "和田",
  "伊犁哈萨克自治州": "伊犁", "塔城地区": "塔城", "阿勒泰地区": "阿勒泰",
  "香港特别行政区": "香港", "澳门特别行政区": "澳门",
};

// 城市专名（映射表优先，其余去掉常见后缀）
window.cityShortName = function (name) {
  const n = String(name || "");
  if (SHORT_NAME_MAP[n]) return SHORT_NAME_MAP[n];
  return n.replace(/(?:市|县|地区|盟|林区|特别行政区)$/, "");
};
