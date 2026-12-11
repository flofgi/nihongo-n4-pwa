let currentQuiz = null;
let quizRevealed = false;
let quizFeedback = '';
let lastReviewedItemId = sessionStorage.getItem('nihongo_last_reviewed_id') || null;
let sessionItemCounts = typeof loadSessionCounts === 'function' ? loadSessionCounts() : {};
let sessionItemLastMode = {};
let showGhost = false;

function buildExercise(item) {
  const others = state.items.filter(i => i.id !== item.id && i.type === item.type);
  const pickDistractors = (fn) => {
    const pool = [...others].sort(() => Math.random() - 0.5).map(fn).filter(Boolean);
    return Array.from(new Set(pool)).slice(0, 3);
  };

  const modes = item.type === 'kanji'
    ? ['meaning_qcm', 'kanji_qcm', 'reading_input', 'handwriting_quiz']
    : ['meaning_qcm', 'word_qcm', 'reading_input', 'cloze_input'];

  let validModes = modes.filter(m => !(m === 'reading_input' && (!item.readings || item.readings.length === 0)));

  const prevMode = sessionItemLastMode[item.id];
  if (prevMode && validModes.length > 1) {
    const filtered = validModes.filter(m => m !== prevMode);
    if (filtered.length > 0) validModes = filtered;
  }

  const mode = validModes[Math.floor(Math.random() * validModes.length)];
  sessionItemLastMode[item.id] = mode;

  if (mode === 'meaning_qcm') {
    const opts = [item.meaning, ...pickDistractors(i => i.meaning)].sort(() => Math.random() - 0.5);
    return { item, mode, title: 'Quelle est la signification ?', prompt: item.char, options: opts, answer: item.meaning };
  }
  if (mode === 'kanji_qcm' || mode === 'word_qcm') {
    const opts = [item.char, ...pickDistractors(i => i.char)].sort(() => Math.random() - 0.5);
    return { item, mode, title: 'Sélectionnez le caractère / mot correspondant :', prompt: item.meaning, options: opts, answer: item.char };
  }
  if (mode === 'reading_input') {
    return { item, mode, title: 'Saisissez la lecture en hiragana / katakana :', prompt: item.char, answerList: item.readings };
  }
  if (mode === 'cloze_input') {
    const chars = Array.from(item.char);
    const maskIdx = Math.floor(Math.random() * chars.length);
    const expectedChar = chars[maskIdx];
    chars[maskIdx] = '＿';
    return { item, mode, title: `Complétez le caractère manquant (${item.meaning}) :`, prompt: chars.join(''), answer: expectedChar };
  }
  return { item, mode: 'handwriting_quiz', title: `Tracez le kanji pour : « ${item.meaning} »`, prompt: item.char };
}

function checkOptionAnswer(selected) {
  quizRevealed = true;
  const ok = selected === currentQuiz.answer;
  quizFeedback = ok ? '✅ Bonne réponse !' : `❌ Attendu : ${currentQuiz.answer}`;
  renderReview();
}

function checkTextAnswer() {
  const val = (document.getElementById('quiz-text-input')?.value || '').trim();
  if (!val) return;
  quizRevealed = true;
  if (currentQuiz.answerList) {
    const ok = currentQuiz.answerList.includes(val);
    quizFeedback = ok ? '✅ Lecture exacte !' : `❌ Attendu : ${currentQuiz.answerList.join(' ou ')}`;
  } else {
    const ok = val === currentQuiz.answer;
    quizFeedback = ok ? '✅ Exact !' : `❌ Caractère attendu : ${currentQuiz.answer}`;
  }
  renderReview();
}

function finishReview(quality) {
  lastReviewedItemId = currentQuiz.item.id;
  sessionStorage.setItem('nihongo_last_reviewed_id', lastReviewedItemId);
  recordReview(currentQuiz.item.id, quality, currentQuiz.mode);
  currentQuiz = null;
  renderReview();
}

function drawGridAndChar(ctx, char, alpha) {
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
    ctx.fillStyle = `rgba(225, 29, 72, ${alpha})`;
    ctx.font = 'bold 195px "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(char, 130, 138);
    ctx.restore();
  }
}

function initPad(char) {
  const guide = document.getElementById('guide-canvas');
  const draw = document.getElementById('draw-canvas');
  if (!guide || !draw) return;
  drawGridAndChar(guide.getContext('2d'), char, showGhost ? 0.18 : 0);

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
}

function toggleGhostGuide(char) {
  showGhost = !showGhost;
  const guide = document.getElementById('guide-canvas');
  if (guide) drawGridAndChar(guide.getContext('2d'), char, showGhost ? 0.18 : 0);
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
    quizFeedback = '⚠️ Tracé trop court. Dessinez le kanji complet avant de valider.';
    renderReview();
    return;
  }

  const recall = overlap / Math.max(1, refCount);
  const precision = overlap / Math.max(1, userCount);
  const rawScore = Math.min(100, Math.round(((recall * 0.55) + (precision * 0.45)) * 185));

  quizRevealed = true;
  quizFeedback = rawScore >= 75
    ? `🌟 Excellent tracé (${rawScore}%) !`
    : (rawScore >= 50 ? `👍 Correct (${rawScore}%).` : `🔄 À retravailler (${rawScore}%).`);
  renderReview();
}

