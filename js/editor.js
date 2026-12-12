// --- TBCW OS: VISUAL ARCHIVAL DOCUMENT EDITOR (WYSIWYG) & TAG SERIALIZER ---

function formatAudioTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function renderCustomAudioPlayer(url, label = 'Voice recording', mediaName = '') {
    if (!url) return '';
    const nameAttr = mediaName ? ` data-media-name="${escapeHtml(mediaName)}"` : '';
    return `<div class="os-audio-mod" contenteditable="false" data-audio-src="${escapeHtml(url)}"${nameAttr}><div class="os-audio-top"><span class="os-audio-name">${escapeHtml(label)}</span><span class="os-audio-time">00:00 / 00:00</span></div><div class="os-audio-ctrl"><button type="button" class="os-audio-play" aria-label="Play audio">Play</button><input type="range" class="os-audio-seek" min="0" max="100" value="0" step="0.5" aria-label="Seek audio"><button type="button" class="os-audio-mute" aria-label="Mute audio">Vol</button></div><audio preload="metadata" src="${escapeHtml(url)}"></audio></div>`;
}

function initCustomAudioPlayers(container) {
    if (!container) return;
    container.querySelectorAll('.os-audio-mod').forEach(mod => {
        if (mod.dataset.audioReady === '1') return;
        mod.dataset.audioReady = '1';

        const audio = mod.querySelector('audio');
        const playBtn = mod.querySelector('.os-audio-play');
        const seek = mod.querySelector('.os-audio-seek');
        const muteBtn = mod.querySelector('.os-audio-mute');
        const timeEl = mod.querySelector('.os-audio-time');
        if (!audio || !playBtn || !seek) return;

        const syncTime = () => {
            const cur = audio.currentTime || 0;
            const dur = audio.duration || 0;
            if (timeEl) timeEl.textContent = `${formatAudioTime(cur)} / ${formatAudioTime(dur)}`;
            if (dur > 0) seek.value = String((cur / dur) * 100);
        };

        audio.addEventListener('loadedmetadata', syncTime);
        audio.addEventListener('timeupdate', syncTime);
        audio.addEventListener('ended', () => {
            playBtn.textContent = 'Play';
            playBtn.classList.remove('is-playing');
        });
        audio.addEventListener('pause', () => {
            playBtn.textContent = 'Play';
            playBtn.classList.remove('is-playing');
        });
        audio.addEventListener('play', () => {
            document.querySelectorAll('.os-audio-mod audio').forEach(other => {
                if (other !== audio && !other.paused) other.pause();
            });
            playBtn.textContent = 'Pause';
            playBtn.classList.add('is-playing');
        });

        playBtn.addEventListener('click', e => {
            e.preventDefault();
            if (audio.paused) audio.play().catch(() => {});
            else audio.pause();
        });

        seek.addEventListener('input', () => {
            if (audio.duration > 0) {
                audio.currentTime = (Number(seek.value) / 100) * audio.duration;
            }
        });

        muteBtn?.addEventListener('click', e => {
            e.preventDefault();
            audio.muted = !audio.muted;
            muteBtn.textContent = audio.muted ? 'Mute' : 'Vol';
        });
    });
}

