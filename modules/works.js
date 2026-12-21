registerActions({
  'work-create-from-point': (el) => runCreateWorkFromPoint(el, el.dataset.id, true),
  'work-submit': (el) => submitWork(el.dataset.id || '')
});

async function loadWorks() {
  try {
    const res = await callApi('getWorksData', window.STATE.token);
    window.STATE.cache.works = res;
    saveDataCache_();
    renderWorks_(res);
  } catch (err) { onGasError(err); }
}

function classifyWork_(w) {
  if (w && w.estat === 'Pagat') return 'PAID';
  if (w && w.estat === 'Finalitzat') return 'DONE_UNPAID';
  return 'NOT_DONE';
}

function workPendingPayment_(w) {
  const target = Number(w && w.importFinal) || Number(w && w.pressupost) || 0;
  const paid = Number(w && w.linkedBankTotal) || 0;
  return Math.max(0, Math.round((target - paid) * 100) / 100);
}

function workBadgeHtml_(w) {
  const cat = classifyWork_(w);
  if (cat === 'PAID') {
    return `<span class="badge badge-ok">${escapeHtml(t('workFilterPaid'))}</span>`;
  }
  if (cat === 'DONE_UNPAID') {
    return `<span class="badge badge-warn">${escapeHtml(t('workFilterDoneUnpaid'))}</span>`;
  }
  const detail = w && w.estat && ['Aprovat', 'En curs', 'Pressupost'].includes(w.estat)
    ? `<div style="font-size:11px;color:var(--muted);margin-top:3px;">${escapeHtml(tVal(w.estat))}</div>`
    : '';
  return `<span class="badge badge-info">${escapeHtml(t('workFilterNotDone'))}</span>${detail}`;
}

function workCountLabel_(n) {
  return `${n} ${escapeHtml(n === 1 ? t('workSingleSuffix') : t('worksCountSuffix'))}`;
}

function setWorksFilter_(filter) {
  window._wkFilter = filter;
  renderWorks_(window.STATE.cache.works);
}

