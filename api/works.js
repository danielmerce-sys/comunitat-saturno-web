// Accions de l'API (Supabase) — Obres i reparacions.
// Es carrega després de supabase-api.js, que defineix SUPABASE_ACTIONS i les funcions comunes.
// Partit de supabase-api.js sense canvis de lògica (auditoria fase 3).
Object.assign(SUPABASE_ACTIONS, {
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
});
