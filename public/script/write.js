let selectedKanjiId = '';
let showGhost = true;
let strokeTimer = null;

function drawGridAndChar(ctx, char, alpha, clipProgress = 1) {
  ctx.clearRect(0, 0, 260, 260);
  ctx.save();
  ctx.strokeStyle = '#e2e8f0';
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(130, 0); ctx.lineTo(130, 260);
  ctx.moveTo(0, 130); ctx.lineTo(260, 130);
  ctx.stroke();
  ctx.restore();

  if (alpha > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 260 * clipProgress, 260 * clipProgress);
    ctx.clip();
    ctx.fillStyle = `rgba(225, 29, 72, ${alpha})`;
    ctx.font = 'bold 195px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, 130, 138);
    ctx.restore();
  }
}

function initPad(char, displayGhost) {
  const guide = document.getElementById('guide-canvas');
  const draw = document.getElementById('draw-canvas');
  if (!guide || !draw) return;
  drawGridAndChar(guide.getContext('2d'), char, displayGhost ? 0.16 : 0);

  const dCtx = draw.getContext('2d');
  dCtx.lineWidth = 10;
  dCtx.lineCap = 'round';
  dCtx.lineJoin = 'round';
  dCtx.strokeStyle = '#0f172a';

  let drawing = false;
  const getPos = (e) => {
    const rect = draw.getBoundingClientRect();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    return {
      x: (clientX - rect.left) * (draw.width / rect.width),
      y: (clientY - rect.top) * (draw.height / rect.height)
    };
  };

  const start = (e) => { e.preventDefault(); drawing = true; const p = getPos(e); dCtx.beginPath(); dCtx.moveTo(p.x, p.y); };
  const move = (e) => { if (!drawing) return; e.preventDefault(); const p = getPos(e); dCtx.lineTo(p.x, p.y); dCtx.stroke(); };
  const end = () => { drawing = false; };

  draw.onmousedown = start;
  draw.onmousemove = move;
  window.onmouseup = end;
  draw.ontouchstart = start;
  draw.ontouchmove = move;
  draw.ontouchend = end;
}

function clearPad() {
  const draw = document.getElementById('draw-canvas');
  if (draw) draw.getContext('2d').clearRect(0, 0, 260, 260);
  const box = document.getElementById('write-score-box');
  if (box) box.textContent = '';
}

function toggleGhostGuide(char) {
  showGhost = !showGhost;
  const guide = document.getElementById('guide-canvas');
  if (guide) drawGridAndChar(guide.getContext('2d'), char, showGhost ? 0.18 : 0);
}

function animateStrokeGuide(char) {
  const guide = document.getElementById('guide-canvas');
  if (!guide) return;
  if (strokeTimer) clearInterval(strokeTimer);
  let step = 0.1;
  strokeTimer = setInterval(() => {
    drawGridAndChar(guide.getContext('2d'), char, 0.35, step);
    step += 0.08;
    if (step > 1.05) {
      clearInterval(strokeTimer);
      drawGridAndChar(guide.getContext('2d'), char, showGhost ? 0.16 : 0, 1);
    }
  }, 60);
}

