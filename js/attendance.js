// ============================================================
//  GTU BBA Academic OS — 3-Year Attendance, Timetable & Exam Tracker
//  Synced via Firebase RTDB (/academic_os.json) + localStorage
// ============================================================

const AcademicOS = (() => {
  const STORAGE_KEY = 'gtu_bba_academic_os_v1';
  const RTDB_URL = 'https://bba-pdf-tracker-default-rtdb.firebaseio.com/academic_os.json';
  const MIN_PCT = 75;
  const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

  let state = null;
  let lastCanonical = '';
  let lastLocalSave = 0;

  function getDefaultState() {
    return {
      activeSem: 1,
      minAttendancePct: 75,
      degreeSpanYears: 3,
      semesters: {
        1: {
          label: 'Sem 1 (2026–27)',
          status: 'active',
          subjects: [
            { id: 'PPM', code: 'BB01001011', name: 'Principles & Practices of Management', attended: 0, total: 0 },
            { id: 'FA',  code: 'BB01001021', name: 'Financial Accounting', attended: 0, total: 0 },
            { id: 'BSL', code: 'BB01001031', name: 'Business Statistics & Logic', attended: 0, total: 0 },
            { id: 'GCE', code: 'BB01001041', name: 'General & Communicative English', attended: 0, total: 0 },
            { id: 'IKS', code: 'BB01001051', name: 'Indian Knowledge Systems', attended: 0, total: 0 },
            { id: 'FES', code: 'BB01001061', name: 'Fundamentals of ESG', attended: 0, total: 0 }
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
          exams: [
            { id: 'w26-ppm', title: 'PPM — GTU Winter 2026 Theory (70M)', date: '2027-01-01', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-fa',  title: 'FA — GTU Winter 2026 Theory (70M)',  date: '2027-01-02', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-bsl', title: 'BSL — GTU Winter 2026 Theory (70M)', date: '2027-01-04', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-gce', title: 'GCE — GTU Winter 2026 Theory (70M)', date: '2027-01-05', time: '10:30 AM – 01:30 PM', done: false },
            { id: 'w26-iks', title: 'IKS — GTU Winter 2026 Theory (50M)', date: '2027-01-06', time: '10:30 AM – 12:00 PM', done: false },
            { id: 'w26-fes', title: 'FES — GTU Winter 2026 Theory (50M)', date: '2027-01-07', time: '10:30 AM – 12:00 PM', done: false }
          ]
        },
        2: { label: 'Sem 2 (2027)', status: 'upcoming', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, exams: [] },
        3: { label: 'Sem 3 (2027–28)', status: 'upcoming', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, exams: [] },
        4: { label: 'Sem 4 (2028)', status: 'upcoming', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, exams: [] },
        5: { label: 'Sem 5 (2028–29)', status: 'upcoming', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, exams: [] },
        6: { label: 'Sem 6 (2029)', status: 'upcoming', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, exams: [] }
      },
      dailyLogs: {}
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

  async function pullCloud() {
    try {
      const res = await fetch(RTDB_URL, { cache: 'no-store' });
      if (!res.ok) return;
      const cloud = await res.json();
      if (cloud && cloud.semesters) {
        const cJson = JSON.stringify(cloud);
        if (cJson !== lastCanonical && Date.now() - lastLocalSave > 2500) {
          lastCanonical = cJson;
          state = cloud;
          saveLocal(state);
          render();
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

  function getActiveSem() {
    const semNum = state.activeSem || 1;
    if (!state.semesters[semNum]) {
      state.semesters[semNum] = { label: `Sem ${semNum}`, status: 'upcoming', subjects: [], timetable: { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] }, exams: [] };
    }
    const sem = state.semesters[semNum];
    if (!sem.subjects) sem.subjects = [];
    if (!sem.timetable) sem.timetable = { MON: [], TUE: [], WED: [], THU: [], FRI: [], SAT: [] };
    if (!sem.exams) sem.exams = [];
    return sem;
  }

  function calcStats(attended, total) {
    const pct = total > 0 ? (attended / total) * 100 : 100;
    const minFrac = MIN_PCT / 100;
    let status = 'ok';
    let advice = 'On track';
    if (total === 0) {
      advice = 'No classes logged yet';
    } else if (pct >= MIN_PCT) {
      const safeBunk = Math.floor((attended - minFrac * total) / minFrac);
      status = pct < 78 ? 'warn' : 'ok';
      advice = safeBunk > 0 ? `Safe to bunk ${safeBunk} lec${safeBunk > 1 ? 's' : ''}` : 'Right at 75% — do not miss next';
    } else {
      const need = Math.ceil((minFrac * total - attended) / (1 - minFrac));
      status = 'danger';
      advice = `Attend next ${need} lec${need > 1 ? 's' : ''} to hit 75%`;
    }
    return { pct, status, advice };
  }

  function todayKey() {
    const d = new Date();
    return d.toISOString().slice(0, 10);
  }

  function todayDayCode() {
    const idx = new Date().getDay(); // 0=Sun..6=Sat
    return ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'][idx];
  }

  function daysUntil(dateStr) {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const target = new Date(dateStr + 'T00:00:00');
    return Math.round((target - now) / 86400000);
  }

  function esc(s) {
    const d = document.createElement('div');
    d.textContent = s == null ? '' : String(s);
    return d.innerHTML;
  }

  function init() {
    if (!state) {
      state = loadLocal() || getDefaultState();
    }
    render();
    pullCloud();
  }

  function setSem(n) {
    state.activeSem = n;
    pushCloud();
    render();
  }

  function markLecture(subjectId, present, slotKey) {
    const sem = getActiveSem();
    const subj = sem.subjects.find(s => s.id === subjectId);
    if (!subj) return;
    if (slotKey) {
      if (!state.dailyLogs) state.dailyLogs = {};
      const dk = `${todayKey()}_${state.activeSem}_${slotKey}`;
      if (state.dailyLogs[dk]) return; // already logged for this slot today
      state.dailyLogs[dk] = present ? 'P' : 'A';
    }
    subj.total = (subj.total || 0) + 1;
    if (present) subj.attended = (subj.attended || 0) + 1;
    pushCloud();
    render();
  }

  function editSubjectCounts(subjectId) {
    const sem = getActiveSem();
    const subj = sem.subjects.find(s => s.id === subjectId);
    if (!subj) return;
    const att = prompt(`Attended lectures for ${subj.id}:`, subj.attended || 0);
    if (att === null) return;
    const tot = prompt(`Total conducted lectures for ${subj.id}:`, subj.total || 0);
    if (tot === null) return;
    const a = Math.max(0, parseInt(att, 10) || 0);
    const t = Math.max(a, parseInt(tot, 10) || 0);
    subj.attended = a;
    subj.total = t;
    pushCloud();
    render();
  }

  function addSubject() {
    const idEl = document.getElementById('newSubjId');
    const nameEl = document.getElementById('newSubjName');
    const codeEl = document.getElementById('newSubjCode');
    const id = (idEl.value || '').trim().toUpperCase();
    const name = (nameEl.value || '').trim();
    const code = (codeEl.value || '').trim().toUpperCase();
    if (!id || !name) return;
    const sem = getActiveSem();
    if (!sem.subjects.some(s => s.id === id)) {
      sem.subjects.push({ id, code: code || id, name, attended: 0, total: 0 });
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
    if (ex) {
      ex.done = !ex.done;
      pushCloud();
      render();
    }
  }

  function removeExam(id) {
    const sem = getActiveSem();
    sem.exams = sem.exams.filter(e => e.id !== id);
    pushCloud();
    render();
  }

  function render() {
    const root = document.getElementById('attendanceView');
    if (!root || !state) return;

    const semNum = state.activeSem || 1;
    const sem = getActiveSem();
    const subjects = sem.subjects || [];

    let totalAtt = 0, totalCon = 0;
    subjects.forEach(s => { totalAtt += (s.attended || 0); totalCon += (s.total || 0); });
    const overall = calcStats(totalAtt, totalCon);

    // Next upcoming exam
    const upcomingExams = (sem.exams || []).filter(e => !e.done && daysUntil(e.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
    const nextExam = upcomingExams[0] || null;
    const nextDays = nextExam ? daysUntil(nextExam.date) : null;

    // Today's classes
    const dayCode = todayDayCode();
    const todaySlots = (sem.timetable && sem.timetable[dayCode]) ? sem.timetable[dayCode] : [];

    root.innerHTML = `
      <div class="attend-shell">
        <!-- SEMESTER SWITCHER & 75% OVERVIEW -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">3-Year BBA Academic OS</span>
              <span class="attend-sub">${esc(sem.label)} · Min Requirement: ${MIN_PCT}% Attendance</span>
            </div>
            <div class="sem-pills">
              ${[1, 2, 3, 4, 5, 6].map(n => `
                <button type="button" class="sem-pill ${n === semNum ? 'active' : ''}" onclick="AcademicOS.setSem(${n})">Sem ${n}</button>
              `).join('')}
            </div>
          </div>

          <div class="attend-hero-grid">
            <div class="attend-kpi">
              <span class="attend-kpi-label">Overall Attendance</span>
              <span class="attend-kpi-val status-${overall.status}">${totalCon > 0 ? overall.pct.toFixed(1) + '%' : '—'}</span>
              <span class="attend-kpi-hint">${totalAtt} / ${totalCon} lectures · ${esc(overall.advice)}</span>
            </div>
            <div class="attend-kpi">
              <span class="attend-kpi-label">Next Exam</span>
              <span class="attend-kpi-val">${nextExam ? (nextDays === 0 ? 'TODAY' : nextDays + 'd') : 'None'}</span>
              <span class="attend-kpi-hint">${nextExam ? esc(nextExam.title) : 'Add exams below'}</span>
            </div>
            <div class="attend-kpi">
              <span class="attend-kpi-label">Remaining Exams</span>
              <span class="attend-kpi-val">${upcomingExams.length}</span>
              <span class="attend-kpi-hint">Active in Sem ${semNum}</span>
            </div>
          </div>
        </section>

        <!-- TODAY'S CLASSES (1-TAP CHECK-IN) -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Today's Classes (${dayCode})</span>
              <span class="attend-sub">1-tap attendance check-in from your Sem ${semNum} timetable</span>
            </div>
          </div>
          <div class="today-list">
            ${todaySlots.length === 0 ? `<div class="attend-sub">No lectures scheduled for ${dayCode}.</div>` : todaySlots.map((slot, idx) => {
              const dk = `${todayKey()}_${semNum}_${dayCode}_${idx}`;
              const logged = state.dailyLogs && state.dailyLogs[dk];
              return `
                <div class="today-row">
                  <div class="today-left">
                    <span class="today-time">${esc(slot.time)} ${slot.note ? '· ' + esc(slot.note) : ''}</span>
                    <span class="today-subj">${esc(slot.subjectId)}</span>
                  </div>
                  <div class="today-actions">
                    ${logged ? `<span class="pill-badge ${logged === 'P' ? 'pill-ok' : 'pill-danger'}">${logged === 'P' ? 'Present ✓' : 'Absent ✗'}</span>` : `
                      <button type="button" class="mini-btn present" onclick="AcademicOS.markLecture('${esc(slot.subjectId)}', true, '${dayCode}_${idx}')">Present</button>
                      <button type="button" class="mini-btn absent" onclick="AcademicOS.markLecture('${esc(slot.subjectId)}', false, '${dayCode}_${idx}')">Absent</button>
                    `}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </section>

        <!-- PER-SUBJECT 75% TRACKER -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Subject Attendance (75% Guardian)</span>
              <span class="attend-sub">Tap +P / +A anytime or Edit totals</span>
            </div>
          </div>
          <div class="subj-attend-grid">
            ${subjects.length === 0 ? `<div class="attend-sub">No subjects added for Sem ${semNum} yet. Add your Sem ${semNum} subjects below.</div>` : subjects.map(s => {
              const st = calcStats(s.attended || 0, s.total || 0);
              const barColor = st.status === 'ok' ? 'var(--color-success)' : st.status === 'warn' ? 'var(--color-warning)' : 'var(--color-danger)';
              const widthPct = Math.min(100, Math.max(0, st.pct));
              return `
                <div class="subj-attend-item">
                  <div class="subj-attend-top">
                    <span class="subj-attend-name">${esc(s.id)} <span class="attend-sub">(${s.attended || 0}/${s.total || 0})</span></span>
                    <span class="pill-badge pill-${st.status}">${s.total > 0 ? st.pct.toFixed(1) + '%' : '100%'}</span>
                  </div>
                  <div class="attend-bar-track">
                    <div class="attend-bar-fill" style="width:${widthPct}%; background:${barColor}"></div>
                    <div class="attend-bar-marker" title="75% Minimum"></div>
                  </div>
                  <div class="subj-attend-foot">
                    <span>${esc(st.advice)}</span>
                    <div class="subj-attend-btns">
                      <button type="button" class="mini-btn present" onclick="AcademicOS.markLecture('${esc(s.id)}', true)">+P</button>
                      <button type="button" class="mini-btn absent" onclick="AcademicOS.markLecture('${esc(s.id)}', false)">+A</button>
                      <button type="button" class="mini-btn" onclick="AcademicOS.editSubjectCounts('${esc(s.id)}')">Edit</button>
                    </div>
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

        <!-- EXAM SCHEDULE & COUNTDOWN -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Exams & Deadlines (Sem ${semNum})</span>
              <span class="attend-sub">Track remaining exams and countdowns</span>
            </div>
          </div>
          <div class="exam-list">
            ${(sem.exams || []).length === 0 ? `<div class="attend-sub">No exams added for Sem ${semNum} yet.</div>` : sem.exams.map(ex => {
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
            <input id="newExamTime" class="inline-input" placeholder="Time (e.g. 10:30 AM)" style="width:140px" />
            <button type="button" class="mini-btn" onclick="AcademicOS.addExam()">+ Add Exam</button>
          </div>
        </section>

        <!-- WEEKLY TIMETABLE (EDITABLE FOR ALL 6 SEMESTERS) -->
        <section class="attend-card">
          <div class="attend-head-row">
            <div class="attend-title-group">
              <span class="attend-title">Weekly Timetable (Sem ${semNum})</span>
              <span class="attend-sub">Update slots anytime when you enter Sem 2–6</span>
            </div>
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
            <select id="ttDaySelect" class="inline-input">
              ${DAYS.map(d => `<option value="${d}">${d}</option>`).join('')}
            </select>
            <select id="ttSubjSelect" class="inline-input">
              ${subjects.map(s => `<option value="${esc(s.id)}">${esc(s.id)}</option>`).join('')}
            </select>
            <input id="ttTimeInput" class="inline-input" placeholder="07:00–08:00" style="width:120px" />
            <input id="ttNoteInput" class="inline-input" placeholder="Faculty/Room" style="width:110px" />
            <button type="button" class="mini-btn" onclick="AcademicOS.addTimetableSlot()">+ Add Slot</button>
          </div>` : ''}
        </section>
      </div>
    `;
  }

  return {
    init, render, setSem, markLecture, editSubjectCounts,
    addSubject, addTimetableSlot, removeTimetableSlot,
    addExam, toggleExam, removeExam
  };
})();
window.AcademicOS = AcademicOS;
