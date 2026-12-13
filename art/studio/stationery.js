/** 방송실의 벽지와 음반, 문구 인쇄판을 외부 이미지 없이 그립니다. */
function sheet(w = 1024, h = w, rgb = '#ffffff') {
    const paper = document.createElement('canvas');
    paper.width = w;
    paper.height = h;
    const ctx = paper.getContext('2d', { alpha: false });
    ctx.fillStyle = rgb;
    ctx.fillRect(0, 0, w, h);
    return ctx;
}

function gradient(ctx, x, y, u, v, ...stops) {
    const grad = ctx.createLinearGradient(x, y, u, v);
    for (const [t, color] of stops) grad.addColorStop(t, color);
    return grad;
}

function text(ctx, words, x, y, px, weight, color, alignment = 'center', tracking = 0) {
    ctx.textAlign = alignment;
    ctx.fillStyle = color;
    ctx.font = weight + ' ' + px + 'px Aero';
    ctx.letterSpacing = tracking + 'px';
    ctx.fillText(words, x, y);
}

function dot(ctx, x, y, r, fill, stroke, width = 1) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
    }
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke();
    }
}

function sweep(ctx, path, fill, stroke, width = 1) {
    const p = new Path2D(path);
    if (fill) {
        ctx.fillStyle = fill;
        ctx.fill(p);
    }
    if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.stroke(p);
    }
}

