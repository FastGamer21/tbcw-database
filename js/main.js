// --- TBCW ENTRY POINT & GLOBAL EVENTS ---

function setupEscapeHandler() {
    document.addEventListener('keydown', e => {
        if (e.key !== 'Escape') return;

        const isVisible = id => {
            const el = byId(id);
            return el && !el.classList.contains('hidden');
        };

        if (isVisible('doc-fs')) {
            if (typeof wizFsClose === 'function') wizFsClose();
            return;
        }
        if (isVisible('auth-modal')) {
            if (typeof authCloseModal === 'function') authCloseModal();
            return;
        }
        if (isVisible('admin-modal')) {
            if (typeof authCloseAdmin === 'function') authCloseAdmin();
            return;
        }

        if (isVisible('modal') && typeof closeModal === 'function') closeModal();
        if (isVisible('map-modal')) byId('btn-close-map')?.click();
        if (isVisible('archive-modal')) byId('btn-close-archive')?.click();
        if (isVisible('submit-modal')) byId('btn-close-submit')?.click();
    });
}

// --- РОЛЕВАЯ ВИДИМОСТЬ И СОСТОЯНИЕ СЕССИИ ---

// Инлайн-стили: инлайн бьёт любой CSS (ui-element, lg:flex и пр.)
function applyRoleVisibility(role) {
    const isGuest = role === 'guest';
    const isPending = role === 'pending';
    const restricted = isGuest || isPending;

    setVisible('dossier-grid', !restricted);
    const promo = byId('guest-promo');
    if (promo) promo.style.display = restricted ? 'block' : 'none';

    const pendingBanner = byId('pending-banner');
    if (pendingBanner) pendingBanner.classList.toggle('hidden', !isPending);

    setVisible('btn-guest-login', isGuest);
    setVisible('btn-guest-apply', isGuest);
    setText('guest-protocol-label', isPending
        ? '[ PENDING CLEARANCE // LIMITED PROTOCOL ]'
        : '[ GUEST ACCESS // PUBLIC TERMINAL ]');

    setVisible('panel-query', !restricted);
    setVisible('btn-open-archives', !restricted);
    setVisible('btn-open-submit', !restricted);
    setVisible('btn-open-admin', role === 'admin');

    const filesTitle = document.querySelector('.view-title');
    if (filesTitle) filesTitle.style.display = restricted ? 'none' : '';
}

async function refreshPendingBanner() {
    if (!authProfile || authProfile.role !== 'pending') return;
    setText('pending-callsign-badge', `CALLSIGN: ${(authProfile.callsign || '?').toUpperCase()}`);

    const myDoc = (typeof dbGetMyPersonalDossier === 'function') ? await dbGetMyPersonalDossier() : null;
    if (!myDoc) {
        setText('pending-status-title', '[ APPLICATION STATUS // DOSSIER REQUIRED ]');
        setText('pending-status-text', 'Your account is active in pending mode, but your main character dossier has not been submitted yet. Complete your dossier in the HR Terminal for Administrator review.');
        setText('btn-pending-edit', '[ FILL OPERATIVE DOSSIER ]');
    } else if (myDoc.mod_status === 'rejected') {
        setText('pending-status-title', '[ APPLICATION STATUS // REVISION REQUIRED ]');
        setText('pending-status-text', `Your dossier (${myDoc.code} — ${myDoc.name}) was returned by the Administrator. Revise and resubmit it below, or reach out on Discord.`);
        setText('btn-pending-edit', '[ EDIT & RESUBMIT DOSSIER ]');
    } else {
        setText('pending-status-title', '[ APPLICATION STATUS // PENDING MODERATION ]');
        setText('pending-status-text', `Your application and dossier (${myDoc.code} — ${myDoc.name}) are queued for Administrator approval. Once approved, full terminal clearance will be granted.`);
        setText('btn-pending-edit', '[ EDIT SUBMITTED DOSSIER ]');
    }
}

function applyClockUI(clk) {
    const btn = byId('btn-clock');
    const rank = byId('rank-badge');
    if (!btn || !rank) return;
    if (!clk) {
        btn.classList.add('hidden');
        rank.classList.add('hidden');
        return;
    }
    btn.classList.remove('hidden');
    btn.innerText = clk.state === 'in' ? '[ CLOCK OUT ]' : '[ CLOCK IN ]';
    btn.classList.toggle('clocked-in', clk.state === 'in');
    rank.classList.remove('hidden');
    rank.innerText = `[RANK: ${clk.rank} · ${clk.days}D · ${clk.hours}H]`;
}

