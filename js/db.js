// --- TBCW DB LAYER: PocketBase (Dossiers, Lore & Premoderation) ---

function dbFileUrl(record, filename) {
    if (!authClient || !record || !filename) return '';
    if (typeof authClient.files.getURL === 'function') return authClient.files.getURL(record, filename);
    if (typeof authClient.files.getUrl === 'function') return authClient.files.getUrl(record, filename);
    return `${PB_URL}/api/files/${record.collectionId || record.collectionName}/${record.id}/${encodeURIComponent(filename)}`;
}

function dbResolveMediaUrl(record, rawPath) {
    if (!rawPath || !record || !Array.isArray(record.media_files) || !record.media_files.length) return rawPath;
    if (/^https?:\/\//i.test(rawPath)) return rawPath;
    const base = rawPath.split('/').pop();
    const dotIdx = base.lastIndexOf('.');
    const stem = dotIdx > 0 ? base.slice(0, dotIdx) : base;
    const ext = dotIdx > 0 ? base.slice(dotIdx).toLowerCase() : '';
    const norm = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
    const normStem = norm(stem);
    const match = record.media_files.find(f => {
        if (f === base) return true;
        const fLow = f.toLowerCase();
        if (ext && !fLow.endsWith(ext)) return false;
        const fStem = ext ? fLow.slice(0, -ext.length) : fLow;
        return norm(fStem).startsWith(normStem);
    });
    return match ? dbFileUrl(record, match) : rawPath;
}

function dbResolveInlineMedia(record, text) {
    if (!text || !record || !Array.isArray(record.media_files) || !record.media_files.length) return text;
    let out = String(text).replace(/\[img([^\]]*)\]([^\[\]]+?)\[\/img\]/gi, (_, attrs, rawPath) => {
        return `[img${attrs || ''}]${dbResolveMediaUrl(record, rawPath.trim())}[/img]`;
    });
    out = out.replace(/\[audio\]([^\[\]]+?)\[\/audio\]/gi, (_, rawPath) => {
        return `[audio]${dbResolveMediaUrl(record, rawPath.trim())}[/audio]`;
    });
    return out;
}

const dbResolveInlineImages = dbResolveInlineMedia;

function dbExtractAudioAttachments(record) {
    if (!record || !Array.isArray(record.media_files)) return [];
    return record.media_files
        .filter(f => /\.(mp3|wav|ogg|m4a|webm)$/i.test(f))
        .map(f => ({ name: f, url: dbFileUrl(record, f) }));
}

function dbMapLoreDoc(r) {
    const validSections = ['factions', 'chronicle', 'incidents', 'reports', 'misc'];
    const rawSec = String(r.section || '').toLowerCase();
    const section = validSections.includes(rawSec)
        ? rawSec
        : (r.category === 'branch' ? 'factions' : 'misc');

    return {
        pb_id: r.id,
        id: r.doc_id,
        title: r.title,
        category: r.category || 'lore',
        section,
        tags: Array.isArray(r.tags) ? r.tags : [],
        districts: Array.isArray(r.districts) ? r.districts : [],
        event_date: r.event_date || '',
        related_dossiers: Array.isArray(r.related_dossiers) ? r.related_dossiers : [],
        is_public_brief: Boolean(r.is_public_brief),
        content: dbResolveInlineMedia(r, r.content || ''),
        raw_content: r.content || '',
        audio_files: dbExtractAudioAttachments(r),
        updated: r.updated || r.created || ''
    };
}

function dbMapDossier(r) {
    const reports = Array.isArray(r.reports) ? r.reports.map(rep => ({
        ...rep,
        audio: rep.audio ? dbResolveMediaUrl(r, rep.audio) : '',
        content: rep.content ? dbResolveInlineMedia(r, rep.content) : ''
    })) : [];
    const photo = r.photo_file ? dbFileUrl(r, r.photo_file) : (r.photo_url || '');
    return {
        id: r.code,
        name: r.name,
        age: r.age || 0,
        district: r.district || 'Unknown',
        affiliation: r.affiliation || 'Unknown',
        grade: r.grade || 'Grade 9',
        status: r.op_status || 'Active',
        rank: r.rank || undefined,
        last_update: r.last_update || '',
        photo,
        tags: Array.isArray(r.tags) ? r.tags : [],
        reports
    };
}

