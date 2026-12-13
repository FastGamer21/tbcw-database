// --- TBCW OS: ENTRY POINT, LOCK SCREEN, SPLASH & SESSION ---

let bootFinished = false;
let bootTimers = [];

function startSystemClocks() {
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const tick = () => {
        const now = new Date();
        const t = now.toTimeString().slice(0, 8);
        const tb = byId('tb-clock');
        const lc = byId('lock-clock');
        const bigTime = byId('lock-big-time');
        const bigDate = byId('lock-big-date');
        if (tb) tb.innerText = t;
        if (lc) lc.innerText = t;
        if (bigTime) bigTime.innerText = t.slice(0, 5);
        if (bigDate) bigDate.innerText = `${days[now.getDay()]}, ${now.getDate()} ${months[now.getMonth()]} ${now.getFullYear()}`;
    };
    tick();
    setInterval(tick, 1000);
}

// --- CLOCK IN / OUT & ON-SHIFT WIDGET ---

function applyClockUI(clk) {
    const trayBtn = byId('btn-clock');
    const mobileBtn = byId('btn-mobile-clock');
    const rankEl = byId('rank-badge');

    const active = Boolean(clk);
    if (trayBtn) {
        trayBtn.classList.toggle('hidden', !active);
        if (active) {
            trayBtn.innerText = clk.state === 'in' ? 'Clock out' : 'Clock in';
            trayBtn.classList.toggle('clocked-in', clk.state === 'in');
        }
    }
    if (mobileBtn) {
        mobileBtn.classList.toggle('hidden', !active);
        if (active) mobileBtn.classList.toggle('is-active', clk.state === 'in');
    }
    if (rankEl && active) {
        rankEl.innerText = `Rank: ${clk.rank} · ${clk.days}d ${clk.hours}h`;
    }
}

async function refreshOnShiftWidget(approved) {
    const list = byId('on-shift-list');
    const count = byId('on-shift-count');
    osApplyPrefs();
    if (!approved || !list || !count || typeof dbActiveShiftMembers !== 'function') return;

    try {
        const active = await dbActiveShiftMembers();
        count.innerText = String(active.length);
        list.innerHTML = active.length
            ? active.map(m => `<li><span class="widget-shift-dot"></span>${escapeHtml(m.callsign || 'Operative')}</li>`).join('')
            : '<li style="color:var(--ink-muted);">Nobody on shift</li>';
    } catch (_) {
        count.innerText = '0';
    }
}

async function handleClockToggle() {
    if (typeof dbClockToggle !== 'function') return;
    try {
        const clk = await dbClockToggle();
        applyClockUI(clk);
        await refreshOnShiftWidget(true);
        safePlaySound('keycardUse');
    } catch (err) {
        console.warn('Clock toggle error:', err);
    }
}

// Hook for dbLoadContent() guest briefs
window.dbFillGuestBrief = function (rows) {
    window.tbcwPublicBriefs = Array.isArray(rows) ? rows : [];
};

// --- SESSION & AUTH SYNC ---

async function applyAuthenticatedState(profile) {
    const p = profile || authGuestProfile();
    authProfile = p;
    const isApproved = authIsApprovedRole(p.role);

    authUpdateBadge(p);
    const badgeEl = byId('auth-badge');
    if (badgeEl) {
        badgeEl.innerText = (!p.id || p.role === 'guest')
            ? 'Guest'
            : `${p.callsign || 'Operative'} · ${p.role || 'base'}`;
    }
    if (typeof authSyncKeycardProfile === 'function') {
        authSyncKeycardProfile(p);
    }

    if (typeof dbLoadContent === 'function') {
        try {
            await dbLoadContent();
        } catch (err) {
            console.warn('Content load failed:', err);
        }
    }

    if (isApproved && typeof dbClockStatus === 'function') {
        try {
            applyClockUI(await dbClockStatus());
        } catch (_) {
            applyClockUI(null);
        }
    } else {
        applyClockUI(null);
    }

    await refreshOnShiftWidget(isApproved);
    osRenderDesktopAndStart();
    if (bootFinished) osHandleHashRoute();
}

// --- DIRECT HASH LINKS (#dossiers/TBCW-001, #archives/DOC-ID, #map/U) ---

