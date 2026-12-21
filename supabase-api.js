/**
 * Adaptador Supabase per a Comunitat Saturno (GitHub Pages + Supabase, Drive només per a consulta final).
 * Manté la interfície callApi(action, ...args) per als mòduls de la interfície.
 */

const SUPABASE_URL = 'https://iapyvnmtuozorceouiyf.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_JB6ZCzeeThGpr2MXBw82jw_9QxRVidZ';

let _sbClient = null;
let _driveDocsCache = null;
let _driveDocsPromise = null;
let _profileCache = null;
let _profilePromise = null;
let _communityInfoCache = null;

const DEFAULT_COMMUNITY_INFO = {
  name: 'Comunitat Saturno',
  address: 'Camí Nou, 14 · Caldes d\'Estrac',
  cif: 'H59118687',
  iban: 'ES47 2100 0543 7902 0011 8898'
};

function resolveCommunityInfo_(raw) {
  return { ...DEFAULT_COMMUNITY_INFO, ...(raw && typeof raw === 'object' ? raw : {}) };
}

function formatCommunityHeaderLine_(info) {
  const c = resolveCommunityInfo_(info);
  return [c.name, c.address, c.cif ? `CIF ${c.cif}` : ''].filter(Boolean).join(' · ');
}

async function getCommunityInfo_() {
  if (_communityInfoCache) return _communityInfoCache;
  try {
    const { data, error } = await getSupabase()
      .from('comunitat_config')
      .select('value')
      .eq('key', 'community_info')
      .maybeSingle();
    if (!error && data && data.value) {
      _communityInfoCache = resolveCommunityInfo_(data.value);
      return _communityInfoCache;
    }
  } catch (err) {
    console.warn('[CommunityInfo]', err);
  }
  return resolveCommunityInfo_(null);
}

function clearProfileCache_() {
  _profileCache = null;
  _profilePromise = null;
}

function must(res, label) {
  if (res && res.error) {
    const err = new Error(res.error.message || `DB_ERROR_${label || 'UNKNOWN'}`);
    err.code = res.error.code;
    err.label = label;
    throw err;
  }
  return res ? res.data : null;
}

async function fetchDriveDocs() {
  if (_driveDocsCache && (Date.now() - _driveDocsCache.ts) < 60000) {
    return _driveDocsCache.data;
  }
  if (_driveDocsPromise) return _driveDocsPromise;

  _driveDocsPromise = (async () => {
    try {
      const sb = getSupabase();
      const { data } = await sb.auth.getSession();
      const accessToken = data && data.session && data.session.access_token;
      if (!accessToken) return { convFiles: [], comunicats: [], reglamentFiles: [] };

      const res = await fetch(`${SUPABASE_URL}/functions/v1/sync-drive`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: SUPABASE_PUBLISHABLE_KEY,
          Authorization: `Bearer ${accessToken}`
        },
        body: JSON.stringify({ action: 'list' })
      });
      const payload = await res.json().catch(() => null);
      if (!res.ok || !payload || !payload.ok) {
        return { convFiles: [], comunicats: [], reglamentFiles: [] };
      }
      const docs = {
        convFiles: Array.isArray(payload.convFiles) ? payload.convFiles : [],
        comunicats: Array.isArray(payload.comunicats) ? payload.comunicats : [],
        reglamentFiles: Array.isArray(payload.reglamentFiles) ? payload.reglamentFiles : []
      };
      _driveDocsCache = { ts: Date.now(), data: docs };
      return docs;
    } catch (err) {
      console.warn('[DriveDocs]', err);
      return { convFiles: [], comunicats: [], reglamentFiles: [] };
    } finally {
      _driveDocsPromise = null;
    }
  })();

  return _driveDocsPromise;
}

// F3.1: els veïns llegeixen la vista sense concepte; la Junta, la taula.
function movsTable_(prof) {
  return prof && prof.isBoard ? 'moviments_banc' : 'moviments_banc_veins';
}

async function callSyncDriveEdge_(body) {
  const sb = getSupabase();
  const { data } = await sb.auth.getSession();
  const accessToken = data && data.session && data.session.access_token;
  if (!accessToken) throw new Error('Sessió caducada. Torna a iniciar sessió.');

  const res = await fetch(`${SUPABASE_URL}/functions/v1/sync-drive`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: SUPABASE_PUBLISHABLE_KEY,
      Authorization: `Bearer ${accessToken}`
    },
    body: JSON.stringify(body)
  });
  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload || !payload.ok) {
    throw new Error((payload && payload.error) || `Error en el servidor Drive/Gmail (${res.status})`);
  }
  return payload;
}