// Загрузка контента по роли из PocketBase
async function dbLoadContent() {
    if (!authClient) return;

    const role = (authProfile && authProfile.role) || 'guest';
    if (role === 'guest' || role === 'pending') {
        if (typeof dossiers !== 'undefined') dossiers.length = 0;
        if (typeof lore_chapters !== 'undefined') lore_chapters.length = 0;
        archiveListScrambled = false;
        try {
            const briefRows = await authClient.collection('lore_docs').getFullList({
                filter: 'mod_status = "approved" && is_public_brief = true',
                sort: 'doc_id'
            });
            dbFillGuestBrief(briefRows);
        } catch (e) {
            console.error('GUEST BRIEF LOAD FAILED:', getErrorMessage(e));
            dbFillGuestBrief([]);
        }
        return;
    }

    try {
        const pbDossiers = await authClient.collection('dossiers').getFullList({
            filter: 'mod_status = "approved"',
            sort: 'code'
        });
        if (pbDossiers.length && typeof dossiers !== 'undefined') {
            dossiers.splice(0, dossiers.length, ...pbDossiers.map(dbMapDossier));
        }
    } catch (e) {
        console.error('DOSSIERS LOAD FAILED:', getErrorMessage(e));
    }

    try {
        const pbLore = await authClient.collection('lore_docs').getFullList({
            filter: 'mod_status = "approved"',
            sort: 'doc_id'
        });
        if (pbLore.length && typeof lore_chapters !== 'undefined') {
            lore_chapters.splice(0, lore_chapters.length, ...pbLore.map(dbMapLoreDoc));
        }
    } catch (e) {
        console.error('LORE LOAD FAILED:', getErrorMessage(e));
    }
}

async function dbReloadContentAndUI() {
    await dbLoadContent();
    if (typeof populateDistricts === 'function') populateDistricts();
    if (typeof renderCards === 'function') renderCards();
}

// --- Гостевая витрина ---

function dbFillGuestBrief(briefRows) {
    const target = byId('guest-brief');
    if (!target) return;
    target.innerHTML = (briefRows && briefRows.length)
        ? briefRows.map(r => `
            <div class="border theme-border p-3 bg-black/40 mb-2">
                <div class="text-[9px] theme-text font-mono-custom tracking-widest mb-1">${escapeHtml(r.doc_id)}</div>
                <div class="theme-text font-bold text-xs mb-1">${escapeHtml(r.title)}</div>
                <div class="text-gray-500 text-[11px] leading-relaxed">${renderParsedText(r.content).slice(0, 220)}…</div>
            </div>`).join('')
        : '<div class="text-gray-600 text-[10px]">> BRIEF ARCHIVES COMING SOON.</div>';
}

// --- ПУБЛИКАЦИЯ (PocketBase + премодерация) ---

async function dbFetchDossierCodes() {
    if (!authClient) return [];
    try {
        const rows = await authClient.collection('dossiers').getFullList({ fields: 'id,code' });
        return rows.map(r => ({ id: r.id, code: r.code }));
    } catch (e) {
        console.error('FETCH DOSSIER CODES FAILED:', getErrorMessage(e));
        return [];
    }
}

function dbNextFreeDossierCode(codes) {
    let maxNum = 0;
    (codes || []).forEach(c => {
        const m = String(c).match(/^TBCW-(\d+)$/);
        if (m) {
            const n = parseInt(m[1], 10);
            if (n > maxNum) maxNum = n;
        }
    });
    return 'TBCW-' + String(maxNum + 1).padStart(3, '0');
}

function dbRandomDossierCode() {
    return 'TBCW-' + String(Math.floor(100 + Math.random() * 900));
}

async function dbGetMyPersonalDossier(userId = null) {
    const uid = userId || (authProfile && authProfile.id);
    if (!authClient || !uid) return null;
    try {
        return await authClient.collection('dossiers').getFirstListItem(
            `author = "${uid}" && kind = "personal"`,
            { sort: '-created' }
        );
    } catch (_) {
        return null;
    }
}

