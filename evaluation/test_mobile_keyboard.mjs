import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

// 터치 브라우저의 표시 영역을 조절합니다. 키보드 모양이나 앱 내부 좌표를 테스트에서 그리지 않습니다.
await withGame(async ({ page, frames, requests, shot }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    const chat = page.locator('.aero-live-composer input');
    const keyboard = async (height, offset = 0) => {
        await page.evaluate(([height, offsetTop]) => {
            const viewport = window.visualViewport;
            for (const [key,value] of Object.entries({ height, offsetTop })) {
                if (!height) delete viewport[key];
                else Object.defineProperty(viewport, key, { configurable: true, value });
            }
            viewport.dispatchEvent(new Event('resize'));
            viewport.dispatchEvent(new Event('scroll'));
        }, [height,offset]);
        await frames(4);
    };
    const sizes = [
        [390,844,459,0], [320,480,250,0], [844,390,148,0], [600,350,121,0],
        [768,1024,490,0], [1024,768,400,0], [390,844,366,78], [390,844,366,330],
        [390,844,366,478], [1024,768,290,240], [375,667,320,65], [430,932,504,0],
        [360,640,276,240], [320,568,305,125], [390,844,277,510], [390,844,459,0]
    ];
    const inspect = async mode => {
        for (const [width,height,space,offset] of sizes) {
            await page.setViewportSize({ width, height });
            await keyboard(space, offset);
            const layout = await page.evaluate(() => {
                const v = visualViewport, bottom = v.height + v.offsetTop;
                const bounds = [], bad = [];
                const queries = [
                    '.aero-live-controls button', '.onair-donation', '.onair-subtitle', '.aero-compose-open',
                    '.aero-compose-field', '.onair-notice', '.aero-name-line', '#aero-name-help', '.aero-entry-back'
                ];
                for (const el of document.querySelectorAll(queries.join(','))) {
                    const r = el.getBoundingClientRect();
                    if (!r.width || !r.height || getComputedStyle(el).visibility === 'hidden') continue;
                    const id = el.dataset.action || el.className || el.id;
                    if (r.top < v.offsetTop-1 || r.bottom > bottom+1 || r.left < -1 || r.right > innerWidth+1) {
                        bad.push(['outside',id,r.x,r.y,r.width,r.height]);
                    }
                    for (const [other,b] of bounds) {
                        if (Math.min(r.right,b.right) - Math.max(r.left,b.left) > 2 &&
                            Math.min(r.bottom,b.bottom) - Math.max(r.top,b.top) > 2) bad.push(['overlap',id,other]);
                    }
                    const center = document.elementFromPoint(r.x + r.width/2, r.y + r.height/2);
                    if (el.matches('button,.aero-compose-field') && !el.contains(center)) bad.push(['touch',id]);
                    bounds.push([id,r]);
                }
                return { bad, width: innerWidth, height: innerHeight, keys: bounds.map(([id]) => id) };
            });
            assert.deepEqual(layout.bad, [], JSON.stringify({mode,width,height,space,offset,layout}));
            assert.equal(layout.width, width);
            assert.equal(layout.height, height);
            if (mode === 'name') assert.ok(layout.keys.includes('aero-name-line'));
            else assert.ok(layout.keys.includes('aero-compose-field'));
            if (mode === 'core') assert.ok(['core','delete'].every(id => layout.keys.includes(id)));
            if (mode === 'gift') assert.ok(['accept','deny','joy','anger','sadness','fun'].every(id => layout.keys.includes(id)));
        }
    };

    assert.deepEqual(await page.evaluate(() => [innerWidth,innerHeight]), [390,844]);
    await shot('mobile-title');
    // 캐릭터 로딩이 늦을 때 화면이 아직 만들어지지 않은 상태로 입력이 넘어가면 안 됩니다.
    let release;
    const held = new Promise(resolve => { release = resolve; });
    const pattern = '**/asset/image/chara/v1.png';
    await page.route(pattern, async route => { await held; return route.fallback(); });
    try {
        await page.locator('[data-station=desk] .studio-marker').tap();
        await page.locator('.aero-live-nickname-composer').waitFor({ state: 'attached' });
        await page.setViewportSize({ width: 844, height: 390 });
        await frames(7);
        assert.equal(await name.isVisible(), false);
        await page.keyboard.type('test');
        await page.keyboard.press('Enter');
        assert.equal(await page.locator('.aero-topic-row:visible').count(), 0);
    } finally {
        release();
    }
    await name.waitFor();
    await page.unroute(pattern);
    await page.waitForFunction(() => window.Game.systemHandler.sceneSystem.transitionPhase === 'idle');
    assert.equal(await name.inputValue(), '');
    await name.tap();
    await name.fill('나비구름');
    await inspect('name');
    await keyboard(null);
    await button('닉네임 확정').tap();
    const topic = page.locator('.aero-topic-row').first();
    await topic.waitFor();
    await page.evaluate(() => {
        const scene = window.Game.systemHandler.sceneSystem.scene;
        scene.tutorialEnabled = false;
        scene.aiService.generateChatBatch = async () => ({ chats: [] });
        window.intentCalls = 0;
        scene.aiService.classifyPlayerMessage = async () => {
            window.intentCalls++;
            return { source: 'local-qa', intent: 'praise', confidence: .93, hero_reply: '고마워요!',
                hero_expression: 'happy', reaction_chats: [] };
        };
    });
    // 매우 긴 화면에서 예전 16:9 주제 버튼의 위치는 터치 가능한 여백입니다.
    await page.setViewportSize({ width: 320, height: 960 });
    await frames(6);
    await page.mouse.move(48, 436);
    await page.mouse.down();
    await frames(4);
    await page.mouse.up();
    await frames(3);
    assert.equal(await page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.mode), 'topicSelect');
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(5);
    await topic.tap();
    await button('채팅 입력 열기').tap();
    await chat.fill('방송 재미있어요');
    await inspect('play');
    await chat.evaluate(el => {
        el.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter', keyCode: 229, isComposing: true }));
        el.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true, data: '요' }));
        el.form.requestSubmit();
    });
    await keyboard(null);
    await frames(5);
    assert.equal(await page.evaluate(() => window.intentCalls), 1);
    assert.equal(await page.locator('.compose-beads i.left').count(), 2);
    assert.equal(await chat.inputValue(), '');

    const reach = async mode => {
        await page.evaluate(mode => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            const reached = () => mode === 'core' ? s.snapshot.activeCoreChat : s.snapshot.activeDonation;
            for (let i=0; i<4200 && !reached(); i++) s.fixedUpdate();
            if (!reached()) throw Error(mode);
        },mode);
        await button('채팅 입력 열기').tap();
        await chat.fill('조심해서 가요');
        await inspect(mode);
        await keyboard(null);
        await button('채팅 입력 접기').tap();
        await frames(4);
    };
    await reach('core');
    await shot('mobile-pinned');
    await page.locator('[data-action=delete]').tap();
    await reach('gift');
    await page.locator('[data-action=accept]').tap();
    await button('채팅 입력 열기').tap();
    assert.equal(await chat.inputValue(), '조심해서 가요');
    await button('자유 채팅 전송').tap();
    await frames(6);
    assert.equal(await page.evaluate(() => window.intentCalls), 2);
    assert.equal(await page.locator('.compose-beads i.left').count(), 1);
    assert.equal(requests.filter(url => url.endsWith('/api')).length, 0);
    console.log('모바일 초기 배율, 지연 로드, 한글 확정과 터치 전송, 화면 키보드 4단계 × 16개 배치 검증 완료', target);
}, { page: { reducedMotion: 'reduce', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 } });
