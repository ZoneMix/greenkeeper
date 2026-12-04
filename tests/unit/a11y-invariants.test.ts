import { describe, expect, it } from 'vitest';
import { STATUS_LABELS } from '@/lib/domain/constants';
import { buttonOpenTags, listRepoFiles, readRepoFile, stripQuotes } from '../helpers/source-scan';

const BUSY_BUTTON = /\.pending\b|\bapplying\b|\bpending\b/;
// `disabled=` but not `aria-disabled=`. The hyphen in aria-disabled blocks the lookbehind.
const HTML_DISABLED = /(?<![\w-])disabled\s*=/;

const STATUS_KEYS = ['pending', 'completed', 'skipped', 'overdue'] as const;

function tsxFiles(): readonly string[] {
  return listRepoFiles('src').filter((rel) => rel.endsWith('.tsx'));
}

describe('status is not colour alone', () => {
  it('pairs each task status with an icon and a word', () => {
    const tags = readRepoFile('src/components/ui/Tag.tsx');
    for (const status of STATUS_KEYS) {
      expect(tags, status).toMatch(new RegExp(`${status}:\\s*\\{\\s*icon:`));
      expect(STATUS_LABELS[status].length).toBeGreaterThan(0);
    }
  });

  it('draws warnings with a dashed border and a check on pressed chips', () => {
    const features = readRepoFile('src/styles/features.css');
    const components = readRepoFile('src/styles/components.css');
    expect(features).toMatch(/\.day\.has-overdue\s*\{[^}]*dashed/);
    expect(features).toMatch(/\.deck li\.is-avoid\s*\{[^}]*dashed/);
    expect(features).toMatch(/\.chip\[aria-pressed="true"\]::before\s*\{[^}]*content:\s*"✓"/);
    expect(components).toMatch(/\.tag-attention\s*\{[^}]*dashed/);
    expect(components).toMatch(/\.notice-attention\s*\{[^}]*dashed/);
    const legend = readRepoFile('src/components/calendar/MonthGrid.tsx');
    expect(legend).toMatch(/Overdue \(dashed border\)/);
    expect(legend).toMatch(/<Icon name="alert"/);
  });
});

describe('motion and busy controls', () => {
  it('turns animation off under prefers-reduced-motion', () => {
    const motion = readRepoFile('src/styles/motion.css');
    expect(motion).toMatch(/@media\s*\(\s*prefers-reduced-motion:\s*reduce\s*\)/);
    expect(motion).toMatch(/animation-duration:\s*0\.01ms/);
  });

  it('uses aria-disabled, not the disabled attribute, while a button is busy', () => {
    const offenders = tsxFiles().flatMap((rel) =>
      buttonOpenTags(readRepoFile(rel)).flatMap((tag) => {
        if (!BUSY_BUTTON.test(stripQuotes(tag))) return [];
        if (!tag.includes('aria-disabled')) return [`${rel} busy button missing aria-disabled`];
        if (HTML_DISABLED.test(tag)) return [`${rel} busy button uses disabled`];
        return [];
      }),
    );
    expect(offenders).toEqual([]);
  });
});
