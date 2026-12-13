/** 하늘, 해안선, 반사와 전경을 고해상도에서 합성한 뒤 게임용 네 텍스처를 캡처합니다. */
async function renderCoast(source, scale) {
    const width = 1920 * scale, height = 1080 * scale;
    const sky = shade(width, height, source.clouds);
    const shoreline = sky.getContext('2d');
    shoreline.scale(scale, scale);
    drawHorizon(shoreline);
    const image = shade(width, height, source.water, sky);
    const scene = image.getContext('2d');
    scene.scale(scale, scale);
    const mask = surface(960, 540);
    const wet = mask.getContext('2d');
    wet.scale(.5,.5);
    wet.fillStyle = '#000';
    wet.fillRect(0, 0, 1920, 1080);
    wet.fillStyle = gradient(wet, 0, 658, 0, 1080, [[0, '#000'], [.065, '#811f15'], [.52,'#ff9a4a'], [1, '#ffffff']]);
    wet.fillRect(0,658,1920,422);
    drawForeground(scene,wet);
    const response = surface(512,288);
    const depth = response.getContext('2d');
    depth.fillStyle = gradient(depth,0,0,0,288, [[0,'#c781e5'], [.45,'#845abf'], [.61,'#593892'], [1,'#ffff78']]);
    depth.fillRect(0,0,512,288);
    const base = surface(1920,1080);
    const ctx = base.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0,0,1920,1080);
    return {
        summer_bay: base,
        summer_swell: shade(256, 256, source.normal),
        summer_shore: mask,
        summer_depth: response
    };
}

/** 반복 제작 시 같은 위치와 색이 나오도록 하는 전용 난수입니다. */
function sequence(seed) {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return state / 4294967296;
    };
}

function gradient(g, x1,y1,x2,y2,stops) {
    const grad = g.createLinearGradient(x1,y1,x2,y2);
    for (const [p,c] of stops) grad.addColorStop(p,c);
    return grad;
}