function dbBuildDossierFormData(data, media, kind, modStatus, codeVal) {
    const fd = new FormData();
    fd.append('code', codeVal);
    fd.append('name', data.name);
    fd.append('age', String(data.age || 0));
    fd.append('district', data.district || '');
    fd.append('affiliation', data.affiliation || '');
    fd.append('grade', data.grade || '');
    fd.append('op_status', data.status || 'Active');
    if (data.rank) fd.append('rank', data.rank);
    fd.append('last_update', data.last_update || '');
    fd.append('photo_url', data.photo || '');
    fd.append('tags', JSON.stringify(data.tags || []));
    fd.append('reports', JSON.stringify(data.reports || []));
    fd.append('kind', kind);
    fd.append('mod_status', modStatus);
    fd.append('author', authProfile.id);

    if (media && media.message) fd.append('note', media.message);
    if (media && media.photo) {
        fd.append('photo_file', media.photo, media.photoName || `${codeVal}.jpg`);
    }
    if (media && Array.isArray(media.audio)) {
        media.audio.forEach(a => fd.append('media_files', a.blob, a.name));
    }
    if (media && Array.isArray(media.images)) {
        media.images.forEach(img => fd.append('media_files', img.blob, img.name));
    }
    return fd;
}

async function dbPublishDossier(data, media, kind = 'personal', existingPbId = null) {
    if (!authClient || !authProfile || !authProfile.id) return { ok: false, message: 'AUTH OFFLINE' };
    if (authProfile.role === 'guest') return { ok: false, message: 'GUEST CANNOT PUBLISH' };

    const modStatus = authProfile.role === 'admin' ? 'approved' : 'pending';
    let codeToUse = data.id;
    const maxAttempts = existingPbId ? 1 : 5;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        try {
            const fd = dbBuildDossierFormData(data, media, kind, modStatus, codeToUse);
            if (existingPbId) {
                await authClient.collection('dossiers').update(existingPbId, fd);
            } else {
                await authClient.collection('dossiers').create(fd);
            }
            return {
                ok: true,
                code: codeToUse,
                message: modStatus === 'approved' ? 'PUBLISHED' : 'SENT FOR MODERATION (PENDING)'
            };
        } catch (e) {
            const codeCollision = !existingPbId && e?.data?.data?.code && attempt < maxAttempts - 1;
            if (codeCollision) {
                codeToUse = dbRandomDossierCode();
                continue;
            }
            console.error('PUBLISH DOSSIER FAILED:', getErrorMessage(e));
            return { ok: false, message: getErrorMessage(e, 'PUBLISH FAILED') };
        }
    }
    return { ok: false, message: 'PUBLISH FAILED' };
}

async function dbPublishLore(doc, media, existingPbId = null) {
    if (!authClient || !authProfile) return { ok: false, message: 'AUTH OFFLINE' };
    if (authProfile.role === 'guest') return { ok: false, message: 'GUEST CANNOT PUBLISH' };

    const modStatus = authProfile.role === 'admin' ? 'approved' : 'pending';
    const fd = new FormData();
    fd.append('doc_id', doc.doc_id);
    fd.append('title', doc.title);
    fd.append('category', doc.category || (doc.section === 'factions' ? 'branch' : 'lore'));
    if (doc.section) fd.append('section', doc.section);
    if (Array.isArray(doc.tags)) fd.append('tags', JSON.stringify(doc.tags));
    if (Array.isArray(doc.districts)) fd.append('districts', JSON.stringify(doc.districts));
    fd.append('event_date', doc.event_date || '');
    if (Array.isArray(doc.related_dossiers)) fd.append('related_dossiers', JSON.stringify(doc.related_dossiers));
    fd.append('content', doc.content);
    fd.append('is_public_brief', doc.is_public_brief ? 'true' : 'false');
    fd.append('mod_status', modStatus);
    if (!existingPbId) fd.append('author', authProfile.id);
    if (media && media.message) fd.append('note', media.message);

    if (media && Array.isArray(media.images)) {
        media.images.forEach(img => fd.append('media_files', img.blob, img.name));
    }
    if (media && Array.isArray(media.audio)) {
        media.audio.forEach(a => fd.append('media_files', a.blob, a.name));
    }

    try {
        if (existingPbId) {
            await authClient.collection('lore_docs').update(existingPbId, fd);
            return { ok: true, message: 'UPDATED' };
        }
        await authClient.collection('lore_docs').create(fd);
        return { ok: true, message: modStatus === 'approved' ? 'PUBLISHED' : 'SENT FOR MODERATION (PENDING)' };
    } catch (e) {
        console.error('PUBLISH LORE FAILED:', getErrorMessage(e));
        return { ok: false, message: getErrorMessage(e, 'PUBLISH FAILED') };
    }
}

