import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseInitialRoute } from './route.utils.ts';

describe('route.utils', () => {
  it('parses clean lab and autostart query parameters', () => {
    assert.deepEqual(parseInitialRoute('?lab=oscillation&autostart=1'), {
      lab: 'oscillation',
      autostart: true,
    });
    assert.deepEqual(parseInitialRoute('?lab=electric-field&autostart=true'), {
      lab: 'electric-field',
      autostart: true,
    });
    assert.deepEqual(parseInitialRoute('?lab=mechanical-waves'), {
      lab: 'mechanical-waves',
      autostart: false,
    });
  });

  it('ignores Zalo, Facebook, and UTM junk parameters safely', () => {
    assert.deepEqual(
      parseInitialRoute(
        '?zarsrc=30&utm_source=zalo&utm_medium=zalo&fbclid=IwAR123xyz&gidzl=abc&lab=mechanical-waves',
        '#_=_',
      ),
      {
        lab: 'mechanical-waves',
        autostart: false,
      },
    );

    assert.deepEqual(
      parseInitialRoute('?zarsrc=1303&utm_campaign=share&fbclid=xyz', '#weird-hash'),
      {
        lab: null,
        autostart: false,
      },
    );
  });

  it('never throws on malformed URLs or invalid lab names', () => {
    assert.deepEqual(parseInitialRoute('?lab=unknown-lab&autostart=maybe'), {
      lab: null,
      autostart: false,
    });
    assert.deepEqual(parseInitialRoute('?bad=%E0%A4%A&lab=circuits'), {
      lab: 'circuits',
      autostart: false,
    });
    assert.deepEqual(parseInitialRoute('', '#lab=acoustics&zarsrc=30'), {
      lab: 'acoustics',
      autostart: false,
    });
    assert.deepEqual(parseInitialRoute('?lab=waves&zarsrc=10'), {
      lab: 'mechanical-waves',
      autostart: false,
    });
  });
});