/** 여러 겹의 능선, 유리 외벽, 고가교와 해안선을 수면 셰이더보다 먼저 그립니다. */
function drawHorizon(g) {
    const rng = sequence(7034);
    const horizon = 659;
    for (let i=0; i<4; i++) {
        const level = 553 + 23*i;
        const slope = x => level + 26*Math.sin(x*.006+i*.6) + 9*Math.sin(x*.019+i*2.1)
            + 4*Math.sin(x*.061+i*4) + 21*Math.sin(x*.00271) + 1.7*rng();
        const top = ['#c6eff7','#95e0f5','#71cbe4','#57b9d9'][i];
        g.fillStyle = gradient(g,0,level-44,0,horizon, [[0,top],[1,'#cefffa']]);
        g.beginPath();
        g.moveTo(0, horizon);
        for(let x=0; x<=1920; x+=1) g.lineTo(x,slope(x));
        g.lineTo(1920,horizon);
        g.fill();
    }
    // 원경의 색을 밝게 섞어 앞뒤 빌딩이 한 덩어리로 보이지 않게 합니다.
    for (let layer=0;layer<3;layer++) {
        g.globalAlpha = [.28,.57,.78][layer];
        for (let i=0; i<130-layer*23; i++) {
            const x = rng()*1920;
            const group = Math.exp(-(((x-1590)/345)**2)) + .26*Math.exp(-(((x-805)/208)**2));
            const w = 2 + rng()*(10 + 6*layer), h = 16 + rng()*(25 + group*107);
            const y = horizon-h-26+layer*7;
            g.fillStyle = ['#91cde2','#66bcdb','#54a9c4','#c5eeff'][Math.floor(4*rng())];
            g.fillRect(x,y,w,horizon-y);
            g.fillStyle = '#f3ffff';
            g.fillRect(x,y,w*.23,h);
            if(w>9) {
                g.fillRect(x+.18*w, y-2,w*.51,2);
                for(let t=4; t<h; t+=4) g.fillRect(x,y+t,w,.45);
            }
        }
    }
    g.globalAlpha = 1;
    for(const [x,w,h,shape] of [
        [1273,49,125,1],[1438,77,185,2],[1531,67,215,0],[1762,53,170,2],[1874,56,162,1],
        [1366,43,99,0],[1600,90,278,1],[1700,81,349,2],[1814,74,230,1],
        [1490,59,138,0],[1639,59,124,2],[1540,41,85,0],[1910,61,111,0]
    ]) tower(g,x,640,w,h,shape,rng);

    g.fillStyle = '#8cd7e5';
    g.fillRect(500,652,945,7);
    // 해상 고가 선로와 케이블
    const bridgeY = x => 632 - 15*Math.cos((x-990)*.0055);
    for(let x=532; x<1630; x+=76) {
        const y = bridgeY(x);
        g.fillStyle = '#72b6c8';
        g.fillRect(x-3,y+3,5,657-y);
        g.fillStyle = '#edfefd';
        g.fillRect(x-3,y+3,2,657-y);
    }
    for (const x of [790,1011,1232]) {
        const y = bridgeY(x);
        g.fillStyle = '#7eb8d4';
        g.beginPath(); g.moveTo(x-9,y+4); g.lineTo(x-2,y-89); g.lineTo(x+1,y-88); g.lineTo(x+7,y+4); g.fill();
        g.fillStyle = 'white';
        g.beginPath(); g.moveTo(x-9,y+3); g.lineTo(x-2,y-90); g.lineTo(x,y-90); g.lineTo(x-4,y+3); g.fill();
        for(let i=0;i<11;i++) {
            for (const d of [-1,1]) {
                const end = x+d*(12+i*9);
                g.strokeStyle = i%3===1?'#81bfdc':'#f8ffff';
                g.lineWidth = .82;
                g.beginPath(); g.moveTo(x, y-46-i*4.1); g.lineTo(end,bridgeY(end)); g.stroke();
            }
        }
    }
    for(const [line, size, off] of [['#519dbb',6,4], ['#e6ffff',3.2,1], ['#faffff',1,-3]]) {
        g.lineWidth = size;
        g.strokeStyle = line;
        g.beginPath();
        for(let x=470;x<=1660;x+=6) g.lineTo(x,bridgeY(x)+off);
        g.stroke();
    }

    // 숲 뒤쪽의 언덕과 풍력 발전기
    const backHill = x => 572 - 64*Math.cos((x-76)/173) + x*.08;
    dune(g,0,750,horizon,backHill,['#d5ef39','#86ce29','#39ab42','#5eb790'],rng);
    for (const [x, h, phase] of [[539,84,-.53],[398,135,.74],[230,216,-.27],[86,131,.58]]) {
        turbine(g,x,backHill(x)+7,h,phase);
    }
    dune(g,0,786,horizon,x=>617+39*Math.sin(x*.008+3.63)+x*.023+Math.max(0,x-635)*.48,['#d2f82e','#99e025','#56bd29','#1a995e'],rng);
    // 해안 수목의 빛과 그림자
    for(let i=0;i<1270;i++) {
        const x = rng()*1950-12;
        if(x>762 && x<1260) continue;
        const y = 650 - (x>1250?7:2) - (7*Math.sin(x*.026)+5*Math.sin(x*.067)) * rng();
        const radius = 2 + rng()*9;
        crown(g,x,y,radius,rng);
    }
    g.fillStyle = gradient(g,0,650,0,660, [[0,'#abd851'],[.6,'#60b346'],[1,'#3098a0']]);
    g.fillRect(0,651,777,8); g.fillRect(1258,650,662,9);
    g.fillStyle = '#e5fe9e';
    g.fillRect(0,654,781,1.8); g.fillRect(1254,654,666,1.4);
    for(let i=0;i<6;i++) crown(g, 1296+i*118, 638, 9+rng()*8, rng);
    g.fillStyle = gradient(g,0,447,0,663,[[0,'#e6ffff00'],[.84,'#cef6ff21'],[1,'#cbfbff62']]);
    g.fillRect(0,447,1920,212);
}

