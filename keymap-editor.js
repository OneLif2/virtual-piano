/* Interactive 84-key Logitech MX Mechanical Mini (exact 6-row 75% ANSI) drag-and-drop keymap editor.
   Adds a dedicated "鍵位自訂" tab inside #studioDrawer (.tools-panel),
   supports dragging physical keys onto #keybed piano keys (plus click-to-assign),
   dual live highlighting (keyboard layout + piano keys), Chrome Keyboard Lock API for F1–F12 (incl. F11),
   and persists saved layouts in localStorage (global or per-song) + JSON export/import. */
(() => {
  'use strict';

  const STORAGE_KEY = 'nocturne.customKeymap.v1';
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FN_LOCK_CODES = ['F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12'];
  const midiName = (m) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

  // Exact 6-row, 84-key Logitech MX Mechanical Mini (75% ANSI, 16.00u = 64 grid tracks per row).
  // Key counts per row: 16 + 15 + 15 + 14 + 14 + 10 = 84 physical keys.
  const MX_MINI_ROWS = [
    // Row 1: 16 × 1u = 16u
    [
      { code: 'Escape', label: 'Esc', display: 'esc', w: 1, system: true, sub: '離開', tone: 'dark' },
      { code: 'F1', label: 'F1', w: 1, fnKey: true },
      { code: 'F2', label: 'F2', w: 1, fnKey: true },
      { code: 'F3', label: 'F3', w: 1, fnKey: true },
      { code: 'F4', label: 'F4', w: 1, fnKey: true },
      { code: 'F5', label: 'F5', w: 1, fnKey: true, tone: 'dark' },
      { code: 'F6', label: 'F6', w: 1, fnKey: true, tone: 'dark' },
      { code: 'F7', label: 'F7', w: 1, fnKey: true, tone: 'dark' },
      { code: 'F8', label: 'F8', w: 1, fnKey: true, tone: 'dark' },
      { code: 'F9', label: 'F9', w: 1, fnKey: true },
      { code: 'F10', label: 'F10', w: 1, fnKey: true },
      { code: 'F11', label: 'F11', w: 1, fnKey: true },
      { code: 'F12', label: 'F12', w: 1, fnKey: true },
      { code: 'AudioVolumeDown', label: 'Vol-', display: '🔉', w: 1, system: true, sub: '硬體', tone: 'dark' },
      { code: 'AudioVolumeUp', label: 'Vol+', display: '🔊', w: 1, system: true, sub: '硬體', tone: 'dark' },
      { code: 'Delete', label: 'Del', display: 'del', w: 1, tone: 'dark' }
    ],
    // Row 2: 13 × 1u + 2u + 1u = 16u
    [
      { code: 'Backquote', label: '`', w: 1, tone: 'dark' },
      { code: 'Digit1', label: '1', w: 1 },
      { code: 'Digit2', label: '2', w: 1 },
      { code: 'Digit3', label: '3', w: 1 },
      { code: 'Digit4', label: '4', w: 1 },
      { code: 'Digit5', label: '5', w: 1 },
      { code: 'Digit6', label: '6', w: 1 },
      { code: 'Digit7', label: '7', w: 1 },
      { code: 'Digit8', label: '8', w: 1 },
      { code: 'Digit9', label: '9', w: 1 },
      { code: 'Digit0', label: '0', w: 1 },
      { code: 'Minus', label: '-', w: 1 },
      { code: 'Equal', label: '=', w: 1 },
      { code: 'Backspace', label: '⌫', display: 'back', w: 2, tone: 'dark' },
      { code: 'Home', label: 'Home', display: 'home', w: 1, tone: 'dark' }
    ],
    // Row 3: 1.5u + 12 × 1u + 1.5u + 1u = 16u
    [
      { code: 'Tab', label: '⇥', display: 'tab', w: 1.5, tone: 'dark' },
      { code: 'KeyQ', label: 'Q', w: 1 },
      { code: 'KeyW', label: 'W', w: 1 },
      { code: 'KeyE', label: 'E', w: 1 },
      { code: 'KeyR', label: 'R', w: 1 },
      { code: 'KeyT', label: 'T', w: 1 },
      { code: 'KeyY', label: 'Y', w: 1 },
      { code: 'KeyU', label: 'U', w: 1 },
      { code: 'KeyI', label: 'I', w: 1 },
      { code: 'KeyO', label: 'O', w: 1 },
      { code: 'KeyP', label: 'P', w: 1 },
      { code: 'BracketLeft', label: '[', w: 1 },
      { code: 'BracketRight', label: ']', w: 1 },
      { code: 'Backslash', label: '\\', w: 1.5, tone: 'dark' },
      { code: 'End', label: 'End', display: 'end', w: 1, tone: 'dark' }
    ],
    // Row 4: 1.75u + 11 × 1u + 2.25u + 1u = 16u
    [
      { code: 'CapsLock', label: 'CL', display: 'caps', w: 1.75, tone: 'dark' },
      { code: 'KeyA', label: 'A', w: 1 },
      { code: 'KeyS', label: 'S', w: 1 },
      { code: 'KeyD', label: 'D', w: 1 },
      { code: 'KeyF', label: 'F', w: 1 },
      { code: 'KeyG', label: 'G', w: 1 },
      { code: 'KeyH', label: 'H', w: 1 },
      { code: 'KeyJ', label: 'J', w: 1 },
      { code: 'KeyK', label: 'K', w: 1 },
      { code: 'KeyL', label: 'L', w: 1 },
      { code: 'Semicolon', label: ';', w: 1 },
      { code: 'Quote', label: "'", w: 1 },
      { code: 'Enter', label: '↵', display: 'enter', w: 2.25, tone: 'dark' },
      { code: 'PageUp', label: 'Pg↑', display: 'pg up', w: 1, tone: 'dark' }
    ],
    // Row 5: 2.25u + 10 × 1u + 1.75u + 1u + 1u = 16u
    [
      { code: 'ShiftLeft', label: '⇧', display: 'shift', w: 2.25, tone: 'dark' },
      { code: 'KeyZ', label: 'Z', w: 1 },
      { code: 'KeyX', label: 'X', w: 1 },
      { code: 'KeyC', label: 'C', w: 1 },
      { code: 'KeyV', label: 'V', w: 1 },
      { code: 'KeyB', label: 'B', w: 1 },
      { code: 'KeyN', label: 'N', w: 1 },
      { code: 'KeyM', label: 'M', w: 1 },
      { code: 'Comma', label: ',', w: 1 },
      { code: 'Period', label: '.', w: 1 },
      { code: 'Slash', label: '/', w: 1 },
      { code: 'ShiftRight', label: '⇧', display: 'shift', w: 1.75, tone: 'dark' },
      { code: 'ArrowUp', label: '↑', w: 1 },
      { code: 'PageDown', label: 'Pg↓', display: 'pg dn', w: 1, tone: 'dark' }
    ],
    // Row 6: 3 × 1.25u + 6.25u + 6 × 1u = 16u
    [
      { code: 'ControlLeft', label: 'Ctrl', display: 'ctrl', w: 1.25, system: true, sub: '系統', tone: 'dark' },
      { code: 'MetaLeft', label: 'Win', display: 'start', w: 1.25, system: true, sub: '系統', tone: 'dark' },
      { code: 'AltLeft', label: 'Alt', display: 'alt', w: 1.25, system: true, sub: '系統', tone: 'dark' },
      { code: 'Space', label: 'Space', display: 'space', w: 6.25, system: true, sub: '延音踏板', tone: 'dark' },
      { code: 'AltRight', label: 'Alt', display: 'alt', w: 1, system: true, sub: '系統', tone: 'dark' },
      { code: 'Fn', label: 'Fn', display: 'fn', w: 1, system: true, sub: '硬體', tone: 'dark' },
      { code: 'ControlRight', label: 'Ctrl', display: 'ctrl', w: 1, system: true, sub: '系統', tone: 'dark' },
      { code: 'ArrowLeft', label: '←', w: 1 },
      { code: 'ArrowDown', label: '↓', w: 1 },
      { code: 'ArrowRight', label: '→', w: 1 }
    ]
  ];

  const KEY_META = new Map();
  for (const row of MX_MINI_ROWS) {
    for (const k of row) KEY_META.set(k.code, k);
  }

  function readStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { version: 1, global: null, bySong: {} };
      const parsed = JSON.parse(raw);
      return {
        version: 1,
        global: Array.isArray(parsed?.global) ? parsed.global : null,
        bySong: parsed?.bySong && typeof parsed.bySong === 'object' ? parsed.bySong : {}
      };
    } catch (_) {
      return { version: 1, global: null, bySong: {} };
    }
  }

  function writeStore(store) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
      return true;
    } catch (_) {
      return false;
    }
  }

  function sanitizeEntries(list) {
    if (!Array.isArray(list)) return [];
    const seenCode = new Set();
    const seenPitch = new Set();
    const out = [];
    for (const item of list) {
      const pitch = Number(item?.pitch);
      const code = String(item?.code || '').trim();
      const meta = KEY_META.get(code);
      if (meta?.system) continue;
      const label = String(item?.label || meta?.label || code).trim();
      if (!Number.isInteger(pitch) || pitch < 21 || pitch > 108 || !code || seenCode.has(code) || seenPitch.has(pitch)) continue;
      seenCode.add(code);
      seenPitch.add(pitch);
      out.push({ pitch, code, label });
    }
    return out.sort((a, b) => a.pitch - b.pitch);
  }

  function applySaved(baseEntries, songId) {
    const store = readStore();
    const saved = (songId && Array.isArray(store.bySong[songId]) ? store.bySong[songId] : null) || store.global;
    if (!saved || !saved.length) return baseEntries;
    return sanitizeEntries(saved);
  }

  // Runtime editor state
  let activeTab = 'general';
  let selectedKey = null; // { code, label }
  let draggingKey = null;
  let dirty = false;
  let savedLiveMode = false; // True right after Save: clicking keys highlights both board & piano cleanly
  let highlightedCode = null;
  let highlightedMidi = null;
  let fnLockActive = false;
  let uiRefs = null;
  const pressedCodes = new Set();

  function host() {
    return window.NocturneKeymapHost || null;
  }

  function updateFnLockUI() {
    const btn = uiRefs?.lockF11Btn;
    if (!btn) return;
    btn.setAttribute('aria-pressed', String(fnLockActive));
    btn.dataset.locked = String(fnLockActive);
    btn.textContent = fnLockActive ? '🔓 解除 F11 鎖定' : '🔒 鎖定 F11（全螢幕）';
    document.documentElement.dataset.fnKeyLocked = String(fnLockActive);
  }

  async function toggleFnKeyLock() {
    if (fnLockActive) {
      try { navigator.keyboard?.unlock?.(); } catch (_) {}
      fnLockActive = false;
      if (document.fullscreenElement) {
        try { await document.exitFullscreen(); } catch (_) {}
      }
      updateFnLockUI();
      setStatus('已解除 F11／功能鍵鎖定並離開全螢幕。', 'info');
      return false;
    }

    if (!document.documentElement.requestFullscreen) {
      setStatus('此瀏覽器不支援全螢幕 API，無法鎖定 F11。', 'error');
      return false;
    }

    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      }
      if (typeof navigator.keyboard?.lock === 'function') {
        await navigator.keyboard.lock(FN_LOCK_CODES);
        fnLockActive = true;
        updateFnLockUI();
        setStatus(
          '已啟用 Chrome 全螢幕鍵盤鎖定！F1–F12（含 F11）已停用瀏覽器全螢幕捷徑，可直接當鋼琴鍵（按 Esc 可離開全螢幕；MX Mini 請先按 Fn+Esc 開啟 FnLock）。',
          'ok'
        );
        return true;
      }
      fnLockActive = false;
      updateFnLockUI();
      setStatus(
        '已進入全螢幕，但此瀏覽器不支援 Keyboard Lock API（請使用桌面版 Chrome 或 Edge 才能攔截 F11）。',
        'warn'
      );
      return false;
    } catch (err) {
      fnLockActive = false;
      updateFnLockUI();
      setStatus('無法啟用 F11 鎖定：' + (err?.message || err), 'error');
      return false;
    }
  }

  function applyLiveHighlights() {
    const entries = host()?.getEntries() || [];
    const byCode = new Map(entries.map((e) => [e.code, e.pitch]));
    const byMidi = new Map(entries.map((e) => [e.pitch, e.code]));
    const activeCodes = new Set(pressedCodes);
    const activeMidis = new Set();

    if (highlightedCode) activeCodes.add(highlightedCode);
    if (selectedKey?.code) activeCodes.add(selectedKey.code);
    for (const c of activeCodes) {
      if (byCode.has(c)) activeMidis.add(byCode.get(c));
    }
    if (Number.isInteger(highlightedMidi)) {
      activeMidis.add(highlightedMidi);
      if (byMidi.has(highlightedMidi)) activeCodes.add(byMidi.get(highlightedMidi));
    }

    if (uiRefs?.grid) {
      uiRefs.grid.querySelectorAll('.km-key').forEach((el) => {
        const on = activeCodes.has(el.dataset.code);
        el.classList.toggle('km-live-active', on);
      });
    }
    const keybed = document.getElementById('keybed');
    if (keybed) {
      keybed.querySelectorAll('.key[data-midi]').forEach((el) => {
        const on = activeMidis.has(Number(el.dataset.midi));
        el.classList.toggle('km-live-active', on);
      });
    }
  }

  function clearLiveHighlights() {
    highlightedCode = null;
    highlightedMidi = null;
    pressedCodes.clear();
    applyLiveHighlights();
  }

  function highlightPairByCode(code, scrollPiano = true) {
    highlightedCode = code || null;
    highlightedMidi = null;
    applyLiveHighlights();
    if (scrollPiano && code && host()) {
      const match = host().getEntries().find((e) => e.code === code);
      if (match) {
        const keyEl = document.querySelector(`#keybed .key[data-midi="${match.pitch}"]`);
        keyEl?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest', inline: 'nearest' });
      }
    }
  }

  function highlightPairByMidi(midi) {
    highlightedMidi = Number.isInteger(midi) ? midi : null;
    highlightedCode = null;
    applyLiveHighlights();
  }

  function currentScope() {
    return uiRefs?.scope?.value || 'global';
  }

  function setStatus(msg, tone = 'info') {
    if (!uiRefs?.status) return;
    uiRefs.status.textContent = msg;
    uiRefs.status.dataset.tone = tone;
  }

  function renderKeyboardGrid() {
    if (!uiRefs?.grid || !host()) return;
    const entries = host().getEntries();
    const byCode = new Map(entries.map((e) => [e.code, e]));
    uiRefs.grid.replaceChildren();

    for (const row of MX_MINI_ROWS) {
      const rowEl = document.createElement('div');
      rowEl.className = 'km-row';
      for (const spec of row) {
        const isSystem = !!spec.system;
        const bound = !isSystem ? byCode.get(spec.code) : null;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'km-key';
        btn.draggable = !isSystem;
        btn.dataset.code = spec.code;
        btn.dataset.bound = String(!!bound);
        if (isSystem) btn.dataset.system = 'true';
        if (spec.tone === 'dark') btn.dataset.tone = 'dark';
        if (spec.fnKey) btn.dataset.fn = 'true';
        if (selectedKey?.code === spec.code) btn.dataset.selected = 'true';
        // Exact 64-column sub-unit grid span (1u = 4 tracks, 1.25u = 5, 1.5u = 6, 1.75u = 7, 2u = 8, 2.25u = 9, 6.25u = 25).
        btn.style.gridColumn = `span ${Math.round(spec.w * 4)}`;

        if (isSystem) {
          btn.title = `${spec.display || spec.label}（${spec.sub || '系統鍵'} · 固定保留，不可綁定為單音琴鍵）`;
        } else if (spec.code === 'F11') {
          btn.title = bound
            ? `F11 → ${midiName(bound.pitch)}（Chrome 請按上方「🔒 鎖定 F11（全螢幕）」才能停用全螢幕捷徑；MX Mini 請按 Fn+Esc 開啟 FnLock）`
            : 'F11（可拖曳綁定 · Chrome 需按上方「🔒 鎖定 F11（全螢幕）」才能避免觸發全螢幕；MX Mini 需 Fn+Esc 開啟 FnLock）';
        } else if (spec.fnKey) {
          btn.title = bound
            ? `${spec.label} → ${midiName(bound.pitch)}（拖到下方鋼琴鍵可改綁；MX Mini 請按 Fn+Esc 開啟 FnLock）`
            : `${spec.label}（未綁定 · 拖到下方鋼琴鍵即可綁定；MX Mini 請按 Fn+Esc 開啟 FnLock）`;
        } else {
          btn.title = bound
            ? `${spec.display || spec.label} → ${midiName(bound.pitch)}（拖到下方鋼琴鍵可改綁；右鍵可解除）`
            : `${spec.display || spec.label}（未綁定 · 拖到下方鋼琴鍵即可綁定）`;
        }

        const cap = document.createElement('span');
        cap.className = 'km-cap';
        cap.textContent = spec.display || spec.label;
        const note = document.createElement('span');
        note.className = 'km-note';
        note.textContent = isSystem ? (spec.sub || '') : (bound ? midiName(bound.pitch) : '—');
        btn.append(cap, note);

        if (isSystem) {
          btn.addEventListener('click', () => {
            setStatus(
              spec.code === 'Space'
                ? 'Space 空白鍵固定為延音踏板（Sustain），保留給演奏踏板使用。'
                : `「${spec.display || spec.label}」為系統／硬體功能鍵，保留給鍵盤與系統使用，不綁定為琴鍵。`,
              'info'
            );
          });
          rowEl.append(btn);
          continue;
        }

        btn.addEventListener('dragstart', (ev) => {
          draggingKey = { code: spec.code, label: spec.label };
          selectedKey = { code: spec.code, label: spec.label };
          btn.dataset.dragging = 'true';
          if (ev.dataTransfer) {
            ev.dataTransfer.effectAllowed = 'copyMove';
            ev.dataTransfer.setData('text/plain', JSON.stringify(draggingKey));
          }
          document.documentElement.dataset.keymapDragging = 'true';
          setStatus(`拖曳中：${spec.display || spec.label} → 放開至下方目標鋼琴鍵`);
        });

        btn.addEventListener('dragend', () => {
          draggingKey = null;
          delete btn.dataset.dragging;
          delete document.documentElement.dataset.keymapDragging;
          clearKeybedDropHighlight();
        });

        btn.addEventListener('click', () => {
          const boundEntry = host()?.getEntries().find((e) => e.code === spec.code) || null;
          if (savedLiveMode && !dirty) {
            selectedKey = null;
            highlightPairByCode(spec.code, true);
            if (boundEntry) {
              setStatus(
                `已高亮對應：「${spec.display || spec.label}」 ↔ 鋼琴鍵 ${midiName(boundEntry.pitch)}` +
                  (spec.code === 'F11' && !fnLockActive ? '（提示：按上方「🔒 鎖定 F11（全螢幕）」即可在 Chrome 使用 F11 彈奏）' : '（拖曳此鍵到其他琴鍵仍可隨時修改）'),
                'ok'
              );
            } else {
              selectedKey = { code: spec.code, label: spec.label };
              setStatus(`「${spec.display || spec.label}」尚未綁定：可直接拖曳到下方鋼琴鍵或點目標鋼琴鍵綁定。`, 'info');
              renderKeyboardGrid();
            }
            return;
          }
          if (selectedKey?.code === spec.code) {
            selectedKey = null;
            highlightedCode = null;
            highlightedMidi = null;
            setStatus('拖曳上方按鍵到下方鋼琴鍵，或先點選一個鍵再點鋼琴鍵。');
          } else {
            selectedKey = { code: spec.code, label: spec.label };
            highlightPairByCode(spec.code, true);
            setStatus(
              boundEntry
                ? `已選取「${spec.display || spec.label}」（目前對應 ${midiName(boundEntry.pitch)}）：點下方鋼琴鍵可改綁，或直接拖放。`
                : `已選取「${spec.display || spec.label}」：請點下方鋼琴鍵完成綁定（或拖放）。`
            );
          }
          renderKeyboardGrid();
        });

        btn.addEventListener('contextmenu', (ev) => {
          ev.preventDefault();
          unbindCode(spec.code);
        });

        rowEl.append(btn);
      }
      uiRefs.grid.append(rowEl);
    }

    if (uiRefs.unbindBtn) {
      uiRefs.unbindBtn.disabled = !selectedKey || !byCode.has(selectedKey.code);
    }
    if (uiRefs.count) {
      const store = readStore();
      const songId = host().getSongId();
      const hasSaved = !!(store.global || (songId && store.bySong[songId]));
      uiRefs.count.textContent = `84 鍵實體比例 · 已綁定 ${entries.length} 鍵` + (dirty ? ' · 未儲存' : hasSaved ? ' · 已套用自訂' : ' · 預設');
    }
    applyLiveHighlights();
  }

  function assignKeyToMidi(code, label, midi) {
    if (!host() || !code || !Number.isInteger(midi) || KEY_META.get(code)?.system) return;
    const entries = host().getEntries().filter((e) => e.code !== code && e.pitch !== midi);
    entries.push({ pitch: midi, code, label: label || KEY_META.get(code)?.label || code });
    entries.sort((a, b) => a.pitch - b.pitch);
    host().setEntries(entries);
    dirty = true;
    savedLiveMode = false;
    selectedKey = null;
    highlightedCode = code;
    highlightedMidi = midi;
    host().refreshUI();
    renderKeyboardGrid();
    const spec = KEY_META.get(code);
    const f11Hint = code === 'F11' && !fnLockActive ? ' · 使用 F11 前請按「🔒 鎖定 F11（全螢幕）」' : '';
    setStatus(`已將「${spec?.display || label}」對應至 ${midiName(midi)}（尚未儲存，請按「儲存配置」${f11Hint}）`, 'warn');
  }

  function unbindCode(code) {
    if (!host() || !code) return;
    const prev = host().getEntries();
    const next = prev.filter((e) => e.code !== code);
    if (next.length === prev.length) return;
    host().setEntries(next);
    dirty = true;
    savedLiveMode = false;
    if (selectedKey?.code === code) selectedKey = null;
    if (highlightedCode === code) highlightedCode = null;
    host().refreshUI();
    renderKeyboardGrid();
    const spec = KEY_META.get(code);
    setStatus(`已解除「${spec?.display || code}」綁定（尚未儲存，請按「儲存配置」）`, 'warn');
  }

  function saveLayout() {
    if (!host()) return;
    const entries = sanitizeEntries(host().getEntries());
    const store = readStore();
    const scope = currentScope();
    const songId = host().getSongId();
    if (scope === 'song' && songId) {
      store.bySong[songId] = entries;
    } else {
      store.global = entries;
      if (songId && store.bySong[songId]) delete store.bySong[songId];
    }
    if (!writeStore(store)) {
      setStatus('瀏覽器拒絕寫入 localStorage，無法儲存。', 'error');
      return;
    }
    dirty = false;
    savedLiveMode = true;
    selectedKey = null;
    renderKeyboardGrid();
    const scopeLabel = scope === 'song' ? `目前歌曲 (${songId})` : '所有歌曲（全域）';
    const hasF11 = entries.some((e) => e.code === 'F11');
    setStatus(
      `已儲存自訂鍵位（${entries.length} 鍵 · ${scopeLabel}）！現在點按或按下任一鍵，鋼琴鍵與鍵盤圖會同步高亮。` +
        (hasF11 && !fnLockActive ? '（偵測到 F11 已綁定：按「🔒 鎖定 F11（全螢幕）」可停用 Chrome 全螢幕）' : ''),
      'ok'
    );
  }

  function resetLayout() {
    if (!host()) return;
    const store = readStore();
    const scope = currentScope();
    const songId = host().getSongId();
    if (scope === 'song' && songId) {
      delete store.bySong[songId];
    } else {
      store.global = null;
      store.bySong = {};
    }
    writeStore(store);
    dirty = false;
    savedLiveMode = false;
    selectedKey = null;
    clearLiveHighlights();
    host().resetToDefaults();
    renderKeyboardGrid();
    setStatus('已還原為預設 84 鍵 MX Mechanical Mini 配置並清除自訂儲存。', 'ok');
  }

  function exportLayout() {
    if (!host()) return;
    const payload = {
      schemaVersion: 1,
      keyboard: 'Logitech MX Mechanical Mini (84-key 6-row ANSI)',
      songId: host().getSongId(),
      exportedAt: new Date().toISOString(),
      entries: sanitizeEntries(host().getEntries())
    };
    const blob = new Blob([JSON.stringify(payload, null, 2) + '\n'], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nocturne-keymap-layout.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    setStatus(`已匯出鍵位設定檔（${payload.entries.length} 鍵）。`, 'ok');
  }

  async function importLayout(file) {
    if (!file || !host()) return;
    try {
      const data = JSON.parse(await file.text());
      const entries = sanitizeEntries(Array.isArray(data) ? data : data?.entries);
      if (!entries.length) throw new Error('檔案中找不到有效的鍵位資料');
      host().setEntries(entries);
      dirty = true;
      host().refreshUI();
      saveLayout();
    } catch (err) {
      setStatus('匯入失敗：' + (err?.message || err), 'error');
    }
  }

  function clearKeybedDropHighlight() {
    document.querySelectorAll('#keybed .key.km-drop-over').forEach((el) => el.classList.remove('km-drop-over'));
  }

  function switchTab(tab) {
    activeTab = tab === 'keymap' ? 'keymap' : 'general';
    if (!uiRefs) return;
    uiRefs.tabGeneral.setAttribute('aria-selected', String(activeTab === 'general'));
    uiRefs.tabKeymap.setAttribute('aria-selected', String(activeTab === 'keymap'));
    uiRefs.paneGeneral.hidden = activeTab !== 'general';
    uiRefs.paneKeymap.hidden = activeTab !== 'keymap';
    uiRefs.panel.dataset.toolsTab = activeTab;
    uiRefs.drawer.dataset.toolsTab = activeTab;
    document.documentElement.dataset.keymapOpen = String(activeTab === 'keymap' && uiRefs.drawer.open);
    if (activeTab === 'keymap') {
      renderKeyboardGrid();
    } else {
      selectedKey = null;
      clearLiveHighlights();
      clearKeybedDropHighlight();
    }
  }

  function bindKeybedDropEvents() {
    const keybed = document.getElementById('keybed');
    if (!keybed) return;

    keybed.addEventListener('dragover', (ev) => {
      if (activeTab !== 'keymap') return;
      const keyEl = ev.target.closest('.key[data-midi]');
      if (!keyEl) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = 'copy';
      if (!keyEl.classList.contains('km-drop-over')) {
        clearKeybedDropHighlight();
        keyEl.classList.add('km-drop-over');
      }
    });

    keybed.addEventListener('dragleave', (ev) => {
      if (!keybed.contains(ev.relatedTarget)) clearKeybedDropHighlight();
    });

    keybed.addEventListener('drop', (ev) => {
      if (activeTab !== 'keymap') return;
      const keyEl = ev.target.closest('.key[data-midi]');
      clearKeybedDropHighlight();
      if (!keyEl) return;
      ev.preventDefault();
      ev.stopPropagation();
      let payload = draggingKey;
      if (!payload && ev.dataTransfer) {
        try { payload = JSON.parse(ev.dataTransfer.getData('text/plain')); } catch (_) {}
      }
      if (!payload?.code) return;
      assignKeyToMidi(payload.code, payload.label, Number(keyEl.dataset.midi));
      draggingKey = null;
      delete document.documentElement.dataset.keymapDragging;
    });

    // Click-to-assign fallback when a key tile is selected; otherwise highlight both piano & board key!
    keybed.addEventListener('pointerdown', (ev) => {
      if (activeTab !== 'keymap' || !uiRefs?.drawer?.open) return;
      const keyEl = ev.target.closest('.key[data-midi]');
      if (!keyEl) return;
      const midi = Number(keyEl.dataset.midi);
      if (selectedKey) {
        ev.preventDefault();
        ev.stopImmediatePropagation();
        assignKeyToMidi(selectedKey.code, selectedKey.label, midi);
        return;
      }
      highlightPairByMidi(midi);
    }, true);

    // Physical keyboard live highlight: never call preventDefault in capture phase
    // so index.html's keydown handler still plays bound notes (including F1–F12).
    window.addEventListener('keydown', (ev) => {
      if (ev.repeat || !uiRefs?.drawer?.open || activeTab !== 'keymap') return;
      if (!KEY_META.has(ev.code)) return;
      pressedCodes.add(ev.code);
      highlightedCode = ev.code;
      highlightedMidi = null;
      applyLiveHighlights();
    }, true);

    window.addEventListener('keyup', (ev) => {
      if (!pressedCodes.has(ev.code)) return;
      pressedCodes.delete(ev.code);
      if (highlightedCode === ev.code && pressedCodes.size === 0) highlightedCode = null;
      applyLiveHighlights();
    }, true);

    document.addEventListener('fullscreenchange', () => {
      if (!document.fullscreenElement && fnLockActive) {
        try { navigator.keyboard?.unlock?.(); } catch (_) {}
        fnLockActive = false;
        updateFnLockUI();
        setStatus('已離開全螢幕，F11／功能鍵鎖定已自動解除。', 'info');
      }
    });

    window.addEventListener('blur', clearLiveHighlights);
  }

  function mountUI() {
    const drawer = document.getElementById('studioDrawer');
    const panel = drawer?.querySelector('.tools-panel');
    const head = panel?.querySelector('.tools-head');
    if (!drawer || !panel || !head || panel.querySelector('.tools-tabs')) return;

    const paneGeneral = document.createElement('div');
    paneGeneral.id = 'toolsPaneGeneral';
    paneGeneral.className = 'tools-pane';
    paneGeneral.setAttribute('role', 'tabpanel');
    paneGeneral.setAttribute('aria-labelledby', 'toolsTabGeneral');
    const existing = [];
    let cur = head.nextSibling;
    while (cur) {
      const nxt = cur.nextSibling;
      existing.push(cur);
      cur = nxt;
    }
    for (const node of existing) paneGeneral.append(node);

    const tabs = document.createElement('div');
    tabs.className = 'tools-tabs';
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', '工具分頁');

    const tabGeneral = document.createElement('button');
    tabGeneral.type = 'button';
    tabGeneral.id = 'toolsTabGeneral';
    tabGeneral.className = 'tools-tab';
    tabGeneral.setAttribute('role', 'tab');
    tabGeneral.setAttribute('aria-controls', 'toolsPaneGeneral');
    tabGeneral.setAttribute('aria-selected', 'true');
    tabGeneral.textContent = '一般設定';

    const tabKeymap = document.createElement('button');
    tabKeymap.type = 'button';
    tabKeymap.id = 'toolsTabKeymap';
    tabKeymap.className = 'tools-tab';
    tabKeymap.setAttribute('role', 'tab');
    tabKeymap.setAttribute('aria-controls', 'toolsPaneKeymap');
    tabKeymap.setAttribute('aria-selected', 'false');
    tabKeymap.textContent = '⌨ 鍵位自訂';

    tabs.append(tabGeneral, tabKeymap);

    const paneKeymap = document.createElement('div');
    paneKeymap.id = 'toolsPaneKeymap';
    paneKeymap.className = 'tools-pane km-pane';
    paneKeymap.setAttribute('role', 'tabpanel');
    paneKeymap.setAttribute('aria-labelledby', 'toolsTabKeymap');
    paneKeymap.hidden = true;

    paneKeymap.innerHTML = `
      <div class="km-toolbar">
        <div class="km-title-group">
          <strong>Logitech MX Mechanical Mini（84 鍵）</strong>
          <span id="kmCount" class="km-count"></span>
        </div>
        <div class="km-actions">
          <label class="km-scope-wrap">範圍
            <select id="kmScope" aria-label="儲存套用範圍">
              <option value="global" selected>所有歌曲</option>
              <option value="song">僅目前歌曲</option>
            </select>
          </label>
          <button type="button" id="kmLockF11" class="km-lock-btn" aria-pressed="false" title="進入全螢幕並呼叫 Chrome Keyboard Lock API，讓 F11 與 F1–F12 不觸發瀏覽器捷徑">🔒 鎖定 F11（全螢幕）</button>
          <button type="button" id="kmUnbind" disabled>解除所選</button>
          <button type="button" id="kmReset">↺ 預設</button>
          <button type="button" id="kmExport" title="匯出 JSON 備份">⬇ 匯出</button>
          <button type="button" id="kmImportBtn" title="從 JSON 匯入">⬆ 匯入</button>
          <input type="file" id="kmImportFile" accept=".json,application/json" hidden>
          <button type="button" id="kmSave" class="primary">💾 儲存配置</button>
        </div>
      </div>
      <p id="kmStatus" class="km-status" role="status" data-tone="info">拖曳下方任一鍵到頁面底部鋼琴鍵（或點按鍵再點琴鍵），完成後按「儲存配置」。使用 F11 請點「🔒 鎖定 F11（全螢幕）」。</p>
      <div id="kmGrid" class="km-grid" aria-label="Logitech MX Mechanical Mini 84 鍵配置圖"></div>
    `;

    panel.append(tabs, paneGeneral, paneKeymap);

    uiRefs = {
      drawer,
      panel,
      tabGeneral,
      tabKeymap,
      paneGeneral,
      paneKeymap,
      grid: paneKeymap.querySelector('#kmGrid'),
      status: paneKeymap.querySelector('#kmStatus'),
      count: paneKeymap.querySelector('#kmCount'),
      scope: paneKeymap.querySelector('#kmScope'),
      lockF11Btn: paneKeymap.querySelector('#kmLockF11'),
      unbindBtn: paneKeymap.querySelector('#kmUnbind'),
      resetBtn: paneKeymap.querySelector('#kmReset'),
      exportBtn: paneKeymap.querySelector('#kmExport'),
      importBtn: paneKeymap.querySelector('#kmImportBtn'),
      importFile: paneKeymap.querySelector('#kmImportFile'),
      saveBtn: paneKeymap.querySelector('#kmSave')
    };

    tabGeneral.onclick = () => switchTab('general');
    tabKeymap.onclick = () => switchTab('keymap');
    uiRefs.lockF11Btn.onclick = toggleFnKeyLock;
    uiRefs.saveBtn.onclick = saveLayout;
    uiRefs.resetBtn.onclick = resetLayout;
    uiRefs.unbindBtn.onclick = () => { if (selectedKey) unbindCode(selectedKey.code); };
    uiRefs.exportBtn.onclick = exportLayout;
    uiRefs.importBtn.onclick = () => uiRefs.importFile.click();
    uiRefs.importFile.onchange = (e) => {
      const f = e.target.files?.[0];
      e.target.value = '';
      if (f) importLayout(f);
    };

    drawer.addEventListener('toggle', () => {
      document.documentElement.dataset.keymapOpen = String(activeTab === 'keymap' && drawer.open);
      if (drawer.open && activeTab === 'keymap') renderKeyboardGrid();
      if (!drawer.open) {
        selectedKey = null;
        clearLiveHighlights();
        clearKeybedDropHighlight();
      }
    });

    bindKeybedDropEvents();
    updateFnLockUI();
    switchTab('general');
    if (host()) {
      const songId = host().getSongId();
      const base = host().getEntries();
      const merged = applySaved(base, songId);
      if (merged !== base) {
        savedLiveMode = true;
        host().setEntries(merged);
        host().refreshUI();
      }
    }
  }

  window.NocturneKeymap = Object.freeze({
    STORAGE_KEY,
    applySaved,
    refresh: () => { if (activeTab === 'keymap') renderKeyboardGrid(); },
    assignKeyToMidi,
    saveLayout,
    resetLayout,
    toggleFnKeyLock,
    isFnKeyLocked: () => fnLockActive,
    openTab: () => {
      const drawer = document.getElementById('studioDrawer');
      if (drawer) drawer.open = true;
      switchTab('keymap');
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountUI, { once: true });
  } else {
    mountUI();
  }
})();
