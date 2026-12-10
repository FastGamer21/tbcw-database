// --- TBCW AUTH: PocketBase sessions, roles, self-registration & personal keycard ---

const authClient = (AUTH_ON && typeof PocketBase !== 'undefined')
    ? new PocketBase(PB_URL)
    : null;
const AUTH_KEYCARD_CACHE_KEY = 'tbcw_keycard_cache';
let authProfile = null; // { id, callsign, role }

function authGuestProfile() {
    return { id: null, callsign: 'GUEST', role: 'guest' };
}

function authIsApprovedRole(role) {
    return role === 'base' || role === 'extended' || role === 'admin';
}

async function authGetSession() {
    if (!authClient) return null;
    return authClient.authStore.isValid ? authClient.authStore.model : null;
}

async function authFetchProfile() {
    if (!authClient || !authClient.authStore.isValid) return null;
    try {
        await authClient.collection('users').authRefresh();
    } catch (e) {
        console.warn('AUTH REFRESH FAILED:', getErrorMessage(e));
        if (!authClient.authStore.isValid) return null;
    }
    const m = authClient.authStore.model;
    if (!m) return null;
    return {
        id: m.id,
        callsign: m.callsign || m.username || 'UNKNOWN',
        role: m.role || 'base'
    };
}

// Вход по одной строке CALLSIGN-CODE
async function authSignInByCode(input) {
    if (!authClient) return { ok: false, message: 'AUTH OFFLINE' };
    const raw = String(input || '').trim();
    const dash = raw.indexOf('-');
    if (dash < 1) return { ok: false, message: 'FORMAT: CALLSIGN-CODE' };
    const callsign = raw.slice(0, dash).toLowerCase().replace(/[^a-z0-9_]/g, '');
    const code = raw.slice(dash + 1).trim();
    if (!callsign || !code) return { ok: false, message: 'FORMAT: CALLSIGN-CODE' };

    const email = callsign + '@' + AUTH_EMAIL_DOMAIN;
    try {
        await authClient.collection('users').authWithPassword(email, code);
    } catch (_) {
        return { ok: false, message: 'ACCESS DENIED — INVALID CODE' };
    }
    authProfile = await authFetchProfile();
    return { ok: true, profile: authProfile };
}

// Саморегистрация новичка со статусом pending
async function authSignUp(callsignRaw, password, passwordConfirm) {
    if (!authClient) return { ok: false, message: 'AUTH OFFLINE' };
    const callsign = String(callsignRaw || '').trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
    const pass = String(password || '').trim();
    const pass2 = String(passwordConfirm || '').trim();

    if (callsign.length < 2 || callsign.length > 24) {
        return { ok: false, message: 'CALLSIGN MUST BE 2–24 CHARS (A-Z, 0-9, _)' };
    }
    if (pass.length < 8) {
        return { ok: false, message: 'ACCESS CODE MUST BE AT LEAST 8 CHARACTERS' };
    }
    if (pass !== pass2) {
        return { ok: false, message: 'ACCESS CODES DO NOT MATCH' };
    }

    const email = callsign + '@' + AUTH_EMAIL_DOMAIN;
    try {
        await authClient.collection('users').create({
            email,
            password: pass,
            passwordConfirm: pass2,
            callsign: callsign.toUpperCase(),
            role: 'pending'
        });
        await authClient.collection('users').authWithPassword(email, pass);
    } catch (e) {
        const emailErr = e?.data?.data?.email;
        const passErr = e?.data?.data?.password;
        if (emailErr) return { ok: false, message: 'CALLSIGN ALREADY REGISTERED' };
        if (passErr) return { ok: false, message: passErr.message || 'INVALID ACCESS CODE' };
        return { ok: false, message: getErrorMessage(e, 'REGISTRATION FAILED') };
    }

    authProfile = await authFetchProfile();
    return { ok: true, profile: authProfile };
}

async function authSignOut() {
    if (authClient) authClient.authStore.clear();
    try { localStorage.removeItem(AUTH_KEYCARD_CACHE_KEY); } catch (_) {}
    authProfile = authGuestProfile();
}

