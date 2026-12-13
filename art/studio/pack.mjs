/** Blender가 직접 렌더한 프레임을 정적 화면과 카메라 이동 영상으로 묶습니다. */
import { access, mkdir, readFile, writeFile, stat } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import assert from 'node:assert/strict';

const url = value => fileURLToPath(new URL(value, import.meta.url));
const frames = url('../../evaluation/artifacts/aero-lab/studio/');
const destination = url('../../project/asset/image/studio/');
const tracks = url('../../project/engine/script/data/scene/title/studio_tracks.mjs');
const mode = process.argv[2] || 'all';
const names = ['desk', 'shelf', 'door'];
const hold = 8;
const read = async (dir, name) => JSON.parse(await readFile(join(frames, dir, name + '.json'), 'utf8'));
const ffmpeg = args => {
    const result = spawnSync('ffmpeg', ['-y', '-v', 'error', ...args], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('미디어 인코딩 실패');
};
const report = async file => {
    const size = (await stat(file)).size;
    assert.ok(size > 4096 && size < 25*1024*1024, file);
    console.log(file, (size/1048576).toFixed(2) + ' MiB');
};
await mkdir(destination, { recursive: true });

async function project() {
    const overview = (await read('mapping', 'overview')).positions[0];
    const output = [
        '// art/studio/rig.py 카메라에서 투영한 왼쪽 위, 오른쪽 위, 오른쪽 아래, 왼쪽 아래 좌표입니다.',
        '// node art/studio/pack.mjs tracks 로 다시 만듭니다.',
        'export const STUDIO_TARGETS = Object.freeze(' + JSON.stringify(overview) + ');',
        'export const STUDIO_TRACKS = Object.freeze({'
    ];
    for (const key of names) {
        const { fps, last, positions } = await read('mapping', key + '_frames');
        assert.deepEqual(positions[0].desk, overview.desk);
        output.push('    ' + key + ': { fps: ' + fps + ', last: ' + last + ', reverse: ' + (last+hold+1) + ', screen: [');
        for (let i = 0; i <= last; i++) {
            const quad = positions[i].desk.flat();
            if (quad[0] > 1.02 && quad[6] > 1.02) break;
            output.push('        ' + JSON.stringify(quad) + ',');
        }
        output.push('    ] },');
    }
    output.push('});', '');
    await writeFile(tracks, output.join('\n'));
}

async function poster(key) {
    const image = join(frames, 'master', key + '.png');
    await access(image);
    const file = join(destination, key + '.webp');
    const width = key === 'overview' ? 2880 : key === 'broadcast' ? 1920 : 2304;
    ffmpeg(['-i', image, '-frames:v', '1', '-vf', 'scale='+width+':-2:flags=lanczos',
        '-c:v', 'libwebp', '-compression_level', '6', '-quality', '95', file]);
    await report(file);
}

async function clip(key) {
    const file = join(destination, key + '.webm');
    const capture = await read('motion', key + '_frames');
    const { fps, last } = capture;
    // 재촬영으로 인한 모니터 위치 불일치를 방지합니다.
    assert.deepEqual(capture, await read('mapping', key + '_frames'));
    for (let n = 0; n <= last; n++) {
        await access(join(frames, 'motion', key + '_' + String(n).padStart(3, '0') + '.png'));
    }
    const transform = 'scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p';
    const effect = key === 'desk' ? ['-vf', transform] : [
        '-filter_complex', '[0:v]' + transform + ',split=2[a][b];[a]tpad=stop_mode=clone:stop=' + hold +
        '[forward];[b]reverse,setpts=PTS-STARTPTS[back];[forward][back]concat=n=2:v=1:a=0[track]',
        '-map', '[track]', '-force_key_frames', String((last+hold+1)/fps)
    ];
    ffmpeg(['-framerate', String(fps), '-i', join(frames, 'motion', key + '_%03d.png'),
        ...effect, '-r', String(fps), '-an', '-c:v', 'libvpx-vp9', '-row-mt', '1',
        '-threads', '8', '-tile-columns', '2', '-speed', '2', '-g', '120',
        '-colorspace', 'bt709', '-color_trc', 'bt709', '-color_primaries', 'bt709',
        '-crf', '19', '-b:v', '0', file]);
    await report(file);
}

if (mode === 'tracks' || mode === 'all') await project();
for (const key of ['overview', 'broadcast', ...names]) {
    if (mode === 'all' || mode === 'posters' || mode === key + '-still') await poster(key);
}
for (const key of names) {
    if (mode === 'all' || mode === 'clips' || mode === key) await clip(key);
}
