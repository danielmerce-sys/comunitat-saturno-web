// Reunions — «Mode reunió» per al mòbil: assistència i vots piso a piso, desats al moment al servidor
// (el president o el secretari poden continuar des d'un altre mòbil). En acabar, es continua a l'espai de l'acta.

registerActions({
  'mm-open': (el) => openMeetingMobile(el.dataset.reunio),
  'mm-close': () => closeMeetingMobile(),
  'mm-refresh': () => mmReload_(),
  'mm-step': (el) => mmGoTo_(el.dataset.step, Number(el.dataset.idx || 0)),
  'mm-att': (el) => mmSetAttendance_(el.dataset.pis, el.dataset.estat),
  'mm-vote': (el) => mmSetVote_(el.dataset.punt, el.dataset.pis, el.dataset.vot),
  'mm-all-favor': (el) => mmAllFavor_(el.dataset.punt),
  'mm-decision': (el) => mmSetDecision_(el.dataset.punt, el.dataset.decisio),
  'mm-to-acta': () => mmContinueToActa_()
});
registerActions({
  'mm-rep': (el) => mmSetAttendance_(el.dataset.pis, 'Representat', el.value)
});

// Estat de la pantalla: { id, step: 'att' | 'pt' | 'sum', idx, live: { meeting, owners }, saving }
window._mobileMeeting = window._mobileMeeting || null;

async function openMeetingMobile(idReunio) {
  window._mobileMeeting = { id: idReunio, step: 'att', idx: 0, live: null, saving: 0 };
  window._activeMeetingRoomId = null;
  document.getElementById('main-content').innerHTML = `${toolbarHtml_(t('mmTitle'))}<div class="loading-bar" data-loading-skeleton="1"></div>`;
  await mmReload_();
}

function closeMeetingMobile() {
  window._mobileMeeting = null;
  invalidateMeetingsCache_();
  navigate('meetings', true);
}

async function mmReload_() {
  const st = window._mobileMeeting;
  if (!st) return;
  try {
    st.live = await callApi('getMeetingRoomLive', window.STATE.token, st.id);
    // Un esborrany antic d'aquest dispositiu no ha de tapar el que s'ha desat al servidor.
    if (typeof clearRoomDraft_ === 'function') clearRoomDraft_(st.id);
    renderMeetingMobile_();
  } catch (err) {
    onGasError(err);
  }
}

function mmGoTo_(step, idx) {
  const st = window._mobileMeeting;
  if (!st) return;
  st.step = step;
  st.idx = idx || 0;
  window.scrollTo(0, 0);
  // Al canviar de pas es torna a llegir: així es veu el que ha marcat l'altre mòbil.
  mmReload_();
}

// Pisos que compten com a assistents (presents o representats)
function mmAttending_(m) {
  const map = {};
  (m.assistentsDetall || []).forEach(a => { map[a.pis] = a; });
  return map;
}

function mmQuota_(owners, pisos) {
  const q = {};
  owners.forEach(o => { q[o.pis] = o.quota; });
  const total = pisos.reduce((acc, p) => acc + (q[p] != null ? q[p] : 10), 0);
  return String(Math.round(total * 100) / 100).replace('.', ',');
}

function mmFill_(text, vals) {
  return Object.keys(vals).reduce((s, k) => s.split('{' + k + '}').join(String(vals[k])), text);
}

function mmSavedBadge_() {
  const st = window._mobileMeeting;
  const saving = st && st.saving > 0;
  return `<span class="mm-saved${saving ? ' is-saving' : ''}" role="status">${escapeHtml(saving ? t('mmSaving') : t('mmSaved'))}</span>`;
}

