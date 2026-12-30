// 城影猜猜 · 游戏主逻辑
(function () {
  "use strict";
  const cfg = window.APP_CONFIG;
  const $ = (id) => document.getElementById(id);

  // DOM
  const silhouetteCanvas = $("silhouetteCanvas");
  const hintBox = $("hintBox");
  const cityInput = $("cityInput");
  const confirmBtn = $("confirmBtn");
  const timeLeftEl = $("timeLeft");
  const scoreNowEl = $("scoreNow");
  const comboNowEl = $("comboNow");
  const startOverlay = $("startOverlay");
  const startBtn = $("startBtn");
  const finalOverlay = $("finalOverlay");
  const finalScoreEl = $("finalScore");
  const finalCorrectEl = $("finalCorrect");
  const finalComboEl = $("finalCombo");
  const bestScoreEl = $("bestScore");
  const finalLabel = $("finalLabel");
  const replayBtn = $("replayBtn");
  const closeBtn = $("closeBtn");
  const skipBtn = $("skipBtn");
  const finalReview = $("finalReview");
  const finalWrongList = $("finalWrongList");
  const choicePanel = $("choicePanel");
  const tagHint = $("tagHint");
  const choiceGrid = $("choiceGrid");
  const inputPanel = document.querySelector(".input-panel");
  const guideOverlay = $("guideOverlay");
  const guideBubble = $("guideBubble");
  const guideStep = $("guideStep");
  const guideText = $("guideText");
  const guideSkip = $("guideSkip");
  const guideNext = $("guideNext");
  const correctToast = $("correctToast");
  const reviewReturnBtn = $("reviewReturnBtn");
  const answerInfoPanel = $("answerInfoPanel");
  const answerInfoName = $("answerInfoName");
  const answerInfoSlogan = $("answerInfoSlogan");
  const gameLayout = document.querySelector(".game-layout");
  const hudBar = document.querySelector(".hud");
  const mapOverlay = $("mapOverlay");

  // 状态
  let map = null;
  let currentCity = null;
  let difficulty = "beginner";
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let correctCount = 0;
  let timeLeft = cfg.timeLimit;
  let timer = null;
  let playing = false;
  let selectedPoint = null; // 地图选点（未确认）
  let pickMarker = null;
  let pickIcon = null;
  const answerOverlays = []; // 答对时地图上的边界/中心/名称覆盖物
  const usedCities = new Set();
  const historyList = []; // 所有遇到的题 {index, name, province, status: correct|wrong|skip}
  const BEST_KEY = "chengying_best_score";

  // ---------- 剪影绘制 ----------
  function drawSilhouette(city) {
    const canvas = silhouetteCanvas;
    const dpr = window.devicePixelRatio || 1;
    const size = 360;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + "px";
    canvas.style.height = size + "px";
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);

    // 背景
    ctx.fillStyle = "#120b2e";
    ctx.fillRect(0, 0, size, size);

    // 收集外环
    const rings = [];
    for (const poly of city.bounds) {
      if (poly && poly.length && poly[0]) rings.push(poly[0]);
    }
    if (!rings.length) return;

    // bbox
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    rings.forEach((ring) => ring.forEach((pt) => {
      if (pt[0] < minX) minX = pt[0];
      if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1];
      if (pt[1] > maxY) maxY = pt[1];
    }));

    // 映射到画布（保持纵横比、居中、留边距）
    const pad = 24;
    const availW = size - pad * 2, availH = size - pad * 2;
    const scale = Math.min(availW / (maxX - minX), availH / (maxY - minY));
    const drawW = (maxX - minX) * scale;
    const drawH = (maxY - minY) * scale;
    const offX = (size - drawW) / 2 - minX * scale;
    const offY = (size - drawH) / 2 - minY * scale;

    const toPx = (pt) => [pt[0] * scale + offX, size - (pt[1] * scale + offY)];

    // 绘制剪影（城市轮廓填充主题色）
    ctx.beginPath();
    rings.forEach((ring) => {
      ring.forEach((pt, i) => {
        const [x, y] = toPx(pt);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.closePath();
    });
    // 蓝紫渐变填充 + 霓虹描边
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#6366f1");
    grad.addColorStop(1, "#a855f7");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = "#8b5cf6";
    ctx.shadowBlur = 16;
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  // ---------- 提示 ----------
  function renderHint(city) {
    const mode = window.DIFFICULTY[difficulty];
    if (mode.hint === "none") {
      hintBox.hidden = true;
      hintBox.textContent = "";
      return;
    }
    if (mode.hint === "province") {
      hintBox.textContent = "省份：" + city.province;
    } else if (mode.hint === "char") {
      const short = window.cityShortName(city.name);
      const chars = Array.from(short);
      const ch = chars[Math.floor(Math.random() * chars.length)];
      hintBox.textContent = "提示字：" + ch;
    }
    hintBox.hidden = false;
  }

  // ---------- HUD ----------
  function renderHud() {
    timeLeftEl.textContent = timeLeft;
    scoreNowEl.textContent = score;
    comboNowEl.textContent = combo;
  }

  // ---------- 出题 ----------
  function nextCity() {
    let pool = window.CITIES.filter((c) => !usedCities.has(c.name));
    if (!pool.length) { usedCities.clear(); pool = window.CITIES.slice(); }
    const idx = Math.floor(Math.random() * pool.length);
    currentCity = pool[idx];
    usedCities.add(currentCity.name);
    historyList.push({ index: historyList.length + 1, name: currentCity.name, province: currentCity.province, status: "wrong" });
    selectedPoint = null;
    clearPickMarker();
    clearAnswerOverlays();
    drawSilhouette(currentCity);
    renderHint(currentCity);
    setupMode(currentCity);
    cityInput.value = "";
    cityInput.focus();
  }

  // ---------- 四选一（入门模式） ----------
  function setupMode(city) {
    const mode = window.DIFFICULTY[difficulty].mode;
    if (mode === "choice") {
      inputPanel.style.display = "none";
      choicePanel.hidden = false;
      hintBox.hidden = true;
      renderTagHint(city);
      renderChoices(city);
    } else {
      inputPanel.style.display = "";
      choicePanel.hidden = true;
    }
  }
  function renderTagHint(city) {
    const tag = window.CITY_TAGS && window.CITY_TAGS[city.name];
    tagHint.textContent = tag ? ("美食：" + tag.food + "  ·  景点：" + tag.sight) : "";
  }
  function renderChoices(city) {
    const names = [city.name];
    const pool = window.CITIES.filter((c) => c.name !== city.name);
    while (names.length < 4) {
      const idx = Math.floor(Math.random() * pool.length);
      names.push(pool.splice(idx, 1)[0].name);
    }
    for (let i = names.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [names[i], names[j]] = [names[j], names[i]];
    }
    choiceGrid.innerHTML = "";
    names.forEach((n) => {
      const btn = document.createElement("button");
      btn.className = "choice-btn";
      btn.type = "button";
      btn.textContent = n;
      btn.addEventListener("click", () => handleChoice(btn, n));
      choiceGrid.appendChild(btn);
    });
  }
  function handleChoice(btn, name) {
    if (!playing || !currentCity) return;
    if (name === currentCity.name) {
      handleCorrect();
    } else {
      btn.classList.add("wrong-choice");
      handleWrong("选错了，再试一次");
    }
  }

  // ---------- 判定 ----------
  function handleCorrect() {
    combo += 1;
    if (combo > maxCombo) maxCombo = combo;
    const gained = cfg.baseScore + (combo - 1) * cfg.comboBonus;
    score += gained;
    correctCount += 1;
    const last = historyList[historyList.length - 1];
    if (last && last.name === currentCity.name) last.status = "correct";
    renderHud();
    flashInput(true);
    showCorrectToast(gained);
    drawAnswerOnMap(currentCity);
    setTimeout(nextCity, 1200); // 延迟跳题，展示答案位置与边界
  }
  function showCorrectToast(gained) {
    correctToast.textContent = "正确！+" + gained;
    correctToast.hidden = false;
    correctToast.classList.remove("pop");
    void correctToast.offsetWidth;
    correctToast.classList.add("pop");
    setTimeout(() => { correctToast.hidden = true; }, 650);
  }
  function handleWrong(msg) {
    combo = 0;
    renderHud();
    selectedPoint = null;
    clearPickMarker();
    flashInput(false);
    cityInput.placeholder = msg || "再试一次";
    cityInput.value = "";
    cityInput.focus();
  }
  function skipCity() {
    if (!playing || !currentCity) return;
    const last = historyList[historyList.length - 1];
    if (last && last.name === currentCity.name) last.status = "skip";
    nextCity();
  }
  function flashInput(ok) {
    cityInput.classList.remove("ok", "wrong");
    void cityInput.offsetWidth;
    cityInput.classList.add(ok ? "ok" : "wrong");
  }

  // 统一判定（确定按钮）：优先填空，否则地图选点
  function submitAnswer() {
    if (!playing || !currentCity) return;
    const got = cityInput.value.trim();
    if (got) {
      const expectShort = window.cityShortName(currentCity.name);
      const gotShort = window.cityShortName(got);
      const prefixMatch = gotShort.length >= 2 && expectShort.startsWith(gotShort);
      if (gotShort === expectShort || got === currentCity.name || prefixMatch) {
        handleCorrect();
      } else {
        handleWrong("不是「" + got + "」，再想想");
      }
    } else if (selectedPoint) {
      if (window.pointInCity(selectedPoint, currentCity)) {
        handleCorrect();
      } else {
        handleWrong("点错了位置，再试试");
      }
    }
  }

  // 地图点击：放置选点（不判定，等确认）
  function handleMapClick(p) {
    if (!playing || !currentCity) return;
    selectedPoint = [p.lng, p.lat];
    updatePickMarker(p);
  }
  function updatePickMarker(p) {
    if (!map) return;
    const point = new BMap.Point(p.lng, p.lat);
    if (pickMarker) {
      try { pickMarker.setPosition(point); } catch (e) {}
    } else {
      try {
        if (!pickIcon) pickIcon = new BMap.Icon(BLUE_PIN_SVG, new BMap.Size(30, 38), { anchor: new BMap.Size(15, 38) });
        pickMarker = new BMap.Marker(point, { icon: pickIcon });
      } catch (e) {
        pickMarker = new BMap.Marker(point);
      }
      map.addOverlay(pickMarker);
    }
  }
  function clearPickMarker() {
    if (pickMarker && map) { try { map.removeOverlay(pickMarker); } catch (e) {} }
    pickMarker = null;
  }

  // 答对时在地图上展示答案（行政中心 + 边界 + 名称）
  function drawAnswerOnMap(city) {
    if (!map || !city) return;
    clearAnswerOverlays();
    try {
      city.bounds.forEach((poly) => {
        if (!poly || !poly[0] || poly[0].length < 3) return;
        const pts = poly[0].map((pt) => new BMap.Point(pt[0], pt[1]));
        const polygon = new BMap.Polygon(pts, {
          strokeColor: "#22d3ee", strokeWeight: 2, strokeOpacity: 0.9,
          fillColor: "#8b5cf6", fillOpacity: 0.22,
        });
        map.addOverlay(polygon);
        answerOverlays.push(polygon);
      });
      const center = new BMap.Point(city.center[0], city.center[1]);
      const marker = new BMap.Marker(center);
      map.addOverlay(marker);
      answerOverlays.push(marker);
      const label = new BMap.Label(city.name, { position: center, offset: new BMap.Size(16, -32) });
      label.setStyle({
        color: "#fff", fontSize: "13px", padding: "4px 10px",
        backgroundColor: "rgba(124, 58, 237, 0.92)", border: "1px solid #22d3ee",
        borderRadius: "6px", whiteSpace: "nowrap",
      });
      map.addOverlay(label);
      answerOverlays.push(label);
      map.panTo(center);
    } catch (e) {
      console.warn("绘制答案失败：", e);
    }
  }
  function clearAnswerOverlays() {
    if (!map) return;
    answerOverlays.forEach((o) => { try { map.removeOverlay(o); } catch (e) {} });
    answerOverlays.length = 0;
  }

  // ---------- 计时 ----------
  function startTimer() {
    clearInterval(timer);
    timer = setInterval(() => {
      timeLeft -= 1;
      renderHud();
      if (timeLeft <= 0) { finishGame(); }
    }, 1000);
  }
  function finishGame() {
    playing = false;
    clearInterval(timer);
    clearPickMarker();
    clearAnswerOverlays();
    const best = getBest();
    if (score > best) saveBest(score);
    finalScoreEl.textContent = score;
    finalCorrectEl.textContent = correctCount;
    finalComboEl.textContent = maxCombo;
    bestScoreEl.textContent = Math.max(score, best);
    finalLabel.textContent = score >= 100 ? "太强了！" : "时间到";
    // 复盘：列出所有题目，状态着色
    finalWrongList.innerHTML = "";
    if (historyList.length) {
      finalReview.hidden = false;
      historyList.forEach((h) => {
        const li = document.createElement("li");
        li.className = "review-item " + h.status;
        const statusText = h.status === "correct" ? "✓" : h.status === "skip" ? "跳" : "✗";
        li.innerHTML =
          '<span class="rw-index">' + h.index + '</span>' +
          '<span class="rw-name">' + h.name + '</span>' +
          '<span class="rw-prov">' + h.province + '</span>' +
          '<span class="rw-status">' + statusText + '</span>';
        li.addEventListener("click", () => showAnswerOnMap(h.name));
        finalWrongList.appendChild(li);
      });
    } else {
      finalReview.hidden = true;
    }
    finalOverlay.classList.add("show");
  }

  // 点击复盘项：在地图上显示答案
  function showAnswerOnMap(name) {
    const city = window.CITIES.find((c) => c.name === name);
    if (!city || !map) return;
    finalOverlay.classList.remove("show");
    reviewReturnBtn.hidden = false;
    gameLayout.style.display = "none";
    hudBar.style.display = "none";
    drawAnswerOnMap(city);
    answerInfoName.textContent = city.province === city.name ? city.name : (city.province + " " + city.name);
    const slogan = (window.CITY_SLOGANS && (window.CITY_SLOGANS[city.name] || window.CITY_SLOGANS[city.province])) || "";
    answerInfoSlogan.textContent = slogan ? "「" + slogan + "」" : "";
    answerInfoPanel.hidden = false;
  }

  // ---------- 排行榜 ----------
  function getBest() {
    return parseInt(localStorage.getItem(BEST_KEY) || "0", 10);
  }
  function saveBest(v) {
    localStorage.setItem(BEST_KEY, String(v));
  }

  // ---------- 游戏流程 ----------
  function startGame() {
    score = 0; combo = 0; maxCombo = 0; correctCount = 0;
    timeLeft = cfg.timeLimit;
    usedCities.clear();
    historyList.length = 0;
    playing = true;
    finalOverlay.classList.remove("show");
    startOverlay.classList.remove("show");
    renderHud();
    nextCity();
    if (!localStorage.getItem(GUIDE_SEEN_KEY)) {
      showGuide(); // 首次玩显示引导，结束后再计时
    } else {
      startTimer();
    }
  }

  // ---------- 新手引导 ----------
  const GUIDE_STEPS = [
    { target: ".silhouette-panel", text: "看城市剪影，猜这是哪个城市" },
    { target: "#map", text: "也可以直接在地图上点击城市位置（入门模式是四选一）" },
    { target: "__answer__", text: "在这里输入城市名，或点选答案" },
    { target: ".hud", text: "顶部显示倒计时、得分和连击" },
  ];
  let guideIndex = 0;
  const GUIDE_SEEN_KEY = "chengying_guide_seen";
  function getGuideTarget(step) {
    if (step.target === "__answer__") {
      const mode = window.DIFFICULTY[difficulty].mode;
      return mode === "choice" ? "#choicePanel" : ".input-panel";
    }
    return step.target;
  }
  function showGuide() {
    guideOverlay.hidden = false;
    guideIndex = 0;
    showGuideStep();
  }
  function showGuideStep() {
    const step = GUIDE_STEPS[guideIndex];
    document.querySelectorAll(".guide-highlight").forEach((el) => el.classList.remove("guide-highlight"));
    const target = document.querySelector(getGuideTarget(step));
    if (target) {
      target.classList.add("guide-highlight");
      positionBubble(target);
    }
    guideStep.textContent = (guideIndex + 1) + " / " + GUIDE_STEPS.length;
    guideText.textContent = step.text;
    guideNext.textContent = guideIndex === GUIDE_STEPS.length - 1 ? "开始游戏" : "下一步";
  }
  function positionBubble(target) {
    const rect = target.getBoundingClientRect();
    const bw = guideBubble.offsetWidth, bh = guideBubble.offsetHeight;
    let top = rect.bottom + 14;
    if (top + bh > window.innerHeight - 12) top = rect.top - bh - 14;
    let left = rect.left + rect.width / 2 - bw / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - bw - 12));
    guideBubble.style.left = left + "px";
    guideBubble.style.top = Math.max(12, top) + "px";
  }
  function nextGuide() {
    guideIndex++;
    if (guideIndex >= GUIDE_STEPS.length) { hideGuide(); startTimer(); }
    else showGuideStep();
  }
  function hideGuide() {
    guideOverlay.hidden = true;
    document.querySelectorAll(".guide-highlight").forEach((el) => el.classList.remove("guide-highlight"));
    localStorage.setItem(GUIDE_SEEN_KEY, "1");
  }

  // ---------- 地图初始化 ----------
  function initMap() {
    if (!cfg.baiduAK) return; // 无 AK 时跳过地图（可只用填空）
    let tries = 0;
    const t = setInterval(() => {
      if (window.BMap) {
        clearInterval(t);
        initBMap();
      } else if (++tries > 50) {
        clearInterval(t);
      }
    }, 200);
  }
  function initBMap() {
    try {
      BMap.coordType = window.BMAP_COORD_GCJ02 || "BMAP_COORD_GCJ02";
      map = new BMap.Map("mapContainer");
      map.centerAndZoom(new BMap.Point(cfg.center.lng, cfg.center.lat), cfg.zoom);
      map.enableScrollWheelZoom(true);
      map.addEventListener("click", (e) => {
        const p = e.latlng || e.point;
        if (p) handleMapClick({ lng: p.lng, lat: p.lat });
      });
    } catch (err) {
      console.error("地图初始化失败：", err);
    }
  }

  // ---------- 事件绑定 ----------
  document.querySelectorAll(".diff-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".diff-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      difficulty = btn.dataset.mode;
    });
  });
  startBtn.addEventListener("click", startGame);
  confirmBtn.addEventListener("click", submitAnswer);
  cityInput.addEventListener("keydown", (e) => { if (e.key === "Enter") submitAnswer(); });
  skipBtn.addEventListener("click", skipCity);
  guideSkip.addEventListener("click", () => { hideGuide(); startTimer(); });
  guideNext.addEventListener("click", nextGuide);
  replayBtn.addEventListener("click", startGame);
  closeBtn.addEventListener("click", () => {
    finalOverlay.classList.remove("show");
    startOverlay.classList.add("show");
  });
  reviewReturnBtn.addEventListener("click", () => {
    reviewReturnBtn.hidden = true;
    clearAnswerOverlays();
    finalOverlay.classList.add("show");
    answerInfoPanel.hidden = true;
    gameLayout.style.display = "";
    hudBar.style.display = "";
  });

  // 蓝紫选点图钉（SVG data URI）
  const BLUE_PIN_SVG = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="30" height="38" viewBox="0 0 30 38">' +
    '<path d="M15 1C7.8 1 2 6.8 2 14c0 9.7 13 23 13 23s13-13.3 13-23C28 6.8 22.2 1 15 1z" fill="#8b5cf6" stroke="#22d3ee" stroke-width="1.5"/>' +
    '<circle cx="15" cy="14" r="5" fill="#ffffff"/>' +
    '</svg>'
  );

  // ---------- 首页演示动画 ----------
  function drawCityToCanvas(canvas, city, size) {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    canvas.style.width = size + "px";
    canvas.style.height = size + "px";
    const ctx = canvas.getContext("2d");
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, size, size);
    const rings = [];
    for (const poly of city.bounds) { if (poly && poly.length && poly[0]) rings.push(poly[0]); }
    if (!rings.length) return;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    rings.forEach((r) => r.forEach((pt) => {
      if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1];
    }));
    const pad = 12;
    const scale = Math.min((size - 2 * pad) / (maxX - minX), (size - 2 * pad) / (maxY - minY));
    const drawW = (maxX - minX) * scale, drawH = (maxY - minY) * scale;
    const offX = (size - drawW) / 2 - minX * scale;
    const offY = (size - drawH) / 2 - minY * scale;
    const toPx = (pt) => [pt[0] * scale + offX, size - (pt[1] * scale + offY)];
    ctx.beginPath();
    rings.forEach((ring) => {
      ring.forEach((pt, i) => {
        const p = toPx(pt);
        if (i === 0) ctx.moveTo(p[0], p[1]); else ctx.lineTo(p[0], p[1]);
      });
      ctx.closePath();
    });
    const grad = ctx.createLinearGradient(0, 0, size, size);
    grad.addColorStop(0, "#6366f1");
    grad.addColorStop(1, "#a855f7");
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.shadowColor = "#8b5cf6";
    ctx.shadowBlur = 14;
    ctx.strokeStyle = "#22d3ee";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  function initDemo() {
    const demo = $("demoCanvas");
    const demoPhase = $("demoPhase");
    const demoFeedback = $("demoFeedback");
    const demoDot = $("demoDot");
    if (!demo) return;
    const demoCities = ["杭州市", "成都市", "西安市"]
      .map((n) => window.CITIES.find((c) => c.name === n))
      .filter(Boolean);
    if (!demoCities.length) return;
    const phases = [
      { text: "看剪影 · 猜城市", feedback: "", dot: false },
      { text: "点击地图 / 输入名称作答", feedback: "", dot: true },
      { text: "判定中…", feedback: "", dot: false },
      { text: "下一题", feedback: "✓ 答对了 +10", dot: false },
    ];
    let cityIdx = 0, phaseIdx = 0;
    drawCityToCanvas(demo, demoCities[cityIdx], 96);
    setInterval(() => {
      phaseIdx = (phaseIdx + 1) % phases.length;
      const p = phases[phaseIdx];
      demoPhase.textContent = p.text;
      demoFeedback.textContent = p.feedback;
      demoDot.style.opacity = p.dot ? "1" : "0";
      if (phaseIdx === 0) {
        cityIdx = (cityIdx + 1) % demoCities.length;
        drawCityToCanvas(demo, demoCities[cityIdx], 96);
      }
    }, 1700);
  }

  // ---------- 主题切换（白天/黑夜，苹果发布会风） ----------
  const themeToggle = $("themeToggle");
  const currentTheme = () => (document.documentElement.dataset.theme === "light" ? "light" : "dark");
  const applyTheme = (t) => {
    document.documentElement.dataset.theme = t;
    try { localStorage.setItem("chengying_theme", t); } catch (e) {}
  };
  try {
    if (localStorage.getItem("chengying_theme") === "light") applyTheme("light");
  } catch (e) {}
  themeToggle.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    if (document.startViewTransition) {
      document.startViewTransition(() => applyTheme(next));
    } else {
      applyTheme(next);
    }
  });

  // ---------- 启动 ----------
  startOverlay.classList.add("show");
  initDemo();
  initMap();
})();
