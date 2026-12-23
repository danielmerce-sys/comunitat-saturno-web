const SERVICE_ICONS = [
  '🧹', '🛡️', '⚡', '💧', '🛗', '🧯', '📡', '🌿',
  '🔥', '🔑', '📹', '🪲', '🏊', '🧱', '🪟', '📋',
  '♻️', '🔍', '☀️', '🌐', '🚿', '🚪', '🏗️', '🧰',
  '📦', '🚗', '🔔', '📞', '💡', '🔧'
];

function autoServiceIcon_(s) {
  const v = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/^(neteja|limpieza)\b/.test(v)) return '🧹';
  if (/^(asseguranca|seguro)\b/.test(v)) return '🛡️';
  if (/llum|electr|ilumin|bombill/.test(v)) return '⚡';
  if (/aigua|agua|fontan|sanej|desgu|canal/.test(v)) return '💧';
  if (/ascens|elevador/.test(v)) return '🛗';
  if (/extint|incendi|\bfoc\b|fuego/.test(v)) return '🧯';
  if (/antena|porter|telefon|telecom|interfon/.test(v)) return '📡';
  if (/jard|poda|arbr|plant/.test(v)) return '🌿';
  if (/\bgas\b|caldera|calefac|climat|aire/.test(v)) return '🔥';
  if (/serrall|cerraj|clau|llave|porta|puerta|garatge|garaje|parking/.test(v)) return '🔑';
  if (/camer|camar|seguretat|seguridad|alarma|videovigil/.test(v)) return '📹';
  if (/plag|fumig|desrat|desinsect/.test(v)) return '🪲';
  if (/piscin/.test(v)) return '🏊';
  if (/pintur|facana|fachada|palet|albanil|obra|teulad|tejad|impermeab/.test(v)) return '🧱';
  if (/vidr|cristal|finestr|ventana/.test(v)) return '🪟';
  if (/admin|gestor|advocat|abogad|comptab|contab/.test(v)) return '📋';
  if (/resid|escombr|basur|contenid|contened|recicl/.test(v)) return '♻️';
  if (/\bite\b|inspecc|certific|arquitect|cata|aluminos/.test(v)) return '🔍';
  if (/solar|fotovolta|plaques|placas/.test(v)) return '☀️';
  if (/fibra|internet|wifi|router/.test(v)) return '🌐';
  return '🔧';
}

function buildIconPickerHtml_(inputId, currentIcon) {
  const cur = String(currentIcon || '').trim();
  return `
    <input type="hidden" id="${escapeHtml(inputId)}" value="${escapeHtml(cur)}">
    <div class="icon-picker-grid" style="display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 12px;">
      <button type="button" class="btn btn-sm ${cur === '' ? 'btn-primary' : ''}" data-icon-val="" data-action="service-icon-pick" data-input-id="${escapeHtml(inputId)}">${escapeHtml(t('iconAuto'))}</button>
      ${SERVICE_ICONS.map(ic => `<button type="button" class="btn btn-sm ${cur === ic ? 'btn-primary' : ''}" data-icon-val="${ic}" data-action="service-icon-pick" data-input-id="${escapeHtml(inputId)}" style="font-size:16px;min-width:36px;padding:4px 8px;">${ic}</button>`).join('')}
    </div>`;
}

function selectServiceIconOption_(inputId, btn) {
  const input = document.getElementById(inputId);
  if (!input || !btn) return;
  const val = btn.getAttribute('data-icon-val') || '';
  input.value = val;
  const grid = btn.parentElement;
  if (grid) {
    grid.querySelectorAll('button[data-icon-val]').forEach(b => {
      b.classList.toggle('btn-primary', b === btn);
    });
  }
}

registerActions({
  'service-edit': (el) => modalEditService(el.dataset.row ? Number(el.dataset.row) : null, el.dataset.sec || undefined),
  'service-submit-edit': (el) => submitServiceEdit(el.dataset.row ? Number(el.dataset.row) : null, el.dataset.origSec, el.dataset.origClau),
  'service-delete-field': (el) => deleteServiceField(Number(el.dataset.row), el.dataset.origSec, el.dataset.origClau),
  'service-icon-pick': (el) => selectServiceIconOption_(el.dataset.inputId, el),
  'service-submit-icon': (el) => submitServiceIcon(el.dataset.sec, el.dataset.row ? Number(el.dataset.row) : null)
});

