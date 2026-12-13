import { AERO_LIVE_SCENE_CONSTANTS } from '../../data/scene/aero_live/aero_live_scene_constants.js';
import { PROGRAM_UNIFORMS, FRAGMENT_BODIES } from './_aero_live_bay_shaders.mjs';

const CONFIG = AERO_LIVE_SCENE_CONSTANTS.ASSET.WALLPAPER;
const DEFAULT_ASSET_PATHS = Object.freeze({
    base: CONFIG.BASE_PATH,
    waterNormal: CONFIG.NORMAL_PATH,
    waterMask: CONFIG.WATER_MASK_PATH,
    cursorMask: CONFIG.CURSOR_MASK_PATH
});

export const AERO_LIVE_WALLPAPER_ASSET_PATHS = DEFAULT_ASSET_PATHS;
export const AERO_LIVE_WALLPAPER_PARAMETERS = CONFIG;

/**
 * 직접 캡처한 여름 만과 실시간 파동장을 공용 WebGL에 합성합니다.
 * 시뮬레이션 버퍼는 이 객체가, 최종 화면 버퍼는 오버레이가 소유합니다.
 */
export class AeroLiveWallpaperEffectPass {
    /**
     * @param {object} [options] - 생성 옵션입니다.
     * @param {object} [options.assetPaths] - asset 경로 override입니다.
     * @param {object} [options.images] - 미리 생성한 HTMLImageElement 맵입니다.
     * @param {Function} [options.imageFactory] - 테스트/런타임용 이미지 생성 함수입니다.
     */
    constructor(options = {}) {
        this.assetPaths = Object.freeze({ ...DEFAULT_ASSET_PATHS, ...(options.assetPaths || {}) });
        this.parameters = this.#normalizeParameters(options.parameters || {});
        this.imageFactory = typeof options.imageFactory === 'function'
            ? options.imageFactory
            : () => typeof Image === 'function' ? new Image() : null;
        this.assets = {};
        this.assetPromises = [];
        const suppliedAssets = options.assets || options.images || {};
        const suppliedByKey = {
            base: suppliedAssets.base,
            waterNormal: suppliedAssets.waterNormal ?? suppliedAssets.normal,
            waterMask: suppliedAssets.waterMask,
            cursorMask: suppliedAssets.cursorMask
        };
        for (const key of Object.keys(DEFAULT_ASSET_PATHS)) {
            const hasSuppliedAsset = Object.prototype.hasOwnProperty.call(suppliedAssets, key)
                || (key === 'waterNormal' && Object.prototype.hasOwnProperty.call(suppliedAssets, 'normal'));
            const record = this.#createAssetRecord(key, suppliedByKey[key] || null, hasSuppliedAsset);
            this.assets[key] = record;
            this.assetPromises.push(record.promise);
        }

        this.destroyed = false;
        this.gl = null;
        this.webglVersion = 0;
        this.contextLost = false;
        this.resources = this.#emptyResources();
        this.pointerCurrent = { x: 0.5, y: 0.5 };
        this.pointerLast = { x: 0.5, y: 0.5 };
        this.pointerInitialized = false;
        this.previousDown = 0;
        this.burst = { x: .5, y: .5, time: -10 };
        this.motionPreference = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
        this.paused = false;
        this.pauseStartedSeconds = null;
        this.pausedDurationSeconds = 0;
        this.lastOutputTarget = null;
        this.lastRenderSeconds = null;
        this.lastWidth = 0;
        this.lastHeight = 0;
        this.mode = 'static';
        this.ready = false;
        this.failed = false;
        this.fallbackReason = 'assets-loading';
        this.frameCount = 0;
        this.lastStepSeconds = 0;
        this.lastPassOrder = [];
        this.lastGlError = 0;
        this.resourceRevision = 0;
        this.lastResolvedMode = '';
        this.shaderStatus = {};
        this.fboStatus = {};
        this.metrics = {
            pointerMoves: 0,
            clicks: 0,
            contextLosses: 0,
            renders: 0,
            fullFrames: 0,
            waterOnlyFrames: 0,
            staticFrames: 0,
            pausedFrames: 0,
            pausedCacheHits: 0,
            resourceAllocations: { textures: 0, framebuffers: 0, programs: 0, buffers: 0 },
            resourceDeletions: { textures: 0, framebuffers: 0, programs: 0, buffers: 0 }
        };
    }

    /** 모든 asset 요청이 성공 또는 실패로 정착할 때까지 기다립니다. */
    async whenReady() {
        await Promise.all(this.assetPromises);
        return this.assets.base.ready;
    }