async function refreshOnShiftList(approved) {
    const panel = byId('panel-on-shift');
    const list = byId('on-shift-list');
    const count = byId('on-shift-count');
    if (!panel || !list || !count) return;

    if (!approved || typeof dbActiveShiftMembers !== 'function') {
        panel.classList.add('hidden');
        return;
    }

    panel.classList.remove('hidden');
    const active = await dbActiveShiftMembers();
    count.textContent = String(active.length);
    list.innerHTML = active.length
        ? active.map(m => {
            const name = escapeHtml((m.callsign || 'OPERATIVE').toUpperCase());
            return `<li class="flex items-center justify-between gap-2"><span class="truncate"><span class="text-emerald-400 mr-1.5">●</span>${name}</span></li>`;
        }).join('')
        : '<li class="text-gray-600">&gt; NO ACTIVE UNITS</li>';
}

async function applyAuthenticatedState(profile) {
    const p = profile || (typeof authGuestProfile === 'function' ? authGuestProfile() : { id: null, callsign: 'GUEST', role: 'guest' });
    authProfile = p;
    if (typeof authUpdateBadge === 'function') authUpdateBadge(p);
    applyRoleVisibility(p.role);

    const approved = typeof authIsApprovedRole === 'function'
        ? authIsApprovedRole(p.role)
        : (p.role !== 'guest' && p.role !== 'pending');

    if (approved && typeof dbClockStatus === 'function') {
        applyClockUI(await dbClockStatus());
    } else {
        applyClockUI(null);
    }
    await refreshOnShiftList(approved);

    if (typeof dbReloadContentAndUI === 'function') {
        await dbReloadContentAndUI();
    } else if (typeof dbLoadContent === 'function') {
        await dbLoadContent();
        if (typeof populateDistricts === 'function') populateDistricts();
        if (typeof renderCards === 'function') renderCards();
    }

    if (p.role === 'pending') await refreshPendingBanner();
    if (typeof authSyncKeycardProfile === 'function') authSyncKeycardProfile(p);
}

window.applyAuthenticatedState = applyAuthenticatedState;
window.refreshPendingBanner = refreshPendingBanner;

// --- ПОИСК, ФИЛЬТРЫ, ТЕМА, СМЕНЫ ---

function setupSearchAndTheme() {
    const searchInput = byId('search-input');
    const filterDistrict = byId('filter-district');
    const themeSelect = byId('ui-theme-select');
    const discordLink = byId('btn-guest-discord');

    if (searchInput) {
        searchInput.addEventListener('input', () => renderCards());
    }
    if (filterDistrict) {
        filterDistrict.addEventListener('change', () => {
            safePlaySound('click');
            renderCards();
        });
    }
    if (themeSelect) {
        themeSelect.addEventListener('change', e => {
            safePlaySound('click');
            document.body.setAttribute('data-theme', e.target.value);
            safeLog(`UI Protocol shifted to ${e.target.value.toUpperCase()}`);
        });
    }
    if (discordLink && typeof DISCORD_INVITE_URL !== 'undefined' && DISCORD_INVITE_URL) {
        discordLink.href = DISCORD_INVITE_URL;
    }
}

function setupClockControls() {
    const btnClock = byId('btn-clock');
    if (!btnClock) return;

    btnClock.addEventListener('click', async () => {
        safePlaySound('click');
        btnClock.disabled = true;
        const clk = await dbClockToggle();
        btnClock.disabled = false;
        if (clk) {
            applyClockUI(clk);
            safeLog(clk.state === 'in'
                ? `CLOCKED IN — RANK: ${clk.rank} (${clk.days}D)`
                : `CLOCKED OUT — RANK: ${clk.rank} (${clk.days}D)`);
            await refreshOnShiftList(true);
        } else {
            safeLog('CLOCK EVENT FAILED', true);
        }
    });
}

// --- АВТОРИЗАЦИЯ, ЗАЯВКИ И АДМИН-ВКЛАДКИ ---

