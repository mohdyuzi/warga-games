import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PATTERNS, DOMAINS, SHAPES, MAX_DIGITS, tools } from '../js/bank.js';
import { usable, normalise } from '../js/rules.js';
import { mulberry32 } from '../../shared/rng.js';

/** Every pattern at every level over many seeds. */
function* every(seeds = 200) {
  for (const p of PATTERNS) {
    for (let level = 1; level <= 4; level++) {
      for (let seed = 1; seed <= seeds; seed++) yield { p, level, q: p.fn(tools(mulberry32(seed * 977 + level)), level) };
    }
  }
}

test('each of the 8 domains has enough patterns for its questions, with unique names', () => {
  const names = PATTERNS.map((p) => p.name);
  assert.equal(new Set(names).size, names.length);
  for (let d = 0; d < DOMAINS.length; d++) assert.ok(PATTERNS.filter((p) => p.d === d).length >= 4, `domain ${d}`);
});

test('every question can be answered: the answer among 2–5 different options, or a well-formed answer', () => {
  for (const { p, level, q } of every()) {
    const at = `${p.name} level ${level}`;
    assert.ok(q.text && q.why, `${at}: text and why`);
    assert.ok(usable(q), `${at}: options ${JSON.stringify(q.options?.map((o) => o.key))} answer ${q.answer}`);
    if (q.kind === 'choice') for (const o of q.options) assert.ok(o.html, `${at}: an option with nothing to show`);
    if (q.kind === 'input') assert.match(q.answer, /^[0-9A-Z]+$/, at);
    if (q.kind === 'input') assert.equal(normalise(q.answer), q.answer, at);
    if (q.kind === 'cells') {
      const cells = q.answer.split(',').map(Number);
      assert.equal(cells.length, q.limit, at);
      assert.ok(cells.every((c) => c >= 0 && c < q.cells * q.cells), at);
      assert.deepEqual([...cells].sort((a, b) => a - b), cells, `${at}: sorted`);
    }
    if (q.kind === 'sequence') assert.equal(q.answer, q.sequence.join(''), at);
    if (q.kind === 'search') assert.equal(q.answer, String(q.target), at);
    if (q.stim !== undefined) assert.ok(q.seconds >= 3 && q.seconds <= 8, `${at}: shows for ${q.seconds} s`);
  }
});

test('numbers are never negative, and number answers are whole', () => {
  for (const { p, q } of every(60)) {
    if (q.kind !== 'choice') continue;
    for (const o of q.options) if (/^-?\d+(\.\d+)?$/.test(o.key)) assert.ok(Number(o.key) >= 0 && Number.isInteger(Number(o.key)), `${p.name}: ${o.key}`);
  }
});

test('Visual Ganjil: exactly one option mixes two shapes', () => {
  const p = PATTERNS.find((x) => x.name === 'Visual Ganjil');
  for (let seed = 1; seed <= 300; seed++) {
    const q = p.fn(tools(mulberry32(seed)), 2);
    const mixed = q.options.filter((o) => o.key.startsWith('ganjil:'));
    assert.equal(mixed.length, 1);
    assert.equal(mixed[0].key, q.answer);
  }
});

test('Pantulan Cermin: the answer is never the shape itself', () => {
  const p = PATTERNS.find((x) => x.name === 'Pantulan Cermin');
  for (let seed = 1; seed <= 300; seed++) {
    const q = p.fn(tools(mulberry32(seed)), (seed % 4) + 1);
    assert.ok(!q.visual.includes(q.answer), 'answer differs from the picture');
    assert.equal(q.options.filter((o) => o.key === q.answer).length, 1);
  }
});

test('shapes are drawn, never symbols that could turn into emoji', () => {
  for (const { q } of every(20)) {
    const html = [q.text, q.visual, q.seq, q.stim, ...(q.options ?? []).map((o) => o.html)].join('');
    assert.doesNotMatch(html, /[●▲■◆★✚◀▶]/u);
  }
  assert.equal(SHAPES.length, 6);
});

test('memory: never more than 8 digits to memorise, and the answer is picked, never typed', () => {
  for (const { p, level, q } of every(100)) {
    assert.notEqual(q.kind, 'input', `${p.name} level ${level} asks to type`);
    if (q.stim === undefined) continue;
    const digits = q.stim.replace(/<[^>]+>/g, '').match(/\d/g) ?? [];
    if (/Digit/.test(p.name)) assert.ok(digits.length >= 4 && digits.length <= MAX_DIGITS, `${p.name}: ${digits.length} digits`);
  }
  assert.equal(MAX_DIGITS, 8);
});

test('the same seed always gives the same question', () => {
  for (const p of PATTERNS) {
    const a = p.fn(tools(mulberry32(1234)), 3);
    const b = p.fn(tools(mulberry32(1234)), 3);
    assert.deepEqual(a, b, p.name);
  }
});

test('every um-… class the questions draw with has a style in uji-minda.css (or a picture shrinks to 22 px)', () => {
  const css = readFileSync(new URL('../css/uji-minda.css', import.meta.url), 'utf8');
  const used = new Set();
  for (const { q } of every(5)) {
    const html = [q.text, q.visual, q.seq, q.stim, ...(q.options ?? []).map((o) => o.html)].join('');
    for (const [, list] of html.matchAll(/class="([^"]+)"/g)) for (const c of list.split(/\s+/)) if (c.startsWith('um-')) used.add(c);
  }
  assert.ok(used.size > 10);
  for (const c of used) assert.match(css, new RegExp(`\\.${c}\\b`), `.${c} has no style`);
});

test('Lipatan Kertas: the answer is every punched hole and its mirror; easy levels fold left to right', () => {
  const p = PATTERNS.find((x) => x.name === 'Lipatan Kertas');
  for (let seed = 1; seed <= 300; seed++) {
    for (const level of [1, 2, 3, 4]) {
      const q = p.fn(tools(mulberry32(seed * 31 + level)), level);
      const holes = q.answer.replace('lubang:', '').split(',').map(Number);
      assert.ok(holes.length % 2 === 0 && holes.length >= 2 && holes.length <= 4, `${holes.length} holes`);
      assert.equal(q.options.filter((o) => o.key === q.answer).length, 1);
      assert.ok(q.options.length >= 3, 'at least two wrong answers');
      if (level <= 2) assert.match(q.visual, /dilipat ke kanan/);
    }
  }
});

test('Kedudukan Digit: the answer is the digit at the asked position; Memori Digit goes both ways', () => {
  const p = PATTERNS.find((x) => x.name === 'Kedudukan Digit');
  for (let seed = 1; seed <= 400; seed++) {
    const q = p.fn(tools(mulberry32(seed)), (seed % 4) + 1);
    const m = q.text.match(/ke-(\d+)/);
    const digits = q.stim.replace(/<[^>]+>/g, '').match(/\d/g);
    assert.equal(q.answer, digits[Number(m[1]) - 1], `seed ${seed}`);
  }
  const d = PATTERNS.find((x) => x.name === 'Memori Digit');
  const seen = new Set(Array.from({ length: 60 }, (_, s) => (/songsang/.test(d.fn(tools(mulberry32(s + 1)), 2).text) ? 'backward' : 'forward')));
  assert.deepEqual([...seen].sort(), ['backward', 'forward']);
});
