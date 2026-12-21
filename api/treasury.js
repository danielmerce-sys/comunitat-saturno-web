// Accions de l'API (Supabase) — Tresoreria: quotes, extractes del banc, moviments i derrames.
// Es carrega després de supabase-api.js, que defineix SUPABASE_ACTIONS i les funcions comunes.
// Partit de supabase-api.js sense canvis de lògica (auditoria fase 3).
Object.assign(SUPABASE_ACTIONS, {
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
});
