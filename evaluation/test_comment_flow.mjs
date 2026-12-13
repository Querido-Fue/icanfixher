import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBroadcastLayout } from '../project/engine/script/scene/aero_live/_aero_live_broadcast_layout.mjs';
import { commentTracks, placeComment } from '../project/engine/script/scene/aero_live/_aero_live_comment_flow.mjs';

const coreActions = ['kick','delete','ignore'].map(id => ({ id }));
const instructions = ['accept','deny','joy','anger','sadness','fun'].map(id => ({ id }));

test('댓글은 상태 표시·눈·후원 버튼·자막을 피하고 서로의 줄을 침범하지 않습니다', () => {
    for (const [vw,vh] of [[320,280],[320,320],[320,400],[320,480],[440,360],[500,280],[720,300],[960,360],[1366,320],[540,320],[568,320],[390,844],[768,1024],[1024,768],[844,390],[600,350],
        [1280,720],[1920,1080],[2560,1080],[1440,900],[360,640],[375,812],[640,360],[480,320],[640,640]]) {
        for (const ratio of [.75,1,1.5,2]) {
            const l = createBroadcastLayout({ w: vw*ratio, h: vh*ratio, coreActions, instructions, scaleRatio: ratio });
            const top = (l.topBar.y + l.topBar.h) / ratio;
            const eyes = (l.actor.y + l.actor.h * .32) / ratio;
            for (const [target, gift] of [[l.heroDialogue,false], [l.expandedCaption,false],
                [l.normalChatArea,false], [l.managedChatArea,false], [l.heroDialogue,true],
                [l.giftCaption,true], [l.coreActionRects[0],false]]) {
                const path = commentTracks(l, ratio, target.y, gift);
                const context = JSON.stringify({vw,vh,ratio,target,gift,eyes,rows:path.rows});
                for (const [i, row] of path.rows.entries()) {
                    assert.ok(row.y >= top, context);
                    assert.ok(row.y + path.line <= target.y/ratio, context);
                    assert.ok(eyes < row.y || eyes > row.y + path.line
                        || row.start >= (l.actor.x + l.actor.w * .65) / ratio, context);
                    if (gift) {
                        const a = l.donationArea;
                        assert.ok(row.start >= (a.x+a.w)/ratio || row.y + path.line <= a.y/ratio
                            || row.y >= (a.y+a.h)/ratio, context);
                    }
                    for (const other of path.rows.slice(0,i)) assert.ok(Math.abs(row.y-other.y) >= path.line, context);
                }
            }
        }
    }
});

test('공간이 모자라면 얼굴 옆으로 흐르고 입력창 위 여백도 없을 때는 경로를 비웁니다', () => {
    const l = createBroadcastLayout({ w: 720, h: 300, coreActions, instructions });
    const path = commentTracks(l, 1, l.managedChatArea.y, false);
    assert.equal(path.rows.length, 1);
    assert.ok(path.rows[0].start > l.actor.x + l.actor.w * .65);
    assert.equal(commentTracks(l, 1, l.topBar.y + l.topBar.h + 10, false).rows.length, 0);
});

test('동시에 도착한 반응이나 긴 문장이 앞 문장을 추월하지 않습니다', () => {
    for (const width of [320,390,1280,1920]) {
        const path = { rows: [{},{},{}], speed: width/6, gap: 19 };
        const occupied = [];
        const seen = [];
        for (let i = 0; i < 36; i++) {
            const length = 50 + i*29 % Math.floor(width*.55);
            const arrival = Math.floor(i/3)*1.25;
            const { lane,start } = placeComment(path, occupied, i%2, arrival, length);
            assert.ok(start >= arrival);
            if (seen[lane]) {
                const last = seen[lane];
                assert.ok((start - last.start)*path.speed - last.length >= path.gap - 1e-6);
            }
            seen[lane] = { start, length };
        }
    }
});