function setupAuthControls() {
    const doLogout = async () => {
        safePlaySound('click');
        await authSignOut();
        location.reload();
    };
    byId('btn-logout')?.addEventListener('click', doLogout);
    byId('btn-pending-logout')?.addEventListener('click', doLogout);

    const bindOpenAuth = (id, mode) => {
        byId(id)?.addEventListener('click', () => {
            safePlaySound('click');
            authOpenModal(mode);
        });
    };
    bindOpenAuth('btn-guest-login', 'login');
    bindOpenAuth('btn-header-login', 'login');
    bindOpenAuth('btn-guest-apply', 'apply');
    bindOpenAuth('btn-header-apply', 'apply');

    byId('btn-close-auth')?.addEventListener('click', authCloseModal);
    byId('auth-modal-backdrop')?.addEventListener('click', authCloseModal);
    byId('auth-tab-login')?.addEventListener('click', () => { safePlaySound('click'); authSetModalTab('login'); });
    byId('auth-tab-apply')?.addEventListener('click', () => { safePlaySound('click'); authSetModalTab('apply'); });

    let authBusy = false;

    const loginCallsignInput = byId('auth-login-callsign');
    const loginInput = byId('auth-login-code');

    async function handleModalLogin() {
        if (authBusy || !loginInput || !loginCallsignInput) return;
        const cs = loginCallsignInput.value.trim();
        const pw = loginInput.value;
        if (!cs || !pw) {
            setText('auth-login-msg', '> ENTER CALLSIGN AND ACCESS CODE');
            safePlaySound('scannerUse');
            return;
        }
        authBusy = true;
        setText('auth-login-msg', '> VALIDATING...');
        const res = await authSignInByCode(`${cs}-${pw}`);
        authBusy = false;
        if (!res.ok) {
            setText('auth-login-msg', '> ' + res.message);
            safePlaySound('scannerUse');
            return;
        }
        loginCallsignInput.value = '';
        loginInput.value = '';
        authCloseModal();
        await applyAuthenticatedState(res.profile);
        safeLog(`IDENTITY CONFIRMED: ${(res.profile.callsign || '?').toUpperCase()} [${(res.profile.role || 'base').toUpperCase()}]`);
        safePlaySound('docOpen');
    }

    byId('auth-login-submit')?.addEventListener('click', handleModalLogin);
    loginCallsignInput?.addEventListener('keydown', e => { if (e.key === 'Enter' && loginInput) loginInput.focus(); });
    loginInput?.addEventListener('keydown', e => { if (e.key === 'Enter') handleModalLogin(); });

    const applyCallsignInput = byId('auth-apply-callsign');
    const applyPass1 = byId('auth-apply-password');
    const applyPass2 = byId('auth-apply-password2');

    async function handleModalApply() {
        if (authBusy || !applyCallsignInput || !applyPass1 || !applyPass2) return;
        authBusy = true;
        setText('auth-apply-msg', '> CREATING APPLICATION ACCOUNT...');
        const res = await authSignUp(applyCallsignInput.value, applyPass1.value, applyPass2.value);
        authBusy = false;
        if (!res.ok) {
            setText('auth-apply-msg', '> ' + res.message);
            safePlaySound('scannerUse');
            return;
        }
        applyCallsignInput.value = '';
        applyPass1.value = '';
        applyPass2.value = '';
        authCloseModal();
        await applyAuthenticatedState(res.profile);
        safeLog(`APPLICATION ACCOUNT CREATED: ${(res.profile.callsign || '?').toUpperCase()} [PENDING]`);
        if (typeof wizOpen === 'function') wizOpen({ forApplication: true });
    }

    byId('auth-apply-submit')?.addEventListener('click', handleModalApply);
    applyPass2?.addEventListener('keydown', e => { if (e.key === 'Enter') handleModalApply(); });

    byId('btn-pending-edit')?.addEventListener('click', () => {
        safePlaySound('click');
        if (typeof wizOpen === 'function') wizOpen({ forApplication: true });
    });

    const btnPendingRefresh = byId('btn-pending-refresh');
    btnPendingRefresh?.addEventListener('click', async () => {
        safePlaySound('click');
        btnPendingRefresh.disabled = true;
        btnPendingRefresh.innerText = '[ CHECKING... ]';
        const fresh = await authFetchProfile();
        btnPendingRefresh.disabled = false;
        btnPendingRefresh.innerText = '[ CHECK STATUS ]';
        if (fresh) {
            await applyAuthenticatedState(fresh);
            safeLog(fresh.role === 'pending'
                ? 'STATUS: STILL PENDING MODERATION'
                : `CLEARANCE UPDATED: ${fresh.role.toUpperCase()}`);
        }
    });

    byId('btn-open-admin')?.addEventListener('click', () => {
        if (authProfile && authProfile.role === 'admin') authOpenAdmin();
        else safePlaySound('scannerUse');
    });
    byId('btn-close-admin')?.addEventListener('click', authCloseAdmin);

    const btnQueue = byId('btn-admin-queue');
    const btnRegistry = byId('btn-admin-registry');
    const setAdminTab = showQueue => {
        byId('admin-queue-list')?.classList.toggle('hidden', !showQueue);
        byId('admin-list')?.classList.toggle('hidden', showQueue);
        const toggleTabStyle = (btn, active) => {
            if (!btn) return;
            btn.classList.toggle('theme-text', active);
            btn.classList.toggle('theme-border', active);
            btn.classList.toggle('text-gray-500', !active);
            btn.classList.toggle('border-gray-800', !active);
        };
        toggleTabStyle(btnQueue, showQueue);
        toggleTabStyle(btnRegistry, !showQueue);
    };
    btnQueue?.addEventListener('click', () => { safePlaySound('click'); setAdminTab(true); });
    btnRegistry?.addEventListener('click', () => { safePlaySound('click'); setAdminTab(false); });
    if (typeof dbBindAdmin === 'function') dbBindAdmin();
}

