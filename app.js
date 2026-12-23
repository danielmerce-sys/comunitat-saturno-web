window.STATE = { token: null, session: null, lang: 'ca', activeNav: 'dashboard', cache: {} };

const ICONS = {
  dashboard: '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
  myflat: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  treasury: '<line x1="3" x2="21" y1="22" y2="22"/><line x1="6" x2="6" y1="18" y2="11"/><line x1="10" x2="10" y1="18" y2="11"/><line x1="14" x2="14" y1="18" y2="11"/><line x1="18" x2="18" y1="18" y2="11"/><polygon points="12 2 20 7 4 7"/>',
  meetings: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  works: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
  services: '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>',
  admin: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  eye: '<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>',
  'eye-off': '<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
  alert: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  calendar: '<path d="M8 2v4"/><path d="M16 2v4"/><rect width="18" height="18" x="3" y="4" rx="2"/><path d="M3 10h18"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 9H8"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  'chevron-right': '<path d="m9 18 6-6-6-6"/>',
  'external-link': '<path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
  'trending-up': '<polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/>',
  'trending-down': '<polyline points="22 17 13.5 8.5 8.5 13.5 2 7"/><polyline points="16 17 22 17 22 11"/>',
  scale: '<path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/>',
  sparkles: '<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/>',
  edit: '<path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  paperclip: '<path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l8.57-8.57A4 4 0 1 1 18 8.84l-8.59 8.57a2 2 0 0 1-2.83-2.83l8.49-8.48"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  phone: '<path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"/>',
  'check-circle': '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"/><path d="m9 11 3 3L22 4"/>',
  'alert-circle': '<circle cx="12" cy="12" r="10"/><line x1="12" x2="12" y1="8" y2="12"/><line x1="12" x2="12.01" y1="16" y2="16"/>',
  'chevron-down': '<path d="m6 9 6 6 6-6"/>',
  'chevron-up': '<path d="m18 15-6-6-6 6"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>'
};

