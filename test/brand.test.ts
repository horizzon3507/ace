import test from 'node:test';
import assert from 'node:assert/strict';
import { brand, type BrandPalette } from '../src/brand.js';

test('brand e imutavel e contem cores RGB de 24 bits validas', () => {
  assert.equal(Object.isFrozen(brand), true);
  const palette: BrandPalette = brand;
  for (const [name, value] of Object.entries(palette)) {
    assert.equal(Number.isInteger(value), true, name);
    assert.ok(value >= 0 && value <= 0xffffff, `${name} fora de 0..0xffffff`);
  }
});

test('novo Canary usa Electric e preserva Ace Blue, olhos, estados e legado', () => {
  assert.equal(brand.canary, 0x165df5);
  assert.equal(brand.canaryDeprecated, 0xf5841f);
  assert.equal(brand.primary, 0x648de5);
  assert.equal(brand.eyes, 0xf1f1f1);
  assert.equal(brand.online, 0x34b878);
  assert.equal(brand.error, 0xe53e3e);
  assert.equal(brand.unstable, 0x8c919a);
});
