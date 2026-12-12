// --- TBCW OS: DESKTOP ICONS (DRAGGABLE), COMMAND PALETTE, LIGHTBOX & SETTINGS ---

const OS_PREFS_KEY = 'tbcw_os_prefs_v2';
const OS_ICON_POS_KEY = 'tbcw_os_icon_pos_v2';

const OS_ACCENTS = [
    { id: 'gold', label: 'Amber Gold', hex: '#d4a843' },
    { id: 'teal', label: 'Archival Teal', hex: '#38b5a2' },
    { id: 'crimson', label: 'Crimson', hex: '#cf4a4e' },
    { id: 'green', label: 'Phosphor', hex: '#3ca367' },
    { id: 'cobalt', label: 'Cobalt', hex: '#5289e5' }
];

const OS_WALLPAPERS = [
    { id: 'city', label: 'City Schematic' },
    { id: 'crest', label: 'Commonwealth Flag' },
    { id: 'solid', label: 'Solid Matte' }
];

const OS_ICONS_SVG = {
    dossiers: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h6l2 2h10v11H3z"/><circle cx="10.5" cy="13" r="2"/><path d="M7 17.5c.7-1.4 2-2.1 3.5-2.1s2.8.7 3.5 2.1"/><path d="M15.5 12h3M15.5 15h2.5"/></svg>',
    archives: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5"/><path d="M4 9v11h16V9"/><path d="M9 13h6M9 16.5h4"/></svg>',
    map: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/><circle cx="12" cy="11" r="1.5" fill="currentColor"/></svg>',
    hr: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><path d="M14 3H6v18h12V7z"/><path d="M14 3v4h4"/><path d="M9 12h6M9 15.5h6M9 19h3.5"/></svg>',
    admin: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l8 3.5V12c0 4.8-3.4 8-8 9-4.6-1-8-4.2-8-9V6.5z"/><path d="M9.2 12l2 2 3.8-4"/></svg>',
    settings: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="2.2" fill="var(--bg-surface)"/><circle cx="15" cy="17" r="2.2" fill="var(--bg-surface)"/></svg>',
    welcome: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16"/><path d="M7 9h10M7 13h7M7 16.5h4"/></svg>',
    login: '<svg fill="none" stroke="currentColor" stroke-width="1.65" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 3h4v18h-4M10 17l5-5-5-5M15 12H3"/></svg>'
};

let osPrefs = {
    accent: 'gold',
    wallpaper: 'city',
    crt: false,
    showShiftWidget: true,
    muted: false
};

let osIconPositions = {};

function osLoadIconPositions() {
    try {
        const raw = localStorage.getItem(OS_ICON_POS_KEY);
        osIconPositions = raw ? JSON.parse(raw) : {};
    } catch (_) {
        osIconPositions = {};
    }
}

function osSaveIconPositions() {
    try { localStorage.setItem(OS_ICON_POS_KEY, JSON.stringify(osIconPositions)); } catch (_) {}
}

function osResetIconPositions() {
    osIconPositions = {};
    osSaveIconPositions();
    osRenderDesktopAndStart();
}

function osBuildCitySchematicSvg() {
    if (typeof districtDefinitions === 'undefined' || typeof nodes === 'undefined') return '';
    const branches = (typeof activeBranches !== 'undefined' && Array.isArray(activeBranches)) ? activeBranches : [];

    const shapes = districtDefinitions.map(d => {
        const pts = (d.nodes || []).map(k => nodes[k]).filter(Boolean);
        if (!pts.length) return '';
        const pointsAttr = pts.map(p => `${p[0]},${p[1]}`).join(' ');
        const cx = Math.round(pts.reduce((s, p) => s + p[0], 0) / pts.length);
        const cy = Math.round(pts.reduce((s, p) => s + p[1], 0) / pts.length);
        const isBranch = branches.includes(d.id);
        return `
            <polygon class="wp-poly ${isBranch ? 'is-branch' : ''}" points="${pointsAttr}"></polygon>
            <text class="wp-label ${isBranch ? 'is-branch' : ''}" x="${cx}" y="${cy}">${escapeHtml(d.id)}</text>
        `;
    }).join('');

    return `<svg class="wp-city-svg" viewBox="0 0 1060 1000" xmlns="http://www.w3.org/2000/svg">${shapes}</svg>`;
}

