// --- TBCW HR WIZARD: пошаговая регистрация оперативника ---

function getMoscowTime() {
    return formatMoscowDateTime();
}

const WIZ_DRAFT_KEY = 'tbcw_wizard_draft';
const WIZ_FIELDS = ['wiz-id', 'wiz-name', 'wiz-age', 'wiz-district', 'wiz-photo-url', 'wiz-aff', 'wiz-grade', 'wiz-status', 'wiz-rank', 'wiz-tags', 'wiz-message'];

let wizStep = 0;
let wizMaxReached = 0;
let wizDbCodes = [];       // [{ id, code }] из PocketBase
let wizEditingPbId = null; // ID записи в PocketBase при редактировании своего досье
let wizPhotoBlob = null;   // сжатое фото (runtime)
let wizPhotoDataUrl = '';  // для превью и черновика
let wizAudio = {};         // idx отчета -> { ext, blob }
let wizImages = [];        // [{ name, blob }] — файлы картинок для media_files
let wizImageSeq = 0;
let wizDraftRestored = false;
let wizKind = 'personal';  // personal | lore | archive
let wizDraftAudioLost = false;
let wizSubmitted = false;
let wizProgressInterval = null;

function wizEsc(s) {
    return escapeHtml(s);
}

function wizVal(id) {
    return getVal(id);
}

// --- СБОР ДАННЫХ ---

function wizCollect() {
    const id = wizVal('wiz-id') || 'TBCW-XXX';
    const reports = [];
    document.querySelectorAll('#wiz-reports .wiz-report').forEach((entry, idx) => {
        const file = wizAudio[idx];
        const url = entry.querySelector('.wiz-report-audio').value.trim();
        reports.push({
            title: entry.querySelector('.wiz-report-title').value.trim() || 'UNTITLED LOG',
            audio: file ? `${id}_rep${idx + 1}.${file.ext}` : url,
            content: entry.querySelector('.wiz-report-content').value.trim() || 'No data provided.'
        });
    });
    if (!reports.length) reports.push({ title: 'INITIAL LOG', audio: '', content: 'No data provided.' });

    const initials = (wizVal('wiz-name') || 'UN').split(/\s+/).map(w => w[0] || '').join('').substring(0, 2).toUpperCase();
    const out = {
        id,
        name: wizVal('wiz-name') || 'UNKNOWN OPERATIVE',
        age: parseInt(wizVal('wiz-age'), 10) || 0,
        district: wizVal('wiz-district') || 'Unknown',
        affiliation: wizVal('wiz-aff') || 'Unknown',
        grade: wizVal('wiz-grade') || 'Grade 9',
        status: wizVal('wiz-status') || 'Active',
        last_update: getMoscowTime(),
        photo: wizPhotoDataUrl ? `${id}.jpg` : (wizVal('wiz-photo-url') || `https://placehold.co/400x400/0a0a0c/10b981?text=${initials}`),
        tags: wizVal('wiz-tags') ? wizVal('wiz-tags').split(',').map(t => t.trim()).filter(Boolean) : ['Unclassified'],
        reports
    };
    const rank = wizVal('wiz-rank');
    if (rank) out.rank = rank;
    return out;
}

// --- PREVIEW / REVIEW ---

function wizRenderDossier(target) {
    if (!target) return;
    const d = wizCollect();
    const conf = getStatusConfig(d.status);
    const tagsHtml = d.tags.map(t => `<span class="px-2 py-1 theme-bg-heavy border theme-border text-[9px] theme-text font-mono-custom uppercase">${escapeHtml(t)}</span>`).join('');
    const reportsHtml = d.reports.map(r => `
        <div class="mb-6">
            <h3 class="text-[10px] font-mono-custom theme-text mb-3 border-b theme-border pb-1 uppercase tracking-wider">>> ${escapeHtml(r.title)}</h3>
            <div class="whitespace-pre-line text-gray-300 text-sm pl-2 border-l theme-border leading-relaxed">${renderParsedText(r.content)}</div>
        </div>`).join('');
    const rankHtml = d.rank ? `
            <div class="text-gray-600">Rank: <span class="text-gray-300 ml-1">${escapeHtml(d.rank)}</span></div>` : '';

    target.innerHTML = `
        <div class="border-b theme-border pb-3 mb-4">
            <div class="text-[10px] theme-text mb-1">REGISTRY_ID: ${escapeHtml(d.id)}</div>
            <h2 class="text-2xl font-bold text-gray-100 uppercase tracking-tight">${escapeHtml(d.name)}</h2>
        </div>
        <div class="grid grid-cols-2 gap-3 mb-4 text-xs font-mono-custom">
            <div class="text-gray-600">Age: <span class="text-gray-300 ml-1">${d.age}</span></div>
            <div class="text-gray-600">District: <span class="text-gray-300 ml-1">${escapeHtml(d.district)}</span></div>
            <div class="text-gray-600 col-span-2">Affiliation: <span class="text-gray-300 ml-1">${escapeHtml(d.affiliation)}</span></div>
            <div class="text-gray-600">Grade: <span class="text-gray-300 ml-1">${escapeHtml(d.grade)}</span></div>
            ${rankHtml}
        </div>
        <div class="mb-4">
            <div class="text-gray-600 text-[10px] mb-2">EXPERTISE:</div>
            <div class="flex flex-wrap gap-2">${tagsHtml}</div>
        </div>
        <div class="mb-6 pt-3 border-t theme-border">
            <div class="text-gray-600 text-[10px] mb-2">STATUS:</div>
            <div class="inline-block w-full text-center py-2 text-[11px] border uppercase tracking-widest font-mono-custom font-bold ${conf.bg} ${conf.text} ${conf.border}">${escapeHtml(d.status)}</div>
        </div>
        <div>${reportsHtml}</div>`;
}

