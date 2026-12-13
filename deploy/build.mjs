import { copyFile, lstat, mkdir, readFile, readdir, realpath, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GAME_PATH } from './worker.mjs';
import { AERO_LIVE_SCENE_CONSTANTS as live } from '../project/engine/script/data/scene/aero_live/aero_live_scene_constants.js';
import { TITLE_SCENE_CONSTANTS as studio } from '../project/engine/script/data/scene/title/title_scene_constants.js';

const root = path.resolve(fileURLToPath(new URL('../', import.meta.url)));
const source = path.join(root, 'project');
const output = path.join(root, 'dist');
const destination = path.join(output, GAME_PATH);
const publicAssets = new Set(['asset/icon/logo.ico', 'asset/font/PretendardVariable.woff2']);

/** 타이틀과 방송 상수에서 참조한 에셋만 배포합니다. 작업 시안, 실행 파일, 세이브는 포함하지 않습니다. */
function collectPaths(value) {
    if (typeof value === 'string' && value.startsWith('../asset/')) {
        publicAssets.add(value.slice(3));
    } else if (value && typeof value === 'object') {
        for (const child of Object.values(value)) collectPaths(child);
    }
}
collectPaths(live.ASSET);
collectPaths(studio);

/** 배포 디렉터리 밖으로 이어지는 링크와 자격 증명은 파일 수집 시점에 차단합니다. */
async function collect(directory, extensions, files) {
    const location = path.join(source, directory);
    if ((await lstat(location)).isSymbolicLink()) throw new Error('배포 링크 금지 ' + directory);
    for (const entry of await readdir(location, { withFileTypes: true })) {
        const relative = directory + '/' + entry.name;
        if (entry.isSymbolicLink()) throw new Error('배포 링크 금지 ' + relative);
        if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
        if (relative === 'engine/vendor/three-r160') continue;
        if (entry.isDirectory()) await collect(relative, extensions, files);
        else if (entry.isFile() && extensions.has(path.extname(entry.name))) files.add(relative);
    }
}

const files = new Set(['index.html', ...publicAssets]);
await collect('engine', new Set(['.html', '.css', '.js', '.mjs']), files);
await collect('license', new Set(['.txt']), files);

const hashes = {};
const sourceRoot = await realpath(source);
let total = 0;
for (const name of [...files].sort()) {
    const file = path.resolve(source, name);
    if (!file.startsWith(source + path.sep) || path.normalize(name).replaceAll('\\', '/') !== name
        || /(?:api_key|\.dev\.vars|\.env|ocean_rings|\.pem$)/i.test(name)
        || (name.startsWith('asset/') && !/\.(?:png|webp|jpg|svg|gif|woff2|ico|webm|mp4|bin)$/.test(name))) {
        throw new Error('배포할 수 없는 경로 ' + name);
    }
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink() || !(await realpath(file)).startsWith(sourceRoot + path.sep)) {
        throw new Error('유효한 배포 파일이 아닙니다 ' + name);
    }
    if (!info.size || info.size > 25 * 1024 * 1024) throw new Error('배포 파일 크기 오류 ' + name);
    total += info.size;
    hashes[name] = createHash('sha256').update(await readFile(file)).digest('hex');
}

// 검사 완료 후 이 빌드가 소유하는 dist 바로 아래만 비웁니다. 링크를 따라가지 않습니다.
await mkdir(output, { recursive: true });
if (path.dirname(output) !== root || path.basename(output) !== 'dist'
    || (await lstat(output)).isSymbolicLink() || await realpath(output) !== path.join(await realpath(root), 'dist')) {
    throw new Error('안전하지 않은 출력 경로');
}
for (const entry of await readdir(output, { withFileTypes: true })) {
    const child = path.resolve(output, entry.name);
    if (path.dirname(child) !== output || entry.isSymbolicLink() || !['game', '_headers'].includes(entry.name)) {
        throw new Error('알 수 없는 dist 항목 ' + entry.name);
    }
    await rm(child, { recursive: true, force: true });
}
for (const name of files) {
    const target = path.join(destination, name);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(path.join(source, name), target);
}
let revision = 'local';
try {
    revision = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
} catch { /* Git 메타데이터 없이도 로컬 빌드가 가능합니다. */ }
const version = { revision, fingerprint: createHash('sha256').update(JSON.stringify(hashes)).digest('hex'), files: files.size };
await writeFile(path.join(destination, 'build.json'), JSON.stringify(version) + '\n');
await writeFile(path.join(output, '_headers'), GAME_PATH + `/*
  Cache-Control: public, max-age=0, must-revalidate
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
`);
console.log(`게임 빌드 ${revision}, ${files.size}개 파일, ${(total / 1048576).toFixed(2)} MiB, ${GAME_PATH}/`);
