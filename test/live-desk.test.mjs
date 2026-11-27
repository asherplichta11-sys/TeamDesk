import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';

const source = await readFile(new URL('../public/stats-config.js', import.meta.url), 'utf8');
const window = {};
vm.runInNewContext(source, {window});

test('live desk defines all basketball actions and their shortcut defaults', () => {
  const actions = window.STX_STATS_CONFIG.basketball;
  const names = actions.map(action => action.key);
  assert.ok(names.includes('twoMade'));
  assert.ok(names.includes('threeMade'));
  assert.ok(names.includes('ftMade'));
  assert.ok(names.includes('offRebound'));
  assert.ok(names.includes('defRebound'));
  assert.ok(names.includes('assist'));
  assert.ok(names.includes('steal'));
  assert.ok(names.includes('block'));
  assert.ok(names.includes('turnover'));
  assert.ok(names.includes('foul'));
  assert.equal(actions.find(action => action.key === 'threeMade').shortcut, '3');
  assert.equal(actions.find(action => action.key === 'threeMiss').shortcut, 'shift+3');
});

test('live desk control shortcuts are kept in the shared config', () => {
  const controls = window.STX_STATS_CONFIG.controls;
  assert.equal(controls.undo, 'z');
  assert.equal(controls.redo, 'shift+z');
  assert.equal(controls.clock, 'space');
  assert.equal(controls.nextPeriod, 'q');
  assert.equal(controls.substitution, 'u');
  assert.equal(controls.previousPlayer, 'arrowleft');
  assert.equal(controls.nextPlayer, 'arrowright');
});
