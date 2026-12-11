const INITIAL_ITEMS = [];
const STORAGE_KEY = 'nihongo_n4_state_v2';

function normItem(item) {
  const char = item.char || item.japanese || '';
  const readings = Array.isArray(item.readings)
    ? item.readings
    : (item.reading
        ? String(item.reading).split(/[・,;/]/).map(s => s.trim()).filter(Boolean)
        : []);
  return {
    ...item,
    char,
    readings,
    meaning: item.meaning || ''
  };
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      parsed.items = Array.isArray(parsed.items) ? parsed.items.map(normItem) : [];
      parsed.progress = parsed.progress || {};
      parsed.outbox = Array.isArray(parsed.outbox) ? parsed.outbox : [];
      parsed.historyLog = Array.isArray(parsed.historyLog) ? parsed.historyLog : [];
      return parsed;
    } catch (e) {}
  }
  return {
    userId: localStorage.getItem('userId') || 'default',
    deviceId: 'dev_' + Math.random().toString(36).slice(2, 9),
    serverUrl: window.location.origin.startsWith('http') ? window.location.origin : 'http://localhost:3000',
    lastSync: 0,
    items: INITIAL_ITEMS,
    progress: {},
    outbox: [],
    historyLog: []
  };
}

let state = loadState();
let isOnline = navigator.onLine;
let onPageRender = () => {};

function setPageRenderer(fn) {
  onPageRender = fn;
}

function saveState() {
  localStorage.setItem('userId', state.userId);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  updateBadges();
}

function enqueueSync(event) {
  state.outbox.push({
    ...event,
    timestamp: Date.now()
  });
  saveState();
  if (isOnline) triggerSync();
}

