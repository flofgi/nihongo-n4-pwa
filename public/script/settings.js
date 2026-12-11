function saveSyncSettings() {
  state.serverUrl = document.getElementById('cfg-url').value.trim();
  state.userId = document.getElementById('cfg-user').value.trim() || 'default';
  saveState();
  triggerSync(true);
}

function exportBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nihongo-n4-backup-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
}

async function importBackup(event) {
  const file = event.target.files[0];
  if (!file) return;
  event.target.value = '';

  try {
    const text = await file.text();
    const imported = JSON.parse(text);

    if (imported && Array.isArray(imported.items)) {
      const normalizedItems = imported.items.map(normItem);
      const importRes = await fetch(`${state.serverUrl.replace(/\/$/, '')}/api/import`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: state.userId,
          replace: true,
          data: normalizedItems
        })
      });
      const importData = await importRes.json();
      if (!importRes.ok) throw new Error(importData.error || `Erreur HTTP ${importRes.status}`);

      state.items = normalizedItems;
      if (imported.progress && typeof imported.progress === 'object') state.progress = imported.progress;
      if (Array.isArray(imported.historyLog)) state.historyLog = imported.historyLog;

      const progressOutbox = Object.entries(state.progress || {}).map(([itemId, prog]) => ({
        kind: 'REVIEW',
        timestamp: prog?.lastReviewed || Date.now(),
        review: {
          reviewId: `${state.deviceId}_restore_${itemId}_${Date.now()}`,
          itemId,
          quality: 3,
          mode: 'restore'
        },
        progress: prog
      }));

      state.outbox = [...(Array.isArray(imported.outbox) ? imported.outbox : []), ...progressOutbox];
      state.lastSync = 0;
      saveState();
      await triggerSync(true);
      alert(`Sauvegarde envoyée sur le serveur (${importData.imported || normalizedItems.length} cartes) !`);
      return;
    }

    const importRes = await fetch(`${state.serverUrl.replace(/\/$/, '')}/api/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        user_id: state.userId,
        replace: true,
        data: imported
      })
    });
    const importData = await importRes.json();
    if (!importRes.ok) throw new Error(importData.error || `Erreur HTTP ${importRes.status}`);

    state.items = [];
    state.progress = {};
    state.lastSync = 0;
    saveState();
    await triggerSync(true);
    alert(`Données JSON envoyées sur le serveur (${importData.imported} cartes) !`);
  } catch (err) {
    alert(`Erreur lors de l'import : ${err.message}`);
  }
}

async function resetServerData(deleteItems) {
  const msg = deleteItems
    ? `Supprimer TOUTES les cartes ET toute la progression SRS pour « ${state.userId} » (serveur + local) ?`
    : `Effacer uniquement votre progression SRS et l'historique d'entraînement pour « ${state.userId} » ?`;
  if (!confirm(msg)) return;

  try {
    const res = await fetch(`${state.serverUrl.replace(/\/$/, '')}/api/reset-training`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: state.userId,
        deleteItems: Boolean(deleteItems)
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || `Erreur HTTP ${res.status}`);

    if (deleteItems) state.items = [];
    state.progress = {};
    state.outbox = [];
    state.historyLog = [];
    state.lastSync = 0;
    saveState();
    renderSettings();

    alert(
      deleteItems
        ? 'Toutes les cartes et données d’entraînement ont été supprimées.'
        : 'Toute la progression d’entraînement a été remise à zéro.'
    );
  } catch (err) {
    alert(`Erreur lors de la suppression : ${err.message}`);
  }
}

function renderSettings() {
  const el = document.getElementById('app-content');
  el.innerHTML = `
    <div class="grid-2">
      <div class="card">
        <h2>🔄 Synchronisation Serveur</h2>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:14px;">
          Utilisez le même identifiant de profil (ex. <code>default</code>) sur tous vos appareils.
        </p>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <div>
            <label style="font-size:0.85rem; font-weight:600;">URL du serveur</label>
            <input type="text" id="cfg-url" value="${state.serverUrl}" />
          </div>
          <div>
            <label style="font-size:0.85rem; font-weight:600;">Identifiant de profil commun</label>
            <input type="text" id="cfg-user" value="${state.userId}" />
          </div>
          <div style="font-size:0.82rem; color:var(--text-muted);">
            Appareil : <code>${state.deviceId}</code><br/>
            Dernière synchro : ${state.lastSync ? new Date(state.lastSync).toLocaleString('fr-FR') : 'Jamais'}<br/>
            En attente : <strong>${state.outbox.length}</strong>
          </div>
          <div style="display:flex; gap:10px; flex-wrap:wrap;">
            <button class="btn btn-primary" onclick="saveSyncSettings()">Enregistrer & Synchroniser</button>
            <button class="btn btn-secondary" onclick="triggerSync(true)">Recharger depuis serveur</button>
          </div>
        </div>
      </div>

      <div class="card">
        <h2>💾 Import & Sauvegarde Serveur</h2>
        <p style="color:var(--text-muted); font-size:0.9rem; margin-bottom:14px;">
          Importez un fichier <code>.json</code> pour l'envoyer directement sur le serveur et le partager avec tous vos appareils.
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:20px;">
          <button class="btn btn-secondary" onclick="exportBackup()">⬇️ Exporter (.json)</button>
          <label class="btn btn-secondary" style="cursor:pointer;">
            ⬆️ Importer (.json)
            <input type="file" accept=".json" style="display:none;" onchange="importBackup(event)" />
          </label>
        </div>

        <hr style="border:none; border-top:1px solid var(--border); margin:16px 0;" />

        <h2 style="color:var(--primary);">🗑️ Réinitialiser les données</h2>
        <p style="color:var(--text-muted); font-size:0.88rem; margin-bottom:12px;">
          Supprime les données sur le serveur et sur cet appareil pour le profil <strong>${state.userId}</strong>.
        </p>
        <div style="display:flex; gap:10px; flex-wrap:wrap;">
          <button class="btn btn-secondary" onclick="resetServerData(false)">
            Effacer uniquement la progression
          </button>
          <button class="btn btn-primary" onclick="resetServerData(true)">
            Tout supprimer (cartes + progression)
          </button>
        </div>
      </div>
    </div>
  `;
}

setPageRenderer(renderSettings);
initShell('settings');