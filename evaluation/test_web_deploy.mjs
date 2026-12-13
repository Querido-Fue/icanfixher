import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import worker, { GAME_ORIGIN, GAME_PATH } from '../deploy/worker.mjs';

const game = GAME_ORIGIN + GAME_PATH;
const staticEnv = {
    ASSETS: { fetch: (request) => Response.json({ url: request.url, method: request.method }) }
};
const settings = JSON.parse(await readFile(new URL('../wrangler.jsonc', import.meta.url)));

test('캐릭터 표정과 포즈 10종의 원본과 배포 파일이 개편 전과 일치한다', async () => {
    // 그래픽 개편을 시작한 89e56cd의 원본 PNG 바이트입니다.
    const original = {
        'v1.png': 'f81a23c07853d9066dcc95b93ff62db34438160099bfcc3650873ae1c7c652e7',
        'vang.png': 'bb8fc00d412c0cd20c6869562d8848f27ce50b63673e060a61bcc467e01adb53',
        'vang2.png': '7279ffbe32733da04a4accc8013c39cb802c78b297a34a9e8ca8e7d64be268e7',
        'vclose1.png': 'ca02b97db85ee18f230a8dfadb100e305d79884b4a5ade489292a17fab24892c',
        'vclose2.png': 'afcf8578db7f697914f405a01fe12b911907ddf98dcff325eb4f6a5f4051298e',
        'vctrl.png': '36d74a7d574e81eca02266aaafce25d328bd0e0f0ad31cffd5c963d9c12fa6b1',
        'vfru.png': 'ee37d620e8a010cfabf8b6db303bf14e837588aa2d1f8b8061cf60e7a4cbc0b3',
        'vhap.png': 'b49d76ad7a4b29dfa9b2e692c58661b64e6fc450f76c4ba0b5fce7b840339962',
        'vsad.png': '64eb0f414e2ebb995222d05d257da209d6b203044e83eb8888d7097713e4ec3a',
        'vsur.png': 'f19167a1d19f0bde5c737bf6f2fad4587c8734ac1c89d3286a624ca0ec718269'
    };
    for (const dir of ['../project', '../dist' + GAME_PATH]) {
        const folder = new URL(dir + '/asset/image/chara/', import.meta.url);
        const names = await readdir(folder);
        for (const [file, expected] of Object.entries(original)) {
            assert.ok(names.includes(file));
            const bytes = await readFile(new URL(file, folder));
            assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, file);
        }
    }
});

test('주제 아이콘과 캐릭터가 함께 있는 원화도 개편 전 바이트와 일치한다', async () => {
    for (const dir of ['../project', '../dist' + GAME_PATH]) {
        const bytes = await readFile(new URL(dir + '/asset/image/title.png', import.meta.url));
        assert.equal(createHash('sha256').update(bytes).digest('hex'),
            '6a12f61c83b12a67a5d192d761844064ee3f4f8b70bf3bb4ceddd769af7c5c0a');
    }
});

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
