// Mòdul de Reunions (part): seguiment de punts i documents vinculats.
// Partit de meetings.js sense canvis de lògica; es carrega després de modules/meetings.js.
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
