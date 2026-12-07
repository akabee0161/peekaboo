import { type Mock, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AudioPlayer } from '../common/audio';
import { NEXT_SCENE_MS, startGame } from './game';
import { PLACES } from './scene';
import { ITEMS_21, seeded } from './test-helpers';

function fire(el: Element, type: string) {
  el.dispatchEvent(new Event(type, { bubbles: true }));
}

/** Promise の続き（then）を流し切る */
async function flush() {
  for (let i = 0; i < 20; i++) await Promise.resolve();
}

type Pending = { url: string; resolve: (done: boolean) => void };

/** playToEnd は、テストが finish() を呼ぶまで鳴り続ける。stop() と、別の playToEnd で、前の音は false になる */
function fakeAudio() {
  const pending: Pending[] = [];
  const audio = {
    unlock: vi.fn(),
    play: vi.fn().mockResolvedValue(undefined),
    playToEnd: vi.fn((url: string) => {
      // 本物と同じく、鳴っている音は新しい音に切られる
      for (const p of pending.splice(0)) p.resolve(false);
      return new Promise<boolean>((resolve) => pending.push({ url, resolve }));
    }),
    preload: vi.fn(),
    stop: vi.fn(() => {
      for (const p of pending.splice(0)) p.resolve(false);
    }),
  };
  /** 鳴っている音を最後まで鳴らす。続けて次の音が鳴ったら、それも最後まで鳴らす（「ばー！」→ 名前） */
  const finish = async () => {
    for (let i = 0; i < 4; i++) {
      await flush();
      const p = pending.shift();
      if (!p) return;
      p.resolve(true);
    }
    await flush();
  };
  return { audio, finish, pending };
}

