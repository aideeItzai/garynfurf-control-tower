/*******************************************************************************
 * GARYNFURF CONTROL TOWER · APP CORE (REPO 2 · UCA v2.2)
 * Soporta ADMIN LIVE (CRUD + Delete + VoBo) y DEMO_RH SANDBOX (100% ficticio)
 ******************************************************************************/
(function () {
  const CFG = window.GF_TOWER_CONFIG || {};
  const TOKEN_KEY = 'gf_tower_token';
  const ROLE_KEY = 'gf_tower_role';
  const USER_KEY = 'gf_tower_user';
  const OFFLINE_DEMO_TOKEN = 'OFFLINE_DEMO_PREVIEW';

  let DATA = null;
  let ACTIVE_MONTH_AGENDA = '';
  let CURRENT_CRUD = null;

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = v => { const n = Number(String(v ?? 0).replace(/[^0-9.-]/g, '')); return isNaN(n) ? 0 : n; };
  const fmtMXN = v => '$' + Math.round(num(v)).toLocaleString('es-MX') + ' MXN';
  const isAdmin = () => sessionStorage.getItem(ROLE_KEY) === 'ADMIN';

  function toast(msg, isErr) {
    const el = document.getElementById('toastBox');
    el.textContent = msg;
    el.className = 'toast' + (isErr ? ' err' : '');
    el.classList.remove('hidden');
    setTimeout(() => el.classList.add('hidden'), 3400);
  }

  async function apiPost(payload) {
    const api = String(CFG.API_URL || '').trim();
    if (!api) {
      throw new Error('NO_API_URL');
    }
    const res = await fetch(api, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  }

  function showAuthAlert(msg, type) {
    const el = document.getElementById('authAlert');
    el.className = 'alert' + (type === 'ok' ? ' alert-ok' : type === 'warn' ? ' alert-warn' : '');
    el.textContent = msg;
    el.classList.remove('hidden');
  }

  // ── 1. Auth Gateway UI ────────────────────────────────────────────────────
  function initAuthUI() {
    const studioUrl = CFG.STUDIO_URL || '#';
    document.getElementById('linkStudioAuth').href = studioUrl;
    document.getElementById('linkStudioSide').href = studioUrl;

    const tAdmin = document.getElementById('tabBtnAdmin');
    const tDemo = document.getElementById('tabBtnDemo');
    const fAdmin = document.getElementById('formAdminLogin');
    const fDemo = document.getElementById('formDemoLogin');

    tAdmin.addEventListener('click', () => {
      tAdmin.classList.add('active'); tDemo.classList.remove('active');
      fAdmin.classList.remove('hidden'); fDemo.classList.add('hidden');
      document.getElementById('authAlert').classList.add('hidden');
    });
    tDemo.addEventListener('click', () => {
      tDemo.classList.add('active'); tAdmin.classList.remove('active');
      fDemo.classList.remove('hidden'); fAdmin.classList.add('hidden');
      document.getElementById('authAlert').classList.add('hidden');
    });

    // If URL has ?mode=demo, open Demo tab automatically (great for CV/LinkedIn links!)
    if (new URLSearchParams(window.location.search).get('mode') === 'demo') {
      tDemo.click();
    }

    // ADMIN Login
    fAdmin.addEventListener('submit', async (e) => {
      e.preventDefault();
      document.getElementById('authAlert').classList.add('hidden');
      const btn = document.getElementById('btnAdminSubmit');
      btn.disabled = true; btn.textContent = 'Validando SHA-256...';
      try {
        const res = await apiPost({
          action: 'login',
          usuario: document.getElementById('admUser').value.trim(),
          password: document.getElementById('admPass').value.trim(),
          origen: 'Repo2_ControlTower'
        });
        if (!res.ok) {
          showAuthAlert(res.error || 'Credenciales inválidas.', 'err');
          return;
        }
        if (res.rol !== 'ADMIN' && res.rol !== 'DEMO_RH') {
          showAuthAlert('Esta cuenta es de perfil CLIENTE. Ingresa en el Portal de Clientes (Repo 1).', 'warn');
          return;
        }
        sessionStorage.setItem(TOKEN_KEY, res.token);
        sessionStorage.setItem(ROLE_KEY, res.rol);
        sessionStorage.setItem(USER_KEY, res.nombre || res.rol);
        await bootTower();
      } catch (err) {
        if (err.message === 'NO_API_URL') {
          showAuthAlert('Aún no has pegado tu URL /exec de Apps Script en config.js. Puedes probar el "Demo Portafolio / RH" en la pestaña derecha o configurar config.js para acceso ADMIN.', 'warn');
        } else {
          showAuthAlert('Error de conexión: ' + err.message, 'err');
        }
      } finally {
        btn.disabled = false; btn.textContent = '🔐 Ingresar a Control Tower (LIVE)';
      }
    });

    // DEMO RH Login (live backend audited OR instant offline sandbox fallback)
    fDemo.addEventListener('submit', async (e) => {
      e.preventDefault();
      document.getElementById('authAlert').classList.add('hidden');
      const visitante = document.getElementById('demoName').value.trim() || 'Reclutador RH';
      const empresa = document.getElementById('demoCompany').value.trim() || 'Evaluación Portafolio';
      const btn = document.getElementById('btnDemoSubmit');
      btn.disabled = true; btn.textContent = 'Preparando Sandbox...';
      try {
        const res = await apiPost({
          action: 'login_demo',
          visitante,
          empresa,
          origen: 'Repo2_ControlTower'
        });
        if (!res.ok) throw new Error(res.error || 'Error iniciando demo.');
        sessionStorage.setItem(TOKEN_KEY, res.token);
        sessionStorage.setItem(ROLE_KEY, 'DEMO_RH');
        sessionStorage.setItem(USER_KEY, `${visitante} (${empresa})`);
        await bootTower();
      } catch (err) {
        // Fallback offline sandbox so portfolio demo works even without API_URL configured
        sessionStorage.setItem(TOKEN_KEY, OFFLINE_DEMO_TOKEN);
        sessionStorage.setItem(ROLE_KEY, 'DEMO_RH');
        sessionStorage.setItem(USER_KEY, `${visitante} (${empresa})`);
        await bootTower();
      } finally {
        btn.disabled = false; btn.textContent = '🚀 Entrar al Demo Interactivo (RH)';
      }
    });

    document.getElementById('btnLogout').addEventListener('click', async () => {
      const tok = sessionStorage.getItem(TOKEN_KEY);
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(ROLE_KEY);
      sessionStorage.removeItem(USER_KEY);
      document.getElementById('viewApp').classList.add('hidden');
      document.getElementById('viewAuth').classList.remove('hidden');
      if (tok && tok !== OFFLINE_DEMO_TOKEN && CFG.API_URL) {
        try { await apiPost({ action: 'logout', token: tok }); } catch (_) {}
      }
    });

    document.getElementById('btnRefresh').addEventListener('click', () => bootTower(true));
  }

  // ── 2. Boot & Data Loading ────────────────────────────────────────────────
  async function bootTower(isManualRefresh) {
    const tok = sessionStorage.getItem(TOKEN_KEY);
    if (!tok) {
      document.getElementById('viewAuth').classList.remove('hidden');
      document.getElementById('viewApp').classList.add('hidden');
      return;
    }

    try {
      let data;
      if (tok === OFFLINE_DEMO_TOKEN || !String(CFG.API_URL || '').trim()) {
        data = JSON.parse(JSON.stringify(window.GF_DEMO_FALLBACK));
        data.usuario = sessionStorage.getItem(USER_KEY) || 'Visitante RH';
        document.getElementById('demoSyncBadge').textContent = 'SANDBOX LOCAL (SIN API_URL)';
      } else {
        data = await apiPost({ action: 'get_tower_data', token: tok });
        if (!data.ok) {
          if (data.code === 'UNAUTHORIZED') {
            sessionStorage.removeItem(TOKEN_KEY);
            document.getElementById('viewApp').classList.add('hidden');
            document.getElementById('viewAuth').classList.remove('hidden');
            showAuthAlert(data.error || 'Sesión expirada.', 'warn');
            return;
          }
          throw new Error(data.error || 'Error cargando Control Tower.');
        }
        document.getElementById('demoSyncBadge').textContent = 'AUDITADO EN UCA v2.2';
      }

      DATA = data;
      const admin = isAdmin() && data.mode === 'ADMIN_LIVE';
      document.getElementById('viewAuth').classList.add('hidden');
      document.getElementById('viewApp').classList.remove('hidden');

      document.getElementById('sideUser').textContent = sessionStorage.getItem(USER_KEY) || data.usuario || 'Usuario';
      document.getElementById('sideRole').innerHTML = admin
        ? '<span class="badge badge-scarlett">ADMIN · CONTROL TOTAL</span>'
        : '<span class="badge badge-gold">DEMO_RH · SANDBOX</span>';

      document.getElementById('demoBanner').classList.toggle('hidden', admin);
      document.getElementById('topModeBadge').className = admin ? 'badge badge-scarlett' : 'badge badge-gold';
      document.getElementById('topModeBadge').textContent = admin ? 'ADMIN · UCA LIVE' : 'DEMO PORTAFOLIO · RH';
      document.getElementById('topSyncStatus').textContent =
        `${(data.clientes || []).length} clientes · ${(data.sesiones || []).length} sesiones · ${(data.diccionario || []).length} campos`;

      // Hide ADMIN-only action buttons in DEMO_RH
      document.querySelectorAll('.admin-only').forEach(el => el.classList.toggle('hidden', !admin));

      renderAllModules();
      if (isManualRefresh) toast('✅ Control Tower sincronizada con UCA.');
    } catch (err) {
      toast('Error cargando datos: ' + err.message, true);
    }
  }

  // ── 3. Sidebar Navigation ─────────────────────────────────────────────────
  function initNav() {
    document.querySelectorAll('#sidebarNav .nav-item').forEach(btn => {
      btn.addEventListener('click', () => {
        const mod = btn.dataset.mod;
        document.querySelectorAll('#sidebarNav .nav-item').forEach(b => b.classList.toggle('active', b === btn));
        document.querySelectorAll('.mod-pane').forEach(p => p.classList.toggle('hidden', p.id !== 'mod-' + mod));
        window.GFProc.closeDrawer();
        if (mod === 'procesos') {
          requestAnimationFrame(() => window.GFProc.switchSubtab('master'));
        }
      });
    });

    document.getElementById('crmSearch').addEventListener('input', renderCRM);
    document.getElementById('finFilterTipo').addEventListener('change', renderFinanzas);
    document.getElementById('dictFilterSheet').addEventListener('change', renderDiccionario);
    document.getElementById('dictSearch').addEventListener('input', renderDiccionario);
  }

  function renderAllModules() {
    renderTower();
    renderCRM();
    renderAgenda();
    renderFinanzas();
    renderAgentes();
    renderDocsAndDict();
    renderSeguridad();
    window.GFProc.init(DATA, {
      isAdmin: isAdmin(),
      onSaveVoBo: saveVoBoHandler
    });
  }

  // ── 4. MÓDULO 1: TOWER EJECUTIVA ──────────────────────────────────────────
  function renderTower() {
    const sesiones = DATA.sesiones || [];
    const finanzas = DATA.finanzas || [];
    const inv = DATA.inventario || [];
    const clientes = DATA.clientes || [];
    const pasos = (DATA.procesos && DATA.procesos.pasos) || [];
    const dir = (DATA.procesos && DATA.procesos.directorio) || [];

    const pipeline = sesiones.reduce((a, s) => a + num(s.Costo_Final_MXN), 0);
    const antPend = sesiones.filter(s => String(s.Estatus_Pago_Auto) === 'Sin Anticipo').reduce((a, s) => a + num(s.Anticipo_Requerido_MXN), 0);
    const ingresos = finanzas.filter(f => String(f.Tipo_Movimiento).toLowerCase() === 'ingreso').reduce((a, f) => a + num(f.Monto_MXN), 0);
    const egresoMat = finanzas.filter(f => String(f.Tipo_Movimiento).toLowerCase() === 'egreso' && String(f.Categoria_Contable).toLowerCase().includes('material')).reduce((a, f) => a + num(f.Monto_MXN), 0);
    const egresoTot = finanzas.filter(f => String(f.Tipo_Movimiento).toLowerCase() === 'egreso').reduce((a, f) => a + num(f.Monto_MXN), 0);
    const utilidad = ingresos - egresoTot;
    const meta3x = egresoMat * 3;
    const critCount = pasos.filter(p => ['si', 'sí'].includes(String(p.Punto_Control_Critico || '').toLowerCase())).length;
    const expPend = clientes.filter(c => String(c.Expediente_Legal_Firmado || '').toLowerCase() === 'pendiente').length;
    const reponer = inv.filter(i => String(i.Alerta_Stock || '').toUpperCase() === 'REPONER').length;

    document.getElementById('towerKpis').innerHTML = [
      { cls: '', lbl: 'Pipeline Cotizado', val: fmtMXN(pipeline), sub: `Anticipos 30% pendientes: ${fmtMXN(antPend)}` },
      { cls: 'ok', lbl: 'Ingresos Reales', val: fmtMXN(ingresos), sub: `Utilidad neta: ${fmtMXN(utilidad)}` },
      { cls: 'gold', lbl: 'Meta 3x Material', val: fmtMXN(meta3x), sub: `Piso 1x material registrado: ${fmtMXN(egresoMat)}` },
      { cls: 'sky', lbl: 'Sesiones Activas', val: `${sesiones.filter(s => s.Estatus_Cita !== 'Cancelada').length} / 6`, sub: 'Tope máximo estricto mensual (RN-04)' },
      { cls: '', lbl: 'Control COFEPRIS', val: `${critCount} ⚠`, sub: `${expPend} expediente(s) de salud pendientes` },
      { cls: 'gold', lbl: 'Inventario Insumos', val: `${reponer}`, sub: 'Insumo(s) en alerta REPONER' }
    ].map(k => `
      <div class="kpi-card ${k.cls}">
        <div class="kpi-lbl">${esc(k.lbl)}</div>
        <div class="kpi-val">${esc(k.val)}</div>
        <div class="kpi-sub">${esc(k.sub)}</div>
      </div>
    `).join('');

    // Chart 1: Pipeline por cliente
    const maxP = Math.max(...sesiones.map(s => num(s.Costo_Final_MXN)), 1);
    document.getElementById('chartPipeline').innerHTML = sesiones.length ? sesiones.map(s => {
      const tot = num(s.Costo_Final_MXN);
      const ant = num(s.Anticipo_Requerido_MXN);
      const pctTot = Math.round((tot / maxP) * 100);
      const pctAnt = Math.round((ant / maxP) * 100);
      return `
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px;">
            <strong>${esc(s.Cliente_Auto || s.ID_Sesion)}</strong>
            <span class="mono">${fmtMXN(tot)} <small style="color:var(--arcane-gold);">(30%: ${fmtMXN(ant)})</small></span>
          </div>
          <div class="bar-track" style="height:8px;margin-bottom:3px;"><div class="bar-fill" style="width:${pctTot}%"></div></div>
          <div class="bar-track" style="height:5px;"><div class="bar-fill ok" style="width:${pctAnt}%"></div></div>
        </div>
      `;
    }).join('') : '<p style="color:var(--silver);font-size:12px;">Sin sesiones registradas.</p>';

    // Chart 2: Complejidad y Críticos por proceso
    const micros = dir.filter(d => !String(d.Nivel_Jerarquico || '').includes('Nivel 1'));
    const maxS = Math.max(...micros.map(m => pasos.filter(p => p.ID_Proceso === m.ID_Proceso).length), 1);
    document.getElementById('chartProcesos').innerHTML = micros.map(m => {
      const tot = pasos.filter(p => p.ID_Proceso === m.ID_Proceso).length;
      const cr = pasos.filter(p => p.ID_Proceso === m.ID_Proceso && ['si', 'sí'].includes(String(p.Punto_Control_Critico || '').toLowerCase())).length;
      return `
        <div style="margin-bottom:12px;">
          <div style="display:flex;justify-content:space-between;font-size:11.5px;margin-bottom:4px;">
            <strong>${esc(m.ID_Proceso)} · ${esc(String(m.Nombre_Proceso).slice(0, 32))}</strong>
            <span class="mono">${tot} pasos · <span style="color:#fda4af;">⚠ ${cr}</span></span>
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${Math.round((tot / maxS) * 100)}%"></div></div>
        </div>
      `;
    }).join('');

    // Gauge 3x
    const ratio = egresoMat > 0 ? (ingresos / egresoMat) : 0;
    const pct3x = meta3x > 0 ? Math.min(100, Math.round((ingresos / meta3x) * 100)) : 0;
    const b3 = document.getElementById('tower3xBadge');
    if (egresoMat === 0) {
      b3.className = 'badge badge-muted';
      b3.textContent = 'Registra gasto de material en BIT_Finanzas para activar ratio 3x';
    } else if (ratio >= 3) {
      b3.className = 'badge badge-ok';
      b3.textContent = `META SUPERADA (${ratio.toFixed(1)}x)`;
    } else if (ratio >= 1) {
      b3.className = 'badge badge-gold';
      b3.textContent = `PISO 1x CUBIERTO (${ratio.toFixed(1)}x / 3.0x)`;
    } else {
      b3.className = 'badge badge-scarlett';
      b3.textContent = `BAJO PISO 1x (${ratio.toFixed(1)}x)`;
    }
    document.getElementById('tower3xGauge').innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:6px;flex-wrap:wrap;gap:8px;">
        <span>Ingresos Reales: <strong class="mono">${fmtMXN(ingresos)}</strong></span>
        <span>Piso Material (1x): <strong class="mono">${fmtMXN(egresoMat)}</strong></span>
        <span>Meta Objetivo (3x): <strong class="mono" style="color:var(--arcane-gold);">${fmtMXN(meta3x)}</strong></span>
      </div>
      <div class="bar-track" style="height:14px;"><div class="bar-fill ${ratio >= 3 ? 'ok' : ''}" style="width:${pct3x}%"></div></div>
    `;
  }

  // ── 5. MÓDULO 2: CRM & PROYECTOS ──────────────────────────────────────────
  function renderCRM() {
    const q = (document.getElementById('crmSearch')?.value || '').trim().toLowerCase();
    const clientes = (DATA.clientes || []).filter(c => !q || JSON.stringify(c).toLowerCase().includes(q));
    const proyectos = (DATA.proyectos || []).filter(p => !q || JSON.stringify(p).toLowerCase().includes(q));
    const admin = isAdmin() && DATA.mode === 'ADMIN_LIVE';

    document.getElementById('crmClientesGrid').innerHTML = clientes.map(c => {
      const expOk = ['si', 'sí'].includes(String(c.Expediente_Legal_Firmado || '').toLowerCase());
      const projs = (DATA.proyectos || []).filter(p => p.ID_Cliente === c.ID_Cliente);
      return `
        <div class="card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;margin-bottom:8px;">
            <div>
              <span class="badge badge-gold">${esc(c.ID_Cliente)} · ${esc(c.Tipo_Cliente)}</span>
              <h3 style="font-family:var(--font-display);font-size:24px;margin-top:4px;">${esc(c.Nombre_Cliente)}</h3>
            </div>
            <span class="badge ${expOk ? 'badge-ok' : 'badge-warn'}">${expOk ? '✓ Legal OK' : '⚠ Exp. Pendiente'}</span>
          </div>
          <div style="font-size:12px;color:var(--silver);margin-bottom:10px;">
            📍 ${esc(c.Zona_Domicilio || '—')} · Canal: ${esc(c.Canal_Contacto || '—')} · Antigüedad: ${esc(c.Antiguedad || '—')}<br/>
            <strong style="color:#fda4af;">Salud/Piel:</strong> ${esc(c.Notas_Piel_Salud || 'Sin observaciones')}
          </div>
          <div style="font-size:11.5px;padding:8px 10px;background:#09080c;border:1px solid var(--ink-border);margin-bottom:10px;">
            <strong>Proyectos (${projs.length}):</strong> ${projs.map(p => `${esc(p.ID_Proyecto)} (${esc(p.Fase_Diseno)})`).join(', ') || 'Ninguno'}<br/>
            <strong>Cotizado histórico:</strong> <span class="mono">${fmtMXN(c.Total_Cotizado_MXN)}</span>
          </div>
          ${admin ? `
            <div style="display:flex;gap:6px;">
              <button class="btn btn-ghost btn-xs" onclick="window.GFTower.editCliente('${esc(c.ID_Cliente)}')">✏️ Editar</button>
              <button class="btn btn-danger btn-xs" onclick="window.GFTower.deleteRow('CAT_Clientes','${esc(c.ID_Cliente)}')">🗑 Eliminar</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('') || '<div class="card">Sin clientes que coincidan.</div>';

    document.getElementById('tblProyectos').innerHTML = `
      <thead><tr><th>ID</th><th>Cliente</th><th>Vertical</th><th>Concepto</th><th>Estilo / Agujas</th><th>Fase Diseño</th><th>Estatus</th>${admin ? '<th>Acción</th>' : ''}</tr></thead>
      <tbody>
        ${proyectos.map(p => `<tr>
          <td class="mono" style="color:var(--arcane-gold);font-weight:700;">${esc(p.ID_Proyecto)}</td>
          <td>${esc(p.Nombre_Cliente_Auto || p.ID_Cliente)}</td>
          <td><span class="badge badge-info">${esc(p.Vertical_Negocio)}</span></td>
          <td><strong>${esc(p.Concepto_Proyecto)}</strong><br/><small style="color:var(--silver-muted);">${esc(p.Zona_Cuerpo)} · ${esc(p.Tamano_cm)} cm</small></td>
          <td>${esc(p.Estilo)}<br/><small class="mono" style="color:var(--silver-muted);">${esc(p.Agujas_Config)}</small></td>
          <td><span class="badge badge-gold">${esc(p.Fase_Diseno)}</span></td>
          <td><span class="badge badge-ok">${esc(p.Estatus_Proyecto)}</span></td>
          ${admin ? `<td><button class="btn btn-ghost btn-xs" onclick="window.GFTower.editProyecto('${esc(p.ID_Proyecto)}')">✏️</button> <button class="btn btn-danger btn-xs" onclick="window.GFTower.deleteRow('CAT_Proyectos','${esc(p.ID_Proyecto)}')">🗑</button></td>` : ''}
        </tr>`).join('')}
      </tbody>
    `;
  }

  // ── 6. MÓDULO 3: AGENDA & SESIONES ────────────────────────────────────────
  function renderAgenda() {
    const disp = (DATA.disponibilidad || []).map(d => ({ ...d, Fecha: String(d.Fecha || '').slice(0, 10), Mes: String(d.Mes || String(d.Fecha || '').slice(0, 7)).slice(0, 7) }));
    const months = [...new Set(disp.map(d => d.Mes))].filter(Boolean);
    if (!ACTIVE_MONTH_AGENDA || !months.includes(ACTIVE_MONTH_AGENDA)) ACTIVE_MONTH_AGENDA = months[0] || '';
    const admin = isAdmin() && DATA.mode === 'ADMIN_LIVE';

    const mTabs = document.getElementById('agendaMonthTabs');
    mTabs.innerHTML = months.map(m => `<button class="btn ${m === ACTIVE_MONTH_AGENDA ? 'btn-scarlett' : 'btn-ghost'} btn-xs" data-m="${esc(m)}">${esc(m)}</button>`).join('');
    mTabs.querySelectorAll('button').forEach(b => b.addEventListener('click', () => { ACTIVE_MONTH_AGENDA = b.dataset.m; renderAgenda(); }));

    const list = disp.filter(d => d.Mes === ACTIVE_MONTH_AGENDA);
    document.getElementById('agendaDispGrid').innerHTML = list.map(d => {
      const ok = String(d.Disponible_Publico || '').toUpperCase() === 'DISPONIBLE';
      return `
        <div style="padding:12px 14px;background:#0a090e;border:1px solid ${ok ? 'rgba(16,185,129,0.45)' : 'var(--ink-border)'};border-radius:4px;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong class="mono">${esc(d.Fecha)} · ${esc(d.Dia)}</strong>
            <span class="badge ${ok ? 'badge-ok' : 'badge-scarlett'}">${esc(d.Disponible_Publico)}</span>
          </div>
          <div style="font-size:11px;color:var(--silver);margin-bottom:8px;">
            Manual: <strong>${esc(d.Estatus_Manual)}</strong>${d.Cliente_Asignado_Auto ? ' · 👤 ' + esc(d.Cliente_Asignado_Auto) : ''}
          </div>
          ${admin ? `
            <div style="display:flex;gap:4px;">
              <button class="btn btn-ghost btn-xs" onclick="window.GFTower.toggleDisp('${esc(d.Fecha)}','Libre')">Libre</button>
              <button class="btn btn-ghost btn-xs" onclick="window.GFTower.toggleDisp('${esc(d.Fecha)}','Apartado')">Apartado</button>
              <button class="btn btn-danger btn-xs" onclick="window.GFTower.toggleDisp('${esc(d.Fecha)}','Bloqueado Personal')">Bloquear</button>
            </div>
          ` : ''}
        </div>
      `;
    }).join('');

    const sesiones = DATA.sesiones || [];
    document.getElementById('tblSesiones').innerHTML = `
      <thead><tr><th>ID</th><th>Cliente / Proyecto</th><th>Fecha</th><th>Sede / Didi</th><th>Tarifa</th><th>Total</th><th>Pagado / Saldo</th><th>Estatus</th>${admin ? '<th>Acción</th>' : ''}</tr></thead>
      <tbody>
        ${sesiones.map(s => `<tr>
          <td class="mono" style="color:var(--arcane-gold);font-weight:700;">${esc(s.ID_Sesion)}</td>
          <td><strong>${esc(s.Cliente_Auto)}</strong><br/><small class="mono">${esc(s.ID_Proyecto)} · Ses #${esc(s.Num_Sesion)}</small></td>
          <td class="mono">${esc(String(s.Fecha_Sesion || 'Por definir').slice(0, 10))}</td>
          <td>${esc(s.Lugar_Sesion)}<br/><small style="color:var(--silver-muted);">Didi: ${esc(s.Didi_Traslado)}</small></td>
          <td>${esc(s.Modalidad_Tarifa_Auto || s.ID_Tarifa)}</td>
          <td class="mono">${fmtMXN(s.Costo_Final_MXN)}</td>
          <td class="mono"><span style="color:#6ee7b7;">${fmtMXN(s.Total_Pagado_MXN)}</span> / <span style="color:#fcd34d;">${fmtMXN(s.Saldo_Pendiente_MXN)}</span><br/><span class="badge ${s.Estatus_Pago_Auto === 'Liquidado' ? 'badge-ok' : 'badge-warn'}">${esc(s.Estatus_Pago_Auto)}</span></td>
          <td><span class="badge ${s.Estatus_Cita === 'Confirmada' ? 'badge-ok' : s.Estatus_Cita === 'Cancelada' ? 'badge-scarlett' : 'badge-info'}">${esc(s.Estatus_Cita)}</span></td>
          ${admin ? `<td><button class="btn btn-ghost btn-xs" onclick="window.GFTower.editSesion('${esc(s.ID_Sesion)}')">✏️</button> <button class="btn btn-danger btn-xs" onclick="window.GFTower.deleteRow('BIT_Sesiones_Agenda','${esc(s.ID_Sesion)}')">🗑</button></td>` : ''}
        </tr>`).join('')}
      </tbody>
    `;
  }

  // ── 7. MÓDULO 4: CONTABILIDAD 3x & INVENTARIO ─────────────────────────────
  function renderFinanzas() {
    const filtro = document.getElementById('finFilterTipo')?.value || '';
    const allFin = DATA.finanzas || [];
    const list = filtro ? allFin.filter(f => f.Tipo_Movimiento === filtro) : allFin;
    const admin = isAdmin() && DATA.mode === 'ADMIN_LIVE';

    const ing = allFin.filter(f => f.Tipo_Movimiento === 'Ingreso').reduce((a, f) => a + num(f.Monto_MXN), 0);
    const egr = allFin.filter(f => f.Tipo_Movimiento === 'Egreso').reduce((a, f) => a + num(f.Monto_MXN), 0);
    const mat = allFin.filter(f => f.Tipo_Movimiento === 'Egreso' && String(f.Categoria_Contable || '').toLowerCase().includes('material')).reduce((a, f) => a + num(f.Monto_MXN), 0);

    document.getElementById('finKpis').innerHTML = [
      { cls: 'ok', lbl: 'Ingresos Totales', val: fmtMXN(ing), sub: 'Anticipos, saldos, arte & B2B' },
      { cls: '', lbl: 'Egresos Totales', val: fmtMXN(egr), sub: `Material/Insumos (1x): ${fmtMXN(mat)}` },
      { cls: 'gold', lbl: 'Meta Comercial 3x', val: fmtMXN(mat * 3), sub: '3 veces el gasto de material' },
      { cls: 'sky', lbl: 'Utilidad Neta', val: fmtMXN(ing - egr), sub: 'Flujo neto del periodo' }
    ].map(k => `<div class="kpi-card ${k.cls}"><div class="kpi-lbl">${k.lbl}</div><div class="kpi-val">${k.val}</div><div class="kpi-sub">${k.sub}</div></div>`).join('');

    document.getElementById('tblFinanzas').innerHTML = `
      <thead><tr><th>ID</th><th>Fecha</th><th>Tipo</th><th>Categoría</th><th>Vertical</th><th>Concepto</th><th>Monto</th><th>Método</th>${admin ? '<th>Acción</th>' : ''}</tr></thead>
      <tbody>
        ${list.length ? list.map(f => `<tr>
          <td class="mono">${esc(f.ID_Mov)}</td>
          <td class="mono">${esc(String(f.Fecha || '').slice(0, 10))}</td>
          <td><span class="badge ${f.Tipo_Movimiento === 'Ingreso' ? 'badge-ok' : 'badge-scarlett'}">${esc(f.Tipo_Movimiento)}</span></td>
          <td>${esc(f.Categoria_Contable)}</td>
          <td>${esc(f.Vertical_Negocio)}</td>
          <td>${esc(f.Concepto)}</td>
          <td class="mono" style="font-weight:700;color:${f.Tipo_Movimiento === 'Ingreso' ? '#6ee7b7' : '#fda4af'};">${fmtMXN(f.Monto_MXN)}</td>
          <td>${esc(f.Metodo_Pago)}</td>
          ${admin ? `<td><button class="btn btn-danger btn-xs" onclick="window.GFTower.deleteRow('BIT_Finanzas','${esc(f.ID_Mov)}')">🗑</button></td>` : ''}
        </tr>`).join('') : `<tr><td colspan="${admin ? 9 : 8}" style="text-align:center;color:var(--silver);padding:18px;">Sin movimientos registrados todavía.</td></tr>`}
      </tbody>
    `;

    const inv = DATA.inventario || [];
    const rep = inv.filter(i => String(i.Alerta_Stock || '').toUpperCase() === 'REPONER').length;
    document.getElementById('invAlertCount').textContent = `${rep} insumos en REPONER`;

    document.getElementById('tblInventario').innerHTML = `
      <thead><tr><th>ID</th><th>Categoría</th><th>Insumo</th><th>Stock / Mín</th><th>Alerta</th><th>Costo Unit.</th><th>Lote COFEPRIS</th><th>Caducidad</th>${admin ? '<th>Acción</th>' : ''}</tr></thead>
      <tbody>
        ${inv.map(i => `<tr>
          <td class="mono" style="color:var(--arcane-gold);">${esc(i.ID_Insumo)}</td>
          <td>${esc(i.Categoria)}</td>
          <td><strong>${esc(i.Nombre_Insumo)}</strong></td>
          <td class="mono">${esc(i.Stock_Actual)} / ${esc(i.Stock_Minimo)} ${esc(i.Unidad)}</td>
          <td><span class="badge ${String(i.Alerta_Stock).toUpperCase() === 'REPONER' ? 'badge-warn' : 'badge-ok'}">${esc(i.Alerta_Stock)}</span></td>
          <td class="mono">${fmtMXN(i.Costo_Unitario_MXN)}</td>
          <td class="mono">${esc(i.Lote_Proveedor || 'Por registrar')}</td>
          <td class="mono">${esc(String(i.Fecha_Caducidad || '—').slice(0, 10))}</td>
          ${admin ? `<td><button class="btn btn-ghost btn-xs" onclick="window.GFTower.editInsumo('${esc(i.ID_Insumo)}')">✏️ Stock/Lote</button></td>` : ''}
        </tr>`).join('')}
      </tbody>
    `;
  }

  // ── 8. MÓDULO 5: CONSOLA DE AGENTES ART IA (ENSAMBLADOR DINÁMICO) ─────────
  function renderAgentes() {
    const agentes = (DATA.agentes || []).filter(a => a.ID_Agente !== 'CLIENTE');
    const selAg = document.getElementById('selAgentPrompt');
    const selPr = document.getElementById('selContextProject');

    selAg.innerHTML = agentes.filter(a => String(a.ID_Agente).startsWith('AGT-')).map(a =>
      `<option value="${esc(a.ID_Agente)}">${esc(a.ID_Agente)} · ${esc(a.Nombre_Agente)}</option>`
    ).join('');

    selPr.innerHTML = '<option value="">Contexto General del Estudio (KPIs / Inventario)</option>' +
      (DATA.proyectos || []).map(p => `<option value="${esc(p.ID_Proyecto)}">${esc(p.ID_Proyecto)} · ${esc(p.Nombre_Cliente_Auto)} — ${esc(p.Concepto_Proyecto)}</option>`).join('');

    if (!selAg.dataset.bound) {
      document.getElementById('btnBuildPrompt').addEventListener('click', buildDynamicPrompt);
      selAg.addEventListener('change', buildDynamicPrompt);
      selPr.addEventListener('change', buildDynamicPrompt);
      document.getElementById('btnCopyPrompt').addEventListener('click', () => {
        const txt = document.getElementById('txtPromptOutput').value;
        navigator.clipboard.writeText(txt).then(() => toast('📋 Prompt ensamblado y copiado al portapapeles.'));
      });
      selAg.dataset.bound = '1';
    }
    buildDynamicPrompt();

    document.getElementById('agentesGrid').innerHTML = agentes.map(a => `
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
          <span class="badge ${a.ID_Agente === 'HUMAN-01' ? 'badge-gold' : 'badge-scarlett'}">${esc(a.ID_Agente)} · ${esc(a.Rol_Blueprint_PEPITO)}</span>
          <span class="badge ${a.Estatus === 'Activo' ? 'badge-ok' : 'badge-warn'}">${esc(a.Estatus)}</span>
        </div>
        <h3 style="font-family:var(--font-display);font-size:22px;margin-bottom:4px;">${esc(a.Nombre_Agente)}</h3>
        <div style="font-size:11.5px;color:var(--arcane-gold);font-weight:700;margin-bottom:8px;">${esc(a.Puesto_Empresarial)} · ${esc(a.Area_Funcional)}</div>
        <p style="font-size:12px;color:var(--silver);margin-bottom:8px;"><strong>Fuentes UCA:</strong> ${esc(a.Tablas_UCA_Fuente)}<br/><strong>Entregable:</strong> ${esc(a.Entregable_Principal)}</p>
        <div style="font-size:11px;padding:8px 10px;background:rgba(184,29,44,0.12);border-left:2px solid var(--scarlett);color:#fecdd3;">
          <strong>Líneas Rojas:</strong> ${esc(a.Lineas_Rojas)}
        </div>
      </div>
    `).join('');
  }

  function buildDynamicPrompt() {
    const agId = document.getElementById('selAgentPrompt').value;
    const prId = document.getElementById('selContextProject').value;
    const ag = (DATA.agentes || []).find(a => a.ID_Agente === agId);
    if (!ag) return;

    let ctxBlock = '';
    if (prId) {
      const p = (DATA.proyectos || []).find(x => x.ID_Proyecto === prId);
      const c = p ? (DATA.clientes || []).find(x => x.ID_Cliente === p.ID_Cliente) : null;
      const s = p ? (DATA.sesiones || []).find(x => x.ID_Proyecto === p.ID_Proyecto) : null;
      ctxBlock = [
        `--- CONTEXTO VIVO DESDE UCA v2.2 (${DATA.mode}) ---`,
        c ? `Cliente: ${c.Nombre_Cliente} (${c.ID_Cliente} · ${c.Tipo_Cliente} · Zona: ${c.Zona_Domicilio})` : '',
        c ? `Salud / Tolerancia: ${c.Notas_Piel_Salud} | Expediente Legal Firmado: ${c.Expediente_Legal_Firmado}` : '',
        p ? `Proyecto: ${p.ID_Proyecto} — ${p.Concepto_Proyecto} (${p.Vertical_Negocio})` : '',
        p ? `Especificaciones: Zona=${p.Zona_Cuerpo} | Tamaño=${p.Tamano_cm} cm | Estilo=${p.Estilo} | Colores=${p.Paleta_Colores} | Agujas=${p.Agujas_Config}` : '',
        p ? `Fase Actual de Diseño: ${p.Fase_Diseno} | Sesiones Estimadas: ${p.Sesiones_Estimadas}` : '',
        s ? `Sesión: ${s.ID_Sesion} | Fecha: ${String(s.Fecha_Sesion).slice(0, 10)} | Estatus Cita: ${s.Estatus_Cita} | Total: ${fmtMXN(s.Costo_Final_MXN)} | Anticipo 30%: ${fmtMXN(s.Anticipo_Requerido_MXN)} | Pagado: ${fmtMXN(s.Total_Pagado_MXN)} | Pago: ${s.Estatus_Pago_Auto}` : ''
      ].filter(Boolean).join('\n');
    } else {
      const rep = (DATA.inventario || []).filter(i => String(i.Alerta_Stock).toUpperCase() === 'REPONER').map(i => i.Nombre_Insumo);
      ctxBlock = [
        `--- CONTEXTO GENERAL UCA v2.2 (${DATA.mode}) ---`,
        `Clientes activos: ${(DATA.clientes || []).length} | Proyectos: ${(DATA.proyectos || []).length} | Sesiones: ${(DATA.sesiones || []).length}`,
        `Insumos en REPONER (${rep.length}): ${rep.slice(0, 8).join(', ') || 'Ninguno'}`,
        `Reglas críticas: Sesión máx. 6 hrs ($1,200 Negro / $2,500 Color), anticipo 30% no reembolsable, aviso 48 hrs reprogramación, meta rentabilidad 3x material.`
      ].join('\n');
    }

    const finalPrompt = [
      `[ROL ASIGNADO: ${ag.ID_Agente} — ${ag.Nombre_Agente} (${ag.Puesto_Empresarial})]`,
      ag.Prompt_Maestro_Base || '',
      '',
      `[LÍNEAS ROJAS OBLIGATORIAS]`,
      ag.Lineas_Rojas || '',
      '',
      ctxBlock,
      '',
      `[INSTRUCCIÓN]: Analiza este contexto estricto sin inventar datos faltantes y entrega el siguiente paso accionable correspondiente a tu rol.`
    ].join('\n');

    document.getElementById('txtPromptOutput').value = finalPrompt;
  }

  // ── 9. MÓDULO 7: DOCS & DICCIONARIO ───────────────────────────────────────
  function renderDocsAndDict() {
    const docs = DATA.documentos || [];
    const admin = isAdmin() && DATA.mode === 'ADMIN_LIVE';
    document.getElementById('tblDocs').innerHTML = `
      <thead><tr><th>ID</th><th>Código</th><th>Documento</th><th>Categoría</th><th>Versión</th><th>Estatus</th><th>Ruta</th>${admin ? '<th>Acción</th>' : ''}</tr></thead>
      <tbody>
        ${docs.map(d => `<tr>
          <td class="mono" style="color:var(--arcane-gold);">${esc(d.ID_Doc)}</td>
          <td class="mono">${esc(d.Codigo_Blueprint)}</td>
          <td><strong>${esc(d.Nombre_Documento)}</strong></td>
          <td>${esc(d.Categoria)}</td>
          <td class="mono">${esc(d.Version)}</td>
          <td><span class="badge ${d.Estatus === 'Vigente' ? 'badge-ok' : 'badge-warn'}">${esc(d.Estatus)}</span></td>
          <td class="mono" style="font-size:10.5px;">${esc(d.Ruta_Drive_o_Git)}</td>
          ${admin ? `<td><button class="btn btn-ghost btn-xs" onclick="window.GFTower.editDoc('${esc(d.ID_Doc)}')">✏️</button></td>` : ''}
        </tr>`).join('')}
      </tbody>
    `;

    const sel = document.getElementById('dictFilterSheet');
    const sheets = [...new Set((DATA.diccionario || []).map(x => x.Nombre_Pestana).filter(Boolean))];
    if (sel.options.length <= 1) {
      sel.innerHTML = '<option value="">Todas las pestañas (' + sheets.length + ')</option>' + sheets.map(s => `<option value="${esc(s)}">${esc(s)}</option>`).join('');
    }
    renderDiccionario();
  }

  function renderDiccionario() {
    const fSh = document.getElementById('dictFilterSheet')?.value || '';
    const q = (document.getElementById('dictSearch')?.value || '').trim().toLowerCase();
    const list = (DATA.diccionario || []).filter(x => {
      if (fSh && x.Nombre_Pestana !== fSh) return false;
      if (q && !JSON.stringify(x).toLowerCase().includes(q)) return false;
      return true;
    });
    document.getElementById('dictTotalCount').textContent = list.length;
    document.getElementById('tblDict').innerHTML = `
      <thead><tr><th>ID</th><th>Pestaña</th><th>Col</th><th>Nombre Campo</th><th>Tipo</th><th>Llave / FK</th><th>Visibilidad</th><th>Regla / Descripción</th></tr></thead>
      <tbody>
        ${list.map(x => `<tr>
          <td class="mono">${esc(x.ID_Campo)}</td>
          <td class="mono" style="font-size:11px;">${esc(x.Nombre_Pestana)}</td>
          <td class="mono">${esc(x.Col_Letra)}</td>
          <td><strong>${esc(x.Nombre_Columna)}</strong></td>
          <td>${esc(x.Tipo_Dato)}</td>
          <td><span class="badge ${x.Tipo_Llave === 'PK' ? 'badge-scarlett' : x.Tipo_Llave === 'FK' ? 'badge-warn' : 'badge-muted'}">${esc(x.Tipo_Llave)}</span> ${x.Tabla_FK && x.Tabla_FK !== '—' ? '<small class="mono">→ ' + esc(x.Tabla_FK) + '</small>' : ''}</td>
          <td><span class="badge ${x.Visibilidad === 'Público' ? 'badge-ok' : 'badge-muted'}">${esc(x.Visibilidad)}</span></td>
          <td style="font-size:11px;">${esc(x.Descripcion)}<br/><small class="mono" style="color:var(--silver-muted);">${esc(x.Regla_o_Formula)}</small></td>
        </tr>`).join('')}
      </tbody>
    `;
  }

  // ── 10. MÓDULO 8: SEGURIDAD RBAC & AUDITORÍA ──────────────────────────────
  function renderSeguridad() {
    const seg = DATA.seguridad || { accesos: [], auditoria: [] };
    const admin = isAdmin() && DATA.mode === 'ADMIN_LIVE';

    document.getElementById('tblAccesos').innerHTML = `
      <thead><tr><th>ID</th><th>Usuario</th><th>Rol</th><th>Cliente FK</th><th>Nombre</th><th>Estatus</th><th>Último Acceso</th>${admin ? '<th>Control</th>' : ''}</tr></thead>
      <tbody>
        ${(seg.accesos || []).map(a => `<tr>
          <td class="mono">${esc(a.ID_Acceso)}</td>
          <td class="mono"><strong>${esc(a.Usuario)}</strong></td>
          <td><span class="badge ${a.Rol === 'ADMIN' ? 'badge-scarlett' : a.Rol === 'DEMO_RH' ? 'badge-gold' : 'badge-info'}">${esc(a.Rol)}</span></td>
          <td class="mono">${esc(a.ID_Cliente_FK || '—')}</td>
          <td>${esc(a.Nombre_Visible)}</td>
          <td><span class="badge ${a.Estatus === 'Activo' ? 'badge-ok' : 'badge-warn'}">${esc(a.Estatus)}</span></td>
          <td class="mono" style="font-size:11px;">${esc(a.Ultimo_Acceso || 'Nunca')}</td>
          ${admin ? `<td>
            <button class="btn btn-ghost btn-xs" onclick="window.GFTower.setUserStatus('${esc(a.ID_Acceso)}','Activo')">Activar</button>
            <button class="btn btn-danger btn-xs" onclick="window.GFTower.setUserStatus('${esc(a.ID_Acceso)}','Bloqueado')">Bloquear</button>
          </td>` : ''}
        </tr>`).join('')}
      </tbody>
    `;

    document.getElementById('tblAuditoria').innerHTML = `
      <thead><tr><th>ID</th><th>Fecha / Hora</th><th>Usuario</th><th>Rol</th><th>Acción</th><th>Entidad</th><th>Detalle</th><th>Origen</th></tr></thead>
      <tbody>
        ${(seg.auditoria || []).length ? seg.auditoria.map(e => `<tr>
          <td class="mono">${esc(e.ID_Evento)}</td>
          <td class="mono" style="font-size:11px;">${esc(e.Fecha_Hora)}</td>
          <td class="mono">${esc(e.Usuario)}</td>
          <td><span class="badge badge-muted">${esc(e.Rol)}</span></td>
          <td class="mono" style="color:var(--arcane-gold);">${esc(e.Accion)}</td>
          <td>${esc(e.Entidad_Afectada)}</td>
          <td style="font-size:11px;">${esc(e.Detalle)}</td>
          <td>${esc(e.Origen)}</td>
        </tr>`).join('') : '<tr><td colspan="8" style="text-align:center;color:var(--silver);padding:16px;">Sin eventos registrados aún.</td></tr>'}
      </tbody>
    `;
  }

  // ── 11. GUARDADO VoBo + CRUD EXCLUSIVO ADMIN ──────────────────────────────
  async function saveVoBoHandler(payload) {
    const tok = sessionStorage.getItem(TOKEN_KEY);
    if (tok === OFFLINE_DEMO_TOKEN || !String(CFG.API_URL || '').trim()) {
      toast('🎯 VoBo simulado en Modo Demo RH (sin escritura en base real).');
      return { ok: true, simulated: true, fecha: 'Demo Local' };
    }
    const res = await apiPost({
      action: 'save_vobo',
      token: tok,
      idProceso: payload.idProceso,
      idPaso: payload.idPaso,
      estadoVoBo: payload.estadoVoBo,
      comentario: payload.comentario,
      autor: sessionStorage.getItem(USER_KEY) || 'Aideé (GarynFurf)'
    });
    if (res.ok) {
      toast(res.simulated ? '🎯 VoBo simulado en Modo Demo RH.' : '✅ VoBo guardado oficialmente en UCA v2.2.');
    } else {
      toast(res.error || 'Error guardando VoBo', true);
    }
    return res;
  }

  async function execCrud(sheet, op, pkValue, record) {
    if (!isAdmin() || DATA.mode !== 'ADMIN_LIVE') {
      toast('Acción bloqueada por RBAC: exclusivo de perfil ADMIN.', true);
      return false;
    }
    const res = await apiPost({
      action: 'admin_crud',
      token: sessionStorage.getItem(TOKEN_KEY),
      sheet, op, pkValue, record
    });
    if (!res.ok) {
      toast(res.error || 'Error en operación CRUD', true);
      return false;
    }
    toast(`✅ ${op} ejecutado en ${sheet}`);
    await bootTower(false);
    return true;
  }

  // Generic Modal Builder for ADMIN CRUD
  function openCrudModal(title, sheet, op, pkValue, fields) {
    CURRENT_CRUD = { sheet, op, pkValue, fields };
    document.getElementById('crudTitle').textContent = title;
    document.getElementById('crudFields').innerHTML = fields.map(f => {
      if (f.type === 'select') {
        return `<div class="form-group"><label class="form-label">${esc(f.label)}</label><select name="${esc(f.name)}" class="gf-select">${f.options.map(o => `<option value="${esc(o)}" ${String(o) === String(f.val ?? '') ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
      }
      return `<div class="form-group"><label class="form-label">${esc(f.label)}</label><input name="${esc(f.name)}" class="gf-input" type="${esc(f.type || 'text')}" value="${esc(f.val ?? '')}" ${f.required ? 'required' : ''} /></div>`;
    }).join('');
    document.getElementById('crudModal').classList.remove('hidden');
  }

  function closeCrudModal() {
    document.getElementById('crudModal').classList.add('hidden');
    CURRENT_CRUD = null;
  }

  function initCrudBindings() {
    document.getElementById('crudClose').addEventListener('click', closeCrudModal);
    document.getElementById('crudCancel').addEventListener('click', closeCrudModal);
    document.getElementById('crudForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!CURRENT_CRUD) return;
      const fd = new FormData(e.target);
      const rec = {};
      fd.forEach((v, k) => { rec[k] = v; });
      const btn = document.getElementById('crudSubmit');
      btn.disabled = true; btn.textContent = 'Guardando...';
      try {
        const ok = await execCrud(CURRENT_CRUD.sheet, CURRENT_CRUD.op, CURRENT_CRUD.pkValue, rec);
        if (ok) closeCrudModal();
      } finally {
        btn.disabled = false; btn.textContent = '💾 Guardar en UCA';
      }
    });

    // Quick Create buttons
    document.getElementById('btnAddMov').addEventListener('click', () => {
      const nextId = 'MOV-' + String((DATA.finanzas || []).length + 1).padStart(3, '0');
      const hoy = new Date().toISOString().slice(0, 10);
      openCrudModal('➕ Registrar Movimiento Contable', 'BIT_Finanzas', 'CREATE', '', [
        { name: 'ID_Mov', label: 'ID Movimiento', val: nextId, required: true },
        { name: 'Fecha', label: 'Fecha (YYYY-MM-DD)', val: hoy, type: 'date', required: true },
        { name: 'Tipo_Movimiento', label: 'Tipo', type: 'select', options: ['Ingreso', 'Egreso'], val: 'Ingreso' },
        { name: 'Categoria_Contable', label: 'Categoría', type: 'select', options: ['Anticipo 30%', 'Saldo 70%', 'Material / Insumos', 'Equipo / Activo', 'Rifa / Dinámica', 'Ilustración / IA', 'Consultoría B2B', 'Otro Gasto'], val: 'Anticipo 30%' },
        { name: 'Vertical_Negocio', label: 'Vertical', type: 'select', options: ['Tatuaje', 'Arte Visual / Ilustración', 'Videojuegos / Entornos IA', 'Comunidad / Redes', 'Consultoría B2B Estudios', 'Operación General'], val: 'Tatuaje' },
        { name: 'ID_Sesion', label: 'ID Sesión (opcional, ej. SES-002)', val: '' },
        { name: 'Concepto', label: 'Concepto', val: '', required: true },
        { name: 'Monto_MXN', label: 'Monto MXN (positivo)', type: 'number', val: '', required: true },
        { name: 'Metodo_Pago', label: 'Método', type: 'select', options: ['Transferencia', 'Efectivo', 'Tarjeta', 'N/A'], val: 'Transferencia' }
      ]);
    });

    document.getElementById('btnAddCliente').addEventListener('click', () => {
      const nextId = 'CLI-' + String((DATA.clientes || []).length + 1).padStart(3, '0');
      openCrudModal('➕ Nuevo Cliente', 'CAT_Clientes', 'CREATE', '', [
        { name: 'ID_Cliente', label: 'ID Cliente', val: nextId, required: true },
        { name: 'Nombre_Cliente', label: 'Nombre', val: '', required: true },
        { name: 'Tipo_Cliente', label: 'Tipo', type: 'select', options: ['Público General', 'Referido', 'Amigo', 'Conocido', 'Estudio B2B'], val: 'Público General' },
        { name: 'Zona_Domicilio', label: 'Zona / Alcaldía', val: '' },
        { name: 'Canal_Contacto', label: 'Canal', type: 'select', options: ['WhatsApp', 'Instagram', 'Web', 'Presencial'], val: 'WhatsApp' },
        { name: 'Notas_Piel_Salud', label: 'Notas de Salud / Piel', val: 'Recabar declaración de salud previa.' },
        { name: 'Expediente_Legal_Firmado', label: 'Expediente Legal Firmado', type: 'select', options: ['Pendiente', 'Sí', 'No Aplica'], val: 'Pendiente' }
      ]);
    });

    document.getElementById('btnAddProyecto').addEventListener('click', () => {
      const nextId = 'PRJ-' + String((DATA.proyectos || []).length + 1).padStart(3, '0');
      openCrudModal('➕ Nuevo Proyecto', 'CAT_Proyectos', 'CREATE', '', [
        { name: 'ID_Proyecto', label: 'ID Proyecto', val: nextId, required: true },
        { name: 'ID_Cliente', label: 'ID Cliente (ej. CLI-001)', val: '', required: true },
        { name: 'Vertical_Negocio', label: 'Vertical', type: 'select', options: ['Tatuaje', 'Arte Visual / Ilustración', 'Videojuegos / Entornos IA', 'Comunidad / Redes', 'Consultoría B2B Estudios'], val: 'Tatuaje' },
        { name: 'Concepto_Proyecto', label: 'Concepto', val: '', required: true },
        { name: 'Zona_Cuerpo', label: 'Zona del cuerpo', val: '' },
        { name: 'Tamano_cm', label: 'Tamaño cm', val: '' },
        { name: 'Estilo', label: 'Estilo', val: 'Blackwork' },
        { name: 'Fase_Diseno', label: 'Fase Diseño', type: 'select', options: ['Brief', 'Mockup', 'Ajustes', 'Stencil Listo', 'Aprobado', 'No Aplica'], val: 'Brief' },
        { name: 'Estatus_Proyecto', label: 'Estatus', type: 'select', options: ['Pendiente Fecha', 'En Curso', 'Completado', 'Pausado'], val: 'Pendiente Fecha' },
        { name: 'ID_Tarifa_Base', label: 'ID Tarifa (ej. TAR-03 / TAR-04)', val: 'TAR-03' }
      ]);
    });

    document.getElementById('btnAddSesion').addEventListener('click', () => {
      const nextId = 'SES-' + String((DATA.sesiones || []).length + 1).padStart(3, '0');
      openCrudModal('➕ Nueva Sesión (Bloque máx. 6 hrs)', 'BIT_Sesiones_Agenda', 'CREATE', '', [
        { name: 'ID_Sesion', label: 'ID Sesión', val: nextId, required: true },
        { name: 'ID_Proyecto', label: 'ID Proyecto (ej. PRJ-002)', val: '', required: true },
        { name: 'Fecha_Sesion', label: 'Fecha (YYYY-MM-DD o Por definir)', val: 'Por definir' },
        { name: 'Horario_Bloque_6hrs', label: 'Horario Bloque 6 hrs', val: 'Sábado (Después de 2:00 p.m., máx. 6 hrs)' },
        { name: 'Num_Sesion', label: 'Núm. Sesión', type: 'number', val: 1 },
        { name: 'Lugar_Sesion', label: 'Sede / Domicilio', val: '' },
        { name: 'Didi_Traslado', label: 'Traslado Didi', type: 'select', options: ['Paga cliente', 'No aplica', 'Por definir'], val: 'Paga cliente' },
        { name: 'ID_Tarifa', label: 'ID Tarifa (ej. TAR-03)', val: 'TAR-03', required: true },
        { name: 'Estatus_Cita', label: 'Estatus Cita', type: 'select', options: ['Pendiente Fecha', 'Confirmada', 'Realizada', 'Reprogramada', 'Cancelada'], val: 'Pendiente Fecha' }
      ]);
    });
  }

  // Public helpers for inline row action buttons
  window.GFTower = {
    editCliente: (id) => {
      const c = (DATA.clientes || []).find(x => x.ID_Cliente === id);
      if (!c) return;
      openCrudModal('✏️ Editar Cliente ' + id, 'CAT_Clientes', 'UPDATE', id, [
        { name: 'Zona_Domicilio', label: 'Zona / Domicilio', val: c.Zona_Domicilio },
        { name: 'Notas_Piel_Salud', label: 'Notas de Salud / Piel', val: c.Notas_Piel_Salud },
        { name: 'Expediente_Legal_Firmado', label: 'Expediente Legal Firmado', type: 'select', options: ['Pendiente', 'Sí', 'No Aplica'], val: c.Expediente_Legal_Firmado }
      ]);
    },
    editProyecto: (id) => {
      const p = (DATA.proyectos || []).find(x => x.ID_Proyecto === id);
      if (!p) return;
      openCrudModal('✏️ Editar Proyecto ' + id, 'CAT_Proyectos', 'UPDATE', id, [
        { name: 'Fase_Diseno', label: 'Fase Diseño', type: 'select', options: ['Brief', 'Mockup', 'Ajustes', 'Stencil Listo', 'Aprobado', 'No Aplica'], val: p.Fase_Diseno },
        { name: 'Estatus_Proyecto', label: 'Estatus Proyecto', type: 'select', options: ['Pendiente Fecha', 'En Curso', 'Completado', 'Pausado', 'Cancelado'], val: p.Estatus_Proyecto },
        { name: 'Agujas_Config', label: 'Configuración de Agujas', val: p.Agujas_Config }
      ]);
    },
    editSesion: (id) => {
      const s = (DATA.sesiones || []).find(x => x.ID_Sesion === id);
      if (!s) return;
      openCrudModal('✏️ Editar Sesión ' + id, 'BIT_Sesiones_Agenda', 'UPDATE', id, [
        { name: 'Fecha_Sesion', label: 'Fecha (YYYY-MM-DD o Por definir)', val: String(s.Fecha_Sesion || '').slice(0, 10) },
        { name: 'Estatus_Cita', label: 'Estatus Cita', type: 'select', options: ['Pendiente Fecha', 'Confirmada', 'Realizada', 'Reprogramada', 'Cancelada'], val: s.Estatus_Cita },
        { name: 'Horas_Reales', label: 'Horas Reales Trabajadas', type: 'number', val: s.Horas_Reales || 0 },
        { name: 'Cargo_Excedente_6hrs_MXN', label: 'Cargo Excedente (>6 hrs) MXN', type: 'number', val: s.Cargo_Excedente_6hrs_MXN || 0 },
        { name: 'Notas_Operativas', label: 'Notas Operativas', val: s.Notas_Operativas || '' }
      ]);
    },
    editInsumo: (id) => {
      const i = (DATA.inventario || []).find(x => x.ID_Insumo === id);
      if (!i) return;
      openCrudModal('✏️ Actualizar Insumo COFEPRIS · ' + id, 'CAT_Inventario_Insumos', 'UPDATE', id, [
        { name: 'Stock_Actual', label: 'Stock Actual', type: 'number', val: i.Stock_Actual },
        { name: 'Costo_Unitario_MXN', label: 'Costo Unitario MXN', type: 'number', val: i.Costo_Unitario_MXN },
        { name: 'Lote_Proveedor', label: 'Lote / Proveedor (COFEPRIS)', val: i.Lote_Proveedor },
        { name: 'Fecha_Caducidad', label: 'Fecha Caducidad (YYYY-MM-DD)', type: 'date', val: String(i.Fecha_Caducidad || '').slice(0, 10) }
      ]);
    },
    editDoc: (id) => {
      const d = (DATA.documentos || []).find(x => x.ID_Doc === id);
      if (!d) return;
      openCrudModal('✏️ Actualizar Documento ' + id, 'REG_Control_Documentos', 'UPDATE', id, [
        { name: 'Version', label: 'Versión', val: d.Version },
        { name: 'Estatus', label: 'Estatus', type: 'select', options: ['Vigente', 'En Diseño', 'Por Elaborar', 'En Revisión Legal', 'Obsoleto'], val: d.Estatus },
        { name: 'Ruta_Drive_o_Git', label: 'Ruta Drive / Git', val: d.Ruta_Drive_o_Git }
      ]);
    },
    toggleDisp: (fecha, estatus) => execCrud('CAT_Disponibilidad', 'UPDATE', fecha, { Estatus_Manual: estatus }),
    setUserStatus: (idAcc, estatus) => execCrud('SYS_Control_Accesos', 'UPDATE', idAcc, { Estatus: estatus }),
    deleteRow: (sheet, pk) => {
      if (!confirm(`⚠️ ¿Eliminar permanentemente el registro ${pk} de ${sheet}? Esta acción solo está disponible para ADMIN.`)) return;
      execCrud(sheet, 'DELETE', pk, {});
    }
  };

  initAuthUI();
  initNav();
  initCrudBindings();
  bootTower(false);
})();
