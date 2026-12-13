import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { GAME_ORIGIN, GAME_PATH } from '../deploy/worker.mjs';

const online = process.argv.includes('--production');
const base = new URL(GAME_PATH + '/', GAME_ORIGIN);
const root = new URL('../dist' + GAME_PATH + '/', import.meta.url);
const captures = new URL('./artifacts/aero-lab/' + (online ? 'production/' : 'local/'), import.meta.url);
const width = Number(process.env.AERO_WIDTH || 1280);
const height = Number(process.env.AERO_HEIGHT || 720);
await mkdir(captures, { recursive: true });

const browser = await chromium.launch({
    channel: process.env.AERO_BROWSER || 'chrome', headless: true,
    args: ['--enable-gpu', '--disable-background-networking']
});
try {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'ko-KR', serviceWorkers: 'block' });
    const errors = [];
    const screenshot = async name => page.screenshot({ path: fileURLToPath(new URL(name + '.png', captures)) });
    page.on('pageerror', error => errors.push(error.stack || error.message));
    page.on('requestfailed', req => {
        if (req.url().startsWith(base.href)) errors.push([req.url(), req.failure()?.errorText]);
    });
    page.on('console', msg => {
        if (['error', 'warning'].includes(msg.type())) console.log(msg.type(), msg.location().url.split('?')[0], msg.text().slice(0, 300));
        if (msg.location().url.startsWith('https://static.cloudflareinsights.com/')) return;
        if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
    });
    page.on('response', response => {
        if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
    });
    // 공개 사이트에서는 정적 파일을 직접 받고 API 호출만 대체합니다.
    await page.route(online ? new URL('api', base).href : '**/*', async route => {
        const url = new URL(route.request().url());
        if (!url.href.startsWith(base.href)) return route.abort();
        const name = url.pathname.slice(base.pathname.length) || 'index.html';
        if (name === 'api') return route.fulfill({ json: { ok: false, error: 'offline' } });
        const local = new URL(name, root);
        assert.ok(local.href.startsWith(root.href));
        await route.fulfill({
            path: fileURLToPath(local),
            contentType: /\.m?js$/.test(name) ? 'text/javascript;charset=utf-8' : undefined
        });
    });
    const status = () => page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.renderer.getWallpaperEffectStatus());
    const frames = count => page.evaluate(async n => {
        for (let i = 0; i < n; i++) await new Promise(resolve => requestAnimationFrame(resolve));
    }, count);
    try {
        await page.goto(base.href);
        await page.waitForFunction(() => window.Game?.systemHandler.sceneSystem.scene.room);
        await frames(30);
        await screenshot('studio');
        await page.getByRole('button', { name: /방송 시작/ }).click();
        await page.getByRole('textbox', { name: '플레이어 닉네임' }).waitFor();
        await page.waitForFunction(() => window.Game.systemHandler.sceneSystem.scene?.renderer?.getWallpaperEffectStatus().ready);
        await frames(25);
        await screenshot('nickname');
        const first = await status();
        assert.equal(first.mode, 'full', JSON.stringify(first.shaders));
        assert.equal(first.lastGlError, 0);
        assert.deepEqual(first.passes.lastOrder, first.passes.expectedOrder);
        assert.equal(first.assets.length, 4);
        assert.ok(first.assets.every(asset => asset.ready && asset.src.includes('/summer_')));
        await page.mouse.move(width * .07, height * .65);
        await frames(2);
        await page.mouse.move(width * .235, height * .67, { steps: 14 });
        await page.mouse.click(width * .235, height * .67);
        await frames(6);
        await screenshot('ripples');
        const after = await status();
        console.log('파문', { mode: after.mode, webgl: after.webglVersion, frames: after.simulation.frameCount,
            movements: after.metrics.pointerMoves, clicks: after.metrics.clicks });
        assert.ok(after.metrics.pointerMoves > first.metrics.pointerMoves);
        assert.equal(after.metrics.clicks, first.metrics.clicks + 1);
        assert.deepEqual(after.metrics.resourceAllocations, first.metrics.resourceAllocations);
        assert.equal(after.lastGlError, 0);
        assert.deepEqual(errors, []);
        console.log('게임 화면 검증 완료', online ? base.href : 'dist', width, height);
    } catch (error) {
        console.error(errors);
        await screenshot('failed');
        throw error;
    }
} finally {
    await browser.close();
}