// --- АДМИН: очередь апрува + миграция ---

async function dbFetchModerationRows() {
    const [pendDossiers, pendLore, pendUsers] = await Promise.all([
        authClient.collection('dossiers').getFullList({ filter: 'mod_status = "pending"', expand: 'author', sort: '-created' }),
        authClient.collection('lore_docs').getFullList({ filter: 'mod_status = "pending"', expand: 'author', sort: '-created' }),
        authClient.collection('users').getFullList({ filter: 'role = "pending"', sort: '-created' }).catch(() => [])
    ]);

    const dossierAuthors = new Set(pendDossiers.map(r => r.author).filter(Boolean));
    const standaloneUsers = pendUsers.filter(u => !dossierAuthors.has(u.id));

    return [
        ...pendDossiers.map(r => ({
            table: 'dossiers',
            id: r.id,
            code: r.code,
            title: r.name,
            author: r.expand?.author?.callsign || 'unknown',
            authorId: r.author || '',
            isPendingUser: r.expand?.author?.role === 'pending',
            note: r.note || '',
            raw: r
        })),
        ...pendLore.map(r => ({
            table: 'lore_docs',
            id: r.id,
            code: r.doc_id,
            title: r.title,
            author: r.expand?.author?.callsign || 'unknown',
            authorId: r.author || '',
            isPendingUser: false,
            note: r.note || '',
            raw: r
        })),
        ...standaloneUsers.map(u => {
            const label = (u.callsign || u.username || '?').toUpperCase();
            return {
                table: 'users',
                id: u.id,
                code: 'ACCOUNT ONLY',
                title: label,
                author: label,
                authorId: u.id,
                isPendingUser: true,
                note: 'Registered without submitting a dossier yet',
                raw: u
            };
        })
    ];
}

