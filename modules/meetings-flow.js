// Mòdul de Reunions (part): enviament de la convocatòria, sala de reunió, acta i tancament.
// Partit de meetings.js sense canvis de lògica; es carrega després de modules/meetings.js.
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
        <textarea id="m-conv-reason" rows="2" placeholder="${escapeHtml(t('phConvReason'))}"></textarea>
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

// Si l'error és EMAIL_RECENT (ja s'ha enviat fa poc), demana confirmació i reintenta amb força.
function askResendIfRecent_(err, retry) {
  if (!err || err.message !== 'EMAIL_RECENT') return false;
  // Es posposa un instant perquè el modal de confirmació que l'ha cridat acabi de tancar-se abans.
  setTimeout(() => openConfirmModal(t('emailRecentConfirm'), retry, false), 80);
  return true;
}

async function submitSendConvocatoria(idReunio) {
  const reasonEl = document.getElementById('m-conv-reason');
  const motiuCanvi = reasonEl ? reasonEl.value.trim() : '';
  const sendEmail = document.getElementById('m-conv-email').checked;
  return doSendConvocatoria_(idReunio, motiuCanvi, sendEmail, false);
}

async function doSendConvocatoria_(idReunio, motiuCanvi, sendEmail, forceEmail) {
  setModalBusy(true);
  try {
    const res = await callApi('sendConvocatoria', window.STATE.token, { idReunio, motiuCanvi, sendEmail, forceEmail });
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
    if (askResendIfRecent_(err, () => doSendConvocatoria_(idReunio, motiuCanvi, sendEmail, true))) return;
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
          <input class="mr-att-rep" aria-label="${escapeHtml(t('representedByPlaceholder'))}" value="${escapeHtml(prev.representatPer || '')}" placeholder="${escapeHtml(t('representedByPlaceholder'))}" style="width:140px;margin:0;padding:4px 8px;font-size:12px;">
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
      <h2 style="margin-top:0;">${icon('meetings')} ${escapeHtml(formatShortDate_(m.data))} · ${escapeHtml(tVal(m.tipus))}</h2>
      <div style="font-size:13px;color:var(--muted);">${escapeHtml(m.hora || '-')} · ${escapeHtml(m.lloc || '-')}</div>
    </div>

    <form id="mr-form" data-action="submit-finalize-meeting" data-reunio="${escapeHtml(m.idReunio)}" data-input-call="saveRoomDraft_" data-change-call="saveRoomDraft_">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h2 style="margin:0;">1. ${escapeHtml(t('attendanceQuorum'))}</h2>
          <span id="mr-quorum-badge" class="badge badge-info"></span>
        </div>
        ${owners.length > 0 ? `
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:8px;">
            ${owners.map(renderAttendanceRow).join('')}
          </div>` : `
          <label for="mr-att-text">${escapeHtml(t('attendeesLabel'))}</label>
          <input id="mr-att-text" value="${escapeHtml(m.assistents || '')}" placeholder="${escapeHtml(t('phFlatsAttending'))}">`}
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h2 style="margin:0;">2. ${escapeHtml(t('meetingAgendaTitle'))} (${punts.length})</h2>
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
                  <input class="mr-resp" aria-label="${escapeHtml(t('responsibleLabel'))}" value="${escapeHtml(pt.responsable || '')}" placeholder="${escapeHtml(t('phResponsible'))}">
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
        <h2 style="margin-top:0;">3. ${escapeHtml(t('finalizeMeetingBtn'))}</h2>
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

async function submitFinalizeMeeting(idReunio, forceEmail = false) {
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
      sendEmail: document.getElementById('mr-send-email').checked,
      forceEmail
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
    if (askResendIfRecent_(err, () => submitFinalizeMeeting(idReunio, true))) return;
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
                <input class="vp-resp" aria-label="${escapeHtml(t('responsibleLabel'))}" value="${escapeHtml(pt.responsable || '')}" placeholder="${escapeHtml(t('phResponsible'))}">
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
      <input id="m-tr-ass" value="${escapeHtml(meeting.assistents || '')}" placeholder="${escapeHtml(t('phFlatsAttending'))}" required>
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
  openConfirmModal(t('confirmApproveActa'), () => doApproveActa_(btn, idReunio, false), false);
}

async function doApproveActa_(btn, idReunio, forceEmail) {
  {
    if (btn) btn.disabled = true;
    try {
      const res = await callApi('approveActa', window.STATE.token, idReunio, true, forceEmail);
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
      if (askResendIfRecent_(err, () => doApproveActa_(btn, idReunio, true))) return;
      onGasError(err);
    }
  }
}

/** Un únic accés per celebrar la reunió: pantalla de mòbil si és estreta, sala ampla si no. */
function celebrateMeeting(idReunio) {
  if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
    openMeetingMobile(idReunio);
    return;
  }
  window._activeMeetingRoomId = idReunio;
  navigate('meetings', true);
}

async function runStartMeeting(btn, idReunio) {
  if (btn) btn.disabled = true;
  try {
    const mt = window.STATE.cache.meetings || {};
    const m = (mt.reunions || []).find(r => r.idReunio === idReunio);
    if (!m || m.estat === 'Convocada') await callApi('activateMeeting', window.STATE.token, idReunio);
    invalidateMeetingsCache_();
    celebrateMeeting(idReunio);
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
