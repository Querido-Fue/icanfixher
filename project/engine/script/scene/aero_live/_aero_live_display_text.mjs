import { resolveAeroLivePlayerNameTemplate } from './_aero_live_player_identity.mjs';

const CONJOINING_JAMO_PATTERN = /[\u1100-\u1112\u1161-\u1175]/gu;
const COMPATIBILITY_JAMO_BY_CONJOINING = Object.freeze({
    'ᄀ': 'ㄱ', 'ᄁ': 'ㄲ', 'ᄂ': 'ㄴ', 'ᄃ': 'ㄷ', 'ᄄ': 'ㄸ', 'ᄅ': 'ㄹ',
    'ᄆ': 'ㅁ', 'ᄇ': 'ㅂ', 'ᄈ': 'ㅃ', 'ᄉ': 'ㅅ', 'ᄊ': 'ㅆ', 'ᄋ': 'ㅇ',
    'ᄌ': 'ㅈ', 'ᄍ': 'ㅉ', 'ᄎ': 'ㅊ', 'ᄏ': 'ㅋ', 'ᄐ': 'ㅌ', 'ᄑ': 'ㅍ', 'ᄒ': 'ㅎ',
    'ᅡ': 'ㅏ', 'ᅢ': 'ㅐ', 'ᅣ': 'ㅑ', 'ᅤ': 'ㅒ', 'ᅥ': 'ㅓ', 'ᅦ': 'ㅔ',
    'ᅧ': 'ㅕ', 'ᅨ': 'ㅖ', 'ᅩ': 'ㅗ', 'ᅪ': 'ㅘ', 'ᅫ': 'ㅙ', 'ᅬ': 'ㅚ',
    'ᅭ': 'ㅛ', 'ᅮ': 'ㅜ', 'ᅯ': 'ㅝ', 'ᅰ': 'ㅞ', 'ᅱ': 'ㅟ', 'ᅲ': 'ㅠ',
    'ᅳ': 'ㅡ', 'ᅴ': 'ㅢ', 'ᅵ': 'ㅣ'
});
const DISPLAY_VIEWER_MULTIPLIER = 3;
/**
 * 숫자를 지정한 범위로 제한합니다.
 * @param {*} value - 원본 값입니다.
 * @param {number} minimum - 최솟값입니다.
 * @param {number} maximum - 최댓값입니다.
 * @returns {number} 제한된 값입니다.
 */
export function clamp(value, minimum, maximum) {
    const numeric = Number(value);
    return Math.min(maximum, Math.max(minimum, Number.isFinite(numeric) ? numeric : minimum));
}

/**
 * 알 수 없는 값을 유한한 숫자로 바꿉니다.
 * @param {*} value - 원본 값입니다.
 * @param {number} [fallback=0] - 기본값입니다.
 * @returns {number} 유한한 숫자입니다.
 */
export function number(value, fallback = 0) {
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : fallback;
}

/**
 * 화면 출력 문자열에서 제어문자와 과도한 공백을 제거합니다.
 * @param {*} value - 원본 값입니다.
 * @param {number} [maxChars=240] - 최대 코드포인트 수입니다.
 * @returns {string} 안전한 한 줄 문자열입니다.
 */
export function text(value, maxChars = 240) {
    return Array.from(String(value ?? '')
        .normalize('NFKC')
        .replace(CONJOINING_JAMO_PATTERN, (jamo) => COMPATIBILITY_JAMO_BY_CONJOINING[jamo] || jamo)
        .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim())
        .slice(0, maxChars)
        .join('');
}

/**
 * 정수를 한국어 천 단위 문자열로 표시합니다.
 * @param {*} value - 표시할 값입니다.
 * @returns {string} 정수 문자열입니다.
 */
export function integer(value) {
    return Math.round(number(value)).toLocaleString('ko-KR');
}

/**
 * 시청자 수는 연출용으로만 세 배 확대해 표기합니다.
 * 런타임 지표와 판정에는 원본 값을 계속 사용합니다.
 * @param {*} value - 원본 시청자 수입니다.
 * @returns {string} 확대된 시청자 수 문자열입니다.
 */
export function displayedViewerCount(value) {
    return integer(number(value) * DISPLAY_VIEWER_MULTIPLIER);
}

/**
 * 초를 분:초 문자열로 표시합니다.
 * @param {*} seconds - 초 단위 값입니다.
 * @returns {string} 분:초 문자열입니다.
 */
export function clock(seconds) {
    const total = Math.max(0, Math.floor(number(seconds)));
    return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * 결과 변화량을 부호가 포함된 정수 문자열로 표시합니다.
 * @param {*} value - 변화량입니다.
 * @returns {string} + 또는 - 부호가 포함된 문자열입니다.
 */
export function delta(value) {
    const numeric = Math.round(number(value));
    return `${numeric > 0 ? '+' : ''}${numeric}`;
}

/** 런타임·모델 값은 그대로 보존하고 브라우저에서 읽는 문구만 변환합니다. */
export function broadcastText(value, name, maxChars = 600) {
    const playerName = text(name, 24) || '플레이어';
    return text(resolveAeroLivePlayerNameTemplate(value, playerName), maxChars)
        .replace(/가면 계정/gu, playerName)
        .replace(/위장 채팅/gu, '플레이어 채팅');
}
