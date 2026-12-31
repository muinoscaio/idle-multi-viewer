import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import { validateAndNormalizeConfig } from '../config/store';
import { parseChangelogMarkdown, parseReleaseNotesMarkdown } from '../shared/changelog';

describe('in-app changelog parser', () => {
  it('parses the bundled CHANGELOG.md with all versions and sections', () => {
    const root = path.join(__dirname, '..', '..');
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
      version: string;
    };
    const md = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
    const entries = parseChangelogMarkdown(md);
    assert.ok(entries.length >= 10, 'expected full release history');
    assert.equal(entries[0]?.version, pkg.version);
    assert.ok(entries[0]!.sections.length >= 1);
    assert.ok(entries.some((e) => e.sections.length >= 3));
    assert.ok(entries.some((e) => e.version === '1.4.13'));
  });

  it('parses GitHub release notes cleanly without leaking raw links', () => {
    const sections = parseReleaseNotesMarkdown(`
## Novidades da v1.4.14
### ✨ Changelog no app
- Agora abre direto no app ([veja aqui](https://github.com/muinoscaio/idle-multi-viewer))
- Botão **Ver / Chat** alinhado em 1 linha
---
`);
    assert.equal(sections.length, 1);
    assert.equal(sections[0]?.heading, '✨ Changelog no app');
    assert.deepEqual(sections[0]?.items, [
      'Agora abre direto no app (veja aqui)',
      'Botão **Ver / Chat** alinhado em 1 linha',
    ]);
  });

  it('persists valid lastSeenChangelogVersion and ignores malformed values', () => {
    const valid = validateAndNormalizeConfig({ lastSeenChangelogVersion: 'v1.4.13' });
    assert.equal(valid.lastSeenChangelogVersion, '1.4.13');

    const invalid = validateAndNormalizeConfig({ lastSeenChangelogVersion: 'not-a-semver' });
    assert.equal(invalid.lastSeenChangelogVersion, undefined);
  });
});