function renderWorks_(res) {
  const renderTree = (nodes) => {
    if (!nodes || nodes.length === 0) return '<div style="color:var(--muted);font-size:13px;">—</div>';
    return '<ul class="drive-tree">' + nodes.map(n => {
      if (n.isFolder) {
        return `<li><details class="drive-folder-details" open><summary>${icon('folder')} ${escapeHtml(n.name)}</summary>${renderTree(n.children || [])}</details></li>`;
      }
      return `<li><a href="${escapeHtml(safeUrl_(n.url))}" target="_blank" rel="noopener">${icon('file')} ${escapeHtml(n.name)}</a></li>`;
    }).join('') + '</ul>';
  };

  const allWorks = res.works || [];
  const years = Array.from(new Set(allWorks.map(w => String(w.any || '').trim()).filter(Boolean)))
    .sort((a, b) => Number(b) - Number(a));
  if (!window._wkYear || (window._wkYear !== 'ALL' && !years.includes(window._wkYear))) {
    window._wkYear = 'ALL';
  }

  const ca = res.currentActa;
  const actasMap = new Map();
  if (ca && ca.idReunio) {
    actasMap.set(ca.idReunio, { idReunio: ca.idReunio, data: ca.data || '', tipus: ca.tipus || '' });
  }
  allWorks.forEach(w => {
    (w.linkedPoints || []).forEach(lp => {
      if (lp.idReunio && !actasMap.has(lp.idReunio)) {
        actasMap.set(lp.idReunio, { idReunio: lp.idReunio, data: lp.data || '', tipus: '' });
      }
    });
  });
  const actas = Array.from(actasMap.values())
    .sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
  if (!window._wkActa || (window._wkActa !== 'ALL' && !actasMap.has(window._wkActa))) {
    window._wkActa = 'ALL';
  }

  if (!['ALL', 'NOT_DONE', 'DONE_UNPAID', 'PAID'].includes(window._wkFilter)) {
    window._wkFilter = 'ALL';
  }

  const scopedWorks = allWorks.filter(w => {
    if (window._wkYear !== 'ALL' && String(w.any || '').trim() !== window._wkYear) return false;
    if (window._wkActa !== 'ALL' && !(w.linkedPoints || []).some(lp => lp.idReunio === window._wkActa)) return false;
    return true;
  });

  const notDoneWorks = scopedWorks.filter(w => classifyWork_(w) === 'NOT_DONE');
  const doneUnpaidWorks = scopedWorks.filter(w => classifyWork_(w) === 'DONE_UNPAID');
  const paidWorks = scopedWorks.filter(w => classifyWork_(w) === 'PAID');

  const sumNotDone = notDoneWorks.reduce((acc, w) => acc + (Number(w.pressupost) || Number(w.importFinal) || 0), 0);
  const sumDoneUnpaid = doneUnpaidWorks.reduce((acc, w) => acc + workPendingPayment_(w), 0);
  const sumPaid = paidWorks.reduce((acc, w) => acc + (Number(w.importFinal) || Number(w.linkedBankTotal) || Number(w.pressupost) || 0), 0);

  const filteredWorks = window._wkFilter === 'ALL'
    ? scopedWorks
    : scopedWorks.filter(w => classifyWork_(w) === window._wkFilter);

  const docs = res.documents || [];
  const caPoints = (ca && ca.punts) || [];
  const caUnlinkedPoints = caPoints.filter(pt => String(pt.idActuacioObra || '').trim() === '');
  const unlinkedActaHtml = (res.isBoard && ca && caUnlinkedPoints.length > 0) ? `
    <details style="margin-top:14px;">
      <summary style="cursor:pointer;font-size:13px;color:var(--muted);font-weight:500;">${escapeHtml(t('otherActaPointsUnlinked'))} (${caUnlinkedPoints.length})</summary>
      <div class="point-list" style="margin-top:10px;">
        ${caUnlinkedPoints.map(pt => `
          <div class="point-card">
            <div class="point-card-header">
              <div class="point-card-title">${pt.ordre}. ${escapeHtml(pt.titol)}</div>
              <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                ${decisionBadge_(pt.decisio)}
                ${pt.decisio === 'Aprovat' ? execBadge_(pt.estatExecucio) : ''}
              </div>
            </div>
            ${pt.detallAcord || pt.descripcio ? `<div class="point-card-desc">${escapeHtml(pt.detallAcord || pt.descripcio)}</div>` : ''}
            <div class="point-card-actions">
              <button type="button" class="btn btn-sm btn-primary" data-action="work-create-from-point" data-id="${escapeHtml(pt.idPunt)}">${icon('plus')} ${escapeHtml(t('registerAsWorkBtn'))}</button>
            </div>
          </div>`).join('')}
      </div>
    </details>` : '';

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navWorks'))}
    ${res.isBoard ? `<div class="card"><button type="button" class="btn btn-primary" data-call="modalNewWork">${icon('plus')} ${t('newWork')}</button></div>` : ''}
    <div class="grid-kpi">
      <div class="card" style="cursor:pointer;" data-call="toggleWorksFilter_" data-args='["NOT_DONE"]'>
        <div class="kpi-label">${escapeHtml(t('workKpiNotDone'))}</div>
        <div class="kpi-val" style="color:var(--primary);">${escapeHtml(formatEur(sumNotDone))}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px;">${workCountLabel_(notDoneWorks.length)}</div>
      </div>
      <div class="card" style="cursor:pointer;" data-call="toggleWorksFilter_" data-args='["DONE_UNPAID"]'>
        <div class="kpi-label">${escapeHtml(t('workKpiDoneUnpaid'))}</div>
        <div class="kpi-val" style="color:var(--warning);">${escapeHtml(formatEur(sumDoneUnpaid))}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px;">${workCountLabel_(doneUnpaidWorks.length)}</div>
      </div>
      <div class="card" style="cursor:pointer;" data-call="toggleWorksFilter_" data-args='["PAID"]'>
        <div class="kpi-label">${escapeHtml(t('workKpiPaid'))}</div>
        <div class="kpi-val" style="color:var(--success);">${escapeHtml(formatEur(sumPaid))}</div>
        <div style="font-size:12px;color:var(--muted);margin-top:4px;">${workCountLabel_(paidWorks.length)}</div>
      </div>
    </div>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <h3 style="margin:0;">${t('worksRegistry')} (${filteredWorks.length})</h3>
          ${years.length > 0 ? `
            <select aria-label="${escapeHtml(t('colYear'))}" data-change-call="onWorksYearChange_" data-args='["$el"]' style="width:auto;margin:0;min-height:34px;">
              <option value="ALL" ${window._wkYear === 'ALL' ? 'selected' : ''}>${escapeHtml(t('allYears'))}</option>
              ${years.map(y => `<option value="${escapeHtml(y)}" ${window._wkYear === y ? 'selected' : ''}>${escapeHtml(y)}</option>`).join('')}
            </select>` : ''}
          ${actas.length > 0 ? `
            <select aria-label="${escapeHtml(t('actaFilterLabel'))}" data-change-call="onWorksActaChange_" data-args='["$el"]' style="width:auto;margin:0;min-height:34px;">
              <option value="ALL" ${window._wkActa === 'ALL' ? 'selected' : ''}>${escapeHtml(t('allActas'))}</option>
              ${actas.map(a => {
                const isCur = ca && a.idReunio === ca.idReunio;
                const datePart = a.data ? formatShortDate_(a.data) : a.idReunio;
                const lbl = isCur ? `${datePart} (${t('currentActaTag')})` : datePart;
                return `<option value="${escapeHtml(a.idReunio)}" ${window._wkActa === a.idReunio ? 'selected' : ''}>${escapeHtml(lbl)}</option>`;
              }).join('')}
            </select>` : ''}
        </div>
        <div class="filter-pills" style="margin:0;">
          <button type="button" class="pill-btn ${window._wkFilter === 'ALL' ? 'active' : ''}" data-call="setWorksFilter_" data-args='["ALL"]'>${escapeHtml(t('allStatuses'))} (${scopedWorks.length})</button>
          <button type="button" class="pill-btn ${window._wkFilter === 'NOT_DONE' ? 'active' : ''}" data-call="setWorksFilter_" data-args='["NOT_DONE"]'>${escapeHtml(t('workFilterNotDone'))} (${notDoneWorks.length})</button>
          <button type="button" class="pill-btn ${window._wkFilter === 'DONE_UNPAID' ? 'active' : ''}" data-call="setWorksFilter_" data-args='["DONE_UNPAID"]'>${escapeHtml(t('workFilterDoneUnpaid'))} (${doneUnpaidWorks.length})</button>
          <button type="button" class="pill-btn ${window._wkFilter === 'PAID' ? 'active' : ''}" data-call="setWorksFilter_" data-args='["PAID"]'>${escapeHtml(t('workFilterPaid'))} (${paidWorks.length})</button>
        </div>
      </div>
      ${filteredWorks.length === 0 ? `<div class="empty-state">${escapeHtml(t('noWorksMatch'))}</div>` : `
      <div class="table-wrap"><table class="mobile-cards"><thead><tr><th>${t('colYear')}</th><th>${t('colTitle')}</th><th>${t('colProvider')}</th><th>${t('colBudget')}</th><th>${t('colStatus')}</th><th>${t('colActions')}</th></tr></thead><tbody>${filteredWorks.map(w => {
        const cnt = docs.filter(d => d.idEntitat === w.id).length;
        const pts = w.linkedPoints || [];
        const ptsHtml = pts.length > 0 ? `<div style="display:flex;gap:4px;flex-wrap:wrap;margin-top:4px;">${pts.map(lp => {
          const label = `${formatShortDate_(lp.data) || lp.idReunio} · #${lp.ordre} (${tVal(lp.decisio)})`;
          return lp.docActaUrl
            ? `<a href="${escapeHtml(safeUrl_(lp.docActaUrl))}" target="_blank" rel="noopener" class="badge badge-info" style="text-decoration:none;" title="${escapeHtml(lp.titol)}">${icon('meetings')} ${escapeHtml(label)}</a>`
            : `<button type="button" class="badge badge-info" style="border:none;cursor:pointer;" data-action="focus-meeting" data-id="${escapeHtml(lp.idReunio)}" title="${escapeHtml(lp.titol)}">${icon('meetings')} ${escapeHtml(label)}</button>`;
        }).join('')}</div>` : '';
        const budgetNum = Number(w.pressupost) || 0;
        const finalNum = Number(w.importFinal) || 0;
        const bankNum = Number(w.linkedBankTotal) || 0;
        let diffHtml = '';
        if (budgetNum > 0 && finalNum > 0 && finalNum !== budgetNum) {
          const diff = Math.round((finalNum - budgetNum) * 100) / 100;
          const diffColor = diff > 0 ? 'var(--danger)' : 'var(--success)';
          diffHtml = ` <span style="color:${diffColor};font-weight:600;">(${diff > 0 ? '+' : ''}${escapeHtml(formatEur(diff))})</span>`;
        }
        const finalHtml = finalNum > 0
          ? `<div style="font-size:12px;color:var(--text);">${escapeHtml(t('workFinalShortLabel'))}: <strong>${escapeHtml(formatEur(finalNum))}</strong>${diffHtml}</div>`
          : '';
        let bankHtml = '';
        if (bankNum > 0) {
          const missing = finalNum > 0 ? Math.max(0, Math.round((finalNum - bankNum) * 100) / 100) : 0;
          bankHtml = `<div style="color:var(--success);font-size:12px;">${escapeHtml(t('bankPaidLabel'))}: ${escapeHtml(formatEur(bankNum))}${missing > 0 ? ` · <span style="color:var(--warning);font-weight:600;">${escapeHtml(t('workMissingPayLabel'))} ${escapeHtml(formatEur(missing))}</span>` : ''}</div>`;
        }
        const isFocused = window._focusWorkId && window._focusWorkId === w.id;
        return `<tr data-work-id="${escapeHtml(w.id)}" class="${isFocused ? 'row-highlight' : ''}"><td data-label="${escapeHtml(t('colYear'))}">${escapeHtml(w.any)}</td><td data-label="${escapeHtml(t('colTitle'))}"><div><strong>${escapeHtml(w.titol)}</strong>${w.descripcio ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(w.descripcio)}</div>` : ''}${ptsHtml}</div></td><td data-label="${escapeHtml(t('colProvider'))}">${escapeHtml(w.proveidor)}</td><td data-label="${escapeHtml(t('colBudget'))}"><div><span style="color:var(--muted);font-size:12px;">${escapeHtml(t('workBudgetShortLabel'))}:</span> ${escapeHtml(formatEur(budgetNum))}${finalHtml}${bankHtml}</div></td><td data-label="${escapeHtml(t('colStatus'))}">${workBadgeHtml_(w)}</td><td data-label="" style="white-space:nowrap;">${(w.enllacDrive || w.enllac) ? `<a class="btn btn-sm btn-icon" href="${escapeHtml(safeUrl_(w.enllacDrive || w.enllac))}" target="_blank" rel="noopener" aria-label="${escapeHtml(t('openDocBtn'))}">${icon('external-link')}</a> ` : ''}<button type="button" class="btn btn-sm" data-ent-type="Obra_Reforma" data-ent-id="${escapeHtml(w.id)}" data-ent-title="${escapeHtml(w.titol)}" data-call="modalEntityDocs" data-args='["$ds.entType","$ds.entId","$ds.entTitle"]'>${icon('paperclip')} ${cnt}</button>${res.isBoard ? ` <button type="button" class="btn btn-sm btn-icon" data-wid="${escapeHtml(w.id || w.rowNumber)}" data-call="modalEditWork" data-args='["$ds.wid"]' aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button> <button type="button" class="btn btn-sm btn-icon" data-wid="${escapeHtml(w.id || w.rowNumber)}" data-call="runDeleteWork" data-args='["$ds.wid"]' aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>`}
      ${unlinkedActaHtml}
    </div>
    <div class="card"><h3 style="margin-top:0;">${t('worksDriveDocs')}</h3>${renderTree(res.driveTree)}</div>`;

  if (window._focusWorkId) {
    const targetRow = document.querySelector(`tr[data-work-id="${CSS.escape(window._focusWorkId)}"]`);
    if (targetRow) {
      setTimeout(() => targetRow.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    }
    window._focusWorkId = null;
  }
}

function focusWork(workId) {
  window._focusWorkId = workId;
  navigate('works');
}

function modalNewWork() {
  modalWorkForm_(null);
}

function modalEditWork(idOrRow) {
  const wk = (window.STATE.cache.works && window.STATE.cache.works.works) || [];
  const key = String(idOrRow || '');
  const item = wk.find(w => (w.id && String(w.id) === key) || String(w.rowNumber) === key);
  if (item) modalWorkForm_(item);
}

function modalWorkForm_(w) {
  const isEdit = Boolean(w);
  const hasLinkedPoints = Boolean(w && w.linkedPoints && w.linkedPoints.length > 0);
  openModal(isEdit ? t('editField') : t('newWork'), `
    <form data-action="work-submit" data-id="${isEdit ? escapeHtml(w.id || w.rowNumber) : ''}">
      <div style="display:grid;grid-template-columns:1fr 2fr;gap:10px;">
        <div><label for="m-wk-any">${t('colYear')}</label><input id="m-wk-any" value="${escapeHtml(w ? w.any : String(new Date().getFullYear()))}" required></div>
        <div><label for="m-wk-est">${t('colStatus')}</label><select id="m-wk-est">
          ${(w && w.estat === 'Pressupost') ? `<option value="Pressupost" selected>${escapeHtml(tVal('Pressupost'))}</option>` : ''}
          <option value="Aprovat" ${(!w || w.estat === 'Aprovat') ? 'selected' : ''}>${escapeHtml(tVal('Aprovat'))}</option>
          <option value="En curs" ${(w && w.estat === 'En curs') ? 'selected' : ''}>${escapeHtml(tVal('En curs'))}</option>
          <option value="Finalitzat" ${(w && w.estat === 'Finalitzat') ? 'selected' : ''}>${escapeHtml(tVal('Finalitzat'))}</option>
          <option value="Pagat" ${(w && w.estat === 'Pagat') ? 'selected' : ''}>${escapeHtml(tVal('Pagat'))}</option>
        </select></div>
      </div>
      ${hasLinkedPoints ? `<div style="font-size:12px;color:var(--muted);margin:-4px 0 10px;">${escapeHtml(t('syncPointsDoneNote'))}</div>` : ''}
      <label for="m-wk-titol">${t('colTitle')}</label><input id="m-wk-titol" value="${escapeHtml(w ? w.titol : '')}" required>
      <label for="m-wk-desc">${t('detailLabel')}</label><textarea id="m-wk-desc" rows="2">${escapeHtml(w ? (w.descripcio || '') : '')}</textarea>
      <label for="m-wk-prov">${t('colProvider')}</label><input id="m-wk-prov" value="${escapeHtml(w ? (w.proveidor || '') : '')}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div><label for="m-wk-pres">${t('colBudget')} (€)</label><input id="m-wk-pres" type="number" step="0.01" value="${w ? (w.pressupost || 0) : 0}"></div>
        <div><label for="m-wk-fin">${escapeHtml(t('finalAmountLabel'))}</label><input id="m-wk-fin" type="number" step="0.01" value="${w ? (w.importFinal || 0) : 0}"></div>
      </div>
      <label for="m-wk-url">${escapeHtml(t('driveLinkLabel'))}</label><input id="m-wk-url" type="url" value="${escapeHtml(w ? (w.enllacDrive || w.enllac || '') : '')}" placeholder="https://drive.google.com/...">
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

async function submitWork(idOrRow) {
  const wk = (window.STATE.cache.works && window.STATE.cache.works.works) || [];
  const key = String(idOrRow || '');
  const item = key ? wk.find(w => (w.id && String(w.id) === key) || String(w.rowNumber) === key) : null;
  const payload = {
    id: (item && item.id) || (key.startsWith('OBR-') ? key : undefined),
    rowNumber: item ? item.rowNumber : (Number(key) || undefined),
    any: document.getElementById('m-wk-any').value,
    titol: document.getElementById('m-wk-titol').value,
    descripcio: document.getElementById('m-wk-desc').value,
    proveidor: document.getElementById('m-wk-prov').value,
    pressupost: document.getElementById('m-wk-pres').value,
    importFinal: document.getElementById('m-wk-fin').value,
    estat: document.getElementById('m-wk-est').value,
    enllacDrive: document.getElementById('m-wk-url').value.trim()
  };
  setModalBusy(true);
  try {
    await callApi('saveWorkItem', window.STATE.token, payload);
    closeModal();
    showToast(t('savedOk'), 'ok');
    invalidateCaches_(['dashboard', 'meetings']);
    navigate('works', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function runDeleteWork(idOrRow) {
  openConfirmModal(t('confirmDelete'), async () => {
    try {
      await callApi('deleteWorkItem', window.STATE.token, idOrRow);
      showToast(t('savedOk'), 'ok');
      invalidateCaches_(['dashboard', 'meetings']);
      navigate('works', true);
    } catch (err) { onGasError(err); }
  });
}



// Accions d'Obres (cridades des de data-call / data-change-call; vegeu app.js)
function toggleWorksFilter_(k) { setWorksFilter_(window._wkFilter === k ? 'ALL' : k); }
function onWorksYearChange_(el) { window._wkYear = el.value; renderWorks_(window.STATE.cache.works); }
function onWorksActaChange_(el) { window._wkActa = el.value; renderWorks_(window.STATE.cache.works); }
