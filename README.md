# image-transparent

이미지에서 지정한 색을 투명으로 바꿔 새 파일로 저장하는 Node.js CLI 프로그램입니다.

## 설치

```bash
npm install
```

## 사용법

```bash
node src/cli.js <입력파일> [출력파일] [색상] [허용범위] [--border-connected]
```

가장 짧게는 입력 파일만 넣으면 됩니다. 이 경우 출력 파일은 `<입력파일명>-transparent.png`, 투명화할 색상은 흰색(`#ffffff`), 허용 범위는 `0`으로 처리됩니다.

```bash
node src/cli.js input.png
```

허용 범위는 `0`부터 `100`까지의 숫자입니다. `0`이면 지정한 색과 완전히 같은 픽셀만 투명해지고, `100`이면 모든 색이 투명해집니다.

예시:

```bash
node src/cli.js input.png
node src/cli.js input.png 15
node src/cli.js input.png output.png
node src/cli.js input.png output.png --color "#ffffff"
node src/cli.js input.png "#ffffff"
node src/cli.js input.png "#ffffff" 25
node src/cli.js input.png output.png "255,255,255" 40
node src/cli.js input.png output.png --color "rgb(255, 255, 255)" --tolerance 8
node src/cli.js input.png output.png --border-connected
node src/cli.js input.png output.png --color "#ffffff" --tolerance 8 --edge-only
```

PowerShell에서는 `#ffffff`처럼 `#`가 들어간 색상은 반드시 따옴표로 감싸야 합니다.

## 기본값

- 출력 파일: `<입력파일명>-transparent.png`
- 투명화할 색상: `#ffffff`
- 허용 범위: `0`

## 옵션

- `-c, --color <색상>`: 투명으로 바꿀 색상입니다. `#fff`, `#ffffff`, `255,255,255`, `rgb(255,255,255)` 형식을 지원합니다. 기본값은 `#ffffff`입니다.
- `-t, --tolerance <0-100>`: 투명화할 색상과 얼마나 가까운 색까지 지울지 정하는 값입니다. 기본값은 `0`이며, `100`이면 모든 색이 투명해집니다.
- `--border-connected`, `--edge-only`: 이미지의 가장 바깥쪽 테두리에서 시작해 상하좌우로 이어진 대상 색상 픽셀만 투명화합니다. 이미지 내부에 따로 떨어져 있는 같은 색상은 유지됩니다.
- `-h, --help`: 도움말을 출력합니다.

투명도를 저장하려면 출력 파일은 `png`, `webp`, `avif`, `tif`처럼 알파 채널을 지원하는 형식을 사용하세요. `jpg`/`jpeg`는 투명도를 저장할 수 없습니다.

## 직접 실행 파일처럼 사용하기

```bash
npm link
image-transparent input.png
image-transparent input.png output.png --color "#ffffff"
```