function rng(seed) {
    return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

/** 수평으로 긴 벽지 폭 사이를 가로지르는 밀도 낮은 유선 패턴. */
function wall() {
    const ctx = sheet(3012, 4096);
    ctx.scale(2, 2);
    ctx.fillStyle = gradient(ctx, 0, 280, 0, 1620, [0, '#e6f3eb'], [.26, '#b7deda'],
        [.57, '#8ac8c8'], [.79, '#73b6bd'], [1, '#7eb9be']);
    ctx.fillRect(0, 0, 1506, 2048);
    sweep(ctx, 'M-30 1000 C450 704 820 1090 1520 634 L1520 751 C990 959 506 701 -30 1189Z',
        gradient(ctx, 0, 0, 1380, 144, [0, '#ecfff081'], [.36, '#dfffd628'], [.7, '#f5ffc741'], [1, '#e6ffff6c']));
    sweep(ctx, 'M-20 830 Q610 695 1520 1035 L1520 984 Q480 677 -20 830', '#ebfffc44');
    sweep(ctx, 'M-20 813 Q715 712 1520 1038', null, '#fafff2aa', 1.7);
    sweep(ctx, 'M-20 740 C320 686 840 1040 1520 755 L1520 904 C780 1032 515 679 -20 803Z', '#f3ffad27');
    sweep(ctx, 'M-20 1165 C400 640 1034 1051 1520 569', null, '#ffffff6d', 3.7);
    sweep(ctx, 'M-20 1194 C361 646 966 1103 1520 597', null, '#ffffff5d', 1.9);
    for (let i = 0; i < 18; i++) {
        const t = i/17;
        ctx.beginPath();
        ctx.moveTo(-20, 868 - 357*t);
        ctx.bezierCurveTo(571, 972+t*13, 718, 482 + 563*t, 1526, 912-497*t);
        ctx.lineWidth = i === 0 ? 2 : 1.4;
        ctx.strokeStyle = 'rgba(250,255,249,' + (.2 - t*.11) + ')';
        ctx.stroke();
    }
    for (const [x, y, radius] of [
        [339, 765, 83], [423, 712, 13], [468, 683, 27], [398, 804, 15], [256, 697, 10],
        [1094, 936, 60], [1217, 884, 28], [1251, 791, 17], [1388, 841, 114], [1338, 711, 32],
        [118, 1136, 128], [203, 1023, 33], [72, 1055, 25], [658, 930, 45], [1368, 604, 19]
    ]) {
        const color = ctx.createRadialGradient(x+radius*.2, y+radius*.4, 0, x, y, radius);
        color.addColorStop(0, '#ffffff01');
        color.addColorStop(.78, '#ffffff0e');
        color.addColorStop(1, '#e4ffff4c');
        dot(ctx, x, y, radius, color, '#fcffff70', 1.4);
        ctx.beginPath();
        ctx.arc(x, y, radius * .86, Math.PI*1.18, Math.PI*1.51);
        ctx.lineWidth = radius * .065;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#ffffff62';
        ctx.stroke();
    }
    return ctx.canvas;
}

/** 해변 레코드 가게에서 산 것처럼 연식이 느껴지는 가상의 LP 표지입니다. */
function jacket() {
    const c = sheet(1536);
    c.scale(1.5, 1.5);
    c.fillStyle = gradient(c, 0, 16, 0, 1024, [0, '#213d64'], [.48, '#0e9fad'], [1, '#ffc969']);
    c.fillRect(0, 0, 1024, 1024);
    const sun = gradient(c, 0, 314, 0, 770, [0, '#fff9c0'], [.57, '#ffcf72'], [1, '#ff8953']);
    dot(c, 398, 541, 256, sun);
    for (let j = 0; j < 17; j++) {
        c.fillStyle = '#0a6c85';
        c.fillRect(62, 523 + j*17, 690, j*1.16);
    }
    const wave = ['#e4e6bb', '#ff996a', '#fc6841', '#ef4440', '#005675', '#00566b', '#023b56', '#0d2339'];
    for (let j = 0; j < 8; j++) {
        const y = 563 + j*28;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(270, y-87+j*16, 578, y+244-j*6, 1025, y-(Math.sin(j*.46)*63+121));
        c.lineTo(1025, 1025);
        c.lineTo(0, 1025);
        c.closePath();
        c.fillStyle = wave[j];
        c.fill();
    }
    const rand = rng(1982);
    for (let i = 0; i < 215; i++) {
        const x = rand()*690;
        const y = rand()*651;
        dot(c, x, y, 1+rand()**3*3, '#fffce598');
    }
    for (let j = 0; j < 5; j++) {
        const x = 140 + j*47, y = 382 - j*21 + Math.sin(j*3.7)*52;
        sweep(c, 'M'+x+' '+y+'q10 -3 18 5 q4 -7 14 -9 q-9 5 -14 14 q-6 -7 -18 -10', '#fffbe1');
    }
    c.strokeStyle = '#fff5ce';
    c.lineWidth = 2;
    c.strokeRect(29, 29, 966, 966);
    text(c, 'SIDE A    /    STEREO', 61, 76, 20, 650, '#fff8dc', 'left', 3.4);
    text(c, 'OCEAN', 49, 218, 149, 820, '#fff8d9', 'left', -5.4);
    text(c, 'DRIVE', 62, 273, 40, 430, '#fff8d9', 'left', 26);
    text(c, 'S U M M E R    2 0 0 7', 64, 931, 23, 700, '#fff7d8', 'left');
    text(c, 'SEAGLASS   /   AQUA     •     VOL.  1', 64, 965, 15, 550, '#fff7d8', 'left', 2);
    return c.canvas;
}

function disc() {
    const c = sheet(1024);
    c.fillStyle = gradient(c, 0, 0, 0, 1024, [0, '#d8fbce'], [.38, '#61e6d6'], [.52, '#17afbf'], [1, '#085a94']);
    c.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 19; i++) {
        const y = 505 + i*16;
        c.strokeStyle = '#bdfff181';
        c.lineWidth = 3;
        c.beginPath();
        c.moveTo(0, y);
        c.bezierCurveTo(402, y+Math.cos(i*.33)*192, 751, y-Math.sin(i*.24)*163, 1024, y);
        c.stroke();
    }
    dot(c, 512, 512, 466, null, '#fffbe7', 5);
    dot(c, 512, 512, 431, null, '#fff4c84f', 2);
    dot(c, 512, 512, 94, null, '#ffffff68', 3);
    text(c, 'SEAGLASS', 517, 218, 39, 900, '#093746', 'center', 11);
    text(c, 'OCEAN DRIVE', 512, 339, 83, 840, '#083143', 'center', -2);
    text(c, 'SUMMER  2007', 512, 387, 26, 750, '#093746', 'center', 7);
    text(c, 'STEREO', 235, 508, 37, 800, '#fff8e3', 'center', 3);
    text(c, '33 ⅓ RPM', 235, 552, 25, 700, '#fff8e3');
    text(c, 'A', 788, 542, 113, 780, '#fff8e3');
    text(c, '01    Sea  of  Light      04:21', 493, 674, 32, 640, '#fff8ee');
    text(c, '02    Evening  Tide      05:12', 493, 725, 32, 640, '#fff8ee');
    text(c, '03    Last  Summer      03:59', 493, 776, 32, 640, '#fff8ee');
    text(c, 'AQUA STUDIO    07 • AS-001', 512, 858, 19, 790, '#fff8ee', 'center', 4);
    return c.canvas;
}

function sign() {
    const c = sheet(1536, 372, '#511711');
    c.fillStyle = gradient(c, 0, 4, 0, 372, [0, '#992a18'], [.13, '#ca2c17'], [.54, '#ed421c'], [1, '#9e1512']);
    c.beginPath();
    c.roundRect(16, 13, 1504, 346, 44);
    c.fill();
    c.shadowColor = '#ffb586';
    c.shadowBlur = 19;
    dot(c, 198, 187, 77, '#fff2d5');
    text(c, 'ON AIR', 864, 285, 276, 840, '#fff9de', 'center', 31);
    return c.canvas;
}

