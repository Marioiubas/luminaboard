export function getProjectileAnimationHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  body { background: #0f172a; color: #f8fafc; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 16px; background: #1e293b; border-bottom: 1px solid #334155; }
  .title { font-weight: 700; font-size: 14px; color: #e2e8f0; display: flex; align-items: center; gap: 8px; }
  .badge { background: #4f46e5; color: #fff; font-size: 11px; padding: 2px 8px; border-radius: 999px; }
  .stats { display: flex; gap: 16px; font-size: 12px; color: #cbd5e1; }
  .stat strong { color: #38bdf8; font-variant-numeric: tabular-nums; }
  .stage { position: relative; flex: 1; min-height: 220px; }
  canvas { width: 100%; height: 100%; display: block; }
  .controls { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; padding: 12px 16px; background: #1e293b; border-top: 1px solid #334155; }
  .ctrl { display: flex; flex-direction: column; gap: 3px; min-width: 135px; flex: 1; }
  .ctrl label { font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
  .ctrl label span { color: #f8fafc; font-weight: 600; font-variant-numeric: tabular-nums; }
  input[type=range] { accent-color: #6366f1; cursor: pointer; width: 100%; }
  .btns { display: flex; gap: 8px; }
  button { border: 0; border-radius: 8px; padding: 8px 14px; font-size: 12px; font-weight: 600; cursor: pointer; transition: transform .1s, opacity .15s; }
  button:active { transform: scale(0.97); }
  .primary { background: #4f46e5; color: #fff; }
  .secondary { background: #334155; color: #e2e8f0; }
</style>
</head>
<body>
  <div class="top">
    <div class="title"><span class="badge">LIVE SIM</span> Projectile Motion Lab</div>
    <div class="stats">
      <div class="stat">Range: <strong id="outRange">0 m</strong></div>
      <div class="stat">Apex: <strong id="outApex">0 m</strong></div>
      <div class="stat">Flight Time: <strong id="outTime">0 s</strong></div>
      <div class="stat">t: <strong id="outNow">0.00 s</strong></div>
    </div>
  </div>
  <div class="stage"><canvas id="cv"></canvas></div>
  <div class="controls">
    <div class="ctrl">
      <label>Launch Angle θ <span id="lblAngle">45°</span></label>
      <input id="slAngle" type="range" min="10" max="85" step="1" value="45" />
    </div>
    <div class="ctrl">
      <label>Initial Speed v₀ <span id="lblSpeed">25 m/s</span></label>
      <input id="slSpeed" type="range" min="10" max="45" step="1" value="25" />
    </div>
    <div class="ctrl">
      <label>Gravity g <span id="lblGrav">9.81 m/s²</span></label>
      <input id="slGrav" type="range" min="1.6" max="20" step="0.1" value="9.8" />
    </div>
    <div class="btns">
      <button class="primary" id="btnPlay">Pause</button>
      <button class="secondary" id="btnReset">Relaunch</button>
    </div>
  </div>
<script>
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const slAngle = document.getElementById('slAngle');
  const slSpeed = document.getElementById('slSpeed');
  const slGrav = document.getElementById('slGrav');
  const btnPlay = document.getElementById('btnPlay');
  const btnReset = document.getElementById('btnReset');

  let angle = 45, speed = 25, grav = 9.81;
  let simTime = 0, playing = true, trail = [], lastTs = 0;

  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(300, r.width * dpr);
    cv.height = Math.max(200, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(cv.parentElement);
  resize();

  function metrics() {
    const rad = angle * Math.PI / 180;
    const vx = speed * Math.cos(rad);
    const vy = speed * Math.sin(rad);
    const tFlight = (2 * vy) / grav;
    const range = vx * tFlight;
    const apex = (vy * vy) / (2 * grav);
    return { rad, vx, vy, tFlight, range, apex };
  }

  function updateLabels() {
    document.getElementById('lblAngle').textContent = angle + '°';
    document.getElementById('lblSpeed').textContent = speed + ' m/s';
    document.getElementById('lblGrav').textContent = grav.toFixed(2) + ' m/s²';
    const m = metrics();
    document.getElementById('outRange').textContent = m.range.toFixed(1) + ' m';
    document.getElementById('outApex').textContent = m.apex.toFixed(1) + ' m';
    document.getElementById('outTime').textContent = m.tFlight.toFixed(2) + ' s';
  }

  function resetSim() {
    simTime = 0;
    trail = [];
    playing = true;
    btnPlay.textContent = 'Pause';
  }

  slAngle.oninput = () => { angle = +slAngle.value; updateLabels(); resetSim(); };
  slSpeed.oninput = () => { speed = +slSpeed.value; updateLabels(); resetSim(); };
  slGrav.oninput = () => { grav = +slGrav.value; updateLabels(); resetSim(); };
  btnPlay.onclick = () => { playing = !playing; btnPlay.textContent = playing ? 'Pause' : 'Play'; };
  btnReset.onclick = resetSim;

  function drawArrow(x1, y1, x2, y2, color, label) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    const ang = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - 9 * Math.cos(ang - 0.4), y2 - 9 * Math.sin(ang - 0.4));
    ctx.lineTo(x2 - 9 * Math.cos(ang + 0.4), y2 - 9 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
    if (label) {
      ctx.font = '600 11px system-ui';
      ctx.fillText(label, x2 + 6, y2 - 4);
    }
    ctx.restore();
  }

  function frame(ts) {
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000);
    lastTs = ts;

    const w = cv.clientWidth, h = cv.clientHeight;
    const m = metrics();
    if (playing) {
      simTime += dt * 1.15;
      if (simTime > m.tFlight + 0.7) {
        simTime = 0;
        trail = [];
      }
    }

    const tClamped = Math.min(simTime, m.tFlight);
    const xMeters = m.vx * tClamped;
    const yMeters = Math.max(0, m.vy * tClamped - 0.5 * grav * tClamped * tClamped);
    const vyNow = m.vy - grav * tClamped;
    document.getElementById('outNow').textContent = tClamped.toFixed(2) + ' s';

    const padL = 55, padR = 40, padT = 32, padB = 46;
    const maxWorldX = Math.max(85, m.range * 1.12);
    const maxWorldY = Math.max(35, m.apex * 1.28);
    const scaleX = (w - padL - padR) / maxWorldX;
    const scaleY = (h - padT - padB) / maxWorldY;
    const scale = Math.min(scaleX, scaleY);
    const originX = padL;
    const originY = h - padB;
    const toPx = (xm, ym) => [originX + xm * scale, originY - ym * scale];

    ctx.clearRect(0, 0, w, h);

    // Subtle grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    const step = maxWorldX > 140 ? 20 : 10;
    for (let gx = 0; gx <= maxWorldX; gx += step) {
      const [px] = toPx(gx, 0);
      ctx.beginPath(); ctx.moveTo(px, padT); ctx.lineTo(px, originY); ctx.stroke();
      ctx.fillStyle = '#64748b'; ctx.font = '10px system-ui';
      ctx.fillText(gx + 'm', px - 8, originY + 16);
    }
    for (let gy = 0; gy <= maxWorldY; gy += step) {
      const [, py] = toPx(0, gy);
      ctx.beginPath(); ctx.moveTo(originX, py); ctx.lineTo(w - padR, py); ctx.stroke();
      if (gy > 0) {
        ctx.fillStyle = '#64748b'; ctx.font = '10px system-ui';
        ctx.fillText(gy + 'm', 12, py + 3);
      }
    }

    // Ground & Y axis
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(originX, padT);
    ctx.lineTo(originX, originY);
    ctx.lineTo(w - padR, originY);
    ctx.stroke();

    // Theoretical dashed path
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const tt = (i / 60) * m.tFlight;
      const [px, py] = toPx(m.vx * tt, m.vy * tt - 0.5 * grav * tt * tt);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.restore();

    // Apex marker
    const [apx, apy] = toPx(m.range / 2, m.apex);
    ctx.fillStyle = '#10b981';
    ctx.beginPath(); ctx.arc(apx, apy, 4, 0, Math.PI * 2); ctx.fill();
    ctx.font = '600 11px system-ui';
    ctx.fillText('Apex (' + m.apex.toFixed(1) + 'm)', apx - 32, apy - 10);

    // Trail
    if (playing && simTime <= m.tFlight) {
      trail.push([xMeters, yMeters]);
      if (trail.length > 140) trail.shift();
    }
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    trail.forEach(([xm, ym], i) => {
      const [px, py] = toPx(xm, ym);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Ball & velocity components
    const [bx, by] = toPx(xMeters, yMeters);
    const vScale = 2.2;
    drawArrow(bx, by, bx + m.vx * vScale, by, '#34d399', 'vₓ=' + m.vx.toFixed(1));
    drawArrow(bx, by, bx, by - vyNow * vScale, '#fb7185', 'vᵧ=' + vyNow.toFixed(1));

    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#4f46e5';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(bx, by, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    requestAnimationFrame(frame);
  }

  updateLabels();
  requestAnimationFrame(frame);
</script>
</body>
</html>`;
}

export function getWavesAnimationHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  body { background: #0f172a; color: #f8fafc; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 16px; background: #1e293b; border-bottom: 1px solid #334155; }
  .title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  .badge { background: #0891b2; color: #fff; font-size: 11px; padding: 2px 8px; border-radius: 999px; }
  .eq { font-family: ui-monospace, monospace; font-size: 13px; color: #38bdf8; }
  .stage { flex: 1; min-height: 220px; }
  canvas { width: 100%; height: 100%; display: block; }
  .controls { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; padding: 12px 16px; background: #1e293b; border-top: 1px solid #334155; }
  .ctrl { display: flex; flex-direction: column; gap: 3px; min-width: 120px; flex: 1; }
  .ctrl label { font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
  .ctrl label span { color: #f8fafc; font-weight: 600; }
  input[type=range] { accent-color: #06b6d4; cursor: pointer; width: 100%; }
  button { border: 0; border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; }
  .primary { background: #0891b2; color: #fff; }
  .toggle { background: #334155; color: #e2e8f0; }
  .toggle.on { background: #7c3aed; color: #fff; }
</style>
</head>
<body>
  <div class="top">
    <div class="title"><span class="badge">TRIG STUDIO</span> Unit Circle & Wave Superposition</div>
    <div class="eq" id="eqText">y = 1.0 sin(1.5x + 0.0)</div>
  </div>
  <div class="stage"><canvas id="cv"></canvas></div>
  <div class="controls">
    <div class="ctrl">
      <label>Amplitude A <span id="lblAmp">1.0</span></label>
      <input id="slAmp" type="range" min="0.3" max="1.6" step="0.1" value="1.0" />
    </div>
    <div class="ctrl">
      <label>Frequency ω <span id="lblFreq">1.5</span></label>
      <input id="slFreq" type="range" min="0.5" max="3.5" step="0.1" value="1.5" />
    </div>
    <div class="ctrl">
      <label>Phase φ <span id="lblPhase">0.0 rad</span></label>
      <input id="slPhase" type="range" min="-3.1" max="3.1" step="0.1" value="0" />
    </div>
    <button class="toggle" id="btnSecond">+ 2nd Wave (Interference)</button>
    <button class="primary" id="btnPlay">Pause</button>
  </div>
<script>
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  let amp = 1.0, freq = 1.5, phase = 0, showSecond = false, playing = true, t = 0;

  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(300, r.width * dpr);
    cv.height = Math.max(200, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(cv.parentElement);
  resize();

  function syncLabels() {
    document.getElementById('lblAmp').textContent = amp.toFixed(1);
    document.getElementById('lblFreq').textContent = freq.toFixed(1);
    document.getElementById('lblPhase').textContent = phase.toFixed(1) + ' rad';
    document.getElementById('eqText').textContent = showSecond
      ? 'y = ' + amp.toFixed(1) + 'sin(' + freq.toFixed(1) + 'x) + 0.7sin(2.0x + φ)'
      : 'y = ' + amp.toFixed(1) + ' sin(' + freq.toFixed(1) + 'x + ' + phase.toFixed(1) + ')';
  }

  document.getElementById('slAmp').oninput = e => { amp = +e.target.value; syncLabels(); };
  document.getElementById('slFreq').oninput = e => { freq = +e.target.value; syncLabels(); };
  document.getElementById('slPhase').oninput = e => { phase = +e.target.value; syncLabels(); };
  document.getElementById('btnPlay').onclick = e => { playing = !playing; e.target.textContent = playing ? 'Pause' : 'Play'; };
  document.getElementById('btnSecond').onclick = e => {
    showSecond = !showSecond;
    e.target.classList.toggle('on', showSecond);
    syncLabels();
  };

  function frame() {
    if (playing) t += 0.03;
    const w = cv.clientWidth, h = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);

    const cy = h / 2;
    const radius = Math.min(w * 0.14, h * 0.28);
    const cx = Math.max(radius + 32, w * 0.19);
    const waveStartX = cx + radius + 55;
    const waveW = Math.max(120, w - waveStartX - 30);

    // Unit circle axes
    ctx.strokeStyle = 'rgba(148,163,184,0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - radius - 20, cy); ctx.lineTo(cx + radius + 20, cy);
    ctx.moveTo(cx, cy - radius - 20); ctx.lineTo(cx, cy + radius + 20);
    ctx.stroke();

    const rScaled = radius * (amp / 1.2);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, rScaled, 0, Math.PI * 2);
    ctx.stroke();

    const theta = t * freq + phase;
    const px = cx + rScaled * Math.cos(theta);
    const py = cy - rScaled * Math.sin(theta);

    // Radius arm + projection
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(px, py); ctx.stroke();

    ctx.save();
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(waveStartX, py); ctx.stroke();
    ctx.restore();

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();

    // Wave axis
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(waveStartX, cy); ctx.lineTo(waveStartX + waveW, cy);
    ctx.moveTo(waveStartX, 24); ctx.lineTo(waveStartX, h - 24);
    ctx.stroke();

    // Primary wave
    ctx.strokeStyle = showSecond ? 'rgba(56, 189, 248, 0.45)' : '#38bdf8';
    ctx.lineWidth = showSecond ? 2 : 3.5;
    ctx.beginPath();
    for (let i = 0; i <= 180; i++) {
      const frac = i / 180;
      const x = waveStartX + frac * waveW;
      const angle = theta - frac * Math.PI * 3.5 * freq;
      const y = cy - (radius / 1.2) * amp * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();

    if (showSecond) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const frac = i / 180;
        const x = waveStartX + frac * waveW;
        const y = cy - (radius / 1.2) * 0.7 * Math.sin(t * 2.0 + phase - frac * Math.PI * 4.5);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();

      // Superposition sum
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const frac = i / 180;
        const x = waveStartX + frac * waveW;
        const y1 = amp * Math.sin(theta - frac * Math.PI * 3.5 * freq);
        const y2 = 0.7 * Math.sin(t * 2.0 + phase - frac * Math.PI * 4.5);
        const y = cy - (radius / 1.2) * (y1 + y2);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(waveStartX, py, 6, 0, Math.PI * 2); ctx.fill();

    requestAnimationFrame(frame);
  }

  syncLabels();
  requestAnimationFrame(frame);
</script>
</body>
</html>`;
}

export function getMitosisAnimationHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  body { background: #0f172a; color: #f8fafc; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .top { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; justify-content: space-between; padding: 10px 16px; background: #1e293b; border-bottom: 1px solid #334155; }
  .title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  .badge { background: #059669; color: #fff; font-size: 11px; padding: 2px 8px; border-radius: 999px; }
  .stages { display: flex; gap: 6px; flex-wrap: wrap; }
  .pill { border: 1px solid #334155; background: #0f172a; color: #cbd5e1; border-radius: 999px; padding: 4px 10px; font-size: 11px; font-weight: 600; cursor: pointer; }
  .pill.active { background: #10b981; border-color: #10b981; color: #052e16; }
  .main { flex: 1; display: grid; grid-template-columns: 1fr 240px; min-height: 220px; }
  @media (max-width: 640px) { .main { grid-template-columns: 1fr; grid-template-rows: 1fr auto; } }
  canvas { width: 100%; height: 100%; display: block; }
  .info { padding: 16px; background: #111827; border-left: 1px solid #1e293b; display: flex; flex-direction: column; justify-content: center; gap: 10px; }
  .info h3 { font-size: 17px; color: #34d399; }
  .info p { font-size: 13px; line-height: 1.5; color: #cbd5e1; }
  .controls { display: flex; gap: 12px; align-items: center; padding: 10px 16px; background: #1e293b; border-top: 1px solid #334155; }
  input[type=range] { flex: 1; accent-color: #10b981; cursor: pointer; }
  button { border: 0; border-radius: 8px; padding: 7px 14px; font-size: 12px; font-weight: 600; cursor: pointer; background: #10b981; color: #052e16; }
</style>
</head>
<body>
  <div class="top">
    <div class="title"><span class="badge">CELL LAB</span> Mitosis Stage Animator</div>
    <div class="stages" id="pills"></div>
  </div>
  <div class="main">
    <div style="position:relative;min-height:200px"><canvas id="cv"></canvas></div>
    <div class="info">
      <h3 id="stageName">Interphase</h3>
      <p id="stageDesc"></p>
      <div style="font-size:11px;color:#94a3b8;margin-top:6px">Tip: Scrub the timeline or click any PMAT stage pill above.</div>
    </div>
  </div>
  <div class="controls">
    <button id="btnPlay">Pause</button>
    <input id="scrub" type="range" min="0" max="5" step="0.01" value="0" />
  </div>
<script>
  const stages = [
    { name: 'Interphase (G₂)', desc: 'DNA has already replicated into sister chromatids. The cell prepares enzymes and centrosomes for division.' },
    { name: 'Prophase', desc: 'Chromatin condenses into visible X-shaped chromosomes. Nuclear envelope dissolves and mitotic spindle forms.' },
    { name: 'Metaphase', desc: 'Spindle fibers attach to kinetochores and align every chromosome pair tightly along the cell equator.' },
    { name: 'Anaphase', desc: 'Cohesin proteins cleave; sister chromatids separate and are pulled rapidly toward opposite poles.' },
    { name: 'Telophase', desc: 'Two new nuclear envelopes form around the separated chromosome sets as chromatin begins to uncoil.' },
    { name: 'Cytokinesis', desc: 'The cleavage furrow pinches the cytoplasm into two genetically identical 2n daughter cells.' }
  ];

  const pillsEl = document.getElementById('pills');
  stages.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'pill';
    b.textContent = s.name.split(' ')[0];
    b.onclick = () => { progress = i; playing = false; btnPlay.textContent = 'Play'; };
    pillsEl.appendChild(b);
  });

  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  const scrub = document.getElementById('scrub');
  const btnPlay = document.getElementById('btnPlay');
  let progress = 0, playing = true;

  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(260, r.width * dpr);
    cv.height = Math.max(200, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(cv.parentElement);
  resize();

  btnPlay.onclick = () => { playing = !playing; btnPlay.textContent = playing ? 'Pause' : 'Play'; };
  scrub.oninput = () => { progress = +scrub.value; playing = false; btnPlay.textContent = 'Play'; };

  function lerp(a, b, t) { return a + (b - a) * Math.max(0, Math.min(1, t)); }

  function frame() {
    if (playing) {
      progress += 0.0065;
      if (progress > 5.4) progress = 0;
    }
    const p = Math.min(5, progress);
    scrub.value = p.toFixed(2);
    const idx = Math.min(5, Math.round(p));
    document.getElementById('stageName').textContent = stages[idx].name;
    document.getElementById('stageDesc').textContent = stages[idx].desc;
    Array.from(pillsEl.children).forEach((el, i) => el.classList.toggle('active', i === idx));

    const w = cv.clientWidth, h = cv.clientHeight;
    const cx = w / 2, cy = h / 2;
    const R = Math.min(w * 0.25, h * 0.36);

    ctx.clearRect(0, 0, w, h);

    // Cell stretch & pinch in telophase/cytokinesis
    const splitSep = p > 3.5 ? lerp(0, R * 0.92, (p - 3.5) / 1.5) : 0;
    const pinch = p > 4.0 ? lerp(1, 0.15, (p - 4.0) / 1.0) : 1;

    // Outer membrane
    ctx.fillStyle = 'rgba(16, 185, 129, 0.12)';
    ctx.strokeStyle = '#34d399';
    ctx.lineWidth = 3;
    if (p < 4.5) {
      ctx.beginPath();
      ctx.ellipse(cx, cy, R + splitSep * 0.55, R * (p > 4 ? lerp(1, 0.88, (p - 4)) : 1), 0, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    } else {
      [-1, 1].forEach(dir => {
        ctx.beginPath();
        ctx.arc(cx + dir * splitSep * 0.85, cy, R * 0.78, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      });
    }

    // Centrosomes moving to poles
    const poleDist = lerp(R * 0.28, R * 0.88, p / 2.2);
    [-1, 1].forEach(dir => {
      const px = cx + dir * (poleDist + splitSep * 0.25);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(px, cy, 5, 0, Math.PI * 2); ctx.fill();
    });

    // Chromosomes (4 pairs)
    const offsets = [-0.48, -0.16, 0.16, 0.48];
    offsets.forEach((yf, k) => {
      const baseY = cy + yf * R * 1.1;
      // Align to center by Metaphase (p=2), separate in Anaphase (p=3)
      const scatterX = p < 2 ? Math.sin(k * 2.1 + 0.5) * R * 0.25 * (1 - Math.min(1, p / 2)) : 0;
      const pull = p >= 2.2 ? lerp(0, R * 0.62, (p - 2.2) / 1.4) : 0;

      // Spindle fibers
      if (p >= 1 && p <= 3.8) {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
        ctx.lineWidth = 1.5;
        [-1, 1].forEach(dir => {
          const px = cx + dir * (poleDist + splitSep * 0.25);
          ctx.beginPath();
          ctx.moveTo(px, cy);
          ctx.lineTo(cx + dir * pull + scatterX, baseY);
          ctx.stroke();
        });
      }

      // Left & right chromatids
      [-1, 1].forEach(dir => {
        const chX = cx + scatterX + dir * (pull + (p < 2.2 ? 3 : 0));
        ctx.strokeStyle = dir < 0 ? '#f43f5e' : '#38bdf8';
        ctx.lineWidth = 4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(chX - 4, baseY - 12);
        ctx.lineTo(chX + 4, baseY + 12);
        ctx.stroke();
      });
    });

    // Reforming nuclei in telophase/cytokinesis
    if (p >= 3.8) {
      const alpha = lerp(0, 0.75, (p - 3.8) / 0.9);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(167, 139, 250, ' + alpha + ')';
      ctx.lineWidth = 2;
      [-1, 1].forEach(dir => {
        ctx.beginPath();
        ctx.arc(cx + dir * (R * 0.62 + splitSep * 0.35), cy, R * 0.42, 0, Math.PI * 2);
        ctx.stroke();
      });
      ctx.restore();
    }

    if (pinch < 0.9) {
      ctx.fillStyle = '#94a3b8';
      ctx.font = '11px system-ui';
      ctx.fillText('2n Daughter Cell', cx - R * 1.15, cy + R + 18);
      ctx.fillText('2n Daughter Cell', cx + R * 0.35, cy + R + 18);
    }

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
</script>
</body>
</html>`;
}

export function getQuadraticAnimationHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  body { background: #0f172a; color: #f8fafc; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 16px; background: #1e293b; border-bottom: 1px solid #334155; }
  .title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  .badge { background: #7c3aed; color: #fff; font-size: 11px; padding: 2px 8px; border-radius: 999px; }
  .readout { font-family: ui-monospace, monospace; font-size: 12px; color: #e2e8f0; }
  .stage { flex: 1; min-height: 220px; }
  canvas { width: 100%; height: 100%; display: block; }
  .controls { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; padding: 12px 16px; background: #1e293b; border-top: 1px solid #334155; }
  .ctrl { display: flex; flex-direction: column; gap: 3px; min-width: 110px; flex: 1; }
  .ctrl label { font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
  .ctrl label span { color: #f8fafc; font-weight: 600; }
  input[type=range] { accent-color: #8b5cf6; cursor: pointer; width: 100%; }
  button { border: 0; border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; background: #7c3aed; color: #fff; }
</style>
</head>
<body>
  <div class="top">
    <div class="title"><span class="badge">CALC LAB</span> Quadratic & Tangent Slope Explorer</div>
    <div class="readout" id="readout">f(x) = x² - 2x - 1 | f'(x₀) = 0.0</div>
  </div>
  <div class="stage"><canvas id="cv"></canvas></div>
  <div class="controls">
    <div class="ctrl"><label>a <span id="la">1.0</span></label><input id="sa" type="range" min="-2" max="2" step="0.1" value="1" /></div>
    <div class="ctrl"><label>b <span id="lb">-2.0</span></label><input id="sb" type="range" min="-5" max="5" step="0.2" value="-2" /></div>
    <div class="ctrl"><label>c <span id="lc">-1.0</span></label><input id="sc" type="range" min="-5" max="5" step="0.2" value="-1" /></div>
    <div class="ctrl"><label>Tangent x₀ <span id="lx">1.0</span></label><input id="sx" type="range" min="-4" max="4" step="0.1" value="1" /></div>
    <button id="btnSweep">Sweep x₀</button>
  </div>
<script>
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  let a = 1, b = -2, c = -1, x0 = 1, sweep = true, sweepDir = 1;

  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(300, r.width * dpr);
    cv.height = Math.max(200, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(cv.parentElement);
  resize();

  document.getElementById('sa').oninput = e => { a = +e.target.value; };
  document.getElementById('sb').oninput = e => { b = +e.target.value; };
  document.getElementById('sc').oninput = e => { c = +e.target.value; };
  document.getElementById('sx').oninput = e => { x0 = +e.target.value; sweep = false; document.getElementById('btnSweep').textContent = 'Sweep x₀'; };
  document.getElementById('btnSweep').onclick = e => { sweep = !sweep; e.target.textContent = sweep ? 'Pause Sweep' : 'Sweep x₀'; };
  document.getElementById('btnSweep').textContent = 'Pause Sweep';

  const f = x => a * x * x + b * x + c;
  const df = x => 2 * a * x + b;

  function frame() {
    if (sweep) {
      x0 += 0.025 * sweepDir;
      if (x0 > 3.8) { x0 = 3.8; sweepDir = -1; }
      if (x0 < -3.8) { x0 = -3.8; sweepDir = 1; }
      document.getElementById('sx').value = x0.toFixed(1);
    }
    document.getElementById('la').textContent = a.toFixed(1);
    document.getElementById('lb').textContent = b.toFixed(1);
    document.getElementById('lc').textContent = c.toFixed(1);
    document.getElementById('lx').textContent = x0.toFixed(1);

    const slope = df(x0);
    document.getElementById('readout').textContent =
      'f(x) = ' + a.toFixed(1) + 'x² + (' + b.toFixed(1) + ')x + (' + c.toFixed(1) + ')  |  f\'(' + x0.toFixed(1) + ') = ' + slope.toFixed(2);

    const w = cv.clientWidth, h = cv.clientHeight;
    const cx = w / 2, cy = h / 2;
    const pxPerUnit = Math.min(w / 14, h / 12);
    const toPx = (x, y) => [cx + x * pxPerUnit, cy - y * pxPerUnit];

    ctx.clearRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = 'rgba(148,163,184,0.12)';
    ctx.lineWidth = 1;
    for (let x = -7; x <= 7; x++) {
      const [px] = toPx(x, 0);
      ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, h); ctx.stroke();
    }
    for (let y = -6; y <= 6; y++) {
      const [, py] = toPx(0, y);
      ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(w, py); ctx.stroke();
    }

    // Axes
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(w, cy); ctx.moveTo(cx, 0); ctx.lineTo(cx, h); ctx.stroke();

    // Parabola
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i <= 200; i++) {
      const x = -7 + (i / 200) * 14;
      const [px, py] = toPx(x, f(x));
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Vertex
    if (Math.abs(a) > 0.05) {
      const vx = -b / (2 * a);
      const [vpx, vpy] = toPx(vx, f(vx));
      ctx.fillStyle = '#10b981';
      ctx.beginPath(); ctx.arc(vpx, vpy, 5, 0, Math.PI * 2); ctx.fill();
      ctx.font = '600 11px system-ui';
      ctx.fillText('Vertex (' + vx.toFixed(1) + ', ' + f(vx).toFixed(1) + ')', vpx + 8, vpy - 8);
    }

    // Tangent line
    const y0 = f(x0);
    const [tx1, ty1] = toPx(x0 - 2.5, y0 + slope * -2.5);
    const [tx2, ty2] = toPx(x0 + 2.5, y0 + slope * 2.5);
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(tx1, ty1); ctx.lineTo(tx2, ty2); ctx.stroke();

    const [px0, py0] = toPx(x0, y0);
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(px0, py0, 7, 0, Math.PI * 2); ctx.fill();

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
</script>
</body>
</html>`;
}

export function getEnergyAnimationHtml(): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; font-family: system-ui, -apple-system, sans-serif; }
  body { background: #0f172a; color: #f8fafc; height: 100vh; display: flex; flex-direction: column; overflow: hidden; }
  .top { display: flex; flex-wrap: wrap; gap: 12px; align-items: center; justify-content: space-between; padding: 10px 16px; background: #1e293b; border-bottom: 1px solid #334155; }
  .title { font-weight: 700; font-size: 14px; display: flex; align-items: center; gap: 8px; }
  .badge { background: #10b981; color: #052e16; font-size: 11px; padding: 2px 8px; border-radius: 999px; font-weight: 700; }
  .metrics { display: flex; gap: 14px; font-size: 12px; }
  .metrics span strong { color: #34d399; }
  .stage { flex: 1; min-height: 220px; }
  canvas { width: 100%; height: 100%; display: block; }
  .controls { display: flex; flex-wrap: wrap; gap: 14px; align-items: center; padding: 12px 16px; background: #1e293b; border-top: 1px solid #334155; }
  .ctrl { display: flex; flex-direction: column; gap: 3px; min-width: 120px; flex: 1; }
  .ctrl label { font-size: 11px; color: #94a3b8; display: flex; justify-content: space-between; }
  .ctrl label span { color: #f8fafc; font-weight: 600; }
  input[type=range] { accent-color: #10b981; cursor: pointer; width: 100%; }
  button { border: 0; border-radius: 8px; padding: 8px 12px; font-size: 12px; font-weight: 600; cursor: pointer; background: #10b981; color: #052e16; }
</style>
</head>
<body>
  <div class="top">
    <div class="title"><span class="badge">GRID SIM</span> 24-Hour Clean Energy & Battery Simulator</div>
    <div class="metrics">
      <span>Time: <strong id="mTime">12:00</strong></span>
      <span>Clean Share: <strong id="mClean">78%</strong></span>
      <span>Battery: <strong id="mBatt">64%</strong></span>
      <span>CO₂ Saved: <strong id="mCo2">410 t</strong></span>
    </div>
  </div>
  <div class="stage"><canvas id="cv"></canvas></div>
  <div class="controls">
    <div class="ctrl"><label>Solar Capacity <span id="lSolar">60 GW</span></label><input id="sSolar" type="range" min="10" max="120" value="60" /></div>
    <div class="ctrl"><label>Wind Capacity <span id="lWind">45 GW</span></label><input id="sWind" type="range" min="10" max="100" value="45" /></div>
    <div class="ctrl"><label>Battery Storage <span id="lBatt">80 GWh</span></label><input id="sBatt" type="range" min="10" max="200" value="80" /></div>
    <button id="btnPlay">Pause</button>
  </div>
<script>
  const cv = document.getElementById('cv');
  const ctx = cv.getContext('2d');
  let solarCap = 60, windCap = 45, battCap = 80, hour = 8, battCharge = 0.5, playing = true;

  function resize() {
    const r = cv.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    cv.width = Math.max(300, r.width * dpr);
    cv.height = Math.max(200, r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  new ResizeObserver(resize).observe(cv.parentElement);
  resize();

  document.getElementById('sSolar').oninput = e => { solarCap = +e.target.value; document.getElementById('lSolar').textContent = solarCap + ' GW'; };
  document.getElementById('sWind').oninput = e => { windCap = +e.target.value; document.getElementById('lWind').textContent = windCap + ' GW'; };
  document.getElementById('sBatt').oninput = e => { battCap = +e.target.value; document.getElementById('lBatt').textContent = battCap + ' GWh'; };
  document.getElementById('btnPlay').onclick = e => { playing = !playing; e.target.textContent = playing ? 'Pause' : 'Play'; };

  function frame() {
    if (playing) {
      hour = (hour + 0.045) % 24;
    }
    const sunFactor = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
    const solarOut = solarCap * sunFactor;
    const windOut = windCap * (0.55 + 0.35 * Math.sin(hour * 0.4));
    const demand = 65 + 22 * Math.sin(((hour - 9) / 14) * Math.PI);
    const surplus = solarOut + windOut - demand;
    if (playing) {
      battCharge = Math.max(0.05, Math.min(1, battCharge + (surplus / Math.max(20, battCap)) * 0.012));
    }
    const cleanSupply = Math.min(demand, solarOut + windOut + (surplus < 0 && battCharge > 0.06 ? Math.min(-surplus, battCap * 0.35) : 0));
    const cleanPct = Math.round((cleanSupply / demand) * 100);

    const hh = String(Math.floor(hour)).padStart(2, '0');
    document.getElementById('mTime').textContent = hh + ':00';
    document.getElementById('mClean').textContent = cleanPct + '%';
    document.getElementById('mBatt').textContent = Math.round(battCharge * 100) + '%';
    document.getElementById('mCo2').textContent = Math.round(cleanSupply * 7.4) + ' t';

    const w = cv.clientWidth, h = cv.clientHeight;
    ctx.clearRect(0, 0, w, h);

    // Sky gradient based on hour
    const skyAlpha = 0.08 + sunFactor * 0.25;
    ctx.fillStyle = 'rgba(56, 189, 248, ' + skyAlpha + ')';
    ctx.fillRect(0, 0, w, h * 0.65);

    // Sun arc
    const sunX = ((hour - 6) / 12) * w;
    const sunY = h * 0.45 - sunFactor * h * 0.32;
    if (sunFactor > 0.02) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath(); ctx.arc(sunX, sunY, 20, 0, Math.PI * 2); ctx.fill();
    }

    // Ground
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, h * 0.65, w, h * 0.35);

    // Wind turbines
    [0.18, 0.32].forEach((xr, idx) => {
      const tx = w * xr, ty = h * 0.65;
      ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(tx, ty); ctx.lineTo(tx, ty - 75); ctx.stroke();
      const rot = hour * (1.2 + idx * 0.2);
      ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 3;
      for (let b = 0; b < 3; b++) {
        const a = rot + (b * Math.PI * 2) / 3;
        ctx.beginPath(); ctx.moveTo(tx, ty - 75); ctx.lineTo(tx + Math.cos(a) * 34, ty - 75 + Math.sin(a) * 34); ctx.stroke();
      }
    });

    // Solar panels
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 2;
    ctx.fillRect(w * 0.46, h * 0.59, 95, 26);
    ctx.strokeRect(w * 0.46, h * 0.59, 95, 26);
    ctx.fillStyle = '#e2e8f0'; ctx.font = '600 11px system-ui';
    ctx.fillText('Solar: ' + solarOut.toFixed(0) + ' GW', w * 0.46, h * 0.56);
    ctx.fillText('Wind: ' + windOut.toFixed(0) + ' GW', w * 0.17, h * 0.77);

    // Battery visual
    const bx = w * 0.73, by = h * 0.44, bw = 86, bh = 110;
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 3;
    ctx.strokeRect(bx, by, bw, bh);
    const fillH = bh * battCharge;
    ctx.fillStyle = battCharge > 0.3 ? '#10b981' : '#f59e0b';
    ctx.fillRect(bx + 4, by + bh - fillH + 4, bw - 8, Math.max(0, fillH - 8));
    ctx.fillStyle = '#f8fafc'; ctx.font = '700 12px system-ui';
    ctx.fillText('Grid Battery', bx + 5, by - 10);
    ctx.fillText(Math.round(battCharge * 100) + '%', bx + 28, by + bh / 2 + 4);

    // Power bars at bottom
    ctx.fillStyle = '#94a3b8'; ctx.font = '11px system-ui';
    ctx.fillText('Demand: ' + demand.toFixed(0) + ' GW  |  Clean Supply: ' + cleanSupply.toFixed(0) + ' GW (' + cleanPct + '%)', 20, h - 18);

    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
</script>
</body>
</html>`;
}