// --- ШАГИ ---

function wizGoStep(n) {
    n = Math.max(0, Math.min(4, n));
    wizStep = n;
    wizMaxReached = Math.max(wizMaxReached, n);

    document.querySelectorAll('.wiz-panel').forEach(p => {
        p.classList.toggle('hidden', p.getAttribute('data-panel') !== String(n));
    });
    document.querySelectorAll('.wiz-step-tab').forEach(t => {
        const s = parseInt(t.dataset.step, 10);
        t.classList.remove('wiz-active', 'wiz-done');
        if (s === n) t.classList.add('wiz-active');
        else if (s < n) t.classList.add('wiz-done');
    });
    setText('wiz-step-label', `STEP ${n + 1} / 5`);
    const backBtn = byId('wiz-back');
    const nextBtn = byId('wiz-next');
    if (backBtn) backBtn.style.visibility = n === 0 ? 'hidden' : 'visible';
    if (nextBtn) nextBtn.style.visibility = n === 4 ? 'hidden' : 'visible';

    if (n === 3) wizRenderDossier(byId('wiz-review'));
    if (n === 4) wizRenderValidation();
    safePlaySound('click');
}

function wizNext() {
    if (wizStep === 0) {
        const id = wizVal('wiz-id');
        if (!/^TBCW-\d{3}$/.test(id)) {
            wizIdCheck(id);
            safePlaySound('scannerUse');
            return;
        }
        if (!wizVal('wiz-name')) {
            const checkEl = byId('wiz-id-check');
            if (checkEl) checkEl.innerHTML = '<span class="text-red-500">> FULL NAME IS REQUIRED.</span>';
            safePlaySound('scannerUse');
            return;
        }
    }
    wizGoStep(wizStep + 1);
}

function renderWizKindButtons() {
    const row = byId('wiz-kind-buttons');
    if (!row) return;
    const role = (authProfile && authProfile.role) || 'base';
    const all = [
        ['personal', 'PERSONAL DOSSIER'],
        ['lore', 'LORE CHARACTER'],
        ['archive', 'ARCHIVE DOC']
    ];
    const visible = (role === 'extended' || role === 'admin') ? all : [all[0]];
    if (role !== 'extended' && role !== 'admin') wizKind = 'personal';
    row.innerHTML = '';

    const updateCatVisibility = () => {
        const cat = byId('wiz-arch-cat-row');
        if (cat) cat.classList.toggle('hidden', wizKind !== 'archive');
    };

    visible.forEach(([k, label]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.kind = k;
        b.innerText = '[' + label + ']';
        b.className = 'text-[9px] font-bold tracking-widest border px-3 py-2 ui-element transition-colors ' +
            (k === wizKind ? 'theme-text theme-border theme-bg-heavy' : 'text-gray-500 border-gray-800 hover:text-white');
        b.addEventListener('click', () => {
            safePlaySound('click');
            wizKind = k;
            [...row.children].forEach(x => {
                const on = x.dataset.kind === k;
                x.classList.toggle('theme-text', on);
                x.classList.toggle('theme-border', on);
                x.classList.toggle('theme-bg-heavy', on);
                x.classList.toggle('text-gray-500', !on);
            });
            updateCatVisibility();
        });
        row.appendChild(b);
    });
    updateCatVisibility();
}

