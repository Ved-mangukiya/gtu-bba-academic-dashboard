// ============================================================
//  GTU BBA Academic Dashboard — Universal GTU SPI & CGPA Calculator
//  Dedicated peer calculator suite: Sem 1 Quick Calc · Universal Custom Calc · CGPA Planner
//  Isolated in-memory execution · Zero interference with personal saved tracker data
// ============================================================

const GtuCalculator = (() => {

  // GTU Official 10-Point Grade Matrix
  const GTU_SCALE = [
    { grade: 'AA', gp: 10, minPct: 85, maxPct: 100, text: 'Outstanding' },
    { grade: 'AB', gp: 9, minPct: 75, maxPct: 84.99, text: 'Excellent' },
    { grade: 'BB', gp: 8, minPct: 65, maxPct: 74.99, text: 'Very Good' },
    { grade: 'BC', gp: 7, minPct: 55, maxPct: 64.99, text: 'Good' },
    { grade: 'CC', gp: 6, minPct: 45, maxPct: 54.99, text: 'Fair / Average' },
    { grade: 'CD', gp: 5, minPct: 40, maxPct: 44.99, text: 'Pass' },
    { grade: 'DD', gp: 4, minPct: 35, maxPct: 39.99, text: 'Minimum Pass' },
    { grade: 'FF', gp: 0, minPct: 0, maxPct: 34.99, text: 'Fail / Remedial' }
  ];

  // Active sub-mode in calculator tab
  let activeCalcMode = 'sem1'; // 'sem1' | 'custom' | 'cgpa'

  // ─────────────────────────────────────────────────────────────
  // 1. STATE FOR MODE 1: GTU BBA SEMESTER 1 QUICK CALCULATOR
  // ─────────────────────────────────────────────────────────────
  const SEM1_SUBJECT_TEMPLATES = [
    { id: 'ppm', code: 'S1-PPM', name: 'Principles & Practices of Management', credits: 4, maxEse: 70, maxInt: 30, maxPrac: 50, maxTotal: 150 },
    { id: 'fa',  code: 'S1-FA',  name: 'Financial Accounting', credits: 4, maxEse: 70, maxInt: 30, maxPrac: 50, maxTotal: 150 },
    { id: 'bsl', code: 'S1-BSL', name: 'Business Statistics and Logic', credits: 4, maxEse: 70, maxInt: 30, maxPrac: 50, maxTotal: 150 },
    { id: 'eng', code: 'S1-ENG', name: 'General Communicative English', credits: 4, maxEse: 70, maxInt: 30, maxPrac: 50, maxTotal: 150 },
    { id: 'iks', code: 'S1-IKS', name: 'Indian Knowledge Systems', credits: 2, maxEse: 50, maxInt: 30, maxPrac: 20, maxTotal: 100 },
    { id: 'esg', code: 'S1-ESG', name: 'Fundamentals of ESG for Sustainability', credits: 2, maxEse: 50, maxInt: 30, maxPrac: 20, maxTotal: 100 }
  ];

  let sem1Inputs = {};
  let _undoSnapshot = null;
  let _undoTimer = null;

  function initSem1Inputs() {
    sem1Inputs = {};
    SEM1_SUBJECT_TEMPLATES.forEach(s => {
      sem1Inputs[s.id] = {
        examRaw: null,   // 0 - 40 College Internal Exam
        practical: null, // 0 - 50 or 0 - 20
        ese: null        // 0 - 70 or 0 - 50
      };
    });
  }

  function syncFromMarks(silent = false) {
    try {
      const appData = window.App && typeof window.App.getData === 'function' ? window.App.getData() : null;
      const subs = (appData && Array.isArray(appData.subjects)) ? appData.subjects : [];
      let syncedCount = 0;
      SEM1_SUBJECT_TEMPLATES.forEach(tmpl => {
        const match = subs.find(s => (s.code || '').toUpperCase() === tmpl.code);
        if (match && match.marks) {
          const m = match.marks;
          let rawExam = (typeof m.internalMidRaw === 'number' && !isNaN(m.internalMidRaw)) ? m.internalMidRaw : null;
          if (rawExam === null && typeof m.internalMid === 'number' && !isNaN(m.internalMid)) {
            rawExam = Math.round((m.internalMid / 0.75) * 10) / 10;
          } else if (rawExam === null && typeof m.internalLumpsum === 'number' && !isNaN(m.internalLumpsum)) {
            rawExam = Math.round((m.internalLumpsum / 0.75) * 10) / 10;
          }
          const practical = (typeof m.practical === 'number' && !isNaN(m.practical)) ? m.practical : null;
          const ese = (typeof m.ese === 'number' && !isNaN(m.ese)) ? m.ese : null;
          sem1Inputs[tmpl.id] = { examRaw: rawExam, practical, ese };
          if (rawExam !== null || practical !== null || ese !== null) syncedCount++;
        }
      });
      if (!silent) {
        renderCalculatorView();
        App.toast(syncedCount ? `Synced ${syncedCount} subject(s) from Marks` : 'No declared marks to sync yet');
      }
    } catch (_) {}
  }

  function init() {
    if (Object.keys(sem1Inputs).length === 0) {
      initSem1Inputs();
      syncFromMarks(true);
    }
    renderCalculatorView();
  }

  // ─────────────────────────────────────────────────────────────
  // 2. STATE FOR MODE 2: UNIVERSAL CUSTOM SPI / SGPA CALCULATOR
  // ─────────────────────────────────────────────────────────────
  let customSubjects = [
    { id: 'csub_1', name: 'Subject 1', credits: 4, grade: 'AA' },
    { id: 'csub_2', name: 'Subject 2', credits: 4, grade: 'AB' },
    { id: 'csub_3', name: 'Subject 3', credits: 4, grade: 'AB' },
    { id: 'csub_4', name: 'Subject 4', credits: 4, grade: 'BB' },
    { id: 'csub_5', name: 'Subject 5', credits: 2, grade: 'AA' },
    { id: 'csub_6', name: 'Subject 6', credits: 2, grade: 'AB' }
  ];

  // ─────────────────────────────────────────────────────────────
  // 3. STATE FOR MODE 3: MULTI-SEMESTER CGPA & TARGET PLANNER
  // ─────────────────────────────────────────────────────────────
  let cgpaSemesters = [
    { sem: 1, name: 'Semester 1', credits: 20, spi: null, completed: false },
    { sem: 2, name: 'Semester 2', credits: 20, spi: null, completed: false },
    { sem: 3, name: 'Semester 3', credits: 20, spi: null, completed: false },
    { sem: 4, name: 'Semester 4', credits: 20, spi: null, completed: false },
    { sem: 5, name: 'Semester 5', credits: 20, spi: null, completed: false },
    { sem: 6, name: 'Semester 6', credits: 20, spi: null, completed: false }
  ];
  let targetCgpaGoal = 8.5;

  // Grade helper
  function getGradeInfo(pct, hasComponentFailed = false) {
    if (hasComponentFailed || pct < 35) return { grade: 'FF', gp: 0, text: 'Fail / Remedial', pass: false };
    if (pct >= 85) return { grade: 'AA', gp: 10, text: 'Outstanding', pass: true };
    if (pct >= 75) return { grade: 'AB', gp: 9, text: 'Excellent', pass: true };
    if (pct >= 65) return { grade: 'BB', gp: 8, text: 'Very Good', pass: true };
    if (pct >= 55) return { grade: 'BC', gp: 7, text: 'Good', pass: true };
    if (pct >= 45) return { grade: 'CC', gp: 6, text: 'Fair / Average', pass: true };
    if (pct >= 40) return { grade: 'CD', gp: 5, text: 'Pass / Below Avg', pass: true };
    if (pct >= 35) return { grade: 'DD', gp: 4, text: 'Minimum Pass', pass: true };
    return { grade: 'FF', gp: 0, text: 'Fail / Remedial', pass: false };
  }

  function getGpForGrade(grade) {
    const item = GTU_SCALE.find(g => g.grade === grade);
    return item ? item.gp : 0;
  }

  // ─────────────────────────────────────────────────────────────
  // CONTROLLER INITIALIZATION & TAB SWITCHING
  // ─────────────────────────────────────────────────────────────
  function setCalcMode(mode) {
    activeCalcMode = mode;
    renderCalculatorView();
  }

  function renderCalculatorView() {
    const container = document.getElementById('calculatorContent');
    if (!container) return;

    // Update nav pill buttons
    const pillSem1 = document.getElementById('calcPillSem1');
    const pillCustom = document.getElementById('calcPillCustom');
    const pillCgpa = document.getElementById('calcPillCgpa');
    if (pillSem1) pillSem1.classList.toggle('active', activeCalcMode === 'sem1');
    if (pillCustom) pillCustom.classList.toggle('active', activeCalcMode === 'custom');
    if (pillCgpa) pillCgpa.classList.toggle('active', activeCalcMode === 'cgpa');

    if (activeCalcMode === 'sem1') {
      renderSem1Mode(container);
    } else if (activeCalcMode === 'custom') {
      renderCustomMode(container);
    } else {
      renderCgpaMode(container);
    }
  }

  // ─────────────────────────────────────────────────────────────
  // RENDER MODE 1: GTU BBA SEMESTER 1 QUICK CALCULATOR
  // ─────────────────────────────────────────────────────────────
  function calculateSem1Row(tmpl, rowData) {
    const minInternal = 11; // 35% of 30
    const minPractical = Math.ceil(tmpl.maxPrac * 0.35); // 18 for 4c, 7 for 2c
    const minEse = Math.ceil(tmpl.maxEse * 0.35);         // 25 for 4c, 18 for 2c
    const minTotal = Math.ceil(tmpl.maxTotal * 0.35);     // 53 for 4c, 35 for 2c

    const hasExam = typeof rowData.examRaw === 'number' && !isNaN(rowData.examRaw);
    const hasPractical = typeof rowData.practical === 'number' && !isNaN(rowData.practical);
    const hasEse = typeof rowData.ese === 'number' && !isNaN(rowData.ese);

    // Scaling: 40 marks exam converts directly to 30 marks GTU internal score (raw * 0.75)
    const scaledInt = hasExam ? Math.min(30, Math.round((rowData.examRaw * 0.75) * 10) / 10) : 0;
    const practical = hasPractical ? Math.min(tmpl.maxPrac, rowData.practical) : 0;
    const ese = hasEse ? Math.min(tmpl.maxEse, rowData.ese) : 0;

    const totalScore = Math.round((scaledInt + practical + ese) * 10) / 10;
    const pct = Math.round((totalScore / tmpl.maxTotal) * 1000) / 10;

    const isIntFailed = hasExam && (scaledInt < minInternal);
    const isPracFailed = hasPractical && (practical < minPractical);
    const isEseFailed = hasEse && (ese < minEse);
    const hasAnyFailed = isIntFailed || isPracFailed || isEseFailed;

    const hasAnyDeclared = hasExam || hasPractical || hasEse;
    const hasAllDeclared = hasExam && hasPractical && hasEse;

    let gradeInfo = { grade: '--', gp: 0, text: 'Pending', pass: false };
    if (hasAnyFailed) {
      gradeInfo = { grade: 'FF', gp: 0, text: 'Backlog / Component Fail', pass: false };
    } else if (hasAllDeclared) {
      gradeInfo = getGradeInfo(pct, totalScore < minTotal);
    } else if (hasAnyDeclared) {
      // Pacing grade based on declared components
      const declaredMax = (hasExam ? tmpl.maxInt : 0) + (hasPractical ? tmpl.maxPrac : 0) + (hasEse ? tmpl.maxEse : 0);
      const declaredPct = declaredMax > 0 ? (totalScore / declaredMax) * 100 : 0;
      gradeInfo = getGradeInfo(declaredPct, false);
    }

    return {
      hasExam, hasPractical, hasEse, hasAnyDeclared, hasAllDeclared,
      scaledInt, practical, ese, totalScore, pct,
      isIntFailed, isPracFailed, isEseFailed, hasAnyFailed,
      grade: gradeInfo.grade, gp: gradeInfo.gp, gradeText: gradeInfo.text,
      creditPoints: tmpl.credits * gradeInfo.gp,
      minInternal, minPractical, minEse, minTotal
    };
  }

  function getSem1OverallStats() {
    let totalScore = 0;
    let totalMax = 0;
    let weightedGp = 0;
    let totalCredits = 20;
    let declaredCredits = 0;
    let failCount = 0;
    let declaredSubs = 0;
    let allDeclaredCount = 0;

    const gradeCounts = {};

    SEM1_SUBJECT_TEMPLATES.forEach(tmpl => {
      const row = sem1Inputs[tmpl.id] || {};
      const res = calculateSem1Row(tmpl, row);
      totalScore += res.totalScore;
      totalMax += tmpl.maxTotal;

      if (res.hasAnyDeclared) {
        declaredSubs++;
        declaredCredits += tmpl.credits;
        weightedGp += res.creditPoints;
      }
      if (res.hasAllDeclared) allDeclaredCount++;
      if (res.hasAnyFailed) failCount++;

      if (res.grade !== '--') {
        gradeCounts[res.grade] = (gradeCounts[res.grade] || 0) + 1;
      }
    });

    const spi = totalCredits ? Math.round((weightedGp / totalCredits) * 100) / 100 : 0;
    const pacingSpi = declaredCredits ? Math.round((weightedGp / declaredCredits) * 100) / 100 : 0;
    const overallPct = totalMax ? Math.round((totalScore / totalMax) * 1000) / 10 : 0;
    const gtuEquivPct = spi >= 5.0 ? Math.round((spi - 0.5) * 10 * 100) / 100 : Math.round(overallPct * 10) / 10;

    const displaySpi = (allDeclaredCount < SEM1_SUBJECT_TEMPLATES.length && declaredSubs > 0) ? pacingSpi : spi;
    const displayGtuPct = displaySpi >= 5.0 ? Math.round((displaySpi - 0.5) * 10 * 100) / 100 : Math.round(overallPct * 10) / 10;

    let resultClass = 'Pending Evaluation';
    if (failCount > 0) {
      resultClass = 'Remedial / Backlog';
    } else if (displaySpi >= 8.5) {
      resultClass = 'Outstanding (Distinction)';
    } else if (displaySpi >= 7.5) {
      resultClass = 'First Class with Distinction';
    } else if (displaySpi >= 6.5) {
      resultClass = 'First Class';
    } else if (displaySpi >= 5.5) {
      resultClass = 'Higher Second Class';
    } else if (displaySpi >= 4.0) {
      resultClass = 'Pass Class';
    }

    return {
      totalScore, totalMax, overallPct, spi, pacingSpi, displaySpi, displayGtuPct, gtuEquivPct, resultClass,
      failCount, declaredSubs, allDeclaredCount, totalSubs: SEM1_SUBJECT_TEMPLATES.length,
      gradeCounts
    };
  }

  function getStickyBarText(stats) {
    return {
      spiText: stats.displaySpi.toFixed(2),
      gtuText: `${stats.displayGtuPct.toFixed(1)}% GTU`,
      marksText: `${stats.totalScore} / ${stats.totalMax}`,
      label: stats.allDeclaredCount < stats.totalSubs && stats.declaredSubs > 0 ? 'Pacing SPI' : 'Sem 1 SPI'
    };
  }

  function renderSem1Mode(container) {
    const stats = getSem1OverallStats();
    const sticky = getStickyBarText(stats);

    let subjectsHtml = '';
    SEM1_SUBJECT_TEMPLATES.forEach(s => {
      const row = sem1Inputs[s.id] || {};
      const res = calculateSem1Row(s, row);

      const rawMidVal = (row.examRaw !== null && row.examRaw !== undefined) ? row.examRaw : '';
      const pracVal = (row.practical !== null && row.practical !== undefined) ? row.practical : '';
      const eseVal = (row.ese !== null && row.ese !== undefined) ? row.ese : '';

      subjectsHtml += `
        <div class="calc-sub-card ${res.hasAnyFailed ? 'calc-card-failed' : ''}" data-calc-sub="${s.id}">
          <div class="calc-sub-head">
            <div class="calc-sub-title-wrap">
              <span class="calc-sub-code">${s.code}</span>
              <span class="calc-sub-name">${s.name}</span>
              <span class="calc-credit-pill">${s.credits} Cr</span>
            </div>
            <div class="calc-sub-badge-wrap">
              <span class="calc-grade-badge grade-${res.grade === '--' ? 'pending' : res.grade}" data-calc-grade="${s.id}">
                ${res.grade}${res.gp ? ` · ${res.gp}` : ''}
              </span>
            </div>
          </div>

          <div class="calc-inputs-grid">
            <!-- College Exam Input (0-40) -->
            <div class="calc-field-col">
              <label class="calc-field-label">
                <span>Mid /40</span>
              </label>
              <div class="calc-input-wrap">
                <input type="number" inputmode="decimal" class="calc-num-input ${res.isIntFailed ? 'input-error' : ''}"
                       min="0" max="40" step="0.5" placeholder="0–40"
                       data-calc-input="${s.id}:examRaw"
                       value="${rawMidVal}"
                       oninput="GtuCalculator.onSem1Input('${s.id}', 'examRaw', this.value)" />
              </div>
              <div class="calc-sub-hint" data-calc-hint="${s.id}:examRaw">
                ${res.hasExam
                  ? `<span class="calc-conv-tag ${res.isIntFailed ? 'tag-failed' : 'tag-passed'}">-> ${res.scaledInt}/30</span>`
                  : `<span class="calc-conv-tag">-> /30 · Min 15</span>`
                }
              </div>
            </div>

            <!-- College Practical Input -->
            <div class="calc-field-col">
              <label class="calc-field-label">
                <span>Prac /${s.maxPrac}</span>
              </label>
              <div class="calc-input-wrap">
                <input type="number" inputmode="decimal" class="calc-num-input ${res.isPracFailed ? 'input-error' : ''}"
                       min="0" max="${s.maxPrac}" step="0.5" placeholder="0–${s.maxPrac}"
                       data-calc-input="${s.id}:practical"
                       value="${pracVal}"
                       oninput="GtuCalculator.onSem1Input('${s.id}', 'practical', this.value)" />
              </div>
              <div class="calc-sub-hint" data-calc-hint="${s.id}:practical">
                <span class="calc-conv-tag ${res.isPracFailed ? 'tag-failed' : ''}">Min ${res.minPractical}</span>
              </div>
            </div>

            <!-- ESE University Exam Input -->
            <div class="calc-field-col">
              <label class="calc-field-label">
                <span>ESE /${s.maxEse}</span>
              </label>
              <div class="calc-input-wrap">
                <input type="number" inputmode="decimal" class="calc-num-input ${res.isEseFailed ? 'input-error' : ''}"
                       min="0" max="${s.maxEse}" step="0.5" placeholder="0–${s.maxEse}"
                       data-calc-input="${s.id}:ese"
                       value="${eseVal}"
                       oninput="GtuCalculator.onSem1Input('${s.id}', 'ese', this.value)" />
              </div>
              <div class="calc-sub-hint" data-calc-hint="${s.id}:ese">
                <span class="calc-conv-tag ${res.isEseFailed ? 'tag-failed' : ''}">Min ${res.minEse}</span>
              </div>
            </div>
          </div>

          <div class="calc-sub-foot">
            <div class="calc-score-display tabular-nums" data-calc-total="${s.id}">
              Total: <strong>${res.totalScore} / ${s.maxTotal}</strong> (${res.pct.toFixed(1)}%)
            </div>
            <div class="calc-cp-display tabular-nums" data-calc-cp="${s.id}">
              <strong>${res.creditPoints} pts</strong>
            </div>
          </div>
        </div>
      `;
    });

    container.innerHTML = `
      <!-- STICKY LIVE SPI BAR -->
      <div class="calc-sticky-spi" id="calcStickySpi">
        <div class="sticky-spi-left">
          <span class="sticky-spi-lbl" id="stickySpiLabel">${sticky.label}</span>
          <strong class="sticky-spi-val tabular-nums" id="stickySpiVal">${sticky.spiText}</strong>
        </div>
        <div class="sticky-spi-mid tabular-nums" id="stickyGtuPct">${sticky.gtuText}</div>
        <div class="sticky-spi-right tabular-nums" id="stickyMarksVal">${sticky.marksText}</div>
      </div>

      <!-- ACTION ROW & QUICK PRESETS -->
      <section class="calc-hero-summary">
        <div class="calc-hero-top">
          <div class="calc-hero-actions" style="width:100%;display:flex;flex-wrap:wrap;gap:8px;justify-content:space-between;">
            <button type="button" class="btn btn-accent btn-sm" onclick="GtuCalculator.syncFromMarks()">
              Sync from Marks
            </button>
            <div style="display:flex;gap:6px;">
              <button type="button" class="btn btn-ghost btn-sm" onclick="GtuCalculator.copyWhatsAppReport()">
                Share Report
              </button>
              <button type="button" class="btn btn-ghost btn-sm" onclick="GtuCalculator.resetSem1()">
                Clear
              </button>
            </div>
          </div>
        </div>

        <div class="calc-presets-bar">
          <span class="calc-preset-lbl">Presets:</span>
          <button type="button" class="calc-preset-chip" onclick="GtuCalculator.applySem1Preset('aa')">10.0 SPI (AA)</button>
          <button type="button" class="calc-preset-chip" onclick="GtuCalculator.applySem1Preset('ab')">9.0 SPI (AB)</button>
          <button type="button" class="calc-preset-chip" onclick="GtuCalculator.applySem1Preset('bb')">8.0 SPI (BB)</button>
          <button type="button" class="calc-preset-chip" onclick="GtuCalculator.applySem1Preset('min_pass')">4.0 Min Pass</button>
        </div>
      </section>

      <!-- SUBJECT INPUT LIST -->
      <section class="calc-subjects-section">
        <div class="calc-cards-list">
          ${subjectsHtml}
        </div>
      </section>
    `;
  }

  function updateSem1LiveDom(subId) {
    const tmpl = SEM1_SUBJECT_TEMPLATES.find(x => x.id === subId);
    if (tmpl) {
      const row = sem1Inputs[subId] || {};
      const res = calculateSem1Row(tmpl, row);
      const card = document.querySelector(`.calc-sub-card[data-calc-sub="${subId}"]`);
      if (card) card.classList.toggle('calc-card-failed', res.hasAnyFailed);

      const gradeEl = document.querySelector(`[data-calc-grade="${subId}"]`);
      if (gradeEl) {
        gradeEl.className = `calc-grade-badge grade-${res.grade === '--' ? 'pending' : res.grade}`;
        gradeEl.textContent = `${res.grade}${res.gp ? ` · ${res.gp}` : ''}`;
      }
      const hintExam = document.querySelector(`[data-calc-hint="${subId}:examRaw"]`);
      if (hintExam) {
        hintExam.innerHTML = res.hasExam
          ? `<span class="calc-conv-tag ${res.isIntFailed ? 'tag-failed' : 'tag-passed'}">-> ${res.scaledInt}/30</span>`
          : `<span class="calc-conv-tag">-> /30 · Min 15</span>`;
      }
      const inpExam = document.querySelector(`[data-calc-input="${subId}:examRaw"]`);
      if (inpExam) inpExam.classList.toggle('input-error', res.isIntFailed);
      const inpPrac = document.querySelector(`[data-calc-input="${subId}:practical"]`);
      if (inpPrac) inpPrac.classList.toggle('input-error', res.isPracFailed);
      const inpEse = document.querySelector(`[data-calc-input="${subId}:ese"]`);
      if (inpEse) inpEse.classList.toggle('input-error', res.isEseFailed);

      const totalEl = document.querySelector(`[data-calc-total="${subId}"]`);
      if (totalEl) totalEl.innerHTML = `Total: <strong>${res.totalScore} / ${tmpl.maxTotal}</strong> (${res.pct.toFixed(1)}%)`;
      const cpEl = document.querySelector(`[data-calc-cp="${subId}"]`);
      if (cpEl) cpEl.innerHTML = `<strong>${res.creditPoints} pts</strong>`;
    }

    const stats = getSem1OverallStats();
    const sticky = getStickyBarText(stats);
    const lblEl = document.getElementById('stickySpiLabel');
    const valEl = document.getElementById('stickySpiVal');
    const gtuEl = document.getElementById('stickyGtuPct');
    const mrkEl = document.getElementById('stickyMarksVal');
    if (lblEl) lblEl.textContent = sticky.label;
    if (valEl) valEl.textContent = sticky.spiText;
    if (gtuEl) gtuEl.textContent = sticky.gtuText;
    if (mrkEl) mrkEl.textContent = sticky.marksText;
  }

  function onSem1Input(subId, field, val) {
    if (!sem1Inputs[subId]) sem1Inputs[subId] = {};
    const tmpl = SEM1_SUBJECT_TEMPLATES.find(x => x.id === subId);
    const maxMap = { examRaw: 40, practical: tmpl ? tmpl.maxPrac : 50, ese: tmpl ? tmpl.maxEse : 70 };
    const maxLimit = maxMap[field] || 100;

    if (val === '' || val === null || val === undefined) {
      sem1Inputs[subId][field] = null;
    } else {
      let num = parseFloat(val);
      if (isNaN(num)) {
        sem1Inputs[subId][field] = null;
      } else {
        num = Math.max(0, Math.min(maxLimit, num));
        sem1Inputs[subId][field] = num;
        const inp = document.querySelector(`[data-calc-input="${subId}:${field}"]`);
        if (inp && parseFloat(inp.value) > maxLimit) inp.value = num;
      }
    }
    updateSem1LiveDom(subId);
  }

  function showUndoSnackbar() {
    const prev = document.getElementById('calcUndoSnackbar');
    if (prev) prev.remove();
    const bar = document.createElement('div');
    bar.id = 'calcUndoSnackbar';
    bar.className = 'undo-snackbar';
    bar.innerHTML = `<span>Calculator marks cleared</span><button type="button" id="calcUndoBtn">UNDO</button>`;
    document.body.appendChild(bar);
    const btn = document.getElementById('calcUndoBtn');
    if (btn) {
      btn.onclick = () => {
        if (_undoSnapshot) {
          sem1Inputs = JSON.parse(JSON.stringify(_undoSnapshot));
          _undoSnapshot = null;
          renderCalculatorView();
          App.toast('Calculator marks restored');
        }
        bar.remove();
      };
    }
    if (_undoTimer) clearTimeout(_undoTimer);
    _undoTimer = setTimeout(() => { if (bar.parentNode) bar.remove(); }, 5000);
  }

  function resetSem1() {
    _undoSnapshot = JSON.parse(JSON.stringify(sem1Inputs));
    initSem1Inputs();
    renderCalculatorView();
    showUndoSnackbar();
  }

  function applySem1Preset(presetKey) {
    SEM1_SUBJECT_TEMPLATES.forEach(s => {
      const is4c = s.credits === 4;
      if (presetKey === 'aa') {
        // 10.0 SPI: AA Grade (>= 85%)
        sem1Inputs[s.id] = { examRaw: 40, practical: is4c ? 48 : 19, ese: is4c ? 65 : 46 };
      } else if (presetKey === 'ab') {
        // ~8.5 SPI: AB Grade (75-84%)
        sem1Inputs[s.id] = { examRaw: 36, practical: is4c ? 42 : 17, ese: is4c ? 56 : 40 };
      } else if (presetKey === 'bb') {
        // ~7.5 SPI: BB Grade (65-74%)
        sem1Inputs[s.id] = { examRaw: 32, practical: is4c ? 36 : 14, ese: is4c ? 48 : 34 };
      } else if (presetKey === 'min_pass') {
        // ~4.0 SPI: DD Grade (35-39%)
        sem1Inputs[s.id] = { examRaw: 16, practical: is4c ? 18 : 7, ese: is4c ? 26 : 18 };
      }
    });
    renderCalculatorView();
    App.toast(`Applied preset: ${presetKey.toUpperCase()}`);
  }

  function copyWhatsAppReport() {
    const stats = getSem1OverallStats();

    let breakdown = '';
    SEM1_SUBJECT_TEMPLATES.forEach(s => {
      const row = sem1Inputs[s.id] || {};
      const res = calculateSem1Row(s, row);
      const rawExam = row.examRaw !== null ? `${row.examRaw}/40` : '--';
      const prac = row.practical !== null ? `${row.practical}/${s.maxPrac}` : '--';
      const ese = row.ese !== null ? `${row.ese}/${s.maxEse}` : '--';

      breakdown += `• ${s.code} (${s.credits}c): ${res.totalScore}/${s.maxTotal} [${res.grade} · ${res.gp} GP]\n  Exam: ${rawExam} (➔ ${res.scaledInt}/30) | Prac: ${prac} | ESE: ${ese}\n`;
    });

    const text = 
`🎓 *GTU BBA SEMESTER 1 RESULT REPORT*
━━━━━━━━━━━━━━━━━━━━━━━━
📊 *Calculated SPI / SGPA:* *${stats.displaySpi.toFixed(2)}*
🎯 *GTU Equivalent %:* *${stats.displayGtuPct.toFixed(1)}%*
📝 *Total Marks:* *${stats.totalScore} / ${stats.totalMax}* (${stats.overallPct.toFixed(1)}%)
🏆 *Result Status:* *${stats.resultClass}*
━━━━━━━━━━━━━━━━━━━━━━━━
📚 *Subject-wise Performance:*
${breakdown}━━━━━━━━━━━━━━━━━━━━━━━━
⚡ *Official College Policy:* 40 Marks Internal Exam converted directly to 30 Marks GTU Internal.
🌐 *Generated via SSASIT GTU BBA Academic Portal*`;

    if (navigator.share) {
      navigator.share({ title: 'GTU BBA Sem 1 Result Report', text }).catch(() => {
        navigator.clipboard?.writeText(text).then(() => App.toast('Report copied to clipboard'));
      });
    } else if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        App.toast('Report copied to clipboard');
      }).catch(() => {
        App.toast('Report ready');
      });
    }
  }

  // ─────────────────────────────────────────────────────────────
  // RENDER MODE 2: UNIVERSAL CUSTOM SPI / SGPA CALCULATOR
  // ─────────────────────────────────────────────────────────────
  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderCustomMode(container) {
    let weightedGp = 0;
    let totalCredits = 0;
    let hasFail = false;

    let rowsHtml = '';
    customSubjects.forEach((sub, idx) => {
      const gp = getGpForGrade(sub.grade);
      const cp = sub.credits * gp;
      weightedGp += cp;
      totalCredits += sub.credits;
      if (sub.grade === 'FF') hasFail = true;

      const gradeOptions = GTU_SCALE.map(g => `
        <option value="${g.grade}" ${sub.grade === g.grade ? 'selected' : ''}>
          ${g.grade} (${g.gp} GP · ${g.text})
        </option>
      `).join('');

      rowsHtml += `
        <tr class="custom-row ${sub.grade === 'FF' ? 'row-fail' : ''}" data-custom-row="${sub.id}">
          <td>
            <input type="text" class="custom-name-input" value="${esc(sub.name)}"
                   oninput="GtuCalculator.onCustomSubChange('${sub.id}', 'name', this.value)" placeholder="Subject Name" />
          </td>
          <td>
            <input type="number" inputmode="decimal" class="custom-cred-input" min="1" max="10" value="${sub.credits}"
                   oninput="GtuCalculator.onCustomSubChange('${sub.id}', 'credits', this.value)" />
          </td>
          <td>
            <select class="custom-grade-select" onchange="GtuCalculator.onCustomSubChange('${sub.id}', 'grade', this.value)">
              ${gradeOptions}
            </select>
          </td>
          <td class="custom-cp-cell" data-custom-cp="${sub.id}">
            <strong>${cp} pts</strong>
            <span class="custom-cp-sub">${sub.credits} × ${gp}</span>
          </td>
          <td class="custom-del-cell">
            <button type="button" class="custom-del-btn" onclick="GtuCalculator.deleteCustomSub('${sub.id}')" title="Delete Subject">✕</button>
          </td>
        </tr>
      `;
    });

    const spi = totalCredits ? Math.round((weightedGp / totalCredits) * 100) / 100 : 0;
    const gtuPctDisplay = spi >= 5.0
      ? `${(Math.round((spi - 0.5) * 10 * 100) / 100).toFixed(1)}%`
      : (spi > 0 ? '< 5.0 (N/A)' : '0.0%');

    let statusText = hasFail ? 'Remedial (FF)' : (spi >= 8.5 ? 'Outstanding' : (spi >= 7.5 ? 'Distinction' : (spi >= 6.5 ? 'First Class' : 'Pass')));

    container.innerHTML = `
      <section class="calc-hero-summary">
        <div class="calc-hero-top">
          <div>
            <span class="calc-hero-badge">Universal GTU Calculator</span>
            <h2 class="calc-hero-h2">Custom SPI / SGPA</h2>
            <p class="calc-hero-sub">Add subjects with custom credits &amp; grades</p>
          </div>
          <div class="calc-hero-actions">
            <button type="button" class="btn btn-accent btn-sm" onclick="GtuCalculator.addCustomSub()">
              + Add Subject
            </button>
          </div>
        </div>

        <div class="calc-stat-cards-grid">
          <div class="calc-stat-card card-hero-spi">
            <span class="calc-stat-lbl">Calculated SPI / SGPA</span>
            <span class="calc-stat-val" id="customSpiVal">${spi.toFixed(2)}</span>
            <span class="calc-stat-sub" id="customSpiStatus">${statusText}</span>
          </div>

          <div class="calc-stat-card card-hero-gtu">
            <span class="calc-stat-lbl">GTU Equivalent %</span>
            <span class="calc-stat-val" id="customGtuPct">${gtuPctDisplay}</span>
            <span class="calc-stat-sub">(SPI - 0.5) × 10</span>
          </div>

          <div class="calc-stat-card card-hero-marks">
            <span class="calc-stat-lbl">Total Credits</span>
            <span class="calc-stat-val" id="customTotalCreds">${totalCredits}</span>
            <span class="calc-stat-sub" id="customTotalPts">Sum of Credit Points: ${weightedGp}</span>
          </div>
        </div>
      </section>

      <section class="calc-custom-table-wrap">
        <table class="calc-table">
          <thead>
            <tr>
              <th>Subject Name</th>
              <th style="width: 100px;">Credits</th>
              <th style="width: 180px;">Letter Grade</th>
              <th style="width: 140px;">Credit Points</th>
              <th style="width: 60px;">Action</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </section>
    `;
  }

  function addCustomSub() {
    const nextNum = customSubjects.length + 1;
    customSubjects.push({
      id: 'csub_' + Date.now(),
      name: `Subject ${nextNum}`,
      credits: 4,
      grade: 'AB'
    });
    renderCalculatorView();
  }

  function deleteCustomSub(id) {
    if (customSubjects.length <= 1) {
      App.toast('Keep at least 1 subject');
      return;
    }
    customSubjects = customSubjects.filter(x => x.id !== id);
    renderCalculatorView();
  }

  function updateCustomLiveDom() {
    let weightedGp = 0, totalCredits = 0, hasFail = false;
    customSubjects.forEach(sub => {
      const gp = getGpForGrade(sub.grade);
      const cp = sub.credits * gp;
      weightedGp += cp;
      totalCredits += sub.credits;
      if (sub.grade === 'FF') hasFail = true;
      const rowEl = document.querySelector(`[data-custom-row="${sub.id}"]`);
      if (rowEl) rowEl.classList.toggle('row-fail', sub.grade === 'FF');
      const cpEl = document.querySelector(`[data-custom-cp="${sub.id}"]`);
      if (cpEl) cpEl.innerHTML = `<strong>${cp} pts</strong><span class="custom-cp-sub">${sub.credits} × ${gp}</span>`;
    });
    const spi = totalCredits ? Math.round((weightedGp / totalCredits) * 100) / 100 : 0;
    const gtuPctDisplay = spi >= 5.0
      ? `${(Math.round((spi - 0.5) * 10 * 100) / 100).toFixed(1)}%`
      : (spi > 0 ? '< 5.0 (N/A)' : '0.0%');
    const statusText = hasFail ? 'Remedial (FF)' : (spi >= 8.5 ? 'Outstanding' : (spi >= 7.5 ? 'Distinction' : (spi >= 6.5 ? 'First Class' : 'Pass')));
    const elSpi = document.getElementById('customSpiVal');
    const elSt = document.getElementById('customSpiStatus');
    const elPct = document.getElementById('customGtuPct');
    const elCred = document.getElementById('customTotalCreds');
    const elPts = document.getElementById('customTotalPts');
    if (elSpi) elSpi.textContent = spi.toFixed(2);
    if (elSt) elSt.textContent = statusText;
    if (elPct) elPct.textContent = gtuPctDisplay;
    if (elCred) elCred.textContent = String(totalCredits);
    if (elPts) elPts.textContent = `Sum of Credit Points: ${weightedGp}`;
  }

  function onCustomSubChange(id, field, val) {
    const sub = customSubjects.find(x => x.id === id);
    if (!sub) return;
    if (field === 'credits') {
      const num = parseInt(val, 10);
      sub.credits = isNaN(num) ? 1 : Math.max(1, Math.min(10, num));
    } else if (field === 'grade') {
      sub.grade = val;
    } else {
      sub.name = val;
    }
    updateCustomLiveDom();
  }

  // ─────────────────────────────────────────────────────────────
  // RENDER MODE 3: MULTI-SEMESTER CGPA / CPI & TARGET PLANNER
  // ─────────────────────────────────────────────────────────────
  function renderCgpaMode(container) {
    let completedPoints = 0;
    let completedCredits = 0;
    let totalPlannedCredits = 0;

    let rowsHtml = '';
    cgpaSemesters.forEach(s => {
      totalPlannedCredits += s.credits;
      const hasSpi = typeof s.spi === 'number' && !isNaN(s.spi) && s.spi > 0;
      const cp = hasSpi ? Math.round(s.credits * s.spi * 100) / 100 : 0;
      if (hasSpi) {
        completedPoints += cp;
        completedCredits += s.credits;
      }

      rowsHtml += `
        <tr>
          <td><strong>${s.name}</strong></td>
          <td>
            <input type="number" inputmode="decimal" class="cgpa-cred-input" min="1" max="30" value="${s.credits}"
                   oninput="GtuCalculator.onCgpaChange(${s.sem}, 'credits', this.value)" />
          </td>
          <td>
            <input type="number" inputmode="decimal" class="cgpa-spi-input" min="0" max="10" step="0.01" placeholder="e.g. 8.50"
                   value="${hasSpi ? s.spi : ''}"
                   oninput="GtuCalculator.onCgpaChange(${s.sem}, 'spi', this.value)" />
          </td>
          <td data-cgpa-cp="${s.sem}">
            <strong>${hasSpi ? cp.toFixed(2) : '--'} pts</strong>
          </td>
        </tr>
      `;
    });

    const cgpa = completedCredits ? Math.round((completedPoints / completedCredits) * 100) / 100 : 0;
    const gtuPctDisplay = cgpa >= 5.0
      ? `${(Math.round((cgpa - 0.5) * 10 * 100) / 100).toFixed(1)}%`
      : (cgpa > 0 ? '< 5.0 (N/A)' : '0.0%');

    // Target Planner calculation:
    const neededTotalPoints = targetCgpaGoal * totalPlannedCredits;
    const remainingPoints = neededTotalPoints - completedPoints;
    const remainingCredits = totalPlannedCredits - completedCredits;
    const reqFutureSpi = remainingCredits > 0 ? (remainingPoints / remainingCredits) : 0;

    let targetAdviceHtml = '';
    if (remainingCredits <= 0) {
      targetAdviceHtml = `All 6 semesters completed. Final CGPA is <strong>${cgpa.toFixed(2)}</strong>.`;
    } else if (reqFutureSpi > 10.0) {
      targetAdviceHtml = `<strong>High Target:</strong> Even with 10.00 SPI in remaining ${remainingCredits} credits, max CGPA is <strong>${((completedPoints + remainingCredits * 10) / totalPlannedCredits).toFixed(2)}</strong>.`;
    } else if (reqFutureSpi <= 4.0) {
      targetAdviceHtml = `<strong>Comfortable:</strong> Minimum passing SPI (<strong>${Math.max(4.0, reqFutureSpi).toFixed(2)}</strong>) in remaining semesters keeps ${targetCgpaGoal.toFixed(2)} CGPA.`;
    } else {
      targetAdviceHtml = `To hit <strong>${targetCgpaGoal.toFixed(2)} CGPA</strong>, average <strong>${reqFutureSpi.toFixed(2)} SPI</strong> over the remaining ${remainingCredits} credits (${(remainingCredits / 20).toFixed(0)} semesters).`;
    }

    container.innerHTML = `
      <section class="calc-hero-summary">
        <div class="calc-hero-top">
          <div>
            <span class="calc-hero-badge">Multi-Semester Tracker</span>
            <h2 class="calc-hero-h2">CGPA &amp; Target Planner</h2>
            <p class="calc-hero-sub">Track cumulative SPI across Semesters 1–6</p>
          </div>
          <div class="calc-hero-actions">
            <button type="button" class="btn btn-accent btn-sm" onclick="GtuCalculator.syncCgpaFromMarks()">
              Sync from Marks
            </button>
          </div>
        </div>

        <div class="calc-stat-cards-grid">
          <div class="calc-stat-card card-hero-spi">
            <span class="calc-stat-lbl">Cumulative CGPA</span>
            <span class="calc-stat-val" id="cgpaHeroVal">${cgpa.toFixed(2)}</span>
            <span class="calc-stat-sub" id="cgpaHeroSub">${completedCredits} of ${totalPlannedCredits} Credits Evaluated</span>
          </div>

          <div class="calc-stat-card card-hero-gtu">
            <span class="calc-stat-lbl">GTU Equivalent %</span>
            <span class="calc-stat-val" id="cgpaGtuPct">${gtuPctDisplay}</span>
            <span class="calc-stat-sub">(CGPA - 0.5) × 10</span>
          </div>

          <div class="calc-stat-card card-hero-marks">
            <span class="calc-stat-lbl">Total Credit Points</span>
            <span class="calc-stat-val" id="cgpaTotalPts">${completedPoints.toFixed(1)}</span>
            <span class="calc-stat-sub">Earned Points so far</span>
          </div>
        </div>

        <!-- TARGET PLANNER CARD -->
        <div class="cgpa-target-planner-box">
          <div class="target-planner-head">
            <label for="cgpaGoalInput">Target Final CGPA Goal:</label>
            <div class="target-goal-stepper">
              <input type="number" inputmode="decimal" id="cgpaGoalInput" min="5" max="10" step="0.1" value="${targetCgpaGoal.toFixed(1)}"
                     oninput="GtuCalculator.onTargetGoalChange(this.value)" />
              <span>CGPA</span>
            </div>
          </div>
          <div class="target-planner-advice" id="cgpaTargetAdvice">
            ${targetAdviceHtml}
          </div>
        </div>
      </section>

      <section class="calc-custom-table-wrap">
        <table class="calc-table">
          <thead>
            <tr>
              <th>Semester</th>
              <th style="width: 140px;">Credits</th>
              <th style="width: 180px;">SPI Secured</th>
              <th style="width: 140px;">Credit Points</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </section>
    `;
  }

  function updateCgpaLiveDom() {
    let completedPoints = 0, completedCredits = 0, totalPlannedCredits = 0;
    cgpaSemesters.forEach(s => {
      totalPlannedCredits += s.credits;
      const hasSpi = typeof s.spi === 'number' && !isNaN(s.spi) && s.spi > 0;
      const cp = hasSpi ? Math.round(s.credits * s.spi * 100) / 100 : 0;
      if (hasSpi) { completedPoints += cp; completedCredits += s.credits; }
      const cpCell = document.querySelector(`[data-cgpa-cp="${s.sem}"]`);
      if (cpCell) cpCell.innerHTML = `<strong>${hasSpi ? cp.toFixed(2) : '--'} pts</strong>`;
    });
    const cgpa = completedCredits ? Math.round((completedPoints / completedCredits) * 100) / 100 : 0;
    const gtuPctDisplay = cgpa >= 5.0
      ? `${(Math.round((cgpa - 0.5) * 10 * 100) / 100).toFixed(1)}%`
      : (cgpa > 0 ? '< 5.0 (N/A)' : '0.0%');
    const neededTotalPoints = targetCgpaGoal * totalPlannedCredits;
    const remainingPoints = neededTotalPoints - completedPoints;
    const remainingCredits = totalPlannedCredits - completedCredits;
    const reqFutureSpi = remainingCredits > 0 ? (remainingPoints / remainingCredits) : 0;

    let targetAdviceHtml = '';
    if (remainingCredits <= 0) {
      targetAdviceHtml = `All 6 semesters completed. Final CGPA is <strong>${cgpa.toFixed(2)}</strong>.`;
    } else if (reqFutureSpi > 10.0) {
      targetAdviceHtml = `<strong>High Target:</strong> Even with 10.00 SPI in remaining ${remainingCredits} credits, max CGPA is <strong>${((completedPoints + remainingCredits * 10) / totalPlannedCredits).toFixed(2)}</strong>.`;
    } else if (reqFutureSpi <= 4.0) {
      targetAdviceHtml = `<strong>Comfortable:</strong> Minimum passing SPI (<strong>${Math.max(4.0, reqFutureSpi).toFixed(2)}</strong>) in remaining semesters keeps ${targetCgpaGoal.toFixed(2)} CGPA.`;
    } else {
      targetAdviceHtml = `To hit <strong>${targetCgpaGoal.toFixed(2)} CGPA</strong>, average <strong>${reqFutureSpi.toFixed(2)} SPI</strong> over the remaining ${remainingCredits} credits (${(remainingCredits / 20).toFixed(0)} semesters).`;
    }

    const elVal = document.getElementById('cgpaHeroVal');
    const elSub = document.getElementById('cgpaHeroSub');
    const elPct = document.getElementById('cgpaGtuPct');
    const elPts = document.getElementById('cgpaTotalPts');
    const elAdv = document.getElementById('cgpaTargetAdvice');
    if (elVal) elVal.textContent = cgpa.toFixed(2);
    if (elSub) elSub.textContent = `${completedCredits} of ${totalPlannedCredits} Credits Evaluated`;
    if (elPct) elPct.textContent = gtuPctDisplay;
    if (elPts) elPts.textContent = completedPoints.toFixed(1);
    if (elAdv) elAdv.innerHTML = targetAdviceHtml;
  }

  function onCgpaChange(semNum, field, val) {
    const s = cgpaSemesters.find(x => x.sem === semNum);
    if (!s) return;
    if (field === 'spi') {
      const num = parseFloat(val);
      s.spi = isNaN(num) ? null : Math.max(0, Math.min(10, num));
    } else if (field === 'credits') {
      const num = parseInt(val, 10);
      s.credits = isNaN(num) ? 20 : Math.max(1, Math.min(35, num));
    }
    updateCgpaLiveDom();
  }

  function onTargetGoalChange(val) {
    const num = parseFloat(val);
    if (!isNaN(num)) {
      targetCgpaGoal = Math.max(4.0, Math.min(10.0, num));
      updateCgpaLiveDom();
    }
  }

  function syncCgpaFromMarks() {
    if (!window.MarksHub || typeof MarksHub.calcCumulativeCgpa !== 'function') {
      if (window.App) App.toast('Marks data unavailable', true);
      return;
    }
    const { semSpiMap } = MarksHub.calcCumulativeCgpa();
    let updated = 0;
    cgpaSemesters.forEach(s => {
      const m = semSpiMap && semSpiMap[s.sem];
      if (m && m.hasData && m.spi > 0) {
        s.spi = Math.round(m.spi * 100) / 100;
        if (m.credits > 0) s.credits = m.credits;
        updated++;
      }
    });
    renderCalculatorView();
    if (window.App) {
      App.toast(updated ? `Synced ${updated} semester(s) from Marks` : 'Enter marks in Marks tab first');
    }
  }

  // Public API
  return {
    init,
    setCalcMode,
    syncFromMarks,
    syncCgpaFromMarks,
    onSem1Input,
    resetSem1,
    applySem1Preset,
    copyWhatsAppReport,
    addCustomSub,
    deleteCustomSub,
    onCustomSubChange,
    onCgpaChange,
    onTargetGoalChange
  };

})();

window.GtuCalculator = GtuCalculator;