function authUpdateBadge(profile) {
    const p = profile || authGuestProfile();
    const isGuest = !p.id || p.role === 'guest';
    const badge = byId('auth-badge');
    const btnLogout = byId('btn-logout');
    const btnAdmin = byId('btn-open-admin');
    const btnHeaderLogin = byId('btn-header-login');
    const btnHeaderApply = byId('btn-header-apply');

    if (badge) {
        badge.innerText = isGuest
            ? '[ROLE: GUEST]'
            : `[ROLE: ${(p.role || 'base').toUpperCase()} // ${(p.callsign || '?').toUpperCase()}]`;
        badge.classList.remove('hidden');
    }
    if (btnLogout) btnLogout.classList.toggle('hidden', isGuest);
    if (btnHeaderLogin) btnHeaderLogin.classList.toggle('hidden', !isGuest);
    if (btnHeaderApply) btnHeaderApply.classList.toggle('hidden', !isGuest);
    if (btnAdmin) btnAdmin.classList.toggle('hidden', p.role !== 'admin');
}

// --- ПЕРСОНАЛЬНАЯ КЛЮЧ-КАРТА (#init-screen, #id-card) ---

const AUTH_DEFAULT_CARD_SVG = `
    <svg class="w-10 h-10 theme-text opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"
            d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"></path>
    </svg>`;

function authSaveKeycardCache(profile, photoUrl) {
    if (!profile || !profile.id) return;
    try {
        localStorage.setItem(AUTH_KEYCARD_CACHE_KEY, JSON.stringify({
            id: profile.id,
            callsign: profile.callsign || '',
            role: profile.role || 'guest',
            photo: photoUrl || ''
        }));
    } catch (_) {}
}

