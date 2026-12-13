// --- TBCW OS: INTERACTIVE CITY MAP WITH TWO-WAY ARCHIVE & DOSSIER LINKS ---

function mapNormalizeDistrictQuery(raw) {
    if (!raw || typeof districtDefinitions === 'undefined') return null;
    const str = String(raw).trim().toUpperCase();
    if (!str) return null;
    if (str === 'OUTSKIRTS' || str.includes('OUTSKIRT')) return 'OUTSKIRTS';
    // Exact letter match (e.g. "K", "D")
    const byLetter = districtDefinitions.find(d => d.id === str);
    if (byLetter) return byLetter.id;
    // Match "SECTOR K" or "DISTRICT 21" or number "21"
    const numMatch = str.match(/\b(\d{1,2})\b/);
    if (numMatch) {
        const num = Number(numMatch[1]);
        const byNum = districtDefinitions.find(d => d.num === num);
        if (byNum) return byNum.id;
    }
    const letterMatch = str.match(/(?:SECTOR|NEST|DISTRICT)\s+([A-Y])\b/);
    if (letterMatch) return letterMatch[1];
    return null;
}

function mapGetDistrictData(districtId) {
    const isOutskirts = districtId === 'OUTSKIRTS';
    const def = isOutskirts
        ? { id: 'OUTSKIRTS', num: 'EXT', name: 'The Outskirts' }
        : ((typeof districtDefinitions !== 'undefined')
            ? districtDefinitions.find(d => d.id === districtId)
            : null);
    if (!def) return { def: null, operatives: [], docs: [] };

    const allDossiers = Array.isArray(dossiers) ? dossiers : [];
    const allDocs = Array.isArray(lore_chapters) ? lore_chapters : [];

    const operatives = allDossiers.filter(d => {
        const norm = mapNormalizeDistrictQuery(d.district);
        return norm === def.id;
    });

    const docs = allDocs.filter(doc => {
        const dists = Array.isArray(doc.districts) ? doc.districts : [];
        return dists.some(item => mapNormalizeDistrictQuery(item) === def.id);
    });

    return { def, operatives, docs };
}

