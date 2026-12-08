/*******************************************************************************
 * GARYNFURF · MOTOR DE PROCESOS & CONTROL SANITARIO COFEPRIS (v2.2)
 * Sub-vistas: Master Map (Mermaid) · Swimlanes (SVG) · Simulador Rutas · Jerarquía + Journey + VoBo
 ******************************************************************************/
(function () {
  if (typeof mermaid !== 'undefined') {
    mermaid.initialize({
      startOnLoad: false,
      securityLevel: 'loose',
      theme: 'dark',
      themeVariables: {
        fontFamily: 'Montserrat, sans-serif',
        primaryColor: '#1a1624',
        primaryTextColor: '#eee7d8',
        primaryBorderColor: '#b81d2c',
        lineColor: '#c9a66b',
        secondaryColor: '#141119',
        tertiaryColor: '#0d0b10'
      },
      flowchart: { htmlLabels: true, curve: 'stepBefore' }
    });
  }

  let STATE = {
    directorio: [],
    pasos: [],
    raci: [],
    excepciones: [],
    docsMap: {},
    agentes: [],
    isAdmin: false,
    onSaveVoBo: null
  };

  let mmScale = 1, mmX = 0, mmY = 0, mmDrag = false, mmStartX = 0, mmStartY = 0;
  let swimScale = 1;
  let SIM = { path: [], cur: null, proc: null };

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const trim = s => String(s == null ? '' : s).trim();
  const isCrit = p => ['si', 'sí', 's', 'yes', 'true', '1'].includes(trim(p.Punto_Control_Critico).toLowerCase());
  const bySeq = (a, b) => (Number(a.Orden_Secuencia) || 0) - (Number(b.Orden_Secuencia) || 0);
  const splitList = s => trim(s).split(/[|,;]+/).map(x => trim(x)).filter(Boolean);

  function extractPhaseNum(str) {
    const m = String(str || '').toUpperCase().match(/FASE\s*(\d+)/);
    return m ? parseInt(m[1], 10) : 99;
  }

  function shapeType(p) {
    const t = trim(p.Tipo_Ejecucion_Logica).toLowerCase();
    if (t.includes('decisi') || t.includes('xor')) return 'decision';
    if (t.includes('paralelo')) return 'paralelo';
    return 'normal';
  }

  function resolveDoc(code) {
    const c = trim(code);
    if (!c) return '';
    const title = STATE.docsMap[c.toUpperCase()] || STATE.docsMap[c];
    return title ? `${c} · ${title}` : c;
  }

  function getStepRaci(stepId, procId) {
    let list = STATE.raci.filter(r => trim(r.ID_Proceso) === trim(procId) && trim(r.ID_Paso) === trim(stepId));
    if (!list.length) list = STATE.raci.filter(r => trim(r.ID_Proceso) === trim(procId) && !trim(r.ID_Paso));
    const out = { R: [], A: [], C: [], I: [] };
    list.forEach(r => {
      const l = trim(r.Clasificacion_RACI).charAt(0).toUpperCase();
      if (out[l]) {
        out[l].push({
          idActor: trim(r.ID_Actor),
          actor: trim(r.Nombre_Actor || r.Nombre_Persona || r.ID_Actor),
          pos: trim(r.Nombre_Posicion),
          area: trim(r.Nombre_Area) || 'Dirección'
        });
      }
    });
    return out;
  }

  function getStepPrimaryArea(stepId, procId) {
    const r = getStepRaci(stepId, procId);
    if (r.R.length && r.R[0].area) return r.R[0].area;
    if (r.A.length && r.A[0].area) return r.A[0].area;
    return 'Dirección y Arte en Piel';
  }

  function getStepPrimaryActor(stepId, procId) {
    const r = getStepRaci(stepId, procId);
    if (r.R.length) return r.R[0].actor;
    if (r.A.length) return r.A[0].actor;
    return 'Aideé (GarynFurf)';
  }

  function normVoBo(raw) {
    const s = trim(raw).toLowerCase();
    if (s.includes('aprob')) return 'Aprobado';
    if (s.includes('observ')) return 'Con Observaciones';
    return 'Pendiente';
  }

  function voboBadge(status) {
    const st = normVoBo(status);
    if (st === 'Aprobado') return '<span class="badge badge-ok">✓ Aprobado</span>';
    if (st === 'Con Observaciones') return '<span class="badge badge-warn">💬 Observaciones</span>';
    return '<span class="badge badge-muted">⏳ Pendiente</span>';
  }

  function getStepVoBo(procId, stepId) {
    const pid = trim(procId), sid = trim(stepId);
    const pObj = sid ? STATE.pasos.find(p => trim(p.ID_Proceso) === pid && trim(p.ID_Paso) === sid) : null;
    const rows = sid
      ? STATE.raci.filter(r => trim(r.ID_Proceso) === pid && trim(r.ID_Paso) === sid)
      : STATE.raci.filter(r => trim(r.ID_Proceso) === pid && !trim(r.ID_Paso));

    let st = (pObj && pObj.Estado_VoBo_Paso) || '';
    if (!st && rows.length) {
      if (rows.some(r => normVoBo(r.Estado_VoBo) === 'Con Observaciones')) st = 'Con Observaciones';
      else if (rows.every(r => normVoBo(r.Estado_VoBo) === 'Aprobado')) st = 'Aprobado';
      else st = 'Pendiente';
    }
    const notes = new Set();
    if (pObj && trim(pObj.Comentarios_Paso)) trim(pObj.Comentarios_Paso).split(' | ').forEach(x => x && notes.add(x));
    rows.forEach(r => { if (trim(r.Observaciones_VoBo)) trim(r.Observaciones_VoBo).split(' | ').forEach(x => x && notes.add(x)); });
    return { status: normVoBo(st), notes: [...notes] };
  }

  // ── Init & Subtabs ────────────────────────────────────────────────────────
  function init(payload, opts) {
    const pr = payload.procesos || {};
    STATE.directorio = (pr.directorio || []).filter(d => d.ID_Proceso);
    STATE.pasos = (pr.pasos || []).filter(p => p.ID_Paso && p.ID_Proceso);
    STATE.raci = (pr.raci || []).filter(r => r.ID_Proceso);
    STATE.excepciones = (pr.excepciones || []).filter(e => e.ID_Excepcion);
    STATE.docsMap = payload.docsMap || {};
    STATE.agentes = payload.agentes || [];
    STATE.isAdmin = Boolean(opts && opts.isAdmin);
    STATE.onSaveVoBo = (opts && opts.onSaveVoBo) || null;

    // Top badges
    const nCrit = STATE.pasos.filter(isCrit).length;
    const pills = document.getElementById('procStatsPills');
    if (pills) {
      pills.innerHTML = `
        <span class="badge badge-info">${STATE.directorio.length} Procesos</span>
        <span class="badge badge-gold">${STATE.pasos.length} Pasos</span>
        <span class="badge badge-scarlett">⚠ ${nCrit} COFEPRIS / Legal</span>
        <span class="badge badge-ok">${STATE.raci.length} RACI</span>
        <span class="badge badge-warn">${STATE.excepciones.length} Excepciones</span>
      `;
    }

    populateSelectors();
    bindSubtabs();
    initMasterPanZoom();
    renderMasterMap();
    renderSwimlane();
    renderSim();
    renderJerarquia();
    renderJourney();
  }

  function populateSelectors() {
    // Master Map Area filter
    const mmArea = document.getElementById('mmFilterArea');
    const areas = [...new Set(STATE.directorio.map(d => trim(d.Nombre_Estructura_Owner)).filter(Boolean))].sort();
    mmArea.innerHTML = '<option value="">Todas las áreas</option>' + areas.map(a => `<option value="${esc(a)}">${esc(a)}</option>`).join('');
    if (!mmArea.dataset.bound) {
      mmArea.addEventListener('change', renderMasterMap);
      document.getElementById('mmFilterCrit').addEventListener('change', renderMasterMap);
      mmArea.dataset.bound = '1';
    }

    // Swimlane & Simulator process selectors (microprocesses with steps first)
    const conPasos = STATE.directorio.filter(d => STATE.pasos.some(p => trim(p.ID_Proceso) === trim(d.ID_Proceso)));
    const optsHtml = conPasos.map(d => {
      const cnt = STATE.pasos.filter(p => trim(p.ID_Proceso) === trim(d.ID_Proceso)).length;
      const cr = STATE.pasos.filter(p => trim(p.ID_Proceso) === trim(d.ID_Proceso) && isCrit(p)).length;
      return `<option value="${esc(d.ID_Proceso)}">${esc(d.ID_Proceso)} · ${esc(d.Nombre_Proceso)} (${cnt} pasos${cr ? ' · ⚠ ' + cr : ''})</option>`;
    }).join('');

    const swimSel = document.getElementById('swimProcSel');
    const simSel = document.getElementById('simProcSel');
    swimSel.innerHTML = optsHtml;
    simSel.innerHTML = optsHtml;

    if (!swimSel.dataset.bound) {
      swimSel.addEventListener('change', renderSwimlane);
      document.getElementById('swimModeSel').addEventListener('change', renderSwimlane);
      swimSel.dataset.bound = '1';
    }
    if (!simSel.dataset.bound) {
      simSel.addEventListener('change', () => { SIM = { path: [], cur: null, proc: null }; renderSim(); });
      simSel.dataset.bound = '1';
    }

    // Journey Actor selector
    const jSel = document.getElementById('journeyActorSel');
    const actorsMap = new Map();
    STATE.raci.forEach(r => {
      const n = trim(r.Nombre_Actor || r.Nombre_Persona || r.ID_Actor);
      if (!n) return;
      actorsMap.set(n, (actorsMap.get(n) || 0) + 1);
    });
    const sortedActors = [...actorsMap.entries()].sort((a, b) => b[1] - a[1]);
    jSel.innerHTML = sortedActors.map(([name, cnt]) => `<option value="${esc(name)}">${esc(name)} (${cnt})</option>`).join('');
    if (!jSel.dataset.bound) {
      jSel.addEventListener('change', renderJourney);
      document.getElementById('journeyRaciSel').addEventListener('change', renderJourney);
      document.getElementById('jerSearch').addEventListener('input', renderJerarquia);
      jSel.dataset.bound = '1';
    }
  }

  function bindSubtabs() {
    document.querySelectorAll('.subtab-btn').forEach(btn => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = '1';
      btn.addEventListener('click', () => {
        switchSubtab(btn.dataset.ptab);
      });
    });
  }

  function switchSubtab(ptab) {
    closeDrawer();
    document.querySelectorAll('.subtab-btn').forEach(b => b.classList.toggle('active', b.dataset.ptab === ptab));
    ['master', 'swim', 'sim', 'jer'].forEach(t => {
      const el = document.getElementById('ptab-' + t);
      if (el) el.classList.toggle('hidden', t !== ptab);
    });
    if (ptab === 'master') renderMasterMap();
    if (ptab === 'swim') requestAnimationFrame(renderSwimlane);
    if (ptab === 'sim') renderSim();
    if (ptab === 'jer') { renderJerarquia(); renderJourney(); }
  }

  // ── SUB-VISTA A · MASTER MAP (MERMAID) ────────────────────────────────────
  function initMasterPanZoom() {
    const canvas = document.getElementById('mmCanvas');
    const inner = document.getElementById('mmInner');
    if (!canvas || !inner || canvas.dataset.bound) return;
    canvas.dataset.bound = '1';
    canvas.addEventListener('mousedown', e => { mmDrag = true; mmStartX = e.clientX - mmX; mmStartY = e.clientY - mmY; canvas.style.cursor = 'grabbing'; });
    window.addEventListener('mousemove', e => { if (!mmDrag) return; mmX = e.clientX - mmStartX; mmY = e.clientY - mmStartY; inner.style.transform = `translate(${mmX}px,${mmY}px) scale(${mmScale})`; });
    window.addEventListener('mouseup', () => { mmDrag = false; canvas.style.cursor = 'grab'; });
  }

  function masterZoom(delta) {
    const inner = document.getElementById('mmInner');
    if (!inner) return;
    if (delta === 'reset') { mmScale = 1; mmX = 0; mmY = 0; }
    else { mmScale = Math.min(Math.max(mmScale + delta, 0.4), 3); }
    inner.style.transform = `translate(${mmX}px,${mmY}px) scale(${mmScale})`;
    document.getElementById('mmZoomLabel').textContent = Math.round(mmScale * 100) + '%';
  }

  function renderMasterMap() {
    const target = document.getElementById('mmSvg');
    if (!target || typeof mermaid === 'undefined') return;

    const fArea = document.getElementById('mmFilterArea')?.value || '';
    const fCrit = document.getElementById('mmFilterCrit')?.value || '';

    const data = STATE.directorio.filter(d => {
      if (fArea && trim(d.Nombre_Estructura_Owner) !== fArea) return false;
      if (fCrit === 'si' && !STATE.pasos.some(p => trim(p.ID_Proceso) === trim(d.ID_Proceso) && isCrit(p))) return false;
      return true;
    });

    if (!data.length) {
      target.innerHTML = '<div style="color:var(--silver);padding:20px;">Sin procesos que coincidan con el filtro.</div>';
      return;
    }

    const mSafe = t => String(t ?? '').replace(/["<>&#\[\](){}|;`]/g, ' ').replace(/\s+/g, ' ').trim();
    const sId = id => 'P_' + String(id).replace(/[^a-zA-Z0-9]/g, '_');

    const byPhase = {};
    data.forEach(d => {
      const f = trim(d.Fase_Cadena_Valor) || 'Fase General';
      if (!byPhase[f]) byPhase[f] = [];
      byPhase[f].push(d);
    });
    const phases = Object.keys(byPhase).sort((a, b) => extractPhaseNum(a) - extractPhaseNum(b));

    let code = 'flowchart LR\n';
    code += 'classDef macro fill:#25141d,stroke:#c9a66b,stroke-width:2.5px,color:#eee7d8;\n';
    code += 'classDef micro fill:#16131f,stroke:#64748b,stroke-width:1.8px,color:#eee7d8;\n';
    code += 'classDef crit fill:#450d16,stroke:#e11d48,stroke-width:2.5px,color:#ffe4e6;\n';

    phases.forEach((ph, idx) => {
      code += `subgraph PH${idx} ["${mSafe(ph)}"]\n  direction TB\n`;
      code += `  style PH${idx} fill:#100e16,stroke:#2d2738,color:#c9a66b\n`;
      byPhase[ph].forEach(d => {
        const nid = sId(d.ID_Proceso);
        const hasCrit = STATE.pasos.some(p => trim(p.ID_Proceso) === trim(d.ID_Proceso) && isCrit(p));
        const isMacro = trim(d.Nivel_Jerarquico).includes('Nivel 1');
        const cls = hasCrit ? 'crit' : (isMacro ? 'macro' : 'micro');
        const icon = hasCrit ? '⚠' : (isMacro ? '🏛' : '⚙');
        const lbl = `${icon} <b>${mSafe(d.ID_Proceso)}</b><br/>${mSafe(d.Nombre_Proceso).slice(0, 40)}<br/><small>${mSafe(d.Nombre_Estructura_Owner)}</small>`;
        code += `  ${nid}["${lbl}"]:::${cls}\n`;
        code += `  click ${nid} call window.__gfOpenDrawer("${mSafe(d.ID_Proceso)}")\n`;
      });
      code += 'end\n';
    });

    data.forEach(d => {
      const from = sId(d.ID_Proceso);
      splitList(d.ID_Proceso_Siguiente).forEach(nx => {
        if (nx.toUpperCase() !== 'FIN' && data.some(x => trim(x.ID_Proceso) === nx)) {
          code += `${from} --> ${sId(nx)}\n`;
        }
      });
    });

    mermaid.render('gf-mm-' + Date.now(), code).then(({ svg, bindFunctions }) => {
      target.innerHTML = svg;
      if (bindFunctions) bindFunctions(target);
      // Fallback click listener on nodes
      target.querySelectorAll('.node').forEach(nodeEl => {
        nodeEl.style.cursor = 'pointer';
        nodeEl.addEventListener('click', () => {
          const match = data.find(d => nodeEl.id && nodeEl.id.includes(sId(d.ID_Proceso)));
          if (match) openDrawer(match.ID_Proceso);
        });
      });
    }).catch(err => {
      target.innerHTML = '<div class="alert">Error renderizando Mermaid: ' + esc(err.message) + '</div>';
    });
  }

  function openDrawer(procId) {
    const p = STATE.directorio.find(d => trim(d.ID_Proceso) === trim(procId));
    if (!p) return;
    const steps = STATE.pasos.filter(x => trim(x.ID_Proceso) === trim(procId)).sort(bySeq);
    const exc = STATE.excepciones.filter(e => trim(e.ID_Proceso) === trim(procId));

    document.getElementById('procDrawerHead').innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;">
        <div>
          <span class="badge badge-gold">${esc(p.ID_Proceso)} · ${esc(p.Nivel_Jerarquico)}</span>
          <h3 style="font-family:var(--font-display);font-size:22px;margin-top:6px;">${esc(p.Nombre_Proceso)}</h3>
          <div style="font-size:11px;color:var(--silver);margin-top:4px;">Owner: ${esc(p.Nombre_Owner)} · ${esc(p.Nombre_Estructura_Owner)}</div>
        </div>
        <button class="btn btn-ghost btn-xs" onclick="window.GFProc.closeDrawer()">✕</button>
      </div>
    `;

    document.getElementById('procDrawerBody').innerHTML = `
      <div style="display:flex;gap:8px;margin-bottom:14px;flex-wrap:wrap;">
        <span class="badge badge-info">${steps.length} Pasos</span>
        <span class="badge badge-scarlett">⚠ ${steps.filter(isCrit).length} COFEPRIS/Legal</span>
        <span class="badge badge-warn">${exc.length} Excepciones</span>
      </div>
      ${steps.length ? steps.map(s => `
        <div style="padding:10px;background:#0d0b10;border:1px solid ${isCrit(s) ? 'var(--scarlett-bright)' : 'var(--ink-border)'};border-radius:4px;margin-bottom:8px;">
          <div style="display:flex;justify-content:space-between;font-size:10.5px;margin-bottom:4px;">
            <strong class="mono" style="color:var(--arcane-gold);">#${esc(s.Orden_Secuencia)} · ${esc(s.ID_Paso)}</strong>
            ${isCrit(s) ? '<span class="badge badge-scarlett">⚠ COFEPRIS</span>' : ''}
          </div>
          <div style="font-size:12px;color:var(--bone);font-weight:600;">${esc(s.Nombre_Paso)}</div>
          <div style="font-size:10.5px;color:var(--silver-muted);margin-top:4px;">Sig: <span class="mono">${esc(s.ID_Sucesora)}</span></div>
        </div>
      `).join('') : '<p style="font-size:12px;color:var(--silver);">Macroproceso consolidado: revisa sus microprocesos hijos en Swimlanes.</p>'}
    `;

    const hasSteps = steps.length > 0;
    const bSwim = document.getElementById('drawerBtnSwim');
    const bSim = document.getElementById('drawerBtnSim');
    bSwim.disabled = !hasSteps;
    bSim.disabled = !hasSteps;
    bSwim.onclick = () => { document.getElementById('swimProcSel').value = p.ID_Proceso; switchSubtab('swim'); };
    bSim.onclick = () => { document.getElementById('simProcSel').value = p.ID_Proceso; SIM = { path: [], cur: null, proc: null }; switchSubtab('sim'); };

    document.getElementById('procDrawer').classList.remove('hidden');
  }

  function closeDrawer() {
    const d = document.getElementById('procDrawer');
    if (d) d.classList.add('hidden');
  }
  window.__gfOpenDrawer = openDrawer;

  // ── SUB-VISTA B · SWIMLANES + SVG CONNECTORS ──────────────────────────────
  function swimZoom(delta) {
    const inner = document.getElementById('swimInner');
    if (!inner) return;
    swimScale = delta === 'reset' ? 1 : Math.min(Math.max(swimScale + delta, 0.5), 1.8);
    inner.style.transform = `scale(${swimScale})`;
  }

  function renderSwimlane() {
    const procId = document.getElementById('swimProcSel')?.value;
    const mode = document.getElementById('swimModeSel')?.value || 'area';
    const grid = document.getElementById('swimGrid');
    if (!procId || !grid) return;

    const pasos = STATE.pasos.filter(p => trim(p.ID_Proceso) === trim(procId)).sort(bySeq);
    if (!pasos.length) {
      grid.innerHTML = '<div style="padding:20px;color:var(--silver);">Sin pasos mapeados.</div>';
      return;
    }

    const rowResolver = p => mode === 'actor' ? getStepPrimaryActor(p.ID_Paso, p.ID_Proceso) : getStepPrimaryArea(p.ID_Paso, p.ID_Proceso);
    const rows = [...new Set(pasos.map(rowResolver))];

    const faseOrder = {};
    pasos.forEach(p => {
      const f = trim(p.Fase_del_Proceso) || 'Fase 1';
      faseOrder[f] = Math.min(faseOrder[f] ?? 999, Number(p.Orden_Secuencia) || 999);
    });
    const fases = Object.keys(faseOrder).sort((a, b) => extractPhaseNum(a) - extractPhaseNum(b) || faseOrder[a] - faseOrder[b]);

    const matrix = {};
    rows.forEach(r => { matrix[r] = {}; fases.forEach(f => { matrix[r][f] = []; }); });
    pasos.forEach(p => {
      const r = rowResolver(p), f = trim(p.Fase_del_Proceso) || 'Fase 1';
      if (matrix[r] && matrix[r][f]) matrix[r][f].push(p);
    });

    grid.innerHTML = '';
    grid.style.gridTemplateColumns = `205px repeat(${fases.length}, 280px)`;

    const corner = document.createElement('div');
    corner.className = 'bpmn-corner';
    corner.textContent = mode === 'actor' ? '🤖 Actor / Agente IA' : '🏢 Área Funcional';
    grid.appendChild(corner);

    fases.forEach(f => {
      const ph = document.createElement('div');
      ph.className = 'bpmn-phase';
      ph.textContent = f;
      grid.appendChild(ph);
    });

    const nodeMap = {};
    rows.forEach(rowName => {
      const lane = document.createElement('div');
      lane.className = 'bpmn-lane';
      lane.textContent = rowName;
      grid.appendChild(lane);

      fases.forEach((fase, fIdx) => {
        const cell = document.createElement('div');
        cell.className = 'bpmn-cell' + (fIdx % 2 === 1 ? ' alt' : '');
        (matrix[rowName][fase] || []).sort(bySeq).forEach(p => {
          const card = document.createElement('div');
          const st = shapeType(p);
          card.className = 'swim-node' + (isCrit(p) ? ' critical' : (st === 'decision' ? ' decision' : ''));
          const raci = getStepRaci(p.ID_Paso, p.ID_Proceso);
          const mkRaci = (l, arr) => !arr.length ? '' : `<div style="display:flex;align-items:center;gap:5px;font-size:10px;margin-top:3px;"><span class="raci-dot raci-${l}">${l}</span><span style="color:var(--silver);">${esc(arr.map(x => x.actor).join(', '))}</span></div>`;

          card.innerHTML = `
            <span class="seq-pill">${esc(p.Orden_Secuencia)}</span>
            <div class="mono" style="font-size:10px;color:var(--arcane-gold);font-weight:800;margin-left:8px;">${esc(p.ID_Paso)}</div>
            <div style="font-weight:700;color:var(--bone);margin:4px 0 6px;font-size:11.5px;">${esc(p.Nombre_Paso)}</div>
            ${p.Sistema_Herramienta ? `<div style="font-size:9.5px;color:#7dd3fc;background:rgba(56,189,248,0.1);padding:2px 6px;border-radius:3px;display:inline-block;margin-bottom:5px;">⚙ ${esc(p.Sistema_Herramienta)}</div>` : ''}
            <div style="border-top:1px dashed var(--ink-border);padding-top:5px;margin-top:4px;">
              ${mkRaci('R', raci.R)}${mkRaci('A', raci.A)}${mkRaci('C', raci.C)}${mkRaci('I', raci.I)}
            </div>
          `;
          cell.appendChild(card);
          nodeMap[p.ID_Paso] = card;
        });
        grid.appendChild(cell);
      });
    });

    // Draw orthogonal SVG arrows
    requestAnimationFrame(() => requestAnimationFrame(() => drawSwimSvg(nodeMap, pasos)));

    // Render detail table below
    const tbl = document.getElementById('tblSwimDetail');
    tbl.innerHTML = `
      <thead>
        <tr><th>#</th><th>ID Paso</th><th>Descripción</th><th>Tipo</th><th>Sistema / Doc</th><th>Tiempo</th><th>R</th><th>A</th><th>C / I</th></tr>
      </thead>
      <tbody>
        ${pasos.map(p => {
          const r = getStepRaci(p.ID_Paso, p.ID_Proceso);
          const ci = [...r.C.map(x => 'C: ' + x.actor), ...r.I.map(x => 'I: ' + x.actor)].join('<br/>') || '—';
          return `<tr>
            <td class="mono">${esc(p.Orden_Secuencia)}</td>
            <td class="mono" style="color:var(--arcane-gold);font-weight:700;">${esc(p.ID_Paso)}${isCrit(p) ? '<br/><span class="badge badge-scarlett">⚠ COFEPRIS</span>' : ''}</td>
            <td><strong>${esc(p.Nombre_Paso)}</strong><br/><small style="color:var(--silver-muted);">Out: ${esc(p.Entregable_Output || '—')}</small></td>
            <td>${esc(p.Tipo_Ejecucion_Logica)}</td>
            <td>${esc(p.Sistema_Herramienta || '—')}</td>
            <td class="mono">${esc(p.Duracion_Hrs_Mapeados || 0)} hrs</td>
            <td style="color:#6ee7b7;">${esc(r.R.map(x => x.actor).join(', ') || '—')}</td>
            <td style="color:#fcd34d;">${esc(r.A.map(x => x.actor).join(', ') || '—')}</td>
            <td>${ci}</td>
          </tr>`;
        }).join('')}
      </tbody>
    `;
  }

  function drawSwimSvg(nodeMap, pasos) {
    const svg = document.getElementById('swimSvg');
    const inner = document.getElementById('swimInner');
    if (!svg || !inner) return;
    const rect = inner.getBoundingClientRect();
    const W = inner.scrollWidth, H = inner.scrollHeight;
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);

    let paths = '';
    pasos.forEach((p, idx) => {
      const fromEl = nodeMap[p.ID_Paso];
      if (!fromEl) return;
      splitList(p.ID_Sucesora).forEach((tok, sIdx) => {
        let lbl = '', tgt = tok;
        if (tok.includes(':')) { const sp = tok.split(':'); lbl = trim(sp[0]); tgt = trim(sp[1]); }
        if (!tgt || tgt.toUpperCase() === 'FIN') return;
        const toEl = nodeMap[tgt];
        if (!toEl) return;

        const fr = fromEl.getBoundingClientRect(), tr = toEl.getBoundingClientRect();
        const fx = (fr.right - rect.left) / swimScale, fy = (fr.top + fr.height / 2 - rect.top) / swimScale;
        const tx = (tr.left - rect.left) / swimScale, ty = (tr.top + tr.height / 2 - rect.top) / swimScale;
        const off = 14 + (idx % 4) * 6 + sIdx * 5;

        let d = '';
        if (tx > fx + 20) {
          const mx = fx + (tx - fx) / 2;
          d = `M ${fx} ${fy} L ${mx} ${fy} L ${mx} ${ty} L ${tx} ${ty}`;
        } else {
          const dropY = (fr.bottom - rect.top) / swimScale + off;
          d = `M ${fx} ${fy} L ${fx + 14} ${fy} L ${fx + 14} ${dropY} L ${tx - 14} ${dropY} L ${tx - 14} ${ty} L ${tx} ${ty}`;
        }
        paths += `<path class="route-line" d="${d}" marker-end="url(#gf-arr)" />`;
        if (lbl) paths += `<text x="${fx + 6}" y="${fy - 5}" fill="#7dd3fc" font-size="9.5" font-weight="800">${esc(lbl)}</text>`;
      });
    });

    svg.innerHTML = `<defs><marker id="gf-arr" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><polygon points="0 0, 8 4, 0 8" fill="#c9a66b"/></marker></defs>${paths}`;
  }

  // ── SUB-VISTA C · SIMULADOR RUTAS & EXCEPCIONES ───────────────────────────
  function renderSim() {
    const procId = document.getElementById('simProcSel')?.value;
    const cont = document.getElementById('simCards');
    if (!procId || !cont) return;

    const pasos = STATE.pasos.filter(p => trim(p.ID_Proceso) === trim(procId)).sort(bySeq);
    const exceps = STATE.excepciones.filter(e => trim(e.ID_Proceso) === trim(procId));
    const running = SIM.path.length > 0 && SIM.proc === procId;

    document.getElementById('btnSimStart').classList.toggle('hidden', running);
    document.getElementById('btnSimReset').classList.toggle('hidden', !running);

    const trEl = document.getElementById('simTrace');
    trEl.classList.toggle('hidden', !running);
    if (running) {
      trEl.innerHTML = '<strong style="color:var(--arcane-gold);">TRAZA:</strong> ' + SIM.path.map(x => `<span class="badge badge-muted">${esc(x)}</span>`).join(' → ');
    }

    cont.innerHTML = pasos.map(p => {
      const isAct = running && SIM.cur === p.ID_Paso;
      const isDim = running && !isAct;
      const st = shapeType(p);
      const rutas = splitList(p.ID_Sucesora).map(r => {
        const i = r.indexOf(':');
        return i > 0 ? { lbl: trim(r.slice(0, i)), tgt: trim(r.slice(i + 1)) } : { lbl: 'Continuar', tgt: r };
      });
      if (!rutas.length) rutas.push({ lbl: 'Finalizar', tgt: 'FIN' });
      const excP = exceps.filter(e => trim(e.ID_Paso_Detonante) === trim(p.ID_Paso));

      return `
        <div class="sim-card ${isCrit(p) ? 'critical' : st === 'decision' ? 'decision' : ''} ${isAct ? 'active' : ''} ${isDim ? 'dim' : ''}">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap;">
            <span class="mono" style="font-size:11px;color:var(--arcane-gold);font-weight:800;">#${esc(p.Orden_Secuencia)} · ${esc(p.ID_Paso)} · ${esc(p.Fase_del_Proceso)}</span>
            <div style="display:flex;gap:6px;">
              ${isCrit(p) ? '<span class="badge badge-scarlett">⚠ COFEPRIS / LEGAL</span>' : ''}
              ${st === 'decision' ? '<span class="badge badge-info">🔷 Decisión XOR</span>' : ''}
            </div>
          </div>
          <div style="font-size:13.5px;font-weight:700;color:var(--bone);margin-bottom:6px;">${esc(p.Nombre_Paso)}</div>
          <div style="font-size:11.5px;color:var(--silver);">
            <strong>Sistema/Doc:</strong> ${esc(p.Sistema_Herramienta || '—')} · <strong>Entregable:</strong> ${esc(p.Entregable_Output || '—')}
          </div>
          ${isAct ? `
            <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
              ${rutas.map(r => `<button class="btn ${r.tgt.toUpperCase() === 'FIN' ? 'btn-gold' : 'btn-scarlett'} btn-xs" onclick="window.GFProc.stepSim('${esc(r.tgt)}')">${r.tgt.toUpperCase() === 'FIN' ? '🏁' : '👉'} ${esc(r.lbl)} (${esc(r.tgt)})</button>`).join('')}
            </div>
          ` : ''}
          ${excP.map(e => `
            <div class="alert" style="margin-top:10px;margin-bottom:0;">
              <strong>⚠️ EXCEPCIÓN ${esc(e.ID_Excepcion)} (${esc(e.Tipo_Excepcion)} · ${esc(e.Regla_RES_Vinculada)}):</strong> ${esc(e.Criterio_Detonante)}<br/>
              <span style="color:var(--bone);">▶ Ruta Alterna: ${esc(e.Ruta_Alterna)} (Escala a: ${esc(e.Actor_Escalacion)})</span>
            </div>
          `).join('')}
        </div>
      `;
    }).join('');
  }

  function startSim() {
    const procId = document.getElementById('simProcSel').value;
    const first = STATE.pasos.filter(p => trim(p.ID_Proceso) === trim(procId)).sort(bySeq)[0];
    if (!first) return;
    document.getElementById('simBanner').classList.add('hidden');
    SIM = { proc: procId, path: [first.ID_Paso], cur: first.ID_Paso };
    renderSim();
  }

  function stepSim(target) {
    const b = document.getElementById('simBanner');
    b.classList.add('hidden');
    if (String(target).toUpperCase() === 'FIN') {
      SIM.path.push('🏁 FIN');
      SIM.cur = null;
      b.className = 'alert alert-ok';
      b.innerHTML = `🏁 <strong>Fin del proceso ${esc(SIM.proc)}</strong>. Todos los controles recorridos con éxito.`;
      b.classList.remove('hidden');
      renderSim();
      return;
    }
    const repeated = SIM.path.includes(target);
    SIM.path.push(target);
    SIM.cur = target;
    if (repeated) {
      b.className = 'alert alert-warn';
      b.innerHTML = `🔁 Bucle detectado al regresar a <strong>${esc(target)}</strong> (ej. ciclo de ajustes de diseño).`;
      b.classList.remove('hidden');
    }
    renderSim();
  }

  function resetSim() {
    SIM = { path: [], cur: null, proc: null };
    document.getElementById('simBanner').classList.add('hidden');
    renderSim();
  }

  // ── SUB-VISTA D · JERARQUÍA + VoBo EN LÍNEA + JOURNEY ACTOR IA ────────────
  function renderJerarquia() {
    const cont = document.getElementById('jerTree');
    if (!cont) return;
    const q = trim(document.getElementById('jerSearch')?.value).toLowerCase();

    const procs = STATE.directorio.filter(d => {
      if (!q) return true;
      const steps = STATE.pasos.filter(p => trim(p.ID_Proceso) === trim(d.ID_Proceso));
      const blob = [d.ID_Proceso, d.Nombre_Proceso, d.Nombre_Owner, d['Documento de Referencia']]
        .concat(steps.map(s => `${s.ID_Paso} ${s.Nombre_Paso} ${s.Sistema_Herramienta}`)).join(' ').toLowerCase();
      return blob.includes(q);
    });

    cont.innerHTML = procs.map(d => {
      const pid = trim(d.ID_Proceso);
      const steps = STATE.pasos.filter(p => trim(p.ID_Proceso) === pid).sort(bySeq);
      const docs = splitList(d['Documento de Referencia']).map(resolveDoc);
      const isMacro = trim(d.Nivel_Jerarquico).includes('Nivel 1');

      return `
        <div class="card" style="margin-bottom:12px;margin-left:${isMacro ? 0 : 18}px;padding:14px 16px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <div>
              <span class="badge ${isMacro ? 'badge-gold' : 'badge-info'}">${esc(pid)}</span>
              <strong style="margin-left:6px;font-size:13.5px;color:var(--bone);">${esc(d.Nombre_Proceso)}</strong>
              <div style="font-size:11px;color:var(--silver);margin-top:3px;">
                Owner: ${esc(d.Nombre_Owner)} · ⏱ ${esc(d.Hrs_Totales_Pasos || 0)} hrs · ${steps.length} pasos
              </div>
              ${docs.length ? `<div style="margin-top:5px;display:flex;gap:5px;flex-wrap:wrap;">${docs.map(dc => `<span class="badge badge-muted">📘 ${esc(dc)}</span>`).join('')}</div>` : ''}
            </div>
            ${steps.length ? `<button class="btn btn-ghost btn-xs" onclick="document.getElementById('jpanel-${esc(pid)}').classList.toggle('hidden')">📋 Ver Pasos &amp; VoBo</button>` : ''}
          </div>

          ${steps.length ? `
            <div id="jpanel-${esc(pid)}" class="${q ? '' : 'hidden'}" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--ink-border);">
              ${steps.map(s => {
                const sid = trim(s.ID_Paso);
                const vb = getStepVoBo(pid, sid);
                const uid = `vb_${pid}_${sid}`.replace(/[^a-zA-Z0-9_]/g, '_');
                return `
                  <div style="padding:10px;background:#0a090e;border:1px solid ${isCrit(s) ? 'rgba(225,29,72,0.55)' : 'var(--ink-border)'};border-radius:4px;margin-bottom:8px;">
                    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;margin-bottom:6px;">
                      <div>
                        <strong class="mono" style="color:var(--arcane-gold);font-size:11px;">${esc(sid)}</strong>
                        <span style="font-size:12px;font-weight:700;margin-left:6px;">${esc(s.Nombre_Paso)}</span>
                        ${isCrit(s) ? '<span class="badge badge-scarlett" style="margin-left:6px;">⚠ COFEPRIS</span>' : ''}
                      </div>
                      <span id="${uid}-badge">${voboBadge(vb.status)}</span>
                    </div>
                    <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
                      <select id="${uid}-est" class="gf-select" style="width:155px;padding:5px 8px;font-size:11px;">
                        <option value="Pendiente" ${vb.status === 'Pendiente' ? 'selected' : ''}>⏳ Pendiente</option>
                        <option value="Con Observaciones" ${vb.status === 'Con Observaciones' ? 'selected' : ''}>💬 Con Observaciones</option>
                        <option value="Aprobado" ${vb.status === 'Aprobado' ? 'selected' : ''}>✓ Aprobado</option>
                      </select>
                      <input id="${uid}-com" class="gf-input" style="flex:1;min-width:160px;padding:5px 8px;font-size:11px;" type="text" placeholder="Observación de paso, doc o control COFEPRIS..." />
                      <button id="${uid}-btn" class="btn btn-scarlett btn-xs" onclick="window.GFProc.submitVoBo('${esc(pid)}','${esc(sid)}','${uid}')">💾 VoBo</button>
                    </div>
                    <div id="${uid}-notes" style="margin-top:6px;font-size:10.5px;color:var(--silver);">
                      ${vb.notes.map(n => `<div style="margin-top:3px;">💬 ${esc(n)}</div>`).join('')}
                    </div>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }).join('');
  }

  async function submitVoBo(pid, sid, uid) {
    if (!STATE.onSaveVoBo) return;
    const estEl = document.getElementById(uid + '-est');
    const comEl = document.getElementById(uid + '-com');
    const btnEl = document.getElementById(uid + '-btn');
    const badgeEl = document.getElementById(uid + '-badge');
    const notesEl = document.getElementById(uid + '-notes');

    const estadoVoBo = estEl.value;
    const comentario = trim(comEl.value);
    btnEl.disabled = true;
    btnEl.textContent = '...';

    try {
      const res = await STATE.onSaveVoBo({ idProceso: pid, idPaso: sid, estadoVoBo, comentario });
      if (res && res.ok) {
        badgeEl.innerHTML = voboBadge(estadoVoBo);
        if (comentario) {
          const line = document.createElement('div');
          line.style.marginTop = '3px';
          line.textContent = `💬 [${res.fecha || 'Ahora'}]: ${comentario}`;
          notesEl.prepend(line);
          comEl.value = '';
        }
        // Update local memory
        STATE.raci.forEach(r => {
          if (trim(r.ID_Proceso) === pid && trim(r.ID_Paso) === sid) r.Estado_VoBo = estadoVoBo;
        });
      }
    } finally {
      btnEl.disabled = false;
      btnEl.textContent = '💾 VoBo';
    }
  }

  function renderJourney() {
    const actor = document.getElementById('journeyActorSel')?.value;
    const fRaci = document.getElementById('journeyRaciSel')?.value || '';
    if (!actor) return;

    const allMy = STATE.raci.filter(r => trim(r.Nombre_Actor || r.Nombre_Persona || r.ID_Actor) === actor);
    const filtered = fRaci ? allMy.filter(r => trim(r.Clasificacion_RACI).toUpperCase().startsWith(fRaci)) : allMy;

    const cnt = l => allMy.filter(r => trim(r.Clasificacion_RACI).toUpperCase().startsWith(l)).length;
    document.getElementById('journeyKpis').innerHTML = [
      ['R', cnt('R'), '#10b981'],
      ['A', cnt('A'), '#f59e0b'],
      ['C', cnt('C'), '#38bdf8'],
      ['I', cnt('I'), '#64748b']
    ].map(([l, v, col]) => `
      <div style="text-align:center;padding:8px 4px;background:#0a090e;border:1px solid var(--ink-border);border-top:2px solid ${col};border-radius:3px;">
        <div style="font-size:10px;font-weight:800;color:${col};">${l}</div>
        <div class="mono" style="font-size:18px;font-weight:800;">${v}</div>
      </div>
    `).join('');

    const tl = document.getElementById('journeyTimeline');
    tl.innerHTML = filtered.length ? filtered.map(r => {
      const l = trim(r.Clasificacion_RACI).charAt(0).toUpperCase();
      const paso = STATE.pasos.find(p => trim(p.ID_Proceso) === trim(r.ID_Proceso) && trim(p.ID_Paso) === trim(r.ID_Paso));
      return `
        <div style="padding:10px;border-left:2px solid var(--scarlett);margin-left:6px;margin-bottom:10px;background:#0b0910;border-radius:0 4px 4px 0;">
          <div style="display:flex;align-items:center;gap:6px;margin-bottom:4px;">
            <span class="raci-dot raci-${l}">${l}</span>
            <span class="mono" style="font-size:10.5px;color:var(--arcane-gold);font-weight:700;">${esc(r.ID_Proceso)}${r.ID_Paso ? ' · ' + esc(r.ID_Paso) : ''}</span>
            ${paso && isCrit(paso) ? '<span class="badge badge-scarlett">⚠</span>' : ''}
          </div>
          <div style="font-size:12px;font-weight:600;color:var(--bone);">${paso ? esc(paso.Nombre_Paso) : 'Responsabilidad nivel Macroproceso'}</div>
          <div style="font-size:10.5px;color:var(--silver-muted);margin-top:3px;">VoBo: ${esc(normVoBo(r.Estado_VoBo))}</div>
        </div>
      `;
    }).join('') : '<p style="font-size:12px;color:var(--silver);">Sin participaciones con ese filtro.</p>';
  }

  function exportActorCSV() {
    const actor = document.getElementById('journeyActorSel')?.value;
    if (!actor) return;
    const rows = [['ID_RACI', 'ID_Proceso', 'ID_Paso', 'Nombre_Paso', 'Rol_RACI', 'Estado_VoBo']];
    STATE.raci.filter(r => trim(r.Nombre_Actor || r.Nombre_Persona || r.ID_Actor) === actor).forEach(r => {
      const p = STATE.pasos.find(x => trim(x.ID_Proceso) === trim(r.ID_Proceso) && trim(x.ID_Paso) === trim(r.ID_Paso));
      rows.push([r.ID_RACI || '', r.ID_Proceso || '', r.ID_Paso || '', p ? p.Nombre_Paso : '(Macro)', r.Clasificacion_RACI || '', normVoBo(r.Estado_VoBo)]);
    });
    const csv = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `GarynFurf_Journey_${actor.replace(/[^a-zA-Z0-9]/g, '_')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  window.GFProc = {
    init,
    switchSubtab,
    masterZoom,
    swimZoom,
    openDrawer,
    closeDrawer,
    startSim,
    stepSim,
    resetSim,
    submitVoBo,
    exportActorCSV
  };
})();
