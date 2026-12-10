// --- TBCW AUTH: PocketBase sessions, roles, login gate ---

const authClient = (AUTH_ON && typeof PocketBase !== 'undefined')
    ? new PocketBase(PB_URL)
    : null;
let authProfile = null; // { id, callsign, role }

async function authGetSession() {
    if (!authClient) return null;
    return authClient.authStore.isValid ? authClient.authStore.model : null;
}

async function authFetchProfile() {
    if (!authClient || !authClient.authStore.isValid) return null;
    try {
        await authClient.collection('users').authRefresh();
    } catch (e) {
        console.warn('AUTH REFRESH FAILED:', e?.message || e);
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
    } catch (e) {
        return { ok: false, message: 'ACCESS DENIED — INVALID CODE' };
    }
    authProfile = await authFetchProfile();
    return { ok: true, profile: authProfile };
}

async function authSignOut() {
    if (authClient) authClient.authStore.clear();
    authProfile = null;
}

function authUpdateBadge(profile) {
    if (!profile) return;
    const badge = document.getElementById('auth-badge');
    const btnLogout = document.getElementById('btn-logout');
    const btnAdmin = document.getElementById('btn-open-admin');
    if (badge) {
        badge.innerText = `[ROLE: ${(profile.role || 'base').toUpperCase()} // ${(profile.callsign || '?').toUpperCase()}]`;
        badge.classList.remove('hidden');
    }
    if (btnLogout) btnLogout.classList.remove('hidden');
    if (btnAdmin && profile.role === 'admin') btnAdmin.classList.remove('hidden');
}

// --- ЛОГИН-ГЕЙТ внутри бут-экрана: promise с терминальной панелью ввода ---

function authGateAwait() {
    return new Promise(resolve => {
        const boot_text = document.getElementById('boot-text');
        if (!boot_text) { resolve(null); return; }
        boot_text.innerHTML = '';

        const prompt = document.createElement('div');
        prompt.className = 'text-red-500 font-bold uppercase tracking-widest my-3 text-sm font-mono-custom border-l-2 border-red-600 pl-3';
        prompt.innerHTML = 'IDENTIFICATION REQUIRED<br><span class="text-[10px] text-red-400 opacity-80">ENTER YOUR ACCESS CODE — CALLSIGN-CODE</span>';
        boot_text.appendChild(prompt);

        const row = document.createElement('div');
        row.className = 'flex gap-2 items-center w-full';
        const input = document.createElement('input');
        input.id = 'auth-code-input';
        input.type = 'text';
        input.placeholder = 'CALLSIGN-XXXXXX';
        input.autocomplete = 'off';
        input.spellcheck = false;
        input.className = 'flex-1 bg-black border border-red-900/60 text-xs theme-text font-mono-custom p-2.5 outline-none tracking-widest';
        const btn = document.createElement('button');
        btn.className = 'theme-bg-heavy border theme-border theme-text px-4 py-2.5 text-[10px] font-bold tracking-widest uppercase ui-element shrink-0';
        btn.innerText = '[ AUTHENTICATE ]';
        row.appendChild(input);
        row.appendChild(btn);
        boot_text.appendChild(row);

        const msg = document.createElement('div');
        msg.className = 'text-[10px] font-mono-custom text-red-500 mt-2 min-h-[16px] w-full text-left';
        boot_text.appendChild(msg);

        input.focus();
        // Вход обязателен: SKIP на время гейта недоступен
        const skipBtn = document.getElementById('btn-skip-boot');
        if (skipBtn) skipBtn.style.display = 'none';
        let busy = false;

        async function tryLogin() {
            if (busy) return;
            busy = true;
            msg.innerText = '> VALIDATING...';
            const res = await authSignInByCode(input.value);
            if (!res.ok) {
                msg.innerText = '> ' + res.message;
                boot_text.classList.add('system-shake');
                setTimeout(() => boot_text.classList.remove('system-shake'), 350);
                playSound(sfx.scannerUse);
                busy = false;
                return;
            }
            resolve(res.profile);
        }

        btn.addEventListener('click', tryLogin);
        input.addEventListener('keydown', e => { if (e.key === 'Enter') tryLogin(); });
    });
}

// --- АДМИН: реестр членов (read-only) ---

async function authOpenAdmin() {
    const modal = document.getElementById('admin-modal');
    const list = document.getElementById('admin-list');
    if (!modal || !list) return;
    list.innerHTML = '<div class="text-gray-600">> LOADING REGISTRY...</div>';
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        const box = document.getElementById('admin-box');
        if (box) box.classList.add('window-open-active');
        playSound(sfx.docOpen);
    }, 10);

    if (!authClient) { list.innerHTML = '<div class="text-red-500">✕ AUTH OFFLINE</div>'; return; }

    let data = [];
    try {
        data = await authClient.collection('users').getFullList({ sort: 'created' });
    } catch (e) {
        list.innerHTML = '<div class="text-red-500">✕ ' + (e?.message || 'LOAD FAILED') + '</div>';
        return;
    }

    const ranks = (typeof dbMemberRanks === 'function') ? await dbMemberRanks() : {};
    list.innerHTML = (data && data.length)
        ? data.map(p => {
            const r = ranks[p.id];
            const rankTxt = r ? `${r.rank} · ${r.days}D · ${r.hours}H` : '—';
            return `
            <div class="flex justify-between items-center gap-3 border theme-border p-2.5 bg-black/40">
                <span class="theme-text font-bold tracking-wider">${(p.callsign || p.username || '?').toUpperCase()}</span>
                <span class="text-gray-600 text-[10px]">joined ${p.created ? p.created.slice(0, 10) : '—'}</span>
                <span class="text-gray-500 text-[10px] tracking-wider">${rankTxt}</span>
                <span class="px-2 py-1 border text-[9px] tracking-widest uppercase ${(p.role === 'admin') ? 'text-amber-500 border-amber-800' : 'text-gray-500 border-gray-800'}">${p.role || 'base'}</span>
            </div>`;
        }).join('')
        : '<div class="text-gray-600">> REGISTRY EMPTY</div>';

    if (typeof dbAdminQueue === 'function') dbAdminQueue();
}

function authCloseAdmin() {
    const modal = document.getElementById('admin-modal');
    if (!modal) return;
    const box = document.getElementById('admin-box');
    if (box) box.classList.remove('window-open-active');
    modal.classList.add('opacity-0');
    if (typeof playSound === 'function' && typeof sfx !== 'undefined') playSound(sfx.click);
    setTimeout(() => modal.classList.add('hidden'), 300);
}
