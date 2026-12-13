# 방송실 장면 만들기

방송실은 Blender에서 Python으로 메시, 재질, 광원과 카메라를 만들고 Cycles로 직접 렌더합니다. 게임은 정지 화면과 이동 구간을 따로 재생합니다. 액정 위에는 게임의 여름 만 셰이더만 투영합니다.

## 재현

저장소 루트에서 실행합니다. 준비한 도구는 Node 22, Chrome, Blender 4.4.1, libvpx와 libwebp를 지원하는 FFmpeg입니다. `blender`와 `ffmpeg`가 PATH에 있어야 합니다. 캡처는 외부 이미지를 다운로드하지 않습니다.

```powershell
npm ci
node art/studio/prints.mjs
blender -b --factory-startup --python-exit-code 1 -P art/studio/render.py -- all --project-only --tag mapping --width 1920
blender -b --factory-startup --python-exit-code 1 -P art/studio/render.py -- stills --tag master --width 3200 --samples 288
blender -b --factory-startup --python-exit-code 1 -P art/studio/render.py -- clips --tag motion --width 1920 --samples 112
node art/studio/pack.mjs
node --test evaluation/test_studio_projection.mjs
node evaluation/test_visuals.mjs --source
node evaluation/test_visuals.mjs --source --reduced
```

`prints.mjs`는 원판 라벨, 엽서, 키캡 표기 등을 Canvas에서 그립니다. 액정 재질은 `art/aero`에서 만든 배경을 씁니다. 중간 PNG와 투영 좌표는 `evaluation/artifacts/aero-lab/studio`에 저장되고 최종 미디어만 `project/asset/image/studio`에 들어갑니다. 같은 설정으로 중단한 렌더를 재개할 때만 `--skip-complete`를 사용합니다.

## 카메라와 게임 연결

- `rig.py`의 카메라, 실물 액정 네 모서리와 기준점이 한 좌표계를 씁니다. 렌더와 투영 계산이 다르면 인코딩을 중단합니다.
- `pack.mjs tracks`는 60fps 투영 데이터를 `studio_tracks.mjs`로 변환합니다. `posters`는 WebP, `desk`, `shelf`, `door`는 VP9 WebM을 출력합니다.
- 레코드와 문은 정방향 뒤에 8프레임을 유지하고 역순 프레임을 이어 붙입니다. 돌아올 때는 해당 시작 키프레임으로 이동합니다.
- `_studio_projection.mjs`는 액정의 CSS 원근 행렬과 입력용 역행렬을 계산합니다. 이동 영상의 실제 표시 시간을 기준으로 카메라와 액정을 동기화합니다.
- 동작 줄이기, 데이터 절약 또는 영상 미지원 환경에서는 해당 구도의 정지 화면으로 이동합니다. WebGL을 사용할 수 없으면 렌더에 들어 있는 정적 배경이 보입니다.
