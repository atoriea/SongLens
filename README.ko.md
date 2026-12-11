# SongLens

[English](README.md) · [한국어](README.ko.md) · [日本語](README.ja.md) · [Français](README.fr.md)

컴퓨터에서 재생 중인 음악을 찾습니다. 빠른 패널에서 곡과 아티스트를 확인하고 결과를 복사하거나 곡 페이지를 열 수 있습니다.

## 설치

[최신 릴리스](https://github.com/atoriea/SongLens/releases/latest)에서 컴퓨터에 맞는 파일을 받으세요.

- **Windows 10·11 (x64)**. 포터블 EXE를 실행하세요. **설정 → 로그인 시 자동 시작**에서 자동 실행을 관리할 수 있습니다.
- **macOS 15 이상**. Apple Silicon은 arm64, Intel은 x64 ZIP을 받으세요. 압축을 풀어 SongLens를 **응용 프로그램**에 옮기고, 안내가 나오면 시스템 오디오 녹음을 허용하세요. 첫 실행이 차단되면 **시스템 설정 → 개인정보 보호 및 보안**을 확인하세요.

Windows에서는 **Ctrl+Shift+Space**, macOS에서는 **Control+Shift+Space**를 누르면 바로 곡을 찾습니다. **Alt+Space** 또는 **Option+Space**로 빠른 패널을 엽니다. 설정에서 단축키와 앱 언어를 바꿀 수 있습니다. 앱은 영어, 한국어, 일본어를 지원합니다.

## 업데이트

1.9.0부터 새 정식 버전을 GitHub에서 자동으로 내려받고 앱을 종료할 때 설치합니다. **설정 → 소프트웨어 업데이트**에서 직접 확인하거나, 재시작하여 내려받은 업데이트를 적용할 수 있습니다. 이전 버전을 쓰고 있다면 1.9.0은 한 번 직접 설치하세요.

## 인식 방식과 개인정보

검색하는 동안 시스템 오디오를 캡처해 Shazam에 오디오 지문을 보냅니다. 가사 검색은 기기에서 음원을 문자로 변환한 뒤 짧은 가사 구절을 Apple Music에서 검색하고 LRCLIB로 후보를 확인합니다. 첫 가사 검색 때 574MB 모델을 다운로드합니다. 설정에서 가사 검색을 끌 수 있습니다.

## 개발

`npm ci` 후 `npm start`를 실행하세요. 테스트는 `npm test`, 패키징은 대상 운영체제에서 `npm run package:win` 또는 `npm run package:mac`을 사용합니다. Windows 가사 인식에는 Visual C++ x64 런타임이 필요합니다. macOS 가사 인식 엔진을 빌드하려면 Xcode Command Line Tools와 CMake가 필요합니다.

[MIT 라이선스](LICENSE)
