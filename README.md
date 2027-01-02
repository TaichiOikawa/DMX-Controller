<h1 align="center">DMX Controller</h1>


<p align="center">
A Simple <strong>Fader</strong> DMX Controller
</p>

<p align="center">
  <a href="./docs/manual.md">MANUAL</a> ·
  <a href="https://github.com/TaichiOikawa/DMX-Controller/releases">Release</a> ·
  <a href="https://github.com/TaichiOikawa/DMX-Controller/issues">Issues</a> ·
  <a href="./docs/ENGLISH.md">README [ENGLISH]</a>
</p>

---

DMX Controller は、DMX512 対応の照明機器を制御するためのデスクトップアプリです。フェーダーによる手動操作、CUE の作成と再生、音声同期の Timeline、スマートフォンからのリモート操作を 1 つのアプリで行えます。

フェーダー 1 本を DMX 1 チャンネルに対応させたシンプルな操作系で、小規模な舞台、イベント、配信スタジオなどでの使用を想定しています。

- **出力チャンネル**: 1 ユニバース / 512ch、各チャンネル 0–255
- **出力方式**: Art-Net、USB-DMX（Open DMX USB / Raspberry Pi Pico W）
- **配布対象 OS**: Windows x64、macOS（Apple Silicon / Intel）
- **プロジェクト形式**: `.dmxproj`

![DMX Controller の画面](docs/manual-images/overview.jpg)

## **[操作説明書はこちら](./docs/manual.md)**

## **[ダウンロードはこちら](https://github.com/TaichiOikawa/DMX-Controller/releases)**

## 主な機能

### フェーダーと出力モニター

- 512 チャンネルを 32 チャンネルずつのバンクで操作
- チャンネル名・バンク名の設定
- グランドマスター（GM）と BLACKOUT
- GM・BLACKOUT を反映した全チャンネルの出力モニター

### Show / CUE / GROUP

- 複数の Show を 1 つのプロジェクトで管理
- フォルダによる Show の整理
- 操作対象チャンネルのみを保持する CUE とトラッキング
- CUE ごとの Fade In / Fade Out / Delay
- GO / BACK / HOLD による手動進行
- GROUP 内の自動送りとループ
- 本番中の編集を防ぐ SHOW モード
- フェーダーによる一時的な上書き（busking）と RELEASE
- 別プロジェクトからの Show 読み込みとチャンネルパッチ

### Timeline / 音声

- 音声の再生位置に同期した GO 点・CUE 指定ポイントの発火
- メイン音声に加え、効果音などを配置できる 3 本の追加トラック
- 波形表示、クリップの移動、トラックごとの音量・ミュート・ソロ
- トラックごとの音声出力デバイス選択
- 別ウィンドウの音量モニター

### Action / RGB フィクスチャ

- 作業灯や客席灯などの照明状態を Action として保存・呼び出し
- Action の即時適用、フェード付きの切り替え・解除
- R / G / B の 3 チャンネルを束ねたフィクスチャ定義
- 別ウィンドウの RGB カラーピッカー

### リモート操作

- 同一 LAN 上のスマートフォンやタブレットのブラウザーから操作
- QR コードによる接続と 4 桁 PIN による認証
- Show の読み込み、GO / BACK、BLACKOUT、GM、Action などの操作

### プロジェクト

- `.dmxproj` ファイルへの保存、ファイル関連付け
- EDIT モードでの Undo / Redo
- プロジェクト内の音声ファイルの相対パス保存と再リンク


## 基本的な使い方

1. **ファイル → 新規プロジェクト** を選択します。
2. 左側の **＋ Show** で Show を作成し、**読込** を押します。
3. **EDIT** モードで **CUE → ＋ CUE** を選択します。
4. フェーダーを動かして照明状態を作り、必要に応じて Fade In / Fade Out / Delay を設定します。
5. **ファイル → 名前を付けて保存…** から `.dmxproj` ファイルを保存します。
6. **設定 → 接続** で Art-Net または USB-DMX を有効にします。
7. 動作を確認したら **SHOW** モードに切り替え、**GO** または Timeline の **再生** で進行します。