    /** 포인터 이력을 다음 유효 좌표에서 다시 시작하게 합니다. */
    resetPointer() {
        this.pointerInitialized = false;
        this.previousDown = 0;
        this.burst.time = -10;
    }

    /** 튜토리얼처럼 정적 backdrop이 필요한 동안 ripple 계산을 멈춥니다. */
    setPaused(value) {
        const paused = value === true;
        if (paused === this.paused) {
            return;
        }
        this.paused = paused;
        this.resetPointer();
    }

    /** WebGL context lost 이벤트에서 호출합니다. */
    handleContextLost() {
        if (!this.contextLost) {
            this.metrics.contextLosses += 1;
        }
        this.contextLost = true;
        this.resourceRevision += 1;
        this.gl = null;
        this.#abandonGLResources();
        this.lastOutputTarget = null;
        this.resetPointer();
        this.fallbackReason = 'webgl-context-lost';
    }

    /** WebGL context restored 이벤트에서 호출합니다. 다음 render가 모든 리소스를 다시 만듭니다. */
    handleContextRestored() {
        this.contextLost = false;
        this.gl = null;
        this.#abandonGLResources();
        this.lastOutputTarget = null;
        this.resetPointer();
        this.fallbackReason = 'webgl-context-restoring';
    }

    /**
     * ripple pipeline을 실행합니다.
     * @param {object} options - 렌더 옵션입니다.
     * @param {WebGLRenderingContext|WebGL2RenderingContext} options.gl - 기존 overlay WebGL 컨텍스트입니다.
     * @param {object|null} [options.target] - 최종 출력 target({framebuffer, texture})입니다.
     * @param {WebGLFramebuffer|null} [options.framebuffer] - target 대신 전달할 최종 FBO입니다.
     * @param {number} options.width - 출력 backing-store 너비입니다.
     * @param {number} options.height - 출력 backing-store 높이입니다.
     * @param {number} [options.timeSeconds] - 표시용 누적 시각입니다.
     * @param {number} [options.deltaSeconds] - 표시 프레임의 간격입니다.
     * @param {{u:number,v:number,leftDown?:boolean,inside?:boolean}} [options.pointer] - top-down 정규화 포인터입니다.
     * @param {boolean} [options.resetPointer] - 포인터 이력 초기화 여부입니다.
     * @returns {object} 렌더 결과와 최종 texture 정보입니다.
     */
    render(options = {}) {
        const gl = options.gl;
        const width = Math.max(1, Math.round(Number(options.width) || gl?.drawingBufferWidth || 1));
        const height = Math.max(1, Math.round(Number(options.height) || gl?.drawingBufferHeight || 1));
        const target = options.target || null;
        const destinationFramebuffer = target?.framebuffer ?? options.framebuffer ?? null;

        if (this.destroyed || !gl) {
            return this.#renderResult(false, target, width, height);
        }
        if (typeof gl.isContextLost === 'function' && gl.isContextLost()) {
            this.handleContextLost();
            return this.#renderResult(false, target, width, height);
        }

        if (!this.#ensureContext(gl)) {
            return this.#renderResult(false, target, width, height);
        }
        this.#syncAssetTextures();

        const resized = width !== this.lastWidth || height !== this.lastHeight;
        if (resized) {
            this.lastWidth = width;
            this.lastHeight = height;
            this.lastOutputTarget = null;
            this.resetPointer();
            this.#destroyTarget(this.resources.waterTarget);
            this.resources.waterTarget = null;
            this.#clearSimulation();
        }

        const timeSeconds = this.#resolveEffectTime(options.timeSeconds ?? options.elapsedSeconds);
        if (this.paused) {
            return this.#renderPaused(target, destinationFramebuffer, width, height);
        }

        this.#resolveMode(width, height);
        this.#updatePointer(options.pointer, options.resetPointer === true, options.viewport);
        const deltaSeconds = this.#resolveDelta(options.deltaSeconds, timeSeconds);
        this.lastStepSeconds = deltaSeconds;
        this.lastPassOrder = [];

        let rendered = false;
        if (this.mode === 'full') {
            rendered = this.#renderFull(destinationFramebuffer, width, height, timeSeconds, deltaSeconds);
            if (rendered) this.metrics.fullFrames += 1;
        } else if (this.mode === 'water-only') {
            rendered = this.#renderWater(destinationFramebuffer, width, height, timeSeconds);
            if (rendered) this.metrics.waterOnlyFrames += 1;
        } else if (this.assets.base.texture && this.resources.programs.copy) {
            rendered = this.#renderCopy(this.assets.base.texture, destinationFramebuffer, width, height);
            if (rendered) this.metrics.staticFrames += 1;
        }

        this.#finishFrame();
        if (rendered) {
            this.frameCount += 1;
            this.metrics.renders += 1;
            this.ready = true;
            this.failed = false;
            this.#rememberOutputTarget(target, width, height);
        } else if (this.assets.base.failed || this.fallbackReason === 'webgl-initialization-failed') {
            this.failed = true;
        }
        return this.#renderResult(rendered, target, width, height);
    }