function keyboard() {
    const c = sheet(4096, 1536);
    window.keys.forEach((row, r) => {
        let x = 0;
        row.forEach(item => {
            const [width, tag] = Array.isArray(item) ? item : [1, item];
            const parts = tag.split('|');
            let rgb = '#eeefeb';
            let ink = '#3a454d';
            if (r === 0 || (tag.length > 1 && parts.length === 1)) rgb = '#ced6d8';
            if (tag === 'Enter' || tag === 'Esc' || '←↑↓→'.includes(tag)) {
                rgb = tag === 'Esc' ? '#e0ed7d' : '#69d7cf';
                ink = '#124955';
            }
            c.fillStyle = rgb;
            c.fillRect(x, r * 256, width * 256, 256);
            if (parts.length === 2) {
                text(c, parts[0], x + 79, r*256 + 113, 71, 630, ink);
                text(c, parts[1], x + 167, r*256 + 195, 59, 540, '#56656c');
            } else {
                text(c, tag, x + width*128, r*256 + 150, tag.length > 5 ? 46 : 59, 600, ink);
            }
            x += width * 256;
        });
    });
    return c.canvas;
}

/** 즉석 인화지에 담은 해변의 낮과 노을. */
function printScene(dusk = false) {
    const ctx = sheet(704, 824, '#fff9e9');
    const rand = rng(dusk ? 2818 : 302);
    ctx.save();
    ctx.beginPath();
    ctx.rect(39, 39, 626, 611);
    ctx.clip();
    ctx.fillStyle = dusk
        ? gradient(ctx, 0, 0, 0, 440, [0, '#0a486a'], [.48, '#e79d88'], [1, '#ffe692'])
        : gradient(ctx, 0, 0, 0, 440, [0, '#115294'], [.55, '#3fb4dc'], [1, '#e3efe2']);
    ctx.fillRect(0, 0, 704, 441);
    for (let i = 0; i < 5; i++) {
        const x = rand()*740, y = 180+rand()*221;
        for (let j = 0; j < 224; j++) {
            ctx.fillStyle = dusk ? '#574e780a' : '#fffdeb18';
            ctx.beginPath();
            ctx.ellipse(x+(rand()-.5)*250, y-25*rand()**3, 7+rand()*84, 1+rand()*15, 0, 0, 7);
            ctx.fill();
        }
    }
    if (dusk) dot(ctx, 456, 351, 48, '#fffde4');
    ctx.fillStyle = dusk
        ? gradient(ctx, 0, 414, 0, 677, [0, '#b47369'], [1, '#1d2f50'])
        : gradient(ctx, 0, 414, 0, 677, [0, '#195b92'], [1, '#5af4bb']);
    ctx.fillRect(0, 424, 704, 246);
    for (let i = 0; i < 3200; i++) {
        const y = 424+rand()*242;
        const width = 9+rand()*(y-413)*.4;
        ctx.fillStyle = rand() > .52 ? '#ffffed35' : '#10385a20';
        ctx.fillRect(rand()*704, y, width, 2.2*rand());
        if (dusk && i%5 === 0) {
            ctx.fillStyle = '#ffffdc77';
            ctx.fillRect(454-width/2+(rand()-.5)*86, y, width*.64, .6+rand()*2.6);
        }
    }
    if (dusk) {
        sweep(ctx, 'M0 443Q349 419 550 447Q630 404 710 415V675H0Z', '#1e334332');
        sweep(ctx, 'M0 393Q90 336 130 383L156 362Q214 343 287 402L416 425H0Z', '#343348');
        for (let j = 0; j < 7; j++) {
            const x = 218+j*47, y = 199-rand()*51;
            sweep(ctx, 'M'+x+' '+y+'q11 1 13 6q2 -6 14 -9q-11 2 -14 14q-3 -8 -13 -11', '#281b38');
        }
    } else {
        sweep(ctx, 'M0 540L134 517L351 550L490 587L710 615V720H0Z', '#fae5bb');
        for (const [x, y, r] of [[260, 483, 144], [103, 428, 110], [573, 545, 86]]) {
            ctx.fillStyle = '#554438';
            ctx.fillRect(x-3, y, 6, 116);
            for (let i = 0; i < 7; i++) {
                const a = x-r+i*r*2/7, b = a+r*2/7;
                const path = 'M'+a+' '+y+'Q'+(a+r/7)+' '+(y+18)+' '+b+' '+y+'L'+x+' '+(y-r*.49)+'Z';
                sweep(ctx, path, i%2 ? '#f45a36' : '#fff6cc');
            }
        }
    }
    for (let i = 0; i < 33011; i++) {
        ctx.fillStyle = rand() < .5 ? '#13092a1c' : '#ffdec619';
        ctx.fillRect(rand()*674, rand()*652, 1.5, 1.5);
    }
    ctx.restore();
    return ctx.canvas;
}

window.plates = {
    wall, jacket, disc, sign, keyboard,
    beach: () => printScene(false),
    sunset: () => printScene(true)
};
