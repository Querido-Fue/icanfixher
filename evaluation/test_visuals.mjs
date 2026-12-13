import assert from 'node:assert/strict';
import { withGame, target, width, height } from './game_browser.mjs';

const reduced = process.argv.includes('--reduced');
const deskOnly = process.argv.includes('--desk');
const probe = () => window.Game.systemHandler.sceneSystem.scene.room.surface.pass.getStatus();

await withGame(async ({ page, frames, shot, requests }) => {
    const button = name => page.getByRole('button', { name, exact: true });
    const view = await page.locator('.studio-view').boundingBox();
    const point = (x,y) => [view.x + x*view.width, view.y + y*view.height];
    const motion = async (id, back = false) => {
        if (reduced) return;
        await page.waitForFunction(({ id, back }) => {
            const m = window.Game.systemHandler.sceneSystem.scene?.room?.motion;
            return m && m.id === id && m.back === back && m.frame >= (back ? m.track.reverse + 10 : 12);
        }, { id, back }, { timeout: 5000 });
        const video = page.locator('.studio-movie:visible');
        assert.deepEqual(await video.evaluate(v => [v.videoWidth, v.videoHeight, v.muted]), [1920, 1080, true]);
        assert.equal(await page.locator('.studio-marker:visible, .studio-detail:visible').count(), 0);
        if (!back) await shot('camera-' + id);
    };
    const settled = id => page.waitForFunction(key => {
        const room = window.Game.systemHandler.sceneSystem.scene?.room;
        return room && !room.motion && room.shot === key;
    }, id);
    const noOverlays = async () => {
        const visibleInside = await page.evaluate(() => {
            const screen = document.querySelector('.studio-screen').getBoundingClientRect();
            const labels = document.querySelectorAll('.studio-marker, .studio-name, .studio-detail');
            return Array.from(labels).filter(label => {
                const r = label.getBoundingClientRect();
                return r.width && r.height && r.right > screen.left && r.left < screen.right
                    && r.bottom > screen.top && r.top < screen.bottom;
            }).map(label => label.textContent.trim());
        });
        assert.deepEqual(visibleInside, []);
        assert.equal(await page.locator('.studio-view').innerText(), '');
    };

    await page.waitForFunction(() => window.Game.systemHandler.sceneSystem.scene.room.surface.pass?.ready);
    await shot('studio');
    await noOverlays();
    const start = await page.evaluate(probe);
    assert.equal(start.mode, 'full');
    assert.equal(start.lastGlError, 0);
    if (!deskOnly) {
        await page.mouse.click(...point(.307, .301));
        await motion('shelf');
        await settled('shelf');
        await page.getByRole('heading', { name: '플레이 가이드' }).waitFor();
        await frames(18);
        await shot('shelf');
        await page.keyboard.press('Escape');
        await motion('shelf', true);
        await settled('overview');
        assert.equal(await button('플레이 가이드').evaluate(el => el === document.activeElement), true);
        await page.mouse.click(...point(.1645, .429));
        await motion('door');
        await settled('door');
        await frames(18);
        await shot('door');
        await button('게임 종료').click();
        await page.getByText('이제 이 탭을 닫아도 됩니다.').waitFor();
        await button('타이틀로 돌아가기').click();
        await motion('door', true);
        await settled('overview');
    }
    await page.mouse.move(...point(.485, .491));
    await frames(3);
    await page.mouse.move(...point(.691, .532), { steps: 12 });
    await frames(6);
    const hover = await page.evaluate(probe);
    assert.ok(hover.metrics.pointerMoves > start.metrics.pointerMoves);
    assert.deepEqual(hover.metrics.resourceAllocations, start.metrics.resourceAllocations);
    await noOverlays();
    await shot('monitor');
    console.log('방송실', { mode: hover.mode, movements: hover.metrics.pointerMoves, reduced });
    await page.mouse.click(...point(.691, .532));
    await motion('desk');
    if (!reduced) assert.equal((await page.evaluate(probe)).metrics.clicks, 1);
    else assert.equal(requests.some(url => url.endsWith('.webm')), false);
    await page.getByRole('textbox', { name: '플레이어 닉네임' }).waitFor();
    assert.equal(await page.locator('.studio-title').count(), 0);
    const status = () => page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.renderer.getWallpaperEffectStatus());
    await page.waitForFunction(() => window.Game.systemHandler.sceneSystem.scene?.renderer?.getWallpaperEffectStatus().ready);
    await frames(25);
    await shot('nickname');
    const first = await status();
    assert.equal(first.mode, 'full', JSON.stringify(first.shaders));
    assert.equal(first.lastGlError, 0);
    assert.deepEqual(first.passes.lastOrder, first.passes.expectedOrder);
    assert.equal(first.assets.length, 4);
    assert.ok(first.assets.every(asset => asset.ready && asset.src.includes('/summer_')));
    await page.mouse.move(...point(.07, .65));
    await frames(2);
    await page.mouse.move(...point(.218, .67), { steps: 14 });
    await page.mouse.click(...point(.218, .67));
    await frames(6);
    await shot('ripples');
    const after = await status();
    console.log('파문', { mode: after.mode, webgl: after.webglVersion, frames: after.simulation.frameCount,
        movements: after.metrics.pointerMoves, clicks: after.metrics.clicks });
    assert.ok(after.metrics.pointerMoves > first.metrics.pointerMoves);
    assert.equal(after.metrics.clicks, first.metrics.clicks + 1);
    assert.deepEqual(after.metrics.resourceAllocations, first.metrics.resourceAllocations);
    assert.equal(after.lastGlError, 0);
    console.log('게임 화면 검증 완료', target, width, height);
}, { page: { reducedMotion: reduced ? 'reduce' : 'no-preference' } });
