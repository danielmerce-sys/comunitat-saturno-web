async function loadMyFlat() {
  try {
    const res = await callApi('getMyProfile', window.STATE.token);
    window.STATE.cache.myflat = res;
    saveDataCache_();
    renderMyFlat_(res);
  } catch (err) { onGasError(err); }
}

function renderMyFlat_(res) {
  const o = res.owner, r = res.resident;
  const tr = window.STATE.cache.treasury || {};
  const cq = window.STATE.cache.currentQuotas || { year: tr.quotaYear, quotas: tr.quotas };
  const myQuota = (cq.quotas || []).find(q => formatPis_(q.pis).toLowerCase() === String(o.pis || '').trim().toLowerCase());
  const myPisNorm = formatPis_(o.pis).toLowerCase();
  const myDerrames = (tr.derrames || [])
    .map(d => ({
      derrama: d,
      pay: (d.pagaments || []).find(p => formatPis_(p.pis).toLowerCase() === myPisNorm)
    }))
    .filter(x => x.pay);
  const qDefs = [
    { label: 'T1', idx: 0 },
    { label: 'T2', idx: 3 },
    { label: 'T3', idx: 6 },
    { label: 'T4', idx: 9 }
  ];

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navMyFlat'))}
    ${myQuota ? `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <h2 style="margin:0;">${escapeHtml(t('myQuotasTitle'))} (20${escapeHtml(cq.year || getCurrentYearSuffix_())})</h2>
          <span class="badge badge-ok">Total: ${escapeHtml(myQuota.total || '0')} €</span>
        </div>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(100px,1fr));gap:10px;">
          ${(Array.isArray(myQuota.quarters) && myQuota.quarters.length === 4
            ? myQuota.quarters
            : qDefs.map(d => {
                const firstNonEmpty = [0, 1, 2].map(off => myQuota.months[d.idx + off]).find(m => m && m.val !== '');
                return { label: d.label, val: firstNonEmpty ? firstNonEmpty.val : '' };
              })
          ).map(q => {
            const v = q.val || '';
            return `<div style="padding:10px;border-radius:10px;background:var(--surface-low);border:1px solid var(--border);text-align:center;">
              <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">${escapeHtml(q.label)}</div>
              <span class="badge ${v ? 'badge-ok' : 'badge-warn'}">${v ? (isNaN(Number(v)) ? escapeHtml(v) : escapeHtml(v + ' €')) : escapeHtml(t('pendingLabel'))}</span>
            </div>`;
          }).join('')}
        </div>
      </div>` : ''}
    ${myDerrames.length > 0 ? `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
          <h2 style="margin:0;">${escapeHtml(t('myDerramesTitle'))}</h2>
          <button type="button" class="btn btn-sm" data-call="openTreasuryDerrames_">${escapeHtml(t('tabDerrames'))}</button>
        </div>
        <div style="display:grid;gap:10px;">
          ${myDerrames.map(({ derrama, pay }) => {
            const cls = pay.estat === 'Pagat' || pay.estat === 'Exempt' ? 'badge-ok' : (pay.estat === 'Parcial' ? 'badge-info' : 'badge-warn');
            return `<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border-radius:10px;background:var(--surface-low);border:1px solid var(--border);">
              <div>
                <div style="font-weight:600;">${escapeHtml(derrama.titol)} <span class="badge ${derrama.estat === 'Planificada' ? 'badge-info' : ''}" style="margin-left:4px;">${escapeHtml(tVal(derrama.estat))}</span></div>
                <div style="font-size:12px;color:var(--muted);">${derrama.dataLimit ? `${escapeHtml(t('derramaDueDate'))}: ${escapeHtml(formatDateShort_(derrama.dataLimit))}` : ''}${derrama.descripcio ? ` · ${escapeHtml(derrama.descripcio)}` : ''}</div>
              </div>
              <div style="display:flex;align-items:center;gap:8px;">
                <span style="font-size:13px;font-weight:600;">${escapeHtml(formatEur(pay.importPagat))} / ${escapeHtml(formatEur(pay.importAssignat))}</span>
                <span class="badge ${cls}">${escapeHtml(tVal(pay.estat))}</span>
              </div>
            </div>`;
          }).join('')}
        </div>
      </div>` : ''}
    <div class="card">
      <div class="fitxa-header">
        <div class="fitxa-title-wrap">
          <span class="card-title-icon" style="width:42px;height:42px;border-radius:12px;">${icon('myflat')}</span>
          <div>
            <h2 style="margin:0;font-size:16px;">${t('myFlatTitle')}</h2>
            <div style="font-size:12px;color:var(--muted);">${escapeHtml(o.correu || (window.STATE.session && window.STATE.session.email) || '')}</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge badge-info">${escapeHtml(o.pis)}</span>
          <span class="badge">${escapeHtml(tVal(o.rol || 'Veí'))}</span>
        </div>
      </div>
      <form id="myflat-form" data-submit-call="saveMyFlat" data-args='["$el"]'>
        <div class="fitxa-grid">
          <div><label for="pf-nom">${t('name')}</label><input id="pf-nom" value="${escapeHtml(o.nom)}" required></div>
          <div><label for="pf-cognoms">${t('surname')}</label><input id="pf-cognoms" value="${escapeHtml(o.cognoms)}"></div>
          <div><label for="pf-tel">${t('phone')}</label><input id="pf-tel" type="tel" value="${escapeHtml(o.telefon)}"></div>
          <div><label for="pf-email">${t('email')}</label><input id="pf-email" value="${escapeHtml(o.correu || (window.STATE.session && window.STATE.session.email) || '')}" disabled></div>
        </div>
        <div class="fitxa-actions">
          <button type="submit" id="btn-save-myflat" class="btn btn-primary">${t('save')}</button>
          <button type="button" class="btn" data-call="generateMyCert" data-args='["$el"]'>${icon('file')} ${t('downloadCert')}</button>
        </div>
      </form>
    </div>
    <div class="card">
      <div class="fitxa-header" style="margin-bottom:10px;">
        <div class="fitxa-title-wrap">
          <span class="card-title-icon" style="width:36px;height:36px;border-radius:10px;">${icon('phone')}</span>
          <div>
            <h2 style="margin:0;font-size:15px;">${t('residentTitle')}</h2>
            <div style="font-size:12px;color:var(--muted);">${escapeHtml(t('residentHint'))}</div>
          </div>
        </div>
      </div>
      <form id="resident-form" data-submit-call="saveMyResident" data-args='["$el"]'>
        <div class="fitxa-grid">
          <div><label for="res-nom">${t('name')}</label><input id="res-nom" value="${escapeHtml((r && r.nom) || '')}"></div>
          <div><label for="res-cog">${t('surname')}</label><input id="res-cog" value="${escapeHtml((r && r.cognoms) || '')}"></div>
          <div><label for="res-tel">${t('phone')}</label><input id="res-tel" type="tel" value="${escapeHtml((r && r.telefon) || '')}"></div>
          <div><label for="res-email">${t('email')}</label><input id="res-email" type="email" value="${escapeHtml((r && r.correu) || '')}"></div>
        </div>
        <div class="fitxa-actions">
          <button type="submit" id="btn-save-resident" class="btn btn-primary">${t('save')}</button>
        </div>
      </form>
    </div>`;
}

async function saveMyResident(form) {
  const btn = document.getElementById('btn-save-resident');
  if (btn) { btn.disabled = true; btn.textContent = t('saving'); }
  const payload = {
    nom: document.getElementById('res-nom').value.trim(),
    cognoms: document.getElementById('res-cog').value.trim(),
    telefon: document.getElementById('res-tel').value.trim(),
    correu: document.getElementById('res-email').value.trim()
  };
  try {
    await callApi('saveMyResident', window.STATE.token, payload);
    if (window.STATE.cache.myflat) {
      window.STATE.cache.myflat.resident = payload;
    }
    invalidateCaches_(['admin']);
    showToast(t('savedOk'), 'ok');
  } catch (err) {
    onGasError(err);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = t('save'); }
  }
}

async function saveMyFlat(form) {
  const nom = document.getElementById('pf-nom').value.trim();
  const cognoms = document.getElementById('pf-cognoms').value.trim();
  const telefon = document.getElementById('pf-tel').value.trim();
  const btn = document.getElementById('btn-save-myflat');
  if (btn) { btn.disabled = true; btn.textContent = t('saving'); }
  try {
    await callApi('updateMyProfile', window.STATE.token, {
      nom,
      cognoms,
      telefon
    });
    if (window.STATE.session) {
      window.STATE.session.nom = nom;
      window.STATE.session.cognoms = cognoms;
      if (typeof updateProfileHeader_ === 'function') updateProfileHeader_();
      try { localStorage.setItem('cs_sess', JSON.stringify({ session: window.STATE.session })); } catch (e) {}
    }
    if (window.STATE.cache.myflat && window.STATE.cache.myflat.owner) {
      Object.assign(window.STATE.cache.myflat.owner, { nom, cognoms, telefon });
    }
    invalidateCaches_(['admin']);
    showToast(t('savedOk'), 'ok');
  } catch (err) {
    showToast(tErr(err.message), 'error');
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = t('save'); }
  }
}

async function generateMyCert(btn) {
  if (btn) btn.disabled = true;
  showToast(t('generatingDoc'));
  try {
    const res = await callApi('createCorrentPagamentCertificat', window.STATE.token);
    if (res && res.url) openGeneratedDocModal(t('downloadCert'), res.url, res.name);
  } catch (err) {
    onGasError(err);
  } finally {
    if (btn) btn.disabled = false;
  }
}



function openTreasuryDerrames_() {
  window._trTab = 'DERRAMES';
  navigate('treasury');
}