function osRenderWallpaper() {
    const wp = byId('desktop-wallpaper');
    const lockBg = byId('lock-bg-layer');
    const citySvg = osBuildCitySchematicSvg();

    if (lockBg && !lockBg.innerHTML && citySvg) {
        lockBg.innerHTML = citySvg;
    }

    if (!wp) return;
    if (osPrefs.wallpaper === 'solid') {
        wp.innerHTML = '';
        return;
    }
    if (osPrefs.wallpaper === 'crest') {
        wp.innerHTML = `
            <svg class="wp-crest-svg" viewBox="0 0 100 60" xmlns="http://www.w3.org/2000/svg">
                <polygon points="0,0 50,30 0,60" fill="#000000" />
                <polygon points="100,0 50,30 100,60" fill="#000000" />
                <polygon points="0,0 100,0 50,30" fill="#ffffff" />
                <polygon points="0,60 100,60 50,30" fill="#ffffff" />
                <line x1="0" y1="0" x2="100" y2="60" stroke="#1d4ed8" stroke-width="8" />
                <line x1="0" y1="60" x2="100" y2="0" stroke="#1d4ed8" stroke-width="8" />
                <line x1="50" y1="0" x2="50" y2="60" stroke="#eab308" stroke-width="10" />
                <line x1="0" y1="30" x2="100" y2="30" stroke="#eab308" stroke-width="10" />
            </svg>`;
        return;
    }
    wp.innerHTML = citySvg;
}

function osLoadPrefs() {
    osLoadIconPositions();
    try {
        const raw = localStorage.getItem(OS_PREFS_KEY);
        if (raw) osPrefs = { ...osPrefs, ...JSON.parse(raw) };
    } catch (_) {}
    osApplyPrefs();
}

function osSavePrefs() {
    try { localStorage.setItem(OS_PREFS_KEY, JSON.stringify(osPrefs)); } catch (_) {}
    osApplyPrefs();
}

function osApplyPrefs() {
    document.documentElement.setAttribute('data-accent', osPrefs.accent || 'gold');
    document.body.classList.toggle('crt-on', Boolean(osPrefs.crt));
    window.tbcwAudioMuted = Boolean(osPrefs.muted);

    const muteBtn = byId('btn-mute');
    if (muteBtn) muteBtn.innerText = osPrefs.muted ? 'Audio: Off' : 'Audio: On';

    const approved = typeof authIsApprovedRole === 'function' && authProfile && authIsApprovedRole(authProfile.role);
    const widget = byId('desktop-widget-shift');
    if (widget) {
        widget.classList.toggle('hidden', !approved || !osPrefs.showShiftWidget);
    }
    osRenderWallpaper();
}

function osGetRole() {
    return (typeof authProfile !== 'undefined' && authProfile && authProfile.role) ? authProfile.role : 'guest';
}