// Unified archival markup parser (Dossiers, Lore Archives, Admin Preview, WYSIWYG Editor)
function parseLogText(raw, mediaNameMap = null, isEditorMode = false) {
    if (!raw) return '';
    let html = escapeHtml(String(raw));

    // Trim surrounding newlines around block tags
    html = html.replace(/\r?\n?(\[(?:img[^\]]*|audio|quote|note|h1|h2|list|olist|align=[^\]]+|stamp|addendum=[^\]]+|spec|log=[^\]]+|sig)\][\s\S]*?\[\/(?:img|audio|quote|note|h1|h2|list|olist|align|stamp|addendum|spec|log|sig)\]|\[hr\])\r?\n?/gi, '$1');

    // Headings
    html = html.replace(/\[h1\]([\s\S]*?)\[\/h1\]/gi, '<h3 class="doc-h1">$1</h3>');
    html = html.replace(/\[h2\]([\s\S]*?)\[\/h2\]/gi, '<h4 class="doc-h2">$1</h4>');

    // Inline styles
    html = html.replace(/\[b\]([\s\S]*?)\[\/b\]/gi, '<strong>$1</strong>');
    html = html.replace(/\[i\]([\s\S]*?)\[\/i\]/gi, '<em>$1</em>');
    html = html.replace(/\[u\]([\s\S]*?)\[\/u\]/gi, '<u>$1</u>');
    html = html.replace(/\[s\]([\s\S]*?)\[\/s\]/gi, '<s>$1</s>');
    html = html.replace(/\[redact(?:ed)?\]([\s\S]*?)\[\/redact(?:ed)?\]/gi, '<span class="dos-redact">$1</span>');
    html = html.replace(/\[stamp\]([\s\S]*?)\[\/stamp\]/gi, '<span class="doc-inline-stamp">$1</span>');

    // Cross-references: [ref=TBCW-009]
    html = html.replace(/\[ref=([^\]]+)\]/gi, (_, code) => {
        const clean = code.trim();
        return `<button type="button" class="doc-ref" contenteditable="false" data-ref="${clean}">REF: ${clean}</button>`;
    });

    // Alignment blocks
    html = html.replace(/\[align=(left|center|right)\]([\s\S]*?)\[\/align\]/gi, '<div class="doc-align-$1" data-align="$1">$2</div>');

    // Unordered & ordered lists
    html = html.replace(/\[list\]([\s\S]*?)\[\/list\]/gi, (_, inner) => {
        const items = inner.split(/\[\*\]/).map(s => s.trim()).filter(Boolean);
        return items.length ? `<ul class="doc-list">${items.map(it => `<li>${it}</li>`).join('')}</ul>` : '';
    });
    html = html.replace(/\[olist\]([\s\S]*?)\[\/olist\]/gi, (_, inner) => {
        const items = inner.split(/\[\*\]/).map(s => s.trim()).filter(Boolean);
        return items.length ? `<ol class="doc-list is-ordered">${items.map(it => `<li>${it}</li>`).join('')}</ol>` : '';
    });

    // Addendum / collapsible spoiler
    html = html.replace(/\[addendum=([^\]]+)\]([\s\S]*?)\[\/addendum\]/gi, (_, title, body) => {
        const openAttr = isEditorMode ? ' open' : '';
        return `<details class="doc-addendum"${openAttr}><summary class="doc-addendum-sum">${title.trim()}</summary><div class="doc-addendum-body">${body.trim()}</div></details>`;
    });

    // Key-value specification table
    html = html.replace(/\[spec\]([\s\S]*?)\[\/spec\]/gi, (_, inner) => {
        const rows = inner.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
            const parts = line.split('|');
            const k = (parts[0] || '').trim();
            const v = parts.slice(1).join('|').trim();
            return `<tr><td class="doc-spec-k">${k}</td><td class="doc-spec-v">${v}</td></tr>`;
        }).join('');
        return rows ? `<table class="doc-spec"><tbody>${rows}</tbody></table>` : '';
    });

    // Transcript dialogue line
    html = html.replace(/\[log=([^\]]+)\]([\s\S]*?)\[\/log\]/gi, (_, who, say) => {
        return `<div class="doc-log"><span class="doc-log-who">${who.trim()}</span><span class="doc-log-say">${say.trim()}</span></div>`;
    });

    // Signature block
    html = html.replace(/\[sig\]([\s\S]*?)\[\/sig\]/gi, '<div class="doc-sig">$1</div>');

    // Special archival blocks
    html = html.replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, '<blockquote class="dos-quote">$1</blockquote>');
    html = html.replace(/\[note\]([\s\S]*?)\[\/note\]/gi, '<div class="doc-note"><span class="doc-note-tag" contenteditable="false">ARCHIVIST NOTE</span><div class="doc-note-text">$1</div></div>');
    html = html.replace(/\[hr\]/gi, '<hr class="doc-hr">');

    // Images with optional align & width
    html = html.replace(/\[img([^\]]*)\]((?:https?|blob):\/\/[^\s\[]+|[^\[\]]+?)\[\/img\]/gi, (_, rawAttrs, rawSrc) => {
        const attrs = String(rawAttrs || '');
        const alignMatch = attrs.match(/align\s*=\s*(left|center|right)/i);
        const widthMatch = attrs.match(/width\s*=\s*(\d{2,3})%?/i);
        const align = alignMatch ? alignMatch[1].toLowerCase() : 'center';
        const pct = widthMatch ? Math.min(100, Math.max(20, Number(widthMatch[1]))) : 0;
        const alignCls = align ? ` is-${align}` : '';
        const styleAttr = pct ? ` style="width:${pct}%;"` : '';
        const origName = (mediaNameMap && mediaNameMap[rawSrc]) ? mediaNameMap[rawSrc] : rawSrc;
        return `<img class="dos-inline-img${alignCls}"${styleAttr} src="${rawSrc}" data-media-name="${escapeHtml(origName)}" data-align="${align}" data-width="${pct || 100}" alt="Attached evidence" loading="lazy">`;
    });

    // Audio
    html = html.replace(/\[audio\]((?:https?|blob):\/\/[^\s\[]+|[^\[\]]+?)\[\/audio\]/gi, (_, rawSrc) => {
        const origName = (mediaNameMap && mediaNameMap[rawSrc]) ? mediaNameMap[rawSrc] : rawSrc;
        return renderCustomAudioPlayer(rawSrc, 'Audio attachment', origName);
    });

    return html;
}

