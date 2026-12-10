// --- TBCW ENTRY POINT & GLOBAL EVENTS ---

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        const doc_fs = document.getElementById('doc-fs');
        if(doc_fs && !doc_fs.classList.contains('hidden')) { if (typeof wizFsClose === 'function') wizFsClose(); return; }
        const auth_modal = document.getElementById('auth-modal');
        if(auth_modal && !auth_modal.classList.contains('hidden')) { if (typeof authCloseModal === 'function') authCloseModal(); return; }
        const admin_modal = document.getElementById('admin-modal');
        if(admin_modal && !admin_modal.classList.contains('hidden')) { if (typeof authCloseAdmin === 'function') authCloseAdmin(); return; }
        const modal = document.getElementById('modal');
        const map_modal = document.getElementById('map-modal');
        const archive_modal = document.getElementById('archive-modal');
        const submit_modal = document.getElementById('submit-modal');

        if(modal && !modal.classList.contains('hidden')) closeModal();
        if(map_modal && !map_modal.classList.contains('hidden')) { document.getElementById('btn-close-map').click(); }
        if(archive_modal && !archive_modal.classList.contains('hidden')) { document.getElementById('btn-close-archive').click(); }
        if(submit_modal && !submit_modal.classList.contains('hidden')) { document.getElementById('btn-close-submit').click(); }
    }
});

