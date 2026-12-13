import { TITLE_SCENE_CONSTANTS as MEDIA } from 'data/scene/title/title_scene_constants.js';
import { STUDIO_TRACKS } from 'data/scene/title/studio_tracks.mjs';
import { screenProjection, clipIndex } from './_studio_projection.mjs';
import { StudioSurface } from './_studio_surface.js';

const projection = Object.fromEntries(Object.entries(STUDIO_TRACKS)
    .map(([id, track]) => [id, track.screen.map(screenProjection)]));
const overview = projection.desk[0];

/**
 * 렌더된 카메라 경로를 재생하고 실제로 표시된 프레임에 액정 좌표를 맞춥니다.
 * 끝점에는 별도 고해상도 렌더를 사용합니다. 동영상은 선택한 경로만 불러옵니다.
 */
export class StudioRoom {
    constructor(host) {
        this.host = host;
        this.events = new AbortController();
        this.images = new Map();
        this.movies = new Map();
        this.motion = null;
        this.shot = 'overview';
        this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
        this.surface = new StudioSurface(host, this.events.signal);
        this.surface.project(overview);
        const main = this.poster('overview');
        main.hidden = false;
        this.ready = Promise.all([main.decode().catch(() => {
            if (!this.events.signal.aborted && !main.naturalWidth) this.host.classList.add('studio-missing');
        }), this.surface.ready]).then(() => {
            if (this.events.signal.aborted) return;
            this.resize();
            this.render();
        });
    }

    poster(id) {
        if (!this.images.has(id)) {
            const photo = new Image();
            photo.alt = '';
            photo.draggable = false;
            photo.hidden = true;
            photo.className = 'studio-photo';
            photo.fetchPriority = id === 'overview' ? 'high' : 'auto';
            photo.src = MEDIA.POSTER[id];
            this.images.set(id, photo);
            this.host.prepend(photo);
        }
        return this.images.get(id);
    }

    prepare(id) {
        this.poster(id);
        if (this.reduced.matches || navigator.connection?.saveData) return null;
        if (!this.movies.has(id)) {
            const video = document.createElement('video');
            if (!video.canPlayType('video/webm; codecs="vp9"')) return null;
            video.className = 'studio-movie';
            video.muted = true;
            video.playsInline = true;
            video.disablePictureInPicture = true;
            video.preload = 'auto';
            video.hidden = true;
            video.src = MEDIA.VIDEO[id];
            this.movies.set(id, video);
            this.host.insertBefore(video, this.surface.canvas);
        }
        return this.movies.get(id);
    }

    go(id, back = false) {
        if (this.motion) return;
        const movie = this.prepare(id);
        const track = STUDIO_TRACKS[id];
        const motion = this.motion = {
            id, back, movie, track,
            lastProgress: performance.now(), frame: -1,
            target: back ? 'overview' : id
        };
        this.surface.clearPointer();
        if (!movie || movie.error) {
            motion.failed = true;
            return;
        }
        // 복귀 구간을 정방향과 같은 파일에 이어 붙여 브라우저 역재생을 피합니다.
        const start = back ? track.reverse / track.fps : 0;
        if (Math.abs(movie.currentTime - start) > 1/track.fps) movie.currentTime = start;
        if (movie.requestVideoFrameCallback) {
            const sync = (_, meta) => {
                if (this.motion !== motion) return;
                this.showFrame(motion, meta.mediaTime);
                if (this.motion === motion) motion.callback = movie.requestVideoFrameCallback(sync);
            };
            motion.callback = movie.requestVideoFrameCallback(sync);
        }
        movie.play().catch(() => { motion.failed = true; });
    }

    showFrame(motion, seconds) {
        const { movie, track, id, back } = motion;
        const frame = Math.round(seconds * track.fps);
        if (movie.seeking || frame === motion.frame || (back && frame < track.last)) return;
        motion.frame = frame;
        motion.lastProgress = performance.now();
        movie.hidden = false;
        this.surface.project(projection[id][clipIndex(track, seconds)]);
    }

    advance() {
        const motion = this.motion;
        if (!motion) return true;
        const { movie, track, back, target } = motion;
        const stalled = performance.now() - motion.lastProgress > 2300;
        const failed = motion.failed || movie?.error || stalled || this.reduced.matches;
        if (!failed) {
            if (movie.readyState >= 2 && !movie.requestVideoFrameCallback) {
                this.showFrame(motion, movie.currentTime);
            }
            const endFrame = back ? track.reverse + track.last : track.last;
            if (!movie.ended && motion.frame < endFrame) return false;
        }
        if (motion.callback != null) movie.cancelVideoFrameCallback(motion.callback);
        motion.callback = null;
        const photo = this.poster(target);
        // 느린 연결에서 이동이 먼저 끝나도 빈 화면을 표시하지 않습니다.
        if (movie) movie.pause();
        if (!photo.complete && !stalled) return false;
        const hasPhoto = photo.naturalWidth > 0;
        const keepFrame = !hasPhoto && !failed && movie?.readyState >= 2;
        if (movie) {
            movie.hidden = !keepFrame;
        }
        this.shot = target;
        this.motion = null;
        const visible = hasPhoto || keepFrame ? target : 'overview';
        for (const [name, image] of this.images) image.hidden = name !== visible || !hasPhoto && keepFrame;
        this.surface.project(visible === 'overview' ? overview : projection[visible].at(STUDIO_TRACKS[visible].last));
        return true;
    }

    resize() { this.surface.resize(); }
    render() { this.surface.draw(this.shot === 'desk' || this.motion?.id === 'desk'); }

    dispose() {
        this.events.abort();
        this.surface.destroy();
        if (this.motion?.callback != null) this.motion.movie.cancelVideoFrameCallback(this.motion.callback);
        this.motion = null;
        for (const video of this.movies.values()) {
            video.pause();
            video.removeAttribute('src');
            video.load();
        }
        this.movies.clear();
        this.images.clear();
        this.host.replaceChildren();
    }
}