> [!WARNING]
> 出力を有効にすると、EDIT モードでのプレビューも実際の照明機器へ送信されます。接続前に機器の DMX 開始アドレスと動作モードを確認してください。

詳しい操作方法は [操作説明書](docs/manual.md) を参照してください。

## DMX 出力の設定

Art-Net と USB-DMX は初期状態では無効です。**設定 → 接続** から有効化できます。

| 出力方式          | 対応機器・プロトコル                                                     | 主な設定                                     |
| ----------------- | ------------------------------------------------------------------------ | -------------------------------------------- |
| Art-Net           | Art-Net ノード、ビジュアライザー、ソフトウェアノード                     | 送信先 IP、Net、Subnet、Universe、更新レート |
| USB-DMX / OpenDMX | Enttec Open DMX USB などの FTDI ベースのインターフェース                 | シリアルポート                               |
| USB-DMX / Pico W  | Raspberry Pi Pico W のネイティブ USB CDC と DMX-Lighting Serial Protocol | シリアルポート                               |

Art-Net は UDP 6454 を使用します。USB-DMX は切断やオープン失敗を状態表示し、自動再接続を行います。

接続方式、送信先、シリアルポートなどの設定はプロジェクトではなく PC 側のアプリ設定に保存されます。別の PC でプロジェクトを開いた場合は、その PC で接続設定を行ってください。