async function loadServices() {
  try {
    const res = await callApi('getServicesData', window.STATE.token);
    window.STATE.cache.services = res;
    saveDataCache_();
    renderServices_(res);
  } catch (err) { onGasError(err); }
}

function toggleAllServices(expand) {
  document.querySelectorAll('#services-list .md-accordion').forEach(d => {
    d.open = expand;
  });
}

function renderServices_(res) {
  const isEs = window.STATE.lang === 'es';
  const labelMap = isEs ? {
    Companyia: 'Compañía',
    Data_Renovacio: 'Fecha de renovación',
    Telefon_Sinistres: 'Teléfono de asistencia / siniestros',
    Empresa_Persona: 'Empresa o persona encargada',
    Frequencia: 'Frecuencia y día habitual',
    Telefon: 'Teléfono de contacto'
  } : {
    Companyia: 'Companyia',
    Data_Renovacio: 'Data de renovació',
    Telefon_Sinistres: 'Telèfon d\'assistència / sinistres',
    Empresa_Persona: 'Empresa o persona encarregada',
    Frequencia: 'Freqüència i dia habitual',
    Telefon: 'Telèfon de contacte'
  };
  const isPhoneKey = (clau) => {
    const norm = String(clau || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return /telefon|mobil|movil|whatsapp|\btel\b/.test(norm);
  };
  const isDateKey = (clau) => {
    const norm = String(clau || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return /^data\b|\bfecha\b|renovaci/.test(norm);
  };
  const renderConfigVal = (c) => {
    if (!c.valor || isBogusEpochDate_(c.valor)) return '<span style="color:var(--muted);">—</span>';
    if (isDateKey(c.clau) || /(?:GMT|UTC)[+-]\d{4}/i.test(String(c.valor)) || /^\d{4}-\d{2}-\d{2}(?:[T\s].*)?$/.test(String(c.valor).trim())) {
      return escapeHtml(formatShortDate_(c.valor));
    }
    const linked = linkifyPhonesHtml_(c.valor, isPhoneKey(c.clau));
    return linked || '<span style="color:var(--muted);">—</span>';
  };
  const savedOrder = Array.isArray(res.order) ? res.order : [];
  const allItems = (res.configItems || []).slice();

  const renderConfigList = (sec) => {
    const items = allItems.filter(c => c.seccio === sec && c.clau !== 'Icona');
    if (savedOrder.length > 0) {
      items.sort((a, b) => {
        const ia = savedOrder.indexOf(`field:${sec}:${a.clau}`);
        const ib = savedOrder.indexOf(`field:${sec}:${b.clau}`);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
    }
    return items.map((c, idx) => {
      const fKey = `field:${sec}:${c.clau}`;
      const rowHandle = res.isBoard ? `<span class="md-drag-handle md-field-drag-handle" title="${escapeHtml(t('dragHandleTitle'))}">⋮⋮</span>` : '';
      const editBtn = c.rowNumber
        ? `<button type="button" class="btn btn-sm btn-icon" data-action="service-edit" data-row="${Number(c.rowNumber)}" aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button>`
        : `<button type="button" class="btn btn-sm btn-icon" data-action="service-edit" data-sec="${escapeHtml(sec)}" aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button>`;
      return `
      <tr data-field-key="${escapeHtml(fKey)}" ${res.isBoard ? 'draggable="true"' : ''}>
        <td data-label="${escapeHtml(t('colTitle'))}" style="font-weight:600;width:34%;">${rowHandle}${escapeHtml(labelMap[c.clau] || c.clau)}</td>
        <td data-label="${escapeHtml(t('detailLabel'))}">${renderConfigVal(c)}</td>
        <td data-label="${escapeHtml(t('colNotes'))}" style="color:var(--muted);font-size:12px;">${linkifyPhonesHtml_(c.notes, false)}</td>
        ${res.isBoard ? `<td data-label="" style="text-align:right;white-space:nowrap;">
          <button type="button" class="btn btn-sm btn-icon" data-call="moveServiceField" data-args='["$el",-1]' ${idx === 0 ? 'disabled' : ''} aria-label="${escapeHtml(t('moveUp'))}">${icon('chevron-up')}</button>
          <button type="button" class="btn btn-sm btn-icon" data-call="moveServiceField" data-args='["$el",1]' ${idx === items.length - 1 ? 'disabled' : ''} aria-label="${escapeHtml(t('moveDown'))}">${icon('chevron-down')}</button>
          ${editBtn}
        </td>` : ''}
      </tr>`;
    }).join('');
  };

  const secIcon = (s) => {
    const custom = allItems.find(c => c.seccio === s && c.clau === 'Icona' && String(c.valor || '').trim());
    return custom ? String(custom.valor).trim() : autoServiceIcon_(s);
  };
  const secTitle = (s) => {
    if (s === 'Neteja') return t('cleaningTitle');
    if (s === 'Assegurança') return t('insuranceTitle');
    return s;
  };

  const dragHandle = res.isBoard ? `<span class="md-drag-handle" title="${escapeHtml(t('dragHandleTitle'))}">⋮⋮</span>` : '';

  const secNames = [];
  allItems.forEach(c => {
    if (c.seccio && !secNames.includes(c.seccio)) secNames.push(c.seccio);
  });

  const dashSections = Array.isArray(res.dashboardSections) ? res.dashboardSections : ['Assegurança', 'Neteja'];

  const serviceCards = secNames.map(sec => {
    const isIns = (sec === 'Assegurança');
    const isOnDash = dashSections.includes(sec);
    const cardKey = 'sec:' + sec;
    const extraDocs = isIns && (res.assegurancaFiles || []).some(f => !f.isFolder) ? `
      <h4 style="margin:14px 0 6px;">${t('policyDocs')}</h4>
      <div class="doc-list" style="margin-bottom:0;">${res.assegurancaFiles.filter(f => !f.isFolder).map(f => `<a class="doc-link" href="${escapeHtml(safeUrl_(f.url))}" target="_blank" rel="noopener"><span>${escapeHtml(f.name)}</span>${icon('external-link')}</a>`).join('')}</div>` : '';
    const boardToolbar = res.isBoard ? `
      <div class="md-accordion-toolbar">
        <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm btn-icon" data-call="moveServiceSection" data-args='["$el",-1]' aria-label="${escapeHtml(t('moveUp'))}">${icon('chevron-up')}</button>
          <button type="button" class="btn btn-sm btn-icon" data-call="moveServiceSection" data-args='["$el",1]' aria-label="${escapeHtml(t('moveDown'))}">${icon('chevron-down')}</button>
          <label class="check-row" style="margin:0 0 0 6px;font-size:13px;">
            <input type="checkbox" data-sec="${escapeHtml(sec)}" ${isOnDash ? 'checked' : ''} data-change-call="toggleServiceDashboard" data-args='["$ds.sec","$checked","$el"]'>
            ${escapeHtml(t('showOnDashboard'))}
          </label>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" class="btn btn-sm" data-sec="${escapeHtml(sec)}" data-call="modalEditServiceIcon" data-args='["$ds.sec"]'>${secIcon(sec)} ${escapeHtml(t('changeIcon'))}</button>
          <button type="button" class="btn btn-sm" data-sec="${escapeHtml(sec)}" data-call="modalEditService" data-args='[null,"$ds.sec"]'>${icon('plus')} ${t('addField')}</button>
          <button type="button" class="btn btn-sm btn-icon" data-sec="${escapeHtml(sec)}" data-call="deleteServiceSection" data-args='["$ds.sec"]' aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button>
        </div>
      </div>` : '';
    return {
      key: cardKey,
      html: `
        <details class="card md-accordion" data-srv-key="${escapeHtml(cardKey)}" ${res.isBoard ? 'draggable="true"' : ''}>
          <summary class="md-accordion-summary">
            <span class="md-accordion-title">${dragHandle}${secIcon(sec)} ${escapeHtml(secTitle(sec))}</span>
            <span class="md-accordion-right">
              ${res.isBoard && isOnDash ? `<span class="badge badge-info" style="font-size:11px;">${escapeHtml(t('navDashboard'))}</span>` : ''}
              <span class="md-accordion-chevron" aria-hidden="true">${icon('chevron-down')}</span>
            </span>
          </summary>
          <div class="md-accordion-body">
            ${boardToolbar}
            <div class="table-wrap"><table class="kv-table mobile-cards"><tbody>${renderConfigList(sec)}</tbody></table></div>
            ${extraDocs}
          </div>
        </details>`
    };
  });

  if (savedOrder.length > 0) {
    serviceCards.sort((a, b) => {
      const ia = savedOrder.indexOf(a.key);
      const ib = savedOrder.indexOf(b.key);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  }

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navServices'))}
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:14px;">
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" data-call="toggleAllServices" data-args='[true]'>${icon('chevron-down')} ${escapeHtml(t('expandAll'))}</button>
        <button type="button" class="btn btn-sm" data-call="toggleAllServices" data-args='[false]'>${icon('chevron-up')} ${escapeHtml(t('collapseAll'))}</button>
      </div>
      ${res.isBoard ? `<button type="button" class="btn btn-sm btn-primary" data-call="modalEditProvider" data-args='[null]'>${icon('plus')} ${t('newProvider')}</button>` : ''}
    </div>
    <div id="services-list">${serviceCards.map(c => c.html).join('')}</div>`;

  if (res.isBoard) {
    updateServiceSectionArrows_();
    initServicesDragDrop_();
  }
}

function persistServicesOrder_() {
  updateServiceSectionArrows_();
  const list = document.getElementById('services-list');
  if (!list) return;
  const cardOrder = Array.from(list.querySelectorAll('.md-accordion')).map(el => el.getAttribute('data-srv-key')).filter(Boolean);
  const fieldOrder = Array.from(list.querySelectorAll('tr[data-field-key]')).map(el => el.getAttribute('data-field-key')).filter(Boolean);
  const order = cardOrder.concat(fieldOrder);
  if (window.STATE.cache.services) {
    window.STATE.cache.services.order = order;
    saveDataCache_();
  }
  callApi('saveServicesOrder', window.STATE.token, order).catch(err => onGasError(err));
}

async function toggleServiceDashboard(sec, checked, cb) {
  const srv = window.STATE.cache.services || {};
  const prev = Array.isArray(srv.dashboardSections) ? srv.dashboardSections.slice() : ['Assegurança', 'Neteja'];
  const next = checked
    ? (prev.includes(sec) ? prev : prev.concat([sec]))
    : prev.filter(s => s !== sec);
  if (cb) cb.disabled = true;
  try {
    await callApi('saveServicesDashboard', window.STATE.token, next);
    if (window.STATE.cache.services) {
      window.STATE.cache.services.dashboardSections = next;
      saveDataCache_();
    }
    const card = cb && cb.closest ? cb.closest('.md-accordion') : null;
    const right = card ? card.querySelector('.md-accordion-right') : null;
    if (right) {
      const existing = right.querySelector('.badge-info');
      if (checked && !existing) {
        const badge = document.createElement('span');
        badge.className = 'badge badge-info';
        badge.style.fontSize = '11px';
        badge.textContent = t('navDashboard');
        right.insertBefore(badge, right.firstChild);
      } else if (!checked && existing) {
        existing.remove();
      }
    }
    showToast(t('savedOk'), 'ok');
  } catch (err) {
    if (cb) cb.checked = !checked;
    onGasError(err);
  } finally {
    if (cb) cb.disabled = false;
  }
}

function updateServiceSectionArrows_() {
  const list = document.getElementById('services-list');
  if (!list) return;
  const cards = Array.from(list.querySelectorAll('.md-accordion[data-srv-key]'));
  cards.forEach((card, i) => {
    const btns = card.querySelectorAll('.md-accordion-toolbar button[onclick*="moveServiceSection"]');
    if (btns[0]) btns[0].disabled = (i === 0);
    if (btns[1]) btns[1].disabled = (i === cards.length - 1);
  });
}

function moveServiceSection(btn, dir) {
  const card = btn && btn.closest ? btn.closest('.md-accordion[data-srv-key]') : null;
  const list = document.getElementById('services-list');
  if (!card || !list) return;
  if (dir < 0 && card.previousElementSibling) {
    list.insertBefore(card, card.previousElementSibling);
  } else if (dir > 0 && card.nextElementSibling) {
    list.insertBefore(card.nextElementSibling, card);
  } else {
    return;
  }
  updateServiceSectionArrows_();
  persistServicesOrder_();
}

function updateServiceFieldArrows_(tbody) {
  if (!tbody) return;
  const rows = Array.from(tbody.querySelectorAll('tr[data-field-key]'));
  rows.forEach((tr, i) => {
    const btns = tr.querySelectorAll('button[onclick*="moveServiceField"]');
    if (btns[0]) btns[0].disabled = (i === 0);
    if (btns[1]) btns[1].disabled = (i === rows.length - 1);
  });
}

function moveServiceField(btn, dir) {
  const tr = btn && btn.closest ? btn.closest('tr[data-field-key]') : null;
  const tbody = tr && tr.parentElement;
  if (!tr || !tbody) return;
  if (dir < 0 && tr.previousElementSibling) {
    tbody.insertBefore(tr, tr.previousElementSibling);
  } else if (dir > 0 && tr.nextElementSibling) {
    tbody.insertBefore(tr.nextElementSibling, tr);
  } else {
    return;
  }
  updateServiceFieldArrows_(tbody);
  persistServicesOrder_();
}

function initServicesDragDrop_() {
  const list = document.getElementById('services-list');
  if (!list) return;

  initDragReorder_({
    container: list,
    itemSelector: '.md-accordion[data-srv-key]',
    handleSelector: '.md-accordion-summary .md-drag-handle',
    onReorder: () => persistServicesOrder_()
  });

  // Drag & drop de camps dins Neteja / Assegurança
  list.querySelectorAll('tbody').forEach(tbody => {
    initDragReorder_({
      container: tbody,
      itemSelector: 'tr[data-field-key]',
      handleSelector: '.md-field-drag-handle',
      draggingClass: 'dragging-row',
      overTopClass: 'drag-row-over-top',
      overBottomClass: 'drag-row-over-bottom',
      stopPropagation: true,
      onReorder: (tb) => {
        updateServiceFieldArrows_(tb);
        persistServicesOrder_();
      }
    });
  });
}

function modalEditService(rowNumber, defaultSec) {
  const items = (window.STATE.cache.services && window.STATE.cache.services.configItems) || [];
  const item = rowNumber ? items.find(c => c.rowNumber === rowNumber) : null;
  const seccio = String(item ? item.seccio : (defaultSec || 'Neteja')).trim();
  const clau = item ? item.clau : '';
  const valor = item ? item.valor : '';
  const notes = item ? item.notes : '';
  const title = item ? t('editField') : t('addField');

  const allSecs = Array.from(new Set(['Neteja', 'Assegurança'].concat(items.map(c => c.seccio).filter(Boolean)).concat(seccio ? [seccio] : [])));
  const secLabel = (s) => s === 'Neteja' ? t('cleaningTitle') : (s === 'Assegurança' ? t('insuranceTitle') : s);

  openModal(title, `
    <form data-action="service-submit-edit" data-row="${item ? Number(item.rowNumber) : ''}" data-orig-sec="${escapeHtml(item ? item.seccio : '')}" data-orig-clau="${escapeHtml(item ? item.clau : '')}">
      <label for="m-srv-sec">${t('sectionLabel')}</label>
      <select id="m-srv-sec">
        ${allSecs.map(s => `<option value="${escapeHtml(s)}" ${seccio === s ? 'selected' : ''}>${escapeHtml(secLabel(s))}</option>`).join('')}
      </select>
      <label for="m-srv-clau">${t('fieldKeyLabel')}</label><input id="m-srv-clau" value="${escapeHtml(clau)}" required>
      <label for="m-srv-val">${t('valueLabel')}</label><input id="m-srv-val" value="${escapeHtml(valor)}">
      <label for="m-srv-not">${t('colNotes')}</label><input id="m-srv-not" value="${escapeHtml(notes)}">
      <div style="display:flex;gap:8px;justify-content:space-between;flex-wrap:wrap;">
        ${item ? `<button type="button" class="btn btn-sm btn-tonal-danger" data-action="service-delete-field" data-row="${Number(item.rowNumber)}" data-orig-sec="${escapeHtml(item.seccio)}" data-orig-clau="${escapeHtml(item.clau)}">${t('deleteBtn')}</button>` : '<span></span>'}
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
          <button type="submit" class="btn btn-primary">${t('save')}</button>
        </div>
      </div>
    </form>`);
}

function deleteServiceSection(seccio) {
  openConfirmModal(t('confirmDelete'), async () => {
    try {
      await callApi('saveProviderRow', window.STATE.token, { deleteSection: true, seccio });
      invalidateCaches_(['dashboard']);
      showToast(t('savedOk'), 'ok');
      navigate('services', true);
    } catch (err) { onGasError(err); }
  });
}

async function submitServiceEdit(rowNumber, origSeccio, origClau) {
  const seccio = document.getElementById('m-srv-sec').value;
  const clau = document.getElementById('m-srv-clau').value.trim();
  const valor = document.getElementById('m-srv-val').value;
  const notes = document.getElementById('m-srv-not').value;
  setModalBusy(true);
  try {
    await callApi('updateServiceConfigRow', window.STATE.token, rowNumber, valor, notes, seccio, clau, false, origSeccio || '', origClau || '');
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    navigate('services', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function deleteServiceField(rowNumber, origSeccio, origClau) {
  openConfirmModal(t('confirmDelete'), async () => {
    try {
      await callApi('updateServiceConfigRow', window.STATE.token, rowNumber, '', '', '', '', true, origSeccio || '', origClau || '');
      invalidateCaches_(['dashboard']);
      showToast(t('savedOk'), 'ok');
      navigate('services', true);
    } catch (err) { onGasError(err); }
  });
}

function modalEditServiceIcon(sec) {
  const srv = window.STATE.cache.services || {};
  const item = (srv.configItems || []).find(c => c.seccio === sec && c.clau === 'Icona');
  const cur = item ? String(item.valor || '').trim() : '';
  openModal(`${escapeHtml(t('changeIcon'))} — ${escapeHtml(sec)}`, `
    <form data-action="service-submit-icon" data-sec="${escapeHtml(sec)}" data-row="${item && item.rowNumber ? Number(item.rowNumber) : ''}">
      <label>${escapeHtml(t('iconLabel'))}</label>
      ${buildIconPickerHtml_('m-srv-icon', cur)}
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

async function submitServiceIcon(sec, rowNumber) {
  const chosen = document.getElementById('m-srv-icon').value.trim();
  setModalBusy(true);
  try {
    if (chosen) {
      await callApi('updateServiceConfigRow', window.STATE.token, rowNumber, chosen, '', sec, 'Icona', false, rowNumber ? sec : '', rowNumber ? 'Icona' : '');
    } else if (rowNumber) {
      await callApi('updateServiceConfigRow', window.STATE.token, rowNumber, '', '', '', '', true, sec, 'Icona');
    }
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    navigate('services', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalEditProvider() {
  openModal(t('newProvider'), `
    <form data-submit-call="submitProviderEdit">
      <label for="m-prv-servei">${t('colService')}</label><input id="m-prv-servei" required>
      <label>${escapeHtml(t('iconLabel'))}</label>
      ${buildIconPickerHtml_('m-prv-icon', '')}
      <label for="m-prv-nom">${t('colCompany')}</label><input id="m-prv-nom" required>
      <label for="m-prv-tel">${t('phone')}</label><input id="m-prv-tel" type="tel">
      <label for="m-prv-notes">${t('colNotes')}</label><input id="m-prv-notes">
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

async function submitProviderEdit() {
  const data = {
    servei: document.getElementById('m-prv-servei').value.trim(),
    icon: document.getElementById('m-prv-icon').value.trim(),
    nom: document.getElementById('m-prv-nom').value.trim(),
    telefon: document.getElementById('m-prv-tel').value.trim(),
    notes: document.getElementById('m-prv-notes').value.trim()
  };
  setModalBusy(true);
  try {
    await callApi('saveProviderRow', window.STATE.token, data);
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    navigate('services', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