function evaluateDrawing(char) {
  const draw = document.getElementById('draw-canvas');
  if (!draw) return;

  const ref = document.createElement('canvas');
  ref.width = 260; ref.height = 260;
  const rCtx = ref.getContext('2d');
  rCtx.fillStyle = '#000';
  rCtx.font = 'bold 195px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
  rCtx.textAlign = 'center';
  rCtx.textBaseline = 'middle';
  rCtx.fillText(char, 130, 138);

  const userPixels = draw.getContext('2d').getImageData(0, 0, 260, 260).data;
  const refPixels = rCtx.getImageData(0, 0, 260, 260).data;

  let refCount = 0, userCount = 0, overlap = 0;
  for (let i = 3; i < refPixels.length; i += 4) {
    const isRef = refPixels[i] > 50;
    const isUser = userPixels[i] > 50;
    if (isRef) refCount++;
    if (isUser) userCount++;
    if (isRef && isUser) overlap++;
  }

  if (userCount < 80) {
    document.getElementById('write-score-box').innerHTML =
      `<span style="color:var(--amber);">⚠️ Tracé trop court. Dessinez le kanji complet avant de valider.</span>`;
    return;
  }

  const recall = overlap / Math.max(1, refCount);
  const precision = overlap / Math.max(1, userCount);
  const rawScore = Math.min(100, Math.round(((recall * 0.55) + (precision * 0.45)) * 185));

  const verdict = rawScore >= 75
    ? `🌟 Excellent tracé (${rawScore}%) !`
    : (rawScore >= 50 ? `👍 Correct (${rawScore}%).` : `🔄 À retravailler (${rawScore}%).`);

  document.getElementById('write-score-box').innerHTML =
    `<span style="color:${rawScore >= 50 ? 'var(--emerald)' : 'var(--primary)'};">${verdict}</span>`;
}

function renderWrite() {
  const el = document.getElementById('app-content');
  const kanjis = state.items.filter(i => i.type === 'kanji');
  if (kanjis.length === 0) {
    el.innerHTML = `
      <div class="card quiz-box">
        <h2>Aucun kanji dans votre base</h2>
        <p style="margin:12px 0; color:var(--text-muted);">Importez un fichier JSON contenant des kanji pour utiliser l'atelier d'écriture.</p>
        <a class="btn btn-primary" href="settings.html">Aller aux paramètres</a>
      </div>
    `;
    return;
  }
  const current = kanjis.find(k => k.id === selectedKanjiId) || kanjis[0];
  selectedKanjiId = current.id;

  el.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <h2>✍️ Atelier d'écriture</h2>
        <div style="margin:12px 0;">
          <label style="font-size:0.85rem; color:var(--text-muted);">Choisir un kanji :</label>
          <select onchange="selectedKanjiId=this.value; renderWrite();" class="jp">
            ${kanjis.map(k => `<option value="${k.id}" ${k.id === current.id ? 'selected' : ''}>${k.char} — ${k.meaning}</option>`).join('')}
          </select>
        </div>

        <div style="padding:12px; background:var(--surface-alt); border-radius:10px; margin-bottom:14px;">
          <div style="font-size:1.5rem; font-weight:800;" class="jp">${current.char} <span style="font-size:1rem; font-weight:500; color:var(--indigo);">${(current.readings || []).join(' ・ ')}</span></div>
          <div>${current.meaning}</div>
        </div>

        <div class="canvas-wrap">
          <canvas id="guide-canvas" width="260" height="260"></canvas>
          <canvas id="draw-canvas" width="260" height="260"></canvas>
        </div>

        <div style="display:flex; gap:8px; justify-content:center; flex-wrap:wrap; margin-top:12px;">
          <button class="btn btn-secondary btn-sm" onclick="clearPad()">🗑️ Effacer</button>
          <button class="btn btn-secondary btn-sm" onclick="toggleGhostGuide('${current.char}')">👁️ Modèle</button>
          <button class="btn btn-indigo btn-sm" onclick="animateStrokeGuide('${current.char}')">▶️ Animation</button>
          <button class="btn btn-primary btn-sm" onclick="evaluateDrawing('${current.char}')">✓ Évaluer</button>
        </div>
        <div id="write-score-box" style="margin-top:14px; text-align:center; font-weight:700;"></div>
      </div>

      <div class="card">
        <h2>Conseils de tracé</h2>
        <ul style="padding-left:18px; color:var(--text-muted); display:flex; flex-direction:column; gap:8px; margin-top:10px;">
          <li>Tracez <strong>de haut en bas</strong> et <strong>de gauche à droite</strong>.</li>
          <li>Utilisez la grille pointillée pour équilibrer les proportions.</li>
        </ul>
      </div>
    </div>
  `;
  initPad(current.char, showGhost);
}

setPageRenderer(renderWrite);
initShell('write');