function wizIdTaken(id) {
    return wizDbCodes.some(c => c.code === id && c.id !== wizEditingPbId);
}

function wizIdCheck(id) {
    const el = byId('wiz-id-check');
    if (!el) return;
    if (!id) { el.innerHTML = '&nbsp;'; return; }
    if (!/^TBCW-\d{3}$/.test(id)) {
        el.innerHTML = '<span class="text-red-500">> FORMAT: TBCW-000</span>';
    } else if (wizIdTaken(id)) {
        el.innerHTML = '<span class="text-red-500">> THIS ID ALREADY EXISTS IN THE DATABASE.</span>';
    } else {
        el.innerHTML = '<span class="theme-text">> ID IS FREE.</span>';
    }
}

// --- ВАЛИДАЦИЯ ---

function wizValidate(d) {
    const blockers = [];
    const warnings = [];
    if (!/^TBCW-\d{3}$/.test(d.id)) blockers.push('REGISTRY ID is empty or malformed (TBCW-000).');
    else if (wizIdTaken(d.id)) blockers.push('REGISTRY ID already exists in the database.');
    if (d.name === 'UNKNOWN OPERATIVE') blockers.push('FULL NAME is empty.');
    if (!wizPhotoDataUrl && !wizVal('wiz-photo-url')) warnings.push('No portrait — a placeholder image will be generated.');
    if (wizDraftAudioLost) warnings.push('Audio/image files are not stored in the draft — re-attach them (step 03).');
    return { blockers, warnings };
}

function wizRenderValidation(d) {
    const v = wizValidate(d || wizCollect());
    const el = byId('wiz-validation');
    const b = v.blockers.map(x => `<div class="text-red-500">✕ ${x}</div>`).join('');
    const w = v.warnings.map(x => `<div class="text-amber-500">! ${x}</div>`).join('');
    if (el) el.innerHTML = (b + w) || '<div class="theme-text">✓ ALL CHECKS PASSED. READY TO BUILD.</div>';
    setVisible('wiz-build', !v.blockers.length && !wizSubmitted);
    return v;
}

// --- ПРЕВЬЮ-КОЛОНКА / ОТКРЫТИЕ ---

function wizRenderPreview() {
    wizRenderDossier(byId('wiz-preview'));
}

async function wizLoadPersonalDossier(role) {
    wizEditingPbId = null;
    if ((role !== 'base' && role !== 'pending') || typeof dbGetMyPersonalDossier !== 'function') return;

    const myDoc = await dbGetMyPersonalDossier();
    if (!myDoc) return;

    wizEditingPbId = myDoc.id;
    setVal('wiz-id', myDoc.code);
    setVal('wiz-name', myDoc.name);
    setVal('wiz-age', myDoc.age || '');
    setVal('wiz-district', myDoc.district);
    setVal('wiz-aff', myDoc.affiliation);
    setVal('wiz-grade', myDoc.grade);
    setVal('wiz-status', myDoc.op_status);
    setVal('wiz-rank', myDoc.rank);
    setVal('wiz-tags', Array.isArray(myDoc.tags) ? myDoc.tags.join(', ') : '');
    setVal('wiz-photo-url', myDoc.photo_url);

    const repBox = byId('wiz-reports');
    if (repBox && Array.isArray(myDoc.reports) && myDoc.reports.length) {
        repBox.innerHTML = '';
        myDoc.reports.forEach(r => wizAddReport({ title: r.title, audioUrl: r.audio, content: r.content }));
    }
    safeLog(`Loaded personal dossier ${myDoc.code} for editing.`);
}

function wizEnsureInitialId(role) {
    const idEl = byId('wiz-id');
    if (!idEl || idEl.value.trim()) return;
    if (role === 'pending') {
        idEl.value = typeof dbRandomDossierCode === 'function'
            ? dbRandomDossierCode()
            : 'TBCW-' + String(Math.floor(100 + Math.random() * 900));
    } else if (typeof dbNextFreeDossierCode === 'function') {
        idEl.value = dbNextFreeDossierCode(wizDbCodes.map(c => c.code));
    }
}

