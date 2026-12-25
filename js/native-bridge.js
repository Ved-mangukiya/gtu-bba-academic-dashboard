// ============================================================
//  GTU BBA Academic OS — Native Permissions & 11:30 AM Reminder Bridge
//  Supports Capacitor Android LocalNotifications + Browser Notifications + WhatsApp Queue
// ============================================================

const NativeBridge = (() => {
  const WA_QUEUE_URL = 'https://bba-pdf-tracker-default-rtdb.firebaseio.com/whatsapp_queue';

  function isCapacitor() {
    return !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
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
            body: 'All lectures defaulted to Attended (Green). Tap to mark any bunked lectures & notes!',
            schedule: { on: { hour, minute }, allowWhileIdle: true, repeats: true }
          }]
        });
        return { ok: true, message: `Daily ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} Android notification scheduled!` };
      } catch (e) {
        return { ok: false, message: 'Android notification error: ' + (e.message || e) };
      }
    }

    if ('Notification' in window) {
      const res = await Notification.requestPermission();
      if (res === 'granted') {
        new Notification('GTU BBA · Reminder Enabled', {
          body: `Daily ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')} check-in enabled for browser/PWA.`
        });
        return { ok: true, message: 'Browser/PWA notification permission granted!' };
      }
      return { ok: false, message: 'Browser notification permission denied.' };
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
      return { ok: true, message: 'Test notification will fire in 2 seconds!' };
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('GTU BBA · 11:30 AM Check-in', { body: 'Test alert: How many lectures did you bunk today?' });
      return { ok: true, message: 'Test notification shown!' };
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
    const res = await fetch(`${WA_QUEUE_URL}/${jobId}.json`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    return res.ok;
  }

  return { isCapacitor, requestAndScheduleDaily, sendTestNotification, sendWhatsAppCheckin };
})();
window.NativeBridge = NativeBridge;
