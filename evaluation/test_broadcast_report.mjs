import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

const sizes = [[1280,720], [320,480], [390,844], [810,1080], [1024,768], [844,390], [600,420], [1920,1080]];
await withGame(async ({ page, frames, shot, requests }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const tab = name => page.getByRole('tab', { name, exact: true });
    const report = page.locator('.aero-report');
    const topic = page.locator('.aero-topic-row').first();
    const input = page.locator('.aero-live-composer input');
    const summary = tab('방송 요약');
    const history = tab('대화와 기록');
    const advance = n => page.evaluate(count => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        for (let i = 0; i < count && s.snapshot.status === 'live'; i++) s.fixedUpdate();
    }, n);
    const checkPage = async name => {
        const area = page.getByRole('tabpanel', { name });
        const defects = await area.evaluate(panel => {
            const report = panel.closest('.aero-report');
            panel.scrollTop = 0;
            const visible = [...report.querySelectorAll('*')].filter(e => e.clientWidth);
            const clipped = visible.filter(e => e.scrollWidth > e.clientWidth + 2
                || (e.matches('button, .report-highlights, .report-quote') && e.scrollHeight > e.clientHeight + 2));
            const boxes = [...panel.children].map(el => el.getBoundingClientRect());
            for (const [i,a] of boxes.entries()) {
                if (boxes.slice(i+1).some(b => a.x < b.right-1 && a.right > b.x+1
                    && a.y < b.bottom-1 && a.bottom > b.y+1)) clipped.push(panel.children[i]);
            }
            const bounds = report.getBoundingClientRect();
            if (bounds.top < -1 || bounds.left < -1 || bounds.right > innerWidth+1 || bounds.bottom > innerHeight+1) {
                clipped.push(report);
            }
            if (panel.scrollHeight > panel.clientHeight) panel.scrollTop = panel.scrollHeight;
            const footer = report.querySelector('footer').getBoundingClientRect();
            if (panel.lastElementChild.getBoundingClientRect().bottom > footer.top + 1) clipped.push(panel);
            panel.scrollTop = 0;
            return clipped.map(e => [innerWidth, innerHeight, e.className, e.scrollWidth, e.clientWidth]);
        });
        assert.deepEqual(defects, []);
    };

    await button('방송 시작').click();
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    await name.waitFor();
    await frames(24);
    await name.fill('연두바다');
    await name.press('Enter');
    await topic.waitFor();
    await page.evaluate(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.tutorialEnabled = false;
        s.aiService.generateChatBatch = async () => ({ chats: [] });
        let i = 0;
        s.aiService.classifyPlayerMessage = async () => ({
            source: 'local-qa', intent: ['praise','rebuttal','neutral'][i++], confidence: .91,
            hero_reply: '{playerName}님, 정말요? 다음엔 더 잘해 볼게요 ㅋㅋ',
            hero_expression: 'happy', callback_text: '아까 {playerName}님 말이 생각나네요!',
            reaction_chats: []
        });
    });
    await topic.click();
    await frames(8);
    for (const message of ['시작부터 재밌다 ㅋㅋ 천천히 해 봐요!', '아직 초반이에요. ' + '긴글'.repeat(50), '<b>다음 방송</b>도 기대돼요!']) {
        await button('채팅 입력 열기').click();
        await input.fill(message);
        await input.press('Enter');
        await frames(6);
        await advance(180);
    }
    await advance(12000);
    await summary.waitFor();
    await frames(6);
    assert.equal(await report.getAttribute('data-end'), 'normal');
    const result = await page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.snapshot.result);
    assert.equal(await report.locator('.peak dd').textContent(), (result.peakViewers * 3).toLocaleString('ko-KR') + '명');
    assert.equal(await report.locator('.revenue dd').textContent(), result.donations.revenue.toLocaleString('ko-KR') + '원');
    assert.equal(await report.locator('.report-intents .used').count(), 3);
    assert.equal(await report.locator('.stress dd').textContent(), result.finalMetrics.stress + '%');
    assert.equal(await page.locator('.aero-live-composer:visible').count(), 0);
    assert.equal(await page.getByRole('log').count(), 0);
    await summary.press('End');
    assert.equal(await history.getAttribute('aria-selected'), 'true');
    assert.equal(await report.locator('.report-pair').count(), 3);
    assert.equal(await report.locator('.report-pair p:nth-of-type(3)').count(), 1);
    assert.equal(await report.locator('.report-pair:last-child p').count(), 3);
    assert.equal(await report.locator('.report-pair p b b, .report-pair p b + b').count(), 0);
    const text = await report.locator('.report-history').innerText();
    assert.match(text, /연두바다님, 정말요/);
    assert.match(text, /<b>다음 방송<\/b>/);
    assert.doesNotMatch(text, /\{playerName\}|timeout|player-message|ignore/);
    await shot('report-history');
    await history.press('ArrowLeft');
    assert.equal(await summary.getAttribute('aria-selected'), 'true');
    for (const [width,height] of sizes) {
        await page.setViewportSize({ width,height });
        await frames(5);
        await summary.click();
        await checkPage('방송 요약');
        if (width === 390 || width === 844) await shot('report-' + width);
        await history.click();
        await checkPage('대화와 기록');
    }
    await button('같은 주제 재방송').click();
    await frames(6);
    assert.equal(await report.count(), 0);
    assert.equal(await page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.echoMemories.length), 0);
    await button('방송 종료').click();
    await button('조기 종료').click();
    await summary.waitFor();
    assert.equal(await report.getAttribute('data-end'), 'early');
    await history.click();
    assert.equal(await report.locator('.report-pair').count(), 0);
    assert.match(await report.locator('.conversations').innerText(), /보내지 않았습니다/);
    await button('다른 주제 선택').click();
    await topic.waitFor();
    assert.equal(await report.count(), 0);

    // 높은 초기 스트레스에서 실제 런타임의 긴급 종료 경로를 통과합니다.
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.runtime = new s.runtime.constructor({ initialMetrics: { stress: 100 } });
        s.snapshot = s.runtime.getSnapshot();
        s.injectedRuntimePending = true;
    });
    await topic.click();
    await advance(12000);
    await summary.waitFor();
    assert.equal(await report.getAttribute('data-end'), 'emergency');
    assert.equal(await report.locator('h2').textContent(), '긴급 종료');
    assert.equal(await report.locator('.stress dd').textContent(), '100%');
    await shot('report-emergency');
    assert.equal(requests.filter(url => url.endsWith('/api')).length, 0);
    console.log('결과 지표, 대화와 실제 후속 반응, 8개 크기, 재방송, 조기·긴급 종료 검증 완료', target);
}, { page: { reducedMotion: 'reduce' } });
