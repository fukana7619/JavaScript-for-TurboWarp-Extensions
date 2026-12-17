(() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $("plot"),
    ctx = canvas.getContext("2d");
  let state = {
    total: 0,
    inside: 0,
    regions: Array(16).fill(0),
    rng: 0x6d2b79f5,
    mode: "paused",
    size: 500,
  };
  let timer = null,
    points = [],
    refPi =
      "3.1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679";
  function fmt(n) {
    return Math.trunc(n).toLocaleString("ja-JP");
  }
  function random() {
    let x = state.rng >>> 0;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    state.rng = x >>> 0;
    return state.rng / 4294967296;
  }
  function setupCanvas() {
    const S = canvas.width;
    ctx.clearRect(0, 0, S, S);
    ctx.fillStyle = "#0d1728";
    ctx.fillRect(0, 0, S, S);
    ctx.strokeStyle = "#9bb0cb";
    ctx.lineWidth = Math.max(1, S / 300);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(S, 0);
    ctx.lineTo(S, S);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, S, S, -Math.PI / 2, 0);
    ctx.stroke();
    ctx.strokeStyle = "#344762";
    ctx.lineWidth = 1;
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo((i * S) / 4, 0);
      ctx.lineTo((i * S) / 4, S);
      ctx.moveTo(0, (i * S) / 4);
      ctx.lineTo(S, (i * S) / 4);
      ctx.stroke();
    }
  }
  function drawBatch(batch) {
    const mode = $("drawMode").value;
    if (mode === "off") return;
    if (mode === "recent") {
      points.push(...batch);
      if (points.length > 5000) points = points.slice(-5000);
      setupCanvas();
      for (const p of points) paint(p);
    } else {
      for (const p of batch) paint(p);
    }
  }
  function paint(p) {
    const S = canvas.width;
    ctx.fillStyle = p[2] ? "#46df9a" : "#ff7185";
    const r = Math.max(1, S / 240);
    ctx.fillRect(p[0] * S - r / 2, (1 - p[1]) * S - r / 2, r, r);
  }
  function renderAreas() {
    const g = $("areaGrid");
    g.innerHTML = "";
    state.regions.forEach((n, i) => {
      const d = document.createElement("div");
      d.className = "cell";
      d.innerHTML = `<small>区画 ${i + 1}</small><b>${fmt(n)}</b>`;
      g.appendChild(d);
    });
  }
  function render() {
    const estimate = state.total ? (4 * state.inside) / state.total : 0;
    const se = state.total
      ? 4 *
        Math.sqrt(
          ((state.inside / state.total) *
            (1 - state.inside / state.total)) /
            state.total,
        )
      : 0;
    $("estimate").textContent = state.total ? estimate.toFixed(10) : "—";
    $("total").textContent = fmt(state.total);
    $("inside").textContent = fmt(state.inside);
    $("error").textContent = state.total
      ? "±" + se.toExponential(2)
      : "—";
    const est = state.total ? estimate.toFixed(14) : "—";
    $("estimateDigits").textContent = est;
    let match = 0;
    if (state.total) {
      const a = est.replace(".", ""),
        b = refPi.replace(".", "");
      while (
        match < Math.min(a.length, b.length) &&
        a[match] === b[match]
      )
        match++;
      $("matchDigits").textContent = match + " 桁";
    } else $("matchDigits").textContent = "—";
    $("statePill").textContent =
      state.mode === "running"
        ? "● 計算中"
        : state.mode === "paused" && state.total
          ? "Ⅱ 一時停止"
          : "● 待機中";
    $("statusText").textContent =
      state.mode === "running"
        ? "計算中"
        : state.mode === "paused" && state.total
          ? "一時停止"
          : "待機中";
    $("startBtn").disabled = state.mode === "running";
    $("pauseBtn").disabled = state.mode !== "running";
    $("drawLabel").textContent =
      "描画：" +
      { all: "全点", recent: "直近5,000点", off: "OFF" }[
        $("drawMode").value
      ];
    renderAreas();
  }
  function batch() {
    if (state.mode !== "running") return;
    const n = Math.min(2500, Number($("speed").value));
    const batchPoints = [];
    for (let i = 0; i < n; i++) {
      const x = random(),
        y = random(),
        inside = x * x + y * y <= 1;
      state.total++;
      if (inside) state.inside++;
      const col = Math.min(3, Math.floor(x * 4)),
        row = Math.min(3, Math.floor((1 - y) * 4));
      state.regions[row * 4 + col]++;
      if ($("drawMode").value !== "off") batchPoints.push([x, y, inside]);
    }
    drawBatch(batchPoints);
    render();
    timer = setTimeout(batch, 0);
  }
  function start() {
    if (state.mode === "running") return;
    state.mode = "running";
    render();
    batch();
  }
  function pause() {
    if (timer) clearTimeout(timer);
    timer = null;
    state.mode = "paused";
    render();
    saveLocal();
  }
  function reset() {
    pause();
    state = {
      total: 0,
      inside: 0,
      regions: Array(16).fill(0),
      rng: Date.now() >>> 0 || 1,
      mode: "paused",
      size: Number($("size").value),
    };
    points = [];
    setupCanvas();
    render();
    saveLocal();
  }
  function snapshot() {
    return {
      version: 1,
      createdAt: new Date().toISOString(),
      total: state.total,
      inside: state.inside,
      regions: state.regions,
      rng: state.rng,
      size: Number($("size").value),
      speed: $("speed").value,
      drawMode: $("drawMode").value,
    };
  }
  function apply(data) {
    pause();
    if (
      !data ||
      data.version !== 1 ||
      !Array.isArray(data.regions) ||
      data.regions.length !== 16 ||
      !Number.isFinite(data.total) ||
      !Number.isFinite(data.inside) ||
      !Number.isFinite(data.rng)
    )
      throw Error("保存データの形式が正しくありません");
    state = {
      total: data.total,
      inside: data.inside,
      regions: data.regions.map(Number),
      rng: data.rng >>> 0,
      mode: "paused",
      size: data.size || 500,
    };
    $("size").value = state.size;
    canvas.width = state.size;
    canvas.height = state.size;
    $("speed").value = data.speed || "2500";
    $("drawMode").value = data.drawMode || "recent";
    $("sizeVal").textContent = state.size + " px";
    points = [];
    setupCanvas();
    render();
    saveLocal();
  }
  function saveLocal() {
    try {
      localStorage.setItem(
        "pi-monte-carlo-state",
        JSON.stringify(snapshot()),
      );
    } catch (e) {}
  }
  $("startBtn").onclick = start;
  $("pauseBtn").onclick = pause;
  $("resetBtn").onclick = reset;
  $("size").oninput = (e) => {
    $("sizeVal").textContent = e.target.value + " px";
    state.size = Number(e.target.value);
    canvas.width = state.size;
    canvas.height = state.size;
    points = [];
    setupCanvas();
  };
  $("drawMode").onchange = () => {
    points = [];
    setupCanvas();
    $("drawLabel").textContent =
      "描画：" + $("drawMode").selectedOptions[0].text;
    render();
  };
  $("heat").onchange = () => renderAreas();
  $("saveBtn").onclick = () => {
    const blob = new Blob([JSON.stringify(snapshot(), null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pi-monte-carlo-save.json";
    a.click();
    URL.revokeObjectURL(url);
  };
  $("loadBtn").onclick = () => $("fileInput").click();
  $("fileInput").onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      apply(JSON.parse(await f.text()));
    } catch (err) {
      alert("読み込みに失敗しました：" + err.message);
    }
    e.target.value = "";
  };
  setupCanvas();
  render();
  try {
    const saved = localStorage.getItem("pi-monte-carlo-state");
    if (saved) apply(JSON.parse(saved));
  } catch (e) {}
  window.addEventListener("beforeunload", saveLocal);
})();
