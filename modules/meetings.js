registerActions({
  'move-meeting-point': (el) => moveMeetingPoint(el.dataset.reunio, el.dataset.punt, Number(el.dataset.dir)),
  'toggle-point-done': (el) => togglePointDone(el, el.dataset.punt, el.dataset.next),
  'focus-work': (el) => focusWork(el.dataset.id),
  'create-work-from-point': (el) => runCreateWorkFromPoint(el, el.dataset.punt),
  'modal-edit-point': (el) => modalEditPoint(el.dataset.reunio, el.dataset.punt),
  'delete-point': (el) => runDeletePoint(el.dataset.punt),
  'print-acta': (el) => printActa(el.dataset.reunio),
  'modal-add-point': (el) => modalAddPoint(el.dataset.reunio, el.dataset.meetingAddition === 'true'),
  'modal-import-topics': (el) => modalImportTopicsToMeeting(el.dataset.reunio),
  'validate-convocatoria': (el) => runValidateConvocatoria(el, el.dataset.reunio),
  'modal-send-convocatoria': (el) => modalSendConvocatoria(el.dataset.reunio, el.dataset.resend === 'true'),
  'reopen-convocatoria': (el) => runReopenConvocatoria(el, el.dataset.reunio),
  'open-meeting-room': (el) => openMeetingRoom(el.dataset.reunio),
  'start-meeting': (el) => runStartMeeting(el, el.dataset.reunio),
  'close-meeting': (el) => runCloseMeeting(el, el.dataset.reunio),
  'point-wont-do': (el) => modalWontDo(el.dataset.punt),
  'discard-topic': (el) => modalDiscardTopic(el.dataset.id),
  'submit-wont-do': (el) => submitWontDo(el.dataset.punt),
  'submit-discard-topic': (el) => submitDiscardTopic(el.dataset.id),
  'approve-acta': (el) => runApproveActa(el, el.dataset.reunio),
  'modal-edit-meeting': (el) => modalEditMeeting(el.dataset.reunio),
  'delete-meeting': (el) => runDeleteMeeting(el.dataset.reunio),
  'focus-meeting': (el) => focusMeeting(el.dataset.id),
  'submit-edit-topic': (el) => submitEditTopic(el.dataset.id, el.dataset.source),
  'submit-edit-meeting': (el) => submitEditMeeting(el.dataset.reunio),
  'submit-edit-point': (el) => submitEditPoint(el.dataset.reunio, el.dataset.punt),
  'submit-add-point': (el) => submitAddPoint(el.dataset.reunio, el.dataset.meetingAddition === 'true'),
  'submit-import-topics': (el) => submitImportTopicsToMeeting(el.dataset.reunio),
  'submit-send-convocatoria': (el) => submitSendConvocatoria(el.dataset.reunio),
  'submit-finalize-meeting': (el) => submitFinalizeMeeting(el.dataset.reunio),
  'submit-vote-points': (el) => submitVotePoints(el.dataset.reunio),
  'submit-transfer-acta': (el) => submitTransferActa(el.dataset.reunio),
  'submit-link-doc': (el) => submitLinkDoc(el.dataset.entType, el.dataset.entId, el.dataset.entTitle)
});

async function loadMeetings() {
  try {
    const res = await callApi('getMeetingsData', window.STATE.token);
    window.STATE.cache.meetings = res;
    saveDataCache_();
    renderMeetings_(res);
  } catch (err) { onGasError(err); }
}

function invalidateMeetingsCache_() {
  invalidateCaches_(['meetings', 'dashboard', 'works']);
}

function recalcMeetingStats_(r) {
  const approvedExec = (r.punts || []).filter(p => p.decisio === 'Aprovat' && p.requereixActuacio);
  const fets = approvedExec.filter(p => p.estatExecucio === 'Fet').length;
  const enCurs = approvedExec.filter(p => p.estatExecucio === 'En curs').length;
  const total = approvedExec.length;
  r.stats = {
    total,
    fets,
    enCurs,
    noFets: total - fets - enCurs,
    percentatge: total > 0 ? Math.round((fets / total) * 100) : 0
  };
}

function silentRefresh_(section) {
  const map = {
    dashboard: ['getDashboardData', renderDashboard_],
    myflat: ['getMyProfile', renderMyFlat_],
    treasury: ['getTreasuryData', renderTreasury_],
    meetings: ['getMeetingsData', renderMeetings_],
    works: ['getWorksData', renderWorks_],
    services: ['getServicesData', renderServices_],
    admin: ['getAdminData', renderAdmin_]
  };
  const entry = map[section];
  if (!entry) return;
  const [action, renderer] = entry;
  const args = section === 'treasury' ? [window.STATE.token, (window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_()] : [window.STATE.token];
  callApi(action, ...args).then(res => {
    window.STATE.cache[section] = res;
    if (section === 'treasury' && res && res.quotaYear === getCurrentYearSuffix_()) {
      window.STATE.cache.currentQuotas = { year: res.quotaYear, quotas: res.quotas };
    }
    saveDataCache_();
    if (window.STATE.activeNav === section) {
      const backdrop = document.getElementById('modal-backdrop');
      const modalOpen = backdrop && !backdrop.classList.contains('hidden');
      const active = document.activeElement;
      const editingForm = active && active.closest && active.closest('#main-content form, #main-content input, #main-content select, #main-content textarea');
      if (!modalOpen && !editingForm) renderer(res);
    }
  }).catch(() => {});
}

function decisionBadge_(dec) {
  if (dec === 'Aprovat') return `<span class="badge badge-ok">${escapeHtml(t('approvedLabel'))}</span>`;
  if (dec === 'No aprovat') return `<span class="badge badge-danger">${escapeHtml(t('notApprovedLabel'))}</span>`;
  if (dec === 'Ajornat') return `<span class="badge badge-warn">${escapeHtml(t('deferredLabel'))}</span>`;
  if (dec === 'Informatiu') return `<span class="badge badge-info">${escapeHtml(t('infoOnlyLabel'))}</span>`;
  return `<span class="badge">${escapeHtml(t('pendingLabel'))}</span>`;
}

function pointsLabel_(n) {
  return `${n} ${t(n === 1 ? 'pointSingular' : 'pointsCount')}`;
}

function execBadge_(estat) {
  if (estat === 'Fet') return `<span class="badge badge-ok">${escapeHtml(t('doneLabel'))}</span>`;
  if (estat === 'En curs') return `<span class="badge badge-warn">${escapeHtml(t('inProgressLabel'))}</span>`;
  return `<span class="badge">${escapeHtml(t('notDoneLabel'))}</span>`;
}

// Etapes d'una reunió: 0 esborrany, 1 convocada, 2 celebrada (acta per aprovar), 3 acta aprovada.
// "Convocatoria_Validada" és un estat antic: es tracta com a esborrany.
function isConvDraft_(estat) {
  return estat === 'Esborrany_Convocatoria' || estat === 'Convocatoria_Validada';
}

function isActaApproved_(estat) {
  return estat === 'Acta_Aprovada' || estat === 'Tancada';
}

function meetingStage_(estat) {
  if (estat === 'Convocada' || estat === 'En_Curs') return 1;
  if (estat === 'Acta_Esborrany') return 2;
  if (isActaApproved_(estat)) return 3;
  return 0;
}

function meetingStatusBadge_(estat) {
  const cls = ['', 'badge-info', 'badge-warn', 'badge-ok'][meetingStage_(estat)];
  return `<span class="badge ${cls}">${escapeHtml(tMeetingStatus(estat))}</span>`;
}

function meetingStepperHtml_(estat) {
  const steps = [t('stepDraft'), t('stepCalled'), t('stepHeld'), t('stepActaApproved')];
  const cur = meetingStage_(estat);
  const finished = cur === steps.length - 1;
  return `<div class="stepper" aria-label="${escapeHtml(t('colStatus'))}">
    ${steps.map((label, i) => {
      const done = i < cur || (finished && i === cur);
      const cls = done ? 'is-done' : (i === cur ? 'is-current' : '');
      const mark = done ? icon('check') : `${i + 1}.`;
      return `${i > 0 ? '<span class="step-sep">›</span>' : ''}<span class="step-item ${cls}">${mark} ${escapeHtml(label)}</span>`;
    }).join('')}
  </div>`;
}

function switchMeetingsTab(tab) {
  window._mtTab = tab;
  if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);
}

function setComplianceFilter(filter) {
  window._mtCompFilter = filter;
  if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);
}

function moveMeetingPoint(idReunio, idPunt, dir) {
  const mt = window.STATE.cache.meetings;
  if (!mt || !Array.isArray(mt.reunions)) return;
  const r = mt.reunions.find(x => x.idReunio === idReunio);
  if (!r || !Array.isArray(r.punts)) return;
  const idx = r.punts.findIndex(p => p.idPunt === idPunt);
  const target = idx + dir;
  if (idx === -1 || target < 0 || target >= r.punts.length) return;
  const arr = r.punts.slice();
  const tmp = arr[idx];
  arr[idx] = arr[target];
  arr[target] = tmp;
  arr.forEach((p, i) => { p.ordre = i + 1; });
  r.punts = arr;
  saveDataCache_();
  window._focusMeetingId = idReunio;
  renderMeetings_(mt);
  const orderedIds = arr.map(p => p.idPunt);
  callApi('reorderMeetingPoints', window.STATE.token, orderedIds).catch(err => onGasError(err));
}

function initMeetingsDragDrop_() {
  document.querySelectorAll('.point-list[data-meeting-id]').forEach(pointList => {
    if (pointList.querySelectorAll('.point-card[data-punt-id][draggable="true"]').length < 2) return;
    initDragReorder_({
      container: pointList,
      itemSelector: '.point-card[data-punt-id]',
      handleSelector: '.md-drag-handle',
      stopPropagation: true,
      onReorder: (pl) => {
        const idReunio = pl.getAttribute('data-meeting-id');
        const mt = window.STATE.cache.meetings;
        if (!mt || !Array.isArray(mt.reunions)) return;
        const r = mt.reunions.find(x => x.idReunio === idReunio);
        if (!r || !Array.isArray(r.punts)) return;
        const orderedIds = Array.from(pl.querySelectorAll('.point-card[data-punt-id]'))
          .map(el => el.getAttribute('data-punt-id'))
          .filter(Boolean);
        const byId = {};
        r.punts.forEach(p => { byId[p.idPunt] = p; });
        const reordered = orderedIds.map(id => byId[id]).filter(Boolean);
        reordered.forEach((p, i) => { p.ordre = i + 1; });
        r.punts = reordered;
        saveDataCache_();
        window._focusMeetingId = idReunio;
        renderMeetings_(mt);
        callApi('reorderMeetingPoints', window.STATE.token, orderedIds).catch(err => onGasError(err));
      }
    });
  });
}

