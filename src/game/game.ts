// いないいないばあの遊び。草むら・箱・葉っぱの後ろに、絵が少しだけ見えている。
// タッチすると「ばー！」と出てきて、名前を言う。出た絵はその場に残り、もう一度タッチすると名前だけをもう一度言う。
// 3 つ出たら、名前を読み終えて NEXT_SCENE_MS 後に次の場面（背景の色と、隠れる絵が替わる）。自由遊び: 区切り・点・記録はない。

import { attachActivate } from '../common/activate';
import { type ItemsFile, assetUrl } from '../common/assets';
import type { AudioPlayer } from '../common/audio';
import { createBouncer } from '../common/bounce';
import { createExitButton } from '../common/exit-button';
import { createHelp } from '../common/help';
import { type Hideout, type Place, type Scene, createSceneDeck } from './scene';

export type GameDeps = {
  file: ItemsFile;
  audio: AudioPlayer;
  /** ゲームを終えるとき（⏏ の長押し）。タイトル画面に戻る */
  onExit: () => void;
  /** 場面の並びを決める乱数（テスト用。既定は Math.random） */
  random?: () => number;
};

/** 3 つ目の名前を読み終えてから、次の場面を出すまでの間 */
export const NEXT_SCENE_MS = 1200;

const BAA_URL = () => assetUrl('voice/baa.wav');

// 声は読まないので、場所の名前は支援技術のための説明（隠れている絵の名前は出さない）
const PLACE_LABEL: Record<Place, string> = { grass: 'くさむら', box: 'はこ', leaf: 'はっぱ' };

function img(className: string, src: string): HTMLImageElement {
  const el = document.createElement('img');
  el.className = className;
  el.src = src;
  el.alt = '';
  el.draggable = false;
  return el;
}

export function startGame(root: HTMLElement, deps: GameDeps): void {
  const { file, audio, onExit } = deps;
  const deck = createSceneDeck(file, deps.random ?? Math.random);
  const bouncer = createBouncer();

  let found = 0;
  let total = 0;
  // 場面を替える・終えるたびに増やす。古い場面の声の続き（鳴り終わった後）が、後から先へ進めないように
  let turn = 0;
  let nextTimer: ReturnType<typeof setTimeout> | undefined;

  const stopAll = () => {
    turn++;
    clearTimeout(nextTimer);
    nextTimer = undefined;
    bouncer.clear();
  };

  /** 声を最後まで鳴らす。false は、切られた印（⏏・別の声）。読み込めなくても、遊びは止めずに続ける（true） */
  const say = async (url: string): Promise<boolean> => {
    try {
      return await audio.playToEnd(url);
    } catch (error) {
      console.error(error);
      return true;
    }
  };

  const exit = createExitButton(() => {
    stopAll();
    audio.stop();
    onExit();
  });
  const help = createHelp();

  const row = document.createElement('div');
  row.className = 'hideouts';
  const screen = document.createElement('main');
  screen.className = 'play-screen';
  screen.append(exit, help, row);

  /** 全部出ていて、まだ次の場面を待っていなければ、待ちを始める（名前を読み終えたときに呼ぶ） */
  const maybeAdvance = (mine: number) => {
    if (mine !== turn || found < total || nextTimer !== undefined) return;
    nextTimer = setTimeout(nextScene, NEXT_SCENE_MS);
  };

  const build = (hideout: Hideout, mine: number): HTMLButtonElement => {
    const { place, item } = hideout;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'hideout';
    button.dataset.place = place;
    button.dataset.id = item.id;
    button.setAttribute('aria-label', PLACE_LABEL[place]);
    const pic = img('pic', assetUrl(`img/${item.id}.webp`));
    // 絵は場所の後ろ（先に置く）。出てくると、wrap ごと上へ動いて前に出る
    const wrap = document.createElement('span');
    wrap.className = 'pic-wrap';
    wrap.append(pic);
    button.append(wrap, img('place', assetUrl(`place/${place}.webp`)));

    // 声の途中の再タッチ・連打で、「ばー！」や名前を二重に鳴らさない
    let busy = false;
    attachActivate(button, () => {
      if (busy) return;
      busy = true;
      // 次の場面を待っている間の再タッチは、待ちをやめる（名前の途中で場面が替わらないように）。名前を読み終えたら、maybeAdvance があらためて待つ
      clearTimeout(nextTimer);
      nextTimer = undefined;
      bouncer.bounce(pic);
      const wasFound = button.classList.contains('found');
      if (!wasFound) {
        button.classList.add('found');
        found++;
      }
      void (async () => {
        try {
          if (!wasFound && !(await say(BAA_URL()))) return;
          if (mine !== turn) return;
          if (!(await say(assetUrl(`voice/${item.id}.wav`)))) return;
          maybeAdvance(mine);
        } finally {
          busy = false;
        }
      })();
    });
    return button;
  };

  function render(scene: Scene) {
    stopAll();
    found = 0;
    total = scene.hideouts.length;
    const mine = turn;
    screen.dataset.bg = String(scene.background);
    audio.preload([BAA_URL(), ...scene.hideouts.map((h) => assetUrl(`voice/${h.item.id}.wav`))]);
    row.replaceChildren(...scene.hideouts.map((h) => build(h, mine)));
  }

  function nextScene() {
    nextTimer = undefined;
    render(deck.next());
  }

  render(deck.next());
  root.replaceChildren(screen);
}