function getSupabase() {
  if (_sbClient) return _sbClient;
  if (!window.supabase || !window.supabase.createClient) {
    throw new Error('SUPABASE_SDK_NOT_LOADED');
  }
  _sbClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
  return _sbClient;
}

function genShortId(prefix) {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return prefix ? `${prefix}-${hex}` : hex;
}

function isBoardRole(rol) {
  const r = String(rol || '').trim().toLowerCase();
  return ['president', 'presidente', 'presidenta', 'secretari', 'secretario', 'secretaria', 'secretària'].includes(r);
}

async function getCurrentSessionProfile(forceRefresh = false) {
  if (!forceRefresh && _profileCache && (Date.now() - _profileCache.ts) < 30000) {
    return _profileCache.data;
  }
  if (!forceRefresh && _profilePromise) return _profilePromise;

  _profilePromise = (async () => {
    const sb = getSupabase();
    const { data: authData, error: authErr } = await sb.auth.getUser();
    if (authErr || !authData || !authData.user) throw new Error('SESSION_EXPIRED');
    const user = authData.user;
    const email = String(user.email || '').trim().toLowerCase();

    let owner = null;
    if (typeof sb.rpc === 'function') {
      const { data, error } = await sb.rpc('my_profile').single();
      if (error) throw new Error(error.message);
      owner = data;
    } else {
      const { data: owners, error } = await sb
        .from('propietaris')
        .select('pis,nom,cognoms,correu,emails,telefon,rol,idioma,actiu,auth_user_id,has_password')
        .eq('actiu', true);
      if (error) throw new Error(error.message);
      owner = (owners || []).find(o => o.auth_user_id === user.id)
        || (owners || []).find(o => Array.isArray(o.emails) && o.emails.some(e => String(e).trim().toLowerCase() === email));
    }

    if (!owner) throw new Error('OWNER_NOT_FOUND');

    if (!owner.auth_user_id) {
      const { error: linkErr } = await sb
        .from('propietaris')
        .update({ auth_user_id: user.id })
        .eq('pis', owner.pis);
      if (linkErr) console.warn('[AuthLink]', linkErr.message);
    }

    const prof = {
      user,
      email,
      pis: owner.pis,
      nom: owner.nom || '',
      cognoms: owner.cognoms || '',
      telefon: owner.telefon || '',
      rol: owner.rol || 'Veí',
      idioma: owner.idioma || 'ca',
      hasPassword: Boolean(owner.has_password),
      isBoard: isBoardRole(owner.rol)
    };
    _profileCache = { ts: Date.now(), data: prof };
    return prof;
  })();

  try {
    return await _profilePromise;
  } finally {
    _profilePromise = null;
  }
}

function computeQuartersStatus(monthsOrVals) {
  const maxQ = Math.floor((new Date()).getMonth() / 3);
  const quarters = [];
  let paidCount = 0;
  let unpaidToDate = 0;
  for (let q = 0; q < 4; q++) {
    const vals = [0, 1, 2].map(off => {
      const item = Array.isArray(monthsOrVals) ? monthsOrVals[q * 3 + off] : null;
      const raw = (item && typeof item === 'object') ? item.val : item;
      return String(raw !== undefined && raw !== null ? raw : '').trim();
    });
    const firstNonEmpty = vals.find(v => v !== '') || '';
    const paid = firstNonEmpty !== '';
    if (paid) paidCount++;
    else if (q <= maxQ) unpaidToDate++;
    quarters.push({ label: 'T' + (q + 1), paid, val: firstNonEmpty });
  }
  return { quarters, paidCount, unpaidToDate };
}

