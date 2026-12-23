registerActions({
  'admin-change-role': (el) => changeRole(Number(el.dataset.row), el.value, el.dataset.pis),
  'admin-edit-owner': (el) => modalEditOwner(Number(el.dataset.row)),
  'admin-reset-password': (el) => resetOwnerPassword(Number(el.dataset.row)),
  'admin-toggle-corrent': (el) => toggleAlCorrent(Number(el.dataset.row)),
  'debt-reminder-preview': (el) => debtReminderPreview(el.dataset.pis),
  'debt-reminder-send': (el) => debtReminderSend(el.dataset.pis),
  'admin-submit-edit-owner': (el) => submitEditOwner(Number(el.dataset.row))
});

async function loadAdmin() {
  try {
    const res = await callApi('getAdminData', window.STATE.token);
    window.STATE.cache.admin = res;
    saveDataCache_();
    renderAdmin_(res);
  } catch (err) {
    renderAdmin_(window.STATE.cache.admin);
    onGasError(err);
  }
}

function debtsCardHtml_(res) {
  const owners = res.owners || [];
  const byPis = {};
  (res.debts || []).forEach(d => {
    const o = byPis[d.pis] || (byPis[d.pis] = { pis: d.pis, nom: d.nom, items: [], total: 0, dies: 0 });
    o.items.push(d.tipus === 'derrama' ? `${t('debtLevy')}: ${d.concepte}` : `T${{ 1: 1, 4: 2, 7: 3, 10: 4 }[d.mes] || d.mes} 20${d.any}`);
    o.total += d.importEur;
    o.dies = Math.max(o.dies, d.diesRetard);
  });
  const rows = Object.values(byPis).map(d => ({ ...d, owner: owners.find(o => o.pis === d.pis) }));
  const flaggedNoDebt = owners.filter(o => o.alCorrent === false && !byPis[o.pis]);
  const btn = (o, label, cls) => o ? `<button type="button" class="btn btn-sm ${cls}" data-action="admin-toggle-corrent" data-row="${Number(o.rowNumber)}">${escapeHtml(label)}</button>` : '';
  const body = rows.length === 0 && flaggedNoDebt.length === 0
    ? `<div class="empty-state">${escapeHtml(t('debtsNone'))}</div>`
    : `<div class="table-wrap"><table class="mobile-cards"><thead><tr><th>${escapeHtml(t('colFlat'))}</th><th>${escapeHtml(t('name'))}</th><th>${escapeHtml(t('debtQuarters'))}</th><th>${escapeHtml(t('debtAmount'))}</th><th>${escapeHtml(t('debtDays'))}</th><th>${escapeHtml(t('alCorrentCol'))}</th><th><span class="sr-only">${escapeHtml(t('colActions'))}</span></th></tr></thead><tbody>
      ${rows.map(d => `<tr><td data-label="${escapeHtml(t('colFlat'))}"><strong>${escapeHtml(d.pis)}</strong></td><td data-label="${escapeHtml(t('name'))}">${escapeHtml(d.nom)}</td><td data-label="${escapeHtml(t('debtQuarters'))}">${escapeHtml(d.items.join(', '))}</td><td data-label="${escapeHtml(t('debtAmount'))}">${escapeHtml(formatEur(d.total))}</td><td data-label="${escapeHtml(t('debtDays'))}">${d.dies}</td><td data-label="${escapeHtml(t('alCorrentCol'))}">${escapeHtml(d.owner && d.owner.alCorrent === false ? tVal('No') : tVal('Sí'))}</td><td style="white-space:nowrap;"><button type="button" class="btn btn-sm" data-action="debt-reminder-preview" data-pis="${escapeHtml(d.pis)}">${escapeHtml(t('reminderBtn'))}</button> ${d.owner && d.owner.alCorrent !== false ? btn(d.owner, t('markNotUpToDate'), 'btn-danger') : ''}</td></tr>`).join('')}
      ${flaggedNoDebt.map(o => `<tr><td data-label="${escapeHtml(t('colFlat'))}"><strong>${escapeHtml(o.pis)}</strong></td><td data-label="${escapeHtml(t('name'))}">${escapeHtml(`${o.nom || ''} ${o.cognoms || ''}`.trim())}</td><td colspan="3" data-label="">${escapeHtml(t('debtNoneButFlagged'))}</td><td data-label="${escapeHtml(t('alCorrentCol'))}">${escapeHtml(tVal('No'))}</td><td>${btn(o, t('markUpToDate'), '')}</td></tr>`).join('')}
    </tbody></table></div>`;
  return `<div class="card"><h2 style="margin-top:0;">${escapeHtml(t('debtsTitle'))}</h2><p style="margin:0 0 10px;font-size:13px;color:var(--muted);">${escapeHtml(t('debtsHelp'))}</p>${body}</div>`;
}

