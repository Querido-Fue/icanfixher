import { getData } from 'data/data_handler.js';
import {
    getCanvasOffset,
    getDisplaySystem,
    getScaleRatio,
    measureText,
    render
} from 'display/display_system.js';
import { OverlaySession } from 'overlay/_overlay_session.js';
import { getSetting } from 'runtime/runtime_settings.js';
import { createFontString, truncateTextToWidth } from 'util/font_util.js';
import { AeroLiveWidgets, vertical, wrapBroadcastText } from './_aero_live_widgets.mjs';
import {
    getAeroLiveHeroAnimationFrame,
    resolveAeroLiveHeroPose
} from './_aero_live_hero_animation.mjs';
import { broadcastText, clamp, clock, delta, displayedViewerCount, integer, number, text } from './_aero_live_display_text.mjs';
import { AeroLiveWallpaperEffectPass } from './_aero_live_wallpaper_effect_pass.js';

const AERO_CONSTANTS = getData('AERO_LIVE_SCENE_CONSTANTS');
const UI = AERO_CONSTANTS.UI;
const COLORS = AERO_CONSTANTS.COLORS;
const WALLPAPER = AERO_CONSTANTS.ASSET.WALLPAPER || {};
const TOPIC_SELECT_ARTWORK = AERO_CONSTANTS.ASSET.TOPIC_SELECT_ARTWORK || {};
const TOPIC_SELECT_ARTWORK_PATH = TOPIC_SELECT_ARTWORK.PATH || '';
const LIVE_STAGE_BACKGROUND_PATH = AERO_CONSTANTS.ASSET.LIVE_STAGE_BACKGROUND_PATH || '';
const DONATION_ALERT_GIF_PATH = AERO_CONSTANTS.ASSET.DONATION_ALERT_GIF_PATH || '';
const HERO_POSE_PATHS = AERO_CONSTANTS.ASSET.HERO_POSE_PATHS || {};
const HERO_EXPRESSION_POSES = AERO_CONSTANTS.ASSET.HERO_EXPRESSION_POSES || {};
const HERO_FALLBACK_POSE = AERO_CONSTANTS.ASSET.HERO_FALLBACK_POSE || 'neutral';
const FONT_FAMILY = 'Pretendard Variable, arial';
const GLASS_STYLE = Object.freeze({
    BLUR: 20,
    TINT_STRENGTH: 0.12,
    EDGE_STRENGTH: 0.26,
    REFRACTION_STRENGTH: 2,
    SHADOW_RADIUS: 9,
    SHADOW_OFFSET_Y: 4
});
const DONATION_ALERT_SECONDS = Math.max(
    1,
    Number(AERO_CONSTANTS.UI?.DONATION_ALERT_SECONDS) || 5.5
);
/**
 * I Can Fix Her!의 Canvas 표현과 텍스트 레이아웃을 전담합니다.
 */
export class AeroLiveRenderer {
    /**
     * 라이브 배경과 히로인 pose 이미지를 경로별로 한 번씩 미리 불러옵니다.
     */
    constructor() {
        this.destroyed = false;
        this.glassSession = null;
        this.glassSessionInitialized = false;
        this.lastBackdropRevision = '';
        this.contentLayer = 'ui';
        this.wallpaperEffectPass = null;
        this.wallpaperRenderedThisFrame = false;
        this.wallpaperAssetRecords = [];
        this.wallpaperAssets = {};
        this.topicSelectArtwork = {
            path: TOPIC_SELECT_ARTWORK_PATH,
            image: null,
            ready: false,
            failed: !TOPIC_SELECT_ARTWORK_PATH
        };
        this.liveStageBackground = {
            path: LIVE_STAGE_BACKGROUND_PATH,
            image: null,
            ready: false,
            failed: false
        };
        this.liveStageBackgroundRenderedThisFrame = false;
        this.donationAlertAsset = {
            path: DONATION_ALERT_GIF_PATH,
            image: null,
            ready: false,
            failed: !DONATION_ALERT_GIF_PATH
        };
        this.donationAlertEventKey = '';
        this.donationAlertStartedAt = 0;
        this.donationAlertDomGif = null;
        this.donationAlertDomGifEventKey = '';
        this.donationAlertDomGifFailed = false;
        this.tutorialVignetteCanvas = null;
        this.tutorialVignetteContext = null;
        this.tutorialVignetteSignature = '';
        this.disableTransparency = typeof getSetting === 'function'
            && getSetting('disableTransparency') === true;
        this.heroReady = false;
        this.heroFailed = false;
        this.heroPoses = new Map();
        this.heroAssetRecords = [];
        this.heroSemanticPose = null;
        this.heroSemanticPoseChangedAt = 0;
        this.heroBeatId = '';
        this.heroBeatChangedAt = 0;
        this.heroResponseKey = '';
        this.heroResponseChangedAt = 0;
        this.heroEventKey = '';
        this.heroEventChangedAt = 0;
        this.lastDrawMode = null;
        this.heroVisualStatus = null;
        const recordsByPath = new Map();
        this.textRows = new Map();
        this.widgets = new AeroLiveWidgets(options => this.#drawContent(options), (...args) => this.#label(...args));
        const pendingLoads = [this.widgets.load(AERO_CONSTANTS.ASSET.BROADCAST_ICONS_PATH)];
        const wallpaperLoads = [];

        const wallpaperPaths = {
            base: WALLPAPER.BASE_PATH,
            normal: WALLPAPER.NORMAL_PATH,
            waterMask: WALLPAPER.WATER_MASK_PATH,
            cursorMask: WALLPAPER.CURSOR_MASK_PATH
        };
        for (const [key, rawPath] of Object.entries(wallpaperPaths)) {
            const path = String(rawPath || '').trim();
            const record = {
                key,
                path,
                image: null,
                ready: false,
                failed: false
            };
            this.wallpaperAssetRecords.push(record);
            this.wallpaperAssets[key] = record;
            if (!path) {
                record.failed = true;
                continue;
            }
            const image = new Image();
            record.image = image;
            const loadPromise = new Promise((resolve) => {
                const settle = (ready) => {
                    if (record.ready || record.failed) return;
                    record.ready = ready;
                    record.failed = !ready;
                    this.lastBackdropRevision = '';
                    resolve();
                };
                image.onload = () => settle(true);
                image.onerror = () => settle(false);
            });
            pendingLoads.push(loadPromise);
            wallpaperLoads.push(loadPromise);
            image.src = path;
        }

        if (LIVE_STAGE_BACKGROUND_PATH) {
            const image = new Image();
            const record = this.liveStageBackground;
            record.image = image;
            pendingLoads.push(new Promise((resolve) => {
                const settle = (ready) => {
                    if (record.ready || record.failed) return;
                    record.ready = ready;
                    record.failed = !ready;
                    resolve();
                };
                image.onload = () => settle(true);
                image.onerror = () => settle(false);
            }));
            image.src = LIVE_STAGE_BACKGROUND_PATH;
        } else {
            this.liveStageBackground.failed = true;
        }

        if (TOPIC_SELECT_ARTWORK_PATH) {
            const image = new Image();
            const record = this.topicSelectArtwork;
            record.image = image;
            pendingLoads.push(new Promise((resolve) => {
                const settle = (ready) => {
                    if (record.ready || record.failed) return;
                    record.ready = ready;
                    record.failed = !ready;
                    resolve();
                };
                image.onload = () => settle(true);
                image.onerror = () => settle(false);
            }));
            image.src = TOPIC_SELECT_ARTWORK_PATH;
        }

        if (DONATION_ALERT_GIF_PATH) {
            const image = new Image();
            const record = this.donationAlertAsset;
            record.image = image;
            pendingLoads.push(new Promise((resolve) => {
                const settle = (ready) => {
                    if (record.ready || record.failed) return;
                    record.ready = ready;
                    record.failed = !ready;
                    resolve();
                };
                image.onload = () => settle(true);
                image.onerror = () => settle(false);
            }));
            image.src = DONATION_ALERT_GIF_PATH;
        }

        for (const [rawPose, rawPath] of Object.entries(HERO_POSE_PATHS)) {
            const pose = String(rawPose || '').trim().toLowerCase();
            const path = String(rawPath || '').trim();
            if (!pose || !path) continue;

            let record = recordsByPath.get(path);
            if (!record) {
                const image = new Image();
                record = {
                    path,
                    image,
                    ready: false,
                    failed: false,
                    poses: []
                };
                recordsByPath.set(path, record);
                this.heroAssetRecords.push(record);
                pendingLoads.push(new Promise((resolve) => {
                    const settle = (ready) => {
                        if (record.ready || record.failed) return;
                        record.ready = ready;
                        record.failed = !ready;
                        resolve();
                    };
                    image.onload = () => settle(true);
                    image.onerror = () => settle(false);
                }));
                image.src = path;
            }
            record.poses.push(pose);
            this.heroPoses.set(pose, record);
        }

        this.wallpaperReadyPromise = Promise.all(wallpaperLoads).then(() => {
            if (this.destroyed) return;
            this.#ensureWallpaperEffectPass();
        });
        this.readyPromise = Promise.all(pendingLoads).then(() => {
            if (this.destroyed) return;
            this.#refreshHeroLoadState();
            this.#ensureWallpaperEffectPass();
        });
    }

    /**
     * wallpaper 네 장, 주제 선택 일러스트, 라이브 stage 배경과 히로인 이미지의 로드 성공 또는 실패가 확정될 때까지 기다립니다.
     * @returns {Promise<void>} 이미지 로드 완료 Promise입니다.
     */
    whenReady() {
        const heroSettled = this.heroReady || this.heroFailed;
        const wallpaperSettled = this.wallpaperAssetRecords.every((record) => record.ready || record.failed);
        const topicArtworkSettled = this.topicSelectArtwork.ready || this.topicSelectArtwork.failed;
        const liveStageSettled = this.liveStageBackground.ready || this.liveStageBackground.failed;
        const donationAlertSettled = this.donationAlertAsset.ready || this.donationAlertAsset.failed;
        return this.destroyed || (heroSettled && wallpaperSettled && topicArtworkSettled && liveStageSettled && donationAlertSettled)
            ? Promise.resolve()
            : this.readyPromise;
    }

    /**
     * NW 스모크와 진단에서 wallpaper asset·shader·simulation·blur 상태를 확인합니다.
     * @returns {object} wallpaper effect 진단 스냅샷입니다.
     */
    getWallpaperEffectStatus() {
        const assets = this.wallpaperAssetRecords.map((record) => ({
            key: record.key,
            src: record.image?.src || record.path || '',
            ready: record.ready === true,
            failed: record.failed === true,
            naturalWidth: record.image?.naturalWidth || 0,
            naturalHeight: record.image?.naturalHeight || 0
        }));
        const effectStatus = this.wallpaperEffectPass?.getStatus?.() || {};
        const overlayMetrics = this.glassSession?.getEffectMetrics?.() || null;
        return {
            ...effectStatus,
            ready: effectStatus.ready === true,
            failed: effectStatus.failed === true
                || this.wallpaperAssets.base?.failed === true,
            assets,
            assetMap: effectStatus.assets || {},
            passes: {
                ...(effectStatus.passes || {}),
                lastOrder: Array.isArray(overlayMetrics?.lastBackdropPassOrder)
                    ? [...overlayMetrics.lastBackdropPassOrder]
                    : []
            },
            renderedThisFrame: this.wallpaperRenderedThisFrame,
            blur: {
                sourceCount: overlayMetrics?.blurSourceCount || 0,
                canvasUploads: overlayMetrics?.canvasUploads || 0,
                refreshCount: overlayMetrics?.blurRefreshes || 0,
                backdropFrameSerial: overlayMetrics?.backdropFrameSerial ?? -1,
                sampledBackdropFrameSerial: overlayMetrics?.sampledBackdropFrameSerial ?? -1
            },
            overlay: overlayMetrics
        };
    }

    /** 이전 smoke 소비자용 호환 alias입니다. @returns {object} wallpaper 진단입니다. */
    getLiveBackdropAssetStatus() {
        return this.getWallpaperEffectStatus();
    }

    /**
     * 기존 방송 studio 배경 에셋의 로드 상태를 반환합니다.
     * @returns {{ready:boolean,failed:boolean,renderedThisFrame:boolean,src:string,naturalWidth:number,naturalHeight:number}}
     */
    getLiveStageBackgroundAssetStatus() {
        const record = this.liveStageBackground || {};
        return {
            ready: record.ready === true,
            failed: record.failed === true,
            renderedThisFrame: this.liveStageBackgroundRenderedThisFrame === true,
            src: record.image?.src || record.path || '',
            naturalWidth: record.image?.naturalWidth || 0,
            naturalHeight: record.image?.naturalHeight || 0
        };
    }

    /** 주제 선택 원화의 로드 상태를 반환합니다. */
    getTopicSelectArtworkAssetStatus() {
        const record = this.topicSelectArtwork || {};
        return {
            ready: record.ready === true,
            failed: record.failed === true,
            src: record.image?.src || record.path || '',
            naturalWidth: record.image?.naturalWidth || 0,
            naturalHeight: record.image?.naturalHeight || 0
        };
    }

    /**
     * 실행 중 변경된 투명도 설정을 AERO 전용 overlay session에 전달합니다.
     * @param {object} [changedSettings={}] - 변경된 런타임 설정입니다.
     */
    applyRuntimeSettings(changedSettings = {}) {
        if (changedSettings.disableTransparency === undefined) {
            return;
        }
        this.disableTransparency = changedSettings.disableTransparency === true;
        this.glassSession?.setDisableTransparency?.(this.disableTransparency);
        this.lastBackdropRevision = '';
    }

    /**
     * NW 스모크와 진단에서 비밀정보 없이 표정 에셋 로드 상태를 확인합니다.
     * @returns {{ready:boolean,failed:boolean,requestedCount:number,readyCount:number,failedCount:number,assets:Array<object>}} 로드 요약입니다.
     */
    getHeroAssetStatus() {
        const records = Array.isArray(this.heroAssetRecords) ? this.heroAssetRecords : [];
        return {
            ready: this.heroReady,
            failed: this.heroFailed,
            requestedCount: records.length,
            readyCount: records.filter((record) => record.ready).length,
            failedCount: records.filter((record) => record.failed).length,
            assets: records.map((record) => ({
                poses: [...record.poses],
                expressions: [...record.poses],
                src: record.image?.src || record.path,
                ready: record.ready,
                failed: record.failed,
                naturalWidth: record.image?.naturalWidth || 0,
                naturalHeight: record.image?.naturalHeight || 0
            })),
            activeVisual: this.heroVisualStatus
                ? {
                    ...this.heroVisualStatus,
                    motion: { ...this.heroVisualStatus.motion }
                }
                : null
        };
    }

    /**
     * 현재 Scene 표현 컨텍스트를 Canvas에 그립니다.
     * @param {object} context - Scene이 제공하는 읽기 전용 표현 상태입니다.
     */
    draw(context) {
        if (this.destroyed || !context) return;
        this.context = context;
        const previousMode = this.lastDrawMode;
        this.lastDrawMode = context.mode;
        if (context.mode === 'live' && previousMode !== 'live') {
            this.#resetHeroMotionTimeline(context.elapsedVisualSeconds);
            this.#resetDonationAlertTimeline(context.elapsedVisualSeconds);
        } else if (context.mode !== 'live') {
            this.#hideDonationAlertDomGif();
        }
        this.liveStageBackgroundRenderedThisFrame = false;
        this.#ensureGlassSession();
        if (context.mode === 'live') {
            // 촬영 화면이 모든 픽셀을 덮는 동안 아래쪽 수면 시뮬레이션과 블러 갱신을 중단합니다.
            this.wallpaperRenderedThisFrame = false;
            this.wallpaperEffectPass?.setPaused?.(true);
            this.#live();
        } else {
            this.#backdrop();
            this.#syncGlassBackdropRevision();
            if (context.mode === 'nickname') this.#entryGlass(context.layout.nicknamePanel);
            else if (context.mode === 'topicSelect') this.#entryGlass(context.layout.topicPanel);
            else if (context.mode === 'results') this.#results();
        }
        if (context.mode !== 'live') this.#toast();
        if (context.earlyEndModalOpen) this.#modal();
        if (context.tutorial?.active) this.#tutorial();
    }

    /**
     * 이미지 핸들러와 Scene 참조를 정리합니다.
     */
    destroy() {
        this.destroyed = true;
        this.widgets = null;
        this.textRows.clear();
        for (const record of this.heroAssetRecords) {
            if (record.image) {
                record.image.onload = null;
                record.image.onerror = null;
            }
            record.image = null;
        }
        this.heroPoses.clear();
        this.heroAssetRecords = [];
        this.heroReady = false;
        this.heroFailed = false;
        this.heroSemanticPose = null;
        this.heroSemanticPoseChangedAt = 0;
        this.heroBeatId = '';
        this.heroBeatChangedAt = 0;
        this.heroResponseKey = '';
        this.heroResponseChangedAt = 0;
        this.heroEventKey = '';
        this.heroEventChangedAt = 0;
        this.lastDrawMode = null;
        this.heroVisualStatus = null;
        for (const record of this.wallpaperAssetRecords) {
            if (record.image) {
                record.image.onload = null;
                record.image.onerror = null;
            }
            record.image = null;
        }
        this.wallpaperEffectPass?.destroy?.();
        this.wallpaperEffectPass = null;
        this.wallpaperAssetRecords = [];
        this.wallpaperAssets = {};
        this.wallpaperRenderedThisFrame = false;
        if (this.topicSelectArtwork?.image) {
            this.topicSelectArtwork.image.onload = null;
            this.topicSelectArtwork.image.onerror = null;
        }
        this.topicSelectArtwork = {
            path: TOPIC_SELECT_ARTWORK_PATH,
            image: null,
            ready: false,
            failed: true
        };
        if (this.liveStageBackground?.image) {
            this.liveStageBackground.image.onload = null;
            this.liveStageBackground.image.onerror = null;
        }
        this.liveStageBackground = {
            path: LIVE_STAGE_BACKGROUND_PATH,
            image: null,
            ready: false,
            failed: true
        };
        this.liveStageBackgroundRenderedThisFrame = false;
        this.#disposeDonationAlertDomGif();
        this.tutorialVignetteCanvas = null;
        this.tutorialVignetteContext = null;
        this.tutorialVignetteSignature = '';
        if (this.donationAlertAsset?.image) {
            this.donationAlertAsset.image.onload = null;
            this.donationAlertAsset.image.onerror = null;
        }
        this.donationAlertAsset = {
            path: DONATION_ALERT_GIF_PATH,
            image: null,
            ready: false,
            failed: true
        };
        this.donationAlertEventKey = '';
        this.donationAlertStartedAt = 0;
        this.glassSession?.effectSurface?.canvas?.classList?.remove('aero-live-wallpaper');
        this.glassSession?.release?.();
        this.glassSession = null;
        this.glassSessionInitialized = true;
        this.lastBackdropRevision = '';
        this.contentLayer = 'ui';
        this.context = null;
    }

    /** 엔진 초기화가 끝난 첫 draw에서만 glass surface를 지연 생성합니다. @private */
    #ensureGlassSession() {
        if (this.glassSessionInitialized || this.destroyed) {
            return;
        }
        this.glassSessionInitialized = true;
        this.glassSession = this.#createGlassSession();
        this.glassSession?.effectSurface?.canvas?.classList?.add('aero-live-wallpaper');
        this.portrait = globalThis.matchMedia?.('(max-aspect-ratio: 11/10)');
        this.smallScreen = globalThis.matchMedia?.('(max-width: 760px), (max-height: 425px)');
        this.contentLayer = this.glassSession?.uiLayerId || 'ui';
    }

