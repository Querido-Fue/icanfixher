import { AeroLiveWallpaperEffectPass } from '../aero_live/_aero_live_wallpaper_effect_pass.js';
import { toScreen } from './_studio_projection.mjs';

/**
 * 카메라가 본 액정 표면에만 게임 배경을 그립니다. 방 사진과 동영상은 브라우저가
 * 합성하므로 매 프레임 전체 영상을 GPU 텍스처로 복사할 필요가 없습니다.
 */
export class StudioSurface {
    constructor(host, signal) {
        this.host = host;
        this.canvas = document.createElement('canvas');
        this.canvas.className = 'studio-screen';
        this.canvas.hidden = true;
        host.append(this.canvas);
        const options = { alpha: false, antialias: false, depth: false, stencil: false };
        this.gl = this.canvas.getContext('webgl2', options) || this.canvas.getContext('webgl', options);
        if (!this.gl) return;

        this.maxWidth = Math.min(1920, this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE));
        this.pass = new AeroLiveWallpaperEffectPass();
        this.ready = this.pass.whenReady().then(ok => { this.loaded = ok; });
        this.canvas.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            this.pass.handleContextLost();
            this.canvas.hidden = true;
            this.lost = true;
        }, { signal });
        this.canvas.addEventListener('webglcontextrestored', () => {
            this.pass.handleContextRestored();
            this.failed = this.lost = false;
            this.dirty = true;
        }, { signal });
        this.last = 0;
        this.activeUntil = 0;
        this.resize();
    }

    resize() {
        if (!this.pass) return;
        const rect = this.host.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        this.width = rect.width;
        this.height = rect.height;
        this.scale = rect.width * (window.devicePixelRatio || 1);
        this.project(this.projection, true);
    }

    project(projection, force = false) {
        if (!this.pass || (projection === this.projection && !force)) return;
        this.projection = projection;
        if (!projection || !this.width) {
            this.canvas.hidden = true;
            this.pointer = this.press = null;
            this.pass.resetPointer();
            return;
        }
        this.canvas.style.transform = projection.css(this.width, this.height);
        this.dirty = true;
    }

    move(event) {
        if (!this.pass || !this.projection) return;
        const rect = this.host.getBoundingClientRect();
        const uv = toScreen(this.projection, (event.clientX-rect.left)/rect.width, (event.clientY-rect.top)/rect.height);
        if (!uv) return this.clearPointer();
        this.pointer = { ...uv, leftDown: !!(event.buttons & 1) };
        // 한 프레임 사이에 눌렀다 놓은 경우에도 파동을 한 번 발생시킵니다.
        if (event.type === 'pointerdown' && event.button === 0) this.press = this.pointer;
        this.activeUntil = performance.now() + 1500;
    }

    clearPointer() {
        this.pointer = null;
    }

    draw(zoom = false) {
        if (!this.loaded || !this.projection || this.lost || this.failed || !this.width) return;
        const now = performance.now();
        const elapsed = now - this.last;
        const active = zoom || now < this.activeUntil;
        if (!this.dirty && !this.press && (elapsed < (active ? 14 : 31)
            || (!active && this.pass.motionPreference?.matches))) return;
        try {
            // 두 단계로만 해상도를 변경해 카메라 이동 중 FBO 재생성을 피합니다.
            const width = Math.min(this.maxWidth, Math.max(640, Math.round(this.scale * (zoom ? 1 : .48) / 16) * 16));
            const height = Math.round(width * 9 / 16);
            if (this.canvas.width !== width || this.canvas.height !== height) {
                this.canvas.width = width;
                this.canvas.height = height;
            }
            const result = this.pass.render({
                gl: this.gl, width, height, timeSeconds: now / 1000,
                deltaSeconds: Math.min(elapsed / 1000, .05),
                pointer: this.press || this.pointer
            });
            this.canvas.hidden = !result.rendered;
            this.press = null;
            this.dirty = false;
            this.last = now;
        } catch (error) {
            this.failed = true;
            this.canvas.hidden = true;
            console.warn('[StudioSurface] 정지 화면으로 전환합니다.', error);
        }
    }

    destroy() {
        this.pass?.destroy();
        this.canvas.remove();
        this.gl = null;
    }
}
