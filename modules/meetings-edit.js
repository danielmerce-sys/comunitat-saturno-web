// Mòdul de Reunions (part): temes, edició de reunions i punts de l'ordre del dia, i noves convocatòries.
// Partit de meetings.js sense canvis de lògica; es carrega després de modules/meetings.js.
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
      <label class="check-row"><input type="checkbox" id="m-tpe-fix" ${tp.fix ? 'checked' : ''}><span>${escapeHtml(t('topicFixLabel'))}</span></label>
      <p style="margin:0 0 10px 26px;font-size:12px;color:var(--muted);">${escapeHtml(t('topicFixHint'))}</p>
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
    prioritat: document.getElementById('m-tpe-pri').value,
    fix: document.getElementById('m-tpe-fix').checked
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
      const res = await callApi('deleteMeeting', window.STATE.token, idReunio);
      if (res && res.driveWarning) showToast(t('meetingDriveDocsLeft'), 'warn');
      else showToast(t('savedOk'), 'ok');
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
            // Els temes fixos (p. ex. «Precs i preguntes») surten marcats a totes les convocatòries.
            const checked = hasExplicit ? preselectedIds.includes(tp.id) : Boolean(tp.fix);
            return `
              <label class="check-row">
                <input type="checkbox" class="m-mt-topic-cb" value="${escapeHtml(tp.id)}" data-title="${escapeHtml(tp.titol)}" data-desc="${escapeHtml(tp.detall)}" data-fix="${tp.fix ? '1' : ''}" ${checked ? 'checked' : ''}>
                <span>${escapeHtml(tp.titol)}${tp.fix ? ` <span class="badge badge-info">${escapeHtml(t('topicFixBadge'))}</span>` : ''} <span style="font-size:11px;color:var(--muted);">(${escapeHtml(tVal(tp.estat))})</span></span>
              </label>`;
          }).join('')}
        </div>` : ''}
      <label for="m-mt-ordre">${escapeHtml(t('agendaLabel'))}</label>
      <textarea id="m-mt-ordre" rows="3" placeholder="${escapeHtml(t('agendaExtraPlaceholder'))}"></textarea>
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
      requereixActuacio: cb.getAttribute('data-fix') !== '1'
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
      <label for="m-pt-resp">${escapeHtml(t('responsibleLabel'))}</label><input id="m-pt-resp" placeholder="${escapeHtml(t('phResponsibleProv'))}">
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
