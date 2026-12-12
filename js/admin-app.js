// --- TBCW OS: ADMIN PANEL (MODERATION QUEUE & MEMBER REGISTRY, NO BROWSER DIALOGS) ---

function adminBuildPreviewHtml(row) {
    if (!row || !row.raw) return '';
    if (row.table === 'users') {
        const u = row.raw;
        return `<div class="mono" style="font-size:12px;color:var(--ink-secondary);">Callsign: ${escapeHtml(u.callsign || '?')} · Created: ${formatIsoDate(u.created, true)}</div>`;
    }

    if (row.table === 'dossiers') {
        const d = dbMapDossier(row.raw);
        const photo = d.photo ? `<img src="${escapeHtml(d.photo)}" alt="${escapeHtml(d.name)}" style="width:84px;height:102px;object-fit:cover;border:1px solid var(--border-mid);">` : '';
        const reps = (d.reports || []).map(r => `
            <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-subtle);">
                <div style="font-weight:600;margin-bottom:4px;">${escapeHtml(r.title || 'Report')}</div>
                <div class="dos-report-body">${typeof parseLogText === 'function' ? parseLogText(r.content || '') : escapeHtml(r.content || '')}</div>
            </div>
        `).join('');
        return `
            <div style="display:flex;gap:14px;align-items:flex-start;">
                ${photo}
                <div style="flex:1;min-width:0;font-size:12px;">
                    <div><strong>${escapeHtml(d.id)}: ${escapeHtml(d.name)}</strong></div>
                    <div class="mono" style="color:var(--ink-secondary);margin-top:4px;">
                        ${escapeHtml(d.affiliation)} · ${escapeHtml(d.grade)} · ${escapeHtml(d.district)} · ${escapeHtml(d.status)}
                    </div>
                    ${(d.tags || []).length ? `<div class="dos-tags">${d.tags.map(t => `<span class="dos-tag">${escapeHtml(t)}</span>`).join('')}</div>` : ''}
                </div>
            </div>
            ${reps}
        `;
    }

    const doc = dbMapLoreDoc(row.raw);
    return `
        <div class="mono" style="font-size:11px;color:var(--ink-secondary);margin-bottom:8px;">
            Section: ${escapeHtml(doc.section)} ${doc.event_date ? `· Date: ${escapeHtml(doc.event_date)}` : ''} ${(doc.districts || []).length ? `· Districts: ${escapeHtml(doc.districts.join(', '))}` : ''}
        </div>
        <div class="dos-report-body">${typeof parseLogText === 'function' ? parseLogText(doc.content || '') : escapeHtml(doc.content || '')}</div>
    `;
}

