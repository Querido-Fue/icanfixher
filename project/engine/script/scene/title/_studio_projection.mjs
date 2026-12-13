/**
 * 화면 좌표와 모니터 UV 좌표를 서로 변환합니다.
 * 왼쪽 위가 (0,0)이며 CSS와 WebGL 모두 열 우선 순서입니다.
 */
export function screenProjection(quad) {
    const [x0, y0, x1, y1, x2, y2, x3, y3] = quad;
    const dx = x0-x1+x2-x3, dy = y0-y1+y2-y3;
    const det = (x1-x2)*(y3-y2) - (y1-y2)*(x3-x2);
    if (Math.abs(det) < 1e-8) return null;
    const g = (dx*(y3-y2) - dy*(x3-x2)) / det;
    const h = (dy*(x1-x2) - dx*(y1-y2)) / det;
    const a = x1*(1+g) - x0, b = x3*(1+h) - x0;
    const d = y1*(1+g) - y0, e = y3*(1+h) - y0;
    // 동차좌표의 z로 나누는 단계가 공통 배율까지 소거합니다.
    return {
        inverse: [
            e-y0*h, y0*g-d, d*h-e*g,
            x0*h-b, a-x0*g, b*g-a*h,
            b*y0-x0*e, x0*d-a*y0, a*e-b*d
        ],
        // 원본 캔버스와 방 사진의 CSS 크기를 일치시킨 뒤 단위만 픽셀로 변환합니다.
        css(width, height) {
            const matrix = [
                a, d*height/width, 0, g/width,
                b*width/height, e, 0, h/height,
                0, 0, 1, 0,
                x0*width, y0*height, 0, 1
            ];
            return 'matrix3d(' + matrix.join(',') + ')';
        }
    };
}

export function toScreen(projection, x, y) {
    if (!projection) return null;
    const matrix = projection.inverse;
    const div = x*matrix[2] + y*matrix[5] + matrix[8];
    if (Math.abs(div) < 1e-8) return null;
    const u = (x*matrix[0] + y*matrix[3] + matrix[6]) / div;
    const v = (x*matrix[1] + y*matrix[4] + matrix[7]) / div;
    return u >= 0 && v >= 0 && u <= 1 && v <= 1 ? { u, v } : null;
}

/** 복귀 구간은 같은 카메라 위치를 역순으로 거칩니다. */
export function clipIndex(track, seconds) {
    const frame = Math.max(0, Math.round(seconds*track.fps));
    return Math.max(0, Math.min(track.last, track.last - Math.max(0, frame - track.reverse), frame));
}
