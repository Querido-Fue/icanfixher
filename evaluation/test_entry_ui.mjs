import assert from 'node:assert/strict';
import { withGame, target } from './game_browser.mjs';

await withGame(async ({ page, frames, shot }) => {
    const action = name => page.getByRole('button', { name, exact: true });
    const name = page.getByRole('textbox', { name: '플레이어 닉네임' });
    const sheet = page.locator('.aero-topic-sheet');
    const rows = sheet.locator('.aero-topic-row');
    const mode = () => page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.mode);
    const verifyBoxes = async () => {
        const { boxes, clipped, bounds, preview } = await page.evaluate(() => {
            const rect = el => el.getBoundingClientRect().toJSON();
            const rows = [...document.querySelectorAll('.aero-topic-row')];
            const content = [...document.querySelectorAll('.aero-topic-copy, .aero-topic-copy span, .aero-topic-row')];
            return {
                clipped: content.filter(node => node.scrollWidth > node.clientWidth + 2
                    || node.scrollHeight > node.clientHeight + 2).map(node => node.textContent),
                bounds: [innerWidth, innerHeight],
                boxes: rows.map(rect),
                preview: rect(document.querySelector('.aero-topic-preview .aero-topic-sprite'))
            };
        });
        assert.equal(boxes.length, 5);
        assert.deepEqual(clipped, [], '목록이 잘립니다 ' + bounds);
        const [w,h] = bounds;
        for (const [index, box] of boxes.entries()) {
            assert.ok(box.left >= -1 && box.top >= -1 && box.right <= w+1 && box.bottom <= h+1, JSON.stringify(box));
            if (index) assert.ok(boxes[index-1].bottom < box.top);
            assert.ok(preview.bottom < box.top || preview.left > box.right || preview.top > box.bottom,
                '미리보기와 버튼이 겹칩니다 ' + JSON.stringify({ bounds, preview, box }));
        }
    };

    await action('방송 시작').click();
    await name.waitFor();
    await frames(28);
    assert.ok(await name.evaluate(node => node === document.activeElement));
    await shot('player-name');
    await name.fill('가');
    await name.press('Enter');
    assert.equal(await name.getAttribute('aria-invalid'), 'true');
    assert.match(await page.locator('#aero-name-help').textContent(), /2자 이상/);
    await name.fill('하늘!');
    assert.equal(await name.getAttribute('aria-invalid'), 'false');
    await action('닉네임 확정').click();
    assert.match(await page.locator('#aero-name-help').textContent(), /밑줄/);
    await name.fill('아침바다');
    await name.evaluate(input => {
        input.dispatchEvent(new CompositionEvent('compositionstart', { bubbles: true }));
        input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true, isComposing: true }));
        input.dispatchEvent(new CompositionEvent('compositionend', { bubbles: true }));
        input.form.requestSubmit();
    });
    await frames(3);
    assert.equal(await mode(), 'nickname');
    await name.press('Enter');
    await rows.first().waitFor();
    await frames(8);
    await shot('choose-topic');
    for (let i = 0; i < 5; i++) {
        await rows.nth(i).hover();
        await frames(3);
        assert.ok(await rows.nth(i).evaluate(row => row.classList.contains('current')));
        await verifyBoxes();
    }
    await page.keyboard.press('Home');
    await page.keyboard.press('ArrowDown');
    assert.ok(await rows.nth(1).evaluate(row => document.activeElement === row));
    await action('닉네임 변경').click();
    assert.equal(await name.inputValue(), '아침바다');
    await name.fill('하늘아래열여섯자로정한방송닉네임_');
    await action('닉네임 확정').click();

    for (const [width, height] of [[1920,1080],[1024,768],[844,390],[640,360],[390,844],[360,640],[768,1024]]) {
        await page.setViewportSize({ width, height });
        await frames(10);
        await verifyBoxes();
        if (width === 390) await shot('topics-mobile');
    }
    await page.setViewportSize({ width: 1280, height: 720 });
    await frames(10);
    await action('닉네임 변경').click();
    await action('방송실로').click();
    await action('방송 시작').waitFor();
    await frames(24);
    assert.equal(await page.locator('.aero-entry').count(), 0);
    await action('방송 시작').click();
    await name.waitFor();
    await frames(24);
    await name.fill('새벽하늘');
    await name.press('Enter');
    await rows.first().waitFor();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await frames(4);
    assert.equal(await mode(), 'live');
    assert.equal(await page.evaluate(() => window.Game.systemHandler.sceneSystem.scene.snapshot.topic.id), 'issue');
    assert.equal(await page.locator('.aero-entry:visible').count(), 0);
    console.log('닉네임과 한글 조합, 다섯 주제, 8개 뷰포트, 방송실 복귀와 재진입 검증 완료', target);
}, { page: { reducedMotion: 'reduce' } });
