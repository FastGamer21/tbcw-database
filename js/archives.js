// --- TBCW OS: LORE ARCHIVES EXPLORER & KRAFT ARCHIVAL DOCUMENT SHEETS ---

const ARCHIVE_SECTIONS = [
    { id: 'all', label: 'All' },
    { id: 'factions', label: 'Factions' },
    { id: 'chronicle', label: 'Chronicle' },
    { id: 'incidents', label: 'Incidents' },
    { id: 'reports', label: 'Reports' },
    { id: 'misc', label: 'Misc' }
];

const ARCHIVE_SECTION_META = {
    factions: { form: 'FACTION BRIEFING', stamp: 'REGISTERED', codePrefix: 'FAC', bodyLabel: '02. Organization Overview' },
    chronicle: { form: 'OFFICE CHRONICLE ENTRY', stamp: 'ARCHIVED', codePrefix: 'CHR', bodyLabel: '02. Journal Entry' },
    incidents: { form: 'INCIDENT REPORT', stamp: 'INCIDENT FILE', codePrefix: 'INC', bodyLabel: '02. Incident Account' },
    reports: { form: 'FIELD REPORT', stamp: 'FILED', codePrefix: 'RPT', bodyLabel: '02. Report Transcript' },
    misc: { form: 'ARCHIVAL RECORD', stamp: 'ARCHIVED', codePrefix: 'ARC', bodyLabel: '02. Record Contents' }
};

function getArchiveSectionMeta(section) {
    return ARCHIVE_SECTION_META[section] || ARCHIVE_SECTION_META.misc;
}

function openLoreDocWindow(docId) {
    const list = Array.isArray(lore_chapters) ? lore_chapters : [];
    const doc = list.find(d => d.id === docId);
    if (!doc) return;

    const sec = doc.section || 'misc';
    const meta = getArchiveSectionMeta(sec);
    const districts = Array.isArray(doc.districts) ? doc.districts : [];
    const tags = Array.isArray(doc.tags) ? doc.tags : [];
    const related = Array.isArray(doc.related_dossiers) ? doc.related_dossiers : [];
    const audioFiles = Array.isArray(doc.audio_files) ? doc.audio_files : [];

    const dateLeadHtml = (sec === 'chronicle' && doc.event_date)
        ? `<div class="kraft-date-lead">${escapeHtml(doc.event_date)}</div>`
        : '';

    const metaCells = [];
    metaCells.push(`
        <div class="kraft-cell">
            <span class="kraft-cell-label">01. Section</span>
            <div class="kraft-cell-val">${meta.form}</div>
        </div>
    `);
    metaCells.push(`
        <div class="kraft-cell">
            <span class="kraft-cell-label">Event Date</span>
            <div class="kraft-cell-val">${escapeHtml(doc.event_date || 'Undated')}</div>
        </div>
    `);

    if (districts.length) {
        metaCells.push(`
            <div class="kraft-cell ${related.length ? '' : 'is-wide'}">
                <span class="kraft-cell-label">Linked Districts</span>
                <div class="kraft-cell-val" style="display:flex;flex-wrap:wrap;gap:8px;">
                    ${districts.map(dist => `<button type="button" class="kraft-link-btn" data-arc-map="${escapeHtml(dist)}">Sector ${escapeHtml(dist)}</button>`).join('')}
                </div>
            </div>
        `);
    }

    if (related.length) {
        metaCells.push(`
            <div class="kraft-cell ${districts.length ? '' : 'is-wide'}">
                <span class="kraft-cell-label">Related Operatives</span>
                <div class="kraft-cell-val" style="display:flex;flex-wrap:wrap;gap:8px;">
                    ${related.map(code => `<button type="button" class="kraft-link-btn" data-arc-dossier="${escapeHtml(code)}">${escapeHtml(code)}</button>`).join('')}
                </div>
            </div>
        `);
    }

    const tagsHtml = tags.length
        ? `<div class="kraft-tags">${tags.map(t => `<span class="kraft-tag">#${escapeHtml(t)}</span>`).join('')}</div>`
        : '';

    const contentRaw = doc.content || '';
    const extraAudio = audioFiles.filter(a => !contentRaw.includes(a.url));
    const audioBlockHtml = extraAudio.length
        ? extraAudio.map(a => (typeof renderCustomAudioPlayer === 'function'
            ? renderCustomAudioPlayer(a.url, `Audio attachment: ${a.name}`)
            : '')).join('')
        : '';

    const bodyCls = sec === 'reports' ? 'kraft-body is-mono' : 'kraft-body';

    if (typeof osSetRouteHash === 'function') osSetRouteHash('archives', doc.id);

    wmOpen({
        id: `lore-${doc.id}`,
        code: `${meta.codePrefix} · ${doc.id}`,
        title: doc.title || doc.id,
        width: 710,
        height: 580,
        flush: true,
        contentHtml: `
            <div class="kraft-stage">
                <article class="kraft-frame">
                    <div class="kraft-sheet">
                        <div class="kraft-kicker">
                            <span>${meta.form}: ${escapeHtml(doc.id)}</span>
                            <span class="kraft-stamp-inline">${meta.stamp}</span>
                        </div>

                        ${dateLeadHtml}
                        <h2 class="kraft-title">${escapeHtml(doc.title || 'Untitled record')}</h2>
                        <p class="kraft-sub">The Backstreets Commonwealth Archival Ledger</p>

                        <div class="kraft-grid">${metaCells.join('')}</div>
                        ${tagsHtml}

                        ${audioBlockHtml}

                        <div class="kraft-section">
                            <div class="kraft-section-head">
                                <span>${meta.bodyLabel}</span>
                                <span>${escapeHtml(doc.id)}</span>
                            </div>
                            <div class="${bodyCls}">${typeof parseLogText === 'function' ? parseLogText(contentRaw) : escapeHtml(contentRaw)}</div>
                        </div>

                        <div class="kraft-footer">
                            <span>RECORD ID: ${escapeHtml(doc.id)}</span>
                            ${districts.length ? `<button type="button" class="kraft-link-btn" data-arc-map="${escapeHtml(districts[0])}">Show Sector ${escapeHtml(districts[0])} on City Map</button>` : '<span>ARCHIVE COPY</span>'}
                        </div>
                    </div>
                </article>
            </div>
        `,
        onMount: body => {
            if (typeof initCustomAudioPlayers === 'function') initCustomAudioPlayers(body);

            body.querySelectorAll('[data-arc-map]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (typeof openMapApp === 'function') openMapApp(btn.dataset.arcMap);
                });
            });
            body.querySelectorAll('[data-arc-dossier]').forEach(btn => {
                btn.addEventListener('click', () => {
                    if (typeof openDossierWindow === 'function') openDossierWindow(btn.dataset.arcDossier);
                });
            });
        }
    });
}

