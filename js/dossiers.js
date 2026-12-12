// --- TBCW OS: DOSSIERS EXPLORER & KRAFT ARCHIVAL DOSSIER SHEETS ---

function getDossierStatusClass(status) {
    const s = String(status || '').toLowerCase();
    if (s.includes('active')) return 'is-active';
    if (s.includes('mia') || s.includes('kia') || s.includes('deceased') || s.includes('missing')) return 'is-mia';
    if (s.includes('leave') || s.includes('standby') || s.includes('suspended')) return 'is-leave';
    return '';
}

function openDossierWindow(dossierId) {
    const list = Array.isArray(dossiers) ? dossiers : [];
    const d = list.find(item => item.id === dossierId);
    if (!d) return;

    const reports = Array.isArray(d.reports) ? d.reports : [];
    const photoHtml = d.photo
        ? `<img src="${escapeHtml(d.photo)}" alt="${escapeHtml(d.name || d.id)}">`
        : `<div style="aspect-ratio:4/5;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono);font-size:10px;color:var(--kraft-muted);">NO PHOTO</div>`;

    const tagsHtml = (d.tags || []).length
        ? `<div class="kraft-tags">${d.tags.map(t => `<span class="kraft-tag">${escapeHtml(t)}</span>`).join('')}</div>`
        : '';

    const renderReport = idx => {
        const rep = reports[idx];
        if (!rep) {
            return `
                <div class="kraft-section">
                    <div class="kraft-section-head"><span>05. Operational Remarks</span></div>
                    <div class="kraft-body" style="color:var(--kraft-muted);">No operational reports filed for this operative.</div>
                </div>
            `;
        }
        const num = String(idx + 5).padStart(2, '0');
        const audioBlock = rep.audio
            ? renderCustomAudioPlayer(rep.audio, 'Voice recording')
            : '';
        return `
            <div class="kraft-section">
                <div class="kraft-section-head">
                    <span>${num}. ${escapeHtml(rep.title || 'Field Report')}</span>
                    ${rep.date ? `<span>${escapeHtml(rep.date)}</span>` : ''}
                </div>
                <div class="kraft-body">${audioBlock}${parseLogText(rep.content || '')}</div>
            </div>
        `;
    };

    const tabsHtml = reports.length > 1
        ? `<div class="kraft-tabs" role="tablist">${reports.map((r, i) => `
            <button type="button" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" class="kraft-tab ${i === 0 ? 'is-active' : ''}" data-rep-idx="${i}">
                ${String(i + 5).padStart(2, '0')}. ${escapeHtml(r.title || `Report ${i + 1}`)}
            </button>`).join('')}
           </div>`
        : '';

    if (typeof osSetRouteHash === 'function') osSetRouteHash('dossiers', d.id);

    wmOpen({
        id: `dossier-${d.id}`,
        code: d.id,
        title: d.name || d.id,
        width: 710,
        height: 580,
        flush: true,
        contentHtml: `
            <div class="kraft-stage">
                <article class="kraft-frame">
                    <div class="kraft-sheet">
                        <div class="kraft-kicker">
                            <span>FORM ${escapeHtml(d.id)}: INDIVIDUAL DOSSIER</span>
                            <span>THE BACKSTREETS COMMONWEALTH</span>
                        </div>

                        <div class="kraft-top-split">
                            <div style="min-width:0;">
                                <h2 class="kraft-title">${escapeHtml(d.name || 'Unnamed')}</h2>
                                <p class="kraft-sub">Personnel Registry Record${d.age ? ` · Age ${escapeHtml(d.age)}` : ''}</p>

                                <div class="kraft-grid">
                                    <div class="kraft-cell is-wide">
                                        <span class="kraft-cell-label">01. Affiliation</span>
                                        <div class="kraft-cell-val">${escapeHtml(d.affiliation || 'Unknown')}</div>
                                    </div>
                                    <div class="kraft-cell">
                                        <span class="kraft-cell-label">02. Grade</span>
                                        <div class="kraft-cell-val">${escapeHtml(d.grade || 'Unranked')}</div>
                                    </div>
                                    <div class="kraft-cell">
                                        <span class="kraft-cell-label">03. Status</span>
                                        <div class="kraft-cell-val">${escapeHtml(d.status || 'Active')}</div>
                                    </div>
                                    <div class="kraft-cell is-wide">
                                        <span class="kraft-cell-label">04. Assigned District</span>
                                        <div class="kraft-cell-val">
                                            <button type="button" class="kraft-link-btn" data-open-district="${escapeHtml(d.district || '')}">${escapeHtml(d.district || 'Unknown')}</button>
                                        </div>
                                    </div>
                                </div>
                                ${tagsHtml}
                            </div>

                            <button type="button" class="kraft-portrait-btn" data-zoom-portrait="${escapeHtml(d.photo || '')}" aria-label="Enlarge portrait of ${escapeHtml(d.name || d.id)}" ${d.photo ? '' : 'disabled'}>
                                ${photoHtml}
                                <span class="kraft-stamp">VERIFIED</span>
                            </button>
                        </div>

                        ${tabsHtml}
                        <div class="dos-report-slot">${renderReport(0)}</div>

                        <div class="kraft-footer">
                            <span>LAST UPDATE: ${escapeHtml(d.last_update || 'N/A')}</span>
                            <span>CLASSIFICATION: RESTRICTED ARCHIVE COPY</span>
                        </div>
                    </div>
                </article>
            </div>
        `,
        onMount: body => {
            initCustomAudioPlayers(body);

            body.querySelectorAll('[data-rep-idx]').forEach(btn => {
                btn.addEventListener('click', () => {
                    body.querySelectorAll('[data-rep-idx]').forEach(b => {
                        b.classList.remove('is-active');
                        b.setAttribute('aria-selected', 'false');
                    });
                    btn.classList.add('is-active');
                    btn.setAttribute('aria-selected', 'true');
                    const slot = body.querySelector('.dos-report-slot');
                    if (slot) {
                        slot.innerHTML = renderReport(Number(btn.dataset.repIdx));
                        initCustomAudioPlayers(slot);
                    }
                    safePlaySound('click');
                });
            });

            body.querySelector('[data-open-district]')?.addEventListener('click', e => {
                const dist = e.currentTarget.dataset.openDistrict;
                if (typeof openMapApp === 'function') openMapApp(dist);
            });

            body.querySelector('[data-zoom-portrait]')?.addEventListener('click', e => {
                const src = e.currentTarget.dataset.zoomPortrait;
                if (src && typeof osOpenLightbox === 'function') {
                    osOpenLightbox(src, `${d.id}: ${d.name || 'Operative'}`);
                }
            });
        }
    });
}