function authLoadKeycardCache() {
    try {
        const raw = localStorage.getItem(AUTH_KEYCARD_CACHE_KEY);
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function authRenderKeycard(data) {
    const photoBox = byId('id-card-photo');
    const nameEl = byId('id-card-name');
    const statusEl = byId('id-card-status');
    if (!photoBox || !nameEl || !statusEl) return;

    const role = data && data.role ? data.role : 'guest';
    const approved = authIsApprovedRole(role);
    const pending = role === 'pending';

    if (approved || pending) {
        nameEl.innerText = (data.callsign || 'OPERATIVE').toUpperCase();
        if (approved) {
            statusEl.innerText = `[ VERIFIED // ${role.toUpperCase()} ]`;
            statusEl.className = 'text-[10px] theme-text font-mono-custom mt-auto tracking-widest border theme-border px-2 py-1 theme-bg-faint text-center';
        } else {
            statusEl.innerText = '[ PENDING REVIEW ]';
            statusEl.className = 'text-[10px] text-amber-400 font-mono-custom mt-auto tracking-widest border border-amber-700/60 px-2 py-1 bg-amber-900/10 text-center';
        }
        if (data.photo) {
            photoBox.innerHTML = '';
            const img = document.createElement('img');
            img.src = data.photo;
            img.alt = (data.callsign || 'Operative') + ' portrait';
            img.className = 'w-full h-full object-cover';
            img.onerror = () => { photoBox.innerHTML = AUTH_DEFAULT_CARD_SVG; };
            photoBox.appendChild(img);
        } else {
            photoBox.innerHTML = AUTH_DEFAULT_CARD_SVG;
        }
    } else {
        nameEl.innerText = 'VANGUARD ID';
        statusEl.innerText = '[ GUEST PASS ]';
        statusEl.className = 'text-[10px] text-gray-400 font-mono-custom mt-auto tracking-widest border border-gray-800 px-2 py-1 bg-black/40 text-center';
        photoBox.innerHTML = AUTH_DEFAULT_CARD_SVG;
    }
}

async function authSyncKeycardProfile(profile) {
    if (!profile || !profile.id || profile.role === 'guest') {
        authRenderKeycard(null);
        return;
    }
    let photoUrl = '';
    const cached = authLoadKeycardCache();
    if (cached && cached.id === profile.id && cached.photo) {
        photoUrl = cached.photo;
    }
    if (typeof dbGetMyPersonalDossier === 'function') {
        try {
            const myDoc = await dbGetMyPersonalDossier(profile.id);
            if (myDoc) {
                photoUrl = myDoc.photo_file && typeof dbFileUrl === 'function'
                    ? dbFileUrl(myDoc, myDoc.photo_file)
                    : (myDoc.photo_url || '');
            }
        } catch (_) {}
    }
    authSaveKeycardCache(profile, photoUrl);
    authRenderKeycard({ ...profile, photo: photoUrl });
}

async function authInitKeycard() {
    if (!authClient || !authClient.authStore.isValid || !authClient.authStore.model) {
        authRenderKeycard(null);
        return;
    }
    const m = authClient.authStore.model;
    const cached = authLoadKeycardCache();
    authRenderKeycard({
        id: m.id,
        callsign: m.callsign || m.username || 'OPERATIVE',
        role: m.role || 'base',
        photo: (cached && cached.id === m.id && cached.photo) ? cached.photo : ''
    });

    const fresh = await authFetchProfile();
    if (!fresh) {
        authRenderKeycard(null);
        return;
    }
    authProfile = fresh;
    await authSyncKeycardProfile(fresh);
}

// --- МОДАЛКА ВХОДА И САМОРЕГИСТРАЦИИ (#auth-modal) ---

function authSetModalTab(mode) {
    const isApply = mode === 'apply';
    const pLogin = byId('auth-panel-login');
    const pApply = byId('auth-panel-apply');
    const tLogin = byId('auth-tab-login');
    const tApply = byId('auth-tab-apply');
    const title = byId('auth-modal-title');

    if (pLogin) pLogin.classList.toggle('hidden', isApply);
    if (pApply) pApply.classList.toggle('hidden', !isApply);
    if (title) title.innerText = isApply ? 'RECRUITMENT // APPLY TO CLAN' : 'TERMINAL ACCESS // LOG IN';

    const baseTabClass = 'text-[10px] font-bold tracking-widest border px-3 py-1.5 uppercase ui-element ';
    if (tLogin) {
        tLogin.className = baseTabClass + (!isApply
            ? 'theme-border theme-text theme-bg-heavy'
            : 'border-gray-800 text-gray-500 hover:text-white');
    }
    if (tApply) {
        tApply.className = baseTabClass + (isApply
            ? 'border-amber-600/70 text-amber-400 bg-amber-900/20'
            : 'border-gray-800 text-gray-500 hover:text-white');
    }

    setText('auth-login-msg', '');
    setText('auth-apply-msg', '');
}

function authOpenModal(mode = 'login') {
    authSetModalTab(mode);
    openAnimatedModal('auth-modal', 'auth-box', {
        onOpened: () => {
            const focusEl = byId(mode === 'apply' ? 'auth-apply-callsign' : 'auth-login-callsign');
            if (focusEl) focusEl.focus();
        }
    });
}

function authCloseModal() {
    closeAnimatedModal('auth-modal', 'auth-box');
}

// --- АДМИН: реестр членов ---

const AUTH_ROLES = ['pending', 'guest', 'base', 'extended', 'admin'];

function authGetRoleClass(role) {
    if (role === 'admin') return 'text-amber-500 border-amber-800';
    if (role === 'pending') return 'text-amber-400 border-amber-600/70 bg-amber-900/20';
    if (role === 'extended') return 'text-emerald-400 border-emerald-800';
    return 'text-gray-400 border-gray-800';
}

function authRenderRegistryRow(p, ranks, selfId) {
    const r = ranks[p.id];
    const rankTxt = r ? `${r.rank} · ${r.days}D · ${r.hours}H` : 'RECRUIT · 0D · 0H';
    const curRole = p.role || 'base';
    const isSelf = selfId && p.id === selfId;
    const callsign = escapeHtml((p.callsign || p.username || '?').toUpperCase());
    const opts = AUTH_ROLES.map(rv => `<option value="${rv}" ${rv === curRole ? 'selected' : ''}>${rv.toUpperCase()}</option>`).join('');

    return `
        <div class="flex flex-wrap justify-between items-center gap-2 border theme-border p-2.5 bg-black/40">
            <div class="flex items-center gap-3 min-w-0">
                <span class="theme-text font-bold tracking-wider truncate">${callsign}</span>
                <span class="text-gray-600 text-[10px] shrink-0">joined ${formatIsoDate(p.created)}</span>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                <span class="text-gray-400 text-[10px] tracking-wider">${rankTxt}</span>
                <select data-user-role="${escapeHtml(p.id)}" ${isSelf ? 'disabled' : ''}
                    class="bg-black border px-2 py-1 text-[9px] tracking-widest uppercase outline-none ${authGetRoleClass(curRole)} ${isSelf ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}">
                    ${opts}
                </select>
                <button type="button" data-user-delete="${escapeHtml(p.id)}" data-user-name="${callsign}" ${isSelf ? 'disabled' : ''}
                    class="px-2 py-1 border border-red-900/70 text-red-400 text-[9px] tracking-widest uppercase hover:bg-red-900/20 transition-colors ${isSelf ? 'opacity-30 cursor-not-allowed' : 'cursor-pointer'}">[ DEL ]</button>
            </div>
        </div>`;
}

function authBindRegistryActions(list) {
    list.querySelectorAll('select[data-user-role]').forEach(sel => {
        sel.addEventListener('change', async () => {
            const uid = sel.getAttribute('data-user-role');
            const newRole = sel.value;
            sel.disabled = true;
            try {
                await authClient.collection('users').update(uid, { role: newRole });
                safeLog(`ROLE UPDATED: ${uid} -> ${newRole.toUpperCase()}`);
                await authRefreshAdminRegistry();
            } catch (e) {
                safeLog(`ROLE UPDATE FAILED: ${getErrorMessage(e, 'ERROR')}`, true);
                sel.disabled = false;
                await authRefreshAdminRegistry();
            }
        });
    });

    list.querySelectorAll('button[data-user-delete]').forEach(btn => {
        btn.addEventListener('click', async () => {
            const uid = btn.getAttribute('data-user-delete');
            const name = btn.getAttribute('data-user-name') || uid;
            if (!confirm(`DELETE ACCOUNT ${name}? THIS CANNOT BE UNDONE.`)) return;
            btn.disabled = true;
            try {
                await authClient.collection('users').delete(uid);
                safeLog(`ACCOUNT DELETED: ${name}`);
                await authRefreshAdminRegistry();
            } catch (e) {
                safeLog(`DELETE FAILED: ${getErrorMessage(e, 'ERROR')}`, true);
                btn.disabled = false;
            }
        });
    });
}

async function authRefreshAdminRegistry() {
    const list = byId('admin-list');
    if (!list) return;
    if (!authClient) {
        list.innerHTML = '<div class="text-red-500">✕ AUTH OFFLINE</div>';
        return;
    }

    let data = [];
    try {
        data = await authClient.collection('users').getFullList({ sort: 'created' });
    } catch (e) {
        list.innerHTML = `<div class="text-red-500">✕ ${escapeHtml(getErrorMessage(e, 'LOAD FAILED'))}</div>`;
        return;
    }

    const ranks = (typeof dbMemberRanks === 'function') ? await dbMemberRanks() : {};
    const selfId = authProfile ? authProfile.id : null;

    list.innerHTML = (data && data.length)
        ? data.map(p => authRenderRegistryRow(p, ranks, selfId)).join('')
        : '<div class="text-gray-600">> REGISTRY EMPTY</div>';

    authBindRegistryActions(list);
}

async function authOpenAdmin() {
    const list = byId('admin-list');
    if (!byId('admin-modal') || !list) return;
    list.innerHTML = '<div class="text-gray-600">> LOADING REGISTRY...</div>';
    openAnimatedModal('admin-modal', 'admin-box');

    await authRefreshAdminRegistry();
    if (typeof dbAdminQueue === 'function') dbAdminQueue();
}

function authCloseAdmin() {
    closeAnimatedModal('admin-modal', 'admin-box');
}