/** 곡률이 다른 커튼월의 층간 슬래브와 창 반사를 그립니다. */
function tower(g, cx, floor, width, height, shape, rng) {
    const left = cx-width*.5, right = cx+width*.5, sky = floor-height;
    const edge = t => width * (shape === 2 ? .34*(1-t)**2 : shape === 1 ? .16*(1-t)**2 : .033);
    const facade = new Path2D();
    for(let i=0;i<=40;i++) {
        let t = i/40;
        facade.lineTo(left+edge(t),sky+height*t);
    }
    for(let i=40;i>=0;i--) {
        let t = i/40;
        facade.lineTo(right-edge(t)*.46,sky+height*t + (shape===0?0:width*.32)*(1-t));
    }
    facade.closePath();
    g.save(); g.clip(facade);
    g.fillStyle=gradient(g,left,sky,right,floor*.06+sky*.94,[
        [0,'#a1eafa'], [.17,'#45c3e7'], [.42,'#158bc3'], [.67,'#92e4fc'], [.8,'#dcffff'], [.825,'#2f94bd'], [1,'#3b7198']
    ]);
    g.fillRect(left,sky,width,height);
    g.fillStyle = gradient(g,0,sky,0,floor,[[0,'#eaffff80'],[.23,'#ffffff03'],[.6,'#0167b01f'],[1,'#123c8aae']]);
    g.fillRect(left,sky,width,height);
    const step = Math.max(3.2,width*.056);
    for(let y=sky; y<floor; y+=step) {
        g.fillStyle = '#cdffffac';
        g.fillRect(left,y,width,.96);
        for(let x=left; x<right; x+=step*.8) {
            g.fillStyle = rng()>.45?'#07385524':'#e5ffff20';
            g.fillRect(x,y+.5,step*.74,step-1.1);
        }
    }
    for(let i=0;i<16;i++) {
        const s = (i+.3) / 16;
        g.strokeStyle = i%5===0?'#ffffffbb':'#caffff68';
        g.lineWidth = i%5===0?1.85:.72;
        g.beginPath();
        for (let j=0; j<=20; j++) {
            const t = j/20;
            g.lineTo(left + edge(t) + (width-edge(t)*1.46)*s,sky+t*height);
        }
        g.stroke();
    }
    g.restore();
    g.lineWidth = 1.55; g.strokeStyle = '#b4ebf9'; g.stroke(facade);
    g.strokeStyle = '#ffffff'; g.lineWidth = 2.8;
    g.beginPath(); g.moveTo(left+edge(0),sky); g.lineTo(right-edge(0)*.46,sky+(shape===0?0:width*.32)); g.stroke();
    if (height>220) {
        const antenna = cx + width*.14;
        g.fillStyle='#9bcad8'; g.fillRect(antenna,sky-height*.084,1.1,height*.084+width*.19);
        g.fillStyle='#f8ffff'; g.fillRect(antenna-1,sky-height*.045,2.6,height*.045+width*.17);
    }
}

function crown(g,x,y,r,rng) {
    const color = g.createRadialGradient(x+r*.36,y-r*.73,.3,x,y,r*1.18);
    color.addColorStop(0,'#a6d645'); color.addColorStop(.49,'#51ad25');
    color.addColorStop(.8,'#238941'); color.addColorStop(1,'#197657');
    g.fillStyle=color;
    g.beginPath();
    for(let i=0;i<48;i++) {
        const phase = i * Math.PI/24, b=r*(.73+.57*rng());
        g.lineTo(x+b*Math.cos(phase),y+b*Math.sin(phase));
    }
    g.fill();
    for(let i=0; i<42; i++) {
        const angle = rng()*6.28, len = r*rng();
        g.fillStyle= rng()>.52?'#125f5059':'#eaff6896';
        g.fillRect(x+Math.cos(angle)*len,y+Math.sin(angle)*len,.18*r,.13*r);
    }
}