// --- КЛЮЧ-КАРТА И ЭКРАН ЗАГРУЗКИ ---

async function runBootAuth(bootText) {
    if (typeof AUTH_ON !== 'undefined' && AUTH_ON) {
        const sess = await authGetSession();
        if (sess && !authProfile) authProfile = await authFetchProfile();
        if (!authProfile) authProfile = authGuestProfile();
        await applyAuthenticatedState(authProfile);

        const idLine = document.createElement('div');
        idLine.className = 'theme-text text-xs md:text-sm font-mono-custom opacity-80 w-full';
        idLine.innerText = authProfile.role === 'guest'
            ? '> PUBLIC TERMINAL MODE [ROLE: GUEST]'
            : `> IDENTITY CONFIRMED: ${(authProfile.callsign || 'unknown').toUpperCase()} [ROLE: ${(authProfile.role || 'base').toUpperCase()}]`;
        bootText.appendChild(idLine);
        await new Promise(r => setTimeout(r, 400));
    } else {
        safeLog('AUTH OFFLINE: POCKETBASE NOT CONFIGURED', true);
    }
}

async function runBootEpilogue(bootScreen, bootText, skipBtn, mainUi, didSkip) {
    bootScreen.classList.remove('power-failure', 'emergency-state');
    if (didSkip) {
        stopSound(sfx.typing);
        bootText.innerHTML = '';

        const override = document.createElement('div');
        override.className = 'theme-text font-bold uppercase tracking-widest my-3 text-sm md:text-base font-mono-custom glitch-text border-b border-gray-800 pb-2 w-full';
        override.setAttribute('data-val', '> OVERRIDE ACCEPTED. WELCOME.');
        override.innerText = '> OVERRIDE ACCEPTED. WELCOME.';
        bootText.appendChild(override);

        const granted = document.createElement('div');
        granted.className = 'theme-text text-xs md:text-sm font-mono-custom opacity-80 w-full';
        granted.innerText = '> ACCESS GRANTED.';
        bootText.appendChild(granted);

        scrambleText([override]);
    }
    if (skipBtn) skipBtn.classList.add('hidden');

    sfx.ambient.play().catch(() => {});

    await new Promise(r => setTimeout(r, 1500));
    bootScreen.style.opacity = '0';
    bootScreen.style.pointerEvents = 'none';

    setTimeout(() => {
        bootScreen.style.display = 'none';
        mainUi.classList.remove('hidden');

        if (typeof fadeOutSound === 'function') fadeOutSound(sfx.terminalStart, 3000);

        setTimeout(() => {
            mainUi.style.opacity = '1';
            renderCards();
            initGlobalSounds();
            scrambleText(document.querySelectorAll('#main-ui .glitch-text'));
        }, 50);
    }, 500);
}