describe('startGame', () => {
  let root: HTMLElement;
  let fake: ReturnType<typeof fakeAudio>;
  let audio: AudioPlayer;
  let onExit: Mock<() => void>;

  const hideouts = () => [...root.querySelectorAll<HTMLButtonElement>('.hideout')];
  const idOf = (h: HTMLElement) => h.dataset.id ?? '';
  const founds = () => root.querySelectorAll('.hideout.found').length;
  const playedToEnd = () => (fake.audio.playToEnd.mock.calls as [string][]).map(([url]) => url);
  const baas = () => playedToEnd().filter((u) => u.endsWith('/voice/baa.wav'));
  const sceneIds = () => hideouts().map(idOf);

  const touch = (h: HTMLElement) => fire(h, 'pointerdown');
  const find = async (h: HTMLElement) => {
    touch(h);
    await fake.finish();
  };

  const start = (file = ITEMS_21) => {
    document.body.replaceChildren();
    root = document.createElement('div');
    document.body.append(root);
    startGame(root, { file, audio, onExit, random: seeded(7) });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    fake = fakeAudio();
    audio = fake.audio as unknown as AudioPlayer;
    onExit = vi.fn();
    start();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('shows the exit and help buttons, 3 hideouts with the 3 places, and no dots or round end', () => {
    expect(root.querySelector('.exit-button')?.textContent).toBe('⏏');
    expect(root.querySelector('.help-button')?.textContent).toBe('？');
    expect(hideouts()).toHaveLength(3);
    const places = hideouts().map((h) => h.dataset.place);
    expect([...places].sort()).toEqual([...PLACES].sort());
    for (const h of hideouts()) {
      expect(h.querySelector('.place')?.getAttribute('src')).toBe(
        `/chiiku/place/${h.dataset.place}.webp`,
      );
      expect(h.querySelector('.pic')?.getAttribute('src')).toBe(`/chiiku/img/${idOf(h)}.webp`);
    }
    expect(new Set(sceneIds()).size).toBe(3);
    expect(root.querySelector('.dot')).toBeNull();
    expect(founds()).toBe(0);
    expect(fake.audio.playToEnd).not.toHaveBeenCalled();
  });

  it('shows no text of the hidden pictures (no label, no kana)', () => {
    for (const h of hideouts()) {
      const item = ITEMS_21.items.find((i) => i.id === idOf(h));
      expect(root.textContent).not.toContain(item?.kana ?? '');
      expect(h.getAttribute('aria-label')).not.toBe(item?.label);
    }
  });

  it('preloads the voice "baa" and the 3 name voices', () => {
    const urls = fake.audio.preload.mock.calls[0]?.[0] as string[];
    expect(urls).toContain('/chiiku/voice/baa.wav');
    for (const h of hideouts()) expect(urls).toContain(`/chiiku/voice/${idOf(h)}.wav`);
  });

  it('on a hideout: bounces the picture, marks it found, and says baa then the name', async () => {
    const h = hideouts()[0];
    if (!h) throw new Error('no hideout');
    touch(h);
    expect(h.classList.contains('found')).toBe(true);
    expect(h.querySelector('.pic')?.classList.contains('bounce')).toBe(true);
    expect(playedToEnd()).toEqual(['/chiiku/voice/baa.wav']);
    await fake.finish();
    expect(playedToEnd()).toEqual(['/chiiku/voice/baa.wav', `/chiiku/voice/${idOf(h)}.wav`]);
    expect(founds()).toBe(1);
  });

  it('does not say baa twice when the same hideout is mashed or touched while coming out', async () => {
    const h = hideouts()[1];
    if (!h) throw new Error('no hideout');
    touch(h);
    touch(h);
    h.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await flush();
    expect(baas()).toHaveLength(1);
    await fake.finish();
    expect(playedToEnd()).toHaveLength(2);
    expect(founds()).toBe(1);
  });

  it('on a found picture: bounces and says only the name again, and the count does not grow', async () => {
    const h = hideouts()[0];
    if (!h) throw new Error('no hideout');
    await find(h);
    fake.audio.playToEnd.mockClear();
    touch(h);
    expect(h.querySelector('.pic')?.classList.contains('bounce')).toBe(true);
    expect(playedToEnd()).toEqual([`/chiiku/voice/${idOf(h)}.wav`]);
    await fake.finish();
    expect(founds()).toBe(1);
    expect(baas()).toHaveLength(0);
  });

  it('moves to a new scene after all 3 are found, once the voice ends and NEXT_SCENE_MS passes', async () => {
    const before = sceneIds();
    const bg = root.querySelector('.play-screen')?.getAttribute('data-bg');
    for (const h of hideouts()) await find(h);
    expect(founds()).toBe(3);
    expect(sceneIds()).toEqual(before);
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS - 1);
    expect(sceneIds()).toEqual(before);
    await vi.advanceTimersByTimeAsync(1);
    const after = sceneIds();
    expect(after).toHaveLength(3);
    expect(after.some((id) => before.includes(id))).toBe(false);
    expect(founds()).toBe(0);
    expect(root.querySelector('.play-screen')?.getAttribute('data-bg')).not.toBe(bg);
  });

  it('moves on only once, even when found pictures are touched while waiting', async () => {
    for (const h of hideouts()) await find(h);
    const first = hideouts()[0];
    if (!first) throw new Error('no hideout');
    touch(first);
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS * 3);
    const scene2 = sceneIds();
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS * 3);
    expect(sceneIds()).toEqual(scene2);
  });

  it('does not move on in the middle of a name when a found picture is touched while waiting', async () => {
    const before = sceneIds();
    for (const h of hideouts()) await find(h);
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS - 100); // 待ちの終わりの少し前
    const first = hideouts()[0];
    if (!first) throw new Error('no hideout');
    touch(first); // 名前が鳴り始める
    await vi.advanceTimersByTimeAsync(300); // 元の待ちの時刻を過ぎても、名前の途中では替わらない
    expect(sceneIds()).toEqual(before);
    await fake.finish(); // 名前を読み終えてから、あらためて待つ
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS - 1);
    expect(sceneIds()).toEqual(before);
    await vi.advanceTimersByTimeAsync(1);
    expect(sceneIds()).not.toEqual(before);
  });

  it('keeps going to the next scene even if the voices cannot be loaded', async () => {
    fake.audio.playToEnd.mockRejectedValue(new Error('load'));
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const before = sceneIds();
    for (const h of hideouts()) {
      touch(h);
      await flush();
    }
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS);
    expect(sceneIds()).not.toEqual(before);
    expect(error).toHaveBeenCalled();
    expect(root.textContent).not.toMatch(/失敗|エラー|読み込め/);
  });

  it('exits when the exit button is held in the wait before the next scene; never moves on afterwards', async () => {
    const before = sceneIds();
    const exit = root.querySelector('.exit-button');
    if (!exit) throw new Error('no exit button');
    fire(exit, 'pointerdown'); // 長押しの途中（1500ms）で、次の場面の待ち（3 つ目の後 1200ms）に入る
    await vi.advanceTimersByTimeAsync(400);
    for (const h of hideouts()) await find(h);
    expect(sceneIds()).toEqual(before);
    await vi.advanceTimersByTimeAsync(1100);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(fake.audio.stop).toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS * 3);
    expect(sceneIds()).toEqual(before);
  });

  it('does not move on when the exit button is held during the last voice', async () => {
    const [a, b, c] = hideouts();
    if (!a || !b || !c) throw new Error('no hideouts');
    await find(a);
    await find(b);
    touch(c); // 3 つ目の「ばー！」が鳴っている途中
    const exit = root.querySelector('.exit-button');
    if (!exit) throw new Error('no exit button');
    const before = sceneIds();
    fire(exit, 'pointerdown');
    await vi.advanceTimersByTimeAsync(1500);
    await fake.finish();
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS * 3);
    expect(onExit).toHaveBeenCalledTimes(1);
    expect(sceneIds()).toEqual(before);
  });

  it('goes through all 21 items in 7 scenes', async () => {
    const seen = new Set<string>();
    for (let scene = 0; scene < 7; scene++) {
      for (const id of sceneIds()) seen.add(id);
      for (const h of hideouts()) await find(h);
      await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS);
    }
    expect(seen.size).toBe(21);
  });

  it('keeps the exit and help buttons across scenes', async () => {
    const exit = root.querySelector('.exit-button');
    const help = root.querySelector('.help-button');
    for (const h of hideouts()) await find(h);
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS);
    expect(root.querySelector('.exit-button')).toBe(exit);
    expect(root.querySelector('.help-button')).toBe(help);
  });

  it('does not use localStorage', async () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem');
    for (const h of hideouts()) await find(h);
    await vi.advanceTimersByTimeAsync(NEXT_SCENE_MS);
    expect(spy).not.toHaveBeenCalled();
  });
});
