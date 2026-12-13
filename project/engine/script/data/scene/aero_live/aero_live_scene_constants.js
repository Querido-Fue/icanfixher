/**
 * I Can Fix Her! 프로토타입에서 사용하는 렌더, 입력, AI 연결 상수입니다.
 */
export const AERO_LIVE_SCENE_CONSTANTS = Object.freeze({
    ASSET: Object.freeze({
        TOPIC_SELECT_ARTWORK: Object.freeze({
            PATH: '../asset/image/title.png',
            SOURCE_WIDTH: 1536,
            SOURCE_HEIGHT: 1024
        }),
        HEADSET_PATH: '../asset/image/aero_live/headset.svg',
        WALLPAPER: Object.freeze({
            BASE_PATH: '../asset/image/aero_live/wallpaper/summer_bay.png',
            NORMAL_PATH: '../asset/image/aero_live/wallpaper/summer_swell.png',
            WATER_MASK_PATH: '../asset/image/aero_live/wallpaper/summer_shore.png',
            CURSOR_MASK_PATH: '../asset/image/aero_live/wallpaper/summer_depth.png',
            MAX_EFFECT_WIDTH: 1920,
            MAX_EFFECT_HEIGHT: 1080,
            BLUR_REFRESH_HZ: 10,
            SIMULATION_WIDTH: 512,
            SIMULATION_HEIGHT: 288,
            WATER: Object.freeze({ CURRENT_X: .033, CURRENT_Y: .045, REFRACTION: .017 }),
            CURSOR: Object.freeze({ RADIUS: .017, SPEED: .335, DAMPING: .975, STRENGTH: 1.12 })
        }),
        LIVE_STAGE_BACKGROUND_PATH: '../asset/image/studio/broadcast.webp',
        BROADCAST_ICONS_PATH: '../asset/image/aero_live/broadcast.svg',
        ON_AIR: Object.freeze({
            DOT: '../asset/image/aero_live/onair/live-dot.svg',
            AUDIENCE: '../asset/image/aero_live/onair/audience.svg',
            BUBBLE: '../asset/image/aero_live/onair/bubble.svg',
            SEND: '../asset/image/aero_live/onair/send.svg',
            DELETE: '../asset/image/aero_live/onair/delete.svg'
        }),
        DONATION_ALERT_GIF_PATH: '../asset/image/1f33813841b4cc1b.gif',
        HERO_FALLBACK_POSE: 'neutral',
        HERO_POSE_PATHS: Object.freeze({
            neutral: '../asset/image/chara/v1.png',
            happy: '../asset/image/chara/vhap.png',
            angry: '../asset/image/chara/vang.png',
            'angry-strong': '../asset/image/chara/vang2.png',
            sad: '../asset/image/chara/vsad.png',
            shocked: '../asset/image/chara/vsur.png',
            embarrassed: '../asset/image/chara/vfru.png',
            'blink-half': '../asset/image/chara/vclose1.png',
            'blink-closed': '../asset/image/chara/vclose2.png',
            controller: '../asset/image/chara/vctrl.png'
        }),
        HERO_EXPRESSION_POSES: Object.freeze({
            default: 'neutral',
            idle: 'neutral',
            neutral: 'neutral',
            smile: 'neutral',
            laugh: 'happy',
            happy: 'happy',
            angry: 'angry',
            firm: 'angry',
            sad: 'sad',
            tired: 'sad',
            anxious: 'embarrassed',
            shocked: 'shocked',
            surprised: 'shocked',
            embarrassed: 'embarrassed',
            flustered: 'embarrassed'
        })
    }),
    UI: Object.freeze({
        PANEL_RADIUS_WH: 1.7,
        STATUS_TOAST_SECONDS: 3.2,
        BODY_FONT_WH: 1.72
    }),
    COLORS: Object.freeze({
        SKY_TOP: '#55B9F2',
        SKY_DEEP: '#3C97E8',
        SKY_MID: '#64D4F4',
        SKY_HAZE: '#E8FCFF',
        SKY_BOTTOM: '#DDFBFF',
        CLOUD_WHITE: 'rgba(255,255,255,0.86)',
        AQUA: '#42E0D0',
        GREEN: '#62D65B',
        AERO_PINK: '#FF86D7',
        AERO_VIOLET: '#9A85FF',
        AERO_LIME: '#83EB75',
        DEEP_BLUE: '#1769C7',
        GLASS_WHITE: '#F5FEFF',
        GLASS_FILL: 'rgba(235,251,255,0.26)',
        GLASS_FILL_STRONG: 'rgba(248,254,255,0.42)',
        GLASS_BORDER: 'rgba(255,255,255,0.58)',
        GLASS_INNER_EDGE: 'rgba(255,255,255,0.2)',
        GLASS_HIGHLIGHT: 'rgba(255,255,255,0.44)',
        GLASS_SHADOW: 'rgba(5,26,48,0.14)',
        INK: '#0B2940',
        INK_MUTED: '#37657D',
        WARNING: '#FFD65A',
        NEGATIVE: '#FF6B78',
        POSITIVE: '#25B96E',
        NEUTRAL: '#4A8CCB',
        LIVE: '#FF4770',
        DARK_GLASS: 'rgba(7,35,59,0.72)',
        DARK_GLASS_SOFT: 'rgba(8,48,74,0.46)'
    }),
    AI: Object.freeze({
        ENABLED: true,
        PROXY_URL: globalThis.location?.origin === 'https://jukchang.com'
            ? 'https://jukchang.com/game/icanfixher/api'
            : 'https://api.jukchang.com/v1/aero-live',
        PROXY_VERSION: 'aero-live-proxy-v1',
        PROMPT_REVISION: 'aero-live-chat-v6',
        SCHEMA_VERSION: 'aero-live-ai-v1',
        REQUEST_TIMEOUT_MS: 8000,
        MAX_PROXY_RESPONSE_BYTES: 96 * 1024,
        THINKING_LEVEL: 'low',
        CHAT_MAX_OUTPUT_TOKENS: 2048,
        INTENT_MAX_OUTPUT_TOKENS: 768,
        CHAT_BATCH_SIZE: 16,
        MAX_CACHE_ENTRIES: 48,
        MAX_REQUEST_QUEUE_SIZE: 32,
        PLAYER_MESSAGE_MAX_CHARS: 140,
        GENERATED_CHAT_MAX_CHARS: 64
    }),
    INPUT: Object.freeze({
        PLACEHOLDER: '방송에 남길 채팅을 입력하세요',
        SEND_LABEL: '전송',
        MASK_LABEL: '플레이어'
    }),
    INSTRUCTIONS: Object.freeze([
        Object.freeze({ id: 'accept', label: '수락', shortLabel: '수락' }),
        Object.freeze({ id: 'deny', label: '부정', shortLabel: '부정' }),
        Object.freeze({ id: 'joy', label: '기쁨', shortLabel: '기쁨' }),
        Object.freeze({ id: 'anger', label: '분노', shortLabel: '분노' }),
        Object.freeze({ id: 'sadness', label: '슬픔', shortLabel: '슬픔' }),
        Object.freeze({ id: 'fun', label: '즐거움', shortLabel: '즐거움' })
    ])
});