    /** 직렬화 가능한 진단 상태를 반환합니다. */
    getStatus() {
        const assetStatus = {};
        for (const [key, asset] of Object.entries(this.assets)) {
            assetStatus[key] = {
                path: asset.path,
                ready: asset.ready,
                failed: asset.failed,
                width: asset.width,
                height: asset.height,
                error: asset.error
            };
        }
        return {
            ready: this.ready,
            failed: this.failed,
            paused: this.paused,
            mode: this.mode,
            contextLost: this.contextLost,
            fallbackReason: this.fallbackReason,
            webglVersion: this.webglVersion,
            assets: assetStatus,
            simulation: {
                width: this.parameters.simulationWidth,
                height: this.parameters.simulationHeight,
                format: 'rgba8',
                frameCount: this.frameCount,
                lastStepSeconds: this.lastStepSeconds
            },
            passes: {
                expectedOrder: ['apply', 'simulate', 'water', 'combine', 'blit'],
                lastInternalOrder: [...this.lastPassOrder],
                requiresCallerBlit: true
            },
            shaders: JSON.parse(JSON.stringify(this.shaderStatus)),
            framebuffers: JSON.parse(JSON.stringify(this.fboStatus)),
            lastGlError: this.lastGlError,
            resourceRevision: this.resourceRevision,
            metrics: JSON.parse(JSON.stringify(this.metrics)),
            parameterSnapshot: {
                referenceWidth: this.parameters.referenceWidth,
                referenceHeight: this.parameters.referenceHeight,
                water: { ...this.parameters.water },
                cursor: { ...this.parameters.cursor }
            }
        };
    }

