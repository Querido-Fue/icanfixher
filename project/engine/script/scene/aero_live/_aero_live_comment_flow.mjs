/**
 * 시청자 댓글의 이동 경로를 CSS 픽셀로 만듭니다. 얼굴과 고정 UI는 피하고
 * 같은 줄이 붐비면 뒤쪽 메시지를 잠깐 지연시켜 앞 문장을 추월하지 않게 합니다.
 */
export function commentTracks(layout, scale, limitY, donation) {
    const { actor, portrait, compact, topBar } = layout;
    const unit = layout.designScale / scale;
    const width = layout.backdrop.w / scale;
    const height = layout.backdrop.h / scale;
    const size = Math.max(13, (portrait || compact ? 25 : 24) * unit);
    const line = Math.ceil(size * 1.42);
    const top = (topBar.y + topBar.h) / scale + 6;
    const bottom = limitY / scale - line - 6;
    const eyesTop = (actor.y + actor.h * .226) / scale;
    const eyesBottom = (actor.y + actor.h * .438) / scale;
    const gift = donation ? layout.donationArea : null;
    const rows = [];
    const add = y => {
        if (y < top || y > bottom || (y + line > eyesTop && y < eyesBottom)) return;
        if (rows.some(row => Math.abs(row.y - y) < line + 4)) return;
        let start = 0;
        if (gift && y + line > gift.y / scale - 6 && y < (gift.y + gift.h) / scale + 6) {
            start = (gift.x + gift.w) / scale + 8;
            if (width - start < width * .52) return;
        }
        rows.push({ y, start });
    };
    // ver3의 위·아래 두 묶음을 유지하고 긴 화면에서 비어 있는 줄을 보충합니다.
    for (const fraction of [.571, .219, .633, .17, .70, .51, .267, .76]) add(height * fraction);
    for (let y = top; y <= bottom && rows.length < 7; y += line + 7) add(y);
    // 세로 여백이 거의 없으면 얼굴 오른쪽에서 끝나는 짧은 경로를 둡니다.
    // 그조차 들어가지 않는 동안에도 메시지 전문은 채팅 기록에 남습니다.
    if (!rows.length && top <= bottom) {
        let start = (actor.x + actor.w * .65) / scale + 8;
        if (gift && top + line > gift.y / scale - 6 && top < (gift.y + gift.h) / scale + 6) {
            start = Math.max(start, (gift.x + gift.w) / scale + 8);
        }
        if (width - start >= size * 8) rows.push({ y: top, start });
    }
    return { rows, width, size, line, speed: width / (portrait ? 4.9 : 6.75), gap: size * 1.5 };
}

/** 같은 트랙의 모든 문장에 동일한 가로 속도를 사용합니다. */
export function placeComment(path, occupied, preferred, atSeconds, width) {
    const { rows, speed, gap } = path;
    let lane = 0, start = Infinity;
    for (let i = 0; i < rows.length; i++) {
        const candidate = (preferred + i) % rows.length;
        const time = Math.max(atSeconds, occupied[candidate] || 0);
        if (time < start) {
            lane = candidate;
            start = time;
        }
        if (time === atSeconds) break;
    }
    occupied[lane] = start + (width + gap) / speed;
    return { lane, start };
}
