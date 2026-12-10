// --- TBCW DB LAYER: PocketBase (Stage 1: Auth + Clock In/Out) ---

// Загрузка контента по роли. На Этапе 1 досье и лор берутся из статики,
// а для гостя статика скрывается (перенос в PocketBase запланирован на Этап 2).
async function dbLoadContent() {
    if (!authClient || !authProfile) return;

    const isGuest = authProfile.role === 'guest';
    if (isGuest) {
        if (typeof lore_chapters !== 'undefined') lore_chapters.length = 0;
        archiveListScrambled = false;
        dbFillGuestBrief([]);
    }
}

// --- Гостевая витрина ---

function dbFillGuestBrief(briefRows) {
    const target = document.getElementById('guest-brief');
    if (!target) return;
    target.innerHTML = (briefRows && briefRows.length)
        ? briefRows.map(r => `
            <div class="border theme-border p-3 bg-black/40 mb-2">
                <div class="text-[9px] theme-text font-mono-custom tracking-widest mb-1">${r.doc_id}</div>
                <div class="theme-text font-bold text-xs mb-1">${r.title}</div>
                <div class="text-gray-500 text-[11px] leading-relaxed">${(typeof parseLogText === 'function' ? parseLogText(r.content) : r.content).slice(0, 220)}…</div>
            </div>`).join('')
        : '<div class="text-gray-600 text-[10px]">> BRIEF ARCHIVES COMING SOON.</div>';
}

// --- ПУБЛИКАЦИЯ (будет подключена к PocketBase на Этапе 2) ---

async function dbPublishDossier(data, media, kind = 'personal') {
    return { ok: false, message: 'DOSSIER DB MIGRATION PENDING (STAGE 2)' };
}

async function dbPublishLore(doc, media) {
    return { ok: false, message: 'LORE DB MIGRATION PENDING (STAGE 2)' };
}

// --- АДМИН: очередь апрува + миграция ---

async function dbAdminQueue() {
    const container = document.getElementById('admin-queue-list');
    if (!container) return;
    container.innerHTML = '<div class="text-gray-600 text-[10px]">>> QUEUE EMPTY. DOSSIER MODERATION AVAILABLE IN STAGE 2.</div>';
}

async function dbSetStatus(table, id, status) {
    return false;
}

async function dbMigrateStatic() {
    return { ok: false, message: 'AVAILABLE IN STAGE 2' };
}

// Биндинг админ-очереди (вызывается один раз из main.js)
function dbBindAdmin() {
    const queue = document.getElementById('admin-queue-list');
    if (queue) {
        queue.addEventListener('click', async e => {
            const btn = e.target.closest('.admin-approve, .admin-reject');
            if (!btn) return;
            playSound(sfx.click);
            btn.disabled = true;
            const ok = await dbSetStatus(btn.dataset.table, btn.dataset.id, btn.dataset.status);
            if (ok) addSystemLog(`${btn.dataset.table} ${btn.dataset.id} → ${btn.dataset.status.toUpperCase()}`);
            dbAdminQueue();
        });
    }
    const migrateBtn = document.getElementById('btn-admin-migrate');
    if (migrateBtn) migrateBtn.addEventListener('click', async () => {
        playSound(sfx.click);
        migrateBtn.disabled = true;
        migrateBtn.innerText = '[ MIGRATING... ]';
        const res = await dbMigrateStatic();
        migrateBtn.innerText = '[' + (res.ok ? 'DONE: ' + res.message : 'FAILED: ' + res.message) + ']';
        addSystemLog('MIGRATION: ' + res.message, !res.ok);
    });
}

// --- CLOCK IN/OUT + CAREER LADDER ---
// Ранг растёт от разных дней клока (стаж), не от часов — часы накручиваются вкладкой.

const RANK_LADDER = [
    [60, 'LEGEND'],
    [30, 'VETERAN'],
    [14, 'SENIOR FIXER'],
    [7, 'FIXER'],
    [3, 'ROOKIE'],
    [0, 'RECRUIT']
];

function dbRankFromDays(days) {
    for (const [min, name] of RANK_LADDER) if (days >= min) return name;
    return 'RECRUIT';
}

async function dbClockStatus(retry = true) {
    if (!authClient || !authProfile) return null;
    try {
        const lastRes = await authClient.collection('clock_events').getList(1, 1, {
            filter: `user = "${authProfile.id}"`,
            sort: '-created'
        });
        const all = await authClient.collection('clock_events').getFullList({
            filter: `user = "${authProfile.id}"`,
            sort: 'created'
        });

        const days = new Set((all || []).map(r => r.created.slice(0, 10))).size;

        // Часы: сумма пар in->out + текущая незакрытая сессия
        let hoursMs = 0, openStart = null;
        (all || []).forEach(ev => {
            const t = new Date(ev.created).getTime();
            if (ev.type === 'in') openStart = t;
            else if (ev.type === 'out' && openStart !== null) {
                hoursMs += (t - openStart);
                openStart = null;
            }
        });
        if (openStart !== null) hoursMs += Date.now() - openStart;
        const hours = Math.floor(hoursMs / 3600000);

        const lastItem = lastRes.items && lastRes.items[0];
        const state = lastItem ? lastItem.type : 'out';
        return { state, days, hours, rank: dbRankFromDays(days) };
    } catch (e) {
        console.error('CLOCK STATUS FAILED:', e?.message || e);
        if (retry) {
            await new Promise(r => setTimeout(r, 800));
            return dbClockStatus(false);
        }
        return null;
    }
}

async function dbClockToggle() {
    if (!authClient || !authProfile) return null;
    const st = await dbClockStatus();
    const type = (st && st.state === 'in') ? 'out' : 'in';
    try {
        await authClient.collection('clock_events').create({
            user: authProfile.id,
            type
        });
    } catch (e) {
        console.error('CLOCK FAILED:', e?.message || e);
        return null;
    }
    return dbClockStatus();
}

// Для админ-реестра: { user_id: { days, hours, rank } } по всем событиям
async function dbMemberRanks() {
    if (!authClient) return {};
    let data = [];
    try {
        data = await authClient.collection('clock_events').getFullList({
            sort: 'created'
        });
    } catch (e) {
        console.error('MEMBER RANKS FAILED:', e?.message || e);
        return {};
    }

    const daysByUser = {}, hoursByUser = {};
    const openByUser = {};
    (data || []).forEach(r => {
        const uid = r.user;
        const t = new Date(r.created).getTime();
        const day = r.created.slice(0, 10);
        (daysByUser[uid] = daysByUser[uid] || new Set()).add(day);
        if (r.type === 'in') openByUser[uid] = t;
        else if (r.type === 'out' && openByUser[uid] !== undefined) {
            hoursByUser[uid] = (hoursByUser[uid] || 0) + (t - openByUser[uid]);
            delete openByUser[uid];
        }
    });
    Object.keys(openByUser).forEach(uid => {
        hoursByUser[uid] = (hoursByUser[uid] || 0) + (Date.now() - openByUser[uid]);
    });
    const out = {};
    Object.keys(daysByUser).forEach(uid => {
        const days = daysByUser[uid].size;
        const hours = Math.floor((hoursByUser[uid] || 0) / 3600000);
        out[uid] = { days, hours, rank: dbRankFromDays(days) };
    });
    return out;
}