async function unlockTerminal() {
    const bootScreen = byId('boot-screen');
    const bootText = byId('boot-text');
    const skipBtn = byId('btn-skip-boot');
    const mainUi = byId('main-ui');
    if (!bootScreen || !bootText || !mainUi) return;

    let bootSkipped = false;
    let bootWaiters = [];
    const bootWait = ms => new Promise(resolve => {
        if (bootSkipped) { resolve(); return; }
        const timer = setTimeout(resolve, ms);
        bootWaiters.push(() => { clearTimeout(timer); resolve(); });
    });
    const skipBoot = () => {
        if (bootSkipped) return;
        bootSkipped = true;
        bootWaiters.forEach(w => w());
        bootWaiters = [];
    };

    if (skipBtn) {
        skipBtn.classList.remove('hidden');
        skipBtn.addEventListener('click', () => { safePlaySound('click'); skipBoot(); });
    }

    if (typeof dataReady !== 'undefined') await dataReady;
    if (typeof populateDistricts === 'function') populateDistricts();
    await runBootAuth(bootText);

    const finish = didSkip => runBootEpilogue(bootScreen, bootText, skipBtn, mainUi, didSkip);

    const fastLines = [
        '> HANDSHAKE PROTOCOL INITIATED...',
        '> KERNEL LOADED. ALLOCATING MEMORY...',
        '> READING VANGUARD ID...',
        '> VALIDATING CRYPTOGRAPHIC HASH...',
        '> BYPASSING SECURITY SECTOR 0x0A...',
        '> ESTABLISHING SECURE CONNECTION...'
    ];

    for (const line of fastLines) {
        if (bootSkipped) return finish(true);
        await typeLine(bootText, line, 20, 'text-gray-500 opacity-60 text-[10px] md:text-xs font-mono-custom w-full', () => bootSkipped);
        await bootWait(200);
    }
    if (bootSkipped) return finish(true);

    // Фаза отключения питания
    await bootWait(400);
    if (bootSkipped) return finish(true);
    bootScreen.classList.add('power-failure');
    safePlaySound('click');

    await bootWait(800);
    bootScreen.classList.remove('power-failure');
    bootText.innerHTML = '';
    if (bootSkipped) return finish(true);

    // Фаза фальшивой тревоги (редкий эффект ~15%)
    if (Math.random() >= 0.15) {
        bootScreen.classList.remove('emergency-state');
        bootText.innerHTML = '';
    } else {
        bootScreen.classList.add('emergency-state');
    }
    safePlaySound('scannerUse');

    const warning = document.createElement('div');
    warning.className = 'text-red-500 font-bold uppercase tracking-widest my-3 text-sm font-mono-custom border-l-2 border-red-600 pl-3';
    warning.innerHTML = "CRITICAL WARNING<br><span class='text-[10px] text-red-400 opacity-80'>UNAUTHORIZED ACCESS DETECTED</span>";
    bootText.appendChild(warning);

    await bootWait(1200);
    if (bootSkipped) return finish(true);

    const countdown = document.createElement('div');
    countdown.className = 'text-red-500 font-bold text-xs font-mono-custom mt-2';
    bootText.appendChild(countdown);

    for (let i = 3; i > 0; i--) {
        if (bootSkipped) return finish(true);
        countdown.innerText = `> INITIATING PURGE PROTOCOL IN ${i}...`;
        safePlaySound('click');
        await bootWait(1000);
    }
    if (bootSkipped) return finish(true);

    // Фаза перехвата управления
    bootScreen.classList.remove('emergency-state');
    bootText.innerHTML = '';

    const override = document.createElement('div');
    override.className = 'theme-text font-bold uppercase tracking-widest my-3 text-sm md:text-base font-mono-custom glitch-text border-b border-gray-800 pb-2 w-full';
    override.setAttribute('data-val', '> OVERRIDE ACCEPTED. WELCOME.');
    override.innerText = '> OVERRIDE ACCEPTED. WELCOME.';
    bootText.appendChild(override);

    scrambleText([override]);
    await bootWait(1000);
    if (bootSkipped) return finish(true);

    const finalLines = [
        '> DECRYPTING VANGUARD PROTOCOLS...',
        '> SYNCING DATABANKS WITH COMMONWEALTH SERVERS...',
        '> ALL MODULES ONLINE.',
        '> ACCESS GRANTED.'
    ];

    for (const line of finalLines) {
        if (bootSkipped) return finish(true);
        await typeLine(bootText, line, 30, 'theme-text text-xs md:text-sm font-mono-custom opacity-80 w-full', () => bootSkipped);
        await bootWait(300);
    }

    await finish(false);
}

