'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const DEFINITION = /^\s*(async\s+)?function\b|^\s*(const|let|var)\s+\w+\s*=\s*(async\s+)?(\([^)]*\)|\w+)\s*=>|^\s*(static\s+)?(get\s+|set\s+|async\s+)?(?!(if|for|while|switch|catch|return|function)\b)\w+\s*\([^)]*\)\s*\{/;

// Every comment in a script, as { line, endLine, text }, skipping strings, templates and regex literals.
function comments(source) {
  const found = [];
  let i = 0, line = 1, prev = '';
  const step = () => { if (source[i] === '\n') line++; i++; };
  while (i < source.length) {
    const c = source[i], next = source[i + 1];
    if (c === '/' && next === '/') {
      const start = line, from = i;
      while (i < source.length && source[i] !== '\n') i++;
      found.push({ line: start, endLine: start, text: source.slice(from, i) });
    } else if (c === '/' && next === '*') {
      const start = line, from = i;
      while (i < source.length && !(source[i] === '*' && source[i + 1] === '/')) step();
      i += 2;
      found.push({ line: start, endLine: line, text: source.slice(from, i) });
    } else if (c === '\'' || c === '"' || c === '`') {
      step();
      let depth = 0;
      while (i < source.length && !(source[i] === c && depth === 0)) {
        if (source[i] === '\\') step();
        else if (c === '`' && source[i] === '$' && source[i + 1] === '{') depth++;
        else if (c === '`' && source[i] === '}' && depth > 0) depth--;
        step();
      }
      step();
      prev = c;
    } else if (c === '/' && (prev === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prev))) {
      step();
      let inClass = false;
      while (i < source.length && !(source[i] === '/' && !inClass)) {
        if (source[i] === '\\') step();
        else if (source[i] === '[') inClass = true;
        else if (source[i] === ']') inClass = false;
        step();
      }
      step();
      prev = '/';
    } else {
      if (!/\s/.test(c)) prev = c;
      step();
    }
  }
  return found;
}

// The comments of a script that are not a block of whole lines directly above a function definition.
function misplaced(source) {
  const lines = source.split('\n'), bad = [];
  const ownLine = (cm) => lines[cm.line - 1].trim().startsWith(cm.text.split('\n')[0].trim());
  const list = comments(source);
  for (let k = 0; k < list.length; k++) {
    let end = k;
    while (end + 1 < list.length && ownLine(list[end + 1]) && list[end + 1].line === list[end].endLine + 1) end++;
    const block = list.slice(k, end + 1);
    const below = lines[block[block.length - 1].endLine] ?? '';
    if (!block.every(ownLine) || !DEFINITION.test(below)) bad.push(...block.map((cm) => `${cm.line}: ${cm.text.split('\n')[0]}`));
    k = end;
  }
  return bad;
}

const scripts = ['src', 'test'].flatMap((dir) => fs.readdirSync(path.join(root, dir))
  .filter((name) => name.endsWith('.js')).map((name) => path.join(dir, name)));

for (const file of scripts) {
  test(`${file} comments only directly above function definitions`, () => {
    assert.deepEqual(misplaced(fs.readFileSync(path.join(root, file), 'utf8')), []);
  });
}

test('index.html has no comments', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  assert.deepEqual(html.match(/<!--[\s\S]*?-->/g) ?? [], []);
  const inline = [...html.matchAll(/<(style|script)[^>]*>([\s\S]*?)<\/\1>/g)].map((m) => m[2]).join('\n');
  assert.deepEqual(comments(inline).map((cm) => cm.text), []);
});

test('a comment above a function passes, one anywhere else fails', () => {
  assert.deepEqual(misplaced('// does a thing\nfunction f() {\n  return 1;\n}\n'), []);
  assert.deepEqual(misplaced('// a reason\nconst g = (a) => a;\n'), []);
  assert.deepEqual(misplaced('const o = {\n  // a method\n  m(a) { return a; },\n};\n'), []);
  assert.equal(misplaced('const x = 1;   // a note\n').length, 1);
  assert.equal(misplaced('function f() {\n  // inside\n  return 1;\n}\n').length, 1);
  assert.equal(misplaced('// above a constant\nconst X = 1;\n').length, 1);
  assert.equal(misplaced('// above an if\nif (a) {\n}\n').length, 1);
  assert.deepEqual(misplaced('const u = \'http://x\', r = /a\\/\\/b/;\n'), []);
});
