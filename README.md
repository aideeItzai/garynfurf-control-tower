# 🖤 GarynFurf Control Tower — Operación Agéntica, Finanzas 3x & Motor de Procesos COFEPRIS (Repo 2)

**Proyecto:** `PRY-IA-TECH-002_GarynFurf` (`AI-PEPITO Blueprint v1.1 · ECO-TECH`)  
**Arquitectura:** Frontend estático en GitHub Pages desacoplado de Backend JSON + RBAC SHA-256 en Google Apps Script (`Codigo.gs v2.2.1`) sobre `UCA_GarynFurf` (19 pestañas · 219 campos 1:1).

## Estructura del Repositorio

```text
garynfurf-control-tower/
├── index.html                # SPA completa (Login ADMIN / Demo Portafolio RH + 8 módulos)
├── config.js                 # Único archivo a editar (API_URL /exec + STUDIO_URL)
├── README.md                 # Documentación de despliegue
├── css/
│   └── tower-theme.css       # Design System GarynFurf (Scarlett · Obsidian · Hueso · Oro Arcano)
└── js/
    ├── demo-fallback.js      # Sandbox 100% sintético para evaluación offline / portafolio RH
    ├── tower-app.js          # Auth RBAC, KPIs 3x, CRM, Agenda, Finanzas, Inventario, Agentes IA & CRUD ADMIN
    └── tower-procesos.js     # Motor de Procesos COFEPRIS (Master Map Mermaid, Swimlanes SVG, Simulador, VoBo & Journey)
```

## Publicación en GitHub Pages (4 pasos)

1. Crea un repositorio nuevo en GitHub llamado **`garynfurf-control-tower`** (visibilidad **Public**, sin README ni `.gitignore`).
2. Edita **`config.js`** y pega tu URL `/exec` de Google Apps Script en `API_URL`.
3. Sube los archivos manteniendo exactamente las carpetas `css/` y `js/` (sin archivos ocultos).
4. En **Settings > Pages > Branch: `main` / `/ (root)` > Save**.

## Enlace Directo para CV / LinkedIn (Modo Demo RH)
Comparte con reclutadores el enlace con `?mode=demo`:
`https://aideeitzai.github.io/garynfurf-control-tower/?mode=demo`

Abrirá directamente la pestaña de **Demo Portafolio / RH**, registrará la visita en `BIT_Auditoria_Accesos` y mostrará el ecosistema completo con datos 100% ficticios sin exponer clientes ni finanzas reales.
