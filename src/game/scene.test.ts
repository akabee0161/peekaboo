import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseItems } from '../common/assets';
import { BACKGROUNDS, PLACES, createSceneDeck } from './scene';
import { only, seeded } from './test-helpers';

// 実物の items.json（21 種類）で確かめる
const file = parseItems(JSON.parse(readFileSync('public/chiiku/items.json', 'utf-8')));

describe('createSceneDeck', () => {
  it('makes scenes of 3 hideouts with the 3 places once each', () => {
    for (let seed = 0; seed < 200; seed++) {
      const deck = createSceneDeck(file, seeded(seed));
      for (let i = 0; i < 10; i++) {
        const scene = deck.next();
        expect(scene.hideouts).toHaveLength(PLACES.length);
        expect(scene.hideouts.map((h) => h.place).sort()).toEqual([...PLACES].sort());
      }
    }
  });

  it('uses 21 different items in 7 scenes, and the next 7 scenes use them all again', () => {
    for (let seed = 0; seed < 200; seed++) {
      const deck = createSceneDeck(file, seeded(seed));
      for (let round = 0; round < 3; round++) {
        const ids = Array.from({ length: 7 }, () => deck.next()).flatMap((s) =>
          s.hideouts.map((h) => h.item.id),
        );
        expect(ids).toHaveLength(21);
        expect(new Set(ids).size).toBe(21);
        expect([...new Set(ids)].sort()).toEqual(file.items.map((i) => i.id).sort());
      }
    }
  });

  it('never puts the same item twice in one scene', () => {
    // 21 が 3 で割り切れない数でも、場面の境目（残りと混ぜ直し）で同じ絵が重ならない
    for (let seed = 0; seed < 200; seed++) {
      const deck = createSceneDeck(only({ animal: 4, food: 3 }), seeded(seed));
      for (let i = 0; i < 30; i++) {
        const ids = deck.next().hideouts.map((h) => h.item.id);
        expect(new Set(ids).size).toBe(ids.length);
      }
    }
  });

  it('mixes the order of the places', () => {
    const seen: Set<string>[] = PLACES.map(() => new Set());
    for (let seed = 0; seed < 200; seed++) {
      const deck = createSceneDeck(file, seeded(seed));
      for (let i = 0; i < 7; i++) {
        deck.next().hideouts.forEach((h, pos) => {
          seen[pos]?.add(h.place);
        });
      }
    }
    for (const s of seen) expect([...s].sort()).toEqual([...PLACES].sort());
  });

  it('goes round the backgrounds in order', () => {
    const deck = createSceneDeck(file, seeded(1));
    const backgrounds = Array.from({ length: 2 * BACKGROUNDS + 1 }, () => deck.next().background);
    expect(backgrounds).toEqual([0, 1, 2, 0, 1, 2, 0]);
  });

  it('throws an error naming what is missing', () => {
    expect(() => createSceneDeck(only({ animal: 2 }))).toThrow(/3/);
    expect(() => createSceneDeck(only({ animal: 2 }))).toThrow(/2/);
  });
});