function openPrintableDocument_(title, htmlBody) {
  const win = window.open('', '_blank', 'width=850,height=950');
  if (!win) {
    if (typeof showToast === 'function') {
      showToast('Permet les finestres emergents per generar el PDF.', 'error');
    }
    return false;
  }
  const safeTitle = typeof escapeHtml === 'function' ? escapeHtml(title) : String(title || '');
  win.document.write(`<!DOCTYPE html>
<html lang="ca">
<head>
  <meta charset="utf-8">
  <title>${safeTitle}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #1f1f1f; max-width: 740px; margin: 40px auto; padding: 0 24px; line-height: 1.55; }
    h1 { font-size: 20px; margin: 16px 0 8px; color: #0b57d0; }
    h2 { font-size: 14px; color: #444746; margin: 0 0 4px; font-weight: 600; }
    h3 { font-size: 15px; margin: 20px 0 8px; border-bottom: 1px solid #e0e2e0; padding-bottom: 4px; }
    .meta { background: #f8fafd; border: 1px solid #e0e2e0; border-radius: 8px; padding: 12px 16px; margin: 14px 0; font-size: 14px; }
    .point { margin: 10px 0; padding-left: 12px; border-left: 3px solid #0b57d0; }
    .no-print { margin-bottom: 20px; padding: 10px 14px; background: #eef4ff; border-radius: 8px; display: flex; justify-content: space-between; align-items: center; }
    .btn { background: #0b57d0; color: #fff; border: none; padding: 8px 16px; border-radius: 999px; cursor: pointer; font-weight: 500; }
    @media print { .no-print { display: none; } body { margin: 16px auto; } }
  </style>
</head>
<body>
  <div class="no-print">
    <span><strong>Comunitat Saturno</strong> · Document llest per desar en PDF i pujar a Google Drive</span>
    <button class="btn" id="print-btn">Imprimir / Desar PDF</button>
  </div>
  ${htmlBody}
</body>
</html>`);
  win.document.close();
  const printBtn = win.document.getElementById('print-btn');
  if (printBtn) printBtn.addEventListener('click', () => win.print());
  return true;
}

function autoCategorizeMovement(concepto, importe) {
  const c = String(concepto || '').toUpperCase();
  if (c.includes('ENERGIA XXI') || c.includes('ENDESA')) return 'Subministraments · Llum';
  if (c.includes('SOREA') || c.includes('AIGÜES') || c.includes('AIGUES')) return 'Subministraments · Aigua';
  if (c.includes('VERONICA ANGEL') || c.includes('TRIA') || c.includes('NETEJA')) return 'Neteja';
  if (c.includes('CATALANA') || c.includes('SEGUR') || c.includes('ASSEGURAN')) return 'Assegurança';
  if (c.includes('COMISI') || c.includes('COMISSI') || c.includes('MANTENIM') || c.includes('CAIXA') || c.includes('SERVEIS BANC')) return 'Manteniment bancari';
  if (c.includes('DIPUTACI') || c.includes('TAXA') || c.includes('AJUNTAMENT') || c.includes('EMBARG')) return 'Taxes i Administració';
  if (c.includes('SERVILLAR') || c.includes('PINTURA') || c.includes('OBRA') || c.includes('REPAR')) return 'Reformes i Reparacions';
  if (importe > 0 && c.includes('DERRAMA')) return 'Derrama';
  if (importe > 0) return 'Quota / Ingrés';
  return 'Altres';
}