function icon(name, cls = '') {
  const paths = ICONS[name] || '';
  return `<svg class="icon${cls ? ' ' + cls : ''}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

function formatShortDate_(val) {
  if (!val) return '';
  const s = String(val).trim();
  if (isBogusEpochDate_(s)) return '';
  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (iso) return `${String(iso[3]).padStart(2, '0')}/${String(iso[2]).padStart(2, '0')}/${iso[1]}`;
  const dmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+\d{1,2}:\d{2}.*)?$/);
  if (dmy) return `${String(dmy[1]).padStart(2, '0')}/${String(dmy[2]).padStart(2, '0')}/${dmy[3]}`;
  const cleaned = s.replace(/\s*\([^)]*\)\s*$/, '');
  const d = new Date(cleaned);
  if (!isNaN(d.getTime())) {
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yyyy = d.getFullYear();
    return `${dd}/${mm}/${yyyy}`;
  }
  return s;
}

function getCurrentYearSuffix_(date) {
  const d = date instanceof Date ? date : new Date();
  return String(d.getFullYear()).slice(-2);
}

function getQuotaYearChoices_(avail, date) {
  const d = date instanceof Date ? date : new Date();
  const curYr = getCurrentYearSuffix_(d);
  const choices = new Set([curYr, ...(avail || [])]);
  if (d.getMonth() === 11) {
    choices.add(String(d.getFullYear() + 1).slice(-2));
  }
  return Array.from(choices).filter(Boolean).sort((a, b) => b.localeCompare(a));
}

function applyTheme(theme) {
  const isDark = theme === 'dark';
  document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
  const loginBtn = document.getElementById('login-btn-theme');
  if (loginBtn) {
    loginBtn.innerHTML = icon(isDark ? 'sun' : 'moon');
    loginBtn.setAttribute('aria-pressed', String(isDark));
  }
  const lightBtn = document.getElementById('btn-theme-light');
  const darkBtn = document.getElementById('btn-theme-dark');
  if (lightBtn) {
    lightBtn.classList.toggle('active', !isDark);
    lightBtn.setAttribute('aria-pressed', String(!isDark));
  }
  if (darkBtn) {
    darkBtn.classList.toggle('active', isDark);
    darkBtn.setAttribute('aria-pressed', String(isDark));
  }
}

function setTheme(theme) {
  const next = theme === 'dark' ? 'dark' : 'light';
  applyTheme(next);
  try { localStorage.setItem('cs_theme', next); } catch (e) {}
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  setTheme(current === 'dark' ? 'light' : 'dark');
}

(function initTheme() {
  let saved = null;
  try { saved = localStorage.getItem('cs_theme'); } catch (e) {}
  if (!saved && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches) {
    saved = 'dark';
  }
  applyTheme(saved || 'light');
})();

function applyFontSize(mode) {
  const isLarge = mode === 'large';
  if (isLarge) document.documentElement.setAttribute('data-font', 'large');
  else document.documentElement.removeAttribute('data-font');
  const loginBtn = document.getElementById('login-btn-font');
  if (loginBtn) {
    loginBtn.setAttribute('aria-pressed', String(isLarge));
    loginBtn.classList.toggle('btn-primary', isLarge);
  }
  const normalBtn = document.getElementById('btn-font-normal');
  const largeBtn = document.getElementById('btn-font');
  if (normalBtn) {
    normalBtn.classList.toggle('active', !isLarge);
    normalBtn.setAttribute('aria-pressed', String(!isLarge));
  }
  if (largeBtn) {
    largeBtn.classList.toggle('active', isLarge);
    largeBtn.setAttribute('aria-pressed', String(isLarge));
  }
}

function setFontSize(mode) {
  const next = mode === 'large' ? 'large' : 'normal';
  applyFontSize(next);
  try { localStorage.setItem('cs_font', next); } catch (e) {}
}

function toggleFontSize() {
  const isLarge = document.documentElement.getAttribute('data-font') === 'large';
  setFontSize(isLarge ? 'normal' : 'large');
}

(function initFontSize() {
  let saved = null;
  try { saved = localStorage.getItem('cs_font'); } catch (e) {}
  applyFontSize(saved || 'normal');
})();

async function callApi(action, ...args) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new Error('OFFLINE');
  }
  if (typeof window.callSupabaseApi === 'function') {
    return await window.callSupabaseApi(action, ...args);
  }
  throw new Error('SUPABASE_API_NOT_LOADED');
}

function saveDataCache_() {
  try {
    sessionStorage.setItem('cs_data_cache', JSON.stringify(window.STATE.cache));
    localStorage.removeItem('cs_data_cache');
  } catch (e) {
    try { sessionStorage.removeItem('cs_data_cache'); } catch (_e) {}
  }
}

function invalidateCaches_(sections, opts) {
  (sections || []).forEach(sec => {
    if (window.STATE.cache) delete window.STATE.cache[sec];
  });
  saveDataCache_();
  if (opts && Array.isArray(opts.refresh)) {
    opts.refresh.forEach(sec => silentRefresh_(sec));
  }
}

function showToast(msg, type = 'info') {
  const el = document.getElementById('toast');
  el.textContent = '';
  const txt = document.createElement('span');
  txt.textContent = msg;
  el.appendChild(txt);
  el.classList.remove('hidden', 'toast-ok', 'toast-error', 'toast-sticky');
  clearTimeout(window._toastTimer);
  if (type === 'error' || type === 'warn') {
    // Els errors i avisos (p. ex. «el correu no s'ha enviat») no desapareixen sols: es queden fins que la persona els tanca (WCAG 3.3.1 / 2.2.1).
    el.classList.add('toast-sticky');
    if (type === 'error') el.classList.add('toast-error');
    el.setAttribute('role', 'alert');
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.textContent = '\u00d7';
    close.setAttribute('aria-label', t('closeNotice'));
    close.addEventListener('click', () => el.classList.add('hidden'));
    el.appendChild(close);
  } else {
    el.setAttribute('role', 'status');
    if (type === 'ok') el.classList.add('toast-ok');
    window._toastTimer = setTimeout(() => el.classList.add('hidden'), 4500);
  }
}

function escapeHtml(str) {
  return String(str || '').replace(/[&<>"']/g, m => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[m]));
}

function safeUrl_(url) {
  const s = String(url || '').trim();
  if (!s) return '#';
  if (/^https?:\/\//i.test(s)) return s;
  return '#';
}

function isBogusEpochDate_(val) {
  return /^Thu Jan 01 1970\b/i.test(String(val || '').trim());
}

function linkifyPhonesHtml_(val, withIcon = false) {
  const s = String(val || '').trim();
  if (!s || isBogusEpochDate_(s)) return '';
  if (/(?:GMT|UTC)[+-]\d{4}/i.test(s)) return escapeHtml(formatShortDate_(s));
  const re = /(?:\+?\d[\d\s().-]{6,}\d)/g;
  let out = '';
  let lastIdx = 0;
  let match;
  while ((match = re.exec(s)) !== null) {
    const raw = match[0];
    const trimmed = raw.trim();
    const nextChar = s.charAt(match.index + raw.length);
    const isDateLike = /^\d{1,2}[-.]\d{1,2}[-.]\d{2,4}$/.test(trimmed) || /^\d{4}[-.]\d{1,2}[-.]\d{1,2}$/.test(trimmed);
    const digits = trimmed.replace(/\D/g, '');
    if (nextChar === ':' || isDateLike || digits.length < 7 || digits.length > 15) continue;
    // Una xifra llarga seguida (pòlissa, compte...) no és un telèfon, tret que el camp sigui de telèfon o porti prefix «+».
    if (!withIcon && digits.length > 9 && !trimmed.startsWith('+') && !/[\s().-]/.test(trimmed)) continue;
    out += escapeHtml(s.slice(lastIdx, match.index));
    const telHref = (trimmed.startsWith('+') ? '+' : '') + digits;
    out += `<a href="tel:${escapeHtml(telHref)}">${withIcon ? icon('phone') + ' ' : ''}${escapeHtml(trimmed)}</a>`;
    lastIdx = match.index + raw.length;
  }
  out += escapeHtml(s.slice(lastIdx));
  return out;
}

function togglePinVisibility(inputId, btn) {
  const inp = document.getElementById(inputId);
  if (!inp) return;
  const isPass = inp.type === 'password';
  inp.type = isPass ? 'text' : 'password';
  if (btn) {
    btn.innerHTML = icon(isPass ? 'eye-off' : 'eye');
    btn.setAttribute('aria-pressed', String(isPass));
  }
}

/**
 * Validates two password fields in real time, updating invalid/valid classes and an inline hint.
 * @returns {boolean} True when both are empty or valid and matching.
 */
function validatePasswordPair(id1, id2, hintId) {
  const inp1 = document.getElementById(id1);
  const inp2 = document.getElementById(id2);
  const hint = document.getElementById(hintId);
  if (!inp1 || !inp2) return true;
  const v1 = inp1.value;
  const v2 = inp2.value;
  const tooShort = v1.length > 0 && v1.length < 10;
  const mismatch = v2.length > 0 && v1 !== v2;
  const isOk = v1.length >= 10 && v1 === v2;

  inp1.classList.toggle('is-invalid', tooShort);
  inp1.classList.toggle('is-valid', isOk);
  inp1.setAttribute('aria-invalid', String(tooShort));

  inp2.classList.toggle('is-invalid', mismatch);
  inp2.classList.toggle('is-valid', isOk);
  inp2.setAttribute('aria-invalid', String(mismatch));

  if (hint) {
    let msg = '';
    if (mismatch) msg = t('passwordMismatch');
    else if (tooShort) msg = t('passwordTooShort');
    hint.textContent = msg;
    hint.classList.toggle('is-error', Boolean(msg));
  }
  return !tooShort && !mismatch;
}

function openModal(title, htmlBody, isLarge) {
  window._lastFocusedEl = document.activeElement;
  document.getElementById('modal-title').textContent = title;
  const card = document.querySelector('#modal-backdrop .modal-card');
  if (card) card.classList.toggle('modal-lg', Boolean(isLarge));
  const body = document.getElementById('modal-body');
  body.innerHTML = `<div id="modal-err" class="modal-error hidden" role="alert"></div>` + htmlBody;
  document.getElementById('modal-backdrop').classList.remove('hidden');
  const appView = document.getElementById('app-view');
  if (appView) appView.setAttribute('aria-hidden', 'true');
  const firstField = body.querySelector('input, textarea, select, button');
  if (firstField) {
    setTimeout(() => {
      firstField.focus();
      if (typeof firstField.select === 'function' && (firstField.tagName === 'INPUT' || firstField.tagName === 'TEXTAREA')) {
        firstField.select();
      }
    }, 20);
  }
}

function setModalBusy(busy) {
  const body = document.getElementById('modal-body');
  if (!body) return;
  body.querySelectorAll('button, input, select, textarea').forEach(el => {
    if (busy) {
      el.dataset.wasDisabled = el.disabled ? '1' : '0';
      el.disabled = true;
    } else {
      if (el.dataset.wasDisabled !== '1') el.disabled = false;
    }
  });
  const submitBtn = body.querySelector('button[type="submit"]');
  if (submitBtn) {
    if (busy) {
      submitBtn.dataset.origHtml = submitBtn.innerHTML;
      submitBtn.textContent = t('saving');
    } else if (submitBtn.dataset.origHtml) {
      submitBtn.innerHTML = submitBtn.dataset.origHtml;
    }
  }
}

function showModalError(msg) {
  const box = document.getElementById('modal-err');
  if (box) {
    box.textContent = msg;
    box.classList.remove('hidden');
  } else {
    showToast(msg, 'error');
  }
}

function openConfirmModal(message, onConfirm, isDanger = true) {
  openModal(t('confirmAction'), `
    <p style="margin-top:0;font-size:14px;color:var(--text);">${escapeHtml(message)}</p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:18px;">
      <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
      <button type="button" id="m-confirm-yes" class="btn ${isDanger ? 'btn-danger' : 'btn-primary'}">${escapeHtml(isDanger ? t('deleteBtn') : t('confirmAction'))}</button>
    </div>`);
  const yesBtn = document.getElementById('m-confirm-yes');
  if (yesBtn) {
    yesBtn.addEventListener('click', async () => {
      yesBtn.textContent = t('loading');
      setModalBusy(true);
      try {
        await onConfirm();
      } finally {
        if (document.getElementById('m-confirm-yes')) closeModal();
      }
    });
  }
}

function openGeneratedDocModal(title, url, docName) {
  openModal(title || t('docReadyTitle'), `
    <p style="margin-top:0;color:var(--muted);">${escapeHtml(t('docReadyDesc'))}</p>
    ${docName ? `<p style="font-weight:600;margin-bottom:16px;">${escapeHtml(docName)}</p>` : ''}
    <div style="display:flex;gap:8px;justify-content:flex-end;flex-wrap:wrap;">
      <button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>
      <a class="btn btn-primary" href="${escapeHtml(safeUrl_(url))}" target="_blank" rel="noopener" data-call="closeModalSoon">${icon('external-link')} ${escapeHtml(t('openDocBtn'))}</a>
    </div>`);
}

function closeModalSoon() { setTimeout(closeModal, 150); }

function closeModal() {
  if (window._mandatoryPasswordModal) return;
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop.classList.contains('hidden')) return;
  backdrop.classList.add('hidden');
  const card = backdrop.querySelector('.modal-card');
  if (card) card.classList.remove('modal-lg');
  document.getElementById('modal-body').innerHTML = '';
  const appView = document.getElementById('app-view');
  if (appView) appView.removeAttribute('aria-hidden');
  if (window._lastFocusedEl && typeof window._lastFocusedEl.focus === 'function') {
    window._lastFocusedEl.focus();
  }
  window._lastFocusedEl = null;
}

window.APP_ACTIONS = window.APP_ACTIONS || {};
function registerActions(map) {
  Object.assign(window.APP_ACTIONS, map);
}

// Accions des de la pàgina SENSE codi dins del HTML (CSP sense 'unsafe-inline' a script-src).
// Un element crida una funció amb data-call (clic), data-change-call (change), data-input-call (input)
// o data-submit-call (formulari), i els arguments opcionals amb data-args (llista JSON de literals;
// «$el» = l'element, «$value», «$checked», «$ds.nom» = data-nom, «$num.nom» = Number(data-nom)).
// Només es poden cridar les funcions d'aquesta llista tancada. Si s'afegeix un data-call nou, cal afegir-lo aquí
// (hi ha un test que ho comprova).
const CALLABLE_ACTIONS_ = new Set([
  'applyBatchQuotaAmount_',
  'clearAllTreasuryFilters',
  'clearTreasuryCatFilter_',
  'closeMeetingRoom',
  'closeModal',
  'closeModalSoon',
  'createConvFromSelectedTopics',
  'deleteServiceSection',
  'dismissPinBanner_',
  'doLoginSubmit',
  'doLogout',
  'doRequestCode',
  'filterNoticesList_',
  'filterRulesReader_',
  'generateMyCert',
  'loadMoreTreasuryMovs',
  'loadTreasury',
  'markAllBatchDerramaPaid_',
  'modalEditDerramaPayment_',
  'modalEditDerrama_',
  'modalEditProvider',
  'modalEditQuota_',
  'modalEditService',
  'modalEditServiceIcon',
  'modalEditTopic',
  'modalEditWork',
  'modalEntityDocs',
  'modalNewMeeting',
  'modalNewTopic',
  'modalNewWork',
  'moveServiceField',
  'moveServiceSection',
  'navigate',
  'onBatchQuotaColChange_',
  'onDocFilePicked_',
  'onDocsSearchInput_',
  'onDocsYearChange_',
  'onReviewCatChange_',
  'onReviewDerramaChange_',
  'onTreasuryDerramaChange_',
  'onTreasurySearchInput_',
  'onTreasuryYearChange_',
  'onWorksActaChange_',
  'onWorksYearChange_',
  'openChangePasswordModal',
  'openPendingReviewMovs_',
  'openTreasuryDerrames_',
  'quickMarkDerramaPaid_',
  'runDeleteEntityDoc',
  'runDeleteTopic',
  'runDeleteWork',
  'saveMyFlat',
  'saveMyResident',
  'saveRoomDraft_',
  'selectRulesFile_',
  'setComplianceFilter',
  'setFontSize',
  'setTheme',
  'setTreasuryFilter',
  'setTreasuryTab_',
  'setWorksFilter_',
  'submitImportActaFromDrive',
  'submitNewMeeting',
  'submitNewTopic',
  'submitPasswordModal',
  'submitProviderEdit',
  'submitRuleProposal_',
  'switchAppLang',
  'switchLoginLang',
  'switchMeetingsTab',
  'syncDriveNow',
  'syncRoomEmailCheck_',
  'toggleAllServices',
  'toggleFontSize',
  'toggleLoginMode',
  'togglePinVisibility',
  'toggleProfileMenu',
  'toggleQuotasAllMonths_',
  'toggleServiceDashboard',
  'toggleTheme',
  'toggleTreasuryCatFilter_',
  'toggleWorksFilter_',
  'updateQuorumCounter_',
  'uploadBankCsv',
  'validatePasswordPair'
]);

function resolveCallArg_(arg, el) {
  if (typeof arg !== 'string' || arg[0] !== '$') return arg;
  if (arg === '$el') return el;
  if (arg === '$value') return el.value;
  if (arg === '$checked') return el.checked;
  if (arg.startsWith('$ds.')) return el.dataset[arg.slice(4)];
  if (arg.startsWith('$num.')) return Number(el.dataset[arg.slice(5)]);
  return arg;
}

function runCallAttr_(el, attr, e) {
  const name = el.getAttribute(attr);
  if (!CALLABLE_ACTIONS_.has(name) || typeof window[name] !== 'function') {
    console.warn('Acció no permesa o inexistent:', name);
    return;
  }
  let args = [];
  const raw = el.getAttribute('data-args');
  if (raw) {
    try { args = JSON.parse(raw); } catch (_err) { console.warn('data-args invàlid a', name); return; }
  }
  if (el.hasAttribute('data-prevent')) e.preventDefault();
  runWithBusy_(el, name, () => window[name](...args.map(a => resolveCallArg_(a, el))));
}

// Accions que només consulten o preparen alguna cosa: mostren «Carregant…» en lloc de «Desant…».
const LOADING_ACTIONS_ = new Set(['debt-reminder-preview', 'mm-open', 'mm-refresh', 'loadTreasury', 'generateMyCert', 'doRequestCode']);

// Executa una acció i, si és asíncrona, deshabilita el botó premut (o el d'enviar del formulari) i hi mostra
// «Desant…» / «Carregant…» fins que acaba. Si l'acció ja gestiona el text del botó, no s'hi toca.
function runWithBusy_(el, name, run) {
  const btn = el.tagName === 'FORM' ? el.querySelector('button[type="submit"]') : el;
  const origHtml = btn ? btn.innerHTML : '';
  const result = run();
  if (!result || typeof result.then !== 'function') return;
  if (!btn || btn.tagName !== 'BUTTON' || !btn.classList.contains('btn') || !btn.isConnected || btn.innerHTML !== origHtml) return;
  const label = t(LOADING_ACTIONS_.has(name) ? 'loading' : 'saving');
  const hadFocus = document.activeElement === btn;
  const selfDisabled = btn.disabled; // l'acció ja el deshabilita i el torna a habilitar ella mateixa
  if (!selfDisabled) btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.textContent = label;
  const restore = () => {
    btn.removeAttribute('aria-busy');
    if (btn.textContent === label) btn.innerHTML = origHtml;
    if (!selfDisabled) btn.disabled = false;
    if (hadFocus && btn.isConnected && document.activeElement === document.body) btn.focus();
  };
  result.then(restore, restore);
}

// Imita la propagació dels antics onclick/onchange inline: s'executen els elements de dins cap a fora.
function dispatchCall_(e, attr) {
  let el = e.target instanceof Element ? e.target.closest('[' + attr + ']') : null;
  while (el) {
    runCallAttr_(el, attr, e);
    el = el.parentElement ? el.parentElement.closest('[' + attr + ']') : null;
  }
}

document.addEventListener('click', (e) => dispatchCall_(e, 'data-call'));
document.addEventListener('change', (e) => dispatchCall_(e, 'data-change-call'));
document.addEventListener('input', (e) => dispatchCall_(e, 'data-input-call'));
// Elements clicables amb teclat (role="button"): Intro o Espai fan el mateix que el clic.
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') setMoreNavOpen_(false);
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const el = e.target instanceof Element ? e.target.closest('[data-key-click]') : null;
  if (!el || e.target !== el) return;
  e.preventDefault();
  el.click();
});

registerActions({
  'navigate': (el) => navigate(el.dataset.nav, el.dataset.force === 'true'),
  'toggle-more-nav': () => {
    const nav = document.getElementById('sidebar-nav');
    setMoreNavOpen_(!(nav && nav.classList.contains('more-open')));
  }
});


document.addEventListener('click', (e) => {
  if (!e.target.closest('#sidebar-nav')) setMoreNavOpen_(false); // tanca «Més» en tocar fora
  const el = e.target.closest('[data-action]');
  if (!el || el.tagName === 'FORM' || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  const fn = window.APP_ACTIONS[el.dataset.action];
  if (fn) {
    if (el.dataset.preventDefault !== 'false') e.preventDefault();
    if (el.dataset.stopPropagation === 'true') e.stopPropagation();
    runWithBusy_(el, el.dataset.action, () => fn(el, e));
  }
});

document.addEventListener('submit', (e) => {
  const callForm = e.target instanceof Element ? e.target.closest('form[data-submit-call]') : null;
  if (callForm) {
    e.preventDefault();
    runCallAttr_(callForm, 'data-submit-call', e);
    return;
  }
  const el = e.target.closest('form[data-action]');
  if (!el) return;
  const fn = window.APP_ACTIONS[el.dataset.action];
  if (fn) {
    e.preventDefault();
    runWithBusy_(el, el.dataset.action, () => fn(el, e));
  }
});

document.addEventListener('change', (e) => {
  const el = e.target.closest('[data-change-action]');
  if (!el) return;
  const fn = window.APP_ACTIONS[el.dataset.changeAction];
  if (fn) fn(el, e);
});

document.addEventListener('input', (e) => {
  const el = e.target.closest('[data-input-action]');
  if (!el) return;
  const fn = window.APP_ACTIONS[el.dataset.inputAction];
  if (fn) fn(el, e);
});

document.addEventListener('keydown', function(e) {
  if (e.key === 'Enter' || e.key === ' ') {
    const actionEl = e.target.closest('[data-action][role="button"]');
    if (actionEl) {
      const fn = window.APP_ACTIONS[actionEl.dataset.action];
      if (fn) {
        e.preventDefault();
        fn(actionEl, e);
        return;
      }
    }
  }
  if (e.key === 'Escape') closeProfileMenu();
  const backdrop = document.getElementById('modal-backdrop');
  if (!backdrop || backdrop.classList.contains('hidden')) return;
  if (e.key === 'Escape') { closeModal(); return; }
  if (e.key === 'Tab') {
    const focusables = Array.from(backdrop.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])'))
      .filter(el => el.offsetParent !== null);
    if (focusables.length === 0) return;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  }
});
document.addEventListener('click', function(e) {
  const wrap = document.getElementById('profile-menu-wrap');
  const dd = document.getElementById('profile-dropdown');
  if (wrap && dd && !dd.classList.contains('hidden') && !wrap.contains(e.target)) {
    closeProfileMenu();
  }
});
document.getElementById('modal-backdrop').addEventListener('click', function(e) {
  if (e.target === this) closeModal();
});

function toggleProfileMenu() {
  const dd = document.getElementById('profile-dropdown');
  const btn = document.getElementById('user-badge');
  if (!dd || !btn) return;
  const willOpen = dd.classList.contains('hidden');
  dd.classList.toggle('hidden', !willOpen);
  btn.setAttribute('aria-expanded', String(willOpen));
}

function closeProfileMenu() {
  const dd = document.getElementById('profile-dropdown');
  const btn = document.getElementById('user-badge');
  if (dd) dd.classList.add('hidden');
  if (btn) btn.setAttribute('aria-expanded', 'false');
}

function updateProfileHeader_() {
  const s = window.STATE.session;
  if (s) {
    const label = `${s.pis || ''} · ${s.nom} (${tVal(s.rol)})`;
    const badgeText = document.getElementById('user-badge-text');
    if (badgeText) badgeText.textContent = label;
    const ddName = document.getElementById('profile-dd-name');
    if (ddName) ddName.textContent = label;
    const ddEmail = document.getElementById('profile-dd-email');
    if (ddEmail) ddEmail.textContent = s.email || '';
  }
  const setText = (id, key) => {
    const el = document.getElementById(id);
    if (el) el.textContent = t(key);
  };
  setText('lbl-dd-lang', 'langLabel');
  setText('lbl-dd-font', 'fontSizeLabel');
  setText('lbl-dd-theme', 'themeLabel');
  setText('lbl-dd-password', 'changePassword');
  setText('btn-logout', 'logout');
}

function switchLoginLang(lang) {
  window.STATE.lang = lang;
  document.documentElement.lang = lang;
  document.getElementById('login-lang-ca').classList.toggle('active', lang === 'ca');
  document.getElementById('login-lang-es').classList.toggle('active', lang === 'es');
  document.getElementById('login-lang-ca').setAttribute('aria-pressed', lang === 'ca');
  document.getElementById('login-lang-es').setAttribute('aria-pressed', lang === 'es');
  document.getElementById('lbl-login-title').textContent = t('loginTitle');
  document.getElementById('lbl-login-sub').textContent = t('loginSub');
  document.getElementById('lbl-email').textContent = t('email');
  renderLoginMode_();
}

// Login: per defecte correu + contrasenya directes; l'enllaç «Primer cop o has oblidat la contrasenya?»
// passa al mode codi per correu. window._loginMode = 'password' | 'code'.
function renderLoginMode_() {
  const mode = window._loginMode === 'code' ? 'code' : 'password';
  const sent = Boolean(window._otpRequested) && mode === 'code';
  const showPin = mode === 'password' || sent;
  const byId = (id) => document.getElementById(id);
  const group = byId('login-pin-group');
  const pinInp = byId('login-pin');
  const btnLogin = byId('btn-login');
  const btnSend = byId('btn-send-code');
  const btnMode = byId('btn-login-mode');
  if (!group || !pinInp) return;
  group.classList.toggle('hidden', !showPin);
  pinInp.required = showPin;
  pinInp.setAttribute('autocomplete', mode === 'password' ? 'current-password' : 'one-time-code');
  pinInp.setAttribute('inputmode', mode === 'password' ? 'text' : 'numeric');
  pinInp.placeholder = mode === 'password' ? '••••••••••' : '123456';
  byId('lbl-pin').textContent = t(mode === 'password' ? 'passwordLabel' : 'otpCodeLabel');
  // Botó principal: «Enviar codi» abans d'enviar-lo; «Entrar» quan hi ha camp de codi o contrasenya.
  btnLogin.classList.toggle('hidden', !showPin);
  btnSend.classList.toggle('hidden', mode === 'password');
  btnSend.classList.toggle('btn-primary', !sent);
  btnSend.textContent = t(sent ? 'resendCodeBtn' : 'loginGetCodeBtn');
  btnLogin.textContent = t('loginBtn');
  btnMode.textContent = t(mode === 'password' ? 'loginUseCodeBtn' : 'loginHavePasswordBtn');
  const hint = byId('lbl-login-hint');
  if (hint) hint.textContent = t(mode === 'password' ? 'loginHintPassword' : (sent ? 'loginHintCodeSent' : 'loginHintCode'));
}

function toggleLoginMode() {
  window._loginMode = window._loginMode === 'code' ? 'password' : 'code';
  window._otpRequested = false;
  const pinInp = document.getElementById('login-pin');
  if (pinInp) pinInp.value = '';
  const msg = document.getElementById('login-msg');
  if (msg) { msg.textContent = ''; msg.style.fontWeight = ''; }
  renderLoginMode_();
  const emailInp = document.getElementById('login-email');
  const target = (window._loginMode === 'password' && emailInp && emailInp.value) ? pinInp : emailInp;
  if (target) target.focus();
}

// Intro / botó «Entrar»: segons el pas, demana el codi o entra.
function doLoginSubmit() {
  const mode = window._loginMode === 'code' ? 'code' : 'password';
  if (mode === 'code' && !window._otpRequested) return doRequestCode();
  return doLogin();
}

function setLoginBusy(busy) {
  document.getElementById('btn-login').disabled = busy;
  document.getElementById('btn-send-code').disabled = busy;
}

async function doRequestCode() {
  const email = document.getElementById('login-email').value.trim();
  const msg = document.getElementById('login-msg');
  if (!email) {
    msg.style.color = 'var(--danger)';
    msg.textContent = t('err_EMAIL_EMPTY');
    document.getElementById('login-email').focus();
    return;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    msg.style.color = 'var(--danger)';
    msg.textContent = t('err_EMAIL_INVALID');
    document.getElementById('login-email').focus();
    return;
  }
  setLoginBusy(true);
  msg.style.color = 'var(--muted)';
  msg.textContent = t('loading');
  try {
    await callApi('requestPinCode', email, window.STATE.lang);
    window._otpRequested = true;
    window._loginMode = 'code';
    renderLoginMode_();
    msg.style.color = 'var(--success)';
    msg.textContent = t('codeSent') + ' ' + t('spamWarn');
    msg.style.fontWeight = '600';
    const pinInp = document.getElementById('login-pin');
    if (pinInp) pinInp.focus();
  } catch (err) {
    msg.style.color = 'var(--danger)';
    msg.textContent = tErr(err.message);
  } finally {
    setLoginBusy(false);
  }
}

async function doLogin() {
  const email = document.getElementById('login-email').value.trim();
  const pin = document.getElementById('login-pin').value.trim();
  const msg = document.getElementById('login-msg');
  setLoginBusy(true);
  msg.style.color = 'var(--muted)';
  msg.textContent = t('loading');
  try {
    const res = await callApi('loginWithPin', email, pin, Boolean(window._otpRequested));
    window._otpRequested = false;
    window._forcePasswordModal = Boolean(res.session && res.session.hasPassword === false);
    msg.textContent = '';
    window.STATE.token = res.token;
    window.STATE.session = res.session;
    window.STATE.lang = res.session.idioma || 'ca';
    window.STATE.cache = {};
    try {
      localStorage.setItem('cs_email', email);
      localStorage.setItem('cs_sess', JSON.stringify({ session: res.session }));
    } catch (e) {}
    enterApp();
  } catch (err) {
    msg.style.color = 'var(--danger)';
    msg.textContent = tErr(err.message);
    if (!window._otpRequested && window._loginMode !== 'code') msg.textContent += ' ' + t('loginWrongHint');
  } finally {
    setLoginBusy(false);
  }
}

function doLogout(reasonMsg) {
  if (window.STATE.token) callApi('logoutSession', window.STATE.token).catch(() => {});
  window.STATE.token = null;
  window.STATE.session = null;
  window.STATE.cache = {};
  window._otpRequested = false;
  try {
    localStorage.removeItem('cs_sess');
    localStorage.removeItem('cs_data_cache');
    sessionStorage.removeItem('cs_data_cache');
  } catch (e) {}
  closeModal();
  document.getElementById('app-view').classList.add('hidden');
  document.getElementById('login-view').classList.remove('hidden');
  window._loginMode = 'password';
  const pinInp = document.getElementById('login-pin');
  if (pinInp) pinInp.value = '';
  renderLoginMode_();
  const msg = document.getElementById('login-msg');
  if (msg) {
    msg.style.color = reasonMsg ? 'var(--warning)' : 'var(--muted)';
    msg.textContent = reasonMsg || '';
  }
}

const VALID_ROUTES = ['dashboard', 'myflat', 'treasury', 'meetings', 'notices', 'works', 'services', 'rules', 'admin'];

window.addEventListener('hashchange', function() {
  if (!window.STATE.token) return;
  const backdrop = document.getElementById('modal-backdrop');
  if (backdrop && !backdrop.classList.contains('hidden')) {
    closeModal();
    return;
  }
  const h = window.location.hash.replace(/^#/, '');
  if (VALID_ROUTES.includes(h) && h !== window.STATE.activeNav) {
    if (h === 'admin' && !(window.STATE.session && window.STATE.session.isBoard)) return;
    navigate(h, false, true);
  }
});

window.addEventListener('unhandledrejection', function(e) {
  console.error('[UnhandledRejection]', e.reason);
});

window.addEventListener('error', function(e) {
  console.error('[GlobalError]', e.error || e.message);
});

window.addEventListener('DOMContentLoaded', async function() {
  try {
    const savedEmail = localStorage.getItem('cs_email');
    if (savedEmail) document.getElementById('login-email').value = savedEmail;

    const sb = typeof getSupabase === 'function' ? getSupabase() : null;
    if (!sb) return;

    sb.auth.onAuthStateChange((event, session) => {
      if (event === 'TOKEN_REFRESHED' && session && session.access_token) {
        window.STATE.token = session.access_token;
        if (window.STATE.session) {
          try { localStorage.setItem('cs_sess', JSON.stringify({ session: window.STATE.session })); } catch (_e) {}
        }
      } else if (event === 'SIGNED_OUT') {
        if (window.STATE.token) doLogout();
      }
    });

    const { data } = await sb.auth.getSession();
    const activeSession = data && data.session;
    if (!activeSession || !activeSession.access_token) {
      try {
        localStorage.removeItem('cs_sess');
        localStorage.removeItem('cs_data_cache');
        sessionStorage.removeItem('cs_data_cache');
      } catch (_e) {}
      return;
    }

    const rawSess = localStorage.getItem('cs_sess');
    if (rawSess) {
      const parsed = JSON.parse(rawSess);
      if (parsed && parsed.session) {
        window.STATE.token = activeSession.access_token;
        window.STATE.session = parsed.session;
        window.STATE.lang = parsed.session.idioma || 'ca';
        const rawCache = sessionStorage.getItem('cs_data_cache');
        try { localStorage.removeItem('cs_data_cache'); } catch (_e) {}
        if (rawCache) {
          try { window.STATE.cache = JSON.parse(rawCache) || {}; } catch (_e) {}
        }
        enterApp();
        return;
      }
    }

    if (typeof getCurrentSessionProfile === 'function') {
      const prof = await getCurrentSessionProfile(true);
      window.STATE.token = activeSession.access_token;
      window.STATE.session = prof;
      window.STATE.lang = prof.idioma || 'ca';
      try { localStorage.setItem('cs_sess', JSON.stringify({ session: prof })); } catch (_e) {}
      enterApp();
    }
  } catch (e) {
    console.warn('[SessionInit]', e);
  }
});

function switchAppLang(lang) {
  window.STATE.lang = lang;
  document.documentElement.lang = lang;
  if (window.STATE.session) {
    window.STATE.session.idioma = lang;
    try {
      localStorage.setItem('cs_sess', JSON.stringify({ session: window.STATE.session }));
    } catch (e) {}
  }
  const caBtn = document.getElementById('app-lang-ca');
  const esBtn = document.getElementById('app-lang-es');
  if (caBtn) { caBtn.classList.toggle('active', lang === 'ca'); caBtn.setAttribute('aria-pressed', String(lang === 'ca')); }
  if (esBtn) { esBtn.classList.toggle('active', lang === 'es'); esBtn.setAttribute('aria-pressed', String(lang === 'es')); }
  updateProfileHeader_();
  callApi('setUserLanguage', window.STATE.token, lang).catch(() => {});
  renderSidebar();
  navigate(window.STATE.activeNav);
}

async function enterApp() {
  document.getElementById('login-view').classList.add('hidden');
  document.getElementById('app-view').classList.remove('hidden');
  const s = window.STATE.session;
  document.documentElement.lang = window.STATE.lang;
  const caBtn = document.getElementById('app-lang-ca');
  const esBtn = document.getElementById('app-lang-es');
  if (caBtn) { caBtn.classList.toggle('active', window.STATE.lang === 'ca'); caBtn.setAttribute('aria-pressed', String(window.STATE.lang === 'ca')); }
  if (esBtn) { esBtn.classList.toggle('active', window.STATE.lang === 'es'); esBtn.setAttribute('aria-pressed', String(window.STATE.lang === 'es')); }
  updateProfileHeader_();
  closeProfileMenu();

  const initHash = window.location.hash.replace(/^#/, '');
  let startNav = VALID_ROUTES.includes(initHash) ? initHash : 'dashboard';
  if (startNav === 'admin' && !s.isBoard) startNav = 'dashboard';
  window.STATE.activeNav = startNav;
  renderSidebar();

  if (window.STATE.cache && window.STATE.cache[startNav]) {
    renderSectionFromCache_(startNav, window.STATE.cache[startNav]);
  } else {
    document.getElementById('main-content').innerHTML = `<div class="card" data-loading-skeleton="1">${escapeHtml(t('loading'))}</div>`;
  }

  if (window._forcePasswordModal || (s && s.hasPassword === false)) {
    openMandatoryPasswordModal_();
  }

  try {
    const all = await callApi('bootstrapAll', window.STATE.token);
    window.STATE.cache = {
      dashboard: all.dashboard,
      myflat: all.myflat,
      treasury: all.treasury,
      currentQuotas: all.treasury ? { year: all.treasury.quotaYear, quotas: all.treasury.quotas } : null,
      meetings: all.meetings,
      notices: all.meetings ? { comunicats: all.meetings.comunicats || [] } : null,
      works: all.works,
      services: all.services,
      rules: all.meetings ? { reglamentFiles: all.meetings.reglamentFiles || [], topics: all.meetings.topics || [] } : null,
      admin: all.admin
    };
    saveDataCache_();
    const activeEl = document.activeElement;
    const preserveId = (activeEl && activeEl.id && activeEl.closest && activeEl.closest('#main-content') && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'SELECT')) ? activeEl.id : null;
    const selStart = preserveId && typeof activeEl.selectionStart === 'number' ? activeEl.selectionStart : null;
    const selEnd = preserveId && typeof activeEl.selectionEnd === 'number' ? activeEl.selectionEnd : null;
    const cur = window.STATE.activeNav;
    if (window.STATE.cache[cur]) renderSectionFromCache_(cur, window.STATE.cache[cur]);
    if (preserveId) {
      const restored = document.getElementById(preserveId);
      if (restored && typeof restored.focus === 'function') {
        restored.focus({ preventScroll: true });
        if (selStart !== null && typeof restored.setSelectionRange === 'function') {
          try { restored.setSelectionRange(selStart, selEnd); } catch (_e) {}
        }
      }
    }
  } catch (err) {
    onGasError(err);
  }
}

function openPasswordModal_(isMandatory) {
  window._mandatoryPasswordModal = false;
  closeProfileMenu();
  const title = isMandatory ? t('setPasswordTitle') : t('changePassword');
  const desc = isMandatory ? t('setPasswordDesc') : t('changePasswordDesc');
  openModal(title, `
    <p style="margin-top:0;color:var(--muted);font-size:14px;">${escapeHtml(desc)}</p>
    <form data-submit-call="submitPasswordModal">
      <label for="m-pw-1">${escapeHtml(t('newPasswordLabel'))}</label>
      <div class="input-pass-wrap">
        <input id="m-pw-1" type="password" minlength="10" autocomplete="new-password" data-input-call="validatePasswordPair" data-args='["m-pw-1","m-pw-2","m-pw-hint"]' required>
        <button type="button" class="toggle-pass" data-call="togglePinVisibility" data-args='["m-pw-1","$el"]' aria-label="${escapeHtml(t('showHidePin'))}" aria-pressed="false">${icon('eye')}</button>
      </div>
      <label for="m-pw-2">${escapeHtml(t('confirmPasswordLabel'))}</label>
      <div class="input-pass-wrap">
        <input id="m-pw-2" type="password" minlength="10" autocomplete="new-password" data-input-call="validatePasswordPair" data-args='["m-pw-1","m-pw-2","m-pw-hint"]' required>
        <button type="button" class="toggle-pass" data-call="togglePinVisibility" data-args='["m-pw-2","$el"]' aria-label="${escapeHtml(t('showHidePin'))}" aria-pressed="false">${icon('eye')}</button>
      </div>
      <div id="m-pw-hint" class="field-hint" role="status" aria-live="polite"></div>
      <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:12px;">
        ${isMandatory ? '' : `<button type="button" class="btn" data-call="closeModal">${escapeHtml(t('cancel'))}</button>`}
        <button type="submit" class="btn btn-primary">${escapeHtml(t('save'))}</button>
      </div>
    </form>`);
  window._mandatoryPasswordModal = Boolean(isMandatory);
  const closeBtn = document.querySelector('#modal-backdrop .modal-header button');
  if (closeBtn) closeBtn.classList.toggle('hidden', Boolean(isMandatory));
}

function openMandatoryPasswordModal_() {
  openPasswordModal_(false);
}

function openChangePasswordModal() {
  openPasswordModal_(false);
}

async function submitPasswordModal() {
  const pw1 = document.getElementById('m-pw-1').value;
  const pw2 = document.getElementById('m-pw-2').value;
  if (pw1.length < 10) {
    showModalError(t('passwordTooShort'));
    return;
  }
  if (pw1 !== pw2) {
    showModalError(t('passwordMismatch'));
    return;
  }
  setModalBusy(true);
  try {
    await callApi('setMyPassword', window.STATE.token, pw1);
    window._mandatoryPasswordModal = false;
    window._forcePasswordModal = false;
    if (window.STATE.session) {
      window.STATE.session.hasPassword = true;
      window.STATE.session.hasPin = true;
      window._otpRequested = false;
      try { localStorage.setItem('cs_sess', JSON.stringify({ session: window.STATE.session })); } catch (_e) {}
    }
    const closeBtn = document.querySelector('#modal-backdrop .modal-header button');
    if (closeBtn) closeBtn.classList.remove('hidden');
    closeModal();
    showToast(t('passwordSavedOk'), 'ok');
  } catch (err) {
    setModalBusy(false);
    showModalError(tErr(err.message));
  }
}

function renderSidebar() {
  const s = window.STATE.session;
  const items = [
    { id: 'dashboard', icon: icon('dashboard'), label: t('navDashboard') },
    { id: 'myflat', icon: icon('myflat'), label: t('navMyFlat') },
    { id: 'treasury', icon: icon('treasury'), label: t('navTreasury') },
    { id: 'meetings', icon: icon('meetings'), label: t('navMeetings') },
    { id: 'notices', icon: icon('bell'), label: t('navNotices') },
    { id: 'works', icon: icon('works'), label: t('navWorks') },
    { id: 'services', icon: icon('services'), label: t('navServices') },
    { id: 'rules', icon: icon('scale'), label: t('navRules') }
  ];
  if (s && s.isBoard) items.push({ id: 'admin', icon: icon('admin'), label: t('navAdmin') });
  const MAIN_NAV_COUNT = 4; // al mòbil: 4 seccions a la barra inferior i la resta sota «Més»
  const moreActive = items.slice(MAIN_NAV_COUNT).some(it => it.id === window.STATE.activeNav);
  document.getElementById('sidebar-nav').innerHTML = items.map((it, i) => {
    const active = window.STATE.activeNav === it.id;
    return `<button type="button" class="nav-btn ${i >= MAIN_NAV_COUNT ? 'nav-extra' : ''} ${active ? 'active' : ''}" data-nav="${escapeHtml(it.id)}" data-action="navigate" ${active ? 'aria-current="page"' : ''}>${it.icon} ${escapeHtml(it.label)}</button>`;
  }).join('') + `<button type="button" class="nav-more ${moreActive ? 'has-active' : ''}" data-action="toggle-more-nav" aria-expanded="false" aria-controls="sidebar-nav">${icon('more')} ${escapeHtml(t('navMore'))}</button>`;
  scrollActiveNavIntoView_();
}

function updateSidebarActive_(id) {
  const nav = document.getElementById('sidebar-nav');
  if (!nav || !nav.children.length) {
    renderSidebar();
    return;
  }
  nav.querySelectorAll('.nav-btn[data-nav]').forEach(btn => {
    const active = btn.getAttribute('data-nav') === id;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  const extraActive = nav.querySelector('.nav-extra.active');
  const moreBtn = nav.querySelector('.nav-more');
  if (moreBtn) moreBtn.classList.toggle('has-active', !!extraActive);
  setMoreNavOpen_(false);
  scrollActiveNavIntoView_();
}

/** Al mòbil, obre o tanca la llista de seccions sota «Més». */
function setMoreNavOpen_(open) {
  const nav = document.getElementById('sidebar-nav');
  if (!nav) return;
  nav.classList.toggle('more-open', !!open);
  const b = nav.querySelector('.nav-more');
  if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
}

/** On mobile the menu scrolls sideways: keep the active section visible. */
function scrollActiveNavIntoView_() {
  const nav = document.getElementById('sidebar-nav');
  const btn = nav && nav.querySelector('.nav-btn.active');
  if (!btn || nav.scrollWidth <= nav.clientWidth) return;
  const left = btn.offsetLeft - (nav.clientWidth - btn.offsetWidth) / 2;
  nav.scrollTo({ left: Math.max(0, left), behavior: 'smooth' });
}

function navigate(id, force, fromHash) {
  window.STATE.activeNav = id;
  if (!fromHash && window.location.hash !== '#' + id) {
    try { history.pushState(null, '', '#' + id); } catch (e) { window.location.hash = id; }
  }
  updateSidebarActive_(id);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  updatePageTitle_();
  const main = document.getElementById('main-content');
  if (!force && window.STATE.cache[id]) {
    renderSectionFromCache_(id, window.STATE.cache[id]);
    if (main) main.focus({ preventScroll: true });
    return;
  }
  main.innerHTML = `<div class="card" data-loading-skeleton="1"><div style="font-weight:600;">${t('loading')}</div><div class="loading-bar"><div></div></div></div>`;
  if (id === 'dashboard') loadDashboard();
  else if (id === 'myflat') loadMyFlat();
  else if (id === 'treasury') loadTreasury(getCurrentYearSuffix_());
  else if (id === 'meetings') loadMeetings();
  else if (id === 'notices') loadNotices();
  else if (id === 'works') loadWorks();
  else if (id === 'services') loadServices();
  else if (id === 'rules') loadRules();
  else if (id === 'admin') loadAdmin();
}

/** Un únic h1 per pantalla (visible només per a lectors) i títol de la pestanya del navegador. */
function updatePageTitle_() {
  const btn = document.querySelector('#sidebar-nav .nav-btn.active');
  const name = btn ? btn.textContent.trim() : '';
  const h1 = document.getElementById('page-h1');
  if (h1) h1.textContent = name;
  document.title = name ? name + ' — Comunitat Saturno' : 'Comunitat Saturno — Portal';
}

/** Les taules amb desplaçament horitzontal han de ser accessibles amb teclat (WCAG 2.1.1). */
function decorateScrollRegions_() {
  document.querySelectorAll('#main-content .table-wrap:not([data-sr])').forEach(w => {
    w.setAttribute('data-sr', '1');
    w.setAttribute('tabindex', '0');
    w.setAttribute('role', 'region');
    const h = w.closest('.card') && w.closest('.card').querySelector('h2');
    w.setAttribute('aria-label', h ? h.textContent.trim() : t('tableRegionLabel'));
  });
}
(function observeScrollRegions_() {
  const main = document.getElementById('main-content');
  if (!main || typeof MutationObserver === 'undefined') return;
  new MutationObserver(decorateScrollRegions_).observe(main, { childList: true, subtree: true });
})();

function renderSectionFromCache_(id, res) {
  if (id === 'dashboard') renderDashboard_(res);
  else if (id === 'myflat') renderMyFlat_(res);
  else if (id === 'treasury') renderTreasury_(res);
  else if (id === 'meetings') renderMeetings_(res);
  else if (id === 'notices') renderNotices_(res);
  else if (id === 'works') renderWorks_(res);
  else if (id === 'services') renderServices_(res);
  else if (id === 'rules') renderRules_(res);
  else if (id === 'admin') renderAdmin_(res);
}

function toolbarHtml_(title) {
  return `<div class="section-toolbar"><h2 style="margin:0;font-size:18px;">${escapeHtml(title)}</h2></div>`;
}

function onGasError(err, opts) {
  const raw = (err && err.message) ? err.message : String(err || 'Error');
  const code = typeof normalizeErrCode === 'function' ? normalizeErrCode(raw) : raw;
  if (code === 'SESSION_EXPIRED' || code === 'UNAUTHORIZED' || raw.includes('SESSION_EXPIRED') || raw.includes('UNAUTHORIZED')) {
    doLogout(tErr(code));
    return;
  }
  // Errors from the database (thrown by must()) that have no translation get a generic message.
  const msg = (err && err.label && code === raw.replace(/^Error:\s*/, '')) ? tErr('LOAD_FAILED') : tErr(code);
  const main = document.getElementById('main-content');
  const hasSkeleton = main && main.querySelector('[data-loading-skeleton="1"], .loading-bar');
  if (main && !hasSkeleton && !(opts && opts.replaceMain)) {
    showToast(msg, 'error');
    return;
  }
  if (main) {
    main.innerHTML = `<div class="card" role="alert" style="border-color:var(--danger);color:var(--danger);">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;">${icon('alert-circle')} <strong>Error:</strong> ${escapeHtml(msg)}</div>
      <button type="button" class="btn btn-sm" data-action="navigate" data-nav="${escapeHtml(window.STATE.activeNav || 'dashboard')}" data-force="true">${icon('refresh')} ${escapeHtml(t('retry'))}</button>
    </div>`;
  }
}

/**
 * Attaches HTML5 and touch drag-and-drop reordering to items inside a container.
 * @param {Object} opts
 * @param {HTMLElement} opts.container
 * @param {string} opts.itemSelector
 * @param {string} [opts.handleSelector]
 * @param {string} [opts.draggingClass='dragging']
 * @param {string} [opts.overTopClass='drag-over-top']
 * @param {string} [opts.overBottomClass='drag-over-bottom']
 * @param {boolean} [opts.stopPropagation=false]
 * @param {Function} opts.onReorder
 */
function initDragReorder_(opts) {
  const container = opts && opts.container;
  if (!container) return;
  const itemSelector = opts.itemSelector;
  const draggingClass = opts.draggingClass || 'dragging';
  const overTopClass = opts.overTopClass || 'drag-over-top';
  const overBottomClass = opts.overBottomClass || 'drag-over-bottom';
  const stopProp = Boolean(opts.stopPropagation);

  let dragEl = null;
  let touchTarget = null;
  let touchAfter = false;

  const items = Array.from(container.querySelectorAll(itemSelector));
  const clearIndicators = () => {
    items.forEach(el => el.classList.remove(overTopClass, overBottomClass));
  };

  items.forEach(item => {
    item.addEventListener('dragstart', e => {
      if (e.target && e.target.closest && e.target.closest('[draggable="true"]') !== item) return;
      if (stopProp) e.stopPropagation();
      dragEl = item;
      item.classList.add(draggingClass);
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', '');
      }
    });
    item.addEventListener('dragend', e => {
      if (stopProp) e.stopPropagation();
      item.classList.remove(draggingClass);
      clearIndicators();
      dragEl = null;
    });
    item.addEventListener('dragover', e => {
      if (!dragEl || dragEl === item || dragEl.parentElement !== item.parentElement) return;
      e.preventDefault();
      if (stopProp) e.stopPropagation();
      clearIndicators();
      const rect = item.getBoundingClientRect();
      const after = (e.clientY - rect.top) > rect.height / 2;
      item.classList.add(after ? overBottomClass : overTopClass);
    });
    item.addEventListener('dragleave', e => {
      if (stopProp) e.stopPropagation();
      item.classList.remove(overTopClass, overBottomClass);
    });
    item.addEventListener('drop', e => {
      if (!dragEl || dragEl === item || dragEl.parentElement !== item.parentElement) return;
      e.preventDefault();
      if (stopProp) e.stopPropagation();
      clearIndicators();
      const rect = item.getBoundingClientRect();
      const after = (e.clientY - rect.top) > rect.height / 2;
      const parent = item.parentElement;
      parent.insertBefore(dragEl, after ? item.nextSibling : item);
      if (typeof opts.onReorder === 'function') opts.onReorder(parent, dragEl);
    });

    const handle = opts.handleSelector ? item.querySelector(opts.handleSelector) : null;
    if (handle) {
      handle.addEventListener('touchstart', e => {
        if (stopProp) e.stopPropagation();
        dragEl = item;
        touchTarget = null;
        item.classList.add(draggingClass);
      }, { passive: true });
      handle.addEventListener('touchmove', e => {
        if (!dragEl || !e.touches[0]) return;
        e.preventDefault();
        if (stopProp) e.stopPropagation();
        const t = e.touches[0];
        const over = document.elementFromPoint(t.clientX, t.clientY);
        const rawTarget = over && over.closest ? over.closest(itemSelector) : null;
        const target = (rawTarget && rawTarget.parentElement === dragEl.parentElement) ? rawTarget : null;
        clearIndicators();
        if (target && target !== dragEl) {
          const rect = target.getBoundingClientRect();
          const after = (t.clientY - rect.top) > rect.height / 2;
          target.classList.add(after ? overBottomClass : overTopClass);
          touchTarget = target;
          touchAfter = after;
        } else {
          touchTarget = null;
        }
      }, { passive: false });
      const finishTouch = () => {
        if (!dragEl) return;
        if (touchTarget && touchTarget !== dragEl) {
          const parent = dragEl.parentElement;
          parent.insertBefore(dragEl, touchAfter ? touchTarget.nextSibling : touchTarget);
          if (typeof opts.onReorder === 'function') opts.onReorder(parent, dragEl);
        }
        dragEl.classList.remove(draggingClass);
        clearIndicators();
        dragEl = null;
        touchTarget = null;
      };
      handle.addEventListener('touchend', finishTouch);
      handle.addEventListener('touchcancel', finishTouch);
    }
  });
}




// Accessibilitat de taules (WCAG 1.3.1): capçaleres amb scope="col" i un títol només per a lectors de pantalla
// (el del primer encapçalament de la targeta). Es fa en un sol lloc perquè totes les pantalles creen taules per codi.
function enhanceTables_(root) {
  (root || document).querySelectorAll('table').forEach(tb => {
    tb.querySelectorAll('thead th:not([scope])').forEach(th => th.setAttribute('scope', 'col'));
    if (tb.querySelector('caption')) return;
    const card = tb.closest('.card') || tb.parentElement;
    const heading = card && card.querySelector('h2, h3, h4');
    const pageHeading = document.querySelector('#main-content h1, #main-content h2');
    const label = ((heading && heading.textContent) || (pageHeading && pageHeading.textContent) || '').trim();
    if (!label) return;
    const cap = document.createElement('caption');
    cap.className = 'sr-only';
    cap.textContent = label;
    tb.insertBefore(cap, tb.firstChild);
  });
}

(function startTableEnhancer_() {
  let queued = false;
  const run = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; enhanceTables_(document); });
  };
  const start = () => {
    const ob = new MutationObserver(run);
    ['main-content', 'modal-body'].forEach(id => {
      const el = document.getElementById(id);
      if (el) ob.observe(el, { childList: true, subtree: true });
    });
    run();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();

(function initLoginMode_() {
  const start = () => { window._loginMode = 'password'; renderLoginMode_(); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