function renderMeetingMobile_() {
  const st = window._mobileMeeting;
  const main = document.getElementById('main-content');
  if (!st || !st.live || !main) return;
  const m = st.live.meeting;
  const focusKey = document.activeElement && document.activeElement.getAttribute('data-focus-key');

  if (m.estat !== 'En_Curs') {
    main.innerHTML = `${toolbarHtml_(t('mmTitle'))}
      <div class="card"><p>${escapeHtml(t('mmNotInProgress'))}</p>
      <button type="button" class="btn" data-action="mm-close">${escapeHtml(t('backToListBtn'))}</button></div>`;
    return;
  }

  let body = '';
  if (st.step === 'pt' && (m.punts || []).length > 0) body = mmPointHtml_(st, m, Math.min(st.idx, m.punts.length - 1));
  else if (st.step === 'sum' || st.step === 'pt') body = mmSummaryHtml_(st, m);
  else body = mmAttendanceHtml_(st, m);

  main.innerHTML = `
    <div class="mm">
      <div class="mm-top">
        <button type="button" class="btn btn-sm" data-action="mm-close">${escapeHtml(t('backToListBtn'))}</button>
        <div class="mm-top-right">
          ${mmSavedBadge_()}
          <button type="button" class="btn btn-sm btn-icon" data-action="mm-refresh" aria-label="${escapeHtml(t('mmRefresh'))}" title="${escapeHtml(t('mmRefresh'))}">${icon('refresh')}</button>
        </div>
      </div>
      <div class="mm-meta">${escapeHtml(tVal(m.tipus || 'Ordinària'))} · ${escapeHtml(formatShortDate_(m.data))}${m.hora ? ' · ' + escapeHtml(m.hora) : ''}</div>
      <nav class="mm-steps" aria-label="${escapeHtml(t('mmTitle'))}">
        <button type="button" class="mm-step${st.step === 'att' ? ' is-on' : ''}" data-action="mm-step" data-step="att" ${st.step === 'att' ? 'aria-current="step"' : ''}>1. ${escapeHtml(t('mmAttendance'))}</button>
        <button type="button" class="mm-step${st.step === 'pt' ? ' is-on' : ''}" data-action="mm-step" data-step="pt" data-idx="${st.step === 'pt' ? st.idx : 0}" ${st.step === 'pt' ? 'aria-current="step"' : ''}>2. ${escapeHtml(t('mmVotes'))}</button>
        <button type="button" class="mm-step${st.step === 'sum' ? ' is-on' : ''}" data-action="mm-step" data-step="sum" ${st.step === 'sum' ? 'aria-current="step"' : ''}>3. ${escapeHtml(t('mmSummary'))}</button>
      </nav>
      ${body}
    </div>`;

  if (focusKey) {
    const again = main.querySelector(`[data-focus-key="${CSS.escape(focusKey)}"]`);
    if (again) again.focus();
  }
}

function mmAttendanceHtml_(st, m) {
  const owners = st.live.owners || [];
  const att = mmAttending_(m);
  const present = owners.filter(o => att[o.pis] && att[o.pis].estat === 'Present').length;
  const rep = owners.filter(o => att[o.pis] && att[o.pis].estat === 'Representat').length;
  const inRoom = owners.filter(o => att[o.pis] && att[o.pis].estat !== 'Absent').map(o => o.pis);
  const unmarked = owners.filter(o => !att[o.pis]).length;

  const seg = (o, estat, label) => {
    const on = att[o.pis] && att[o.pis].estat === estat;
    return `<button type="button" class="mm-seg${on ? ' is-on' : ''}" aria-pressed="${on}" data-action="mm-att" data-pis="${escapeHtml(o.pis)}" data-estat="${estat}" data-focus-key="att-${escapeHtml(o.pis)}-${estat}">${escapeHtml(label)}</button>`;
  };

  return `
    <h2 class="mm-h">${escapeHtml(t('mmAttendance'))}</h2>
    <div class="mm-stats">
      <div class="mm-stat"><strong>${escapeHtml(mmFill_(t('mmFlatsOf'), { n: inRoom.length, t: owners.length }))}</strong><span>${escapeHtml(mmFill_(t('mmPresentRep'), { p: present, r: rep }))}</span></div>
      <div class="mm-stat"><strong>${escapeHtml(mmQuota_(owners, inRoom))} %</strong><span>${escapeHtml(t('mmOfQuotas'))}</span></div>
    </div>
    ${unmarked > 0 ? `<p class="mm-hint">${escapeHtml(mmFill_(t('mmUnmarked'), { n: unmarked }))}</p>` : ''}
    <div class="mm-list">
      ${owners.map(o => {
        const a = att[o.pis];
        return `
        <div class="mm-row">
          <div class="mm-row-head">
            <span class="mm-pis">${escapeHtml(o.pis)}</span>
            <span class="mm-nom">${escapeHtml(o.nom || '')}</span>
            ${o.alCorrent === false ? `<span class="badge badge-danger">${escapeHtml(t('noVoteBadge'))}</span>` : ''}
          </div>
          <div class="mm-segs" role="group" aria-label="${escapeHtml(o.pis)}">
            ${seg(o, 'Present', t('presentLabel'))}${seg(o, 'Representat', t('representedLabel'))}${seg(o, 'Absent', t('absentLabel'))}
          </div>
          ${a && a.estat === 'Representat' ? `
            <label class="mm-rep-label">${escapeHtml(t('mmRepresentedBy'))}
              <input class="mm-rep" data-change-action="mm-rep" data-pis="${escapeHtml(o.pis)}" data-focus-key="rep-${escapeHtml(o.pis)}" value="${escapeHtml(a.representatPer || '')}" maxlength="120" autocomplete="off">
            </label>` : ''}
        </div>`;
      }).join('')}
    </div>
    <div class="mm-foot">
      <button type="button" class="btn btn-primary mm-big" data-action="mm-step" data-step="pt" data-idx="0">${escapeHtml(t('mmStartAgenda'))}</button>
    </div>`;
}