function dbRenderQueuePreview(row) {
    if (row.table === 'users') {
        return `
            <div class="text-[10px] text-gray-400 font-mono-custom space-y-1">
                <div>CALLSIGN: <span class="text-gray-200">${escapeHtml(row.title)}</span></div>
                <div>REGISTERED: <span class="text-gray-200">${escapeHtml(formatIsoDate(row.raw.created, true))}</span></div>
                <div class="text-amber-400">Approving grants BASE role. Rejecting downgrades to GUEST.</div>
            </div>`;
    }
    if (row.table === 'dossiers') {
        const d = dbMapDossier(row.raw);
        const reportsHtml = d.reports.map(rep => `
            <div class="mt-2 pt-2 border-t border-gray-800">
                <div class="text-[10px] theme-text font-mono-custom mb-1">>> ${escapeHtml(rep.title)}</div>
                ${rep.audio ? `<audio controls src="${escapeHtml(rep.audio)}" class="w-full h-8 mb-2"></audio>` : ''}
                <div class="whitespace-pre-line text-gray-300 text-xs leading-relaxed">${renderParsedText(rep.content)}</div>
            </div>`).join('');
        return `
            ${row.isPendingUser ? '<div class="text-[10px] text-amber-400 font-mono-custom mb-2">>> UNIFIED APPROVAL: Approving promotes applicant to BASE and publishes this dossier.</div>' : ''}
            <div class="flex gap-3 items-start mb-2">
                ${d.photo ? `<img src="${escapeHtml(d.photo)}" alt="" class="w-16 h-16 object-cover border theme-border shrink-0">` : ''}
                <div class="text-[10px] text-gray-400 space-y-0.5 font-mono-custom">
                    <div>AGE: <span class="text-gray-200">${escapeHtml(d.age)}</span> // DISTRICT: <span class="text-gray-200">${escapeHtml(d.district)}</span></div>
                    <div>AFFILIATION: <span class="text-gray-200">${escapeHtml(d.affiliation)}</span> // GRADE: <span class="text-gray-200">${escapeHtml(d.grade)}</span></div>
                    <div>STATUS: <span class="text-gray-200">${escapeHtml(d.status)}</span>${d.rank ? ` // RANK: <span class="text-gray-200">${escapeHtml(d.rank)}</span>` : ''}</div>
                    <div>TAGS: <span class="text-gray-300">${escapeHtml((d.tags || []).join(', '))}</span></div>
                </div>
            </div>
            ${reportsHtml}`;
    }
    const content = dbResolveInlineImages(row.raw, row.raw.content || '');
    return `
        <div class="text-[10px] text-gray-400 font-mono-custom mb-2">CATEGORY: <span class="text-gray-200">${escapeHtml(row.raw.category || 'lore')}</span></div>
        <div class="whitespace-pre-line text-gray-300 text-xs leading-relaxed">${renderParsedText(content)}</div>`;
}

function dbRenderQueueRow(row, idx) {
    const borderCls = row.isPendingUser ? 'border-amber-600/60' : 'theme-border';
    const typeCls = row.isPendingUser ? 'text-amber-400' : 'theme-text';
    const approveLabel = row.isPendingUser ? '[ APPROVE → BASE ]' : '[ APPROVE ]';

    return `
        <div class="border ${borderCls} p-2.5 bg-black/50 space-y-2">
            <div class="flex items-center justify-between gap-3">
                <div class="min-w-0">
                    <div class="text-[10px] ${typeCls} font-mono-custom">
                        ${row.isPendingUser ? 'APPLICATION // ' : ''}${row.table.toUpperCase()} // ${escapeHtml(row.code)}
                    </div>
                    <div class="text-xs text-gray-200 font-bold truncate">${escapeHtml(row.title)}</div>
                    <div class="text-[10px] text-gray-500">BY: ${escapeHtml(row.author)}${row.note ? ' — ' + escapeHtml(row.note) : ''}</div>
                </div>
                <div class="flex gap-1.5 shrink-0">
                    <button type="button" class="admin-preview-toggle px-2 py-1 text-[10px] border theme-border theme-text hover:theme-bg-faint" data-idx="${idx}">[ PREVIEW ]</button>
                    <button class="admin-approve px-2 py-1 text-[10px] border border-emerald-500/60 text-emerald-400 hover:bg-emerald-500/20" data-table="${row.table}" data-id="${row.id}" data-status="approved" data-author-id="${escapeHtml(row.authorId)}" data-pending-user="${row.isPendingUser ? '1' : '0'}">${approveLabel}</button>
                    <button class="admin-reject px-2 py-1 text-[10px] border border-red-500/60 text-red-400 hover:bg-red-500/20" data-table="${row.table}" data-id="${row.id}" data-status="rejected" data-author-id="${escapeHtml(row.authorId)}" data-pending-user="${row.isPendingUser ? '1' : '0'}">[ REJECT ]</button>
                </div>
            </div>
            <div id="admin-preview-${idx}" class="hidden border-t theme-border pt-2">${dbRenderQueuePreview(row)}</div>
        </div>`;
}

async function dbAdminQueue() {
    const container = byId('admin-queue-list');
    if (!container) return;
    if (!authClient || !authProfile || authProfile.role !== 'admin') {
        container.innerHTML = '<div class="text-gray-600 text-[10px]">>> ADMIN ACCESS REQUIRED.</div>';
        return;
    }

    try {
        const rows = await dbFetchModerationRows();
        if (!rows.length) {
            container.innerHTML = '<div class="text-gray-600 text-[10px]">>> QUEUE EMPTY.</div>';
            return;
        }

        container.innerHTML = rows.map((r, idx) => dbRenderQueueRow(r, idx)).join('');
        container.querySelectorAll('.admin-preview-toggle').forEach(btn => {
            btn.addEventListener('click', () => {
                const box = byId('admin-preview-' + btn.dataset.idx);
                if (!box) return;
                const hidden = box.classList.toggle('hidden');
                btn.innerText = hidden ? '[ PREVIEW ]' : '[ HIDE ]';
            });
        });
    } catch (e) {
        console.error('ADMIN QUEUE FAILED:', getErrorMessage(e));
        container.innerHTML = '<div class="text-red-400 text-[10px]">>> QUEUE LOAD FAILED.</div>';
    }
}

async function dbSetStatus(table, id, status, authorId = '', isPendingUser = false) {
    if (!authClient || !authProfile || authProfile.role !== 'admin') return false;
    try {
        if (table === 'users') {
            const nextRole = status === 'approved' ? 'base' : 'guest';
            await authClient.collection('users').update(id, { role: nextRole });
            return true;
        }
        await authClient.collection(table).update(id, { mod_status: status });
        if (table === 'dossiers' && isPendingUser && authorId && status === 'approved') {
            await authClient.collection('users').update(authorId, { role: 'base' });
        }
        return true;
    } catch (e) {
        console.error('SET STATUS FAILED:', getErrorMessage(e));
        return false;
    }
}

async function dbMigrateStatic() {
    if (!authClient || !authProfile || authProfile.role !== 'admin') {
        return { ok: false, message: 'ADMIN ONLY' };
    }
    let dCount = 0;
    let lCount = 0;
    try {
        const existingD = await authClient.collection('dossiers').getFullList({ fields: 'code' });
        const dCodes = new Set(existingD.map(r => r.code));
        if (typeof dossiers !== 'undefined') {
            for (const d of dossiers) {
                if (dCodes.has(d.id)) continue;
                await authClient.collection('dossiers').create({
                    code: d.id,
                    name: d.name,
                    age: d.age || 0,
                    district: d.district || '',
                    affiliation: d.affiliation || '',
                    grade: d.grade || '',
                    op_status: d.status || 'Active',
                    rank: d.rank || '',
                    last_update: d.last_update || '',
                    photo_url: d.photo || '',
                    tags: d.tags || [],
                    reports: d.reports || [],
                    kind: 'personal',
                    mod_status: 'approved',
                    author: authProfile.id
                });
                dCount++;
            }
        }

        const existingL = await authClient.collection('lore_docs').getFullList({ fields: 'doc_id' });
        const lCodes = new Set(existingL.map(r => r.doc_id));
        if (typeof lore_chapters !== 'undefined') {
            for (const c of lore_chapters) {
                if (lCodes.has(c.id)) continue;
                await authClient.collection('lore_docs').create({
                    doc_id: c.id,
                    title: c.title,
                    category: c.category || 'lore',
                    content: c.content,
                    is_public_brief: false,
                    mod_status: 'approved',
                    author: authProfile.id
                });
                lCount++;
            }
        }
        return { ok: true, message: `MIGRATED ${dCount} DOSSIERS, ${lCount} LORE` };
    } catch (e) {
        console.error('MIGRATION FAILED:', getErrorMessage(e));
        return { ok: false, message: getErrorMessage(e, 'MIGRATION ERROR') };
    }
}

// Биндинг админ-очереди (вызывается один раз из main.js)
function dbBindAdmin() {
    const queue = byId('admin-queue-list');
    if (queue) {
        queue.addEventListener('click', async e => {
            const btn = e.target.closest('.admin-approve, .admin-reject');
            if (!btn) return;
            safePlaySound('click');
            btn.disabled = true;
            const authorId = btn.dataset.authorId || '';
            const isPendingUser = btn.dataset.pendingUser === '1';
            const ok = await dbSetStatus(btn.dataset.table, btn.dataset.id, btn.dataset.status, authorId, isPendingUser);
            if (ok) {
                const extra = (btn.dataset.table === 'dossiers' && isPendingUser && btn.dataset.status === 'approved')
                    ? ' (+ USER → BASE)'
                    : '';
                safeLog(`${btn.dataset.table} ${btn.dataset.id} → ${btn.dataset.status.toUpperCase()}${extra}`);
                if (typeof authRefreshAdminRegistry === 'function') authRefreshAdminRegistry();
                if (btn.dataset.status === 'approved') await dbReloadContentAndUI();
            }
            dbAdminQueue();
        });
    }
    const migrateBtn = byId('btn-admin-migrate');
    if (migrateBtn) {
        migrateBtn.addEventListener('click', async () => {
            safePlaySound('click');
            migrateBtn.disabled = true;
            migrateBtn.innerText = '[ MIGRATING... ]';
            const res = await dbMigrateStatic();
            migrateBtn.innerText = '[' + (res.ok ? 'DONE: ' + res.message : 'FAILED: ' + res.message) + ']';
            safeLog('MIGRATION: ' + res.message, !res.ok);
        });
    }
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

function dbComputeShiftStats(events) {
    const daySet = new Set();
    let hoursMs = 0;
    let openStart = null;

    (events || []).forEach(ev => {
        if (ev.created) daySet.add(ev.created.slice(0, 10));
        const t = new Date(ev.created).getTime();
        if (ev.type === 'in') {
            openStart = t;
        } else if (ev.type === 'out' && openStart !== null) {
            hoursMs += (t - openStart);
            openStart = null;
        }
    });

    if (openStart !== null) hoursMs += Date.now() - openStart;
    const days = daySet.size;
    const hours = Math.floor(hoursMs / 3600000);
    return { days, hours, rank: dbRankFromDays(days) };
}

async function dbClockStatus(retry = true) {
    if (!authClient || !authProfile) return null;
    try {
        const all = await authClient.collection('clock_events').getFullList({
            filter: `user = "${authProfile.id}"`,
            sort: 'created'
        });
        const stats = dbComputeShiftStats(all);
        const lastItem = all.length ? all[all.length - 1] : null;
        return { state: lastItem ? lastItem.type : 'out', ...stats };
    } catch (e) {
        console.error('CLOCK STATUS FAILED:', getErrorMessage(e));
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
        console.error('CLOCK FAILED:', getErrorMessage(e));
        return null;
    }
    return dbClockStatus();
}

// Для админ-реестра: { user_id: { days, hours, rank } } по всем событиям
async function dbMemberRanks() {
    if (!authClient) return {};
    let data = [];
    try {
        data = await authClient.collection('clock_events').getFullList({ sort: 'created' });
    } catch (e) {
        console.error('MEMBER RANKS FAILED:', getErrorMessage(e));
        return {};
    }

    const eventsByUser = {};
    (data || []).forEach(r => {
        if (!r.user) return;
        (eventsByUser[r.user] = eventsByUser[r.user] || []).push(r);
    });

    const out = {};
    Object.keys(eventsByUser).forEach(uid => {
        out[uid] = dbComputeShiftStats(eventsByUser[uid]);
    });
    return out;
}

// Живой список участников, у которых последнее событие — CLOCK IN
async function dbActiveShiftMembers() {
    if (!authClient || !authProfile) return [];
    const role = authProfile.role;
    if (!role || role === 'guest' || role === 'pending') return [];
    try {
        const res = await authClient.collection('clock_events').getList(1, 200, {
            sort: '-created',
            expand: 'user'
        });
        const seen = new Set();
        const active = [];
        (res.items || []).forEach(r => {
            if (!r.user || seen.has(r.user)) return;
            seen.add(r.user);
            if (r.type === 'in') {
                const u = r.expand && r.expand.user;
                const callsign = (u && (u.callsign || u.username)) ? (u.callsign || u.username) : 'OPERATIVE';
                active.push({ id: r.user, callsign, since: r.created });
            }
        });
        return active;
    } catch (e) {
        console.error('ACTIVE SHIFT LOAD FAILED:', getErrorMessage(e));
        return [];
    }
}