// Serialize WYSIWYG DOM back to clean archival BB-tags for PocketBase
function serializeEditorToTags(rootEl) {
    if (!rootEl) return '';

    const walk = node => {
        if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || '';
        if (node.nodeType !== Node.ELEMENT_NODE) return '';

        const tag = node.tagName.toLowerCase();
        if (node.classList.contains('doc-note-tag')) return '';

        if (tag === 'br') return '\n';
        if (tag === 'hr') return '\n[hr]\n';

        if (node.classList.contains('doc-ref')) {
            const ref = node.getAttribute('data-ref') || '';
            return ref ? `[ref=${ref}]` : '';
        }

        if (tag === 'img' && node.classList.contains('dos-inline-img')) {
            const name = node.getAttribute('data-media-name') || node.getAttribute('src') || '';
            if (!name) return '';
            const align = node.getAttribute('data-align') || 'center';
            const width = node.getAttribute('data-width') || '100';
            return `\n[img align=${align} width=${width}%]${name}[/img]\n`;
        }

        if (node.classList.contains('os-audio-mod')) {
            const name = node.getAttribute('data-media-name') || node.getAttribute('data-audio-src') || '';
            return name ? `\n[audio]${name}[/audio]\n` : '';
        }

        if (tag === 'details' && node.classList.contains('doc-addendum')) {
            const sum = node.querySelector('.doc-addendum-sum')?.textContent.trim() || 'Addendum';
            const bodyEl = node.querySelector('.doc-addendum-body');
            const bodyTxt = bodyEl ? Array.from(bodyEl.childNodes).map(walk).join('').trim() : '';
            return bodyTxt ? `\n[addendum=${sum}]${bodyTxt}[/addendum]\n` : '';
        }

        if (tag === 'table' && node.classList.contains('doc-spec')) {
            const rows = Array.from(node.querySelectorAll('tr')).map(tr => {
                const k = tr.querySelector('.doc-spec-k')?.textContent.trim() || '';
                const v = tr.querySelector('.doc-spec-v')?.textContent.trim() || '';
                return (k || v) ? `${k} | ${v}` : '';
            }).filter(Boolean);
            return rows.length ? `\n[spec]\n${rows.join('\n')}\n[/spec]\n` : '';
        }

        if (node.classList.contains('doc-log')) {
            const who = node.querySelector('.doc-log-who')?.textContent.trim() || 'SPEAKER';
            const sayEl = node.querySelector('.doc-log-say');
            const say = sayEl ? Array.from(sayEl.childNodes).map(walk).join('').trim() : '';
            return say ? `\n[log=${who}]${say}[/log]\n` : '';
        }

        const inner = Array.from(node.childNodes).map(walk).join('');

        if (node.classList.contains('doc-sig')) return inner.trim() ? `\n[sig]${inner.trim()}[/sig]\n` : '';
        if (tag === 'strong' || tag === 'b') return inner ? `[b]${inner}[/b]` : '';
        if (tag === 'em' || tag === 'i') return inner ? `[i]${inner}[/i]` : '';
        if (tag === 'u') return inner ? `[u]${inner}[/u]` : '';
        if (tag === 's' || tag === 'strike' || tag === 'del') return inner ? `[s]${inner}[/s]` : '';
        if (node.classList.contains('dos-redact')) return inner ? `[redact]${inner}[/redact]` : '';
        if (node.classList.contains('doc-inline-stamp')) return inner ? `[stamp]${inner}[/stamp]` : '';
        if (tag === 'h3' || node.classList.contains('doc-h1')) return inner.trim() ? `\n[h1]${inner.trim()}[/h1]\n` : '';
        if (tag === 'h4' || node.classList.contains('doc-h2')) return inner.trim() ? `\n[h2]${inner.trim()}[/h2]\n` : '';
        if (tag === 'blockquote' || node.classList.contains('dos-quote')) return inner.trim() ? `\n[quote]${inner.trim()}[/quote]\n` : '';

        if (node.classList.contains('doc-note')) {
            const textBox = node.querySelector('.doc-note-text');
            const txt = textBox ? Array.from(textBox.childNodes).map(walk).join('').trim() : inner.trim();
            return txt ? `\n[note]${txt}[/note]\n` : '';
        }

        if (tag === 'ul') {
            const lis = Array.from(node.querySelectorAll(':scope > li'))
                .map(li => Array.from(li.childNodes).map(walk).join('').trim())
                .filter(Boolean);
            return lis.length ? `\n[list]${lis.map(x => `[*]${x}`).join('\n')}[/list]\n` : '';
        }

        if (tag === 'ol') {
            const lis = Array.from(node.querySelectorAll(':scope > li'))
                .map(li => Array.from(li.childNodes).map(walk).join('').trim())
                .filter(Boolean);
            return lis.length ? `\n[olist]${lis.map(x => `[*]${x}`).join('\n')}[/olist]\n` : '';
        }

        const alignAttr = node.getAttribute('data-align');
        if (alignAttr && (alignAttr === 'center' || alignAttr === 'right')) {
            return inner.trim() ? `\n[align=${alignAttr}]${inner.trim()}[/align]\n` : '';
        }

        if (tag === 'div' || tag === 'p') return inner ? `${inner}\n` : '\n';
        return inner;
    };

    return Array.from(rootEl.childNodes)
        .map(walk)
        .join('')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

// Mount full archival WYSIWYG editor
function mountRichEditor(container, opts = {}) {
    if (!container) return null;

    const uid = 'ed-' + Math.random().toString(36).slice(2, 8);
    let selectedImg = null;
    let isExpanded = false;

    container.innerHTML = `
        <div class="wys-shell" id="${uid}-shell">
            <div class="wys-toolbar" role="toolbar" aria-label="Document formatting tools">
                <div class="wys-grp">
                    <button type="button" class="wys-btn" data-cmd="undo" title="Undo (Ctrl+Z)">Undo</button>
                    <button type="button" class="wys-btn" data-cmd="redo" title="Redo (Ctrl+Y)">Redo</button>
                    <button type="button" class="wys-btn" data-cmd="clear" title="Clear formatting">Clear</button>
                </div>
                <div class="wys-grp">
                    <button type="button" class="wys-btn" data-cmd="h1" title="Section Heading">H1</button>
                    <button type="button" class="wys-btn" data-cmd="h2" title="Subheading">H2</button>
                </div>
                <div class="wys-grp">
                    <button type="button" class="wys-btn" data-cmd="bold" title="Bold (Ctrl+B)"><strong>B</strong></button>
                    <button type="button" class="wys-btn" data-cmd="italic" title="Italic (Ctrl+I)"><em>I</em></button>
                    <button type="button" class="wys-btn" data-cmd="underline" title="Underline (Ctrl+U)"><u>U</u></button>
                    <button type="button" class="wys-btn" data-cmd="strike" title="Strikethrough"><s>S</s></button>
                </div>
                <div class="wys-grp">
                    <button type="button" class="wys-btn" data-cmd="align-left" title="Align left">Left</button>
                    <button type="button" class="wys-btn" data-cmd="align-center" title="Align center">Center</button>
                    <button type="button" class="wys-btn" data-cmd="align-right" title="Align right">Right</button>
                    <button type="button" class="wys-btn" data-cmd="list" title="Bullet list">List</button>
                    <button type="button" class="wys-btn" data-cmd="olist" title="Numbered list">1.</button>
                </div>
                <div class="wys-grp">
                    <button type="button" class="wys-btn" data-cmd="quote" title="Quote block">Quote</button>
                    <button type="button" class="wys-btn" data-cmd="redact" title="Redact text">Redact</button>
                    <button type="button" class="wys-btn" data-cmd="note" title="Archivist note">Note</button>
                    <button type="button" class="wys-btn" data-cmd="stamp" title="Inline stamp">Stamp</button>
                    <button type="button" class="wys-btn" data-cmd="addendum" title="Collapsible addendum">Addendum</button>
                    <button type="button" class="wys-btn" data-cmd="spec" title="Key-Value spec table">Spec</button>
                    <button type="button" class="wys-btn" data-cmd="log" title="Transcript dialogue line">Transcript</button>
                    <button type="button" class="wys-btn" data-cmd="sig" title="Filing signature">Signature</button>
                    <button type="button" class="wys-btn" data-cmd="hr" title="Divider line">Line</button>
                </div>
                <div class="wys-grp">
                    <button type="button" class="wys-btn" data-cmd="ref" title="Insert dossier or archive link">+ Ref</button>
                    <label class="wys-btn" title="Insert image">
                        + Image
                        <input type="file" accept="image/*" class="wys-file-img" style="display:none;">
                    </label>
                    <label class="wys-btn" title="Insert audio">
                        + Audio
                        <input type="file" accept="audio/*" class="wys-file-audio" style="display:none;">
                    </label>
                </div>
                <div class="wys-grp" style="margin-left:auto;">
                    <button type="button" class="wys-btn" data-cmd="expand" title="Expand editor">Expand</button>
                </div>
            </div>

            <!-- Inline Reference Picker Popover -->
            <div class="wys-ref-bar hidden" aria-label="Insert cross-reference">
                <span class="mono" style="font-size:10px;color:var(--ink-secondary);">Link record:</span>
                <select class="os-select hr-mini-sel wys-ref-select" aria-label="Select dossier or archive"></select>
                <button type="button" class="wys-btn is-active wys-ref-insert">Insert</button>
                <button type="button" class="wys-btn wys-ref-close">Close</button>
            </div>

            <!-- Selected Image Controls -->
            <div class="wys-img-bar hidden" aria-label="Selected image controls">
                <span class="mono" style="font-size:10px;color:var(--ink-secondary);">Image:</span>
                <button type="button" class="wys-btn" data-img-align="left">Left</button>
                <button type="button" class="wys-btn" data-img-align="center">Center</button>
                <button type="button" class="wys-btn" data-img-align="right">Right</button>
                <span class="wys-sep"></span>
                <button type="button" class="wys-btn" data-img-w="35">35%</button>
                <button type="button" class="wys-btn" data-img-w="55">55%</button>
                <button type="button" class="wys-btn" data-img-w="75">75%</button>
                <button type="button" class="wys-btn" data-img-w="100">100%</button>
                <span class="wys-sep"></span>
                <button type="button" class="wys-btn is-danger" data-img-del="1">Remove</button>
            </div>

            <div class="wys-paper-wrap">
                <div class="wys-surface kraft-body" contenteditable="true" spellcheck="true" data-placeholder="${escapeHtml(opts.placeholder || 'Start typing archival record...')}"></div>
            </div>
        </div>
    `;

    const shell = container.querySelector('.wys-shell');
    const surface = container.querySelector('.wys-surface');
    const imgBar = container.querySelector('.wys-img-bar');
    const refBar = container.querySelector('.wys-ref-bar');
    const refSelect = container.querySelector('.wys-ref-select');
    const imgInput = container.querySelector('.wys-file-img');
    const audioInput = container.querySelector('.wys-file-audio');
    const expandBtn = container.querySelector('[data-cmd="expand"]');

    const emitChange = () => {
        if (typeof opts.onChange === 'function') {
            opts.onChange(serializeEditorToTags(surface));
        }
    };

    const setRaw = (rawText, mediaMap = null) => {
        surface.innerHTML = parseLogText(rawText || '', mediaMap, true);
        initCustomAudioPlayers(surface);
    };

    setRaw(opts.initialRaw || '', opts.mediaMap || null);

    const selectImage = img => {
        surface.querySelectorAll('img.is-editing').forEach(el => el.classList.remove('is-editing'));
        selectedImg = img;
        if (!img) {
            imgBar.classList.add('hidden');
            return;
        }
        img.classList.add('is-editing');
        imgBar.classList.remove('hidden');
        const curAlign = img.getAttribute('data-align') || 'center';
        const curW = img.getAttribute('data-width') || '100';
        imgBar.querySelectorAll('[data-img-align]').forEach(b => b.classList.toggle('is-active', b.dataset.imgAlign === curAlign));
        imgBar.querySelectorAll('[data-img-w]').forEach(b => b.classList.toggle('is-active', b.dataset.imgW === curW));
    };

    surface.addEventListener('click', e => {
        const img = e.target.closest('img.dos-inline-img');
        if (img) {
            e.preventDefault();
            e.stopPropagation();
            selectImage(img);
        } else {
            selectImage(null);
        }
    });

    surface.addEventListener('input', emitChange);
    surface.addEventListener('paste', e => {
        e.preventDefault();
        const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
        document.execCommand('insertText', false, plain);
    });

    const insertNodeAtCaret = node => {
        surface.focus();
        const sel = window.getSelection();
        if (sel && sel.rangeCount && surface.contains(sel.anchorNode)) {
            const range = sel.getRangeAt(0);
            range.deleteContents();
            range.insertNode(node);
            range.setStartAfter(node);
            range.collapse(true);
            sel.removeAllRanges();
            sel.addRange(range);
        } else {
            surface.appendChild(node);
        }
        emitChange();
    };

    const wrapSelectionNode = (tagName, className, fallbackText) => {
        surface.focus();
        const sel = window.getSelection();
        const text = (sel && sel.rangeCount && surface.contains(sel.anchorNode) && sel.toString())
            ? sel.toString()
            : fallbackText;
        const el = document.createElement(tagName);
        if (className) el.className = className;
        el.textContent = text;
        insertNodeAtCaret(el);
        return el;
    };

    const openRefPicker = () => {
        const options = [];
        if (Array.isArray(dossiers)) {
            dossiers.forEach(d => options.push({ code: d.id, label: `Dossier: ${d.id} (${d.name || 'Unnamed'})` }));
        }
        if (Array.isArray(lore_chapters)) {
            lore_chapters.forEach(doc => options.push({ code: doc.id, label: `Archive: ${doc.id} (${doc.title || 'Untitled'})` }));
        }
        refSelect.innerHTML = options.length
            ? options.map(o => `<option value="${escapeHtml(o.code)}">${escapeHtml(o.label)}</option>`).join('')
            : '<option value="">No records loaded</option>';
        refBar.classList.remove('hidden');
        refSelect.focus();
    };

    shell.querySelector('.wys-ref-insert')?.addEventListener('click', () => {
        const code = refSelect.value;
        refBar.classList.add('hidden');
        if (!code) return;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'doc-ref';
        btn.contentEditable = 'false';
        btn.setAttribute('data-ref', code);
        btn.textContent = `REF: ${code}`;
        insertNodeAtCaret(btn);
    });

    shell.querySelector('.wys-ref-close')?.addEventListener('click', () => refBar.classList.add('hidden'));

    shell.querySelectorAll('[data-cmd]').forEach(btn => {
        btn.addEventListener('mousedown', e => e.preventDefault());
        btn.addEventListener('click', () => {
            const cmd = btn.dataset.cmd;
            safePlaySound('toggle');

            if (cmd === 'expand') {
                isExpanded = !isExpanded;
                shell.classList.toggle('is-expanded', isExpanded);
                if (expandBtn) expandBtn.textContent = isExpanded ? 'Collapse' : 'Expand';
                return;
            }
            if (cmd === 'undo') { document.execCommand('undo'); emitChange(); return; }
            if (cmd === 'redo') { document.execCommand('redo'); emitChange(); return; }
            if (cmd === 'clear') {
                document.execCommand('removeFormat');
                const sel = window.getSelection();
                if (sel && sel.rangeCount && surface.contains(sel.anchorNode)) {
                    const block = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
                    const special = block && block.closest('h3,h4,blockquote,.dos-redact,.doc-inline-stamp,.doc-align-center,.doc-align-right');
                    if (special && surface.contains(special)) {
                        const p = document.createElement('div');
                        p.textContent = special.textContent;
                        special.replaceWith(p);
                    }
                }
                emitChange();
                return;
            }
            if (cmd === 'bold') { document.execCommand('bold'); emitChange(); return; }
            if (cmd === 'italic') { document.execCommand('italic'); emitChange(); return; }
            if (cmd === 'underline') { document.execCommand('underline'); emitChange(); return; }
            if (cmd === 'strike') { document.execCommand('strikeThrough'); emitChange(); return; }
            if (cmd === 'list') { document.execCommand('insertUnorderedList'); emitChange(); return; }
            if (cmd === 'olist') { document.execCommand('insertOrderedList'); emitChange(); return; }
            if (cmd === 'h1') { wrapSelectionNode('h3', 'doc-h1', 'Section Heading'); return; }
            if (cmd === 'h2') { wrapSelectionNode('h4', 'doc-h2', 'Subheading'); return; }
            if (cmd === 'quote') { wrapSelectionNode('blockquote', 'dos-quote', 'Quoted transcript line'); return; }
            if (cmd === 'redact') { wrapSelectionNode('span', 'dos-redact', 'classified'); return; }
            if (cmd === 'stamp') { wrapSelectionNode('span', 'doc-inline-stamp', 'CLASSIFIED'); return; }
            if (cmd === 'ref') { openRefPicker(); return; }
            if (cmd === 'hr') {
                const hr = document.createElement('hr');
                hr.className = 'doc-hr';
                insertNodeAtCaret(hr);
                return;
            }
            if (cmd === 'note') {
                const box = document.createElement('div');
                box.className = 'doc-note';
                box.innerHTML = '<span class="doc-note-tag" contenteditable="false">ARCHIVIST NOTE</span><div class="doc-note-text">Archivist remark...</div>';
                insertNodeAtCaret(box);
                return;
            }
            if (cmd === 'addendum') {
                const det = document.createElement('details');
                det.className = 'doc-addendum';
                det.open = true;
                det.innerHTML = '<summary class="doc-addendum-sum">Addendum A: Attached Log</summary><div class="doc-addendum-body">Addendum details...</div>';
                insertNodeAtCaret(det);
                return;
            }
            if (cmd === 'spec') {
                const tbl = document.createElement('table');
                tbl.className = 'doc-spec';
                tbl.innerHTML = '<tbody><tr><td class="doc-spec-k">Equipment</td><td class="doc-spec-v">Standard Fixer Gear</td></tr><tr><td class="doc-spec-k">Augments</td><td class="doc-spec-v">None recorded</td></tr></tbody>';
                insertNodeAtCaret(tbl);
                return;
            }
            if (cmd === 'log') {
                const line = document.createElement('div');
                line.className = 'doc-log';
                line.innerHTML = '<span class="doc-log-who">INTERVIEWER</span><span class="doc-log-say">State your name and district for the record.</span>';
                insertNodeAtCaret(line);
                return;
            }
            if (cmd === 'sig') {
                const who = (typeof authProfile !== 'undefined' && authProfile && authProfile.callsign) ? authProfile.callsign : 'OPERATIVE';
                const when = typeof formatMoscowDateTime === 'function' ? formatMoscowDateTime().slice(0, 10) : '';
                const sig = document.createElement('div');
                sig.className = 'doc-sig';
                sig.textContent = `Filed by ${who}${when ? ` · ${when}` : ''}`;
                insertNodeAtCaret(sig);
                return;
            }
            if (cmd === 'align-left' || cmd === 'align-center' || cmd === 'align-right') {
                const dir = cmd.replace('align-', '');
                const div = wrapSelectionNode('div', `doc-align-${dir}`, 'Aligned paragraph');
                div.setAttribute('data-align', dir);
            }
        });
    });

    imgBar.querySelectorAll('[data-img-align]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!selectedImg) return;
            const align = btn.dataset.imgAlign;
            selectedImg.classList.remove('is-left', 'is-center', 'is-right');
            selectedImg.classList.add(`is-${align}`);
            selectedImg.setAttribute('data-align', align);
            selectImage(selectedImg);
            emitChange();
        });
    });

    imgBar.querySelectorAll('[data-img-w]').forEach(btn => {
        btn.addEventListener('click', () => {
            if (!selectedImg) return;
            const w = btn.dataset.imgW;
            selectedImg.style.width = `${w}%`;
            selectedImg.setAttribute('data-width', w);
            selectImage(selectedImg);
            emitChange();
        });
    });

    imgBar.querySelector('[data-img-del]')?.addEventListener('click', () => {
        if (!selectedImg) return;
        selectedImg.remove();
        selectImage(null);
        emitChange();
    });

    imgInput?.addEventListener('change', async e => {
        const f = e.target.files?.[0];
        if (!f || typeof opts.onAttachImage !== 'function') return;
        const item = await opts.onAttachImage(f);
        if (item && item.previewUrl) {
            const img = document.createElement('img');
            img.className = 'dos-inline-img is-center';
            img.style.width = '60%';
            img.src = item.previewUrl;
            img.alt = item.name;
            img.setAttribute('data-media-name', item.name);
            img.setAttribute('data-align', 'center');
            img.setAttribute('data-width', '60');
            insertNodeAtCaret(img);
            selectImage(img);
        }
        e.target.value = '';
    });

    audioInput?.addEventListener('change', async e => {
        const f = e.target.files?.[0];
        if (!f || typeof opts.onAttachAudio !== 'function') return;
        const item = await opts.onAttachAudio(f);
        if (item && item.previewUrl) {
            const wrap = document.createElement('div');
            wrap.innerHTML = renderCustomAudioPlayer(item.previewUrl, item.name, item.name);
            const mod = wrap.firstElementChild;
            if (mod) {
                insertNodeAtCaret(mod);
                initCustomAudioPlayers(surface);
            }
        }
        e.target.value = '';
    });

    return {
        getValue: () => serializeEditorToTags(surface),
        setValue: (raw, map) => setRaw(raw, map),
        focus: () => surface.focus()
    };
}
