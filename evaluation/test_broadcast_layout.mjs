import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBroadcastLayout, fitBroadcastPanels } from '../project/engine/script/scene/aero_live/_aero_live_broadcast_layout.mjs';
import { pinnedChatRow } from '../project/engine/script/scene/aero_live/_aero_live_chat_layout.mjs';
import { wrapBroadcastText } from '../project/engine/script/scene/aero_live/_aero_live_widgets.mjs';
import { broadcastText, displayedViewerCount, clock, delta } from '../project/engine/script/scene/aero_live/_aero_live_display_text.mjs';

const coreActions = ['kick', 'delete', 'ignore'].map(id => ({ id }));
const instructions = ['accept', 'deny', 'joy', 'anger', 'sadness', 'fun'].map(id => ({ id }));
const epsilon = 1e-5;
function inside(outer, ...items) {
    for (let i = 0; i < items.length; i++) {
        const item = items[i];
        assert.ok(item.w > 0 && item.h > 0);
        assert.ok(item.x >= outer.x - epsilon && item.y >= outer.y - epsilon
            && item.x + item.w <= outer.x + outer.w + epsilon
            && item.y + item.h <= outer.y + outer.h + epsilon, JSON.stringify({ outer, item }));
        for (const other of items.slice(0, i)) {
            assert.ok(item.x + item.w <= other.x + epsilon || other.x + other.w <= item.x + epsilon
                || item.y + item.h <= other.y + epsilon || other.y + other.h <= item.y + epsilon,
                JSON.stringify({ item, other }));
        }
    }
}

test('방송 영상이 화면을 채우고 채팅·자막·조작 영역이 겹치지 않습니다', () => {
    for (const w of [320, 360, 390, 440, 480, 540, 568, 600, 640, 740, 810, 844, 968, 1030, 1150, 1280, 1920]) {
        for (const h of [320, 360, 390, 430, 504, 568, 700, 720, 844, 900, 1080]) {
            const l = createBroadcastLayout({ x: 5, w, h, coreActions, instructions });
            assert.deepEqual(l.heroStage, l.backdrop);
            const tools = [l.topBar, l.chatHistoryButton, l.endButton, l.expand];
            const trash = l.coreActionRects.find(r => r.id === 'delete');
            inside(l.backdrop, ...tools, l.heroDialogue, l.launcher, l.normalChatArea, ...l.coreActionRects);
            inside(l.backdrop, ...tools, l.expandedCaption, l.composer, l.launcher, l.managedChatArea, trash);
            inside(l.backdrop, ...tools, l.history, l.heroDialogue, l.launcher, trash);
            inside(l.backdrop, ...tools, l.producerFrame);
            inside(l.backdrop, ...tools, l.donationArea, l.heroDialogue, l.launcher);
            inside(l.backdrop, ...tools, l.donationArea, l.giftCaption, l.composer, l.launcher);
            inside(l.donationArea, l.donationCard, ...l.donationActionRects);
            inside(l.donationArea, l.donationAlert);
            assert.ok(l.donationArea.y + l.donationArea.h < l.actor.y + l.actor.h*.31
                || l.donationArea.x + l.donationArea.w < l.actor.x + l.actor.w*.39);
            assert.equal(l.launcher.x < l.heroDialogue.x, true);
            assert.equal(trash.x > l.heroDialogue.x + l.heroDialogue.w, true);
            assert.deepEqual(l.donationActionRects.map(r => r.id), instructions.map(item => item.id));
            assert.deepEqual(l.coreActionRects.map(r => r.id), coreActions.map(item => item.id));
        }
    }
});

test('Wireframe ver3 가장 오른쪽 2번안과 채팅 입력 상태의 원본 좌표를 지킵니다', () => {
    const l = createBroadcastLayout({ w: 1920, h: 1080, coreActions, instructions });
    assert.deepEqual(l.topBar, { x: 1637, y: 51, w: 238, h: 115 });
    assert.deepEqual(l.heroDialogue, { x: 453, y: 964, w: 1013, h: 77 });
    assert.deepEqual(l.expandedCaption, { x: 453, y: 857, w: 1013, h: 77 });
    assert.deepEqual(l.normalChatArea, { x: 1250, y: 868, w: 603, h: 69 });
    assert.deepEqual(l.managedChatArea, { x: 1287, y: 729, w: 603, h: 69 });
    assert.deepEqual(l.coreActionRects[1], { id: 'delete', x: 1517, y: 968, w: 69, h: 69 });
    assert.equal(l.composer.y, 963.5);
    assert.equal(l.composer.w, 581);
    assert.equal(l.donationAlert.y, 166);
    assert.ok(Math.abs(l.donationAlert.x - 135.86) < .1);
});