function osGetAppsCatalog() {
    const role = osGetRole();
    const isApproved = role === 'base' || role === 'extended' || role === 'admin';
    const isAdmin = role === 'admin';
    const isGuest = role === 'guest';

    const list = [];
    if (!isApproved) {
        list.push({ id: 'welcome', code: 'WEL-00', label: 'Welcome', icon: 'welcome', locked: false, open: openWelcomeApp });
    }
    list.push({ id: 'dossiers', code: 'DOS-01', label: 'Dossiers', icon: 'dossiers', locked: !isApproved, open: openDossiersApp });
    list.push({ id: 'archives', code: 'ARC-02', label: 'Lore Archives', icon: 'archives', locked: !isApproved, open: openArchivesApp });
    list.push({ id: 'map', code: 'MAP-03', label: 'City Map', icon: 'map', locked: false, open: openMapApp });
    if (!isGuest) {
        list.push({ id: 'hr', code: 'HR-04', label: 'HR Terminal', icon: 'hr', locked: false, open: openHrApp });
    }
    if (isAdmin) {
        list.push({ id: 'admin', code: 'ADM-05', label: 'Admin', icon: 'admin', locked: false, open: openAdminApp });
    }
    list.push({ id: 'settings', code: 'SET-06', label: 'Settings', icon: 'settings', locked: false, open: openSettingsApp });
    if (isGuest) {
        list.push({ id: 'login', code: 'AUTH', label: 'Sign in', icon: 'login', locked: false, open: () => authOpenModal('login') });
    }
    return list;
}

function osBindDesktopIconDrag(btn, app) {
    let dragged = false;

    btn.addEventListener('mousedown', e => {
        if (e.button !== 0 || (typeof wmIsMobile === 'function' && wmIsMobile())) return;
        dragged = false;

        const desktop = byId('os-desktop');
        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = btn.offsetLeft;
        const origTop = btn.offsetTop;
        const maxX = Math.max(16, (desktop ? desktop.clientWidth : window.innerWidth) - btn.offsetWidth - 16);
        const maxY = Math.max(16, (desktop ? desktop.clientHeight : window.innerHeight) - btn.offsetHeight - 16);

        const onMove = ev => {
            const dx = ev.clientX - startX;
            const dy = ev.clientY - startY;
            if (!dragged && Math.hypot(dx, dy) < 6) return;
            dragged = true;
            btn.classList.add('is-dragging');
            const nx = Math.min(maxX, Math.max(12, origLeft + dx));
            const ny = Math.min(maxY, Math.max(12, origTop + dy));
            btn.style.left = nx + 'px';
            btn.style.top = ny + 'px';
        };

        const onUp = () => {
            document.removeEventListener('mousemove', onMove);
            document.removeEventListener('mouseup', onUp);
            if (!dragged) return;
            btn.classList.remove('is-dragging');
            const snappedX = Math.min(maxX, Math.max(16, Math.round(btn.offsetLeft / 16) * 16));
            const snappedY = Math.min(maxY, Math.max(16, Math.round(btn.offsetTop / 16) * 16));
            btn.style.left = snappedX + 'px';
            btn.style.top = snappedY + 'px';
            osIconPositions[app.id] = { x: snappedX, y: snappedY };
            osSaveIconPositions();
        };

        document.addEventListener('mousemove', onMove);
        document.addEventListener('mouseup', onUp);
    });

    btn.addEventListener('click', () => {
        if (dragged) {
            dragged = false;
            return;
        }
        osLaunchApp(app);
    });
}

