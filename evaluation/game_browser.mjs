/** 실제 게임 문서와 미디어를 사용합니다. 방송 API만 오프라인 응답으로 대체합니다. */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { GAME_ORIGIN, GAME_PATH } from '../deploy/worker.mjs';

export const online = process.argv.includes('--production');
export const source = !online && process.argv.includes('--source');
export const base = new URL(GAME_PATH + '/', GAME_ORIGIN);
export const target = online ? base.href : source ? 'project' : 'dist';
const root = new URL(source ? '../project/' : '../dist' + GAME_PATH + '/', import.meta.url);
const captures = new URL('./artifacts/aero-lab/' + (online ? 'production/' : 'local/'), import.meta.url);
export const width = Number(process.env.AERO_WIDTH || 1280);
export const height = Number(process.env.AERO_HEIGHT || 720);

async function serve(route) {
    const request = route.request();
    const url = new URL(request.url());
    if (!url.href.startsWith(base.href)) return route.abort();
    const name = url.pathname.slice(base.pathname.length) || 'index.html';
    if (name === 'api') return route.fulfill({ json: { ok: false, error: 'offline' } });
    const local = new URL(name, root);
    assert.ok(local.href.startsWith(root.href));
    if (name.endsWith('.webm')) {
        const bytes = await readFile(local);
        const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers().range || '');
        const start = range ? Number(range[1]) : 0;
        const end = range?.[2] ? Math.min(+range[2], bytes.length-1) : bytes.length-1;
        const headers = { 'Accept-Ranges': 'bytes' };
        if (range) headers['Content-Range'] = 'bytes ' + start + '-' + end + '/' + bytes.length;
        return route.fulfill({ status: range ? 206 : 200, headers, contentType: 'video/webm', body: bytes.subarray(start, end+1) });
    }
    return route.fulfill({
        path: fileURLToPath(local),
        contentType: /\.m?js$/.test(name) ? 'text/javascript;charset=utf-8' : undefined
    });
}

export async function withGame(run, options = {}) {
    await mkdir(captures, { recursive: true });
    const browser = await chromium.launch({
        channel: process.env.AERO_BROWSER || 'chrome', headless: true,
        args: ['--enable-gpu', '--disable-background-networking', ...(options.args || [])]
    });
    try {
        const page = await browser.newPage({ viewport: { width, height }, locale: 'ko-KR', serviceWorkers: 'block', ...options.page });
        const errors = [];
        const requests = [];
        const shot = async name => page.screenshot({ path: fileURLToPath(new URL(name + '.png', captures)) });
        const frames = count => page.evaluate(async n => {
            for (let i = 0; i < n; i++) await new Promise(resolve => requestAnimationFrame(resolve));
        }, count);
        page.on('pageerror', error => errors.push(error.stack || error.message));
        page.on('request', req => requests.push(req.url()));
        page.on('requestfailed', req => {
            if (!req.url().startsWith(base.href)) return;
            // Chromium은 이동 영상 탐색과 씬 정리 시 이전 구간 요청을 취소합니다.
            if (req.resourceType() === 'media' && req.failure()?.errorText === 'net::ERR_ABORTED') return;
            errors.push([req.url(), req.failure()?.errorText]);
        });
        page.on('console', msg => {
            if (msg.location().url.startsWith('https://static.cloudflareinsights.com/')) return;
            if (['error', 'warning'].includes(msg.type())) console.log(msg.type(), msg.location().url.split('?')[0], msg.text().slice(0, 300));
            if (msg.type() === 'error') errors.push(msg.text().slice(0, 300));
        });
        page.on('response', response => {
            if (response.status() >= 400) errors.push(response.status() + ' ' + response.url());
        });
        await page.route(online ? new URL('api', base).href : '**/*', serve);
        try {
            if (options.before) await options.before(page);
            await page.goto(base.href);
            await page.waitForFunction(() => window.Game?.systemHandler?.sceneSystem.scene?.room);
            await page.getByRole('button', { name: '방송 시작' }).waitFor();
            await frames(25);
            await run({ page, frames, shot, requests, errors });
            assert.deepEqual(errors, []);
        } catch (error) {
            console.error(errors);
            await shot('failed');
            throw error;
        }
    } finally {
        await browser.close();
    }
}
