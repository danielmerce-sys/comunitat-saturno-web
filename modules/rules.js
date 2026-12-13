window._rulesDocCache = window._rulesDocCache || {};
window._rulesBlobUrl = window._rulesBlobUrl || null;

async function loadRules() {
  try {
    const mt = await callApi('getMeetingsData', window.STATE.token);
    window.STATE.cache.meetings = mt;
    const res = {
      reglamentFiles: mt.reglamentFiles || [],
      topics: mt.topics || []
    };
    window.STATE.cache.rules = res;
    saveDataCache_();
    renderRules_(res);
  } catch (err) {
    onGasError(err);
  }
}

function getRuleProposals_(topics) {
  return (topics || []).filter(tp => {
    const title = String(tp.titol || '');
    return /^\[reglament\]/i.test(title) || /reglament/i.test(title);
  });
}

function formatRuleProposalTitle_(titol) {
  return String(titol || '').replace(/^\[reglament\]\s*/i, '').trim();
}

function isRuleHeadingLine_(line) {
  const s = line.trim();
  if (!s || s.length > 100) return false;
  return /^(cap[íi]tol|t[íi]tol|article|art\.|secci[óo]|disposici[óo]|annex|cap[íi]tulo|t[íi]tulo|art[íi]culo|secci[óo]n|disposici[óo]n|anexo|\d+\.)\b/i.test(s) ||
    (s === s.toUpperCase() && /[A-ZÀ-Ü]/.test(s) && s.length >= 4);
}

function formatInlineMarkdown_(text) {
  return escapeHtml(text).replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
}

function formatReglamentTextHtml_(text, query) {
  const q = String(query || '').trim().toLowerCase();
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let para = [];
  let listType = null;
  let listItems = [];

  const flushPara = () => {
    if (!para.length) return;
    const joined = para.join(' ').trim();
    para = [];
    if (!joined) return;
    if (q && !joined.toLowerCase().includes(q)) return;
    blocks.push(`<p>${formatInlineMarkdown_(joined)}</p>`);
  };

  const flushList = () => {
    if (!listItems.length) { listType = null; return; }
    const filtered = q ? listItems.filter(it => it.toLowerCase().includes(q)) : listItems;
    if (filtered.length) {
      const tag = listType === 'ol' ? 'ol' : 'ul';
      blocks.push(`<${tag}>${filtered.map(it => `<li>${formatInlineMarkdown_(it)}</li>`).join('')}</${tag}>`);
    }
    listItems = [];
    listType = null;
  };

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) {
      flushPara();
      flushList();
      continue;
    }
    const ulMatch = line.match(/^[-•*]\s+(.+)$/);
    const olMatch = !ulMatch && line.match(/^(\d+[.)]|[a-z][.)])\s+(.+)$/i);
    if (ulMatch) {
      flushPara();
      if (listType && listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(ulMatch[1]);
    } else if (olMatch && !isRuleHeadingLine_(line)) {
      flushPara();
      if (listType && listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(olMatch[2]);
    } else if (isRuleHeadingLine_(line)) {
      flushPara();
      flushList();
      if (!q || line.toLowerCase().includes(q)) {
        blocks.push(`<h4 class="rules-heading">${formatInlineMarkdown_(line)}</h4>`);
      }
    } else {
      flushList();
      para.push(line);
    }
  }
  flushPara();
  flushList();

  if (blocks.length === 0) {
    return `<div class="empty-state">${escapeHtml(t('noRulesDocs'))}</div>`;
  }
  return `<div class="rules-reader-body">${blocks.join('')}</div>`;
}

function sanitizeGoogleDocHtml_(rawHtml, query) {
  const q = String(query || '').trim().toLowerCase();
  const parser = new DOMParser();
  const doc = parser.parseFromString(String(rawHtml || ''), 'text/html');

  const boldClasses = new Set();
  const italicClasses = new Set();
  doc.querySelectorAll('style').forEach(st => {
    const css = st.textContent || '';
    const re = /\.([a-zA-Z0-9_-]+)\s*\{([^}]*)\}/g;
    let m;
    while ((m = re.exec(css)) !== null) {
      const cls = m[1];
      const decl = m[2];
      if (/font-weight\s*:\s*(bold|[6-9]00)/i.test(decl)) boldClasses.add(cls);
      if (/font-style\s*:\s*italic/i.test(decl)) italicClasses.add(cls);
    }
  });

  function sanitizeNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return escapeHtml(node.nodeValue || '');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const tag = node.tagName.toLowerCase();
    if (['script', 'style', 'iframe', 'object', 'embed', 'meta', 'link', 'title'].includes(tag)) {
      return '';
    }

    const inner = Array.from(node.childNodes).map(sanitizeNode).join('');
    if (!inner.trim() && tag !== 'br') return '';

    const style = node.getAttribute('style') || '';
    const clsList = Array.from(node.classList || []);
    const isBold = tag === 'b' || tag === 'strong' ||
      /font-weight\s*:\s*(bold|[6-9]00)/i.test(style) ||
      clsList.some(c => boldClasses.has(c));
    const isItalic = tag === 'i' || tag === 'em' ||
      /font-style\s*:\s*italic/i.test(style) ||
      clsList.some(c => italicClasses.has(c));

    if (tag === 'br') return '<br>';
    if (/^h[1-6]$/.test(tag)) return `<h4 class="rules-heading">${inner}</h4>`;
    if (tag === 'ul' || tag === 'ol' || tag === 'li' || tag === 'p') {
      return `<${tag}>${inner}</${tag}>`;
    }
    if (tag === 'div') {
      return `<p>${inner}</p>`;
    }

    let out = inner;
    if (isBold) out = `<strong>${out}</strong>`;
    if (isItalic) out = `<em>${out}</em>`;
    return out;
  }

  const parts = [];
  Array.from(doc.body.childNodes).forEach(child => {
    if (q) {
      const txt = (child.textContent || '').toLowerCase();
      if (!txt.includes(q)) return;
    }
    const html = sanitizeNode(child);
    if (html && html.trim()) parts.push(html);
  });

  if (parts.length === 0) {
    return `<div class="empty-state">${escapeHtml(t('noRulesDocs'))}</div>`;
  }
  return `<div class="rules-reader-body">${parts.join('')}</div>`;
}

