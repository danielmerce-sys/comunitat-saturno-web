// Accions de l'API (Supabase) — Serveis, administració de propietaris i sincronització amb Drive.
// Es carrega després de supabase-api.js, que defineix SUPABASE_ACTIONS i les funcions comunes.
// Partit de supabase-api.js sense canvis de lògica (auditoria fase 3).
Object.assign(SUPABASE_ACTIONS, {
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
    return callSyncDriveEdge_({ action: 'debt_reminder', pis: payload.pis, items: payload.items, total: payload.total, send: payload.send === true, force: payload.force === true });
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
});