document.addEventListener('DOMContentLoaded', () => {
    try { buildMap(); } catch(e) {}
    try { setupMapControls(); } catch(e) {}
    try { setupArchiveControls(); } catch(e) {}
    try { setupWizardControls(); } catch(e) {}
    
    const searchInput = document.getElementById('search-input');
    const filterDistrict = document.getElementById('filter-district');

    if (searchInput) {
        searchInput.addEventListener('input', () => {
            renderCards(); 
        });
    }
    if (filterDistrict) {
        filterDistrict.addEventListener('change', () => {
            playSound(sfx.click);
            renderCards(); 
        });
    }

    const themeSelect = document.getElementById('ui-theme-select');
    if (themeSelect) {
        themeSelect.addEventListener('change', (e) => {
            playSound(sfx.click);
            document.body.setAttribute('data-theme', e.target.value);
            addSystemLog(`UI Protocol shifted to ${e.target.value.toUpperCase()}`);
        });
    }

    // Персональная ключ-карта на стартовом экране (если есть активная сессия)
    if (typeof authInitKeycard === 'function') authInitKeycard();

    const discordLink = document.getElementById('btn-guest-discord');
    if (discordLink && typeof DISCORD_INVITE_URL !== 'undefined' && DISCORD_INVITE_URL) {
        discordLink.href = DISCORD_INVITE_URL;
    }

    // Ролевая видимость: гость и pending видят витрину, одобренные — терминал целиком.
    // Инлайн-стили: инлайн бьёт любой CSS (ui-element, lg:flex и пр.)
    function applyRoleVisibility(role) {
        const isGuest = role === 'guest';
        const isPending = role === 'pending';
        const restricted = isGuest || isPending;
        const set = (id, hide) => {
            const el = document.getElementById(id);
            if (el) el.style.display = hide ? 'none' : '';
        };
        const grid = document.getElementById('dossier-grid');
        if (grid) grid.style.display = restricted ? 'none' : '';
        const promo = document.getElementById('guest-promo');
        if (promo) promo.style.display = restricted ? 'block' : 'none';
        const pendingBanner = document.getElementById('pending-banner');
        if (pendingBanner) pendingBanner.classList.toggle('hidden', !isPending);
        set('btn-guest-login', !isGuest);
        set('btn-guest-apply', !isGuest);
        const protoLabel = document.getElementById('guest-protocol-label');
        if (protoLabel) {
            protoLabel.innerText = isPending
                ? '[ PENDING CLEARANCE // LIMITED PROTOCOL ]'
                : '[ GUEST ACCESS // PUBLIC TERMINAL ]';
        }
        set('panel-query', restricted);
        set('btn-open-archives', restricted);
        set('btn-open-submit', restricted);
        set('btn-open-admin', role !== 'admin');
        const filesTitle = document.querySelector('.view-title');
        if (filesTitle) filesTitle.style.display = restricted ? 'none' : '';
    }

    async function refreshPendingBanner() {
        if (!authProfile || authProfile.role !== 'pending') return;
        const callsignBadge = document.getElementById('pending-callsign-badge');
        const titleEl = document.getElementById('pending-status-title');
        const textEl = document.getElementById('pending-status-text');
        const editBtn = document.getElementById('btn-pending-edit');
        if (callsignBadge) callsignBadge.innerText = `CALLSIGN: ${(authProfile.callsign || '?').toUpperCase()}`;

        const myDoc = (typeof dbGetMyPersonalDossier === 'function') ? await dbGetMyPersonalDossier() : null;
        if (!myDoc) {
            if (titleEl) titleEl.innerText = '[ APPLICATION STATUS // DOSSIER REQUIRED ]';
            if (textEl) textEl.innerText = 'Your account is active in pending mode, but your main character dossier has not been submitted yet. Complete your dossier in the HR Terminal for Administrator review.';
            if (editBtn) editBtn.innerText = '[ FILL OPERATIVE DOSSIER ]';
        } else if (myDoc.mod_status === 'rejected') {
            if (titleEl) titleEl.innerText = '[ APPLICATION STATUS // REVISION REQUIRED ]';
            if (textEl) textEl.innerText = `Your dossier (${myDoc.code} — ${myDoc.name}) was returned by the Administrator. Revise and resubmit it below, or reach out on Discord.`;
            if (editBtn) editBtn.innerText = '[ EDIT & RESUBMIT DOSSIER ]';
        } else {
            if (titleEl) titleEl.innerText = '[ APPLICATION STATUS // PENDING MODERATION ]';
            if (textEl) textEl.innerText = `Your application and dossier (${myDoc.code} — ${myDoc.name}) are queued for Administrator approval. Once approved, full terminal clearance will be granted.`;
            if (editBtn) editBtn.innerText = '[ EDIT SUBMITTED DOSSIER ]';
        }
    }

    async function applyAuthenticatedState(profile) {
        const p = profile || (typeof authGuestProfile === 'function' ? authGuestProfile() : { id: null, callsign: 'GUEST', role: 'guest' });
        authProfile = p;
        if (typeof authUpdateBadge === 'function') authUpdateBadge(p);
        applyRoleVisibility(p.role);

        const approved = typeof authIsApprovedRole === 'function' ? authIsApprovedRole(p.role) : (p.role !== 'guest' && p.role !== 'pending');
        if (approved && typeof dbClockStatus === 'function') {
            const clk = await dbClockStatus();
            applyClockUI(clk);
        } else {
            applyClockUI(null);
        }
        await refreshOnShiftList(approved);

        if (typeof dbLoadContent === 'function') {
            await dbLoadContent();
            if (typeof populateDistricts === 'function') populateDistricts();
            if (typeof renderCards === 'function') renderCards();
        }
        if (p.role === 'pending') await refreshPendingBanner();
        if (typeof authSyncKeycardProfile === 'function') authSyncKeycardProfile(p);
    }
    window.applyAuthenticatedState = applyAuthenticatedState;
    window.refreshPendingBanner = refreshPendingBanner;

    // CLOCK: кнопка и ранг по состоянию последнего события
    function applyClockUI(clk) {
        const btn = document.getElementById('btn-clock');
        const rank = document.getElementById('rank-badge');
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
        const panel = document.getElementById('panel-on-shift');
        const list = document.getElementById('on-shift-list');
        const count = document.getElementById('on-shift-count');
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
                const name = String(m.callsign || 'OPERATIVE').replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
                return `<li class="flex items-center justify-between gap-2"><span class="truncate"><span class="text-emerald-400 mr-1.5">●</span>${name.toUpperCase()}</span></li>`;
            }).join('')
            : '<li class="text-gray-600">&gt; NO ACTIVE UNITS</li>';
    }

    const btnClock = document.getElementById('btn-clock');
    if (btnClock) btnClock.addEventListener('click', async () => {
        playSound(sfx.click);
        btnClock.disabled = true;
        const clk = await dbClockToggle();
        btnClock.disabled = false;
        if (clk) {
            applyClockUI(clk);
            addSystemLog(clk.state === 'in'
                ? `CLOCKED IN — RANK: ${clk.rank} (${clk.days}D)`
                : `CLOCKED OUT — RANK: ${clk.rank} (${clk.days}D)`);
            await refreshOnShiftList(true);
        } else {
            addSystemLog('CLOCK EVENT FAILED', true);
        }
    });

    // AUTH: выход, модалка входа/регистрации, админ-реестр
    const doLogout = async () => {
        playSound(sfx.click);
        await authSignOut();
        location.reload();
    };
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) btnLogout.addEventListener('click', doLogout);
    const btnPendingLogout = document.getElementById('btn-pending-logout');
    if (btnPendingLogout) btnPendingLogout.addEventListener('click', doLogout);

    const bindOpenAuth = (id, mode) => {
        const el = document.getElementById(id);
        if (el) el.addEventListener('click', () => { playSound(sfx.click); authOpenModal(mode); });
    };
    bindOpenAuth('btn-guest-login', 'login');
    bindOpenAuth('btn-header-login', 'login');
    bindOpenAuth('btn-guest-apply', 'apply');
    bindOpenAuth('btn-header-apply', 'apply');

    const btnCloseAuth = document.getElementById('btn-close-auth');
    if (btnCloseAuth) btnCloseAuth.addEventListener('click', authCloseModal);
    const authBackdrop = document.getElementById('auth-modal-backdrop');
    if (authBackdrop) authBackdrop.addEventListener('click', authCloseModal);
    const authTabLogin = document.getElementById('auth-tab-login');
    if (authTabLogin) authTabLogin.addEventListener('click', () => { playSound(sfx.click); authSetModalTab('login'); });
    const authTabApply = document.getElementById('auth-tab-apply');
    if (authTabApply) authTabApply.addEventListener('click', () => { playSound(sfx.click); authSetModalTab('apply'); });

    const loginCallsignInput = document.getElementById('auth-login-callsign');
    const loginInput = document.getElementById('auth-login-code');
    const loginBtn = document.getElementById('auth-login-submit');
    const loginMsg = document.getElementById('auth-login-msg');
    let authBusy = false;

    async function handleModalLogin() {
        if (authBusy || !loginInput || !loginCallsignInput) return;
        const cs = loginCallsignInput.value.trim();
        const pw = loginInput.value;
        if (!cs || !pw) {
            if (loginMsg) loginMsg.innerText = '> ENTER CALLSIGN AND ACCESS CODE';
            playSound(sfx.scannerUse);
            return;
        }
        authBusy = true;
        if (loginMsg) loginMsg.innerText = '> VALIDATING...';
        const res = await authSignInByCode(`${cs}-${pw}`);
        authBusy = false;
        if (!res.ok) {
            if (loginMsg) loginMsg.innerText = '> ' + res.message;
            playSound(sfx.scannerUse);
            return;
        }
        loginCallsignInput.value = '';
        loginInput.value = '';
        authCloseModal();
        await applyAuthenticatedState(res.profile);
        addSystemLog(`IDENTITY CONFIRMED: ${(res.profile.callsign || '?').toUpperCase()} [${(res.profile.role || 'base').toUpperCase()}]`);
        playSound(sfx.docOpen);
    }
    if (loginBtn) loginBtn.addEventListener('click', handleModalLogin);
    if (loginCallsignInput) loginCallsignInput.addEventListener('keydown', e => { if (e.key === 'Enter' && loginInput) loginInput.focus(); });
    if (loginInput) loginInput.addEventListener('keydown', e => { if (e.key === 'Enter') handleModalLogin(); });

    const applyCallsignInput = document.getElementById('auth-apply-callsign');
    const applyBtn = document.getElementById('auth-apply-submit');
    const applyPass1 = document.getElementById('auth-apply-password');
    const applyPass2 = document.getElementById('auth-apply-password2');
    const applyMsg = document.getElementById('auth-apply-msg');

    async function handleModalApply() {
        if (authBusy || !applyCallsignInput || !applyPass1 || !applyPass2) return;
        authBusy = true;
        if (applyMsg) applyMsg.innerText = '> CREATING APPLICATION ACCOUNT...';
        const res = await authSignUp(applyCallsignInput.value, applyPass1.value, applyPass2.value);
        authBusy = false;
        if (!res.ok) {
            if (applyMsg) applyMsg.innerText = '> ' + res.message;
            playSound(sfx.scannerUse);
            return;
        }
        applyCallsignInput.value = '';
        applyPass1.value = '';
        applyPass2.value = '';
        authCloseModal();
        await applyAuthenticatedState(res.profile);
        addSystemLog(`APPLICATION ACCOUNT CREATED: ${(res.profile.callsign || '?').toUpperCase()} [PENDING]`);
        if (typeof wizOpen === 'function') wizOpen({ forApplication: true });
    }
    if (applyBtn) applyBtn.addEventListener('click', handleModalApply);
    if (applyPass2) applyPass2.addEventListener('keydown', e => { if (e.key === 'Enter') handleModalApply(); });

    const btnPendingEdit = document.getElementById('btn-pending-edit');
    if (btnPendingEdit) btnPendingEdit.addEventListener('click', () => {
        playSound(sfx.click);
        if (typeof wizOpen === 'function') wizOpen({ forApplication: true });
    });

    const btnPendingRefresh = document.getElementById('btn-pending-refresh');
    if (btnPendingRefresh) btnPendingRefresh.addEventListener('click', async () => {
        playSound(sfx.click);
        btnPendingRefresh.disabled = true;
        btnPendingRefresh.innerText = '[ CHECKING... ]';
        const fresh = await authFetchProfile();
        btnPendingRefresh.disabled = false;
        btnPendingRefresh.innerText = '[ CHECK STATUS ]';
        if (fresh) {
            await applyAuthenticatedState(fresh);
            addSystemLog(fresh.role === 'pending'
                ? 'STATUS: STILL PENDING MODERATION'
                : `CLEARANCE UPDATED: ${fresh.role.toUpperCase()}`);
        }
    });
    const btnOpenAdmin = document.getElementById('btn-open-admin');
    if (btnOpenAdmin) btnOpenAdmin.addEventListener('click', () => {
        if (authProfile && authProfile.role === 'admin') authOpenAdmin();
        else playSound(sfx.scannerUse);
    });
    const btnCloseAdmin = document.getElementById('btn-close-admin');
    if (btnCloseAdmin) btnCloseAdmin.addEventListener('click', authCloseAdmin);
    const btnQueue = document.getElementById('btn-admin-queue');
    const btnRegistry2 = document.getElementById('btn-admin-registry');
    const setAdminTab = (showQueue) => {
        const q = document.getElementById('admin-queue-list');
        const r = document.getElementById('admin-list');
        if (q) q.classList.toggle('hidden', !showQueue);
        if (r) r.classList.toggle('hidden', showQueue);
        if (btnQueue) { btnQueue.classList.toggle('theme-text', showQueue); btnQueue.classList.toggle('theme-border', showQueue); btnQueue.classList.toggle('text-gray-500', !showQueue); btnQueue.classList.toggle('border-gray-800', !showQueue); }
        if (btnRegistry2) { btnRegistry2.classList.toggle('theme-text', !showQueue); btnRegistry2.classList.toggle('theme-border', !showQueue); btnRegistry2.classList.toggle('text-gray-500', showQueue); btnRegistry2.classList.toggle('border-gray-800', showQueue); }
    };
    if (btnQueue) btnQueue.addEventListener('click', () => { playSound(sfx.click); setAdminTab(true); });
    if (btnRegistry2) btnRegistry2.addEventListener('click', () => { playSound(sfx.click); setAdminTab(false); });
    if (typeof dbBindAdmin === 'function') dbBindAdmin();

    const initScreen = document.getElementById('init-screen');
    const boot_screen = document.getElementById('boot-screen');
    const main_ui = document.getElementById('main-ui');
    
    const idCard = document.getElementById('id-card');
    const idSlot = document.getElementById('id-slot');
    const slotLed = document.getElementById('slot-led');
    const crtFlash = document.getElementById('crt-flash');

    if (idCard && idSlot) {
            idCard.addEventListener('dragstart', (e) => {
            playSound(sfx.pickItem); 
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

        idCard.addEventListener('dragend', () => {
            idCard.style.opacity = '1';
        });

        idSlot.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            idSlot.classList.add('drag-over');
        });

        idSlot.addEventListener('dragleave', () => {
            idSlot.classList.remove('drag-over');
        });

        idSlot.addEventListener('drop', (e) => {
            e.preventDefault();
            idSlot.classList.remove('drag-over');
            const data = e.dataTransfer.getData('text/plain');
            
            if (data === 'vanguard-id') {
                processIdCard();
            }
        });
        
        idCard.addEventListener('click', processIdCard);
        idCard.addEventListener('touchstart', processIdCard, {passive: true});
    }

    function processIdCard() {
        if(!idCard || idCard.style.display === 'none') return;
        
        idCard.style.display = 'none'; 
        playSound(sfx.keycardUse); 
        // 1. ОСТАВЛЯЕМ ЗВУК СТАРТА ПК ТОЛЬКО ЗДЕСЬ (В САМОМ НАЧАЛЕ)
        playSound(sfx.terminalStart); 
        
        if (slotLed) {
            slotLed.classList.remove('idle');
            slotLed.classList.add('granted');
        }
        
        if (idSlot) {
            idSlot.innerHTML = `<span class="theme-text font-mono-custom text-sm font-bold tracking-widest shadow-[0_0_10px_rgba(16,185,129,0.8)] px-4 py-2 bg-emerald-900/20 border theme-border">[ ID VERIFIED ]</span>`;
        }
        
        setTimeout(() => {
            triggerCRTFlash();
        }, 800);
    }

    function triggerCRTFlash() {
        if(initScreen) initScreen.style.display = 'none';
        
        boot_screen.style.display = 'flex';
        boot_screen.style.opacity = '1';
        
        boot_screen.innerHTML = '<div id="boot-text" class="font-mono-custom text-sm w-full max-w-3xl px-6 flex flex-col gap-1 items-start"></div>' +
            '<button id="btn-skip-boot" class="absolute bottom-8 right-8 text-gray-600 hover:theme-text font-mono-custom text-xs tracking-widest ui-element transition-colors">[ SKIP ]</button>';
        
        document.body.classList.add('terminal-active');
        
        setTimeout(() => unlockTerminal(), 500); 
    }

    async function unlockTerminal() {
        const boot_text = document.getElementById('boot-text');
        const skipBtn = document.getElementById('btn-skip-boot');

        // --- SKIP-МЕХАНИКА: флаг + разблокировка всех ожиданий ---
        let bootSkipped = false;
        let bootWaiters = [];
        const bootWait = (ms) => new Promise(resolve => {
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
            skipBtn.addEventListener('click', () => { playSound(sfx.click); skipBoot(); });
        }

        if (typeof dataReady !== 'undefined') await dataReady;
        if (typeof populateDistricts === 'function') populateDistricts();

        // --- AUTH: авто-гость при отсутствии сессии ---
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
            boot_text.appendChild(idLine);
            await new Promise(r => setTimeout(r, 400));
        } else {
            addSystemLog('AUTH OFFLINE: POCKETBASE NOT CONFIGURED', true);
        }

        // --- ФИНАЛЬНЫЙ ЭПИЛОГ: общий путь для обычного бута и SKIP ---
        const epilogue = async (didSkip) => {
            boot_screen.classList.remove('power-failure', 'emergency-state');
            if (didSkip) {
                stopSound(sfx.typing);
                boot_text.innerHTML = '';

                const override = document.createElement('div');
                override.className = "theme-text font-bold uppercase tracking-widest my-3 text-sm md:text-base font-mono-custom glitch-text border-b border-gray-800 pb-2 w-full";
                override.setAttribute('data-val', "> OVERRIDE ACCEPTED. WELCOME.");
                override.innerText = "> OVERRIDE ACCEPTED. WELCOME.";
                boot_text.appendChild(override);

                const granted = document.createElement('div');
                granted.className = "theme-text text-xs md:text-sm font-mono-custom opacity-80 w-full";
                granted.innerText = "> ACCESS GRANTED.";
                boot_text.appendChild(granted);

                scrambleText([override]);
            }
            if (skipBtn) skipBtn.classList.add('hidden');

            sfx.ambient.play().catch(() => {});

            await new Promise(r => setTimeout(r, 1500));
            boot_screen.style.opacity = '0';
            boot_screen.style.pointerEvents = 'none';

            setTimeout(() => {
                boot_screen.style.display = 'none';
                main_ui.classList.remove('hidden');

                if (typeof fadeOutSound === 'function') { fadeOutSound(sfx.terminalStart, 3000); }

                setTimeout(() => {
                    main_ui.style.opacity = '1';
                    renderCards();
                    initGlobalSounds();
                    scrambleText(document.querySelectorAll('#main-ui .glitch-text'));
                }, 50);
            }, 500);
        };

        // ФАЗА 1: 6 надписей начальной загрузки
        const fastLines = [
            "> HANDSHAKE PROTOCOL INITIATED...",
            "> KERNEL LOADED. ALLOCATING MEMORY...",
            "> READING VANGUARD ID...",
            "> VALIDATING CRYPTOGRAPHIC HASH...",
            "> BYPASSING SECURITY SECTOR 0x0A...",
            "> ESTABLISHING SECURE CONNECTION..."
        ];

        for (let line of fastLines) {
            if (bootSkipped) return epilogue(true);
            await typeLine(boot_text, line, 20, "text-gray-500 opacity-60 text-[10px] md:text-xs font-mono-custom w-full", () => bootSkipped);
            await bootWait(200);
        }
        if (bootSkipped) return epilogue(true);

        // ФАЗА 2: Отключение питания
        await bootWait(400);
        if (bootSkipped) return epilogue(true);
        boot_screen.classList.add('power-failure');
        playSound(sfx.click);

        await bootWait(800);
        boot_screen.classList.remove('power-failure');
        boot_text.innerHTML = '';
        if (bootSkipped) return epilogue(true);

        // ФАЗА 3: Фальшивая тревога — редкий флёр (дропается с шансом ~15%)
        if (Math.random() >= 0.15) {
            boot_screen.classList.remove('emergency-state');
            boot_text.innerHTML = '';
        } else boot_screen.classList.add('emergency-state');
        playSound(sfx.scannerUse);

        const warning = document.createElement('div');
        warning.className = "text-red-500 font-bold uppercase tracking-widest my-3 text-sm font-mono-custom border-l-2 border-red-600 pl-3";
        warning.innerHTML = "CRITICAL WARNING<br><span class='text-[10px] text-red-400 opacity-80'>UNAUTHORIZED ACCESS DETECTED</span>";
        boot_text.appendChild(warning);

        await bootWait(1200);
        if (bootSkipped) return epilogue(true);
        
        const countdown = document.createElement('div');
        countdown.className = "text-red-500 font-bold text-xs font-mono-custom mt-2";
        boot_text.appendChild(countdown);
        
        for (let i = 3; i > 0; i--) {
            if (bootSkipped) return epilogue(true);
            countdown.innerText = `> INITIATING PURGE PROTOCOL IN ${i}...`;
            playSound(sfx.click);
            await bootWait(1000);
        }
        if (bootSkipped) return epilogue(true);

        // ФАЗА 4: Перехват управления (ЗВУК УДАЛЕН ОТСЮДА)
        boot_screen.classList.remove('emergency-state');
        boot_text.innerHTML = '';
        
        const override = document.createElement('div');
        override.className = "theme-text font-bold uppercase tracking-widest my-3 text-sm md:text-base font-mono-custom glitch-text border-b border-gray-800 pb-2 w-full";
        override.setAttribute('data-val', "> OVERRIDE ACCEPTED. WELCOME.");
        override.innerText = "> OVERRIDE ACCEPTED. WELCOME.";
        boot_text.appendChild(override);
        
        scrambleText([override]);
        await bootWait(1000);
        if (bootSkipped) return epilogue(true);

        // ФИНАЛ: 4 надписи
        const finalLines = [
            "> DECRYPTING VANGUARD PROTOCOLS...",
            "> SYNCING DATABANKS WITH COMMONWEALTH SERVERS...",
            "> ALL MODULES ONLINE.",
            "> ACCESS GRANTED."
        ];

        for (let line of finalLines) {
            if (bootSkipped) return epilogue(true);
            await typeLine(boot_text, line, 30, "theme-text text-xs md:text-sm font-mono-custom opacity-80 w-full", () => bootSkipped);
            await bootWait(300);
        }

        await epilogue(false);
    }

    const mobileMenuBtn = document.getElementById('mobile-menu-toggle');
    const dossierGridContainer = document.querySelector('main > div.flex-1'); 
    
    if (mobileMenuBtn) {
        mobileMenuBtn.addEventListener('click', () => {
            playSound(sfx.click); 
            const aside = document.querySelector('aside');
            if (aside) {
                if (aside.classList.contains('hidden-mobile')) {
                    aside.classList.remove('hidden', 'hidden-mobile');
                    aside.classList.add('visible-mobile', 'fixed', 'inset-0', 'bg-black/95', 'backdrop-blur-sm', 'z-[90]', 'p-6', 'justify-center', 'items-center');
                    mobileMenuBtn.innerText = '[ CLOSE ]';
                    mobileMenuBtn.classList.add('text-red-500');
                    if(dossierGridContainer) dossierGridContainer.style.display = 'none';
                } else {
                    aside.classList.remove('visible-mobile', 'fixed', 'inset-0', 'bg-black/95', 'backdrop-blur-sm', 'z-[90]', 'p-6', 'justify-center', 'items-center');
                    aside.classList.add('hidden', 'hidden-mobile');
                    mobileMenuBtn.innerText = '[ MENU ]';
                    mobileMenuBtn.classList.remove('text-red-500');
                    if(dossierGridContainer) dossierGridContainer.style.display = 'block';
                }
            }
        });
    }
});