function osRenderDesktopAndStart() {
    const grid = byId('desktop-icons');
    const startList = byId('start-menu-list');
    const startMeta = byId('start-user-meta');
    const apps = osGetAppsCatalog();

    if (startMeta) {
        const p = authProfile || authGuestProfile();
        startMeta.innerText = p.role === 'guest'
            ? 'Guest session'
            : `${p.callsign || 'Operative'} · ${p.role || 'base'}`;
    }

    if (grid) {
        grid.innerHTML = '';
        apps.forEach((app, idx) => {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'desktop-icon' + (app.locked ? ' is-locked' : '');
            btn.dataset.appId = app.id;
            btn.innerHTML = `
                <span class="desktop-icon-box">
                    ${OS_ICONS_SVG[app.icon] || OS_ICONS_SVG.welcome}
                    ${app.locked ? '<span class="desktop-icon-lock">LOCK</span>' : ''}
                </span>
                <span class="desktop-icon-label">${escapeHtml(app.label)}</span>
            `;

            const saved = osIconPositions[app.id];
            const col = Math.floor(idx / 6);
            const row = idx % 6;
            const posX = saved ? saved.x : (16 + col * 108);
            const posY = saved ? saved.y : (16 + row * 94);
            btn.style.left = posX + 'px';
            btn.style.top = posY + 'px';

            osBindDesktopIconDrag(btn, app);
            grid.appendChild(btn);
        });
    }

    if (startList) {
        const discordUrl = typeof DISCORD_INVITE_URL !== 'undefined' ? DISCORD_INVITE_URL : '#';
        startList.innerHTML = `
            <button type="button" class="start-item" id="start-act-search" role="menuitem">
                <span>Quick search</span>
                <span class="mono" style="color:var(--ink-muted);font-size:10px;">Ctrl+K</span>
            </button>
            <button type="button" class="start-item" id="start-act-desktop" role="menuitem">
                <span>Show desktop</span>
                <span class="mono" style="color:var(--ink-muted);font-size:10px;">Min all</span>
            </button>
            <button type="button" class="start-item" id="start-act-close-all" role="menuitem">
                <span>Close all windows</span>
                <span class="mono" style="color:var(--ink-muted);font-size:10px;">Clear</span>
            </button>
            <button type="button" class="start-item" id="start-act-settings" role="menuitem">
                <span>Workstation settings</span>
                <span class="mono" style="color:var(--ink-muted);font-size:10px;">Prefs</span>
            </button>
            <a class="start-item" href="${escapeHtml(discordUrl)}" target="_blank" rel="noopener" role="menuitem">
                <span>Discord server</span>
                <span class="mono" style="color:var(--ink-muted);font-size:10px;">External</span>
            </a>
        `;

        startList.querySelector('#start-act-search')?.addEventListener('click', () => {
            osToggleStartMenu(false);
            osOpenCmdk();
        });
        startList.querySelector('#start-act-desktop')?.addEventListener('click', () => {
            osToggleStartMenu(false);
            wmMinimizeAll();
            safePlaySound('winMin');
        });
        startList.querySelector('#start-act-close-all')?.addEventListener('click', () => {
            osToggleStartMenu(false);
            wmCloseAll();
            safePlaySound('winClose');
        });
        startList.querySelector('#start-act-settings')?.addEventListener('click', () => {
            osToggleStartMenu(false);
            openSettingsApp();
        });
    }
}

function osLaunchApp(app) {
    if (app.locked) {
        safePlaySound('error');
        wmOpen({
            id: 'access-denied',
            code: 'SEC',
            title: 'Access denied',
            width: 380,
            height: 220,
            contentHtml: `
                <div class="mono" style="color:var(--danger);font-weight:700;margin-bottom:8px;">Clearance required</div>
                <p style="color:var(--ink-secondary);margin:0 0 16px;">
                    <strong>${escapeHtml(app.label)}</strong> requires verified Commonwealth clearance. Sign in with your operative credentials or submit an application.
                </p>
                <div style="display:flex;gap:8px;">
                    <button type="button" class="btn btn-accent" id="btn-denied-login">Sign in</button>
                    <button type="button" class="btn" id="btn-denied-apply">Apply</button>
                </div>
            `,
            onMount: body => {
                body.querySelector('#btn-denied-login')?.addEventListener('click', () => { wmClose('access-denied'); authOpenModal('login'); });
                body.querySelector('#btn-denied-apply')?.addEventListener('click', () => { wmClose('access-denied'); authOpenModal('apply'); });
            }
        });
        return;
    }
    if (typeof app.open === 'function') app.open();
}

function osToggleStartMenu(force) {
    const menu = byId('os-start-menu');
    const btn = byId('btn-start-menu');
    if (!menu || !btn) return;
    const next = force !== undefined ? force : menu.classList.contains('hidden');
    menu.classList.toggle('hidden', !next);
    btn.classList.toggle('is-open', next);
    btn.setAttribute('aria-expanded', next ? 'true' : 'false');
}