function mmPointHtml_(st, m, idx) {
  const owners = st.live.owners || [];
  const pt = m.punts[idx];
  const att = mmAttending_(m);
  const det = pt.votsDetall || {};
  const inRoom = owners.filter(o => att[o.pis] && att[o.pis].estat !== 'Absent');
  const voters = inRoom.filter(o => o.alCorrent !== false);
  const pisosOf = (v) => Object.keys(det).filter(k => det[k] === v);
  const fav = pisosOf('Favor'), con = pisosOf('Contra'), abs = pisosOf('Abstencio');
  const id = escapeHtml(pt.idPunt);

  let hint = '';
  if (fav.length + con.length + abs.length > 0) {
    hint = fav.length > con.length ? t('mmMoreFavor') : (con.length > fav.length ? t('mmMoreAgainst') : t('mmTie'));
  }

  const voteBtn = (o, vot, label, cls) => {
    const on = det[o.pis] === vot;
    return `<button type="button" class="mm-seg ${cls}${on ? ' is-on' : ''}" aria-pressed="${on}" data-action="mm-vote" data-punt="${id}" data-pis="${escapeHtml(o.pis)}" data-vot="${vot}" data-focus-key="v-${escapeHtml(o.pis)}-${vot}">${escapeHtml(label)}</button>`;
  };
  const decBtn = (dec, label) => {
    const on = pt.decisio === dec;
    return `<button type="button" class="mm-seg mm-dec${on ? ' is-on' : ''}" aria-pressed="${on}" data-action="mm-decision" data-punt="${id}" data-decisio="${escapeHtml(dec)}" data-focus-key="d-${escapeHtml(dec)}">${escapeHtml(label)}</button>`;
  };
  const isLast = idx >= m.punts.length - 1;

  return `
    <div class="mm-meta">${escapeHtml(mmFill_(t('mmPointOf'), { i: idx + 1, n: m.punts.length }))}</div>
    <h2 class="mm-h">${pt.ordre ? escapeHtml(String(pt.ordre)) + '. ' : ''}${escapeHtml(pt.titol)}</h2>
    ${pt.descripcio ? `<p class="mm-desc">${escapeHtml(pt.descripcio)}</p>` : ''}
    <div class="mm-totals">
      <div class="mm-total is-favor"><strong>${fav.length} · ${escapeHtml(mmQuota_(owners, fav))} %</strong><span>${escapeHtml(t('votesFavor'))}</span></div>
      <div class="mm-total is-contra"><strong>${con.length} · ${escapeHtml(mmQuota_(owners, con))} %</strong><span>${escapeHtml(t('votesAgainst'))}</span></div>
      <div class="mm-total"><strong>${abs.length} · ${escapeHtml(mmQuota_(owners, abs))} %</strong><span>${escapeHtml(t('votesAbstain'))}</span></div>
    </div>
    ${inRoom.length === 0 ? `
      <p class="mm-hint">${escapeHtml(t('mmMarkAttendanceFirst'))}</p>
      <button type="button" class="btn" data-action="mm-step" data-step="att">${escapeHtml(t('mmAttendance'))}</button>` : `
      <div class="mm-voters">
        <span>${escapeHtml(mmFill_(t('mmVotersCount'), { n: voters.length }))}</span>
        ${voters.some(o => !det[o.pis]) ? `<button type="button" class="btn btn-sm" data-action="mm-all-favor" data-punt="${id}">${escapeHtml(t('mmAllFavor'))}</button>` : ''}
      </div>
      <div class="mm-list">
        ${inRoom.map(o => `
          <div class="mm-row mm-row-vote">
            <span class="mm-pis">${escapeHtml(o.pis)}</span>
            ${o.alCorrent === false
              ? `<span class="mm-novote">${escapeHtml(t('mmNoVoteLong'))}</span>`
              : `<div class="mm-segs" role="group" aria-label="${escapeHtml(o.pis)}">${voteBtn(o, 'Favor', t('votesFavor'), 'is-favor')}${voteBtn(o, 'Contra', t('votesAgainst'), 'is-contra')}${voteBtn(o, 'Abstencio', t('mmAbstShort'), 'is-abst')}</div>`}
          </div>`).join('')}
      </div>`}
    <h3 class="mm-h3">${escapeHtml(t('mmResult'))}</h3>
    ${hint ? `<p class="mm-hint">${escapeHtml(hint)} ${escapeHtml(t('mmCheckMajority'))}</p>` : ''}
    <div class="mm-segs mm-segs-2" role="group" aria-label="${escapeHtml(t('mmResult'))}">
      ${decBtn('Aprovat', t('approvedLabel'))}${decBtn('No aprovat', t('notApprovedLabel'))}${decBtn('Ajornat', t('deferredLabel'))}${decBtn('Informatiu', t('infoOnlyLabel'))}
    </div>
    <div class="mm-foot mm-foot-2">
      ${idx > 0
        ? `<button type="button" class="btn mm-big" data-action="mm-step" data-step="pt" data-idx="${idx - 1}">${escapeHtml(t('mmPrev'))}</button>`
        : `<button type="button" class="btn mm-big" data-action="mm-step" data-step="att">${escapeHtml(t('mmAttendance'))}</button>`}
      ${isLast
        ? `<button type="button" class="btn btn-primary mm-big" data-action="mm-step" data-step="sum">${escapeHtml(t('mmSummary'))}</button>`
        : `<button type="button" class="btn btn-primary mm-big" data-action="mm-step" data-step="pt" data-idx="${idx + 1}">${escapeHtml(t('mmNext'))}</button>`}
    </div>`;
}

