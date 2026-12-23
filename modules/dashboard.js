registerActions({
  'dash-open-derrama': (el) => {
    window._trTab = 'DERRAMES';
    window._trDerramaId = el.dataset.id;
    navigate('treasury');
  }
});

async function loadDashboard() {
  try {
    const res = await callApi('getDashboardData', window.STATE.token);
    window.STATE.cache.dashboard = res;
    saveDataCache_();
    renderDashboard_(res);
  } catch (err) { onGasError(err); }
}

function renderDashboard_(res) {
  const s = window.STATE.session || {};
  const topbarTitleEl = document.querySelector('.topbar-title');
  const topbarSubEl = document.querySelector('.topbar-sub');
  if (res && res.community) {
    if (topbarTitleEl && res.community.name) topbarTitleEl.textContent = res.community.name;
    if (topbarSubEl) {
      const subParts = [res.community.address, res.community.cif ? `CIF ${res.community.cif}` : ''].filter(Boolean);
      if (subParts.length > 0) topbarSubEl.textContent = subParts.join(' · ');
    }
  }
  const tr = window.STATE.cache.treasury || {};
  const mt = window.STATE.cache.meetings || {};
  const wk = window.STATE.cache.works || {};
  const sv = window.STATE.cache.services || {};

  // Càlcul econòmic de l'any més recent disponible (prioritzant el resum del backend)
  let curYear = (res.yearSummary && res.yearSummary.year) || '';
  let yIn = res.yearSummary ? (Number(res.yearSummary.incomes) || 0) : 0;
  let yOut = res.yearSummary ? (Number(res.yearSummary.expenses) || 0) : 0;
  let ySup = res.yearSummary ? (Number(res.yearSummary.surplus) || 0) : 0;
  if (!res.yearSummary) {
    const movs = tr.movements || [];
    movs.forEach(m => {
      const p = parseDateDMY_(m.data);
      if (p && p.y && (!curYear || p.y > curYear)) curYear = p.y;
    });
    movs.forEach(m => {
      const p = parseDateDMY_(m.data);
      if (!curYear || (p && p.y === curYear)) {
        const v = Number(m.import) || 0;
        if (v >= 0) yIn += v; else yOut += Math.abs(v);
      }
    });
    ySup = yIn - yOut;
  }

  // Última convocatòria i acta (prioritzant data YYYY-MM-DD i excloent annexos)
  const pickLatestDoc = (arr) => {
    const dated = (arr || []).filter(f => /^\d{4}-\d{2}/.test(f.name) && !/^an(n)?ex/i.test(f.name));
    const pool = dated.length > 0 ? dated : (arr || []);
    return pool.slice().sort((a, b) => {
      const da = (a.name.match(/^(\d{4}-\d{2}-\d{2}|\d{4}-\d{2})/) || ['', ''])[1];
      const db = (b.name.match(/^(\d{4}-\d{2}-\d{2}|\d{4}-\d{2})/) || ['', ''])[1];
      if (db !== da) return db.localeCompare(da);
      const aPdf = a.name.toLowerCase().endsWith('.pdf') ? 1 : 0;
      const bPdf = b.name.toLowerCase().endsWith('.pdf') ? 1 : 0;
      if (bPdf !== aPdf) return bPdf - aPdf;
      return b.name.localeCompare(a.name);
    })[0];
  };
  const lastConv = res.latestConvDoc || pickLatestDoc(mt.convocatories);
  const lastActa = res.latestActaDoc || pickLatestDoc(mt.actes);

  // Obres actives
  const activeWorks = (wk.works || []).filter(w => !['Pagat', 'Finalitzat'].includes(w.estat));

  // Alertes per a la Junta
  const alerts = [];
  if (s.isBoard) {
    const isEs = window.STATE.lang === 'es';
    if (res.bank.pendingReview > 0) {
      alerts.push(`<a class="alert-item" href="#" data-call="openPendingReviewMovs_"><span class="alert-item-left"><span class="alert-item-icon">${icon('alert')}</span><span>${isEs ? `Tienes <strong>${res.bank.pendingReview}</strong> movimientos bancarios pendientes de revisar` : `Tens <strong>${res.bank.pendingReview}</strong> moviments bancaris pendents de revisar`}</span></span><span class="alert-item-chevron">${icon('chevron-right')}</span></a>`);
    }
    const insRen = (sv.configItems || []).find(c => c.clau === 'Data_Renovacio');
    if (insRen && !insRen.valor) {
      alerts.push(`<a class="alert-item" href="#" data-call="navigate" data-args='["services"]' data-prevent="1"><span class="alert-item-left"><span class="alert-item-icon">${icon('calendar')}</span><span>${isEs ? 'Falta indicar la fecha de renovación del seguro en Servicios' : 'Falta indicar la data de renovació de l\'assegurança a Serveis'}</span></span><span class="alert-item-chevron">${icon('chevron-right')}</span></a>`);
    }
    const propVeins = (res.topics || []).filter(tp => tp.prioritat === 'Proposta veí');
    if (propVeins.length > 0) {
      alerts.push(`<a class="alert-item" href="#" data-call="navigate" data-args='["meetings"]' data-prevent="1"><span class="alert-item-left"><span class="alert-item-icon">${icon('message')}</span><span>${isEs ? `Hay <strong>${propVeins.length}</strong> propuestas nuevas de vecinos en Reuniones` : `Hi ha <strong>${propVeins.length}</strong> propostes noves de veïns a Reunions`}</span></span><span class="alert-item-chevron">${icon('chevron-right')}</span></a>`);
    }
  }

  // Avisos de derrames actives o planificades visibles per a tots els veïns
  const myPisDash = String(s.pis || '').trim().toLowerCase();
  const visibleDerrames = (tr.derrames || []).filter(d => d.estat === 'Activa' || d.estat === 'Planificada');
  visibleDerrames.forEach(d => {
    const myPay = (d.pagaments || []).find(p => formatPis_(p.pis).toLowerCase() === myPisDash);
    if (myPay && (myPay.estat === 'Pendent' || myPay.estat === 'Parcial')) {
      const rest = myPay.importPendent !== undefined
        ? Number(myPay.importPendent) || 0
        : Math.max(0, (myPay.importAssignat || 0) - (myPay.importPagat || 0));
      const dueTxt = d.dataLimit ? ` · ${t('derramaDueDate')}: ${formatDateShort_(d.dataLimit)}` : '';
      const statusTag = d.estat === 'Planificada' ? ` (${t('derramaPlannedNotice')})` : '';
      alerts.push(`<a class="alert-item" href="#" data-action="dash-open-derrama" data-id="${escapeHtml(d.idDerrama)}"><span class="alert-item-left"><span class="alert-item-icon">${icon('alert')}</span><span><strong>${escapeHtml(d.titol)}</strong>${escapeHtml(statusTag)}: <strong>${escapeHtml(formatEur(rest))}</strong>${escapeHtml(dueTxt)}</span></span><span class="alert-item-chevron">${icon('chevron-right')}</span></a>`);
    }
  });

  const showPinBanner = (window._otpRequested || s.hasPassword === false || s.hasPin === false) && !window._pinBannerDismissed;

  document.getElementById('main-content').innerHTML = `<div class="dash">
    ${toolbarHtml_(t('navDashboard'))}

    ${showPinBanner ? `
      <div class="card pin-banner" role="region" aria-label="${escapeHtml(t('setPinBannerTitle'))}">
        <div style="display:flex;align-items:center;gap:10px;min-width:0;">
          <span class="card-title-icon">${icon('lock')}</span>
          <div>
            <div style="font-weight:700;">${escapeHtml(t('setPinBannerTitle'))}</div>
            <div style="font-size:12px;opacity:0.9;">${escapeHtml(t('setPinBannerDesc'))}</div>
          </div>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button type="button" class="btn btn-sm btn-primary" data-call="navigate" data-args='["myflat"]'>${escapeHtml(t('goToMyFlat'))}</button>
          <button type="button" class="btn btn-sm" data-call="dismissPinBanner_" data-args='["$el"]' aria-label="${escapeHtml(t('cancel'))}">✕</button>
        </div>
      </div>` : ''}

    ${alerts.length > 0 ? `<div class="card alerts-card"><h2 class="alerts-title">${icon('bell')} ${t('alertsTitle')}</h2><div class="alert-list">${alerts.join('')}</div></div>` : ''}

    <div class="grid-kpi">
      <div class="card kpi-card" role="button" tabindex="0" data-call="navigate" data-args='["treasury"]' data-key-click="1">
        <div class="kpi-head">
          <div class="kpi-label">${t('bankBalance')}</div>
          <span class="kpi-icon">${icon('treasury')}</span>
        </div>
        <div class="kpi-val">${escapeHtml(formatEur(res.bank.saldo))}</div>
        <div class="kpi-sub">${escapeHtml(formatShortDate_(res.bank.lastDate))}</div>
      </div>
      <div class="card kpi-card" role="button" tabindex="0" data-call="navigate" data-args='["treasury"]' data-key-click="1">
        <div class="kpi-head">
          <div class="kpi-label">${t('incomes')} ${curYear || ''}</div>
          <span class="kpi-icon is-ok">${icon('trending-up')}</span>
        </div>
        <div class="kpi-val" style="color:var(--success);">+${escapeHtml(formatEur(yIn))}</div>
      </div>
      <div class="card kpi-card" role="button" tabindex="0" data-call="navigate" data-args='["treasury"]' data-key-click="1">
        <div class="kpi-head">
          <div class="kpi-label">${t('expenses')} ${curYear || ''}</div>
          <span class="kpi-icon is-danger">${icon('trending-down')}</span>
        </div>
        <div class="kpi-val" style="color:var(--danger);">${escapeHtml(formatEurNeg(yOut))}</div>
      </div>
      <div class="card kpi-card" role="button" tabindex="0" data-call="navigate" data-args='["treasury"]' data-key-click="1">
        <div class="kpi-head">
          <div class="kpi-label">${ySup >= 0 ? t('surplus') : t('deficit')} ${curYear || ''}</div>
          <span class="kpi-icon ${ySup >= 0 ? 'is-ok' : 'is-danger'}">${icon('scale')}</span>
        </div>
        <div class="kpi-val" style="color:${ySup >= 0 ? 'var(--success)' : 'var(--danger)'};">${ySup >= 0 ? '+' : ''}${escapeHtml(formatEur(ySup))}</div>
      </div>
    </div>

    <div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:12px;">
        <span class="card-title-icon" style="width:40px;height:40px;border-radius:12px;">${icon('myflat')}</span>
        <div>
          <div class="kpi-label" style="margin-bottom:2px;">${t('navMyFlat')}</div>
          <div style="font-size:16px;font-weight:700;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span>${escapeHtml(s.pis || '')} · ${escapeHtml(s.nom || '')}</span>
            ${(() => {
              const myPis = String(s.pis || '').trim().toLowerCase();
              const cq = window.STATE.cache.currentQuotas || { year: tr.quotaYear, quotas: tr.quotas };
              const myQuota = (cq.quotas || []).find(q => formatPis_(q.pis).toLowerCase() === myPis);
              if (!myQuota) return '';
              const unpaid = typeof myQuota.unpaidToDate === 'number'
                ? myQuota.unpaidToDate
                : (() => {
                    const curQ = Math.floor(new Date().getMonth() / 3);
                    const qIdxs = [0, 3, 6, 9].slice(0, curQ + 1);
                    return qIdxs.filter(i => ![0, 1, 2].some(off => myQuota.months[i + off] && myQuota.months[i + off].val !== '')).length;
                  })();
              return unpaid === 0
                ? `<span class="badge badge-ok">${icon('check-circle')} ${escapeHtml(t('flatUpToDate'))} (20${escapeHtml(cq.year || getCurrentYearSuffix_())})</span>`
                : `<span class="badge badge-warn">${icon('alert-circle')} ${unpaid} ${escapeHtml(t('flatPendingQuotas'))}</span>`;
            })()}
          </div>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button type="button" class="btn btn-sm" data-call="navigate" data-args='["myflat"]'>${t('myFlatBtn')}</button>
        <button type="button" class="btn btn-sm btn-primary" data-call="generateMyCert" data-args='["$el"]'>${icon('file')} ${t('downloadCert')}</button>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px;">
      <div class="card" style="margin-bottom:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h2 class="card-title-row" style="margin:0;"><span class="card-title-icon">${icon('meetings')}</span> ${t('meetingsCleanTitle')}</h2>
          <button type="button" class="btn btn-sm" data-call="navigate" data-args='["meetings"]'>${t('viewAllInMeetings')}</button>
        </div>
        ${res.latestActa && res.latestActa.stats && res.latestActa.stats.total > 0 ? `
          <div style="margin-bottom:12px;">
            <div style="font-size:12px;color:var(--muted);margin-bottom:4px;">${t('complianceRate')} (${escapeHtml(formatShortDate_(res.latestActa.data))}):</div>
            <div class="progress-wrap">
              <div class="progress-track" role="progressbar" aria-valuenow="${res.latestActa.stats.percentatge}" aria-valuemin="0" aria-valuemax="100" aria-label="${t('complianceRate')}">
                <div class="progress-fill ${res.latestActa.stats.percentatge === 100 ? 'is-complete' : ''}" style="width:${res.latestActa.stats.percentatge}%;"></div>
              </div>
              <span class="progress-label">${res.latestActa.stats.fets}/${res.latestActa.stats.total} (${res.latestActa.stats.percentatge}%)</span>
            </div>
          </div>
          ${(res.latestActa.pendingItems || []).length > 0 ? `
            <div style="margin-bottom:10px;">
              <div style="font-size:12px;font-weight:600;color:var(--warning);margin-bottom:4px;display:flex;align-items:center;gap:6px;">${icon('alert-circle')} ${escapeHtml(t('pendingItemsTitle'))} (${res.latestActa.pendingItems.length})</div>
              <ul style="margin:0;padding-left:18px;font-size:13px;">
                ${res.latestActa.pendingItems.slice(0, 5).map(it => `<li>${escapeHtml(it.titol)}</li>`).join('')}
              </ul>
            </div>` : ''}
          ${(res.latestActa.doneItems || []).length > 0 ? `
            <div style="margin-bottom:10px;">
              <div style="font-size:12px;font-weight:600;color:var(--success);margin-bottom:4px;display:flex;align-items:center;gap:6px;">${icon('check-circle')} ${escapeHtml(t('doneItemsTitle'))} (${res.latestActa.doneItems.length})</div>
              <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--muted);">
                ${res.latestActa.doneItems.slice(0, 4).map(it => `<li>${escapeHtml(it.titol)}</li>`).join('')}
              </ul>
            </div>` : ''}` : ''}
        <div class="doc-list" style="margin-bottom:0;">
          ${lastConv ? `<a class="doc-link" href="${escapeHtml(safeUrl_(lastConv.url))}" target="_blank" rel="noopener"><span><span class="doc-link-meta">${escapeHtml(t('lastConv'))}</span><br><strong>${escapeHtml(lastConv.name)}</strong></span>${icon('external-link')}</a>` : ''}
          ${lastActa ? `<a class="doc-link" href="${escapeHtml(safeUrl_(lastActa.url))}" target="_blank" rel="noopener"><span><span class="doc-link-meta">${escapeHtml(t('lastActa'))}</span><br><strong>${escapeHtml(lastActa.name)}</strong></span>${icon('external-link')}</a>` : ''}
        </div>
      </div>

      <div class="card kpi-card" style="margin-bottom:0;" role="button" tabindex="0" data-call="navigate" data-args='["works"]' data-key-click="1">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
          <h2 class="card-title-row" style="margin:0;"><span class="card-title-icon">${icon('works')}</span> ${t('activeWorks')} (${activeWorks.length})</h2>
          <span style="color:var(--muted);">${icon('chevron-right')}</span>
        </div>
        ${activeWorks.length === 0 ? `<p style="color:var(--muted);margin:0;">${t('noActiveWorks')}</p>` : `<div class="doc-list" style="margin-bottom:0;">${activeWorks.slice(0, 4).map(w => `<div class="doc-link" style="cursor:pointer;"><span>${escapeHtml(w.titol)}</span><span class="badge">${escapeHtml(tVal(w.estat))}</span></div>`).join('')}</div>`}
      </div>
    </div>

    <div class="card" style="margin-top:16px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="margin:0;">${t('openTopics')} (${res.openTopicsCount})</h2>
        <button type="button" class="btn btn-sm" data-call="modalNewTopic">${icon('plus')} ${escapeHtml(t('proposeTopic'))}</button>
      </div>
      ${res.topics.length === 0 ? '<p style="color:var(--muted);">—</p>' : `<div class="table-wrap"><table><thead><tr><th>${t('colTitle')}</th><th>${t('colStatus')}</th><th>${t('colPriority')}</th>${s.isBoard ? `<th>${t('colActions')}</th>` : ''}</tr></thead><tbody>${res.topics.map(tp => `<tr><td><strong>${escapeHtml(tp.titol)}</strong>${tp.detall ? `<div style="font-size:12px;color:var(--muted);">${escapeHtml(tp.detall)}</div>` : ''}</td><td><span class="badge">${escapeHtml(tVal(tp.estat))}</span></td><td>${escapeHtml(tVal(tp.prioritat))}</td>${s.isBoard ? `<td style="white-space:nowrap;"><button type="button" class="btn btn-sm btn-icon" data-tid="${escapeHtml(tp.id || tp.rowNumber)}" data-call="modalEditTopic" data-args='["$ds.tid","dashboard"]' aria-label="${escapeHtml(t('editField'))}">${icon('edit')}</button> <button type="button" class="btn btn-sm btn-icon" data-tid="${escapeHtml(tp.id || tp.rowNumber)}" data-call="runDeleteTopic" data-args='["$ds.tid","dashboard"]' aria-label="${escapeHtml(t('deleteBtn'))}">${icon('trash')}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`}
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 class="card-title-row" style="margin:0;"><span class="card-title-icon">${icon('file')}</span> ${t('normativeAndServicesTitle')}</h2>
        <button type="button" class="btn btn-sm" data-call="navigate" data-args='["notices"]'>${escapeHtml(t('viewAllNotices'))}</button>
      </div>
      <div class="doc-list">
        ${(() => {
          const reg = res.reglament || (mt.altresDocs || []).find(f => /reglamen/i.test(f.name));
          return reg ? `<a class="doc-link" href="${escapeHtml(safeUrl_(reg.url))}" target="_blank" rel="noopener"><span><span class="doc-link-meta">${escapeHtml(t('internalRulesLabel'))}</span><br><strong>${escapeHtml(reg.name)}</strong></span>${icon('external-link')}</a>` : '';
        })()}
        ${res.comunicats.map(c => `<a class="doc-link" href="${escapeHtml(safeUrl_(c.url))}" target="_blank" rel="noopener"><span><span class="doc-link-meta">${escapeHtml(t('recentNotices'))} (${escapeHtml(formatShortDate_(c.updated))})</span><br><strong>${escapeHtml(c.name)}</strong></span>${icon('external-link')}</a>`).join('')}
      </div>
      <p class="badge badge-ok" style="margin:0;display:inline-flex;align-items:center;gap:6px;">${icon('sparkles')} ${t('cleaningNote')}</p>
    </div>

    ${(() => {
      const items = sv.configItems || [];
      const dashSections = Array.isArray(sv.dashboardSections) ? sv.dashboardSections : ['Assegurança', 'Neteja'];
      if (dashSections.length === 0) return '';
      const savedOrder = Array.isArray(sv.order) ? sv.order : [];
      const orderedDash = dashSections.slice().sort((a, b) => {
        const ia = savedOrder.indexOf('sec:' + a);
        const ib = savedOrder.indexOf('sec:' + b);
        if (ia === -1 && ib === -1) return 0;
        if (ia === -1) return 1;
        if (ib === -1) return -1;
        return ia - ib;
      });
      const secLabel = (sec) => sec === 'Neteja' ? t('cleaningTitle') : (sec === 'Assegurança' ? t('insuranceTitle') : sec);
      const normKey = (k) => String(k || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      const cards = orderedDash.map(sec => {
        const secItems = items.filter(c => c.seccio === sec);
        if (secItems.length === 0) return '';
        const nameItem = secItems.find(c => /companyia|empresa|proveidor|nom|contacte/.test(normKey(c.clau))) ||
          secItems.find(c => !/tel|mobil|movil|whatsapp|data|fecha|renovaci|freq/.test(normKey(c.clau)));
        const rawName = nameItem ? String(nameItem.valor || '').trim() : '';
        const nameVal = (rawName && !isBogusEpochDate_(rawName)) ? rawName : '';
        const phoneLinks = secItems
          .filter(c => /tel|mobil|movil|whatsapp/.test(normKey(c.clau)) || /\d{7,}/.test(String(c.valor || '').replace(/\D/g, '')))
          .map(c => linkifyPhonesHtml_(c.valor, false))
          .filter(Boolean)
          .filter(html => html.includes('href="tel:'));
        if (!nameVal && phoneLinks.length === 0) return '';
        return `<div class="point-card" style="padding:10px 14px;"><div class="kpi-label">${escapeHtml(secLabel(sec))}</div><div><strong>${escapeHtml(nameVal || '—')}</strong>${phoneLinks.length > 0 ? ` · ${phoneLinks.join(' · ')}` : ''}</div></div>`;
      }).filter(Boolean);
      if (cards.length === 0) return '';
      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
            <h2 class="card-title-row" style="margin:0;"><span class="card-title-icon">${icon('phone')}</span> ${escapeHtml(t('usefulPhonesTitle'))}</h2>
            <button type="button" class="btn btn-sm" data-call="navigate" data-args='["services"]'>${escapeHtml(t('viewServicesBtn'))}</button>
          </div>
          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
            ${cards.join('')}
          </div>
        </div>`;
    })()}
    </div>`;
}



// Accions de la pàgina d'inici (cridades des de data-call; vegeu app.js)
function openPendingReviewMovs_() {
  window._trTab = 'MOVS'; window._trYear = 'ALL'; window._trCatFilter = null; window._trFilter = 'PEND';
  navigate('treasury');
}

function dismissPinBanner_(el) {
  window._pinBannerDismissed = true;
  const banner = el.closest('.pin-banner');
  if (banner) banner.remove();
}