function dune(g,start,end,bottom,boundary,palette,rng) {
    const path = new Path2D();
    path.moveTo(start,bottom);
    for (let x=start;x<=end;x+=2) path.lineTo(x,Math.min(bottom,boundary(x)));
    path.lineTo(end,bottom); path.closePath();
    g.save(); g.clip(path);
    g.fillStyle = palette[1]; g.fill(path);
    for(let x=start;x<end;x+=2) {
        const y=boundary(x);
        if(y >= bottom) continue;
        g.fillStyle = gradient(g,x,y,x,bottom,[[0,palette[0]],[.28,palette[1]],[.77,palette[2]],[1,palette[3]]]);
        g.fillRect(x,y-1,2.3,bottom-y+2);
    }
    for(let j=0;j<24000;j++) {
        const x=start+rng()*(end-start), y=boundary(x);
        g.fillStyle = rng() < .61 ? '#fcffa51c' : '#006a5521';
        g.fillRect(x,y+(bottom-y)*rng(),.62+rng()*2,.44+rng()*1.5);
    }
    g.restore();
}

/** 채광 방향에 맞춘 타워와 세 날개입니다. */
function turbine(g,x,y,h,angle) {
    g.save(); g.translate(x,y); g.scale(h/180,h/180);
    g.fillStyle=gradient(g,-5,0,5,0,[[0,'#75a6bd'],[.44,'#d8f6fc'],[.81,'#ffffff'],[1,'#e6feff']]);
    g.fill(new Path2D('M-6 0 L-2.6 -180 L3 -180 L6 0Z'));
    g.translate(0,-180);
    g.rotate(angle);
    for(let j=0;j<3;j++) {
        g.rotate(2*Math.PI/3);
        const blade=new Path2D('M-2 0 C-2 -14 -8 -22 -6 -40 Q-3 -78 3 -105 Q6 -112 6 -103 Q6 -49 1 0Z');
        g.fillStyle = gradient(g,-6,0,6,0,[[0,'#91c1cb'],[.23,'#e3f5f9'],[.69,'#ffffff'],[1,'#ecf4ff']]);
        g.fill(blade); g.lineWidth=.78; g.strokeStyle='#6dacc0b8'; g.stroke(blade);
    }
    g.fillStyle='#76aac1'; g.beginPath(); g.arc(0,0,6,0,Math.PI*2); g.fill();
    g.fillStyle='white'; g.beginPath(); g.arc(1,-1,4.7,0,Math.PI*2); g.fill();
    g.restore();
}

