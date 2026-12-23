registerActions({
  'tr-month-filter': (el) => toggleTreasuryMonthFilter(Number(el.dataset.month)),
  'tr-quick-cat': (el) => quickUpdateMovement(el.dataset.id, el.value, null),
  'tr-quick-conciliar': (el) => quickUpdateMovement(el.dataset.id, null, 'Conciliat'),
  'tr-review-movement': (el) => modalReviewMovement(el.dataset.id),
  'tr-batch-quotas': (el) => modalBatchQuotas_(el.dataset.yr),
  'tr-submit-quota-edit': (el) => submitQuotaEdit_(el.dataset.yr, Number(el.dataset.row), Number(el.dataset.col), el.dataset.pis),
  'tr-submit-batch-quotas': (el) => submitBatchQuotas_(el.dataset.yr),
  'tr-batch-derrama': (el) => modalBatchDerrama_(el.dataset.id),
  'tr-edit-derrama': (el) => modalEditDerrama_(el.dataset.id),
  'tr-delete-derrama': (el) => deleteDerramaConfirm_(el.dataset.id),
  'tr-submit-derrama': (el) => submitDerrama_(el.dataset.id || ''),
  'tr-derrama-per-flat': (el) => onDerramaPerFlatInput_(Number(el.dataset.flats)),
  'tr-derrama-total': (el) => onDerramaTotalInput_(Number(el.dataset.flats)),
  'tr-submit-derrama-payment': (el) => submitDerramaPayment_(el.dataset.id, el.dataset.pis),
  'tr-submit-batch-derrama': (el) => submitBatchDerrama_(el.dataset.id),
  'tr-submit-review-movement': (el) => submitReviewMovement(el.dataset.id)
});

async function loadTreasury(yr) {
  try {
    const res = await callApi('getTreasuryData', window.STATE.token, yr);
    window.STATE.cache.treasury = res;
    if (res && res.quotaYear === getCurrentYearSuffix_()) {
      window.STATE.cache.currentQuotas = { year: res.quotaYear, quotas: res.quotas };
    }
    saveDataCache_();
    renderTreasury_(res);
  } catch (err) { onGasError(err); }
}

const _dateDMYCache = new Map();

function parseDateDMY_(str) {
  const s = String(str || '').trim();
  if (!s) return null;
  if (_dateDMYCache.has(s)) return _dateDMYCache.get(s);
  let res = null;
  if (!(typeof isBogusEpochDate_ === 'function' && isBogusEpochDate_(s))) {
    const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (dmy) {
      res = { y: dmy[3], m: Number(dmy[2]), d: Number(dmy[1]) };
    } else {
      const iso = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
      if (iso) {
        res = { y: iso[1], m: Number(iso[2]), d: Number(iso[3]) };
      } else {
        const dt = new Date(s.replace(/\s*\([^)]*\)\s*$/, ''));
        if (!isNaN(dt.getTime())) {
          res = { y: String(dt.getFullYear()), m: dt.getMonth() + 1, d: dt.getDate() };
        }
      }
    }
  }
  if (_dateDMYCache.size > 2000) _dateDMYCache.clear();
  _dateDMYCache.set(s, res);
  return res;
}