function parseEuropeanNumber(raw) {
  if (raw === null || raw === undefined) return 0;
  let s = String(raw).replace(/EUR/gi, '').replace(/"/g, '').replace(/\s+/g, '').trim();
  if (!s) return 0;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

async function sha256Hex(text) {
  const enc = new TextEncoder().encode(String(text));
  const buf = await crypto.subtle.digest('SHA-256', enc);
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function importBankMovements_(items) {
  const sb = getSupabase();
  const rowMap = new Map();
  for (const it of items) {
    const concepte = it.concepte;
    const dmy = String(it.data).match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    const dataIso = dmy ? `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}` : it.data;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dataIso)) continue;
    if (!concepte) continue;
    const imp = it.imp;
    const sal = it.sal;
    const idHash = await sha256Hex(`${dataIso}|${concepte}|${imp}|${sal}`);
    if (!rowMap.has(idHash)) {
      rowMap.set(idHash, {
        id_hash: idHash,
        data: dataIso,
        concepte,
        import: imp,
        saldo: sal,
        tipus: imp >= 0 ? 'Ingrés' : 'Despesa',
        categoria: autoCategorizeMovement(concepte, imp),
        estat_conciliacio: 'Pendent de revisar',
        referencia_pis_factura: ''
      });
    }
  }
  let rows = Array.from(rowMap.values());
  if (rows.length === 0) return { ok: true, inserted: 0, duplicates: 0 };
  // Evita duplicats entre formats (CSV antic / Excel): mateixa data, import i saldo = mateix moviment.
  const dates = rows.map(r => r.data).sort();
  const { data: existing, error: exErr } = await sb.from('moviments_banc').select('data,import,saldo').gte('data', dates[0]).lte('data', dates[dates.length - 1]);
  if (exErr) throw new Error(exErr.message);
  const seen = new Set((existing || []).map(e => `${e.data}|${Number(e.import)}|${Number(e.saldo)}`));
  const total = rows.length;
  rows = rows.filter(r => !seen.has(`${r.data}|${Number(r.import)}|${Number(r.saldo)}`));
  if (rows.length === 0) return { ok: true, inserted: 0, duplicates: total };
  const { data, error } = await sb.from('moviments_banc').upsert(rows, { onConflict: 'id_hash', ignoreDuplicates: true }).select('id_hash');
  if (error) throw new Error(error.message);
  const inserted = (data || []).length;
  const duplicates = Math.max(0, total - inserted);
  return { ok: true, inserted, duplicates };
}


function computeDerramaPaymentStatus(assignat, pagat, explicit) {
  if (explicit === 'Exempt') return 'Exempt';
  const a = Number(assignat) || 0;
  const p = Number(pagat) || 0;
  if (a <= 0) return 'Exempt';
  if (p >= a) return 'Pagat';
  if (p > 0) return 'Parcial';
  return 'Pendent';
}

function computeMeetingStats_(punts) {
  const approvedExec = (punts || []).filter(p => p.decisio === 'Aprovat' && p.requereixActuacio);
  const fets = approvedExec.filter(p => p.estatExecucio === 'Fet').length;
  const enCurs = approvedExec.filter(p => p.estatExecucio === 'En curs').length;
  const total = approvedExec.length;
  return {
    total,
    fets,
    enCurs,
    noFets: total - fets - enCurs,
    percentatge: total > 0 ? Math.round((fets / total) * 100) : 0
  };
}

function mapMeetingPoint_(p, docsList) {
  const ptDocs = docsList ? docsList.filter(d => d.tipus_entitat === 'Punt_Reunio' && d.id_entitat === p.id_punt) : [];
  return {
    idPunt: p.id_punt,
    idReunio: p.id_reunio,
    ordre: p.ordre,
    titol: p.titol,
    descripcio: p.descripcio,
    origenTemaId: p.origen_tema_id,
    decisio: p.decisio_junta,
    detallAcord: p.detall_acord,
    requereixActuacio: p.requereix_actuacio,
    estatExecucio: p.estat_execucio,
    motiuNoFet: p.motiu_no_fet || '',
    responsable: p.responsable,
    dataLimit: p.data_limit || '',
    dataCompliment: p.data_compliment || '',
    idActuacioObra: p.id_actuacio_obra,
    notesSeguiment: p.notes_seguiment,
    afegitEnReunio: Boolean(p.afegit_en_reunio),
    votsFavor: p.vots_favor,
    votsContra: p.vots_contra,
    abstencions: p.abstencions,
    votsDetall: (p.vots_detall && typeof p.vots_detall === 'object' && !Array.isArray(p.vots_detall)) ? p.vots_detall : {},
    docs: ptDocs.map(d => ({
      idRelacio: d.id_relacio,
      tipusEntitat: d.tipus_entitat,
      idEntitat: d.id_entitat,
      tipusDoc: d.tipus_doc,
      nomDoc: d.nom_doc,
      url: d.url
    }))
  };
}

function normalizeBooleanActiu_(val) {
  if (typeof val === 'boolean') return val;
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'no' || s === 'false' || s === '0') return false;
  return true;
}

// Les funcions fl_* llancen codis com MEETING_NOT_EDITABLE; es passen tal qual al text d'error.
function rpcErrCode_(err) {
  const m = String((err && err.message) || '').match(/[A-Z][A-Z_]{3,}/);
  return m ? m[0] : (err && err.message) || 'ERROR';
}

