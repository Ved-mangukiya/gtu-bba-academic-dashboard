// ============================================================
//  GTU BBA Academic OS — Date-Range 75% Attendance Guardian & 3-Year Planner
//  Auto-Green Default + Multi-Select Bunk + Custom Date Range + Bunk Logbook
// ============================================================

const AcademicOS = (() => {
  const STORAGE_KEY = 'gtu_bba_academic_os_v2';
  const BACKUP_RING_KEY = 'gtu_academic_os_backups_v1';
  const RTDB_URL = 'https://bba-pdf-tracker-default-rtdb.firebaseio.com/academic_os.json';
  const MIN_PCT = 75;
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
  const BUNK_CHIPS = ['Locho / Food', 'Friends Outing', 'Medical', 'Overslept'];
  const DUTY_CHIPS = ['CR Official Work', 'HOD / Faculty Duty', 'Committee Work', 'Event Coordination'];

  let state = null;
  let lastCanonical = '';
  let lastLocalSave = 0;
  let hasCloudHydrated = false;

  // UI View Filters (ephemeral)
  let activeSegment = 'today'; // 'today' | 'guardian' | 'schedule'
  let selectedDate = todayStr();
  let selectedTtDay = (() => {
    const dc = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][new Date().getDay()];
    return DAYS.includes(dc) ? dc : 'MON';
  })();
  let ttEditMode = false;
  let showAddSubjDrawer = false;
  let showAddDayLecDrawer = false;
  let showDayNoteDrawer = false;
  let editingSlotIdx = null;
  let quickNoteIdx = null;
  let rangePreset = 'month'; // 'week' | 'month' | 'sem' | 'custom'
  let customStart = monthStartStr();
  let customEnd = todayStr();
  let selectedSlots = new Set();
  let _pullPromise = null;

  function toastMsg(msg, isErr = false) {
    if (window.App && typeof window.App.toast === 'function') {
      window.App.toast(msg, isErr);
    }
  }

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
    const m = String(timeRange || '').match(/(\d{1,2}):(\d{2})\s*(AM|PM)?\s*[-–]\s*(\d{1,2}):(\d{2})\s*(AM|PM)?/i);
    if (!m) return false;
    let endH = parseInt(m[4], 10);
    const endM = parseInt(m[5], 10);
    const meridiem = (m[6] || m[3] || '').toUpperCase();
    if (meridiem === 'PM' && endH < 12) endH += 12;
    if (meridiem === 'AM' && endH === 12) endH = 0;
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
          vacations: [
            { id: 'vac_sem1_mid1', label: 'Mid-Sem Exam 1 Week (No Regular Lectures)', startDate: '2026-09-21', endDate: '2026-09-28', _updatedAt: 1764000000000 },
            { id: 'vac_sem1_viva', label: 'Term Assignment Submission & Viva-Voce', startDate: '2026-11-26', endDate: '2026-11-28', _updatedAt: 1764000000000 },
            { id: 'vac_sem1_postterm', label: 'Post-Term Break & Exam Prep', startDate: '2026-12-01', endDate: '2026-12-05', _updatedAt: 1764000000000 },
            { id: 'vac_sem1_reading', label: 'Reading Vacation (6–31 Dec 2026)', startDate: '2026-12-06', endDate: '2026-12-31', _updatedAt: 1764000000000 }
          ],
          exams: [
            { id: 'w26-ppm', title: 'PPM — GTU Winter 2026 Theory (70M)', date: '2027-01-01', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-fa',  title: 'FA — GTU Winter 2026 Theory (70M)',  date: '2027-01-02', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-bsl', title: 'BSL — GTU Winter 2026 Theory (70M)', date: '2027-01-04', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-gce', title: 'GCE — GTU Winter 2026 Theory (70M)', date: '2027-01-05', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-iks', title: 'IKS — GTU Winter 2026 Theory (50M)', date: '2027-01-06', time: '10:30 AM – 12:00 PM', done: false },
            { id: 'w26-fes', title: 'FES — GTU Winter 2026 Theory (50M)', date: '2027-01-07', time: '10:30 AM – 12:00 PM', done: false }
          ]
        },
        sem_2: { label: 'Sem 2 (Jan–May 2027)', startDate: '2027-01-08', endDate: '2027-05-31', trackingMode: 'manual', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [], vacations: [] },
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
    try {
      const json = JSON.stringify(obj);
      localStorage.setItem(STORAGE_KEY, json);
      const ring = JSON.parse(localStorage.getItem(BACKUP_RING_KEY) || '[]');
      if (!ring.length || ring[0].payload !== json) {
        ring.unshift({ ts: Date.now(), payload: json });
        if (ring.length > 5) ring.length = 5;
        localStorage.setItem(BACKUP_RING_KEY, JSON.stringify(ring));
      }
    } catch (_) {}
  }

  function mergeAcademicStates(cloudRaw, localRaw) {
    const cloud = normalizeState(cloudRaw);
    const local = normalizeState(localRaw);
    const merged = Object.assign({}, cloud);
    const preferLocalMeta = (local._updatedAt || 0) > (cloud._updatedAt || 0);
    merged.reminderTime = (preferLocalMeta ? local.reminderTime : cloud.reminderTime) || '11:30';
    merged.activeSem = (preferLocalMeta ? local.activeSem : cloud.activeSem) || 1;
    merged._updatedAt = Math.max(cloud._updatedAt || 0, local._updatedAt || 0);

    for (let i = 1; i <= 6; i++) {
      const k = `sem_${i}`;
      const cs = cloud.semesters[k];
      const ls = local.semesters[k];
      const ms = Object.assign({}, cs);

      if (preferLocalMeta) {
        ms.startDate = ls.startDate || cs.startDate;
        ms.endDate = ls.endDate || cs.endDate;
        ms.trackingMode = ls.trackingMode || cs.trackingMode;
      }

      // Union configured subjects by id
      const subjMap = new Map();
      (cs.subjects || []).forEach(s => subjMap.set(s.id, s));
      (ls.subjects || []).forEach(s => { if (!subjMap.has(s.id)) subjMap.set(s.id, s); });
      ms.subjects = Array.from(subjMap.values());

      // Preserve timetable & version snapshots
      const cTtHas = hasAnyWeeklyTimetable(cs);
      const lTtHas = hasAnyWeeklyTimetable(ls);
      ms.timetable = (lTtHas && (!cTtHas || preferLocalMeta)) ? ls.timetable : cs.timetable;
      const histMap = new Map();
      (cs.timetableHistory || []).forEach(h => { if (h && h.effectiveFrom) histMap.set(h.effectiveFrom, h); });
      (ls.timetableHistory || []).forEach(h => { if (h && h.effectiveFrom && (!histMap.has(h.effectiveFrom) || preferLocalMeta)) histMap.set(h.effectiveFrom, h); });
      if (histMap.size > 0) {
        ms.timetableHistory = Array.from(histMap.values()).sort((a, b) => (a.effectiveFrom || '').localeCompare(b.effectiveFrom || ''));
      }

      // Union exams & vacations by id with _updatedAt + _deleted tombstone support
      const examMap = new Map();
      (cs.exams || []).forEach(e => examMap.set(e.id, e));
      (ls.exams || []).forEach(e => {
        const prev = examMap.get(e.id);
        if (!prev || (e._updatedAt || 0) >= (prev._updatedAt || 0) || preferLocalMeta) examMap.set(e.id, e);
      });
      ms.exams = Array.from(examMap.values()).sort((a, b) => (a.date || '').localeCompare(b.date || ''));

      const vacMap = new Map();
      (cs.vacations || []).forEach(v => vacMap.set(v.id, v));
      (ls.vacations || []).forEach(v => {
        const prev = vacMap.get(v.id);
        if (!prev || (v._updatedAt || 0) >= (prev._updatedAt || 0) || preferLocalMeta) vacMap.set(v.id, v);
      });
      ms.vacations = Array.from(vacMap.values());

      // Deep per-date merge with _updatedAt + _deleted tombstone support
      const recOut = Object.assign({}, cs.recordsByDate || {});
      Object.entries(ls.recordsByDate || {}).forEach(([ds, lRec]) => {
        const cRec = recOut[ds];
        if (!cRec) {
          recOut[ds] = lRec;
        } else if ((lRec._updatedAt || 0) > (cRec._updatedAt || 0) && (lRec._deleted || cRec._deleted)) {
          recOut[ds] = lRec;
        } else if ((cRec._updatedAt || 0) > (lRec._updatedAt || 0) && (lRec._deleted || cRec._deleted)) {
          recOut[ds] = cRec;
        } else if (lRec._deleted && cRec._deleted) {
          recOut[ds] = (lRec._updatedAt || 0) >= (cRec._updatedAt || 0) ? lRec : cRec;
        } else {
          recOut[ds] = {
            wholeDay: preferLocalMeta ? (lRec.wholeDay || cRec.wholeDay) : (cRec.wholeDay || lRec.wholeDay),
            wholeDayNote: preferLocalMeta ? (lRec.wholeDayNote || cRec.wholeDayNote) : (cRec.wholeDayNote || lRec.wholeDayNote),
            dayNote: preferLocalMeta ? (lRec.dayNote !== undefined ? lRec.dayNote : cRec.dayNote) : (cRec.dayNote !== undefined ? cRec.dayNote : lRec.dayNote),
            customSlots: (preferLocalMeta ? (lRec.customSlots || cRec.customSlots) : (cRec.customSlots || lRec.customSlots)),
            slots: Object.assign({}, cRec.slots || {}, lRec.slots || {}),
            _updatedAt: Math.max(cRec._updatedAt || 0, lRec._updatedAt || 0)
          };
          if (!recOut[ds].wholeDay) delete recOut[ds].wholeDay;
          if (!recOut[ds].wholeDayNote) delete recOut[ds].wholeDayNote;
          if (!recOut[ds].dayNote) delete recOut[ds].dayNote;
          if (!recOut[ds].customSlots) delete recOut[ds].customSlots;
        }
      });
      ms.recordsByDate = recOut;
      merged.semesters[k] = ms;
    }
    return merged;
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
      if (!Array.isArray(fixedSems[k].vacations)) fixedSems[k].vacations = [];
      if (k === 'sem_1') {
        const defaultVacs = (out.semesters.sem_1 && out.semesters.sem_1.vacations) || [];
        defaultVacs.forEach(dv => {
          if (!fixedSems[k].vacations.some(v => v && v.id === dv.id)) {
            fixedSems[k].vacations.push(dv);
          }
        });
      }
      if (!fixedSems[k].trackingMode) {
        const hasAnyTt = DAYS.some(dy => Array.isArray(fixedSems[k].timetable[dy]) && fixedSems[k].timetable[dy].length > 0);
        fixedSems[k].trackingMode = hasAnyTt ? 'auto' : 'manual';
      }
      if (k === 'sem_2' && fixedSems[k].startDate === '2027-01-18') {
        fixedSems[k].startDate = '2027-01-08';
      }
    }
    out.semesters = fixedSems;
    return out;
  }

  async function pullCloud() {
    if (_pullPromise) return _pullPromise;
    _pullPromise = (async () => {
      try {
        const res = await fetch(RTDB_URL, { cache: 'no-store' });
        if (!res.ok) return;
        const cloud = await res.json();
        hasCloudHydrated = true;
        if (cloud && cloud.semesters) {
          const normalizedCloud = normalizeState(cloud);
          const merged = (state && state._updatedAt) ? mergeAcademicStates(normalizedCloud, state) : normalizedCloud;
          const mJson = JSON.stringify(merged);
          if (mJson !== lastCanonical) {
            lastCanonical = mJson;
            state = merged;
            saveLocal(state);
            render();
            if (Array.isArray(cloud.semesters) || mJson !== JSON.stringify(normalizedCloud)) {
              await pushCloudRaw(state);
            }
          }
        } else if (cloud === null && state) {
          await pushCloudRaw(state);
        }
      } catch (_) {}
    })();
    try { await _pullPromise; } finally { _pullPromise = null; }
  }

  async function pushCloudRaw(targetState) {
    saveLocal(targetState);
    lastLocalSave = Date.now();
    lastCanonical = JSON.stringify(targetState);
    try {
      const res = await fetch(RTDB_URL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: lastCanonical
      });
      return res.ok;
    } catch (_) {
      return false;
    }
  }

  async function pushCloud() {
    state._updatedAt = Date.now();
    saveLocal(state);
    lastLocalSave = Date.now();
    lastCanonical = JSON.stringify(state);
    if (_pullPromise) {
      try { await _pullPromise; } catch (_) {}
    }
    if (!hasCloudHydrated) {
      try {
        const res = await fetch(RTDB_URL, { cache: 'no-store' });
        if (res.ok) {
          const cloud = await res.json();
          hasCloudHydrated = true;
          if (cloud && cloud.semesters) {
            state = mergeAcademicStates(cloud, state);
            state._updatedAt = Date.now();
          }
        }
      } catch (_) {}
    }
    await pushCloudRaw(state);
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

  function syncSubjectsFromApp(sem, n) {
    if (!sem || (Array.isArray(sem.subjects) && sem.subjects.length > 0)) return;
    try {
      const appData = window.App && typeof window.App.getData === 'function' ? window.App.getData() : null;
      const appSubs = (appData && Array.isArray(appData.subjects)) ? appData.subjects.filter(s => (s.sem || 1) === n) : [];
      if (appSubs.length > 0) {
        sem.subjects = appSubs.map(s => {
          const code = String(s.code || s.id || '');
          const m = code.match(/^S\d-(.+)$/i);
          const shortId = m ? m[1].toUpperCase() : code.toUpperCase();
          return { id: shortId, code: code, name: s.name || shortId };
        });
      }
    } catch (_) {}
  }

  function getActiveSem() {
    const n = getActiveSemNum();
    state.activeSem = n;
    const key = `sem_${n}`;
    if (!state.semesters[key]) {
      state.semesters[key] = { label: `Sem ${n}`, startDate: todayStr(), endDate: todayStr(), subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, recordsByDate: {}, exams: [], vacations: [] };
    }
    const sem = state.semesters[key];
    if (!sem.subjects) sem.subjects = [];
    syncSubjectsFromApp(sem, n);
    if (!sem.timetable) sem.timetable = { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] };
    if (!sem.recordsByDate) sem.recordsByDate = {};
    if (!sem.exams) sem.exams = [];
    if (!sem.vacations) sem.vacations = [];
    return sem;
  }

  function getRangeBounds(sem) {
    const today = todayStr();
    const semStart = sem.startDate || '2026-07-01';
    const semEnd = sem.endDate && sem.endDate < today ? sem.endDate : today;
    if (rangePreset === 'week') return [weekStartStr(), today];
    if (rangePreset === 'month') {
      const mStart = monthStartStr();
      const boundedStart = (semStart <= today && mStart < semStart) ? semStart : mStart;
      return [boundedStart <= today ? boundedStart : today, today];
    }
    if (rangePreset === 'sem') {
      const recDates = Object.keys(sem.recordsByDate || {}).filter(k => !sem.recordsByDate[k]?._deleted).sort();
      const firstRec = recDates.length ? recDates[0] : null;
      const lastRec = recDates.length ? recDates[recDates.length - 1] : null;
      let effStart = semStart <= today ? semStart : (firstRec && firstRec <= today ? firstRec : today);
      let effEnd = semEnd;
      if (lastRec && lastRec <= today && lastRec > effEnd) effEnd = lastRec;
      if (effStart > effEnd) effStart = effEnd;
      return [effStart, effEnd];
    }
    const cStart = customStart || semStart;
    const cEnd = customEnd || today;
    return cStart <= cEnd ? [cStart, cEnd] : [cEnd, cStart];
  }

  // Resolve effective lecture list for any date (custom per-day slots override weekly timetable cleanly)
  function getVacationForDate(sem, ds) {
    return (sem.vacations || []).find(v => v && !v._deleted && v.startDate && v.endDate && ds >= v.startDate && ds <= v.endDate) || null;
  }

  function getExamForDate(sem, ds) {
    return (sem.exams || []).find(e => e && !e._deleted && e.date === ds) || null;
  }

  function isOutOfTermDate(sem, ds) {
    return !!((sem.startDate && ds < sem.startDate) || (sem.endDate && ds > sem.endDate));
  }

  function hasAnyWeeklyTimetable(sem) {
    return DAYS.some(dy => sem.timetable && Array.isArray(sem.timetable[dy]) && sem.timetable[dy].length > 0);
  }

  function resolveTimetableForDate(sem, ds) {
    const hist = Array.isArray(sem.timetableHistory) ? sem.timetableHistory : [];
    if (hist.length > 0) {
      let chosen = null;
      for (const h of hist) {
        if (h && h.effectiveFrom && h.effectiveFrom <= ds && h.timetable) {
          if (!chosen || h.effectiveFrom >= chosen.effectiveFrom) chosen = h;
        }
      }
      if (chosen && chosen.timetable) return chosen.timetable;
    }
    return sem.timetable;
  }

  function getSlotsForDate(sem, ds) {
    const dayRec = (sem.recordsByDate && sem.recordsByDate[ds] && !sem.recordsByDate[ds]._deleted) ? sem.recordsByDate[ds] : null;
    if (dayRec && Array.isArray(dayRec.customSlots)) {
      return dayRec.customSlots;
    }
    if (sem.trackingMode === 'manual') {
      return [];
    }
    if (isOutOfTermDate(sem, ds)) {
      return [];
    }
    if (getVacationForDate(sem, ds)) {
      return [];
    }
    if (getExamForDate(sem, ds)) {
      return [];
    }
    const dc = dayCodeOf(ds);
    const tt = resolveTimetableForDate(sem, ds);
    return (tt && Array.isArray(tt[dc])) ? tt[dc] : [];
  }

  // Compute date-range attendance across any startDate..endDate
  function computeRangeStats(sem, startStr, endStr) {
    const subjStats = {};
    (sem.subjects || []).forEach(s => { subjStats[s.id] = { attended: 0, bunked: 0, cancelled: 0, duty: 0, total: 0 }; });

    let totalAtt = 0, totalBunk = 0, totalDuty = 0, totalCon = 0;
    const bunkLog = [];
    const dutyLog = [];
    const dayNotesLog = [];

    const cur = parseDateLocal(startStr);
    const end = parseDateLocal(endStr);
    const today = todayStr();
    if (end > parseDateLocal(today)) end.setTime(parseDateLocal(today).getTime());

    while (cur <= end) {
      const ds = formatDateLocal(cur);
      const dayRec = (sem.recordsByDate && sem.recordsByDate[ds] && !sem.recordsByDate[ds]._deleted) ? sem.recordsByDate[ds] : null;
      if (dayRec && dayRec.dayNote && String(dayRec.dayNote).trim()) {
        dayNotesLog.push({ date: ds, note: String(dayRec.dayNote).trim() });
      }
      const slots = getSlotsForDate(sem, ds);
      const vac = getVacationForDate(sem, ds);
      const ex = getExamForDate(sem, ds);

      if ((dayRec && dayRec.wholeDay === 'holiday') || ((vac || ex) && !(dayRec && Array.isArray(dayRec.customSlots)))) {
        cur.setDate(cur.getDate() + 1);
        continue;
      }

      slots.forEach((slot, idx) => {
        const ov = (dayRec && dayRec.slots && dayRec.slots[idx]) ? dayRec.slots[idx] : null;
        if (!slotHasEnded(ds, slot.time) && !ov && !(dayRec && dayRec.wholeDay === 'bunk')) {
          return; // future/ongoing slot today not marked yet
        }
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
        const subjKey = (ov && ov.subjectOverride ? ov.subjectOverride : slot.subjectId) || 'General';
        const timeVal = (ov && ov.timeOverride ? ov.timeOverride : slot.time) || 'TBA';
        if (!subjStats[subjKey]) {
          subjStats[subjKey] = { attended: 0, bunked: 0, cancelled: 0, duty: 0, total: 0 };
        }
        if (status === 'cancelled' || status === 'upcoming') {
          if (status === 'cancelled') subjStats[subjKey].cancelled++;
          return;
        }
        subjStats[subjKey].total++;
        totalCon++;
        if (status === 'present' || status === 'duty') {
          subjStats[subjKey].attended++;
          totalAtt++;
          if (status === 'duty') {
            subjStats[subjKey].duty++;
            totalDuty++;
            dutyLog.push({ date: ds, subjectId: subjKey, time: timeVal, note: note || 'CR Official Work' });
          }
        } else {
          subjStats[subjKey].bunked++;
          totalBunk++;
          bunkLog.push({ date: ds, subjectId: subjKey, time: timeVal, note });
        }
      });
      cur.setDate(cur.getDate() + 1);
    }

    bunkLog.sort((a, b) => b.date.localeCompare(a.date));
    dutyLog.sort((a, b) => b.date.localeCompare(a.date));
    dayNotesLog.sort((a, b) => b.date.localeCompare(a.date));
    return { subjStats, totalAtt, totalBunk, totalDuty, totalCon, bunkLog, dutyLog, dayNotesLog };
  }

  function calc75Advice(attended, total) {
    const reqPct = (state && typeof state.minAttendancePct === 'number') ? state.minAttendancePct : MIN_PCT;
    const pct = total > 0 ? (attended / total) * 100 : 100;
    const minFrac = reqPct / 100;
    let status = 'ok';
    let advice = `On track (≥${reqPct}%)`;
    if (total === 0) {
      advice = 'No lectures in range';
    } else if (pct >= reqPct) {
      const safeBunk = Math.floor((attended - minFrac * total) / minFrac);
      status = pct < (reqPct + 3) ? 'warn' : 'ok';
      advice = safeBunk > 0 ? `Safe to bunk ${safeBunk} lec${safeBunk > 1 ? 's' : ''}` : `At ${reqPct}% edge — attend next`;
    } else {
      const need = Math.ceil((minFrac * total - attended) / (1 - minFrac));
      status = 'danger';
      advice = `Attend next ${need} lec${need > 1 ? 's' : ''} for ${reqPct}%`;
    }
    return { pct, status, advice };
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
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
    const sem = getActiveSem();
    if (sem && sem.endDate && todayStr() > sem.endDate && rangePreset === 'month') {
      rangePreset = 'sem';
    }
    render();
    pullCloud();
  }

  function setSem(n) {
    if (!state) state = normalizeState(loadLocal() || getDefaultState());
    state.activeSem = n;
    selectedSlots.clear();
    const sem = getActiveSem();
    if (sem && sem.endDate && todayStr() > sem.endDate && rangePreset === 'month') {
      rangePreset = 'sem';
    }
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

  function toggleAddDayLecDrawer() {
    showAddDayLecDrawer = !showAddDayLecDrawer;
    showDayNoteDrawer = false;
    editingSlotIdx = null;
    quickNoteIdx = null;
    render();
  }

  function toggleDayNoteDrawer() {
    showDayNoteDrawer = !showDayNoteDrawer;
    showAddDayLecDrawer = false;
    editingSlotIdx = null;
    quickNoteIdx = null;
    render();
    if (showDayNoteDrawer) {
      setTimeout(() => document.getElementById('dayNoteInput')?.focus(), 40);
    }
  }

  function toggleEditSlot(idx) {
    editingSlotIdx = (editingSlotIdx === idx) ? null : idx;
    quickNoteIdx = null;
    showAddDayLecDrawer = false;
    showDayNoteDrawer = false;
    render();
  }

  function toggleQuickNote(idx) {
    quickNoteIdx = (quickNoteIdx === idx) ? null : idx;
    editingSlotIdx = null;
    showAddDayLecDrawer = false;
    showDayNoteDrawer = false;
    render();
    if (quickNoteIdx !== null) {
      setTimeout(() => document.getElementById(`quickNote_${idx}`)?.focus(), 40);
    }
  }

  function ensureActiveDayRecord(sem, ds) {
    if (!sem.recordsByDate[ds] || typeof sem.recordsByDate[ds] !== 'object') {
      sem.recordsByDate[ds] = { slots: {} };
    }
    const rec = sem.recordsByDate[ds];
    if (rec._deleted) delete rec._deleted;
    if (!rec.slots || typeof rec.slots !== 'object') rec.slots = {};
    rec._updatedAt = Date.now();
    return rec;
  }

  function ensureCustomSlotsForDate(sem, ds) {
    const rec = ensureActiveDayRecord(sem, ds);
    if (!Array.isArray(rec.customSlots)) {
      const base = getSlotsForDate(sem, ds);
      rec.customSlots = base.map(x => ({
        time: x.time || '',
        subjectId: x.subjectId || '',
        note: x.note || ''
      }));
    }
    return rec;
  }

  function saveDayNote(overrideText) {
    const inp = document.getElementById('dayNoteInput');
    const note = (overrideText !== undefined ? String(overrideText) : (inp ? inp.value : '')).trim();
    const sem = getActiveSem();
    const rec = ensureActiveDayRecord(sem, selectedDate);
    if (!note) {
      delete rec.dayNote;
      showDayNoteDrawer = false;
      pushCloud();
      render();
      toastMsg('Day note cleared');
      return;
    }
    rec.dayNote = note;
    showDayNoteDrawer = false;
    pushCloud();
    render();
    toastMsg('Day note saved to cloud');
  }

  function clearDayNote() {
    saveDayNote('');
  }

  function saveQuickSlotNote(idx, overrideText) {
    const inp = document.getElementById(`quickNote_${idx}`);
    const note = (overrideText !== undefined ? String(overrideText) : (inp ? inp.value : '')).trim();
    const sem = getActiveSem();
    const rec = ensureActiveDayRecord(sem, selectedDate);
    const slots = getSlotsForDate(sem, selectedDate);
    const slot = slots[idx] || {};
    const prev = rec.slots[idx] || {};
    const defaultStatus = slotHasEnded(selectedDate, slot.time) ? 'present' : 'upcoming';
    rec.slots[idx] = Object.assign({}, prev, {
      status: prev.status || defaultStatus,
      note
    });
    quickNoteIdx = null;
    pushCloud();
    render();
    toastMsg(note ? 'Lecture note saved to cloud' : 'Lecture note cleared');
  }

  function addDayLecture() {
    const subjEl = document.getElementById('dayAddSubjInput');
    const timeEl = document.getElementById('dayAddTimeInput');
    const statusEl = document.getElementById('dayAddStatusSelect');
    const noteEl = document.getElementById('dayAddNoteInput');
    const subjectId = (subjEl ? subjEl.value : '').trim();
    const time = (timeEl ? timeEl.value : '').trim() || 'Flexible';
    const status = (statusEl ? statusEl.value : 'present') || 'present';
    const note = (noteEl ? noteEl.value : '').trim();
    if (!subjectId) {
      toastMsg('Enter or tap a Subject / Activity first', true);
      return;
    }

    const sem = getActiveSem();
    const rec = ensureCustomSlotsForDate(sem, selectedDate);
    delete rec.wholeDay;
    const newIdx = rec.customSlots.length;
    rec.customSlots.push({ time, subjectId, note: '' });
    rec.slots[newIdx] = { status, note };
    showAddDayLecDrawer = false;
    pushCloud();
    render();
    toastMsg(`Added ${subjectId} (${status}) to ${selectedDate}`);
  }

  function saveSlotEdit(idx) {
    const subjEl = document.getElementById(`editSubj_${idx}`);
    const timeEl = document.getElementById(`editTime_${idx}`);
    const noteEl = document.getElementById(`editNote_${idx}`);
    const newSubj = (subjEl ? subjEl.value : '').trim();
    const newTime = (timeEl ? timeEl.value : '').trim();
    const newNote = (noteEl ? noteEl.value : '').trim();

    const sem = getActiveSem();
    const rec = ensureCustomSlotsForDate(sem, selectedDate);
    if (rec.customSlots[idx]) {
      if (newSubj) rec.customSlots[idx].subjectId = newSubj;
      if (newTime) rec.customSlots[idx].time = newTime;
    }
    const existing = rec.slots[idx] || {};
    rec.slots[idx] = {
      status: existing.status || (slotHasEnded(selectedDate, newTime || rec.customSlots[idx]?.time) ? 'present' : 'upcoming'),
      note: newNote
    };
    editingSlotIdx = null;
    pushCloud();
    render();
  }

  function removeDaySlot(idx) {
    const sem = getActiveSem();
    const rec = ensureCustomSlotsForDate(sem, selectedDate);
    rec.customSlots.splice(idx, 1);
    const nextSlots = {};
    Object.keys(rec.slots || {}).forEach(k => {
      const n = parseInt(k, 10);
      if (n < idx) nextSlots[n] = rec.slots[n];
      else if (n > idx) nextSlots[n - 1] = rec.slots[n];
    });
    rec.slots = nextSlots;
    editingSlotIdx = null;
    selectedSlots.clear();
    pushCloud();
    render();
  }

  function setTrackingMode(mode) {
    const sem = getActiveSem();
    sem.trackingMode = (mode === 'manual') ? 'manual' : 'auto';
    pushCloud();
    render();
  }

  function addVacationRange() {
    const lblEl = document.getElementById('vacLabelInput');
    const sEl = document.getElementById('vacStartInput');
    const eEl = document.getElementById('vacEndInput');
    const label = (lblEl ? lblEl.value : '').trim() || 'College Break / Vacation';
    const startDate = sEl ? sEl.value : '';
    const endDate = eEl ? eEl.value : '';
    if (!startDate || !endDate) {
      toastMsg('Select both start and end dates', true);
      return;
    }
    const sem = getActiveSem();
    if (!Array.isArray(sem.vacations)) sem.vacations = [];
    sem.vacations.push({ id: 'vac_' + Date.now(), label, startDate: startDate <= endDate ? startDate : endDate, endDate: startDate <= endDate ? endDate : startDate, _updatedAt: Date.now() });
    pushCloud();
    render();
    toastMsg(`Added break: ${label}`);
  }

  function removeVacationRange(id) {
    const sem = getActiveSem();
    const now = Date.now();
    const target = (sem.vacations || []).find(v => v.id === id);
    if (target) {
      target._deleted = true;
      target._updatedAt = now;
    }
    pushCloud();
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
    showAddDayLecDrawer = false;
    showDayNoteDrawer = false;
    editingSlotIdx = null;
    quickNoteIdx = null;
    render();
  }

  function toggleSlotSelect(idx) {
    if (selectedSlots.has(idx)) selectedSlots.delete(idx);
    else selectedSlots.add(idx);
    render();
  }

  function setSlotStatus(idx, status, note) {
    const sem = getActiveSem();
    const rec = ensureActiveDayRecord(sem, selectedDate);
    if (rec.wholeDay) delete rec.wholeDay;
    const prev = rec.slots[idx] || {};
    const finalNote = (note !== undefined && note !== null)
      ? note
      : (status === 'duty' && !prev.note ? 'CR Official Work' : (prev.note || ''));
    rec.slots[idx] = { status, note: finalNote };
    selectedSlots.delete(idx);
    pushCloud();
    render();
    const labels = { present: 'Present', duty: 'CR Duty', bunk: 'Bunked', cancelled: 'Cancelled' };
    toastMsg(`Marked ${labels[status] || status}`);
  }

  function applyBulkStatus(targetStatus, chipText) {
    if (selectedSlots.size === 0) return;
    const noteInput = document.getElementById('bunkNoteInput');
    const rawNote = chipText || (noteInput ? noteInput.value.trim() : '');
    const note = rawNote || (targetStatus === 'duty' ? 'CR Official Work' : '');
    const sem = getActiveSem();
    const rec = ensureActiveDayRecord(sem, selectedDate);
    delete rec.wholeDay;
    const count = selectedSlots.size;
    selectedSlots.forEach(idx => {
      rec.slots[idx] = { status: targetStatus, note };
    });
    selectedSlots.clear();
    pushCloud();
    render();
    toastMsg(`Updated ${count} lecture(s)`);
  }

  function bunkSelected(chipText) {
    applyBulkStatus('bunk', chipText);
  }

  function markWholeDay(mode) {
    const sem = getActiveSem();
    const noteEl = document.getElementById('bunkNoteInput') || document.getElementById('dayNoteInput');
    const customNote = (noteEl && typeof noteEl.value === 'string') ? noteEl.value.trim() : '';
    const prevDayNote = (sem.recordsByDate[selectedDate] && !sem.recordsByDate[selectedDate]._deleted)
      ? (sem.recordsByDate[selectedDate].dayNote || '')
      : '';
    const note = mode === 'bunk' ? (customNote || prevDayNote || 'Whole day bunk') : (customNote || prevDayNote || 'College Holiday');
    sem.recordsByDate[selectedDate] = { wholeDay: mode, wholeDayNote: note, slots: {}, _updatedAt: Date.now() };
    if (prevDayNote) sem.recordsByDate[selectedDate].dayNote = prevDayNote;
    selectedSlots.clear();
    pushCloud();
    render();
    toastMsg(mode === 'holiday' ? 'Day marked as Holiday' : 'Whole day marked as Bunked');
  }

  function clearDayOverrides() {
    const sem = getActiveSem();
    sem.recordsByDate[selectedDate] = { _deleted: true, _updatedAt: Date.now(), slots: {} };
    selectedSlots.clear();
    showDayNoteDrawer = false;
    quickNoteIdx = null;
    editingSlotIdx = null;
    pushCloud();
    render();
    toastMsg('Day reset to template');
  }

  function updateSemDates() {
    const sem = getActiveSem();
    const s = document.getElementById('semStartInput').value;
    const e = document.getElementById('semEndInput').value;
    if (s) sem.startDate = s;
    if (e) sem.endDate = e;
    pushCloud();
    render();
    toastMsg('Term dates saved');
  }

  function addSubject() {
    const id = (document.getElementById('newSubjId').value || '').trim().toUpperCase();
    const name = (document.getElementById('newSubjName').value || '').trim();
    const code = (document.getElementById('newSubjCode').value || '').trim().toUpperCase();
    if (!id || !name) {
      toastMsg('Enter both Short Code and Subject Name', true);
      return;
    }
    const sem = getActiveSem();
    if (!sem.subjects.some(s => s.id === id)) {
      sem.subjects.push({ id, code: code || id, name });
      pushCloud();
      render();
      toastMsg(`Added subject ${id}`);
    } else {
      toastMsg(`${id} already exists`, true);
    }
  }

  function snapshotTimetableHistory(sem) {
    if (!Array.isArray(sem.timetableHistory)) sem.timetableHistory = [];
    const baseEff = sem.startDate || '2026-07-01';
    if (sem.timetableHistory.length === 0) {
      sem.timetableHistory.push({ effectiveFrom: baseEff, timetable: JSON.parse(JSON.stringify(sem.timetable || {})) });
    }
    const today = todayStr();
    const idxToday = sem.timetableHistory.findIndex(h => h.effectiveFrom === today);
    const snap = { effectiveFrom: today, timetable: JSON.parse(JSON.stringify(sem.timetable || {})) };
    if (idxToday >= 0) sem.timetableHistory[idxToday] = snap;
    else sem.timetableHistory.push(snap);
  }

  function addTimetableSlot() {
    const day = document.getElementById('ttDaySelect').value;
    const time = (document.getElementById('ttTimeInput').value || '').trim();
    const subjectId = document.getElementById('ttSubjSelect').value;
    const note = (document.getElementById('ttNoteInput').value || '').trim();
    if (!day || !time || !subjectId) {
      toastMsg('Enter Time Slot and Subject', true);
      return;
    }
    const sem = getActiveSem();
    snapshotTimetableHistory(sem);
    if (!sem.timetable[day]) sem.timetable[day] = [];
    sem.timetable[day].push({ time, subjectId, note });
    snapshotTimetableHistory(sem);
    pushCloud();
    render();
    toastMsg(`Added ${subjectId} on ${day}`);
  }

  function removeTimetableSlot(day, idx) {
    const sem = getActiveSem();
    if (sem.timetable[day]) {
      snapshotTimetableHistory(sem);
      sem.timetable[day].splice(idx, 1);
      snapshotTimetableHistory(sem);
      pushCloud();
      render();
      toastMsg(`Removed slot from ${day}`);
    }
  }

  function addExam() {
    const title = (document.getElementById('newExamTitle').value || '').trim();
    const date = document.getElementById('newExamDate').value;
    const time = (document.getElementById('newExamTime').value || '').trim();
    if (!title || !date) {
      toastMsg('Enter Exam Title and Date', true);
      return;
    }
    const sem = getActiveSem();
    sem.exams.push({ id: 'ex_' + Date.now(), title, date, time: time || 'TBA', done: false, _updatedAt: Date.now() });
    sem.exams.sort((a, b) => a.date.localeCompare(b.date));
    pushCloud();
    render();
    toastMsg(`Added exam: ${title}`);
  }

  function toggleExam(id) {
    const sem = getActiveSem();
    const ex = sem.exams.find(e => e.id === id);
    if (ex) { ex.done = !ex.done; ex._updatedAt = Date.now(); pushCloud(); render(); }
  }

  function removeExam(id) {
    const sem = getActiveSem();
    const ex = sem.exams.find(e => e.id === id);
    if (ex) {
      ex._deleted = true;
      ex._updatedAt = Date.now();
    }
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
    const selSlots = getSlotsForDate(sem, selectedDate);
    const selDayRec = (sem.recordsByDate && sem.recordsByDate[selectedDate] && !sem.recordsByDate[selectedDate]._deleted) ? sem.recordsByDate[selectedDate] : null;
    const isCustomDay = !!(selDayRec && Array.isArray(selDayRec.customSlots));
    const dayVac = getVacationForDate(sem, selectedDate);
    const dayExam = getExamForDate(sem, selectedDate);
    const dayOutOfTerm = isOutOfTermDate(sem, selectedDate);
    const isToday = selectedDate === todayStr();
    const isManualMode = sem.trackingMode === 'manual';

    const upcomingExams = (sem.exams || []).filter(e => !e._deleted && !e.done && daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    const nextExam = upcomingExams[0] || null;
    const nextDays = nextExam ? daysUntil(nextExam.date) : null;

    const isOutOfTerm = !isManualMode && rangeStats.totalCon === 0 && ((sem.endDate && rStart > sem.endDate) || (sem.startDate && rEnd < sem.startDate) || (rangePreset !== 'sem' && sem.endDate && todayStr() > sem.endDate));

    // Build subject keys cleanly for 75% Guardian (configured subjects + any ad-hoc daily subjects logged)
    const guardianKeys = [...subjects];
    Object.keys(rangeStats.subjStats || {}).forEach(k => {
      if (!guardianKeys.some(s => s.id === k) && rangeStats.subjStats[k].total > 0) {
        guardianKeys.push({ id: k, code: 'Custom', name: k });
      }
    });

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

        <!-- Flexible Day Controls -->
        <div class="day-controls-row">
          <button type="button" class="mini-btn" onclick="AcademicOS.markWholeDay('holiday')">Holiday</button>
          <button type="button" class="mini-btn absent" onclick="AcademicOS.markWholeDay('bunk')">Bunk Day</button>
          <button type="button" class="mini-btn ${showDayNoteDrawer ? 'primary' : ''}" onclick="AcademicOS.toggleDayNoteDrawer()">${selDayRec && selDayRec.dayNote ? 'Edit Note' : '+ Day Note'}</button>
          <button type="button" class="mini-btn ${showAddDayLecDrawer ? 'present' : ''}" onclick="AcademicOS.toggleAddDayLecDrawer()">+ Lecture</button>
          <div class="overflow-menu-wrap" style="margin-left:auto;">
            <button type="button" class="icon-btn-sm overflow-trigger" onclick="this.nextElementSibling.classList.toggle('open')" aria-label="Day actions">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="5" r="1"></circle><circle cx="12" cy="12" r="1"></circle><circle cx="12" cy="19" r="1"></circle></svg>
            </button>
            <div class="overflow-dropdown">
              <button type="button" class="overflow-item" onclick="this.parentElement.classList.remove('open'); AcademicOS.clearDayOverrides()">Reset Day to Template</button>
              <button type="button" class="overflow-item" onclick="this.parentElement.classList.remove('open'); AcademicOS.setSegment('schedule')">Manage Breaks &amp; Mode</button>
            </div>
          </div>
        </div>

        ${(selDayRec && selDayRec.dayNote && !showDayNoteDrawer) ? `
          <div class="day-note-bar" onclick="AcademicOS.toggleDayNoteDrawer()">
            <span class="day-note-text"><strong>Day Note:</strong> ${esc(selDayRec.dayNote)}</span>
            <button type="button" class="btn btn-ghost btn-xs" onclick="event.stopPropagation(); AcademicOS.toggleDayNoteDrawer()">Edit</button>
          </div>
        ` : ''}

        ${showDayNoteDrawer ? `
          <div class="add-subj-drawer" style="margin-top:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:12.5px;">Note for ${esc(selectedDate)}</strong>
              <span class="attend-sub">Synced to Firebase</span>
            </div>
            <input id="dayNoteInput" class="input" value="${esc((selDayRec && selDayRec.dayNote) || '')}" placeholder="e.g. Reading prep, CR HOD work, Locho outing..." style="width:100%;" onkeydown="if(event.key==='Enter'){event.preventDefault();AcademicOS.saveDayNote();}" />
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;">
              ${(selDayRec && selDayRec.dayNote) ? `<button type="button" class="mini-btn absent" onclick="AcademicOS.clearDayNote()">Delete Note</button>` : '<span></span>'}
              <div style="display:flex;gap:6px;">
                <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleDayNoteDrawer()">Cancel</button>
                <button type="button" class="btn btn-accent btn-xs" onclick="AcademicOS.saveDayNote()">Save Note</button>
              </div>
            </div>
          </div>
        ` : ''}

        ${dayExam && !isCustomDay ? `
          <div class="out-of-term-banner" style="margin-top:10px;">
            <span>Exam Day: <strong>${esc(dayExam.title)}</strong> (${esc(dayExam.time || 'TBA')}) — No regular lectures.</span>
            <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleAddDayLecDrawer()">+ Add Ad-hoc</button>
          </div>
        ` : (dayVac && !isCustomDay ? `
          <div class="out-of-term-banner" style="margin-top:10px;">
            <span>Break Active: <strong>${esc(dayVac.label)}</strong> (No lectures counted).</span>
            <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleAddDayLecDrawer()">+ Add Ad-hoc</button>
          </div>
        ` : (dayOutOfTerm && !isManualMode && !isCustomDay ? `
          <div class="out-of-term-banner" style="margin-top:10px;">
            <span>${selectedDate > (sem.endDate || '') ? `Sem ${semNum} Term Ended (${esc(sem.endDate)})` : `Before Sem ${semNum} Start (${esc(sem.startDate)})`} — No regular lectures.</span>
            <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleAddDayLecDrawer()">+ Add Ad-hoc</button>
          </div>
        ` : ''))}

        ${showAddDayLecDrawer ? `
          <div class="add-subj-drawer" style="margin-top:10px;">
            <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:6px;">
              <strong style="font-size:12.5px;">Add Lecture on ${esc(selectedDate)}</strong>
              <span class="attend-sub">This day only</span>
            </div>
            ${subjects.length ? `
              <div class="quick-chips-wrap" style="margin-top:0;margin-bottom:8px;">
                ${subjects.map(s => `<button type="button" class="sem-pill" onclick="document.getElementById('dayAddSubjInput').value='${esc(s.id)}'">${esc(s.id)}</button>`).join('')}
                <button type="button" class="sem-pill" onclick="document.getElementById('dayAddSubjInput').value='Orientation'">Orientation</button>
                <button type="button" class="sem-pill" onclick="document.getElementById('dayAddSubjInput').value='CR Duty'">CR Duty</button>
              </div>
            ` : `
              <div class="quick-chips-wrap" style="margin-top:0;margin-bottom:8px;">
                <button type="button" class="sem-pill" onclick="document.getElementById('dayAddSubjInput').value='Orientation'">Orientation</button>
                <button type="button" class="sem-pill" onclick="document.getElementById('dayAddSubjInput').value='Guest Lecture'">Guest Lecture</button>
                <button type="button" class="sem-pill" onclick="document.getElementById('dayAddSubjInput').value='CR Duty'">CR Duty</button>
              </div>
            `}
            <div class="term-grid-2">
              <div class="term-field">
                <label for="dayAddSubjInput">Subject / Activity</label>
                <input id="dayAddSubjInput" class="input" placeholder="e.g. FM / Orientation" />
              </div>
              <div class="term-field">
                <label for="dayAddTimeInput">Time (Optional)</label>
                <input id="dayAddTimeInput" class="input" placeholder="09:00–10:00" />
              </div>
              <div class="term-field">
                <label for="dayAddStatusSelect">Status</label>
                <select id="dayAddStatusSelect" class="input">
                  <option value="present">Present (Attended)</option>
                  <option value="duty">CR Duty (Official Work)</option>
                  <option value="bunk">Bunked</option>
                  <option value="cancelled">Cancelled</option>
                </select>
              </div>
              <div class="term-field">
                <label for="dayAddNoteInput">Note / Reason</label>
                <input id="dayAddNoteInput" class="input" placeholder="Optional note" />
              </div>
            </div>
            <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px;">
              <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleAddDayLecDrawer()">Cancel</button>
              <button type="button" class="btn btn-accent btn-xs" onclick="AcademicOS.addDayLecture()">Save Lecture</button>
            </div>
          </div>
        ` : ''}

        ${selDayRec && selDayRec.wholeDay ? `
          <div class="today-row" style="margin-top:10px">
            <span class="pill-badge ${selDayRec.wholeDay === 'holiday' ? 'pill-ok' : 'pill-danger'}">
              ${selDayRec.wholeDay === 'holiday' ? 'College Holiday (Excluded)' : 'Whole Day Bunked: ' + esc(selDayRec.wholeDayNote || '')}
            </span>
            <button type="button" class="mini-btn" onclick="AcademicOS.clearDayOverrides()">Undo</button>
          </div>
        ` : `
          <div class="today-list">
            ${selSlots.length === 0 ? `
              <div class="attend-sub" style="padding:12px 0;">
                ${isManualMode
                  ? `Pre-timetable / Flexible mode (${esc(selDayCode)}): skipped days stay blank. Tap <strong>+ Lecture</strong> above to log Orientation, ad-hoc classes, or CR Duty.`
                  : (dayExam || dayVac || dayOutOfTerm
                    ? `No regular classes today. Tap <strong>+ Lecture</strong> above only if you had an extra revision session or CR Duty.`
                    : `No lectures scheduled for ${esc(selDayCode)}. Tap <strong>+ Lecture</strong> above to add an extra or ad-hoc class.`)}
              </div>
            ` : selSlots.map((slot, idx) => {
              const ov = selDayRec && selDayRec.slots && selDayRec.slots[idx];
              const ended = slotHasEnded(selectedDate, slot.time);
              const status = ov ? ov.status : (ended ? 'present' : 'upcoming');
              const note = ov && ov.note ? ov.note : '';
              const subjLabel = (ov && ov.subjectOverride ? ov.subjectOverride : slot.subjectId) || 'Lecture';
              const timeLabel = (ov && ov.timeOverride ? ov.timeOverride : slot.time) || 'Flexible';
              const checked = selectedSlots.has(idx);
              const isEditingThis = editingSlotIdx === idx;
              const isQuickNoteThis = quickNoteIdx === idx;
              const badgeCls = status === 'present' ? 'pill-ok' : (status === 'duty' ? 'pill-duty' : (status === 'bunk' ? 'pill-danger' : 'pill-warn'));
              const badgeLbl = status === 'present' ? 'Present' : (status === 'duty' ? 'CR Duty' : (status === 'bunk' ? 'Bunked' : (status === 'cancelled' ? 'Cancelled' : 'Upcoming')));
              return `
                <div class="today-row-v2">
                  <div class="today-row-top">
                    <label class="lec-check-wrap">
                      <input type="checkbox" ${checked ? 'checked' : ''} onchange="AcademicOS.toggleSlotSelect(${idx})" />
                    </label>
                    <div class="today-left" style="flex:1;min-width:0;">
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;">
                        <span class="today-subj">${esc(subjLabel)}</span>
                        <div style="display:flex;align-items:center;gap:4px;">
                          <span class="pill-badge ${badgeCls}">${badgeLbl}</span>
                          <button type="button" class="btn btn-ghost btn-xs ${isQuickNoteThis || note ? 'note-has-val' : ''}" style="padding:4px 8px;font-size:11px;min-height:30px;" onclick="AcademicOS.toggleQuickNote(${idx})">Note</button>
                          <button type="button" class="btn btn-ghost btn-xs" style="padding:4px 8px;font-size:11px;min-height:30px;" onclick="AcademicOS.toggleEditSlot(${idx})">Edit</button>
                        </div>
                      </div>
                      <span class="today-time">${esc(timeLabel)}${slot.note ? ' · ' + esc(slot.note) : ''}${note ? ` — "${esc(note)}"` : ''}</span>
                    </div>
                  </div>

                  ${isQuickNoteThis ? `
                    <div class="add-subj-drawer" style="margin-top:8px;margin-bottom:4px;">
                      <input id="quickNote_${idx}" class="input" value="${esc(note)}" placeholder="Add note for ${esc(subjLabel)} (e.g. CR work, Locho, Substitute)" style="width:100%;" onkeydown="if(event.key==='Enter'){event.preventDefault();AcademicOS.saveQuickSlotNote(${idx});}" />
                      <div class="quick-chips-wrap" style="margin-top:6px;">
                        ${DUTY_CHIPS.slice(0, 2).map(c => `<button type="button" class="sem-pill pill-duty-chip" onclick="AcademicOS.saveQuickSlotNote(${idx}, '${esc(c)}')">${esc(c)}</button>`).join('')}
                        ${BUNK_CHIPS.slice(0, 2).map(c => `<button type="button" class="sem-pill" onclick="AcademicOS.saveQuickSlotNote(${idx}, '${esc(c)}')">${esc(c)}</button>`).join('')}
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;margin-top:8px;">
                        ${note ? `<button type="button" class="mini-btn absent" onclick="AcademicOS.saveQuickSlotNote(${idx}, '')">Clear</button>` : '<span></span>'}
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleQuickNote(${idx})">Cancel</button>
                          <button type="button" class="btn btn-accent btn-xs" onclick="AcademicOS.saveQuickSlotNote(${idx})">Save Note</button>
                        </div>
                      </div>
                    </div>
                  ` : ''}

                  ${isEditingThis ? `
                    <div class="add-subj-drawer" style="margin-top:8px;margin-bottom:4px;">
                      <div class="term-grid-2">
                        <div class="term-field">
                          <label for="editSubj_${idx}">Subject (This Day Only)</label>
                          <input id="editSubj_${idx}" class="input" value="${esc(subjLabel)}" placeholder="Subject / Topic" />
                        </div>
                        <div class="term-field">
                          <label for="editTime_${idx}">Time</label>
                          <input id="editTime_${idx}" class="input" value="${esc(timeLabel)}" placeholder="09:00–10:00" />
                        </div>
                      </div>
                      <div class="term-field" style="margin-top:6px;">
                        <label for="editNote_${idx}">Note (CR Work / Reason / Substitute)</label>
                        <input id="editNote_${idx}" class="input" value="${esc(note)}" placeholder="e.g. CR Official Work, Substitute Prof, Locho" />
                      </div>
                      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:8px;">
                        <button type="button" class="mini-btn absent" onclick="AcademicOS.removeDaySlot(${idx})">Remove</button>
                        <div style="display:flex;gap:6px;">
                          <button type="button" class="btn btn-ghost btn-xs" onclick="AcademicOS.toggleEditSlot(${idx})">Cancel</button>
                          <button type="button" class="btn btn-accent btn-xs" onclick="AcademicOS.saveSlotEdit(${idx})">Save</button>
                        </div>
                      </div>
                    </div>
                  ` : ''}

                  <div class="lec-seg-4" role="group" aria-label="Attendance status for ${esc(subjLabel)}">
                    <button type="button" class="lec-seg-opt ${status === 'present' ? 'active-present' : ''}" onclick="AcademicOS.setSlotStatus(${idx}, 'present')">Present</button>
                    <button type="button" class="lec-seg-opt ${status === 'duty' ? 'active-duty' : ''}" onclick="AcademicOS.setSlotStatus(${idx}, 'duty')">CR Duty</button>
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
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:8px;">
            <strong style="font-size:13px;">${selectedSlots.size} Lecture(s) Selected</strong>
            <div style="display:flex;gap:6px;">
              <button type="button" class="mini-btn present" onclick="AcademicOS.applyBulkStatus('duty')">CR Duty (${selectedSlots.size})</button>
              <button type="button" class="mini-btn absent" onclick="AcademicOS.applyBulkStatus('bunk')">Bunk (${selectedSlots.size})</button>
            </div>
          </div>
          <input id="bunkNoteInput" class="input" placeholder="Note / Reason (CR college work or bunk reason)" style="width:100%;" />
          <div class="quick-chips-wrap">
            ${DUTY_CHIPS.map(c => `<button type="button" class="sem-pill pill-duty-chip" onclick="document.getElementById('bunkNoteInput').value='${esc(c)}'; AcademicOS.applyBulkStatus('duty', '${esc(c)}')">${esc(c)}</button>`).join('')}
            ${BUNK_CHIPS.map(c => `<button type="button" class="sem-pill" onclick="document.getElementById('bunkNoteInput').value='${esc(c)}'; AcademicOS.applyBulkStatus('bunk', '${esc(c)}')">${esc(c)}</button>`).join('')}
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
          ${guardianKeys.length === 0 ? `<div class="attend-sub">No subjects added for Sem ${semNum}. Tap + Subject above.</div>` : guardianKeys.map(s => {
            const stRaw = rangeStats.subjStats[s.id] || { attended: 0, duty: 0, total: 0 };
            const hasData = stRaw.total > 0;
            const st = calc75Advice(stRaw.attended, stRaw.total);
            const barWidth = hasData ? Math.min(100, st.pct) : 0;
            const barColor = !hasData ? 'transparent' : (st.status === 'ok' ? 'var(--status-success)' : st.status === 'warn' ? 'var(--status-warning)' : 'var(--status-danger)');
            const badgeClass = !hasData ? 'pill-neutral' : `pill-${st.status}`;
            return `
              <div class="subj-attend-item">
                <div class="subj-attend-top">
                  <span class="subj-attend-name">${esc(s.id)} <span class="attend-sub tabular-nums">(${stRaw.attended}/${stRaw.total}${stRaw.duty ? ` · ${stRaw.duty} CR` : ''})</span></span>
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

      ${rangeStats.dayNotesLog && rangeStats.dayNotesLog.length > 0 ? `
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Day Notes (${rangeStats.dayNotesLog.length})</span>
              <span class="attend-sub">Personal notes &amp; reasons saved for these dates</span>
            </div>
          </div>
          <div class="today-list">
            ${rangeStats.dayNotesLog.slice(0, 25).map(dn => `
              <div class="today-row" onclick="AcademicOS.setSelectedDate('${esc(dn.date)}'); AcademicOS.setSegment('today');" style="cursor:pointer;">
                <div class="today-left">
                  <span class="today-time">${esc(dn.date)}</span>
                  <span class="today-subj">${esc(dn.note)}</span>
                </div>
                <span class="pill-badge pill-neutral">Day Note</span>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

      ${rangeStats.dutyLog && rangeStats.dutyLog.length > 0 ? `
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">CR Official Duty Log (${rangeStats.dutyLog.length})</span>
              <span class="attend-sub">College work lectures credited as Present</span>
            </div>
          </div>
          <div class="today-list">
            ${rangeStats.dutyLog.slice(0, 25).map(d => `
              <div class="today-row">
                <div class="today-left">
                  <span class="today-time">${esc(d.date)} · ${esc(d.time)}</span>
                  <span class="today-subj">${esc(d.subjectId)} — "${esc(d.note)}"</span>
                </div>
                <span class="pill-badge pill-duty">CR Duty</span>
              </div>
            `).join('')}
          </div>
        </section>
      ` : ''}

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
      <!-- Term Dates, Tracking Mode & Vacation Breaks -->
      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Sem ${semNum} Term Dates &amp; Tracking Mode</span>
            <span class="attend-sub">Flexible pre-timetable mode keeps skipped days clean</span>
          </div>
        </div>
        <div class="attend-subnav" style="grid-template-columns:repeat(2,minmax(0,1fr));margin-top:8px;">
          <button type="button" class="attend-seg-btn ${sem.trackingMode !== 'manual' ? 'active' : ''}" onclick="AcademicOS.setTrackingMode('auto')">Auto-Green (Timetable)</button>
          <button type="button" class="attend-seg-btn ${sem.trackingMode === 'manual' ? 'active' : ''}" onclick="AcademicOS.setTrackingMode('manual')">Flexible / Manual</button>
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

      <!-- Multi-Day Holidays / Reading Vacation Ranges -->
      <section class="attend-card">
        <div class="attend-head-row">
          <div class="attend-title-group">
            <span class="attend-title">Vacations &amp; Multi-Day Breaks</span>
            <span class="attend-sub">Dates inside any break are skipped automatically</span>
          </div>
        </div>
        <div class="today-list">
          ${(sem.vacations || []).filter(v => !v._deleted).length === 0 ? `<div class="attend-sub">No multi-day breaks added for Sem ${semNum}.</div>` : (sem.vacations || []).filter(v => !v._deleted).map(v => `
            <div class="tt-slot-line">
              <div>
                <strong>${esc(v.label)}</strong>
                <span class="attend-sub"> · ${esc(v.startDate)} to ${esc(v.endDate)}</span>
              </div>
              <button type="button" class="mini-btn absent" onclick="AcademicOS.removeVacationRange('${esc(v.id)}')">Remove</button>
            </div>
          `).join('')}
        </div>
        <div class="term-grid-2" style="margin-top:8px;">
          <div class="term-field" style="grid-column:span 2;">
            <label for="vacLabelInput">Break Name</label>
            <input id="vacLabelInput" class="input" placeholder="e.g. Reading Vacation / Diwali Break" />
          </div>
          <div class="term-field">
            <label for="vacStartInput">From</label>
            <input id="vacStartInput" type="date" class="input" />
          </div>
          <div class="term-field">
            <label for="vacEndInput">To</label>
            <input id="vacEndInput" type="date" class="input" />
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-xs" style="width:100%;margin-top:8px;" onclick="AcademicOS.addVacationRange()">+ Add Break Range</button>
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
          ${(sem.exams || []).filter(ex => !ex._deleted).length === 0 ? `<div class="attend-sub">No exams added for Sem ${semNum} yet.</div>` : (sem.exams || []).filter(ex => !ex._deleted).map(ex => {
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
    toggleAddDayLecDrawer, toggleDayNoteDrawer, saveDayNote, clearDayNote,
    toggleEditSlot, toggleQuickNote, saveQuickSlotNote, addDayLecture, saveSlotEdit, removeDaySlot,
    setTrackingMode, addVacationRange, removeVacationRange,
    setPreset, setCustomRange, setSelectedDate, shiftSelectedDate,
    toggleSlotSelect, setSlotStatus, applyBulkStatus, bunkSelected, markWholeDay, clearDayOverrides,
    updateSemDates, addSubject, addTimetableSlot, removeTimetableSlot,
    addExam, toggleExam, removeExam, enableReminder, testReminder, pingWhatsAppSummary
  };
})();
window.AcademicOS = AcademicOS;
