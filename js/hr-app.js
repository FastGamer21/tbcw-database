// --- TBCW OS: HR TERMINAL WITH VISUAL ARCHIVAL EDITOR (WYSIWYG) ---

const HR_MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const HR_MAX_AUDIO_BYTES = 8 * 1024 * 1024;

function hrCheckFileSize(file, maxBytes, label, msgEl) {
    if (!file || file.size <= maxBytes) return true;
    const mb = Math.round(maxBytes / (1024 * 1024));
    safePlaySound('error');
    if (msgEl) {
        msgEl.style.color = 'var(--danger)';
        msgEl.innerText = `${label} too large (max ${mb} MB).`;
    }
    return false;
}

function hrSplitCsv(raw) {
    return String(raw || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
}

function hrDistrictOptionsHtml(selected) {
    const base = [];
    if (typeof districtDefinitions !== 'undefined') {
        districtDefinitions.forEach(d => base.push(`District ${d.num}`));
    }
    base.push('Outskirts Border', 'Unknown');
    if (selected && !base.includes(selected)) base.unshift(selected);
    return base.map(opt => `<option value="${escapeHtml(opt)}" ${opt === selected ? 'selected' : ''}>${escapeHtml(opt)}</option>`).join('');
}

async function hrCompressImageFile(file, maxSide = 1280, quality = 0.85) {
    if (typeof wizCompressImage === 'function' && typeof wizDataUrlToBlob === 'function') {
        try {
            const dataUrl = await wizCompressImage(file, maxSide, quality);
            const blob = wizDataUrlToBlob(dataUrl);
            const base = file.name.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'img';
            return { blob, name: `${base}.jpg`, previewUrl: URL.createObjectURL(blob) };
        } catch (_) {}
    }
    const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    return { blob: file, name: cleanName, previewUrl: URL.createObjectURL(file) };
}

async function mountHrWindow() {
    const role = typeof osGetRole === 'function' ? osGetRole() : 'guest';
    if (role === 'guest') {
        authOpenModal('login');
        return;
    }

    const canExtended = role === 'extended' || role === 'admin';
    let mode = 'personal';
    let myPersonalRecord = null;

    if (typeof dbGetMyPersonalDossier === 'function') {
        try {
            myPersonalRecord = await Promise.race([
                dbGetMyPersonalDossier(),
                new Promise(res => setTimeout(() => res(null), 3000))
            ]);
        } catch (_) {}
    }

    wmOpen({
        id: 'app-hr',
        code: 'HR-04',
        title: 'HR Terminal',
        width: 820,
        height: 640,
        flush: true,
        contentHtml: `
            <div class="dos-toolbar">
                <div class="dos-filter-group" id="hr-mode-tabs">
                    <button type="button" class="dos-chip is-active" data-hr-mode="personal">My Dossier</button>
                    ${canExtended ? '<button type="button" class="dos-chip" data-hr-mode="lore_dossier">Lore Operative</button>' : ''}
                    ${canExtended ? '<button type="button" class="dos-chip" data-hr-mode="lore_doc">Lore Archive Doc</button>' : ''}
                </div>
                <span class="mono" style="margin-left:auto;font-size:11px;color:var(--ink-muted);">
                    ${role === 'admin' ? 'Direct publish' : 'Submits to moderation'}
                </span>
            </div>
            <div id="hr-body-slot" class="os-win-body selectable" style="flex:1;overflow-y:auto;"></div>
        `,
        onMount: body => {
            const slot = body.querySelector('#hr-body-slot');

            const renderDossierForm = async isLore => {
                const existing = (!isLore && myPersonalRecord) ? myPersonalRecord : null;
                let autoCode = existing ? existing.code : 'TBCW-001';
                slot.innerHTML = '<div class="os-state-box mono">Preparing dossier form...</div>';

                if (!existing && typeof dbFetchDossierCodes === 'function' && typeof dbNextFreeDossierCode === 'function') {
                    try {
                        const codes = await Promise.race([
                            dbFetchDossierCodes(),
                            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))
                        ]);
                        autoCode = dbNextFreeDossierCode(codes);
                    } catch (_) {
                        autoCode = 'TBCW-001';
                    }
                }

                const existingReports = (existing && Array.isArray(existing.reports) && existing.reports.length)
                    ? existing.reports
                    : [{ title: 'Personnel Profile', content: '' }];

                let reportsState = existingReports.map(r => ({
                    title: r.title || 'Field Report',
                    date: r.date || '',
                    content: r.content || '',
                    audio: r.audio || ''
                }));
                let attachedImages = [];
                let attachedAudio = [];
                let selectedPhotoBlob = null;
                let selectedPhotoName = '';
                let editorInstances = [];

                const statusBanner = existing
                    ? `<div class="os-banner">Editing ${escapeHtml(existing.code)} · Status: ${escapeHtml((existing.mod_status || 'approved').toUpperCase())}</div>`
                    : '';

                slot.innerHTML = `
                    ${statusBanner}
                    <form id="hr-dossier-form" class="hr-form">
                        <div class="hr-grid-2">
                            <div>
                                <label for="hr-d-code" class="os-label">Dossier Code</label>
                                <input id="hr-d-code" type="text" class="os-input mono" value="${escapeHtml(autoCode)}" ${existing ? 'readonly' : ''} required>
                            </div>
                            <div>
                                <label for="hr-d-name" class="os-label">Full Name / Callsign</label>
                                <input id="hr-d-name" type="text" class="os-input" value="${escapeHtml(existing ? existing.name : (authProfile.callsign || ''))}" required>
                            </div>
                        </div>

                        <div class="hr-grid-3">
                            <div>
                                <label for="hr-d-aff" class="os-label">Affiliation</label>
                                <input id="hr-d-aff" type="text" class="os-input" value="${escapeHtml(existing ? existing.affiliation : 'The Backstreets Commonwealth')}" required>
                            </div>
                            <div>
                                <label for="hr-d-grade" class="os-label">Grade</label>
                                <input id="hr-d-grade" type="text" class="os-input" value="${escapeHtml(existing ? existing.grade : 'Grade 9')}" required>
                            </div>
                            <div>
                                <label for="hr-d-status" class="os-label">Operational Status</label>
                                <select id="hr-d-status" class="os-select">
                                    ${['Active', 'Standby', 'On Leave', 'MIA', 'KIA', 'Archived'].map(s =>
                                        `<option value="${s}" ${(existing?.op_status || 'Active') === s ? 'selected' : ''}>${s}</option>`
                                    ).join('')}
                                </select>
                            </div>
                        </div>

                        <div class="hr-grid-3">
                            <div>
                                <label for="hr-d-district" class="os-label">District</label>
                                <select id="hr-d-district" class="os-select">${hrDistrictOptionsHtml(existing ? existing.district : 'District 11')}</select>
                            </div>
                            <div>
                                <label for="hr-d-age" class="os-label">Age</label>
                                <input id="hr-d-age" type="text" maxlength="16" class="os-input" placeholder="25 or ???" value="${escapeHtml(existing && existing.age !== undefined && existing.age !== null && existing.age !== '' ? existing.age : '25')}">
                            </div>
                            <div>
                                <label for="hr-d-tags" class="os-label">Tags (comma separated)</label>
                                <input id="hr-d-tags" type="text" class="os-input" placeholder="Fixer, CQC, Scout" value="${escapeHtml(existing && Array.isArray(existing.tags) ? existing.tags.join(', ') : '')}">
                            </div>
                        </div>

                        <div class="hr-grid-2">
                            <div>
                                <label for="hr-d-photo" class="os-label">Portrait File (auto-compressed)</label>
                                <input id="hr-d-photo" type="file" accept="image/*" class="os-input">
                            </div>
                            <div>
                                <label for="hr-d-note" class="os-label">Note for Moderator (optional)</label>
                                <input id="hr-d-note" type="text" class="os-input" placeholder="What changed or context...">
                            </div>
                        </div>

                        <div class="hr-section">
                            <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px;">
                                <span class="os-label" style="margin:0;">Reports &amp; Biography (click any inserted image to align or resize)</span>
                                <button type="button" class="btn" id="hr-d-add-rep">+ Add report</button>
                            </div>
                            <div id="hr-reports-list" style="display:flex;flex-direction:column;gap:14px;"></div>
                        </div>

                        <div id="hr-d-msg" class="mono" style="font-size:11px;min-height:16px;color:var(--accent);"></div>
                        <div style="display:flex;justify-content:flex-end;gap:8px;">
                            <button type="button" class="btn" id="hr-d-preview">Preview</button>
                            <button type="submit" class="btn btn-accent" id="hr-d-submit">
                                ${role === 'admin' ? 'Publish dossier' : 'Submit for review'}
                            </button>
                        </div>
                    </form>
                `;

                const repListEl = slot.querySelector('#hr-reports-list');
                const msgEl = slot.querySelector('#hr-d-msg');

                const renderReports = () => {
                    editorInstances = [];
                    repListEl.innerHTML = reportsState.map((rep, idx) => `
                        <div class="hr-report-card">
                            <div style="display:flex;gap:8px;margin-bottom:8px;">
                                <input type="text" class="os-input" data-rep-title="${idx}" placeholder="Report title" value="${escapeHtml(rep.title)}">
                                ${reportsState.length > 1 ? `<button type="button" class="btn btn-danger" data-rep-del="${idx}">Remove</button>` : ''}
                            </div>
                            <div class="hr-wys-mount" data-rep-mount="${idx}"></div>
                        </div>
                    `).join('');

                    repListEl.querySelectorAll('[data-rep-title]').forEach(inp => {
                        inp.addEventListener('input', () => { reportsState[Number(inp.dataset.repTitle)].title = inp.value; });
                    });

                    repListEl.querySelectorAll('[data-rep-del]').forEach(btn => {
                        btn.addEventListener('click', () => {
                            reportsState.splice(Number(btn.dataset.repDel), 1);
                            renderReports();
                        });
                    });

                    repListEl.querySelectorAll('[data-rep-mount]').forEach(mountEl => {
                        const idx = Number(mountEl.dataset.repMount);
                        const initialResolved = existing ? dbResolveInlineMedia(existing, reportsState[idx].content) : reportsState[idx].content;
                        const ed = mountRichEditor(mountEl, {
                            initialRaw: initialResolved,
                            placeholder: 'Write report directly on the archival sheet...',
                            onChange: val => { reportsState[idx].content = val; },
                            onAttachImage: async file => {
                                if (!hrCheckFileSize(file, HR_MAX_IMAGE_BYTES, 'Image', msgEl)) return null;
                                msgEl.style.color = 'var(--ink-secondary)';
                                msgEl.innerText = 'Compressing image...';
                                const comp = await hrCompressImageFile(file, 1280, 0.85);
                                attachedImages.push(comp);
                                safePlaySound('pickItem');
                                msgEl.style.color = 'var(--success)';
                                msgEl.innerText = `Inserted ${comp.name} (${Math.round(comp.blob.size / 1024)} KB). Click image to align or resize.`;
                                return comp;
                            },
                            onAttachAudio: async file => {
                                if (!hrCheckFileSize(file, HR_MAX_AUDIO_BYTES, 'Audio', msgEl)) return null;
                                const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                                const item = { blob: file, name: cleanName, previewUrl: URL.createObjectURL(file) };
                                attachedAudio.push(item);
                                safePlaySound('pickItem');
                                msgEl.style.color = 'var(--success)';
                                msgEl.innerText = `Inserted audio: ${cleanName}`;
                                return item;
                            }
                        });
                        editorInstances.push(ed);
                    });
                };

                renderReports();

                slot.querySelector('#hr-d-add-rep')?.addEventListener('click', () => {
                    reportsState.push({ title: `Report ${reportsState.length + 1}`, date: '', content: '', audio: '' });
                    renderReports();
                });

                slot.querySelector('#hr-d-photo')?.addEventListener('change', async e => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (!hrCheckFileSize(f, HR_MAX_IMAGE_BYTES, 'Portrait', msgEl)) {
                        e.target.value = '';
                        return;
                    }
                    msgEl.style.color = 'var(--ink-secondary)';
                    msgEl.innerText = 'Compressing portrait...';
                    const comp = await hrCompressImageFile(f, 520, 0.85);
                    selectedPhotoBlob = comp.blob;
                    selectedPhotoName = comp.name;
                    safePlaySound('pickItem');
                    msgEl.style.color = 'var(--success)';
                    msgEl.innerText = `Portrait ready: ${comp.name} (${Math.round(comp.blob.size / 1024)} KB)`;
                });

                slot.querySelector('#hr-d-preview')?.addEventListener('click', () => {
                    editorInstances.forEach((ed, idx) => {
                        if (ed && reportsState[idx]) reportsState[idx].content = ed.getValue();
                    });
                    const code = slot.querySelector('#hr-d-code').value.trim().toUpperCase() || 'TBCW-XXX';
                    const name = slot.querySelector('#hr-d-name').value.trim() || 'UNNAMED OPERATIVE';
                    const aff = slot.querySelector('#hr-d-aff').value.trim() || 'The Backstreets Commonwealth';
                    const grade = slot.querySelector('#hr-d-grade').value.trim() || 'Unassigned';
                    const status = slot.querySelector('#hr-d-status').value || 'Active';
                    const district = slot.querySelector('#hr-d-district').value || 'Unknown';
                    const age = slot.querySelector('#hr-d-age').value || '-';
                    const repHtml = reportsState.map((r, i) => `
                        <div class="kraft-report-block">
                            <div class="kraft-report-head">
                                <span>${String(i + 1).padStart(2, '0')}. ${escapeHtml(r.title || 'Report')}</span>
                                <span>${escapeHtml(r.date || 'PREVIEW')}</span>
                            </div>
                            <div class="kraft-body">${renderParsedText(r.content || '')}</div>
                        </div>
                    `).join('');
                    wmOpen({
                        id: 'hr-preview',
                        code: 'PRV',
                        title: `Preview: ${name}`,
                        width: 720,
                        height: 540,
                        flush: true,
                        contentHtml: `
                            <div class="kraft-stage">
                                <article class="kraft-sheet">
                                    <div class="kraft-doc-top">
                                        <span>FORM ${escapeHtml(code)}: INDIVIDUAL DOSSIER</span>
                                        <span>PREVIEW DRAFT</span>
                                    </div>
                                    <h1 class="kraft-title">${escapeHtml(name)}</h1>
                                    <p class="kraft-subtitle">Personnel Registry Record - Age ${escapeHtml(String(age))}</p>
                                    <div class="kraft-grid">
                                        <div class="kraft-cell"><div class="kraft-cell-lbl">01. Affiliation</div><div class="kraft-cell-val">${escapeHtml(aff)}</div></div>
                                        <div class="kraft-cell"><div class="kraft-cell-lbl">02. Grade</div><div class="kraft-cell-val">${escapeHtml(grade)}</div></div>
                                        <div class="kraft-cell"><div class="kraft-cell-lbl">03. Status</div><div class="kraft-cell-val">${escapeHtml(status)}</div></div>
                                        <div class="kraft-cell"><div class="kraft-cell-lbl">04. District</div><div class="kraft-cell-val">${escapeHtml(district)}</div></div>
                                    </div>
                                    ${repHtml}
                                </article>
                            </div>
                        `,
                        onMount: b => { if (typeof initCustomAudioPlayers === 'function') initCustomAudioPlayers(b); }
                    });
                });

                slot.querySelector('#hr-dossier-form')?.addEventListener('submit', async e => {
                    e.preventDefault();
                    const btn = slot.querySelector('#hr-d-submit');
                    if (btn) btn.disabled = true;
                    msgEl.style.color = 'var(--accent)';
                    msgEl.innerText = 'Uploading to PocketBase...';

                    editorInstances.forEach((ed, idx) => {
                        if (ed && reportsState[idx]) reportsState[idx].content = ed.getValue();
                    });

                    const code = slot.querySelector('#hr-d-code').value.trim().toUpperCase();
                    const data = {
                        id: code,
                        name: slot.querySelector('#hr-d-name').value.trim(),
                        affiliation: slot.querySelector('#hr-d-aff').value.trim(),
                        grade: slot.querySelector('#hr-d-grade').value.trim(),
                        status: slot.querySelector('#hr-d-status').value,
                        district: slot.querySelector('#hr-d-district').value,
                        age: slot.querySelector('#hr-d-age').value.trim(),
                        tags: hrSplitCsv(slot.querySelector('#hr-d-tags').value),
                        last_update: formatMoscowDateTime(),
                        photo: existing ? (existing.photo_url || '') : '',
                        reports: reportsState.filter(r => r.title.trim() || r.content.trim())
                    };

                    const media = {
                        photo: selectedPhotoBlob,
                        photoName: selectedPhotoName,
                        images: attachedImages,
                        audio: attachedAudio,
                        message: slot.querySelector('#hr-d-note').value.trim()
                    };

                    const res = await dbPublishDossier(data, media, isLore ? 'lore' : 'personal', existing ? existing.id : null);
                    if (btn) btn.disabled = false;

                    if (!res.ok) {
                        safePlaySound('error');
                        msgEl.style.color = 'var(--danger)';
                        msgEl.innerText = res.message || 'Submission failed';
                        return;
                    }

                    msgEl.style.color = 'var(--success)';
                    msgEl.innerText = `${res.code}: ${res.message}`;
                    safePlaySound('pickItem');

                    if (typeof dbLoadContent === 'function') await dbLoadContent();
                    if (!isLore && typeof dbGetMyPersonalDossier === 'function') {
                        myPersonalRecord = await dbGetMyPersonalDossier();
                    }
                });
            };

            const renderLoreDocForm = () => {
                let attachedImages = [];
                let attachedAudio = [];
                let editingPbId = null;
                let loreContentValue = '';
                const existingDocs = Array.isArray(lore_chapters) ? lore_chapters : [];

                const editSelectorHtml = (role === 'admin' && existingDocs.length)
                    ? `<div class="hr-edit-bar">
                        <label for="hr-l-load" class="os-label" style="margin:0;">Edit existing document</label>
                        <select id="hr-l-load" class="os-select" style="max-width:340px;">
                            <option value="">+ Create new document</option>
                            ${existingDocs.map(d => `<option value="${escapeHtml(d.pb_id || '')}">${escapeHtml(d.id)}: ${escapeHtml(d.title)}</option>`).join('')}
                        </select>
                       </div>`
                    : '';

                slot.innerHTML = `
                    ${editSelectorHtml}
                    <form id="hr-lore-form" class="hr-form">
                        <div class="hr-grid-2">
                            <div>
                                <label for="hr-l-id" class="os-label">Document ID</label>
                                <input id="hr-l-id" type="text" class="os-input mono" placeholder="INC-001 / FAC-01 / CHR-01" required>
                            </div>
                            <div>
                                <label for="hr-l-section" class="os-label">Section</label>
                                <select id="hr-l-section" class="os-select">
                                    <option value="factions">Factions</option>
                                    <option value="chronicle">Chronicle</option>
                                    <option value="incidents">Incidents</option>
                                    <option value="reports">Reports</option>
                                    <option value="misc">Misc</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label for="hr-l-title" class="os-label">Title</label>
                            <input id="hr-l-title" type="text" class="os-input" placeholder="Document title" required>
                        </div>

                        <div class="hr-grid-3">
                            <div>
                                <label for="hr-l-date" class="os-label">Event Date</label>
                                <input id="hr-l-date" type="text" class="os-input mono" placeholder="e.g. 984-05-12">
                            </div>
                            <div>
                                <label for="hr-l-districts" class="os-label">Linked Districts</label>
                                <input id="hr-l-districts" type="text" class="os-input mono" placeholder="e.g. K, U or 11, 21">
                            </div>
                            <div>
                                <label for="hr-l-related" class="os-label">Related Dossiers</label>
                                <input id="hr-l-related" type="text" class="os-input mono" placeholder="e.g. TBCW-001, TBCW-009">
                            </div>
                        </div>

                        <div class="hr-grid-2">
                            <div>
                                <label for="hr-l-tags" class="os-label">Tags (comma separated)</label>
                                <input id="hr-l-tags" type="text" class="os-input" placeholder="syndicate, backstreets, audit">
                            </div>
                            <div>
                                <label for="hr-l-note" class="os-label">Note for Moderator (optional)</label>
                                <input id="hr-l-note" type="text" class="os-input" placeholder="Context...">
                            </div>
                        </div>

                        <div>
                            <span class="os-label">Document Content (click any inserted image to align or resize)</span>
                            <div id="hr-l-wys-mount"></div>
                        </div>

                        ${role === 'admin' ? `
                            <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ink-secondary);">
                                <input id="hr-l-public" type="checkbox">
                                <span>Mark as public brief (visible to guests)</span>
                            </label>
                        ` : ''}

                        <div id="hr-l-msg" class="mono" style="font-size:11px;min-height:16px;color:var(--accent);"></div>
                        <div style="display:flex;justify-content:flex-end;gap:8px;">
                            <button type="button" class="btn" id="hr-l-preview">Preview</button>
                            <button type="submit" class="btn btn-accent" id="hr-l-submit">
                                ${role === 'admin' ? 'Publish document' : 'Submit for review'}
                            </button>
                        </div>
                    </form>
                `;

                const msgEl = slot.querySelector('#hr-l-msg');
                const submitBtn = slot.querySelector('#hr-l-submit');

                const loreEditor = mountRichEditor(slot.querySelector('#hr-l-wys-mount'), {
                    initialRaw: '',
                    placeholder: 'Write archival document directly on the sheet...',
                    onChange: val => { loreContentValue = val; },
                    onAttachImage: async file => {
                        if (!hrCheckFileSize(file, HR_MAX_IMAGE_BYTES, 'Image', msgEl)) return null;
                        msgEl.style.color = 'var(--ink-secondary)';
                        msgEl.innerText = 'Compressing image...';
                        const comp = await hrCompressImageFile(file, 1280, 0.85);
                        attachedImages.push(comp);
                        safePlaySound('pickItem');
                        msgEl.style.color = 'var(--success)';
                        msgEl.innerText = `Inserted ${comp.name} (${Math.round(comp.blob.size / 1024)} KB). Click image to align or resize.`;
                        return comp;
                    },
                    onAttachAudio: async file => {
                        if (!hrCheckFileSize(file, HR_MAX_AUDIO_BYTES, 'Audio', msgEl)) return null;
                        const cleanName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
                        const item = { blob: file, name: cleanName, previewUrl: URL.createObjectURL(file) };
                        attachedAudio.push(item);
                        msgEl.style.color = 'var(--success)';
                        msgEl.innerText = `Inserted audio: ${cleanName}`;
                        return item;
                    }
                });

                slot.querySelector('#hr-l-load')?.addEventListener('change', e => {
                    const pbId = e.target.value;
                    if (!pbId) {
                        editingPbId = null;
                        slot.querySelector('#hr-lore-form')?.reset();
                        slot.querySelector('#hr-l-id').readOnly = false;
                        loreEditor?.setValue('');
                        if (submitBtn) submitBtn.innerText = 'Publish document';
                        msgEl.innerText = '';
                        return;
                    }
                    const found = existingDocs.find(d => d.pb_id === pbId);
                    if (!found) return;
                    editingPbId = found.pb_id;
                    slot.querySelector('#hr-l-id').value = found.id || '';
                    slot.querySelector('#hr-l-id').readOnly = true;
                    slot.querySelector('#hr-l-section').value = found.section || 'misc';
                    slot.querySelector('#hr-l-title').value = found.title || '';
                    slot.querySelector('#hr-l-date').value = found.event_date || '';
                    slot.querySelector('#hr-l-districts').value = (found.districts || []).join(', ');
                    slot.querySelector('#hr-l-related').value = (found.related_dossiers || []).join(', ');
                    slot.querySelector('#hr-l-tags').value = (found.tags || []).join(', ');
                    loreEditor?.setValue(found.content || '');
                    loreContentValue = found.raw_content || found.content || '';
                    const pub = slot.querySelector('#hr-l-public');
                    if (pub) pub.checked = Boolean(found.is_public_brief);
                    if (submitBtn) submitBtn.innerText = 'Update document';
                    msgEl.style.color = 'var(--ink-secondary)';
                    msgEl.innerText = `Loaded ${found.id} for editing.`;
                });

                slot.querySelector('#hr-l-preview')?.addEventListener('click', () => {
                    const finalContent = loreEditor ? loreEditor.getValue() : loreContentValue;
                    const docId = slot.querySelector('#hr-l-id').value.trim().toUpperCase() || 'ARC-PREVIEW';
                    const title = slot.querySelector('#hr-l-title').value.trim() || 'UNTITLED DOCUMENT';
                    const section = slot.querySelector('#hr-l-section').value || 'misc';
                    const eventDate = slot.querySelector('#hr-l-date').value.trim() || 'PREVIEW';
                    wmOpen({
                        id: 'hr-preview',
                        code: 'PRV',
                        title: `Preview: ${title}`,
                        width: 720,
                        height: 540,
                        flush: true,
                        contentHtml: `
                            <div class="kraft-stage">
                                <article class="kraft-sheet">
                                    <div class="kraft-doc-top">
                                        <span>ARCHIVAL RECORD // ${escapeHtml(docId)}</span>
                                        <span>${escapeHtml(section.toUpperCase())}</span>
                                    </div>
                                    <h1 class="kraft-title">${escapeHtml(title)}</h1>
                                    <p class="kraft-subtitle">Date: ${escapeHtml(eventDate)} - Draft Preview</p>
                                    <div class="kraft-report-block">
                                        <div class="kraft-body">${renderParsedText(finalContent || '')}</div>
                                    </div>
                                </article>
                            </div>
                        `,
                        onMount: b => { if (typeof initCustomAudioPlayers === 'function') initCustomAudioPlayers(b); }
                    });
                });

                slot.querySelector('#hr-lore-form')?.addEventListener('submit', async e => {
                    e.preventDefault();
                    const finalContent = loreEditor ? loreEditor.getValue() : loreContentValue;
                    if (!finalContent.trim()) {
                        msgEl.style.color = 'var(--danger)';
                        msgEl.innerText = 'Document content cannot be empty.';
                        return;
                    }
                    if (submitBtn) submitBtn.disabled = true;
                    msgEl.style.color = 'var(--accent)';
                    msgEl.innerText = editingPbId ? 'Updating in PocketBase...' : 'Uploading to PocketBase...';

                    const section = slot.querySelector('#hr-l-section').value;
                    const doc = {
                        doc_id: slot.querySelector('#hr-l-id').value.trim().toUpperCase(),
                        title: slot.querySelector('#hr-l-title').value.trim(),
                        section,
                        category: section === 'factions' ? 'branch' : 'lore',
                        event_date: slot.querySelector('#hr-l-date').value.trim(),
                        districts: hrSplitCsv(slot.querySelector('#hr-l-districts').value).map(s => s.toUpperCase()),
                        related_dossiers: hrSplitCsv(slot.querySelector('#hr-l-related').value).map(s => s.toUpperCase()),
                        tags: hrSplitCsv(slot.querySelector('#hr-l-tags').value),
                        content: finalContent.trim(),
                        is_public_brief: Boolean(slot.querySelector('#hr-l-public')?.checked)
                    };

                    const res = await dbPublishLore(doc, {
                        images: attachedImages,
                        audio: attachedAudio,
                        message: slot.querySelector('#hr-l-note').value.trim()
                    }, editingPbId);

                    if (submitBtn) submitBtn.disabled = false;
                    if (!res.ok) {
                        safePlaySound('error');
                        msgEl.style.color = 'var(--danger)';
                        msgEl.innerText = res.message || 'Submission failed';
                        return;
                    }

                    msgEl.style.color = 'var(--success)';
                    msgEl.innerText = `${doc.doc_id}: ${res.message}`;
                    safePlaySound('pickItem');
                    if (typeof dbLoadContent === 'function') await dbLoadContent();
                });
            };

            const switchMode = next => {
                mode = next;
                body.querySelectorAll('[data-hr-mode]').forEach(b => {
                    b.classList.toggle('is-active', b.dataset.hrMode === mode);
                });
                if (mode === 'personal') renderDossierForm(false);
                else if (mode === 'lore_dossier') renderDossierForm(true);
                else renderLoreDocForm();
            };

            body.querySelectorAll('[data-hr-mode]').forEach(btn => {
                btn.addEventListener('click', () => {
                    safePlaySound('tab');
                    switchMode(btn.dataset.hrMode);
                });
            });

            switchMode('personal');
        }
    });
}
