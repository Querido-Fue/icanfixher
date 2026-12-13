import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

await withGame(async ({ page, frames, shot, requests }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const evaluate = fn => page.evaluate(fn);
    await button('방송 시작').click();
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    await name.waitFor();
    await frames(30);
    await name.fill('글라스');
    await name.press('Enter');
    const topic = page.locator('.aero-topic-row').first();
    await topic.waitFor();
    await evaluate(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.aiService.generateChatBatch = async () => ({ chats: [] });
        s.aiService.classifyPlayerMessage = async () => ({
            source: 'technical-failure', intent: 'blocked', confidence: 0
        });
    });
    await topic.click();
    const sizes = [[1280,720],[390,844],[320,480],[1024,768],[844,390],[1650,630],[768,1024]];
    const fit = async (width, height) => {
        await page.setViewportSize({ width, height });
        await frames(5);
        const report = await evaluate(() => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            const display = window.Game.systemHandler.displaySystem.screenHandler;
            const screen = document.querySelector('#overlaylayerhost').getBoundingClientRect();
            const overlaps = (a, b) => a.left < b.x+b.w && a.right > b.x && a.top < b.y+b.h && a.bottom > b.y;
            const guide = document.querySelector('.aero-coach-card:not([hidden])');
            const bad = [];
            if (guide) {
                const focus = s.tutorial.getPresentation(s.layout).vignette.rect;
                const box = guide.getBoundingClientRect();
                const { scaleRatio } = display;
                if (overlaps(box, { x: focus.x/scaleRatio, y: focus.y/scaleRatio,
                    w: focus.w/scaleRatio, h: focus.h/scaleRatio })) bad.push('tutorial');
            }
            for (const el of document.querySelectorAll('.aero-coach-card, .aero-live-controls button, .aero-live-composer, .aero-feed')) {
                const b = el.getBoundingClientRect();
                if (!b.width || !b.height) continue;
                if (b.top < -1 || b.left < -1 || b.right > innerWidth+1 || b.bottom > innerHeight+1) bad.push(el.className);
            }
            return {
                bad, screen: [screen.width, screen.height, screen.x, screen.y],
                full: display.fillViewport && display.width === s.layout.heroStage.w && display.height === s.layout.heroStage.h,
                timer: s.snapshot.elapsedSeconds, stage: s.renderer.getLiveStageBackgroundAssetStatus().renderedThisFrame,
                paused: s.renderer.getWallpaperEffectStatus().paused, status: s.snapshot.status
            };
        });
        assert.deepEqual(report.bad, [], JSON.stringify({ width, height, report }));
        assert.equal(report.full, true);
        assert.equal(report.stage, true);
        assert.deepEqual(report.screen, [width, height, 0, 0]);
        return report;
    };
    for (let step = 1; step <= 4; step++) {
        await page.locator('.aero-coach-card:visible').waitFor();
        assert.equal(await page.locator('.aero-coach-progress').textContent(), step + ' / 4');
        for (const size of sizes.slice(0, 4)) {
            const report = await fit(...size);
            assert.equal(report.timer, 0);
            if (size[0] === 390 && step === 4) await shot('help-donation');
            if (size[0] === 1280 && step === 3) await shot('help-core');
        }
        if (step === 1) await page.keyboard.press('Space');
        else if (step === 2) await button('다음').click();
        else if (step === 3) await page.keyboard.press('Enter');
        else await button('방송 시작').click();
    }

    const skip = n => page.evaluate(n => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        for (let i=0; i<n; i++) s.fixedUpdate();
    }, n);
    await button('채팅 기록').waitFor();
    assert.equal(await page.getByRole('log').isVisible(), false);
    await skip(600);
    for (const size of sizes) {
        await fit(...size);
        if (size[0] === 390) await shot('stream-portrait');
        if (size[0] === 844) await shot('stream-landscape');
    }
    await fit(1280,720);
    const expand = button('전체 화면');
    if (await expand.isVisible()) {
        await expand.click();
        await page.waitForFunction(() => !!document.fullscreenElement, null, { timeout: 3000 });
        await fit(1280,720);
        await expand.click();
        await page.waitForFunction(() => !document.fullscreenElement, null, { timeout: 3000 });
    }
    const chat = page.locator('.aero-live-composer input');
    await button('채팅 입력 열기').click();
    await chat.fill('오늘도 잘 보고 있어요');
    await chat.press('Enter');
    await frames(6);
    const fallback = await evaluate(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        return [s.snapshot.resources.playerMessagesRemaining, s.toastText];
    });
    assert.equal(fallback[0], 3);
    assert.match(fallback[1], /다시 전송/);
    assert.equal(await chat.inputValue(), '오늘도 잘 보고 있어요');
    await shot('send-retry');
    await skip(307);
    await frames(5);
    await button('채팅 기록').click();
    const feed = page.getByRole('log');
    await feed.waitFor();
    const latest = button('최신 채팅');
    const position = () => feed.evaluate(el => [el.scrollTop, el.scrollHeight - el.clientHeight]);
    const initial = await position();
    assert.ok(initial[1] > 0 && Math.abs(initial[0]-initial[1]) < 3, JSON.stringify(initial));
    await feed.hover();
    await page.mouse.wheel(0,-640);
    await latest.waitFor({ timeout: 2000 });
    const before = await position();
    const count = await feed.locator('li').count();
    await skip(170);
    await frames(5);
    assert.ok(await feed.locator('li').count() > count);
    assert.equal((await position())[0], before[0]);
    await shot('older-chat');
    await latest.click();
    await frames(4);
    const after = await position();
    assert.ok(Math.abs(after[0]-after[1]) < 3);

    await button('채팅 기록 닫기').click();
    // 응답 대기 중 비트가 끝나도 작성 중인 글과 횟수를 지켜야 합니다.
    await evaluate(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.aiService.classifyPlayerMessage = () => new Promise(resolve => {
            window.finishLate = () => resolve({ source: 'test', intent: 'praise', confidence: 0.9 });
        });
    });
    await chat.press('Enter');
    await skip(480);
    await evaluate(() => window.finishLate());
    await frames(6);
    assert.match(await evaluate(() => window.Game.systemHandler.sceneSystem.scene.toastText), /방송 상황/);
    assert.equal(await chat.inputValue(), '오늘도 잘 보고 있어요');
    await page.locator('[data-action="core"]').click();
    await page.locator('[data-action="ignore"]').click();
    await frames(4);
    await button('채팅 기록').click();
    assert.match(await feed.textContent(), /겁쟁이는 나가라더니/);
    await button('채팅 기록 닫기').click();
    await evaluate(() => {
        const scene = window.Game.systemHandler.sceneSystem.scene;
        for (let i=0; i<2100 && !scene.snapshot.activeDonation; i++) scene.fixedUpdate();
    });
    for (const size of sizes) {
        await fit(...size);
        if (size[0] === 390) await shot('gift-portrait');
        if (size[0] === 1280) await shot('gift-landscape');
    }
    await page.locator('[data-action="accept"]').click();
    await button('방송 종료').click();
    await button('조기 종료').click();
    await button('다른 주제 선택').click();
    await topic.waitFor();
    assert.equal(await evaluate(() => window.Game.systemHandler.displaySystem.screenHandler.fillViewport), false);
    assert.equal(await feed.count(), 0);
    assert.equal(await page.locator('.aero-feed li').count(), 0);
    assert.equal(requests.filter(url => url.endsWith('/api')).length, 0);
    console.log('튜토리얼, 가로·세로 전체 영상, 채팅 스크롤과 복귀, 미전송 처리, 후원 조작 검증 완료', target);
}, { page: { reducedMotion: 'reduce' } });