function renderMeetings_(res) {
  if (window._activeMeetingRoomId) {
    const target = (res.reunions || []).find(r => r.idReunio === window._activeMeetingRoomId);
    if (target) {
      renderMeetingRoomView_(res, target);
      return;
    }
    window._activeMeetingRoomId = null;
  }

  const tab = ['REUNIONS', 'TOPICS', 'ACORDS', 'DOCS'].includes(window._mtTab) ? window._mtTab : 'REUNIONS';
  const accFilter = window._mtCompFilter || 'PENDING';
  const worksById = {};
  (res.works || []).forEach(w => { worksById[w.id] = w; });

  // Una sola llista de reunions, ordenada per data (la més recent a dalt).
  // Els veïns no veuen les convocatòries que encara són esborrany.
  const reunions = (res.reunions || [])
    .filter(r => res.isBoard || !isConvDraft_(r.estat))
    .slice()
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
  const openTopicsCount = (res.topics || []).filter(tp => tp.estat === 'Obert').length;

  // Acords: punts aprovats d'actes aprovades que requereixen fer alguna cosa.
  const acords = [];
  reunions.filter(r => isActaApproved_(r.estat)).forEach(r => {
    (r.punts || []).forEach(p => {
      if (p.decisio === 'Aprovat' && p.requereixActuacio) acords.push({ r, p });
    });
  });
  const acordsPending = acords.filter(a => a.p.estatExecucio !== 'Fet');
  const gTotal = acords.length;
  const gFets = gTotal - acordsPending.length;
  const gPct = gTotal > 0 ? Math.round((gFets / gTotal) * 100) : 0;
  const todayIso = new Date().toISOString().slice(0, 10);

  const renderPointCard_ = (r, pt, opts = {}) => {
    const stage = meetingStage_(r.estat);
    const isApprovedActa = stage === 3;
    const ptHasActa = stage >= 2;
    const canReorder = res.isBoard && stage <= 1 && (opts.total || 0) > 1;
    const docsCount = (pt.docs || []).length;
    const overdue = isApprovedActa && pt.decisio === 'Aprovat' && pt.requereixActuacio && pt.estatExecucio !== 'Fet' && pt.dataLimit && pt.dataLimit < todayIso;
    return `
    <div class="point-card" ${canReorder ? `data-punt-id="${escapeHtml(pt.idPunt)}" draggable="true"` : ''}>
      ${opts.showMeeting ? `<div class="point-card-meta" style="margin-bottom:4px;"><button type="button" class="btn btn-sm" style="padding:2px 8px;font-size:12px;" data-action="focus-meeting" data-id="${escapeHtml(r.idReunio)}">${icon('meetings')} ${escapeHtml(t('meetingOfLabel'))} ${escapeHtml(formatShortDate_(r.data))}</button></div>` : ''}
      <div class="point-card-header">
        <div class="point-card-title">${canReorder ? `<span class="md-drag-handle" title="Arrossegar / Arrastrar">⋮⋮</span>` : ''}${opts.showMeeting ? '' : `${pt.ordre}. `}${escapeHtml(pt.titol)} ${pt.afegitEnReunio ? `<span class="badge badge-info">${escapeHtml(t('addedInMeetingBadge'))}</span>` : ''}</div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${canReorder ? `
            <button type="button" class="btn btn-sm btn-icon" data-action="move-meeting-point" data-reunio="${escapeHtml(r.idReunio)}" data-punt="${escapeHtml(pt.idPunt)}" data-dir="-1" ${opts.idx === 0 ? 'disabled' : ''} aria-label="${escapeHtml(t('movePointUp'))}">${icon('chevron-up')}</button>
            <button type="button" class="btn btn-sm btn-icon" data-action="move-meeting-point" data-reunio="${escapeHtml(r.idReunio)}" data-punt="${escapeHtml(pt.idPunt)}" data-dir="1" ${opts.idx === opts.total - 1 ? 'disabled' : ''} aria-label="${escapeHtml(t('movePointDown'))}">${icon('chevron-down')}</button>
          ` : ''}
          ${ptHasActa && !opts.showMeeting ? decisionBadge_(pt.decisio) : ''}
          ${overdue ? `<span class="badge badge-danger">${escapeHtml(t('overdueLabel'))}</span>` : ''}
          ${isApprovedActa && pt.decisio === 'Aprovat' && pt.requereixActuacio ? execBadge_(pt.estatExecucio) : ''}
        </div>
      </div>
      ${pt.descripcio ? `<div class="point-card-desc">${escapeHtml(pt.descripcio)}</div>` : ''}
      ${pt.detallAcord ? `<div class="point-card-desc"><strong>${escapeHtml(t('agreementDetailLabel'))}:</strong> ${escapeHtml(pt.detallAcord)}</div>` : ''}
      ${pt.estatExecucio === 'No fet' && pt.motiuNoFet ? `<div class="point-card-desc"><strong>${escapeHtml(t('notDoneReasonLabel'))}:</strong> ${escapeHtml(pt.motiuNoFet)}</div>` : ''}
      ${(pt.votsFavor != null || pt.votsContra != null || pt.abstencions != null) ? `<div class="point-card-meta">${escapeHtml(t('votesFavor'))}: ${pt.votsFavor ?? 0} · ${escapeHtml(t('votesAgainst'))}: ${pt.votsContra ?? 0} · ${escapeHtml(t('votesAbstain'))}: ${pt.abstencions ?? 0}</div>` : ''}
      ${(pt.responsable || pt.dataLimit || pt.dataCompliment) ? `<div class="point-card-meta">
        ${pt.responsable ? `<span>${escapeHtml(t('responsibleLabel'))}: ${escapeHtml(pt.responsable)}</span>` : ''}
        ${pt.dataLimit ? `<span>· ${escapeHtml(t('dueDateLabel'))}: ${escapeHtml(formatShortDate_(pt.dataLimit))}</span>` : ''}
        ${pt.dataCompliment ? `<span>· ${escapeHtml(t('doneLabel'))}: ${escapeHtml(formatShortDate_(pt.dataCompliment))}</span>` : ''}
      </div>` : ''}
      <div class="point-card-actions">
        ${res.isBoard && r.estat === 'Acta_Aprovada' && pt.decisio === 'Aprovat' && pt.requereixActuacio ? (pt.estatExecucio === 'Fet' ? `
          <button type="button" class="btn btn-sm btn-tonal-ok" aria-pressed="true" aria-label="${escapeHtml(t('undoDoneBtn'))}: ${escapeHtml(pt.titol)}"
            data-action="toggle-point-done" data-punt="${escapeHtml(pt.idPunt)}" data-next="Pendent">${icon('check-circle')} ${escapeHtml(t('doneLabel'))} · ${escapeHtml(t('undoDoneBtn'))}</button>` : `
          <button type="button" class="btn btn-sm" aria-label="${escapeHtml(t('doneLabel'))}: ${escapeHtml(pt.titol)}"
            data-action="toggle-point-done" data-punt="${escapeHtml(pt.idPunt)}" data-next="Fet">${icon('check')} ${escapeHtml(t('markDoneBtn'))}</button>
          <button type="button" class="btn btn-sm" data-action="point-wont-do" data-punt="${escapeHtml(pt.idPunt)}">${escapeHtml(t('wontDoBtn'))}</button>`) : (res.isBoard && isApprovedActa && pt.decisio === 'Aprovat' && pt.requereixActuacio ? `
          <button type="button" class="btn btn-sm ${pt.estatExecucio === 'Fet' ? 'btn-tonal-ok' : ''}"
            aria-pressed="${pt.estatExecucio === 'Fet'}"
            aria-label="${escapeHtml(pt.estatExecucio === 'Fet' ? t('notDoneLabel') : t('doneLabel'))}: ${escapeHtml(pt.titol)}"
            data-action="toggle-point-done" data-punt="${escapeHtml(pt.idPunt)}" data-next="${pt.estatExecucio === 'Fet' ? 'Pendent' : 'Fet'}">
            ${pt.estatExecucio === 'Fet' ? icon('check-circle') + ' ' + escapeHtml(t('doneLabel')) : icon('check') + ' ' + escapeHtml(t('markDoneBtn'))}
          </button>` : '')}
        ${res.isBoard || docsCount > 0 ? `<button type="button" class="btn btn-sm" data-ent-type="Punt_Reunio" data-ent-id="${escapeHtml(pt.idPunt)}" data-ent-title="${escapeHtml(pt.titol)}" data-call="modalEntityDocs" data-args='["$ds.entType","$ds.entId","$ds.entTitle"]' aria-label="${escapeHtml(t('docsLinked'))} (${docsCount})">
          ${icon('paperclip')} ${docsCount > 0 ? `${escapeHtml(t('docsLinked'))} (${docsCount})` : ''}
        </button>` : ''}
        ${pt.idActuacioObra ? pt.idActuacioObra.split(',').map(s => s.trim()).filter(Boolean).map(wId => {
          const w = worksById[wId];
          const wLabel = w ? w.titol : wId;
          return `<button type="button" class="btn btn-sm btn-tonal-ok" data-action="focus-work" data-id="${escapeHtml(wId)}" title="${escapeHtml(t('workLinkedBadge'))}">${icon('works')} ${escapeHtml(wLabel)}</button>`;
        }).join('') : (res.isBoard && isApprovedActa && pt.decisio === 'Aprovat' && pt.requereixActuacio ? `<button type="button" class="btn btn-sm" data-action="create-work-from-point" data-punt="${escapeHtml(pt.idPunt)}">${icon('works')} ${escapeHtml(t('convertToWorkBtn'))}</button>` : '')}
        ${res.isBoard ? `<button type="button" class="btn btn-sm btn-icon" data-action="modal-edit-point" data-reunio="${escapeHtml(r.idReunio)}" data-punt="${escapeHtml(pt.idPunt)}" aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button>` : ''}
        ${res.isBoard && !isApprovedActa ? `<button type="button" class="btn btn-sm btn-icon" data-action="delete-point" data-punt="${escapeHtml(pt.idPunt)}" aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button>` : ''}
      </div>
    </div>`;
  };

  // Text i botó del pas següent, segons on és la reunió (només per a la Junta).
  const nextStepHtml_ = (r) => {
    const stage = meetingStage_(r.estat);
    const id = escapeHtml(r.idReunio);
    let text = '';
    let btn = '';
    const inProgress = r.estat === 'En_Curs';
    if (stage === 0) {
      text = t('nextStepDraft');
      btn = `<button type="button" class="btn btn-sm btn-primary" data-action="modal-send-convocatoria" data-reunio="${id}" data-resend="false">${icon('file')} ${escapeHtml(t('sendConvBtn'))}</button>`;
    } else if (stage === 1) {
      text = inProgress ? t('nextStepInProgress') : t('nextStepCalled');
      btn = inProgress
        ? `<button type="button" class="btn btn-sm btn-primary" data-action="open-meeting-room" data-reunio="${id}">${icon('meetings')} ${escapeHtml(t('continueMeetingBtn'))}</button>`
        : `<button type="button" class="btn btn-sm btn-primary" data-action="start-meeting" data-reunio="${id}">${icon('meetings')} ${escapeHtml(t('startMeetingBtn'))}</button>`;
    } else if (stage === 2) {
      text = t('nextStepActaDraft');
      btn = `<button type="button" class="btn btn-sm btn-primary" data-action="approve-acta" data-reunio="${id}">${icon('lock')} ${escapeHtml(t('approveAndSendActaBtn'))}</button>`;
    } else if (r.estat === 'Acta_Aprovada') {
      text = t('nextStepClose');
      btn = `<button type="button" class="btn btn-sm btn-primary" data-action="close-meeting" data-reunio="${id}">${icon('lock')} ${escapeHtml(t('closeMeetingBtn'))}</button>`;
    } else {
      return '';
    }
    return `
      <div style="margin-top:12px;padding:10px 12px;border:1px solid var(--border);border-radius:10px;background:var(--surface-low);display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="font-size:13px;"><strong>${escapeHtml(t('nextStepLabel'))}:</strong> ${escapeHtml(text)}</div>
        ${btn}
      </div>`;
  };

  const renderMeetingCard = (r, isOpen) => {
    const allPunts = r.punts || [];
    const stage = meetingStage_(r.estat);
    const hasActa = stage >= 2;
    const id = escapeHtml(r.idReunio);

    let pointsHtml = '';
    if (allPunts.length === 0) {
      pointsHtml = `<div class="empty-state">${escapeHtml(t('noPointsYet'))}</div>`;
    } else if (hasActa) {
      const approvedPts = allPunts.filter(p => p.decisio === 'Aprovat');
      const rejectedPts = allPunts.filter(p => p.decisio === 'No aprovat');
      const deferredPts = allPunts.filter(p => p.decisio === 'Ajornat');
      const otherPts = allPunts.filter(p => p.decisio !== 'Aprovat' && p.decisio !== 'No aprovat' && p.decisio !== 'Ajornat');
      const groupBlock = (lbl, badgeCls, arr) => arr.length === 0 ? '' : `
        <div style="margin-top:10px;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:6px;display:flex;align-items:center;gap:6px;">
            <span class="badge ${badgeCls}">${escapeHtml(lbl)} (${arr.length})</span>
          </div>
          <div class="point-list" style="margin-top:4px;">${arr.map(pt => renderPointCard_(r, pt)).join('')}</div>
        </div>`;
      pointsHtml =
        groupBlock(t('approvedPointsSection'), 'badge-ok', approvedPts) +
        groupBlock(t('notApprovedPointsSection'), 'badge-danger', rejectedPts) +
        groupBlock(t('deferredPointsSection'), 'badge-warn', deferredPts) +
        groupBlock(t('infoPointsSection'), '', otherPts);
    } else {
      pointsHtml = `
        <div style="font-size:13px;font-weight:700;margin-top:14px;">${escapeHtml(t('meetingAgendaTitle'))}</div>
        <div class="point-list" data-meeting-id="${id}">${allPunts.map((pt, pIdx) => renderPointCard_(r, pt, { idx: pIdx, total: allPunts.length })).join('')}</div>`;
    }

    const secondary = [];
    if (res.isBoard) {
      if (stage <= 1 && r.estat !== 'En_Curs') {
        secondary.push(`<button type="button" class="btn btn-sm" data-action="modal-add-point" data-reunio="${id}">${icon('plus')} ${escapeHtml(t('addPoint'))}</button>`);
        secondary.push(`<button type="button" class="btn btn-sm" data-action="modal-import-topics" data-reunio="${id}">${icon('plus')} ${escapeHtml(t('importTopicsBtn'))}</button>`);
      }
      if (stage === 1 && r.estat !== 'En_Curs') secondary.push(`<button type="button" class="btn btn-sm" data-action="modal-send-convocatoria" data-reunio="${id}" data-resend="true">${icon('edit')} ${escapeHtml(t('modifyResendConvBtn'))}</button>`);
      if (stage === 2) secondary.push(`<button type="button" class="btn btn-sm" data-action="open-meeting-room" data-reunio="${id}">${icon('edit')} ${escapeHtml(t('reviewActaBtn'))}</button>`);
      if (stage <= 2) {
        secondary.push(`<button type="button" class="btn btn-sm btn-icon" data-action="modal-edit-meeting" data-reunio="${id}" aria-label="${escapeHtml(t('editMeetingLabel'))}" title="${escapeHtml(t('editMeetingLabel'))}">${icon('edit')}</button>`);
        secondary.push(`<button type="button" class="btn btn-sm btn-icon" data-action="delete-meeting" data-reunio="${id}" aria-label="${escapeHtml(t('deleteMeetingLabel'))}" title="${escapeHtml(t('deleteMeetingLabel'))}">${icon('trash')}</button>`);
      }
    }

    const isFocusedMeeting = window._focusMeetingId && window._focusMeetingId === r.idReunio;
    return `
      <details class="card md-accordion ${isFocusedMeeting ? 'row-highlight' : ''}" data-meeting-id="${id}" ${isFocusedMeeting || isOpen ? 'open' : ''}>
        <summary class="md-accordion-summary">
          <div class="md-accordion-title">
            <span>${icon('meetings')} ${escapeHtml(formatShortDate_(r.data))} · ${escapeHtml(tVal(r.tipus))}</span>
            ${meetingStatusBadge_(r.estat)}
            ${stage === 1 && r.convocatoriaVersio > 1 ? `<span class="badge" title="${escapeHtml(t('rectifiedConvTitle'))}">v${r.convocatoriaVersio}</span>` : ''}
          </div>
          <div class="md-accordion-right">
            ${r.stats && r.stats.total > 0 && stage === 3 ? `
              <div class="progress-wrap" title="${escapeHtml(t('complianceRate'))}">
                <div class="progress-track" role="progressbar" aria-valuenow="${r.stats.percentatge}" aria-valuemin="0" aria-valuemax="100" aria-label="${escapeHtml(t('complianceRate'))}">
                  <div class="progress-fill ${r.stats.percentatge === 100 ? 'is-complete' : ''}" style="width:${r.stats.percentatge}%;"></div>
                </div>
                <span class="progress-label">${r.stats.fets}/${r.stats.total}</span>
              </div>` : ''}
            <span class="badge">${escapeHtml(pointsLabel_(allPunts.length))}</span>
            <span class="md-accordion-chevron" aria-hidden="true">${icon('chevron-down')}</span>
          </div>
        </summary>
        <div class="md-accordion-body">
          <div style="padding-top:12px;">${meetingStepperHtml_(r.estat)}</div>
          ${stage === 1 && r.convocatoriaVersio > 1 && r.convocatoriaMotiuCanvi ? `<div style="margin-top:10px;padding:8px 12px;border-radius:8px;background:var(--warning-bg);color:var(--warning);font-size:12px;"><strong>v${r.convocatoriaVersio}:</strong> ${escapeHtml(r.convocatoriaMotiuCanvi)}</div>` : ''}
          <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding-top:12px;">
            <div style="font-size:13px;color:var(--muted);">
              ${escapeHtml(r.hora || '-')} · ${escapeHtml(r.lloc || '-')}
              ${hasActa && r.assistents ? ` · ${escapeHtml(t('attendeesLabel'))}: ${escapeHtml(r.assistents)}` : ''}
            </div>
            <div style="display:flex;gap:8px;flex-wrap:wrap;">
              ${r.docConvUrl ? `<a class="btn btn-sm" href="${escapeHtml(safeUrl_(r.docConvUrl))}" target="_blank" rel="noopener">${icon('file')} ${escapeHtml(t('viewConvDoc'))} ${icon('external-link')}</a>` : ''}
              ${r.docActaUrl ? `<a class="btn btn-sm" href="${escapeHtml(safeUrl_(r.docActaUrl))}" target="_blank" rel="noopener">${icon('file')} ${escapeHtml(t('viewActaDoc'))} ${icon('external-link')}</a>` : ''}
              ${hasActa ? `<button type="button" class="btn btn-sm" data-action="print-acta" data-reunio="${id}">${icon('file')} ${escapeHtml(t('printActaPdf'))}</button>` : ''}
            </div>
          </div>
          ${res.isBoard ? nextStepHtml_(r) : ''}
          ${secondary.length ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">${secondary.join('')}</div>` : ''}
          ${pointsHtml}
        </div>
      </details>`;
  };

  let tabHtml = '';
  const guideMap = res.isBoard ? {
    REUNIONS: t('guideMeetingsBoard'),
    TOPICS: t('guideTopics'),
    ACORDS: t('guideAgreementsBoard'),
    DOCS: t('guideDocs')
  } : {
    REUNIONS: t('guideMeetingsNeighbour'),
    TOPICS: t('guideTopicsNeighbour'),
    ACORDS: t('guideAgreementsNeighbour'),
    DOCS: t('guideDocs')
  };
  const guideHtml = `<p style="margin:0 0 12px;font-size:13px;color:var(--muted);">${escapeHtml(guideMap[tab] || '')}</p>`;

  if (tab === 'REUNIONS') {
    // S'obre la primera reunió que encara no està tancada; si no n'hi ha, la més recent.
    const firstActive = reunions.find(r => meetingStage_(r.estat) < 3) || reunions[0];
    const openId = firstActive ? firstActive.idReunio : null;
    const nextMeeting = reunions.filter(r => r.estat === 'Convocada' && String(r.data || '') >= todayIso)
      .sort((a, b) => String(a.data || '').localeCompare(String(b.data || '')))[0];
    const neighbourNext = !res.isBoard && nextMeeting ? `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div>
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.04em;color:var(--muted);">${escapeHtml(t('nextMeetingLabel'))}</div>
          <div style="font-weight:700;font-size:16px;margin-top:2px;">${escapeHtml(formatShortDate_(nextMeeting.data))} · ${escapeHtml(nextMeeting.hora || '')} · ${escapeHtml(nextMeeting.lloc || '')}</div>
        </div>
        ${nextMeeting.docConvUrl ? `<a class="btn btn-sm btn-primary" href="${escapeHtml(safeUrl_(nextMeeting.docConvUrl))}" target="_blank" rel="noopener">${icon('file')} ${escapeHtml(t('viewConvDoc'))} ${icon('external-link')}</a>` : ''}
      </div>` : '';
    const boardBar = res.isBoard ? `
      <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <h3 style="margin:0;">${escapeHtml(t('tabMeetings'))} (${reunions.length})</h3>
        <button type="button" class="btn btn-sm btn-primary" data-call="modalNewMeeting">${icon('plus')} ${escapeHtml(t('newMeetingBtn'))}</button>
      </div>` : '';
    tabHtml = guideHtml + neighbourNext + boardBar + (reunions.length === 0
      ? `<div class="empty-state"><p style="margin:0;">${escapeHtml(t('noMeetingsYet'))}</p></div>`
      : `<div id="meetings-list">${reunions.map(r => renderMeetingCard(r, r.idReunio === openId)).join('')}</div>`);
  } else if (tab === 'TOPICS') {
    const topicsList = res.topics || [];
    tabHtml = guideHtml + `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <h3 style="margin:0;">${escapeHtml(t('tabTopics'))} (${topicsList.length})</h3>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${res.isBoard ? '' : 'btn-primary'}" data-call="modalNewTopic">${icon('plus')} ${escapeHtml(t('proposeTopic'))}</button>
            ${res.isBoard ? `<button type="button" class="btn btn-sm btn-primary" data-call="createConvFromSelectedTopics">${icon('meetings')} ${escapeHtml(t('createConvFromTopics'))}</button>` : ''}
          </div>
        </div>
        <div class="table-wrap" style="margin-top:10px;">
          <table class="mobile-cards">
            <thead><tr>${res.isBoard ? `<th style="width:32px;"></th>` : ''}<th>${escapeHtml(t('colTitle'))}</th><th>${escapeHtml(t('colProposedBy'))}</th><th>${escapeHtml(t('colPriority'))}</th><th>${escapeHtml(t('colStatus'))}</th><th>${escapeHtml(t('docsLinked'))}</th>${res.isBoard ? `<th>${escapeHtml(t('colActions'))}</th>` : ''}</tr></thead>
            <tbody>${topicsList.length === 0 ? `<tr><td colspan="${res.isBoard ? 7 : 5}" class="empty-state">—</td></tr>` : topicsList.map(tp => `<tr>${res.isBoard ? `<td data-label=""><input type="checkbox" class="mt-topic-select-cb" value="${escapeHtml(tp.id)}" ${tp.estat !== 'Obert' ? 'disabled' : ''} aria-label="${escapeHtml(tp.titol)}"></td>` : ''}<td data-label="${escapeHtml(t('colTitle'))}"><strong>${escapeHtml(tp.titol)}</strong>${tp.detall ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(tp.detall)}</div>` : ''}</td><td data-label="${escapeHtml(t('colProposedBy'))}">${escapeHtml(tp.proposatPer)}</td><td data-label="${escapeHtml(t('colPriority'))}">${escapeHtml(tVal(tp.prioritat))}</td><td data-label="${escapeHtml(t('colStatus'))}"><span class="badge">${escapeHtml(tVal(tp.estat))}</span>${tp.estat === 'Descartat' && tp.motiuDescart ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(tp.motiuDescart)}</div>` : ''}${tp.idReunio ? ` <button type="button" class="btn btn-sm" style="padding:2px 8px;font-size:11px;" data-action="focus-meeting" data-id="${escapeHtml(tp.idReunio)}" aria-label="${escapeHtml(t('viewMeetingLabel'))}" title="${escapeHtml(t('viewMeetingLabel'))}">${icon('meetings')}</button>` : ''}</td><td data-label="${escapeHtml(t('docsLinked'))}"><button type="button" class="btn btn-sm" data-ent-type="Tema_Pendent" data-ent-id="${escapeHtml(tp.id)}" data-ent-title="${escapeHtml(tp.titol)}" data-call="modalEntityDocs" data-args='["$ds.entType","$ds.entId","$ds.entTitle"]'>${icon('paperclip')} (${(tp.docs || []).length})</button></td>${res.isBoard ? `<td data-label="" style="white-space:nowrap;">${tp.estat === 'Obert' ? `<button type="button" class="btn btn-sm" data-action="discard-topic" data-id="${escapeHtml(tp.id)}">${escapeHtml(t('discardTopicBtn'))}</button> ` : ''}<button type="button" class="btn btn-sm btn-icon" data-tid="${escapeHtml(tp.id || tp.rowNumber)}" data-call="modalEditTopic" data-args='["$ds.tid","meetings"]' aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button> <button type="button" class="btn btn-sm btn-icon" data-tid="${escapeHtml(tp.id || tp.rowNumber)}" data-call="runDeleteTopic" data-args='["$ds.tid","meetings"]' aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button></td>` : ''}</tr>`).join('')}</tbody>
          </table>
        </div>
      </div>`;
  } else if (tab === 'ACORDS') {
    const shown = accFilter === 'DONE' ? acords.filter(a => a.p.estatExecucio === 'Fet')
      : accFilter === 'ALL' ? acords : acordsPending;
    const summaryHtml = `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:10px;">
          <div>
            <div style="font-weight:700;font-size:15px;">${escapeHtml(t('globalCompliance'))}</div>
            <div style="font-size:13px;color:var(--muted);">${gFets} / ${gTotal} (${gPct}%)</div>
          </div>
          <div class="filter-pills" style="margin:0;">
            <button type="button" class="pill-btn ${accFilter === 'PENDING' ? 'active' : ''}" data-call="setComplianceFilter" data-args='["PENDING"]'>${escapeHtml(t('pendingLabel'))} (${acordsPending.length})</button>
            <button type="button" class="pill-btn ${accFilter === 'DONE' ? 'active' : ''}" data-call="setComplianceFilter" data-args='["DONE"]'>${escapeHtml(t('doneLabel'))} (${gFets})</button>
            <button type="button" class="pill-btn ${accFilter === 'ALL' ? 'active' : ''}" data-call="setComplianceFilter" data-args='["ALL"]'>${escapeHtml(t('allStatuses'))}</button>
          </div>
        </div>
        <div class="progress-track" style="height:10px;"><div class="progress-fill ${gPct === 100 ? 'is-complete' : ''}" style="width:${gPct}%;"></div></div>
      </div>`;
    tabHtml = guideHtml + summaryHtml + (shown.length === 0
      ? `<div class="empty-state"><p style="margin:0;">${escapeHtml(gTotal === 0 ? t('noAgreementsYet') : t('noCompliancePoints'))}</p></div>`
      : `<div class="card"><div class="point-list">${shown.map(a => renderPointCard_(a.r, a.p, { showMeeting: true })).join('')}</div></div>`);
  } else {
    const searchQ = String(window._docsSearch || '').trim().toLowerCase();
    const yearFilter = window._docsYear || 'ALL';
    const matchesSearch = (text) => !searchQ || String(text || '').toLowerCase().includes(searchQ);

    // 1. Reunions agrupades per Any (Convocatòria + Acta + Annexos junts)
    const allEntityDocs = res.documents || [];
    const yearsSet = new Set();
    const meetingsByYear = {};
    const matchedDriveIds = new Set();

    reunions.forEach(r => {
      const y = String(r.data || '').slice(0, 4) || 'Altres';
      yearsSet.add(y);
      if (r.docConvocatoriaId) matchedDriveIds.add(r.docConvocatoriaId);
      if (r.docActaId) matchedDriveIds.add(r.docActaId);

      const ptIds = new Set((r.punts || []).map(p => p.idPunt));
      const rDocs = allEntityDocs.filter(d =>
        (d.tipusEntitat === 'Reunio' && d.idEntitat === r.idReunio) ||
        (d.tipusEntitat === 'Punt_Reunio' && ptIds.has(d.idEntitat))
      );
      rDocs.forEach(d => { if (d.driveFileId) matchedDriveIds.add(d.driveFileId); });

      const combinedText = `${r.data} ${r.tipus} ${rDocs.map(d => d.nomDoc).join(' ')} ${(r.punts || []).map(p => p.titol).join(' ')}`;
      if (!matchesSearch(combinedText)) return;
      if (yearFilter !== 'ALL' && y !== yearFilter) return;

      if (!meetingsByYear[y]) meetingsByYear[y] = [];
      meetingsByYear[y].push({ reunion: r, docs: rDocs });
    });

    // Fitxers de Drive d'actes/convocatòries no vinculats directament a una reunió de BD
    const orphanDrive = (res.convocatories || []).concat(res.actes || []).filter(f => {
      if (f.id && matchedDriveIds.has(f.id)) return false;
      const m = String(f.name || '').match(/^(\d{4})/);
      const y = m ? m[1] : 'Altres';
      yearsSet.add(y);
      if (!matchesSearch(f.name)) return false;
      if (yearFilter !== 'ALL' && y !== yearFilter) return false;
      return true;
    });

    orphanDrive.forEach(f => {
      const m = String(f.name || '').match(/^(\d{4})/);
      const y = m ? m[1] : 'Altres';
      if (!meetingsByYear[y]) meetingsByYear[y] = [];
      meetingsByYear[y].push({ orphanFile: f });
    });

    const sortedYears = Object.keys(meetingsByYear).sort((a, b) => b.localeCompare(a));
    const allYearsSorted = Array.from(yearsSet).sort((a, b) => b.localeCompare(a));

    const meetingsYearsHtml = sortedYears.length === 0 ? '<div class="empty-state">—</div>' : sortedYears.map((yr, yIdx) => {
      const items = meetingsByYear[yr];
      return `
        <details class="md-accordion" style="margin-bottom:10px;border:1px solid var(--border);border-radius:10px;padding:8px 12px;" ${yIdx === 0 ? 'open' : ''}>
          <summary style="cursor:pointer;font-weight:700;font-size:14px;display:flex;justify-content:space-between;align-items:center;">
            <span>${icon('calendar')} ${escapeHtml(yr)}</span>
            <span class="badge">${items.length}</span>
          </summary>
          <div style="margin-top:10px;display:flex;flex-direction:column;gap:10px;">
            ${items.map(item => {
              if (item.orphanFile) {
                const f = item.orphanFile;
                return `<a class="doc-link" href="${escapeHtml(safeUrl_(f.url))}" target="_blank" rel="noopener"><span>${escapeHtml(f.name)}</span>${icon('external-link')}</a>`;
              }
              const r = item.reunion;
              const seenUrls = new Set();
              const docItems = [];
              if (r.docConvUrl) {
                seenUrls.add(r.docConvUrl);
                docItems.push({ label: `${t('tabConvocatories')} (v${r.convocatoriaVersio || 1})`, url: r.docConvUrl });
              }
              if (r.docActaUrl) {
                seenUrls.add(r.docActaUrl);
                docItems.push({ label: t('tabActes'), url: r.docActaUrl });
              }
              item.docs.forEach(d => {
                if (d.url && !seenUrls.has(d.url)) {
                  seenUrls.add(d.url);
                  docItems.push({ label: `${tVal(d.tipusDoc)}: ${d.nomDoc}`, url: d.url });
                }
              });
              return `
                <div class="point-card" style="padding:10px 12px;">
                  <div class="point-card-header">
                    <div class="point-card-title">${escapeHtml(formatShortDate_(r.data))} · ${escapeHtml(tVal(r.tipus))}</div>
                    <div style="display:flex;gap:6px;align-items:center;">
                      ${meetingStatusBadge_(r.estat)}
                      <button type="button" class="btn btn-sm" data-action="focus-meeting" data-id="${escapeHtml(r.idReunio)}">${icon('meetings')}</button>
                    </div>
                  </div>
                  ${docItems.length === 0 ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(t('noDocsLinked'))}</div>` : `
                    <div class="doc-list" style="margin:6px 0 0;">
                      ${docItems.map(di => `<a class="doc-link" href="${escapeHtml(safeUrl_(di.url))}" target="_blank" rel="noopener"><span>${icon('file')} ${escapeHtml(di.label)}</span>${icon('external-link')}</a>`).join('')}
                    </div>`}
                </div>`;
            }).join('')}
          </div>
        </details>`;
    }).join('');

    tabHtml = guideHtml + `
      <div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
        <input type="search" id="docs-search-input" value="${escapeHtml(window._docsSearch || '')}" placeholder="${escapeHtml(t('searchDocsPlaceholder'))}" data-input-call="onDocsSearchInput_" data-args='["$el"]' style="flex:1;min-width:200px;margin:0;">
        <select aria-label="${escapeHtml(t('allYearsLabel'))}" data-change-call="onDocsYearChange_" data-args='["$el"]' style="width:auto;min-width:130px;margin:0;">
          <option value="ALL" ${yearFilter === 'ALL' ? 'selected' : ''}>${escapeHtml(t('allYearsLabel'))}</option>
          ${allYearsSorted.map(y => `<option value="${escapeHtml(y)}" ${yearFilter === y ? 'selected' : ''}>${escapeHtml(y)}</option>`).join('')}
        </select>
      </div>
      <div class="card">
        <h3 style="margin-top:0;">${icon('meetings')} ${escapeHtml(t('meetingsByYearTitle'))}</h3>
        ${meetingsYearsHtml}
      </div>`;
  }

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navMeetings'))}
    <div class="filter-pills" role="tablist" aria-label="${escapeHtml(t('navMeetings'))}">
      <button type="button" role="tab" aria-selected="${tab === 'TOPICS'}" class="pill-btn ${tab === 'TOPICS' ? 'active' : ''}" data-call="switchMeetingsTab" data-args='["TOPICS"]'>1. ${escapeHtml(t('tabTopics'))} (${openTopicsCount})</button>
      <button type="button" role="tab" aria-selected="${tab === 'REUNIONS'}" class="pill-btn ${tab === 'REUNIONS' ? 'active' : ''}" data-call="switchMeetingsTab" data-args='["REUNIONS"]'>2. ${escapeHtml(t('tabMeetings'))} (${reunions.length})</button>
      <button type="button" role="tab" aria-selected="${tab === 'ACORDS'}" class="pill-btn ${tab === 'ACORDS' ? 'active' : ''}" data-call="switchMeetingsTab" data-args='["ACORDS"]'>3. ${escapeHtml(t('tabAgreements'))} (${acordsPending.length})</button>
      <button type="button" role="tab" aria-selected="${tab === 'DOCS'}" class="pill-btn ${tab === 'DOCS' ? 'active' : ''}" data-call="switchMeetingsTab" data-args='["DOCS"]'>4. ${escapeHtml(t('tabDocsDrive'))}</button>
    </div>
    <div role="tabpanel">${tabHtml}</div>`;

  if (res.isBoard) initMeetingsDragDrop_();

  if (window._focusMeetingId) {
    const targetMeeting = document.querySelector(`details[data-meeting-id="${CSS.escape(window._focusMeetingId)}"]`);
    if (targetMeeting) {
      targetMeeting.open = true;
      setTimeout(() => targetMeeting.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }
    window._focusMeetingId = null;
  }
}

function focusMeeting(idReunio) {
  const reunions = (window.STATE.cache.meetings && window.STATE.cache.meetings.reunions) || [];
  const r = reunions.find(x => x.idReunio === idReunio);
  if (r) window._mtTab = 'REUNIONS';
  window._focusMeetingId = idReunio;
  navigate('meetings');
}

function printActa(idReunio) {
  const reunions = (window.STATE.cache.meetings && window.STATE.cache.meetings.reunions) || [];
  const r = reunions.find(x => x.idReunio === idReunio);
  if (!r) return;
  const dateStr = formatShortDate_(r.data) || r.data || '';
  const puntsHtml = (r.punts || []).map(pt => `
    <div style="margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid #e2e8f0;page-break-inside:avoid;">
      <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline;">
        <div style="font-weight:700;font-size:14px;">${pt.ordre}. ${escapeHtml(pt.titol)}</div>
        <div style="font-size:12px;font-weight:600;padding:2px 8px;border:1px solid #94a3b8;border-radius:999px;white-space:nowrap;">${escapeHtml(tVal(pt.decisio))}</div>
      </div>
      ${pt.descripcio ? `<div style="margin-top:4px;font-size:13px;color:#334155;">${escapeHtml(pt.descripcio)}</div>` : ''}
      ${pt.detallAcord ? `<div style="margin-top:4px;font-size:13px;"><strong>${escapeHtml(t('agreementDetailLabel'))}:</strong> ${escapeHtml(pt.detallAcord)}</div>` : ''}
      ${(pt.responsable || pt.dataLimit) ? `<div style="margin-top:4px;font-size:12px;color:#475569;">${pt.responsable ? `${escapeHtml(t('responsibleLabel'))}: ${escapeHtml(pt.responsable)}` : ''}${pt.dataLimit ? ` · ${escapeHtml(t('dueDateLabel'))}: ${escapeHtml(formatShortDate_(pt.dataLimit))}` : ''}</div>` : ''}
    </div>`).join('');

  const html = `<!DOCTYPE html>
