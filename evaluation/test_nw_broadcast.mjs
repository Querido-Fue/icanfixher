import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

// NW.js 전용 검사. 검증된 빌드와 엔진 실행에 필요한 파일만 임시 폴더에 복사합니다.
const root = path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const project = path.join(root,'project');
const build = path.join(root,'dist','game','icanfixher');
const base = path.join(root,'evaluation','artifacts','aero-lab','desktop');
const envKeys = new Set(['systemroot','windir','temp','tmp','localappdata','appdata','userprofile',
    'path','pathext','comspec','processor_architecture','number_of_processors','homedrive','homepath']);
const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => envKeys.has(name.toLowerCase())));
env.AERO_LIVE_NW_SMOKE = '1';
assert.ok(fs.existsSync(path.join(project,'engine.exe')), 'Windows용 NW.js 실행 파일이 필요합니다.');
assert.ok(fs.existsSync(path.join(build,'build.json')), '먼저 npm run build를 실행하세요.');
fs.mkdirSync(base, { recursive: true });
assert.equal(fs.realpathSync(base), path.join(fs.realpathSync(root),'evaluation','artifacts','aero-lab','desktop'));
const temp = fs.mkdtempSync(path.join(base,'check-'));
const profile = path.join(temp, 'profile');
const runtime = path.join(temp, 'app');
const report = path.join(temp,'report.json');

// 이 함수는 숨겨 둔 새 테스트 창에서만 실행됩니다. 실제 게임과 저장 데이터에는 주입하지 않습니다.
async function checkDesktop(file) {
    const fs = nw.require('node:fs');
    const state = { engine: nw.process.versions.nw, steps: [], errors: [] };
    const record = step => {
        if (step) state.steps.push(step);
        fs.writeFileSync(file, JSON.stringify(state));
    };
    const check = (value, message) => { if (!value) throw Error(message); };
    const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const scene = () => window.Game?.systemHandler.sceneSystem.scene;
    const ready = () => window.Game?.systemHandler.sceneSystem.transitionPhase === 'idle';
    const visible = selector => {
        const el = document.querySelector(selector);
        return el?.offsetWidth && !el.disabled && getComputedStyle(el).visibility !== 'hidden' ? el : null;
    };
    const until = async (predicate, label) => {
        const start = performance.now();
        for (;;) {
            const value = predicate();
            if (value) return value;
            if (performance.now() - start > 12000) throw Error(label + ' 시간 초과 ' + document.querySelector('#loading-message')?.textContent);
            await pause(25);
        }
    };
    const element = selector => until(() => visible(selector), selector);
    try {
        record('boot');
        window.addEventListener('error', e => state.errors.push(e.message || 'error'));
        window.addEventListener('unhandledrejection', e => state.errors.push(String(e.reason)));
        const hidden = document.hidden;
        // 창 자체가 숨겨져 있으므로 엔진의 비활성 창 일시정지만 해제합니다.
        Object.defineProperty(document,'hidden',{ configurable: true, value: false });
        document.hasFocus = () => true;
        if (hidden) {
            window.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 16);
            window.cancelAnimationFrame = id => clearTimeout(id);
        }
        await until(() => ready() && scene()?.room, '방송실');
        const start = await element('[data-station=desk]');
        await pause(400);
        state.size = [innerWidth,innerHeight];
        state.stations = document.querySelectorAll('[data-station]').length;
        record('studio');
        start.click();
        const name = await element('#aero-player-name');
        await until(ready, '장면 전환');
        name.value = '새벽바다';
        name.dispatchEvent(new Event('input',{ bubbles:true }));
        name.form.requestSubmit();
        const topic = await element('.aero-topic-row');
        check(document.querySelectorAll('.aero-topic-row').length === 5, '주제 개수');
        record('topics');
        const s = scene();
        const wallpaper = s.renderer.getWallpaperEffectStatus();
        check(wallpaper.assets.length === 4 && wallpaper.assets.every(a => a.ready
            && a.src.includes('/wallpaper/summer_')), '여름 만 배경 4종');
        let submitted = '';
        s.aiService.generateChatBatch = async () => ({ chats: [] });
        s.aiService.classifyPlayerMessage = async context => {
            submitted = JSON.stringify(context);
            return {
                intent: 'praise', confidence: .9, source: 'local-qa',
                hero_reply: '{playerName}님 고마워요 ㅋㅋ', hero_expression: 'happy', reaction_chats: []
            };
        };
        topic.click();
        const open = await element('.aero-compose-open');
        await until(() => s.renderer.getHeroAssetStatus().activeVisual?.pose === 'controller','게임 포즈');
        check(s.renderer.getHeroAssetStatus().readyCount === 10, '표정 에셋 10종');
        const background = s.renderer.getLiveStageBackgroundAssetStatus();
        check(background.renderedThisFrame && background.src.endsWith('/studio/broadcast.webp'), '방송 배경');
        check(s.renderer.getWallpaperEffectStatus().paused, '방송 중 배경 연산 중지');
        for (let i = 0; i < 130 && s.snapshot.elapsedSeconds < 2; i++) s.fixedUpdate();
        await until(() => s.chatFeed.nodes.size >= 2, '초기 시청자 반응');
        check(s.snapshot.chats.filter(c => c.source === 'opening-aha').length === 1, '시작 채팅 수');
        check(s.snapshot.chats.some(c => c.source !== 'opening-aha'), '다음 일반 채팅');
        open.click();
        const chat = await element('.aero-live-composer input');
        chat.value = '새벽바다 응원하고 있어요';
        chat.dispatchEvent(new Event('input',{ bubbles:true }));
        chat.form.requestSubmit();
        await until(() => document.querySelectorAll('.compose-beads i.left').length === 2, '채팅 전송');
        check(!submitted.includes('새벽바다') && submitted.includes('{playerName}'), '실제 닉네임 마스킹');
        await until(() => s.controls.hud.line.textContent.includes('새벽바다님 고마워요 ㅋㅋ'), '한글 자모와 표시 이름');
        record('live');
        const advance = key => {
            for (let i=0; i<4500 && !s.snapshot[key]; i++) s.fixedUpdate();
            check(s.snapshot[key], key);
        };
        advance('activeCoreChat');
        const trash = await element('[data-action=delete]');
        const caption = await element('.onair-subtitle');
        check(trash.getBoundingClientRect().left > caption.getBoundingClientRect().right, '휴지통은 자막 오른쪽');
        trash.click();
        await until(() => s.snapshot.stats.coreChatsDeleted === 1, '삭제');
        record('delete');
        advance('activeDonation');
        const accept = await element('[data-action=accept]');
        check(document.querySelectorAll('.onair-response:enabled').length === 6, '후원 반응');
        accept.click();
        await until(() => !s.snapshot.activeDonation, '후원 처리');
        record('gift');
        (await element('[data-action=end]')).click();
        const confirm = await element('[data-action=confirm]');
        const elapsed = s.snapshot.elapsedSeconds;
        await pause(250);
        check(s.snapshot.elapsedSeconds === elapsed, '방송 종료 확인 중 시간 정지');
        confirm.click();
        await element('.aero-report');
        check(s.snapshot.endType === 'early', '종료 유형');
        check(!window.Game.lastFrameErrorSignature, '엔진 프레임 오류');
        state.ok = !state.errors.length;
        record('result');
    } catch (e) {
        state.errors.push(e.stack || String(e));
        record('failed');
    } finally {
        nw.App.quit();
    }
}

