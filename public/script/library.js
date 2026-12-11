let libFilter = 'all';
let libSearch = '';

function openAddModal() {
  const type = prompt('Type (kanji ou vocab) :', 'vocab');
  if (!type) return;
  const char = prompt('Caractère ou mot japonais :');
  if (!char) return;
  const readingsRaw = prompt('Lectures en hiragana/katakana (séparées par des virgules) :') || '';
  const meaning = prompt('Signification en français :') || '';
  const example = prompt('Exemple (optionnel) :') || '';

  const newItem = normItem({
    id: (type === 'kanji' ? 'k_' : 'v_') + Date.now(),
    type: type === 'kanji' ? 'kanji' : 'vocab',
    japanese: char.trim(),
    char: char.trim(),
    readings: readingsRaw.split(',').map(s => s.trim()).filter(Boolean),
    meaning: meaning.trim(),
    example: example.trim()
  });
  state.items.unshift(newItem);
  enqueueSync({ kind: 'UPSERT_ITEM', item: newItem });
  renderLibrary();
}

function editItem(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  const readingsRaw = prompt(`Lectures pour ${item.char} (séparées par des virgules) :`, (item.readings || []).join(', '));
  if (readingsRaw === null) return;
  const meaning = prompt(`Signification française pour ${item.char} :`, item.meaning);
  if (meaning === null) return;

  item.readings = readingsRaw.split(',').map(s => s.trim()).filter(Boolean);
  item.reading = item.readings.join('・');
  item.meaning = meaning.trim();
  enqueueSync({ kind: 'UPSERT_ITEM', item });
  renderLibrary();
}

function deleteItem(id) {
  if (!confirm('Supprimer cet élément ?')) return;
  const item = state.items.find(i => i.id === id);
  state.items = state.items.filter(i => i.id !== id);
  enqueueSync({ kind: 'DELETE_ITEM', itemId: id, itemType: item ? item.type : 'vocab' });
  renderLibrary();
}

function renderLibrary() {
  const el = document.getElementById('app-content');
  const filtered = state.items.filter(item => {
    if (libFilter === 'kanji' && item.type !== 'kanji') return false;
    if (libFilter === 'vocab' && item.type !== 'vocab') return false;
    if (libSearch) {
      const q = libSearch.toLowerCase();
      return item.char.toLowerCase().includes(q) ||
             item.meaning.toLowerCase().includes(q) ||
             (item.readings || []).some(r => r.includes(q));
    }
    return true;
  });

  el.innerHTML = `
    <div class="card" style="margin-bottom:16px;">
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:12px;">
        <h2>📚 Bibliothèque (${filtered.length})</h2>
        <button class="btn btn-primary btn-sm" onclick="openAddModal()">+ Ajouter</button>
      </div>
      <div style="display:flex; gap:10px; flex-wrap:wrap;">
        <input type="text" style="max-width:260px;" placeholder="Rechercher kanji, kana, français..." value="${libSearch}" oninput="libSearch=this.value; renderLibrary();" />
        <select style="max-width:190px;" onchange="libFilter=this.value; renderLibrary();">
          <option value="all" ${libFilter==='all'?'selected':''}>Tout afficher</option>
          <option value="kanji" ${libFilter==='kanji'?'selected':''}>Kanji uniquement</option>
          <option value="vocab" ${libFilter==='vocab'?'selected':''}>Vocabulaire uniquement</option>
        </select>
      </div>
    </div>

    <div class="card" style="overflow-x:auto;">
      <table>
        <thead>
          <tr>
            <th>Type</th>
            <th>Japonais</th>
            <th>Lectures</th>
            <th>Signification</th>
            <th>Maîtrise</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          ${filtered.map(item => {
            const p = getProgress(item.id);
            return `
              <tr>
                <td><span class="tag ${item.type==='kanji'?'tag-kanji':'tag-vocab'}">${item.type}</span></td>
                <td class="jp" style="font-size:1.2rem; font-weight:700;">${item.char}</td>
                <td class="jp">${(item.readings || []).join(' ・ ') || '—'}</td>
                <td>${item.meaning}</td>
                <td style="min-width:100px;">
                  <div class="progress-bar"><div class="progress-fill" style="width:${p.mastery}%"></div></div>
                  <span style="font-size:0.75rem; color:var(--text-muted);">${p.mastery}%</span>
                </td>
                <td>
                  <button class="btn btn-secondary btn-sm" onclick="editItem('${item.id}')">Éditer</button>
                  <button class="btn btn-secondary btn-sm" style="color:var(--primary);" onclick="deleteItem('${item.id}')">Suppr.</button>
                </td>
              </tr>
            `;
          }).join('')}
        </tbody>
      </table>
    </div>
  `;
}

setPageRenderer(renderLibrary);
initShell('library');