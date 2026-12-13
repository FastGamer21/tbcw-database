// --- TBCW OS WINDOW MANAGER ---

const wmWindows = new Map();
let wmZCounter = 120;
let wmFocusedId = null;
let wmCascadeIdx = 0;

function wmIsMobile() {
    return window.innerWidth <= 820;
}

function wmGetLayer() {
    return byId('wm-layer');
}

function wmSyncTaskbar() {
    const bar = byId('os-taskbar-tasks');
    const mobileCount = byId('mobile-tasks-count');

    if (mobileCount) {
        mobileCount.innerText = String(wmWindows.size);
    }

    const mobileSheet = byId('mobile-tasks-sheet');
    if (mobileSheet && !mobileSheet.classList.contains('hidden')) {
        wmRenderMobileTasksSheet();
    }

    if (!bar) return;
    bar.innerHTML = '';

    wmWindows.forEach(win => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'tb-task-btn' + (win.id === wmFocusedId && !win.minimized ? ' is-active' : '');
        btn.title = `${win.code} ${win.title}`;
        btn.innerHTML = `<span style="color:var(--accent);">${escapeHtml(win.code)}</span><span>${escapeHtml(win.title)}</span>`;
        btn.addEventListener('click', () => {
            if (win.minimized) {
                wmRestore(win.id);
                safePlaySound('winMax');
            } else if (win.id === wmFocusedId) {
                wmMinimize(win.id);
                safePlaySound('winMin');
            } else {
                wmFocus(win.id);
                safePlaySound('tab');
            }
        });
        bar.appendChild(btn);
    });
}

function wmFocus(id) {
    const win = wmWindows.get(id);
    if (!win) return;

    if (win.minimized) {
        win.minimized = false;
        win.el.classList.remove('is-minimized');
    }

    wmWindows.forEach(w => w.el.classList.remove('is-focused'));
    wmZCounter += 1;
    win.el.style.zIndex = String(wmZCounter);
    win.el.classList.add('is-focused');
    wmFocusedId = id;
    wmSyncTaskbar();
}

function wmMinimize(id) {
    const win = wmWindows.get(id);
    if (!win || win.minimized) return;
    win.minimized = true;
    win.el.classList.remove('is-focused', 'is-restoring');
    win.el.classList.add('is-minimizing');
    setTimeout(() => {
        if (win.minimized) {
            win.el.classList.add('is-minimized');
            win.el.classList.remove('is-minimizing');
        }
    }, 130);

    if (wmFocusedId === id) {
        wmFocusedId = null;
        let topWin = null;
        wmWindows.forEach(w => {
            if (!w.minimized && (!topWin || Number(w.el.style.zIndex) > Number(topWin.el.style.zIndex))) {
                topWin = w;
            }
        });
        if (topWin) wmFocus(topWin.id);
    }
    wmSyncTaskbar();
}

function wmRestore(id) {
    const win = wmWindows.get(id);
    if (!win) return;
    const wasMin = win.minimized;
    win.minimized = false;
    win.el.classList.remove('is-minimized', 'is-minimizing');
    if (wasMin) {
        win.el.classList.add('is-restoring');
        setTimeout(() => win.el.classList.remove('is-restoring'), 170);
    }
    wmFocus(id);
}

function wmToggleMaximize(id) {
    const win = wmWindows.get(id);
    if (!win || wmIsMobile()) return;
    win.maximized = !win.maximized;
    win.el.classList.toggle('is-maximized', win.maximized);
    wmFocus(id);
}

function wmClose(id) {
    const win = wmWindows.get(id);
    if (!win) return;
    if (typeof win.onClose === 'function') win.onClose();
    wmWindows.delete(id);

    win.el.classList.remove('is-focused');
    win.el.classList.add('is-closing');
    setTimeout(() => win.el.remove(), 140);

    if (wmFocusedId === id) {
        wmFocusedId = null;
        let topWin = null;
        wmWindows.forEach(w => {
            if (!w.minimized && (!topWin || Number(w.el.style.zIndex) > Number(topWin.el.style.zIndex))) {
                topWin = w;
            }
        });
        if (topWin) wmFocus(topWin.id);
    }
    wmSyncTaskbar();
}

