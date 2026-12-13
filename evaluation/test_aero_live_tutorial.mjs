import assert from 'node:assert/strict';

import {
    AERO_LIVE_TUTORIAL_STEPS,
    AeroLiveTutorial
} from '../project/engine/script/scene/aero_live/_aero_live_tutorial.mjs';

const layout = {
    pixelScale: 1,
    backdrop: { x: 0, y: 0, w: 1920, h: 1080 },
    freeChatCount: { x: 1600, y: 90, w: 220, h: 56 },
    composer: { x: 1320, y: 824, w: 500, h: 56 },
    chatArea: { x: 1320, y: 180, w: 500, h: 568 },
    coreActionRects: [
        { x: 1320, y: 760, w: 156, h: 48 },
        { x: 1492, y: 760, w: 156, h: 48 },
        { x: 1664, y: 760, w: 156, h: 48 }
    ],
    left: { x: 1320, y: 900, w: 500, h: 150 }
};
const chatSendRect = {
    x: layout.chatArea.x,
    y: layout.chatArea.y,
    w: layout.chatArea.w,
    h: layout.composer.y + layout.composer.h - layout.chatArea.y
};

const tutorial = new AeroLiveTutorial();
assert.equal(AERO_LIVE_TUTORIAL_STEPS.length, 4);
assert.equal(AERO_LIVE_TUTORIAL_STEPS[0].target, 'chat-send');
assert.match(AERO_LIVE_TUTORIAL_STEPS[1].text, /세 번/);
assert.match(AERO_LIVE_TUTORIAL_STEPS[2].text, /채팅으로 직접/);
assert.equal(tutorial.isActive(), false);
assert.equal(tutorial.getPresentation(layout), null);

tutorial.start();
assert.equal(tutorial.isActive(), true);
assert.equal(tutorial.canAdvance(), false);
assert.equal(tutorial.getPresentation(layout).text, null);

tutorial.update(.6);
let presentation = tutorial.getPresentation(layout);
assert.equal(presentation.phase, 'opening-text');
assert.equal(presentation.text.title, AERO_LIVE_TUTORIAL_STEPS[0].title);
assert.equal(presentation.text.scale, .9);
assert.deepEqual(presentation.vignette.rect, chatSendRect);

tutorial.update(.4);
presentation = tutorial.getPresentation(layout);
assert.equal(presentation.phase, 'waiting');
assert.equal(presentation.canAdvance, true);
assert.equal(presentation.text.opacity, 1);
assert.equal(presentation.text.scale, 1);
assert.equal(tutorial.advance(), true);

tutorial.update(.3);
presentation = tutorial.getPresentation(layout);
assert.equal(presentation.phase, 'switching');
assert.equal(presentation.target, AERO_LIVE_TUTORIAL_STEPS[1].target);
assert.ok(presentation.vignette.x > chatSendRect.x + chatSendRect.w / 2, '비네팅 중심은 다음 자유 채팅 횟수 표시로 이동해야 합니다.');
assert.ok(presentation.text.opacity < 1, '이전 설명은 이동 중 먼저 퇴장해야 합니다.');

tutorial.update(.3);
assert.equal(tutorial.getPresentation(layout).phase, 'switching-text');
tutorial.update(.4);
presentation = tutorial.getPresentation(layout);
assert.equal(presentation.phase, 'waiting');
assert.equal(presentation.stepIndex, 1);
assert.equal(presentation.text.title, AERO_LIVE_TUTORIAL_STEPS[1].title);

for (let index = 1; index < AERO_LIVE_TUTORIAL_STEPS.length; index += 1) {
    assert.equal(tutorial.advance(), true);
    if (index === AERO_LIVE_TUTORIAL_STEPS.length - 1) {
        tutorial.update(.6);
        break;
    }
    tutorial.update(.6);
    tutorial.update(.4);
    assert.equal(tutorial.canAdvance(), true);
}

assert.equal(tutorial.isActive(), false);
assert.equal(tutorial.getPresentation(layout), null);
tutorial.start({ reducedMotion: true });
for (let index = 0; index < AERO_LIVE_TUTORIAL_STEPS.length; index++) {
    assert.equal(tutorial.canAdvance(), true);
    assert.equal(tutorial.getPresentation(layout).stepIndex, index);
    assert.ok(tutorial.advance());
}
assert.equal(tutorial.isActive(), false);
tutorial.start();
assert.ok(tutorial.skip());
assert.equal(tutorial.skip(), false);
assert.equal(tutorial.isActive(), false);
console.log('AERO LIVE tutorial timeline tests passed');
