// ============================================================
//  GTU BBA Academic OS — Native Android StatusBar, Theme & 11:30 AM Bridge
// ============================================================

const NativeBridge = (() => {
  const WA_QUEUE_URL = 'https://bba-pdf-tracker-default-rtdb.firebaseio.com/whatsapp_queue';
  const THEME_STORAGE_KEY = 'gtu_theme_pref';

  function isCapacitor() {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
  }

  function resolveTheme(pref) {
    const mode = pref || localStorage.getItem(THEME_STORAGE_KEY) || 'system';
    if (mode === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return mode === 'dark' ? 'dark' : 'light';
  }

  function syncAndroidSystemBars(pref) {
    if (pref) {
      try { localStorage.setItem(THEME_STORAGE_KEY, pref); } catch (_) {}
    }
    const resolved = resolveTheme(pref);
    const isDark = resolved === 'dark';

    document.documentElement.setAttribute('data-theme', resolved);
    if (document.body) {
      document.body.classList.toggle('dark-mode', isDark);
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', isDark ? '#0B0D10' : '#F7F5F2');
    }

    try {
      const sb = window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.StatusBar;
      if (sb) {
        Promise.resolve()
          .then(() => sb.setOverlaysWebView({ overlay: false }))
          .then(() => sb.setStyle({ style: isDark ? 'DARK' : 'LIGHT' }))
          .then(() => sb.setBackgroundColor({ color: isDark ? '#0B0D10' : '#F7F5F2' }))
          .catch(() => {});
      }
    } catch (_) {}
    return resolved;
  }

  function getThemePref() {
    return localStorage.getItem(THEME_STORAGE_KEY) || 'system';
  }

  function getLocalNotifPlugin() {
    return window.Capacitor && window.Capacitor.Plugins && window.Capacitor.Plugins.LocalNotifications;
  }

  async function requestAndScheduleDaily(hour = 11, minute = 30) {
    const plugin = getLocalNotifPlugin();
    if (plugin) {
      try {
        const perm = await plugin.requestPermissions();
        if (perm && perm.display !== 'granted') {
          return { ok: false, message: 'Notification permission denied on Android.' };
        }
        await plugin.cancel({ notifications: [{ id: 1130 }] }).catch(() => {});
        await plugin.schedule({
          notifications: [{
            id: 1130,
            title: 'GTU BBA · 11:30 AM Bunk Check',
            body: 'All lectures defaulted to Attended (Green). Tap to mark any bunked lectures & notes.',
            schedule: { on: { hour, minute }, allowWhileIdle: true, repeats: true }
          }]
        });
        return { ok: true, message: `Daily ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} reminder scheduled.` };
      } catch (e) {
        return { ok: false, message: 'Android notification error: ' + (e.message || e) };
      }
    }

    if ('Notification' in window) {
      const res = await Notification.requestPermission();
      if (res === 'granted') {
        new Notification('GTU BBA · Reminder Enabled', {
          body: `Daily ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} check-in enabled.`
        });
        return { ok: true, message: 'Browser/PWA notifications enabled.' };
      }
      return { ok: false, message: 'Notification permission denied.' };
    }
    return { ok: false, message: 'Notifications not supported on this device.' };
  }

  async function sendTestNotification() {
    const plugin = getLocalNotifPlugin();
    if (plugin) {
      await plugin.requestPermissions();
      await plugin.schedule({
        notifications: [{
          id: 9999,
          title: 'GTU BBA · 11:30 AM Check-in',
          body: 'Test alert: How many lectures did you bunk today?',
          schedule: { at: new Date(Date.now() + 2000) }
        }]
      });
      return { ok: true, message: 'Test notification firing in 2 seconds.' };
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('GTU BBA · 11:30 AM Check-in', { body: 'Test alert: How many lectures did you bunk today?' });
      return { ok: true, message: 'Test notification shown.' };
    }
    return { ok: false, message: 'Enable notification permission first.' };
  }

  async function sendWhatsAppCheckin(summaryText) {
    const jobId = 'wa_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    const payload = {
      id: jobId,
      to: 'me',
      msg: summaryText,
      status: 'pending',
      createdAt: new Date().toISOString(),
      source: 'academic-os-app'
    };
    try {
      const res = await fetch(`${WA_QUEUE_URL}/${jobId}.json`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (getThemePref() === 'system') syncAndroidSystemBars('system');
    });
  }

  return {
    isCapacitor, resolveTheme, syncAndroidSystemBars, getThemePref,
    requestAndScheduleDaily, sendTestNotification, sendWhatsAppCheckin
  };
})();
window.NativeBridge = NativeBridge;