function wmMinimizeAll() {
    wmWindows.forEach(w => {
        w.minimized = true;
        w.el.classList.add('is-minimized');
        w.el.classList.remove('is-focused');
    });
    wmFocusedId = null;
    wmSyncTaskbar();
}

function wmCloseAll() {
    Array.from(wmWindows.keys()).forEach(id => wmClose(id));
}

function wmRenderMobileTasksSheet() {
    const list = byId('mobile-tasks-list');
    const closeAllBtn = byId('btn-mobile-close-all');
    if (!list) return;

    if (!wmWindows.size) {
        list.innerHTML = '<div class="os-state-box mono" style="padding:18px 12px;">No open windows.</div>';
        if (closeAllBtn) closeAllBtn.style.display = 'none';
        return;
    }
    if (closeAllBtn) closeAllBtn.style.display = '';

    list.innerHTML = '';
    wmWindows.forEach(win => {
        const row = document.createElement('div');
        row.className = 'mobile-task-row' + (win.id === wmFocusedId && !win.minimized ? ' is-active' : '');

        const openBtn = document.createElement('button');
        openBtn.type = 'button';
        openBtn.className = 'mobile-task-open';
        openBtn.innerHTML = `<span class="mono" style="color:var(--accent);font-size:11px;">[${escapeHtml(win.code)}]</span><span class="mobile-task-title">${escapeHtml(win.title)}</span>`;
        openBtn.addEventListener('click', () => {
            wmRestore(win.id);
            wmToggleMobileTasksSheet(false);
            safePlaySound('winMax');
        });

        const closeBtn = document.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'mobile-task-close';
        closeBtn.title = 'Close window';
        closeBtn.setAttribute('aria-label', `Close ${win.title}`);
        closeBtn.textContent = '×';
        closeBtn.addEventListener('click', () => {
            safePlaySound('winClose');
            wmClose(win.id);
        });

        row.appendChild(openBtn);
        row.appendChild(closeBtn);
        list.appendChild(row);
    });
}

function wmToggleMobileTasksSheet(force) {
    const sheet = byId('mobile-tasks-sheet');
    const btn = byId('btn-mobile-tasks');
    if (!sheet) return;
    const next = force !== undefined ? force : sheet.classList.contains('hidden');
    sheet.classList.toggle('hidden', !next);
    if (btn) btn.classList.toggle('is-active', next);
    if (next) wmRenderMobileTasksSheet();
}

function wmCycleMobileTask() {
    wmToggleMobileTasksSheet();
}

function wmBindDragAndResize(win) {
    const head = win.el.querySelector('.os-win-head');
    const resizer = win.el.querySelector('.os-win-resize');

    if (head) {
        head.addEventListener('mousedown', e => {
            if (wmIsMobile() || win.maximized) return;
            if (e.target.closest('.os-win-controls')) return;
            wmFocus(win.id);

            const startX = e.clientX;
            const startY = e.clientY;
            const origLeft = win.el.offsetLeft;
            const origTop = win.el.offsetTop;
            const layer = wmGetLayer();
            const maxX = Math.max(0, (layer ? layer.clientWidth : window.innerWidth) - 120);
            const maxY = Math.max(0, (layer ? layer.clientHeight : window.innerHeight) - 44);

            const onMove = ev => {
                const nextX = Math.min(maxX, Math.max(-win.el.offsetWidth + 140, origLeft + (ev.clientX - startX)));
                const nextY = Math.min(maxY, Math.max(0, origTop + (ev.clientY - startY)));
                win.el.style.left = nextX + 'px';
                win.el.style.top = nextY + 'px';
            };
            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });

        head.addEventListener('dblclick', e => {
            if (e.target.closest('.os-win-controls')) return;
            safePlaySound('winMax');
            wmToggleMaximize(win.id);
        });
    }

    if (resizer) {
        resizer.addEventListener('mousedown', e => {
            if (wmIsMobile() || win.maximized) return;
            e.preventDefault();
            wmFocus(win.id);

            const startX = e.clientX;
            const startY = e.clientY;
            const origW = win.el.offsetWidth;
            const origH = win.el.offsetHeight;

            const onMove = ev => {
                win.el.style.width = Math.max(320, origW + (ev.clientX - startX)) + 'px';
                win.el.style.height = Math.max(220, origH + (ev.clientY - startY)) + 'px';
            };
            const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
            };
            document.addEventListener('mousemove', onMove);
            document.addEventListener('mouseup', onUp);
        });
    }
}

