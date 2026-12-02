// No browser, dependencies, or private recording required.
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const read = name => readFileSync(join(__dirname, '..', name), 'utf8');
const staff = JSON.parse(read('staff/moon.json'));
const html = read('staff/index.html');
const embedded = JSON.parse(html.match(/id="moon-pack">([^<]+)<\/script>/)[1]);
const ctx = vm.createContext({window: {}});
vm.runInContext(read('canon-packs.js'), ctx);
vm.runInContext(read('full-player.js'), ctx);
// Song 7697's first symbolic anchor is at beat 8 (two full 4/4 bars).
// The backing recording may have sound in these bars; that isn't a piano input.
const firstAnchorBeat = 8;

for (const grade of ['easy', 'normal', 'hard', 'extreme']) {
  test(`Moon ${grade}: the main and staff players preserve the opening rest`, () => {
    for (const book of [staff, embedded]) {
      const chart = book.charts[grade], master = book.charts.extreme.notes;
      const notes = chart.notes.concat(chart.backingNoteIds.map(id => master[id]));
      assert.ok(notes.length > 0);
      assert.ok(notes.every(n => n.beat >= firstAnchorBeat &&
        n.time >= firstAnchorBeat * 60 / chart.bpm - 0.001),
        'unexpected staff playable or accompaniment attack in the lead-in');
    }
    const compiled = ctx.window.NocturneCompileScore(ctx.window.NocturneSongPacks.flyMoon[grade]);
    assert.ok(compiled.timeline.length > 0);
    assert.ok(compiled.timeline.every(n => n.start >= firstAnchorBeat),
      'unexpected compiled main-player attack in the lead-in');
    assert.equal(compiled.guide[0].tick, 0);
    assert.equal(compiled.guide[0].pitches.length, 0);
    assert.ok(compiled.guide[0].beats >= firstAnchorBeat,
      'opening rest must not generate a required key');
    const xml = read(`staff/notation/moon/${grade}.musicxml`);
    const measures = Array.from(xml.matchAll(/<measure\b[^>]*\bnumber="([12])"[^>]*>([\s\S]*?)<\/measure>/g));
    assert.deepEqual(measures.map(m => m[1]), ['1', '2']);
    for (const [, number, body] of measures) {
      assert.match(body, /<rest\b/);
      assert.doesNotMatch(body, /<(?:pitch|unpitched)\b/,
        `unexpected note in MusicXML lead-in measure ${number}`);
    }
  });
}
