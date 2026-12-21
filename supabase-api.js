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

  async getTreasuryData(_token, yearSuffix) {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const curYr = String(new Date().getFullYear()).slice(-2);
    // Decisió de Dani (2026-12-20): Tresoreria només mostra des d'aquest any. Les dades no s'esborren;
    // per recuperar anys anteriors n'hi ha prou amb abaixar aquest valor.
    const FIRST_TREASURY_YEAR = '26';
    const reqYr = String(yearSuffix || curYr).trim();
    const yr = reqYr < FIRST_TREASURY_YEAR ? curYr : reqYr;

    const [movs, owners, quotes, ders, derPags, allYears, anonSummary] = await Promise.all([
      sb.from(movsTable_(prof)).select('*').order('data', { ascending: false }).then(r => must(r, 'moviments_banc')),
      sb.from('propietaris').select('pis,nom,cognoms').order('id').then(r => must(r, 'propietaris')),
      sb.from('quotes_anuals').select('*').eq('any_suffix', yr).then(r => must(r, 'quotes_anuals')),
      sb.from('derrames').select('*').order('data_creacio', { ascending: false }).then(r => must(r, 'derrames')),
      sb.from('derrames_pagaments').select('*').then(r => must(r, 'derrames_pagaments')),
      sb.from('quotes_anuals').select('any_suffix').then(r => must(r, 'quotes_anuals_years')),
      prof.isBoard
        ? Promise.resolve(null)
        : sb.rpc('get_treasury_quotas_summary', { p_year_suffix: yr }).single().then(r => must(r, 'quotas_summary'))
    ]);

    const availableYears = Array.from(new Set([curYr, ...(allYears || []).map(x => x.any_suffix)])).filter(y => y >= FIRST_TREASURY_YEAR).sort((a, b) => b.localeCompare(a));
    const qByPis = {};
    (quotes || []).forEach(q => {
      if (!qByPis[q.pis]) qByPis[q.pis] = {};
      qByPis[q.pis][q.mes] = q;
    });

    const quotas = (owners || []).map((o, idx) => {
      const mMap = qByPis[o.pis] || {};
      const months = [];
      let total = 0;
      for (let m = 1; m <= 12; m++) {
        const cell = mMap[m];
        const val = cell ? (cell.valor_text || (cell.import_eur != null ? String(cell.import_eur) : '')) : '';
        if (cell && cell.import_eur != null) total += Number(cell.import_eur);
        months.push({ colIndex: m + 3, val });
      }
      const qStats = computeQuartersStatus(months);
      return {
        rowNumber: idx + 1,
        pis: o.pis,
        nom: `${o.nom} ${o.cognoms}`.trim(),
        months,
        total: Math.round(total * 100) / 100,
        quarters: qStats.quarters,
        paidCount: qStats.paidCount,
        unpaidToDate: qStats.unpaidToDate
      };
    });

    let totalCollected = 0; let paidFlats = 0; let pendingQuotas = 0;
    quotas.forEach(q => {
      totalCollected += Number(q.total) || 0;
      if (q.paidCount === 4) paidFlats++;
      pendingQuotas += (4 - q.paidCount);
    });
    const quotasSummary = anonSummary
      ? {
          totalCollected: Number(anonSummary.total_collected) || 0,
          paidFlats: Number(anonSummary.paid_flats) || 0,
          totalFlats: Number(anonSummary.total_flats) || 0,
          pendingQuotas: Number(anonSummary.pending_quotas) || 0
        }
      : {
          totalCollected: Math.round(totalCollected * 100) / 100,
          paidFlats,
          totalFlats: quotas.length,
          pendingQuotas
        };

    const pagByDer = {};
    (derPags || []).forEach(p => {
      if (!pagByDer[p.id_derrama]) pagByDer[p.id_derrama] = [];
      const assignat = Number(p.import_assignat) || 0;
      const pagat = Number(p.import_pagat) || 0;
      pagByDer[p.id_derrama].push({
        idDerrama: p.id_derrama,
        pis: p.pis,
        nom: p.nom,
        importAssignat: assignat,
        importPagat: pagat,
        importPendent: Math.max(0, Math.round((assignat - pagat) * 100) / 100),
        dataPagament: p.data_pagament || '',
        estat: computeDerramaPaymentStatus(assignat, pagat, p.estat),
        idMovimentBanc: p.id_moviment_banc || '',
        notes: p.notes || ''
      });
    });

    const derramesList = (ders || []).map(d => {
      const pagaments = pagByDer[d.id_derrama] || [];
      let totalAssignat = 0;
      let totalPagat = 0;
      let pisosPagats = 0;
      let pisosPendents = 0;
      let pisosExempts = 0;
      pagaments.forEach(p => {
        if (p.estat === 'Exempt') {
          pisosExempts++;
          return;
        }
        totalAssignat += p.importAssignat;
        totalPagat += p.importPagat;
        if (p.estat === 'Pagat') pisosPagats++;
        else pisosPendents++;
      });
      return {
        idDerrama: d.id_derrama,
        titol: d.titol,
        descripcio: d.descripcio,
        any: d.any_num,
        importTotal: Number(d.import_total) || Math.round(totalAssignat * 100) / 100,
        importPerPis: Number(d.import_per_pis) || 0,
        dataLimit: d.data_limit || '',
        estat: d.estat,
        idObra: d.id_obra || '',
        idPuntActa: d.id_punt_acta || '',
        dataCreacio: d.data_creacio || '',
        stats: {
          totalAssignat: Math.round(totalAssignat * 100) / 100,
          totalPagat: Math.round(totalPagat * 100) / 100,
          totalPendent: Math.max(0, Math.round((totalAssignat - totalPagat) * 100) / 100),
          pisosTotal: pagaments.length - pisosExempts,
          pisosPagats,
          pisosPendents
        },
        pagaments
      };
    });

    const orderRank = { Activa: 0, Planificada: 1, Tancada: 2 };
    derramesList.sort((a, b) => {
      const ra = orderRank[a.estat] !== undefined ? orderRank[a.estat] : 9;
      const rb = orderRank[b.estat] !== undefined ? orderRank[b.estat] : 9;
      if (ra !== rb) return ra - rb;
      return String(b.dataLimit || b.dataCreacio || '').localeCompare(String(a.dataLimit || a.dataCreacio || ''));
    });

    const pendingReview = (movs || []).filter(m => String(m.estat_conciliacio || '').toLowerCase().includes('pendent')).length;
    const latestMov = (movs && movs[0]) ? movs[0] : null;

    return {
      ok: true,
      isBoard: prof.isBoard,
      bank: {
        saldo: latestMov ? Number(latestMov.saldo) || 0 : 0,
        lastDate: latestMov ? latestMov.data : '',
        pendingReview
      },
      quotaYear: yr,
      yearSuffix: yr,
      availableQuotaYears: availableYears,
      availableYears,
      movements: (movs || []).map(m => ({
        idHash: m.id_hash,
        data: m.data,
        concepte: m.concepte,
        import: Number(m.import),
        saldo: Number(m.saldo),
        tipus: m.tipus,
        categoria: m.categoria,
        estat: m.estat_conciliacio,
        referencia: m.referencia_pis_factura || ''
      })),
      quotas,
      quotasSummary,
      bancoFiles: [],
      taxesFiles: [],
      derrames: derramesList
    };
  },

  async updateQuotaCell(_token, yr, _rowNumber, colIndex, val, pis) {
    const sb = getSupabase();
    const mes = Number(colIndex) - 3;
    if (mes < 1 || mes > 12) throw new Error('INVALID_MONTH');
    const raw = String(val ?? '').trim();
    if (!raw) {
      const { error } = await sb.from('quotes_anuals').delete().eq('any_suffix', String(yr)).eq('pis', pis).eq('mes', mes);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const num = parseFloat(raw.replace(',', '.'));
    const { error } = await sb.from('quotes_anuals').upsert({
      any_suffix: String(yr),
      pis,
      mes,
      import_eur: isNaN(num) ? null : num,
      valor_text: raw
    }, { onConflict: 'any_suffix,pis,mes' });
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async updateQuotaColumnBatch(_token, yr, colIndex, entries) {
    const sb = getSupabase();
    const mes = Number(colIndex) - 3;
    if (mes < 1 || mes > 12) throw new Error('INVALID_MONTH');
    const yearStr = String(yr);
    const toUpsert = [];
    const toDeletePis = [];

    for (const e of (entries || [])) {
      const valSource = e.value !== undefined ? e.value : e.val;
      const raw = String(valSource ?? '').trim();
      if (!e.pis) continue;
      if (!raw) {
        toDeletePis.push(e.pis);
      } else {
        const num = parseFloat(raw.replace(',', '.'));
        toUpsert.push({
          any_suffix: yearStr,
          pis: e.pis,
          mes,
          import_eur: isNaN(num) ? null : num,
          valor_text: raw
        });
      }
    }

    if (toDeletePis.length > 0) {
      const { error } = await sb
        .from('quotes_anuals')
        .delete()
        .eq('any_suffix', yearStr)
        .eq('mes', mes)
        .in('pis', toDeletePis);
      if (error) throw new Error(error.message);
    }
    if (toUpsert.length > 0) {
      const { error } = await sb
        .from('quotes_anuals')
        .upsert(toUpsert, { onConflict: 'any_suffix,pis,mes' });
      if (error) throw new Error(error.message);
    }
    return { ok: true, updated: toUpsert.length + toDeletePis.length };
  },

  async createQuotaYearSheet() {
    return { ok: true };
  },

  async importCaixaBankCsvText(_token, csvText) {
    const clean = String(csvText || '').replace(/^\uFEFF/, '');
    const lines = clean.split(/\r?\n/).filter(l => l.trim().length > 0);
    if (lines.length < 4) throw new Error('El fitxer CSV no té prou files o no té el format de CaixaBankNow.');
    let startIdx = 2;
    for (let i = 0; i < Math.min(lines.length, 6); i++) {
      const low = lines[i].toLowerCase();
      if (low.includes('concepto') && low.includes('fecha') && low.includes('importe')) {
        startIdx = i + 1;
        break;
      }
    }
    const stripQuotes = (s) => String(s || '').trim().replace(/^"(.*)"$/, '$1').replace(/""/g, '"').trim();
    const items = [];
    for (let i = startIdx; i < lines.length; i++) {
      const cols = lines[i].split(';');
      if (cols.length < 4) continue;
      items.push({
        concepte: stripQuotes(cols[0]),
        data: stripQuotes(cols[1]),
        imp: parseEuropeanNumber(cols[2]),
        sal: parseEuropeanNumber(cols[3])
      });
    }
    return importBankMovements_(items);
  },

  // Extracto en Excel (.xls/.xlsx) de CaixaBank: la pantalla lo lee con SheetJS
  // y envía las filas tal cual (array de arrays). Columnas: Fecha, Fecha valor,
  // Movimiento, Más datos, Importe, Saldo.
  async importCaixaBankExcelRows(_token, rows) {
    if (!Array.isArray(rows)) throw new Error('El fitxer Excel no té el format de CaixaBank.');
    const norm = (v) => String(v == null ? '' : v).trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    let hdr = -1;
    for (let i = 0; i < Math.min(rows.length, 15); i++) {
      const r = (rows[i] || []).map(norm);
      if (r.includes('fecha') && r.includes('importe') && r.includes('saldo')) { hdr = i; break; }
    }
    if (hdr < 0) throw new Error('El fitxer Excel no té el format de CaixaBank (falten les columnes Fecha, Importe i Saldo).');
    const head = rows[hdr].map(norm);
    const iFecha = head.indexOf('fecha');
    const iMov = head.indexOf('movimiento');
    const iImp = head.indexOf('importe');
    const iSal = head.indexOf('saldo');
    const toNum = (v) => typeof v === 'number' ? v : parseEuropeanNumber(v);
    const items = [];
    for (let i = hdr + 1; i < rows.length; i++) {
      const r = rows[i] || [];
      const f = r[iFecha];
      let data = '';
      if (typeof f === 'number' && isFinite(f)) {
        // Número de serie de Excel (días desde 1899-12-30)
        data = new Date(Math.round((f - 25569) * 86400000)).toISOString().slice(0, 10);
      } else {
        data = String(f == null ? '' : f).trim();
      }
      const mov = String(r[iMov] == null ? '' : r[iMov]).trim();
      items.push({
        concepte: mov,
        data,
        imp: toNum(r[iImp]),
        sal: toNum(r[iSal])
      });
    }
    return importBankMovements_(items);
  },

  async processPendingBankFolder() {
    throw new Error('En la versió Supabase, puja el fitxer CSV directament amb el botó "Importar CSV".');
  },

  async updateBankMovement(_token, idHash, categoria, estat, referencia, linkDerrama) {
    const sb = getSupabase();
    const { error } = await sb.from('moviments_banc').update({
      categoria,
      estat_conciliacio: estat,
      referencia_pis_factura: referencia || ''
    }).eq('id_hash', idHash);
    if (error) throw new Error(error.message);

    if (linkDerrama && linkDerrama.idDerrama && linkDerrama.pis) {
      const [mov, cur] = await Promise.all([
        sb.from('moviments_banc').select('import,data').eq('id_hash', idHash).maybeSingle().then(r => must(r, 'moviments_banc')),
        sb.from('derrames_pagaments').select('import_assignat,import_pagat,id_moviment_banc').eq('id_derrama', linkDerrama.idDerrama).eq('pis', linkDerrama.pis).maybeSingle().then(r => must(r, 'derrames_pagaments'))
      ]);
      if (mov && cur && cur.id_moviment_banc !== idHash) {
        const assignat = Number(cur.import_assignat) || 0;
        const prevPagat = Number(cur.import_pagat) || 0;
        const addAmt = Math.max(0, Number(mov.import) || 0);
        const newPagat = Math.round((prevPagat + addAmt) * 100) / 100;
        const newEstat = computeDerramaPaymentStatus(assignat, newPagat, '');
        const { error: dErr } = await sb.from('derrames_pagaments').update({
          import_pagat: newPagat,
          data_pagament: mov.data || new Date().toISOString().slice(0, 10),
          estat: newEstat,
          id_moviment_banc: idHash
        }).eq('id_derrama', linkDerrama.idDerrama).eq('pis', linkDerrama.pis);
        if (dErr) throw new Error(dErr.message);
      }
    }
    return { ok: true };
  },

  async saveDerrama(_token, payload) {
    const sb = getSupabase();
    const id = payload.idDerrama || genShortId('DER');
    const isNew = !payload.idDerrama;
    const perPis = Number(payload.importPerPis) || 0;
    const { error } = await sb.from('derrames').upsert({
      id_derrama: id,
      titol: payload.titol,
      descripcio: payload.descripcio || '',
      any_num: Number(payload.any) || new Date().getFullYear(),
      import_total: Number(payload.importTotal) || 0,
      import_per_pis: perPis,
      data_limit: payload.dataLimit || null,
      estat: payload.estat || 'Planificada',
      id_obra: payload.idObra || '',
      id_punt_acta: payload.idPuntActa || ''
    }, { onConflict: 'id_derrama' });
    if (error) throw new Error(error.message);

    if (isNew) {
      const { data: owners, error: oErr } = await sb.from('propietaris').select('pis,nom,cognoms').eq('actiu', true).order('id');
      if (oErr) throw new Error(oErr.message);
      const pags = (owners || []).map(o => ({
        id_derrama: id,
        pis: o.pis,
        nom: `${o.nom} ${o.cognoms}`.trim(),
        import_assignat: perPis,
        import_pagat: 0,
        estat: perPis <= 0 ? 'Exempt' : 'Pendent'
      }));
      if (pags.length > 0) {
        const { error: pErr } = await sb.from('derrames_pagaments').insert(pags);
        if (pErr) throw new Error(pErr.message);
      }
    } else if (payload.updatePendingAmounts && perPis >= 0) {
      const { error: uErr } = await sb.from('derrames_pagaments')
        .update({ import_assignat: perPis })
        .eq('id_derrama', id)
        .eq('estat', 'Pendent');
      if (uErr) throw new Error(uErr.message);
    }
    return { ok: true, idDerrama: id };
  },

  async deleteDerrama(_token, idDerrama) {
    const { error } = await getSupabase().from('derrames').delete().eq('id_derrama', idDerrama);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async updateDerramaPayment(_token, payload) {
    const sb = getSupabase();
    const { data: cur, error: fetchErr } = await sb.from('derrames_pagaments')
      .select('import_assignat,import_pagat,data_pagament,id_moviment_banc,notes')
      .eq('id_derrama', payload.idDerrama)
      .eq('pis', payload.pis)
      .maybeSingle();
    if (fetchErr) throw new Error(fetchErr.message);

    const assignat = payload.importAssignat !== undefined ? (Number(payload.importAssignat) || 0) : (Number(cur?.import_assignat) || 0);
    const pagat = payload.importPagat !== undefined ? (Number(payload.importPagat) || 0) : (Number(cur?.import_pagat) || 0);
    const estat = computeDerramaPaymentStatus(assignat, pagat, payload.estat === 'Exempt' ? 'Exempt' : '');
    const dataPag = payload.dataPagament !== undefined
      ? (payload.dataPagament || null)
      : (pagat > 0 ? (cur?.data_pagament || new Date().toISOString().slice(0, 10)) : null);
    const idMov = payload.idMovimentBanc !== undefined ? (payload.idMovimentBanc || null) : (cur?.id_moviment_banc || null);
    const notes = payload.notes !== undefined ? (payload.notes || '') : (cur?.notes || '');

    const { error } = await sb.from('derrames_pagaments').update({
      import_assignat: assignat,
      import_pagat: pagat,
      data_pagament: dataPag,
      estat,
      id_moviment_banc: idMov,
      notes
    }).eq('id_derrama', payload.idDerrama).eq('pis', payload.pis);
    if (error) throw new Error(error.message);
    return { ok: true, estat };
  },

  async updateDerramaPaymentsBatch(_token, idDerrama, entries) {
    const sb = getSupabase();
    const { data: existing, error: fetchErr } = await sb
      .from('derrames_pagaments')
      .select('*')
      .eq('id_derrama', idDerrama);
    if (fetchErr) throw new Error(fetchErr.message);

    const byPis = new Map((existing || []).map(r => [r.pis, r]));
    const today = new Date().toISOString().slice(0, 10);
    const updates = [];

    for (const e of (entries || [])) {
      const cur = byPis.get(e.pis);
      if (!cur) continue;
      const assignat = e.importAssignat !== undefined ? (Number(e.importAssignat) || 0) : (Number(cur.import_assignat) || 0);
      const pagat = e.importPagat !== undefined ? (Number(e.importPagat) || 0) : (Number(cur.import_pagat) || 0);
      const estat = computeDerramaPaymentStatus(assignat, pagat, cur.estat === 'Exempt' && e.importPagat === undefined ? 'Exempt' : '');
      const dataPag = pagat > 0 ? (cur.data_pagament || today) : null;
      updates.push({
        id_derrama: idDerrama,
        pis: e.pis,
        nom: cur.nom,
        import_assignat: assignat,
        import_pagat: pagat,
        data_pagament: dataPag,
        estat,
        id_moviment_banc: cur.id_moviment_banc,
        notes: cur.notes || ''
      });
    }

    if (updates.length > 0) {
      const { error } = await sb.from('derrames_pagaments').upsert(updates, { onConflict: 'id_derrama,pis' });
      if (error) throw new Error(error.message);
    }
    return { ok: true };
  },

  async getMeetingsData() {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const [reuns, punts, temas, docs, works, recentMovs, owners, driveDocs] = await Promise.all([
      sb.from('reunions').select('*').order('ordre', { ascending: true }).order('data', { ascending: false }).then(r => must(r, 'reunions')),
      sb.from('punts_reunio').select('*').order('ordre', { ascending: true }).then(r => must(r, 'punts_reunio')),
      sb.from('temes_pendents').select('*').order('data_alta', { ascending: false }).then(r => must(r, 'temes_pendents')),
      sb.from('actuacions_documents').select('*').order('data_alta', { ascending: false }).then(r => must(r, 'actuacions_documents')),
      sb.from('reformes_incidencies').select('id,any_num,titol').order('data_actualitzacio', { ascending: false }).then(r => must(r, 'reformes_incidencies')),
      sb.from(movsTable_(prof)).select('id_hash,data,concepte,import').order('data', { ascending: false }).limit(40).then(r => must(r, 'moviments_banc')),
      prof.isBoard
        ? sb.from('propietaris').select('pis,nom,cognoms,actiu,al_corrent,quota_participacio').eq('actiu', true).order('pis').then(r => must(r, 'propietaris'))
        : sb.rpc('get_directori_veins').then(r => must(r, 'directori_veins')),
      fetchDriveDocs()
    ]);

    const docsList = docs || [];
    const puntsByReu = {};
    const topicMeetingMap = {};
    (punts || []).forEach(p => {
      if (!puntsByReu[p.id_reunio]) puntsByReu[p.id_reunio] = [];
      puntsByReu[p.id_reunio].push(mapMeetingPoint_(p, docsList));
      if (p.origen_tema_id) {
        topicMeetingMap[p.origen_tema_id] = { idReunio: p.id_reunio, decisio: p.decisio_junta };
      }
    });

    const totalAct = (punts || []).filter(p => p.decisio_junta === 'Aprovat' && p.requereix_actuacio).length;
    const doneAct = (punts || []).filter(p => p.decisio_junta === 'Aprovat' && p.requereix_actuacio && p.estat_execucio === 'Fet').length;

    const sortDescByName = (a, b) => String(b.name || '').localeCompare(String(a.name || ''));
    const convFiles = driveDocs.convFiles || [];
    const convocatories = convFiles.filter(f => String(f.name || '').toLowerCase().includes('convocat')).sort(sortDescByName);
    const actes = convFiles.filter(f => String(f.name || '').toLowerCase().includes('acta')).sort(sortDescByName);
    const altresDocs = convFiles
      .filter(f => !String(f.name || '').toLowerCase().includes('convocat') && !String(f.name || '').toLowerCase().includes('acta'))
      .concat(driveDocs.reglamentFiles || []);

    (reuns || []).forEach(r => {
      if (r.doc_convocatoria_url && !convocatories.some(f => (r.doc_convocatoria_id && f.id === r.doc_convocatoria_id) || f.url === r.doc_convocatoria_url)) {
        convocatories.push({
          id: r.doc_convocatoria_id || `conv_${r.id_reunio}`,
          name: `${r.data}-Convocatòria (${r.tipus || 'Ordinària'})`,
          url: r.doc_convocatoria_url
        });
      }
      if (r.doc_acta_url && !actes.some(f => (r.doc_acta_id && f.id === r.doc_acta_id) || f.url === r.doc_acta_url)) {
        actes.push({
          id: r.doc_acta_id || `acta_${r.id_reunio}`,
          name: `${r.data}-Acta (${r.tipus || 'Ordinària'})`,
          url: r.doc_acta_url
        });
      }
    });

    return {
      ok: true,
      isBoard: prof.isBoard,
      hasCustomOrder: (reuns || []).some(r => Number(r.ordre) > 0),
      reunions: (reuns || []).map((r, idx) => {
        const rPunts = puntsByReu[r.id_reunio] || [];
        return {
          rowNumber: idx + 1,
          idReunio: r.id_reunio,
          tipus: r.tipus,
          data: r.data,
          hora: r.hora,
          lloc: r.lloc,
          estat: r.estat,
          assistents: r.assistents,
          docConvocatoriaId: r.doc_convocatoria_id,
          docConvocatoriaUrl: r.doc_convocatoria_url,
          docConvUrl: r.doc_convocatoria_url,
          docActaId: r.doc_acta_id,
          docActaUrl: r.doc_acta_url,
          observacions: r.observacions,
          convocatoriaVersio: Number(r.convocatoria_versio || 0),
          convocatoriaMotiuCanvi: r.convocatoria_motiu_canvi || '',
          dataEnviamentConvocatoria: r.data_enviament_convocatoria || '',
          dataValidacioConvocatoria: r.data_validacio_convocatoria || '',
          assistentsDetall: Array.isArray(r.assistents_detall) ? r.assistents_detall : [],
          punts: rPunts,
          stats: computeMeetingStats_(rPunts)
        };
      }),
      owners: (owners || []).map(o => ({
        pis: o.pis,
        nom: [o.nom, o.cognoms].filter(Boolean).join(' ').trim(),
        alCorrent: o.al_corrent !== false,
        quota: o.quota_participacio != null ? Number(o.quota_participacio) : 10
      })),
      works: (works || []).map(w => ({ id: w.id, any: w.any_num, titol: w.titol })),
      recentMovements: (recentMovs || []).map(m => ({ idHash: m.id_hash, data: m.data, concepte: m.concepte, import: Number(m.import) })),
      topics: (temas || []).map(t => {
        const tDocs = docsList.filter(d => d.tipus_entitat === 'Tema_Pendent' && d.id_entitat === t.id);
        const linkedMt = topicMeetingMap[t.id] || null;
        return {
          id: t.id,
          dataAlta: t.data_alta,
          titol: t.titol,
          detall: t.detall,
          proposatPer: t.proposat_per,
          estat: t.estat,
          motiuDescart: t.motiu_descart || '',
          prioritat: t.prioritat,
          idReunio: linkedMt ? linkedMt.idReunio : '',
          decisioReunio: linkedMt ? linkedMt.decisio : '',
          docs: tDocs.map(d => ({
            idRelacio: d.id_relacio,
            tipusDoc: d.tipus_doc,
            nomDoc: d.nom_doc,
            url: d.url
          }))
        };
      }),
      globalCompliance: {
        total: totalAct,
        done: doneAct,
        pending: totalAct - doneAct,
        pct: totalAct > 0 ? Math.round((doneAct / totalAct) * 100) : 100
      },
      actes,
      convocatories,
      altresDocs,
      reglamentFiles: driveDocs.reglamentFiles || [],
      comunicats: driveDocs.comunicats || [],
      documents: docsList.map(d => ({
        idRelacio: d.id_relacio,
        tipusEntitat: d.tipus_entitat,
        idEntitat: d.id_entitat,
        tipusDoc: d.tipus_doc,
        nomDoc: d.nom_doc,
        driveFileId: d.drive_file_id,
        url: d.url,
        idMovimentBanc: d.id_moviment_banc,
        dataAlta: d.data_alta,
        pujatPer: d.pujat_per
      }))
    };
  },

  async saveMeeting(_token, payload) {
    const sb = getSupabase();
    const isNew = !payload.idReunio;
    const id = payload.idReunio || genShortId(`REU-${new Date().getFullYear()}`);
    const record = {
      id_reunio: id,
      tipus: payload.tipus || 'Ordinària',
      data: payload.data,
      hora: payload.hora || '',
      lloc: payload.lloc || 'Comunitat Saturno',
      observacions: payload.observacions || ''
    };
    if (isNew || payload.estat !== undefined) {
      record.estat = payload.estat || 'Esborrany_Convocatoria';
    }
    if (payload.assistents !== undefined) record.assistents = payload.assistents || '';
    if (payload.docConvocatoriaUrl !== undefined) record.doc_convocatoria_url = payload.docConvocatoriaUrl || '';
    if (payload.docActaUrl !== undefined) record.doc_acta_url = payload.docActaUrl || '';

    const { error } = await sb.from('reunions').upsert(record, { onConflict: 'id_reunio' });
    if (error) throw new Error(error.message);

    if (isNew && Array.isArray(payload.punts) && payload.punts.length > 0) {
      const puntsRows = payload.punts.map((p, idx) => ({
        id_punt: genShortId('P'),
        id_reunio: id,
        ordre: idx + 1,
        titol: p.titol,
        descripcio: p.descripcio || '',
        origen_tema_id: p.origenTemaId || '',
        tema_id: p.origenTemaId || null,
        decisio_junta: 'Pendent',
        requereix_actuacio: Boolean(p.requereixActuacio),
        estat_execucio: p.requereixActuacio ? 'No fet' : 'N/A'
      }));
      const { error: pErr } = await sb.from('punts_reunio').insert(puntsRows);
      if (pErr) throw new Error(pErr.message);

      const topicIds = payload.punts.map(p => p.origenTemaId).filter(Boolean);
      if (topicIds.length > 0) {
        const { error: tErr } = await sb.from('temes_pendents').update({ estat: 'Seleccionat', reunio_id: id }).in('id', topicIds);
        if (tErr) console.warn('[TopicsUpdate]', tErr.message);
      }
    }

    if (!isNew && Array.isArray(payload.importTopics) && payload.importTopics.length > 0) {
      // Un sol pas atòmic: crea els punts i passa els temes a «Seleccionat».
      const topicIds = payload.importTopics.map(p => p.origenTemaId).filter(Boolean);
      if (topicIds.length > 0) {
        const { error: impErr } = await sb.rpc('fl_select_topics', { p_reunio: id, p_topics: topicIds });
        if (impErr) throw new Error(rpcErrCode_(impErr));
      }
    }

    return { ok: true, idReunio: id };
  },

  async saveMeetingPoint(_token, payload) {
    const sb = getSupabase();
    const id = payload.idPunt || genShortId('P');
    let ordre = Number(payload.ordre);
    if (!ordre || isNaN(ordre)) {
      const { count } = await sb.from('punts_reunio').select('id_punt', { count: 'exact', head: true }).eq('id_reunio', payload.idReunio);
      ordre = (count || 0) + 1;
    }
    const { error } = await sb.from('punts_reunio').upsert({
      id_punt: id,
      id_reunio: payload.idReunio,
      ordre,
      titol: payload.titol,
      descripcio: payload.descripcio || '',
      origen_tema_id: payload.origenTemaId || '',
      decisio_junta: payload.decisio || 'Pendent',
      detall_acord: payload.detallAcord || '',
      requereix_actuacio: Boolean(payload.requereixActuacio),
      estat_execucio: payload.estatExecucio || (payload.requereixActuacio ? 'No fet' : 'N/A'),
      responsable: payload.responsable || '',
      data_limit: payload.dataLimit || null,
      data_compliment: payload.dataCompliment || null,
      id_actuacio_obra: payload.idActuacioObra || '',
      notes_seguiment: payload.notesSeguiment || '',
      afegit_en_reunio: Boolean(payload.afegitEnReunio),
      vots_favor: payload.votsFavor ?? null,
      vots_contra: payload.votsContra ?? null,
      abstencions: payload.abstencions ?? null
    }, { onConflict: 'id_punt' });
    if (error) throw new Error(error.message);
    return { ok: true, idPunt: id };
  },

  async deleteMeetingPoint(_token, idPunt) {
    const sb = getSupabase();
    const { data: pt } = await sb.from('punts_reunio').select('origen_tema_id').eq('id_punt', idPunt).maybeSingle();
    const { error } = await sb.from('punts_reunio').delete().eq('id_punt', idPunt);
    if (error) throw new Error(error.message);
    if (pt && pt.origen_tema_id) {
      await sb.from('temes_pendents').update({ estat: 'Obert', reunio_id: null }).eq('id', pt.origen_tema_id).in('estat', ['Assignat', 'Seleccionat']);
    }
    return { ok: true };
  },

  async reorderMeetingPoints(_token, orderedIds) {
    const sb = getSupabase();
    const tasks = (orderedIds || []).map((idPunt, idx) =>
      sb.from('punts_reunio').update({ ordre: idx + 1 }).eq('id_punt', idPunt)
    );
    const results = await Promise.all(tasks);
    const failed = results.find(r => r.error);
    if (failed) throw new Error(failed.error.message);
    return { ok: true };
  },

  async updatePointDecisionsBatch(_token, decisions) {
    const sb = getSupabase();
    const tasks = (decisions || []).map(d =>
      sb.from('punts_reunio').update({
        decisio_junta: d.decisio,
        detall_acord: d.detallAcord || '',
        responsable: d.responsable || '',
        data_limit: d.dataLimit || null,
        id_actuacio_obra: d.idActuacioObra || '',
        requereix_actuacio: Boolean(d.requereixActuacio),
        estat_execucio: d.estatExecucio || (d.requereixActuacio ? 'No fet' : 'N/A'),
        vots_favor: d.votsFavor ?? null,
        vots_contra: d.votsContra ?? null,
        abstencions: d.abstencions ?? null
      }).eq('id_punt', d.idPunt)
    );
    const results = await Promise.all(tasks);
    const failed = results.find(r => r.error);
    if (failed) throw new Error(failed.error.message);
    return { ok: true };
  },

  async uploadAttachmentToDrive(_token, payload) {
    const uploaded = await callSyncDriveEdge_({
      action: 'upload_attachment',
      fileName: payload.fileName,
      base64Data: payload.base64Data,
      mimeType: payload.mimeType || 'application/octet-stream'
    });
    if (payload.tipusEntitat && payload.idEntitat) {
      await SUPABASE_ACTIONS.linkDocumentToEntity(_token, {
        tipusEntitat: payload.tipusEntitat,
        idEntitat: payload.idEntitat,
        tipusDoc: payload.tipusDoc || 'Adjunt',
        nomDoc: uploaded.name || payload.fileName,
        driveFileId: uploaded.id || '',
        url: uploaded.url || ''
      });
    }
    _driveDocsCache = null;
    return { ok: true, id: uploaded.id, name: uploaded.name, url: uploaded.url };
  },

  async sendConvocatoria(_token, payload) {
    const idReunio = typeof payload === 'string' ? payload : payload.idReunio;
    const motiuCanvi = typeof payload === 'object' ? (payload.motiuCanvi || '') : '';
    const sendEmail = typeof payload === 'object' ? (payload.sendEmail !== false) : true;

    const data = await SUPABASE_ACTIONS.getMeetingsData();
    const m = data.reunions.find(r => r.idReunio === idReunio);
    if (!m) throw new Error('Reunió no trobada.');

    const nextVersio = Number(m.convocatoriaVersio || 0) + 1;
    const isRectificacio = nextVersio > 1;
    const docTitle = isRectificacio
      ? `${m.data} - Convocatòria (${m.tipus || 'Ordinària'}) v${nextVersio} Rectificada`
      : `${m.data} - Convocatòria (${m.tipus || 'Ordinària'}) v1`;

    const puntsHtml = (m.punts || []).map((p, i) => `
      <div style="margin-bottom:12px;">
        <strong>${p.ordre || (i + 1)}. ${escapeHtml(p.titol)}</strong>
        ${p.descripcio ? `<p style="margin:4px 0 0;color:#475569;">${escapeHtml(p.descripcio)}</p>` : ''}
      </div>`).join('');

    // Codi civil de Catalunya, art. 553-21.4.d: la convocatòria ha d'incloure la relació de propietaris amb deutes i l'advertiment que tenen veu però no vot (art. 553-24).
    const senseVotPisos = (data.owners || []).filter(o => o.alCorrent === false).map(o => o.pis);
    const morososHtml = senseVotPisos.length > 0 ? `
        <h3>Propietaris no al corrent de pagament</h3>
        <p>Pisos: <strong>${escapeHtml(senseVotPisos.join(', '))}</strong>.</p>
        <p style="color:#475569;">D'acord amb els articles 553-21.4.d i 553-24 del Codi civil de Catalunya, els propietaris amb deutes pendents amb la comunitat per raó de les quotes tenen veu però no tenen dret de vot, tret que acreditin que n'han consignat l'import judicialment o notarialment o que l'han impugnat judicialment.</p>` : '';

    const rectBanner = isRectificacio
      ? `<div style="background:#fef3c7;border:1px solid #f59e0b;padding:10px 14px;border-radius:6px;margin-bottom:14px;">
          <strong>RECTIFICACIÓ (Versió ${nextVersio}):</strong> Aquesta convocatòria substitueix l'anterior.${motiuCanvi ? `<br><em>Motiu: ${escapeHtml(motiuCanvi)}</em>` : ''}
        </div>`
      : '';

    const community = await getCommunityInfo_();
    const htmlContent = `
      <div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.5;">
        <p style="font-size:12px;color:#64748b;margin-bottom:4px;">${escapeHtml(formatCommunityHeaderLine_(community))}</p>
        <h1 style="margin:0 0 12px;">CONVOCATÒRIA DE JUNTA ${escapeHtml((m.tipus || 'ORDINÀRIA').toUpperCase())}</h1>
        ${rectBanner}
        <p><strong>Data:</strong> ${escapeHtml(m.data)} · <strong>Hora:</strong> ${escapeHtml(m.hora || '19:00h')} · <strong>Lloc:</strong> ${escapeHtml(m.lloc || 'Comunitat Saturno')}</p>
        ${m.observacions ? `<p><strong>Observacions:</strong> ${escapeHtml(m.observacions)}</p>` : ''}
        <hr style="border:none;border-top:1px solid #cbd5e1;margin:16px 0;">
        <h3>Ordre del dia</h3>
        ${puntsHtml || '<p>Sense punts definits.</p>'}
        ${morososHtml}
        <h3>Advertiment sobre els vots</h3>
        <p style="color:#475569;">D'acord amb l'article 553-21.4.c del Codi civil de Catalunya, en els acords a què fa referència l'article 553-26 (unanimitat i majories qualificades), els vots dels propietaris que no assisteixen a la reunió es computen en el sentit de l'acord pres per la majoria, sens perjudici del seu dret d'oposició.</p>
      </div>`;

    const emailSubject = isRectificacio
      ? `[Comunitat Saturno] RECTIFICACIÓ Convocatòria ${m.tipus || 'Ordinària'} · ${m.data} (v${nextVersio})`
      : `[Comunitat Saturno] Convocatòria Junta ${m.tipus || 'Ordinària'} · ${m.data}`;

    const emailHtml = `
      ${htmlContent}
      <hr style="border:none;border-top:1px solid #cbd5e1;margin:16px 0;">
      <p><a href="__DRIVE_DOC_URL__" style="display:inline-block;padding:10px 16px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">Obrir convocatòria a Google Drive</a></p>
      <p style="font-size:12px;color:#64748b;">També pots consultar tota la documentació al portal de la Comunitat Saturno.</p>`;

    // F4.1: primer el document, després l'estat i només al final el correu.
    const publishConv = (withEmail) => callSyncDriveEdge_({
      action: 'publish_meeting_doc',
      kind: 'convocatoria',
      idReunio,
      fileName: docTitle,
      htmlContent,
      sendEmail: withEmail,
      emailSubject,
      emailHtml
    });
    const edgeRes = await publishConv(false);

    const nowIso = new Date().toISOString();
    const { error } = await getSupabase().from('reunions').update({
      estat: 'Convocada',
      convocatoria_versio: nextVersio,
      convocatoria_motiu_canvi: motiuCanvi,
      data_enviament_convocatoria: nowIso,
      doc_convocatoria_id: edgeRes.doc.id,
      doc_convocatoria_url: edgeRes.doc.url
    }).eq('id_reunio', idReunio);
    if (error) throw new Error(error.message);

    await SUPABASE_ACTIONS.linkDocumentToEntity(_token, {
      tipusEntitat: 'Reunio',
      idEntitat: idReunio,
      tipusDoc: 'Convocatòria',
      nomDoc: edgeRes.doc.name || docTitle,
      driveFileId: edgeRes.doc.id,
      url: edgeRes.doc.url
    });

    _driveDocsCache = null;
    let email = null;
    if (sendEmail) {
      try {
        email = (await publishConv(true)).email;
      } catch (_e) {
        throw new Error('EMAIL_NOT_SENT');
      }
    }
    return { ok: true, versio: nextVersio, doc: edgeRes.doc, email };
  },

  async generateConvocatoriaFromMeeting(_token, idReunio) {
    return SUPABASE_ACTIONS.sendConvocatoria(_token, { idReunio, sendEmail: false });
  },

  async validateConvocatoria(_token, idReunio) {
    const { error } = await getSupabase().from('reunions').update({
      estat: 'Convocatoria_Validada',
      data_validacio_convocatoria: new Date().toISOString()
    }).eq('id_reunio', idReunio);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async reopenConvocatoriaForEdit(_token, idReunio) {
    const { error } = await getSupabase().from('reunions').update({
      estat: 'Esborrany_Convocatoria'
    }).eq('id_reunio', idReunio);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async finalizeMeetingAndGenerateActa(_token, payload) {
    const sb = getSupabase();
    const idReunio = payload.idReunio;
    if (Array.isArray(payload.decisions) && payload.decisions.length > 0) {
      await SUPABASE_ACTIONS.updatePointDecisionsBatch(_token, payload.decisions);
    }

    const data = await SUPABASE_ACTIONS.getMeetingsData();
    const m = data.reunions.find(r => r.idReunio === idReunio);
    if (!m) throw new Error('Reunió no trobada.');

    const assistentsStr = payload.assistents || m.assistents || '—';
    const observacionsStr = payload.observacions !== undefined ? payload.observacions : (m.observacions || '');
    const assistentsDetall = Array.isArray(payload.assistentsDetall) ? payload.assistentsDetall : (m.assistentsDetall || []);
    const quotaByPis_ = {};
    (data.owners || []).forEach(o => { quotaByPis_[o.pis] = o.quota; });
    const formatQuota_ = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

    const approvedPts = (m.punts || []).filter(p => p.decisio === 'Aprovat');
    const rejectedPts = (m.punts || []).filter(p => p.decisio === 'No aprovat');
    const deferredPts = (m.punts || []).filter(p => p.decisio === 'Ajornat');
    const infoPts = (m.punts || []).filter(p => p.decisio !== 'Aprovat' && p.decisio !== 'No aprovat' && p.decisio !== 'Ajornat');

    const renderPtsSection = (title, list, emptyMsg) => {
      if (!list.length) return `<h3>${escapeHtml(title)} (0)</h3><p style="color:#64748b;"><em>${escapeHtml(emptyMsg)}</em></p>`;
      return `<h3>${escapeHtml(title)} (${list.length})</h3>` + list.map(p => `
        <div style="margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #e2e8f0;">
          <strong>${p.ordre}. ${escapeHtml(p.titol)}</strong>${p.afegitEnReunio ? ' <span style="font-size:11px;color:#0f766e;">(Punt afegit a la reunió)</span>' : ''}
          ${p.descripcio ? `<p style="margin:4px 0;color:#475569;">${escapeHtml(p.descripcio)}</p>` : ''}
          ${p.detallAcord ? `<p style="margin:4px 0;"><strong>Acord / Resolució:</strong> ${escapeHtml(p.detallAcord)}</p>` : ''}
          ${(p.votsFavor != null || p.votsContra != null || p.abstencions != null) ? `<p style="margin:4px 0;font-size:12px;color:#475569;">Vots: A favor ${p.votsFavor ?? 0} (${(p.votsFavor ?? 0) * 10}% de les quotes) · En contra ${p.votsContra ?? 0} (${(p.votsContra ?? 0) * 10}%) · Abstencions ${p.abstencions ?? 0} (${(p.abstencions ?? 0) * 10}%)</p>` : ''}
          ${(p.responsable || p.dataLimit) ? `<p style="margin:4px 0;font-size:12px;color:#475569;">${p.responsable ? `Responsable: ${escapeHtml(p.responsable)}` : ''}${p.dataLimit ? ` · Data límit: ${escapeHtml(p.dataLimit)}` : ''}</p>` : ''}
        </div>`).join('');
    };

    const isFinal = Boolean(payload.approveImmediately);
    const docTitle = isFinal
      ? `${m.data} - Acta (${m.tipus || 'Ordinària'})`
      : `${m.data} - Acta (${m.tipus || 'Ordinària'}) Esborrany`;

    const community = await getCommunityInfo_();
    const htmlContent = `
      <div style="font-family:Arial,sans-serif;color:#0f172a;line-height:1.5;">
        <p style="font-size:12px;color:#64748b;margin-bottom:4px;">${escapeHtml(formatCommunityHeaderLine_(community))}</p>
        <h1 style="margin:0 0 12px;">ACTA DE REUNIÓ ${escapeHtml((m.tipus || 'ORDINÀRIA').toUpperCase())}${isFinal ? '' : ' (ESBORRANY)'}</h1>
        <p><strong>Data:</strong> ${escapeHtml(m.data)} · <strong>Hora:</strong> ${escapeHtml(m.hora || '19:00h')} · <strong>Lloc:</strong> ${escapeHtml(m.lloc || 'Comunitat Saturno')}</p>
        <p><strong>Assistents:</strong> ${escapeHtml(assistentsStr)}</p>
        ${assistentsDetall.length ? `<p style="font-size:13px;color:#475569;">Quota de participació representada: ${formatQuota_(assistentsDetall.reduce((acc, a) => acc + (quotaByPis_[a.pis] != null ? quotaByPis_[a.pis] : 10), 0))}%.</p>` : ''}
        ${assistentsDetall.some(a => a.senseVot) ? `<p><strong>Sense dret de vot (deutes pendents, art. 553-24 Codi civil de Catalunya):</strong> ${escapeHtml(assistentsDetall.filter(a => a.senseVot).map(a => a.pis).join(', '))}</p>` : ''}
        ${observacionsStr ? `<p><strong>Observacions:</strong> ${escapeHtml(observacionsStr)}</p>` : ''}
        <hr style="border:none;border-top:1px solid #cbd5e1;margin:16px 0;">
        ${renderPtsSection('1. Punts aprovats', approvedPts, 'Cap punt aprovat.')}
        ${renderPtsSection('2. Punts no aprovats', rejectedPts, 'Cap punt rebutjat.')}
        ${renderPtsSection('3. Punts ajornats', deferredPts, 'Cap punt ajornat.')}
        ${infoPts.length > 0 ? renderPtsSection('4. Punts informatius / Altres', infoPts, '') : ''}
      </div>`;

    const emailSubject = `[Comunitat Saturno] Acta Junta ${m.tipus || 'Ordinària'} · ${m.data}`;
    const emailHtml = `
      ${htmlContent}
      <hr style="border:none;border-top:1px solid #cbd5e1;margin:16px 0;">
      <p><a href="__DRIVE_DOC_URL__" style="display:inline-block;padding:10px 16px;background:#0f766e;color:#ffffff;text-decoration:none;border-radius:6px;font-weight:bold;">Obrir Acta a Google Drive</a></p>`;

    // F4.2: primer el document, després l'estat de la reunió i dels temes, i al final el correu.
    const wantEmail = Boolean(isFinal && payload.sendEmail);
    const publishActa = (withEmail) => callSyncDriveEdge_({
      action: 'publish_meeting_doc',
      kind: 'acta',
      idReunio,
      fileName: docTitle,
      htmlContent,
      sendEmail: withEmail,
      emailSubject,
      emailHtml
    });
    const edgeRes = await publishActa(false);

    const { error } = await sb.from('reunions').update({
      estat: isFinal ? 'Acta_Aprovada' : 'Acta_Esborrany',
      assistents: assistentsStr,
      assistents_detall: assistentsDetall,
      observacions: observacionsStr,
      doc_acta_id: edgeRes.doc.id,
      doc_acta_url: edgeRes.doc.url
    }).eq('id_reunio', idReunio);
    if (error) throw new Error(error.message);

    await SUPABASE_ACTIONS.linkDocumentToEntity(_token, {
      tipusEntitat: 'Reunio',
      idEntitat: idReunio,
      tipusDoc: 'Acta',
      nomDoc: edgeRes.doc.name || docTitle,
      driveFileId: edgeRes.doc.id,
      url: edgeRes.doc.url
    });

    // Actualitzar estat dels temes vinculats segons decisió (un cop desada la reunió)
    for (const pt of (m.punts || [])) {
      if (!pt.origenTemaId) continue;
      if (pt.decisio === 'Ajornat' && payload.reopenDeferredTopics !== false) {
        await sb.from('temes_pendents').update({ estat: 'Obert', reunio_id: null }).eq('id', pt.origenTemaId);
      } else if (pt.decisio === 'Aprovat') {
        // Aprovat: el tema queda «Assignat» fins que el punt es dona per fet o no fet (seguiment).
        await sb.from('temes_pendents').update({ estat: 'Assignat' }).eq('id', pt.origenTemaId);
      } else if (pt.decisio === 'No aprovat') {
        await sb.from('temes_pendents').update({ estat: 'Resolt' }).eq('id', pt.origenTemaId);
      }
    }

    _driveDocsCache = null;
    let email = null;
    if (wantEmail) {
      try {
        email = (await publishActa(true)).email;
      } catch (_e) {
        throw new Error('EMAIL_NOT_SENT');
      }
    }
    return { ok: true, doc: edgeRes.doc, email };
  },

  async transferConvocatoriaToActa(_token, payload) {
    return SUPABASE_ACTIONS.finalizeMeetingAndGenerateActa(_token, {
      idReunio: payload.idReunio,
      assistents: payload.assistents || '',
      approveImmediately: false
    });
  },

  async approveActa(_token, idReunio, sendEmail = true) {
    return SUPABASE_ACTIONS.finalizeMeetingAndGenerateActa(_token, {
      idReunio,
      approveImmediately: true,
      sendEmail: Boolean(sendEmail)
    });
  },

  async activateMeeting(_token, idReunio) {
    const { error } = await getSupabase().rpc('fl_activate_meeting', { p_reunio: idReunio });
    if (error) throw new Error(rpcErrCode_(error));
    return { ok: true };
  },

  async closeMeeting(_token, idReunio) {
    const { error } = await getSupabase().rpc('fl_close_meeting', { p_reunio: idReunio });
    if (error) throw new Error(rpcErrCode_(error));
    return { ok: true };
  },

  async discardTopic(_token, payload) {
    const { error } = await getSupabase().rpc('fl_discard_topic', { p_tema: payload.id, p_motiu: payload.motiu || '' });
    if (error) throw new Error(rpcErrCode_(error));
    return { ok: true };
  },

  async updatePointExecution(_token, payload) {
    const sb0 = getSupabase();
    const { data: pt0 } = await sb0.from('punts_reunio').select('decisio_junta, id_reunio').eq('id_punt', payload.idPunt).maybeSingle();
    if (pt0 && pt0.decisio_junta === 'Aprovat') {
      const { data: r0 } = await sb0.from('reunions').select('estat').eq('id_reunio', pt0.id_reunio).maybeSingle();
      if (r0 && r0.estat === 'Acta_Aprovada') {
        const { error: fErr } = await sb0.rpc('fl_set_followup', { p_punt: payload.idPunt, p_estat: payload.estatExecucio, p_motiu: payload.motiu || '' });
        if (fErr) throw new Error(rpcErrCode_(fErr));
        return { ok: true };
      }
    }
    const update = {
      estat_execucio: payload.estatExecucio,
      data_compliment: payload.estatExecucio === 'Fet' ? new Date().toISOString().slice(0, 10) : null
    };
    const { error } = await getSupabase().from('punts_reunio').update(update).eq('id_punt', payload.idPunt);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async linkDocumentToEntity(_token, payload) {
    const prof = await getCurrentSessionProfile();
    const id = genShortId('DOC');
    const { error } = await getSupabase().from('actuacions_documents').insert({
      id_relacio: id,
      tipus_entitat: payload.tipusEntitat,
      id_entitat: payload.idEntitat,
      tipus_doc: payload.tipusDoc || 'Altre',
      nom_doc: payload.nomDoc,
      drive_file_id: payload.driveFileId || '',
      url: payload.url || '',
      id_moviment_banc: payload.idMovimentBanc || null,
      pujat_per: `${prof.pis} (${prof.nom})`
    });
    if (error) throw new Error(error.message);
    return { ok: true, idRelacio: id };
  },

  async deleteEntityDocument(_token, idRelacio) {
    const { error } = await getSupabase().from('actuacions_documents').delete().eq('id_relacio', idRelacio);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async importActaFromDriveDoc() {
    throw new Error('En la versió Supabase, crea la reunió directament al portal i enllaça el document final de Drive.');
  },

  async deleteMeeting(_token, idReunio) {
    const { error } = await getSupabase().from('reunions').delete().eq('id_reunio', idReunio);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async saveMeetingsOrder(_token, order) {
    const sb = getSupabase();
    if (!Array.isArray(order) || order.length === 0) {
      const { error } = await sb.from('reunions').update({ ordre: 0 }).neq('id_reunio', '');
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const results = await Promise.all(
      order.map((idReu, i) => sb.from('reunions').update({ ordre: i + 1 }).eq('id_reunio', idReu))
    );
    const failed = results.find(r => r.error);
    if (failed) throw new Error(failed.error.message);
    return { ok: true };
  },

  async savePendingTopic(_token, payload) {
    const prof = await getCurrentSessionProfile();
    const id = payload.id || genShortId('T');
    const { error } = await getSupabase().from('temes_pendents').upsert({
      id,
      titol: payload.titol,
      detall: payload.detall || '',
      proposat_per: payload.proposatPer || `${prof.pis} (${prof.nom})`,
      estat: payload.estat || 'Obert',
      prioritat: payload.prioritat || 'Mitjana'
    }, { onConflict: 'id' });
    if (error) throw new Error(error.message);
    return { ok: true, id };
  },

  async deletePendingTopic(_token, id) {
    const { error } = await getSupabase().from('temes_pendents').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async readReglamentFile(_token, fileId) {
    return await callSyncDriveEdge_({ action: 'read_reglament', fileId });
  },

  async createConvocatoriaDoc(_token, payload) {
    openPrintableDocument_('Convocatòria', `<h1>CONVOCATÒRIA</h1><pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>`);
    return { ok: true, printable: true };
  },

  async createActaDoc(_token, payload) {
    openPrintableDocument_('Acta', `<h1>ACTA</h1><pre>${escapeHtml(JSON.stringify(payload, null, 2))}</pre>`);
    return { ok: true, printable: true };
  },

  async getWorksData() {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const [data, docs, reuns, allPunts] = await Promise.all([
      sb.from('reformes_incidencies').select('*').order('data_actualitzacio', { ascending: false }).then(r => must(r, 'reformes_incidencies')),
      sb.from('actuacions_documents').select('*').eq('tipus_entitat', 'Obra_Reforma').then(r => must(r, 'actuacions_documents')),
      sb.from('reunions').select('*').order('data', { ascending: false }).then(r => must(r, 'reunions')),
      sb.from('punts_reunio').select('*').order('ordre', { ascending: true }).then(r => must(r, 'punts_reunio'))
    ]);

    const reunionsById = new Map((reuns || []).map(r => [r.id_reunio, r]));
    const latestActaRow = (reuns || []).find(r => r.estat === 'Acta_Aprovada' || r.estat === 'Tancada') || (reuns && reuns[0]) || null;
    const currentActaPunts = latestActaRow
      ? (allPunts || [])
          .filter(p => p.id_reunio === latestActaRow.id_reunio && p.decisio_junta === 'Aprovat' && p.requereix_actuacio)
          .map(p => mapMeetingPoint_(p))
      : [];

    const linkedPointsByWork = {};
    (allPunts || []).forEach(p => {
      const ids = String(p.id_actuacio_obra || '').split(',').map(s => s.trim()).filter(Boolean);
      const reu = reunionsById.get(p.id_reunio);
      ids.forEach(wId => {
        if (!linkedPointsByWork[wId]) linkedPointsByWork[wId] = [];
        linkedPointsByWork[wId].push({
          idReunio: p.id_reunio,
          data: reu ? reu.data : '',
          ordre: p.ordre,
          titol: p.titol,
          decisio: p.decisio_junta,
          docActaUrl: reu ? reu.doc_acta_url : ''
        });
      });
    });

    const movIds = Array.from(new Set((docs || []).map(d => d.id_moviment_banc).filter(Boolean)));
    const movAmountById = new Map();
    if (movIds.length > 0) {
      const { data: movRows } = await sb.from(movsTable_(prof)).select('id_hash,import').in('id_hash', movIds);
      (movRows || []).forEach(m => movAmountById.set(m.id_hash, Math.abs(Number(m.import) || 0)));
    }

    const bankTotalByWork = {};
    (docs || []).forEach(d => {
      if (d.id_moviment_banc && movAmountById.has(d.id_moviment_banc)) {
        bankTotalByWork[d.id_entitat] = (bankTotalByWork[d.id_entitat] || 0) + movAmountById.get(d.id_moviment_banc);
      }
    });

    return {
      ok: true,
      isBoard: prof.isBoard,
      documents: (docs || []).map(d => ({
        idRelacio: d.id_relacio,
        tipusEntitat: d.tipus_entitat,
        idEntitat: d.id_entitat,
        tipusDoc: d.tipus_doc,
        nomDoc: d.nom_doc,
        url: d.url,
        idMovimentBanc: d.id_moviment_banc
      })),
      currentActa: latestActaRow
        ? {
            idReunio: latestActaRow.id_reunio,
            tipus: latestActaRow.tipus,
            data: latestActaRow.data,
            docActaUrl: latestActaRow.doc_acta_url,
            punts: currentActaPunts
          }
        : null,
      driveTree: [],
      works: (data || []).map((w, idx) => ({
        rowNumber: idx + 1,
        id: w.id,
        any: w.any_num,
        titol: w.titol,
        descripcio: w.descripcio,
        proveidor: w.proveidor,
        pressupost: Number(w.pressupost_eur),
        importFinal: Number(w.import_final_eur),
        estat: w.estat,
        enllacDrive: w.enllac_drive,
        enllac: w.enllac_drive,
        dataActualitzacio: w.data_actualitzacio,
        linkedPoints: linkedPointsByWork[w.id] || [],
        linkedBankTotal: Math.round((bankTotalByWork[w.id] || 0) * 100) / 100
      }))
    };
  },

  async saveWorkItem(_token, payload) {
    const sb = getSupabase();
    const id = payload.id || genShortId('OBR');
    const estat = payload.estat || 'Aprovat';
    const enllac = payload.enllacDrive !== undefined ? payload.enllacDrive : (payload.enllac || '');
    const today = new Date().toISOString().slice(0, 10);
    const { error } = await sb.from('reformes_incidencies').upsert({
      id,
      any_num: Number(payload.any) || new Date().getFullYear(),
      titol: payload.titol,
      descripcio: payload.descripcio || '',
      proveidor: payload.proveidor || '',
      pressupost_eur: Number(payload.pressupost) || 0,
      import_final_eur: Number(payload.importFinal) || 0,
      estat,
      enllac_drive: enllac,
      data_actualitzacio: today
    }, { onConflict: 'id' });
    if (error) throw new Error(error.message);

    // Sincronitzar punts d'acta vinculats quan l'obra passa a Finalitzat o Pagat
    if (estat === 'Finalitzat' || estat === 'Pagat') {
      const { data: linkedPts } = await sb
        .from('punts_reunio')
        .select('id_punt,id_actuacio_obra,estat_execucio')
        .ilike('id_actuacio_obra', `%${id}%`);
      const toDoneIds = (linkedPts || [])
        .filter(p => p.estat_execucio !== 'Fet' && String(p.id_actuacio_obra || '').split(',').map(s => s.trim()).includes(id))
        .map(p => p.id_punt);
      if (toDoneIds.length > 0) {
        await sb.from('punts_reunio')
          .update({ estat_execucio: 'Fet', data_compliment: today })
          .in('id_punt', toDoneIds);
      }
    }

    return { ok: true, id };
  },

  async deleteWorkItem(_token, id) {
    const { error } = await getSupabase().from('reformes_incidencies').delete().eq('id', id);
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async createWorkFromPoint(_token, { idPunt }) {
    const sb = getSupabase();
    const { data: p, error } = await sb.from('punts_reunio').select('*').eq('id_punt', idPunt).single();
    if (error || !p) throw new Error('Punt no trobat.');
    const res = await SUPABASE_ACTIONS.saveWorkItem(_token, {
      titol: p.titol,
      descripcio: p.detall_acord || p.descripcio || '',
      estat: 'Aprovat'
    });
    const prevIds = String(p.id_actuacio_obra || '').split(',').map(s => s.trim()).filter(Boolean);
    if (!prevIds.includes(res.id)) prevIds.push(res.id);
    const { error: uErr } = await sb.from('punts_reunio').update({ id_actuacio_obra: prevIds.join(', ') }).eq('id_punt', idPunt);
    if (uErr) throw new Error(uErr.message);
    return res;
  },

  async getServicesData() {
    const prof = await getCurrentSessionProfile();
    const sb = getSupabase();
    const [cfg, cfgRows] = await Promise.all([
      sb.from('serveis_config').select('*').order('ordre').order('id').then(r => must(r, 'serveis_config')),
      sb.from('comunitat_config').select('key,value').in('key', ['services_dashboard', 'services_order']).then(r => must(r, 'comunitat_config'))
    ]);
    const cfgMap = new Map((cfgRows || []).map(r => [r.key, r.value]));
    const dashCfg = cfgMap.get('services_dashboard');
    const orderCfg = cfgMap.get('services_order');
    return {
      ok: true,
      isBoard: prof.isBoard,
      configItems: (cfg || []).map(r => ({ rowNumber: r.id, seccio: r.seccio, clau: r.clau, valor: r.valor, notes: r.notes })),
      dashboardSections: Array.isArray(dashCfg) ? dashCfg : ['Assegurança', 'Neteja'],
      order: Array.isArray(orderCfg) ? orderCfg : [],
      hasCustomOrder: Array.isArray(orderCfg) && orderCfg.length > 0,
      assegurancaFiles: [],
      providers: []
    };
  },

  async updateServiceConfigRow(_token, rowNumber, valor, notes, seccio, clau, isDelete, origSeccio, origClau) {
    const sb = getSupabase();
    if (isDelete) {
      if (rowNumber) {
        const { error } = await sb.from('serveis_config').delete().eq('id', rowNumber);
        if (error) throw new Error(error.message);
      } else if (origSeccio && origClau) {
        const { error } = await sb.from('serveis_config').delete().eq('seccio', origSeccio).eq('clau', origClau);
        if (error) throw new Error(error.message);
      }
      return { ok: true };
    }
    if (rowNumber) {
      const { error } = await sb.from('serveis_config').update({
        seccio,
        clau,
        valor: valor || '',
        notes: notes || ''
      }).eq('id', rowNumber);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const { error } = await sb.from('serveis_config').upsert({
      seccio,
      clau,
      valor: valor || '',
      notes: notes || ''
    }, { onConflict: 'seccio,clau' });
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async saveProviderRow(_token, data) {
    const sb = getSupabase();
    if (data && data.deleteSection && data.seccio) {
      const { error } = await sb.from('serveis_config').delete().eq('seccio', data.seccio);
      if (error) throw new Error(error.message);
      return { ok: true };
    }
    const servei = String((data && (data.servei || data.seccio)) || '').trim();
    const iconVal = String((data && data.icon) || '').trim();
    const nom = String((data && data.nom) || '').trim();
    const telefon = String((data && data.telefon) || '').trim();
    const notes = String((data && data.notes) || '').trim();
    if (!servei) throw new Error('Falta el nom del servei.');

    const { data: maxRow } = await sb.from('serveis_config')
      .select('ordre')
      .order('ordre', { ascending: false })
      .limit(1);
    let nextOrdre = (maxRow && maxRow[0] && Number.isFinite(Number(maxRow[0].ordre))) ? Number(maxRow[0].ordre) + 1 : 1;

    const rows = [{ seccio: servei, clau: 'Empresa_Persona', valor: nom, notes: '', ordre: nextOrdre++ }];
    if (iconVal) rows.push({ seccio: servei, clau: 'Icona', valor: iconVal, notes: '', ordre: nextOrdre++ });
    if (telefon) rows.push({ seccio: servei, clau: 'Telefon', valor: telefon, notes: '', ordre: nextOrdre++ });
    if (notes) rows.push({ seccio: servei, clau: 'Notes', valor: notes, notes: '', ordre: nextOrdre++ });

    const { error } = await sb.from('serveis_config').upsert(rows, { onConflict: 'seccio,clau' });
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async saveServicesOrder(_token, order) {
    const { error } = await getSupabase().from('comunitat_config').upsert({
      key: 'services_order',
      value: Array.isArray(order) ? order : []
    }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async saveServicesDashboard(_token, next) {
    const { error } = await getSupabase().from('comunitat_config').upsert({
      key: 'services_dashboard',
      value: next
    }, { onConflict: 'key' });
    if (error) throw new Error(error.message);
    return { ok: true };
  },

  async getAdminData() {
    const prof = await getCurrentSessionProfile();
    if (!prof.isBoard) throw new Error('FORBIDDEN');
    const sb = getSupabase();
    if (!window._accessSynced) {
      // Una vegada per sessió: crea els comptes d'accés que falten (no envia correus).
      window._accessSynced = true;
      callSyncDriveEdge_({ action: 'sync_access' }).catch(() => {});
    }
    const [data, residents, debtsRes] = await Promise.all([
      sb.from('propietaris').select('*').order('id').then(r => must(r, 'propietaris')),
      sb.from('residents').select('*').order('id').then(r => must(r, 'residents')),
      sb.rpc('get_debts', { p_grace_days: 30 })
    ]);
    const debts = (debtsRes && !debtsRes.error ? debtsRes.data : []) || [];

    const resByPis = {};
    (residents || []).forEach(r => {
      if (!resByPis[r.pis]) {
        resByPis[r.pis] = { id: r.id, pis: r.pis, nom: r.nom, cognoms: r.cognoms, correu: r.correu, telefon: r.telefon };
      }
    });

    return {
      ok: true,
      isBoard: prof.isBoard,
      driveUrl: 'https://drive.google.com/drive/folders/1aNbIq5J6AhPfRn5BVHL7ybrXSU9m5heF',
      debts: debts.map(d => ({ pis: d.pis, nom: d.nom, tipus: d.tipus || 'quota', concepte: d.concepte || '', any: d.any_suffix, mes: d.mes, importEur: Number(d.import_eur) || 0, diesRetard: d.dies_retard })),
      owners: (data || []).map(o => ({
        rowNumber: o.id,
        pis: o.pis,
        nom: o.nom,
        cognoms: o.cognoms,
        correu: o.correu,
        telefon: o.telefon,
        rol: o.rol,
        idioma: o.idioma,
        hasPassword: Boolean(o.has_password),
        alCorrent: o.al_corrent !== false,
        quota: o.quota_participacio != null ? Number(o.quota_participacio) : 10,
        actiu: Boolean(o.actiu),
        resident: resByPis[o.pis] || null
      }))
    };
  },

  async syncAccess() {
    return callSyncDriveEdge_({ action: 'sync_access' });
  },

  async adminGrantAccess(_token, payload) {
    return callSyncDriveEdge_({ action: 'grant_access', pis: payload.pis });
  },

  // M4: recordatori de deute. Sense send:true només torna la vista prèvia (res s'envia).
  async debtReminder(_token, payload) {
    return callSyncDriveEdge_({ action: 'debt_reminder', pis: payload.pis, items: payload.items, total: payload.total, send: payload.send === true });
  },

  async adminResetPassword(_token, payload) {
    return callSyncDriveEdge_({ action: 'reset_password', pis: payload.pis });
  },

  async saveAdminOwner(_token, payload) {
    const prof = await getCurrentSessionProfile();
    if (!prof.isBoard) throw new Error('FORBIDDEN');
    const sb = getSupabase();
    const update = {};
    if (payload.rol !== undefined) update.rol = payload.rol;
    if (payload.nom !== undefined) update.nom = payload.nom;
    if (payload.cognoms !== undefined) update.cognoms = payload.cognoms;
    if (payload.telefon !== undefined) update.telefon = payload.telefon;
    if (payload.actiu !== undefined) update.actiu = normalizeBooleanActiu_(payload.actiu);
    if (payload.resetPassword !== undefined) update.has_password = Boolean(payload.resetPassword);
    if (payload.alCorrent !== undefined) update.al_corrent = Boolean(payload.alCorrent);
    if (payload.quota !== undefined) {
      const q = Number(payload.quota);
      if (!Number.isFinite(q) || q <= 0 || q > 100) throw new Error('Quota de participació no vàlida (0-100).');
      update.quota_participacio = Math.round(q * 10000) / 10000;
    }
    if (payload.correu !== undefined) {
      const clean = String(payload.correu || '').trim().toLowerCase();
      update.correu = clean;
      update.emails = clean ? clean.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean) : [];
    }

    if (Object.keys(update).length > 0) {
      const { error } = await sb.from('propietaris').update(update).eq('pis', payload.pis);
      if (error) throw new Error(error.message);
      if (update.emails !== undefined || update.actiu !== undefined) {
        // Compte d'accés automàtic (no envia cap correu). Si falla, no bloqueja el desat.
        try { await callSyncDriveEdge_({ action: 'sync_access' }); } catch (_) { /* ignorat */ }
      }
    }

    if (payload.resident && payload.pis) {
      const rNom = String(payload.resident.nom || '').trim();
      const rCog = String(payload.resident.cognoms || '').trim();
      const rTel = String(payload.resident.telefon || '').trim();
      const rEmail = String(payload.resident.correu || '').trim().toLowerCase();
      const isEmpty = !rNom && !rCog && !rTel && !rEmail;

      const { data: existing } = await sb
        .from('residents')
        .select('id')
        .eq('pis', payload.pis)
        .order('id')
        .limit(1)
        .maybeSingle();

      if (isEmpty && existing) {
        const { error: dErr } = await sb.from('residents').delete().eq('id', existing.id);
        if (dErr) throw new Error(dErr.message);
      } else if (!isEmpty && existing) {
        const { error: uErr } = await sb.from('residents').update({
          nom: rNom, cognoms: rCog, telefon: rTel, correu: rEmail
        }).eq('id', existing.id);
        if (uErr) throw new Error(uErr.message);
      } else if (!isEmpty) {
        const { error: iErr } = await sb.from('residents').insert({
          pis: payload.pis, nom: rNom, cognoms: rCog, telefon: rTel, correu: rEmail
        });
        if (iErr) throw new Error(iErr.message);
      }
    }

    clearProfileCache_();
    return { ok: true };
  },

  async syncDriveAll() {
    const prof = await getCurrentSessionProfile();
    if (!prof.isBoard) throw new Error('FORBIDDEN');
    return await triggerDriveSync(['all'], { background: false });
  }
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
