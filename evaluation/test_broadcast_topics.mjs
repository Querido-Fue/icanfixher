import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

// 각 주제의 실제 대사와 이벤트를 사용합니다. 긴 문장의 줄바꿈과 카드 내부의
// 타이머 침범은 레이아웃 사각형만 가지고는 검출할 수 없어 브라우저에서 검사합니다.
const sizes = [
    [320,400], [320,480], [390,844], [440,360], [480,320], [568,320], [600,350],
    [640,360], [844,390], [768,1024], [1024,768], [1280,720], [1920,1080]
];
const topics = ['game','cooking','chatting','movie','issue'];
const events = ['intro','core','gift','core','gift'];
const responses = ['accept','deny','joy','anger','sadness','fun'];

function inspect(longReply = false) {
    const s = window.Game.systemHandler.sceneSystem.scene;
    const bad = [], seen = [];
    const selectors = [
        '.aero-live-controls button', '.onair-notice', '.onair-subtitle', '.onair-subtitle p',
        '.onair-progress', '.onair-audience', '.onair-donation', '.onair-donation header',
        '.onair-donation p', '.donation-timer', '.aero-compose-open', '.aero-compose-field',
        '.aero-feed', '.aero-feed header', '.onair-metrics', '.onair-metrics header',
        '.onair-metrics dl', '.onair-metrics footer'
    ];
    for (const el of document.querySelectorAll(selectors.join(','))) {
        if (!el.clientWidth || !el.clientHeight || getComputedStyle(el).visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        const id = el.dataset.action || el.className || el.localName;
        if (r.x < -1 || r.y < -1 || r.right > innerWidth+1 || r.bottom > innerHeight+1) bad.push(['edge',id]);
        const scrollable = longReply && el.matches('.onair-subtitle p.long') && el.tabIndex === 0
            && getComputedStyle(el).pointerEvents === 'auto';
        if (el.scrollWidth > el.clientWidth+2 || (!scrollable && el.scrollHeight > el.clientHeight+2)) {
            bad.push(['clip',id,el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight]);
        }
        for (const [other,b,key] of seen) {
            if (other.contains(el) || el.contains(other)) continue;
            if (Math.min(b.right,r.right) - Math.max(b.left,r.left) > 2 &&
                Math.min(b.bottom,r.bottom) - Math.max(b.top,r.top) > 2) bad.push(['overlap',id,key]);
        }
        if (el.matches('button') && !el.contains(document.elementFromPoint(r.x+r.width/2, r.y+r.height/2))) {
            bad.push(['click',id]);
        }
        seen.push([el,r,id]);
    }
    const label = document.querySelector('.onair-label');
    const dot = getComputedStyle(label, '::before');
    const text = document.createRange();
    text.selectNodeContents(label);
    const dotRight = label.getBoundingClientRect().x + parseFloat(dot.left) + parseFloat(dot.width);
    if (text.getBoundingClientRect().left < dotRight + 1) bad.push(['overlap','LIVE','dot']);
    const hero = s.renderer.getHeroAssetStatus();
    return {
        bad, controls: seen.map(([, ,id]) => id),
        pose: hero.activeVisual?.pose, assetTopic: hero.activeVisual?.topicId, ready: hero.readyCount,
        beat: s.snapshot.currentBeat?.index, caption: s.controls.hud.line.textContent
    };
}

await withGame(async ({ page, frames, requests }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const action = id => page.locator('[data-action="' + id + '"]');
    const advance = async event => {
        await page.evaluate(event => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            const reached = () => event === 'intro' ? s.snapshot.elapsedSeconds >= 13
                : event === 'core' ? s.snapshot.activeCoreChat
                : event === 'gift' ? s.snapshot.activeDonation : s.snapshot.status !== 'live';
            for (let i = 0; i < 12000 && !reached(); i++) s.fixedUpdate();
            if (!reached()) throw Error('이벤트에 도달하지 못했습니다 ' + event);
            // 빠른 진행으로 건너뛴 구간의 직전 후원 답변은 실제 경과 시간에 맞춰 만료합니다.
            s.heroResponseSecondsRemaining = 0;
        }, event);
        await frames(4);
    };
    await button('방송 시작').click();
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    await name.waitFor();
    await page.waitForFunction(() => window.Game.systemHandler.sceneSystem.transitionPhase === 'idle');
    await name.fill('여름유리');
    await name.press('Enter');
    const list = page.locator('.aero-topic-row');
    await list.first().waitFor();
    await page.evaluate(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.tutorialEnabled = false;
        s.aiService.generateChatBatch = async () => ({ chats: [] });
    });
    let initialNodes, comparisons = 0, next = 0;
    for (const [index, id] of topics.entries()) {
        await list.nth(index).click();
        await frames(4);
        for (const [beat, event] of events.entries()) {
            await advance(event);
            for (const open of [false,true]) {
                if (open) await button('채팅 입력 열기').click();
                for (const [width,height] of sizes) {
                    await page.setViewportSize({ width, height });
                    await frames(3);
                    const result = await page.evaluate(inspect);
                    const context = JSON.stringify({id,beat,open,width,height,result});
                    assert.deepEqual(result.bad, [], context);
                    assert.equal(result.assetTopic, id, context);
                    assert.equal(result.ready, 10, context);
                    assert.equal(result.beat, beat, context);
                    assert.ok(result.caption, context);
                    if (id === 'game') assert.equal(result.pose, 'controller', context);
                    assert.equal(result.controls.includes('aero-compose-field'), open, context);
                    if (event === 'core') assert.ok(['core','delete'].every(k => result.controls.includes(k)), context);
                    if (event === 'gift') assert.ok(responses.every(k => result.controls.includes(k)), context);
                    comparisons++;
                }
                if (open) await button('채팅 입력 접기').click();
            }
            if (event === 'core') await action('delete').click();
            if (event === 'gift') await action(responses[next++ % responses.length]).click();
            await frames(3);
        }
        await advance('end');
        const report = await page.evaluate(() => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            const { endType, stats } = s.snapshot;
            return { endType, deleted: stats.coreChatsDeleted, gifts: stats.donationsPresented,
                beats: stats.completedBeats, rows: s.chatFeed.nodes.size, visible: s.chatFeed.flying.size };
        });
        assert.deepEqual(report, { endType: 'normal', deleted: 2, gifts: 2, beats: 5, rows: 0, visible: 0 });
        const nodes = await page.locator('#overlaylayerhost > *').count();
        initialNodes ??= nodes;
        assert.equal(nodes, initialNodes);
        await button('다른 주제 선택').click();
        await list.first().waitFor();
    }
    // 서버 계약의 120자 답변을 유지한 채 관리 메뉴, 지표와 기록을 조합합니다.
    await list.first().click();
    const extremes = [[320,320], [320,400], [320,480], [390,844], [440,360], [480,320],
        [512,288], [568,320], [600,350], [844,390], [768,1024], [1280,720], [1920,1080]];
    const chat = page.locator('.aero-live-composer input');
    const draft = '방송 마치고 푹 쉬어요';
    let inspected = 0, typed = false;
    for (const event of ['core','gift']) {
        await advance(event);
        await page.evaluate(() => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            // 여러 뷰포트에서 같은 순간을 검사하기 위해 이 브라우저의 사건 시각만 고정합니다.
            window.resumeRun = s.fixedUpdate;
            s.fixedUpdate = () => {};
            s.heroResponseText = '정말 고마워요. 지금까지 계속 기다려 주셨군요! 다음 방송은 어떤 주제로 이야기하면 좋을까요? '.repeat(3).slice(0,119) + '!';
            s.heroResponseSecondsRemaining = 600;
        });
        const modes = event === 'core' ? ['manage','input'] : ['input'];
        for (const mode of modes) {
            if (mode === 'manage') await action('core').click();
            for (const [width,height] of extremes) {
                await page.setViewportSize({ width, height });
                await frames(4);
                for (const panel of ['방송 지표','채팅 기록']) {
                    if (mode === 'input') {
                        if (!await chat.isVisible()) await button('채팅 입력 열기').click();
                        if (!typed) {
                            await chat.fill(draft);
                            typed = true;
                        }
                        assert.equal(await chat.inputValue(), draft);
                    }
                    await button(panel).click();
                    await frames(6);
                    const result = await page.evaluate(inspect, true);
                    const context = JSON.stringify({event,mode,width,height,panel,result});
                    assert.deepEqual(result.bad, [], context);
                    assert.equal(result.caption.length, 120);
                    const panelName = panel === '방송 지표' ? 'onair-metrics' : 'aero-feed';
                    assert.ok(result.controls.some(k => k.startsWith(panelName)), context);
                    if (mode === 'manage') assert.ok(['kick','ignore'].every(k => result.controls.includes(k)), context);
                    if (event === 'core') assert.ok(result.controls.includes('delete'), context);
                    else assert.ok(responses.every(k => result.controls.includes(k)), context);
                    if (mode === 'input') assert.equal(await chat.inputValue(), draft, context);
                    await button(panel).click();
                    await frames(2);
                    inspected++;
                }
            }
            if (await chat.isVisible()) await button('채팅 입력 접기').click();
        }
        await page.evaluate(() => {
            window.Game.systemHandler.sceneSystem.scene.fixedUpdate = window.resumeRun;
            delete window.resumeRun;
        });
        await action(event === 'core' ? 'delete' : 'joy').click();
    }
    console.log('긴 답변과 지표·기록, 관리 메뉴, 입력 초안 보존', inspected + '가지 조합 검증 완료', target);
    assert.equal(requests.filter(url => url.endsWith('/api')).length, 0);
    console.log('다섯 주제 25구간, 후원 응답 6종, 입력창 개폐와 재방송', comparisons + '가지 배치 검증 완료', target);
}, { page: { reducedMotion: 'reduce' } });