function mountDossiersWindow() {
    let filterStatus = 'all';
    let searchQuery = '';

    if (typeof osSetRouteHash === 'function') osSetRouteHash('dossiers');

    wmOpen({
        id: 'app-dossiers',
        code: 'DOS-01',
        title: 'Dossiers',
        width: 720,
        height: 480,
        flush: true,
        contentHtml: `
            <div class="dos-toolbar">
                <div class="dos-search-wrap">
                    <input type="search" class="os-input" id="dos-win-search" aria-label="Filter dossiers" placeholder="Filter by code, name, grade, district...">
                </div>
                <div class="dos-filter-group">
                    <button type="button" class="dos-chip is-active" data-dos-filter="all">All</button>
                    <button type="button" class="dos-chip" data-dos-filter="active">Active</button>
                    <button type="button" class="dos-chip" data-dos-filter="mia">MIA / KIA</button>
                    <button type="button" class="dos-chip" data-dos-filter="other">Other</button>
                </div>
            </div>
            <div class="dos-table-head">
                <span>Code</span>
                <span>Photo</span>
                <span>Operative</span>
                <span class="dos-col-grade">Grade</span>
                <span class="dos-col-district">District</span>
                <span style="text-align:right;">Status</span>
            </div>
            <div class="dos-list" id="dos-win-list"></div>
            <div class="dos-statusbar">
                <span id="dos-win-count">0 records</span>
                <span>Select a row to open dossier sheet</span>
            </div>
        `,
        onMount: body => {
            const listEl = body.querySelector('#dos-win-list');
            const countEl = body.querySelector('#dos-win-count');
            const searchEl = body.querySelector('#dos-win-search');

            const renderRows = () => {
                const all = Array.isArray(dossiers) ? dossiers : [];
                const q = searchQuery.toLowerCase();

                const filtered = all.filter(d => {
                    const cls = getDossierStatusClass(d.status);
                    if (filterStatus === 'active' && cls !== 'is-active') return false;
                    if (filterStatus === 'mia' && cls !== 'is-mia') return false;
                    if (filterStatus === 'other' && (cls === 'is-active' || cls === 'is-mia')) return false;
                    if (!q) return true;
                    return [d.id, d.name, d.grade, d.district, d.affiliation, d.status, ...(d.tags || [])]
                        .some(v => String(v || '').toLowerCase().includes(q));
                });

                if (countEl) countEl.innerText = `${filtered.length} of ${all.length} records`;

                if (!filtered.length) {
                    listEl.innerHTML = `<div class="os-state-box">${all.length ? 'No dossiers match this filter.' : 'No approved dossiers found in the registry.'}</div>`;
                    return;
                }

                listEl.innerHTML = filtered.map(d => {
                    const cls = getDossierStatusClass(d.status);
                    const thumb = d.photo
                        ? `<img src="${escapeHtml(d.photo)}" alt="">`
                        : `<span class="mono" style="font-size:9px;color:var(--ink-muted);">N/A</span>`;
                    return `
                        <button type="button" class="dos-row" data-open-dossier="${escapeHtml(d.id)}">
                            <span class="dos-row-code">${escapeHtml(d.id)}</span>
                            <span class="dos-thumb">${thumb}</span>
                            <span style="min-width:0;display:block;">
                                <span class="dos-row-name" style="display:block;">${escapeHtml(d.name || 'Unnamed')}</span>
                                <span class="dos-row-sub" style="display:block;">${escapeHtml(d.affiliation || '')}</span>
                            </span>
                            <span class="dos-col-grade mono" style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(d.grade || 'N/A')}</span>
                            <span class="dos-col-district mono" style="font-size:11px;color:var(--ink-secondary);">${escapeHtml(d.district || 'N/A')}</span>
                            <span class="dos-status-dot ${cls}"><i></i>${escapeHtml(d.status || 'Active')}</span>
                        </button>
                    `;
                }).join('');

                listEl.querySelectorAll('[data-open-dossier]').forEach(row => {
                    row.addEventListener('click', () => openDossierWindow(row.dataset.openDossier));
                });
            };

            searchEl?.addEventListener('input', () => {
                searchQuery = searchEl.value.trim();
                renderRows();
            });

            body.querySelectorAll('[data-dos-filter]').forEach(btn => {
                btn.addEventListener('click', () => {
                    body.querySelectorAll('[data-dos-filter]').forEach(b => b.classList.remove('is-active'));
                    btn.classList.add('is-active');
                    filterStatus = btn.dataset.dosFilter;
                    safePlaySound('tab');
                    renderRows();
                });
            });

            renderRows();
        }
    });
}
