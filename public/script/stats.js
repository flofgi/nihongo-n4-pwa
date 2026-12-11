function renderStats() {
  const el = document.getElementById('app-content');
  const allProgress = Object.entries(state.progress);
  const totalSuccess = allProgress.reduce((s, [, p]) => s + (p.successCount || 0), 0);
  const totalFail = allProgress.reduce((s, [, p]) => s + (p.failCount || 0), 0);
  const rate = totalSuccess + totalFail > 0 ? Math.round((totalSuccess / (totalSuccess + totalFail)) * 100) : 0;

  const hardest = state.items
    .map(item => ({ item, p: getProgress(item.id) }))
    .filter(x => x.p.failCount > 0)
    .sort((a, b) => b.p.failCount - a.p.failCount)
    .slice(0, 6);

  el.innerHTML = `
    <div class="grid-4">
      <div class="card"><h3>Taux de réussite</h3><div class="stat-val" style="color:var(--emerald);">${rate}%</div></div>
      <div class="card"><h3>Réponses correctes</h3><div class="stat-val">${totalSuccess}</div></div>
      <div class="card"><h3>Erreurs</h3><div class="stat-val" style="color:var(--primary);">${totalFail}</div></div>
      <div class="card"><h3>Jours actifs</h3><div class="stat-val" style="color:var(--indigo);">${state.historyLog.length}</div></div>
    </div>

    <div class="grid-2">
      <div class="card">
        <h2>⚠️ Éléments difficiles</h2>
        ${hardest.length === 0 ? '<p style="color:var(--text-muted);">Aucune erreur enregistrée.</p>' : `
          <table style="margin-top:10px;">
            <thead><tr><th>Élément</th><th>Sens</th><th>Échecs</th><th>Maîtrise</th></tr></thead>
            <tbody>
              ${hardest.map(({ item, p }) => `
                <tr>
                  <td class="jp" style="font-weight:700;">${item.char}</td>
                  <td>${item.meaning}</td>
                  <td style="color:var(--primary); font-weight:700;">${p.failCount}</td>
                  <td>${p.mastery}%</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        `}
      </div>

      <div class="card">
        <h2>📅 Historique</h2>
        ${state.historyLog.length === 0 ? '<p style="color:var(--text-muted);">Aucune session enregistrée.</p>' : `
          <div style="display:flex; flex-direction:column; gap:8px; margin-top:10px;">
            ${state.historyLog.slice(-7).reverse().map(d => `
              <div style="display:flex; justify-content:space-between; padding:8px 12px; background:var(--surface-alt); border-radius:8px;">
                <span>${d.date}</span>
                <strong>${d.count} révisions</strong>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>
  `;
}

setPageRenderer(renderStats);
initShell('stats');