let learnBatch = [];
let learnIndex = 0;

function markDiscoveredForReview(itemId) {
  const now = Date.now();
  const existing = state.progress[itemId];
  const p = {
    reps: existing ? existing.reps : 0,
    interval: existing ? existing.interval : 0,
    ease: existing ? existing.ease : 2.5,
    successCount: existing ? existing.successCount : 0,
    failCount: existing ? existing.failCount : 0,
    lastReviewed: now,
    nextReview: now - 1000, // Disponible immédiatement dans Révisions
    mastery: existing ? existing.mastery : 10,
    streak: existing ? existing.streak : 0
  };

  state.progress[itemId] = p;

  enqueueSync({
    kind: 'REVIEW',
    review: {
      reviewId: `${state.deviceId}_disc_${itemId}_${now}_${Math.random().toString(36).slice(2, 6)}`,
      itemId,
      quality: 1,
      mode: 'discovery'
    },
    progress: p
  });
}

function completeLearnItem(id) {
  markDiscoveredForReview(id);
  if (learnIndex < learnBatch.length - 1) {
    learnIndex++;
    renderLearn();
  } else {
    learnBatch = [];
    window.location.href = 'review.html';
  }
}

function renderLearn() {
  const el = document.getElementById('app-content');
  if (learnBatch.length === 0) {
    learnBatch = getNewItems().slice(0, 5);
    learnIndex = 0;
  }
  if (learnBatch.length === 0) {
    el.innerHTML = `
      <div class="card quiz-box">
        <h2>🎉 Tous les éléments ont été découverts !</h2>
        <p style="margin:12px 0; color:var(--text-muted);">Passez aux révisions pour consolider votre mémoire.</p>
        <a class="btn btn-primary" href="review.html">Aller aux révisions</a>
      </div>
    `;
    return;
  }

  const item = learnBatch[learnIndex];
  el.innerHTML = `
    <div class="card quiz-box">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span class="tag ${item.type === 'kanji' ? 'tag-kanji' : 'tag-vocab'}">${item.type === 'kanji' ? 'KANJI' : 'VOCABULAIRE'}</span>
        <span style="color:var(--text-muted); font-size:0.85rem;">Fiche ${learnIndex + 1} / ${learnBatch.length}</span>
      </div>

      <div class="quiz-prompt">${item.char}</div>
      <div style="font-size:1.25rem; font-weight:700; color:var(--indigo); margin-bottom:6px;" class="jp">
        ${item.readings && item.readings.length ? item.readings.join(' ・ ') : '<em>Lecture non renseignée</em>'}
      </div>
      <div style="font-size:1.1rem; font-weight:600; margin-bottom:14px;">${item.meaning}</div>
      ${item.example ? `<div style="background:var(--surface-alt); padding:12px; border-radius:10px; font-size:0.95rem;" class="jp"><strong>Exemple :</strong> ${item.example}</div>` : ''}

      <div style="display:flex; justify-content:space-between; gap:8px; margin-top:22px;">
        <button class="btn btn-secondary" ${learnIndex === 0 ? 'disabled' : ''} onclick="learnIndex--; renderLearn();">← Précédent</button>
        <button class="btn btn-primary" onclick="completeLearnItem('${item.id}')">
          ${learnIndex < learnBatch.length - 1 ? 'Mémorisé, suivant →' : 'Terminer ✓'}
        </button>
      </div>
    </div>
  `;
}

setPageRenderer(renderLearn);
initShell('learn');