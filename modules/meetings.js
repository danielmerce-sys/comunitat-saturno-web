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
  'celebrate-meeting': (el) => celebrateMeeting(el.dataset.reunio),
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
  'focus-followup': (el) => focusFollowUp(el.dataset.punt),
  'focus-followup-pending': (el) => focusFollowUp(el.dataset.punt, 'PENDING'),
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

/** Punts aprovats amb actuació encara sense resoldre («No fet» només compta com a resolt si té motiu). */
function pendingFollowUps_(r) {
  return (r.punts || []).filter(p => p.decisio === 'Aprovat' && p.requereixActuacio &&
    !(p.estatExecucio === 'Fet' || (p.estatExecucio === 'No fet' && String(p.motiuNoFet || '').trim())));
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
  if (window._mobileMeeting) {
    if (window._mobileMeeting.live) renderMeetingMobile_(); else mmReload_();
    return;
  }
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
    <div class="point-card" data-pt="${escapeHtml(pt.idPunt)}" ${canReorder ? `data-punt-id="${escapeHtml(pt.idPunt)}" draggable="true"` : ''}>
      ${opts.showMeeting ? `<div class="point-card-meta" style="margin-bottom:4px;"><button type="button" class="btn btn-sm" style="padding:2px 8px;font-size:12px;" data-action="focus-meeting" data-id="${escapeHtml(r.idReunio)}">${icon('meetings')} ${escapeHtml(t('meetingOfLabel'))} ${escapeHtml(formatShortDate_(r.data))}</button></div>` : ''}
      <div class="point-card-header">
        <div class="point-card-title">${canReorder ? `<span class="md-drag-handle" title="${escapeHtml(t('dragHandleTitle'))}">⋮⋮</span>` : ''}${opts.showMeeting ? '' : `${pt.ordre}. `}${escapeHtml(pt.titol)} ${pt.afegitEnReunio ? `<span class="badge badge-info">${escapeHtml(t('addedInMeetingBadge'))}</span>` : ''}</div>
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
        ${!opts.showMeeting && isApprovedActa && pt.decisio === 'Aprovat' && pt.requereixActuacio ? `<button type="button" class="btn btn-sm" data-action="focus-followup" data-punt="${escapeHtml(pt.idPunt)}">${icon('works')} ${escapeHtml(t('viewFollowUpBtn'))}</button>` : ''}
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

  // Caixa «Estàs aquí»: on és la reunió i, per a la Junta, UNA sola acció principal.
  const nextStepHtml_ = (r, moreHtml) => {
    const stage = meetingStage_(r.estat);
    const id = escapeHtml(r.idReunio);
    let here = '';
    let text = '';
    let btn = '';
    const inProgress = r.estat === 'En_Curs';
    if (stage === 0) {
      here = t('hereDraft'); text = t('nextStepDraft');
      btn = `<button type="button" class="btn btn-primary btn-block" data-action="modal-send-convocatoria" data-reunio="${id}" data-resend="false">${icon('file')} ${escapeHtml(t('sendConvBtn'))}</button>`;
    } else if (stage === 1) {
      here = inProgress ? t('hereInProgress') : t('hereCalled');
      text = inProgress ? t('nextStepInProgress') : t('nextStepCalled');
      btn = `<button type="button" class="btn btn-primary btn-block" data-action="${inProgress ? 'celebrate-meeting' : 'start-meeting'}" data-reunio="${id}">${icon('meetings')} ${escapeHtml(t('celebrateMeetingBtn'))}</button>`;
    } else if (stage === 2) {
      here = t('hereActaDraft'); text = t('nextStepActaDraft');
      btn = `<button type="button" class="btn btn-primary btn-block" data-action="approve-acta" data-reunio="${id}">${icon('lock')} ${escapeHtml(t('approveAndSendActaBtn'))}</button>`;
    } else if (r.estat === 'Acta_Aprovada') {
      // Es pot tancar només amb tot resolt (mateixa regla que fl_close_meeting al servidor).
      const pending = pendingFollowUps_(r);
      if (pending.length) {
        here = t('hereFollowUp'); text = t('nextStepFollowUp').replace('{n}', pending.length);
        btn = `<button type="button" class="btn btn-primary btn-block" data-action="focus-followup-pending" data-punt="${escapeHtml(pending[0].idPunt)}">${icon('works')} ${escapeHtml(t('goFollowUpBtn'))}</button>`;
      } else {
        here = t('hereAllResolved'); text = t('nextStepClose');
        btn = `<button type="button" class="btn btn-primary btn-block" data-action="close-meeting" data-reunio="${id}">${icon('lock')} ${escapeHtml(t('closeMeetingBtn'))}</button>`;
      }
    } else {
      return '';
    }
    if (!res.isBoard) btn = '';
    return `
      <div class="here-box" style="margin-top:12px;">
        <div class="here-text"><strong>${escapeHtml(t('hereLabel'))}:</strong> ${escapeHtml(here)}<br><span style="color:var(--muted);">${escapeHtml(text)}</span></div>
        ${btn}
        ${res.isBoard ? (moreHtml || '') : ''}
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
      if (r.estat === 'En_Curs') {
        secondary.push(`<button type="button" class="btn btn-sm" data-action="mm-open" data-reunio="${id}">${icon('phone')} ${escapeHtml(t('viewMobileBtn'))}</button>`);
        secondary.push(`<button type="button" class="btn btn-sm" data-action="open-meeting-room" data-reunio="${id}">${icon('meetings')} ${escapeHtml(t('viewWideBtn'))}</button>`);
      }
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
          ${nextStepHtml_(r, secondary.length ? `<details class="more-menu"><summary class="btn btn-sm">${icon('more')} ${escapeHtml(t('moreBtn'))}</summary><div class="more-menu-list">${secondary.join('')}</div></details>` : '')}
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
        <h2 style="margin:0;">${escapeHtml(t('tabMeetings'))} (${reunions.length})</h2>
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
          <h2 style="margin:0;">${escapeHtml(t('tabTopics'))} (${topicsList.length})</h2>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <button type="button" class="btn btn-sm ${res.isBoard ? '' : 'btn-primary'}" data-call="modalNewTopic">${icon('plus')} ${escapeHtml(t('proposeTopic'))}</button>
            ${res.isBoard ? `<button type="button" class="btn btn-sm btn-primary" data-call="createConvFromSelectedTopics">${icon('meetings')} ${escapeHtml(t('createConvFromTopics'))}</button>` : ''}
          </div>
        </div>
        <div class="table-wrap" style="margin-top:10px;">
          <table class="mobile-cards">
            <thead><tr>${res.isBoard ? `<th style="width:32px;"></th>` : ''}<th>${escapeHtml(t('colTitle'))}</th><th>${escapeHtml(t('colProposedBy'))}</th><th>${escapeHtml(t('colPriority'))}</th><th>${escapeHtml(t('colStatus'))}</th><th>${escapeHtml(t('docsLinked'))}</th>${res.isBoard ? `<th>${escapeHtml(t('colActions'))}</th>` : ''}</tr></thead>
            <tbody>${topicsList.length === 0 ? `<tr><td colspan="${res.isBoard ? 7 : 5}" class="empty-state">—</td></tr>` : topicsList.map(tp => `<tr>${res.isBoard ? `<td data-label=""><input type="checkbox" class="mt-topic-select-cb" value="${escapeHtml(tp.id)}" ${tp.estat !== 'Obert' ? 'disabled' : ''} aria-label="${escapeHtml(tp.titol)}"></td>` : ''}<td class="cell-wrap" data-label="${escapeHtml(t('colTitle'))}"><strong>${escapeHtml(tp.titol)}</strong>${tp.fix ? ` <span class="badge badge-info" title="${escapeHtml(t('topicFixHint'))}">${escapeHtml(t('topicFixBadge'))}</span>` : ''}${tp.detall ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(tp.detall)}</div>` : ''}</td><td data-label="${escapeHtml(t('colProposedBy'))}">${escapeHtml(tp.proposatPer)}</td><td data-label="${escapeHtml(t('colPriority'))}">${escapeHtml(tVal(tp.prioritat))}</td><td data-label="${escapeHtml(t('colStatus'))}"><span class="badge">${escapeHtml(tVal(tp.estat))}</span>${tp.estat === 'Descartat' && tp.motiuDescart ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(tp.motiuDescart)}</div>` : ''}${tp.idReunio ? ` <button type="button" class="btn btn-sm" style="padding:2px 8px;font-size:11px;" data-action="focus-meeting" data-id="${escapeHtml(tp.idReunio)}" aria-label="${escapeHtml(t('viewMeetingLabel'))}" title="${escapeHtml(t('viewMeetingLabel'))}">${icon('meetings')}</button>` : ''}</td><td data-label="${escapeHtml(t('docsLinked'))}"><button type="button" class="btn btn-sm" data-ent-type="Tema_Pendent" data-ent-id="${escapeHtml(tp.id)}" data-ent-title="${escapeHtml(tp.titol)}" data-call="modalEntityDocs" data-args='["$ds.entType","$ds.entId","$ds.entTitle"]'>${icon('paperclip')} (${(tp.docs || []).length})</button></td>${res.isBoard ? `<td data-label="" style="white-space:nowrap;">${tp.estat === 'Obert' ? `<button type="button" class="btn btn-sm" data-action="discard-topic" data-id="${escapeHtml(tp.id)}">${escapeHtml(t('discardTopicBtn'))}</button> ` : ''}<button type="button" class="btn btn-sm btn-icon" data-tid="${escapeHtml(tp.id || tp.rowNumber)}" data-call="modalEditTopic" data-args='["$ds.tid","meetings"]' aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button> <button type="button" class="btn btn-sm btn-icon" data-tid="${escapeHtml(tp.id || tp.rowNumber)}" data-call="runDeleteTopic" data-args='["$ds.tid","meetings"]' aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button></td>` : ''}</tr>`).join('')}</tbody>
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
        <h2 style="margin-top:0;">${icon('meetings')} ${escapeHtml(t('meetingsByYearTitle'))}</h2>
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

  if (window._focusPointId) {
    const targetPt = document.querySelector(`[data-pt="${CSS.escape(window._focusPointId)}"]`);
    if (targetPt) {
      targetPt.classList.add('row-highlight');
      setTimeout(() => targetPt.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }
    window._focusPointId = null;
  }

  if (window._focusMeetingId) {
    const targetMeeting = document.querySelector(`details[data-meeting-id="${CSS.escape(window._focusMeetingId)}"]`);
    if (targetMeeting) {
      targetMeeting.open = true;
      setTimeout(() => targetMeeting.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }
    window._focusMeetingId = null;
  }
}

/** Des d'un punt aprovat de l'acta, salta al seu seguiment (pestanya 3). */
function focusFollowUp(idPunt, filter = 'ALL') {
  window._mtTab = 'ACORDS';
  window._mtCompFilter = filter;
  window._focusPointId = idPunt;
  if (window.STATE.cache.meetings) renderMeetings_(window.STATE.cache.meetings);
  else navigate('meetings');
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
