const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'nihongo.db');

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Initialisation SQLite
const db = new Database(DB_PATH);
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS items (
    user_id TEXT NOT NULL,
    id TEXT NOT NULL,
    type TEXT NOT NULL,
    data_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    deleted_at INTEGER DEFAULT NULL,
    PRIMARY KEY (user_id, id)
  );

  CREATE TABLE IF NOT EXISTS srs_progress (
    user_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    progress_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, item_id)
  );

  CREATE TABLE IF NOT EXISTS review_logs (
    review_id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    item_id TEXT NOT NULL,
    quality INTEGER NOT NULL,
    mode TEXT,
    reviewed_at INTEGER NOT NULL,
    device_id TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_items_user_updated ON items(user_id, updated_at);
  CREATE INDEX IF NOT EXISTS idx_srs_user_updated ON srs_progress(user_id, updated_at);
  CREATE INDEX IF NOT EXISTS idx_logs_user ON review_logs(user_id, reviewed_at);
`);

// Healthcheck
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', time: Date.now() });
});

// Synchronisation différentielle et résolution de conflits sans perte
app.post('/api/sync', (req, res) => {
  const { userId = 'default', deviceId = 'unknown', lastSync = 0, outbox = [] } = req.body || {};
  const serverNow = Date.now();

  const upsertItemStmt = db.prepare(`
    INSERT INTO items (user_id, id, type, data_json, updated_at, deleted_at)
    VALUES (@user_id, @id, @type, @data_json, @updated_at, @deleted_at)
    ON CONFLICT(user_id, id) DO UPDATE SET
      type = excluded.type,
      data_json = excluded.data_json,
      updated_at = excluded.updated_at,
      deleted_at = excluded.deleted_at
    WHERE excluded.updated_at >= items.updated_at
  `);

  const insertReviewStmt = db.prepare(`
    INSERT OR IGNORE INTO review_logs (review_id, user_id, item_id, quality, mode, reviewed_at, device_id)
    VALUES (@review_id, @user_id, @item_id, @quality, @mode, @reviewed_at, @device_id)
  `);

  const upsertSrsStmt = db.prepare(`
    INSERT INTO srs_progress (user_id, item_id, progress_json, updated_at)
    VALUES (@user_id, @item_id, @progress_json, @updated_at)
    ON CONFLICT(user_id, item_id) DO UPDATE SET
      progress_json = excluded.progress_json,
      updated_at = excluded.updated_at
    WHERE excluded.updated_at >= srs_progress.updated_at
  `);

  const getSrsStmt = db.prepare(`SELECT progress_json, updated_at FROM srs_progress WHERE user_id = ? AND item_id = ?`);

  const runSync = db.transaction(() => {
    for (const evt of outbox) {
      const ts = Number(evt.timestamp) || serverNow;
      if (evt.kind === 'UPSERT_ITEM' && evt.item && evt.item.id) {
        upsertItemStmt.run({
          user_id: userId,
          id: evt.item.id,
          type: evt.item.type || 'vocab',
          data_json: JSON.stringify(evt.item),
          updated_at: ts,
          deleted_at: null
        });
      } else if (evt.kind === 'DELETE_ITEM' && evt.itemId) {
        upsertItemStmt.run({
          user_id: userId,
          id: evt.itemId,
          type: evt.itemType || 'vocab',
          data_json: JSON.stringify({ id: evt.itemId }),
          updated_at: ts,
          deleted_at: ts
        });
      } else if (evt.kind === 'REVIEW' && evt.review) {
        const r = evt.review;
        insertReviewStmt.run({
          review_id: r.reviewId || `${deviceId}_${ts}_${Math.random().toString(36).slice(2, 8)}`,
          user_id: userId,
          item_id: r.itemId,
          quality: r.quality,
          mode: r.mode || 'standard',
          reviewed_at: ts,
          device_id: deviceId
        });

        // Fusion intelligente SRS : cumule les compteurs si révisions concurrentes
        const existing = getSrsStmt.get(userId, r.itemId);
        let merged = evt.progress || {};
        if (existing) {
          const prev = JSON.parse(existing.progress_json);
          merged = {
            ...prev,
            ...merged,
            reps: Math.max(prev.reps || 0, merged.reps || 0),
            successCount: Math.max(prev.successCount || 0, merged.successCount || 0),
            failCount: Math.max(prev.failCount || 0, merged.failCount || 0),
            lastReviewed: Math.max(prev.lastReviewed || 0, merged.lastReviewed || 0),
            nextReview: ts >= existing.updated_at ? merged.nextReview : prev.nextReview,
            ease: ts >= existing.updated_at ? merged.ease : prev.ease,
            interval: ts >= existing.updated_at ? merged.interval : prev.interval,
            mastery: Math.max(prev.mastery || 0, merged.mastery || 0)
          };
        }
        upsertSrsStmt.run({
          user_id: userId,
          item_id: r.itemId,
          progress_json: JSON.stringify(merged),
          updated_at: Math.max(ts, existing ? existing.updated_at : 0)
        });
      }
    }
  });

  runSync();

  // Renvoyer toutes les modifications survenues depuis lastSync
  const items = db.prepare(`SELECT id, type, data_json, updated_at, deleted_at FROM items WHERE user_id = ? AND updated_at > ?`).all(userId, lastSync);
  const progress = db.prepare(`SELECT item_id, progress_json, updated_at FROM srs_progress WHERE user_id = ? AND updated_at > ?`).all(userId, lastSync);
  const stats = db.prepare(`SELECT COUNT(*) as totalLogs FROM review_logs WHERE user_id = ?`).get(userId);

  res.json({
    serverTime: serverNow,
    items: items.map(row => ({
      ...JSON.parse(row.data_json),
      updatedAt: row.updated_at,
      deletedAt: row.deleted_at
    })),
    progress: progress.reduce((acc, row) => {
      acc[row.item_id] = JSON.parse(row.progress_json);
      return acc;
    }, {}),
    totalLogs: stats.totalLogs
  });
});

const crypto = require("crypto");

// Exemple avec express.json({ limit: "5mb" }) déjà activé sur ton app
app.post("/api/import", (req, res) => {
  try {
    const userId = req.body.user_id || req.query.user_id || "default";
    const replaceExisting = Boolean(req.body.replace);
    const raw = req.body.data;

    if (!raw) {
      return res.status(400).json({ error: "Aucune donnée JSON reçue." });
    }

    const entries = Array.isArray(raw)
      ? raw
      : [
          ...(Array.isArray(raw.kanji)
            ? raw.kanji.map((x) => ({ ...x, type: x.type || "kanji" }))
            : []),
          ...(Array.isArray(raw.vocab)
            ? raw.vocab.map((x) => ({ ...x, type: x.type || "vocab" }))
            : []),
        ];

    if (entries.length === 0) {
      return res.status(400).json({ error: "Aucune entrée valide trouvée dans le JSON." });
    }

    const now = Date.now();

    // Version transactionnelle (adaptable à better-sqlite3 ou sqlite3)
    if (typeof db.transaction === "function") {
      const insert = db.prepare(`
        INSERT OR REPLACE INTO items (user_id, id, type, data_json, updated_at, deleted_at)
        VALUES (?, ?, ?, ?, ?, NULL)
      `);

      const tx = db.transaction(() => {
        if (replaceExisting) {
          db.prepare("DELETE FROM items WHERE user_id = ?").run(userId);
        }
        for (const item of entries) {
          const type = item.type || "vocab";
          const japanese = item.japanese ?? "";
          const id =
            item.id ||
            `${type}_${crypto
              .createHash("sha1")
              .update(`${type}:${japanese}`)
              .digest("hex")
              .slice(0, 12)}`;

          const payload =
            item.data_json && typeof item.data_json === "object"
              ? item.data_json
              : {
                  japanese,
                  reading: item.reading ?? "",
                  meaning: item.meaning ?? "",
                };

          insert.run(userId, id, type, JSON.stringify(payload), now);
        }
      });

      tx();
    } else {
      db.serialize(() => {
        if (replaceExisting) {
          db.run("DELETE FROM items WHERE user_id = ?", [userId]);
        }
        const stmt = db.prepare(`
          INSERT OR REPLACE INTO items (user_id, id, type, data_json, updated_at, deleted_at)
          VALUES (?, ?, ?, ?, ?, NULL)
        `);
        for (const item of entries) {
          const type = item.type || "vocab";
          const japanese = item.japanese ?? "";
          const id =
            item.id ||
            `${type}_${crypto
              .createHash("sha1")
              .update(`${type}:${japanese}`)
              .digest("hex")
              .slice(0, 12)}`;
          const payload =
            item.data_json && typeof item.data_json === "object"
              ? item.data_json
              : {
                  japanese,
                  reading: item.reading ?? "",
                  meaning: item.meaning ?? "",
                };
          stmt.run(userId, id, type, JSON.stringify(payload), now);
        }
        stmt.finalize();
      });
    }

    res.json({ ok: true, imported: entries.length, replaced: replaceExisting });
  } catch (err) {
    console.error("Erreur import JSON:", err);
    res.status(500).json({ error: err.message || "Erreur interne lors de l'import." });
  }
});

app.post('/api/reset-training', (req, res) => {
  try {
    const userId = req.body?.userId || req.body?.user_id || req.query?.userId || 'default';

    if (typeof db.transaction === 'function') {
      const resetTx = db.transaction((uid) => {
        const logsInfo = db.prepare('DELETE FROM review_logs WHERE user_id = ?').run(uid);
        const srsInfo = db.prepare('DELETE FROM srs_progress WHERE user_id = ?').run(uid);
        return {
          deletedLogs: logsInfo.changes ?? 0,
          deletedSrs: srsInfo.changes ?? 0,
        };
      });
      const result = resetTx(userId);
      return res.json({ ok: true, userId, ...result });
    }

    db.serialize(() => {
      db.run('DELETE FROM review_logs WHERE user_id = ?', [userId]);
      db.run('DELETE FROM srs_progress WHERE user_id = ?', [userId], function (err) {
        if (err) {
          return res.status(500).json({ error: err.message });
        }
        return res.json({ ok: true, userId });
      });
    });
  } catch (err) {
    console.error('Erreur reset entraînement:', err);
    res.status(500).json({ error: err.message || 'Erreur interne' });
  }
});

// Fallback SPA
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Nihongo N4 Sync Server running on http://0.0.0.0:${PORT}`);
});
