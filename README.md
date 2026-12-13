# I Can Fix Her!

[게임 실행](https://jukchang.com/game/icanfixher/) · [그래픽 개선 현황](GRAPHICS_PROGRESS.md)

## 방송 조작

방송실 모니터를 눌러 닉네임과 방송 주제를 고릅니다. 레코드를 누르면 플레이 가이드가 열립니다. 방송 화면은 [Wireframe ver3 오른쪽 2번안](https://www.figma.com/design/210aqwwaZnWqVC0zGmNixo/i-can-fix-her-?node-id=59-2)에 맞췄습니다.

| 조작 | 동작 |
| --- | --- |
| 종이비행기 또는 Enter | 채팅 입력창 열기. Enter로 전송하고 Esc로 초안을 보존한 채 접기 |
| 파란 구슬 | 방송마다 남은 채팅 횟수 표시 |
| 자막 오른쪽 휴지통 | 빨간 핵심 채팅 즉시 삭제 |
| 빨간 핵심 채팅 | 강퇴와 무시 선택 |
| 왼쪽 위 말풍선 | 지난 채팅에서 작성자와 전문 확인 |
| 오른쪽 위 LIVE | 방송 지표 열기와 닫기 |
| 후원 카드 아래 여섯 버튼 | 시청자가 보낸 후원에 응답 |

## 웹 버전 실행과 배포

Node 22.18 이상에서 저장소 루트의 `npm ci`로 도구를 설치합니다. `npm run dev`로 로컬 Worker를 실행한 뒤 `/game/icanfixher/`를 엽니다. 로컬에서는 공용 API 연결 없이도 게임의 기본 대화를 확인할 수 있습니다.

1. `npm run check`로 게임 파일을 선별하고 경로, API 전달 범위, 배포 파일 및 Wrangler 모의 배포를 검사합니다.
2. `npm run test:ui`로 실제 빌드를 Chrome에서 실행합니다. 방송실 카메라, 입력과 WebGL, 방송 전 구간의 자막과 조작 위치, 화면 키보드와 결과를 확인합니다. Edge는 환경 변수 `AERO_BROWSER=msedge`로 선택할 수 있습니다.
3. 배포 권한이 있는 Cloudflare 계정에서 `npm run deploy`를 실행합니다. 검사를 반복한 다음 Wrangler가 `icanfixher-game`을 직접 배포합니다. 원격 설정 충돌 시 배포가 중단됩니다.
4. `npm run verify`로 공개 주소, 빌드 식별자, 캐릭터 원본과 이전 배경 네 파일의 삭제를 확인합니다. `npm run verify -- --all`은 전체 파일을 대조하고 공개 응답으로 빌드의 SHA-256을 재계산합니다.
5. `node evaluation/test_wireframe_v3.mjs --production`과 `node evaluation/test_broadcast_topics.mjs --production`으로 공개 게임의 시안 좌표와 다섯 주제를 검사합니다. 브라우저 검사는 모델 호출을 차단합니다. 영상 로딩 중단 검사는 로컬에서만 실행합니다.

공개 경로는 `jukchang.com/game/icanfixher`와 그 하위 경로입니다. `deploy/build.mjs`가 웹 엔진, 라이선스, 장면별 상수에서 참조하는 에셋만 `dist`에 모읍니다. 게임의 `/api` 요청은 서비스 바인딩을 통해 기존 AERO API로 전달합니다. 게임 배포에는 별도의 모델 키가 필요하지 않습니다. GitHub Pages는 이전 링크의 이동 안내만 제공합니다.

Windows에서 로컬 NW.js 실행 파일과 라이브러리가 있다면 `npm run test:desktop`으로 별도 프로필에서 게임을 점검할 수 있습니다. 테스트는 빌드 복사본을 사용합니다.

## 방송실과 여름 만 배경 제작

[방송실 렌더링 절차](art/studio/README.md)에 Blender와 FFmpeg로 정지 화면, 이동 영상과 모니터 투영 좌표를 재현하는 방법이 있습니다.

`node art/aero/capture.mjs`는 GLSL과 Canvas로 풍경, 수면 노말맵, 해안 마스크와 파동 감쇠 맵을 그려 `evaluation/artifacts/aero-lab/art`에 캡처합니다. 미리보기에는 `--fast`, 게임용 파일을 갱신할 때는 `--apply`를 사용합니다.