> [!NOTE]
> DMX-Lighting Serial Protocol とは @TaichiOikawa が制作した [DMX-Lighting for TZ-10D](https://github.com/TaichiOikawa/DMX-Lighting-for-TZ-10D) 専用の通信プロトコルです。詳細はリポジトリを参照してください。

## Timeline の音声ファイル

音声ファイルはプロジェクトから参照されます。別の PC へ移動する場合は、音声ファイルも一緒にコピーしてください。

音源をプロジェクトファイルと同じフォルダー、またはその配下に置いて保存すると相対パスで管理されるため、フォルダーごとの移動が容易です。移動後に音源が見つからない場合は、**ウィンドウ → ファイルを再リンク…** から再指定できます。

## スマートフォンから操作する

1. PC で **設定 → リモート操作** を開き、機能を有効にします。
2. PC と同じ LAN に接続したスマートフォンで、表示された QR コードを読み取るか URL を開きます。
3. PC に表示された 4 桁の PIN を入力します。

リモート操作は平文 HTTP と 4 桁 PIN の簡易認証を使用します。信頼できる LAN 内でのみ使用し、不要になったら無効にしてください。既定の待受ポートは `3939` で、機能は初期状態では無効です。

## キーボードショートカット

| キー                      | 操作                                              |
| ------------------------- | ------------------------------------------------- |
| `Ctrl+N` / `Ctrl+O`       | 新規プロジェクト / 開く                           |
| `Ctrl+S` / `Ctrl+Shift+S` | 上書き保存 / 名前を付けて保存                     |
| `Ctrl+Z` / `Ctrl+Shift+Z` | EDIT モードで元に戻す / やり直す                  |
| `Ctrl+,`                  | 設定を開く                                        |
| `Space`                   | CUE タブでは GO、Timeline タブでは再生 / 一時停止 |
| `→`                       | GO                                                |
| `←` / `Backspace`         | BACK                                              |

入力欄にフォーカスがある場合は、その入力欄のキー操作が優先されます。

## for Developer

### 開発に必要なもの
- Node.js 24.x
- pnpm 11.25.0

### リポジトリの取得と依存関係のインストール
```sh
git clone https://github.com/TaichiOikawa/DMX-Controller.git
cd DMX-Controller
pnpm install --frozen-lockfile
```

### 開発モードで起動
```sh
pnpm dev
```
Vite の開発サーバーと Electron が起動します。Renderer の変更はホットリロードされ、Main / Preload の変更時は Electron が再起動します。

### コマンド

| コマンド          | 内容                                             |
| ----------------- | ------------------------------------------------ |
| `pnpm dev`        | Vite + Electron を開発モードで起動               |
| `pnpm build`      | 型チェック後、Renderer / Main / Preload をビルド |
| `pnpm typecheck`  | TypeScript の型チェック                          |
| `pnpm lint`       | ESLint を実行                                    |
| `pnpm test`       | Vitest の単体テストを実行                        |
| `pnpm test:watch` | テストをウォッチモードで実行                     |

変更を送る前は、次のチェックを実行してください。

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

### ビルド成果物

`pnpm build` を実行すると、主に以下のファイルが生成されます。

| 出力先                      | 内容                          |
| --------------------------- | ----------------------------- |
| `dist/`                     | React で実装された Renderer   |
| `dist-electron/main.js`     | Electron Main プロセス（ESM） |
| `dist-electron/preload.cjs` | Preload（CommonJS）           |

### 配布パッケージの作成

- Windows では `pnpm dist:win` で x64 用 NSIS インストーラーを作成します。
- macOS では `pnpm dist:mac` で Apple Silicon 用（arm64）と Intel 用（x64）の DMG を作成します。

成果物は `release/` に生成されます。Mac 版はアドホック署名のみで Apple の公証を受けていないため、初回起動時に警告が出ることがあります。更新時は Releases から対応する DMG を再取得してください。

### GitHub Actions でのリリース

1. Actions の Release を手動実行すると、両 OS の検証とビルドを行い、Artifacts に保存します。タグを指定して手動実行しても公開されません。
2. 公開時は `package.json` の version を更新してコミットし、同じバージョンに `v` を付けたタグを push します。
3. 両 OS の検証とビルドが成功すると、Windows のインストーラーと更新ファイル、Mac の DMG 2 種をまとめて GitHub Releases に公開します。プレリリース版は GitHub 上でもプレリリースになります。

## アーキテクチャ

DMX の出力ループは、バックグラウンドでスロットリングされる Renderer ではなく Electron の Main プロセス側で実行します。Engine が照明状態の単一の情報源となり、Renderer は操作の意図を IPC で送信して、状態更新を購読します。

```text
┌──────────────────────────────┐      IPC         ┌──────────────────────────────┐
│  Renderer (React)            │ ─── Command ──▶  │  Main / EngineHost           │
│   · Fader / CUE / Show       │                  │   · Engine / Output loop     │
│   · Timeline / Audio         │ ◀── Update ───   │   · IPC / File I/O           │
│   · Output Monitor           │      State       │   · Art-Net / USB-DMX        │
└──────────────────────────────┘                  └──────────────────────────────┘
```

- **Engine**: Electron に依存しない TypeScript 実装。CUE、フェード、合成、Timeline、Undo / Redo などを管理します。
- **EngineHost**: Electron / Node.js 依存の I/O を集約し、Engine と Renderer、出力デバイスを接続します。
- **Renderer**: UI と音声再生を担当し、音声の再生位置を Engine へ報告します。
- **出力クロック**: ドリフトを補正しながら、既定で約 40 Hz の出力を行います。

## ディレクトリ構成

```text
src/
├── engine/       # Electron 非依存の照明エンジンと単体テスト
├── main/         # Electron Main、IPC、Art-Net、USB-DMX、リモートサーバー
├── preload/      # contextBridge による型付き API の公開
├── renderer/     # React UI、Zustand、Timeline、各種コンポーネント
└── shared/       # 共有型、IPC 定義、永続化、設定マイグレーション

docs/             # 操作説明書と画像
scripts/          # Art-Net 受信確認などの補助スクリプト
```

## 技術スタック

| 領域           | 技術                                                 |
| -------------- | ---------------------------------------------------- |
| デスクトップ   | Electron 42                                          |
| UI             | React 19、TypeScript 6、Tailwind CSS 4、lucide-react |
| 状態管理       | Zustand                                              |
| ビルド         | Vite 8、vite-plugin-electron、React Compiler         |
| 音声           | Web Audio API、wavesurfer.js                         |
| DMX 出力       | Node.js `dgram`、serialport                          |
| テスト         | Vitest                                               |
| パッケージング | electron-builder、electron-updater                   |


## ライセンス

このプロジェクトは [Apache License 2.0](./LICENCE.md) の下で公開されています。

Copyright 2026 Taichi Oikawa.