function mmSummaryHtml_(st, m) {
  const owners = st.live.owners || [];
  const att = mmAttending_(m);
  const inRoom = owners.filter(o => att[o.pis] && att[o.pis].estat !== 'Absent').map(o => o.pis);
  const pending = (m.punts || []).filter(p => !p.decisio || p.decisio === 'Pendent');
  const badgeCls = (d) => d === 'Aprovat' ? 'badge-ok' : (d === 'No aprovat' ? 'badge-danger' : (d === 'Pendent' || !d ? 'badge-warn' : 'badge-info'));
  const decLabel = (d) => ({ 'Aprovat': t('approvedLabel'), 'No aprovat': t('notApprovedLabel'), 'Ajornat': t('deferredLabel'), 'Informatiu': t('infoOnlyLabel') }[d] || t('pendingLabel'));

  return `
    <h2 class="mm-h">${escapeHtml(t('mmSummaryTitle'))}</h2>
    <p class="mm-meta">${escapeHtml(mmFill_(t('mmFlatsOf'), { n: inRoom.length, t: owners.length }))} · ${escapeHtml(mmQuota_(owners, inRoom))} % ${escapeHtml(t('mmOfQuotas'))}</p>
    <div class="mm-list">
      ${(m.punts || []).map((p, i) => `
        <button type="button" class="mm-row mm-sum-row" data-action="mm-step" data-step="pt" data-idx="${i}">
          <span class="mm-sum-title">${p.ordre ? escapeHtml(String(p.ordre)) + '. ' : ''}${escapeHtml(p.titol)}</span>
          <span class="badge ${badgeCls(p.decisio)}">${escapeHtml(decLabel(p.decisio))}</span>
          <span class="mm-sum-votes">${p.votsFavor != null || p.votsContra != null || p.abstencions != null
            ? escapeHtml(`${p.votsFavor ?? 0} ${t('votesFavor')} · ${p.votsContra ?? 0} ${t('votesAgainst')} · ${p.abstencions ?? 0} ${t('mmAbstShort')}`)
            : escapeHtml(t('mmNoVotes'))}</span>
        </button>`).join('')}
    </div>
    ${pending.length > 0 ? `<p class="mm-warn" role="note">${escapeHtml(mmFill_(t('mmPendingWarn'), { n: pending.length }))}</p>` : ''}
    <div class="mm-foot">
      <button type="button" class="btn btn-primary mm-big" data-action="mm-to-acta">${escapeHtml(t('mmToActa'))}</button>
      <p class="mm-hint">${escapeHtml(t('mmToActaHint'))}</p>
    </div>`;
}

