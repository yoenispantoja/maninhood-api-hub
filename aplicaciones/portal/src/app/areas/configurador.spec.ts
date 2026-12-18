import { describe, expect, it } from 'vitest';
import { escapar } from './configurador';

describe('fragmento del configurador', () => {
  it('escapa valores para que no rompan el HTML generado', () => {
    expect(escapar('"><script>alert(1)</script>')).toBe('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;');
  });
});
