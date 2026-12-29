import { describe, expect, it } from 'vitest';
import { lireNombre } from '../src/format';

describe('lireNombre', () => {
  it.each([['12,5', 12.5], ['12.5', 12.5], [' 1 200,50 ', 1200.5], ['0', 0]])('lit %j', (texte, attendu) => {
    expect(lireNombre(texte)).toBe(attendu);
  });
  it.each(['', 'abc', '1,234', '-3', '1,2,3', '1e5'])('refuse %j', (texte) => { expect(lireNombre(texte)).toBeNull(); });
});