async function wizOpen(opts = {}) {
    const submitModal = byId('submit-modal');
    if (!submitModal) return;

    safePlaySound('click');
    safeLog(opts.forApplication ? 'Opening Operative Application Terminal' : 'Opening HR Registration Terminal');
    submitModal.classList.remove('hidden');

    wizSubmitted = false;
    const resBox = byId('wiz-results');
    if (resBox) resBox.classList.add('hidden');
    setVisible('wiz-build', true);

    renderWizKindButtons();

    if (!wizDraftRestored) {
        wizDraftRestored = true;
        if (!wizRestoreDraft()) wizAddReport();
    }
    if (!document.querySelectorAll('#wiz-reports .wiz-report').length) wizAddReport();

    const role = (authProfile && authProfile.role) || 'base';
    wizDbCodes = (role !== 'pending' && typeof dbFetchDossierCodes === 'function')
        ? await dbFetchDossierCodes()
        : [];

    await wizLoadPersonalDossier(role);
    wizEnsureInitialId(role);

    wizIdCheck(wizVal('wiz-id'));
    wizGoStep(0);
    wizRenderPreview();

    openAnimatedModal(submitModal, 'submit-box');
}

// --- БИНДИНГ КОНТРОЛОВ ---

function setupWizardPhotoControls() {
    const photoFile = byId('wiz-photo-file');
    const photoPick = byId('wiz-photo-pick');
    const photoClear = byId('wiz-photo-clear');
    const thumb = byId('wiz-photo-thumb');
    if (!photoFile || !photoPick || !photoClear || !thumb) return;

    photoPick.addEventListener('click', () => {
        safePlaySound('click');
        photoFile.click();
    });

    photoFile.addEventListener('change', async () => {
        const f = photoFile.files[0];
        if (!f) return;
        try {
            wizPhotoDataUrl = await wizCompressImage(f);
            wizPhotoBlob = wizDataUrlToBlob(wizPhotoDataUrl);
            thumb.src = wizPhotoDataUrl;
            thumb.classList.remove('hidden');
            setText('wiz-photo-name', f.name + ' (compressed)');
            photoClear.classList.remove('hidden');
            safePlaySound('pickItem');
            wizRenderPreview();
            wizSaveDraft();
        } catch (_) {
            safeLog('PORTRAIT DECODE FAILED.', true);
            safePlaySound('scannerUse');
        }
    });

    photoClear.addEventListener('click', () => {
        safePlaySound('click');
        photoFile.value = '';
        wizPhotoBlob = null;
        wizPhotoDataUrl = '';
        thumb.src = '';
        thumb.classList.add('hidden');
        setText('wiz-photo-name', 'no file');
        photoClear.classList.add('hidden');
        wizRenderPreview();
        wizSaveDraft();
    });
}

function setupWizardFieldListeners() {
    WIZ_FIELDS.forEach(id => {
        const el = byId(id);
        if (!el) return;
        el.addEventListener('input', () => {
            if (id === 'wiz-id') wizIdCheck(wizVal('wiz-id'));
            wizRenderPreview();
            wizSaveDraft();
        });
    });
}

function setupWizardControls() {
    renderWizKindButtons();

    const btnOpen = byId('btn-open-submit');
    const btnClose = byId('btn-close-submit');

    if (btnOpen) btnOpen.addEventListener('click', () => wizOpen());
    if (btnClose) btnClose.addEventListener('click', () => closeAnimatedModal('submit-modal', 'submit-box'));

    document.querySelectorAll('.wiz-step-tab').forEach(t => {
        t.addEventListener('click', () => {
            const n = parseInt(t.dataset.step, 10);
            if (n <= wizMaxReached) wizGoStep(n);
        });
    });

    const btnNext = byId('wiz-next');
    const btnBack = byId('wiz-back');
    const btnAddReport = byId('wiz-add-report');
    const btnReset = byId('wiz-reset');
    const btnBuild = byId('wiz-build');
    const btnFormatToggle = byId('wiz-format-toggle');
    const btnTogglePreview = byId('wiz-toggle-preview');

    if (btnNext) btnNext.addEventListener('click', wizNext);
    if (btnBack) btnBack.addEventListener('click', () => { safePlaySound('click'); wizGoStep(wizStep - 1); });
    if (btnAddReport) btnAddReport.addEventListener('click', () => { wizAddReport(); wizSaveDraft(); });
    if (btnReset) btnReset.addEventListener('click', wizReset);
    if (btnBuild) btnBuild.addEventListener('click', wizBuild);
    if (btnFormatToggle) {
        btnFormatToggle.addEventListener('click', () => {
            safePlaySound('click');
            const guide = byId('wiz-format-guide');
            if (guide) guide.classList.toggle('hidden');
        });
    }
    if (btnTogglePreview) {
        btnTogglePreview.addEventListener('click', () => {
            safePlaySound('click');
            const previewCol = byId('wiz-preview-col');
            if (previewCol) previewCol.classList.toggle('preview-open');
        });
    }

    setupWizardPhotoControls();
    setupWizardFieldListeners();
}