// --- LIGHTBOX ---

function osOpenLightbox(src, caption = '') {
    const box = byId('os-lightbox');
    const img = byId('os-lb-img');
    const cap = byId('os-lb-caption');
    if (!box || !img || !src) return;
    img.src = src;
    img.alt = caption || 'Attached image';
    if (cap) cap.innerText = caption || '';
    box.classList.remove('hidden');
    byId('os-lb-close')?.focus();
}

function osCloseLightbox() {
    const box = byId('os-lightbox');
    const img = byId('os-lb-img');
    if (!box) return;
    box.classList.add('hidden');
    if (img) img.src = '';
}

// --- COMMAND PALETTE (Ctrl+K) ---

let cmdkItems = [];
let cmdkIndex = 0;

function osBuildCmdkItems(query) {
    const q = String(query || '').trim().toLowerCase();
    const role = osGetRole();
    const isApproved = role === 'base' || role === 'extended' || role === 'admin';
    const items = [];

    osGetAppsCatalog().forEach(app => {
        if (app.locked) return;
        items.push({
            kind: 'App',
            label: app.label,
            sub: app.code,
            run: () => osLaunchApp(app)
        });
    });

    if (isApproved && Array.isArray(dossiers)) {
        dossiers.forEach(d => {
            items.push({
                kind: 'Dossier',
                label: `${d.id}: ${d.name || 'Unnamed'}`,
                sub: `${d.grade || ''} ${d.district || ''}`.trim(),
                search: `${d.id} ${d.name} ${d.district} ${d.grade} ${(d.tags || []).join(' ')}`,
                run: () => { if (typeof openDossierWindow === 'function') openDossierWindow(d.id); }
            });
        });
    }

    if (isApproved && Array.isArray(lore_chapters)) {
        lore_chapters.forEach(doc => {
            items.push({
                kind: 'Archive',
                label: `${doc.id}: ${doc.title || 'Untitled'}`,
                sub: doc.section || 'misc',
                search: `${doc.id} ${doc.title} ${doc.section} ${(doc.tags || []).join(' ')} ${(doc.districts || []).join(' ')}`,
                run: () => { if (typeof openLoreDocWindow === 'function') openLoreDocWindow(doc.id); }
            });
        });
    }

    if (!q) return items.slice(0, 14);
    return items.filter(it => `${it.label} ${it.sub} ${it.search || ''}`.toLowerCase().includes(q)).slice(0, 16);
}

function osRenderCmdkList() {
    const listEl = byId('os-cmdk-list');
    if (!listEl) return;

    if (!cmdkItems.length) {
        listEl.innerHTML = '<div class="os-state-box">No matching entries.</div>';
        return;
    }

    if (cmdkIndex >= cmdkItems.length) cmdkIndex = 0;
    if (cmdkIndex < 0) cmdkIndex = cmdkItems.length - 1;

    listEl.innerHTML = cmdkItems.map((it, idx) => `
        <button type="button" class="cmdk-item ${idx === cmdkIndex ? 'is-active' : ''}" data-cmdk-idx="${idx}">
            <span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
                <strong>${escapeHtml(it.label)}</strong>
                ${it.sub ? `<span class="mono" style="margin-left:8px;font-size:11px;color:var(--ink-muted);">${escapeHtml(it.sub)}</span>` : ''}
            </span>
            <span class="cmdk-item-kind">${escapeHtml(it.kind)}</span>
        </button>
    `).join('');

    listEl.querySelectorAll('[data-cmdk-idx]').forEach(btn => {
        btn.addEventListener('click', () => {
            const item = cmdkItems[Number(btn.dataset.cmdkIdx)];
            osCloseCmdk();
            if (item && typeof item.run === 'function') item.run();
        });
    });
}

