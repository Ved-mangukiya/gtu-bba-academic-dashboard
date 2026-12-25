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
  let selectedDate = todayStr();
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

  function setPreset(p) {
    rangePreset = p;
    render();
  }

  function setCustomRange() {
    customStart = document.getElementById('rangeStartInput').value;
    customEnd = document.getElementById('rangeEndInput').value;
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

    // Selected date slots
    const selDayCode = dayCodeOf(selectedDate);
    const selSlots = (sem.timetable && sem.timetable[selDayCode]) ? sem.timetable[selDayCode] : [];
    const selDayRec = (sem.recordsByDate && sem.recordsByDate[selectedDate]) ? sem.recordsByDate[selectedDate] : null;

    // Next exam
    const upcomingExams = (sem.exams || []).filter(e => !e.done && daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    const nextExam = upcomingExams[0] || null;
    const nextDays = nextExam ? daysUntil(nextExam.date) : null;

    root.innerHTML = `
      <div class="attend-shell">
        <!-- SEMESTER BAR & DATE-RANGE 75% GUARDIAN -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Attendance & 3-Year OS</span>
              <span class="attend-sub">Active: ${esc(sem.label)} · Default Green · 75% Guardian</span>
            </div>
            <button type="button" class="mini-btn" onclick="App.openSettingsModal()">Change Sem in Settings ⚙️</button>
          </div>

          <!-- HOD CUSTOM DATE-RANGE SELECTOR -->
          <div class="inline-form" style="margin-top:12px; padding-top:10px; align-items:center">
            <div class="sem-pills">
              <button type="button" class="sem-pill ${rangePreset === 'week' ? 'active' : ''}" onclick="AcademicOS.setPreset('week')">This Week</button>
              <button type="button" class="sem-pill ${rangePreset === 'month' ? 'active' : ''}" onclick="AcademicOS.setPreset('month')">This Month</button>
              <button type="button" class="sem-pill ${rangePreset === 'sem' ? 'active' : ''}" onclick="AcademicOS.setPreset('sem')">Full Sem</button>
            </div>
            <input id="rangeStartInput" type="date" class="inline-input" value="${esc(rStart)}" />
            <span class="attend-sub">to</span>
            <input id="rangeEndInput" type="date" class="inline-input" value="${esc(rEnd)}" />
            <button type="button" class="mini-btn" onclick="AcademicOS.setCustomRange()">Apply Range</button>
          </div>

          <div class="attend-hero-grid">
            <div class="attend-kpi">
              <span class="attend-kpi-label">Range Attendance (${esc(rStart)} → ${esc(rEnd)})</span>
              <span class="attend-kpi-val status-${overall.status}">${rangeStats.totalCon > 0 ? overall.pct.toFixed(1) + '%' : '—'}</span>
              <span class="attend-kpi-hint">${rangeStats.totalAtt} / ${rangeStats.totalCon} attended · ${esc(overall.advice)}</span>
            </div>
            <div class="attend-kpi">
              <span class="attend-kpi-label">Bunked in Range</span>
              <span class="attend-kpi-val ${rangeStats.totalBunk > 0 ? 'status-warn' : 'status-ok'}">${rangeStats.totalBunk}</span>
              <span class="attend-kpi-hint">Holidays/cancelled excluded</span>
            </div>
            <div class="attend-kpi">
              <span class="attend-kpi-label">Next Exam</span>
              <span class="attend-kpi-val">${nextExam ? (nextDays === 0 ? 'TODAY' : nextDays + 'd') : 'None'}</span>
              <span class="attend-kpi-hint">${nextExam ? esc(nextExam.title) : 'Add exams below'}</span>
            </div>
          </div>
        </section>

        <!-- DAILY CHECK-IN (DEFAULT GREEN + MULTI-SELECT BACK-TO-BACK BUNK) -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Daily Lectures · ${esc(selectedDate)} (${selDayCode})</span>
              <span class="attend-sub">Auto-Green as each lecture ends. Check boxes to bunk back-to-back with 1 note.</span>
            </div>
            <div class="today-actions">
              <input type="date" class="inline-input" value="${esc(selectedDate)}" onchange="AcademicOS.setSelectedDate(this.value)" />
              <button type="button" class="mini-btn" onclick="AcademicOS.markWholeDay('holiday')">Holiday</button>
              <button type="button" class="mini-btn absent" onclick="AcademicOS.markWholeDay('bunk')">Whole Day Bunk</button>
              <button type="button" class="mini-btn" onclick="AcademicOS.clearDayOverrides()">Reset Day</button>
            </div>
          </div>

          ${selDayRec && selDayRec.wholeDay ? `
            <div class="today-row" style="margin-top:10px">
              <span class="pill-badge ${selDayRec.wholeDay === 'holiday' ? 'pill-ok' : 'pill-danger'}">
                ${selDayRec.wholeDay === 'holiday' ? 'College Holiday (Excluded from Total)' : 'Whole Day Bunked: ' + esc(selDayRec.wholeDayNote || '')}
              </span>
              <button type="button" class="mini-btn" onclick="AcademicOS.clearDayOverrides()">Undo</button>
            </div>
          ` : `
            <div class="today-list">
              ${selSlots.length === 0 ? `<div class="attend-sub">No lectures scheduled for ${selDayCode}.</div>` : selSlots.map((slot, idx) => {
                const ov = selDayRec && selDayRec.slots && selDayRec.slots[idx];
                const ended = slotHasEnded(selectedDate, slot.time);
                const status = ov ? ov.status : (ended ? 'present' : 'upcoming');
                const note = ov && ov.note ? ov.note : '';
                const checked = selectedSlots.has(idx);
                return `
                  <div class="today-row">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0">
                      <input type="checkbox" ${checked ? 'checked' : ''} onchange="AcademicOS.toggleSlotSelect(${idx})" style="width:16px;height:16px;cursor:pointer" />
                      <div class="today-left">
                        <span class="today-time">${esc(slot.time)} ${slot.note ? '· ' + esc(slot.note) : ''}</span>
                        <span class="today-subj">${esc(slot.subjectId)} ${note ? `<span class="attend-sub">— "${esc(note)}"</span>` : ''}</span>
                      </div>
                    </div>
                    <div class="today-actions">
                      <span class="pill-badge ${status === 'present' ? 'pill-ok' : status === 'bunk' ? 'pill-danger' : 'pill-warn'}">
                        ${status === 'present' ? 'Green ✓' : status === 'bunk' ? 'Bunked' : status === 'cancelled' ? 'Cancelled' : 'Upcoming'}
                      </span>
                      <button type="button" class="mini-btn present" onclick="AcademicOS.setSlotStatus(${idx}, 'present')">✓</button>
                      <button type="button" class="mini-btn absent" onclick="AcademicOS.setSlotStatus(${idx}, 'bunk', document.getElementById('bunkNoteInput').value)">Bunk</button>
                      <button type="button" class="mini-btn" onclick="AcademicOS.setSlotStatus(${idx}, 'cancelled')">Cancel</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            ${selSlots.length > 0 ? `
              <div class="inline-form" style="align-items:center">
                <input id="bunkNoteInput" class="inline-input" placeholder="Optional note (e.g. Gone out with friends to eat locho)" style="flex:1;min-width:220px" />
                <button type="button" class="mini-btn absent" onclick="AcademicOS.bunkSelected()">Bunk Selected (${selectedSlots.size})</button>
                <div class="sem-pills" style="width:100%">
                  ${QUICK_CHIPS.map(c => `<button type="button" class="sem-pill" onclick="document.getElementById('bunkNoteInput').value='${esc(c)}'; AcademicOS.bunkSelected('${esc(c)}')">${esc(c)}</button>`).join('')}
                </div>
              </div>
            ` : ''}
          `}
        </section>

        <!-- PER-SUBJECT 75% GUARDIAN (COMPUTED OVER SELECTED RANGE) -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Subject 75% Guardian (${esc(rStart)} → ${esc(rEnd)})</span>
              <span class="attend-sub">Exact attendance & safe bunk count for the selected date range</span>
            </div>
          </div>
          <div class="subj-attend-grid">
            ${subjects.length === 0 ? `<div class="attend-sub">No subjects added for Sem ${semNum} yet. Add your Sem ${semNum} subjects below.</div>` : subjects.map(s => {
              const stRaw = rangeStats.subjStats[s.id] || { attended: 0, total: 0 };
              const st = calc75Advice(stRaw.attended, stRaw.total);
              const barColor = st.status === 'ok' ? 'var(--color-success)' : st.status === 'warn' ? 'var(--color-warning)' : 'var(--color-danger)';
              return `
                <div class="subj-attend-item">
                  <div class="subj-attend-top">
                    <span class="subj-attend-name">${esc(s.id)} <span class="attend-sub">(${stRaw.attended}/${stRaw.total})</span></span>
                    <span class="pill-badge pill-${st.status}">${stRaw.total > 0 ? st.pct.toFixed(1) + '%' : '100%'}</span>
                  </div>
                  <div class="attend-bar-track">
                    <div class="attend-bar-fill" style="width:${Math.min(100, st.pct)}%; background:${barColor}"></div>
                    <div class="attend-bar-marker" title="75% Minimum"></div>
                  </div>
                  <div class="subj-attend-foot">
                    <span>${esc(st.advice)}</span>
                  </div>
                </div>
              `;
            }).join('')}
          </div>

          <div class="inline-form">
            <input id="newSubjId" class="inline-input" placeholder="Short (e.g. HRM)" style="width:110px" />
            <input id="newSubjCode" class="inline-input" placeholder="GTU Code" style="width:115px" />
            <input id="newSubjName" class="inline-input" placeholder="Full Subject Name" style="flex:1;min-width:150px" />
            <button type="button" class="mini-btn" onclick="AcademicOS.addSubject()">+ Add Subject</button>
          </div>
        </section>

        <!-- 11:30 AM REMINDER & PERMISSIONS + BUNK LOGBOOK -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Daily 11:30 AM Check-in & Notifications</span>
              <span class="attend-sub">Works natively in Android APK (offline) or send summary to WhatsApp</span>
            </div>
          </div>
          <div class="inline-form" style="border-top:none;padding-top:4px;align-items:center">
            <input id="remTimeInput" type="time" class="inline-input" value="${esc(state.reminderTime || '11:30')}" />
            <button type="button" class="mini-btn present" onclick="AcademicOS.enableReminder()">🔔 Enable Daily Reminder</button>
            <button type="button" class="mini-btn" onclick="AcademicOS.testReminder()">Test Notification</button>
            <button type="button" class="mini-btn" onclick="AcademicOS.pingWhatsAppSummary()">📲 Send Range Summary to WhatsApp</button>
          </div>
          <div id="notifStatusText" class="attend-sub" style="margin-top:8px"></div>
        </section>

        <!-- BUNK LOGBOOK -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Bunk & Notes Logbook (${rangeStats.bunkLog.length})</span>
              <span class="attend-sub">Every bunked lecture and reason in this range</span>
            </div>
          </div>
          <div class="today-list">
            ${rangeStats.bunkLog.length === 0 ? `<div class="attend-sub">Zero bunks recorded in this date range!</div>` : rangeStats.bunkLog.slice(0, 25).map(b => `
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

        <!-- EXAMS & WEEKLY TIMETABLE -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Sem ${semNum} Term Dates, Exams & Weekly Timetable</span>
              <span class="attend-sub">Update term dates & slots anytime for Sem 2–6</span>
            </div>
          </div>
          <div class="inline-form" style="border-top:none;padding-top:4px;align-items:center">
            <span class="attend-sub">Term Start:</span>
            <input id="semStartInput" type="date" class="inline-input" value="${esc(sem.startDate || '')}" />
            <span class="attend-sub">Term End:</span>
            <input id="semEndInput" type="date" class="inline-input" value="${esc(sem.endDate || '')}" />
            <button type="button" class="mini-btn" onclick="AcademicOS.updateSemDates()">Save Term Dates</button>
          </div>

          <div class="exam-list">
            ${(sem.exams || []).map(ex => {
              const d = daysUntil(ex.date);
              const badge = ex.done ? 'Done ✓' : (d === 0 ? 'Today' : d > 0 ? `in ${d}d` : `${Math.abs(d)}d ago`);
              return `
                <div class="exam-row ${ex.done ? 'done' : ''}">
                  <div class="today-left">
                    <span class="today-time">${esc(ex.date)} · ${esc(ex.time)}</span>
                    <span class="today-subj">${esc(ex.title)}</span>
                  </div>
                  <div class="today-actions">
                    <span class="pill-badge ${ex.done ? 'pill-ok' : d <= 7 ? 'pill-warn' : 'pill-ok'}">${badge}</span>
                    <button type="button" class="mini-btn" onclick="AcademicOS.toggleExam('${esc(ex.id)}')">${ex.done ? 'Undo' : 'Done'}</button>
                    <button type="button" class="mini-btn absent" onclick="AcademicOS.removeExam('${esc(ex.id)}')">×</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          <div class="inline-form">
            <input id="newExamTitle" class="inline-input" placeholder="Exam / Paper Title" style="flex:1;min-width:160px" />
            <input id="newExamDate" type="date" class="inline-input" />
            <input id="newExamTime" class="inline-input" placeholder="10:30 AM" style="width:120px" />
            <button type="button" class="mini-btn" onclick="AcademicOS.addExam()">+ Add Exam</button>
          </div>

          <div class="tt-grid">
            ${DAYS.map(day => {
              const slots = (sem.timetable && sem.timetable[day]) ? sem.timetable[day] : [];
              return `
                <div class="tt-day-box">
                  <div class="tt-day-title">${day}</div>
                  ${slots.length === 0 ? `<div class="attend-sub">No classes</div>` : slots.map((sl, i) => `
                    <div class="tt-slot-line">
                      <span><strong>${esc(sl.subjectId)}</strong> · ${esc(sl.time)}</span>
                      <button type="button" class="mini-btn" style="padding:1px 6px;font-size:11px" onclick="AcademicOS.removeTimetableSlot('${day}', ${i})">×</button>
                    </div>
                  `).join('')}
                </div>
              `;
            }).join('')}
          </div>
          ${subjects.length > 0 ? `
          <div class="inline-form">
            <select id="ttDaySelect" class="inline-input">${DAYS.map(d => `<option value="${d}">${d}</option>`).join('')}</select>
            <select id="ttSubjSelect" class="inline-input">${subjects.map(s => `<option value="${esc(s.id)}">${esc(s.id)}</option>`).join('')}</select>
            <input id="ttTimeInput" class="inline-input" placeholder="07:00–08:00" style="width:120px" />
            <input id="ttNoteInput" class="inline-input" placeholder="Faculty/Room" style="width:110px" />
            <button type="button" class="mini-btn" onclick="AcademicOS.addTimetableSlot()">+ Add Slot</button>
          </div>` : ''}
        </section>
      </div>
    `;
  }

  return {
    init, render, setSem, setPreset, setCustomRange, setSelectedDate,
    toggleSlotSelect, setSlotStatus, bunkSelected, markWholeDay, clearDayOverrides,
    updateSemDates, addSubject, addTimetableSlot, removeTimetableSlot,
    addExam, toggleExam, removeExam, enableReminder, testReminder, pingWhatsAppSummary
  };
})();
window.AcademicOS = AcademicOS;