test('여러 줄 자막 위에서 기록과 지표가 현재 사건의 조작 영역을 피합니다', () => {
    for (const [w,h] of [[320,320],[320,480],[390,844],[512,288],[600,350],[844,390],[1280,720],[1920,1080]]) {
        const l = createBroadcastLayout({ w, h, coreActions, instructions });
        for (const core of [l.normalChatArea, l.managedChatArea, l.coreActionRects[0], null]) {
            const caption = core === l.managedChatArea ? l.expandedCaption : l.heroDialogue;
            const lift = 24;
            const panels = fitBroadcastPanels(l, {
                captionTop: caption.y - lift, coreTop: core ? core.y - lift : null, donation: !core
            });
            const blocked = core ? { ...core, y: core.y - lift } : l.donationArea;
            for (const panel of Object.values(panels)) {
                inside(l.backdrop, l.endButton, l.topBar, panel, blocked);
                assert.ok(panel.y + panel.h < caption.y - lift);
            }
        }
    }
});

test('일반 채팅이 밀려도 핵심 채팅의 id와 위치를 유지합니다', () => {
    const chats = Array.from({ length: 120 }, (_, index) => ({
        text: '다음 주제도 기대돼요! '.repeat(index % 6 + 1), id: 'row-' + index,
        ...(index === 4 ? { kind: 'core', coreChatId: 'sample', active: true } : {})
    }));
    for (const h of [30, 90, 160, 266, 314, 410]) {
        const rect = { x: 14, y: 130, w: 420, h };
        const opts = { chats, rect, activeCoreId: 'sample' };
        const row = pinnedChatRow(opts);
        assert.equal(row.id, chats[4].id);
        assert.equal(row.rect.y + row.rect.h, rect.y + rect.h);
        inside(rect, row.rect);
        assert.equal(pinnedChatRow({ ...opts, activeCoreId: null }), null);
        assert.deepEqual(pinnedChatRow({ ...opts, chats: chats.slice(0,5) }), row);
    }
    chats[4].active = false;
    assert.equal(pinnedChatRow({ chats, rect: { x: 0, y: 0, w: 240, h: 90 }, activeCoreId: 'sample' }), null);
});

test('한글 문장과 긴 단어를 허용 폭에 맞춰 자르고 마지막 줄만 생략합니다', () => {
    const measure = value => Array.from(value).length;
    const wrap = (s, w, count) => wrapBroadcastText(s, w, count, measure);
    assert.deepEqual(wrap('닿을까요? 다음 방송', 7, 2), ['닿을까요?', '다음 방송']);
    assert.deepEqual(wrap('🐬🐬🐬🐬🐬🐬🐬', 3, 2), ['🐬🐬🐬','🐬🐬…']);
    assert.deepEqual(wrap(' ', 30, 2), []);
    assert.deepEqual(wrap('채팅', 2, 1), ['채팅']);
    for (let width = 2; width <= 38; width++) {
        const rows = wrap('아쿠아, 오늘따라 표정이 밝네요! 내일 방송도 꼭 보러 올게요.', width, 3);
        assert.ok(rows.length <= 3);
        for (const row of rows) assert.ok(measure(row) <= width);
        assert.ok(rows.slice(0, -1).every(line => !line.includes('…')));
    }
});

test('화면용 이름과 자모·시청자 수 표시는 게임 내부 데이터에 영향을 주지 않습니다', () => {
    const value = '{playerName}님\u200b ᄏᄏ ᄅᄋ';
    assert.equal(broadcastText(value, '달맞이'), '달맞이님 ㅋㅋ ㄹㅇ');
    assert.ok(value.startsWith('{playerName}'));
    assert.equal(displayedViewerCount(1234), '3,702');
    assert.equal(clock(121.9), '02:01');
    assert.equal(delta(8.4), '+8');
    assert.equal(delta(-14), '-14');
});
