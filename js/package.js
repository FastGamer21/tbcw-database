// --- TBCW WIZARD: MEDIA COMPRESSION & DB SUBMISSION ---

// Сжимает изображение до maxSide по большей стороне, JPEG
function wizCompressImage(file, maxSide = 400, quality = 0.85) {
    return new Promise((resolve, reject) => {
        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
            const w = Math.max(1, Math.round(img.width * scale));
            const h = Math.max(1, Math.round(img.height * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            canvas.getContext('2d').drawImage(img, 0, 0, w, h);
            URL.revokeObjectURL(url);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('IMAGE DECODE FAILED')); };
        img.src = url;
    });
}

function wizDataUrlToBlob(dataUrl) {
    const [head, b64] = dataUrl.split(',');
    const mime = (head.match(/data:(.*?);/) || [])[1] || 'application/octet-stream';
    const bin = atob(b64);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
}

// --- ОТПРАВКА В БАЗУ ДАННЫХ ---

function wizAnimRun(steps) {
    return new Promise(resolve => {
        const overlay = document.getElementById('encryption-overlay');
        const status = document.getElementById('anim-status');
        const progress = document.getElementById('anim-progress');
        if (!overlay) { resolve(); return; }
        overlay.classList.remove('hidden');
        overlay.classList.add('flex');
        playSound(sfx.typing);
        let p = 0, idx = 0;
        wizProgressInterval = setInterval(() => {
            p += 2;
            if (progress) progress.style.width = p + '%';
            if (p % 20 === 0 && idx < steps.length && status) {
                status.innerText = steps[idx];
                idx++;
            }
            if (p >= 100) {
                clearInterval(wizProgressInterval);
                stopSound(sfx.typing);
                overlay.classList.add('hidden');
                overlay.classList.remove('flex');
                resolve();
            }
        }, 80);
        const skip = document.getElementById('btn-skip-anim');
        if (skip) skip.onclick = () => { p = 100; };
    });
}

async function wizBuild() {
    // Тип публикации: personal/lore -> таблица dossiers, archive -> lore_docs
    let archiveDoc = null;
    if (wizKind === 'archive') {
        const entry = document.querySelector('#wiz-reports .wiz-report');
        archiveDoc = {
            doc_id: 'ARC-' + Date.now().toString(36).toUpperCase(),
            title: entry ? (entry.querySelector('.wiz-report-title').value.trim() || 'UNTITLED DOC') : 'UNTITLED DOC',
            category: (document.getElementById('wiz-arch-category') || {}).value || 'lore',
            content: entry ? (entry.querySelector('.wiz-report-content').value.trim() || 'No data provided.') : 'No data provided.'
        };
    }

    const d = wizCollect();
    const v = wizRenderValidation(d);
    if (v.blockers.length) { playSound(sfx.scannerUse); return; }
    playSound(sfx.click);

    const files = {
        photo: wizPhotoBlob,
        photoName: d.id + '.jpg',
        audio: [],
        images: wizImages,
        message: wizVal('wiz-message')
    };
    document.querySelectorAll('#wiz-reports .wiz-report').forEach((entry, idx) => {
        const f = wizAudio[idx];
        if (f) files.audio.push({ idx, name: `${d.id}_rep${idx + 1}.${f.ext}`, blob: f.blob });
    });

    try {
        await wizAnimRun(['> COLLECTING FIELDS...', '> COMPRESSING MEDIA...', '> UPLOADING TO DATABASE...', '> SEALING THE RECORD...']);

        let pubMsg = 'AUTH OFFLINE';
        let pubOk = false;
        let assignedCode = null;
        if (typeof AUTH_ON !== 'undefined' && AUTH_ON) {
            let pub;
            if (wizKind === 'archive') {
                pub = await dbPublishLore(archiveDoc, files);
            } else {
                pub = await dbPublishDossier(d, files, wizKind === 'lore' ? 'lore' : 'personal', wizEditingPbId);
            }
            pubOk = !!pub.ok;
            assignedCode = pub.code || null;
            pubMsg = pub.message || (pub.ok ? 'PUBLISHED' : 'FAILED');
            addSystemLog('DB PUBLISH: ' + pubMsg, !pub.ok);
        }

        document.getElementById('wiz-results').classList.remove('hidden');
        const pubEl = document.getElementById('wiz-pub-status');
        if (pubEl) {
            pubEl.innerText = '> DB: ' + pubMsg + (assignedCode && assignedCode !== d.id ? ` [ID: ${assignedCode}]` : '');
            pubEl.classList.remove('hidden');
        }
        if (pubOk) {
            if (assignedCode && assignedCode !== d.id) {
                const idEl = document.getElementById('wiz-id');
                if (idEl) idEl.value = assignedCode;
            }
            wizSubmitted = true;
            document.getElementById('wiz-build').style.display = 'none';
            if (typeof dbReloadContentAndUI === 'function') {
                await dbReloadContentAndUI();
            } else if (typeof dbLoadContent === 'function') {
                await dbLoadContent();
                if (typeof populateDistricts === 'function') populateDistricts();
                if (typeof renderCards === 'function') renderCards();
            }
            if (typeof window.refreshPendingBanner === 'function') {
                await window.refreshPendingBanner();
            }
            if (typeof authSyncKeycardProfile === 'function' && authProfile) {
                authSyncKeycardProfile(authProfile);
            }
            playSound(sfx.docOpen);
        } else {
            playSound(sfx.scannerUse);
        }
    } catch (e) {
        console.error('DB SUBMISSION FAILED:', e);
        addSystemLog('DB SUBMISSION FAILED.', true);
        playSound(sfx.scannerUse);
    }
}