<html lang="${window.STATE.lang || 'ca'}">
<head>
  <meta charset="utf-8">
  <title>Acta ${escapeHtml(dateStr)} — Comunitat Saturno</title>
  <style>
    @page { margin: 18mm; }
    body { font-family: system-ui, -apple-system, sans-serif; color: #0f172a; line-height: 1.5; max-width: 800px; margin: 0 auto; padding: 20px; }
    .hdr { border-bottom: 2px solid #0b57d0; padding-bottom: 10px; margin-bottom: 18px; display: flex; justify-content: space-between; align-items: flex-end; }
    .meta { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px 14px; font-size: 13px; margin-bottom: 20px; }
    .sigs { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 48px; page-break-inside: avoid; }
    .sig-box { border-top: 1px solid #334155; padding-top: 8px; font-size: 13px; min-height: 70px; }
    @media print { body { padding: 0; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="hdr">
    <div>
      <div style="font-size:18px;font-weight:800;color:#0b57d0;">Comunitat de Propietaris Saturno</div>
      <div style="font-size:12px;color:#475569;">${escapeHtml((() => {
        const c = window.STATE && window.STATE.cache && window.STATE.cache.dashboard && window.STATE.cache.dashboard.community;
        const parts = c ? [c.address, c.cif ? `CIF ${c.cif}` : ''].filter(Boolean) : [];
        return parts.length > 0 ? parts.join(' · ') : 'Camí Nou, 14 · Caldes d\'Estrac · CIF H59118687';
      })())}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:16px;font-weight:700;">ACTA (${escapeHtml(tVal(r.tipus))})</div>
      <div style="font-size:13px;color:#475569;">${escapeHtml(dateStr)}</div>
    </div>
  </div>
  <div class="meta">
    <div><strong>${escapeHtml(t('dateLabel'))}:</strong> ${escapeHtml(dateStr)} · <strong>${escapeHtml(t('hourLabel'))}:</strong> ${escapeHtml(r.hora || '-')} · <strong>${escapeHtml(t('placeLabel'))}:</strong> ${escapeHtml(r.lloc || '-')}</div>
    ${r.assistents ? `<div style="margin-top:4px;"><strong>${escapeHtml(t('attendeesLabel'))}:</strong> ${escapeHtml(r.assistents)}</div>` : ''}
    ${r.observacions ? `<div style="margin-top:4px;">${escapeHtml(r.observacions)}</div>` : ''}
  </div>
  ${puntsHtml || '<p>—</p>'}
  <div style="margin-top:28px;font-size:13px;">Caldes d'Estrac, ${escapeHtml(dateStr)}</div>
  <div class="sigs">
    <div class="sig-box">${escapeHtml(t('signaturePresident'))}</div>
    <div class="sig-box">${escapeHtml(t('signatureSecretary'))}</div>
  </div>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=750');
  if (win) {
    win.document.write(html);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
    return;
  }
  const prev = document.getElementById('cs-print-frame');
  if (prev) prev.remove();
  const iframe = document.createElement('iframe');
  iframe.id = 'cs-print-frame';
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  document.body.appendChild(iframe);
  const doc = iframe.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    iframe.contentWindow.focus();
    iframe.contentWindow.print();
  }, 250);
}

function modalImportActaFromDrive() {
  const mt = window.STATE.cache.meetings || {};
  const actes = (mt.actes || []).filter(f => !f.name.toLowerCase().endsWith('.pdf'));
  openModal(t('importActaBtn'), `
    <form data-submit-call="submitImportActaFromDrive">
      <p style="margin-top:0;font-size:13px;color:var(--muted);">${escapeHtml(t('importActaDesc'))}</p>
      <label for="m-imp-acta">${escapeHtml(t('selectActaDoc'))}</label>
      <select id="m-imp-acta" required>
        ${actes.map(a => `<option value="${escapeHtml(a.id)}">${escapeHtml(a.name)}</option>`).join('')}
      </select>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('importActaBtn'))}</button>
      </div>
    </form>`);
}

async function submitImportActaFromDrive() {
  const fileId = document.getElementById('m-imp-acta').value;
  setModalBusy(true);
  try {
    const res = await callApi('importActaFromDriveDoc', window.STATE.token, fileId);
    closeModal();
    showToast(`${t('importedPointsOk')} ${res.pointsImported}`, 'ok');
    window._mtTab = 'REUNIONS';
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalNewTopic() {
  openModal(t('proposeTopic'), `
    <form data-submit-call="submitNewTopic">
      <label for="m-tp-titol">${escapeHtml(t('colTitle'))}</label><input id="m-tp-titol" required>
      <label for="m-tp-detall">${escapeHtml(t('detailLabel'))}</label><textarea id="m-tp-detall" rows="3"></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
}

async function submitNewTopic() {
  const titol = document.getElementById('m-tp-titol').value;
  const detall = document.getElementById('m-tp-detall').value;
  const nav = window.STATE.activeNav === 'dashboard' ? 'dashboard' : 'meetings';
  setModalBusy(true);
  try {
    await callApi('savePendingTopic', window.STATE.token, { titol, detall });
    closeModal();
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    navigate(nav, true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function findTopicByIdOrRow_(list, idOrRow) {
  const key = String(idOrRow || '');
  return (list || []).find(x => (x.id && String(x.id) === key) || String(x.rowNumber) === key);
}

function modalEditTopic(idOrRow, source) {
  const mt = window.STATE.cache.meetings || {};
  const db = window.STATE.cache.dashboard || {};
  const tp = findTopicByIdOrRow_(mt.topics, idOrRow) || findTopicByIdOrRow_(db.topics, idOrRow);
  if (!tp) return;
  const topicKey = tp.id || String(tp.rowNumber);
  openModal(t('editField'), `
    <form data-action="submit-edit-topic" data-id="${escapeHtml(topicKey)}" data-source="${escapeHtml(source || 'meetings')}">
      <label for="m-tpe-titol">${escapeHtml(t('colTitle'))}</label><input id="m-tpe-titol" value="${escapeHtml(tp.titol)}" required>
      <label for="m-tpe-detall">${escapeHtml(t('detailLabel'))}</label><textarea id="m-tpe-detall" rows="3">${escapeHtml(tp.detall || '')}</textarea>
      <label for="m-tpe-prop">${escapeHtml(t('colProposedBy'))}</label><input id="m-tpe-prop" value="${escapeHtml(tp.proposatPer || '')}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <label for="m-tpe-est">${escapeHtml(t('colStatus'))}</label>
          <select id="m-tpe-est">
            <option value="Obert" ${tp.estat === 'Obert' ? 'selected' : ''}>${escapeHtml(tVal('Obert'))}</option>
            <option value="Assignat" ${tp.estat === 'Assignat' ? 'selected' : ''}>${escapeHtml(tVal('Assignat'))}</option>
            <option value="Resolt" ${tp.estat === 'Resolt' ? 'selected' : ''}>${escapeHtml(tVal('Resolt'))}</option>
          </select>
        </div>
        <div>
          <label for="m-tpe-pri">${escapeHtml(t('colPriority'))}</label>
          <select id="m-tpe-pri">
            <option value="Alta" ${tp.prioritat === 'Alta' ? 'selected' : ''}>${escapeHtml(tVal('Alta'))}</option>
            <option value="Mitjana" ${tp.prioritat === 'Mitjana' ? 'selected' : ''}>${escapeHtml(tVal('Mitjana'))}</option>
            <option value="Baixa" ${tp.prioritat === 'Baixa' ? 'selected' : ''}>${escapeHtml(tVal('Baixa'))}</option>
            <option value="Proposta veí" ${tp.prioritat === 'Proposta veí' ? 'selected' : ''}>${escapeHtml(tVal('Proposta veí'))}</option>
          </select>
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
}

async function submitEditTopic(idOrRow, source) {
  const mt = window.STATE.cache.meetings || {};
  const db = window.STATE.cache.dashboard || {};
  const tp = findTopicByIdOrRow_(mt.topics, idOrRow) || findTopicByIdOrRow_(db.topics, idOrRow);
  const payload = {
    id: (tp && tp.id) || (String(idOrRow).startsWith('T-') ? String(idOrRow) : ''),
    rowNumber: tp ? tp.rowNumber : Number(idOrRow) || 0,
    titol: document.getElementById('m-tpe-titol').value,
    detall: document.getElementById('m-tpe-detall').value,
    proposatPer: document.getElementById('m-tpe-prop').value,
    estat: document.getElementById('m-tpe-est').value,
    prioritat: document.getElementById('m-tpe-pri').value
  };
  setModalBusy(true);
  try {
    await callApi('savePendingTopic', window.STATE.token, payload);
    closeModal();
    const applyTopic = (list) => (list || []).forEach(item => {
      if ((item.id && String(item.id) === String(idOrRow)) || String(item.rowNumber) === String(idOrRow)) Object.assign(item, payload);
    });
    if (window.STATE.cache.meetings) applyTopic(window.STATE.cache.meetings.topics);
    if (window.STATE.cache.dashboard) applyTopic(window.STATE.cache.dashboard.topics);
    saveDataCache_();
    if (source === 'dashboard' && window.STATE.cache.dashboard) renderDashboard_(window.STATE.cache.dashboard);
    else if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);
    showToast(t('savedOk'), 'ok');
    silentRefresh_(source === 'dashboard' ? 'meetings' : 'dashboard');
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function runDeleteTopic(idOrRow, source) {
  openConfirmModal(t('confirmDelete'), async () => {
    const match = (tp) => (tp.id && String(tp.id) === String(idOrRow)) || String(tp.rowNumber) === String(idOrRow);
    if (window.STATE.cache.meetings) {
      window.STATE.cache.meetings.topics = (window.STATE.cache.meetings.topics || []).filter(tp => !match(tp));
    }
    if (window.STATE.cache.dashboard) {
      window.STATE.cache.dashboard.topics = (window.STATE.cache.dashboard.topics || []).filter(tp => !match(tp));
      window.STATE.cache.dashboard.openTopicsCount = Math.max(0, (window.STATE.cache.dashboard.openTopicsCount || 1) - 1);
    }
    saveDataCache_();
    if (source === 'dashboard' && window.STATE.cache.dashboard) renderDashboard_(window.STATE.cache.dashboard);
    else if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);

    try {
      await callApi('deletePendingTopic', window.STATE.token, idOrRow);
      showToast(t('savedOk'), 'ok');
      silentRefresh_(source === 'dashboard' ? 'dashboard' : 'meetings');
    } catch (err) { onGasError(err); }
  });
}

function modalEditMeeting(idReunio) {
  const reunions = (window.STATE.cache.meetings && window.STATE.cache.meetings.reunions) || [];
  const r = reunions.find(x => x.idReunio === idReunio);
  if (!r) return;
  openModal(t('editField'), `
    <form data-action="submit-edit-meeting" data-reunio="${escapeHtml(idReunio)}">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
        <div><label for="m-mte-data">${escapeHtml(t('dateLabel'))}</label><input id="m-mte-data" type="date" value="${escapeHtml(r.data)}" required></div>
        <div><label for="m-mte-tipus">${escapeHtml(t('typeLabel'))}</label><select id="m-mte-tipus"><option value="Ordinària" ${r.tipus === 'Ordinària' ? 'selected' : ''}>${escapeHtml(tVal('Ordinària'))}</option><option value="Extraordinària" ${r.tipus === 'Extraordinària' ? 'selected' : ''}>${escapeHtml(tVal('Extraordinària'))}</option></select></div>
        <div><label for="m-mte-hora">${escapeHtml(t('hourLabel'))}</label><input id="m-mte-hora" value="${escapeHtml(r.hora || '')}"></div>
        <div><label for="m-mte-lloc">${escapeHtml(t('placeLabel'))}</label><input id="m-mte-lloc" value="${escapeHtml(r.lloc || '')}"></div>
      </div>
      <label for="m-mte-obs">${escapeHtml(t('colNotes'))}</label><textarea id="m-mte-obs" rows="2">${escapeHtml(r.observacions || '')}</textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
}

async function submitEditMeeting(idReunio) {
  const payload = {
    idReunio,
    data: document.getElementById('m-mte-data').value,
    tipus: document.getElementById('m-mte-tipus').value,
    hora: document.getElementById('m-mte-hora').value,
    lloc: document.getElementById('m-mte-lloc').value,
    observacions: document.getElementById('m-mte-obs').value
  };
  setModalBusy(true);
  try {
    await callApi('saveMeeting', window.STATE.token, payload);
    closeModal();
    const mt = window.STATE.cache.meetings;
    if (mt && mt.reunions) {
      const r = mt.reunions.find(x => x.idReunio === idReunio);
      if (r) Object.assign(r, payload);
      saveDataCache_();
      renderMeetings_(mt);
    }
    showToast(t('savedOk'), 'ok');
    silentRefresh_('dashboard');
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function runDeleteMeeting(idReunio) {
  openConfirmModal(t('confirmDelete'), async () => {
    const mt = window.STATE.cache.meetings;
    if (mt && mt.reunions) {
      mt.reunions = mt.reunions.filter(x => x.idReunio !== idReunio);
      saveDataCache_();
      renderMeetings_(mt);
    }
    try {
      await callApi('deleteMeeting', window.STATE.token, idReunio);
      showToast(t('savedOk'), 'ok');
      silentRefresh_('dashboard');
    } catch (err) { onGasError(err); }
  });
}

function workOptionsHtml_(selectedId, includeCreateOption) {
  const works = (window.STATE.cache.meetings && window.STATE.cache.meetings.works)
    || (window.STATE.cache.works && window.STATE.cache.works.works)
    || [];
  const sel = String(selectedId || '').trim();
  let html = `<option value="">${escapeHtml(t('noLinkedWork'))}</option>`;
  if (includeCreateOption) {
    html += `<option value="__NEW__">${escapeHtml(t('createNewWorkFromPoint'))}</option>`;
  }
  works.forEach(w => {
    const label = `${w.any ? `[${w.any}] ` : ''}${w.titol}`;
    html += `<option value="${escapeHtml(w.id)}" ${sel === w.id ? 'selected' : ''}>${escapeHtml(label)}</option>`;
  });
  return html;
}

async function runCreateWorkFromPoint(btn, idPunt, returnToWorks) {
  if (btn) btn.disabled = true;
  try {
    await callApi('createWorkFromPoint', window.STATE.token, { idPunt });
    showToast(t('workCreatedFromPointOk'), 'ok');
    delete window.STATE.cache.works;
    delete window.STATE.cache.dashboard;
    invalidateMeetingsCache_();
    navigate(returnToWorks ? 'works' : 'meetings', true);
  } catch (err) {
    if (btn) btn.disabled = false;
    onGasError(err);
  }
}

function modalEditPoint(idReunio, idPunt) {
  const reunions = (window.STATE.cache.meetings && window.STATE.cache.meetings.reunions) || [];
  const r = reunions.find(x => x.idReunio === idReunio);
  const pt = r && (r.punts || []).find(p => p.idPunt === idPunt);
  if (!pt) return;
  // Amb l'acta aprovada, la base de dades no deixa canviar el número, el títol ni la descripció del punt.
  const locked = r.estat === 'Acta_Aprovada' || r.estat === 'Tancada';
  const lockAttr = locked ? 'disabled' : '';
  openModal(t('editField'), `
    <form data-action="submit-edit-point" data-reunio="${escapeHtml(idReunio)}" data-punt="${escapeHtml(idPunt)}">
      ${locked ? `<p style="margin-top:0;font-size:12px;color:var(--muted);">${escapeHtml(t('actaLockedEditHint'))}</p>` : ''}
      <label for="m-pte-ord">#</label><input id="m-pte-ord" type="number" value="${pt.ordre}" required ${lockAttr}>
      <label for="m-pte-titol">${escapeHtml(t('colTitle'))}</label><input id="m-pte-titol" value="${escapeHtml(pt.titol)}" required ${lockAttr}>
      <label for="m-pte-desc">${escapeHtml(t('detailLabel'))}</label><textarea id="m-pte-desc" rows="3" ${lockAttr}>${escapeHtml(pt.descripcio || '')}</textarea>
      <label for="m-pte-resp">${escapeHtml(t('responsibleLabel'))}</label><input id="m-pte-resp" value="${escapeHtml(pt.responsable || '')}">
      <label for="m-pte-lim">${escapeHtml(t('dueDateLabel'))}</label><input id="m-pte-lim" type="date" value="${escapeHtml(pt.dataLimit || '')}">
      <label for="m-pte-work">${escapeHtml(t('linkWorkLabel'))}</label>
      <select id="m-pte-work">${workOptionsHtml_(pt.idActuacioObra || '', true)}</select>
      <label class="check-row"><input type="checkbox" id="m-pte-req" ${pt.requereixActuacio ? 'checked' : ''}><span>${escapeHtml(t('requiresAction'))}</span></label>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
}

async function submitEditPoint(idReunio, idPunt) {
  const workSel = document.getElementById('m-pte-work').value;
  const createNewWork = workSel === '__NEW__';
  const payload = {
    idReunio,
    idPunt,
    ordre: Number(document.getElementById('m-pte-ord').value) || 1,
    titol: document.getElementById('m-pte-titol').value,
    descripcio: document.getElementById('m-pte-desc').value,
    responsable: document.getElementById('m-pte-resp').value,
    dataLimit: document.getElementById('m-pte-lim').value,
    requereixActuacio: document.getElementById('m-pte-req').checked,
    idActuacioObra: createNewWork ? '' : workSel
  };
  setModalBusy(true);
  try {
    await callApi('saveMeetingPoint', window.STATE.token, payload);
    if (createNewWork) {
      const cw = await callApi('createWorkFromPoint', window.STATE.token, { idPunt });
      if (cw && cw.id) payload.idActuacioObra = cw.id;
    }
    closeModal();
    delete window.STATE.cache.works;
    const mt = window.STATE.cache.meetings;
    if (createNewWork) {
      invalidateMeetingsCache_();
      navigate('meetings', true);
    } else if (mt && mt.reunions) {
      const r = mt.reunions.find(x => x.idReunio === idReunio);
      const pt = r && (r.punts || []).find(p => p.idPunt === idPunt);
      if (pt) {
        Object.assign(pt, payload);
        r.punts.sort((a, b) => a.ordre - b.ordre);
        recalcMeetingStats_(r);
        saveDataCache_();
        renderMeetings_(mt);
      }
    }
    showToast(t('savedOk'), 'ok');
    silentRefresh_('dashboard');
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function createConvFromSelectedTopics() {
  const ids = Array.from(document.querySelectorAll('.mt-topic-select-cb:checked')).map(cb => cb.value);
  modalNewMeeting(ids);
}

function modalNewMeeting(preselectedIds) {
  const today = new Date().toISOString().slice(0, 10);
  const mt = window.STATE.cache.meetings || {};
  const availableTopics = (mt.topics || []).filter(tp => tp.estat !== 'Resolt');
  const hasExplicit = Array.isArray(preselectedIds);
  openModal(t('newMeetingBtn'), `
    <form data-submit-call="submitNewMeeting">
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;">
        <div><label for="m-mt-data">${escapeHtml(t('dateLabel'))}</label><input id="m-mt-data" type="date" value="${today}" required></div>
        <div><label for="m-mt-tipus">${escapeHtml(t('typeLabel'))}</label><select id="m-mt-tipus"><option value="Ordinària">${escapeHtml(tVal('Ordinària'))}</option><option value="Extraordinària">${escapeHtml(tVal('Extraordinària'))}</option></select></div>
        <div><label for="m-mt-hora">${escapeHtml(t('hourLabel'))}</label><input id="m-mt-hora" value="19:00h"></div>
        <div><label for="m-mt-lloc">${escapeHtml(t('placeLabel'))}</label><input id="m-mt-lloc" value="Vestíbul / Escala"></div>
      </div>
      ${availableTopics.length > 0 ? `
        <div style="margin:6px 0 12px;">
          <label>${escapeHtml(t('importOpenTopics'))}</label>
          ${availableTopics.map(tp => {
            const checked = hasExplicit && preselectedIds.includes(tp.id);
            return `
              <label class="check-row">
                <input type="checkbox" class="m-mt-topic-cb" value="${escapeHtml(tp.id)}" data-title="${escapeHtml(tp.titol)}" data-desc="${escapeHtml(tp.detall)}" ${checked ? 'checked' : ''}>
                <span>${escapeHtml(tp.titol)} <span style="font-size:11px;color:var(--muted);">(${escapeHtml(tVal(tp.estat))})</span></span>
              </label>`;
          }).join('')}
        </div>` : ''}
      <label for="m-mt-ordre">${escapeHtml(t('agendaLabel'))}</label>
      <textarea id="m-mt-ordre" rows="4">Lectura i aprovació de l'acta anterior\nEstat de comptes i tresoreria\nPrecs i preguntes</textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`, true);
}

async function submitNewMeeting() {
  const punts = [];
  document.querySelectorAll('.m-mt-topic-cb:checked').forEach(cb => {
    punts.push({
      origenTemaId: cb.value,
      titol: cb.getAttribute('data-title'),
      descripcio: cb.getAttribute('data-desc') || '',
      requereixActuacio: true
    });
  });
  const lines = document.getElementById('m-mt-ordre').value.split('\n').map(l => l.trim()).filter(Boolean);
  lines.forEach(l => {
    const lower = l.toLowerCase();
    const isInfo = lower.includes('lectura') || lower.includes('precs') || lower.includes('ruegos');
    punts.push({ titol: l, descripcio: '', requereixActuacio: !isInfo });
  });

  const payload = {
    data: document.getElementById('m-mt-data').value,
    tipus: document.getElementById('m-mt-tipus').value,
    hora: document.getElementById('m-mt-hora').value,
    lloc: document.getElementById('m-mt-lloc').value,
    punts
  };
  setModalBusy(true);
  try {
    await callApi('saveMeeting', window.STATE.token, payload);
    closeModal();
    showToast(t('savedOk'), 'ok');
    window._mtTab = 'REUNIONS';
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalAddPoint(idReunio, isMeetingAddition) {
  openModal(isMeetingAddition ? t('addMeetingPointBtn') : t('addPoint'), `
    <form data-action="submit-add-point" data-reunio="${escapeHtml(idReunio)}" data-meeting-addition="${Boolean(isMeetingAddition)}">
      ${isMeetingAddition ? `<p style="margin-top:0;font-size:12px;color:var(--muted);">${escapeHtml(t('actaNoteHint'))}</p>` : ''}
      <label for="m-pt-titol">${escapeHtml(t('colTitle'))}</label><input id="m-pt-titol" required>
      <label for="m-pt-desc">${escapeHtml(t('detailLabel'))}</label><textarea id="m-pt-desc" rows="3"></textarea>
      <label for="m-pt-resp">${escapeHtml(t('responsibleLabel'))}</label><input id="m-pt-resp" placeholder="President / Proveïdor...">
      <label for="m-pt-work">${escapeHtml(t('linkWorkLabel'))}</label>
      <select id="m-pt-work">${workOptionsHtml_('', false)}</select>
      <label class="check-row"><input type="checkbox" id="m-pt-req" ${isMeetingAddition ? '' : 'checked'}><span>${escapeHtml(t('requiresAction'))}</span></label>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
}

async function submitAddPoint(idReunio, isMeetingAddition) {
  const payload = {
    idReunio,
    titol: document.getElementById('m-pt-titol').value,
    descripcio: document.getElementById('m-pt-desc').value,
    responsable: document.getElementById('m-pt-resp').value,
    idActuacioObra: document.getElementById('m-pt-work').value,
    requereixActuacio: document.getElementById('m-pt-req').checked,
    afegitEnReunio: Boolean(isMeetingAddition)
  };
  setModalBusy(true);
  try {
    await callApi('saveMeetingPoint', window.STATE.token, payload);
    closeModal();
    showToast(t('savedOk'), 'ok');
    delete window.STATE.cache.works;
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function runDeletePoint(idPunt) {
  openConfirmModal(t('confirmDelete'), async () => {
    try {
      await callApi('deleteMeetingPoint', window.STATE.token, idPunt);
      showToast(t('savedOk'), 'ok');
      invalidateMeetingsCache_();
      navigate('meetings', true);
    } catch (err) { onGasError(err); }
  });
}

function modalImportTopicsToMeeting(idReunio) {
  const mt = window.STATE.cache.meetings || {};
  const openTopics = (mt.topics || []).filter(tp => tp.estat === 'Obert');
  if (openTopics.length === 0) {
    showToast(t('noOpenTopics') || 'No hi ha temes oberts.', 'warn');
    return;
  }
  openModal(t('importTopicsBtn'), `
    <form data-action="submit-import-topics" data-reunio="${escapeHtml(idReunio)}">
      <div style="margin-bottom:12px;">
        ${openTopics.map(tp => `
          <label class="check-row">
            <input type="checkbox" class="m-imp-topic-cb" value="${escapeHtml(tp.id)}" data-title="${escapeHtml(tp.titol)}" data-desc="${escapeHtml(tp.detall)}" checked>
            <span>${escapeHtml(tp.titol)}</span>
          </label>`).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('importTopicsBtn'))}</button>
      </div>
    </form>`);
}

async function submitImportTopicsToMeeting(idReunio) {
  const importTopics = Array.from(document.querySelectorAll('.m-imp-topic-cb:checked')).map(cb => ({
    origenTemaId: cb.value,
    titol: cb.getAttribute('data-title'),
    descripcio: cb.getAttribute('data-desc') || ''
  }));
  if (importTopics.length === 0) {
    closeModal();
    return;
  }
  const mt = window.STATE.cache.meetings || {};
  const m = (mt.reunions || []).find(r => r.idReunio === idReunio);
  if (!m) return;
  setModalBusy(true);
  try {
    await callApi('saveMeeting', window.STATE.token, {
      idReunio,
      tipus: m.tipus,
      data: m.data,
      hora: m.hora,
      lloc: m.lloc,
      observacions: m.observacions,
      importTopics
    });
    closeModal();
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalSendConvocatoria(idReunio, isResend) {
  const mt = window.STATE.cache.meetings || {};
  const m = (mt.reunions || []).find(r => r.idReunio === idReunio);
  if (!m) return;
  const nextVer = Number(m.convocatoriaVersio || 0) + 1;
  const daysLeft = Math.ceil((new Date(`${m.data}T00:00:00`).getTime() - new Date().setHours(0, 0, 0, 0)) / 86400000);
  const dateNote = Number.isFinite(daysLeft) && daysLeft < 8
    ? `<p style="background:#fef3c7;border:1px solid #f59e0b;padding:8px 10px;border-radius:6px;font-size:13px;">${escapeHtml(t('convDaysWarn').replace('{n}', String(Math.max(daysLeft, 0))))}</p>`
    : '';
  openModal(isResend ? `${t('modifyResendConvBtn')} (v${nextVer})` : t('sendConvBtn'), `
    <form data-action="submit-send-convocatoria" data-reunio="${escapeHtml(idReunio)}">
      <p style="margin-top:0;font-size:13px;color:var(--muted);">
        ${escapeHtml(formatShortDate_(m.data))} · ${escapeHtml(tVal(m.tipus))} · ${escapeHtml(pointsLabel_((m.punts || []).length))}
      </p>
      ${dateNote}
      <p style="font-size:13px;color:var(--muted);">${escapeHtml(t('convTaulerNote'))}</p>
      ${isResend ? `
        <label for="m-conv-reason">${escapeHtml(t('changeReasonLabel'))}</label>
        <textarea id="m-conv-reason" rows="2" placeholder="Ex: Canvi d'hora o nou punt afegit..."></textarea>
      ` : ''}
      <label class="check-row" style="margin-top:8px;">
        <input type="checkbox" id="m-conv-email" checked>
        <span>${escapeHtml(t('sendEmailCheck'))}</span>
      </label>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(isResend ? `${t('modifyResendConvBtn')} (v${nextVer})` : t('sendConvBtn'))}</button>
      </div>
    </form>`);
}

async function submitSendConvocatoria(idReunio) {
  const reasonEl = document.getElementById('m-conv-reason');
  const motiuCanvi = reasonEl ? reasonEl.value.trim() : '';
  const sendEmail = document.getElementById('m-conv-email').checked;
  setModalBusy(true);
  try {
    const res = await callApi('sendConvocatoria', window.STATE.token, { idReunio, motiuCanvi, sendEmail });
    closeModal();
    if (res && res.email && res.email.sent) {
      showToast(`${t('convCreated')} · ${t('emailSentOk')}`, 'ok');
    } else if (res && res.email && res.email.error === 'GMAIL_SCOPE_MISSING') {
      showToast(t('emailScopeMissingWarn'), 'warn');
    } else {
      showToast(t('convCreated'), 'ok');
    }
    if (res && res.doc && res.doc.url) {
      openGeneratedDocModal(t('convCreated'), res.doc.url, res.doc.name);
    }
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

async function runValidateConvocatoria(btn, idReunio) {
  if (btn) btn.disabled = true;
  try {
    await callApi('validateConvocatoria', window.STATE.token, idReunio);
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    if (btn) btn.disabled = false;
    onGasError(err);
  }
}

async function runReopenConvocatoria(btn, idReunio) {
  if (btn) btn.disabled = true;
  try {
    await callApi('reopenConvocatoriaForEdit', window.STATE.token, idReunio);
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    if (btn) btn.disabled = false;
    onGasError(err);
  }
}

function openMeetingRoom(idReunio) {
  window._activeMeetingRoomId = idReunio;
  if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);
}

function closeMeetingRoom() {
  window._activeMeetingRoomId = null;
  if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);
}

function renderMeetingRoomView_(res, m) {
  const owners = res.owners || [];
  const savedAttMap = {};
  (m.assistentsDetall || []).forEach(a => { savedAttMap[a.pis] = a; });

  const renderAttendanceRow = (o) => {
    const prev = savedAttMap[o.pis] || { estat: 'Present', representatPer: '' };
    const noVote = o.alCorrent === false;
    return `
      <div class="mr-att-row" data-sensevot="${noVote ? '1' : ''}" data-pis="${escapeHtml(o.pis)}" data-nom="${escapeHtml(o.nom)}" style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:6px 10px;border:1px solid var(--border);border-radius:8px;">
        <div style="font-size:13px;"><strong>${escapeHtml(o.pis)}</strong> ${o.nom ? `· ${escapeHtml(o.nom)}` : ''} ${noVote ? `<span class="badge badge-danger" title="${escapeHtml(t('alCorrentNo'))}">${escapeHtml(t('noVoteBadge'))}</span>` : ''}</div>
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <select class="mr-att-status" data-change-call="updateQuorumCounter_" style="width:auto;margin:0;padding:4px 8px;font-size:12px;">
            <option value="Present" ${prev.estat === 'Present' ? 'selected' : ''}>${escapeHtml(t('presentLabel'))}</option>
            <option value="Representat" ${prev.estat === 'Representat' ? 'selected' : ''}>${escapeHtml(t('representedLabel'))}</option>
            <option value="Absent" ${prev.estat === 'Absent' ? 'selected' : ''}>${escapeHtml(t('absentLabel'))}</option>
          </select>
          <input class="mr-att-rep" value="${escapeHtml(prev.representatPer || '')}" placeholder="${escapeHtml(t('representedByPlaceholder'))}" style="width:140px;margin:0;padding:4px 8px;font-size:12px;">
        </div>
      </div>`;
  };

  const punts = m.punts || [];
  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('meetingRoomTitle'))}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
      <button type="button" class="btn btn-sm" data-call="closeMeetingRoom">${icon('chevron-left')} ${escapeHtml(t('backToListBtn'))}</button>
      <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
        ${meetingStatusBadge_(m.estat)}
        ${m.docConvUrl ? `<a class="btn btn-sm" href="${escapeHtml(safeUrl_(m.docConvUrl))}" target="_blank" rel="noopener">${icon('file')} ${escapeHtml(t('viewConvDoc'))} ${icon('external-link')}</a>` : ''}
      </div>
    </div>

    <div class="card">
      <h3 style="margin-top:0;">${icon('meetings')} ${escapeHtml(formatShortDate_(m.data))} · ${escapeHtml(tVal(m.tipus))}</h3>
      <div style="font-size:13px;color:var(--muted);">${escapeHtml(m.hora || '-')} · ${escapeHtml(m.lloc || '-')}</div>
    </div>

    <form id="mr-form" data-action="submit-finalize-meeting" data-reunio="${escapeHtml(m.idReunio)}" data-input-call="saveRoomDraft_" data-change-call="saveRoomDraft_">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h3 style="margin:0;">1. ${escapeHtml(t('attendanceQuorum'))}</h3>
          <span id="mr-quorum-badge" class="badge badge-info"></span>
        </div>
        ${owners.length > 0 ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px;">
            ${owners.map(renderAttendanceRow).join('')}
          </div>` : `
          <label for="mr-att-text">${escapeHtml(t('attendeesLabel'))}</label>
          <input id="mr-att-text" value="${escapeHtml(m.assistents || '')}" placeholder="Pisos assistents...">`}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h3 style="margin:0;">2. ${escapeHtml(t('meetingAgendaTitle'))} (${punts.length})</h3>
          <button type="button" class="btn btn-sm" data-action="modal-add-point" data-reunio="${escapeHtml(m.idReunio)}" data-meeting-addition="true">${icon('plus')} ${escapeHtml(t('addMeetingPointBtn'))}</button>
        </div>
        <div class="point-list">
          ${punts.map(pt => `
            <div class="point-card mr-point-card" data-punt-id="${escapeHtml(pt.idPunt)}">
              <div class="point-card-header">
                <div class="point-card-title">${pt.ordre}. ${escapeHtml(pt.titol)} ${pt.afegitEnReunio ? `<span class="badge badge-info">${escapeHtml(t('addedInMeetingBadge'))}</span>` : ''}</div>
                <button type="button" class="btn btn-sm" data-ent-type="Punt_Reunio" data-ent-id="${escapeHtml(pt.idPunt)}" data-ent-title="${escapeHtml(pt.titol)}" data-call="modalEntityDocs" data-args='["$ds.entType","$ds.entId","$ds.entTitle"]'>
                  ${icon('paperclip')} (${(pt.docs || []).length})
                </button>
              </div>
              ${pt.descripcio ? `<div class="point-card-desc">${escapeHtml(pt.descripcio)}</div>` : ''}
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;margin-top:6px;">
                <div>
                  <label>${escapeHtml(t('decisionLabel'))}</label>
                  <select class="mr-dec">
                    <option value="Pendent" ${pt.decisio === 'Pendent' ? 'selected' : ''}>${escapeHtml(t('pendingLabel'))}</option>
                    <option value="Aprovat" ${pt.decisio === 'Aprovat' ? 'selected' : ''}>${escapeHtml(t('approvedLabel'))}</option>
                    <option value="No aprovat" ${pt.decisio === 'No aprovat' ? 'selected' : ''}>${escapeHtml(t('notApprovedLabel'))}</option>
                    <option value="Ajornat" ${pt.decisio === 'Ajornat' ? 'selected' : ''}>${escapeHtml(t('deferredLabel'))}</option>
                    <option value="Informatiu" ${pt.decisio === 'Informatiu' ? 'selected' : ''}>${escapeHtml(t('infoOnlyLabel'))}</option>
                  </select>
                </div>
                <div>
                  <label>${escapeHtml(t('responsibleLabel'))}</label>
                  <input class="mr-resp" value="${escapeHtml(pt.responsable || '')}" placeholder="President / Secretari">
                </div>
                <div>
                  <label>${escapeHtml(t('dueDateLabel'))}</label>
                  <input type="date" class="mr-limit" value="${escapeHtml(pt.dataLimit || '')}">
                </div>
              </div>
              <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:6px;">
                <div><label>${escapeHtml(t('votesFavor'))}</label><input type="number" min="0" class="mr-vf" value="${pt.votsFavor ?? ''}"></div>
                <div><label>${escapeHtml(t('votesAgainst'))}</label><input type="number" min="0" class="mr-vc" value="${pt.votsContra ?? ''}"></div>
                <div><label>${escapeHtml(t('votesAbstain'))}</label><input type="number" min="0" class="mr-va" value="${pt.abstencions ?? ''}"></div>
              </div>
              <label>${escapeHtml(t('agreementDetailLabel'))}</label>
              <textarea class="mr-acord" rows="2">${escapeHtml(pt.detallAcord || '')}</textarea>
              <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;align-items:center;">
                <div>
                  <label>${escapeHtml(t('linkWorkLabel'))}</label>
                  <select class="mr-work">${workOptionsHtml_(pt.idActuacioObra || '', false)}</select>
                </div>
                <label class="check-row" style="margin-top:16px;"><input type="checkbox" class="mr-req" ${pt.requereixActuacio ? 'checked' : ''}><span>${escapeHtml(t('requiresAction'))}</span></label>
              </div>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <h3 style="margin-top:0;">3. ${escapeHtml(t('finalizeMeetingBtn'))}</h3>
        <label for="mr-obs">${escapeHtml(t('observationsLabel') || 'Observacions')}</label>
        <textarea id="mr-obs" rows="2">${escapeHtml(m.observacions || '')}</textarea>
        <label class="check-row"><input type="checkbox" id="mr-reopen-def" checked><span>${escapeHtml(t('reopenDeferredCheck'))}</span></label>
        <label class="check-row"><input type="checkbox" id="mr-approve-now" data-change-call="syncRoomEmailCheck_"><span>${escapeHtml(t('approveImmediatelyCheck'))}</span></label>
        <label class="check-row"><input type="checkbox" id="mr-send-email"><span>${escapeHtml(t('sendEmailCheck'))}</span></label>
        <p id="mr-email-hint" style="margin:2px 0 0 26px;font-size:12px;color:var(--muted);">${escapeHtml(t('emailOnlyFinalActaHint'))}</p>
        <p style="margin:10px 0 0;font-size:12px;color:var(--muted);">${icon('check')} ${escapeHtml(t('roomAutosaveHint'))}</p>
        <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
          <button type="button" class="btn" data-call="closeMeetingRoom">${escapeHtml(t('cancel'))}</button>
          <button type="submit" id="mr-submit-btn" class="btn btn-primary">${icon('check-circle')} ${escapeHtml(t('finalizeMeetingBtn'))}</button>
        </div>
      </div>
    </form>`;

  restoreRoomDraft_(m.idReunio);
  syncRoomEmailCheck_();
  updateQuorumCounter_();
}

// Esborrany local de la reunió: el que s'apunta durant la reunió es desa en aquest dispositiu
// a cada canvi, i es recupera si la pantalla es torna a dibuixar (p. ex. en afegir un punt) o si es tanca.
function roomDraftKey_(idReunio) {
  return `mr-draft-${idReunio}`;
}

function saveRoomDraft_() {
  const form = document.getElementById('mr-form');
  if (!form) return;
  const draft = { att: {}, punts: {} };
  form.querySelectorAll('.mr-att-row').forEach(row => {
    draft.att[row.getAttribute('data-pis')] = {
      estat: row.querySelector('.mr-att-status').value,
      rep: row.querySelector('.mr-att-rep').value
    };
  });
  const attText = document.getElementById('mr-att-text');
  if (attText) draft.attText = attText.value;
  form.querySelectorAll('.mr-point-card').forEach(card => {
    draft.punts[card.getAttribute('data-punt-id')] = {
      dec: card.querySelector('.mr-dec').value,
      resp: card.querySelector('.mr-resp').value,
      limit: card.querySelector('.mr-limit').value,
      vf: card.querySelector('.mr-vf').value,
      vc: card.querySelector('.mr-vc').value,
      va: card.querySelector('.mr-va').value,
      acord: card.querySelector('.mr-acord').value,
      work: card.querySelector('.mr-work').value,
      req: card.querySelector('.mr-req').checked
    };
  });
  draft.obs = document.getElementById('mr-obs').value;
  draft.reopenDef = document.getElementById('mr-reopen-def').checked;
  draft.approveNow = document.getElementById('mr-approve-now').checked;
  draft.sendEmail = document.getElementById('mr-send-email').checked;
  try { localStorage.setItem(roomDraftKey_(form.getAttribute('data-reunio')), JSON.stringify(draft)); } catch (e) { /* sense espai: no es desa */ }
}

function restoreRoomDraft_(idReunio) {
  let draft = null;
  try { draft = JSON.parse(localStorage.getItem(roomDraftKey_(idReunio)) || 'null'); } catch (e) { draft = null; }
  if (!draft) return;
  const setVal = (el, v) => { if (el && v !== undefined && v !== null) el.value = v; };
  document.querySelectorAll('#mr-form .mr-att-row').forEach(row => {
    const a = draft.att && draft.att[row.getAttribute('data-pis')];
    if (!a) return;
    setVal(row.querySelector('.mr-att-status'), a.estat);
    setVal(row.querySelector('.mr-att-rep'), a.rep);
  });
  setVal(document.getElementById('mr-att-text'), draft.attText);
  document.querySelectorAll('#mr-form .mr-point-card').forEach(card => {
    const d = draft.punts && draft.punts[card.getAttribute('data-punt-id')];
    if (!d) return;
    setVal(card.querySelector('.mr-dec'), d.dec);
    setVal(card.querySelector('.mr-resp'), d.resp);
    setVal(card.querySelector('.mr-limit'), d.limit);
    setVal(card.querySelector('.mr-vf'), d.vf);
    setVal(card.querySelector('.mr-vc'), d.vc);
    setVal(card.querySelector('.mr-va'), d.va);
    setVal(card.querySelector('.mr-acord'), d.acord);
    setVal(card.querySelector('.mr-work'), d.work);
    card.querySelector('.mr-req').checked = Boolean(d.req);
  });
  setVal(document.getElementById('mr-obs'), draft.obs);
  if (draft.reopenDef !== undefined) document.getElementById('mr-reopen-def').checked = Boolean(draft.reopenDef);
  if (draft.approveNow !== undefined) document.getElementById('mr-approve-now').checked = Boolean(draft.approveNow);
  if (draft.sendEmail !== undefined) document.getElementById('mr-send-email').checked = Boolean(draft.sendEmail);
}

function clearRoomDraft_(idReunio) {
  try { localStorage.removeItem(roomDraftKey_(idReunio)); } catch (e) { /* res */ }
}

// El correu només s'envia amb l'Acta definitiva: si no està marcada, la casella de correu queda desactivada.
function syncRoomEmailCheck_() {
  const approve = document.getElementById('mr-approve-now');
  const email = document.getElementById('mr-send-email');
  const hint = document.getElementById('mr-email-hint');
  if (!approve || !email) return;
  email.disabled = !approve.checked;
  if (!approve.checked) email.checked = false;
  if (hint) hint.style.display = approve.checked ? 'none' : '';
}

function updateQuorumCounter_() {
  const badge = document.getElementById('mr-quorum-badge');
  if (!badge) return;
  const rows = document.querySelectorAll('.mr-att-row');
  let pres = 0, rep = 0;
  rows.forEach(r => {
    const st = r.querySelector('.mr-att-status').value;
    if (st === 'Present') pres++;
    else if (st === 'Representat') rep++;
  });
  badge.textContent = `${t('quorumSummary')}: ${pres + rep}/${rows.length} (${pres} ${t('presentLabel')}, ${rep} ${t('representedLabel')})`;
}

async function submitFinalizeMeeting(idReunio) {
  const btn = document.getElementById('mr-submit-btn');
  if (btn) btn.disabled = true;

  const attRows = Array.from(document.querySelectorAll('.mr-att-row'));
  let assistents = '';
  let assistentsDetall = [];
  if (attRows.length > 0) {
    assistentsDetall = attRows.map(r => ({
      pis: r.getAttribute('data-pis'),
      nom: r.getAttribute('data-nom'),
      estat: r.querySelector('.mr-att-status').value,
      representatPer: r.querySelector('.mr-att-rep').value.trim(),
      senseVot: r.getAttribute('data-sensevot') === '1'
    }));
    const activeAtt = assistentsDetall.filter(a => a.estat !== 'Absent');
    assistents = activeAtt.map(a => a.estat === 'Representat' && a.representatPer ? `${a.pis} (rep. ${a.representatPer})` : a.pis).join(', ');
  } else {
    const txt = document.getElementById('mr-att-text');
    assistents = txt ? txt.value.trim() : '';
  }

  const decisions = Array.from(document.querySelectorAll('.mr-point-card')).map(card => {
    const vf = card.querySelector('.mr-vf').value;
    const vc = card.querySelector('.mr-vc').value;
    const va = card.querySelector('.mr-va').value;
    return {
      idPunt: card.getAttribute('data-punt-id'),
      decisio: card.querySelector('.mr-dec').value,
      responsable: card.querySelector('.mr-resp').value,
      dataLimit: card.querySelector('.mr-limit').value || null,
      detallAcord: card.querySelector('.mr-acord').value,
      idActuacioObra: card.querySelector('.mr-work').value,
      requereixActuacio: card.querySelector('.mr-req').checked,
      votsFavor: vf !== '' ? Number(vf) : null,
      votsContra: vc !== '' ? Number(vc) : null,
      abstencions: va !== '' ? Number(va) : null
    };
  });

  try {
    const res = await callApi('finalizeMeetingAndGenerateActa', window.STATE.token, {
      idReunio,
      assistents,
      assistentsDetall,
      observacions: document.getElementById('mr-obs').value,
      decisions,
      reopenDeferredTopics: document.getElementById('mr-reopen-def').checked,
      approveImmediately: document.getElementById('mr-approve-now').checked,
      sendEmail: document.getElementById('mr-send-email').checked
    });
    clearRoomDraft_(idReunio);
    window._activeMeetingRoomId = null;
    window._mtTab = 'REUNIONS';
    window._focusMeetingId = idReunio;
    showToast(t('actaCreated'), 'ok');
    if (res && res.email && res.email.error === 'GMAIL_SCOPE_MISSING') {
      showToast(t('emailScopeMissingWarn'), 'warn');
    }
    if (res && res.doc && res.doc.url) {
      openGeneratedDocModal(t('actaCreated'), res.doc.url, res.doc.name);
    }
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    if (btn) btn.disabled = false;
    onGasError(err);
  }
}

async function runGenerateConvocatoria(btn, idReunio) {
  modalSendConvocatoria(idReunio, false);
}

function modalVotePoints(idReunio) {
  const reunions = (window.STATE.cache.meetings && window.STATE.cache.meetings.reunions) || [];
  const meeting = reunions.find(r => r.idReunio === idReunio);
  if (!meeting) return;

  openModal(t('votePoints'), `
    <form data-action="submit-vote-points" data-reunio="${escapeHtml(idReunio)}">
      <div class="point-list">
        ${(meeting.punts || []).map(pt => `
          <div class="point-card" data-punt-id="${escapeHtml(pt.idPunt)}">
            <div class="point-card-title">${pt.ordre}. ${escapeHtml(pt.titol)}</div>
            <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px;">
              <div>
                <label>${escapeHtml(t('decisionLabel'))}</label>
                <select class="vp-dec">
                  <option value="Pendent" ${pt.decisio === 'Pendent' ? 'selected' : ''}>${escapeHtml(t('pendingLabel'))}</option>
                  <option value="Aprovat" ${pt.decisio === 'Aprovat' ? 'selected' : ''}>${escapeHtml(t('approvedLabel'))}</option>
                  <option value="No aprovat" ${pt.decisio === 'No aprovat' ? 'selected' : ''}>${escapeHtml(t('notApprovedLabel'))}</option>
                  <option value="Ajornat" ${pt.decisio === 'Ajornat' ? 'selected' : ''}>${escapeHtml(t('deferredLabel'))}</option>
                </select>
              </div>
              <div>
                <label>${escapeHtml(t('responsibleLabel'))}</label>
                <input class="vp-resp" value="${escapeHtml(pt.responsable || '')}" placeholder="President / Secretari">
              </div>
            </div>
            <label>${escapeHtml(t('agreementDetailLabel'))}</label>
            <textarea class="vp-acord" rows="2">${escapeHtml(pt.detallAcord || '')}</textarea>
            <label>${escapeHtml(t('linkWorkLabel'))}</label>
            <select class="vp-work">${workOptionsHtml_(pt.idActuacioObra || '', false)}</select>
            <label class="check-row"><input type="checkbox" class="vp-req" ${pt.requereixActuacio ? 'checked' : ''}><span>${escapeHtml(t('requiresAction'))}</span></label>
          </div>
        `).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`, true);
}

async function submitVotePoints() {
  const cards = document.querySelectorAll('#modal-body .point-card[data-punt-id]');
  const decisions = Array.from(cards).map(card => ({
    idPunt: card.getAttribute('data-punt-id'),
    decisio: card.querySelector('.vp-dec').value,
    responsable: card.querySelector('.vp-resp').value,
    detallAcord: card.querySelector('.vp-acord').value,
    idActuacioObra: card.querySelector('.vp-work').value,
    requereixActuacio: card.querySelector('.vp-req').checked
  }));
  setModalBusy(true);
  try {
    await callApi('updatePointDecisionsBatch', window.STATE.token, decisions);
    closeModal();
    showToast(t('savedOk'), 'ok');
    delete window.STATE.cache.works;
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalTransferActa(idReunio) {
  const reunions = (window.STATE.cache.meetings && window.STATE.cache.meetings.reunions) || [];
  const meeting = reunions.find(r => r.idReunio === idReunio);
  if (!meeting) return;
  const approved = (meeting.punts || []).filter(p => p.decisio === 'Aprovat').length;
  const notApproved = (meeting.punts || []).filter(p => p.decisio === 'No aprovat' || p.decisio === 'Ajornat').length;

  openModal(t('transferToActa'), `
    <form data-action="submit-transfer-acta" data-reunio="${escapeHtml(idReunio)}">
      <p style="margin-top:0;font-size:13px;color:var(--muted);">${escapeHtml(t('confirmTransferActa'))}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
        <span class="badge badge-ok">${escapeHtml(t('approvedLabel'))}: ${approved}</span>
        <span class="badge badge-danger">${escapeHtml(t('notApprovedLabel'))} / ${escapeHtml(t('deferredLabel'))}: ${notApproved}</span>
      </div>
      <label for="m-tr-ass">${escapeHtml(t('attendeesLabel'))}</label>
      <input id="m-tr-ass" value="${escapeHtml(meeting.assistents || '')}" placeholder="Pisos assistents..." required>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('transferToActa'))}</button>
      </div>
    </form>`);
}

async function submitTransferActa(idReunio) {
  const assistents = document.getElementById('m-tr-ass').value;
  setModalBusy(true);
  try {
    const res = await callApi('transferConvocatoriaToActa', window.STATE.token, { idReunio, assistents });
    closeModal();
    showToast(t('actaCreated'), 'ok');
    if (res && res.url) {
      openGeneratedDocModal(t('actaCreated'), res.url, res.name);
    }
    window._mtTab = 'REUNIONS';
    invalidateMeetingsCache_();
    silentRefresh_('meetings');
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function runApproveActa(btn, idReunio) {
  openConfirmModal(t('confirmApproveActa'), async () => {
    if (btn) btn.disabled = true;
    try {
      const res = await callApi('approveActa', window.STATE.token, idReunio, true);
      if (res && res.email && res.email.sent) {
        showToast(`${t('savedOk')} · ${t('emailSentOk')}`, 'ok');
      } else if (res && res.email && res.email.error === 'GMAIL_SCOPE_MISSING') {
        showToast(t('emailScopeMissingWarn'), 'warn');
      } else {
        showToast(t('savedOk'), 'ok');
      }
      if (res && res.doc && res.doc.url) {
        openGeneratedDocModal(t('actaCreated'), res.doc.url, res.doc.name);
      }
      invalidateMeetingsCache_();
      navigate('meetings', true);
    } catch (err) {
      if (btn) btn.disabled = false;
      onGasError(err);
    }
  }, false);
}

async function runStartMeeting(btn, idReunio) {
  if (btn) btn.disabled = true;
  try {
    const mt = window.STATE.cache.meetings || {};
    const m = (mt.reunions || []).find(r => r.idReunio === idReunio);
    if (!m || m.estat === 'Convocada') await callApi('activateMeeting', window.STATE.token, idReunio);
    invalidateMeetingsCache_();
    window._activeMeetingRoomId = idReunio;
    navigate('meetings', true);
  } catch (err) {
    if (btn) btn.disabled = false;
    showToast(tErr(err.message), 'error');
  }
}

function runCloseMeeting(btn, idReunio) {
  openConfirmModal(t('closeMeetingConfirm'), async () => {
    try {
      await callApi('closeMeeting', window.STATE.token, idReunio);
      showToast(t('meetingClosedOk'), 'ok');
      invalidateMeetingsCache_();
      navigate('meetings', true);
    } catch (err) {
      showToast(tErr(err.message), 'error');
    }
  }, false);
}

function modalWontDo(idPunt) {
  openModal(t('wontDoTitle'), `
    <form data-action="submit-wont-do" data-punt="${escapeHtml(idPunt)}">
      <label>${escapeHtml(t('wontDoReasonLabel'))}</label>
      <textarea id="m-wd-reason" rows="3" required></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
}

async function submitWontDo(idPunt) {
  const motiu = (document.getElementById('m-wd-reason').value || '').trim();
  if (!motiu) { showModalError(tErr('REASON_REQUIRED')); return; }
  setModalBusy(true);
  try {
    await callApi('updatePointExecution', window.STATE.token, { idPunt, estatExecucio: 'No fet', motiu });
    closeModal();
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalDiscardTopic(id) {
  openModal(t('discardTopicTitle'), `
    <form data-action="submit-discard-topic" data-id="${escapeHtml(id)}">
      <label>${escapeHtml(t('discardReasonLabel'))}</label>
      <textarea id="m-dt-reason" rows="3" required></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('discardTopicBtn'))}</button>
      </div>
    </form>`);
}

async function submitDiscardTopic(id) {
  const motiu = (document.getElementById('m-dt-reason').value || '').trim();
  if (!motiu) { showModalError(tErr('REASON_REQUIRED')); return; }
  setModalBusy(true);
  try {
    await callApi('discardTopic', window.STATE.token, { id, motiu });
    closeModal();
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    navigate('meetings', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

async function togglePointDone(btn, idPunt, nextStatus) {
  const mt = window.STATE.cache.meetings;
  if (mt && Array.isArray(mt.reunions)) {
    const todayIso = new Date().toISOString().slice(0, 10);
    mt.reunions.forEach(r => {
      (r.punts || []).forEach(p => {
        if (p.idPunt === idPunt) {
          p.estatExecucio = nextStatus;
          p.motiuNoFet = '';
          p.dataCompliment = nextStatus === 'Fet' ? todayIso : '';
        }
      });
      recalcMeetingStats_(r);
    });
    delete mt.globalCompliance;
    saveDataCache_();
    delete window.STATE.cache.dashboard;
    renderMeetings_(mt);
  } else if (btn) {
    btn.disabled = true;
  }

  try {
    await callApi('updatePointExecution', window.STATE.token, { idPunt, estatExecucio: nextStatus });
    showToast(t('savedOk'), 'ok');
    silentRefresh_('dashboard');
  } catch (err) {
    delete window.STATE.cache.meetings;
    onGasError(err);
  }
}

function modalEntityDocs(tipusEntitat, idEntitat, title) {
  const mt = window.STATE.cache.meetings || {};
  const wk = window.STATE.cache.works || {};
  const isBoard = (window.STATE.session && window.STATE.session.isBoard) || mt.isBoard || wk.isBoard;
  const allDocs = (mt.documents || []).concat(wk.documents || []);
  const seen = {};
  const docs = allDocs.filter(d => {
    if (d.tipusEntitat !== tipusEntitat || d.idEntitat !== idEntitat) return false;
    if (seen[d.idRelacio]) return false;
    seen[d.idRelacio] = true;
    return true;
  });
  const movs = mt.recentMovements || [];

  const canUpload = isBoard || tipusEntitat === 'Tema_Pendent';

  openModal(`${t('linkDocTitle')} · ${title}`, `
    <div>
      ${docs.length === 0 ? `<div class="empty-state" style="margin-bottom:14px;">${escapeHtml(t('noDocsLinked'))}</div>` : `
        <div class="point-list" style="margin-bottom:16px;">
          ${docs.map(d => `
            <div class="point-card" style="padding:10px 12px;">
              <div class="point-card-header">
                <div>
                  <span class="badge">${escapeHtml(tVal(d.tipusDoc))}</span>
                  <strong style="margin-left:6px;">${escapeHtml(d.nomDoc)}</strong>
                </div>
                <div style="display:flex;gap:6px;">
                  ${d.url ? `<a class="btn btn-sm btn-icon" href="${escapeHtml(safeUrl_(d.url))}" target="_blank" rel="noopener" aria-label="${escapeHtml(t('openDocBtn'))}">${icon('external-link')}</a>` : ''}
                  ${isBoard ? `<button type="button" class="btn btn-sm btn-icon" data-rel-id="${escapeHtml(d.idRelacio)}" data-ent-type="${escapeHtml(tipusEntitat)}" data-ent-id="${escapeHtml(idEntitat)}" data-ent-title="${escapeHtml(title)}" data-call="runDeleteEntityDoc" data-args='["$ds.relId","$ds.entType","$ds.entId","$ds.entTitle"]' aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button>` : ''}
                </div>
              </div>
              ${d.idMovimentBanc ? `<div style="font-size:12px;color:var(--muted);">Moviment: ${escapeHtml(d.idMovimentBanc)}</div>` : ''}
            </div>
          `).join('')}
        </div>`}
      ${canUpload ? `
        <form data-action="submit-link-doc" data-ent-type="${escapeHtml(tipusEntitat)}" data-ent-id="${escapeHtml(idEntitat)}" data-ent-title="${escapeHtml(title)}">
          <label for="m-doc-type">${escapeHtml(t('docTypeLabel'))}</label>
          <select id="m-doc-type">
            <option value="Pressupost">${escapeHtml(tVal('Pressupost'))}</option>
            <option value="Factura">${escapeHtml(tVal('Factura'))}</option>
            <option value="Contracte">${escapeHtml(tVal('Contracte'))}</option>
            <option value="Foto">${escapeHtml(tVal('Foto'))}</option>
            <option value="Certificat">${escapeHtml(tVal('Certificat'))}</option>
            <option value="Moviment_Banc">${escapeHtml(tVal('Moviment bancari'))}</option>
            <option value="Altre">${escapeHtml(tVal('Altre'))}</option>
          </select>
          <label for="m-doc-file">${escapeHtml(t('uploadToDriveBtn'))}</label>
          <input id="m-doc-file" type="file" data-change-call="onDocFilePicked_" data-args='["$el"]'>
          <label for="m-doc-name">${escapeHtml(t('docNameLabel'))}</label>
          <input id="m-doc-name" required placeholder="Ex: Pressupost ascensor">
          <label for="m-doc-url">${escapeHtml(t('docUrlLabel'))}</label>
          <input id="m-doc-url" type="url" placeholder="https://drive.google.com/... (opcional si puges arxiu)">
          <label for="m-doc-mov">${escapeHtml(t('bankMovLabel'))}</label>
          <select id="m-doc-mov">
            <option value="">--</option>
            ${movs.map(m => `<option value="${escapeHtml(m.idHash)}">${escapeHtml(formatShortDate_(m.data))} · ${escapeHtml(m.concepte)} (${escapeHtml(formatEur(m.import))})</option>`).join('')}
          </select>
          <div style="display:flex;gap:8px;justify-content:flex-end;">
            <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
            <button type="submit" class="btn btn-primary">${escapeHtml(t('addDocBtn'))}</button>
          </div>
        </form>` : `<div style="display:flex;justify-content:flex-end;"><button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button></div>`}
    </div>`, true);
}

async function submitLinkDoc(tipusEntitat, idEntitat, title) {
  const fileInput = document.getElementById('m-doc-file');
  const file = fileInput && fileInput.files && fileInput.files[0];
  const tipusDoc = document.getElementById('m-doc-type').value;
  const nomDoc = document.getElementById('m-doc-name').value;
  const urlVal = document.getElementById('m-doc-url').value;
  const idMovimentBanc = document.getElementById('m-doc-mov').value;

  setModalBusy(true);
  try {
    if (file) {
      showToast(t('uploadingToDrive'));
      const base64Data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('No s\'ha pogut llegir l\'arxiu.'));
        reader.readAsDataURL(file);
      });
      await callApi('uploadAttachmentToDrive', window.STATE.token, {
        fileName: nomDoc || file.name,
        base64Data,
        mimeType: file.type || 'application/octet-stream',
        tipusEntitat,
        idEntitat,
        tipusDoc
      });
    } else {
      await callApi('linkDocumentToEntity', window.STATE.token, {
        tipusEntitat,
        idEntitat,
        tipusDoc,
        nomDoc,
        url: urlVal,
        idMovimentBanc
      });
    }
    showToast(t('savedOk'), 'ok');
    invalidateMeetingsCache_();
    if (window.STATE.activeNav === 'works') await loadWorks();
    else await loadMeetings();
    modalEntityDocs(tipusEntitat, idEntitat, title);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function runDeleteEntityDoc(idRelacio, tipusEntitat, idEntitat, title) {
  openConfirmModal(t('confirmDelete'), async () => {
    try {
      await callApi('deleteEntityDocument', window.STATE.token, idRelacio);
      showToast(t('savedOk'), 'ok');
      invalidateMeetingsCache_();
      if (window.STATE.activeNav === 'works') await loadWorks();
      else await loadMeetings();
      modalEntityDocs(tipusEntitat, idEntitat, title);
    } catch (err) { onGasError(err); }
  });
}



// Accions de Reunions (cridades des de data-call / data-input-call / data-change-call; vegeu app.js)
function onDocsSearchInput_(el) { window._docsSearch = el.value; renderMeetings_(window.STATE.cache.meetings); }
function onDocsYearChange_(el) { window._docsYear = el.value; renderMeetings_(window.STATE.cache.meetings); }
function onDocFilePicked_(el) {
  const nameInput = document.getElementById('m-doc-name');
  if (el.files[0] && nameInput && !nameInput.value) nameInput.value = el.files[0].name;
}
