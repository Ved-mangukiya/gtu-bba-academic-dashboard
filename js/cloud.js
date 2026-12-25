// ============================================================
//  GTU BBA Academic Dashboard — Hybrid Ultra-Fast Cloud Storage
//  Instant REST (50-200ms) + Realtime Firebase WebSocket Sync
//  Smooth Anti-Jank Echo Suppression & Debounced Pipelines
// ============================================================

const Cloud = (() => {
  const firebaseConfig = {
    apiKey: "AIzaSyDoQ2zJyE8p4-E712XyF6ewS2EIHw3jhL0",
    authDomain: "bba-pdf-tracker.firebaseapp.com",
    databaseURL: "https://bba-pdf-tracker-default-rtdb.firebaseio.com",
    projectId: "bba-pdf-tracker",
    storageBucket: "bba-pdf-tracker.firebasestorage.app",
    messagingSenderId: "485672952698",
    appId: "1:485672952698:web:12adcdaf389ba75c72acc3"
  };

  const REST_ENDPOINT = "https://bba-pdf-tracker-default-rtdb.firebaseio.com/pdf_tracker.json";
  const ROLLING_BACKUP_KEY = "gtu_bba_rolling_backups_v1";
  const DIRTY_TS_KEY = "gtu_bba_pdf_dirty_ts";

  let db = null;
  let isRemoteUpdate = false;
  let lastSavedCanonical = '';
  let lastLocalSaveTime = 0;
  let onlineResolved = false;
  let _onDataReceived = null;
  let _saveDebounceTimer = null;
  let _pendingData = null;
  let _dataRef = null;
  let _infoRef = null;
  let _pollInterval = null;

  function markDirty(ts) {
    try { localStorage.setItem(DIRTY_TS_KEY, String(ts)); } catch (_) {}
  }

  function clearDirty() {
    try { localStorage.removeItem(DIRTY_TS_KEY); } catch (_) {}
  }

  function getDirtyTs() {
    try { return parseInt(localStorage.getItem(DIRTY_TS_KEY) || '0', 10) || 0; } catch (_) { return 0; }
  }

  function recordRollingBackup(dataObj) {
    try {
      if (!dataObj || !Array.isArray(dataObj.subjects) || !dataObj.subjects.length) return;
      const list = JSON.parse(localStorage.getItem(ROLLING_BACKUP_KEY) || '[]');
      const snap = JSON.stringify(dataObj);
      if (list.length && list[0].payload === snap) return;
      list.unshift({ ts: Date.now(), payload: snap });
      if (list.length > 5) list.length = 5;
      localStorage.setItem(ROLLING_BACKUP_KEY, JSON.stringify(list));
    } catch (_) {}
  }

  // Fast canonical serializer for reliable, jitter-free comparison
  function canonicalize(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(canonicalize);
    const sorted = {};
    Object.keys(obj).sort().forEach(k => {
      const val = obj[k];
      if (val !== undefined) sorted[k] = canonicalize(val);
    });
    return sorted;
  }

  function getCanonicalJSON(obj) {
    try {
      return JSON.stringify(canonicalize(obj));
    } catch (_) {
      return '';
    }
  }

  function updateStatus(state, text) {
    const badge = document.getElementById('cloudBadge');
    if (!badge) return;
    badge.className = `cloud-badge ${state}`;
    badge.innerHTML = `<span class="cloud-dot"></span><span class="cloud-text">${text}</span>`;
    badge.title = 'Click to force cloud sync check';
    badge.style.cursor = 'pointer';
    badge.onclick = () => syncNow();
  }

  // ── INSTANT REST FETCH (Bypasses WebSocket delays & ad-blockers) ──
  async function fetchFromCloud() {
    try {
      const res = await fetch(REST_ENDPOINT, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const cloudData = await res.json();
      
      onlineResolved = true;
      updateStatus('online', 'Cloud Synced ✓');

      const subs = cloudData ? ensureArray(cloudData.subjects) : [];
      if (subs.length > 0) {
        const localDirtyTs = getDirtyTs();
        const cloudTs = Number((cloudData && cloudData._updatedAt) || 0);
        if (localDirtyTs > cloudTs) {
          const local = loadData();
          if (local && Array.isArray(local.subjects) && local.subjects.length) {
            save(local);
          }
          return true;
        }
        const cloudCanonical = getCanonicalJSON(cloudData);
        // Suppress self-echo if saved locally recently with identical data
        const isRecentLocalSave = (Date.now() - lastLocalSaveTime) < 3000;
        if (cloudCanonical && cloudCanonical !== lastSavedCanonical && !isRecentLocalSave) {
          clearDirty();
          lastSavedCanonical = cloudCanonical;
          isRemoteUpdate = true;
          if (typeof _onDataReceived === 'function') {
            _onDataReceived(cloudData, { isRemote: true });
          }
          isRemoteUpdate = false;
        }
      } else if (cloudData === null) {
        // Only seed Firebase when the database node is explicitly null, never on partial/transient responses
        const local = loadData();
        if (local && Array.isArray(local.subjects) && local.subjects.length > 0) {
          save(local);
        }
      }
      return true;
    } catch (err) {
      console.warn('REST sync notice:', err.message);
      return false;
    }
  }

  // ── INSTANT REST PUSH (Guaranteed immediate save) ────────
  async function pushToCloudREST(data) {
    try {
      const payload = JSON.stringify(data);
      const res = await fetch(REST_ENDPOINT, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: payload
      });
      if (res.ok) {
        onlineResolved = true;
        updateStatus('online', 'Cloud Synced ✓');
        return true;
      }
    } catch (e) {
      console.warn('REST push notice:', e.message);
    }
    return false;
  }

  function syncNow() {
    updateStatus('syncing', 'Syncing...');
    if (db) {
      try { firebase.database().goOnline(); } catch (_) {}
    }
    fetchFromCloud().then(ok => {
      if (ok) {
        updateStatus('online', 'Cloud Synced ✓');
      } else {
        updateStatus('offline', 'Local Saved · Offline');
      }
    });
  }

  function init(onDataReceived) {
    _onDataReceived = onDataReceived;
    updateStatus('syncing', 'Connecting Cloud...');

    // 1. INSTANT REST LOAD (Executes within 50-200ms on page load!)
    fetchFromCloud();

    // 2. Periodic background pulse for multi-device synchronization
    if (_pollInterval) clearInterval(_pollInterval);
    _pollInterval = setInterval(() => {
      if (!document.hidden && !isRemoteUpdate && (Date.now() - lastLocalSaveTime > 4000)) {
        fetchFromCloud();
      }
    }, 20000);

    // 3. Initialize Firebase Realtime DB SDK for live push streams
    if (typeof firebase !== 'undefined') {
      try {
        if (!firebase.apps.length) {
          firebase.initializeApp(firebaseConfig);
        }
        db = firebase.database();
        try { firebase.database().goOnline(); } catch (_) {}

        // Clean up any previous listeners
        if (_infoRef) try { _infoRef.off('value'); } catch (_) {}
        if (_dataRef) try { _dataRef.off('value'); } catch (_) {}

        // Listen on connection state
        _infoRef = db.ref('.info/connected');
        _infoRef.on('value', (snap) => {
          if (snap.val() === true) {
            onlineResolved = true;
            updateStatus('online', 'Cloud Synced ✓');
          }
        });

        // Listen on live data changes
        _dataRef = db.ref('pdf_tracker');
        _dataRef.on('value', (snapshot) => {
          onlineResolved = true;
          updateStatus('online', 'Cloud Synced ✓');
          const cloudData = snapshot.val();
          const subs = cloudData ? ensureArray(cloudData.subjects) : [];
          if (subs.length > 0) {
            const localDirtyTs = getDirtyTs();
            const cloudTs = Number((cloudData && cloudData._updatedAt) || 0);
            if (localDirtyTs > cloudTs) {
              const local = loadData();
              if (local && Array.isArray(local.subjects) && local.subjects.length) {
                save(local);
              }
              return;
            }
            const cloudCanonical = getCanonicalJSON(cloudData);
            const isRecentLocalSave = (Date.now() - lastLocalSaveTime) < 3000;
            if (cloudCanonical && cloudCanonical !== lastSavedCanonical && !isRecentLocalSave) {
              clearDirty();
              lastSavedCanonical = cloudCanonical;
              isRemoteUpdate = true;
              try {
                if (typeof _onDataReceived === 'function') {
                  _onDataReceived(cloudData, { isRemote: true });
                }
              } catch(e) {
                console.error('onDataReceived error:', e);
              }
              isRemoteUpdate = false;
            }
          }
        });
      } catch(e) {
        console.warn('Firebase SDK init warning (REST fallback active):', e);
      }
    }

    // Fallback: If network is offline after 4s, show clean local active state
    setTimeout(() => {
      if (!onlineResolved) {
        updateStatus('offline', 'Local Saved · Click to Sync');
      }
    }, 4000);
  }

  function save(data, onError) {
    // Safety guard: never push an empty subjects array over cloud state
    if (!data || !Array.isArray(data.subjects) || data.subjects.length === 0) return;

    const now = Date.now();
    data._updatedAt = now;

    // 1. Optimistic Local Save + Rolling Backup Checkpoint (0ms)
    saveData(data);
    recordRollingBackup(data);
    markDirty(now);
    lastSavedCanonical = getCanonicalJSON(data);
    lastLocalSaveTime = now;
    _pendingData = null;

    if (isRemoteUpdate) return;
    updateStatus('syncing', 'Syncing...');

    const onOk = () => {
      clearDirty();
      onlineResolved = true;
      updateStatus('online', 'Cloud Synced ✓');
    };
    const onFail = (err) => {
      updateStatus('offline', 'Local Saved · Offline');
      if (typeof onError === 'function') onError(err);
    };

    // Single authoritative push path to prevent concurrent REST + SDK double-write races
    if (db && onlineResolved) {
      db.ref('pdf_tracker').set(data).then(onOk).catch(() => {
        pushToCloudREST(data).then(ok => ok ? onOk() : onFail(new Error('Sync failed')));
      });
    } else {
      pushToCloudREST(data).then(ok => ok ? onOk() : onFail(new Error('REST sync failed')));
    }
  }

  function flushPending() {
    if (_saveDebounceTimer) {
      clearTimeout(_saveDebounceTimer);
      _saveDebounceTimer = null;
    }
    if (_pendingData) {
      save(_pendingData);
    } else if (getDirtyTs() > 0 && navigator.onLine) {
      const local = loadData();
      if (local && Array.isArray(local.subjects) && local.subjects.length) save(local);
    }
  }

  // Throttled / Debounced Cloud Save for frequent keystrokes
  function saveDebounced(data, delay = 500, onError) {
    const now = Date.now();
    data._updatedAt = now;
    saveData(data);
    markDirty(now);
    _pendingData = data;
    lastSavedCanonical = getCanonicalJSON(data);
    lastLocalSaveTime = now;
    if (_saveDebounceTimer) clearTimeout(_saveDebounceTimer);
    _saveDebounceTimer = setTimeout(() => {
      save(data, onError);
    }, delay);
  }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', flushPending);
    window.addEventListener('pagehide', flushPending);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') flushPending();
      });
    }
  }

  return { init, save, saveDebounced, syncNow, flushPending, getCanonicalJSON };
})();

if (typeof window !== 'undefined') {
  window.Cloud = Cloud;
}
