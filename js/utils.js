// --- TBCW SHARED UTILITIES ---

const DEFAULT_STATUS_CONFIG = {
    bg: 'bg-gray-900',
    text: 'text-gray-500',
    border: 'border-gray-800'
};

function byId(id) {
    return document.getElementById(id);
}

function getVal(id) {
    const el = byId(id);
    return el ? el.value.trim() : '';
}

function setVal(id, value) {
    const el = byId(id);
    if (el) el.value = value ?? '';
}

function setText(id, text, syncDataVal = false) {
    const el = byId(id);
    if (!el) return;
    const str = text ?? '';
    el.innerText = str;
    if (syncDataVal) el.setAttribute('data-val', str);
}

function setVisible(id, visible) {
    const el = byId(id);
    if (el) el.style.display = visible ? '' : 'none';
}

function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, ch => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    }[ch]));
}

function formatIsoDate(iso, withTime = false) {
    if (!iso) return '—';
    const str = String(iso);
    return withTime ? str.slice(0, 16).replace('T', ' ') : str.slice(0, 10);
}

function formatMoscowDateTime(date = new Date()) {
    const utc = date.getTime() + (date.getTimezoneOffset() * 60000);
    const msk = new Date(utc + (3600000 * 3));
    const mm = String(msk.getMonth() + 1).padStart(2, '0');
    const dd = String(msk.getDate()).padStart(2, '0');
    const hh = String(msk.getHours()).padStart(2, '0');
    const mins = String(msk.getMinutes()).padStart(2, '0');
    return `${msk.getFullYear()}.${mm}.${dd} ${hh}:${mins}`;
}

function getErrorMessage(err, fallback = 'UNKNOWN ERROR') {
    if (err && err.message) return err.message;
    if (typeof err === 'string' && err) return err;
    return fallback;
}

function getStatusConfig(status) {
    if (typeof status_config !== 'undefined' && status_config[status]) {
        return status_config[status];
    }
    return DEFAULT_STATUS_CONFIG;
}

function renderParsedText(text) {
    if (typeof parseLogText === 'function') return parseLogText(text);
    return escapeHtml(text);
}

function safePlaySound(soundOrKey) {
    if (typeof playSound !== 'function' || !soundOrKey) return;
    const audio = (typeof soundOrKey === 'string' && typeof sfx !== 'undefined')
        ? sfx[soundOrKey]
        : soundOrKey;
    if (audio) playSound(audio);
}

function safeLog(message, isError = false) {
    if (typeof addSystemLog === 'function') addSystemLog(message, isError);
}

function openAnimatedModal(modalId, boxId, opts = {}) {
    const modal = typeof modalId === 'string' ? byId(modalId) : modalId;
    const box = typeof boxId === 'string' ? byId(boxId) : boxId;
    if (!modal) return;

    const sound = opts.sound !== undefined ? opts.sound : 'docOpen';
    modal.classList.remove('hidden');
    setTimeout(() => {
        modal.classList.remove('opacity-0');
        if (box) {
            box.classList.remove('opacity-0');
            box.classList.add('window-open-active');
        }
        if (sound) safePlaySound(sound);
        if (typeof opts.onOpened === 'function') opts.onOpened();
    }, 10);
}

function closeAnimatedModal(modalId, boxId, opts = {}) {
    const modal = typeof modalId === 'string' ? byId(modalId) : modalId;
    const box = typeof boxId === 'string' ? byId(boxId) : boxId;
    if (!modal) return;

    const sound = opts.sound !== undefined ? opts.sound : 'click';
    if (sound) safePlaySound(sound);
    if (box) box.classList.remove('window-open-active');
    modal.classList.add('opacity-0');
    setTimeout(() => {
        modal.classList.add('hidden');
        if (typeof opts.onClosed === 'function') opts.onClosed();
    }, 300);
}
