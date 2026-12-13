import assert from 'node:assert/strict';
import { withGame, online } from './game_browser.mjs';

if (online) throw new Error('영상 대체 동작은 로컬 빌드에서 검사합니다.');

await withGame(async ({ page, frames, requests, shot }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const rect = () => page.locator('.studio-view').boundingBox();
    const visiblePoster = () => page.locator('.studio-photo:visible').evaluate(image => [
        image.src.split('/').pop(), image.complete && image.naturalWidth > 0
    ]);
    // WebGL 컨텍스트가 끊겨도 모니터는 렌더한 배경을 유지합니다.
    const lost = await page.evaluate(() => {
        const gl = window.Game.systemHandler.sceneSystem.scene.room.surface.gl;
        window.recovery = gl?.getExtension('WEBGL_lose_context');
        if (!window.recovery) return false;
        window.recovery.loseContext();
        return true;
    });
    if (lost) {
        await page.locator('.studio-screen').waitFor({ state: 'hidden' });
        assert.deepEqual(await visiblePoster(), ['overview.webp', true]);
        await frames(5);
        await page.evaluate(() => window.recovery.restoreContext());
        await page.locator('.studio-screen').waitFor();
        assert.equal(await page.evaluate(() =>
            window.Game.systemHandler.sceneSystem.scene.room.surface.pass.getStatus().mode), 'full');
    }
    const original = await rect();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await frames(2);
    assert.deepEqual(await rect(), original);
    await page.locator('.studio-detail:visible').waitFor();
    assert.deepEqual(await visiblePoster(), ['shelf.webp', true]);
    assert.deepEqual(await rect(), original);
    await shot('studio-mobile-guide');
    await page.keyboard.press('Escape');
    await page.locator('.studio-menu:visible').waitFor();
    assert.deepEqual(await rect(), original);
    assert.deepEqual(await visiblePoster(), ['overview.webp', true]);
    await button('게임 종료').tap();
    await button('머무르기').waitFor();
    assert.deepEqual(await visiblePoster(), ['door.webp', true]);
    await button('머무르기').tap();
    await button('방송 시작').tap();
    await page.getByRole('textbox', { name: '플레이어 닉네임' }).waitFor();
    assert.ok(requests.every(url => !url.endsWith('.webm')));
    assert.equal(await page.locator('.studio-title').count(), 0);
    console.log('타이틀 정지 화면 대체, 터치와 키보드, 세로 좌표 검증 완료', { contextRestored: lost });
}, {
    page: { viewport: { width: 390, height: 844 }, hasTouch: true },
    before: async page => {
        await page.addInitScript(() => { HTMLVideoElement.prototype.canPlayType = () => ''; });
        await page.route('**/shelf.webp', async route => {
            await new Promise(resolve => setTimeout(resolve, 380));
            await route.fallback();
        });
    }
});
