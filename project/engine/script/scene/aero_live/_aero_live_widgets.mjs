/** SVG 한 장에서 필요한 아이콘만 그려 추가 캔버스나 매 프레임 이미지 생성을 피합니다. */
const cells = Object.freeze({
    audience: 0, won: 1, chat: 2, console: 3, gift: 4, mic: 5,
    accept: 6, deny: 7, joy: 8, anger: 9, sadness: 10, fun: 11,
    stop: 12, trophy: 13, clock: 14, info: 15
});

export function vertical(rect, stops) {
    return {
        type: 'linear', x1: 0, y1: rect.y, x2: 0, y2: rect.y + rect.h,
        stops: stops.map(([offset, color]) => ({ offset, color }))
    };
}

const faces = {
    white: ['#ffffff','#edfaff','#cee9f7','#f7ffff','#729fb9','#103d5b'],
    blue: ['#56c8e8','#1381b8','#005f97','#0d9dbc','#075f8c','#ffffff'],
    red: ['#ff8f8d','#df4051','#b91438','#e94057','#992340','#ffffff'],
    pink: ['#ffffff','#ffedf4','#ffdbe2','#fff5f7','#cb758a','#962445'],
    muted: ['#e3eff2','#d6e7ec','#c9dce5','#d4e7ed','#9cbbca','#466477']
};

/** 방송과 리포트가 공유하는 광택 버튼, 아이콘과 수치 막대입니다. */
export class AeroLiveWidgets {
    constructor(draw, label) {
        this.draw = draw;
        this.label = label;
    }

    load(path) {
        if (!path || typeof Image === 'undefined') return;
        this.image = new Image();
        this.image.src = path;
        return this.image.decode?.().catch(() => {});
    }

    icon(name, cx, cy, size, alpha = 1) {
        const i = cells[name];
        const cell = this.image?.naturalWidth / 4;
        if (!cell || !Number.isFinite(i)) return;
        this.draw({
            shape: 'image', image: this.image,
            sx: i % 4 * cell, sy: Math.floor(i / 4) * cell, sw: cell, sh: cell,
            x: cx - size/2, y: cy - size/2, w: size, h: size, alpha, smoothing: true
        });
    }

    /** 분리선 위아래의 색 차이와 가장자리 반사광으로 눌리는 면을 나타냅니다. */
    face(rect, color = 'white', hover = 0, radius = rect.h * .22) {
        const [top, sky, sea, bottom, stroke, ink] = faces[color];
        const width = Math.max(.7, Math.min(2, rect.h / 40));
        this.draw({
            shape: 'roundRect', ...rect, radius,
            fill: vertical(rect, [[0,top],[.475,sky],[.51,sea],[1,bottom]]),
            stroke: hover > .3 ? '#0770ad' : stroke, lineWidth: width,
            shadowBlur: (2 + 6 * hover) * width,
            shadowColor: hover > .1 ? 'rgba(12,157,224,.66)' : 'rgba(0,52,92,.24)'
        });
        this.draw({
            shape: 'roundRect', x: rect.x + width, y: rect.y + width,
            w: rect.w - 2*width, h: rect.h - 2*width,
            radius: Math.max(1, radius - width), lineWidth: width,
            fill: hover ? 'rgba(255,255,255,' + .13 * hover + ')' : false,
            stroke: 'rgba(255,255,255,.67)'
        });
        return ink;
    }

    button(rect, title, { color = 'white', size = rect.h * .375, icon,
        iconSize = rect.h * .57, hover = 0, disabled = false, stack = false, alpha = 1 } = {}) {
        const ink = this.face(rect, disabled ? 'muted' : color, disabled ? 0 : hover,
            Math.min(rect.h * .22, rect.w * .13));
        const cx = rect.x + rect.w * .5, cy = rect.y + rect.h * .5;
        if (icon) {
            this.icon(icon, stack ? cx : rect.x + rect.w * .198,
                stack ? rect.y + rect.h * .33 : cy, iconSize, disabled ? .6 : alpha);
        }
        this.label(title, cx + (icon && !stack ? rect.w * .111 : 0),
            stack ? rect.y + rect.h * .765 : cy, size, ink, {
                weight: 710, baseline: 'middle', align: 'center', alpha,
                maxWidth: rect.w * (icon && !stack ? .69 : .92),
                shadowColor: ink === '#ffffff' ? '#013858' : '#ffffff',
                shadowBlur: Math.max(.5, size * .073)
            });
    }

    bar(rect, ratio, color) {
        const w = Math.max(0, Math.min(1, ratio)) * rect.w;
        this.draw({
            shape: 'roundRect', ...rect, radius: 999, lineWidth: 1,
            fill: vertical(rect, [[0,'#5f8da8'],[.52,'#91b4c4'],[1,'#c4e0eb']]),
            stroke: 'rgba(255,255,255,.85)'
        });
        if (w <= 0) return;
        const fill = { ...rect, w };
        this.draw({ shape: 'roundRect', ...fill, radius: 999, fill: color });
        this.draw({
            shape: 'roundRect', ...fill, radius: 999,
            fill: vertical(rect, [[0,'rgba(17,57,81,.28)'],[.23,'rgba(255,255,255,.58)'],
                [.5,'rgba(255,255,255,.22)'],[.57,'rgba(0,31,48,.08)'],[1,'rgba(255,255,255,.28)']])
        });
    }
}

/** 문장과 어절을 먼저 보존합니다. 긴 한 단어는 유니코드 문자 단위로 나누고 생략한 경우에만 …을 씁니다. */
export function wrapBroadcastText(value, width, maxLines, measure) {
    let remaining = String(value || '').trim();
    const lines = [];
    while (remaining && lines.length < maxLines) {
        const full = measure(remaining);
        if (full <= width) {
            lines.push(remaining);
            break;
        }
        const final = lines.length + 1 === maxLines;
        const chars = Array.from(remaining);
        const suffix = final ? '…' : '';
        let low = 0, high = chars.length;
        while (low < high) {
            const n = Math.ceil((low + high) / 2);
            if (measure(chars.slice(0,n).join('') + suffix) <= width) low = n;
            else high = n - 1;
        }
        if (!low && final) {
            if (measure(suffix) <= width) lines.push(suffix);
            break;
        }
        const limit = Math.max(1, low);
        let split = limit;
        if (!final) {
            const available = maxLines - lines.length;
            const minimum = Math.max(.54, full / width - (available - 1));
            const natural = full < width * 1.3 ? .79 : 1;
            let best = Infinity;
            for (let n = limit; n >= Math.ceil(limit * minimum); n--) {
                if (chars[n] !== ' ') continue;
                const score = Math.abs(n / limit - natural) - (/[.!?…]/u.test(chars[n-1]) ? .27 : 0);
                if (score < best) {
                    split = n;
                    best = score;
                }
            }
            if (split === limit && /[,.!?。…」)]/u.test(chars[split]) && split > 1) split--;
        }
        lines.push(chars.slice(0, split).join('').trimEnd() + suffix);
        remaining = chars.slice(split).join('').trimStart();
    }
    return lines;
}