function setupKeycardAndBoot() {
    const initScreen = byId('init-screen');
    const bootScreen = byId('boot-screen');
    const idCard = byId('id-card');
    const idSlot = byId('id-slot');
    const slotLed = byId('slot-led');

    function triggerCRTFlash() {
        if (initScreen) initScreen.style.display = 'none';
        if (!bootScreen) return;

        bootScreen.style.display = 'flex';
        bootScreen.style.opacity = '1';
        bootScreen.innerHTML = '<div id="boot-text" class="font-mono-custom text-sm w-full max-w-3xl px-6 flex flex-col gap-1 items-start"></div>' +
            '<button id="btn-skip-boot" class="absolute bottom-8 right-8 text-gray-600 hover:theme-text font-mono-custom text-xs tracking-widest ui-element transition-colors">[ SKIP ]</button>';

        document.body.classList.add('terminal-active');
        setTimeout(() => unlockTerminal(), 500);
    }

    function processIdCard() {
        if (!idCard || idCard.style.display === 'none') return;

        idCard.style.display = 'none';
        safePlaySound('keycardUse');
        safePlaySound('terminalStart');

        if (slotLed) {
            slotLed.classList.remove('idle');
            slotLed.classList.add('granted');
        }
        if (idSlot) {
            idSlot.innerHTML = '<span class="theme-text font-mono-custom text-sm font-bold tracking-widest shadow-[0_0_10px_rgba(16,185,129,0.8)] px-4 py-2 bg-emerald-900/20 border theme-border">[ ID VERIFIED ]</span>';
        }
        setTimeout(triggerCRTFlash, 800);
    }

    if (!idCard || !idSlot) return;

    idCard.addEventListener('dragstart', e => {
        safePlaySound('pickItem');
        e.dataTransfer.setData('text/plain', 'vanguard-id');
        e.dataTransfer.effectAllowed = 'move';

        const clone = idCard.cloneNode(true);
        clone.classList.add('dragged-clone');
        clone.style.position = 'absolute';
        clone.style.top = '-9999px';
        clone.style.opacity = '1';
        document.body.appendChild(clone);

        const rect = idCard.getBoundingClientRect();
        e.dataTransfer.setDragImage(clone, e.clientX - rect.left, e.clientY - rect.top);

        setTimeout(() => {
            document.body.removeChild(clone);
            idCard.style.opacity = '0.2';
        }, 0);
    });

    idCard.addEventListener('dragend', () => { idCard.style.opacity = '1'; });

    idSlot.addEventListener('dragover', e => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        idSlot.classList.add('drag-over');
    });
    idSlot.addEventListener('dragleave', () => { idSlot.classList.remove('drag-over'); });
    idSlot.addEventListener('drop', e => {
        e.preventDefault();
        idSlot.classList.remove('drag-over');
        if (e.dataTransfer.getData('text/plain') === 'vanguard-id') processIdCard();
    });

    idCard.addEventListener('click', processIdCard);
    idCard.addEventListener('touchstart', processIdCard, { passive: true });
}

// --- МОБИЛЬНОЕ МЕНЮ ---

function setupMobileMenu() {
    const mobileMenuBtn = byId('mobile-menu-toggle');
    const dossierGridContainer = document.querySelector('main > div.flex-1');
    if (!mobileMenuBtn) return;

    const overlayClasses = ['visible-mobile', 'fixed', 'inset-0', 'bg-black/95', 'backdrop-blur-sm', 'z-[90]', 'p-6', 'justify-center', 'items-center'];

    mobileMenuBtn.addEventListener('click', () => {
        safePlaySound('click');
        const aside = document.querySelector('aside');
        if (!aside) return;

        if (aside.classList.contains('hidden-mobile')) {
            aside.classList.remove('hidden', 'hidden-mobile');
            aside.classList.add(...overlayClasses);
            mobileMenuBtn.innerText = '[ CLOSE ]';
            mobileMenuBtn.classList.add('text-red-500');
            if (dossierGridContainer) dossierGridContainer.style.display = 'none';
        } else {
            aside.classList.remove(...overlayClasses);
            aside.classList.add('hidden', 'hidden-mobile');
            mobileMenuBtn.innerText = '[ MENU ]';
            mobileMenuBtn.classList.remove('text-red-500');
            if (dossierGridContainer) dossierGridContainer.style.display = 'block';
        }
    });
}

// --- ИНИЦИАЛИЗАЦИЯ ---

setupEscapeHandler();

document.addEventListener('DOMContentLoaded', () => {
    try { buildMap(); } catch (_) {}
    try { setupMapControls(); } catch (_) {}
    try { setupArchiveControls(); } catch (_) {}
    try { setupWizardControls(); } catch (_) {}

    setupSearchAndTheme();
    if (typeof authInitKeycard === 'function') authInitKeycard();
    setupClockControls();
    setupAuthControls();
    setupKeycardAndBoot();
    setupMobileMenu();
});