function wmOpen(opts) {
    const id = opts.id;
    if (!id) return null;

    if (wmWindows.has(id)) {
        const existing = wmWindows.get(id);
        if (opts.contentHtml !== undefined) {
            const body = existing.el.querySelector('.os-win-body');
            if (body) body.innerHTML = opts.contentHtml;
        }
        wmRestore(id);
        if (typeof opts.onMount === 'function') opts.onMount(existing.el.querySelector('.os-win-body'), existing);
        return existing;
    }

    const layer = wmGetLayer();
    if (!layer) return null;

    const maxW = Math.max(340, layer.clientWidth - 40);
    const maxH = Math.max(260, layer.clientHeight - 36);
    const w = Math.min(opts.width || 680, maxW);
    const h = Math.min(opts.height || 500, maxH);

    const step = (wmCascadeIdx % 6) * 28;
    wmCascadeIdx += 1;
    const defaultX = Math.max(120, Math.min(layer.clientWidth - w - 24, 140 + step));
    const defaultY = Math.max(18, Math.min(layer.clientHeight - h - 18, 28 + step));

    const el = document.createElement('section');
    el.className = 'os-win';
    el.dataset.winId = id;
    el.style.width = w + 'px';
    el.style.height = h + 'px';
    el.style.left = (opts.x !== undefined ? opts.x : defaultX) + 'px';
    el.style.top = (opts.y !== undefined ? opts.y : defaultY) + 'px';

    const code = opts.code || 'SYS';
    const title = opts.title || 'WINDOW';

    el.innerHTML = `
        <header class="os-win-head">
            <div class="os-win-title-wrap">
                <span class="os-win-code">[${escapeHtml(code)}]</span>
                <span class="os-win-title">${escapeHtml(title)}</span>
            </div>
            <div class="os-win-controls">
                <button type="button" class="os-win-btn is-min" title="Minimize">_</button>
                <button type="button" class="os-win-btn is-max" title="Maximize">□</button>
                <button type="button" class="os-win-btn is-close" title="Close">×</button>
            </div>
        </header>
        <div class="os-win-body selectable"></div>
        <div class="os-win-resize" aria-hidden="true"></div>
    `;

    const bodyEl = el.querySelector('.os-win-body');
    if (opts.flush) bodyEl.classList.add('is-flush');
    if (opts.contentHtml) bodyEl.innerHTML = opts.contentHtml;

    const win = {
        id,
        code,
        title,
        el,
        minimized: false,
        maximized: false,
        onClose: opts.onClose || null
    };

    el.addEventListener('mousedown', () => {
        if (wmFocusedId !== id) wmFocus(id);
    });
    el.querySelector('.is-min').addEventListener('click', () => {
        safePlaySound('winMin');
        wmMinimize(id);
    });
    el.querySelector('.is-max').addEventListener('click', () => {
        safePlaySound('winMax');
        wmToggleMaximize(id);
    });
    el.querySelector('.is-close').addEventListener('click', () => {
        safePlaySound('winClose');
        wmClose(id);
    });

    wmBindDragAndResize(win);
    layer.appendChild(el);
    wmWindows.set(id, win);
    wmFocus(id);
    safePlaySound('docOpen');

    if (typeof opts.onMount === 'function') {
        opts.onMount(bodyEl, win);
    }
    return win;
}