function stage() {
    fs.cpSync(build,runtime,{ recursive:true, filter: src => {
        assert.ok(!fs.lstatSync(src).isSymbolicLink(), '빌드 안의 링크를 따라가지 않습니다.');
        return true;
    } });
    for (const name of ['engine.exe','d3dcompiler_47.dll','dxcompiler.dll','dxil.dll','ffmpeg.dll','icudtl.dat',
        'libEGL.dll','libGLESv2.dll','node.dll','nw.dll','nw_100_percent.pak','nw_200_percent.pak','nw_elf.dll',
        'resources.pak','v8_context_snapshot.bin','vk_swiftshader.dll','vk_swiftshader_icd.json','vulkan-1.dll']) {
        fs.copyFileSync(path.join(project,name),path.join(runtime,name));
    }
    fs.mkdirSync(path.join(runtime,'locales'));
    for (const name of ['en-US.pak','ko.pak']) {
        fs.copyFileSync(path.join(project,'locales',name),path.join(runtime,'locales',name));
    }
    const manifest = JSON.parse(fs.readFileSync(path.join(project,'package.json'),'utf8'));
    manifest.name = 'icanfixher-ui-test';
    manifest.window = { show:false, frame:false, width:1280, height:720, show_in_taskbar:false };
    manifest.inject_js_start = 'desktop-check.js';
    fs.writeFileSync(path.join(runtime,'package.json'), JSON.stringify(manifest));
    fs.writeFileSync(path.join(runtime,manifest.inject_js_start),
        '(' + checkDesktop.toString() + ')(' + JSON.stringify(report) + ');');
}

try {
    stage();
    const child = spawn(path.join(runtime,'engine.exe'), [
        '--user-data-dir='+profile, '--disable-background-networking','--disable-background-timer-throttling',
        '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows','--disable-features=CalculateNativeWinOcclusion'
    ], { cwd: runtime, env, windowsHide:true, stdio:'ignore' });
    const timer = setTimeout(() => child.kill(), 42000);
    try {
        const [code] = await once(child,'exit');
        const result = JSON.parse(fs.readFileSync(report,'utf8'));
        assert.equal(code,0,JSON.stringify(result));
        assert.equal(result.ok,true,JSON.stringify(result));
        assert.equal(result.size[0],1280);
        assert.ok(Math.abs(result.size[1] - 720) <= 2, 'Windows 창 경계 보정 범위를 벗어납니다.');
        assert.equal(result.stations,3);
        assert.deepEqual(result.steps, ['boot','studio','topics','live','delete','gift','result']);
        console.log('NW.js', result.engine, result.size.join('×'),'방송실, 채팅, 즉시 삭제, 시청자 후원, 결과 검증 완료');
    } finally {
        clearTimeout(timer);
    }
} finally {
    assert.equal(fs.realpathSync(temp), temp);
    assert.equal(path.dirname(temp),fs.realpathSync(base));
    assert.match(path.basename(temp),/^check-[a-zA-Z0-9]{6}$/);
    // GPU 프로세스가 앱 폴더를 놓은 다음 생성한 테스트 복사본만 제거합니다.
    await delay(750);
    assert.equal(fs.realpathSync(temp),temp);
    await fs.promises.rm(temp,{ recursive:true, maxRetries:8, retryDelay:250 });
}
