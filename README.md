# はてブDiff

はてなブックマークのページで、**前回訪問時からの差分**を可視化する Chrome 拡張です。

- 初見のエントリーに **`NEW`** バッジ
- 前回見たエントリーで users 数が増えていれば **`+N`** バッジ
- ポップアップから **はっきり / おとなしい** の表示スタイルを切り替え可能
- 記録は 30 日で自動失効（ローカル保存のみ、外部送信なし）

## インストール (開発者モード)

1. Chrome で `chrome://extensions/` を開く
2. 右上の「デベロッパーモード」をオン
3. 「パッケージ化されていない拡張機能を読み込む」をクリック
4. このディレクトリ (`hatebu-diff/`) を選択

## 配布用 ZIP

Chrome Web Store にアップロードする ZIP は次です。

- [`dist/hatebu-diff-0.1.0.zip`](/Users/shinji_kitagawa/work/hatebu-diff/dist/hatebu-diff-0.1.0.zip)

含まれるのは拡張本体のみです。

- `manifest.json`
- `content.js`
- `popup.html`
- `popup.js`
- `styles.css`
- `icons/`

## Playwright CLI メモ

このリポジトリには [`/Users/shinji_kitagawa/work/hatebu-diff/.playwright/cli.config.json`](/Users/shinji_kitagawa/work/hatebu-diff/.playwright/cli.config.json) を置いてあり、`playwright-cli` は自動でこれを読み込みます。

- `browser.cdpTimeout`: `120000` ms
- `timeouts.action`: `15000` ms
- `timeouts.navigation`: `120000` ms

`playwright-cli attach --cdp=chrome` のような接続で待ち時間が足りない場合、この設定が使われます。

## 対象ページ

`https://b.hatena.ne.jp/*` 全般
（ホットエントリー、新着、カテゴリ別、サイト別など）

## ファイル構成

```
hatebu-diff/
├── manifest.json    # 拡張機能のマニフェスト (MV3)
├── content.js       # エントリー抽出 & バッジ付与
├── styles.css       # バッジのスタイル
├── popup.html       # ツールバーから開くポップアップ
├── popup.js         # ポップアップの統計表示とリセット
└── icons/           # 16 / 48 / 128 px のアイコン
```

補助ファイル:

- [`dist/`](/Users/shinji_kitagawa/work/hatebu-diff/dist) Chrome Web Store 提出用 ZIP
- [`docs/privacy-policy.html`](/Users/shinji_kitagawa/work/hatebu-diff/docs/privacy-policy.html) 公開用プライバシーポリシー
- [`store-assets/`](/Users/shinji_kitagawa/work/hatebu-diff/store-assets) ストア掲載文、ポリシー原稿、画像素材

## 動作の仕組み

1. 各ページで `users` 数を含むリンクを走査し、対象記事の URL を抽出
2. 記事見出しがブラウザの視野に入ったタイミングで、その記事だけを記録
3. `chrome.storage.local` に `{ url: { users, firstSeen, lastSeen } }` 形式で保存
4. 次回以降、保存済みの値と比較して差分を表示

### 記録タイミング

- ページを開いただけでは未記録
- **記事見出しが視野に入った時点で、その記事を初めて見た** とみなして記録
- まだ見ていない記事は記録されないため、下の方の記事はスクロールするまで `NEW` 判定に影響しない

### 同じ記事のクールダウン (15分)

リロードしてすぐ差分が消えると使い勝手が悪いため、
**同じ記事については直近15分以内に再記録せず、差分表示だけを行います**。

- 15分以内に再訪した記事は、前回見た時点との差分をそのまま表示
- 15分経過後に再び視野に入ると、その記事だけ新しい基準値へ更新
- ポップアップの「見えた記事を今すぐ再記録」で、次に視野に入った記事から強制的に更新可能

## 注意

本ツールは株式会社はてなが提供する公式サービスではありません。
はてなブックマークの非公式クライアントツールです。

## Chrome Web Store メモ

ストア掲載用の原稿とポリシーは次にあります。

- [`store-assets/listing-ja.md`](/Users/shinji_kitagawa/work/hatebu-diff/store-assets/listing-ja.md)
- [`store-assets/privacy-policy.md`](/Users/shinji_kitagawa/work/hatebu-diff/store-assets/privacy-policy.md)
- [`store-assets/privacy-policy.html`](/Users/shinji_kitagawa/work/hatebu-diff/store-assets/privacy-policy.html)

Chrome Web Store の `プライバシー` タブには、ローカルファイルではなく外部公開 URL が必要です。
GitHub Pages を使う場合は [`docs/privacy-policy.html`](/Users/shinji_kitagawa/work/hatebu-diff/docs/privacy-policy.html) を公開対象にします。

## ライセンス

MIT
