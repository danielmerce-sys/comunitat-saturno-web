async function loadNotices() {
  try {
    const mt = await callApi('getMeetingsData', window.STATE.token);
    window.STATE.cache.meetings = mt;
    const res = { comunicats: mt.comunicats || [] };
    window.STATE.cache.notices = res;
    saveDataCache_();
    renderNotices_(res);
  } catch (err) {
    onGasError(err);
  }
}

function getNoticeYear_(f) {
  if (!f) return '';
  const upd = String(f.updated || '').trim();
  const updMatch = upd.match(/^(\d{4})/);
  if (updMatch) return updMatch[1];
  const nameMatch = String(f.name || '').trim().match(/^(\d{4})/);
  return nameMatch ? nameMatch[1] : '';
}

function buildNoticesListHtml_(files, query, yearFilter) {
  const q = String(query || '').trim().toLowerCase();
  const yf = String(yearFilter || 'ALL');
  const list = (files || []).filter(f => {
    if (q && !String(f.name || '').toLowerCase().includes(q)) return false;
    if (yf !== 'ALL' && getNoticeYear_(f) !== yf) return false;
    return true;
  });
  if (list.length === 0) {
    return `<div class="empty-state">${escapeHtml(t('noNoticesDocs'))}</div>`;
  }
  return `<div class="doc-list" style="margin-bottom:0;">${list.map(f => {
    const dateStr = f.updated ? formatShortDate_(f.updated) : '';
    const meta = dateStr ? `<span class="doc-link-meta">${escapeHtml(dateStr)}</span><br>` : '';
    return `<a class="doc-link" href="${escapeHtml(safeUrl_(f.url))}" target="_blank" rel="noopener"><span>${icon('file')} ${meta}<strong>${escapeHtml(f.name)}</strong></span>${icon('external-link')}</a>`;
  }).join('')}</div>`;
}

function filterNoticesList_() {
  const input = document.getElementById('notices-search-input');
  const yearSel = document.getElementById('notices-year-select');
  window._noticesSearch = input ? input.value : '';
  if (yearSel) window._noticesYear = yearSel.value;
  const container = document.getElementById('notices-list');
  const cached = window.STATE.cache.notices || window.STATE.cache.meetings || {};
  if (container) {
    container.innerHTML = buildNoticesListHtml_(cached.comunicats || [], window._noticesSearch, window._noticesYear || 'ALL');
  }
}

function renderNotices_(res) {
  const files = (res && res.comunicats) ? res.comunicats : [];
  const searchVal = window._noticesSearch || '';
  const yearVal = window._noticesYear || 'ALL';
  const years = Array.from(new Set(files.map(getNoticeYear_).filter(Boolean))).sort((a, b) => b.localeCompare(a));

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navNotices'))}
    <div class="guide-banner">${icon('bell')} <span>${escapeHtml(t('noticesGuide'))}</span></div>
    <div class="card" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;">
      <input type="search" id="notices-search-input" value="${escapeHtml(searchVal)}" placeholder="${escapeHtml(t('searchNoticesPlaceholder'))}" data-input-call="filterNoticesList_" style="flex:1;min-width:200px;margin:0;">
      ${years.length > 0 ? `<select id="notices-year-select" aria-label="${escapeHtml(t('allYearsLabel'))}" data-change-call="filterNoticesList_" style="width:auto;min-width:130px;margin:0;">
        <option value="ALL" ${yearVal === 'ALL' ? 'selected' : ''}>${escapeHtml(t('allYearsLabel'))}</option>
        ${years.map(y => `<option value="${escapeHtml(y)}" ${yearVal === y ? 'selected' : ''}>${escapeHtml(y)}</option>`).join('')}
      </select>` : ''}
    </div>
    <div class="card">
      <h3 style="margin-top:0;">${icon('bell')} ${escapeHtml(t('comunicatsTitle'))}</h3>
      <div id="notices-list">${buildNoticesListHtml_(files, searchVal, yearVal)}</div>
    </div>`;
}
