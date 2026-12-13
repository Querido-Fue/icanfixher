import { chromium } from 'playwright-core';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// 빈 브라우저에 로컬 제작 코드만 주입합니다. 외부 이미지, 폰트, 네트워크가 필요하지 않습니다.
const base = new URL('./', import.meta.url);
const apply = process.argv.includes('--apply');
const target = new URL(apply ? '../../project/asset/image/aero_live/wallpaper/' : '../../evaluation/artifacts/aero-lab/art/', base);
await mkdir(target, { recursive: true });
const browser = await chromium.launch({
    channel: process.env.AERO_BROWSER || 'chrome', headless: true,
    args: ['--enable-gpu', '--disable-background-networking']
});
try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.abort());
    page.on('console', msg => console.log(msg.text()));
    page.on('pageerror', error => console.error(error.message));
    for (const name of ['capture_gl.js', 'coast.js']) {
        await page.addScriptTag({ content: await readFile(new URL(name, base), 'utf8') });
    }
    const shaders = {};
    for (const name of ['clouds', 'water', 'normal']) shaders[name] = await readFile(new URL(name + '.glsl', base), 'utf8');
    await page.evaluate(async ({ source, scale }) => {
        window.outputs = await renderCoast(source, scale);
    }, { source: shaders, scale: process.argv.includes('--fast') && !apply ? 1 : 2 });
    const captures = await page.evaluate(() => Object.keys(window.outputs));
    for (const name of captures) {
        const uri = await page.evaluate(key => window.outputs[key].toDataURL('image/png'), name);
        if (!uri.startsWith('data:image/png;base64,')) throw new Error('캡처에 실패했습니다 ' + name);
        const path = new URL(name + '.png', target);
        await writeFile(path, Buffer.from(uri.split(',')[1], 'base64'));
        console.log(fileURLToPath(path));
    }
} finally {
    await browser.close();
}