function mountMapWindow(focusDistrictQuery = '') {
    const branches = (typeof activeBranches !== 'undefined' && Array.isArray(activeBranches)) ? activeBranches : [];
    let selectedId = mapNormalizeDistrictQuery(focusDistrictQuery) || branches[0] || 'K';

    if (typeof osSetRouteHash === 'function') osSetRouteHash('map', selectedId);

    wmOpen({
        id: 'app-map',
        code: 'MAP-03',
        title: 'City Map',
        width: 860,
        height: 580,
        flush: true,
        contentHtml: `
            <div class="map-split">
                <div class="map-canvas-pane">
                    <div class="map-legend">
                        <span><i class="map-dot is-branch"></i>Active branch</span>
                        <span><i class="map-dot is-has-data"></i>Has records</span>
                        <span>Click any sector to inspect</span>
                    </div>
                    <div id="os-map-svg-wrap" class="map-svg-wrap"></div>
                </div>
                <aside class="map-inspector" id="os-map-inspector"></aside>
            </div>
        `,
        onMount: body => {
            const svgWrap = body.querySelector('#os-map-svg-wrap');
            const inspector = body.querySelector('#os-map-inspector');

            const renderSvg = () => {
                if (typeof districtDefinitions === 'undefined' || typeof nodes === 'undefined') {
                    svgWrap.innerHTML = '<div style="padding:20px;color:var(--ink-muted);">Map topology unavailable.</div>';
                    return;
                }

                const shapes = districtDefinitions.map(d => {
                    const pts = (d.nodes || []).map(k => nodes[k]).filter(Boolean);
                    if (!pts.length) return '';
                    const pointsAttr = pts.map(p => `${p[0]},${p[1]}`).join(' ');
                    const cx = Math.round(pts.reduce((s, p) => s + p[0], 0) / pts.length);
                    const cy = Math.round(pts.reduce((s, p) => s + p[1], 0) / pts.length);

                    const info = mapGetDistrictData(d.id);
                    const total = info.operatives.length + info.docs.length;
                    const isBranch = branches.includes(d.id);
                    const isSel = d.id === selectedId;

                    const cls = [
                        'map-poly',
                        isBranch ? 'is-branch' : '',
                        total > 0 ? 'has-data' : '',
                        isSel ? 'is-selected' : ''
                    ].filter(Boolean).join(' ');

                    const badgeSvg = total > 0
                        ? `<g class="map-count-badge" transform="translate(${cx + 18}, ${cy - 18})">
                             <circle r="12" fill="var(--bg-surface)" stroke="var(--accent)" stroke-width="1.5"></circle>
                             <text text-anchor="middle" dominant-baseline="central" font-size="11" font-family="var(--font-mono)" fill="var(--accent)">${total}</text>
                           </g>`
                        : '';

                    return `
                        <g class="map-sector-group" data-sector="${d.id}">
                            <polygon class="${cls}" points="${pointsAttr}"></polygon>
                            <text class="map-sector-id ${isSel ? 'is-selected' : ''}" x="${cx}" y="${cy - 4}">${d.id}</text>
                            <text class="map-sector-num" x="${cx}" y="${cy + 14}">D-${String(d.num).padStart(2, '0')}</text>
                            ${badgeSvg}
                        </g>
                    `;
                }).join('');

                const outInfo = mapGetDistrictData('OUTSKIRTS');
                const outTotal = outInfo.operatives.length + outInfo.docs.length;
                const outSel = selectedId === 'OUTSKIRTS';
                const outskirtsSvg = `
                    <g class="map-sector-group" data-sector="OUTSKIRTS">
                        <rect class="map-poly ${outTotal > 0 ? 'has-data' : ''} ${outSel ? 'is-selected' : ''}"
                              x="16" y="16" width="1028" height="968" rx="10"
                              fill="transparent" stroke-dasharray="8 6"></rect>
                        <text class="map-sector-num" x="42" y="40" text-anchor="start" style="fill:${outSel ? 'var(--accent)' : 'var(--ink-muted)'};">OUTSKIRTS${outTotal > 0 ? ` (${outTotal})` : ''}</text>
                    </g>
                `;

                svgWrap.innerHTML = `<svg class="map-svg" viewBox="0 0 1060 1000" xmlns="http://www.w3.org/2000/svg">${outskirtsSvg}${shapes}</svg>`;

                svgWrap.querySelectorAll('.map-sector-group').forEach(g => {
                    g.addEventListener('click', () => {
                        selectedId = g.dataset.sector;
                        safePlaySound('mapClick');
                        renderSvg();
                        renderInspector();
                    });
                });
            };

            const renderInspector = () => {
                const { def, operatives, docs } = mapGetDistrictData(selectedId);
                if (!def) {
                    inspector.innerHTML = '<div style="color:var(--ink-muted);">Select a district on the map.</div>';
                    return;
                }

                const isBranch = branches.includes(def.id);
                const role = typeof osGetRole === 'function' ? osGetRole() : 'guest';
                const isApproved = role === 'base' || role === 'extended' || role === 'admin';

                const opsHtml = !isApproved
                    ? '<div class="mono" style="font-size:11px;color:var(--ink-muted);">Clearance required to view operatives.</div>'
                    : (operatives.length
                        ? operatives.map(o => `
                            <button type="button" class="map-item-btn" data-map-dossier="${escapeHtml(o.id)}">
                                <span class="mono" style="color:var(--accent);">${escapeHtml(o.id)}</span>
                                <span style="flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(o.name)}</span>
                                <span class="mono" style="font-size:10px;color:var(--ink-muted);">${escapeHtml(o.grade || '')}</span>
                            </button>
                        `).join('')
                        : '<div style="font-size:12px;color:var(--ink-muted);">No operatives assigned.</div>');

                const docsHtml = !isApproved
                    ? '<div class="mono" style="font-size:11px;color:var(--ink-muted);">Clearance required to view archives.</div>'
                    : (docs.length
                        ? docs.map(doc => `
                            <button type="button" class="map-item-btn" data-map-lore="${escapeHtml(doc.id)}">
                                <span class="mono" style="color:#6899d6;">${escapeHtml(doc.id)}</span>
                                <span style="flex:1;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(doc.title)}</span>
                            </button>
                        `).join('')
                        : '<div style="font-size:12px;color:var(--ink-muted);">No archival records linked to this district.</div>');

                const headerTitle = def.id === 'OUTSKIRTS'
                    ? 'Outskirts Border (Perimeter)'
                    : `District ${def.num} (${def.id}-Corp)`;
                const headerCode = def.id === 'OUTSKIRTS'
                    ? 'PERIMETER ZONE · OUTSKIRTS'
                    : `SECTOR ${def.id} · DISTRICT ${def.num}`;

                inspector.innerHTML = `
                    <div class="map-insp-head">
                        <div class="mono" style="font-size:11px;color:var(--accent);">${headerCode}</div>
                        <h3 style="margin:4px 0 6px;font-size:18px;font-weight:700;">${headerTitle}</h3>
                        <span class="dos-tag" style="${isBranch ? 'border-color:var(--accent);color:var(--accent);' : ''}">
                            ${isBranch ? 'Active Commonwealth branch' : 'Monitored territory'}
                        </span>
                    </div>

                    <div class="map-insp-sec">
                        <div class="os-label">Operatives (${isApproved ? operatives.length : 'locked'})</div>
                        <div class="map-item-list">${opsHtml}</div>
                    </div>

                    <div class="map-insp-sec">
                        <div class="os-label">Lore Archives (${isApproved ? docs.length : 'locked'})</div>
                        <div class="map-item-list">${docsHtml}</div>
                    </div>
                `;

                inspector.querySelectorAll('[data-map-dossier]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        if (typeof openDossierWindow === 'function') openDossierWindow(btn.dataset.mapDossier);
                    });
                });
                inspector.querySelectorAll('[data-map-lore]').forEach(btn => {
                    btn.addEventListener('click', () => {
                        if (typeof openLoreDocWindow === 'function') openLoreDocWindow(btn.dataset.mapLore);
                    });
                });
            };

            renderSvg();
            renderInspector();
        }
    });
}