    /** wallpaper asset이 settle된 뒤 scene 전용 GPU pass를 한 번만 준비합니다. @private */
    #ensureWallpaperEffectPass() {
        if (this.wallpaperEffectPass || this.destroyed) {
            return;
        }
        const assetsSettled = this.wallpaperAssetRecords.every((record) => record.ready || record.failed);
        if (!assetsSettled) {
            return;
        }
        const baseRecord = this.wallpaperAssets.base;
        if (!baseRecord?.ready || !baseRecord.image) {
            return;
        }
        try {
            this.wallpaperEffectPass = new AeroLiveWallpaperEffectPass({
                assets: Object.fromEntries(Object.entries(this.wallpaperAssets).map(([key, record]) => [
                    key,
                    record?.ready ? record.image : null
                ])),
                parameters: WALLPAPER
            });
        } catch {
            this.wallpaperEffectPass = null;
        }
    }

    /** 후원 발생 때만 재생할 GIF를 한 번 불러옵니다. @private */
    #ensureDonationAlertAsset() {
        const record = this.donationAlertAsset;
        if (this.destroyed
            || !record?.path
            || record.image
            || record.ready
            || record.failed) {
            return;
        }
        try {
            const image = new Image();
            record.image = image;
            const settle = (ready) => {
                if (this.destroyed || record.ready || record.failed) {
                    return;
                }
                record.ready = ready;
                record.failed = !ready;
            };
            image.onload = () => settle(true);
            image.onerror = () => settle(false);
            image.src = record.path;
        } catch {
            record.failed = true;
        }
    }

    /** wallpaper animation을 지정 주기로 양자화해 공유 blur texture만 저빈도로 갱신합니다. @private */
    #syncGlassBackdropRevision() {
        if (!this.wallpaperRenderedThisFrame || !this.glassSession?.isGlassEnabled?.()) {
            return;
        }
        const c = this.context || {};
        const effectStatus = this.wallpaperEffectPass?.getStatus?.() || {};
        const refreshHz = Math.max(1, number(WALLPAPER.BLUR_REFRESH_HZ, 10));
        const wallpaperPaused = effectStatus.paused === true || c.tutorial?.active === true;
        const bucket = wallpaperPaused
            ? 'paused'
            : Math.floor(Math.max(0, number(c.elapsedVisualSeconds)) * refreshHz);
        const revision = [
            effectStatus.mode || 'static',
            number(effectStatus.resourceRevision),
            Math.round(number(c.WW)),
            Math.round(number(c.WH)),
            bucket
        ].join(':');
        if (revision === this.lastBackdropRevision) {
            return;
        }
        this.lastBackdropRevision = revision;
        this.glassSession.invalidateBlur();
    }

    /** 실제 backdrop을 샘플링하는 전용 glass/effect 및 선명한 2D content surface를 만듭니다. @private */
    #createGlassSession({ layer = 0, orderSequence = 0, blurUpdateMode = 'dirty' } = {}) {
        const displaySystem = typeof getDisplaySystem === 'function' ? getDisplaySystem() : null;
        if (!displaySystem || typeof OverlaySession !== 'function') {
            return null;
        }
        try {
            return new OverlaySession({
                displaySystem,
                layer,
                dim: 0,
                transparent: true,
                glOverlay: true,
                blurUpdateMode,
                effects: {},
                orderSequence,
                disableTransparency: this.disableTransparency
            });
        } catch {
            return null;
        }
    }

    /** 유리 위의 텍스트와 장식을 전용 2D surface 또는 기본 UI 레이어에 그립니다. @private */
    #drawContent(options) {
        render(this.contentLayer || 'ui', options);
    }

    /** 로드된 표정 수를 기준으로 전체 에셋 상태를 갱신합니다. @private */
    #refreshHeroLoadState() {
        const records = this.heroAssetRecords;
        this.heroReady = records.some((record) => record.ready);
        this.heroFailed = records.length === 0 || records.every((record) => record.failed);
    }

    /** 요청 frame, 의미 pose, 기본 pose, 첫 성공 에셋 순으로 안전한 레코드를 반환합니다. @private */
    #heroRecordForPose(value, semanticPose = HERO_FALLBACK_POSE) {
        const pose = String(value || '').trim().toLowerCase();
        const requested = this.heroPoses.get(pose);
        if (requested?.ready && requested.image) return requested;
        const semanticFallback = this.heroPoses.get(String(semanticPose || '').trim().toLowerCase());
        if (semanticFallback?.ready && semanticFallback.image) return semanticFallback;
        const fallback = this.heroPoses.get(HERO_FALLBACK_POSE);
        if (fallback?.ready && fallback.image) return fallback;
        return this.heroAssetRecords.find((record) => record.ready && record.image) || null;
    }

    /** 세로 화면에서는 한가운데 잘라서 채운 배경의 실제 좌표계로 마우스를 변환합니다. */
    #wallpaperPointer() {
        const c = this.context;
        const pointer = c.wallpaperPointer;
        if (!pointer || !this.portrait?.matches || (c.mode !== 'nickname' && c.mode !== 'topicSelect')) {
            return pointer || null;
        }
        const scale = window.innerHeight * getScaleRatio() / c.WH;
        return {
            x: c.WW / 2 + (pointer.x - c.WW / 2) / scale,
            y: c.WH / 2 + (pointer.y - c.WH / 2) / scale,
            leftDown: pointer.leftDown
        };
    }

    /** 이식한 WebGL wallpaper 또는 안전한 정적·절차식 폴백 backdrop을 그립니다. @private */
    #backdrop() {
        const c = this.context;
        this.wallpaperRenderedThisFrame = false;
        this.#ensureWallpaperEffectPass();
        const tutorialActive = c.tutorial?.active === true || c.earlyEndModalOpen;
        this.wallpaperEffectPass?.setPaused?.(tutorialActive);
        if (this.wallpaperEffectPass && this.glassSession?.effectLayerId) {
            this.wallpaperRenderedThisFrame = this.glassSession.renderBackdropEffect({
                effectPass: this.wallpaperEffectPass,
                elapsedSeconds: Math.max(0, number(c.elapsedVisualSeconds)),
                deltaSeconds: Math.max(0, number(c.deltaVisualSeconds)),
                pointer: this.#wallpaperPointer(),
                viewport: c.layout?.backdrop || {
                    x: 0,
                    y: 0,
                    w: c.WW,
                    h: c.WH
                }
            });
            if (this.wallpaperRenderedThisFrame) {
                return;
            }
        }

        const baseRecord = this.wallpaperAssets.base;
        if (baseRecord?.ready && baseRecord.image) {
            render('ui', {
                shape: 'rect',
                x: 0,
                y: 0,
                w: c.WW,
                h: c.WH,
                fill: COLORS.SKY_HAZE || '#E8FCFF'
            });
            render('ui', {
                shape: 'image',
                image: baseRecord.image,
                sx: 0,
                sy: 0,
                sw: Math.max(1, number(baseRecord.image.naturalWidth || baseRecord.image.width, 1920)),
                sh: Math.max(1, number(baseRecord.image.naturalHeight || baseRecord.image.height, 1080)),
                x: c.layout?.backdrop?.x ?? c.UIOffsetX,
                y: c.layout?.backdrop?.y ?? 0,
                w: c.layout?.backdrop?.w ?? c.UIWW,
                h: c.layout?.backdrop?.h ?? c.WH,
                smoothing: true
            });
            return;
        }
        const backdropTime = Math.floor(Math.max(0, number(c.elapsedVisualSeconds)) * 10) / 10;
        const horizonY = c.WH * .54;
        const skyDeep = COLORS.SKY_DEEP || COLORS.SKY_TOP;
        const skyMid = COLORS.SKY_MID || COLORS.AQUA;
        const skyHaze = COLORS.SKY_HAZE || COLORS.SKY_BOTTOM;
        render('ui', {
            shape: 'rect', x: 0, y: 0, w: c.WW, h: c.WH,
            fill: {
                type: 'linear', x1: 0, y1: 0, x2: 0, y2: c.WH,
                stops: [
                    { offset: 0, color: skyDeep },
                    { offset: .38, color: skyMid },
                    { offset: .56, color: skyHaze },
                    { offset: .7, color: '#9DEAF1' },
                    { offset: 1, color: '#E9FDFF' }
                ]
            }
        });

        const sunX = c.UIOffsetX + c.UIWW * .83;
        const sunY = c.WH * .14;
        [110, 72, 38].forEach((radius, index) => {
            render('ui', {
                shape: 'circle', x: sunX, y: sunY, radius: radius * c.WH / 720,
                fill: index === 2 ? '#FFFBD9' : COLORS.GLASS_WHITE,
                alpha: [.08, .12, .72][index],
                shadowBlur: index === 2 ? 14 : 0,
                shadowColor: 'rgba(255,246,190,0.46)'
            });
        });

        this.#cloud(c.UIOffsetX + c.UIWW * .13, c.WH * .16, c.UIWW * .00105, .8, 0);
        this.#cloud(c.UIOffsetX + c.UIWW * .43, c.WH * .09, c.UIWW * .00082, .62, 1.7);
        this.#cloud(c.UIOffsetX + c.UIWW * .72, c.WH * .29, c.UIWW * .00095, .72, 3.2);
        this.#cloud(c.UIOffsetX + c.UIWW * .93, c.WH * .2, c.UIWW * .0007, .58, 4.4);

        render('ui', {
            shape: 'rect', x: c.UIOffsetX, y: horizonY - c.WH * .035, w: c.UIWW, h: c.WH * .11,
            fill: {
                type: 'linear', x1: 0, y1: horizonY - c.WH * .035, x2: 0, y2: horizonY + c.WH * .075,
                stops: [
                    { offset: 0, color: 'rgba(255,255,255,0)' },
                    { offset: .44, color: 'rgba(255,255,255,0.72)' },
                    { offset: .7, color: 'rgba(255,183,235,0.2)' },
                    { offset: 1, color: 'rgba(255,255,255,0)' }
                ]
            }
        });

        const gridColor = COLORS.AERO_VIOLET || '#9A85FF';
        for (let index = -8; index <= 8; index += 1) {
            render('ui', {
                shape: 'line',
                x1: c.UIOffsetX + c.UIWW * .5,
                y1: horizonY,
                x2: c.UIOffsetX + c.UIWW * (.5 + index * .095),
                y2: c.WH,
                stroke: gridColor,
                lineWidth: 1,
                alpha: .075
            });
        }
        for (let index = 1; index <= 8; index += 1) {
            const progress = index / 8;
            const y = horizonY + (c.WH - horizonY) * progress * progress;
            render('ui', {
                shape: 'line', x1: c.UIOffsetX, y1: y, x2: c.UIOffsetX + c.UIWW, y2: y,
                stroke: gridColor, lineWidth: 1, alpha: .07 + progress * .025
            });
        }

        [[.06, .72, 27], [.18, .8, 42], [.39, .66, 19], [.66, .16, 31], [.82, .76, 48], [.95, .36, 23]].forEach((seed, index) => {
            this.#backdropBubble(
                c.UIOffsetX + c.UIWW * seed[0],
                c.WH * seed[1] + Math.sin(backdropTime * .55 + index) * 7,
                seed[2] * c.WH / 720,
                index
            );
        });
    }

    /** 여러 원과 광택 띠로 흐릿한 구름 덩어리를 만듭니다. @private */
    #cloud(x, y, scale, alpha, phase) {
        const backdropTime = Math.floor(Math.max(0, number(this.context.elapsedVisualSeconds)) * 10) / 10;
        const drift = Math.sin(backdropTime * .12 + phase) * 10;
        const lobes = [[-70, 5, 38], [-28, -12, 52], [18, 0, 43], [58, 8, 31]];
        lobes.forEach(([offsetX, offsetY, radius]) => {
            render('ui', {
                shape: 'circle',
                x: x + drift + offsetX * scale,
                y: y + offsetY * scale,
                radius: Math.max(8, radius * scale),
                fill: COLORS.CLOUD_WHITE || COLORS.GLASS_WHITE,
                alpha,
                shadowBlur: Math.max(4, 9 * scale),
                shadowColor: 'rgba(210,246,255,0.3)'
            });
        });
        render('ui', {
            shape: 'roundRect',
            x: x + drift - 82 * scale,
            y: y + 5 * scale,
            w: 164 * scale,
            h: Math.max(14, 36 * scale),
            radius: 999,
            fill: COLORS.CLOUD_WHITE || COLORS.GLASS_WHITE,
            alpha: alpha * .94
        });
    }

    /** 투명 테두리와 작은 반사점이 있는 진주광 기포를 그립니다. @private */
    #backdropBubble(x, y, radius, index) {
        const pink = COLORS.AERO_PINK || '#FF86D7';
        this.#backdropBubbleShell(x, y, radius, pink, index);
        render('ui', {
            shape: 'circle',
            x: x - radius * .31,
            y: y - radius * .34,
            radius: Math.max(2, radius * .12),
            fill: COLORS.GLASS_WHITE,
            alpha: .76,
            shadowBlur: Math.max(2, radius * .08),
            shadowColor: 'rgba(245,254,255,0.5)'
        });
    }

    /** 기포 외피를 별도 메서드로 그려 테스트 가능한 배경 draw command를 유지합니다. @private */
    #backdropBubbleShell(x, y, radius, accent, index) {
        render('ui', {
            shape: 'circle', x, y, radius,
            fill: index % 2 === 0 ? 'rgba(235,254,255,0.11)' : 'rgba(255,225,250,0.1)',
            stroke: index % 2 === 0 ? COLORS.GLASS_BORDER : accent,
            lineWidth: Math.max(1.2, radius * .055),
            alpha: .58,
            shadowBlur: Math.max(2, radius * .08),
            shadowColor: index % 2 === 0 ? 'rgba(71,216,255,0.12)' : 'rgba(255,134,215,0.12)'
        });
    }

    /** 입력과 주제 선택은 네이티브 컨트롤로 표시하고 뒤의 유리만 셰이더에서 합성합니다. */
    #entryGlass(rect) {
        if (!rect || this.portrait?.matches || this.smallScreen?.matches) return;
        this.#panel(rect, {
            fill: 'rgba(218,247,255,.48)',
            tintColor: '#D3F4FF',
            edgeStrength: .42,
            shadowColor: 'rgba(3,46,85,.38)',
            shadowRadius: rect.h * .046,
            shadowOffsetY: rect.h * .018
        });
    }

    /** 방송 카메라를 먼저 채우고 상단 정보와 자막, 실시간 채팅만 영상 위로 얹습니다. */
    #live() {
        this.#hero();
        this.#topBar();
        this.#producer();
        this.#chatPanel();
        this.#donation();
    }

    #topBar() {
        const c = this.context;
        const { topBar: r, endButton, pixelScale: u, portrait } = c.layout;
        const { metrics: m = {}, topic, elapsedSeconds } = c.snapshot || {};
        const cy = r.y + r.h/2, mid = { baseline: 'middle', weight: 710 };
        this.#glassStrip(r);
        const pill = { x: r.x + 8*u, y: cy - 14*u, w: (portrait ? 55 : 68)*u, h: 28*u };
        this.widgets.face(pill, 'red', 0, pill.h/2);
        this.#drawContent({ shape: 'circle', x: pill.x + (portrait ? 12 : 15)*u, y: cy, radius: 3.9*u, fill: '#fff' });
        this.#label('LIVE', pill.x + (portrait ? 20 : 25)*u, cy, (portrait ? 12.5 : 14.2)*u, '#fff', mid);
        const x = r.x + (portrait ? 73 : 89)*u;
        const title = topic?.title || '방송';
        this.#label(title, x, cy - (portrait ? 9 : 0)*u, (portrait ? 15 : 18.5)*u, '#fff',
            { ...mid, weight: 765, maxWidth: (portrait ? 93 : 122)*u });
        this.widgets.icon('clock', portrait ? x + 7*u : r.x + 224*u, cy + (portrait ? 9 : 0)*u, (portrait ? 14 : 20)*u);
        this.#label(clock(elapsedSeconds), portrait ? x + 19*u : r.x + 238*u, cy + (portrait ? 9 : 0)*u,
            (portrait ? 12.8 : 16.5)*u, '#dbf9ff', { ...mid, weight: 615 });
        const right = r.x + r.w;
        const stats = [
            ['audience', '시청자', displayedViewerCount(m.viewers) + '명', 192, -10],
            ['won', '후원금', integer(m.revenue) + '원', 107, 10]
        ];
        for (const [symbol, name, value, offset, dy] of stats) {
            const iconX = right - (portrait ? 86 : offset)*u;
            const y = cy + (portrait ? dy*u : 0);
            this.widgets.icon(symbol, iconX, y, (portrait ? 19 : 26)*u);
            this.#label(value, iconX + (portrait ? 13 : 19)*u, y, (portrait ? 13.6 : 16.5)*u, '#fff',
                { ...mid, weight: 730, maxWidth: (portrait ? 67 : name === '시청자' ? 49 : 81)*u });
        }
        if (portrait) {
            this.widgets.face(endButton, 'white');
            this.widgets.icon('stop', endButton.x + endButton.w/2, endButton.y + endButton.h/2, 28*u);
        } else {
            this.widgets.button(endButton, '방송 종료', {
                icon: 'stop', size: 15.7*u, hover: clamp(c.endButton?.hoverValue, 0, 1),
                disabled: c.endButton?.aeroDisabled && !c.tutorial?.active
            });
        }
    }

    #glassStrip(r) {
        this.#drawContent({
            shape: 'roundRect', ...r, radius: 13*this.context.layout.pixelScale,
            fill: vertical(r, [[0, 'rgba(37,83,113,.84)'], [.45, 'rgba(9,52,83,.83)'],
                [.5, 'rgba(5,41,68,.84)'], [1, 'rgba(15,58,84,.78)']]),
            stroke: 'rgba(226,252,255,.75)', lineWidth: Math.max(1, this.context.layout.pixelScale),
            shadowBlur: 10, shadowColor: 'rgba(5,26,51,.42)'
        });
    }

    #producer() {
        const c = this.context;
        const { pixelScale: u, producerFrame, metricRects, rowMetrics, portrait } = c.layout;
        this.#glassStrip(producerFrame);
        const m = c.snapshot?.metrics || {};
        const data = [
            ['스트레스', m.stress, '#fe5578', '#ffbecb'],
            ['호감도', m.affection, '#9ee839', '#c8ffa4'],
            ['여론', m.opinion, '#4dbeff', '#c5ebff'],
            ['참여도', m.engagement, '#2cdcc8', '#9dfef4']
        ];
        data.forEach(([label, value, fill, ink], i) => {
            const r = metricRects[i];
            const v = Math.round(number(value));
            const shown = i === 2 ? delta(v) : v + '%';
            const y = r.y + 7*u;
            const size = (portrait ? 12.2 : 14.8)*u;
            this.#label(label, r.x, y, size, '#fff', { baseline: 'middle', weight: 615 });
            this.#label(shown, r.x + r.w, y, size + (portrait ? 0 : 1.2)*u, ink,
                { baseline: 'middle', align: 'right', weight: 770 });
            this.widgets.bar({ x: r.x, y: r.y + (rowMetrics ? 20 : 21)*u, w: r.w, h: (portrait ? 6 : 7)*u },
                i === 2 ? (v + 100) / 200 : v / 100, fill);
        });
    }

    #donation() {
        const c = this.context;
        const preview = c.tutorial?.active && c.tutorial.target === 'producer';
        const d = preview ? {
            author: '시청자', amount: 5000, timeRemainingSeconds: c.timerMaximums.donation,
            text: '오늘 방송 재밌어요! 다음 방송도 기다릴게요.'
        } : c.snapshot?.activeDonation;
        if (!d) return;
        const { donationArea: card, pixelScale: u } = c.layout;
        const left = card.x + 14*u, right = card.x + card.w - 14*u;
        this.#drawContent({
            shape: 'roundRect', ...card, radius: 13*u,
            fill: vertical(card, [[0,'#fffef6'], [.43,'#fff7da'], [.6,'#ffdf8d'], [1,'#f8be58']]),
            stroke: '#fff7dd', lineWidth: 1.5*u, shadowBlur: 15*u, shadowColor: '#52331188'
        });
        const remaining = Math.max(0, number(d.timeRemainingSeconds));
        const time = c.inputClassificationPending ? '응답 대기' : Math.ceil(remaining) + '초';
        const mid = { baseline: 'middle', weight: 735 };
        const y = card.y + 20*u;
        this.widgets.icon('gift', left + 12*u, y, 27*u);
        this.#label(d.author || d.viewer_id || '시청자', left + 33*u, y, 15.1*u, '#763303',
            { ...mid, maxWidth: card.w - 228*u });
        this.#label(integer(d.amount) + '원 후원', right - 85*u, y, 16.3*u, '#8c3911',
            { ...mid, align: 'right', maxWidth: 99*u, weight: 815 });
        this.#label(time, right, y, 14.5*u, remaining <= 5 ? '#b10933' : '#67410c', { ...mid, align: 'right' });
        this.#wrapped(d.text, left, card.y + 39*u, card.w - 28*u, 15*u, '#412e19', 2, 'left', { weight: 600 });
        this.widgets.bar({ x: left, y: card.y + 84*u, w: card.w - 28*u, h: 7*u },
            remaining / c.timerMaximums.donation, remaining <= 5 ? '#ef2952' : '#e68601');
        for (const button of c.donationButtons) {
            this.widgets.button(this.#buttonRect(button), button.aeroData.label, {
                icon: button.aeroData.id, stack: true, iconSize: 29*u,
                size: 13.6*u, hover: clamp(button.hoverValue, 0, 1), disabled: !preview && button.aeroDisabled
            });
        }
    }

    /** 방송실과 캐릭터를 화면 폭에 맞추고 대사를 그립니다. @private */
    #hero() {
        const c = this.context;
        const stage = c.layout.heroStage;
        const dialogue = c.layout.heroDialogue;
        const beat = c.snapshot?.currentBeat || {};
        const coreResponsePending = !!c.snapshot?.activeCoreChat;
        const activeExpression = c.heroResponseText
            ? (c.heroResponseExpression || beat.expression)
            : beat.expression;
        const visualSeconds = Math.max(0, number(c.elapsedVisualSeconds));
        const semanticPose = resolveAeroLiveHeroPose({
            topicId: c.snapshot?.topic?.id,
            expression: activeExpression,
            expressionPoses: HERO_EXPRESSION_POSES
        });
        if (semanticPose !== this.heroSemanticPose) {
            this.heroSemanticPose = semanticPose;
            this.heroSemanticPoseChangedAt = visualSeconds;
        }
        const motionProfile = this.#resolveHeroMotionProfile(beat, semanticPose, visualSeconds);
        const animationFrame = getAeroLiveHeroAnimationFrame({
            pose: semanticPose,
            elapsedSeconds: visualSeconds,
            poseAgeSeconds: visualSeconds - this.heroSemanticPoseChangedAt,
            motionState: motionProfile.state,
            motionStateAgeSeconds: motionProfile.ageSeconds,
            emotion: activeExpression
        });
        const heroRecord = this.#heroRecordForPose(animationFrame.assetKey, semanticPose);
        const heroImage = heroRecord?.image || null;
        this.heroVisualStatus = {
            topicId: c.snapshot?.topic?.id || null,
            beatId: beat.id || null,
            expression: String(activeExpression || ''),
            pose: semanticPose,
            assetKey: animationFrame.assetKey,
            motionState: animationFrame.motionState,
            motionStateAgeSeconds: motionProfile.ageSeconds,
            resolvedPoses: heroRecord ? [...heroRecord.poses] : [],
            src: heroRecord?.image?.src || heroRecord?.path || '',
            motion: { ...animationFrame.motion }
        };
        this.#drawLiveStageBackground(stage);
        const heroImageRect = c.layout.actor;
        if (heroImage) this.#imageUpperBody(heroImageRect, heroImage, animationFrame.motion);
        else this.#label('카메라 연결 중', stage.x + stage.w/2, stage.y + stage.h/2, this.#size(2.8), '#fff',
            { baseline: 'middle', align: 'center', shadowBlur: 6, shadowColor: '#083650' });
        this.#donationAlert(stage);
        this.#dialogue(dialogue, beat, coreResponsePending);
    }

    #dialogue(rect, beat, core) {
        const c = this.context, u = c.layout.pixelScale;
        const { portrait, compact } = c.layout;
        const offset = (portrait ? 16 : 23)*u;
        this.#panel(rect, {
            role: 'live-dialogue', contentOnly: true, alpha: 1,
            fill: vertical(rect, [[0,'rgba(18,79,115,.8)'], [.47,'rgba(4,43,73,.86)'], [1,'rgba(0,37,60,.8)']]),
            stroke: 'rgba(210,250,255,.84)', innerStroke: '#86c9d7', shadowRadius: 14, lineWidth: 1.3*u,
            shadowColor: 'rgba(2,22,50,.44)', topSheenAlpha: .32
        });
        const left = rect.x + offset, right = rect.x + rect.w - offset;
        const top = rect.y + (portrait || compact ? 23 : 28)*u;
        const title = core ? '채팅 관리' : '아쿠아';
        const titleInk = core ? '#ffe38a' : '#85f7f4';
        this.widgets.icon(core ? 'chat' : 'mic', left + 10*u, top, 24*u);
        this.#label(title, left + 31*u, top, (portrait ? 17.2 : 19.6)*u, titleInk, { baseline: 'middle', weight: 705 });
        if (!core && c.heroResponseText && c.heroResponseLabel) {
            this.#label(c.heroResponseLabel, left + 103*u, top, 14.3*u, '#e2f7ff', { baseline: 'middle', weight: 540 });
        }
        const total = Math.max(1, Math.min(5, number(beat.total, 5)));
        const current = clamp(number(beat.index) + 1, 1, total);
        this.#label((portrait ? '' : '방송 진행 ') + current + ' / ' + total, right - 102*u, top, 13.4*u, '#dbf2ff',
            { baseline: 'middle', align: 'right', weight: 570 });
        for (let i = 0; i < total; i++) {
            const segment = { x: right - (total - i)*18*u, y: top - 3.6*u, w: 14.5*u, h: 7.2*u };
            this.#drawContent({
                ...segment, shape: 'roundRect', radius: 99,
                fill: i < current ? vertical(segment, [[0,'#e9ffa4'],[.4,'#b3ee55'],[1,'#77bc17']]) : '#436a83',
                stroke: i < current ? '#dcffa1' : '#6e93aa', lineWidth: Math.max(.6, .85*u)
            });
        }
        const canChat = number(c.snapshot?.resources?.playerMessagesRemaining) > 0;
        let message = c.heroResponseText || beat.heroText || '방송을 준비하고 있어요.';
        if (core) {
            if (c.inputClassificationPending) message = '보낸 채팅을 확인하고 있어요. 응답 시간은 잠시 멈춥니다.';
            else if (c.selectedCoreChatId) message = '이 채팅에 어떻게 대응할까요? 강퇴, 삭제, 무시 중에서 골라 주세요.';
            else message = canChat ? '강조된 메시지를 선택하거나 채팅으로 직접 답해 주세요.' : '채팅창에서 강조된 메시지를 선택해 주세요.';
        }
        const width = rect.w - 2*offset;
        const weight = 570;
        let size = (portrait ? 16.5 : compact ? 17.8 : 20)*u;
        const wrap = () => this.#textLines(message, createFontString({ weight, sizePx: size, family: FONT_FAMILY }), width, 4);
        let lines = wrap();
        if (lines.length >= 4) {
            size *= .88;
            lines = wrap();
        }
        const available = rect.h - (top - rect.y) - (portrait ? 20 : 24)*u;
        const spacing = Math.min(size * 1.35, available / Math.max(1, lines.length));
        const y = top + 13*u + available*.5 - (lines.length - 1) * spacing*.5;
        lines.forEach((line, i) => this.#label(line, left, y + i*spacing,
            size, '#fff', { weight, baseline: 'middle', maxWidth: width, shadowBlur: 2*u, shadowColor: '#042c44' }));
    }

    /**
     * 모드 전환 뒤 이전 방송의 cue 시간이 새 방송에 이어지지 않도록 시각 타임라인을 초기화합니다.
     * @param {*} elapsedSeconds - 현재 명시적 시각 시간입니다.
     * @private
     */
    #resetHeroMotionTimeline(elapsedSeconds) {
        const visualSeconds = Math.max(0, number(elapsedSeconds));
        this.heroSemanticPose = null;
        this.heroSemanticPoseChangedAt = visualSeconds;
        this.heroBeatId = '';
        this.heroBeatChangedAt = visualSeconds;
        this.heroResponseKey = '';
        this.heroResponseChangedAt = visualSeconds;
        this.heroEventKey = '';
        this.heroEventChangedAt = visualSeconds;
    }

    /** 방송 전환 뒤 이전 후원 알림이 새 방송에 이어지지 않도록 초기화합니다. @private */
    #resetDonationAlertTimeline(elapsedSeconds) {
        this.donationAlertEventKey = '';
        this.donationAlertStartedAt = Math.max(0, number(elapsedSeconds));
        this.#hideDonationAlertDomGif();
    }

    /**
     * Canvas/WebGL 합성 경로 밖에서 GIF의 네이티브 프레임 재생을 유지할 DOM 이미지를 만듭니다.
     * @returns {HTMLImageElement|null} 재생용 이미지입니다.
     * @private
     */
    #ensureDonationAlertDomGif() {
        if (this.destroyed || this.donationAlertDomGif) {
            return this.donationAlertDomGif;
        }
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
            return null;
        }
        const host = document.getElementById?.('overlaylayerhost');
        if (!host?.appendChild) {
            return null;
        }
        try {
            const image = document.createElement('img');
            image.alt = '';
            image.draggable = false;
            image.setAttribute?.('aria-hidden', 'true');
            image.onload = () => {
                this.donationAlertDomGifFailed = false;
            };
            image.onerror = () => {
                this.donationAlertDomGifFailed = true;
                if (image.style) {
                    image.style.display = 'none';
                    image.style.opacity = '0';
                }
            };
            Object.assign(image.style, {
                position: 'absolute',
                display: 'none',
                pointerEvents: 'none',
                userSelect: 'none',
                objectFit: 'contain',
                zIndex: '2',
                transform: 'translateZ(0)',
                willChange: 'transform, opacity'
            });
            host.appendChild(image);
            this.donationAlertDomGif = image;
            return image;
        } catch {
            return null;
        }
    }

    /** 후원 GIF DOM 오버레이를 숨깁니다. @private */
    #hideDonationAlertDomGif() {
        const image = this.donationAlertDomGif;
        if (image?.style) {
            image.style.display = 'none';
            image.style.opacity = '0';
        }
        this.donationAlertDomGifEventKey = '';
    }

    /** 후원 GIF DOM 오버레이와 리스너를 정리합니다. @private */
    #disposeDonationAlertDomGif() {
        const image = this.donationAlertDomGif;
        if (image) {
            image.onload = null;
            image.onerror = null;
            image.removeAttribute?.('src');
            if (image.parentNode?.removeChild) {
                image.parentNode.removeChild(image);
            }
        }
        this.donationAlertDomGif = null;
        this.donationAlertDomGifEventKey = '';
        this.donationAlertDomGifFailed = false;
    }

    /**
     * GIF를 Canvas 대신 네이티브 이미지 요소에서 재생하도록 현재 카드 위치를 동기화합니다.
     * @param {{x:number,y:number,w:number,h:number}} graphic - Canvas 좌표계의 GIF 사각형입니다.
     * @param {number} alpha - 현재 알림 투명도입니다.
     * @param {string} eventKey - 후원 식별 키입니다.
     * @returns {boolean} 네이티브 GIF 오버레이 사용 여부입니다.
     * @private
     */
    #syncDonationAlertDomGif(graphic, alpha, eventKey) {
        const image = this.#ensureDonationAlertDomGif();
        const path = this.donationAlertAsset?.path;
        if (!image?.style || !path) {
            return false;
        }
        if (eventKey !== this.donationAlertDomGifEventKey) {
            this.donationAlertDomGifEventKey = eventKey;
            this.donationAlertDomGifFailed = false;
            image.removeAttribute?.('src');
            image.src = path;
        }
        if (this.donationAlertDomGifFailed) {
            return false;
        }
        const scaleRatio = Math.max(.0001, number(
            typeof getScaleRatio === 'function' ? getScaleRatio() : 1,
            1
        ));
        const canvasOffset = typeof getCanvasOffset === 'function'
            ? getCanvasOffset()
            : { x: 0, y: 0 };
        const host = image.parentNode;
        const insideOverlayHost = host?.id === 'overlaylayerhost';
        const offsetX = insideOverlayHost ? 0 : number(canvasOffset?.x);
        const offsetY = insideOverlayHost ? 0 : number(canvasOffset?.y);
        Object.assign(image.style, {
            display: 'block',
            left: `${offsetX + graphic.x / scaleRatio}px`,
            top: `${offsetY + graphic.y / scaleRatio}px`,
            width: `${graphic.w / scaleRatio}px`,
            height: `${graphic.h / scaleRatio}px`,
            opacity: `${clamp(alpha, 0, 1)}`
        });
        return true;
    }

    /** 캐릭터 오른쪽 위에 후원자·금액·메시지와 GIF를 잠시 표시합니다. @private */
    #donationAlert(stage) {
        const c = this.context;
        const donation = c.snapshot?.activeDonation;
        if (!donation || !stage || c.earlyEndModalOpen) {
            if (!donation) this.donationAlertEventKey = '';
            this.#hideDonationAlertDomGif();
            return;
        }

        const eventKey = [
            donation.id,
            donation.donationId,
            donation.author,
            donation.amount,
            donation.text
        ].map((value) => text(value, 180)).join('\u0001');
        const visualSeconds = Math.max(0, number(c.elapsedVisualSeconds));
        if (eventKey !== this.donationAlertEventKey) {
            this.donationAlertEventKey = eventKey;
            this.donationAlertStartedAt = visualSeconds;
        }

        const ageSeconds = Math.max(0, visualSeconds - this.donationAlertStartedAt);
        if (ageSeconds >= DONATION_ALERT_SECONDS) {
            this.#hideDonationAlertDomGif();
            return;
        }
        this.#ensureDonationAlertAsset();

        const fadeIn = clamp(ageSeconds / .22, 0, 1);
        const fadeOut = clamp((DONATION_ALERT_SECONDS - ageSeconds) / .45, 0, 1);
        const alpha = fadeIn * fadeOut;
        const { donationAlert, portrait, pixelScale: u } = c.layout;
        const card = { ...donationAlert, y: donationAlert.y + (1 - fadeIn)*6*u };
        if (alpha <= 0) {
            this.#hideDonationAlertDomGif();
            return;
        }
        const graphicSize = Math.min(card.w*.85, card.h*(portrait ? .72 : .6));
        const graphic = {
            x: card.x + (card.w - graphicSize) / 2,
            y: card.y,
            w: graphicSize,
            h: graphicSize
        };
        const gif = this.donationAlertAsset?.ready
            ? this.donationAlertAsset.image
            : null;
        const gifPlayingNatively = this.#syncDonationAlertDomGif(graphic, alpha, eventKey);
        if (!gifPlayingNatively && gif) {
            this.#drawContent({
                shape: 'image',
                image: gif,
                sx: 0,
                sy: 0,
                sw: Math.max(1, number(gif.naturalWidth || gif.width, 1)),
                sh: Math.max(1, number(gif.naturalHeight || gif.height, 1)),
                ...graphic,
                smoothing: true,
                alpha
            });
        } else if (!gifPlayingNatively) {
            this.#drawContent({
                shape: 'circle',
                x: graphic.x + graphic.w / 2,
                y: graphic.y + graphic.h / 2,
                radius: graphic.w * .42,
                fill: COLORS.AQUA,
                alpha: alpha * .7
            });
            this.#label('♥', graphic.x + graphic.w / 2, graphic.y + graphic.h / 2, graphic.h * .46, COLORS.GLASS_WHITE, {
                align: 'center',
                baseline: 'middle',
                weight: 950,
                alpha
            });
        }

        const mid = {
            align: 'center', baseline: 'middle', weight: 800, maxWidth: card.w, alpha,
            shadowColor: '#051729', shadowBlur: 4*u
        };
        const cx = card.x + card.w/2;
        const y = card.y + graphicSize;
        const pill = { x: card.x, y, w: card.w, h: (portrait ? 26 : 52)*u };
        this.#drawContent({
            shape: 'roundRect', ...pill, radius: 12*u, fill: 'rgba(1,36,59,.79)',
            stroke: 'rgba(253,252,212,.75)', lineWidth: u, alpha
        });
        if (!portrait) this.#label(donation.author || donation.viewer_id || '시청자', cx, y + 14*u, 15*u, '#fff',
            { ...mid, weight: 695 });
        const caption = integer(donation.amount) + (portrait ? '원' : '원 후원');
        this.#label(caption, cx, y + (portrait ? 13 : 35)*u, (portrait ? 14.8 : 19.4)*u, '#ffe875', mid);
    }

    /**
     * 현재 방송 상황을 겹치지 않는 단일 히로인 motion 상태로 바꿉니다.
     * cue 시각은 pose 전환과 분리해 같은 표정의 새 사건도 파형 시작점부터 재생합니다.
     * @param {object} beat - 현재 방송 비트입니다.
     * @param {string} semanticPose - 현재 물리 pose입니다.
     * @param {number} visualSeconds - 현재 명시적 시각 시간입니다.
     * @returns {{state:string,ageSeconds:number}} motion 상태와 경과 시간입니다.
     * @private
     */
    #resolveHeroMotionProfile(beat, semanticPose, visualSeconds) {
        const c = this.context;
        const beatId = String(beat?.id || '');
        if (beatId !== this.heroBeatId) {
            this.heroBeatId = beatId;
            this.heroBeatChangedAt = visualSeconds;
        }

        const responseText = String(c.heroResponseText || '');
        const responseKey = responseText
            ? `${String(c.heroResponseLabel || '')}:${String(c.heroResponseExpression || '')}:${responseText}`
            : '';
        if (responseKey) {
            if (responseKey !== this.heroResponseKey) {
                this.heroResponseKey = responseKey;
                this.heroResponseChangedAt = visualSeconds;
            }
        } else {
            this.heroResponseKey = '';
            this.heroResponseChangedAt = visualSeconds;
        }

        const donation = c.snapshot?.activeDonation || null;
        const core = c.snapshot?.activeCoreChat || null;
        const eventType = donation ? 'donation' : (core ? 'core' : '');
        const event = donation || core;
        const eventIdentity = event
            ? String(event.id || event.donationId || event.coreChatId || event.author || event.text || 'active')
            : '';
        const eventKey = eventType ? `${eventType}:${eventIdentity}` : '';
        if (eventKey) {
            if (eventKey !== this.heroEventKey) {
                this.heroEventKey = eventKey;
                this.heroEventChangedAt = visualSeconds;
            }
        } else {
            this.heroEventKey = '';
            this.heroEventChangedAt = visualSeconds;
        }

        if (c.earlyEndModalOpen) {
            return { state: 'still', ageSeconds: 0 };
        }
        if (responseKey) {
            return {
                state: 'speaking',
                ageSeconds: Math.max(0, visualSeconds - this.heroResponseChangedAt)
            };
        }
        if (c.inputClassificationPending) {
            return { state: 'listening', ageSeconds: 0 };
        }
        if (eventKey) {
            return {
                state: eventType,
                ageSeconds: Math.max(0, visualSeconds - this.heroEventChangedAt)
            };
        }

        const beatAgeSeconds = Math.max(0, visualSeconds - this.heroBeatChangedAt);
        if (beatId && beatAgeSeconds < 0.9) {
            return { state: 'beat', ageSeconds: beatAgeSeconds };
        }
        return {
            state: semanticPose === 'controller' ? 'controller' : 'idle',
            ageSeconds: beatAgeSeconds
        };
    }

    /** 방송실 반대편 카메라를 여백 없이 맞추되 원본 비율을 보존합니다. */
    #drawLiveStageBackground(stage) {
        const image = this.liveStageBackground?.ready && this.liveStageBackground.image;
        if (!image) {
            this.#drawContent({ shape: 'rect', ...stage, fill: vertical(stage, [[0,'#387795'], [1,'#146778']]) });
            return;
        }
        const target = stage;
        const scale = Math.max(target.w / image.naturalWidth, target.h / image.naturalHeight);
        const sw = target.w / scale, sh = target.h / scale;
        this.#drawContent({
            shape: 'image', image, sx: (image.naturalWidth - sw) / 2,
            sy: (image.naturalHeight - sh) / 2, sw, sh, ...target,
            smoothing: true
        });
        this.liveStageBackgroundRenderedThisFrame = true;
    }

    #chatPanel() {
        const c = this.context;
        const { chatTitleBar: r, freeChatCount: counter, pixelScale: u } = c.layout;
        const { playerMessagesRemaining: left = 0 } = c.snapshot?.resources || {};
        const cy = counter.y + counter.h/2;
        // 실제 시청 화면처럼 채팅 글이 영상 위에 바로 올라오고 입력 도구만 고정됩니다.
        this.#drawContent({
            shape: 'roundRect', ...r, radius: 9*u,
            fill: vertical(r, [[0,'rgba(4,39,60,.51)'], [1,'rgba(3,31,54,.75)']])
        });
        if (c.toastText && c.toastSecondsRemaining > 0) {
            this.#drawContent({
                shape: 'roundRect', ...r, radius: 9*u,
                fill: '#0b304c', stroke: '#ffe798', lineWidth: u
            });
            this.widgets.icon('info', r.x + 20*u, cy, 23*u);
            this.#label(c.toastText, r.x + 37*u, cy, 14.7*u, '#fff4c4',
                { weight: 670, baseline: 'middle', maxWidth: r.w - 45*u });
        } else {
            this.#chatHeading(r, counter, left, cy);
        }
        if (c.tutorial?.active) this.#tutorialChatPreview(c.tutorial.target);
        else if (c.snapshot?.activeCoreChat && c.coreRow) {
            this.#coreChat(c.snapshot.activeCoreChat, c.coreRow.rect, !!c.selectedCoreChatId);
        }
        if (c.selectedCoreChatId) this.#coreActions();
    }

    #chatHeading(r, counter, left, cy) {
        const c = this.context, u = c.layout.pixelScale;
        this.widgets.icon('chat', r.x + 22*u, cy, 24*u);
        const title = c.inputClassificationPending ? '전송 중' : '실시간 채팅';
        this.#label(title, r.x + 40*u, cy, 15.3*u, '#ecfcff',
            { baseline: 'middle', weight: 695 });
        const remaining = c.inputClassificationPending && c.snapshot?.activeDonation
            ? '응답 시간 일시 정지' : '남은 채팅 ' + integer(left) + '회';
        this.#label(remaining, counter.x + counter.w - 67*u, cy, 14*u,
            '#f7ffff', { baseline: 'middle', align: 'right', weight: 620 });
        for (let i = 0; i < 3; i++) {
            const x = counter.x + counter.w - (2 - i)*16*u - 18*u;
            const d = { x: x - 5.6*u, y: cy - 5.6*u, w: 11.2*u, h: 11.2*u };
            this.#drawContent({
                shape: 'circle', x, y: cy, radius: 5.6*u, lineWidth: Math.max(.7,u),
                fill: vertical(d, i < left
                    ? [[0,'#abf8ff'],[.48,'#2cbee1'],[.52,'#0969b1'],[1,'#1dc1e5']]
                    : [[0,'#88acbd'],[1,'#e5f4fc']]),
                stroke: i < left ? '#1167a1' : '#769eae'
            });
            if (i < left) this.#drawContent({ shape: 'circle', x: x - 1.2*u, y: cy - 2.6*u, radius: 1.45*u, fill: 'white' });
        }
    }

    #coreActions(preview = false) {
        const c = this.context, u = c.layout.pixelScale;
        c.layout.coreActionRects.forEach((rect, index) => {
            const button = c.coreButtons[index];
            const label = rect.id === 'kick' ? '강퇴 ' + integer(c.snapshot.resources.kicksRemaining) + '회'
                : button.aeroData.label;
            this.widgets.button(rect, label, {
                color: rect.id === 'kick' ? 'pink' : 'white', size: 15*u,
                hover: clamp(button.hoverValue, 0, 1),
                disabled: !preview && button.aeroDisabled
            });
        });
    }

    /** 안내 중에는 클릭 가능한 DOM을 숨긴 채 실제 목록과 같은 간격에 예시를 표시합니다. */
    #tutorialChatPreview(target) {
        const c = this.context, u = c.layout.pixelScale;
        const { composer: box, chatExample, coreExample } = c.layout;
        const field = { ...box, w: box.w * .8125 };
        this.#drawContent({ shape: 'roundRect', ...field, radius: 8*u, fill: '#fff', stroke: '#6292af', lineWidth: u });
        this.#label(c.playerName, field.x + 12*u, field.y + field.h/2, 13.5*u, '#075782',
            { maxWidth: 74*u, weight: 690, baseline: 'middle' });
        this.#label('채팅을 입력하세요', field.x + 90*u, field.y + field.h/2, 14*u, '#486c80',
            { baseline: 'middle', weight: 490 });
        this.widgets.button({ ...box, x: box.x + box.w * .83, w: box.w * .17 }, '전송', { color: 'blue', size: 14*u });
        if (target === 'chat-send' || target === 'free-chat-count') {
            this.#normalChat({ author: '시청자', text: '방송 시작했다!' }, { ...chatExample, h: 40*u });
            this.#normalChat({ author: c.playerName, text: '아쿠아, 안녕!' },
                { ...chatExample, y: chatExample.y + 46*u, h: 40*u });
        }
        if (target === 'core') {
            this.#coreChat({ author: '시청자', text: '이런 식으로 계속 방송할 거야?', timeRemainingSeconds: 7 }, coreExample, true);
            this.#coreActions(true);
        }
    }

    #normalChat(chat, row) {
        const u = this.context.layout.pixelScale;
        const width = Math.min(row.w, 288*u);
        this.#drawContent({
            shape: 'roundRect', ...row, w: width, radius: 13*u,
            fill: 'rgba(3,43,70,.87)', stroke: '#9ceeff', lineWidth: 1.3*u
        });
        this.#label(chat.author, row.x + 13*u, row.y + row.h/2, 15.8*u, '#9cffff',
            { baseline: 'middle', weight: 720, maxWidth: width*.38 });
        this.#label(chat.text, row.x + width*.45, row.y + row.h/2, 16.2*u, '#fff',
            { baseline: 'middle', weight: 520, maxWidth: width*.5 });
    }

    #coreChat(chat, row, selected) {
        const c = this.context, u = c.layout.pixelScale;
        const block = { ...row, h: row.h - 2*u };
        const colors = selected
            ? [[0,'#fff7d4'],[1,'#ffe38d']]
            : [[0,'#fff8f3'],[1,'#ffe4ce']];
        this.#drawContent({
            shape: 'roundRect', ...block, radius: 7*u,
            fill: vertical(block, colors), stroke: selected ? '#c17a05' : '#d26028', lineWidth: 1.3*u
        });
        const left = row.x + 12*u;
        const headerY = row.y + 16*u;
        this.#label('핵심', left, headerY, 13*u, '#a23314', { baseline: 'middle', weight: 780 });
        this.#label(chat.author || chat.viewer_id || '시청자', left + 35*u, headerY, 13.8*u, '#6b3815',
            { baseline: 'middle', weight: 650, maxWidth: row.w * .55 });
        this.#label(c.inputClassificationPending ? '전송 중' : selected ? '선택 해제' : '관리하기 ›', row.x + row.w - 12*u, headerY, 13.5*u, '#763009',
            { align: 'right', baseline: 'middle', weight: 760 });
        this.#wrapped(chat.text, left, row.y + 31*u, row.w - 24*u, 15*u, '#422413', 2, 'left', { weight: 650 });
        const duration = Math.max(.001, number(c.timerMaximums?.core, 9));
        const remaining = number(chat.timeRemainingSeconds ?? c.snapshot.activeCoreChat?.timeRemainingSeconds);
        this.widgets.bar({ x: row.x, y: row.y + row.h - 7*u, w: row.w, h: 7*u }, remaining / duration, '#df3856');
    }

    /** 방송 결과 요약과 재시작 버튼을 그립니다. @private */
    #results() {
        const c = this.context;
        const result = c.snapshot?.result || {};
        const start = result.startMetrics || {};
        const m = result.finalMetrics || c.snapshot?.metrics || {};
        const metricDelta = result.metricDelta || {};
        const s = c.snapshot?.stats || {};
        const core = result.coreChats || {};
        const moderation = result.moderation || {};
        const playerMessages = result.playerMessages || {};
        const donations = result.donations || {};
        const endType = result.endType || c.snapshot?.endType || 'normal';
        const endLabels = { normal: '방송 완료', early: '조기 종료', emergency: '긴급 종료' };
        const endColor = endType === 'emergency' ? COLORS.NEGATIVE : endType === 'early' ? COLORS.WARNING : COLORS.POSITIVE;
        const center = c.UIOffsetX + c.UIWW / 2;
        this.#label(endLabels[endType] || '방송 종료', center, c.WH * .085, this.#size(UI.TITLE_FONT_WH), endColor, { align: 'center', weight: 950 });
        this.#label(`${text(c.snapshot?.topic?.title || result.topic?.title || 'I Can Fix Her!', 50)} · ${clock(result.durationSeconds ?? c.snapshot?.elapsedSeconds)}`, center, c.WH * .145, this.#size(UI.SUBTITLE_FONT_WH), COLORS.INK, { align: 'center', weight: 850 });

        const outer = { x: c.UIOffsetX + c.UIWW * .065, y: c.WH * .19, w: c.UIWW * .87, h: c.WH * .58 };
        const left = { x: outer.x, y: outer.y, w: outer.w * .39, h: outer.h };
        const right = { x: left.x + left.w + c.layout.gap, y: outer.y, w: outer.w - left.w - c.layout.gap, h: outer.h };
        this.#panel(left, { fill: COLORS.GLASS_FILL_STRONG, tintStrength: .14 });
        this.#panel(right, { fill: COLORS.GLASS_FILL_STRONG, tintColor: COLORS.AERO_PINK || COLORS.SKY_HAZE, tintStrength: .06 });
        const leftX = left.x + left.w * .065;
        const leftW = left.w * .87;
        this.#label('시청자와 최종 지표', leftX, left.y + left.h * .07, this.#size(UI.SUBTITLE_FONT_WH), COLORS.DEEP_BLUE, { baseline: 'middle', weight: 950 });
        const viewerGap = Math.max(4, c.layout.gap * .45);
        const viewerCardW = (leftW - viewerGap * 2) / 3;
        const viewerCardY = left.y + left.h * .12;
        const viewerCardH = left.h * .125;
        [
            ['시작', displayedViewerCount(start.viewers), COLORS.INK],
            ['종료', displayedViewerCount(m.viewers), COLORS.AQUA],
            ['최고 동시', displayedViewerCount(result.peakViewers ?? m.peakViewers ?? m.viewers), COLORS.DEEP_BLUE]
        ].forEach((item, index) => this.#resultStat(item[0], item[1], {
            x: leftX + index * (viewerCardW + viewerGap), y: viewerCardY, w: viewerCardW, h: viewerCardH
        }, item[2], true));

        const positiveRatio = clamp(result.positiveViewerRatio ?? (number(m.viewers) > 0 ? number(m.positiveViewers) / number(m.viewers) * 100 : 0), 0, 100);
        const negativeRatio = clamp(100 - positiveRatio, 0, 100);
        const splitY = left.y + left.h * .265;
        this.#resultStat('긍정 시청자', `${displayedViewerCount(m.positiveViewers)}명 · ${positiveRatio.toFixed(1)}%`, { x: leftX, y: splitY, w: leftW, h: left.h * .072 }, COLORS.POSITIVE);
        this.#resultStat('부정 시청자', `${displayedViewerCount(m.negativeViewers)}명 · ${negativeRatio.toFixed(1)}%`, { x: leftX, y: splitY + left.h * .079, w: leftW, h: left.h * .072 }, COLORS.NEGATIVE);

        const meters = [
            [`스트레스 Δ${delta(metricDelta.stress)}`, m.stress, COLORS.NEGATIVE, false],
            [`호감도 Δ${delta(metricDelta.affection)}`, m.affection, COLORS.POSITIVE, false],
            ['최종 여론', m.opinion, COLORS.DEEP_BLUE, true],
            ['최종 참여도', m.engagement, COLORS.AQUA, false]
        ];
        meters.forEach((row, index) => this.#meter(row[0], row[1], row[2], {
            x: leftX,
            y: left.y + left.h * (.435 + index * .105),
            w: leftW,
            h: left.h * .09
        }, row[3]));
        this.#resultStat('총 후원금', `${integer(donations.revenue ?? m.revenue)}원`, { x: leftX, y: left.y + left.h * .875, w: leftW, h: left.h * .085 }, COLORS.POSITIVE);

        const rightX = right.x + right.w * .05;
        const rightW = right.w * .9;
        this.#label('프로듀서 리포트', rightX, right.y + right.h * .07, this.#size(UI.SUBTITLE_FONT_WH), COLORS.DEEP_BLUE, { baseline: 'middle', weight: 950 });
        const report = [
            ['핵심 채팅 성공', `${integer(core.succeeded ?? s.coreChatsSucceeded)}/${integer(core.presented ?? s.coreChatsPresented)}건`, COLORS.DEEP_BLUE],
            ['긍정 채팅 오강퇴', `${integer(core.wrongPositiveKicks ?? s.wrongPositiveKicks)}건`, COLORS.NEGATIVE],
            ['강퇴 · 삭제', `${integer(moderation.kicksUsed ?? s.kicksUsed)}회 · ${integer(moderation.deletedMessages ?? s.coreChatsDeleted)}건`, COLORS.NEGATIVE],
            ['후원 적절 대응', `${integer(donations.appropriate ?? s.donationsAppropriate)}건`, COLORS.POSITIVE],
            ['후원 실패', `${integer(donations.failed ?? s.donationFailures)}건`, COLORS.WARNING],
            ['후원 총 발생', `${integer(donations.presented ?? s.donationsPresented)}건`, COLORS.AQUA]
        ];
        const reportGap = Math.max(4, c.layout.gap * .5);
        const reportW = (rightW - reportGap) / 2;
        report.forEach((item, index) => {
            const column = index % 2;
            const rowIndex = Math.floor(index / 2);
            this.#resultStat(item[0], item[1], {
                x: rightX + column * (reportW + reportGap),
                y: right.y + right.h * (.125 + rowIndex * .105),
                w: reportW,
                h: right.h * .085
            }, item[2]);
        });

        const intentLabels = { praise: '칭찬·응원', rebuttal: '반박·중재', provocation: '선동·자극', neutral: '중립', blocked: '전송 불가' };
        const intents = Array.isArray(playerMessages.intents)
            ? playerMessages.intents.slice(0, 3).map((intent) => intentLabels[intent] || text(intent, 18))
            : [];
        while (intents.length < 3) intents.push('미사용');
        const intentRect = { x: rightX, y: right.y + right.h * .45, w: rightW, h: right.h * .105 };
        this.#drawContent({ shape: 'roundRect', ...intentRect, radius: this.#radius() * .5, fill: 'rgba(66,224,208,0.13)' });
        this.#label(`자유 채팅 판정 · ${integer(playerMessages.used ?? s.playerMessagesUsed)}/3회`, intentRect.x + intentRect.w * .035, intentRect.y + intentRect.h * .25, this.#size(UI.SMALL_FONT_WH), COLORS.INK_MUTED, { baseline: 'middle', weight: 850 });
        this.#label(intents.map((intent, index) => `${index + 1} ${intent}`).join('  ·  '), intentRect.x + intentRect.w * .035, intentRect.y + intentRect.h * .68, this.#size(UI.BODY_FONT_WH), COLORS.DEEP_BLUE, { baseline: 'middle', weight: 900, maxWidth: intentRect.w * .93 });

        const memories = Array.isArray(c.echoMemories) ? c.echoMemories : [];
        const latestMemory = memories[memories.length - 1];
        const memoryRect = {
            x: rightX,
            y: right.y + right.h * .585,
            w: rightW,
            h: right.h * .17
        };
        this.#drawContent({
            shape: 'roundRect',
            ...memoryRect,
            radius: this.#radius() * .5,
            fill: latestMemory ? 'rgba(154,133,255,0.14)' : 'rgba(95,203,255,0.1)'
        });
        this.#label(
            latestMemory ? `방송이 기억한 순간 · ${integer(memories.length)}개` : '주요 순간',
            memoryRect.x + memoryRect.w * .035,
            memoryRect.y + memoryRect.h * .2,
            this.#size(UI.SMALL_FONT_WH),
            latestMemory ? (COLORS.AERO_VIOLET || COLORS.AQUA) : COLORS.INK_MUTED,
            { baseline: 'middle', weight: 900, maxWidth: memoryRect.w * .93 }
        );
        if (latestMemory) {
            this.#label(
                `${c.playerName || '플레이어'} · ${latestMemory.playerMessage}`,
                memoryRect.x + memoryRect.w * .035,
                memoryRect.y + memoryRect.h * .43,
                this.#size(UI.SMALL_FONT_WH),
                COLORS.DEEP_BLUE,
                { baseline: 'middle', weight: 850, maxWidth: memoryRect.w * .93 }
            );
            this.#label(
                `AERO · ${latestMemory.heroReply}`,
                memoryRect.x + memoryRect.w * .035,
                memoryRect.y + memoryRect.h * .66,
                this.#size(UI.SMALL_FONT_WH),
                COLORS.INK,
                { baseline: 'middle', weight: 800, maxWidth: memoryRect.w * .93 }
            );
            if (latestMemory.callbackText) {
                this.#label(
                    `채팅 · ${latestMemory.callbackText}`,
                    memoryRect.x + memoryRect.w * .035,
                    memoryRect.y + memoryRect.h * .87,
                    this.#size(UI.SMALL_FONT_WH),
                    COLORS.INK_MUTED,
                    { baseline: 'middle', weight: 750, maxWidth: memoryRect.w * .93 }
                );
            }
        } else {
            const moments = Array.isArray(result.majorMoments) ? result.majorMoments : [];
            const momentLines = moments.slice(-2)
                .map((item) => text(item.text || item.label || item, 76))
                .filter(Boolean);
            const momentFontSize = this.#size(UI.SMALL_FONT_WH);
            momentLines.forEach((line, index) => {
                this.#label(`• ${line}`, memoryRect.x + memoryRect.w * .035, memoryRect.y + memoryRect.h * (.48 + index * .28), momentFontSize, COLORS.INK, { baseline: 'middle', weight: 750, maxWidth: memoryRect.w * .93 });
            });
        }
        const heroRect = { x: rightX, y: right.y + right.h * .785, w: rightW, h: right.h * .15 };
        this.#drawContent({ shape: 'roundRect', ...heroRect, radius: this.#radius() * .55, fill: COLORS.DARK_GLASS });
        this.#label('아쿠아의 한마디', heroRect.x + heroRect.w * .035, heroRect.y + heroRect.h * .25, this.#size(UI.SMALL_FONT_WH), COLORS.AQUA, { baseline: 'middle', weight: 900 });
        this.#wrapped(result.heroComment || '다음 방송에서도 함께해 줘.', heroRect.x + heroRect.w * .035, heroRect.y + heroRect.h * .47, heroRect.w * .93, this.#size(UI.BODY_FONT_WH), COLORS.GLASS_WHITE, 2);
        this.#button(c.resultRestartButton, '같은 주제 재방송', COLORS.DEEP_BLUE, COLORS.GLASS_BORDER, COLORS.GLASS_WHITE);
        this.#button(c.resultTopicsButton, '다른 주제 선택', COLORS.GLASS_FILL_STRONG, COLORS.DEEP_BLUE, COLORS.DEEP_BLUE);
    }

    /** 결과 화면의 짧은 라벨과 값을 한 행 또는 카드로 그립니다. @private */
    #resultStat(label, value, rect, color = COLORS.DEEP_BLUE, stacked = false) {
        this.#drawContent({ shape: 'roundRect', ...rect, radius: this.#radius() * .45, fill: 'rgba(95,203,255,0.13)' });
        if (stacked) {
            this.#label(label, rect.x + rect.w / 2, rect.y + rect.h * .28, this.#size(UI.SMALL_FONT_WH), COLORS.INK_MUTED, { align: 'center', baseline: 'middle', weight: 750, maxWidth: rect.w * .9 });
            this.#label(value, rect.x + rect.w / 2, rect.y + rect.h * .68, this.#size(UI.METRIC_FONT_WH), color, { align: 'center', baseline: 'middle', weight: 950, maxWidth: rect.w * .9 });
            return;
        }
        this.#label(label, rect.x + rect.w * .04, rect.y + rect.h / 2, this.#size(UI.SMALL_FONT_WH), COLORS.INK_MUTED, { baseline: 'middle', weight: 800, maxWidth: rect.w * .58 });
        this.#label(value, rect.x + rect.w * .96, rect.y + rect.h / 2, this.#size(UI.METRIC_FONT_WH), color, { align: 'right', baseline: 'middle', weight: 950, maxWidth: rect.w * .4 });
    }

    /** 첫 방송 전에 표시하는 포커스 비네팅과 안내 카드를 그립니다. @private */
    #tutorial() {
        const tutorial = this.context?.tutorial;
        if (!tutorial?.active || !tutorial.vignette) {
            return;
        }
        this.#drawTutorialVignette(tutorial.vignette);
    }

    /** 포커스 중심만 투명하게 남기는 재사용 가능한 비네팅 캔버스를 준비합니다. @private */
    #ensureTutorialVignetteCanvas() {
        const c = this.context;
        const width = Math.max(1, Math.round(number(c?.WW, 1)));
        const height = Math.max(1, Math.round(number(c?.WH, 1)));
        if (this.tutorialVignetteCanvas
            && this.tutorialVignetteContext
            && this.tutorialVignetteCanvas.width === width
            && this.tutorialVignetteCanvas.height === height) {
            return this.tutorialVignetteCanvas;
        }
        if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
            return null;
        }
        try {
            const canvas = document.createElement('canvas');
            const context = canvas.getContext?.('2d');
            if (!context) {
                return null;
            }
            canvas.width = width;
            canvas.height = height;
            this.tutorialVignetteCanvas = canvas;
            this.tutorialVignetteContext = context;
            this.tutorialVignetteSignature = '';
            return canvas;
        } catch {
            return null;
        }
    }

    /** 포커스 반경 바깥을 부드럽게 어둡게 하는 마스크를 그립니다. @private */
    #drawTutorialVignette(vignette) {
        const c = this.context;
        const alpha = clamp(number(vignette.alpha), 0, .92);
        if (alpha <= .001) {
            return;
        }
        const canvas = this.#ensureTutorialVignetteCanvas();
        const context = this.tutorialVignetteContext;
        if (!canvas || !context || typeof context.beginPath !== 'function') {
            this.#drawContent({
                shape: 'rect', x: 0, y: 0, w: c.WW, h: c.WH,
                fill: 'rgba(2,7,15,0.8)', alpha
            });
            return;
        }
        const centerX = clamp(number(vignette.x), 0, c.WW);
        const centerY = clamp(number(vignette.y), 0, c.WH);
        const radius = Math.max(1, number(vignette.radius, 1));
        const pixelScale = Math.max(1, number(c.layout?.pixelScale, 1));
        const sourceRect = vignette.rect || {
            x: centerX - radius * .74,
            y: centerY - radius * .52,
            w: radius * 1.48,
            h: radius * 1.04
        };
        const focusPadding = clamp(radius * .16, 14 * pixelScale, 56 * pixelScale);
        const focusRect = {
            x: number(sourceRect.x) - focusPadding,
            y: number(sourceRect.y) - focusPadding,
            w: Math.max(1, number(sourceRect.w, 1) + focusPadding * 2),
            h: Math.max(1, number(sourceRect.h, 1) + focusPadding * 2)
        };
        const cornerRadius = Math.min(
            Math.max(8 * pixelScale, Math.min(focusRect.w, focusRect.h) * .14),
            Math.min(focusRect.w, focusRect.h) * .5
        );
        const feather = clamp(
            Math.min(focusRect.w, focusRect.h) * .16,
            10 * pixelScale,
            34 * pixelScale
        );
        const signature = [
            Math.round(focusRect.x * 4),
            Math.round(focusRect.y * 4),
            Math.round(focusRect.w * 4),
            Math.round(focusRect.h * 4),
            Math.round(alpha * 1000)
        ].join(':');
        if (signature !== this.tutorialVignetteSignature) {
            this.tutorialVignetteSignature = signature;
            context.clearRect(0, 0, canvas.width, canvas.height);
            context.fillStyle = `rgba(2,7,15,${alpha})`;
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.save();
            context.globalCompositeOperation = 'destination-out';
            context.filter = `blur(${feather}px)`;
            context.fillStyle = 'rgba(0,0,0,1)';
            context.beginPath();
            context.moveTo(focusRect.x + cornerRadius, focusRect.y);
            context.lineTo(focusRect.x + focusRect.w - cornerRadius, focusRect.y);
            context.quadraticCurveTo(
                focusRect.x + focusRect.w,
                focusRect.y,
                focusRect.x + focusRect.w,
                focusRect.y + cornerRadius
            );
            context.lineTo(focusRect.x + focusRect.w, focusRect.y + focusRect.h - cornerRadius);
            context.quadraticCurveTo(
                focusRect.x + focusRect.w,
                focusRect.y + focusRect.h,
                focusRect.x + focusRect.w - cornerRadius,
                focusRect.y + focusRect.h
            );
            context.lineTo(focusRect.x + cornerRadius, focusRect.y + focusRect.h);
            context.quadraticCurveTo(
                focusRect.x,
                focusRect.y + focusRect.h,
                focusRect.x,
                focusRect.y + focusRect.h - cornerRadius
            );
            context.lineTo(focusRect.x, focusRect.y + cornerRadius);
            context.quadraticCurveTo(
                focusRect.x,
                focusRect.y,
                focusRect.x + cornerRadius,
                focusRect.y
            );
            context.closePath();
            context.fill();
            context.restore();
        }
        this.#drawContent({
            shape: 'image', image: canvas,
            x: 0, y: 0, w: c.WW, h: c.WH,
            smoothing: true
        });
    }

    /** 진행 화면의 글자가 확인창 안으로 비치지 않도록 별도 불투명 바탕을 놓습니다. */
    #modal() {
        const c = this.context;
        const { modal: rect, modalCancel, modalConfirm } = c.layout;
        const u = rect.w / 492;
        this.#drawContent({ shape: 'rect', x: 0, y: 0, w: c.WW, h: c.WH, fill: 'rgba(2,26,49,.62)' });
        this.#panel(rect, {
            contentOnly: true, alpha: 1,
            fill: vertical(rect, [[0,'#e6faff'],[.3,'#faffff'],[.78,'#e0f3fc'],[1,'#c2e6f7']]),
            stroke: '#fff', lineWidth: 1.5*u,
            shadowColor: 'rgba(2,25,52,.48)', shadowRadius: 24*u
        });
        this.widgets.icon('stop', rect.x + 51*u, rect.y + 48*u, 43*u);
        this.#label('방송을 조기 종료할까요?', rect.x + 84*u, rect.y + 48*u, 23.6*u, COLORS.INK, {
            baseline: 'middle', weight: 760
        });
        this.#label('Esc 취소', rect.x + rect.w - 28*u, rect.y + 48*u, 13.6*u, '#45687b',
            { align: 'right', baseline: 'middle', weight: 565 });
        this.#wrapped('현재 기록으로 방송을 마칩니다. 남은 후원 기회를 잃고 일부 시청자가 부정적으로 돌아섭니다.',
            rect.x + 35*u, rect.y + 85*u, rect.w - 70*u, 17*u, '#244865', 3, 'left', { weight: 530 });
        this.widgets.button(modalCancel, '계속 방송', {
            size: 16.5*u, hover: clamp(c.modalCancelButton?.hoverValue, 0, 1)
        });
        this.widgets.button(modalConfirm, '조기 종료', {
            color: 'red', size: 16.5*u, hover: clamp(c.modalConfirmButton?.hoverValue, 0, 1)
        });
    }

    /** 상태 안내 토스트를 그립니다. @private */
    #toast() {
        const c = this.context;
        if (!c.toastText || c.toastSecondsRemaining <= 0 || c.earlyEndModalOpen) return;
        const font = createFontString({ weight: 850, sizePx: this.#size(UI.BODY_FONT_WH), family: FONT_FAMILY });
        const toastText = this.#displayText(c.toastText, 500);
        const width = Math.min(c.UIWW * .66, Math.max(260, measureText(toastText, font) + 54));
        const height = Math.max(42, c.WH * .062);
        const rect = {
            x: c.UIOffsetX + (c.UIWW - width) / 2,
            y: c.WH * .89,
            w: width,
            h: height
        };
        const alpha = clamp(c.toastSecondsRemaining * 2, 0, 1);
        this.#drawContent({ shape: 'roundRect', ...rect, radius: 999, fill: COLORS.DARK_GLASS, stroke: COLORS.AQUA, lineWidth: 1.5, alpha });
        this.#label(toastText, rect.x + rect.w / 2, rect.y + rect.h / 2, this.#size(UI.BODY_FONT_WH), COLORS.GLASS_WHITE, { align: 'center', baseline: 'middle', weight: 850, maxWidth: rect.w - 36, alpha });
    }

    /** 상태 게이지를 그립니다. @private */
    #meter(label, value, color, rect, opinion = false) {
        const numeric = number(value);
        const percent = opinion ? clamp((numeric + 100) / 2, 0, 100) : clamp(numeric, 0, 100);
        const shown = opinion ? `${numeric > 0 ? '+' : ''}${Math.round(numeric)}` : `${Math.round(numeric)}%`;
        this.#label(label, rect.x, rect.y + rect.h * .28, this.#size(UI.SMALL_FONT_WH), COLORS.INK_MUTED, { baseline: 'middle', weight: 800 });
        this.#label(shown, rect.x + rect.w, rect.y + rect.h * .28, this.#size(UI.METRIC_FONT_WH), color, { align: 'right', baseline: 'middle', weight: 950 });
        const bar = { x: rect.x, y: rect.y + rect.h * .58, w: rect.w, h: Math.max(6, rect.h * .16) };
        this.#drawContent({
            shape: 'roundRect', ...bar, radius: 999,
            fill: {
                type: 'linear', x1: 0, y1: bar.y, x2: 0, y2: bar.y + bar.h,
                stops: [
                    { offset: 0, color: 'rgba(5,37,59,0.62)' },
                    { offset: 1, color: 'rgba(22,91,119,0.28)' }
                ]
            },
            stroke: 'rgba(255,255,255,0.42)', lineWidth: 1, alpha: .72
        });
        if (percent > 0) {
            const fillW = Math.max(bar.h, bar.w * percent / 100);
            this.#drawContent({
                shape: 'roundRect', x: bar.x, y: bar.y, w: fillW, h: bar.h, radius: 999,
                fill: color, shadowBlur: 3, shadowColor: color
            });
            this.#drawContent({
                shape: 'roundRect', x: bar.x + 1, y: bar.y + 1, w: Math.max(1, fillW - 2), h: Math.max(1, bar.h * .34), radius: 999,
                fill: COLORS.GLASS_WHITE, alpha: .38
            });
            this.#drawContent({
                shape: 'circle', x: bar.x + fillW - bar.h * .48, y: bar.y + bar.h * .5,
                radius: Math.max(2, bar.h * .23), fill: COLORS.GLASS_WHITE, alpha: .7
            });
        }
    }

    /** 풀링 버튼 상태를 사용자 정의 Canvas 버튼으로 그립니다. @private */
    #button(button, label, fill, stroke, textColor, disabled = false) {
        if (!button?.visible) return;
        const rect = this.#buttonRect(button);
        const radius = Math.min(this.#radius() * .65, rect.h * .32);
        const hover = disabled ? 0 : clamp(button.hoverValue, 0, 1);
        this.#drawContent({
            shape: 'roundRect', ...rect, radius,
            fill: disabled ? COLORS.DARK_GLASS_SOFT : fill,
            stroke,
            lineWidth: 1.25,
            alpha: disabled ? .45 : .96,
            shadowBlur: disabled ? 0 : hover * 6,
            shadowColor: stroke
        });
        if (!disabled) {
            this.#drawContent({
                shape: 'roundRect',
                x: rect.x + 2,
                y: rect.y + 2,
                w: Math.max(1, rect.w - 4),
                h: Math.max(2, rect.h * .38),
                radius: Math.max(2, radius - 2),
                fill: {
                    type: 'linear', x1: 0, y1: rect.y, x2: 0, y2: rect.y + rect.h * .38,
                    stops: [
                        { offset: 0, color: 'rgba(255,255,255,0.52)' },
                        { offset: 1, color: 'rgba(255,255,255,0)' }
                    ]
                },
                alpha: .38 + hover * .14
            });
        }
        this.#label(label, rect.x + rect.w / 2, rect.y + rect.h / 2, Math.min(this.#size(UI.BODY_FONT_WH), rect.h * .34), textColor, { align: 'center', baseline: 'middle', weight: 900, maxWidth: rect.w * .9, alpha: disabled ? .55 : 1 });
    }

    /** 유리 패널을 그립니다. @private */
    #panel(rect, style = {}) {
        const radius = this.#radius();
        const alpha = style.alpha ?? .96;
        const fill = style.fill || COLORS.GLASS_FILL;
        const flatFill = style.flatFill || fill;
        const stroke = style.stroke || COLORS.GLASS_BORDER;
        const lineWidth = style.lineWidth || 1;
        const session = style.session || this.glassSession;
        if (!style.contentOnly
            && (this.wallpaperRenderedThisFrame || style.forceGlass === true)
            && session?.isGlassEnabled?.()) {
            session.renderGlassPanel({
                debugRole: style.role || '',
                x: rect.x,
                y: rect.y,
                w: rect.w,
                h: rect.h,
                radius,
                blur: style.blur ?? GLASS_STYLE.BLUR,
                fill,
                stroke,
                lineWidth,
                tintColor: style.tintColor || COLORS.SKY_HAZE || COLORS.GLASS_WHITE,
                edgeColor: style.edgeColor || COLORS.GLASS_HIGHLIGHT || COLORS.GLASS_WHITE,
                tintStrength: style.tintStrength ?? GLASS_STYLE.TINT_STRENGTH,
                edgeStrength: style.edgeStrength ?? GLASS_STYLE.EDGE_STRENGTH,
                refractionStrength: style.refractionStrength ?? GLASS_STYLE.REFRACTION_STRENGTH,
                shadowRadius: style.shadowRadius ?? GLASS_STYLE.SHADOW_RADIUS,
                shadowColor: style.shadowColor || COLORS.GLASS_SHADOW,
                shadowOffsetY: style.shadowOffsetY ?? GLASS_STYLE.SHADOW_OFFSET_Y,
                forceBlurRefresh: style.forceBlurRefresh === true,
                alpha
            });
        } else {
            this.#drawContent({
                shape: 'roundRect', ...rect, radius, fill: flatFill, stroke, lineWidth, alpha,
                shadowBlur: style.shadowRadius ?? GLASS_STYLE.SHADOW_RADIUS,
                shadowColor: style.shadowColor || COLORS.GLASS_SHADOW
            });
        }
        if (style.contentTint) {
            this.#drawContent({
                shape: 'roundRect', ...rect, radius,
                fill: style.contentTint,
                alpha
            });
        }
        const inset = Math.max(2, lineWidth + 1);
        this.#drawContent({
            shape: 'roundRect',
            x: rect.x + inset,
            y: rect.y + inset,
            w: Math.max(1, rect.w - inset * 2),
            h: Math.max(1, rect.h - inset * 2),
            radius: Math.max(2, radius - inset),
            fill: false,
            stroke: style.innerStroke || COLORS.GLASS_INNER_EDGE || 'rgba(104,224,255,0.28)',
            lineWidth: 1,
            alpha: alpha * .44
        });
        const defaultTopSheenHeight = Math.max(
            6 * this.#uiScale(),
            Math.min(rect.h * .11, 28 * this.#uiScale())
        );
        const topSheenHeight = Math.min(
            Math.max(1, rect.h - inset * 2),
            Number.isFinite(style.topSheenHeight) ? style.topSheenHeight : defaultTopSheenHeight
        );
        this.#drawContent({
            shape: 'roundRect',
            x: rect.x + inset + 1,
            y: rect.y + inset + 1,
            w: Math.max(1, rect.w - (inset + 1) * 2),
            h: topSheenHeight,
            radius: Math.max(2, radius - inset - 1),
            fill: {
                type: 'linear', x1: 0, y1: rect.y + inset, x2: 0, y2: rect.y + inset + topSheenHeight,
                stops: [
                    { offset: 0, color: COLORS.GLASS_HIGHLIGHT || 'rgba(255,255,255,0.7)' },
                    { offset: .18, color: 'rgba(255,255,255,0.34)' },
                    { offset: .56, color: 'rgba(255,255,255,0.1)' },
                    { offset: 1, color: 'rgba(255,255,255,0)' }
                ]
            },
            alpha: alpha * (style.topSheenAlpha ?? .56)
        });
    }

    /** 모델 템플릿을 로컬 닉네임으로 치환하고 이전 UI 용어를 사용자 표현으로 정리합니다. @private */
    #displayText(value, maxChars = 600) {
        return broadcastText(value, this.context?.playerName, maxChars);
    }

    /** 한 줄 Canvas 텍스트를 폭에 맞춰 그립니다. @private */
    #label(value, x, y, size, color, options = {}) {
        const font = createFontString({ weight: options.weight || 600, sizePx: size, family: FONT_FAMILY });
        const safe = this.#displayText(value, 500);
        const shown = Number.isFinite(options.maxWidth)
            ? truncateTextToWidth(safe, { maxWidth: options.maxWidth, measureWidth: (candidate) => measureText(candidate, font), ellipsis: '…' })
            : safe;
        this.#drawContent({
            shape: 'text', text: shown, x, y, font, fill: color, align: options.align || 'left',
            baseline: options.baseline || 'top', alpha: options.alpha ?? 1, clipRect: options.clipRect,
            shadowBlur: options.shadowBlur,
            shadowColor: options.shadowColor
        });
    }

    /** 같은 대사와 채팅을 프레임마다 재측정하지 않도록 현재 씬의 최근 줄바꿈만 보관합니다. */
    #textLines(value, font, width, maxLines) {
        const shown = this.#displayText(value, 600);
        const key = [font, width, maxLines, shown].join('|');
        if (this.textRows.has(key)) return this.textRows.get(key);
        const lines = wrapBroadcastText(shown, width, maxLines, str => measureText(str, font));
        if (this.textRows.size >= 128) this.textRows.delete(this.textRows.keys().next().value);
        this.textRows.set(key, lines);
        return lines;
    }

    /** 여러 줄 Canvas 텍스트를 어절 단위로 감싸 그립니다. @private */
    #wrapped(value, x, y, width, size, color, maxLines = 3, align = 'left', options = {}) {
        const weight = options.weight || 750;
        const font = createFontString({ weight, sizePx: size, family: FONT_FAMILY });
        const lines = this.#textLines(value, font, width, maxLines);
        lines.forEach((line, index) => this.#label(line, align === 'center' ? x + width / 2 : x, y + index * size * 1.28, size, color, {
            align,
            weight,
            maxWidth: width,
            alpha: options.alpha,
            shadowBlur: options.shadowBlur,
            shadowColor: options.shadowColor
        }));
    }

    /** 세로 원본의 상반신 crop에 하단 앵커형 호흡·탄성 transform을 적용합니다. @private */
    #imageUpperBody(rect, image, motion = {}) {
        const sourceW = Math.max(1, number(image.naturalWidth || image.width, 1));
        const sourceH = Math.max(1, number(image.naturalHeight || image.height, 1));
        const targetAspect = Math.max(.1, rect.w / Math.max(1, rect.h));
        const upperTop = sourceH * .03;
        const upperHeight = sourceH * .49;
        let cropW = sourceW;
        let cropH = cropW / targetAspect;
        if (cropH > upperHeight) {
            cropH = upperHeight;
            cropW = Math.min(sourceW, cropH * targetAspect);
        }
        const cropX = (sourceW - cropW) / 2;
        const scaleX = clamp(number(motion.scaleX, 1), .92, 1.08);
        const scaleY = clamp(number(motion.scaleY, 1), .92, 1.08);
        const drawW = rect.w * scaleX;
        const drawH = rect.h * scaleY;
        const offsetX = rect.w * clamp(number(motion.offsetXRatio), -.05, .05);
        const offsetY = rect.h * clamp(number(motion.offsetYRatio), -.05, .05);
        this.#drawContent({
            shape: 'image',
            image,
            sx: cropX,
            sy: upperTop,
            sw: cropW,
            sh: cropH,
            x: rect.x + (rect.w - drawW) / 2 + offsetX,
            y: rect.y + rect.h - drawH + offsetY,
            w: drawW,
            h: drawH,
            rotation: clamp(number(motion.rotation), -2.5, 2.5),
            smoothing: true,
            clipRect: rect
        });
    }

    /** 버튼의 눌림 스케일을 반영한 사각형을 반환합니다. @private */
    #buttonRect(button) {
        const scale = number(button?.scale, 1);
        const w = button.width * scale;
        const h = button.height * scale;
        return { x: button.x + (button.width - w) / 2, y: button.y + (button.height - h) / 2, w, h };
    }

    /** WH 백분율 폰트 크기를 내부 픽셀로 바꿉니다. @private */
    #size(percent) {
        return Math.max(9, this.context.WH * number(percent, 1.5) / 100);
    }

    /** 1080p 기준의 고정 픽셀 값을 고해상도에서도 같은 비율로 유지합니다. @private */
    #uiScale() {
        const c = this.context || {};
        return Math.max(1, Math.min(
            Math.max(1, number(c.UIWW, c.WW)) / 1920,
            Math.max(1, number(c.WH)) / 1080
        ));
    }

    /** 현재 화면 비율의 공통 패널 반경을 반환합니다. @private */
    #radius() {
        return this.context.mode === 'live'
            ? Math.max(5, this.context.layout.pixelScale * 14)
            : Math.max(8, this.context.WH * UI.PANEL_RADIUS_WH / 100);
    }
}
