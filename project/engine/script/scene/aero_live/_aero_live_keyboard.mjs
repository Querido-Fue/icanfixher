/**
 * 화면 키보드가 레이아웃 영역은 유지한 채 표시 영역만 줄이는 브라우저를 지원합니다.
 * 핀치 줌과 브라우저 자체의 창 크기 조절은 기존 레이아웃에 맡깁니다.
 */
export function keyboardViewport() {
    const viewport = globalThis.visualViewport;
    if (!viewport || Math.abs(viewport.scale - 1) > .02 || !(viewport.height > 0)
        || globalThis.innerHeight - viewport.height < 65) return null;
    const top = viewport.offsetTop;
    return { top, bottom: top + viewport.height, height: viewport.height };
}

export function onViewportChange(update) {
    const viewport = globalThis.visualViewport;
    viewport?.addEventListener('resize', update);
    viewport?.addEventListener('scroll', update);
    return () => {
        viewport?.removeEventListener('resize', update);
        viewport?.removeEventListener('scroll', update);
    };
}