/** 동일한 경로로 색과 물 마스크를 그려 풀잎 가장자리만큼 정확하게 굴절을 차단합니다. */
function drawForeground(g, mask) {
    const rng = sequence(1805);
    const solid = (path, color) => {
        g.fillStyle = color; g.fill(path);
        mask.fillStyle = 'black'; mask.fill(path);
    };
    // 아침 공기를 가로지르는 유리빛 리본
    g.save();
    g.globalCompositeOperation = 'screen';
    const light = gradient(g,0,540,1920,540,[
        [0,'#fbff5b70'],[.22,'#baffff95'],[.43,'#9beafd11'],[.62,'#efffff44'],[1,'#64f7ff9c']
    ]);
    g.fillStyle = light;
    g.fill(new Path2D('M-40 633 C 425 1042 1118 798 1970 228 L1970 398 C1200 681 626 1172 -40 669Z'));
    for (const [d,a] of [[-22,.41],[0,.82],[4,.24],[58,.53],[106,.22]]) {
        g.beginPath(); g.moveTo(-20,650+d);
        g.bezierCurveTo(495,1030-d*.2,1090,805+d,1965,216+d*1.89);
        g.lineWidth = d===0 ? 2.3 : 1.35;
        g.strokeStyle = '#fff'; g.globalAlpha = a;
        g.stroke();
    }
    g.restore();
    // 전경의 풀밭
    const ridge = x => 825 + 318*Math.max(0, x/798)**1.33 + 10*Math.sin(x*.013);
    const path = new Path2D();
    path.moveTo(-5,1100);
    for(let x=0;x<=812;x+=3) path.lineTo(x, ridge(x));
    path.closePath();
    solid(path, gradient(g,0,818,0,1080,[[0,'#cdfd29'],[.57,'#81ce0a'],[1,'#057d1c']]));
    for (let i=0;i<4850;i++) {
        const x = rng()*822-44, depth = i/4850, y=ridge(x)+310*depth*depth;
        const h = (16+depth*55)*(1+rng()**4), w= h*(.035+rng()*.069);
        const a=(rng()-.35)*1.65, dx=Math.sin(a)*h, dy=Math.cos(a*.59)*h;
        const bend = (rng()-.5)*h*.68;
        const blade = new Path2D();
        blade.moveTo(x,y);
        blade.quadraticCurveTo(x+dx*.5+bend-w*.71,y-dy*.67,x+dx,y-dy);
        blade.quadraticCurveTo(x+dx*.5+bend+w*.71,y-dy*.58,x+w*.9,y);
        const sat = Math.floor(48 + rng()*32);
        const shade = Math.floor(59+rng()*42);
        const ramp = gradient(g,x,y,x+dx,y-dy,[
            [0,`hsl(${shade+34},${sat+17}%,${22+(1-depth)*20}%)`],
            [.62,`hsl(${shade+14},${sat+20}%,${28+rng()*16+(1-depth)*14}%)`],
            [1,`hsl(${shade},97%,${49+rng()*28}%)`]
        ]);
        solid(blade,ramp);
        if(depth>.28 && rng()>.62) {
            g.strokeStyle = '#fcff898e'; g.lineWidth = w*.1;
            g.beginPath(); g.moveTo(x+w*.33,y);
            g.quadraticCurveTo(x+dx*.5+bend,y-dy*.62,x+dx,y-dy); g.stroke();
        }
    }
    for(const [x,y,r,a] of [[95,861,25,-.52],[310,931,29,.25],[413,978,21,-.5],[520,1033,14,.28],
        [47,1010,47,.68],[184,965,60,-.24],[285,1070,32,.1]]) {
        daisy(g,mask,x,y,r,a,rng);
    }
    // 우하단의 새순
    leaf(g,mask,1950,1115,1568,966,57,.39);
    leaf(g,mask,1928,1118,1794,838,63,-.21);
    leaf(g,mask,1757,1040,1454,1070,44,.26);
    leaf(g,mask,1716,1039,1560,878,42,-.49);
    leaf(g,mask,1995,1139,1611,1024,94,.19);
    for (const [x,y,r] of [[157,1020,10],[346,1029,6],[1734,990,14],[1841,929,22],[1822,952,5],[1589,940,9],[1754,992,4]]) {
        bead(g,x,y,r);
    }
}

function daisy(g,mask,x,y,r,a,rng) {
    g.save(); mask.save();
    for(const context of [g,mask]) {
        context.translate(x,y); context.rotate(a); context.scale(r/50,r/64);
    }
    mask.fillStyle = '#000'; mask.beginPath(); mask.arc(0,0,48,0,6.29); mask.fill();
    g.shadowColor = '#21431180'; g.shadowOffsetY=3; g.shadowBlur=4;
    for(let i=0; i<26; i++) {
        const radius = 37+rng()*15;
        g.save();
        g.rotate(i*2.4); g.scale(.82+.23*rng(),radius/50);
        g.fillStyle=gradient(g,-6,0,6,-49,[[0,'#718c81'],[.34,'#c2dced'],[.69,'#f6faff'],[1,'#ffffed']]);
        g.fill(new Path2D('M-2 0 C-2 -17 -13 -54 -2 -48 C7 -56 11 -37 2 0Z'));
        g.strokeStyle='#fff7'; g.lineWidth=.76;
        g.beginPath(); g.moveTo(0,-10); g.quadraticCurveTo(2,-31,-.6,-46); g.stroke();
        g.restore();
    }
    const pollen = g.createRadialGradient(4,-6,1,0,0,13);
    pollen.addColorStop(0,'#fff29e'); pollen.addColorStop(.5,'#ffc20a'); pollen.addColorStop(1,'#b25c04');
    g.fillStyle=pollen; g.beginPath(); g.arc(0,0,12.7,0,Math.PI*2); g.fill();
    g.shadowColor='transparent';
    for(let i=0;i<130;i++) {
        const t=i*2.4,d=Math.sqrt(i)*1.1;
        g.fillStyle = rng()>.43 ? '#fff34b' : '#ae4d097d';
        g.fillRect(Math.sin(t)*d,Math.cos(t)*d,1.18,1.4);
    }
    g.restore();mask.restore();
}

