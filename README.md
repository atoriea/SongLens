# SongLens

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [Français](README.fr.md)

Identify music playing on your computer. See the title and artist in a quick panel, copy the result, or open the song page.

## Install

Download the package for your computer from the [latest release](https://github.com/atoriea/SongLens/releases/latest).

- **Windows 10 or 11 (x64).** Open the portable EXE. Use **Settings → Start at login** to control startup.
- **macOS 15 or later.** Choose the arm64 ZIP for Apple silicon or x64 for Intel. Unzip it, move SongLens to **Applications**, and allow system audio recording when prompted. If macOS blocks the first launch, review **System Settings → Privacy & Security**.

Press **Ctrl+Shift+Space** on Windows or **Control+Shift+Space** on macOS to identify a song. **Alt+Space** or **Option+Space** opens the quick panel. Change the shortcuts and the interface language in **Settings**. The interface supports English, Korean, and Japanese.

## Updates

From 1.9.0, SongLens downloads new stable versions from GitHub in the background and installs them when you quit the app. Open **Settings → Software updates** to check manually or restart to apply a downloaded update. Install 1.9.0 manually once if you use an older version.

## Recognition and privacy

SongLens captures system audio during a search and sends an audio fingerprint to Shazam. For lyric matching, it transcribes audio locally, sends short lyric excerpts to Apple Music, and checks candidates against LRCLIB. The first lyric search downloads a 574 MB model. You can turn lyric matching off in Settings.

## Development

Run `npm ci`, then `npm start`. Run `npm test` to test or `npm run package:win` and `npm run package:mac` on the target OS to package. Windows transcription needs the Visual C++ x64 runtime. Building the macOS transcription engine requires Xcode Command Line Tools and CMake.

[MIT license](LICENSE)