async function triggerSync(forceFullPull = false) {
  updateNetUI();
  if (!isOnline || !state.serverUrl) return;
  try {
    const res = await fetch(`${state.serverUrl.replace(/\/$/, '')}/api/sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: state.userId,
        deviceId: state.deviceId,
        lastSync: forceFullPull ? 0 : state.lastSync,
        outbox: state.outbox
      })
    });
    if (!res.ok) throw new Error('Sync HTTP error');
    const data = await res.json();

    if (Array.isArray(data.items)) {
      const map = forceFullPull ? new Map() : new Map(state.items.map(i => [i.id, i]));
      for (const remoteItem of data.items) {
        if (remoteItem.deletedAt) {
          map.delete(remoteItem.id);
        } else {
          map.set(remoteItem.id, normItem(remoteItem));
        }
      }
      state.items = Array.from(map.values());
    }
    if (data.progress) {
      state.progress = forceFullPull ? data.progress : { ...state.progress, ...data.progress };
    }
    state.outbox = [];
    state.lastSync = data.serverTime || Date.now();
    saveState();
    onPageRender();
  } catch (err) {
    console.warn('Serveur injoignable, conservation locale en file d’attente:', err.message);
    updateNetUI(true);
  }
}

function updateNetUI(syncFailed = false) {
  const pill = document.getElementById('net-status');
  const label = document.getElementById('net-label');
  const outboxInd = document.getElementById('outbox-indicator');
  if (!pill || !label) return;
  if (!isOnline) {
    pill.classList.add('offline');
    label.textContent = 'Hors ligne';
  } else if (syncFailed) {
    pill.classList.add('offline');
    label.textContent = 'En attente';
  } else {
    pill.classList.remove('offline');
    label.textContent = 'Synchronisé';
  }
  if (outboxInd) {
    outboxInd.textContent = state.outbox.length > 0 ? `${state.outbox.length} en attente` : '';
  }
}

function getProgress(itemId) {
  return state.progress[itemId] || {
    reps: 0,
    interval: 0,
    ease: 2.5,
    successCount: 0,
    failCount: 0,
    lastReviewed: 0,
    nextReview: 0,
    mastery: 0,
    streak: 0
  };
}

function recordReview(itemId, quality, mode = 'standard') {
  const p = { ...getProgress(itemId) };
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  if (quality === 1) {
    p.reps = 0;
    p.interval = 0.01;
    p.ease = Math.max(1.3, p.ease - 0.2);
    p.failCount += 1;
    p.streak = 0;
    p.mastery = Math.max(0, p.mastery - 15);
  } else {
    p.successCount += 1;
    p.streak += 1;
    if (p.reps === 0) {
      p.interval = quality === 4 ? 3 : 1;
    } else if (p.reps === 1) {
      p.interval = quality === 4 ? 6 : 3;
    } else {
      const factor = quality === 2 ? 1.2 : (quality === 4 ? p.ease * 1.3 : p.ease);
      p.interval = Math.round(p.interval * factor * 10) / 10;
    }
    p.reps += 1;
    p.ease = Math.max(1.3, p.ease + (quality === 4 ? 0.15 : (quality === 2 ? -0.15 : 0)));
    p.mastery = Math.min(100, p.mastery + (quality === 4 ? 25 : (quality === 3 ? 18 : 10)));
  }

  p.lastReviewed = now;
  p.nextReview = now + p.interval * dayMs;
  state.progress[itemId] = p;

  const today = new Date().toISOString().slice(0, 10);
  let dayEntry = state.historyLog.find(h => h.date === today);
  if (!dayEntry) {
    dayEntry = { date: today, count: 0, success: 0 };
    state.historyLog.push(dayEntry);
  }
  dayEntry.count += 1;
  if (quality >= 2) dayEntry.success += 1;

  enqueueSync({
    kind: 'REVIEW',
    review: {
      reviewId: `${state.deviceId}_${now}_${Math.random().toString(36).slice(2, 7)}`,
      itemId,
      quality,
      mode
    },
    progress: p
  });
}

function getDueItems() {
  const now = Date.now();
  return state.items
    .filter(item => {
      const p = state.progress[item.id];
      return p && p.nextReview <= now;
    })
    .sort((a, b) => {
      const pa = getProgress(a.id);
      const pb = getProgress(b.id);
      const overdueA = (now - pa.nextReview) / 60000;
      const overdueB = (now - pb.nextReview) / 60000;
      const scoreA = overdueA + (pa.failCount * 15) - (pa.reps * 5);
      const scoreB = overdueB + (pb.failCount * 15) - (pb.reps * 5);
      return scoreB - scoreA;
    });
}

function getNewItems() {
  return state.items.filter(item => !state.progress[item.id]);
}

function updateBadges() {
  const bNew = document.getElementById('badge-new');
  const bDue = document.getElementById('badge-due');
  if (bNew) bNew.textContent = getNewItems().length;
  if (bDue) bDue.textContent = getDueItems().length;
}

function initShell(activePage) {
  const headerHtml = `
    <div class="sidebar-backdrop" id="sidebar-backdrop"></div>
    <header>
      <div class="brand">
        <button class="menu-toggle" id="menu-toggle" type="button" aria-label="Menu">☰</button>
        <div class="brand-badge">漢</div>
        <span>Nihongo N4 Master</span>
      </div>
      <div style="display:flex; align-items:center; gap:8px;">
        <span id="outbox-indicator" style="font-size:0.78rem; color:var(--text-muted);"></span>
        <button id="net-status" class="status-pill" onclick="triggerSync()" title="Cliquer pour synchroniser">
          <span class="status-dot"></span>
          <span id="net-label">En ligne</span>
        </button>
      </div>
    </header>
  `;

  const navItems = [
    { id: 'index', href: 'index.html', icon: '🏠', label: 'Accueil', badge: null },
    { id: 'learn', href: 'learn.html', icon: '🌱', label: 'Apprentissage', badge: 'badge-new' },
    { id: 'review', href: 'review.html', icon: '🧠', label: 'Révisions', badge: 'badge-due' },
    { id: 'write', href: 'write.html', icon: '✍️', label: 'Écriture', badge: null },
    { id: 'library', href: 'library.html', icon: '📚', label: 'Bibliothèque', badge: null },
    { id: 'stats', href: 'stats.html', icon: '📊', label: 'Statistiques', badge: null },
    { id: 'settings', href: 'settings.html', icon: '⚙️', label: 'Paramètres', badge: null }
  ];

  const navHtml = `
    <nav class="sidebar" id="main-nav">
      ${navItems.map(n => `
        <a class="nav-btn ${activePage === n.id ? 'active' : ''}" href="${n.href}">
          ${n.icon} <span>${n.label}</span>
          ${n.badge ? `<span class="nav-badge" id="${n.badge}">0</span>` : ''}
        </a>
      `).join('')}
    </nav>
  `;

  const layout = document.querySelector('.layout');
  if (layout) {
    layout.insertAdjacentHTML('beforebegin', headerHtml);
    layout.insertAdjacentHTML('afterbegin', navHtml);
  }

  const menuToggle = document.getElementById('menu-toggle');
  const backdrop = document.getElementById('sidebar-backdrop');
  const closeSidebar = () => document.body.classList.remove('sidebar-open');
  menuToggle?.addEventListener('click', () => document.body.classList.toggle('sidebar-open'));
  backdrop?.addEventListener('click', closeSidebar);

  window.addEventListener('online', () => { isOnline = true; triggerSync(); });
  window.addEventListener('offline', () => { isOnline = false; updateNetUI(); });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(console.error);
    });
  }

  updateBadges();
  updateNetUI();
  onPageRender();
  if (isOnline) triggerSync(true);
}

function loadSessionCounts() {
  try {
    return JSON.parse(sessionStorage.getItem('nihongo_session_counts') || '{}');
  } catch (e) {
    return {};
  }
}

function saveSessionCounts(counts) {
  sessionStorage.setItem('nihongo_session_counts', JSON.stringify(counts));
}