import type { LabId } from '../types/lab.types.ts';

const VALID_LAB_IDS: ReadonlySet<string> = new Set<LabId>([
  'oscillation',
  'mechanical-waves',
  'acoustics',
  'interference',
  'electric-field',
  'circuits',
]);

const LAB_ALIASES: Readonly<Record<string, LabId>> = {
  waves: 'mechanical-waves',
};

export interface ParsedRoute {
  lab: LabId | null;
  autostart: boolean;
}

function safeParseParams(raw: string): URLSearchParams {
  if (!raw) return new URLSearchParams();
  const cleaned = raw.replace(/^[?#]+/, '');
  try {
    return new URLSearchParams(cleaned);
  } catch {
    return new URLSearchParams();
  }
}

/**
 * Safely parses `lab` and `autostart` query parameters while ignoring all tracking/junk
 * parameters appended by Zalo, Facebook, or messengers (zarsrc, utm_*, fbclid, gidzl, etc.).
 */
export function parseInitialRoute(search: string, hash = ''): ParsedRoute {
  try {
    const params = safeParseParams(search);
    let rawLab = params.get('lab');
    let rawAutostart = params.get('autostart');

    // Graceful fallback if query params were placed after a hash fragment (e.g. #lab=oscillation)
    if (!rawLab && hash && hash.includes('=')) {
      const hashQueryIndex = hash.indexOf('?');
      const hashParams = safeParseParams(
        hashQueryIndex >= 0 ? hash.slice(hashQueryIndex + 1) : hash,
      );
      rawLab = hashParams.get('lab');
      if (!rawAutostart) {
        rawAutostart = hashParams.get('autostart');
      }
    }

    const normalizedLab = rawLab?.trim().toLowerCase() ?? '';
    const resolvedLab = LAB_ALIASES[normalizedLab] ?? normalizedLab;
    const lab: LabId | null = VALID_LAB_IDS.has(resolvedLab)
      ? (resolvedLab as LabId)
      : null;

    const normalizedAutostart = rawAutostart?.trim().toLowerCase() ?? '';
    const autostart =
      normalizedAutostart === '1' || normalizedAutostart === 'true';

    return { lab, autostart };
  } catch {
    return { lab: null, autostart: false };
  }
}
