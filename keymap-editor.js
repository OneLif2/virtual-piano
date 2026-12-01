/* Interactive 84-key Logitech MX Mechanical Mini drag-and-drop keymap editor.
   Adds a dedicated "鍵位自訂" tab inside #studioDrawer (.tools-panel),
   supports dragging physical keys onto #keybed piano keys (plus click-to-assign),
   and persists saved layouts in localStorage (global or per-song) + JSON export/import. */
(() => {
  'use strict';

  const STORAGE_KEY = 'nocturne.customKeymap.v1';
  const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const midiName = (m) => NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1);

  // Physical rows matching Logitech MX Mechanical Mini (84-key 75% ANSI, zero Numpad).
  const MX_MINI_ROWS = [
    [
      { code: 'Backquote', label: '`', w: 1 },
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
      { code: 'Backspace', label: '⌫', w: 1.7 },
      { code: 'Home', label: 'Home', w: 1.15 }
    ],
    [
      { code: 'Tab', label: '⇥', w: 1.4 },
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
      { code: 'Backslash', label: '\\', w: 1.3 },
      { code: 'End', label: 'End', w: 1.15 }
    ],
    [
      { code: 'CapsLock', label: 'CL', w: 1.65 },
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
      { code: 'Enter', label: '↵', w: 1.95 },
      { code: 'PageUp', label: 'Pg↑', w: 1.15 }
    ],
    [
      { code: 'ShiftLeft', label: '⇧', display: 'L⇧', w: 2.1 },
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
      { code: 'ShiftRight', label: '⇧', display: 'R⇧', w: 1.5 },
      { code: 'ArrowUp', label: '↑', w: 1 },
      { code: 'PageDown', label: 'Pg↓', w: 1.15 }
    ],
    [
      { code: 'F4', label: 'F4', w: 1 },
      { code: 'F5', label: 'F5', w: 1 },
      { code: 'F6', label: 'F6', w: 1 },
      { code: 'F7', label: 'F7', w: 1 },
      { code: 'F8', label: 'F8', w: 1 },
      { code: 'F9', label: 'F9', w: 1 },
      { code: 'F10', label: 'F10', w: 1 },
      { code: 'F11', label: 'F11', w: 1 },
      { code: 'F12', label: 'F12', w: 1 },
      { code: 'Delete', label: 'Del', w: 1.2 },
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
      const label = String(item?.label || KEY_META.get(code)?.label || code).trim();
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
  let uiRefs = null;
  const pressedCodes = new Set();

  function host() {
    return window.NocturneKeymapHost || null;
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
        const bound = byCode.get(spec.code);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'km-key';
        btn.draggable = true;
        btn.dataset.code = spec.code;
        btn.dataset.bound = String(!!bound);
        if (selectedKey?.code === spec.code) btn.dataset.selected = 'true';
        btn.style.flex = `${spec.w} 1 0`;
        btn.title = bound
          ? `${spec.display || spec.label} → ${midiName(bound.pitch)}（拖到下方鋼琴鍵可改綁；右鍵可解除）`
          : `${spec.display || spec.label}（未綁定 · 拖到下方鋼琴鍵即可綁定）`;

        const cap = document.createElement('span');
        cap.className = 'km-cap';
        cap.textContent = spec.display || spec.label;
        const note = document.createElement('span');
        note.className = 'km-note';
        note.textContent = bound ? midiName(bound.pitch) : '—';
        btn.append(cap, note);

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
            // After Save: clicking any keyboard button highlights BOTH the board key and its piano key!
            selectedKey = null;
            highlightPairByCode(spec.code, true);
            if (boundEntry) {
              setStatus(`已高亮對應：「${spec.display || spec.label}」 ↔ 鋼琴鍵 ${midiName(boundEntry.pitch)}（拖曳此鍵到其他琴鍵仍可隨時修改）`, 'ok');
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
      uiRefs.count.textContent = `已綁定 ${entries.length} 鍵` + (dirty ? ' · 未儲存' : hasSaved ? ' · 已套用自訂配置' : ' · 預設配置');
    }
    applyLiveHighlights();
  }

  function assignKeyToMidi(code, label, midi) {
    if (!host() || !code || !Number.isInteger(midi)) return;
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
    setStatus(`已將「${spec?.display || label}」對應至 ${midiName(midi)}（尚未儲存，請按「儲存配置」）`, 'warn');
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
    setStatus(`已儲存自訂鍵位（${entries.length} 鍵 · ${scopeLabel}）！現在點按或按下任一按鍵，鋼琴鍵與鍵盤圖會同步高亮。`, 'ok');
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
      keyboard: 'Logitech MX Mechanical Mini (84-key)',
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
      // Automatically show 88 keys if user wants full drag range? Keep current view, user can switch 34/61/88 freely.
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
      // Highlight both clicked piano key AND its corresponding key on the 84-key board!
      highlightPairByMidi(midi);
    }, true);

    // Physical keyboard live highlight: pressing any key lights up BOTH the 84-key board and piano key!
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

    window.addEventListener('blur', clearLiveHighlights);
  }

  function mountUI() {
    const drawer = document.getElementById('studioDrawer');
    const panel = drawer?.querySelector('.tools-panel');
    const head = panel?.querySelector('.tools-head');
    if (!drawer || !panel || !head || panel.querySelector('.tools-tabs')) return;

    // Wrap all existing body children (after .tools-head) into paneGeneral without breaking IDs/listeners.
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

    // Tab bar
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

    // Keymap tab panel
    const paneKeymap = document.createElement('div');
    paneKeymap.id = 'toolsPaneKeymap';
    paneKeymap.className = 'tools-pane km-pane';
    paneKeymap.setAttribute('role', 'tabpanel');
    paneKeymap.setAttribute('aria-labelledby', 'toolsTabKeymap');
    paneKeymap.hidden = true;

    paneKeymap.innerHTML = `
      <div class="km-toolbar">
        <div class="km-title-group">
          <strong>Logitech MX Mechanical Mini（84 鍵）拖放對應</strong>
          <span id="kmCount" class="km-count"></span>
        </div>
        <div class="km-actions">
          <label class="km-scope-wrap">範圍
            <select id="kmScope" aria-label="儲存套用範圍">
              <option value="global" selected>所有歌曲（全域）</option>
              <option value="song">僅目前歌曲</option>
            </select>
          </label>
          <button type="button" id="kmUnbind" disabled>解除所選鍵</button>
          <button type="button" id="kmReset">↺ 還原預設</button>
          <button type="button" id="kmExport" title="匯出 JSON 備份">⬇ 匯出</button>
          <button type="button" id="kmImportBtn" title="從 JSON 匯入">⬆ 匯入</button>
          <input type="file" id="kmImportFile" accept=".json,application/json" hidden>
          <button type="button" id="kmSave" class="primary">💾 儲存配置</button>
        </div>
      </div>
      <p id="kmStatus" class="km-status" role="status" data-tone="info">拖曳下方任一電腦鍵到頁面底部的鋼琴鍵上（或點選電腦鍵再點鋼琴鍵），完成後按「儲存配置」。右鍵點按鍵可解除綁定。</p>
      <div id="kmGrid" class="km-grid" aria-label="84 鍵鍵盤配置圖"></div>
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
      unbindBtn: paneKeymap.querySelector('#kmUnbind'),
      resetBtn: paneKeymap.querySelector('#kmReset'),
      exportBtn: paneKeymap.querySelector('#kmExport'),
      importBtn: paneKeymap.querySelector('#kmImportBtn'),
      importFile: paneKeymap.querySelector('#kmImportFile'),
      saveBtn: paneKeymap.querySelector('#kmSave')
    };

    tabGeneral.onclick = () => switchTab('general');
    tabKeymap.onclick = () => switchTab('keymap');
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
    switchTab('general');
    // Apply any previously saved custom keymap immediately on page load.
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
