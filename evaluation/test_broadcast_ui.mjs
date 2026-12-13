import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

// 실제 고정 스텝과 컨트롤을 사용하되 테스트 입력은 서버에 보내지 않습니다.
await withGame(async ({ page, frames, shot, requests }) => {
    const action = name => page.getByRole('button', { name, exact: true });
    const button = id => page.locator('button[data-action="' + id + '"]');
    const get = fn => page.evaluate(fn);
    const read = () => get(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        return {
            mode: s.mode, selected: s.selectedCoreChatId, elapsed: s.snapshot.elapsedSeconds,
            core: s.snapshot.activeCoreChat?.timeRemainingSeconds,
            donation: s.snapshot.activeDonation?.timeRemainingSeconds,
            remaining: s.snapshot.resources.playerMessagesRemaining,
            actions: s.snapshot.resources.kicksRemaining,
            messages: s.snapshot.chats.length, report: s.snapshot.endType,
            replies: s.echoMemories.length, sheet: s.renderer.getLiveStageBackgroundAssetStatus(),
            controls: [...document.querySelectorAll('.aero-live-controls button[data-action]:not([hidden])')].map(b => b.dataset.action)
        };
    });
    const advance = async target => {
        const reached = await page.evaluate(target => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            const ready = () => target === 'normal' ? s.snapshot.elapsedSeconds >= 13
                : target === 'core' ? s.snapshot.activeCoreChat
                : target === 'gift' ? s.snapshot.activeDonation
                : s.snapshot.status === 'ended';
            for (let n = 0; n < 12000 && !ready(); n++) s.fixedUpdate();
            return !!ready();
        }, target);
        assert.ok(reached, target);
        await frames(6);
    };
    const openAndContinue = async () => {
        await action('방송 종료').click();
        await page.getByRole('dialog').waitFor();
        const before = await read();
        await frames(18);
        assert.deepEqual((await read()).elapsed, before.elapsed);
        assert.equal(await get(() => document.activeElement.dataset.action), 'cancel');
        await page.keyboard.press('Tab');
        assert.equal(await get(() => document.activeElement.dataset.action), 'confirm');
        await page.keyboard.press('Tab');
        assert.equal(await get(() => document.activeElement.dataset.action), 'cancel');
        await shot('end-check');
        await page.keyboard.press('Escape');
        await frames(9);
        assert.ok((await read()).elapsed > before.elapsed);
    };

    await action('방송 시작').click();
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    await name.waitFor();
    await frames(26);
    await name.fill('맑은유리');
    await name.press('Enter');
    await page.locator('.aero-topic-row').first().waitFor();
    await get(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.tutorialEnabled = false;
        s.aiService.generateChatBatch = async () => ({ chats: [] });
        s.aiService.classifyPlayerMessage = async context => {
            window.testIntentContext = JSON.stringify(context);
            return new Promise(resolve => {
                window.releaseIntent = () => resolve({
                    source: 'local-qa', intent: 'praise', confidence: .92,
                    hero_reply: '{playerName}님, 그 말 들으니 조금 안심돼요!',
                    hero_expression: 'happy', callback_text: '아까 {playerName}님 말 덕분인가?',
                    reaction_chats: []
                });
            });
        };
    });
    await page.keyboard.press('1');
    await advance('normal');
    await shot('broadcast');
    const opening = await read();
    assert.equal(opening.mode, 'live');
    assert.equal(opening.remaining, 3);
    assert.equal(opening.sheet.renderedThisFrame, true);
    assert.ok(opening.sheet.src.endsWith('/studio/broadcast.webp'));
    assert.deepEqual(opening.controls, ['end']);
    await advance('core');
    await button('core').waitFor();
    await openAndContinue();

    const chat = page.locator('.aero-live-composer input');
    await action('채팅 입력 열기').click();
    await chat.fill('맑은유리 오늘도 방송 잘 보고 있어요');
    await chat.press('Enter');
    const paused = await read();
    assert.equal(await chat.isDisabled(), true);
    assert.ok(await get(() => !window.testIntentContext.includes('맑은유리') && window.testIntentContext.includes('{playerName}')));
    await get(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        for (let i = 0; i < 60 * 15; i++) s.fixedUpdate();
    });
    await frames(5);
    const during = await read();
    assert.equal(during.core, paused.core);
    assert.ok(during.messages > paused.messages);
    assert.ok(await get(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        return s.coreRow.id === s.snapshot.activeCoreChat.chatId;
    }));
    assert.ok(await button('core').isVisible());
    assert.ok(await button('core').isDisabled());
    await shot('sending');
    await get(() => window.releaseIntent());
    await frames(10);
    assert.equal((await read()).core, undefined);
    assert.equal((await read()).remaining, 2);
    assert.equal((await read()).replies, 1);
    assert.equal(await chat.inputValue(), '');
    await shot('player-reply');

    await advance('gift');
    await frames(22);
    assert.equal((await read()).controls.length, 7);
    await shot('donation');
    await openAndContinue();
    await button('deny').click();
    await frames(9);
    assert.equal((await read()).donation, undefined);
    assert.deepEqual((await read()).controls, ['end']);
    await shot('donation-reply');
    await advance('core');
    await button('core').focus();
    await page.keyboard.press('Enter');
    await button('delete').waitFor();
    assert.equal(await button('core').getAttribute('aria-expanded'), 'true');
    await frames(6);
    await shot('manage-chat');
    await button('delete').click();
    await frames(6);
    assert.equal((await read()).core, undefined);

    await advance('end');
    await action('같은 주제 재방송').waitFor();
    await shot('broadcast-result');
    assert.equal((await read()).mode, 'results');
    await action('같은 주제 재방송').click();
    await frames(6);
    assert.equal((await read()).remaining, 3);
    await advance('core');
    await button('core').click();
    await button('kick').click();
    await frames(10);
    assert.equal((await read()).actions, 0);
    await action('방송 종료').click();
    await action('조기 종료').click();
    await frames(9);
    assert.equal((await read()).report, 'early');
    await shot('early-result');
    await action('다른 주제 선택').click();
    await page.locator('.aero-topic-row:visible').first().waitFor();
    assert.equal((await read()).mode, 'topicSelect');
    assert.equal(await page.locator('.aero-live-controls button:visible').count(), 0);
    assert.equal(requests.filter(url => url.endsWith('/api')).length, 0);
    console.log('방송, 한글 닉네임 마스킹, 핵심 채팅, 후원, 시간 정지, 결과와 재방송 검증 완료', target);
}, { page: { reducedMotion: 'reduce' } });
