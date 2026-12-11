function renderHome() {
  const el = document.getElementById('app-content');
  const due = getDueItems();
  const news = getNewItems();
  const mastered = state.items.filter(i => getProgress(i.id).mastery >= 80);
  const learning = state.items.filter(i => {
    const m = getProgress(i.id).mastery;
    return m > 0 && m < 80;
  });

  if (state.items.length === 0) {
    el.innerHTML = `
      <div class="card quiz-box">
        <h2>Aucune carte dans la base pour le profil « ${state.userId} »</h2>
        <p style="color:var(--text-muted); margin:12px 0 18px;">
          Importez un fichier JSON ou synchronisez depuis la base centrale.
        </p>
        <div style="display:flex; gap:10px; justify-content:center; flex-wrap:wrap;">
          <a class="btn btn-primary" href="settings.html">⚙️ Importer / Paramètres</a>
          <button class="btn btn-secondary" onclick="triggerSync(true)">🔄 Récupérer depuis le serveur</button>
        </div>
      </div>
    `;
    return;
  }

  el.innerHTML = `
    <div style="margin-bottom:18px;">
      <h1 style="font-size:1.35rem;">Bonjour ! Prêt pour votre session N4 ?</h1>
      <p style="color:var(--text-muted);">Profil : <strong>${state.userId}</strong> • ${state.items.length} fiches synchronisées</p>
    </div>

    <div class="grid-4">
      <div class="card"><h3>À réviser aujourd'hui</h3><div class="stat-val" style="color:var(--primary);">${due.length}</div></div>
      <div class="card"><h3>Nouveaux éléments</h3><div class="stat-val" style="color:var(--indigo);">${news.length}</div></div>
      <div class="card"><h3>En cours</h3><div class="stat-val" style="color:var(--amber);">${learning.length}</div></div>
      <div class="card"><h3>Maîtrisés (≥80%)</h3><div class="stat-val" style="color:var(--emerald);">${mastered.length}</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>🎯 Session Quotidienne</h2>
        <p style="color:var(--text-muted); margin-bottom:14px;">
          Révisez vos cartes arrivées à échéance ou découvrez de nouveaux éléments de votre base.
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <a class="btn btn-primary" href="review.html">Lancer les révisions (${due.length})</a>
          <a class="btn btn-indigo" href="learn.html">Découvrir (${Math.min(5, news.length)} nouveaux)</a>
        </div>
      </div>

      <div class="card">
        <h2>🔄 Synchronisation</h2>
        <p style="color:var(--text-muted); margin-bottom:14px;">
          Récupérez les dernières cartes et révisions enregistrées sur la base centrale.
        </p>
        <button class="btn btn-secondary" onclick="triggerSync(true)">Forcer la synchro</button>
      </div>
    </div>
  `;
}

setPageRenderer(renderHome);
initShell('index');