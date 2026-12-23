// Accions de l'API (Supabase) — Reunions, convocatòries, actes, temes pendents i seguiment.
// Es carrega després de supabase-api.js, que defineix SUPABASE_ACTIONS i les funcions comunes.
// Partit de supabase-api.js sense canvis de lògica (auditoria fase 3).
// Si fa poc que s'ha enviat un correu d'aquest tipus per a la reunió, llança EMAIL_RECENT
// (la pantalla demana confirmació i torna a cridar amb forceEmail). El servidor ho torna a comprovar.
async function assertNoRecentEmail_(kind, idReunio, force) {
  if (force) return;
  const r = await callSyncDriveEdge_({ action: 'email_recent', kind, idReunio });
  if (r && r.recent) throw new Error('EMAIL_RECENT');
}

Object.assign(SUPABASE_ACTIONS, {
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
          fix: Boolean(t.fix),
          // Un tema fix surt a totes les reunions: no s'enllaça a cap reunió concreta.
          idReunio: linkedMt && !t.fix ? linkedMt.idReunio : '',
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
    const forceEmail = typeof payload === 'object' && payload.forceEmail === true;
    // Abans de desar res: si ja s'ha enviat fa poc, es demana confirmació (EMAIL_RECENT).
    if (sendEmail) await assertNoRecentEmail_('convocatoria', idReunio, forceEmail);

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
      force: forceEmail,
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
      } catch (e) {
        throw new Error(e && e.message === 'EMAIL_RECENT' ? 'EMAIL_RECENT' : 'EMAIL_NOT_SENT');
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
    if (payload.approveImmediately && payload.sendEmail) {
      await assertNoRecentEmail_('acta', idReunio, payload.forceEmail === true);
    }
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

    // Vots d'un punt. Si hi ha el vot de cada pis (modo reunión) i quadra amb els totals, es posen els pisos
    // i el percentatge amb les quotes reals; si no, com abans (cada vot = 10 %).
    const votesLineHtml_ = (p) => {
      if (p.votsFavor == null && p.votsContra == null && p.abstencions == null) return '';
      const det = p.votsDetall || {};
      const pisosOf = (v) => Object.keys(det).filter(k => det[k] === v).sort();
      const fav = pisosOf('Favor'), con = pisosOf('Contra'), abs = pisosOf('Abstencio');
      const matches = Object.keys(det).length > 0 && fav.length === (p.votsFavor ?? 0) && con.length === (p.votsContra ?? 0) && abs.length === (p.abstencions ?? 0);
      const pct = (list, n) => matches
        ? formatQuota_(list.reduce((acc, pis) => acc + (quotaByPis_[pis] != null ? quotaByPis_[pis] : 10), 0))
        : String((n ?? 0) * 10);
      const line = `Vots: A favor ${p.votsFavor ?? 0} (${pct(fav, p.votsFavor)}% de les quotes) · En contra ${p.votsContra ?? 0} (${pct(con, p.votsContra)}%) · Abstencions ${p.abstencions ?? 0} (${pct(abs, p.abstencions)}%)`;
      const who = matches ? [
        fav.length ? `A favor: ${fav.join(', ')}` : '',
        con.length ? `En contra: ${con.join(', ')}` : '',
        abs.length ? `Abstenció: ${abs.join(', ')}` : ''
      ].filter(Boolean).join(' · ') : '';
      return `<p style="margin:4px 0;font-size:12px;color:#475569;">${escapeHtml(line)}${who ? `<br>Pisos — ${escapeHtml(who)}` : ''}</p>`;
    };

    const renderPtsSection = (title, list, emptyMsg) => {
      if (!list.length) return `<h3>${escapeHtml(title)} (0)</h3><p style="color:#64748b;"><em>${escapeHtml(emptyMsg)}</em></p>`;
      return `<h3>${escapeHtml(title)} (${list.length})</h3>` + list.map(p => `
        <div style="margin-bottom:12px;padding-bottom:8px;border-bottom:1px solid #e2e8f0;">
          <strong>${p.ordre}. ${escapeHtml(p.titol)}</strong>${p.afegitEnReunio ? ' <span style="font-size:11px;color:#0f766e;">(Punt afegit a la reunió)</span>' : ''}
          ${p.descripcio ? `<p style="margin:4px 0;color:#475569;">${escapeHtml(p.descripcio)}</p>` : ''}
          ${p.detallAcord ? `<p style="margin:4px 0;"><strong>Acord / Resolució:</strong> ${escapeHtml(p.detallAcord)}</p>` : ''}
          ${votesLineHtml_(p)}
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
    const forceEmail = payload.forceEmail === true;
    const publishActa = (withEmail) => callSyncDriveEdge_({
      action: 'publish_meeting_doc',
      kind: 'acta',
      idReunio,
      fileName: docTitle,
      htmlContent,
      sendEmail: withEmail,
      force: forceEmail,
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
      } catch (e) {
        throw new Error(e && e.message === 'EMAIL_RECENT' ? 'EMAIL_RECENT' : 'EMAIL_NOT_SENT');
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

  async approveActa(_token, idReunio, sendEmail = true, forceEmail = false) {
    return SUPABASE_ACTIONS.finalizeMeetingAndGenerateActa(_token, {
      idReunio,
      approveImmediately: true,
      sendEmail: Boolean(sendEmail),
      forceEmail: Boolean(forceEmail)
    });
  },

  // Modo reunión (móvil): lectura ligera (sin Drive) y cambios piso a piso guardados al momento.
  async getMeetingRoomLive(_token, idReunio) {
    const sb = getSupabase();
    const [reuns, punts, owners] = await Promise.all([
      sb.from('reunions').select('id_reunio,data,hora,lloc,tipus,estat,assistents_detall').eq('id_reunio', idReunio).then(r => must(r, 'reunions')),
      sb.from('punts_reunio').select('*').eq('id_reunio', idReunio).order('ordre', { ascending: true }).then(r => must(r, 'punts_reunio')),
      sb.from('propietaris').select('pis,nom,cognoms,actiu,al_corrent,quota_participacio').eq('actiu', true).order('pis').then(r => must(r, 'propietaris'))
    ]);
    const r = (reuns || []).find(x => x.id_reunio === idReunio);
    if (!r) throw new Error('MEETING_NOT_FOUND');
    return {
      ok: true,
      meeting: {
        idReunio: r.id_reunio,
        data: r.data,
        hora: r.hora,
        lloc: r.lloc,
        tipus: r.tipus,
        estat: r.estat,
        assistentsDetall: Array.isArray(r.assistents_detall) ? r.assistents_detall : [],
        punts: (punts || []).filter(p => p.id_reunio === idReunio).map(p => mapMeetingPoint_(p))
      },
      owners: (owners || []).map(o => ({
        pis: o.pis,
        nom: [o.nom, o.cognoms].filter(Boolean).join(' ').trim(),
        alCorrent: o.al_corrent !== false,
        quota: o.quota_participacio != null ? Number(o.quota_participacio) : 10
      }))
    };
  },

  async roomSetAttendance(_token, payload) {
    const { data, error } = await getSupabase().rpc('fl_room_set_attendance', {
      p_reunio: payload.idReunio, p_pis: payload.pis, p_estat: payload.estat, p_rep: payload.representatPer || ''
    });
    if (error) throw new Error(error.message);
    return { ok: true, assistentsDetall: Array.isArray(data) ? data : [] };
  },

  async roomSetVote(_token, payload) {
    const { data, error } = await getSupabase().rpc('fl_room_set_vote', {
      p_punt: payload.idPunt, p_pis: payload.pis, p_vot: payload.vot || null
    });
    if (error) throw new Error(error.message);
    return Object.assign({ ok: true }, data || {});
  },

  async roomSetDecision(_token, payload) {
    const { error } = await getSupabase().rpc('fl_room_set_decision', { p_punt: payload.idPunt, p_decisio: payload.decisio });
    if (error) throw new Error(error.message);
    return { ok: true };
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
    const sb = getSupabase();
    // Abans d'esborrar: quins temes i punts té, per no deixar restes (temes «Assignat» sense reunió, enllaços a documents).
    const { data: pts, error: pErr } = await sb.from('punts_reunio').select('id_punt,origen_tema_id,tema_id').eq('id_reunio', idReunio);
    if (pErr) throw new Error(pErr.message);
    // Primer la paperera de Drive (convocatòria i acta), mentre la reunió encara existeix i es pot comprovar que no està aprovada.
    // Si Drive falla, la reunió s'esborra igualment i s'avisa.
    let driveWarning = false;
    try {
      const res = await callSyncDriveEdge_({ action: 'trash_meeting_docs', idReunio });
      driveWarning = !!(res && res.skipped);
    } catch (e) {
      if (String(e && e.message).includes('ACTA_LOCKED')) throw e;
      driveWarning = true;
    }
    const { error } = await sb.from('reunions').delete().eq('id_reunio', idReunio);
    if (error) throw new Error(error.message);
    const topicIds = [...new Set((pts || []).map(p => p.tema_id || p.origen_tema_id).filter(Boolean))];
    const pointIds = (pts || []).map(p => p.id_punt);
    const cleanups = [
      sb.from('actuacions_documents').delete().eq('tipus_entitat', 'Reunio').eq('id_entitat', idReunio)
    ];
    if (pointIds.length) cleanups.push(sb.from('actuacions_documents').delete().eq('tipus_entitat', 'Punt_Reunio').in('id_entitat', pointIds));
    // La reunió ja no existeix: els seus temes tornen a «Obert» per a una altra convocatòria.
    if (topicIds.length) cleanups.push(sb.from('temes_pendents').update({ estat: 'Obert', reunio_id: null }).in('id', topicIds).in('estat', ['Seleccionat', 'Assignat', 'Resolt']));
    const results = await Promise.all(cleanups);
    const failed = results.find(r => r.error);
    if (failed) throw new Error(failed.error.message);
    _driveDocsCache = null;
    return { ok: true, driveWarning };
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
      prioritat: payload.prioritat || 'Mitjana',
      ...(payload.fix !== undefined ? { fix: Boolean(payload.fix) } : {})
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
});