function renderReview() {
  const el = document.getElementById('app-content');
  const due = getDueItems();
  const seenItems = state.items.filter(i => state.progress[i.id]);

  // Si 0 ou 1 seule carte due, on complète avec les autres cartes déjà vues pour éviter la boucle
  let pool = due;
  if (pool.length <= 1) {
    const extra = seenItems.filter(i => !pool.some(d => d.id === i.id));
    pool = [...pool, ...extra];
  }

  if (pool.length === 0) {
    el.innerHTML = `
      <div class="card quiz-box">
        <h2>Aucun élément en cours de révision</h2>
        <p style="margin:12px 0; color:var(--text-muted);">Commencez par découvrir vos fiches dans l'onglet Apprentissage.</p>
        <a class="btn btn-primary" href="learn.html">Découvrir des fiches</a>
      </div>
    `;
    return;
  }

  if (!currentQuiz || !pool.some(i => i.id === currentQuiz.item.id)) {
    let candidates = pool.filter(i => (sessionItemCounts[i.id] || 0) < 3);

    // Si toutes les cartes du pool ont atteint 3 passages, on réinitialise les compteurs de session
    if (candidates.length === 0) {
      sessionItemCounts = {};
      candidates = [...pool];
    }

    if (candidates.length > 1 && lastReviewedItemId) {
      const withoutLast = candidates.filter(i => i.id !== lastReviewedItemId);
      if (withoutLast.length > 0) candidates = withoutLast;
    }

    const minCount = Math.min(...candidates.map(i => sessionItemCounts[i.id] || 0));
    const leastSeen = candidates.filter(i => (sessionItemCounts[i.id] || 0) === minCount);
    const nextItem = leastSeen[Math.floor(Math.random() * leastSeen.length)] || pool[0];

    sessionItemCounts[nextItem.id] = (sessionItemCounts[nextItem.id] || 0) + 1;
    if (typeof saveSessionCounts === 'function') {
      saveSessionCounts(sessionItemCounts);
    }

    currentQuiz = buildExercise(nextItem);
    quizRevealed = false;
    quizFeedback = '';
  }

  const q = currentQuiz;
  let bodyHtml = '';

  if (q.options) {
    bodyHtml = `
      <div class="options-grid">
        ${q.options.map(opt => `
          <button class="option-btn jp ${quizRevealed ? (opt === q.answer ? 'correct' : '') : ''}"
            ${quizRevealed ? 'disabled' : ''}
            onclick="checkOptionAnswer('${opt.replace(/'/g, "\\'")}')">${opt}</button>
        `).join('')}
      </div>
    `;
  } else if (q.mode === 'reading_input' || q.mode === 'cloze_input') {
    bodyHtml = `
      <div style="max-width:340px; margin:16px auto;">
        <input type="text" id="quiz-text-input" class="jp" placeholder="Votre réponse en japonais..." ${quizRevealed ? 'disabled' : ''} onkeydown="if(event.key==='Enter') checkTextAnswer()" />
        ${!quizRevealed ? `<button class="btn btn-primary" style="width:100%; margin-top:10px;" onclick="checkTextAnswer()">Vérifier</button>` : ''}
      </div>
    `;
  } else if (q.mode === 'handwriting_quiz') {
    bodyHtml = `
      <div class="canvas-wrap">
        <canvas id="guide-canvas" width="260" height="260"></canvas>
        <canvas id="draw-canvas" width="260" height="260"></canvas>
      </div>
      <div style="display:flex; justify-content:center; gap:8px; flex-wrap:wrap; margin-bottom:10px;">
        <button class="btn btn-secondary btn-sm" onclick="clearPad()">Effacer</button>
        <button class="btn btn-secondary btn-sm" onclick="toggleGhostGuide('${q.item.char}')">Aide / Modèle</button>
        <button class="btn btn-primary btn-sm" onclick="evaluateDrawing('${q.item.char}')">Évaluer mon tracé</button>
      </div>
    `;
  }

  const seenCount = sessionItemCounts[q.item.id] || 1;

  el.innerHTML = `
    <div class="card quiz-box">
      <div style="display:flex; justify-content:space-between; color:var(--text-muted); font-size:0.85rem;">
        <span>${due.length > 0 ? `À réviser : ${due.length}` : 'Entraînement libre'} • Passage ${Math.min(seenCount, 3)}/3</span>
        <span class="tag ${q.item.type === 'kanji' ? 'tag-kanji' : 'tag-vocab'}">${q.item.type.toUpperCase()}</span>
      </div>

      <h3 style="margin-top:14px;">${q.title}</h3>
      ${q.mode !== 'handwriting_quiz' ? `<div class="quiz-prompt">${q.prompt}</div>` : ''}

      ${bodyHtml}

      ${quizFeedback ? `<div style="margin-top:14px; font-weight:700;">${quizFeedback}</div>` : ''}

      ${quizRevealed ? `
        <div style="margin-top:16px; padding:12px; background:var(--surface-alt); border-radius:10px; text-align:left;">
          <div><strong>${q.item.char}</strong> — <span class="jp">${(q.item.readings || []).join(' ・ ') || '—'}</span></div>
          <div>${q.item.meaning}</div>
          ${q.item.example ? `<div style="font-size:0.85rem; color:var(--text-muted); margin-top:4px;" class="jp">${q.item.example}</div>` : ''}
        </div>
        <div class="srs-actions">
          <button class="srs-btn" style="background:#dc2626;" onclick="finishReview(1)">1. À revoir</button>
          <button class="srs-btn" style="background:#d97706;" onclick="finishReview(2)">2. Difficile</button>
          <button class="srs-btn" style="background:#059669;" onclick="finishReview(3)">3. Bien</button>
          <button class="srs-btn" style="background:#2563eb;" onclick="finishReview(4)">4. Facile</button>
        </div>
      ` : ''}
    </div>
  `;

  if (q.mode === 'handwriting_quiz') {
    initPad(q.item.char);
  } else if (document.getElementById('quiz-text-input') && !quizRevealed) {
    document.getElementById('quiz-text-input').focus();
  }
}

setPageRenderer(renderReview);
initShell('review');