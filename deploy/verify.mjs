import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { GAME_ORIGIN, GAME_PATH } from './worker.mjs';

const root = new URL(GAME_PATH + '/', GAME_ORIGIN);
const output = new URL('../dist' + GAME_PATH + '/', import.meta.url);
const version = JSON.parse(await readFile(new URL('build.json', output)));
const request = (url, options) => fetch(url, { signal: AbortSignal.timeout(15000), ...options });

/** 배포 직후 네트워크 캐시에서 이전 에셋을 받는 경우 잠시 뒤 다시 확인합니다. */
async function check() {
    const redirect = await request(new URL(GAME_PATH, root), { redirect: 'manual' });
    assert.equal(redirect.status, 308);
    assert.equal(redirect.headers.get('location'), root.href);
    const current = await request(new URL('build.json?v=' + version.revision, root));
    assert.equal(current.status, 200);
    assert.deepEqual(await current.json(), version);
    const html = await request(root);
    assert.equal(html.status, 200);
    const document = await html.text();
    assert.match(document, /<base href="\.\/engine\/">/);
    assert.match(document, /src="\.\/script\/main.js"/);
    for (const file of [
        'engine/script/game_main.js', 'engine/script/scene/title/_studio_room.js', 'asset/image/title.png',
        'engine/script/scene/aero_live/_aero_live_wallpaper_effect_pass.js', 'engine/style.css',
        ...process.argv.slice(2)
    ]) {
        const url = new URL(file, root);
        assert.ok(url.href.startsWith(root.href));
        url.searchParams.set('v', version.revision);
        const result = await request(url);
        assert.equal(result.status, 200, file);
        const expected = await readFile(new URL(file, output));
        const actual = Buffer.from(await result.arrayBuffer());
        assert.ok(expected.equals(actual), file + ' 내용이 빌드와 다릅니다.');
    }
    for (const name of ['unavailable.png', 'asset/image/aero_live/wallpaper/ocean_rings_base.png']) {
        assert.equal((await request(new URL(name, root), { method: 'HEAD' })).status, 404);
    }
    const cast = 'asset/image/chara/';
    const poses = await readdir(new URL(cast, output));
    const verifyPose = async name => {
        const file = cast + name;
        const response = await request(new URL(file, root));
        assert.equal(response.status, 200, name);
        assert.ok((await readFile(new URL(file, output))).equals(Buffer.from(await response.arrayBuffer())), name);
    };
    for (let i = 0; i < poses.length; i += 3) await Promise.all(poses.slice(i, i + 3).map(verifyPose));
    console.log('공개 캐릭터 원본 일치', poses.length, '및 주제 선택 원화');
    // 계약 버전이 없는 요청은 모델을 호출하기 전에 API에서 거부해야 합니다.
    const contract = await request(new URL('api', root), {
        method: 'POST', body: '{}',
        headers: { Origin: GAME_ORIGIN, 'X-Game-Session': 'aero_deploy_check_01', 'Content-Type': 'application/json' }
    });
    assert.equal(contract.status, 400);
    assert.equal((await contract.json()).error.code, 'INVALID_VERSION');
    console.log(`공개 배포 확인 완료 ${root} ${version.revision} (${version.files}개 파일)`);
}

for (let attempt = 1; attempt <= 6; attempt++) {
    try { await check(); break; }
    catch (error) {
        if (attempt === 6) throw error;
        console.warn('전파 확인 중', error.message.slice(0, 180));
        await delay(3000);
    }
}
