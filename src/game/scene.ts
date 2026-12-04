// いないいないばあの場面。草むら・箱・葉っぱの後ろに、別々の絵が 1 つずつ隠れる。
// 絵は 21 種類を出し切るまで重ならない（7 場面で一巡。そのあと混ぜ直す）。背景は順にめぐる。

import type { Item, ItemsFile } from '../common/assets';

/** 隠れる場所。ID は `place/<id>.webp` と同じ */
export const PLACES = ['grass', 'box', 'leaf'] as const;
export type Place = (typeof PLACES)[number];
/** 1 つの隠れ場所（場所と、後ろにいる絵） */
export type Hideout = { place: Place; item: Item };
/** hideouts は PLACES と同じ数で、並びは混ぜてある。background は 0〜BACKGROUNDS-1 */
export type Scene = { background: number; hideouts: Hideout[] };
/** 背景の色の数（緑の野原・水色・うす黄） */
export const BACKGROUNDS = 3;

function shuffled<T>(list: readonly T[], random: () => number): T[] {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j] as T, a[i] as T];
  }
  return a;
}

/** 場面を 1 つずつ返す。山の絵を使い切るまで、絵は重ならない。山が足りなくなったら、混ぜ直した山から足す（同じ場面に同じ絵を入れない） */
export function createSceneDeck(
  file: ItemsFile,
  random: () => number = Math.random,
): { next(): Scene } {
  const need = PLACES.length;
  if (file.items.length < need) {
    throw new Error(
      `絵が足りない: いないいないばあには ${need} 個以上の絵が要るが、items.json には ${file.items.length} 個しかない`,
    );
  }
  let pile: Item[] = [];
  let count = 0;

  const draw = (): Item[] => {
    const picked: Item[] = [];
    while (picked.length < need) {
      if (pile.length === 0) {
        pile = shuffled(file.items, random);
      }
      // 足した山に、この場面で使った絵があれば、後ろへ回す
      const at = pile.findIndex((item) => !picked.includes(item));
      if (at < 0) {
        pile = shuffled(file.items, random);
        continue;
      }
      picked.push(...pile.splice(at, 1));
    }
    return picked;
  };

  return {
    next() {
      const items = draw();
      const places = shuffled(PLACES, random);
      const background = count % BACKGROUNDS;
      count++;
      return {
        background,
        hideouts: places.map((place, i) => ({ place, item: items[i] as Item })),
      };
    },
  };
}
