import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STUDIO_TRACKS, STUDIO_TARGETS } from '../project/engine/script/data/scene/title/studio_tracks.mjs';
import { screenProjection, toScreen, clipIndex } from '../project/engine/script/scene/title/_studio_projection.mjs';

function mapPoint(transform, width, height, u, v) {
    const m = transform.slice('matrix3d('.length, -1).split(',').map(Number);
    const w = m[3]*u*width + m[7]*v*height + m[15];
    return [(m[0]*u*width + m[4]*v*height + m[12])/w/width,
        (m[1]*u*width + m[5]*v*height + m[13])/w/height];
}

const near = (a, b) => assert.ok(Math.abs(a-b) < .000001, a + ' / ' + b);
const uv = [[0,0], [1,0], [1,1], [0,1]];
for (const [key, track] of Object.entries(STUDIO_TRACKS)) {
    test(key + ' 카메라 트랙에서 영상, 액정, 포인터 좌표가 일치한다', () => {
        assert.deepEqual(track.screen[0], STUDIO_TARGETS.desk.flat());
        assert.equal(track.fps, 60);
        assert.equal(clipIndex(track, -1), 0);
        assert.equal(clipIndex(track, (track.last+3) / track.fps), track.last);
        for (let frame = 0; frame <= track.last; frame++) {
            assert.equal(clipIndex(track, frame / track.fps), frame);
            if (key !== 'desk') assert.equal(clipIndex(track, (track.reverse + track.last - frame) / track.fps), frame);
        }
        for (const quad of track.screen) {
            const p = screenProjection(quad);
            assert.ok(p);
            for (const [width, height] of [[1920, 1080], [390, 219.375], [1536.2, 864.1]]) {
                const css = p.css(width, height);
                for (let i = 0; i < 4; i++) {
                    const [x,y] = mapPoint(css, width, height, ...uv[i]);
                    near(x, quad[2*i]);
                    near(y, quad[2*i+1]);
                }
                for (const [u,v] of [[.1,.9], [.5,.5], [.87,.42]]) {
                    const inverse = toScreen(p, ...mapPoint(css, width, height, u, v));
                    near(inverse.u, u);
                    near(inverse.v, v);
                }
            }
        }
    });
}

test('카메라가 모니터에 도달하면 액정이 전체 화면을 채우고, 방 내부에서는 화면 밖 입력을 무시한다', () => {
    const end = STUDIO_TRACKS.desk.screen.at(-1);
    assert.ok(end[0] < 0 && end[1] < 0 && end[4] > 1 && end[5] > 1);
    const p = screenProjection(STUDIO_TARGETS.desk.flat());
    assert.equal(toScreen(p, ...STUDIO_TARGETS.handle), null);
    assert.equal(toScreen(p, ...STUDIO_TARGETS.light), null);
    assert.equal(toScreen(null, .2, .3), null);
    assert.equal(screenProjection(Array(8).fill(.01)), null);
});
