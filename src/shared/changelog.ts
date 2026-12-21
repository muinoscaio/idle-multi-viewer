export interface ChangelogSection {
  heading: string | null;
  items: string[];
}

export interface ChangelogEntry {
  version: string;
  date: string | null;
  sections: ChangelogSection[];
}

export interface ChangelogPayload {
  currentVersion: string;
  entries: ChangelogEntry[];
}

function cleanLine(raw: string): string {
  return raw.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
}

/**
 * Parses a GitHub release body (markdown headings/bullets/paragraphs) into
 * clean display sections for the in-app What's New / Update dialog.
 */
export function parseReleaseNotesMarkdown(markdown: string): ChangelogSection[] {
  const sections: ChangelogSection[] = [];
  let current: ChangelogSection | null = null;

  const ensureSection = (heading: string | null): ChangelogSection => {
    if (!current || (heading !== null && current.heading !== heading)) {
      current = { heading, items: [] };
      sections.push(current);
    }
    return current;
  };

  for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed === '---') continue;

    const h3 = /^#{2,4}\s+(.+)$/.exec(trimmed);
    if (h3) {
      const heading = cleanLine(h3[1]);
      if (heading) {
        current = { heading, items: [] };
        sections.push(current);
      }
      continue;
    }

    const bullet = /^[-*•]\s+(.+)$/.exec(trimmed);
    if (bullet) {
      const text = cleanLine(bullet[1]);
      if (text) ensureSection(current?.heading ?? null).items.push(text);
      continue;
    }

    const text = cleanLine(trimmed);
    if (text) ensureSection(current?.heading ?? null).items.push(text);
  }

  return sections.filter((s) => s.items.length > 0);
}

/**
 * Parses the bundled `CHANGELOG.md` into structured version entries.
 * Recognizes headings such as `## [1.4.13] — 2026-12-21` or `## v1.4.13`.
 */
export function parseChangelogMarkdown(markdown: string): ChangelogEntry[] {
  const entries: ChangelogEntry[] = [];
  let activeVersion: string | null = null;
  let activeDate: string | null = null;
  let buffer: string[] = [];

  const flush = (): void => {
    if (!activeVersion) return;
    const sections = parseReleaseNotesMarkdown(buffer.join('\n'));
    if (sections.length > 0) {
      entries.push({ version: activeVersion, date: activeDate, sections });
    }
    activeVersion = null;
    activeDate = null;
    buffer = [];
  };

  for (const rawLine of markdown.replace(/\r\n/g, '\n').split('\n')) {
    const versionMatch = /^##\s+\[?v?(\d+\.\d+\.\d+)\]?(?:\s*[—–-]\s*(.+))?$/i.exec(
      rawLine.trim(),
    );
    if (versionMatch) {
      flush();
      activeVersion = versionMatch[1].trim();
      activeDate = versionMatch[2]?.trim() || null;
      continue;
    }
    if (activeVersion) {
      buffer.push(rawLine);
    }
  }
  flush();

  return entries;
}
