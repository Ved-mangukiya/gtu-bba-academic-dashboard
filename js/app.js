// ============================================================
//  GTU BBA Academic Dashboard — Master Application Facade
//  Coordinates Materials Tracker, Marks Hub, Settings & Cloud Sync
// ============================================================

const App = (() => {

  // ── State ──────────────────────────────────────────────────
  let loaded = loadData();
  let data = (loaded && Array.isArray(loaded.subjects) && loaded.subjects.length) ? loaded : getDefaultData();
  let filter = 'all';
  let search = '';
  let semFilter = 'all';
  let _confirmCallback = null;

  function getData() { return data; }
  function setData(d) { data = d; }

  // ── Helpers ────────────────────────────────────────────────
  function esc(t) {
    return String(t == null ? '' : t)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function find(subId, unitId, partId) {
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return {};
    const u = unitId ? s.units.find(x => x.id === unitId) : null;
    const p = (u && partId) ? u.parts.find(x => x.id === partId) : null;
    return { s, u, p };
  }

  function persist() {
    saveData(data);
    Cloud.save(data);
  }

  function getVisibleSubjects() {
    const curSem = (data.settings && data.settings.currentSem) ? data.settings.currentSem : 1;
    const visibleSems = (data.settings && Array.isArray(data.settings.visibleSems) && data.settings.visibleSems.length)
      ? data.settings.visibleSems
      : [curSem];

    let list = (data.subjects || []).filter(s => {
      if (!s) return false;
      const sSem = s.sem || 1;
      const isSemVisible = visibleSems.includes(sSem);
      const isSemMatch = (semFilter === 'all' || sSem === parseInt(semFilter));
      return isSemVisible && isSemMatch;
    });
    return list;
  }

  // ── Smooth Counter Animation Engine ────────────────────────
  const _statPrev = { total: 0, dl: 0, pr: 0, pending: 0 };

  function animateCount(el, from, to, duration = 300) {
    if (!el) return;
    if (el._rafId) {
      cancelAnimationFrame(el._rafId);
      el._rafId = null;
    }
    const currentVal = parseFloat(String(el.textContent || '').replace(/[^0-9.-]/g, ''));
    const startVal = !isNaN(currentVal) ? currentVal : from;
    if (startVal === to) {
      el.textContent = to;
      return;
    }
    const startTime = performance.now();
    const diff = to - startVal;

    function step(now) {
      const elapsed = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - elapsed, 3);
      el.textContent = Math.round(startVal + diff * eased);
      if (elapsed < 1) {
        el._rafId = requestAnimationFrame(step);
      } else {
        el.textContent = to;
        el._rafId = null;
      }
    }
    el._rafId = requestAnimationFrame(step);
  }

  function updateStats() {
    let total = 0, dl = 0, pr = 0;
    const activeSubjects = getVisibleSubjects();
    activeSubjects.forEach(s => {
      if (s && Array.isArray(s.units)) {
        s.units.forEach(u => {
          if (u && Array.isArray(u.parts)) {
            u.parts.forEach(p => {
              total++;
              if (p.downloaded) dl++;
              if (p.printed) pr++;
            });
          }
        });
      }
    });
    const toPrint = Math.max(0, dl - pr);
    const toDownload = Math.max(0, total - dl);
    const dlPct = total > 0 ? Math.round((dl / total) * 100) : 0;
    const prPct = total > 0 ? Math.round((pr / total) * 100) : 0;

    animateCount(document.getElementById('statTotal'), _statPrev.total, total);
    animateCount(document.getElementById('statDownloaded'), _statPrev.dl, dl);
    animateCount(document.getElementById('statPrinted'), _statPrev.pr, pr);
    _statPrev.total = total; _statPrev.dl = dl; _statPrev.pr = pr;

    const elStatToPrint = document.getElementById('statToPrint');
    if (elStatToPrint) elStatToPrint.textContent = toPrint;

    const elStatToDownload = document.getElementById('statToDownload');
    if (elStatToDownload) elStatToDownload.textContent = toDownload;

    // Update live counts on filter pills
    const elCountAll = document.getElementById('filterCountAll');
    if (elCountAll) elCountAll.textContent = total;

    const elCountToPrint = document.getElementById('filterCountToPrint');
    if (elCountToPrint) elCountToPrint.textContent = toPrint;

    const elCountPrinted = document.getElementById('filterCountPrinted');
    if (elCountPrinted) elCountPrinted.textContent = pr;

    const elCountToDownload = document.getElementById('filterCountToDownload');
    if (elCountToDownload) elCountToDownload.textContent = toDownload;

    // Percentages on Metric Hero Cards
    const elPctDl = document.getElementById('pctDlVal');
    if (elPctDl) elPctDl.textContent = `${dlPct}%`;

    const elPctPr = document.getElementById('pctPrVal');
    if (elPctPr) elPctPr.textContent = `${prPct}%`;

    // Counts Subtitles on Metric Cards
    const elDlSub = document.getElementById('dlCountsSub');
    if (elDlSub) elDlSub.innerHTML = `<strong>${dl}</strong> of ${total} saved`;

    const elPrSub = document.getElementById('prCountsSub');
    if (elPrSub) elPrSub.innerHTML = `<strong>${pr}</strong> of ${total} ready`;

    // Precision Bars and Text
    const fillDl = document.getElementById('progressFill');
    if (fillDl) fillDl.style.width = `${dlPct}%`;

    const fillPr = document.getElementById('progressFillPr');
    if (fillPr) fillPr.style.width = `${prPct}%`;

    const trackDlText = document.getElementById('trackDlText');
    if (trackDlText) trackDlText.innerHTML = `${dl} / ${total} Parts (<span id="trackDlPct">${dlPct}%</span>)`;

    const trackPrText = document.getElementById('trackPrText');
    if (trackPrText) trackPrText.innerHTML = `${pr} / ${total} Parts (<span id="trackPrPct">${prPct}%</span>)`;

    // Zero-State vs Actionable Footnote Metrics
    const zeroHint = document.getElementById('zeroPartsHint');
    const footMetrics = document.getElementById('footnoteMetrics');
    if (zeroHint) zeroHint.style.display = total === 0 ? 'inline-block' : 'none';
    if (footMetrics) footMetrics.style.display = total === 0 ? 'none' : 'inline-flex';

    // Legacy fallback for any other listener
    const ringPct = document.getElementById('progressPct');
    if (ringPct) ringPct.textContent = `${dlPct}%`;
  }

  const chevSvg = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>`;

  const SVG_SUBJECT_ICONS = {
    'S1-PPM': `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="7" width="20" height="14" rx="2" ry="2"></rect><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"></path></svg>`,
    'S1-FA': `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="1" x2="12" y2="23"></line><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"></path></svg>`,
    'S1-BSL': `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg>`,
    'S1-ENG': `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>`,
    'S1-IKS': `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M3 7h18M6 7v14M10 7v14M14 7v14M18 7v14M12 3L2 7h20L12 3z"></path></svg>`,
    'S1-ESG': `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"></path></svg>`
  };

  function getSubjectIcon(code, ci) {
    if (code && SVG_SUBJECT_ICONS[code.toUpperCase()]) {
      return SVG_SUBJECT_ICONS[code.toUpperCase()];
    }
    return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"></path><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"></path></svg>`;
  }

  function renderSemBar() {
    const bar = document.getElementById('semBar');
    if (bar) { bar.innerHTML = ''; bar.style.display = 'none'; }
  }

  function setSemFilter(sem) {
    semFilter = sem === 'all' ? 'all' : parseInt(sem);
    render();
  }

  function getThemePref() {
    if (window.NativeBridge && typeof NativeBridge.getThemePref === 'function') {
      return NativeBridge.getThemePref();
    }
    try { return localStorage.getItem('gtu_theme_pref') || (data.settings && data.settings.theme) || 'system'; } catch (_) { return 'system'; }
  }

  function applyTheme(explicitPref) {
    const pref = explicitPref || getThemePref();
    let resolved = pref;
    if (window.NativeBridge && typeof NativeBridge.syncAndroidSystemBars === 'function') {
      resolved = NativeBridge.syncAndroidSystemBars(pref);
    } else {
      resolved = pref === 'system'
        ? (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')
        : (pref === 'dark' ? 'dark' : 'light');
      document.documentElement.setAttribute('data-theme', resolved);
    }
    const isDark = resolved === 'dark';
    document.body.classList.toggle('dark-mode', isDark);

    const btn = document.getElementById('themeToggleBtn');
    if (btn) {
      btn.innerHTML = isDark
        ? `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"></circle><line x1="12" y1="1" x2="12" y2="3"></line><line x1="12" y1="21" x2="12" y2="23"></line><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line><line x1="1" y1="12" x2="3" y2="12"></line><line x1="21" y1="12" x2="23" y2="12"></line><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line></svg>`
        : `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>`;
    }

    const themeTag = document.getElementById('themeModeTag');
    if (themeTag) themeTag.textContent = pref === 'system' ? `System (${isDark ? 'Dark' : 'Light'})` : (isDark ? 'Dark' : 'Light');
    const modeGroup = document.getElementById('settingThemeModeBtns');
    if (modeGroup) {
      modeGroup.querySelectorAll('[data-theme-pref]').forEach(el => {
        el.classList.toggle('active', el.dataset.themePref === pref);
      });
    }
  }

  function setThemeMode(pref) {
    if (!data.settings) data.settings = {};
    data.settings.theme = pref;
    try { localStorage.setItem('gtu_theme_pref', pref); } catch (_) {}
    applyTheme(pref);
    haptic(10);
    persist();
    toast(pref === 'system' ? 'Theme set to System' : (pref === 'dark' ? 'AMOLED Dark enabled' : 'Light theme enabled'));
  }

  function toggleTheme() {
    const curResolved = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    setThemeMode(curResolved === 'dark' ? 'light' : 'dark');
  }

  function haptic(ms = 12) {
    const enabled = !(data.settings && data.settings.haptics === false);
    if (enabled && navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  function toggleHaptics() {
    if (!data.settings) data.settings = {};
    data.settings.haptics = data.settings.haptics === false ? true : false;
    const badge = document.getElementById('hapticStateBadge');
    if (badge) badge.textContent = data.settings.haptics ? 'On' : 'Off';
    if (data.settings.haptics) haptic(18);
    persist();
    toast(`Haptic feedback ${data.settings.haptics ? 'enabled' : 'disabled'}`);
  }

  // ── Actions ────────────────────────────────────────────────
  function updateSubjectCardMiniProgress(subId) {
    const subCard = document.querySelector(`.subject-card[data-id="${subId}"]`);
    if (!subCard) return;
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    let stotal = 0, sdl = 0, spr = 0;
    if (s.units && Array.isArray(s.units)) {
      s.units.forEach(u => {
        if (u && Array.isArray(u.parts)) {
          u.parts.forEach(p => { stotal++; if (p.downloaded) sdl++; if (p.printed) spr++; });
        }
      });
    }
    const spct = stotal ? Math.round((sdl / stotal) * 100) : 0;
    const sprPct = stotal ? Math.round((spr / stotal) * 100) : 0;
    const miniTrack = subCard.querySelector('.mini-track');
    const miniDl = subCard.querySelector('.mini-bar-dl');
    const miniPr = subCard.querySelector('.mini-bar-pr');
    const miniPct = subCard.querySelector('.mini-pct');
    const miniZero = subCard.querySelector('.mini-zero-pill');

    if (stotal === 0) {
      if (miniTrack) miniTrack.style.display = 'none';
      if (miniPct) miniPct.style.display = 'none';
      if (miniZero) miniZero.style.display = 'inline-flex';
    } else {
      if (miniZero) miniZero.style.display = 'none';
      if (miniTrack) miniTrack.style.display = 'flex';
      if (miniPct) miniPct.style.display = 'inline-block';
      if (miniDl) miniDl.style.width = spct + '%';
      if (miniPr) miniPr.style.width = sprPct + '%';
      if (miniPct) miniPct.textContent = spct + '%';
    }
  }

  function toggleDl(subId, unitId, partId) {
    const { p } = find(subId, unitId, partId);
    if (!p) return;
    p.downloaded = !p.downloaded;
    persist();

    const partCard = document.querySelector(`.part-card[data-part-id="${partId}"]`);
    if (partCard) {
      partCard.classList.toggle('done', p.downloaded);
      const dlBtn = partCard.querySelector('.ck-dl');
      if (dlBtn) {
        dlBtn.classList.toggle('checked', p.downloaded);
        dlBtn.innerHTML = p.downloaded ? `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>` : '';
        dlBtn.title = p.downloaded ? 'Downloaded · Tap to unmark' : 'Mark as Downloaded';
      }
    }
    updateStats();
    updateSubjectCardMiniProgress(subId);
    updateUnitBadgeLive(subId, unitId);
    if (filter !== 'all') renderSubjectList();
  }

  function updateUnitBadgeLive(subId, unitId) {
    const { s, u } = find(subId, unitId);
    if (!u) return;
    const unitCard = document.querySelector(`.unit-card[data-unit-id="${unitId}"]`);
    const badge = unitCard ? unitCard.querySelector('.unit-badge') : null;
    if (!badge) return;
    const parts = Array.isArray(u.parts) ? u.parts : [];
    const total = parts.length;
    const dl = parts.filter(p => p.downloaded).length;
    const isPractical = isPracticalUnit(s, u);
    badge.textContent = isPractical ? (total === 0 ? 'Practical' : `Practical · ${dl}/${total}`) : (total === 0 ? '0 parts' : `${dl}/${total} DL`);
  }

  function togglePr(subId, unitId, partId) {
    const { p } = find(subId, unitId, partId);
    if (!p) return;
    p.printed = !p.printed;
    persist();

    const partCard = document.querySelector(`.part-card[data-part-id="${partId}"]`);
    if (partCard) {
      partCard.classList.toggle('printed', p.printed);
      const prBtn = partCard.querySelector('.ck-pr');
      if (prBtn) {
        prBtn.classList.toggle('checked', p.printed);
        prBtn.title = p.printed ? 'Printed · Tap to unmark' : 'Mark as Printed';
      }
    }
    updateStats();
    updateSubjectCardMiniProgress(subId);
    updateUnitBadgeLive(subId, unitId);
    if (filter !== 'all') renderSubjectList();
  }

  function toggleSubject(subId) {
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    s.expanded = !s.expanded;
    saveData(data);
    const card = document.querySelector(`.subject-card[data-id="${subId}"]`);
    if (card) {
      card.classList.toggle('open', s.expanded);
    } else {
      renderSubjectList();
    }
  }

  function toggleUnit(subId, unitId) {
    const { u } = find(subId, unitId);
    if (!u) return;
    u.expanded = !u.expanded;
    saveData(data);
    const unitCard = document.querySelector(`.unit-card[data-unit-id="${unitId}"]`);
    if (unitCard) {
      unitCard.classList.toggle('open', u.expanded);
    } else {
      renderSubjectList();
    }
  }

  function addPart(subId, unitId) {
    const { s, u } = find(subId, unitId);
    if (!u) return;
    if (!u.parts) u.parts = [];
    const pNum = u.parts.reduce((m, p) => Math.max(m, Number(p.number) || 0), 0) + 1;
    const subCode = (s && s.code) ? s.code : 'SUBJ';
    const uNum = u.number || 1;
    const newPart = {
      id: uid(),
      number: pNum,
      name: `${subCode}-U${uNum}-P${pNum}`,
      downloaded: false,
      printed: false,
      priority: 'none',
      note: '',
      pdfFileName: '',
      pdfDriveUrl: '',
      pdfPageCount: null,
      showPdfMeta: false
    };
    u.parts.push(newPart);
    u.parts.sort((a, b) => (a.number || 0) - (b.number || 0));
    u.expanded = true;
    if (s) s.expanded = true;
    persist();
    render();
    toast(`Added ${newPart.name}`);
  }

  function resetAllPartsToZero() {
    openConfirm(
      'Reset All Units to 0 Parts?',
      'This clears all PDF parts across all subjects so you can rebuild on demand. A recovery snapshot will be saved locally.',
      () => {
        try { localStorage.setItem('gtu_bba_pre_reset_backup', JSON.stringify(data)); } catch (_) {}
        if (Array.isArray(data.subjects)) {
          data.subjects.forEach(s => {
            if (Array.isArray(s.units)) {
              s.units.forEach(u => { u.parts = []; });
            }
          });
        }
        persist();
        render();
        toast('All units reset to 0 parts');
      }
    );
  }

  function stepMarksInput(subId, fieldKey, delta) {
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    if (!s.marks) s.marks = createDefaultMarks();

    const credits = s.credits || 4;
    const maxInternal = s.maxInternal || 30;
    const maxPractical = s.maxPractical || (credits === 2 ? 20 : 50);
    const maxEse = s.maxEse || (credits === 2 ? 50 : 70);

    if (fieldKey === 'internalMid') {
      const current = (typeof s.marks.internalMidRaw === 'number')
        ? s.marks.internalMidRaw
        : ((typeof s.marks.internalMid === 'number') ? Math.round((s.marks.internalMid / 0.75) * 10) / 10 : 0);
      let nextVal = Math.min(Math.max(0, current + delta), 40);
      nextVal = Math.round(nextVal * 10) / 10;
      s.marks.internalMidRaw = nextVal;
      s.marks.internalMid = Math.min(30, Math.round((nextVal * 0.75) * 10) / 10);

      const cardEl = document.querySelector(`.marks-subject-card[data-sub-id="${subId}"]`);
      if (cardEl) {
        const inp = cardEl.querySelector(`input[data-field="internalMid"]`);
        if (inp) inp.value = nextVal;
      }
    } else {
      let maxVal = 100;
      if (fieldKey === 'internalAtt') maxVal = 10;
      else if (fieldKey === 'internalBeh') maxVal = 5;
      else if (fieldKey === 'internalLumpsum') maxVal = maxInternal;
      else if (fieldKey === 'practical') maxVal = maxPractical;
      else if (fieldKey === 'ese') maxVal = maxEse;

      const current = (typeof s.marks[fieldKey] === 'number') ? s.marks[fieldKey] : 0;
      let nextVal = Math.min(Math.max(0, current + delta), maxVal);
      nextVal = Math.round(nextVal * 10) / 10;
      s.marks[fieldKey] = nextVal;

      const cardEl = document.querySelector(`.marks-subject-card[data-sub-id="${subId}"]`);
      if (cardEl) {
        const inp = cardEl.querySelector(`input[data-field="${fieldKey}"]`);
        if (inp) inp.value = nextVal;
      }
    }

    saveData(data);
    Cloud.saveDebounced(data, 1000);
    MarksHub.updateSubjectCardLive(subId);
  }

  function deletePart(subId, unitId, partId) {
    const { s, u, p } = find(subId, unitId, partId);
    if (!u || !p) return;
    if (!data.trash) data.trash = [];
    data.trash.unshift({
      id: 'trash_' + uid(), type: 'part', name: p.name,
      payload: JSON.parse(JSON.stringify(p)),
      meta: { subId, unitId, subName: s ? s.name : '', unitName: u ? u.name : '' },
      deletedAt: Date.now()
    });
    u.parts = u.parts.filter(x => x.id !== partId);
    persist(); render();
    toast('Part moved to Recycle Bin');
  }

  function editPartName(subId, unitId, partId, el) {
    const newName = el.textContent.trim();
    const { p } = find(subId, unitId, partId);
    if (!p) return;
    if (newName && newName !== p.name) { p.name = newName; persist(); }
    else { el.textContent = p.name; }
  }

  function editSubjectName(subId, el) {
    const newName = el.textContent.trim();
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    if (newName && newName !== s.name) { s.name = newName; persist(); }
    else { el.textContent = s.name; }
  }

  function switchTab(tabName) {
    if (!data.settings) data.settings = {};
    data.settings.activeTab = tabName;

    const TAB_TITLES = {
      pdf: 'Materials',
      marks: 'Marks',
      calc: 'Calculator',
      attend: 'Attendance',
      settings: 'Settings'
    };
    const hdrTitle = document.getElementById('headerAppTitle');
    if (hdrTitle) hdrTitle.textContent = TAB_TITLES[tabName] || 'Materials';

    const pdfView = document.getElementById('pdfTrackerView');
    const marksView = document.getElementById('marksHubView');
    const calcView = document.getElementById('calculatorView');
    const attendView = document.getElementById('attendanceView');
    const settingsView = document.getElementById('settingsView');
    const btnPdf = document.getElementById('tabPdfBtn');
    const btnMarks = document.getElementById('tabMarksBtn');
    const btnCalc = document.getElementById('tabCalcBtn');
    const btnAttend = document.getElementById('tabAttendBtn');
    const btnSettings = document.getElementById('tabSettingsBtn');
    const bNavMaterials = document.getElementById('bNavMaterials');
    const bNavMarks = document.getElementById('bNavMarks');
    const bNavCalc = document.getElementById('bNavCalc');
    const bNavAttend = document.getElementById('bNavAttend');
    const bNavSettings = document.getElementById('bNavSettings');

    [btnPdf, btnMarks, btnCalc, btnAttend, btnSettings, bNavMaterials, bNavMarks, bNavCalc, bNavAttend, bNavSettings].forEach(el => {
      if (el) el.classList.remove('active');
    });

    [pdfView, marksView, calcView, attendView, settingsView].forEach(v => {
      if (v) { v.style.display = 'none'; v.classList.remove('active'); }
    });

    if (tabName === 'marks') {
      if (marksView) { marksView.style.display = 'block'; setTimeout(() => marksView.classList.add('active'), 10); }
      if (btnMarks) btnMarks.classList.add('active');
      if (bNavMarks) bNavMarks.classList.add('active');
      MarksHub.renderMarksHub();
    } else if (tabName === 'calc') {
      if (calcView) { calcView.style.display = 'block'; setTimeout(() => calcView.classList.add('active'), 10); }
      if (btnCalc) btnCalc.classList.add('active');
      if (bNavCalc) bNavCalc.classList.add('active');
      if (window.GtuCalculator) GtuCalculator.init();
    } else if (tabName === 'attend') {
      if (attendView) { attendView.style.display = 'block'; setTimeout(() => attendView.classList.add('active'), 10); }
      if (btnAttend) btnAttend.classList.add('active');
      if (bNavAttend) bNavAttend.classList.add('active');
      if (window.AcademicOS) AcademicOS.init();
    } else if (tabName === 'settings') {
      if (settingsView) { settingsView.style.display = 'block'; setTimeout(() => settingsView.classList.add('active'), 10); }
      if (btnSettings) btnSettings.classList.add('active');
      if (bNavSettings) bNavSettings.classList.add('active');
      updateSettingsModalUI();
      renderTrashList();
    } else {
      if (pdfView) { pdfView.style.display = 'block'; setTimeout(() => pdfView.classList.add('active'), 10); }
      if (btnPdf) btnPdf.classList.add('active');
      if (bNavMaterials) bNavMaterials.classList.add('active');
      renderSubjectList();
    }
    try { window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); } catch (_) { window.scrollTo(0, 0); }
  }

  function toggleLumpsumMode(subId) {
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    if (!s.marks) s.marks = createDefaultMarks();
    s.marks.isLumpsum = !s.marks.isLumpsum;
    persist();
    MarksHub.renderMarksHub();
    toast(s.marks.isLumpsum ? 'Switched to Lumpsum internal mode' : 'Switched to Breakdown internal mode');
  }

  function onMarksInput(subId, fieldKey, value) {
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    if (!s.marks) s.marks = createDefaultMarks();
    if (value === '' || value === null || value === undefined) {
      if (fieldKey === 'internalMid') {
        s.marks.internalMid = null;
        s.marks.internalMidRaw = null;
      } else {
        s.marks[fieldKey] = null;
      }
    } else {
      let num = parseFloat(value);
      if (isNaN(num)) {
        if (fieldKey === 'internalMid') {
          s.marks.internalMid = null;
          s.marks.internalMidRaw = null;
        } else {
          s.marks[fieldKey] = null;
        }
      } else {
        const credits = s.credits || 4;
        const maxInternal = s.maxInternal || 30;
        const maxPractical = s.maxPractical || (credits === 2 ? 20 : 50);
        const maxEse = s.maxEse || (credits === 2 ? 50 : 70);

        if (fieldKey === 'internalMid') {
          num = Math.min(Math.max(0, num), 40);
          s.marks.internalMidRaw = num;
          s.marks.internalMid = Math.min(30, Math.round((num * 0.75) * 10) / 10);
        } else {
          if (fieldKey === 'internalAtt') num = Math.min(Math.max(0, num), 10);
          else if (fieldKey === 'internalBeh') num = Math.min(Math.max(0, num), 5);
          else if (fieldKey === 'internalLumpsum') num = Math.min(Math.max(0, num), maxInternal);
          else if (fieldKey === 'practical') num = Math.min(Math.max(0, num), maxPractical);
          else if (fieldKey === 'ese') num = Math.min(Math.max(0, num), maxEse);
          s.marks[fieldKey] = num;
        }
        const cardEl = document.querySelector(`.marks-subject-card[data-sub-id="${subId}"]`);
        const inpEl = cardEl ? cardEl.querySelector(`input[data-field="${fieldKey}"]`) : null;
        if (inpEl && parseFloat(inpEl.value) !== num) inpEl.value = num;
      }
    }
    saveData(data);
    Cloud.saveDebounced(data, 1000);
    MarksHub.updateSubjectCardLive(subId);
  }

  function saveSubjectMarks(subId) {
    const s = data.subjects.find(x => x.id === subId);
    if (!s) return;
    persist();
    MarksHub.updateSubjectCardLive(subId);
    toast(`Saved ${s.code} marks`);
  }

  function onTargetSpiChange(val) {
    const targetVal = parseFloat(val);
    if (isNaN(targetVal)) return;
    if (!data.settings) data.settings = {};
    data.settings.targetSpi = Math.min(Math.max(targetVal, 4.0), 10.0);
    saveData(data);
    Cloud.saveDebounced(data, 1000);
    if (typeof MarksHub.renderTargetBacktracker === 'function') {
      MarksHub.renderTargetBacktracker();
    }
    const badge = document.getElementById('targetSpiBadge');
    if (badge) badge.textContent = `${data.settings.targetSpi.toFixed(1)} SPI`;
    if (Array.isArray(data.subjects)) {
      data.subjects.forEach(s => {
        MarksHub.updateSubjectCardLive(s.id);
      });
    }
    toast(`Target SPI set to ${data.settings.targetSpi.toFixed(1)}`);
  }

  function updateStudentProfile(field, val) {
    if (!data.settings) data.settings = {};
    if (field === 'targetCgpa') {
      const cgpaVal = parseFloat(val);
      if (!isNaN(cgpaVal)) {
        data.settings.targetCgpa = Math.min(Math.max(cgpaVal, 4.0), 10.0);
      }
    } else if (field === 'targetSpi') {
      const spiVal = parseFloat(val);
      if (!isNaN(spiVal)) {
        data.settings.targetSpi = Math.min(Math.max(spiVal, 4.0), 10.0);
      }
    } else {
      data.settings[field] = val;
    }
    
    saveData(data);
    Cloud.saveDebounced(data, 1000);
    if (typeof MarksHub.renderTargetBacktracker === 'function') {
      MarksHub.renderTargetBacktracker();
    }
    const badge = document.getElementById('targetSpiBadge');
    if (badge && data.settings.targetSpi) {
      badge.textContent = `${Number(data.settings.targetSpi).toFixed(1)} SPI`;
    }
    toast(`Saved changes`);
  }

  function setCurrentSem(sem) {
    const semNum = parseInt(sem) || 1;
    if (!data.settings) data.settings = {};
    data.settings.currentSem = semNum;
    data.settings.visibleSems = [semNum];
    semFilter = 'all';

    // If the semester has no subjects, seed official GTU BBA subjects for that semester!
    const semSubjects = (data.subjects || []).filter(s => s.sem === semNum);
    if (semSubjects.length === 0) {
      seedSubjectsForSemester(data, semNum);
    }

    const hdrSub = document.getElementById('headerAppSub');
    if (hdrSub) hdrSub.textContent = `Semester ${semNum} • SSASIT (GTU 076)`;
    const hdrChipText = document.getElementById('headerSemChipText');
    if (hdrChipText) hdrChipText.textContent = `Sem ${semNum} · GTU 076`;

    persist();
    render();
    updateSettingsModalUI();
    if (typeof MarksHub.setActiveMarksSem === 'function') {
      MarksHub.setActiveMarksSem(semNum);
    }
    if (window.AcademicOS && typeof AcademicOS.setSem === 'function') {
      AcademicOS.setSem(semNum);
    }
    toast(`Active Semester set to Semester ${semNum}`);
  }

  function toggleSemVisibility(sem) {
    const semNum = parseInt(sem) || 1;
    if (!data.settings) data.settings = {};
    if (!Array.isArray(data.settings.visibleSems)) data.settings.visibleSems = [1];
    
    const idx = data.settings.visibleSems.indexOf(semNum);
    if (idx > -1) {
      if (data.settings.visibleSems.length > 1) {
        data.settings.visibleSems.splice(idx, 1);
        if (data.settings.currentSem === semNum) {
          data.settings.currentSem = data.settings.visibleSems[0];
        }
      } else {
        toast(`At least 1 semester must be visible`);
        return;
      }
    } else {
      data.settings.visibleSems.push(semNum);
      data.settings.visibleSems.sort((a, b) => a - b);
      // If semester has no subjects, seed official GTU BBA subjects for that semester!
      const semSubjects = (data.subjects || []).filter(s => s.sem === semNum);
      if (semSubjects.length === 0) {
        seedSubjectsForSemester(data, semNum);
      }
    }
    persist();
    render();
    updateSettingsModalUI();
    toast(`Updated semester visibility`);
  }

  function setAllSemsVisible() {
    if (!data.settings) data.settings = {};
    data.settings.visibleSems = [1, 2, 3, 4, 5, 6];
    for (let s = 1; s <= 6; s++) {
      if (!data.subjects.some(x => (x.sem || 1) === s)) {
        seedSubjectsForSemester(data, s);
      }
    }
    persist();
    render();
    updateSettingsModalUI();
    toast(`All 6 semesters visible`);
  }

  function resetAllMarks() {
    const activeSem = (window.MarksHub && typeof MarksHub.getActiveMarksSem === 'function')
      ? MarksHub.getActiveMarksSem()
      : ((data.settings && data.settings.currentSem) || 1);
    data.subjects.forEach(s => {
      if ((s.sem || 1) === activeSem) s.marks = createDefaultMarks();
    });
    persist();
    MarksHub.renderMarksHub();
    toast(`Reset Semester ${activeSem} marks to 0`);
  }

  // ── Main Render ────────────────────────────────────────────
  function render() {
    applyTheme();
    updateStats();
    renderSemBar();

    const curSem = (data.settings && data.settings.currentSem) ? data.settings.currentSem : 1;
    const hdrSub = document.getElementById('headerAppSub');
    if (hdrSub) hdrSub.textContent = `Semester ${curSem} • SSASIT (GTU 076)`;
    const hdrChipText = document.getElementById('headerSemChipText');
    if (hdrChipText) hdrChipText.textContent = `Sem ${curSem} · GTU 076`;

    const activeTab = (data.settings && data.settings.activeTab) ? data.settings.activeTab : 'pdf';
    switchTab(activeTab);
  }

  function renderSubjectList() {
    const container = document.getElementById('subjectsContainer');
    const emptyEl = document.getElementById('emptyState');
    const term = search.toLowerCase().trim();
    const activeSubjects = getVisibleSubjects();

    const filtered = activeSubjects.map(s => {
      if (!s) return null;
      s.units = ensureArray(s.units);
      const sMatch = !term || (s.name && s.name.toLowerCase().includes(term)) || (s.code && s.code.toLowerCase().includes(term));

      const units = s.units.map(u => {
        if (!u) return null;
        u.parts = ensureArray(u.parts);
        const uMatch = !term || (u.name && u.name.toLowerCase().includes(term)) || sMatch;
        const parts = u.parts.filter(p => {
          const pMatch = !term || (p.name && p.name.toLowerCase().includes(term)) || uMatch;
          let fMatch = true;
          if (filter === 'to-print' || filter === 'dl-not-printed' || filter === 'unprinted') fMatch = (p.downloaded && !p.printed);
          else if (filter === 'printed') fMatch = p.printed;
          else if (filter === 'to-download' || filter === 'pending') fMatch = !p.downloaded;
          else if (filter === 'downloaded') fMatch = p.downloaded;
          return pMatch && fMatch;
        });
        if (filter === 'all' && !term) return u;
        return parts.length ? { ...u, parts } : (filter === 'all' ? u : null);
      }).filter(Boolean);

      if (filter === 'all' && !term) return s;
      return units.length ? { ...s, units } : null;
    }).filter(Boolean);

    if (!filtered.length) {
      if (container) container.innerHTML = '';
      if (emptyEl) {
        emptyEl.style.display = 'flex';
        const iconWrap = document.getElementById('emptyIconWrap');
        const titleEl = document.getElementById('emptyTitle');
        const subEl = document.getElementById('emptySub');
        const actionBtn = document.getElementById('emptyActionBtn');

        if (term) {
          if (iconWrap) iconWrap.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`;
          if (titleEl) titleEl.textContent = `No matches for "${term}"`;
          if (subEl) subEl.textContent = 'Check spelling or try searching by unit title or subject code (e.g. S1-PPM, S1-FA).';
          if (actionBtn) {
            actionBtn.textContent = 'Clear Search';
            actionBtn.onclick = () => clearSearch();
          }
        } else if (filter === 'to-print') {
          if (iconWrap) iconWrap.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#8b5cf6" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>`;
          if (titleEl) titleEl.textContent = 'All Caught Up on Printing!';
          if (subEl) subEl.textContent = 'Every downloaded study material has physical hardcopy ready. You are all set for exam revision!';
          if (actionBtn) {
            actionBtn.textContent = 'View All Materials';
            actionBtn.onclick = () => setFilter('all');
          }
        } else if (filter === 'to-download' || filter === 'pending') {
          if (iconWrap) iconWrap.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="#06b6d4" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>`;
          if (titleEl) titleEl.textContent = 'All Materials Downloaded!';
          if (subEl) subEl.textContent = 'All active study materials are saved on your device. None are pending download.';
          if (actionBtn) {
            actionBtn.textContent = 'View All Materials';
            actionBtn.onclick = () => setFilter('all');
          }
        } else if (filter === 'printed') {
          if (iconWrap) iconWrap.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
          if (titleEl) titleEl.textContent = 'No Notes Printed Yet';
          if (subEl) subEl.textContent = 'Once you print your downloaded study notes, mark them as printed to track physical hardcopies.';
          if (actionBtn) {
            actionBtn.textContent = 'View Materials To Print';
            actionBtn.onclick = () => setFilter('to-print');
          }
        } else {
          if (iconWrap) iconWrap.innerHTML = `<svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>`;
          if (titleEl) titleEl.textContent = 'No Materials Found';
          if (subEl) subEl.textContent = 'No materials match the selected criteria.';
          if (actionBtn) {
            actionBtn.textContent = 'View All Materials';
            actionBtn.onclick = () => setFilter('all');
          }
        }
      }
      return;
    }
    if (emptyEl) emptyEl.style.display = 'none';

    const isFilterActive = filter !== 'all' || Boolean(term);

    if (container) {
      container.innerHTML = filtered.map((s, si) => {
        try {
          const orig = data.subjects.find(o => o.id === s.id);
          if (!orig) return '';
          const ci = (orig.colorIndex || 0) % 8;

          let stotal = 0, sdl = 0, spr = 0;
          if (orig.units && Array.isArray(orig.units)) {
            orig.units.forEach(u => {
              if (u && Array.isArray(u.parts)) {
                u.parts.forEach(p => { stotal++; if (p.downloaded) sdl++; if (p.printed) spr++; });
              }
            });
          }
          const spct = stotal ? Math.round((sdl / stotal) * 100) : 0;
          const sprPct = stotal ? Math.round((spr / stotal) * 100) : 0;
          const tooltip = stotal > 0 
            ? `${sdl}/${stotal} DL (${spct}%) · ${spr} PR (${sprPct}%)` 
            : `0 parts created yet · Open unit to add parts`;

          const isSubOpen = isFilterActive ? true : Boolean(orig.expanded);
          const isAllDone = stotal > 0 && sdl === stotal;

          return `
            <div class="subject-card ${isSubOpen ? 'open' : ''} ${isAllDone ? 'all-done' : ''}" data-id="${s.id}">
              <div class="subject-head" onclick="App.toggleSubject('${s.id}')">
                <div class="subject-icon-badge">${getSubjectIcon(orig.code, ci)}</div>
                <div class="subject-title-wrap subject-info">
                  <div class="subject-name"
                       ondblclick="event.stopPropagation(); this.contentEditable='true'; this.dataset.prev=this.textContent; this.focus();"
                       onblur="if(this.contentEditable==='true'){this.contentEditable='false'; App.editSubjectName('${s.id}',this);}"
                       onkeydown="if(event.key==='Enter'){event.preventDefault();this.blur()}">${esc(orig.name)}</div>
                  <div class="subject-meta">${esc(orig.code)} · ${orig.credits || 4} Credits · ${(orig.credits === 2 ? '3 Units' : '5 Units')} · ${stotal > 0 ? `${sdl}/${stotal} DL` : '0 parts'}</div>
                </div>
                <div class="subject-head-right" style="display:flex;align-items:center;gap:8px;margin-left:auto;">
                  <span class="mini-pct tabular-nums" style="display:${stotal === 0 ? 'none' : 'inline-block'}">${spct}%</span>
                  <span class="mini-zero-pill" style="display:${stotal === 0 ? 'inline-flex' : 'none'}">0 parts</span>
                  <span class="chevron">${chevSvg}</span>
                </div>
                <div class="subject-mini-progress" title="${tooltip}" style="flex:1 0 100%;margin-left:0;margin-top:2px;">
                  <div class="mini-track subject-progress-track" style="display:${stotal === 0 ? 'none' : 'flex'};width:100%;height:5px;border-radius:999px;background:var(--bg-surface-2);overflow:hidden;">
                    <div class="mini-bar-dl subject-progress-fill" style="width:${spct}%"></div>
                  </div>
                </div>
              </div>
              <div class="subject-body">
                <div class="subject-inner">
                  ${s.units && Array.isArray(s.units) ? s.units.map(u => {
                    try { return PdfTracker.renderUnit(s.id, u, ci, orig, isFilterActive); }
                    catch(e) { console.error('renderUnit error:', e); return ''; }
                  }).join('') : ''}
                </div>
              </div>
            </div>`;
        } catch(e) {
          console.error('Subject card render error for', s.id, e);
          return `<div class="subject-card" style="padding:12px;color:red">Error rendering: ${(s.name||s.id)}</div>`;
        }
      }).join('');
    }
  }

  function toast(msg, isError) {
    const c = document.getElementById('toasts');
    if (!c) return;
    const t = document.createElement('div');
    t.className = isError ? 'toast toast-error' : 'toast toast-success';
    const iconSpan = document.createElement('span');
    iconSpan.textContent = isError ? '✕' : '✓';
    const msgSpan = document.createElement('span');
    msgSpan.textContent = String(msg == null ? '' : msg);
    t.appendChild(iconSpan);
    t.appendChild(msgSpan);
    c.appendChild(t);
    const delay = 2400;
    setTimeout(() => t.classList.add('toast-out'), delay);
    setTimeout(() => { if (t.parentNode) t.remove(); }, delay + 300);
  }

  let _lockedScrollY = 0;

  function syncModalScrollLock() {
    const anyOpen = !!document.querySelector('.overlay.show');
    if (anyOpen && !document.body.classList.contains('modal-open')) {
      _lockedScrollY = window.scrollY || 0;
      document.body.classList.add('modal-open');
    } else if (!anyOpen && document.body.classList.contains('modal-open')) {
      document.body.classList.remove('modal-open');
      window.scrollTo(0, _lockedScrollY);
    }
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('show');
    syncModalScrollLock();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('show');
    syncModalScrollLock();
  }

  // ── Settings Suite Controllers ─────────────────────────────
  function toggleSettingsSubView(viewId) {
    const el = document.getElementById(viewId);
    if (!el) return;
    const isShown = el.style.display !== 'none';
    el.style.display = isShown ? 'none' : 'block';

    const chevMap = {
      subViewSemVisibility: 'chevSemVisibility',
      subViewRecycleBin: 'chevRecycleBin',
      subViewRollingBackups: 'chevRollingBackups'
    };
    const chevId = chevMap[viewId];
    const chevEl = chevId ? document.getElementById(chevId) : null;
    if (chevEl) {
      chevEl.style.transform = isShown ? 'rotate(0deg)' : 'rotate(90deg)';
    }
  }

  function updateSettingsModalUI() {
    const curSem = (data.settings && data.settings.currentSem) ? data.settings.currentSem : 1;
    const vis = (data.settings && Array.isArray(data.settings.visibleSems)) ? data.settings.visibleSems : [curSem];

    // Active sem tag & button states
    const activeSemTag = document.getElementById('activeSemTag');
    if (activeSemTag) activeSemTag.textContent = `Semester ${curSem}`;

    const activeBtns = document.getElementById('settingActiveSemBtns');
    if (activeBtns) {
      activeBtns.querySelectorAll('.sem-btn').forEach(btn => {
        const sem = parseInt(btn.dataset.sem);
        if (sem === curSem) btn.classList.add('active');
        else btn.classList.remove('active');
      });
    }

    // Visible sems tag & button states
    const visTag = document.getElementById('visibleSemsTag');
    if (visTag) visTag.textContent = `${vis.length} of 6 visible`;

    const visBtns = document.getElementById('settingSemVisibilityBtns');
    if (visBtns) {
      visBtns.querySelectorAll('.sem-btn').forEach(btn => {
        if (btn.classList.contains('sem-btn-all')) {
          if (vis.length === 6) btn.classList.add('active');
          else btn.classList.remove('active');
        } else {
          const sem = parseInt(btn.dataset.sem);
          if (vis.includes(sem)) btn.classList.add('active');
          else btn.classList.remove('active');
        }
      });
    }

    // Dropdown Selectors & Theme / Profile Hydration
    const sNameEl = document.getElementById('settingStudentName');
    const sEnrollEl = document.getElementById('settingEnrollment');
    if (sNameEl) sNameEl.value = (data.settings && data.settings.studentName) || '';
    if (sEnrollEl) sEnrollEl.value = (data.settings && data.settings.enrollmentNo) || '';

    const hapticBadge = document.getElementById('hapticStateBadge');
    if (hapticBadge) hapticBadge.textContent = (data.settings && data.settings.haptics === false) ? 'Off' : 'On';

    const pref = getThemePref();
    const modeGroup = document.getElementById('settingThemeModeBtns');
    if (modeGroup) {
      modeGroup.querySelectorAll('[data-theme-pref]').forEach(el => {
        el.classList.toggle('active', el.dataset.themePref === pref);
      });
    }

    const selSpi = document.getElementById('settingTargetSpi');
    if (selSpi && data.settings) {
      const spiVal = (typeof data.settings.targetSpi === 'number' ? data.settings.targetSpi : 10.0).toFixed(1);
      selSpi.value = spiVal;
      if (!selSpi.value) selSpi.value = "10.0";
    }

    const selCgpa = document.getElementById('settingTargetCgpa');
    if (selCgpa && data.settings) {
      const cgpaVal = (typeof data.settings.targetCgpa === 'number' ? data.settings.targetCgpa : 10.0).toFixed(1);
      selCgpa.value = cgpaVal;
      if (!selCgpa.value) selCgpa.value = "10.0";
    }

    const backupBadge = document.getElementById('backupRingCount');
    if (backupBadge) {
      let count = 0;
      try { count = JSON.parse(localStorage.getItem('gtu_bba_rolling_backups_v1') || '[]').length; } catch (_) {}
      backupBadge.textContent = count ? `${count} saved` : 'Empty';
    }
  }

  function renderRollingBackups() {
    const el = document.getElementById('rollingBackupList');
    if (!el) return;
    let list = [];
    try { list = JSON.parse(localStorage.getItem('gtu_bba_rolling_backups_v1') || '[]'); } catch (_) {}
    if (!list.length) {
      el.innerHTML = '<div style="font-size:12px;color:var(--text-secondary);padding:6px 0;">No snapshots recorded yet.</div>';
      return;
    }
    el.innerHTML = list.map((snap, idx) => {
      const dt = new Date(snap.ts).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
      return `
        <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border-subtle);">
          <span style="font-size:12.5px;color:var(--text-primary);font-family:var(--font-mono);">${esc(dt)}</span>
          <button type="button" class="btn btn-ghost btn-xs" onclick="App.restoreRollingBackup(${idx})">Restore</button>
        </div>`;
    }).join('');
  }

  function restoreRollingBackup(index) {
    let list = [];
    try { list = JSON.parse(localStorage.getItem('gtu_bba_rolling_backups_v1') || '[]'); } catch (_) {}
    const snap = list[index];
    if (!snap || !snap.payload) return;
    openConfirm('Restore Safety Snapshot?', 'Replaces current Materials & Marks with this local checkpoint.', () => {
      data = sanitizeData(JSON.parse(snap.payload));
      persist();
      render();
      renderRollingBackups();
      updateSettingsModalUI();
      toast('Snapshot restored');
    });
  }

  function openSettingsModal() {
    switchTab('settings');
  }

  function openSemQuickPicker() {
    const m = document.getElementById('semQuickPickerModal');
    if (!m) return;
    const curSem = (data.settings && data.settings.currentSem) ? data.settings.currentSem : 1;
    const grp = document.getElementById('quickPickerSemBtns');
    if (grp) {
      grp.querySelectorAll('.sem-btn').forEach(btn => {
        btn.classList.toggle('active', parseInt(btn.dataset.sem) === curSem);
      });
    }
    openModal('semQuickPickerModal');
  }

  function openAddSubjectModal(semNum) {
    const m = document.getElementById('addSubjectModal');
    if (!m) return;
    const semEl = document.getElementById('newSubSem');
    if (semEl && semNum) {
      semEl.value = String(semNum);
    }
    const nameEl = document.getElementById('newSubName');
    if (nameEl) {
      nameEl.value = '';
      setTimeout(() => nameEl.focus(), 80);
    }
    const codeEl = document.getElementById('newSubCode');
    if (codeEl) codeEl.value = '';
    openModal('addSubjectModal');
  }

  function renderTrashList() {
    const list = document.getElementById('trashList');
    const clearBtn = document.getElementById('btnClearTrash');
    const badgeEl = document.getElementById('trashCountBadge');
    const subtitleEl = document.getElementById('trashCountSubtitle');

    const trash = (data.trash && Array.isArray(data.trash)) ? data.trash : [];

    if (badgeEl) {
      badgeEl.textContent = trash.length === 0 ? 'Empty' : `${trash.length} items`;
    }
    if (subtitleEl) {
      subtitleEl.textContent = trash.length === 0 ? 'No deleted items' : `${trash.length} item(s) available for restore`;
    }

    if (!list) return;
    if (trash.length === 0) {
      list.innerHTML = '<div style="font-size:0.75rem;color:var(--text-mid);text-align:center;padding:8px;">Recycle bin is empty.</div>';
      if (clearBtn) clearBtn.style.display = 'none';
      return;
    }
    if (clearBtn) clearBtn.style.display = 'block';
    list.innerHTML = trash.map(item => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--border-subtle);">
        <div style="font-size:0.78rem;color:var(--text-dark);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:240px;">
          <strong>${esc(item.name || 'Untitled')}</strong>
          <span style="font-size:0.7rem;color:var(--text-mid);">(${item.type || 'part'})</span>
        </div>
        <button class="btn btn-ghost btn-xs" onclick="App.restoreTrashItem('${item.id}')">Restore</button>
      </div>
    `).join('');
  }

  function restoreTrashItem(id) {
    if (!data.trash) return;
    const idx = data.trash.findIndex(x => x.id === id);
    if (idx === -1) return;
    const item = data.trash[idx];
    if (item.type === 'part' && item.meta && item.payload) {
      const { subId, unitId } = item.meta;
      const { u } = find(subId, unitId);
      if (!u) {
        toast('Original unit no longer exists', true);
        return;
      }
      data.trash.splice(idx, 1);
      if (!u.parts) u.parts = [];
      u.parts.push(item.payload);
      persist(); render();
      renderTrashList();
      toast(`Restored: ${item.name}`);
      return;
    }
    data.trash.splice(idx, 1);
    persist(); render();
    renderTrashList();
    toast(`Restored item`);
  }

  function clearTrash() {
    data.trash = [];
    saveData(data);
    persist();
    renderTrashList();
    toast('Recycle bin cleared');
  }

  function addSubject() {
    const nameEl = document.getElementById('newSubName');
    const codeEl = document.getElementById('newSubCode');
    const semEl = document.getElementById('newSubSem');
    const credEl = document.getElementById('newSubCredits');
    const unitsEl = document.getElementById('newSubUnits');
    const name = nameEl ? nameEl.value.trim() : '';
    const code = codeEl ? codeEl.value.trim().toUpperCase() : '';
    const sem = semEl ? parseInt(semEl.value) : 1;
    const credits = credEl ? (parseInt(credEl.value, 10) === 2 ? 2 : 4) : 4;
    const maxEse = credits === 2 ? 50 : 70;
    const maxPractical = credits === 2 ? 20 : 50;
    const maxMarks = credits === 2 ? 100 : 150;
    const defaultUnits = credits === 2 ? 3 : 5;
    const unitCount = unitsEl ? Math.max(1, Math.min(20, parseInt(unitsEl.value) || defaultUnits)) : defaultUnits;
    if (!name) { toast('Please enter a subject name', true); return; }

    const unitNames = Array.from({ length: unitCount }, (_, i) => `Unit ${i + 1}`);
    const ci = data.subjects.length % 8;
    const newSub = {
      id: uid(), name, code: code || 'S' + sem + '-' + name.substring(0, 3).toUpperCase(),
      sem, credits, maxMarks, maxEse, maxInternal: 30, maxPractical,
      marks: createDefaultMarks(), colorIndex: ci, expanded: false,
      units: buildUnits(code || 'SUBJ', unitNames)
    };
    data.subjects.push(newSub);
    if (!data.settings.visibleSems) data.settings.visibleSems = [1];
    if (!data.settings.visibleSems.includes(sem)) data.settings.visibleSems.push(sem);
    persist(); render();
    closeModal('addSubjectModal');
    toast(`Added: ${name}`);
  }

  // ── Confirmation Modal Engine ──────────────────────────────
  function openConfirm(title, message, onConfirm) {
    const modal = document.getElementById('confirmModal');
    const titleEl = document.getElementById('confirmTitle');
    const msgEl = document.getElementById('confirmMessage');
    if (!modal) return;
    if (titleEl) titleEl.textContent = title || 'Confirm Action';
    if (msgEl) msgEl.textContent = message || 'Are you sure you want to proceed?';
    _confirmCallback = onConfirm;
    openModal('confirmModal');
  }

  function closeConfirm(proceed) {
    closeModal('confirmModal');
    if (proceed && typeof _confirmCallback === 'function') {
      const cb = _confirmCallback;
      _confirmCallback = null;
      cb();
    } else {
      _confirmCallback = null;
    }
  }

  function confirmResetSemester() {
    openConfirm(
      'Reset Semester 1 Data?',
      'This will reset your Semester 1 subjects, units, and marks to the default GTU syllabus. This action cannot be undone.',
      () => {
        resetToSyllabusDefaults();
      }
    );
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'gtu-bba-backup-' + Date.now() + '.json';
    a.click(); URL.revokeObjectURL(url);
    toast('Backup exported');
  }

  function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const imported = JSON.parse(e.target.result);
        const sanitized = sanitizeData(imported);
        if (!sanitized || !Array.isArray(sanitized.subjects) || !sanitized.subjects.length) {
          toast('Invalid backup file', true); return;
        }
        data = sanitized;
        persist(); render();
        toast('Data imported successfully');
      } catch (_) { toast('Failed to import backup', true); }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function resetToSyllabusDefaults() {
    try { localStorage.setItem('gtu_bba_pre_reset_backup', JSON.stringify(data)); } catch (_) {}
    data = getDefaultData();
    persist(); render();
    toast('Reset to GTU BBA Sem 1 defaults');
  }

  function recoverMissingSyllabus() {
    let recoveredCount = 0;

    SUBJECT_SEED.forEach(seed => {
      let userSub = (data.subjects || []).find(s => s.code === seed.code);
      if (!userSub) {
        userSub = (data.subjects || []).find(s => (s.sem || 1) === (seed.sem || 1) && s.name && s.name.toLowerCase().includes(seed.name.substring(0, 10).toLowerCase()));
      }

      if (!userSub) {
        const newSub = {
          id: uid(),
          name: seed.name,
          code: seed.code,
          sem: seed.sem || 1,
          credits: seed.credits,
          maxMarks: seed.maxMarks,
          maxEse: seed.maxEse,
          maxInternal: seed.maxInternal,
          maxPractical: seed.maxPractical,
          marks: createDefaultMarks(),
          colorIndex: seed.colorIndex,
          expanded: false,
          units: buildUnits(seed.code, seed.unitNames)
        };
        if (!data.subjects) data.subjects = [];
        data.subjects.push(newSub);
        recoveredCount += seed.unitNames.length;
      } else {
        if (!Array.isArray(userSub.units)) userSub.units = [];

        seed.unitNames.forEach((unitName, i) => {
          const unitNum = i + 1;
          let userUnit = userSub.units.find(u => u.number === unitNum);
          if (!userUnit) {
            userUnit = userSub.units.find(u => u.name && (u.name === unitName || u.name.includes(unitName.substring(0, 15))));
          }

          if (!userUnit) {
            const newUnit = {
              id: uid(),
              number: unitNum,
              name: unitName,
              expanded: false,
              parts: []
            };
            userSub.units.push(newUnit);
            recoveredCount++;
          } else {
            userUnit.number = unitNum;
            if (!userUnit.name || userUnit.name.startsWith('Unit ')) {
              userUnit.name = unitName;
            }
            if (!Array.isArray(userUnit.parts)) {
              userUnit.parts = [];
            }
          }
        });

        userSub.units.sort((a, b) => (a.number || 0) - (b.number || 0));
      }
    });

    if (recoveredCount > 0) {
      persist(); 
      render();
      toast(`Restored ${recoveredCount} missing syllabus unit(s)`);
    } else {
      toast(`All GTU syllabus units are intact`);
    }
  }

  // ── Init & Event Listeners ─────────────────────────────────
  const searchInput = document.getElementById('searchInput');
  if (searchInput) {
    searchInput.addEventListener('input', (e) => { search = e.target.value; renderSubjectList(); });
  }

  function setFilter(f) {
    filter = f;
    const filtersEl = document.getElementById('filters');
    if (filtersEl) {
      filtersEl.querySelectorAll('.pill').forEach(p => {
        if (p.dataset.filter === f) p.classList.add('active');
        else p.classList.remove('active');
      });
    }
    renderSubjectList();
  }

  function clearSearch() {
    search = '';
    const input = document.getElementById('searchInput');
    if (input) input.value = '';
    renderSubjectList();
  }

  const filtersEl = document.getElementById('filters');
  if (filtersEl) {
    filtersEl.addEventListener('click', (e) => {
      const pill = e.target.closest('.pill');
      if (!pill) return;
      setFilter(pill.dataset.filter || 'all');
    });
  }

  function isUserInteracting() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = el.tagName ? el.tagName.toUpperCase() : '';
    return tag === 'INPUT' || tag === 'TEXTAREA' || el.isContentEditable;
  }

  function handleRemoteCloudUpdate(newCloudData) {
    const sanitized = sanitizeData(newCloudData);
    if (!sanitized || !Array.isArray(sanitized.subjects) || !sanitized.subjects.length) return;

    const prevTab = (data.settings && data.settings.activeTab) ? data.settings.activeTab : 'pdf';
    data = sanitized;
    if (!data.settings) data.settings = {};
    if (!data.settings.activeTab) data.settings.activeTab = prevTab;
    saveData(data);

    if (isUserInteracting()) {
      updateStats();
      if (data.settings.activeTab === 'marks' && typeof MarksHub.updateLiveSummary === 'function') {
        MarksHub.updateLiveSummary();
      }
      return;
    }

    render();
  }

  function init() {
    if (!data.settings) data.settings = {};
    data.settings.activeTab = 'pdf';
    semFilter = 'all';
    filter = 'all';
    search = '';

    render();

    Cloud.init((newCloudData) => {
      handleRemoteCloudUpdate(newCloudData);
    });
  }

  return {
    init,
    getData,
    setData,
    esc,
    find,
    persist,
    render,
    toast,
    getSubjectIcon,
    toggleSubject,
    toggleUnit,
    toggleDl,
    togglePr,
    addPart,
    deletePart,
    editPartName,
    editSubjectName,
    openAddSubjectModal,
    addSubject,
    toggleSemVisibility,
    setAllSemsVisible,
    setSemFilter,
    openSettingsModal,
    openSemQuickPicker,
    setThemeMode,
    toggleHaptics,
    haptic,
    openModal,
    closeModal,
    syncModalScrollLock,
    toggleSettingsSubView,
    toggleTheme,
    exportData,
    importData,
    resetToSyllabusDefaults,
    recoverMissingSyllabus,
    confirmResetSemester,
    openConfirm,
    closeConfirm,
    switchTab,
    toggleLumpsumMode,
    onMarksInput,
    saveSubjectMarks,
    onTargetSpiChange,
    resetAllMarks,
    updateStudentProfile,
    setCurrentSem,
    restoreTrashItem,
    clearTrash,
    renderRollingBackups,
    restoreRollingBackup,
    resetAllPartsToZero,
    stepMarksInput,
    setFilter,
    clearSearch,
    openGtuGuideModal: () => MarksHub.openGtuGuideModal(),
    updateSimulator: (f, v) => MarksHub.updateSimulator(f, v),
    setSimulatorPreset: (p) => MarksHub.setSimulatorPreset(p)
  };

})();

if (typeof window !== 'undefined') {
  window.App = App;
}
document.addEventListener('DOMContentLoaded', () => {
  App.init();
});

// Close overflow dropdowns on outside tap, backdrop click closes active modal, and Escape closes all overlays
document.addEventListener('click', (e) => {
  if (!e.target.closest('.overflow-menu-wrap')) {
    document.querySelectorAll('.overflow-dropdown.open').forEach(d => d.classList.remove('open'));
  }
  if (e.target.classList && e.target.classList.contains('overlay') && e.target.classList.contains('show')) {
    if (e.target.id === 'confirmModal') App.closeConfirm(false);
    else App.closeModal(e.target.id);
  }
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.overflow-dropdown.open').forEach(d => d.classList.remove('open'));
    if (document.getElementById('confirmModal')?.classList.contains('show')) {
      App.closeConfirm(false);
    }
    document.querySelectorAll('.overlay.show').forEach(m => m.classList.remove('show'));
    if (window.App && typeof App.syncModalScrollLock === 'function') App.syncModalScrollLock();
  }
});
