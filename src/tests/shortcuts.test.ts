import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { validateAndNormalizeConfig } from '../config/store';
import {
  isReservedShortcut,
  normalizeShortcut,
  resolveConfigShortcuts,
  resolveTabShortcuts,
  shortcutFromInput,
  tabForShortcut,
} from '../shared/shortcuts';
import { configFromOldVersion } from './fixtures';

const press = (key: string, code: string, mods: Partial<Record<'control' | 'meta' | 'alt' | 'shift', boolean>> = {}) =>
  shortcutFromInput({ key, code, control: false, meta: false, alt: false, shift: false, ...mods });

describe('tab shortcuts', () => {
  it('reads a key press the same on any keyboard layout and with Shift', () => {
    assert.equal(press('1', 'Digit1', { control: true }), 'Ctrl+1');
    assert.equal(press('!', 'Digit1', { control: true, shift: true }), 'Ctrl+Shift+1');
    assert.equal(press('h', 'KeyH', { alt: true }), 'Alt+H');
    assert.equal(press('3', 'Numpad3', { control: true }), 'Ctrl+3');
    assert.equal(press('1', 'Digit1', { meta: true }), 'Ctrl+1');
    assert.equal(press('F2', 'F2'), 'F2');
  });

  it('never takes a plain letter or number, which would stop typing in the games', () => {
    assert.equal(press('h', 'KeyH'), null);
    assert.equal(press('H', 'KeyH', { shift: true }), null);
    assert.equal(press('Control', 'ControlLeft', { control: true }), null);
    assert.equal(press('Enter', 'Enter', { control: true }), null);
  });

  it('keeps the usual app and edit keys for the app and the games', () => {
    for (const s of ['F11', 'Ctrl+C', 'Ctrl+V', 'Ctrl+Shift+I']) assert.ok(isReservedShortcut(s), s);
    assert.equal(isReservedShortcut('Alt+H'), false);
    assert.equal(normalizeShortcut(' ctrl + shift + p '), 'Ctrl+Shift+P');
    assert.equal(normalizeShortcut('Shift+P'), null);
    assert.equal(normalizeShortcut('Super+P'), null);
    assert.equal(normalizeShortcut(42), null);
  });

  it('gives the Lives Ctrl+0 and the first nine games Ctrl+1 to Ctrl+9 by default', () => {
    const ids = Array.from({ length: 11 }, (_, i) => `g${i + 1}`);
    const shortcuts = resolveTabShortcuts(ids, undefined);
    assert.equal(shortcuts.lives, 'Ctrl+0');
    assert.equal(shortcuts.catalog, undefined);
    assert.equal(shortcuts.g1, 'Ctrl+1');
    assert.equal(shortcuts.g9, 'Ctrl+9');
    assert.equal(shortcuts.g10, undefined);
    assert.equal(tabForShortcut(shortcuts, 'Ctrl+3'), 'g3');
  });

  it('lets the user move, add or remove a shortcut, and the old owner loses it', () => {
    const shortcuts = resolveTabShortcuts(['pokeidle', 'huntera'], { huntera: 'Ctrl+1', catalog: 'Alt+C', lives: null });
    assert.equal(shortcuts.huntera, 'Ctrl+1');
    assert.equal(shortcuts.pokeidle, undefined);
    assert.equal(shortcuts.catalog, 'Alt+C');
    assert.equal(shortcuts.lives, undefined);
  });

  it('saves only valid shortcuts of tabs that exist', () => {
    const saved = validateAndNormalizeConfig({
      ...configFromOldVersion(),
      tabShortcuts: { huntera: 'alt+h', lives: null, gone: 'Ctrl+5', pokeidle: 'F11', catalog: 'H' },
    });
    assert.deepEqual(saved.tabShortcuts, { huntera: 'Alt+H', lives: null });
  });

  it('numbers only the games in the top bar; one taken off it keeps only its own shortcut', () => {
    const saved = validateAndNormalizeConfig({
      ...configFromOldVersion(),
      games: configFromOldVersion().games.map((g) =>
        g.id === 'pokeidle' || g.id === 'uoidle' ? { ...g, pinned: false } : g,
      ),
      tabShortcuts: { uoidle: 'Alt+U' },
    });
    assert.equal(saved.games.find((g) => g.id === 'pokeidle')?.pinned, false);
    assert.equal(saved.games.find((g) => g.id === 'huntera')?.pinned, undefined);
    const shortcuts = resolveConfigShortcuts(saved);
    assert.equal(shortcuts.pokeidle, undefined);
    assert.equal(shortcuts.uoidle, 'Alt+U');
    assert.equal(shortcuts.farmricochet, 'Ctrl+1');
  });
});