const SUPABASE_ACTIONS = {
  async requestPinCode(email) {
    const sb = getSupabase();
    const clean = String(email || '').trim().toLowerCase();
    if (!clean) throw new Error('EMAIL_REQUIRED');
    const { error } = await sb.auth.signInWithOtp({
      email: clean,
      options: { shouldCreateUser: false }
    });
    if (error) {
      const msg = String(error.message || '').toLowerCase();
      // No revelar si el correu existeix o no a Auth (anti-enumeració S5)
      if (msg.includes('signups not allowed') || msg.includes('user not found') || error.status === 422) {
        return { ok: true };
      }
      throw new Error(error.message);
    }
    return { ok: true };
  },

  async loginWithPin(email, pin, viaOtp) {
    clearProfileCache_();
    const sb = getSupabase();
    const clean = String(email || '').trim().toLowerCase();
    const code = String(pin || '').trim();
    let data = null;
    let usedOtp = Boolean(viaOtp);

    if (usedOtp) {
      const res = await sb.auth.verifyOtp({ email: clean, token: code, type: 'email' });
      if (res.error) throw new Error(res.error.message);
      data = res.data;
    } else {
      const pwRes = await sb.auth.signInWithPassword({ email: clean, password: code });
      if (pwRes.error) {
        if (/^\d{6}$/.test(code)) {
          const otpRes = await sb.auth.verifyOtp({ email: clean, token: code, type: 'email' });
          if (otpRes.error) throw new Error(otpRes.error.message);
          data = otpRes.data;
          usedOtp = true;
        } else {
          throw new Error(pwRes.error.message);
        }
      } else {
        data = pwRes.data;
      }
    }

    const prof = await getCurrentSessionProfile(true);
    return { ok: true, token: data.session.access_token, session: prof, loggedInViaOtp: usedOtp };
  },

  async setMyPassword(_token, newPassword) {
    const pw = String(newPassword || '');
    if (pw.length < 10) throw new Error('PASSWORD_TOO_SHORT');
    const sb = getSupabase();
    const prof = await getCurrentSessionProfile();
    const { error: authErr } = await sb.auth.updateUser({ password: pw });
    if (authErr) throw new Error(authErr.message);
    const { error: dbErr } = await sb.from('propietaris').update({ has_password: true }).eq('pis', prof.pis);
    if (dbErr) throw new Error(dbErr.message);
    clearProfileCache_();
    return { ok: true };
  },

  async logoutSession() {
    clearProfileCache_();
    _driveDocsCache = null;
    await getSupabase().auth.signOut();
    return { ok: true };
  },

  async setUserLanguage(_token, lang) {
    const prof = await getCurrentSessionProfile();
    const clean = lang === 'es' ? 'es' : 'ca';
    const { error } = await getSupabase().from('propietaris').update({ idioma: clean }).eq('pis', prof.pis);
    if (error) throw new Error(error.message);
    clearProfileCache_();
    return { ok: true };
  },

  async bootstrapAll(token) {
    const prof = await getCurrentSessionProfile(true);
    const [dashboard, myflat, treasury, meetings, works, services, admin] = await Promise.all([
      SUPABASE_ACTIONS.getDashboardData(token),
      SUPABASE_ACTIONS.getMyProfile(token),
      SUPABASE_ACTIONS.getTreasuryData(token),
      SUPABASE_ACTIONS.getMeetingsData(token),
      SUPABASE_ACTIONS.getWorksData(token),
      SUPABASE_ACTIONS.getServicesData(token),
      prof.isBoard ? SUPABASE_ACTIONS.getAdminData(token).catch(() => null) : Promise.resolve(null)
    ]);
    return { ok: true, dashboard, myflat, treasury, meetings, works, services, admin };
  },

  async getDashboardData() {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const [cfgRows, movs, temas, reuns, servs, quotes, derPags, driveDocs] = await Promise.all([
      sb.from('comunitat_config').select('*').then(r => must(r, 'comunitat_config')),
      sb.from(movsTable_(prof)).select('*').order('data', { ascending: false }).then(r => must(r, 'moviments_banc')),
      sb.from('temes_pendents').select('*').order('data_alta', { ascending: false }).then(r => must(r, 'temes_pendents')),
      sb.from('reunions').select('*').order('data', { ascending: false }).then(r => must(r, 'reunions')),
      sb.from('serveis_config').select('*').then(r => must(r, 'serveis_config')),
      sb.from('quotes_anuals').select('*').eq('any_suffix', String(new Date().getFullYear()).slice(-2)).eq('pis', prof.pis).then(r => must(r, 'quotes_anuals')),
      sb.from('derrames_pagaments').select('*').eq('pis', prof.pis).then(r => must(r, 'derrames_pagaments')),
      fetchDriveDocs()
    ]);

    const cfg = {};
    (cfgRows || []).forEach(r => { cfg[r.key] = r.value; });
    const latestSaldo = (movs && movs[0]) ? Number(movs[0].saldo) : (cfg.saldo_inicial ? Number(cfg.saldo_inicial.amount) : 0);
    let latestYear = '';
    (movs || []).forEach(m => {
      const y = String(m.data || '').slice(0, 4);
      if (y && (!latestYear || y > latestYear)) latestYear = y;
    });
    let yIn = 0; let yOut = 0;
    (movs || []).forEach(m => {
      if (!latestYear || String(m.data || '').startsWith(latestYear)) {
        const v = Number(m.import) || 0;
        if (v >= 0) yIn += v; else yOut += Math.abs(v);
      }
    });

    const months = Array(12).fill(null);
    (quotes || []).forEach(q => { months[q.mes - 1] = { val: q.valor_text || (q.import_eur != null ? String(q.import_eur) : '') }; });
    const qStatus = computeQuartersStatus(months);

    const folders = cfg.drive_folders || {};
    const folderUrl = id => id ? `https://drive.google.com/drive/folders/${id}` : '#';
    const openTopics = (temas || []).filter(t => t.estat === 'Obert');
    const latestReu = (reuns || [])[0] || null;
    const latestActaRow = (reuns || []).find(r => r.estat === 'Acta_Aprovada' || r.estat === 'Tancada') || latestReu;

    let latestActa = null;
    if (latestActaRow) {
      const { data: actaPunts } = await sb
        .from('punts_reunio')
        .select('*')
        .eq('id_reunio', latestActaRow.id_reunio)
        .order('ordre', { ascending: true });
      const mappedPunts = (actaPunts || []).map(p => mapMeetingPoint_(p));
      const approvedExec = mappedPunts.filter(p => p.decisio === 'Aprovat' && p.requereixActuacio);
      const pendingItems = approvedExec.filter(p => p.estatExecucio !== 'Fet');
      const doneItems = approvedExec.filter(p => p.estatExecucio === 'Fet');
      latestActa = {
        ...latestActaRow,
        stats: computeMeetingStats_(mappedPunts),
        pendingItems,
        doneItems
      };
    }

    const pendingReview = (movs || []).filter(m => String(m.estat_conciliacio || '').toLowerCase().includes('pendent')).length;

    _communityInfoCache = resolveCommunityInfo_(cfg.community_info);

    return {
      ok: true,
      community: _communityInfoCache,
      bank: {
        saldo: latestSaldo,
        lastDate: (movs && movs[0]) ? movs[0].data : '',
        pendingReview,
        balance: latestSaldo,
        lastUpdate: (movs && movs[0]) ? movs[0].data : '',
        latestMovements: (movs || []).slice(0, 5).map(m => ({ idHash: m.id_hash, data: m.data, concepte: m.concepte, import: Number(m.import), saldo: Number(m.saldo), categoria: m.categoria }))
      },
      yearSummary: { year: latestYear, incomes: yIn, expenses: yOut, surplus: yIn - yOut },
      saldo: latestSaldo,
      latestMovements: (movs || []).slice(0, 5).map(m => ({ idHash: m.id_hash, data: m.data, concepte: m.concepte, import: Number(m.import), saldo: Number(m.saldo), categoria: m.categoria })),
      openTopicsCount: openTopics.length,
      pendingTopicsCount: openTopics.length,
      topics: (temas || []).map(t => ({ id: t.id, dataAlta: t.data_alta, titol: t.titol, detall: t.detall, proposatPer: t.proposat_per, estat: t.estat, motiuDescart: t.motiu_descart || '', prioritat: t.prioritat })),
      nextMeeting: latestReu,
      latestActa,
      latestActaDoc: latestActaRow && latestActaRow.doc_acta_url ? { name: `${latestActaRow.data}-Acta`, url: latestActaRow.doc_acta_url } : null,
      latestConvDoc: latestReu && latestReu.doc_convocatoria_url ? { name: `${latestReu.data}-Convocatòria`, url: latestReu.doc_convocatoria_url } : null,
      comunicats: (driveDocs.comunicats || []).slice(0, 5),
      reglament: (driveDocs.reglamentFiles || [])[0] || null,
      myQuarters: qStatus,
      myPendingDerrames: (derPags || []).filter(d => d.estat !== 'Pagat' && d.estat !== 'Exempt').length,
      servicesSummary: servs || [],
      driveFolders: {
        root: folderUrl(folders.ROOT),
        banco: folderUrl(folders.BANCO),
        actes: folderUrl(folders.CONVOCATORIES_ACTES),
        certificats: folderUrl(folders.CERTIFICATS),
        comunicats: folderUrl(folders.COMUNICATS),
        reglament: folderUrl(folders.REGLAMENT),
        reformes: folderUrl(folders.REFORMES),
        asseguranca: folderUrl(folders.ASSEGURANCA),
        neteja: folderUrl(folders.NETEJA),
        taxes: folderUrl(folders.TAXES)
      }
    };
  },

  async getMyProfile() {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const [owner, resList, quotes, derPags, derrames] = await Promise.all([
      sb.from('propietaris').select('*').eq('pis', prof.pis).single().then(r => must(r, 'propietaris')),
      sb.from('residents').select('*').eq('pis', prof.pis).order('id').then(r => must(r, 'residents')),
      sb.from('quotes_anuals').select('*').eq('pis', prof.pis).eq('any_suffix', String(new Date().getFullYear()).slice(-2)).then(r => must(r, 'quotes_anuals')),
      sb.from('derrames_pagaments').select('*').eq('pis', prof.pis).then(r => must(r, 'derrames_pagaments')),
      sb.from('derrames').select('*').then(r => must(r, 'derrames'))
    ]);

    const months = Array(12).fill('');
    (quotes || []).forEach(q => { months[q.mes - 1] = q.valor_text || (q.import_eur != null ? String(q.import_eur) : ''); });
    const dMap = {};
    (derrames || []).forEach(d => { dMap[d.id_derrama] = d; });

    const mappedRes = (resList || []).map(r => ({ id: r.id, rowNumber: r.id, pis: r.pis, nom: r.nom, cognoms: r.cognoms, correu: r.correu, telefon: r.telefon }));
    return {
      ok: true,
      owner: { pis: owner.pis, nom: owner.nom, cognoms: owner.cognoms, correu: owner.correu, telefon: owner.telefon, rol: owner.rol, idioma: owner.idioma },
      resident: mappedRes[0] || null,
      residents: mappedRes,
      quarters: computeQuartersStatus(months),
      derrames: (derPags || []).map(p => ({ ...p, titol: dMap[p.id_derrama]?.titol || p.id_derrama, dataLimit: dMap[p.id_derrama]?.data_limit || '' }))
    };
  },

  async updateMyProfile(_token, payload) {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const updateData = {
      nom: payload.nom !== undefined ? String(payload.nom).trim() : prof.nom,
      cognoms: payload.cognoms !== undefined ? String(payload.cognoms).trim() : prof.cognoms,
      telefon: payload.telefon !== undefined ? String(payload.telefon).trim() : prof.telefon
    };
    if (payload.correu !== undefined) {
      const cleanEmail = String(payload.correu || '').trim().toLowerCase();
      updateData.correu = cleanEmail;
      updateData.emails = cleanEmail ? cleanEmail.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean) : [];
    }
    const { error } = await sb.from('propietaris').update(updateData).eq('pis', prof.pis);
    if (error) throw new Error(error.message);
    clearProfileCache_();
    return { ok: true };
  },

  async saveMyResident(_token, payload) {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const nom = String(payload.nom || '').trim();
    const cognoms = String(payload.cognoms || '').trim();
    const correu = String(payload.correu || '').trim().toLowerCase();
    const telefon = String(payload.telefon || '').trim();
    const isEmpty = !nom && !cognoms && !correu && !telefon;

    let id = payload.id || payload.rowNumber;
    if (!id) {
      const { data: existing } = await sb
        .from('residents')
        .select('id')
        .eq('pis', prof.pis)
        .order('id')
        .limit(1)
        .maybeSingle();
      if (existing) id = existing.id;
    }

    if ((payload.delete || isEmpty) && id) {
      const { error } = await sb.from('residents').delete().eq('id', id).eq('pis', prof.pis);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    if (isEmpty) return { ok: true };

    if (id) {
      const { error } = await sb.from('residents').update({ nom, cognoms, correu, telefon }).eq('id', id).eq('pis', prof.pis);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from('residents').insert({ pis: prof.pis, nom, cognoms, correu, telefon });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  },

  async createCorrentPagamentCertificat() {
    const [data, community] = await Promise.all([
      SUPABASE_ACTIONS.getMyProfile(),
      getCommunityInfo_()
    ]);
    const today = new Date().toLocaleDateString('ca-ES');
    const fullName = `${data.owner.nom} ${data.owner.cognoms}`.trim();
    const alCorrent = data.quarters.unpaidToDate === 0 && data.derrames.every(d => d.estat === 'Pagat' || d.estat === 'Exempt');
    openPrintableDocument_(`Certificat_${data.owner.pis}`, `
      <h2>${escapeHtml(formatCommunityHeaderLine_(community))}</h2>
      <h1>CERTIFICAT D'ESTAT DE PAGAMENTS</h1>
      <div class="meta">
        <strong>Propietari/ària:</strong> ${escapeHtml(fullName)}<br>
        <strong>Habitatge / Pis:</strong> ${escapeHtml(data.owner.pis)}<br>
        <strong>Data d'emissió:</strong> ${escapeHtml(today)}
      </div>
      <p>La Junta de Propietaris de la Comunitat Saturno certifica que, segons les dades registrades al portal comunitari a data ${escapeHtml(today)}, el pis <strong>${escapeHtml(data.owner.pis)}</strong> es troba <strong>${alCorrent ? 'AL CORRENT DE PAGAMENT' : 'AMB QUOTES O DERRAMES PENDENTS'}</strong>.</p>
      <p>Quotes pagades aquest any: ${data.quarters.paidCount} / 4 trimestres.</p>
      <p style="margin-top:40px;">Signat: Presidència / Secretaria de la Comunitat Saturno</p>
    `);
    return { ok: true, printable: true };
  },
  // La resta d'accions s'afegeixen des de docs/api/*.js (treasury, meetings, works, admin).
};

const ACTION_DRIVE_SCOPES = {
  setUserLanguage: ['propietaris'],
  updateMyProfile: ['propietaris'],
  saveMyResident: ['propietaris'],
  saveAdminOwner: ['propietaris'],
  updateQuotaCell: ['tresoreria'],
  updateQuotaColumnBatch: ['tresoreria'],
  importCaixaBankCsvText: ['tresoreria'],
  importCaixaBankExcelRows: ['tresoreria'],
  updateBankMovement: ['tresoreria'],
  saveDerrama: ['tresoreria'],
  deleteDerrama: ['tresoreria'],
  updateDerramaPayment: ['tresoreria'],
  updateDerramaPaymentsBatch: ['tresoreria'],
  saveMeeting: ['reunions'],
  saveMeetingPoint: ['reunions'],
  deleteMeetingPoint: ['reunions'],
  reorderMeetingPoints: ['reunions'],
  updatePointDecisionsBatch: ['reunions'],
  sendConvocatoria: ['reunions'],
  validateConvocatoria: ['reunions'],
  reopenConvocatoriaForEdit: ['reunions'],
  finalizeMeetingAndGenerateActa: ['reunions'],
  generateConvocatoriaFromMeeting: ['reunions'],
  transferConvocatoriaToActa: ['reunions'],
  approveActa: ['reunions'],
  updatePointExecution: ['reunions'],
  activateMeeting: ['reunions'],
  closeMeeting: ['reunions'],
  discardTopic: ['obres'],
  deleteMeeting: ['reunions'],
  saveMeetingsOrder: ['reunions'],
  savePendingTopic: ['obres'],
  deletePendingTopic: ['obres'],
  saveWorkItem: ['obres'],
  deleteWorkItem: ['obres'],
  createWorkFromPoint: ['obres'],
  updateServiceConfigRow: ['serveis'],
  saveProviderRow: ['serveis'],
  saveServicesOrder: ['serveis'],
  saveServicesDashboard: ['serveis']
};

async function triggerDriveSync(scopes, opts = {}) {
  const isBackground = opts.background !== false;
  const run = async () => {
    const sb = getSupabase();
    const { data } = await sb.auth.getSession();
    const accessToken = data && data.session && data.session.access_token;
    if (!accessToken) return { ok: false, skipped: true };

    const res = await fetch(`${SUPABASE_URL}/functions/v1/sync-drive`, {
      method: 'POST',
      keepalive: true,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${accessToken}`
      },
      body: JSON.stringify({ scopes })
    });
    const payload = await res.json().catch(() => ({ ok: false }));
    if (!res.ok || !payload.ok) {
      throw new Error(payload.error || `DRIVE_SYNC_${res.status}`);
    }
    return payload;
  };

  if (isBackground) {
    run().catch(err => console.warn('[DriveSync]', err));
    return { ok: true, queued: true };
  }
  return await run();
}

window.callSupabaseApi = async function (action, ...args) {
  const fn = SUPABASE_ACTIONS[action];
  if (!fn) throw new Error(`UNKNOWN_ACTION: ${action}`);
  const result = await fn(...args);
  const scopes = ACTION_DRIVE_SCOPES[action];
  if (scopes && result && result.ok !== false) {
    triggerDriveSync(scopes);
  }
  return result;
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    computeQuartersStatus,
    autoCategorizeMovement,
    parseEuropeanNumber,
    computeDerramaPaymentStatus,
    computeMeetingStats_,
    normalizeBooleanActiu_,
    SUPABASE_ACTIONS
  };
}