function revokeRulesBlobUrl_() {
  if (window._rulesBlobUrl) {
    try { URL.revokeObjectURL(window._rulesBlobUrl); } catch (_e) {}
    window._rulesBlobUrl = null;
  }
}

function renderReglamentContent_(doc) {
  const host = document.getElementById('rules-reader-content');
  if (!host) return;
  revokeRulesBlobUrl_();

  if (!doc) {
    host.innerHTML = `<div class="empty-state">${escapeHtml(t('docReadError'))}</div>`;
    return;
  }

  if (doc.kind === 'html') {
    host.innerHTML = sanitizeGoogleDocHtml_(doc.content || '', window._rulesSearch || '');
    return;
  }

  if (doc.kind === 'text') {
    host.innerHTML = formatReglamentTextHtml_(doc.content || '', window._rulesSearch || '');
    return;
  }

  if (doc.kind === 'pdf' && doc.base64) {
    const bin = atob(doc.base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: 'application/pdf' });
    window._rulesBlobUrl = URL.createObjectURL(blob);
    host.innerHTML = `<iframe class="rules-pdf-frame" src="${escapeHtml(window._rulesBlobUrl)}" title="${escapeHtml(doc.name || t('navRules'))}"></iframe>`;
    return;
  }

  host.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
      <span style="color:var(--muted);">${escapeHtml(t('docReadError'))}</span>
      ${doc.url ? `<a class="btn btn-primary btn-sm" href="${escapeHtml(safeUrl_(doc.url))}" target="_blank" rel="noopener">${escapeHtml(t('openInDriveBtn'))} ${icon('external-link')}</a>` : ''}
    </div>`;
}

async function loadSelectedReglamentContent_(file) {
  const host = document.getElementById('rules-reader-content');
  if (!host || !file || !file.id) return;

  const cached = window._rulesDocCache[file.id];
  if (cached) {
    renderReglamentContent_(cached);
    return;
  }

  host.innerHTML = `<div style="color:var(--muted);padding:12px 0;">${escapeHtml(t('loadingDocContent'))}</div>`;
  try {
    const doc = await callApi('readReglamentFile', window.STATE.token, file.id);
    window._rulesDocCache[file.id] = doc;
    if (window._selectedRuleFileId === file.id) {
      renderReglamentContent_(doc);
    }
  } catch (_err) {
    if (window._selectedRuleFileId === file.id) {
      renderReglamentContent_({ kind: 'link', url: file.url, name: file.name });
    }
  }
}

function selectRulesFile_(fileId) {
  window._selectedRuleFileId = fileId;
  const cached = window.STATE.cache.rules || window.STATE.cache.meetings || {};
  renderRules_(cached);
}

function filterRulesReader_() {
  const input = document.getElementById('rules-search-input');
  window._rulesSearch = input ? input.value : '';
  const doc = window._selectedRuleFileId ? window._rulesDocCache[window._selectedRuleFileId] : null;
  if (doc && (doc.kind === 'text' || doc.kind === 'html')) {
    renderReglamentContent_(doc);
  }
}

async function submitRuleProposal_() {
  const titleEl = document.getElementById('rule-prop-title');
  const detailEl = document.getElementById('rule-prop-detail');
  const btn = document.getElementById('rule-prop-submit');
  const titol = titleEl ? titleEl.value.trim() : '';
  const detall = detailEl ? detailEl.value.trim() : '';
  if (!titol || !detall) return;

  if (btn) btn.disabled = true;
  try {
    await callApi('savePendingTopic', window.STATE.token, {
      titol: `[Reglament] ${titol}`,
      detall
    });
    if (titleEl) titleEl.value = '';
    if (detailEl) detailEl.value = '';
    showToast(t('proposalSentOk'), 'ok');
    if (typeof invalidateMeetingsCache_ === 'function') invalidateMeetingsCache_();
    await loadRules();
  } catch (err) {
    showToast(tErr(err.message), 'err');
  } finally {
    if (btn) btn.disabled = false;
  }
}

function renderRulesProposalsHtml_(topics) {
  const proposals = getRuleProposals_(topics);
  if (proposals.length === 0) {
    return `<div class="empty-state">${escapeHtml(t('noProposalsYet'))}</div>`;
  }
  return `<div style="display:flex;flex-direction:column;gap:10px;">${proposals.map(tp => `
    <div class="point-card" style="padding:10px 12px;">
      <div class="point-card-header">
        <div class="point-card-title">${escapeHtml(formatRuleProposalTitle_(tp.titol))}</div>
        <span class="badge">${escapeHtml(tVal(tp.estat || 'Obert'))}</span>
      </div>
      ${tp.detall ? `<div style="font-size:13px;color:var(--text);margin-top:4px;white-space:pre-line;">${escapeHtml(tp.detall)}</div>` : ''}
      <div style="font-size:12px;color:var(--muted);margin-top:6px;">${escapeHtml(tp.proposatPer || '')}${tp.dataAlta ? ' · ' + escapeHtml(formatShortDate_(tp.dataAlta)) : ''}</div>
    </div>`).join('')}</div>`;
}

function renderRules_(res) {
  const mt = window.STATE.cache.meetings || {};
  const files = (res && res.reglamentFiles) ? res.reglamentFiles : (mt.reglamentFiles || []);
  const topics = (res && res.topics) ? res.topics : (mt.topics || []);
  const searchVal = window._rulesSearch || '';

  if (files.length > 0 && (!window._selectedRuleFileId || !files.some(f => f.id === window._selectedRuleFileId))) {
    window._selectedRuleFileId = files[0].id;
  }
  const activeFile = files.find(f => f.id === window._selectedRuleFileId) || null;
  const activeCachedDoc = activeFile ? window._rulesDocCache[activeFile.id] : null;
  const showSearch = !activeCachedDoc || activeCachedDoc.kind === 'text' || activeCachedDoc.kind === 'html';

  const fileTabsHtml = files.length > 1
    ? `<div class="filter-pills" style="margin-bottom:12px;">${files.map(f => `<button type="button" class="pill-btn ${activeFile && activeFile.id === f.id ? 'active' : ''}" data-id="${escapeHtml(f.id)}" onclick="selectRulesFile_(this.dataset.id)">${icon('file')} ${escapeHtml(f.name)}</button>`).join('')}</div>`
    : '';

  document.getElementById('main-content').innerHTML = `
    ${toolbarHtml_(t('navRules'))}
    <div class="guide-banner">${icon('scale')} <span>${escapeHtml(t('rulesGuide'))}</span></div>
    ${fileTabsHtml}
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px;">
        <h3 style="margin:0;">${icon('lock')} ${escapeHtml(activeFile ? activeFile.name : t('rulesAndNormativeTitle'))}</h3>
        ${activeFile && activeFile.url ? `<a class="btn btn-sm" href="${escapeHtml(safeUrl_(activeFile.url))}" target="_blank" rel="noopener">${escapeHtml(t('openInDriveBtn'))} ${icon('external-link')}</a>` : ''}
      </div>
      ${activeFile && showSearch ? `<div style="margin-bottom:12px;"><input type="search" id="rules-search-input" value="${escapeHtml(searchVal)}" placeholder="${escapeHtml(t('searchRulesPlaceholder'))}" oninput="filterRulesReader_()" style="margin:0;"></div>` : ''}
      <div id="rules-reader-content">
        ${activeFile ? `<div style="color:var(--muted);padding:12px 0;">${escapeHtml(t('loadingDocContent'))}</div>` : `<div class="empty-state">${escapeHtml(t('noRulesDocs'))}</div>`}
      </div>
    </div>
    <div class="card">
      <h3 style="margin-top:0;">${icon('message')} ${escapeHtml(t('rulesProposalsTitle'))}</h3>
      <p style="font-size:13px;color:var(--muted);margin-top:0;">${escapeHtml(t('rulesProposalsDesc'))}</p>
      <form onsubmit="event.preventDefault(); submitRuleProposal_();">
        <label for="rule-prop-title">${escapeHtml(t('ruleProposalTopicLabel'))}</label>
        <input id="rule-prop-title" required maxlength="140" placeholder="${escapeHtml(t('ruleProposalTopicPlaceholder'))}">
        <label for="rule-prop-detail">${escapeHtml(t('ruleProposalDetailLabel'))}</label>
        <textarea id="rule-prop-detail" rows="3" required placeholder="${escapeHtml(t('ruleProposalDetailPlaceholder'))}"></textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button type="submit" id="rule-prop-submit" class="btn btn-primary">${icon('plus')} ${escapeHtml(t('sendProposalBtn'))}</button>
        </div>
      </form>
    </div>
    <div class="card">
      <h3 style="margin-top:0;">${icon('meetings')} ${escapeHtml(t('sentProposalsTitle'))}</h3>
      ${renderRulesProposalsHtml_(topics)}
    </div>`;

  if (activeFile) {
    loadSelectedReglamentContent_(activeFile);
  }
}
