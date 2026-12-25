// ============================================================
//  GTU BBA Academic OS — Date-Range 75% Attendance Guardian & 3-Year Planner
//  Auto-Green Default + Multi-Select Bunk + Custom Date Range + Bunk Logbook
// ============================================================

const AcademicOS = (() => {
  const STORAGE_KEY = 'gtu_bba_academic_os_v2';
  const RTDB_URL = 'https://bba-pdf-tracker-default-rtdb.firebaseio.com/academic_os.json';
  const MIN_PCT = 75;
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const QUICK_CHIPS = ['Locho / Food', 'Friends Outing', 'Medical', 'Committee Work', 'Overslept'];

  let state = null;
  let lastCanonical = '';
  let lastLocalSave = 0;

  // UI View Filters (ephemeral)
  let activeSegment = 'today'; // 'today' | 'guardian' | 'schedule'
  let selectedDate = todayStr();
  let selectedTtDay = (() => {
    const dc = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date().getDay()];
    return DAYS.includes(dc) ? dc : 'MON';
  })();
  let ttEditMode = false;
  let showAddSubjDrawer = false;
  let rangePreset = 'month'; // 'week' | 'month' | 'sem' | 'custom'
  let customStart = monthStartStr();
  let customEnd = todayStr();
  let selectedSlots = new Set();

  function todayStr() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function monthStartStr() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
  }

  function weekStartStr() {
    const d = new Date();
    const diff = (d.getDay() + 6) % 7; // Monday=0
    d.setDate(d.getDate() - diff);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function parseDateLocal(str) {
    const [y, m, d] = str.split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  function formatDateLocal(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function dayCodeOf(dateStr) {
    const d = parseDateLocal(dateStr);
    return ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][d.getDay()];
  }

  function slotHasEnded(dateStr, timeRange) {
    const today = todayStr();
    if (dateStr < today) return true;
    if (dateStr > today) return false;
    // Parse end time like "07:00-08:00" or "07:00–08:00"
    const m = String(timeRange || '').match(/(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/);
    if (!m) return true;
    const endH = parseInt(m[3], 10);
    const endM = parseInt(m[4], 10);
    const now = new Date();
    return (now.getHours() * 60 + now.getMinutes()) >= (endH * 60 + endM);
  }

  function getDefaultState() {
    return {
      activeSem: 1,
      minAttendancePct: 75,
      reminderTime: '11:30',
      semesters: {
        sem_1: {
          label: 'Sem 1 (2026–27)',
          startDate: '2026-07-01',
          endDate: '2026-11-30',
          subjects: [
            { id: 'PPM', code: 'BB01001011', name: 'Principles & Practices of Management' },
            { id: 'FA',  code: 'BB01001021', name: 'Financial Accounting' },
            { id: 'BSL', code: 'BB01001031', name: 'Business Statistics & Logic' },
            { id: 'GCE', code: 'BB01001041', name: 'General & Communicative English' },
            { id: 'IKS', code: 'BB01001051', name: 'Indian Knowledge Systems' },
            { id: 'FES', code: 'BB01001061', name: 'Fundamentals of ESG' }
          ],
          timetable: {
            MON: [
              { time: '07:00–08:00', subjectId: 'PPM', note: 'NT' },
              { time: '08:00–09:00', subjectId: 'FES', note: 'PK' },
              { time: '09:15–10:15', subjectId: 'FA',  note: 'LT' },
              { time: '10:15–11:15', subjectId: 'GCE', note: 'T (NT/HB)' }
            ],
            TUE: [
              { time: '07:00–08:00', subjectId: 'BSL', note: 'KK' },
              { time: '08:00–09:00', subjectId: 'IKS', note: 'JP' },
              { time: '09:15–10:15', subjectId: 'GCE', note: 'HB' },
              { time: '10:15–11:15', subjectId: 'PPM', note: 'NT' }
            ],
            WED: [
              { time: '07:00–08:00', subjectId: 'BSL', note: 'BP' },
              { time: '08:00–09:00', subjectId: 'PPM', note: 'KK' },
              { time: '09:15–10:15', subjectId: 'FA',  note: 'KG' },
              { time: '10:15–11:15', subjectId: 'BSL', note: 'T (KK/JP)' }
            ],
            THU: [
              { time: '07:00–08:00', subjectId: 'FA',  note: 'KG' },
              { time: '08:00–09:00', subjectId: 'BSL', note: 'KK' },
              { time: '09:15–10:15', subjectId: 'PPM', note: 'T (HB/NT)' },
              { time: '10:15–11:15', subjectId: 'GCE', note: 'HB' }
            ],
            FRI: [
              { time: '07:00–08:00', subjectId: 'GCE', note: 'NT' },
              { time: '08:00–09:00', subjectId: 'FES', note: 'PK' },
              { time: '09:15–10:15', subjectId: 'IKS', note: 'JP' },
              { time: '10:15–11:15', subjectId: 'FA',  note: 'T (LT/KG)' }
            ],
            SAT: []
          },
          recordsByDate: {},
          exams: [
            { id: 'w26-ppm', title: 'PPM — GTU Winter 2026 Theory (70M)', date: '2027-01-01', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-fa',  title: 'FA — GTU Winter 2026 Theory (70M)',  date: '2027-01-02', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-bsl', title: 'BSL — GTU Winter 2026 Theory (70M)', date: '2027-01-04', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-gce', title: 'GCE — GTU Winter 2026 Theory (70M)', date: '2027-01-05', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-iks', title: 'IKS — GTU Winter 2026 Theory (50M)', date: '2027-01-06', time: '10:30 AM – 12:00 PM', done: false },
            { id: 'w26-fes', title: 'FES — GTU Winter 2026 Theory (50M)', date: '2027-01-07', time: '10:30 AM – 12:00 PM', done: false }
          ]
        },
        sem_2: { label: 'Sem 2 (2027)', startDate: '2027-01-18', endDate: '2027-05-31', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [] },
        sem_3: { label: 'Sem 3 (2027–28)', startDate: '2027-07-01', endDate: '2027-11-30', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [] },
        sem_4: { label: 'Sem 4 (2028)', startDate: '2028-01-15', endDate: '2028-05-31', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [] },
        sem_5: { label: 'Sem 5 (2028–29)', startDate: '2028-07-01', endDate: '2028-11-30', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [] },
        sem_6: { label: 'Sem 6 (2029)', startDate: '2029-01-15', endDate: '2029-05-31', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [] }
      }
    };
  }

  function loadLocal() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  }

  function saveLocal(obj) {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(obj)); } catch (_) {}
  }

  function normalizeState(raw) {
    if (!raw || typeof raw !== 'object') return getDefaultState();
    const out = Object.assign(getDefaultState(), raw);
    const fixedSems = {};
    const srcSems = raw.semesters;
    for (let i = 1; i <= 6; i++) {
      const k = `sem_${i}`;
      let found = null;
      if (Array.isArray(srcSems)) found = srcSems[i] || null;
      else if (srcSems && typeof srcSems === 'object') found = srcSems[k] || srcSems[String(i)] || null;
      fixedSems[k] = Object.assign({}, out.semesters[k], found || {});
      if (!Array.isArray(fixedSems[k].subjects)) fixedSems[k].subjects = [];
      if (!fixedSems[k].timetable || typeof fixedSems[k].timetable !== 'object') fixedSems[k].timetable = { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] };
      if (!fixedSems[k].recordsByDate || typeof fixedSems[k].recordsByDate !== 'object') fixedSems[k].recordsByDate = {};
      if (!Array.isArray(fixedSems[k].exams)) fixedSems[k].exams = [];
    }
    out.semesters = fixedSems;
    return out;
  }

  async function pullCloud() {
    try {
      const res = await fetch(RTDB_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const cloud = await res.json();
      if (cloud && cloud.semesters) {
        const normalized = normalizeState(cloud);
        const cJson = JSON.stringify(normalized);
        if (cJson !== lastCanonical && Date.now() - lastLocalSave > 2500) {
          lastCanonical = cJson;
          state = normalized;
          saveLocal(state);
          render();
          if (Array.isArray(cloud.semesters)) pushCloud();
        }
      } else {
        await pushCloud();
      }
    } catch (_) {}
  }

  async function pushCloud() {
    saveLocal(state);
    lastLocalSave = Date.now();
    lastCanonical = JSON.stringify(state);
    try {
      await fetch(RTDB_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: lastCanonical
      });
    } catch (_) {}
  }

  function getActiveSemNum() {
    try {
      const appData = window.App && typeof window.App.getData === 'function' ? window.App.getData() : null;
      if (appData && appData.settings && appData.settings.currentSem) {
        return parseInt(appData.settings.currentSem, 10) || 1;
      }
    } catch (_) {}
    return state.activeSem || 1;
  }

  function getActiveSem() {
    const n = getActiveSemNum();
    state.activeSem = n;
    const key = `sem_${n}`;
    if (!state.semesters[key]) {
      state.semesters[key] = { label: `Sem ${n}`, startDate: todayStr(), endDate: todayStr(), subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [] };
    }
    const sem = state.semesters[key];
    if (!sem.subjects) sem.subjects = [];
    if (!sem.timetable) sem.timetable = { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] };
    if (!sem.recordsByDate) sem.recordsByDate = {};
    if (!sem.exams) sem.exams = [];
    return sem;
  }

  function getRangeBounds(sem) {
    const today = todayStr();
    const semStart = sem.startDate || '2026-07-01';
    const semEnd = sem.endDate && sem.endDate < today ? sem.endDate : today;
    if (rangePreset === 'week') return [weekStartStr(), today];
    if (rangePreset === 'month') return [monthStartStr() < semStart ? semStart : monthStartStr(), today];
    if (rangePreset === 'sem') return [semStart, semEnd];
    return [customStart || semStart, customEnd || today];
  }

  // Compute date-range attendance across any startDate..endDate
  function computeRangeStats(sem, startStr, endStr) {
    const subjStats = {};
    (sem.subjects || []).forEach(s => { subjStats[s.id] = { attended: 0, bunked: 0, cancelled: 0, total: 0 }; });

    let totalAtt = 0, totalBunk = 0, totalCon = 0;
    const bunkLog = [];

    const cur = parseDateLocal(startStr);
    const end = parseDateLocal(endStr);
    const today = todayStr();
    if (end > parseDateLocal(today)) end.setTime(parseDateLocal(today).getTime());
    if (sem.endDate && end > parseDateLocal(sem.endDate)) {
      end.setTime(parseDateLocal(sem.endDate).getTime());
    }

    while (cur <= end) {
      const ds = formatDateLocal(cur);
      const dc = dayCodeOf(ds);
      const slots = (sem.timetable && sem.timetable[dc]) ? sem.timetable[dc] : [];
      const dayRec = (sem.recordsByDate && sem.recordsByDate[ds]) ? sem.recordsByDate[ds] : null;

      if (dayRec && dayRec.wholeDay === 'holiday') {
        cur.setDate(cur.getDate() + 1);
        continue;
      }

      slots.forEach((slot, idx) => {
        if (!slotHasEnded(ds, slot.time) && !(dayRec && dayRec.slots && dayRec.slots[idx]) && !(dayRec && dayRec.wholeDay === 'bunk')) {
          return; // future/ongoing slot today not marked yet
        }
        const ov = (dayRec && dayRec.slots && dayRec.slots[idx]) ? dayRec.slots[idx] : null;
        let status = 'present';
        let note = '';
        if (dayRec && dayRec.wholeDay === 'bunk') {
          status = 'bunk';
          note = dayRec.wholeDayNote || 'Whole day bunk';
        }
        if (ov) {
          status = ov.status || 'present';
          note = ov.note || note;
        }
        if (!subjStats[slot.subjectId]) {
          subjStats[slot.subjectId] = { attended: 0, bunked: 0, cancelled: 0, total: 0 };
        }
        if (status === 'cancelled') {
          subjStats[slot.subjectId].cancelled++;
          return;
        }
        subjStats[slot.subjectId].total++;
        totalCon++;
        if (status === 'present') {
          subjStats[slot.subjectId].attended++;
          totalAtt++;
        } else {
          subjStats[slot.subjectId].bunked++;
          totalBunk++;
          bunkLog.push({ date: ds, subjectId: slot.subjectId, time: slot.time, note });
        }
      });
      cur.setDate(cur.getDate() + 1);
    }

    bunkLog.sort((a, b) => b.date.localeCompare(a.date));
    return { subjStats, totalAtt, totalBunk, totalCon, bunkLog };
  }

  function calc75Advice(attended, total) {
    const pct = total > 0 ? (attended / total) * 100 : 100;
    const minFrac = MIN_PCT / 100;
    let status = 'ok';
    let advice = 'On track (≥75%)';
    if (total === 0) {
      advice = 'No lectures in range';
    } else if (pct >= MIN_PCT) {
      const safeBunk = Math.floor((attended - minFrac * total) / minFrac);
      status = pct < 78 ? 'warn' : 'ok';
      advice = safeBunk > 0 ? `Safe to bunk ${safeBunk} lec${safeBunk > 1 ? 's' : ''}` : 'At 75% edge — attend next';
    } else {
      const need = Math.ceil((minFrac * total - attended) / (1 - minFrac));
      status = 'danger';
      advice = `Attend next ${need} lec${need > 1 ? 's' : ''} for 75%`;
    }
    return { pct, status, advice };
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function daysUntil(dateStr) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    return Math.round((parseDateLocal(dateStr) - now) / 86400000);
  }

  // ── Actions ──────────────────────────────────────────────
  function init() {
    state = normalizeState(state || loadLocal() || getDefaultState());
    state.activeSem = getActiveSemNum();
    render();
    pullCloud();
  }

  function setSem(n) {
    state.activeSem = n;
    selectedSlots.clear();
    pushCloud();
    render();
  }

  function setSegment(seg) {
    activeSegment = seg || 'today';
    render();
  }

  function setTtDay(day) {
    if (DAYS.includes(day)) selectedTtDay = day;
    render();
  }

  function toggleTtEditMode() {
    ttEditMode = !ttEditMode;
    render();
  }

  function toggleAddSubjDrawer() {
    showAddSubjDrawer = !showAddSubjDrawer;
    render();
  }

  function shiftSelectedDate(deltaDays) {
    const d = parseDateLocal(selectedDate);
    d.setDate(d.getDate() + deltaDays);
    setSelectedDate(formatDateLocal(d));
  }

  function formatPrettyDate(ds) {
    const d = parseDateLocal(ds);
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }

  function setPreset(p) {
    rangePreset = p;
    render();
  }

  function setCustomRange() {
    const sEl = document.getElementById('rangeStartInput');
    const eEl = document.getElementById('rangeEndInput');
    if (sEl && sEl.value) customStart = sEl.value;
    if (eEl && eEl.value) customEnd = eEl.value;
    rangePreset = 'custom';
    render();
  }

  function setSelectedDate(ds) {
    selectedDate = ds || todayStr();
    selectedSlots.clear();
    render();
  }

  function toggleSlotSelect(idx) {
    if (selectedSlots.has(idx)) selectedSlots.delete(idx);
    else selectedSlots.add(idx);
    render();
  }

  function setSlotStatus(idx, status, note) {
    const sem = getActiveSem();
    if (!sem.recordsByDate[selectedDate]) sem.recordsByDate[selectedDate] = { slots: {} };
    if (!sem.recordsByDate[selectedDate].slots) sem.recordsByDate[selectedDate].slots = {};
    if (sem.recordsByDate[selectedDate].wholeDay) delete sem.recordsByDate[selectedDate].wholeDay;
    sem.recordsByDate[selectedDate].slots[idx] = { status, note: note || '' };
    selectedSlots.delete(idx);
    pushCloud();
    render();
  }

  function bunkSelected(chipText) {
    if (selectedSlots.size === 0) return;
    const noteInput = document.getElementById('bunkNoteInput');
    const note = chipText || (noteInput ? noteInput.value.trim() : '');
    const sem = getActiveSem();
    if (!sem.recordsByDate[selectedDate]) sem.recordsByDate[selectedDate] = { slots: {} };
    if (!sem.recordsByDate[selectedDate].slots) sem.recordsByDate[selectedDate].slots = {};
    delete sem.recordsByDate[selectedDate].wholeDay;
    selectedSlots.forEach(idx => {
      sem.recordsByDate[selectedDate].slots[idx] = { status: 'bunk', note };
    });
    selectedSlots.clear();
    pushCloud();
    render();
  }

  function markWholeDay(mode) {
    const sem = getActiveSem();
    const noteInput = document.getElementById('bunkNoteInput');
    const note = mode === 'bunk' ? (noteInput && noteInput.value.trim() ? noteInput.value.trim() : 'Whole day bunk') : 'College Holiday';
    sem.recordsByDate[selectedDate] = { wholeDay: mode, wholeDayNote: note, slots: {} };
    selectedSlots.clear();
    pushCloud();
    render();
  }

  function clearDayOverrides() {
    const sem = getActiveSem();
    delete sem.recordsByDate[selectedDate];
    selectedSlots.clear();
    pushCloud();
    render();
  }

  function updateSemDates() {
    const sem = getActiveSem();
    const s = document.getElementById('semStartInput').value;
    const e = document.getElementById('semEndInput').value;
    if (s) sem.startDate = s;
    if (e) sem.endDate = e;
    pushCloud();
    render();
  }

  function addSubject() {
    const id = (document.getElementById('newSubjId').value || '').trim().toUpperCase();
    const name = (document.getElementById('newSubjName').value || '').trim();
    const code = (document.getElementById('newSubjCode').value || '').trim().toUpperCase();
    if (!id || !name) return;
    const sem = getActiveSem();
    if (!sem.subjects.some(s => s.id === id)) {
      sem.subjects.push({ id, code: code || id, name });
      pushCloud();
      render();
    }
  }

  function addTimetableSlot() {
    const day = document.getElementById('ttDaySelect').value;
    const time = (document.getElementById('ttTimeInput').value || '').trim();
    const subjectId = document.getElementById('ttSubjSelect').value;
    const note = (document.getElementById('ttNoteInput').value || '').trim();
    if (!day || !time || !subjectId) return;
    const sem = getActiveSem();
    if (!sem.timetable[day]) sem.timetable[day] = [];
    sem.timetable[day].push({ time, subjectId, note });
    pushCloud();
    render();
  }

  function removeTimetableSlot(day, idx) {
    const sem = getActiveSem();
    if (sem.timetable[day]) {
      sem.timetable[day].splice(idx, 1);
      pushCloud();
      render();
    }
  }

  function addExam() {
    const title = (document.getElementById('newExamTitle').value || '').trim();
    const date = document.getElementById('newExamDate').value;
    const time = (document.getElementById('newExamTime').value || '').trim();
    if (!title || !date) return;
    const sem = getActiveSem();
    sem.exams.push({ id: 'ex_' + Date.now(), title, date, time: time || 'TBA', done: false });
    sem.exams.sort((a, b) => a.date.localeCompare(b.date));
    pushCloud();
    render();
  }

  function toggleExam(id) {
    const sem = getActiveSem();
    const ex = sem.exams.find(e => e.id === id);
    if (ex) { ex.done = !ex.done; pushCloud(); render(); }
  }

  function removeExam(id) {
    const sem = getActiveSem();
    sem.exams = sem.exams.filter(e => e.id !== id);
    pushCloud();
    render();
  }

  async function enableReminder() {
    const timeVal = (document.getElementById('remTimeInput') && document.getElementById('remTimeInput').value) || state.reminderTime || '11:30';
    state.reminderTime = timeVal;
    pushCloud();
    const [hh, mm] = timeVal.split(':').map(Number);
    const res = await NativeBridge.requestAndScheduleDaily(hh || 11, isNaN(mm) ? 30 : mm);
    const el = document.getElementById('notifStatusText');
    if (el) el.textContent = res.message;
  }

  async function testReminder() {
    const res = await NativeBridge.sendTestNotification();
    const el = document.getElementById('notifStatusText');
    if (el) el.textContent = res.message;
  }

  async function pingWhatsAppSummary() {
    const sem = getActiveSem();
    const [rStart, rEnd] = getRangeBounds(sem);
    const stats = computeRangeStats(sem, rStart, rEnd);
    const ov = calc75Advice(stats.totalAtt, stats.totalCon);
    const msg = `GTU BBA Sem ${state.activeSem} Attendance (${rStart} to ${rEnd}): ${ov.pct.toFixed(1)}% (${stats.totalAtt}/${stats.totalCon}) — ${ov.advice}`;
    const ok = await NativeBridge.sendWhatsAppCheckin(msg);
    const el = document.getElementById('notifStatusText');
    if (el) el.textContent = ok ? 'Queued WhatsApp summary to yourself!' : 'Could not queue WhatsApp summary.';
  }

  function render() {
    const root = document.getElementById('attendanceView');
    if (!root || !state) return;

    const semNum = getActiveSemNum();
    const sem = getActiveSem();
    const subjects = sem.subjects || [];
    const [rStart, rEnd] = getRangeBounds(sem);
    const rangeStats = computeRangeStats(sem, rStart, rEnd);
    const overall = calc75Advice(rangeStats.totalAtt, rangeStats.totalCon);

    const selDayCode = dayCodeOf(selectedDate);
    const selSlots = (sem.timetable && sem.timetable[selDayCode]) ? sem.timetable[selDayCode] : [];
    const selDayRec = (sem.recordsByDate && sem.recordsByDate[selectedDate]) ? sem.recordsByDate[selectedDate] : null;
    const isToday = selectedDate === todayStr();

    const upcomingExams = (sem.exams || []).filter(e => !e.done && daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    const nextExam = upcomingExams[0] || null;
    const nextDays = nextExam ? daysUntil(nextExam.date) : null;

    const isOutOfTerm = (sem.endDate && rStart > sem.endDate) || (sem.startDate && rEnd < sem.startDate) || (rangeStats.totalCon === 0 && rangePreset !== 'sem' && sem.endDate && todayStr() > sem.endDate);

    // ── Segment A: TODAY ────────────────────────────────────
    const todayHtml = `
      ${nextExam ? `
        <button type="button" class="attend-next-banner" onclick="AcademicOS.setSegment('schedule')" title="View exam schedule">
          <div class="next-banner-left">
            <span class="next-banner-kicker">Next Exam</span>
            <strong class="next-banner-title">${esc(nextExam.title)}</strong>
          </div>
          <span class="pill-badge ${nextDays <= 7 ? 'pill-warn' : 'pill-ok'}">${nextDays === 0 ? 'Today' : 'In ' + nextDays + 'd'}</span>
        </button>
      ` : ''}

      <section class="attend-card">
        <!-- Date Navigator Header -->
        <div class="date-nav-bar">
          <button type="button" class="icon-btn-sm" onclick="AcademicOS.shiftSelectedDate(-1)" aria-label="Previous day">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"></polyline></svg>
          </button>
          <label class="date-nav-center" for="attendDateNativeInput" title="Pick any date">
            <span class="date-nav-label">${esc(formatPrettyDate(selectedDate))}</span>
            <input id="attendDateNativeInput" type="date" class="date-hidden-input" value="${esc(selectedDate)}" onchange="AcademicOS.setSelectedDate(this.value)" />
          </label>
          <div style="display:flex;align-items:center;gap:6px;">
            ${!isToday ? `<button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.setSelectedDate('${todayStr()}')">Today</button>` : ''}
            <button type="button" class="icon-btn-sm" onclick="AcademicOS.shiftSelectedDate(1)" aria-label="Next day">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"></polyline></svg>
            </button>
          </div>
        </div>

        <!-- Secondary Day Controls (Zero Clipping) -->
        <div class="day-controls-row">
          <button type="button" class="mini-btn" onclick="AcademicOS.markWholeDay('holiday')">Holiday</button>
          <button type="button" class="mini-btn absent" onclick="AcademicOS.markWholeDay('bunk')">Bunk Full Day</button>
          <div class="overflow-menu-wrap" style="margin-left:auto;">
            <button type="button" class="icon-btn-sm overflow-trigger" onclick="this.nextElementSibling.classList.toggle('open')" aria-label="Day actions">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
            </button>
            <div class="overflow-dropdown">
              <button type="button" class="overflow-item" onclick="this.parentElement.classList.remove('open'); AcademicOS.clearDayOverrides()">Reset Day</button>
            </div>
          </div>
        </div>

        ${selDayRec && selDayRec.wholeDay ? `
          <div class="today-row" style="margin-top:10px">
            <span class="pill-badge ${selDayRec.wholeDay === 'holiday' ? 'pill-ok' : 'pill-danger'}">
              ${selDayRec.wholeDay === 'holiday' ? 'College Holiday (Excluded)' : 'Whole Day Bunked: ' + esc(selDayRec.wholeDayNote || '')}
            </span>
            <button type="button" class="mini-btn" onclick="AcademicOS.clearDayOverrides()">Undo</button>
          </div>
        ` : `
          <div class="today-list">
            ${selSlots.length === 0 ? `<div class="attend-sub" style="padding:12px 0;">No lectures scheduled for ${selDayCode}.</div>` : selSlots.map((slot, idx) => {
              const ov = selDayRec && selDayRec.slots && selDayRec.slots[idx];
              const ended = slotHasEnded(selectedDate, slot.time);
              const status = ov ? ov.status : (ended ? 'present' : 'upcoming');
              const note = ov && ov.note ? ov.note : '';
              const checked = selectedSlots.has(idx);
              return `
                <div class="today-row-v2">
                  <div class="today-row-top">
                    <label class="lec-check-wrap">
                      <input type="checkbox" ${checked ? 'checked' : ''} onchange="AcademicOS.toggleSlotSelect(${idx})" />
                    </label>
                    <div class="today-left" style="flex:1;min-width:0;">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                        <span class="today-subj">${esc(slot.subjectId)}</span>
                        <span class="pill-badge ${status === 'present' ? 'pill-ok' : status === 'bunk' ? 'pill-danger' : 'pill-warn'}">
                          ${status === 'present' ? 'Present' : status === 'bunk' ? 'Bunked' : status === 'cancelled' ? 'Cancelled' : 'Upcoming'}
                        </span>
                      </div>
                      <span class="today-time">${esc(slot.time)}${slot.note ? ' · ' + esc(slot.note) : ''}${note ? ` — "${esc(note)}"` : ''}</span>
                    </div>
                  </div>
                  <div class="lec-seg-3" role="group" aria-label="Attendance status for ${esc(slot.subjectId)}">
                    <button type="button" class="lec-seg-opt ${status === 'present' ? 'active-present' : ''}" onclick="AcademicOS.setSlotStatus(${idx}, 'present')">Present</button>
                    <button type="button" class="lec-seg-opt ${status === 'bunk' ? 'active-bunk' : ''}" onclick="AcademicOS.setSlotStatus(${idx}, 'bunk')">Bunk</button>
                    <button type="button" class="lec-seg-opt ${status === 'cancelled' ? 'active-cancelled' : ''}" onclick="AcademicOS.setSlotStatus(${idx}, 'cancelled')">Cancel</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        `}
      </section>

      ${selectedSlots.size > 0 ? `
        <div class="bulk-bunk-sheet" id="bulkBunkSheet">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;">
            <strong style="font-size:13px;">${selectedSlots.size} Lecture(s) Selected</strong>
            <button type="button" class="mini-btn absent" onclick="AcademicOS.bunkSelected()">Bunk Selected (${selectedSlots.size})</button>
          </div>
          <input id="bunkNoteInput" class="input" placeholder="Reason (optional)" style="width:100%;" />
          <div class="quick-chips-wrap">
            ${QUICK_CHIPS.map(c => `<button type="button" class="sem-pill" onclick="document.getElementById('bunkNoteInput').value='${esc(c)}'; AcademicOS.bunkSelected('${esc(c)}')">${esc(c)}</button>`).join('')}
          </div>
        </div>
      ` : ''}
    `;

    // ── Segment B: 75% GUARDIAN ─────────────────────────────
    const guardianHtml = `
      <section class="attend-card">
        <div class="sem-pills range-4-grid">
          <button type="button" class="sem-pill ${rangePreset === 'week' ? 'active' : ''}" onclick="AcademicOS.setPreset('week')">Week</button>
          <button type="button" class="sem-pill ${rangePreset === 'month' ? 'active' : ''}" onclick="AcademicOS.setPreset('month')">Month</button>
          <button type="button" class="sem-pill ${rangePreset === 'sem' ? 'active' : ''}" onclick="AcademicOS.setPreset('sem')">Full Sem</button>
          <button type="button" class="sem-pill ${rangePreset === 'custom' ? 'active' : ''}" onclick="AcademicOS.setPreset('custom')">Custom</button>
        </div>

        ${rangePreset === 'custom' ? `
          <div class="term-grid-2">
            <div class="term-field">
              <label for="rangeStartInput">Start Date</label>
              <input id="rangeStartInput" type="date" class="input" value="${esc(rStart)}" onchange="AcademicOS.setCustomRange()" />
            </div>
            <div class="term-field">
              <label for="rangeEndInput">End Date</label>
              <input id="rangeEndInput" type="date" class="input" value="${esc(rEnd)}" onchange="AcademicOS.setCustomRange()" />
            </div>
          </div>
        ` : ''}

        ${isOutOfTerm ? `
          <div class="out-of-term-banner">
            <span>Selected dates fall outside Sem ${semNum} Term (${esc(sem.startDate)} to ${esc(sem.endDate)}).</span>
            <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.setPreset('sem')">View Full Term</button>
          </div>
        ` : ''}

        <div class="term-grid-2">
          <div class="attend-kpi">
            <span class="attend-kpi-label">Overall Attendance</span>
            <span class="attend-kpi-val tabular-nums ${rangeStats.totalCon > 0 ? 'status-' + overall.status : ''}">${rangeStats.totalCon > 0 ? overall.pct.toFixed(1) + '%' : 'N/A'}</span>
            <span class="attend-kpi-hint">${rangeStats.totalAtt} / ${rangeStats.totalCon} · ${rangeStats.totalCon > 0 ? esc(overall.advice) : 'No lectures'}</span>
          </div>
          <div class="attend-kpi">
            <span class="attend-kpi-label">Lectures Bunked</span>
            <span class="attend-kpi-val tabular-nums ${rangeStats.totalBunk > 0 ? 'status-warn' : 'status-ok'}">${rangeStats.totalBunk}</span>
            <span class="attend-kpi-hint">Holidays excluded</span>
          </div>
        </div>
      </section>

      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Subject 75% Guardian</span>
            <span class="attend-sub">${esc(rStart)} to ${esc(rEnd)}</span>
          </div>
          <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleAddSubjDrawer()">+ Subject</button>
        </div>

        ${showAddSubjDrawer ? `
          <div class="add-subj-drawer">
            <div class="term-grid-2">
              <div class="term-field">
                <label for="newSubjId">Short Code</label>
                <input id="newSubjId" class="input" placeholder="e.g. HRM" />
              </div>
              <div class="term-field">
                <label for="newSubjCode">GTU Code</label>
                <input id="newSubjCode" class="input" placeholder="e.g. BB02..." />
              </div>
            </div>
            <div class="term-field" style="margin-top:8px;">
              <label for="newSubjName">Full Subject Name</label>
              <input id="newSubjName" class="input" placeholder="e.g. Human Resource Management" />
            </div>
            <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;">
              <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleAddSubjDrawer()">Cancel</button>
              <button type="button" class="btn btn-accent btn-xs" onclick="AcademicOS.addSubject()">Save Subject</button>
            </div>
          </div>
        ` : ''}

        <div class="subj-attend-grid">
          ${subjects.length === 0 ? `<div class="attend-sub">No subjects added for Sem ${semNum}. Tap + Subject above.</div>` : subjects.map(s => {
            const stRaw = rangeStats.subjStats[s.id] || { attended: 0, total: 0 };
            const hasData = stRaw.total > 0;
            const st = calc75Advice(stRaw.attended, stRaw.total);
            const barWidth = hasData ? Math.min(100, st.pct) : 0;
            const barColor = !hasData ? 'transparent' : (st.status === 'ok' ? 'var(--status-success)' : st.status === 'warn' ? 'var(--status-warning)' : 'var(--status-danger)');
            const badgeClass = !hasData ? 'pill-neutral' : `pill-${st.status}`;
            return `
              <div class="subj-attend-item">
                <div class="subj-attend-top">
                  <span class="subj-attend-name">${esc(s.id)} <span class="attend-sub tabular-nums">(${stRaw.attended}/${stRaw.total})</span></span>
                  <span class="pill-badge tabular-nums ${badgeClass}">${hasData ? st.pct.toFixed(1) + '%' : 'N/A'}</span>
                </div>
                <div class="attend-bar-track" style="position:relative;">
                  <div class="attend-bar-fill" style="width:${barWidth}%; background:${barColor}"></div>
                  <div class="attend-bar-marker" title="75% Minimum"><span class="marker-75-lbl">75%</span></div>
                </div>
                <div class="subj-attend-foot">
                  <span>${hasData ? esc(st.advice) : 'No lectures in selected range'}</span>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </section>

      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Bunk Logbook (${rangeStats.bunkLog.length})</span>
            <span class="attend-sub">Notes recorded in selected range</span>
          </div>
        </div>
        <div class="today-list">
          ${rangeStats.bunkLog.length === 0 ? `<div class="attend-sub">No bunks logged in this range.</div>` : rangeStats.bunkLog.slice(0, 25).map(b => `
            <div class="today-row">
              <div class="today-left">
                <span class="today-time">${esc(b.date)} · ${esc(b.time)}</span>
                <span class="today-subj">${esc(b.subjectId)} ${b.note ? `— "${esc(b.note)}"` : ''}</span>
              </div>
              <span class="pill-badge pill-danger">Bunked</span>
            </div>
          `).join('')}
        </div>
      </section>
    `;

    // ── Segment C: SCHEDULE ─────────────────────────────────
    const ttSlots = (sem.timetable && sem.timetable[selectedTtDay]) ? sem.timetable[selectedTtDay] : [];
    const scheduleHtml = `
      <!-- Term Dates Card (Fixed 2-Col CSS Grid) -->
      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Sem ${semNum} Term Dates</span>
            <span class="attend-sub">Clamps reading vacation &amp; Full Sem calculations</span>
          </div>
        </div>
        <div class="term-grid-2">
          <div class="term-field">
            <label for="semStartInput">Term Start</label>
            <input id="semStartInput" type="date" class="input" value="${esc(sem.startDate || '')}" />
          </div>
          <div class="term-field">
            <label for="semEndInput">Term End</label>
            <input id="semEndInput" type="date" class="input" value="${esc(sem.endDate || '')}" />
          </div>
        </div>
        <button type="button" class="btn btn-accent btn-sm" style="width:100%;margin-top:10px;" onclick="AcademicOS.updateSemDates()">Save Term Dates</button>
      </section>

      <!-- Weekly Timetable (Mon-Sat Day Selector + Edit Mode) -->
      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Weekly Timetable</span>
            <span class="attend-sub">Showing ${selectedTtDay} schedule</span>
          </div>
          <button type="button" class="btn ${ttEditMode ? 'btn-accent' : 'btn-ghost'} btn-xs" onclick="AcademicOS.toggleTtEditMode()">
            ${ttEditMode ? 'Done Editing' : 'Edit Timetable'}
          </button>
        </div>

        <div class="tt-day-pills">
          ${DAYS.map(day => `<button type="button" class="sem-pill ${selectedTtDay === day ? 'active' : ''}" onclick="AcademicOS.setTtDay('${day}')">${day}</button>`).join('')}
        </div>

        <div class="today-list" style="margin-top:10px;">
          ${ttSlots.length === 0 ? `<div class="attend-sub">No classes scheduled for ${selectedTtDay}.</div>` : ttSlots.map((sl, i) => `
            <div class="tt-slot-line">
              <div>
                <strong>${esc(sl.subjectId)}</strong>
                <span class="attend-sub"> · ${esc(sl.time)}${sl.note ? ' · ' + esc(sl.note) : ''}</span>
              </div>
              ${ttEditMode ? `<button type="button" class="mini-btn absent" onclick="AcademicOS.removeTimetableSlot('${selectedTtDay}', ${i})">Remove</button>` : ''}
            </div>
          `).join('')}
        </div>

        ${ttEditMode && subjects.length > 0 ? `
          <div class="add-subj-drawer" style="margin-top:10px;">
            <div class="term-grid-2">
              <div class="term-field">
                <label for="ttDaySelect">Day</label>
                <select id="ttDaySelect" class="input">${DAYS.map(d => `<option value="${d}" ${d === selectedTtDay ? 'selected' : ''}>${d}</option>`).join('')}</select>
              </div>
              <div class="term-field">
                <label for="ttSubjSelect">Subject</label>
                <select id="ttSubjSelect" class="input">${subjects.map(s => `<option value="${esc(s.id)}">${esc(s.id)}</option>`).join('')}</select>
              </div>
              <div class="term-field">
                <label for="ttTimeInput">Time Slot</label>
                <input id="ttTimeInput" class="input" placeholder="07:00–08:00" />
              </div>
              <div class="term-field">
                <label for="ttNoteInput">Faculty / Room</label>
                <input id="ttNoteInput" class="input" placeholder="NT / Room" />
              </div>
            </div>
            <button type="button" class="btn btn-accent btn-xs" style="width:100%;margin-top:8px;" onclick="AcademicOS.addTimetableSlot()">+ Add Slot</button>
          </div>
        ` : ''}
      </section>

      <!-- Upcoming Exams -->
      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Upcoming Exams</span>
            <span class="attend-sub">GTU theory &amp; mid-semester timetable</span>
          </div>
        </div>

        <div class="exam-list">
          ${(sem.exams || []).length === 0 ? `<div class="attend-sub">No exams added for Sem ${semNum} yet.</div>` : (sem.exams || []).map(ex => {
            const d = daysUntil(ex.date);
            const badge = ex.done ? 'Done' : (d === 0 ? 'Today' : d > 0 ? `In ${d}d` : `${Math.abs(d)}d ago`);
            return `
              <div class="exam-row ${ex.done ? 'done' : ''}">
                <div class="today-left" style="flex:1;min-width:0;">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;">
                    <span class="today-subj">${esc(ex.title)}</span>
                    <span class="pill-badge ${ex.done ? 'pill-ok' : d <= 7 ? 'pill-warn' : 'pill-ok'}">${badge}</span>
                  </div>
                  <span class="today-time">${esc(ex.date)} · ${esc(ex.time)}</span>
                </div>
                <div class="today-actions">
                  <button type="button" class="mini-btn" onclick="AcademicOS.toggleExam('${esc(ex.id)}')">${ex.done ? 'Undo' : 'Mark Done'}</button>
                  <div class="overflow-menu-wrap">
                    <button type="button" class="icon-btn-sm overflow-trigger" onclick="this.nextElementSibling.classList.toggle('open')" aria-label="Exam actions">
                      <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
                    </button>
                    <div class="overflow-dropdown">
                      <button type="button" class="overflow-item text-danger" onclick="this.parentElement.classList.remove('open'); AcademicOS.removeExam('${esc(ex.id)}')">Delete Exam</button>
                    </div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="term-grid-2" style="margin-top:10px;">
          <div class="term-field" style="grid-column:span 2;">
            <label for="newExamTitle">Add Exam Paper</label>
            <input id="newExamTitle" class="input" placeholder="e.g. PPM Theory (70M)" />
          </div>
          <div class="term-field">
            <label for="newExamDate">Exam Date</label>
            <input id="newExamDate" type="date" class="input" />
          </div>
          <div class="term-field">
            <label for="newExamTime">Time</label>
            <input id="newExamTime" class="input" placeholder="10:30 AM" />
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-xs" style="width:100%;margin-top:8px;" onclick="AcademicOS.addExam()">+ Add Exam</button>
      </section>

      <!-- Daily 11:30 AM Check-in -->
      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">11:30 AM Daily Check-in</span>
            <span class="attend-sub">Offline Android reminder &amp; WhatsApp summary</span>
          </div>
        </div>
        <div class="term-grid-2">
          <div class="term-field">
            <label for="remTimeInput">Reminder Time</label>
            <input id="remTimeInput" type="time" class="input" value="${esc(state.reminderTime || '11:30')}" />
          </div>
          <div class="term-field" style="justify-content:flex-end;">
            <button type="button" class="btn btn-accent btn-sm" style="height:42px;" onclick="AcademicOS.enableReminder()">Save Reminder</button>
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
          <button type="button" class="mini-btn" onclick="AcademicOS.testReminder()">Test Notification</button>
          <button type="button" class="mini-btn" onclick="AcademicOS.pingWhatsAppSummary()">Send WhatsApp Summary</button>
        </div>
        <div id="notifStatusText" class="attend-sub" style="margin-top:8px"></div>
      </section>
    `;

    const segmentContent = activeSegment === 'guardian' ? guardianHtml : (activeSegment === 'schedule' ? scheduleHtml : todayHtml);

    root.innerHTML = `
      <div class="attend-shell">
        <div class="attend-subnav" role="tablist" aria-label="Attendance Sections">
          <button type="button" class="attend-seg-btn ${activeSegment === 'today' ? 'active' : ''}" onclick="AcademicOS.setSegment('today')">Today</button>
          <button type="button" class="attend-seg-btn ${activeSegment === 'guardian' ? 'active' : ''}" onclick="AcademicOS.setSegment('guardian')">75% Guardian</button>
          <button type="button" class="attend-seg-btn ${activeSegment === 'schedule' ? 'active' : ''}" onclick="AcademicOS.setSegment('schedule')">Schedule</button>
        </div>
        ${segmentContent}
      </div>
    `;
  }

  return {
    init, render, setSem, setSegment, setTtDay, toggleTtEditMode, toggleAddSubjDrawer,
    setPreset, setCustomRange, setSelectedDate, shiftSelectedDate,
    toggleSlotSelect, setSlotStatus, bunkSelected, markWholeDay, clearDayOverrides,
    updateSemDates, addSubject, addTimetableSlot, removeTimetableSlot,
    addExam, toggleExam, removeExam, enableReminder, testReminder, pingWhatsAppSummary
  };
})();
window.AcademicOS = AcademicOS;