function osSetRouteHash(route, param = '') {
    const next = param ? `#${route}/${encodeURIComponent(param)}` : `#${route}`;
    if (window.location.hash !== next) {
        try { history.replaceState(null, '', next); } catch (_) {}
    }
}

function osHandleHashRoute() {
    const raw = String(window.location.hash || '').replace(/^#\/?/, '').trim();
    if (!raw) return;
    const slash = raw.indexOf('/');
    const route = (slash === -1 ? raw : raw.slice(0, slash)).toLowerCase();
    const param = slash === -1 ? '' : decodeURIComponent(raw.slice(slash + 1)).trim();
    const role = typeof osGetRole === 'function' ? osGetRole() : 'guest';
    const isApproved = role === 'base' || role === 'extended' || role === 'admin';

    if (route === 'dossiers' && isApproved) {
        if (param && typeof openDossierWindow === 'function') openDossierWindow(param);
        else if (typeof openDossiersApp === 'function') openDossiersApp();
    } else if (route === 'archives' && isApproved) {
        if (param && typeof openLoreDocWindow === 'function') openLoreDocWindow(param);
        else if (typeof openArchivesApp === 'function') openArchivesApp();
    } else if (route === 'map') {
        if (typeof openMapApp === 'function') openMapApp(param);
    } else if (route === 'hr' && role !== 'guest') {
        if (typeof openHrApp === 'function') openHrApp();
    } else if (route === 'admin' && role === 'admin') {
        if (typeof openAdminApp === 'function') openAdminApp();
    }
}

// --- LOCK SCREEN & SPLASH ---

function lockWorkstation() {
    osToggleStartMenu(false);
    if (typeof wmToggleMobileTasksSheet === 'function') wmToggleMobileTasksSheet(false);
    if (window.location.hash && typeof history.replaceState === 'function') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    bootFinished = false;
    const mainUi = byId('main-ui');
    const initScreen = byId('init-screen');
    if (mainUi) {
        mainUi.classList.add('opacity-0');
        setTimeout(() => mainUi.classList.add('hidden'), 260);
    }
    if (initScreen) {
        initScreen.classList.remove('hidden');
        requestAnimationFrame(() => initScreen.classList.remove('opacity-0'));
    }
}

function enterDesktop() {
    if (bootFinished) return;
    bootFinished = true;
    bootTimers.forEach(t => clearTimeout(t));
    bootTimers = [];

    const initScreen = byId('init-screen');
    const bootScreen = byId('boot-screen');
    const mainUi = byId('main-ui');

    if (initScreen) initScreen.classList.add('hidden');
    if (bootScreen) {
        bootScreen.classList.add('opacity-0');
        setTimeout(() => bootScreen.classList.add('hidden'), 240);
    }
    if (mainUi) {
        mainUi.classList.remove('hidden');
        mainUi.classList.add('is-entering');
        requestAnimationFrame(() => mainUi.classList.remove('opacity-0'));
        setTimeout(() => mainUi.classList.remove('is-entering'), 500);
    }
    osHandleHashRoute();
}

function startSplashSequence() {
    const initScreen = byId('init-screen');
    const bootScreen = byId('boot-screen');
    const bootText = byId('boot-text');

    safePlaySound('terminalStart');
    if (initScreen) {
        initScreen.classList.add('opacity-0');
        setTimeout(() => initScreen.classList.add('hidden'), 240);
    }
    if (bootScreen) {
        bootScreen.classList.remove('hidden');
        requestAnimationFrame(() => bootScreen.classList.remove('opacity-0'));
    }

    const roleLabel = (authProfile && authProfile.role ? authProfile.role : 'guest').toUpperCase();
    const lines = [
        'Loading workstation services...',
        `Session clearance: ${roleLabel}`,
        'Ready.'
    ];
    if (bootText) bootText.innerHTML = '';

    lines.forEach((line, idx) => {
        bootTimers.push(setTimeout(() => {
            if (!bootText) return;
            const div = document.createElement('div');
            div.textContent = line;
            bootText.appendChild(div);
        }, idx * 280));
    });

    bootTimers.push(setTimeout(enterDesktop, 1200));
}

// --- EVENTS ---

function bindOsEvents() {
    byId('btn-unlock-os')?.addEventListener('click', startSplashSequence);
    byId('boot-screen')?.addEventListener('click', enterDesktop);
    byId('boot-screen')?.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') enterDesktop();
    });

    byId('btn-cmdk-open')?.addEventListener('click', () => osOpenCmdk());
    byId('btn-mobile-search')?.addEventListener('click', () => osOpenCmdk());
    byId('os-cmdk-close')?.addEventListener('click', () => osCloseCmdk());
    byId('os-cmdk-backdrop')?.addEventListener('click', e => {
        if (e.target.id === 'os-cmdk-backdrop') osCloseCmdk();
    });
    byId('os-cmdk-input')?.addEventListener('input', e => {
        cmdkIndex = 0;
        cmdkItems = osBuildCmdkItems(e.target.value);
        osRenderCmdkList();
    });
    byId('os-cmdk-input')?.addEventListener('keydown', e => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            cmdkIndex += 1;
            osRenderCmdkList();
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            cmdkIndex -= 1;
            osRenderCmdkList();
        } else if (e.key === 'Enter') {
            e.preventDefault();
            const item = cmdkItems[cmdkIndex];
            osCloseCmdk();
            if (item && typeof item.run === 'function') item.run();
        }
    });

    byId('os-lb-close')?.addEventListener('click', () => osCloseLightbox());
    byId('os-lightbox')?.addEventListener('click', e => {
        if (e.target.id === 'os-lightbox') osCloseLightbox();
    });
    document.addEventListener('click', e => {
        const refBtn = e.target.closest('.doc-ref');
        if (refBtn && !refBtn.closest('[contenteditable="true"]')) {
            const code = refBtn.getAttribute('data-ref');
            if (!code) return;
            if (Array.isArray(dossiers) && dossiers.some(d => d.id === code) && typeof openDossierWindow === 'function') {
                openDossierWindow(code);
            } else if (Array.isArray(lore_chapters) && lore_chapters.some(l => l.id === code) && typeof openLoreDocWindow === 'function') {
                openLoreDocWindow(code);
            }
            return;
        }
        const img = e.target.closest('img.dos-inline-img');
        if (img && img.src && !img.closest('[contenteditable="true"]')) {
            osOpenLightbox(img.src, img.alt || '');
        }
    });

    byId('btn-lock-login')?.addEventListener('click', () => authOpenModal('login'));
    byId('btn-lock-apply')?.addEventListener('click', () => authOpenModal('apply'));
    byId('btn-header-login')?.addEventListener('click', () => { osToggleStartMenu(false); authOpenModal('login'); });
    byId('btn-header-apply')?.addEventListener('click', () => authOpenModal('apply'));
    byId('btn-close-auth')?.addEventListener('click', () => authCloseModal());
    byId('auth-tab-login')?.addEventListener('click', () => authSetModalTab('login'));
    byId('auth-tab-apply')?.addEventListener('click', () => authSetModalTab('apply'));

    byId('btn-start-menu')?.addEventListener('click', e => {
        e.stopPropagation();
        safePlaySound('palette');
        osToggleStartMenu();
    });

    byId('btn-start-lock')?.addEventListener('click', lockWorkstation);

    document.addEventListener('click', e => {
        const menu = byId('os-start-menu');
        if (menu && !menu.classList.contains('hidden') && !e.target.closest('#os-start-menu') && !e.target.closest('#btn-start-menu')) {
            osToggleStartMenu(false);
        }
    });

    byId('btn-clock')?.addEventListener('click', handleClockToggle);
    byId('btn-widget-clock')?.addEventListener('click', handleClockToggle);
    byId('btn-mobile-clock')?.addEventListener('click', handleClockToggle);

    byId('btn-mute')?.addEventListener('click', () => {
        osPrefs.muted = !osPrefs.muted;
        osSavePrefs();
        if (!osPrefs.muted) safePlaySound('toggle');
    });

    byId('btn-mobile-home')?.addEventListener('click', () => {
        if (typeof wmToggleMobileTasksSheet === 'function') wmToggleMobileTasksSheet(false);
        wmMinimizeAll();
        safePlaySound('winMin');
    });
    byId('btn-mobile-tasks')?.addEventListener('click', () => {
        wmToggleMobileTasksSheet();
        safePlaySound('palette');
    });
    byId('btn-mobile-tasks-close')?.addEventListener('click', () => {
        wmToggleMobileTasksSheet(false);
        safePlaySound('click');
    });
    byId('btn-mobile-close-all')?.addEventListener('click', () => {
        wmCloseAll();
        wmToggleMobileTasksSheet(false);
        safePlaySound('winClose');
    });
    byId('btn-mobile-settings')?.addEventListener('click', () => {
        if (typeof wmToggleMobileTasksSheet === 'function') wmToggleMobileTasksSheet(false);
        openSettingsApp();
    });

    byId('btn-logout')?.addEventListener('click', async () => {
        osToggleStartMenu(false);
        wmCloseAll();
        await authSignOut();
        await applyAuthenticatedState(authGuestProfile());
    });

    byId('auth-panel-login')?.addEventListener('submit', async e => {
        e.preventDefault();
        const callsign = getVal('auth-login-callsign');
        const password = getVal('auth-login-password');
        setText('auth-login-msg', 'VERIFYING...');
        const res = await authSignInByCode(`${callsign}-${password}`);
        if (!res.ok) {
            safePlaySound('error');
            setText('auth-login-msg', res.message || 'ACCESS DENIED');
            return;
        }
        safePlaySound('keycardUse');
        authCloseModal();
        await applyAuthenticatedState(res.profile);
        if (!bootFinished) startSplashSequence();
    });

    byId('auth-panel-apply')?.addEventListener('submit', async e => {
        e.preventDefault();
        const callsign = getVal('auth-apply-callsign');
        const pass = getVal('auth-apply-password');
        const confirm = getVal('auth-apply-confirm');
        setText('auth-apply-msg', 'SUBMITTING APPLICATION...');
        const res = await authSignUp(callsign, pass, confirm);
        if (!res.ok) {
            setText('auth-apply-msg', res.message || 'APPLICATION FAILED');
            return;
        }
        authCloseModal();
        await applyAuthenticatedState(res.profile);
        if (!bootFinished) startSplashSequence();
    });

    window.addEventListener('hashchange', () => {
        if (bootFinished) osHandleHashRoute();
    });

    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
            e.preventDefault();
            if (!bootFinished) return;
            const bd = byId('os-cmdk-backdrop');
            if (bd && !bd.classList.contains('hidden')) osCloseCmdk();
            else osOpenCmdk();
            return;
        }
        if (e.key !== 'Escape') return;
        const lb = byId('os-lightbox');
        if (lb && !lb.classList.contains('hidden')) {
            osCloseLightbox();
            return;
        }
        const cmdk = byId('os-cmdk-backdrop');
        if (cmdk && !cmdk.classList.contains('hidden')) {
            osCloseCmdk();
            return;
        }
        const authModal = byId('auth-modal');
        if (authModal && !authModal.classList.contains('hidden')) {
            authCloseModal();
            return;
        }
        const menu = byId('os-start-menu');
        if (menu && !menu.classList.contains('hidden')) {
            osToggleStartMenu(false);
            return;
        }
        if (typeof wmFocusedId !== 'undefined' && wmFocusedId && typeof wmClose === 'function') {
            wmClose(wmFocusedId);
        }
    });
}

// --- BOOTSTRAP ---

document.addEventListener('DOMContentLoaded', async () => {
    osLoadPrefs();
    startSystemClocks();
    bindOsEvents();
    osRenderDesktopAndStart();

    if (typeof authInitKeycard === 'function') {
        authInitKeycard();
    }

    // Apply cached session immediately so UI does not flash guest mode while server responds
    if (typeof authClient !== 'undefined' && authClient && authClient.authStore && authClient.authStore.isValid && authClient.authStore.model) {
        const cached = authClient.authStore.model;
        authProfile = {
            id: cached.id,
            callsign: cached.callsign || cached.username || 'OPERATIVE',
            role: cached.role || 'base'
        };
        authUpdateBadge(authProfile);
        osRenderDesktopAndStart();
    }

    let profile = authGuestProfile();
    if (typeof authFetchProfile === 'function') {
        try {
            profile = await authFetchProfile();
        } catch (_) {
            profile = authGuestProfile();
        }
    }
    await applyAuthenticatedState(profile);
});