function getFilteredTreasuryMovs_(allMovs) {
  const selYear = window._trYear || 'ALL';
  const catFilter = window._trCatFilter || null;
  const monthFilter = window._trMonth || null;
  const q = String(window._trSearch || '').trim().toLowerCase();
  const filter = window._trFilter || 'ALL';
  return (allMovs || []).filter(m => {
    if (selYear !== 'ALL' || monthFilter) {
      const p = parseDateDMY_(m.data);
      if (selYear !== 'ALL' && (!p || p.y !== selYear)) return false;
      if (monthFilter && (!p || p.m !== monthFilter)) return false;
    }
    if (catFilter && (m.categoria || 'Altres') !== catFilter) return false;
    if (filter === 'PEND' && !String(m.estat || '').toLowerCase().includes('pendent')) return false;
    if (filter === 'IN' && m.import < 0) return false;
    if (filter === 'OUT' && m.import >= 0) return false;
    if (q) {
      const hay = `${m.concepte || ''} ${m.referencia || ''} ${m.categoria || ''} ${Number(m.import || 0).toFixed(2)}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function formatDateShort_(str) {
  const p = parseDateDMY_(str);
  if (!p) return String(str || '');
  return `${String(p.d).padStart(2, '0')}/${String(p.m).padStart(2, '0')}/${p.y}`;
}

function renderTreasury_(res) {
  if (!res) return;
  const cats = ['Quota / Ingrés', 'Derrama', 'Neteja', 'Subministraments · Llum', 'Subministraments · Aigua', 'Assegurança', 'Manteniment bancari', 'Taxes i Administració', 'Reformes i Reparacions', 'Altres'];
  window._treasuryCats = cats;

  if (!window._trTab) window._trTab = 'MOVS';
  if (!window._trLimit) window._trLimit = 80;
  const subTabsHtml = `
    <div class="filter-pills" style="margin-bottom:14px;">
      <button type="button" class="pill-btn ${window._trTab === 'MOVS' ? 'active' : ''}" data-call="setTreasuryTab_" data-args='["MOVS"]'>${icon('trending-up')} ${t('tabMovements')}</button>
      <button type="button" class="pill-btn ${window._trTab === 'QUOTAS' ? 'active' : ''}" data-call="setTreasuryTab_" data-args='["QUOTAS"]'>${icon('myflat')} ${t('tabQuotas')}</button>
      <button type="button" class="pill-btn ${window._trTab === 'DERRAMES' ? 'active' : ''}" data-call="setTreasuryTab_" data-args='["DERRAMES"]'>${icon('alert')} ${t('tabDerrames')}</button>
    </div>`;

  if (window._trTab === 'QUOTAS') {
    renderQuotasTab_(res, subTabsHtml);
    return;
  }
  if (window._trTab === 'DERRAMES') {
    renderDerramesTab_(res, subTabsHtml);
    return;
  }

  const allMovs = res.movements || [];
  const yearsSet = new Set();
  const byYear = {};
  allMovs.forEach(m => {
    const p = parseDateDMY_(m.data);
    const y = (p && p.y) ? p.y : '—';
    if (p && p.y) yearsSet.add(p.y);
    if (!byYear[y]) byYear[y] = { in: 0, out: 0 };
    const val = Number(m.import) || 0;
    if (val >= 0) byYear[y].in += val;
    else byYear[y].out += Math.abs(val);
  });
  const years = Array.from(yearsSet).sort((a, b) => b.localeCompare(a));
  if (!window._trYear || (window._trYear !== 'ALL' && !years.includes(window._trYear))) {
    window._trYear = years[0] || 'ALL';
  }
  if (!window._trFilter) window._trFilter = 'ALL';

  const selYear = window._trYear;
  const yearMovs = selYear === 'ALL'
    ? allMovs
    : allMovs.filter(m => { const p = parseDateDMY_(m.data); return p && p.y === selYear; });

  const ORDINARY_CATS = new Set(['Neteja', 'Subministraments · Llum', 'Subministraments · Aigua', 'Assegurança', 'Manteniment bancari']);
  let totalIn = 0, totalOut = 0, ordinaryOut = 0, extraOut = 0;
  const activeMonths = new Set();
  const months = Array.from({ length: 12 }, () => ({ in: 0, out: 0 }));
  yearMovs.forEach(m => {
    const val = Number(m.import) || 0;
    if (val >= 0) {
      totalIn += val;
    } else {
      const absV = Math.abs(val);
      totalOut += absV;
      if (ORDINARY_CATS.has(m.categoria)) ordinaryOut += absV;
      else extraOut += absV;
    }
    const p = parseDateDMY_(m.data);
    if (p && p.m >= 1 && p.m <= 12) {
      activeMonths.add(`${p.y}-${p.m}`);
      if (val >= 0) months[p.m - 1].in += val;
      else months[p.m - 1].out += Math.abs(val);
    }
  });
  const surplus = totalIn - totalOut;
  const ordinarySurplus = totalIn - ordinaryOut;
  const avgMonthlyFixed = activeMonths.size > 0 ? (ordinaryOut / activeMonths.size) : 0;
  const maxBar = Math.max(1, ...months.map(x => Math.max(x.in, x.out)));
  const monthNames = t('monthsShort');

  // Filtre de taula (inclou filtre per categoria clicable)
  const catFilter = window._trCatFilter || null;

  const monthFilter = window._trMonth || null; // 1..12
  const movsAfterFilters = getFilteredTreasuryMovs_(allMovs);

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navTreasury'))}
    ${subTabsHtml}
    ${res.isBoard ? `<div class="card" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;"><input type="file" id="csv-file-input" accept=".csv,.xls,.xlsx" aria-label="CaixaBank" style="width:auto;margin:0;"><button type="button" class="btn btn-primary" data-call="uploadBankCsv" data-args='["$el"]'>${icon('upload')} ${t('importCsv')}</button></div>` : ''}

    <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
      <label for="tr-year-sel" style="margin:0;">${t('yearLabel')}</label>
      <select id="tr-year-sel" data-change-call="onTreasuryYearChange_" data-args='["$el"]' style="width:auto;margin:0;min-height:34px;">
        ${years.map(y => `<option value="${y}" ${selYear === y ? 'selected' : ''}>${y}</option>`).join('')}
        <option value="ALL" ${selYear === 'ALL' ? 'selected' : ''}>${t('allYears')}</option>
      </select>
    </div>

    <div class="grid-kpi">
      <div class="card">
        <div class="kpi-label">${t('incomes')} (${selYear === 'ALL' ? 'Total' : selYear})</div>
        <div class="kpi-val" style="color:var(--success);">+${escapeHtml(formatEur(totalIn))}</div>
      </div>
      <div class="card">
        <div class="kpi-label">${t('expenses')} (${selYear === 'ALL' ? 'Total' : selYear})</div>
        <div class="kpi-val" style="color:var(--danger);">${escapeHtml(formatEurNeg(totalOut))}</div>
      </div>
      <div class="card">
        <div class="kpi-label">${surplus >= 0 ? t('surplus') : t('deficit')} (${selYear === 'ALL' ? 'Total' : selYear})</div>
        <div class="kpi-val" style="color:${surplus >= 0 ? 'var(--success)' : 'var(--danger)'};">${surplus >= 0 ? '+' : ''}${escapeHtml(formatEur(surplus))}</div>
      </div>
    </div>

    <div class="grid-kpi">
      <div class="card">
        <div class="kpi-label">${t('ordinaryExpenses')}</div>
        <div class="kpi-val" style="font-size:20px;">${escapeHtml(formatEurNeg(ordinaryOut))}</div>
        <div style="font-size:12px;color:var(--muted);">${t('avgMonthlyFixed')}: ${escapeHtml(formatEur(avgMonthlyFixed))}</div>
      </div>
      <div class="card">
        <div class="kpi-label">${t('extraordinaryExpenses')}</div>
        <div class="kpi-val" style="font-size:20px;color:var(--warning);">${escapeHtml(formatEurNeg(extraOut))}</div>
      </div>
      <div class="card">
        <div class="kpi-label">${t('ordinarySurplus')}</div>
        <div class="kpi-val" style="font-size:20px;color:${ordinarySurplus >= 0 ? 'var(--success)' : 'var(--danger)'};">${ordinarySurplus >= 0 ? '+' : ''}${escapeHtml(formatEur(ordinarySurplus))}</div>
      </div>
    </div>

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
        <h2 style="margin:0;">${t('monthlyTrend')} (${selYear === 'ALL' ? t('filterAll') : selYear})</h2>
        ${monthFilter ? `<button type="button" class="btn btn-sm" data-action="tr-month-filter" data-month="${Number(monthFilter)}">✕ ${escapeHtml(monthNames[monthFilter - 1])} · ${escapeHtml(t('clearMonthFilter'))}</button>` : ''}
      </div>
      <div class="chart-bars">
        ${months.map((m, idx) => {
          const hIn = m.in > 0 ? Math.max(4, Math.round((m.in / maxBar) * 115)) : 2;
          const hOut = m.out > 0 ? Math.max(4, Math.round((m.out / maxBar) * 115)) : 2;
          const isSel = monthFilter === (idx + 1);
          return `<div class="bar-month ${isSel ? 'is-selected' : ''}" role="button" tabindex="0" data-action="tr-month-filter" data-month="${idx + 1}" title="${monthNames[idx]}: +${formatEur(m.in)} / ${formatEurNeg(m.out)}">
            <div class="bar-pair">
              <div class="bar-in" style="height:${hIn}px;"></div>
              <div class="bar-out" style="height:${hOut}px;"></div>
            </div>
            <span class="bar-lbl">${monthNames[idx]}</span>
          </div>`;
        }).join('')}
      </div>
      <div class="chart-legend" style="justify-content:space-between;align-items:center;">
        <div style="display:flex;gap:16px;">
          <span><i class="dot-in"></i>${t('incomes')}</span>
          <span><i class="dot-out"></i>${t('expenses')}</span>
        </div>
        ${monthFilter ? `<span class="badge">${escapeHtml(monthNames[monthFilter - 1])}: <span style="color:var(--success);">+${escapeHtml(formatEur(months[monthFilter - 1].in))}</span> / <span style="color:var(--danger);">${escapeHtml(formatEurNeg(months[monthFilter - 1].out))}</span></span>` : ''}
      </div>
    </div>

    <div class="card">
      <h2 style="margin-top:0;">${t('annualTrend')}</h2>
      <div class="table-wrap">
        <table>
          <thead><tr><th>${t('colYear')}</th><th>${t('incomes')}</th><th>${t('expenses')}</th><th>${t('surplus')} / ${t('deficit')}</th></tr></thead>
          <tbody>
            ${Object.keys(byYear).sort((a, b) => b.localeCompare(a)).map(y => {
              const d = byYear[y];
              const diff = d.in - d.out;
              return `<tr>
                <td><strong>${escapeHtml(y)}</strong></td>
                <td style="color:var(--success);">+${escapeHtml(formatEur(d.in))}</td>
                <td style="color:var(--danger);">${escapeHtml(formatEurNeg(d.out))}</td>
                <td style="font-weight:700;color:${diff >= 0 ? 'var(--success)' : 'var(--danger)'};">${diff >= 0 ? '+' : ''}${escapeHtml(formatEur(diff))}</td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>

    ${(() => {
      const byCat = {};
      yearMovs.forEach(m => {
        const v = Number(m.import) || 0;
        if (v < 0) {
          const cat = m.categoria || 'Altres';
          byCat[cat] = (byCat[cat] || 0) + Math.abs(v);
        }
      });
      const catList = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
      if (catList.length === 0) return '';
      return `<div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
          <h2 style="margin:0;">${t('expensesByCategory')} (${selYear === 'ALL' ? t('filterAll') : selYear})</h2>
          ${catFilter ? `<button type="button" class="btn btn-sm" data-call="clearTreasuryCatFilter_">✕ ${t('clearCatFilter')}</button>` : ''}
        </div>
        ${catList.map(([cat, amt]) => {
          const pct = totalOut > 0 ? Math.round((amt / totalOut) * 100) : 0;
          const isOrd = ORDINARY_CATS.has(cat);
          const isSelected = catFilter === cat;
          return `<div role="button" tabindex="0" data-cat="${escapeHtml(cat)}" data-call="toggleTreasuryCatFilter_" data-args='["$ds.cat"]' data-key-click="1" style="margin-bottom:10px;padding:6px 8px;border-radius:8px;cursor:pointer;border:1px solid ${isSelected ? 'var(--primary)' : 'transparent'};background:${isSelected ? 'var(--primary-container)' : 'transparent'};">
            <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:4px;gap:8px;flex-wrap:wrap;">
              <span><strong>${escapeHtml(tVal(cat))}</strong> <span class="badge" style="font-size:10px;padding:1px 6px;">${isOrd ? t('tagOrdinary') : t('tagExtra')}</span></span>
              <span>${escapeHtml(formatEurNeg(amt))} (${pct}%)</span>
            </div>
            <div style="height:8px;background:var(--surface-container);border-radius:999px;overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:${isOrd ? 'var(--primary)' : 'var(--warning)'};border-radius:999px;"></div>
            </div>
          </div>`;
        }).join('')}
      </div>`;
    })()}

    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:10px;">
        <h2 style="margin:0;">${t('bankMovements')} (<span id="tr-movs-count">${movsAfterFilters.length}</span>)${catFilter ? ` · <span class="badge">${escapeHtml(tVal(catFilter))}</span>` : ''}${monthFilter ? ` · <span class="badge">${escapeHtml(monthNames[monthFilter - 1])}</span>` : ''}</h2>
        <input type="search" id="tr-search" value="${escapeHtml(window._trSearch || '')}" placeholder="${t('searchMovements')}" aria-label="${t('searchMovements')}" data-input-call="onTreasurySearchInput_" data-args='["$el"]' style="width:auto;min-width:220px;max-width:100%;margin:0;min-height:36px;">
      </div>
      <div class="filter-pills" id="tr-filter-pills">
        <button type="button" class="pill-btn ${window._trFilter === 'ALL' ? 'active' : ''}" data-tr-filter="ALL" data-call="setTreasuryFilter" data-args='["ALL"]'>${t('filterAll')}</button>
        <button type="button" class="pill-btn ${window._trFilter === 'PEND' ? 'active' : ''}" data-tr-filter="PEND" data-call="setTreasuryFilter" data-args='["PEND"]'>${t('filterPend')}</button>
        <button type="button" class="pill-btn ${window._trFilter === 'IN' ? 'active' : ''}" data-tr-filter="IN" data-call="setTreasuryFilter" data-args='["IN"]'>${t('incomes')}</button>
        <button type="button" class="pill-btn ${window._trFilter === 'OUT' ? 'active' : ''}" data-tr-filter="OUT" data-call="setTreasuryFilter" data-args='["OUT"]'>${t('expenses')}</button>
      </div>
      <div class="table-wrap" id="tr-movs-wrap">
        ${buildTreasuryMovsTableHtml_(movsAfterFilters, res.isBoard, cats)}
      </div>
    </div>
    <div class="card"><h2 style="margin-top:0;">${t('taxesBankDocs')}</h2><div class="doc-list" style="margin-bottom:0;">${(res.taxesFiles || []).concat(res.bancoFiles || []).map(f => `<a class="doc-link" href="${escapeHtml(safeUrl_(f.url))}" target="_blank" rel="noopener"><span>${escapeHtml(f.name)}</span>${icon('external-link')}</a>`).join('')}</div></div>`;

}

function toggleTreasuryCatFilter_(cat) {
  window._trCatFilter = (window._trCatFilter === cat) ? null : cat;
  window._trLimit = 80;
  renderTreasury_(window.STATE.cache.treasury);
}

function toggleTreasuryMonthFilter(monthNum) {
  window._trMonth = (window._trMonth === monthNum) ? null : monthNum;
  window._trLimit = 80;
  renderTreasury_(window.STATE.cache.treasury);
}

function setTreasuryFilter(filter) {
  window._trFilter = filter;
  window._trLimit = 80;
  if (filter === 'PEND' && window._trYear !== 'ALL') {
    window._trYear = 'ALL';
    renderTreasury_(window.STATE.cache.treasury);
    return;
  }
  document.querySelectorAll('#tr-filter-pills .pill-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-tr-filter') === filter);
  });
  updateTreasuryMovsTable_();
}

function loadMoreTreasuryMovs() {
  window._trLimit = (window._trLimit || 80) + 80;
  updateTreasuryMovsTable_();
}

function clearAllTreasuryFilters() {
  window._trSearch = '';
  window._trCatFilter = null;
  window._trMonth = null;
  window._trFilter = 'ALL';
  window._trLimit = 80;
  renderTreasury_(window.STATE.cache.treasury);
}

function buildTreasuryMovsTableHtml_(list, isBoard, cats) {
  if (!list || list.length === 0) {
    const hasFilters = Boolean(window._trSearch || window._trCatFilter || window._trMonth || (window._trFilter && window._trFilter !== 'ALL'));
    return `<div class="empty-state">
      <div>${escapeHtml(t('noMovementsMatch'))}</div>
      ${hasFilters ? `<button type="button" class="btn btn-sm" style="margin-top:10px;" data-call="clearAllTreasuryFilters">${escapeHtml(t('clearAllFilters'))}</button>` : ''}
    </div>`;
  }
  const limit = window._trLimit || 80;
  const visible = list.slice(0, limit);
  const hasMore = list.length > visible.length;
  const countLabel = t('showingXofY').replace('{x}', visible.length).replace('{y}', list.length);

  return `<table class="mobile-cards"><thead><tr><th>${t('colDate')}</th><th>${t('colConcept')}</th><th>${t('colAmount')}</th><th>${t('colBalance')}</th><th>${t('colCategory')}</th><th>${t('colRef')}</th><th>${t('colStatus')}</th>${isBoard ? `<th>${t('colActions')}</th>` : ''}</tr></thead>
    <tbody>${visible.map(m => {
      const isPend = String(m.estat || '').toLowerCase().includes('pendent');
      const catCell = isBoard
        ? `<select aria-label="${t('colCategory')}" data-change-action="tr-quick-cat" data-id="${escapeHtml(m.idHash)}" style="margin:0;padding:3px 6px;min-height:30px;font-size:12px;min-width:140px;">${cats.map(c => `<option value="${escapeHtml(c)}" ${m.categoria === c ? 'selected' : ''}>${escapeHtml(tVal(c))}</option>`).join('')}</select>`
        : escapeHtml(tVal(m.categoria));
      const actionCell = isBoard
        ? `<td data-label="" style="white-space:nowrap;display:flex;gap:4px;">${isPend ? `<button type="button" class="btn btn-sm btn-icon" style="background:var(--success-bg);border-color:var(--success);color:var(--success);" data-action="tr-quick-conciliar" data-id="${escapeHtml(m.idHash)}" title="${escapeHtml(t('reconcileBtn'))}" aria-label="${escapeHtml(t('reconcileBtn'))}">${icon('check')}</button>` : ''}<button type="button" class="btn btn-sm btn-icon" data-action="tr-review-movement" data-id="${escapeHtml(m.idHash)}" aria-label="${t('reviewMovement')}">${icon('edit')}</button></td>`
        : '';
      return `<tr>
        <td data-label="${escapeHtml(t('colDate'))}">${escapeHtml(formatDateShort_(m.data))}</td>
        <td data-label="${escapeHtml(t('colConcept'))}">${escapeHtml(m.concepte)}</td>
        <td data-label="${escapeHtml(t('colAmount'))}" style="color:${m.import >= 0 ? 'var(--success)' : 'var(--danger)'};font-weight:600;">${escapeHtml(formatEur(m.import))}</td>
        <td data-label="${escapeHtml(t('colBalance'))}">${escapeHtml(formatEur(m.saldo))}</td>
        <td data-label="${escapeHtml(t('colCategory'))}">${catCell}</td>
        <td data-label="${escapeHtml(t('colRef'))}" style="font-size:12px;color:var(--muted);">${escapeHtml(m.referencia || '—')}</td>
        <td data-label="${escapeHtml(t('colStatus'))}"><span class="badge ${isPend ? 'badge-warn' : 'badge-ok'}">${escapeHtml(tVal(m.estat))}</span></td>
        ${actionCell}
      </tr>`;
    }).join('')}</tbody></table>
    <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;">
      <span style="font-size:12px;color:var(--muted);">${escapeHtml(countLabel)}</span>
      ${hasMore ? `<button type="button" class="btn btn-sm" data-call="loadMoreTreasuryMovs">${escapeHtml(t('loadMore'))}</button>` : ''}
    </div>`;
}

function updateTreasuryMovsTable_() {
  const res = window.STATE.cache.treasury;
  if (!res) return;
  const cats = window._treasuryCats || [];
  const filtered = getFilteredTreasuryMovs_(res.movements || []);
  const wrap = document.getElementById('tr-movs-wrap');
  const cnt = document.getElementById('tr-movs-count');
  if (cnt) cnt.textContent = String(filtered.length);
  if (wrap) wrap.innerHTML = buildTreasuryMovsTableHtml_(filtered, res.isBoard, cats);
}

async function quickUpdateMovement(idHash, newCat, newStat) {
  const movs = (window.STATE.cache.treasury && window.STATE.cache.treasury.movements) || [];
  const target = movs.find(x => x.idHash === idHash);
  if (!target) return;
  const prevCat = target.categoria;
  const prevStat = target.estat;
  const categoria = newCat !== null ? newCat : prevCat;
  const estat = newStat !== null ? newStat : prevStat;
  const referencia = target.referencia || '';

  target.categoria = categoria;
  target.estat = estat;
  if (window.STATE.cache.dashboard && window.STATE.cache.dashboard.bank) {
    window.STATE.cache.dashboard.bank.pendingReview = movs.filter(x => String(x.estat || '').toLowerCase().includes('pendent')).length;
  }
  saveDataCache_();
  updateTreasuryMovsTable_();

  try {
    await callApi('updateBankMovement', window.STATE.token, idHash, categoria, estat, referencia);
    showToast(t('savedOk'), 'ok');
  } catch (err) {
    target.categoria = prevCat;
    target.estat = prevStat;
    if (window.STATE.cache.dashboard && window.STATE.cache.dashboard.bank) {
      window.STATE.cache.dashboard.bank.pendingReview = movs.filter(x => String(x.estat || '').toLowerCase().includes('pendent')).length;
    }
    saveDataCache_();
    updateTreasuryMovsTable_();
    onGasError(err);
  }
}

function formatPis_(val) {
  const s = String(val || '').trim();
  if (/^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+[A-Z][a-z]{2}\s+\d{2}\s+\d{4}/.test(s)) {
    const d = new Date(s);
    if (!isNaN(d.getTime())) return `${d.getDate()}-${d.getMonth() + 1}`;
  }
  return s;
}

function getQuotaDefs_(showAll) {
  const monthNames = t('monthsShort');
  return showAll
    ? monthNames.map((lbl, idx) => ({ label: lbl, idx, col: idx + 4 }))
    : [
        { label: `T1 (${monthNames[0]})`, idx: 0, col: 4 },
        { label: `T2 (${monthNames[3]})`, idx: 3, col: 7 },
        { label: `T3 (${monthNames[6]})`, idx: 6, col: 10 },
        { label: `T4 (${monthNames[9]})`, idx: 9, col: 13 }
      ];
}

function buildQuotasCardBodyHtml_(res, showAll, hasOtherMonths) {
  const yr = res.quotaYear || getCurrentYearSuffix_();
  const quotas = res.quotas || [];
  const myPis = (window.STATE.session && window.STATE.session.pis || '').trim().toLowerCase();
  const qDefs = getQuotaDefs_(showAll);
  const qCheckIndices = [0, 3, 6, 9];
  const otherMonths = hasOtherMonths !== undefined
    ? hasOtherMonths
    : quotas.some(q => (q.months || []).some((m, idx) => !qCheckIndices.includes(idx) && m && m.val !== ''));

  return `
    ${otherMonths && !showAll ? `<p style="margin:0 0 10px;font-size:12px;color:var(--muted);">ℹ️ ${escapeHtml(t('otherMonthsNote'))}</p>` : ''}
    <div class="table-wrap">
      <table class="mobile-cards">
        <thead><tr><th>${t('colFlat')}</th><th>${t('name')}</th>${qDefs.map(d => `<th>${escapeHtml(d.label)}</th>`).join('')}<th>Total</th></tr></thead>
        <tbody>
          ${quotas.map(q => {
            const pisLabel = formatPis_(q.pis);
            const isMine = myPis && pisLabel.toLowerCase() === myPis;
            return `<tr class="${isMine ? 'row-highlight' : ''}">
            <td data-label="${escapeHtml(t('colFlat'))}"><strong>${escapeHtml(pisLabel)}</strong></td>
            <td data-label="${escapeHtml(t('name'))}">${escapeHtml(q.nom)}</td>
            ${qDefs.map(d => {
              const m = (q.months && q.months[d.idx]) || { val: '', colIndex: d.col };
              const v = m.val || '';
              const cls = v ? 'badge-ok' : 'badge-warn';
              const txt = v ? (isNaN(Number(v)) ? v : `${v} €`) : '—';
              return res.isBoard
                ? `<td data-label="${escapeHtml(d.label)}"><button type="button" class="btn btn-sm btn-quota-cell ${v ? '' : 'badge-warn'}" data-yr="${escapeHtml(yr)}" data-row="${q.rowNumber}" data-col="${d.col}" data-pis="${escapeHtml(pisLabel)}" data-label="${escapeHtml(d.label)}" data-val="${escapeHtml(v)}" data-call="modalEditQuota_" data-args='["$ds.yr","$num.row","$num.col","$ds.pis","$ds.label","$ds.val"]'>${escapeHtml(txt)}</button></td>`
                : `<td data-label="${escapeHtml(d.label)}"><span class="badge ${cls}">${escapeHtml(txt)}</span></td>`;
            }).join('')}
            <td data-label="Total"><strong>${escapeHtml(q.total || '0')} €</strong></td>
          </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
}

function toggleQuotasAllMonths_() {
  const res = window.STATE && window.STATE.cache && window.STATE.cache.treasury;
  if (!res) {
    loadTreasury(getCurrentYearSuffix_());
    return;
  }
  window._trQuotasAllMonths = !window._trQuotasAllMonths;
  const showAll = Boolean(window._trQuotasAllMonths);
  const btn = document.getElementById('btn-toggle-quotas-months');
  const card = document.getElementById('quotas-table-card');
  if (btn && card) {
    btn.textContent = showAll ? t('showQuarterly') : t('showAllMonths');
    btn.setAttribute('aria-pressed', showAll ? 'true' : 'false');
    card.innerHTML = buildQuotasCardBodyHtml_(res, showAll);
  } else {
    renderTreasury_(res);
  }
}

function renderQuotasTab_(res, subTabsHtml) {
  const yr = res.quotaYear || getCurrentYearSuffix_();
  const avail = res.availableQuotaYears || [];
  const allYrChoices = getQuotaYearChoices_(avail);
  const quotas = res.quotas || [];
  const showAll = Boolean(window._trQuotasAllMonths);

  const qCheckIndices = [0, 3, 6, 9];
  let totalCobrat = 0, pisosOk = 0, quotesPendents = 0, hasOtherMonths = false;
  quotas.forEach(q => {
    const rowSum = Number(String(q.total || '0').replace(',', '.')) || 0;
    totalCobrat += rowSum;
    let paidCount = 0;
    qCheckIndices.forEach(idx => {
      const hasAny = [0, 1, 2].some(off => {
        const m = q.months && q.months[idx + off];
        return m && m.val !== '';
      });
      if (hasAny) paidCount++;
      else quotesPendents++;
    });
    if (paidCount === 4) pisosOk++;
    (q.months || []).forEach((m, idx) => {
      if (!qCheckIndices.includes(idx) && m && m.val !== '') hasOtherMonths = true;
    });
  });
  const qSum = res.quotasSummary;
  const kpiTotalCobrat = qSum ? qSum.totalCollected : totalCobrat;
  const kpiPisosOk = qSum ? qSum.paidFlats : pisosOk;
  const kpiTotalFlats = qSum ? qSum.totalFlats : quotas.length;
  const kpiQuotesPendents = qSum ? qSum.pendingQuotas : quotesPendents;

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navTreasury'))}
    ${subTabsHtml}
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        <label for="q-year-sel" style="margin:0;">${t('yearLabel')}</label>
        <select id="q-year-sel" data-change-call="loadTreasury" data-args='["$value"]' style="width:auto;margin:0;min-height:34px;">
          ${allYrChoices.map(y => `<option value="${y}" ${yr === y ? 'selected' : ''}>20${y}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        ${res.isBoard && quotas.length > 0 ? `<button type="button" class="btn btn-sm btn-primary" data-action="tr-batch-quotas" data-yr="${escapeHtml(yr)}">${icon('edit')} ${escapeHtml(t('batchQuotasBtn'))}</button>` : ''}
        ${quotas.length > 0 ? `<button type="button" id="btn-toggle-quotas-months" class="btn btn-sm" aria-pressed="${showAll ? 'true' : 'false'}" data-call="toggleQuotasAllMonths_">${escapeHtml(showAll ? t('showQuarterly') : t('showAllMonths'))}</button>` : ''}
      </div>
    </div>

    ${quotas.length === 0 ? `<div class="card"><p style="margin:0;color:var(--muted);">${t('noQuotaSheet')}</p></div>` : `
      <div class="grid-kpi">
        <div class="card"><div class="kpi-label">${t('totalCollected')} (20${yr})</div><div class="kpi-val" style="color:var(--success);">${escapeHtml(formatEur(kpiTotalCobrat))}</div></div>
        <div class="card"><div class="kpi-label">${t('paidFlats')}</div><div class="kpi-val">${kpiPisosOk} / ${kpiTotalFlats}</div></div>
        <div class="card"><div class="kpi-label">${t('pendingQuotas')}</div><div class="kpi-val" style="color:${kpiQuotesPendents > 0 ? 'var(--warning)' : 'var(--success)'};">${kpiQuotesPendents}</div></div>
      </div>
      <div class="card" id="quotas-table-card">
        ${buildQuotasCardBodyHtml_(res, showAll, hasOtherMonths)}
      </div>
    `}`;
}

function modalEditQuota_(yr, rowNumber, colIndex, pis, label, currentVal) {
  openModal(`${t('editQuotaTitle')} · ${pis} (${label})`, `
    <form data-action="tr-submit-quota-edit" data-yr="${escapeHtml(yr)}" data-row="${Number(rowNumber)}" data-col="${Number(colIndex)}" data-pis="${escapeHtml(pis)}">
      <label for="m-qt-val">${t('quotaAmountHint')}</label>
      <input id="m-qt-val" value="${escapeHtml(currentVal)}" placeholder="180">
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

async function submitQuotaEdit_(yr, rowNumber, colIndex, pis) {
  const val = document.getElementById('m-qt-val').value;
  setModalBusy(true);
  try {
    await callApi('updateQuotaCell', window.STATE.token, yr, rowNumber, colIndex, val, pis);
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    loadTreasury(yr);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalBatchQuotas_(yr) {
  const tr = window.STATE.cache.treasury || {};
  const quotas = tr.quotas || [];
  if (quotas.length === 0) return;
  const showAll = Boolean(window._trQuotasAllMonths);
  const qDefs = getQuotaDefs_(showAll);
  const curMonthIdx = new Date().getMonth();
  const defaultIdx = showAll ? curMonthIdx : (curMonthIdx < 3 ? 0 : curMonthIdx < 6 ? 3 : curMonthIdx < 9 ? 6 : 9);
  const firstDef = qDefs.find(d => d.idx === defaultIdx) || qDefs[0];

  openModal(`${t('batchQuotasTitle')} · 20${yr}`, `
    <form data-action="tr-submit-batch-quotas" data-yr="${escapeHtml(yr)}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;align-items:end;margin-bottom:12px;">
        <div>
          <label for="m-bq-col">${escapeHtml(t('selectQuarterMonth'))}</label>
          <select id="m-bq-col" data-change-call="onBatchQuotaColChange_">
            ${qDefs.map(d => `<option value="${d.col}" data-idx="${d.idx}" ${d.col === firstDef.col ? 'selected' : ''}>${escapeHtml(d.label)}</option>`).join('')}
          </select>
        </div>
        <div>
          <label for="m-bq-common">${escapeHtml(t('applyToAllLabel'))}</label>
          <input id="m-bq-common" type="text" value="180" placeholder="180">
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" class="btn btn-sm" data-call="applyBatchQuotaAmount_" data-args='[false]'>${escapeHtml(t('applyAllBtn'))}</button>
        <button type="button" class="btn btn-sm" data-call="applyBatchQuotaAmount_" data-args='[true]'>${escapeHtml(t('applyEmptyBtn'))}</button>
      </div>
      <div style="max-height:320px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:8px;">
        ${quotas.map(q => {
          const curVal = (q.months && q.months[firstDef.idx] && q.months[firstDef.idx].val) || '';
          return `
            <div style="display:grid;grid-template-columns:70px 1fr 110px;gap:8px;align-items:center;padding:4px 0;border-bottom:1px solid var(--border);">
              <strong>${escapeHtml(formatPis_(q.pis))}</strong>
              <span style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(q.nom)}</span>
              <input type="text" class="bq-row-val" aria-label="${escapeHtml(t('amountLabel'))} ${escapeHtml(formatPis_(q.pis))}" data-row="${q.rowNumber}" data-pis="${escapeHtml(q.pis)}" value="${escapeHtml(curVal)}" placeholder="0" style="margin:0;min-height:32px;padding:4px 8px;">
            </div>`;
        }).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`, true);
}

function onBatchQuotaColChange_() {
  const sel = document.getElementById('m-bq-col');
  if (!sel) return;
  const opt = sel.options[sel.selectedIndex];
  const mIdx = Number(opt && opt.getAttribute('data-idx'));
  const quotas = (window.STATE.cache.treasury && window.STATE.cache.treasury.quotas) || [];
  document.querySelectorAll('#modal-body .bq-row-val').forEach(inp => {
    const rn = Number(inp.getAttribute('data-row'));
    const q = quotas.find(x => x.rowNumber === rn);
    inp.value = (q && q.months && q.months[mIdx] && q.months[mIdx].val) || '';
  });
}

function applyBatchQuotaAmount_(onlyEmpty) {
  const common = (document.getElementById('m-bq-common') || {}).value || '';
  document.querySelectorAll('#modal-body .bq-row-val').forEach(inp => {
    if (!onlyEmpty || String(inp.value || '').trim() === '') {
      inp.value = common;
    }
  });
}

async function submitBatchQuotas_(yr) {
  const colIndex = Number(document.getElementById('m-bq-col').value);
  const entries = Array.from(document.querySelectorAll('#modal-body .bq-row-val')).map(inp => ({
    rowNumber: Number(inp.getAttribute('data-row')),
    pis: inp.getAttribute('data-pis') || '',
    value: inp.value
  }));
  setModalBusy(true);
  try {
    await callApi('updateQuotaColumnBatch', window.STATE.token, yr, colIndex, entries);
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    loadTreasury(yr);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

async function createQuotaYear_(yr) {
  showToast(t('loading'));
  try {
    await callApi('createQuotaYearSheet', window.STATE.token, yr);
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    loadTreasury(yr);
  } catch (err) { onGasError(err); }
}

function getDerramaStats_(der) {
  if (der && der.stats) return der.stats;
  const pagaments = (der && der.pagaments) || [];
  let totalAssignat = 0, totalPagat = 0, pisosPagats = 0, pisosPendents = 0, pisosExempts = 0;
  pagaments.forEach(p => {
    if (p.estat === 'Exempt') { pisosExempts++; return; }
    totalAssignat += Number(p.importAssignat) || 0;
    totalPagat += Number(p.importPagat) || 0;
    if (p.estat === 'Pagat') pisosPagats++;
    else pisosPendents++;
  });
  return {
    totalAssignat: Math.round(totalAssignat * 100) / 100,
    totalPagat: Math.round(totalPagat * 100) / 100,
    totalPendent: Math.max(0, Math.round((totalAssignat - totalPagat) * 100) / 100),
    pisosTotal: pagaments.length - pisosExempts,
    pisosPagats,
    pisosPendents
  };
}

function renderDerramesTab_(res, subTabsHtml) {
  const derrames = res.derrames || [];
  const myPis = (window.STATE.session && window.STATE.session.pis || '').trim().toLowerCase();
  let sel = derrames.find(d => d.idDerrama === window._trDerramaId) || derrames[0] || null;
  if (sel) window._trDerramaId = sel.idDerrama;
  const st = sel ? getDerramaStats_(sel) : null;

  const works = (window.STATE.cache.works && window.STATE.cache.works.works) || null;
  if (!works && !window._wkSilentFetch) {
    window._wkSilentFetch = true;
    silentRefresh_('works');
  }
  const linkedWork = sel && sel.idObra && works ? works.find(w => w.id === sel.idObra) : null;

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navTreasury'))}
    ${subTabsHtml}
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;flex-wrap:wrap;">
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
        ${derrames.length > 0 ? `
          <label for="der-sel" style="margin:0;">${escapeHtml(t('derramaSelect'))}</label>
          <select id="der-sel" data-change-call="onTreasuryDerramaChange_" data-args='["$el"]' style="width:auto;margin:0;min-height:34px;">
            ${derrames.map(d => `<option value="${escapeHtml(d.idDerrama)}" ${sel && sel.idDerrama === d.idDerrama ? 'selected' : ''}>${escapeHtml(d.titol)} (${escapeHtml(tVal(d.estat))})</option>`).join('')}
          </select>
        ` : ''}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
        ${res.isBoard && sel ? `<button type="button" class="btn btn-sm btn-primary" data-action="tr-batch-derrama" data-id="${escapeHtml(sel.idDerrama)}">${icon('edit')} ${escapeHtml(t('derramaBatchBtn'))}</button>` : ''}
        ${res.isBoard ? `<button type="button" class="btn btn-sm ${sel ? '' : 'btn-primary'}" data-call="modalEditDerrama_">${icon('plus')} ${escapeHtml(t('newDerrama'))}</button>` : ''}
      </div>
    </div>

    ${!sel ? `<div class="card"><p style="margin:0;color:var(--muted);">${escapeHtml(t('noDerrames'))}</p></div>` : `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;flex-wrap:wrap;">
          <div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
              <h2 style="margin:0;">${escapeHtml(sel.titol)}</h2>
              <span class="badge ${sel.estat === 'Activa' ? 'badge-warn' : (sel.estat === 'Tancada' ? 'badge-ok' : 'badge-info')}">${escapeHtml(tVal(sel.estat))}</span>
              ${sel.dataLimit ? `<span class="badge">${escapeHtml(t('derramaDueDate'))}: ${escapeHtml(formatDateShort_(sel.dataLimit))}</span>` : ''}
            </div>
            ${sel.descripcio ? `<p style="margin:8px 0 0;color:var(--muted);font-size:13px;">${escapeHtml(sel.descripcio)}</p>` : ''}
            ${linkedWork ? `<p style="margin:6px 0 0;font-size:12px;"><a href="#" data-call="navigate" data-args='["works"]' data-prevent="1">${icon('works')} ${escapeHtml(linkedWork.titol)}</a></p>` : ''}
          </div>
          ${res.isBoard ? `
            <div style="display:flex;gap:6px;flex-wrap:wrap;">
              <button type="button" class="btn btn-sm" data-action="tr-edit-derrama" data-id="${escapeHtml(sel.idDerrama)}">${icon('edit')} ${escapeHtml(t('editDerrama'))}</button>
              <button type="button" class="btn btn-sm" style="color:var(--danger);" data-action="tr-delete-derrama" data-id="${escapeHtml(sel.idDerrama)}">${icon('trash')}</button>
            </div>` : ''}
        </div>
      </div>

      <div class="grid-kpi">
        <div class="card"><div class="kpi-label">${escapeHtml(t('derramaExpected'))}</div><div class="kpi-val">${escapeHtml(formatEur(st.totalAssignat))}</div></div>
        <div class="card"><div class="kpi-label">${escapeHtml(t('derramaCollected'))}</div><div class="kpi-val" style="color:var(--success);">${escapeHtml(formatEur(st.totalPagat))}</div></div>
        <div class="card"><div class="kpi-label">${escapeHtml(t('derramaPending'))}</div><div class="kpi-val" style="color:${st.totalPendent > 0 ? 'var(--warning)' : 'var(--success)'};">${escapeHtml(formatEur(st.totalPendent))}</div></div>
        <div class="card"><div class="kpi-label">${escapeHtml(t('derramaFlatsPaid'))}</div><div class="kpi-val">${st.pisosPagats} / ${st.pisosTotal}</div></div>
      </div>

      <div class="card">
        <div class="table-wrap">
          <table class="mobile-cards">
            <thead>
              <tr>
                <th>${t('colFlat')}</th>
                <th>${t('name')}</th>
                <th>${escapeHtml(t('derramaAssigned'))}</th>
                <th>${escapeHtml(t('derramaPaid'))}</th>
                <th>${t('colDate')}</th>
                <th>${t('colStatus')}</th>
                ${res.isBoard ? `<th>${t('colActions')}</th>` : ''}
              </tr>
            </thead>
            <tbody>
              ${(sel.pagaments || []).map(p => {
                const pisLabel = formatPis_(p.pis);
                const isMine = myPis && pisLabel.toLowerCase() === myPis;
                const cls = p.estat === 'Pagat' || p.estat === 'Exempt' ? 'badge-ok' : (p.estat === 'Parcial' ? 'badge-info' : 'badge-warn');
                return `<tr class="${isMine ? 'row-highlight' : ''}">
                  <td data-label="${escapeHtml(t('colFlat'))}"><strong>${escapeHtml(pisLabel)}</strong></td>
                  <td data-label="${escapeHtml(t('name'))}">${escapeHtml(p.nom)}</td>
                  <td data-label="${escapeHtml(t('derramaAssigned'))}">${escapeHtml(formatEur(p.importAssignat))}</td>
                  <td data-label="${escapeHtml(t('derramaPaid'))}"><strong>${escapeHtml(formatEur(p.importPagat))}</strong></td>
                  <td data-label="${escapeHtml(t('colDate'))}">${p.dataPagament ? escapeHtml(formatDateShort_(p.dataPagament)) : '—'}</td>
                  <td data-label="${escapeHtml(t('colStatus'))}"><span class="badge ${cls}">${escapeHtml(tVal(p.estat))}</span></td>
                  ${res.isBoard ? `
                    <td data-label="${escapeHtml(t('colActions'))}">
                      <div style="display:flex;gap:6px;flex-wrap:wrap;">
                        ${p.estat !== 'Pagat' && p.estat !== 'Exempt' ? `<button type="button" class="btn btn-sm btn-primary" style="min-height:28px;padding:2px 8px;" data-der="${escapeHtml(sel.idDerrama)}" data-pis="${escapeHtml(p.pis)}" data-amt="${p.importAssignat}" data-call="quickMarkDerramaPaid_" data-args='["$ds.der","$ds.pis","$num.amt"]'>${escapeHtml(t('derramaMarkPaidQuick'))}</button>` : ''}
                        <button type="button" class="btn btn-sm" style="min-height:28px;padding:2px 8px;" data-der="${escapeHtml(sel.idDerrama)}" data-pis="${escapeHtml(p.pis)}" data-call="modalEditDerramaPayment_" data-args='["$ds.der","$ds.pis"]'>${icon('edit')}</button>
                      </div>
                    </td>` : ''}
                </tr>`;
              }).join('')}
            </tbody>
          </table>
        </div>
      </div>
    `}`;
}

function modalEditDerrama_(idDerrama) {
  const tr = window.STATE.cache.treasury || {};
  const der = idDerrama ? (tr.derrames || []).find(d => d.idDerrama === idDerrama) : null;
  const works = (window.STATE.cache.works && window.STATE.cache.works.works) || [];
  const activeFlatsCount = Math.max(1, (tr.quotas || []).length || 12);
  const curYr = String(new Date().getFullYear());

  openModal(der ? t('editDerrama') : t('newDerrama'), `
    <form data-action="tr-submit-derrama" data-id="${escapeHtml(idDerrama || '')}">
      <label for="m-der-titol">${t('colTitle')}</label>
      <input id="m-der-titol" required value="${escapeHtml(der ? der.titol : '')}" placeholder="${escapeHtml(t('phDerramaTitle'))}">
      <label for="m-der-desc">${t('description') || 'Descripció'}</label>
      <textarea id="m-der-desc" rows="2" placeholder="${escapeHtml(t('phDerramaDesc'))}">${escapeHtml(der ? der.descripcio : '')}</textarea>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <label for="m-der-per-pis">${escapeHtml(t('derramaPerFlat'))}</label>
          <input id="m-der-per-pis" type="number" step="0.01" min="0" value="${der ? der.importPerPis : ''}" placeholder="300" data-input-action="tr-derrama-per-flat" data-flats="${Number(activeFlatsCount)}">
        </div>
        <div>
          <label for="m-der-total">${escapeHtml(t('derramaTotalTarget'))}</label>
          <input id="m-der-total" type="number" step="0.01" min="0" value="${der ? der.importTotal : ''}" placeholder="${activeFlatsCount * 300}" data-input-action="tr-derrama-total" data-flats="${Number(activeFlatsCount)}">
        </div>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <label for="m-der-limit">${escapeHtml(t('derramaDueDate'))}</label>
          <input id="m-der-limit" type="date" value="${escapeHtml(der ? der.dataLimit : `${curYr}-07-31`)}">
        </div>
        <div>
          <label for="m-der-estat">${t('colStatus')}</label>
          <select id="m-der-estat">
            <option value="Planificada" ${!der || der.estat === 'Planificada' ? 'selected' : ''}>${escapeHtml(tVal('Planificada'))}</option>
            <option value="Activa" ${der && der.estat === 'Activa' ? 'selected' : ''}>${escapeHtml(tVal('Activa'))}</option>
            <option value="Tancada" ${der && der.estat === 'Tancada' ? 'selected' : ''}>${escapeHtml(tVal('Tancada'))}</option>
          </select>
        </div>
      </div>
      <label for="m-der-obra">${escapeHtml(t('derramaLinkedWork'))}</label>
      <select id="m-der-obra">
        <option value="">—</option>
        ${works.map(w => `<option value="${escapeHtml(w.id)}" ${der && der.idObra === w.id ? 'selected' : ''}>${escapeHtml(w.titol)} (${escapeHtml(w.any)})</option>`).join('')}
      </select>
      ${der ? `
        <label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-weight:400;cursor:pointer;">
          <input type="checkbox" id="m-der-upd-pend" style="width:auto;margin:0;">
          <span>${escapeHtml(t('derramaUpdatePendingHint'))}</span>
        </label>` : ''}
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

function onDerramaPerFlatInput_(flatsCount) {
  const per = parseFloat((document.getElementById('m-der-per-pis') || {}).value);
  const totEl = document.getElementById('m-der-total');
  if (totEl && !isNaN(per) && flatsCount > 0) {
    totEl.value = Math.round(per * flatsCount * 100) / 100;
  }
}

function onDerramaTotalInput_(flatsCount) {
  const tot = parseFloat((document.getElementById('m-der-total') || {}).value);
  const perEl = document.getElementById('m-der-per-pis');
  if (perEl && !isNaN(tot) && flatsCount > 0) {
    perEl.value = Math.round((tot / flatsCount) * 100) / 100;
  }
}

async function submitDerrama_(idDerrama) {
  const payload = {
    idDerrama: idDerrama || undefined,
    titol: document.getElementById('m-der-titol').value.trim(),
    descripcio: document.getElementById('m-der-desc').value.trim(),
    importPerPis: Number(document.getElementById('m-der-per-pis').value) || 0,
    importTotal: Number(document.getElementById('m-der-total').value) || 0,
    dataLimit: document.getElementById('m-der-limit').value,
    any: (document.getElementById('m-der-limit').value || String(new Date().getFullYear())).slice(0, 4),
    estat: document.getElementById('m-der-estat').value,
    idObra: document.getElementById('m-der-obra').value,
    updatePendingAmounts: Boolean((document.getElementById('m-der-upd-pend') || {}).checked)
  };
  setModalBusy(true);
  try {
    const res = await callApi('saveDerrama', window.STATE.token, payload);
    if (res && res.idDerrama) window._trDerramaId = res.idDerrama;
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    const curQuotaYr = (window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_();
    loadTreasury(curQuotaYr);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function deleteDerramaConfirm_(idDerrama) {
  openConfirmModal(t('deleteDerramaConfirm'), async () => {
    showToast(t('loading'));
    try {
      await callApi('deleteDerrama', window.STATE.token, idDerrama);
      if (window._trDerramaId === idDerrama) window._trDerramaId = null;
      invalidateCaches_(['dashboard']);
      showToast(t('savedOk'), 'ok');
      const curQuotaYr = (window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_();
      loadTreasury(curQuotaYr);
    } catch (err) { onGasError(err); }
  });
}

async function quickMarkDerramaPaid_(idDerrama, pis, importAssignat) {
  showToast(t('loading'));
  try {
    await callApi('updateDerramaPayment', window.STATE.token, {
      idDerrama,
      pis,
      importPagat: Number(importAssignat) || 0
    });
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    const curQuotaYr = (window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_();
    loadTreasury(curQuotaYr);
  } catch (err) { onGasError(err); }
}

function modalEditDerramaPayment_(idDerrama, pis) {
  const der = ((window.STATE.cache.treasury && window.STATE.cache.treasury.derrames) || []).find(d => d.idDerrama === idDerrama);
  if (!der) return;
  const p = (der.pagaments || []).find(x => formatPis_(x.pis) === formatPis_(pis));
  if (!p) return;

  openModal(`${t('derramaEditPayment')} · ${formatPis_(p.pis)}`, `
    <p style="margin-top:0;font-size:13px;color:var(--muted);">${escapeHtml(p.nom)} · ${escapeHtml(der.titol)}</p>
    <form data-action="tr-submit-derrama-payment" data-id="${escapeHtml(idDerrama)}" data-pis="${escapeHtml(p.pis)}">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;">
        <div>
          <label for="m-dp-ass">${escapeHtml(t('derramaAssigned'))} (€)</label>
          <input id="m-dp-ass" type="number" step="0.01" min="0" value="${p.importAssignat}">
        </div>
        <div>
          <label for="m-dp-pag">${escapeHtml(t('derramaPaid'))} (€)</label>
          <input id="m-dp-pag" type="number" step="0.01" min="0" value="${p.importPagat}">
        </div>
      </div>
      <label for="m-dp-data">${t('colDate')}</label>
      <input id="m-dp-data" type="date" value="${escapeHtml(p.dataPagament)}">
      <label for="m-dp-notes">${t('colNotes')}</label>
      <input id="m-dp-notes" value="${escapeHtml(p.notes || '')}" placeholder="${escapeHtml(t('phPayNotes'))}">
      <label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-weight:400;cursor:pointer;">
        <input type="checkbox" id="m-dp-exempt" ${p.estat === 'Exempt' ? 'checked' : ''} style="width:auto;margin:0;">
        <span>${escapeHtml(tVal('Exempt'))}</span>
      </label>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

async function submitDerramaPayment_(idDerrama, pis) {
  const isExempt = Boolean((document.getElementById('m-dp-exempt') || {}).checked);
  const payload = {
    idDerrama,
    pis,
    importAssignat: Number(document.getElementById('m-dp-ass').value) || 0,
    importPagat: Number(document.getElementById('m-dp-pag').value) || 0,
    dataPagament: document.getElementById('m-dp-data').value,
    notes: document.getElementById('m-dp-notes').value.trim(),
    estat: isExempt ? 'Exempt' : ''
  };
  setModalBusy(true);
  try {
    await callApi('updateDerramaPayment', window.STATE.token, payload);
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    const curQuotaYr = (window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_();
    loadTreasury(curQuotaYr);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalBatchDerrama_(idDerrama) {
  const der = ((window.STATE.cache.treasury && window.STATE.cache.treasury.derrames) || []).find(d => d.idDerrama === idDerrama);
  if (!der || !(der.pagaments || []).length) return;

  openModal(`${t('derramaBatchTitle')} · ${der.titol}`, `
    <form data-action="tr-submit-batch-derrama" data-id="${escapeHtml(idDerrama)}">
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <button type="button" class="btn btn-sm" data-call="markAllBatchDerramaPaid_">${escapeHtml(t('derramaMarkAllPaid'))}</button>
      </div>
      <div style="max-height:340px;overflow-y:auto;border:1px solid var(--border);border-radius:10px;padding:8px;">
        ${der.pagaments.map(p => `
          <div style="display:grid;grid-template-columns:64px 1fr 95px 95px;gap:8px;align-items:center;padding:6px 0;border-bottom:1px solid var(--border);">
            <strong>${escapeHtml(formatPis_(p.pis))}</strong>
            <span style="font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(p.nom)}</span>
            <input type="number" step="0.01" min="0" class="bd-ass-val" aria-label="${escapeHtml(t('derramaAssigned'))} ${escapeHtml(formatPis_(p.pis))}" data-pis="${escapeHtml(p.pis)}" value="${p.importAssignat}" style="margin:0;min-height:32px;padding:4px 8px;" title="${escapeHtml(t('derramaAssigned'))}">
            <input type="number" step="0.01" min="0" class="bd-pag-val" aria-label="${escapeHtml(t('derramaPaid'))} ${escapeHtml(formatPis_(p.pis))}" data-pis="${escapeHtml(p.pis)}" value="${p.importPagat}" style="margin:0;min-height:32px;padding:4px 8px;" title="${escapeHtml(t('derramaPaid'))}">
          </div>
        `).join('')}
      </div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:14px;">
        <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`, true);
}

function markAllBatchDerramaPaid_() {
  document.querySelectorAll('#modal-body .bd-pag-val').forEach(inp => {
    const pis = inp.getAttribute('data-pis');
    const assInp = document.querySelector(`#modal-body .bd-ass-val[data-pis="${CSS.escape(pis)}"]`);
    if (assInp) inp.value = assInp.value;
  });
}

async function submitBatchDerrama_(idDerrama) {
  const entries = Array.from(document.querySelectorAll('#modal-body .bd-pag-val')).map(inp => {
    const pis = inp.getAttribute('data-pis');
    const assInp = document.querySelector(`#modal-body .bd-ass-val[data-pis="${CSS.escape(pis)}"]`);
    return {
      pis,
      importAssignat: Number(assInp ? assInp.value : 0) || 0,
      importPagat: Number(inp.value) || 0
    };
  });
  setModalBusy(true);
  try {
    await callApi('updateDerramaPaymentsBatch', window.STATE.token, idDerrama, entries);
    closeModal();
    invalidateCaches_(['dashboard']);
    showToast(t('savedOk'), 'ok');
    const curQuotaYr = (window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_();
    loadTreasury(curQuotaYr);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function modalReviewMovement(idHash) {
  const m = window.STATE.cache.treasury.movements.find(x => x.idHash === idHash);
  if (!m) return;
  const cats = window._treasuryCats || ['Altres'];
  const catOpts = cats.map(c => `<option value="${escapeHtml(c)}" ${m.categoria === c ? 'selected' : ''}>${escapeHtml(tVal(c))}</option>`).join('');
  const derrames = ((window.STATE.cache.treasury && window.STATE.cache.treasury.derrames) || []).filter(d => d.estat !== 'Tancada');
  const derOpts = [`<option value="">${escapeHtml(t('derramaNoLink'))}</option>`]
    .concat(derrames.map(d => `<option value="${escapeHtml(d.idDerrama)}">${escapeHtml(d.titol)}</option>`)).join('');

  openModal(t('reviewMovement'), `
    <p style="margin-top:0;font-size:13px;color:var(--muted);">${escapeHtml(formatDateShort_(m.data))} · <strong>${escapeHtml(m.concepte)}</strong> (${escapeHtml(formatEur(m.import))})</p>
    <form data-action="tr-submit-review-movement" data-id="${escapeHtml(m.idHash)}">
      <label for="m-mv-cat">${t('colCategory')}</label>
      <select id="m-mv-cat" data-change-call="onReviewCatChange_">${catOpts}</select>
      <div id="m-mv-derrama-wrap" class="${m.categoria === 'Derrama' && derrames.length > 0 ? '' : 'hidden'}" style="padding:10px;border-radius:10px;background:var(--surface-low);border:1px solid var(--border);margin-bottom:10px;">
        <label for="m-mv-der" style="margin-top:0;">${escapeHtml(t('derramaLinkBank'))}</label>
        <select id="m-mv-der" data-change-call="onReviewDerramaChange_">${derOpts}</select>
        <label for="m-mv-der-pis">${escapeHtml(t('colFlat'))}</label>
        <select id="m-mv-der-pis"><option value="">—</option></select>
      </div>
      <label for="m-mv-est">${t('colStatus')}</label>
      <select id="m-mv-est">
        <option value="Conciliat" ${m.estat === 'Conciliat' ? 'selected' : ''}>${escapeHtml(tVal('Conciliat'))}</option>
        <option value="Pendent de revisar" ${m.estat.includes('Pendent') ? 'selected' : ''}>${escapeHtml(tVal('Pendent de revisar'))}</option>
      </select>
      <label for="m-mv-ref">${t('refLabel')}</label>
      <input id="m-mv-ref" value="${escapeHtml(m.referencia)}" placeholder="Pis 4-1 / Fra. 130-23">
      <div style="display:flex;gap:8px;justify-content:flex-end;">
        <button type="button" class="btn" data-call="closeModal">${t('cancel')}</button>
        <button type="submit" class="btn btn-primary">${t('save')}</button>
      </div>
    </form>`);
}

function onReviewCatChange_() {
  const cat = (document.getElementById('m-mv-cat') || {}).value;
  const wrap = document.getElementById('m-mv-derrama-wrap');
  const derrames = ((window.STATE.cache.treasury && window.STATE.cache.treasury.derrames) || []).filter(d => d.estat !== 'Tancada');
  if (wrap) wrap.classList.toggle('hidden', cat !== 'Derrama' || derrames.length === 0);
}

function onReviewDerramaChange_() {
  const idDer = (document.getElementById('m-mv-der') || {}).value;
  const pisSel = document.getElementById('m-mv-der-pis');
  if (!pisSel) return;
  const der = ((window.STATE.cache.treasury && window.STATE.cache.treasury.derrames) || []).find(d => d.idDerrama === idDer);
  if (!der) {
    pisSel.innerHTML = '<option value="">—</option>';
    return;
  }
  pisSel.innerHTML = '<option value="">—</option>' + (der.pagaments || []).map(p =>
    `<option value="${escapeHtml(p.pis)}">${escapeHtml(formatPis_(p.pis))} · ${escapeHtml(p.nom)} (${escapeHtml(tVal(p.estat))})</option>`
  ).join('');
}

async function submitReviewMovement(idHash) {
  const categoria = document.getElementById('m-mv-cat').value;
  const estat = document.getElementById('m-mv-est').value;
  const referencia = document.getElementById('m-mv-ref').value.trim();
  const idDer = (document.getElementById('m-mv-der') || {}).value || '';
  const pisDer = (document.getElementById('m-mv-der-pis') || {}).value || '';
  const linkDerrama = (categoria === 'Derrama' && idDer && pisDer) ? { idDerrama: idDer, pis: pisDer } : null;

  setModalBusy(true);
  try {
    await callApi('updateBankMovement', window.STATE.token, idHash, categoria, estat, referencia, linkDerrama);
    closeModal();
    if (linkDerrama) {
      invalidateCaches_(['dashboard']);
      showToast(t('savedOk'), 'ok');
      loadTreasury((window.STATE.cache.treasury && window.STATE.cache.treasury.quotaYear) || getCurrentYearSuffix_());
      return;
    }
    const movs = (window.STATE.cache.treasury && window.STATE.cache.treasury.movements) || [];
    const target = movs.find(x => x.idHash === idHash);
    if (target) {
      target.categoria = categoria;
      target.estat = estat;
      target.referencia = referencia;
    }
    if (window.STATE.cache.dashboard && window.STATE.cache.dashboard.bank) {
      window.STATE.cache.dashboard.bank.pendingReview = movs.filter(x => String(x.estat || '').toLowerCase().includes('pendent')).length;
    }
    saveDataCache_();
    showToast(t('savedOk'), 'ok');
    renderTreasury_(window.STATE.cache.treasury);
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

// El lector d'Excel (SheetJS, ~440 KB) només es baixa quan algú importa un .xls/.xlsx.
// Mateix fitxer i mateixa signatura SRI que abans, carregat sota demanda (CSP: script-src 'self').
const XLSX_SRC_ = 'vendor/sheetjs-0.18.5/xlsx.core.min.js';
const XLSX_SRI_ = 'sha384-+Vs0lbfRt7mOFk7nllUwVGaNHhoqQ8RjqUF8Dl2CrJxmL5CfKbQPdTymQkQym+bK';
let xlsxPromise_ = null;
function loadXlsx_() {
  if (typeof XLSX !== 'undefined') return Promise.resolve();
  if (!xlsxPromise_) {
    xlsxPromise_ = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = XLSX_SRC_;
      s.integrity = XLSX_SRI_;
      s.onload = () => resolve();
      s.onerror = () => { xlsxPromise_ = null; reject(new Error('XLSX_LOAD_FAILED')); };
      document.head.appendChild(s);
    });
  }
  return xlsxPromise_;
}

async function uploadBankCsv(btn) {
  const input = document.getElementById('csv-file-input');
  if (!input.files || !input.files[0]) return showToast(t('selectCsvFirst'), 'error');
  const file = input.files[0];
  if (file.size > 5 * 1024 * 1024) {
    return showToast('El fitxer supera el límit de 5 MB.', 'error');
  }
  const isExcel = /\.xlsx?$/i.test(file.name);
  if (btn) btn.disabled = true;
  showToast(t('loading'));
  if (isExcel) {
    try { await loadXlsx_(); } catch (_) {
      if (btn) btn.disabled = false;
      return showToast('No s\'ha pogut carregar el lector d\'Excel. Recarrega la pàgina.', 'error');
    }
  }
  const reader = new FileReader();
  reader.onerror = function() {
    if (btn) btn.disabled = false;
    showToast('Error llegint el fitxer.', 'error');
  };
  reader.onload = async function(e) {
    try {
      let res;
      if (isExcel) {
        const wb = XLSX.read(e.target.result, { type: 'array' });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rows = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' });
        res = await callApi('importCaixaBankExcelRows', window.STATE.token, rows);
      } else {
        res = await callApi('importCaixaBankCsvText', window.STATE.token, e.target.result);
      }
      showToast(t('importedSummary').replace('{ins}', res.inserted).replace('{dup}', res.duplicates || 0), 'ok');
      invalidateCaches_(['dashboard']);
      navigate('treasury', true);
    } catch (err) {
      if (btn) btn.disabled = false;
      onGasError(err);
    }
  };
  if (isExcel) reader.readAsArrayBuffer(file); else reader.readAsText(file, 'UTF-8');
}

async function syncBankFolder(btn) {
  if (btn) btn.disabled = true;
  showToast(t('loading'));
  try {
    const res = await callApi('processPendingBankFolder', window.STATE.token);
    showToast(t('folderSyncedSummary').replace('{files}', res.filesProcessed).replace('{ins}', res.totalInserted).replace('{dup}', res.totalDuplicates), 'ok');
    invalidateCaches_(['dashboard']);
    navigate('treasury', true);
  } catch (err) {
    if (btn) btn.disabled = false;
    onGasError(err);
  }
}



// Accions de Tresoreria (cridades des de data-call / data-input-call / data-change-call; vegeu app.js)
function setTreasuryTab_(tab) { window._trTab = tab; renderTreasury_(window.STATE.cache.treasury); }
function onTreasuryYearChange_(el) { window._trYear = el.value; window._trLimit = 80; renderTreasury_(window.STATE.cache.treasury); }
function clearTreasuryCatFilter_() { window._trCatFilter = null; window._trLimit = 80; renderTreasury_(window.STATE.cache.treasury); }
function onTreasurySearchInput_(el) { window._trSearch = el.value; window._trLimit = 80; updateTreasuryMovsTable_(); }
function onTreasuryDerramaChange_(el) { window._trDerramaId = el.value; renderTreasury_(window.STATE.cache.treasury); }
