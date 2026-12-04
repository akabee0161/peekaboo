# いないいないばあ Handover

## 進捗
作業: 幼児向け知育ゲーム
工程:
1. 共通素材を作る（forge のコピー・21 種類の絵・声・鳴き声・copy-assets.sh）（完了）
2. なまえタッチを作って公開する（完了）
3. ひな形を作り、残りの 8 本を作って公開する ← 今ここ（6 本目の peekaboo は実装済み。公開の手順が残っている）
段階: 実装（8 本中 5 本）
次にやること:
- この PR（→ main）のマージと、本番の deploy の確認
- ankardo のカタログに登録する（`site/content/games/peekaboo.json`・`_redirects`・スクリーンショット）
- `develop` を作り、プレビューが Access の後ろにあることを確かめる
- personal-work-hub のリンク集に足す

## 今の状態

- 遊びは実装済み。自由遊びで、区切り・点・記録はない。草むら・箱・葉っぱの後ろに、別々の絵が隠れていて、タッチすると「ばー！」と出てきて名前を言う。3 つ出たら次の場面（背景の色と絵が替わる。7 場面で 21 種類を一巡）。決まりは `CLAUDE.md` の「このゲームの遊びの決まり」
- 場面は `src/game/scene.ts`（`createSceneDeck`）、遊びは `src/game/game.ts`、見た目は `src/style.css`。場所の絵の上辺の位置（`--cover`）と見せる量（`--reveal`）は、`place/` の絵ごとの値で、絵を差し替えたら測り直す
- 声は「ばー！」（`voice/baa.wav`）と名前の声。鳴き声は使わない（`--no-cry`）。クレジットは `VOICEVOX:ずんだもん` の 1 行
- 素材（`public/chiiku/`）は、ankardo の `scripts/copy-assets.sh chiiku . --no-cry` で入れる。手で直さない。場所の絵（`place/`）は ankardo の `shared-assets/chiiku/place/` が正
- 共通部分（`src/common/`）は ankardo のひな形の写し。共通部分の課題は ankardo の ISSUES.md にある。ひな形を直してから写す