function osOpenCmdk() {
    const bd = byId('os-cmdk-backdrop');
    const inp = byId('os-cmdk-input');
    if (!bd || !inp) return;
    osToggleStartMenu(false);
    safePlaySound('palette');
    bd.classList.remove('hidden');
    inp.value = '';
    cmdkIndex = 0;
    cmdkItems = osBuildCmdkItems('');
    osRenderCmdkList();
    inp.focus();
}

function osCloseCmdk() {
    byId('os-cmdk-backdrop')?.classList.add('hidden');
}

// --- SYSTEM APPLICATIONS ---

function openSettingsApp() {
    wmOpen({
        id: 'app-settings',
        code: 'SET-06',
        title: 'Settings',
        width: 470,
        height: 510,
        contentHtml: `
            <div class="settings-group">
                <h3 class="settings-title">Desktop wallpaper</h3>
                <div class="accent-grid">
                    ${OS_WALLPAPERS.map(w => `
                        <button type="button" class="accent-choice ${osPrefs.wallpaper === w.id ? 'is-active' : ''}" data-set-wp="${w.id}">
                            <span>${w.label}</span>
                        </button>
                    `).join('')}
                </div>
            </div>

            <div class="settings-group">
                <h3 class="settings-title">Accent color</h3>
                <div class="accent-grid">
                    ${OS_ACCENTS.map(a => `
                        <button type="button" class="accent-choice ${osPrefs.accent === a.id ? 'is-active' : ''}" data-set-accent="${a.id}">
                            <span class="accent-dot" style="background:${a.hex};"></span>
                            <span>${a.label}</span>
                        </button>
                    `).join('')}
                </div>
            </div>

            <div class="settings-group">
                <h3 class="settings-title">Display &amp; Audio</h3>
                <div class="toggle-row">
                    <span>Subtle CRT scanlines</span>
                    <button type="button" class="btn ${osPrefs.crt ? 'btn-accent' : ''}" id="set-toggle-crt">${osPrefs.crt ? 'On' : 'Off'}</button>
                </div>
                <div class="toggle-row">
                    <span>Desktop On-Shift widget</span>
                    <button type="button" class="btn ${osPrefs.showShiftWidget ? 'btn-accent' : ''}" id="set-toggle-widget">${osPrefs.showShiftWidget ? 'Shown' : 'Hidden'}</button>
                </div>
                <div class="toggle-row">
                    <span>Interface audio</span>
                    <button type="button" class="btn ${!osPrefs.muted ? 'btn-accent' : ''}" id="set-toggle-sfx">${!osPrefs.muted ? 'On' : 'Muted'}</button>
                </div>
                <div class="toggle-row">
                    <span>Desktop icon layout</span>
                    <button type="button" class="btn" id="set-reset-icons">Reset positions</button>
                </div>
            </div>

            <div class="settings-group" style="margin-bottom:0;display:flex;justify-content:space-between;align-items:center;">
                <span class="mono" style="font-size:11px;color:var(--ink-muted);">TBCW Workstation OS 2.0</span>
                <button type="button" class="btn" id="set-lock-btn">Lock screen</button>
            </div>
        `,
        onMount: body => {
            body.querySelectorAll('[data-set-wp]').forEach(btn => {
                btn.addEventListener('click', () => {
                    osPrefs.wallpaper = btn.dataset.setWp;
                    osSavePrefs();
                    safePlaySound('toggle');
                    openSettingsApp();
                });
            });
            body.querySelectorAll('[data-set-accent]').forEach(btn => {
                btn.addEventListener('click', () => {
                    osPrefs.accent = btn.dataset.setAccent;
                    osSavePrefs();
                    safePlaySound('toggle');
                    openSettingsApp();
                });
            });
            body.querySelector('#set-toggle-crt')?.addEventListener('click', () => {
                osPrefs.crt = !osPrefs.crt;
                osSavePrefs();
                safePlaySound('toggle');
                openSettingsApp();
            });
            body.querySelector('#set-toggle-widget')?.addEventListener('click', () => {
                osPrefs.showShiftWidget = !osPrefs.showShiftWidget;
                osSavePrefs();
                safePlaySound('toggle');
                openSettingsApp();
            });
            body.querySelector('#set-toggle-sfx')?.addEventListener('click', () => {
                osPrefs.muted = !osPrefs.muted;
                osSavePrefs();
                if (!osPrefs.muted) safePlaySound('toggle');
                openSettingsApp();
            });
            body.querySelector('#set-reset-icons')?.addEventListener('click', () => {
                osResetIconPositions();
                safePlaySound('click');
            });
            body.querySelector('#set-lock-btn')?.addEventListener('click', () => {
                if (typeof lockWorkstation === 'function') lockWorkstation();
            });
        }
    });
}