function renderAdmin_(res) {
  const sheetBtn = res.sheetUrl ? `<a class="btn btn-primary" href="${escapeHtml(safeUrl_(res.sheetUrl))}" target="_blank" rel="noopener">${icon('external-link')} ${t('openMasterSheet')}</a>` : '';
  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navAdmin'))}
    <div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">${sheetBtn}<a class="btn" href="${escapeHtml(safeUrl_(res.driveUrl))}" target="_blank" rel="noopener">${icon('folder')} ${t('openDriveFolder')}</a><button type="button" class="btn btn-primary" id="btn-sync-drive" data-call="syncDriveNow">${icon('refresh')} ${t('syncDriveNow')}</button><div id="drive-sync-status" class="hidden" style="width:100%;margin-top:4px;"><div style="font-size:13px;color:var(--muted);margin-bottom:6px;" id="drive-sync-status-text"></div><div class="sync-progress-track" style="overflow:hidden;position:relative;"><div class="sync-progress-fill" style="width:35%;animation:cs-slide 1.2s ease-in-out infinite;"></div></div></div></div>
    ${debtsCardHtml_(res)}
    <div class="card"><h2 style="margin-top:0;">${t('ownersDirectory')}</h2>${(() => { const tot = Math.round(res.owners.filter(x => String(x.actiu || 'Sí').toLowerCase() !== 'no').reduce((a, x) => a + (x.quota != null ? x.quota : 10), 0) * 100) / 100; return `<p style="font-size:13px;margin:0 0 8px;${tot === 100 ? '' : 'color:var(--danger,#b91c1c);font-weight:700;'}">${escapeHtml(t('quotaTotal'))}: ${String(tot).replace('.', ',')}%${tot === 100 ? '' : ' · ' + escapeHtml(t('quotaTotalWarn'))}</p>`; })()}<div class="table-wrap"><table class="mobile-cards admin-table"><thead><tr><th>${t('colFlat')}</th><th>${t('name')}</th><th>${t('email')}</th><th>${t('phone')}</th><th>${escapeHtml(t('residentCol'))}</th><th>${t('colRole')}</th><th>${escapeHtml(t('quotaCol'))}</th><th>${escapeHtml(t('passwordCol'))}</th><th>${escapeHtml(t('alCorrentCol'))}</th><th>${t('activeUserLabel')}</th><th>${t('colActions')}</th></tr></thead><tbody>
    ${res.owners.map(o => {
      const isAct = typeof o.actiu === 'boolean' ? o.actiu : String(o.actiu || 'Sí').toLowerCase() !== 'no';
      const r = o.resident || {};
      const oName = `${o.nom || ''} ${o.cognoms || ''}`.trim().toLowerCase();
      const oEmail = (o.correu || '').trim().toLowerCase();
      const oTel = (o.telefon || '').replace(/\s+/g, '');
      const rName = `${r.nom || ''} ${r.cognoms || ''}`.trim();
      const rEmail = (r.correu || '').trim().toLowerCase();
      const rTel = (r.telefon || '').replace(/\s+/g, '');
      const isSameAsOwner = Boolean(
        (rName && oName && rName.toLowerCase() === oName) ||
        (rEmail && oEmail && rEmail === oEmail) ||
        (rTel && oTel && rTel === oTel)
      );
      const rHtml = (!isSameAsOwner && (rName || r.telefon || r.correu))
        ? `<div>${rName ? `<strong>${escapeHtml(rName)}</strong>` : ''}${r.telefon ? `<div><a href="tel:${escapeHtml(rTel)}">${escapeHtml(r.telefon)}</a></div>` : ''}${r.correu ? `<div class="cell-wrap" style="font-size:12px;color:var(--muted);">${escapeHtml(r.correu)}</div>` : ''}</div>`
        : '—';
      return `<tr><td data-label="${escapeHtml(t('colFlat'))}"><strong>${escapeHtml(o.pis)}</strong></td><td data-label="${escapeHtml(t('name'))}">${escapeHtml(o.nom)} ${escapeHtml(o.cognoms)}</td><td data-label="${escapeHtml(t('email'))}" class="cell-wrap">${escapeHtml(o.correu)}</td><td data-label="${escapeHtml(t('phone'))}">${o.telefon ? `<a href="tel:${escapeHtml(o.telefon.replace(/\s+/g, ''))}">${escapeHtml(o.telefon)}</a>` : '—'}</td><td data-label="${escapeHtml(t('residentCol'))}">${rHtml}</td><td data-label="${escapeHtml(t('colRole'))}"><select aria-label="Rol ${escapeHtml(o.pis)}" data-change-action="admin-change-role" data-row="${Number(o.rowNumber)}" data-pis="${escapeHtml(o.pis)}" style="margin:0;padding:4px;min-height:32px;"><option value="Veí" ${o.rol === 'Veí' ? 'selected' : ''}>${escapeHtml(tVal('Veí'))}</option><option value="President" ${o.rol === 'President' ? 'selected' : ''}>${escapeHtml(tVal('President'))}</option><option value="Secretari" ${o.rol === 'Secretari' ? 'selected' : ''}>${escapeHtml(tVal('Secretari'))}</option></select></td><td data-label="${escapeHtml(t('quotaCol'))}">${escapeHtml(String(o.quota != null ? o.quota : 10).replace('.', ','))}%</td><td data-label="${escapeHtml(t('passwordCol'))}">${o.hasPassword ? icon('check-circle') : '—'}</td><td data-label="${escapeHtml(t('alCorrentCol'))}"><button type="button" class="btn btn-sm ${o.alCorrent === false ? 'btn-danger' : ''}" data-action="admin-toggle-corrent" data-row="${Number(o.rowNumber)}" title="${escapeHtml(t('alCorrentNo'))}">${escapeHtml(o.alCorrent === false ? tVal('No') : tVal('Sí'))}</button></td><td data-label="${escapeHtml(t('activeUserLabel'))}"><span class="badge ${isAct ? 'badge-ok' : 'badge-danger'}">${escapeHtml(tVal(isAct ? 'Sí' : 'No'))}</span></td><td data-label=""><div class="row-actions"><button type="button" class="btn btn-sm btn-icon" data-action="admin-edit-owner" data-row="${Number(o.rowNumber)}" aria-label="${escapeHtml(t('editOwnerTitle'))}">${icon('edit')}</button><button type="button" class="btn btn-sm" data-action="admin-reset-password" data-row="${Number(o.rowNumber)}">${icon('lock')} ${t('resetPasswordBtn')}</button></div></td></tr>`;
    }).join('')}
    </tbody></table></div></div>`;
}

function modalEditOwner(rowNumber) {
  const owners = (window.STATE.cache.admin && window.STATE.cache.admin.owners) || [];
  const o = owners.find(x => x.rowNumber === rowNumber);
  if (!o) return;
  const isAct = String(o.actiu || 'Sí').toLowerCase() !== 'no';
  const r = o.resident || {};
  openModal(`${t('editOwnerTitle')} · ${o.pis}`, `
    <form data-action="admin-submit-edit-owner" data-row="${Number(rowNumber)}">
      <label for="m-adm-email">${escapeHtml(t('email'))}</label><input id="m-adm-email" type="email" value="${escapeHtml(o.correu || '')}">
      <label for="m-adm-tel">${escapeHtml(t('phone'))}</label><input id="m-adm-tel" type="tel" value="${escapeHtml(o.telefon || '')}">
      <label for="m-adm-quota">${escapeHtml(t('quotaLabel'))}</label><input id="m-adm-quota" type="number" min="0.01" max="100" step="0.01" value="${escapeHtml(String(o.quota != null ? o.quota : 10))}">
      <div class="fitxa-grid">
        <div>
          <label for="m-adm-rol">${escapeHtml(t('colRole'))}</label>
          <select id="m-adm-rol">
            <option value="Veí" ${o.rol === 'Veí' ? 'selected' : ''}>${escapeHtml(tVal('Veí'))}</option>
            <option value="President" ${o.rol === 'President' ? 'selected' : ''}>${escapeHtml(tVal('President'))}</option>
            <option value="Secretari" ${o.rol === 'Secretari' ? 'selected' : ''}>${escapeHtml(tVal('Secretari'))}</option>
          </select>
        </div>
        <div>
          <label for="m-adm-act">${escapeHtml(t('activeUserLabel'))}</label>
          <select id="m-adm-act">
            <option value="Sí" ${isAct ? 'selected' : ''}>${escapeHtml(tVal('Sí'))}</option>
            <option value="No" ${!isAct ? 'selected' : ''}>${escapeHtml(tVal('No'))}</option>
          </select>
        </div>
      </div>
      <div style="border-top:1px solid var(--border);margin:6px 0 12px;padding-top:12px;">
        <div style="font-weight:700;font-size:13px;margin-bottom:8px;">${escapeHtml(t('residentTitle'))}</div>
        <div class="fitxa-grid">
          <div><label for="m-adm-res-nom">${escapeHtml(t('name'))}</label><input id="m-adm-res-nom" value="${escapeHtml(r.nom || '')}"></div>
          <div><label for="m-adm-res-cog">${escapeHtml(t('surname'))}</label><input id="m-adm-res-cog" value="${escapeHtml(r.cognoms || '')}"></div>
        </div>
        <div class="fitxa-grid">
          <div><label for="m-adm-res-tel">${escapeHtml(t('phone'))}</label><input id="m-adm-res-tel" type="tel" value="${escapeHtml(r.telefon || '')}"></div>
          <div><label for="m-adm-res-email">${escapeHtml(t('email'))}</label><input id="m-adm-res-email" type="email" value="${escapeHtml(r.correu || '')}"></div>
        </div>
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

async function submitEditOwner(rowNumber) {
  const owners = (window.STATE.cache.admin && window.STATE.cache.admin.owners) || [];
  const o = owners.find(x => x.rowNumber === rowNumber);
  const payload = {
    rowNumber,
    pis: o ? o.pis : undefined,
    correu: document.getElementById('m-adm-email').value.trim(),
    telefon: document.getElementById('m-adm-tel').value.trim(),
    rol: document.getElementById('m-adm-rol').value,
    quota: document.getElementById('m-adm-quota').value,
    actiu: document.getElementById('m-adm-act').value,
    resident: {
      nom: document.getElementById('m-adm-res-nom').value.trim(),
      cognoms: document.getElementById('m-adm-res-cog').value.trim(),
      telefon: document.getElementById('m-adm-res-tel').value.trim(),
      correu: document.getElementById('m-adm-res-email').value.trim()
    }
  };
  setModalBusy(true);
  try {
    await callApi('saveAdminOwner', window.STATE.token, payload);
    closeModal();
    invalidateCaches_(['myflat']);
    showToast(t('savedOk'), 'ok');
    navigate('admin', true);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

async function syncDriveNow() {
  const btn = document.getElementById('btn-sync-drive');
  const statusBox = document.getElementById('drive-sync-status');
  const statusTxt = document.getElementById('drive-sync-status-text');
  if (btn) {
    btn.disabled = true;
    btn.innerHTML = `${icon('refresh', 'icon-spin')} ${t('syncDriveRunning')}`;
  }
  if (statusBox && statusTxt) {
    statusTxt.textContent = t('syncDriveRunning');
    statusBox.classList.remove('hidden');
  }
  try {
    const res = await callApi('syncDriveAll');
    const count = res && res.syncedCount ? ` (${res.syncedCount})` : '';
    showToast(`${t('syncDriveOk')}${count}`, 'ok');
  } catch (err) {
    showToast(tErr(err.message), 'error');
  } finally {
    if (statusBox) statusBox.classList.add('hidden');
    if (btn) {
      btn.disabled = false;
      btn.innerHTML = `${icon('refresh')} ${t('syncDriveNow')}`;
    }
  }
}

async function changeRole(rowNumber, rol, pis) {
  try {
    await callApi('saveAdminOwner', window.STATE.token, { rowNumber, pis, rol });
    const owners = (window.STATE.cache.admin && window.STATE.cache.admin.owners) || [];
    const target = owners.find(x => (pis && x.pis === pis) || x.rowNumber === rowNumber);
    if (target) target.rol = rol;
    invalidateCaches_(['myflat']);
    showToast(t('savedOk'), 'ok');
  } catch (err) {
    renderAdmin_(window.STATE.cache.admin);
    onGasError(err);
  }
}

function debtPayloadFor_(pis) {
  const items = [];
  let total = 0;
  ((window.STATE.cache.admin && window.STATE.cache.admin.debts) || []).filter(d => d.pis === pis).forEach(d => {
    items.push(d.tipus === 'derrama' ? `${t('debtLevy')}: ${d.concepte}` : `T${{ 1: 1, 4: 2, 7: 3, 10: 4 }[d.mes] || d.mes} 20${d.any}`);
    total += d.importEur;
  });
  return { pis, items, total: Math.round(total * 100) / 100 };
}

async function debtReminderPreview(pis) {
  try {
    const res = await callApi('debtReminder', window.STATE.token, { ...debtPayloadFor_(pis), send: false });
    openModal(t('reminderTitle'), `
      <p style="margin-top:0;font-size:13px;color:var(--muted);">${escapeHtml(t('reminderPreviewNote'))}</p>
      <p style="font-size:13px;"><strong>${escapeHtml(t('reminderTo'))}:</strong> ${escapeHtml((res.recipients || []).join(', ') || '—')}${res.testMode ? ` <span class="badge badge-warn">${escapeHtml(t('reminderTestMode'))}</span>` : ''}</p>
      <p style="font-size:13px;"><strong>${escapeHtml(t('reminderSubject'))}:</strong> ${escapeHtml(res.subject || '')}</p>
      <iframe sandbox="" srcdoc="${escapeHtml(res.html || '')}" style="width:100%;height:280px;border:1px solid var(--border);border-radius:8px;background:#fff;"></iframe>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="button" class="btn btn-primary" data-action="debt-reminder-send" data-pis="${escapeHtml(pis)}">${escapeHtml(t('reminderSendBtn'))}</button>
      </div>`, true);
  } catch (err) {
    showToast(tErr(err.message), 'error');
  }
}

function debtReminderSend(pis) {
  openConfirmModal(t('reminderConfirm'), () => doDebtReminderSend_(pis, false), false);
}

async function doDebtReminderSend_(pis, force) {
  try {
    const res = await callApi('debtReminder', window.STATE.token, { ...debtPayloadFor_(pis), send: true, force });
    showToast(res.sent ? t('reminderSent') : tErr(res.error || 'ERROR'), res.sent ? 'ok' : 'error');
  } catch (err) {
    if (err.message === 'EMAIL_RECENT') {
      // Es posposa perquè el modal de confirmació anterior acabi de tancar-se.
      setTimeout(() => openConfirmModal(t('reminderRecentConfirm'), () => doDebtReminderSend_(pis, true), false), 80);
      return;
    }
    showToast(tErr(err.message), 'error');
  }
}

async function toggleAlCorrent(rowNumber) {
  const owners = (window.STATE.cache.admin && window.STATE.cache.admin.owners) || [];
  const o = owners.find(x => x.rowNumber === rowNumber);
  if (!o) return;
  const next = o.alCorrent === false;
  try {
    await callApi('saveAdminOwner', window.STATE.token, { rowNumber, pis: o.pis, alCorrent: next });
    o.alCorrent = next;
    showToast(t('savedOk'), 'ok');
    renderAdmin_(window.STATE.cache.admin);
  } catch (err) {
    showToast(tErr(err.message), 'error');
  }
}

async function resetOwnerPassword(rowNumber) {
  const owners = (window.STATE.cache.admin && window.STATE.cache.admin.owners) || [];
  const o = owners.find(x => x.rowNumber === rowNumber);
  if (!o) return;
  try {
    await callApi('adminResetPassword', window.STATE.token, { pis: o.pis });
    o.hasPassword = false;
    showToast(t('passwordResetDone'), 'ok');
    renderAdmin_(window.STATE.cache.admin);
  } catch (err) {
    showToast(tErr(err.message), 'error');
  }
}
