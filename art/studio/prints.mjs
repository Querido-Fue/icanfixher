import { chromium } from 'playwright-core';
import { readFile, mkdir, writeFile } from 'node:fs/promises';

const directory = new URL('../../evaluation/artifacts/aero-lab/studio/prints/', import.meta.url);
await mkdir(directory, { recursive: true });
const browser = await chromium.launch({ channel: process.env.AERO_BROWSER || 'chrome', headless: true });
try {
    const page = await browser.newPage();
    await page.route('**/*', route => route.abort());
    const font = await readFile(new URL('../../project/asset/font/PretendardVariable.woff2', import.meta.url));
    const keys = JSON.parse(await readFile(new URL('./keycaps.json', import.meta.url), 'utf8'));
    await page.evaluate(rows => { window.keys = rows; }, keys);
    await page.evaluate(async font => {
        document.fonts.add(await new FontFace('Aero', 'url(data:font/woff2;base64,' + font + ')', { weight: '100 900' }).load());
    }, font.toString('base64'));
    await page.addScriptTag({ content: await readFile(new URL('./stationery.js', import.meta.url), 'utf8') });
    const sheets = await page.evaluate(() => Object.keys(window.plates));
    for (const key of sheets) {
        const url = await page.evaluate(key => window.plates[key]().toDataURL('image/png'), key);
        if (!url.startsWith('data:image/png;base64,')) throw new Error('캡처 실패 ' + key);
        await writeFile(new URL(key + '.png', directory), Buffer.from(url.split(',')[1], 'base64'));
        console.log(key);
    }
} finally {
    await browser.close();
}
