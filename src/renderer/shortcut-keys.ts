/**
 * The shortcut a key press makes, written as `Ctrl+1`, `Alt+H` or `F2`.
 * (Mirrors shortcutFromInput in src/shared/shortcuts.ts: the page loads ES modules, the main process CommonJS.)
 */
export function shortcutFromKeyEvent(event: KeyboardEvent): string | null {
  const key =
    /^Key([A-Z])$/.exec(event.code)?.[1] ??
    /^(?:Digit|Numpad)(\d)$/.exec(event.code)?.[1] ??
    /^(F(?:[1-9]|1[0-2]))$/.exec(event.code)?.[1] ??
    (/^[a-z0-9]$/i.test(event.key) ? event.key.toUpperCase() : null) ??
    (/^F(?:[1-9]|1[0-2])$/.test(event.key) ? event.key : null);
  if (!key) return null;
  const ctrl = event.ctrlKey || event.metaKey;
  if (!ctrl && !event.altKey && key.length === 1) return null;
  return [ctrl && 'Ctrl', event.altKey && 'Alt', event.shiftKey && 'Shift', key].filter(Boolean).join('+');
}

/** True for a press of only Ctrl, Alt, Shift or Meta, while the rest of a combination is still coming. */
export function isModifierOnly(event: KeyboardEvent): boolean {
  return ['Control', 'Alt', 'Shift', 'Meta', 'AltGraph'].includes(event.key);
}
