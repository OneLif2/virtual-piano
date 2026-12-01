/* ==========================================================================
   Nocturne Unified Real-Time Horizontal Cue Engine
   Generates the horizontal single-line prompt directly at runtime from the
   active chart's playable track(s) using one unified rule set across all
   songs, difficulty grades (Easy / Normal / Hard / Extreme), and modes.
   ========================================================================== */
((root) => {
  'use strict';

  const EPS = 1e-6;
  const MIDDLE_C = 60;
  const HOLD_MIN_BEATS = 0.75;
  const HOLD_MIN_SECONDS = 0.75;

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const round3 = (n) => Math.round(n * 1000) / 1000;

  function beatsPerBarFromScore(score) {
    const meter = score?.meter;
    if (Array.isArray(meter) && meter.length >= 2 && meter[0] > 0 && meter[1] > 0) {
      return (Number(meter[0]) * 4) / Number(meter[1]);
    }
    return 4;
  }

  /**
   * Build a unified, deterministic horizontal cue timeline directly from the
   * currently loaded score (AOT chart pack or parsed note list).
   */
  function buildModel({ score, modeScore, tempoBpm, totalBeats }) {
    const bpm = Number.isFinite(tempoBpm) && tempoBpm > 0
      ? tempoBpm
      : (Number(score?.tempoBpm) || 100);
    const secPerBeat = 60 / bpm;
    const beatsPerBar = beatsPerBarFromScore(score);

    // Build lookup from tick -> modeScore step index so live grading & state
    // (PERFECT/GREAT/GOOD/POOR/MISS/RECOVERED, hit, holding, retry, auto)
    // stays 100% synchronized with the existing transport and judgment ledger.
    const stepIndexByTick = new Map();
    const stepIndexByBeat = [];
    if (Array.isArray(modeScore)) {
      let accBeat = 0;
      for (let i = 0; i < modeScore.length; i++) {
        const s = modeScore[i];
        if (s && s.pitches && s.pitches.length) {
          if (Number.isFinite(s.tick)) stepIndexByTick.set(s.tick, i);
          const sb = Number.isFinite(s.tick) && score?.ppq ? s.tick / score.ppq : accBeat;
          stepIndexByBeat.push({ beat: sb, index: i });
        }
        accBeat += Number(s?.beats) || 0;
      }
    }

    const resolveStepIndex = (tick, startBeat) => {
      if (Number.isFinite(tick) && stepIndexByTick.has(tick)) {
        return stepIndexByTick.get(tick);
      }
      // Binary/linear nearest match within 1e-4 beat for fallback safety.
      let best = -1, bestDiff = 1e-3;
      for (let i = 0; i < stepIndexByBeat.length; i++) {
        const d = Math.abs(stepIndexByBeat[i].beat - startBeat);
        if (d < bestDiff) { bestDiff = d; best = stepIndexByBeat[i].index; }
      }
      return best;
    };

    const groups = [];
    let endBeat = Number(totalBeats) || 0;

    if (score && Array.isArray(score.tracks) && Number.isInteger(score.ppq) && score.ppq > 0) {
      const ppq = score.ppq;
      const practiceTracks = Array.isArray(score.practiceTracks) && score.practiceTracks.length
        ? score.practiceTracks
        : [0];
      const byTick = new Map();

      for (const trackIndex of practiceTracks) {
        const track = score.tracks[trackIndex];
        if (!track || !Array.isArray(track.notes)) continue;
        for (const n of track.notes) {
          if (!Number.isInteger(n.tick) || !Number.isInteger(n.midi)) continue;
          const durTicks = Math.max(1, Number(n.duration) || 1);
          let map = byTick.get(n.tick);
          if (!map) { map = new Map(); byTick.set(n.tick, map); }
          const prev = map.get(n.midi);
          if (!prev || durTicks > prev.duration) {
            map.set(n.midi, {
              midi: n.midi,
              tick: n.tick,
              duration: durTicks,
              velocity: Number(n.velocity) || 80
            });
          }
        }
      }

      const sortedTicks = [...byTick.keys()].sort((a, b) => a - b);
      for (let idx = 0; idx < sortedTicks.length; idx++) {
        const tick = sortedTicks[idx];
        const startBeat = tick / ppq;
        // Unified rule: sort simultaneous chord pitches high -> low (treble on top, bass on bottom).
        const notes = [...byTick.get(tick).values()]
          .sort((a, b) => b.midi - a.midi)
          .map((n) => {
            const durationBeats = n.duration / ppq;
            const durationSec = durationBeats * secPerBeat;
            const isHold = durationBeats >= HOLD_MIN_BEATS - EPS || durationSec >= HOLD_MIN_SECONDS - EPS;
            return {
              midi: n.midi,
              tick: n.tick,
              startBeat,
              durationBeats,
              endBeat: startBeat + durationBeats,
              durationSec,
              register: n.midi >= MIDDLE_C ? 'upper' : 'lower',
              isHold,
              quarterTicks: Math.max(1, Math.round(durationBeats * 4))
            };
          });
        const maxDurationBeats = Math.max(...notes.map((n) => n.durationBeats));
        groups.push({
          ordinal: idx,
          tick,
          stepIndex: resolveStepIndex(tick, startBeat),
          startBeat,
          startSec: startBeat * secPerBeat,
          maxDurationBeats,
          endBeat: startBeat + maxDurationBeats,
          notes,
          isChord: notes.length > 1,
          gapBeats: Infinity,
          gapSec: Infinity
        });
      }
      endBeat = Math.max(endBeat, (Number(score.endTick) || 0) / ppq);
    } else if (Array.isArray(modeScore)) {
      let accBeat = 0;
      for (let i = 0; i < modeScore.length; i++) {
        const s = modeScore[i];
        const beats = Number(s?.beats) || 0;
        if (s && Array.isArray(s.pitches) && s.pitches.length) {
          const unique = [...new Set(s.pitches)].sort((a, b) => b - a);
          const durationSec = beats * secPerBeat;
          const isHold = beats >= HOLD_MIN_BEATS - EPS || durationSec >= HOLD_MIN_SECONDS - EPS;
          const notes = unique.map((midi) => ({
            midi,
            tick: null,
            startBeat: accBeat,
            durationBeats: beats,
            endBeat: accBeat + beats,
            durationSec,
            register: midi >= MIDDLE_C ? 'upper' : 'lower',
            isHold,
            quarterTicks: Math.max(1, Math.round(beats * 4))
          }));
          groups.push({
            ordinal: groups.length,
            tick: null,
            stepIndex: i,
            startBeat: accBeat,
            startSec: accBeat * secPerBeat,
            maxDurationBeats: beats,
            endBeat: accBeat + beats,
            notes,
            isChord: notes.length > 1,
            gapBeats: Infinity,
            gapSec: Infinity
          });
        }
        accBeat += beats;
      }
      endBeat = Math.max(endBeat, accBeat);
    }

    // Compute inter-onset gaps & sustain clip metadata uniformly.
    let maxChordSize = 1;
    let totalNotes = 0;
    let holdCount = 0;
    for (let i = 0; i < groups.length; i++) {
      const g = groups[i];
      const nextBeat = i + 1 < groups.length ? groups[i + 1].startBeat : endBeat;
      g.gapBeats = Math.max(0, nextBeat - g.startBeat);
      g.gapSec = g.gapBeats * secPerBeat;
      if (g.notes.length > maxChordSize) maxChordSize = g.notes.length;
      totalNotes += g.notes.length;
      for (const n of g.notes) {
        if (n.isHold) holdCount++;
        n.clearGapBeats = Math.min(n.durationBeats, g.gapBeats);
        n.overlapsNext = n.durationBeats > g.gapBeats + 1e-4;
      }
    }

    // Generate unified barlines directly from meter & totalBeats.
    const bars = [];
    if (beatsPerBar > 0 && endBeat > 0) {
      const barCount = Math.ceil(endBeat / beatsPerBar - EPS);
      for (let b = 0; b <= barCount; b++) {
        const beat = b * beatsPerBar;
        if (beat <= endBeat + EPS) {
          bars.push({ bar: b + 1, beat });
        }
      }
    }

    return Object.freeze({
      ruleVersion: 'unified-runtime-v1',
      songId: score?.songId || 'custom',
      grade: score?.grade || 'custom',
      tempoBpm: bpm,
      secPerBeat,
      beatsPerBar,
      totalBeats: endBeat,
      groupCount: groups.length,
      noteCount: totalNotes,
      holdCount,
      maxChordSize,
      groups,
      bars
    });
  }

  /**
   * Compute viewport-adaptive real-time scroll scale & anti-collision offsets.
   * Onset X positions remain 100% strictly faithful to musical time (startBeat * pxPerBeat).
   */
  function computeMetrics(model, width, height) {
    const w = Math.max(320, Number(width) || 1280);
    const h = Math.max(96, Number(height) || 240);
    // Unified real-time scroll speed across all songs & tempos.
    const pxPerSec = clamp(w * 0.145, 138, 224);
    const pxPerBeat = pxPerSec * model.secPerBeat;

    const topPad = h >= 180 ? 48 : 30;
    const bottomPad = h >= 180 ? 16 : 10;
    const usableHeight = Math.max(56, h - topPad - bottomPad);
    const centerY = topPad + usableHeight / 2;

    const singleFont = clamp(Math.min(w * 0.02, usableHeight * 0.165), 20, 30);

    // Precompute vertical anti-collision stagger for ultra-close single notes
    // (e.g. grace notes / 64th runs) without ever shifting their X onset time!
    const staggerY = new Float32Array(model.groups.length);
    const minGlyphGapPx = Math.max(22, singleFont * 0.98);
    let lastSingleX = -Infinity;
    let staggerPhase = 0;

    for (let i = 0; i < model.groups.length; i++) {
      const g = model.groups[i];
      const x = g.startBeat * pxPerBeat;
      if (g.notes.length === 1) {
        if (x - lastSingleX < minGlyphGapPx) {
          staggerPhase = (staggerPhase + 1) % 3;
          // Cycle cleanly: +offset, -offset, 0 to prevent overlap while keeping readability.
          const offset = Math.min(20, usableHeight * 0.14);
          staggerY[i] = staggerPhase === 1 ? -offset : staggerPhase === 2 ? offset : 0;
        } else {
          staggerPhase = 0;
          staggerY[i] = 0;
        }
        lastSingleX = x;
      } else {
        staggerPhase = 0;
        staggerY[i] = 0;
        lastSingleX = -Infinity;
      }
    }

    return {
      width: w,
      height: h,
      pxPerSec,
      pxPerBeat,
      topPad,
      bottomPad,
      usableHeight,
      centerY,
      singleFont,
      staggerY
    };
  }

  /**
   * Compute font size & stack gap for a specific onset group so even 6-note
   * Extreme chords never clip vertically inside the runway.
   */
  function groupTypography(group, metrics) {
    const k = group.notes.length;
    if (k <= 1) {
      return { fontSize: metrics.singleFont, gap: 0 };
    }
    const scale = k === 2 ? 0.86 : k === 3 ? 0.76 : k === 4 ? 0.68 : 0.6;
    const base = clamp(metrics.singleFont * scale, 12, 25);
    const gap = k === 2 ? 12 : k === 3 ? 8 : k === 4 ? 5 : 3;
    const maxFit = (metrics.usableHeight - (k - 1) * gap) / (k * 1.32);
    const fontSize = clamp(Math.min(base, maxFit), 10.5, 25);
    return { fontSize: round3(fontSize), gap };
  }

  /**
   * Binary search first group index whose visual extent can enter [leftBeat, rightBeat].
   */
  function findVisibleRange(groups, leftBeat, rightBeat) {
    // Allow generous lookbehind (8 beats) so long sustain tails crossing the
    // left edge remain visible until their tail end exits the viewport.
    const searchStart = leftBeat - 8;
    let lo = 0, hi = groups.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (groups[mid].startBeat < searchStart) lo = mid + 1;
      else hi = mid;
    }
    const visible = [];
    for (let i = lo; i < groups.length && groups[i].startBeat <= rightBeat; i++) {
      if (groups[i].endBeat >= leftBeat - 0.5) visible.push(i);
    }
    return visible;
  }

  const api = Object.freeze({
    HOLD_MIN_BEATS,
    HOLD_MIN_SECONDS,
    MIDDLE_C,
    buildModel,
    computeMetrics,
    groupTypography,
    findVisibleRange
  });

  root.NocturneHorizontalCue = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : window);