    /** 소유한 GL 리소스를 해제합니다. 여러 번 호출해도 안전합니다. */
    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.#releaseGLResources();
        for (const record of Object.values(this.assets)) {
            record.cancel?.();
            record.image = null;
        }
        this.gl = null;
        this.lastOutputTarget = null;
        this.ready = false;
    }

    #createAssetRecord(key, suppliedImage, suppliedExplicitly = false) {
        const path = this.assetPaths[key];
        const record = {
            key,
            path,
            image: suppliedImage,
            texture: null,
            ready: false,
            failed: false,
            width: 0,
            height: 0,
            error: '',
            promise: null
        };
        record.promise = new Promise((resolve) => {
            const image = suppliedImage || (suppliedExplicitly ? null : this.imageFactory(path, key));
            record.image = image;
            if (!image) {
                record.failed = true;
                record.error = suppliedExplicitly ? 'asset-unavailable' : 'image-api-unavailable';
                resolve(record);
                return;
            }

            let settled = false;
            const settle = (ready, error = '') => {
                if (settled) return;
                settled = true;
                record.ready = ready;
                record.failed = !ready;
                record.error = error;
                record.width = Number(image.naturalWidth || image.width) || 0;
                record.height = Number(image.naturalHeight || image.height) || 0;
                resolve(record);
            };
            if ((image.complete === true || suppliedImage) && Number(image.naturalWidth || image.width) > 0) {
                settle(true);
                return;
            }
            const complete = () => settle(true);
            const fail = () => settle(false, 'asset-load-failed');
            image.onload = complete;
            image.onerror = fail;
            record.cancel = () => {
                if (image.onload === complete) image.onload = null;
                if (image.onerror === fail) image.onerror = null;
                settle(false, 'disposed');
                record.cancel = null;
            };
            if (!suppliedImage) image.src = path;
        });
        return record;
    }

    #normalizeParameters(options) {
        const config = { ...CONFIG, ...options };
        const water = { ...CONFIG.WATER, ...options.WATER };
        const cursor = { ...CONFIG.CURSOR, ...options.CURSOR };
        return Object.freeze({
            referenceWidth: config.MAX_EFFECT_WIDTH,
            referenceHeight: config.MAX_EFFECT_HEIGHT,
            simulationWidth: config.SIMULATION_WIDTH,
            simulationHeight: config.SIMULATION_HEIGHT,
            water: Object.freeze({ currentX: water.CURRENT_X, currentY: water.CURRENT_Y, refraction: water.REFRACTION }),
            cursor: Object.freeze({ radius: cursor.RADIUS, speed: cursor.SPEED, damping: cursor.DAMPING, strength: cursor.STRENGTH })
        });
    }

    #emptyResources() {
        return {
            quadBuffer: null,
            programs: {},
            simulationA: null,
            simulationB: null,
            waterTarget: null
        };
    }

    #abandonGLResources() {
        this.resources = this.#emptyResources();
        this.lastOutputTarget = null;
        for (const asset of Object.values(this.assets)) {
            asset.texture = null;
        }
    }

    #ensureContext(gl) {
        if (this.gl === gl && this.resources.quadBuffer) return true;
        if (this.gl && this.gl !== gl) this.#releaseGLResources();
        this.gl = gl;
        this.contextLost = false;
        this.webglVersion = this.#isWebGL2(gl) ? 2 : 1;
        this.resourceRevision += 1;
        this.resources = this.#emptyResources();
        this.shaderStatus = {};
        this.fboStatus = {};

        const buffer = gl.createBuffer();
        if (!buffer) {
            this.fallbackReason = 'webgl-initialization-failed';
            return false;
        }
        this.metrics.resourceAllocations.buffers += 1;
        this.resources.quadBuffer = buffer;
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
            -1, -1,
            1, -1,
            -1, 1,
            -1, 1,
            1, -1,
            1, 1
        ]), gl.STATIC_DRAW);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        this.#initializePrograms();
        if (!this.resources.programs.copy && !this.resources.programs.water) {
            this.fallbackReason = 'webgl-initialization-failed';
            return false;
        }
        return true;
    }

    #initializePrograms() {
        const gl = this.gl;
        const sources = this.#createShaderSources();
        const vertexShader = this.#compileShader('sharedVertex', gl.VERTEX_SHADER, sources.vertex);
        if (!vertexShader) return;

        for (const name of Object.keys(FRAGMENT_BODIES)) {
            const fragmentShader = this.#compileShader(name, gl.FRAGMENT_SHADER, sources.fragments[name]);
            if (!fragmentShader) continue;
            const program = gl.createProgram();
            if (!program) {
                gl.deleteShader(fragmentShader);
                this.shaderStatus[name] = {
                    ...(this.shaderStatus[name] || {}),
                    linked: false,
                    linkLog: 'createProgram returned null'
                };
                continue;
            }
            this.metrics.resourceAllocations.programs += 1;
            gl.attachShader(program, vertexShader);
            gl.attachShader(program, fragmentShader);
            gl.linkProgram(program);
            const linked = !!gl.getProgramParameter(program, gl.LINK_STATUS);
            const linkLog = String(gl.getProgramInfoLog(program) || '').slice(0, 1000);
            gl.deleteShader(fragmentShader);
            this.shaderStatus[name] = {
                ...(this.shaderStatus[name] || {}),
                linked,
                linkLog
            };
            if (!linked) {
                gl.deleteProgram(program);
                this.metrics.resourceDeletions.programs += 1;
                continue;
            }
            const uniforms = {};
            for (const uniformName of PROGRAM_UNIFORMS[name]) {
                uniforms[uniformName] = gl.getUniformLocation(program, uniformName);
            }
            this.resources.programs[name] = {
                program,
                position: gl.getAttribLocation(program, 'a_position'),
                uniforms
            };
        }
        gl.deleteShader(vertexShader);
    }

    #compileShader(name, type, source) {
        const gl = this.gl;
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        const compiled = !!gl.getShaderParameter(shader, gl.COMPILE_STATUS);
        const compileLog = String(gl.getShaderInfoLog(shader) || '').slice(0, 1000);
        this.shaderStatus[name] = {
            ...(this.shaderStatus[name] || {}),
            compiled,
            compileLog
        };
        if (!compiled) {
            gl.deleteShader(shader);
            return null;
        }
        return shader;
    }

    #createShaderSources() {
        const gl = this.gl;
        const webgl2 = this.webglVersion === 2;
        let precision = 'mediump';
        try {
            const format = gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT);
            if (format && format.precision > 0) precision = 'highp';
        } catch (_) {
            precision = 'mediump';
        }
        const vertex = webgl2
            ? `#version 300 es
                in vec2 a_position;
                out vec2 v_uv;
                void main() {
                    v_uv = (a_position + 1.0) * 0.5;
                    gl_Position = vec4(a_position, 0.0, 1.0);
                }
            `
            : `
                attribute vec2 a_position;
                varying vec2 v_uv;
                void main() {
                    v_uv = (a_position + 1.0) * 0.5;
                    gl_Position = vec4(a_position, 0.0, 1.0);
                }
            `;
        const fragments = {};
        for (const [name, body] of Object.entries(FRAGMENT_BODIES)) {
            const header = webgl2
                ? `#version 300 es
                    precision ${precision} float;
                    in vec2 v_uv;
                    out vec4 fragmentColor;
                    #define SAMPLE_2D texture
                    #define FRAG_COLOR fragmentColor
                `
                : `
                    precision ${precision} float;
                    varying vec2 v_uv;
                    #define SAMPLE_2D texture2D
                    #define FRAG_COLOR gl_FragColor
                `;
            fragments[name] = `${header}\n${body}`;
        }
        return { vertex, fragments };
    }

    #syncAssetTextures() {
        for (const asset of Object.values(this.assets)) {
            if (!asset.ready || asset.texture) continue;
            asset.texture = this.#createImageTexture(asset.image, asset.key === 'waterNormal');
            if (!asset.texture) {
                asset.failed = true;
                asset.error = 'texture-upload-failed';
            } else {
                this.resourceRevision += 1;
            }
        }
    }

    #createImageTexture(image, repeat) {
        const gl = this.gl;
        const texture = gl.createTexture();
        if (!texture) return null;
        this.metrics.resourceAllocations.textures += 1;
        const imageWidth = Number(image?.naturalWidth || image?.width) || 0;
        const imageHeight = Number(image?.naturalHeight || image?.height) || 0;
        const powerOfTwo = (value) => value > 0 && (value & (value - 1)) === 0;
        const canRepeat = repeat && (this.webglVersion === 2
            || (powerOfTwo(imageWidth) && powerOfTwo(imageHeight)));
        let previousFlip = false;
        let previousPremultiply = false;
        let previousColorspace = gl.BROWSER_DEFAULT_WEBGL;
        try {
            previousFlip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL);
            previousPremultiply = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
            previousColorspace = gl.getParameter(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL);
            gl.bindTexture(gl.TEXTURE_2D, texture);
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
            gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, canRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, canRepeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
            gl.texImage2D(
                gl.TEXTURE_2D,
                0,
                gl.RGBA,
                gl.RGBA,
                gl.UNSIGNED_BYTE,
                image
            );
            return texture;
        } catch (_) {
            gl.deleteTexture(texture);
            this.metrics.resourceDeletions.textures += 1;
            return null;
        } finally {
            gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, previousFlip);
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, previousPremultiply);
            gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, previousColorspace);
            gl.bindTexture(gl.TEXTURE_2D, null);
        }
    }

    #resolveMode(width, height) {
        const programs = this.resources.programs;
        const waterReady = !!(
            this.assets.base.texture
            && this.assets.waterNormal.texture
            && this.assets.waterMask.texture
            && programs.water
        );
        const cursorProgramsReady = !!(
            programs.apply
            && programs.simulate
            && programs.combine
            && this.assets.cursorMask.texture
        );
        if (waterReady && cursorProgramsReady) {
            this.#ensureSimulationTargets();
            this.#ensureWaterTarget(width, height);
        }
        if (waterReady && cursorProgramsReady
            && this.resources.simulationA && this.resources.simulationB && this.resources.waterTarget) {
            this.#setMode('full', '');
            return;
        }
        if (waterReady) {
            this.#setMode('water-only', cursorProgramsReady
                ? 'cursor-framebuffer-unavailable'
                : 'cursor-ripple-unavailable');
            return;
        }
        this.#setMode('static', this.assets.base.texture
            ? 'water-ripple-unavailable'
            : this.assets.base.failed ? 'base-asset-unavailable' : 'assets-loading');
    }

    #setMode(mode, fallbackReason) {
        if (this.lastResolvedMode !== mode) {
            this.lastResolvedMode = mode;
            this.resourceRevision += 1;
        }
        this.mode = mode;
        this.fallbackReason = fallbackReason;
    }

    #ensureSimulationTargets() {
        if (this.resources.simulationA && this.resources.simulationB) return;
        const width = this.parameters.simulationWidth;
        const height = this.parameters.simulationHeight;
        this.resources.simulationA ||= this.#createTarget(width, height, 'simulationA');
        this.resources.simulationB ||= this.#createTarget(width, height, 'simulationB');
        if (!this.resources.simulationA || !this.resources.simulationB) {
            this.#destroyTarget(this.resources.simulationA);
            this.#destroyTarget(this.resources.simulationB);
            this.resources.simulationA = null;
            this.resources.simulationB = null;
        }
    }

    #ensureWaterTarget(width, height) {
        const target = this.resources.waterTarget;
        if (target && target.width === width && target.height === height) return;
        this.#destroyTarget(target);
        this.resources.waterTarget = this.#createTarget(width, height, 'water');
    }

    #createTarget(width, height, name) {
        const gl = this.gl;
        const texture = gl.createTexture();
        const framebuffer = gl.createFramebuffer();
        if (!texture || !framebuffer) {
            if (texture) gl.deleteTexture(texture);
            if (framebuffer) gl.deleteFramebuffer(framebuffer);
            return null;
        }
        this.metrics.resourceAllocations.textures += 1;
        this.metrics.resourceAllocations.framebuffers += 1;
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        const internalFormat = this.webglVersion === 2 ? gl.RGBA8 : gl.RGBA;
        gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            internalFormat,
            width,
            height,
            0,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            null
        );
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            texture,
            0
        );
        const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
        const complete = status === gl.FRAMEBUFFER_COMPLETE;
        this.fboStatus[name] = { width, height, format: 'rgba8', complete, status };
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindTexture(gl.TEXTURE_2D, null);
        if (!complete) {
            gl.deleteFramebuffer(framebuffer);
            gl.deleteTexture(texture);
            this.metrics.resourceDeletions.framebuffers += 1;
            this.metrics.resourceDeletions.textures += 1;
            return null;
        }
        const target = { framebuffer, texture, width, height, name };
        this.#clearTarget(target);
        this.resourceRevision += 1;
        return target;
    }

    #clearTarget(target) {
        if (!target || !this.gl) return;
        const gl = this.gl;
        gl.bindFramebuffer(gl.FRAMEBUFFER, target.framebuffer);
        gl.viewport(0, 0, target.width, target.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }

    #clearSimulation() {
        this.#clearTarget(this.resources.simulationA);
        this.#clearTarget(this.resources.simulationB);
    }

    #updatePointer(pointer, forceReset, viewport) {
        const viewportX = Number(viewport?.x) || 0;
        const viewportY = Number(viewport?.y) || 0;
        const viewportWidth = Math.max(1, Number(viewport?.w) || this.lastWidth || 1);
        const viewportHeight = Math.max(1, Number(viewport?.h) || this.lastHeight || 1);
        const rawU = Number.isFinite(Number(pointer?.u ?? pointer?.normalizedX))
            ? Number(pointer.u ?? pointer.normalizedX)
            : Number.isFinite(Number(pointer?.x))
                ? (Number(pointer.x) - viewportX) / viewportWidth
                : NaN;
        const rawV = Number.isFinite(Number(pointer?.v ?? pointer?.normalizedY))
            ? Number(pointer.v ?? pointer.normalizedY)
            : Number.isFinite(Number(pointer?.y))
                ? (Number(pointer.y) - viewportY) / viewportHeight
                : NaN;
        const geometricallyInside = rawU >= 0 && rawU <= 1 && rawV >= 0 && rawV <= 1;
        const inside = pointer?.inside !== false
            && Number.isFinite(rawU)
            && Number.isFinite(rawV)
            && geometricallyInside;
        const u = inside ? Math.min(1, Math.max(0, rawU)) : this.pointerCurrent.x;
        const topDownV = inside ? Math.min(1, Math.max(0, rawV)) : 1 - this.pointerCurrent.y;
        const currentX = u;
        const currentY = 1 - topDownV;
        if (forceReset || !inside || !this.pointerInitialized) {
            this.pointerLast.x = currentX;
            this.pointerLast.y = currentY;
        } else {
            this.pointerLast.x = this.pointerCurrent.x;
            this.pointerLast.y = this.pointerCurrent.y;
        }
        this.pointerCurrent.x = currentX;
        this.pointerCurrent.y = currentY;
        this.pointerInitialized = inside;
        this.pointerDown = inside
            && (pointer?.leftDown === true || pointer?.down === true || pointer?.pressed === true) ? 1 : 0;
    }

    #resolveTime(value) {
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return Math.max(0, numeric);
        if (typeof performance !== 'undefined' && typeof performance.now === 'function') {
            return performance.now() / 1000;
        }
        return Date.now() / 1000;
    }

    /** 정지 구간을 제외한 effect 전용 시각을 반환합니다. */
    #resolveEffectTime(value) {
        const inputSeconds = this.#resolveTime(value);
        if (this.paused) {
            if (this.pauseStartedSeconds === null) {
                this.pauseStartedSeconds = inputSeconds;
            }
            return Math.max(0, this.pauseStartedSeconds - this.pausedDurationSeconds);
        }
        if (this.pauseStartedSeconds !== null) {
            this.pausedDurationSeconds += Math.max(0, inputSeconds - this.pauseStartedSeconds);
            this.pauseStartedSeconds = null;
        }
        return Math.max(0, inputSeconds - this.pausedDurationSeconds);
    }

    /** 마지막 완성 backdrop을 재사용하고, 없을 때만 base texture를 한 번 복사합니다. */
    #renderPaused(target, framebuffer, width, height) {
        this.lastStepSeconds = 0;
        this.lastPassOrder = [];
        this.metrics.pausedFrames += 1;

        if (this.#canReuseOutputTarget(target, width, height)) {
            this.metrics.pausedCacheHits += 1;
            return this.#renderResult(true, target, width, height);
        }

        const rendered = !!(
            this.assets.base.texture
            && this.resources.programs.copy
            && this.#renderCopy(this.assets.base.texture, framebuffer, width, height)
        );
        this.#finishFrame();
        if (rendered) {
            this.frameCount += 1;
            this.metrics.renders += 1;
            this.metrics.staticFrames += 1;
            this.ready = true;
            this.failed = false;
            this.#rememberOutputTarget(target, width, height);
        } else if (this.assets.base.failed || this.fallbackReason === 'webgl-initialization-failed') {
            this.failed = true;
        }
        return this.#renderResult(rendered, target, width, height);
    }

    /** overlay가 소유한 같은 target에 완성된 backdrop이 남아 있는지 확인합니다. */
    #canReuseOutputTarget(target, width, height) {
        return !!(
            target?.texture
            && this.lastOutputTarget
            && this.lastOutputTarget.texture === target.texture
            && this.lastOutputTarget.framebuffer === (target.framebuffer ?? null)
            && this.lastOutputTarget.width === width
            && this.lastOutputTarget.height === height
        );
    }

    /** 다음 정지 프레임에서 재사용할 overlay target 식별자만 보관합니다. */
    #rememberOutputTarget(target, width, height) {
        this.lastOutputTarget = target?.texture
            ? {
                texture: target.texture,
                framebuffer: target.framebuffer ?? null,
                width,
                height
            }
            : null;
    }

    #resolveDelta(value, timeSeconds) {
        const numeric = Number(value);
        let delta = Number.isFinite(numeric)
            ? numeric
            : this.lastRenderSeconds === null ? 0 : timeSeconds - this.lastRenderSeconds;
        this.lastRenderSeconds = timeSeconds;
        delta = Math.max(0, Math.min(1 / 30, Number.isFinite(delta) ? delta : 0));
        return delta;
    }

    #renderFull(framebuffer, width, height, time, delta) {
        const { simulationA, simulationB, waterTarget } = this.resources;
        if (!simulationA || !simulationB || !waterTarget) return false;
        const gl = this.gl;
        const { simulationWidth: w, simulationHeight: h, cursor } = this.parameters;
        const pressed = this.pointerDown && !this.previousDown;
        this.previousDown = this.pointerDown;
        if (pressed) {
            this.burst.x = this.pointerCurrent.x;
            this.burst.y = this.pointerCurrent.y;
            this.burst.time = time;
            this.metrics.clicks++;
        }
        const motion = Math.hypot(this.pointerCurrent.x - this.pointerLast.x, this.pointerCurrent.y - this.pointerLast.y);
        if (motion > .00001) this.metrics.pointerMoves++;
        const apply = this.#beginPass('apply', simulationA.framebuffer, w, h).uniforms;
        this.#bindTexture(simulationB.texture, 0, apply.u_state);
        gl.uniform2f(apply.u_previous, this.pointerLast.x, this.pointerLast.y);
        gl.uniform2f(apply.u_position, this.pointerCurrent.x, this.pointerCurrent.y);
        gl.uniform1f(apply.u_radius, cursor.radius);
        gl.uniform1f(apply.u_tap, pressed ? 1 : 0);
        gl.uniform1f(apply.u_drag, this.pointerDown);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        this.lastPassOrder.push('apply');

        const simulation = this.#beginPass('simulate', simulationB.framebuffer, w, h).uniforms;
        this.#bindTexture(simulationA.texture, 0, simulation.u_state);
        this.#bindTexture(this.assets.cursorMask.texture, 1, simulation.u_depth);
        gl.uniform2f(simulation.u_texel, 1/w, 1/h);
        // 파동장의 안정 한계 이내에서만 적분합니다. 방송 판정의 고정 시간과는 독립입니다.
        gl.uniform1f(simulation.u_step, Math.min(1.14, delta * 60));
        gl.uniform1f(simulation.u_speed, cursor.speed);
        gl.uniform1f(simulation.u_damping, cursor.damping);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        this.lastPassOrder.push('simulate');

        this.#renderWater(waterTarget.framebuffer, width, height, time);
        const combine = this.#beginPass('combine', framebuffer, width, height).uniforms;
        this.#bindTexture(simulationB.texture, 0, combine.u_state);
        this.#bindTexture(waterTarget.texture, 1, combine.u_water);
        gl.uniform2f(combine.u_texel, 1/w, 1/h);
        gl.uniform1f(combine.u_strength, cursor.strength);
        gl.uniform1f(combine.u_pixel, 1/height);
        gl.uniform1f(combine.u_time, this.motionPreference?.matches ? 0 : time);
        gl.uniform3f(combine.u_pointer, this.pointerCurrent.x, this.pointerCurrent.y, this.pointerInitialized ? 1 : 0);
        gl.uniform3f(combine.u_burst, this.burst.x, this.burst.y, Math.min(2, time - this.burst.time));
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        this.lastPassOrder.push('combine');
        return true;
    }

    #renderWater(framebuffer, width, height, time) {
        const gl = this.gl;
        const entry = this.#beginPass('water', framebuffer, width, height);
        if (!entry) return false;
        const { uniforms } = entry;
        const { water } = this.parameters;
        this.#bindTexture(this.assets.base.texture, 0, uniforms.u_base);
        this.#bindTexture(this.assets.waterMask.texture, 1, uniforms.u_shore);
        this.#bindTexture(this.assets.waterNormal.texture, 2, uniforms.u_swell);
        gl.uniform1f(uniforms.u_time, this.motionPreference?.matches ? 0 : time);
        gl.uniform2f(uniforms.u_current, water.currentX, water.currentY);
        gl.uniform1f(uniforms.u_amplitude, water.refraction);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        this.lastPassOrder.push('water');
        return true;
    }

    #renderCopy(texture, framebuffer, width, height) {
        const gl = this.gl;
        const entry = this.#beginPass('copy', framebuffer, width, height);
        if (!entry) return false;
        this.#bindTexture(texture, 0, entry.uniforms.u_texture);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
        this.lastPassOrder.push('copy');
        return true;
    }

    #beginPass(name, framebuffer, width, height) {
        const gl = this.gl;
        const entry = this.resources.programs[name];
        if (!entry) return null;
        gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
        gl.viewport(0, 0, width, height);
        gl.disable(gl.BLEND);
        gl.disable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.SCISSOR_TEST);
        gl.colorMask(true, true, true, true);
        gl.useProgram(entry.program);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.resources.quadBuffer);
        gl.enableVertexAttribArray(entry.position);
        gl.vertexAttribPointer(entry.position, 2, gl.FLOAT, false, 0, 0);
        return entry;
    }

    #bindTexture(texture, unit, uniform) {
        const gl = this.gl;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.uniform1i(uniform, unit);
    }

    #finishFrame() {
        const gl = this.gl;
        for (let unit = 0; unit < 3; unit += 1) {
            gl.activeTexture(gl.TEXTURE0 + unit);
            gl.bindTexture(gl.TEXTURE_2D, null);
        }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.bindBuffer(gl.ARRAY_BUFFER, null);
        gl.useProgram(null);
    }

    #renderResult(rendered, target, width, height) {
        return {
            rendered,
            mode: this.mode,
            texture: target?.texture || null,
            framebuffer: target?.framebuffer ?? null,
            width,
            height,
            frameSerial: this.frameCount,
            internalPassOrder: [...this.lastPassOrder],
            requiresBlit: rendered
        };
    }

    #destroyTarget(target) {
        if (!target || !this.gl) return;
        this.gl.deleteFramebuffer(target.framebuffer);
        this.gl.deleteTexture(target.texture);
        this.metrics.resourceDeletions.framebuffers += 1;
        this.metrics.resourceDeletions.textures += 1;
        this.resourceRevision += 1;
    }

    #releaseGLResources() {
        const gl = this.gl;
        if (!gl) return;
        this.#destroyTarget(this.resources.simulationA);
        this.#destroyTarget(this.resources.simulationB);
        this.#destroyTarget(this.resources.waterTarget);
        for (const entry of Object.values(this.resources.programs)) {
            gl.deleteProgram(entry.program);
            this.metrics.resourceDeletions.programs += 1;
        }
        if (this.resources.quadBuffer) {
            gl.deleteBuffer(this.resources.quadBuffer);
            this.metrics.resourceDeletions.buffers += 1;
        }
        for (const asset of Object.values(this.assets)) {
            if (!asset.texture) continue;
            gl.deleteTexture(asset.texture);
            this.metrics.resourceDeletions.textures += 1;
            asset.texture = null;
        }
        this.resources = this.#emptyResources();
        this.lastOutputTarget = null;
    }

    #isWebGL2(gl) {
        return typeof WebGL2RenderingContext !== 'undefined'
            && gl instanceof WebGL2RenderingContext;
    }
}
