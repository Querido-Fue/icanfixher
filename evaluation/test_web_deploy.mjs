import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFile, readdir } from 'node:fs/promises';
import worker, { GAME_ORIGIN, GAME_PATH } from '../deploy/worker.mjs';

const game = GAME_ORIGIN + GAME_PATH;
const staticEnv = {
    ASSETS: { fetch: (request) => Response.json({ url: request.url, method: request.method }) }
};
const settings = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url)));

test('기존 게임의 두 경로와 서비스 바인딩만 사용한다', () => {
    assert.equal(settings.name, 'icanfixher-game');
    assert.deepEqual(settings.routes.map(route => route.pattern), ['jukchang.com/game/icanfixher', 'jukchang.com/game/icanfixher/*']);
    assert.equal(settings.workers_dev, false);
    assert.equal(settings.preview_urls, false);
    assert.equal(settings.assets.html_handling, 'none');
    assert.equal(settings.assets.not_found_handling, 'none');
    assert.deepEqual(settings.services, [{ binding: 'AERO_API', service: 'nhn-aero-live-api' }]);
});

test('루트 정규화, 쿼리 유지, 홈페이지·별도 작품과의 경계', async () => {
    const redirect = await worker.fetch(new Request(game + '?lang=ko'), staticEnv);
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), game + '/?lang=ko');
    const index = await worker.fetch(new Request(game + '/?lang=ko'), staticEnv);
    assert.equal((await index.json()).url, game + '/index.html?lang=ko');
    const js = await worker.fetch(new Request(game + '/engine/script/main.js', { method: 'HEAD' }), staticEnv);
    assert.deepEqual(await js.json(), { url: game + '/engine/script/main.js', method: 'HEAD' });
    for (const path of ['/', '/game/www24/', '/game/icanfixher-more', '/v1/animal-chat']) {
        assert.equal((await worker.fetch(new Request(GAME_ORIGIN + path), staticEnv)).status, 404);
    }
    assert.equal((await worker.fetch(new Request(game + '/', { method: 'POST' }), staticEnv)).status, 405);
});

test('같은 출처의 JSON만 고정 API로 보낸다. 쿠키와 임의 헤더는 전달하지 않는다', async () => {
    let calls = 0;
    const env = { AERO_API: {
        async fetch(url, options) {
            calls++;
            assert.equal(url, 'https://api.jukchang.com/v1/aero-live');
            assert.equal(options.method, 'POST');
            assert.equal(options.redirect, 'manual');
            assert.deepEqual([...options.headers.keys()], ['cf-connecting-ip', 'content-type', 'x-game-session']);
            assert.equal(options.headers.get('x-game-session'), 'aero_local_contract_01');
            assert.equal(options.headers.get('cf-connecting-ip'), '192.0.2.8');
            assert.equal(await new Response(options.body).text(), '{}');
            return Response.json({ ok: false }, { status: 429 });
        }
    }};
    const send = (headers = {}, method = 'POST') => worker.fetch(new Request(game + '/api', {
        method, headers: {
            Origin: GAME_ORIGIN, 'Content-Type': 'application/json; charset=utf-8', Cookie: 'private',
            'CF-Connecting-IP': '192.0.2.8', 'X-Game-Session': 'aero_local_contract_01', ...headers
        }, body: method === 'POST' ? '{}' : undefined
    }), env);
    for (const origin of ['https://jukchang.com.example.org', 'null', '', 'http://jukchang.com', 'https://jukchang.com:8443']) {
        assert.equal((await send({ Origin: origin })).status, 403);
    }
    assert.equal((await send({ 'Sec-Fetch-Site': 'cross-site' })).status, 403);
    assert.equal((await send({}, 'GET')).status, 405);
    assert.equal((await send({ 'Content-Type': 'text/plain' })).status, 415);
    assert.equal((await send({ 'Content-Length': '26000' })).status, 413);
    assert.equal(calls, 0);
    assert.equal((await send()).status, 429);
    assert.equal(calls, 1);
});

test('배포본에 브라우저 파일과 라이선스만 있고 민감 파일과 기존 배경은 없다', async () => {
    const root = new URL('../dist' + GAME_PATH + '/', import.meta.url);
    const files = (await readdir(root, { recursive: true, withFileTypes: true })).filter(file => file.isFile());
    const manifest = JSON.parse(await readFile(new URL('build.json', root)));
    assert.equal(manifest.files + 1, files.length);
    assert.match(manifest.fingerprint, /^[a-f0-9]{64}$/);
    for (const entry of files) {
        assert.doesNotMatch(entry.name, /(?:api_key|\.env|\.dev\.vars|ocean_rings|\.exe|\.dll|\.dat|\.blend|\.psd|^package)/i);
    }
    const index = await readFile(new URL('index.html', root), 'utf8');
    assert.match(index, /<base href="\.\/engine\/">/);
    assert.match(index, /src="\.\/script\/main.js"/);
    const css = await readFile(new URL('engine/style.css', root), 'utf8');
    assert.match(css, /PretendardVariable/);
    assert.ok((await readFile(new URL('asset/font/PretendardVariable.woff2', root))).length > 0);
});
