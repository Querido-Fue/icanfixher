# I Can Fix Her!

[게임 실행](https://jukchang.com/game/icanfixher/) · [그래픽 개선 현황](GRAPHICS_PROGRESS.md)

## 웹 버전 실행과 배포

Node 22.18 이상에서 저장소 루트의 `npm ci`로 도구를 설치합니다. `npm run dev`로 로컬 Worker를 실행한 뒤 `/game/icanfixher/`를 엽니다. 로컬에서는 공용 API 연결 없이도 게임의 기본 대화를 확인할 수 있습니다.

1. `npm run check`로 게임 파일을 선별하고 경로, API 전달 범위, 배포 파일 및 Wrangler 모의 배포를 검사합니다.
2. `node evaluation/test_visuals.mjs`로 Chrome에서 실제 빌드의 입력과 WebGL 렌더링을 확인합니다. Edge는 환경 변수 `AERO_BROWSER=msedge`로 선택할 수 있습니다.
3. 배포 권한이 있는 Cloudflare 계정에서 `npm run deploy`를 실행합니다. 검사를 반복한 다음 Wrangler가 `icanfixher-game`을 직접 배포합니다. 원격 설정 충돌 시 배포가 중단됩니다.
4. `npm run verify`로 공개 경로, 빌드 식별자, 파일 내용과 이전 배경의 삭제를 확인합니다. `node evaluation/test_visuals.mjs --production`은 같은 브라우저 검사를 공개 주소에서 실행하며 대화 생성 요청은 차단합니다.

공개 경로는 `jukchang.com/game/icanfixher`와 그 하위 경로입니다. `deploy/build.mjs`가 웹 엔진, 라이선스, 장면별 상수에서 참조하는 에셋만 `dist`에 모읍니다. 게임의 `/api` 요청은 서비스 바인딩을 통해 기존 AERO API로 전달합니다. 게임 배포에는 별도의 모델 키가 필요하지 않습니다. GitHub Pages는 이전 링크의 이동 안내만 제공합니다.

## 여름 만 배경 제작

`node art/aero/capture.mjs`는 GLSL과 Canvas로 풍경, 수면 노말맵, 해안 마스크와 파동 감쇠 맵을 그려 `evaluation/artifacts/aero-lab/art`에 캡처합니다. 미리보기에는 `--fast`, 게임용 파일을 갱신할 때는 `--apply`를 사용합니다.
