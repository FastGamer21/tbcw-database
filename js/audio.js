// --- TBCW AUDIO ENGINE (MP3 + WEB AUDIO MICRO-SFX) ---

const sfx = {
    click: new Audio('sfx/click.mp3'),
    docOpen: new Audio('sfx/docopen.mp3'),
    mapClick: new Audio('sfx/mapclick.mp3'),
    scannerUse: new Audio('sfx/ScannerUse2.mp3'),
    keycardUse: new Audio('sfx/keycardUse.mp3'),
    pickItem: new Audio('sfx/pickItem.mp3')
};

sfx.error = sfx.scannerUse;

sfx.click.volume = 0.22;
sfx.docOpen.volume = 0.35;
sfx.mapClick.volume = 0.35;
sfx.scannerUse.volume = 0.55;
sfx.keycardUse.volume = 0.65;
sfx.pickItem.volume = 0.65;

let tbcwAudioCtx = null;

function getUiAudioCtx() {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return null;
    if (!tbcwAudioCtx) tbcwAudioCtx = new Ctx();
    if (tbcwAudioCtx.state === 'suspended') {
        tbcwAudioCtx.resume().catch(() => {});
    }
    return tbcwAudioCtx;
}

function playUiTone(kind) {
    if (window.tbcwAudioMuted) return;
    const ctx = getUiAudioCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const tone = (type, fStart, fEnd, dur, vol, delay = 0, filterFreq = 0) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, now + delay);
        if (fEnd !== fStart) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), now + delay + dur);
        }
        gain.gain.setValueAtTime(0.0001, now + delay);
        gain.gain.linearRampToValueAtTime(vol, now + delay + 0.004);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + delay + dur);

        if (filterFreq > 0) {
            const flt = ctx.createBiquadFilter();
            flt.type = 'lowpass';
            flt.frequency.setValueAtTime(filterFreq, now + delay);
            osc.connect(flt);
            flt.connect(gain);
        } else {
            osc.connect(gain);
        }
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + dur + 0.01);
    };

    switch (kind) {
        case 'terminalStart':
            tone('triangle', 220, 260, 0.08, 0.08, 0, 900);
            tone('triangle', 330, 392, 0.09, 0.075, 0.07, 1200);
            tone('sine', 520, 520, 0.14, 0.065, 0.14, 1600);
            break;
        case 'winClose':
            tone('triangle', 240, 95, 0.065, 0.11, 0, 620);
            break;
        case 'winMin':
            tone('sine', 520, 270, 0.055, 0.075, 0, 1200);
            break;
        case 'winMax':
            tone('sine', 330, 560, 0.055, 0.075, 0, 1400);
            break;
        case 'palette':
            tone('triangle', 760, 680, 0.02, 0.055, 0, 1800);
            tone('triangle', 1080, 960, 0.026, 0.05, 0.022, 2200);
            break;
        case 'toggle':
            tone('square', 920, 640, 0.022, 0.032, 0, 1500);
            break;
        case 'tab':
            tone('triangle', 620, 410, 0.026, 0.052, 0, 1400);
            break;
        default:
            break;
    }
}

function playSound(sound) {
    if (!sound || window.tbcwAudioMuted) return;
    if (typeof sound === 'string') {
        if (sfx[sound]) {
            sound = sfx[sound];
        } else {
            playUiTone(sound);
            return;
        }
    }
    sound.currentTime = 0;
    sound.play().catch(() => {});
}

function stopSound(sound) {
    if (!sound || typeof sound.pause !== 'function') return;
    sound.pause();
    sound.currentTime = 0;
}