function mountAdminWindow() {
    if (typeof osGetRole !== 'function' || osGetRole() !== 'admin') return;

    let activeTab = 'queue';
    let confirmDeleteId = null;

    wmOpen({
        id: 'app-admin',
        code: 'ADM-05',
        title: 'Administration',
        width: 780,
        height: 560,
        flush: true,
        contentHtml: `
            <div class="dos-toolbar">
                <div class="dos-filter-group">
                    <button type="button" class="dos-chip is-active" data-adm-tab="queue">Moderation Queue</button>
                    <button type="button" class="dos-chip" data-adm-tab="registry">Member Registry</button>
                </div>
                <button type="button" class="btn" id="adm-refresh" style="margin-left:auto;">Refresh</button>
            </div>
            <div id="adm-body-slot" class="os-win-body selectable" style="flex:1;overflow-y:auto;"></div>
        `,
        onMount: body => {
            const slot = body.querySelector('#adm-body-slot');

            const showBanner = (text, kind = '') => {
                const existing = slot.querySelector('#adm-status-banner');
                if (existing) existing.remove();
                if (!text) return;
                const div = document.createElement('div');
                div.id = 'adm-status-banner';
                div.className = 'os-banner' + (kind ? ` is-${kind}` : '');
                div.textContent = text;
                slot.prepend(div);
            };

            const renderQueue = async () => {
                slot.innerHTML = '<div class="os-state-box mono">Loading moderation queue...</div>';
                try {
                    const rows = await dbFetchModerationRows();
                    if (!rows.length) {
                        slot.innerHTML = '<div class="os-state-box">No pending submissions.</div>';
                        return;
                    }

                    slot.innerHTML = rows.map((row, idx) => `
                        <div class="adm-card" data-q-card="${idx}">
                            <div class="adm-card-head">
                                <div>
                                    <span class="dos-tag" style="margin-right:6px;">${escapeHtml(row.table.toUpperCase())}</span>
                                    <strong>${escapeHtml(row.code)}: ${escapeHtml(row.title)}</strong>
                                    ${row.isPendingUser ? '<span class="dos-tag" style="border-color:var(--accent);color:var(--accent);margin-left:6px;">NEW RECRUIT</span>' : ''}
                                    <div class="mono" style="font-size:11px;color:var(--ink-muted);margin-top:3px;">
                                        Author: ${escapeHtml(row.author)} ${row.note ? `· Note: ${escapeHtml(row.note)}` : ''}
                                    </div>
                                </div>
                                <div style="display:flex;gap:6px;flex:none;">
                                    <button type="button" class="btn" data-q-preview="${idx}">Preview</button>
                                    <button type="button" class="btn btn-accent" data-q-approve="${idx}">Approve</button>
                                    <button type="button" class="btn btn-danger" data-q-reject="${idx}">Reject</button>
                                </div>
                            </div>
                            <div class="adm-preview hidden" id="adm-prev-${idx}">${adminBuildPreviewHtml(row)}</div>
                        </div>
                    `).join('');

                    slot.querySelectorAll('[data-q-preview]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            const box = slot.querySelector(`#adm-prev-${btn.dataset.qPreview}`);
                            if (box) box.classList.toggle('hidden');
                        });
                    });

                    const handleDecision = async (idx, decision) => {
                        const row = rows[idx];
                        if (!row) return;
                        try {
                            await dbSetStatus(row.table, row.id, decision, row.authorId, row.isPendingUser);
                            safePlaySound(decision === 'approved' ? 'pickItem' : 'error');
                            if (typeof dbLoadContent === 'function') await dbLoadContent();
                            await renderQueue();
                            showBanner(`${row.code}: marked ${decision}.`, 'success');
                        } catch (err) {
                            showBanner(getErrorMessage(err, 'Moderation action failed.'), 'error');
                        }
                    };

                    slot.querySelectorAll('[data-q-approve]').forEach(btn => {
                        btn.addEventListener('click', () => handleDecision(Number(btn.dataset.qApprove), 'approved'));
                    });
                    slot.querySelectorAll('[data-q-reject]').forEach(btn => {
                        btn.addEventListener('click', () => handleDecision(Number(btn.dataset.qReject), 'rejected'));
                    });
                } catch (err) {
                    slot.innerHTML = `<div class="os-banner is-error">${escapeHtml(getErrorMessage(err, 'Failed to load moderation queue.'))}</div>`;
                }
            };

            const renderRegistry = async () => {
                slot.innerHTML = '<div class="os-state-box mono">Loading member registry...</div>';
                try {
                    const [users, ranks] = await Promise.all([
                        authClient.collection('users').getFullList({ sort: 'callsign' }),
                        typeof dbMemberRanks === 'function' ? dbMemberRanks() : {}
                    ]);
                    const selfId = authProfile ? authProfile.id : '';
                    const roles = ['pending', 'guest', 'base', 'extended', 'admin'];

                    if (!users.length) {
                        slot.innerHTML = '<div class="os-state-box">No registered members found.</div>';
                        return;
                    }

                    slot.innerHTML = `
                        <div class="adm-reg-list">
                            ${users.map(u => {
                                const st = ranks[u.id] || { rank: 'RECRUIT', days: 0, hours: 0 };
                                const isSelf = u.id === selfId;
                                const isConfirming = confirmDeleteId === u.id;
                                const delControl = isSelf
                                    ? '<button type="button" class="btn btn-danger" disabled>Delete</button>'
                                    : (isConfirming
                                        ? `<span class="adm-inline-confirm">
                                             <button type="button" class="btn btn-danger" data-reg-confirm="${u.id}">Confirm</button>
                                             <button type="button" class="btn btn-ghost" data-reg-cancel="1">Cancel</button>
                                           </span>`
                                        : `<button type="button" class="btn btn-danger" data-reg-del="${u.id}">Delete</button>`);
                                return `
                                    <div class="adm-reg-row">
                                        <div style="min-width:0;flex:1;">
                                            <div style="font-weight:600;">${escapeHtml(u.callsign || u.username || '?')} ${isSelf ? '<span class="mono" style="font-size:10px;color:var(--accent);">(you)</span>' : ''}</div>
                                            <div class="mono" style="font-size:11px;color:var(--ink-muted);">
                                                ${escapeHtml(st.rank)} · ${st.days}d ${st.hours}h · Joined ${formatIsoDate(u.created)}
                                            </div>
                                        </div>
                                        <select class="os-select" style="width:120px;" aria-label="Role for ${escapeHtml(u.callsign || 'member')}" data-reg-role="${u.id}" ${isSelf ? 'disabled' : ''}>
                                            ${roles.map(r => `<option value="${r}" ${u.role === r ? 'selected' : ''}>${r}</option>`).join('')}
                                        </select>
                                        ${delControl}
                                    </div>
                                `;
                            }).join('')}
                        </div>
                    `;

                    slot.querySelectorAll('[data-reg-role]').forEach(sel => {
                        sel.addEventListener('change', async () => {
                            try {
                                await authClient.collection('users').update(sel.dataset.regRole, { role: sel.value });
                                safePlaySound('toggle');
                                showBanner(`Role updated to ${sel.value}.`, 'success');
                            } catch (err) {
                                showBanner(getErrorMessage(err, 'Role update failed.'), 'error');
                                renderRegistry();
                            }
                        });
                    });

                    slot.querySelectorAll('[data-reg-del]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            confirmDeleteId = btn.dataset.regDel;
                            renderRegistry();
                        });
                    });

                    slot.querySelectorAll('[data-reg-cancel]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            confirmDeleteId = null;
                            renderRegistry();
                        });
                    });

                    slot.querySelectorAll('[data-reg-confirm]').forEach(btn => {
                        btn.addEventListener('click', async () => {
                            const uid = btn.dataset.regConfirm;
                            confirmDeleteId = null;
                            try {
                                await authClient.collection('users').delete(uid);
                                safePlaySound('click');
                                await renderRegistry();
                                showBanner('Account deleted.', 'success');
                            } catch (err) {
                                showBanner(getErrorMessage(err, 'Delete failed.'), 'error');
                            }
                        });
                    });
                } catch (err) {
                    slot.innerHTML = `<div class="os-banner is-error">${escapeHtml(getErrorMessage(err, 'Failed to load member registry.'))}</div>`;
                }
            };

            const loadActive = () => {
                confirmDeleteId = null;
                body.querySelectorAll('[data-adm-tab]').forEach(b => b.classList.toggle('is-active', b.dataset.admTab === activeTab));
                if (activeTab === 'queue') renderQueue();
                else renderRegistry();
            };

            body.querySelectorAll('[data-adm-tab]').forEach(btn => {
                btn.addEventListener('click', () => {
                    activeTab = btn.dataset.admTab;
                    safePlaySound('tab');
                    loadActive();
                });
            });

            body.querySelector('#adm-refresh')?.addEventListener('click', () => {
                safePlaySound('click');
                loadActive();
            });

            loadActive();
        }
    });
}