function leaf(g,mask,x,y,tx,ty,w,bend) {
    const len = Math.hypot(tx-x,ty-y);
    const mid = t => Math.sin(Math.PI*t) * bend * w;
    const side = t => Math.pow(Math.sin(Math.PI*t),1.31) * w;
    g.save(); mask.save();
    for(const c of [g,mask]) { c.translate(x,y); c.rotate(Math.atan2(ty-y,tx-x)); }
    const path = new Path2D();
    for(let i=0;i<=60;i++) path.lineTo(i/60*len,mid(i/60)-side(i/60));
    for(let i=60;i>=0;i--) path.lineTo(i/60*len,mid(i/60)+side(i/60));
    path.closePath();
    const ramp=gradient(g,len*.5,-w,len*.5,w,[[0,'#3d9e04'],[.36,'#8ac605'],[.64,'#b6f40a'],[1,'#f9ffa6']]);
    g.shadowColor='#345d2470'; g.shadowBlur=14; g.shadowOffsetY=9;
    g.fillStyle=ramp;g.fill(path);
    mask.fillStyle='black'; mask.fill(path);
    g.shadowColor='transparent'; g.clip(path);
    g.fillStyle=gradient(g,0,0,len,0,[[0,'#006217ea'],[.39,'#0d991343'],[1,'#fcff6a75']]);
    g.fillRect(0,-2*w,len,w*4);
    for(let i=0;i<95;i++) {
        const t = i/102, d=t+.108;
        for(const s of [-1,1]) {
            g.strokeStyle=i%7===2?'#f3ff8b93':'#e4ff641c';
            g.lineWidth=i%7===2?w*.016:.9;
            g.beginPath();g.moveTo(t*len,mid(t));
            g.quadraticCurveTo(d*len,mid(t)+s*side(t)*.24,(d+.065)*len,s*w*1.45);g.stroke();
        }
    }
    g.beginPath(); g.moveTo(0,0);
    for(let i=1;i<=60;i++) g.lineTo(i/60*len,mid(i/60));
    g.lineWidth=w*.045;g.strokeStyle='#e5ff74';g.stroke();
    g.lineWidth=w*.035;g.strokeStyle='#f3ffb6';g.stroke(path);
    g.restore(); mask.restore();
}

function bead(g,x,y,r) {
    const glow=g.createRadialGradient(x-r*.28,y-r*.3,r*.1,x,y,r);
    glow.addColorStop(0,'#fcffff99');glow.addColorStop(.53,'#b7fbff47');
    glow.addColorStop(.88,'#01676d7f');glow.addColorStop(1,'#f9ffffde');
    g.save();
    g.fillStyle=glow;g.shadowColor='#0342147d';g.shadowBlur=r*.55;g.shadowOffsetY=r*.4;
    g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill();
    g.shadowColor='transparent';
    g.fillStyle='#fff';g.beginPath();g.ellipse(x+r*.32,y-r*.53,r*.35,r*.168,.62,0,Math.PI*2);g.fill();
    g.beginPath();g.arc(x-r*.35,y+r*.5,r*.14,0,Math.PI*2);g.fill();
    g.restore();
}