function openWelcomeApp() {
    const role = osGetRole();
    const isPending = role === 'pending';
    const discordUrl = typeof DISCORD_INVITE_URL !== 'undefined' ? DISCORD_INVITE_URL : '#';
    const briefs = Array.isArray(window.tbcwPublicBriefs) ? window.tbcwPublicBriefs : [];

    const briefsHtml = briefs.length
        ? briefs.map(b => `
            <div class="settings-group">
                <div class="mono" style="color:var(--accent);font-size:11px;margin-bottom:6px;">${escapeHtml(b.doc_id || 'BRIEF')}: ${escapeHtml(b.title)}</div>
                <div class="mono" style="font-size:12px;color:var(--ink-secondary);white-space:pre-wrap;">${escapeHtml(b.content || '')}</div>
            </div>
        `).join('')
        : '';

    wmOpen({
        id: 'app-welcome',
        code: 'WEL-00',
        title: isPending ? 'Application status' : 'Welcome',
        width: 560,
        height: 420,
        contentHtml: `
            <div class="settings-group" style="border-color:var(--accent-border);">
                <h3 class="settings-title">${isPending ? 'Pending clearance' : 'The Backstreets Commonwealth'}</h3>
                <p style="margin:0 0 14px;color:var(--ink-secondary);">
                    ${isPending
                        ? 'Your account is active in pending mode awaiting Administrator approval. Open HR Terminal to create or update your main operative dossier.'
                        : 'Public workstation session active. Full personnel dossiers and internal archives require verified Commonwealth clearance.'}
                </p>
                <div style="display:flex;gap:8px;flex-wrap:wrap;">
                    ${isPending
                        ? '<button type="button" class="btn btn-accent" id="wel-open-hr">Open HR Terminal</button>'
                        : '<button type="button" class="btn btn-accent" id="wel-login">Sign in</button><button type="button" class="btn" id="wel-apply">Apply to join</button>'}
                    <a href="${escapeHtml(discordUrl)}" target="_blank" rel="noopener" class="btn btn-ghost">Discord server</a>
                </div>
            </div>
            ${briefsHtml}
        `,
        onMount: body => {
            body.querySelector('#wel-login')?.addEventListener('click', () => authOpenModal('login'));
            body.querySelector('#wel-apply')?.addEventListener('click', () => authOpenModal('apply'));
            body.querySelector('#wel-open-hr')?.addEventListener('click', () => openHrApp());
        }
    });
}

function openDossiersApp() {
    if (typeof mountDossiersWindow === 'function') return mountDossiersWindow();
}

function openArchivesApp(section = 'all') {
    if (typeof mountArchivesWindow === 'function') return mountArchivesWindow(section);
}

function openMapApp(focusDistrict = '') {
    if (typeof mountMapWindow === 'function') return mountMapWindow(focusDistrict);
}

function openHrApp() {
    if (typeof mountHrWindow === 'function') return mountHrWindow();
}

function openAdminApp() {
    if (typeof mountAdminWindow === 'function') return mountAdminWindow();
}
