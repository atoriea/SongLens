# SongLens

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [Français](README.fr.md)

パソコンで再生中の曲を検索します。クイックパネルで曲名とアーティストを確認し、結果のコピーや楽曲ページの表示ができます。

## インストール

[最新リリース](https://github.com/atoriea/SongLens/releases/latest)から、お使いのパソコンに合ったファイルをダウンロードしてください。

- **Windows 10・11（x64）**。ポータブル版の EXE を起動します。**設定 → ログイン時に起動**で自動起動を切り替えられます。
- **macOS 15 以降**。Apple シリコンでは arm64、Intel では x64 の ZIP を選びます。展開した SongLens を**アプリケーション**に移し、システムオーディオの収録を許可します。初回起動がブロックされたら、**システム設定 → プライバシーとセキュリティ**を確認してください。

**Ctrl+Shift+Space**（Windows）または **Control+Shift+Space**（macOS）で曲を検索します。**Alt+Space** または **Option+Space** でクイックパネルが開きます。設定でショートカットと表示言語を変更できます。表示言語は英語、韓国語、日本語に対応しています。

## 楽曲検索とプライバシー

検索中にシステムオーディオを収録し、音声の特徴データを Shazam に送信します。歌詞検索では端末上で文字起こしを行い、短い歌詞を Apple Music で検索し、候補を LRCLIB で照合します。初回の歌詞検索時に 574 MB のモデルをダウンロードします。歌詞検索は設定から無効にできます。

## 開発

`npm ci` の後に `npm start` を実行します。テストには `npm test`、配布ファイルの作成には対象 OS 上で `npm run package:win` または `npm run package:mac` を使います。Windows の文字起こしには Visual C++ x64 ランタイムが必要です。macOS で文字起こしエンジンをビルドするには Xcode Command Line Tools と CMake が必要です。

[MIT ライセンス](LICENSE)