// Desa un canvi: es mostra al moment i, si el servidor el rebutja, es torna a llegir.
async function mmSave_(apply, call) {
  const st = window._mobileMeeting;
  if (!st || !st.live) return;
  apply(st.live);
  st.saving += 1;
  renderMeetingMobile_();
  try {
    const res = await call();
    st.saving -= 1;
    return res;
  } catch (err) {
    st.saving -= 1;
    onGasError(err);
    await mmReload_();
    return null;
  } finally {
    if (window._mobileMeeting === st) renderMeetingMobile_();
  }
}

function mmSetAttendance_(pis, estat, representatPer) {
  const st = window._mobileMeeting;
  if (!st || !st.live) return;
  const owner = (st.live.owners || []).find(o => o.pis === pis);
  const prev = (st.live.meeting.assistentsDetall || []).find(a => a.pis === pis);
  const rep = representatPer !== undefined ? String(representatPer).trim() : (prev && prev.representatPer) || '';
  mmSave_(live => {
    const list = (live.meeting.assistentsDetall || []).filter(a => a.pis !== pis);
    list.push({ pis, nom: owner ? owner.nom : '', estat, representatPer: estat === 'Representat' ? rep : '', senseVot: owner ? owner.alCorrent === false : false });
    live.meeting.assistentsDetall = list;
    if (estat === 'Absent') {
      live.meeting.punts.forEach(p => { if (p.votsDetall && p.votsDetall[pis]) delete p.votsDetall[pis]; });
    }
  }, async () => {
    const res = await callApi('roomSetAttendance', window.STATE.token, { idReunio: st.id, pis, estat, representatPer: rep });
    if (res && Array.isArray(res.assistentsDetall)) st.live.meeting.assistentsDetall = res.assistentsDetall;
    if (estat === 'Absent') await mmReload_();
    return res;
  });
}

function mmApplyVoteResult_(pt, res) {
  if (!res || !pt) return;
  pt.votsDetall = res.votsDetall || {};
  pt.votsFavor = res.votsFavor;
  pt.votsContra = res.votsContra;
  pt.abstencions = res.abstencions;
}

function mmSetVote_(idPunt, pis, vot) {
  const st = window._mobileMeeting;
  if (!st || !st.live) return;
  const pt = st.live.meeting.punts.find(p => p.idPunt === idPunt);
  if (!pt) return;
  // Tornar a tocar el vot marcat l'esborra.
  const next = pt.votsDetall && pt.votsDetall[pis] === vot ? null : vot;
  mmSave_(() => {
    pt.votsDetall = Object.assign({}, pt.votsDetall);
    if (next) pt.votsDetall[pis] = next; else delete pt.votsDetall[pis];
  }, async () => {
    const res = await callApi('roomSetVote', window.STATE.token, { idPunt, pis, vot: next });
    mmApplyVoteResult_(pt, res);
    return res;
  });
}

function mmAllFavor_(idPunt) {
  const st = window._mobileMeeting;
  if (!st || !st.live) return;
  const m = st.live.meeting;
  const pt = m.punts.find(p => p.idPunt === idPunt);
  if (!pt) return;
  const att = mmAttending_(m);
  const pending = (st.live.owners || [])
    .filter(o => o.alCorrent !== false && att[o.pis] && att[o.pis].estat !== 'Absent' && !(pt.votsDetall || {})[o.pis])
    .map(o => o.pis);
  if (pending.length === 0) return;
  mmSave_(() => {
    pt.votsDetall = Object.assign({}, pt.votsDetall);
    pending.forEach(pis => { pt.votsDetall[pis] = 'Favor'; });
  }, async () => {
    let res = null;
    for (const pis of pending) {
      res = await callApi('roomSetVote', window.STATE.token, { idPunt, pis, vot: 'Favor' });
    }
    mmApplyVoteResult_(pt, res);
    return res;
  });
}

function mmSetDecision_(idPunt, decisio) {
  const st = window._mobileMeeting;
  if (!st || !st.live) return;
  const pt = st.live.meeting.punts.find(p => p.idPunt === idPunt);
  if (!pt) return;
  const next = pt.decisio === decisio ? 'Pendent' : decisio;
  mmSave_(() => { pt.decisio = next; },
    () => callApi('roomSetDecision', window.STATE.token, { idPunt, decisio: next }));
}

function mmContinueToActa_() {
  const st = window._mobileMeeting;
  if (!st) return;
  if (typeof clearRoomDraft_ === 'function') clearRoomDraft_(st.id);
  window._mobileMeeting = null;
  window._activeMeetingRoomId = st.id;
  invalidateMeetingsCache_();
  navigate('meetings', true);
}
