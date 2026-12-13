import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

// 59:2를 기본으로, 입력 중에는 48:828과 48:986의 세로 위치를 사용합니다.
await withGame(async ({ page, frames, shot, requests }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const field = page.locator('.aero-live-composer input');
    const pinned = page.locator('[data-action=core]');
    const trash = page.locator('[data-action=delete]');
    const read = fn => page.evaluate(fn);
    const advance = async event => {
        await page.evaluate(event => {
            const s = window.Game.systemHandler.sceneSystem.scene;
            const ready = () => event === 'comments' ? s.snapshot.elapsedSeconds >= 13
                : event === 'core' ? s.snapshot.activeCoreChat : s.snapshot.activeDonation;
            for (let i=0; i<5000 && !ready(); i++) s.fixedUpdate();
            if (!ready()) throw Error('이벤트에 도달하지 못했습니다 ' + event);
        }, event);
        await frames(6);
    };
    const rect = async (selector, ...expected) => {
        const b = await page.locator(selector).boundingBox();
        assert.ok(b, selector);
        const current = [b.x, b.y, b.width, b.height];
        assert.ok(expected.every((v,i) => Math.abs(current[i] - v) <= .3),
            JSON.stringify({ selector, expected, current }));
    };
    const icon = async (selector, pseudo, name, size) => {
        const data = await page.locator(selector).evaluate(async (el, pseudo) => {
            const style = getComputedStyle(el, pseudo);
            const src = style.backgroundImage.match(/^url\("(.+)"\)$/)?.[1];
            if (!src) return null;
            const img = new Image();
            img.src = src;
            await img.decode();
            return [new URL(src).pathname.split('/').pop(),
                Math.round(parseFloat(style.width)), Math.round(parseFloat(style.height)),
                img.naturalWidth, img.naturalHeight];
        }, pseudo);
        assert.deepEqual(data, [name + '.svg',size,size,size,size]);
    };

    await button('방송 시작').click();
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    await name.waitFor();
    await frames(25);
    await name.fill('여름파도');
    await name.press('Enter');
    const topic = page.locator('.aero-topic-row').first();
    await topic.waitFor();
    await read(() => {
        const s = window.Game.systemHandler.sceneSystem.scene;
        s.tutorialEnabled = false;
        s.aiService.generateChatBatch = async () => ({ chats: [] });
    });
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await topic.click();
    await advance('comments');
    await rect('#overlaylayerhost', 0, 0, 1920, 1080);
    await rect('.onair-pill', 1637, 51, 238, 54);
    await rect('.onair-progress', 1637, 115, 238, 7.23);
    await rect('.onair-subtitle', 453, 964, 1013, 77);
    await icon('.onair-label', '::before', 'live-dot', 10);
    await icon('.onair-audience', '::before', 'audience', 24);
    await icon('.aero-compose-open', '::before', 'bubble', 55);
    await icon('.aero-compose-open', '::after', 'send', 24);
    assert.equal(await page.locator('.compose-beads i.left').count(), 3);
    assert.equal(await field.isVisible(), false);
    assert.equal(await trash.isVisible(), false);
    assert.equal(await button('후원하기').count(), 0);
    assert.ok(await read(() => {
        const layer = document.querySelector('.aero-comments');
        const actor = document.querySelector('.aero-live-wallpaper + canvas');
        return Number(getComputedStyle(layer).zIndex) > Number(getComputedStyle(actor).zIndex)
            && getComputedStyle(layer).pointerEvents === 'none';
    }));
    const comment = await page.locator('.aero-comments span').last().elementHandle();
    const from = await comment.boundingBox();
    await frames(16);
    const to = await comment.boundingBox();
    assert.ok(to.x < from.x && to.y === from.y);
    await shot('wireframe-live');

    const metrics = button('방송 지표');
    await metrics.click();
    assert.equal(await page.locator('.onair-meter:visible').count(), 4);
    await button('채팅 기록').click();
    assert.equal(await metrics.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.getByRole('log').isVisible(), true);
    await page.keyboard.press('Escape');
    assert.equal(await button('채팅 기록').getAttribute('aria-expanded'), 'false');
    assert.equal(await read(() => document.activeElement.className), 'onair-history');
    await read(() => document.activeElement.blur());

    await advance('core');
    const subtitle = page.locator('.onair-subtitle p');
    const line = await read(() => window.Game.systemHandler.sceneSystem.scene.snapshot.currentBeat.heroText);
    assert.equal(await subtitle.textContent(), line.normalize('NFKC'));
    assert.equal(await pinned.getAttribute('aria-expanded'), 'false');
    assert.equal(await page.locator('[data-action=kick]:visible').count(), 0);
    await rect('[data-action=core]', 1250, 868, 603, 69);
    await rect('[data-action=delete]', 1517, 968, 69, 69);
    await icon('[data-action=delete]', null, 'delete', 69);
    const core = await pinned.textContent();
    assert.ok(!(await page.locator('.aero-comments').textContent()).includes(core));
    await shot('wireframe-core');
    await page.keyboard.press('Enter');
    await field.waitFor();
    await frames(3);
    await rect('.onair-subtitle', 453, 857, 1013, 77);
    await rect('.aero-compose-field', 669.5, 963.5, 581, 55);
    await rect('[data-action=core]', 1287, 729, 603, 69);
    await rect('[data-action=delete]', 1517, 968, 69, 69);
    await icon('.aero-compose-send', '::after', 'send', 24);
    await field.fill('천천히 해도 괜찮아요');
    await shot('wireframe-typing');
    await field.press('Escape');
    await frames(4);
    assert.equal(await field.isVisible(), false);
    await rect('[data-action=core]', 1250, 868, 603, 69);
    await trash.click();
    await frames(4);
    assert.equal(await read(() => window.Game.systemHandler.sceneSystem.scene.snapshot.stats.coreChatsDeleted), 1);
    assert.equal(await trash.isVisible(), false);
    assert.equal(await pinned.isVisible(), false);
    assert.ok(!(await page.locator('.aero-scroll').textContent()).includes(core));
    await button('채팅 입력 열기').click();
    assert.equal(await field.inputValue(), '천천히 해도 괜찮아요');
    await field.fill('');
    await field.press('Escape');

    await advance('gift');
    await frames(16);
    await rect('.onair-gift-image', 135.86, 166, 285.85, 214.39);
    assert.equal(await page.locator('img.onair-gift-image:visible').count(), 1);
    assert.equal(await page.locator('.onair-response:enabled').count(), 6);
    assert.ok((await page.locator('.onair-donation b').textContent()).endsWith('원'));
    await shot('wireframe-donation');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    await frames(6);
    assert.equal(await page.locator('canvas.onair-gift-image:visible').count(), 1);
    assert.equal(await page.locator('.aero-comments.still:visible').count(), 1);
    await shot('wireframe-phone');
    await page.locator('[data-action=accept]').click();
    await frames(6);
    assert.equal(await page.locator('.onair-donation').isVisible(), false);
    assert.equal(requests.filter(url => url.endsWith('/api')).length, 0);
    console.log('Wireframe ver3 좌표와 SVG 5종, 가로 댓글, 고정 휴지통, 입력 전환, 후원 검증 완료', target);
}, { page: { reducedMotion: 'reduce' } });