function mountArchivesWindow(initialSection = 'all') {
    let activeSection = initialSection;
    let activeTag = '';
    let searchQuery = '';
    let sortByDate = initialSection === 'chronicle';

    if (typeof osSetRouteHash === 'function') osSetRouteHash('archives');

    wmOpen({
        id: 'app-archives',
        code: 'ARC-02',
        title: 'Lore Archives',
        width: 740,
        height: 500,
        flush: true,
        contentHtml: `
            <div class="dos-toolbar">
                <div class="dos-search-wrap">
                    <input type="search" class="os-input" id="arc-win-search" aria-label="Search archives" placeholder="Search title, tag, sector, content...">
                </div>
                <button type="button" class="dos-chip ${sortByDate ? 'is-active' : ''}" id="arc-sort-date">Chronological</button>
            </div>
            <div class="arc-section-bar" id="arc-section-bar">
                ${ARCHIVE_SECTIONS.map(s => `
                    <button type="button" class="dos-chip ${s.id === activeSection ? 'is-active' : ''}" data-arc-sec="${s.id}">
                        ${s.label}
                    </button>
                `).join('')}
            </div>
            <div class="arc-tag-bar hidden" id="arc-tag-bar"></div>
            <div class="dos-list" id="arc-win-list"></div>
            <div class="dos-statusbar">
                <span id="arc-win-count">0 documents</span>
                <span>Select a record to open archival sheet</span>
            </div>
        `,
        onMount: body => {
            const listEl = body.querySelector('#arc-win-list');
            const countEl = body.querySelector('#arc-win-count');
            const searchEl = body.querySelector('#arc-win-search');
            const tagBar = body.querySelector('#arc-tag-bar');
            const sortBtn = body.querySelector('#arc-sort-date');

            const renderTags = docs => {
                const tagSet = new Set();
                docs.forEach(d => (d.tags || []).forEach(t => tagSet.add(t)));
                const tags = Array.from(tagSet).sort();
                if (!tags.length) {
                    tagBar.classList.add('hidden');
                    return;
                }
                tagBar.classList.remove('hidden');
                tagBar.innerHTML = `<span class="mono" style="font-size:10px;color:var(--ink-muted);margin-right:4px;">Tags:</span>` +
                    tags.map(t => `<button type="button" class="dos-chip ${activeTag === t ? 'is-active' : ''}" data-arc-tag="${escapeHtml(t)}">#${escapeHtml(t)}</button>`).join('') +
                    (activeTag ? `<button type="button" class="dos-chip" data-arc-tag="">Clear</button>` : '');

                tagBar.querySelectorAll('[data-arc-tag]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        activeTag = activeTag === btn.dataset.arcTag ? '' : btn.dataset.arcTag;
                        safePlaySound('click');
                        renderList();
                    });
                });
            };

            const renderList = () => {
                const all = Array.isArray(lore_chapters) ? lore_chapters : [];
                renderTags(all);

                const q = searchQuery.toLowerCase();
                let filtered = all.filter(d => {
                    if (activeSection !== 'all' && (d.section || 'misc') !== activeSection) return false;
                    if (activeTag && !(d.tags || []).includes(activeTag)) return false;
                    if (!q) return true;
                    return [d.id, d.title, d.section, d.event_date, ...(d.tags || []), ...(d.districts || [])]
                        .some(v => String(v || '').toLowerCase().includes(q));
                });

                if (sortByDate) {
                    filtered = [...filtered].sort((a, b) => String(a.event_date || '9999').localeCompare(String(b.event_date || '9999')));
                } else {
                    filtered = [...filtered].sort((a, b) => String(a.id || '').localeCompare(String(b.id || '')));
                }

                if (countEl) countEl.innerText = `${filtered.length} of ${all.length} documents`;

                if (!filtered.length) {
                    listEl.innerHTML = `<div class="os-state-box">${all.length ? 'No documents match this filter.' : 'No approved archival documents found.'}</div>`;
                    return;
                }

                listEl.innerHTML = filtered.map(d => {
                    const meta = getArchiveSectionMeta(d.section);
                    const dists = (d.districts || []).length ? `Sectors: ${d.districts.join(', ')}` : '';
                    const tagsLine = (d.tags || []).slice(0, 4).map(t => `#${t}`).join(' ');
                    return `
                        <button type="button" class="arc-row" data-open-lore="${escapeHtml(d.id)}">
                            <span class="arc-row-id">${escapeHtml(d.id)}</span>
                            <span style="min-width:0;display:block;">
                                <span class="arc-row-title" style="display:block;">${escapeHtml(d.title || 'Untitled')}</span>
                                <span class="arc-row-meta">
                                    ${d.event_date ? `<span>Date: ${escapeHtml(d.event_date)}</span>` : ''}
                                    ${dists ? `<span>${escapeHtml(dists)}</span>` : ''}
                                    ${tagsLine ? `<span>${escapeHtml(tagsLine)}</span>` : ''}
                                </span>
                            </span>
                            <span class="arc-row-sec">${escapeHtml(d.section || 'misc')}</span>
                        </button>
                    `;
                }).join('');

                listEl.querySelectorAll('[data-open-lore]').forEach(row => {
                    row.addEventListener('click', () => openLoreDocWindow(row.dataset.openLore));
                });
            };

            searchEl?.addEventListener('input', () => {
                searchQuery = searchEl.value.trim();
                renderList();
            });

            sortBtn?.addEventListener('click', () => {
                sortByDate = !sortByDate;
                sortBtn.classList.toggle('is-active', sortByDate);
                safePlaySound('toggle');
                renderList();
            });

            body.querySelectorAll('[data-arc-sec]').forEach(btn => {
                btn.addEventListener('click', () => {
                    body.querySelectorAll('[data-arc-sec]').forEach(b => b.classList.remove('is-active'));
                    btn.classList.add('is-active');
                    activeSection = btn.dataset.arcSec;
                    if (activeSection === 'chronicle' && !sortByDate) {
                        sortByDate = true;
                        sortBtn?.classList.add('is-active');
                    }
                    safePlaySound('tab');
                    renderList();
                });
            });

            renderList();
        }
    });
}
