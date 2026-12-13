/** 홈페이지와 공유 API의 다른 경로에 관여하지 않는 게임 전용 라우터입니다. */
export const GAME_PATH = '/game/icanfixher';
export const GAME_ORIGIN = 'https://jukchang.com';
const API_URL = 'https://api.jukchang.com/v1/aero-live';

/** 브라우저 출처는 게임 Worker에서 제한하고 내부 요청에는 게임 세션과 수신 IP만 전달합니다. */
async function sendChat(request, env, url) {
    const origin = request.headers.get('Origin');
    const site = request.headers.get('Sec-Fetch-Site');
    if (url.origin !== GAME_ORIGIN || origin !== GAME_ORIGIN || (site && site !== 'same-origin')) {
        return new Response('Forbidden', { status: 403 });
    }
    if (request.method !== 'POST') {
        return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST' } });
    }
    if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
        return new Response('JSON required', { status: 415 });
    }
    if (Number(request.headers.get('Content-Length')) > 24576) {
        return new Response('Request too large', { status: 413 });
    }

    const headers = new Headers({ 'Content-Type': 'application/json' });
    for (const key of ['X-Game-Session', 'CF-Connecting-IP']) {
        const value = request.headers.get(key);
        if (value) headers.set(key, value);
    }
    // API Worker가 스트림의 실제 바이트 수, 세션, 요청 계약과 요청 빈도를 검사합니다.
    try {
        return await env.AERO_API.fetch(API_URL, {
            method: 'POST', headers, body: request.body, redirect: 'manual'
        });
    } catch {
        return new Response('Service unavailable', { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
}

export default {
    /** 주소 끝의 슬래시를 정규화하고 실제 파일 경로를 유지합니다. */
    async fetch(request, env) {
        const url = new URL(request.url);
        if (url.pathname !== GAME_PATH && !url.pathname.startsWith(GAME_PATH + '/')) {
            return new Response('Not found', { status: 404 });
        }
        if (url.pathname === GAME_PATH + '/api') return sendChat(request, env, url);
        if (!['GET', 'HEAD'].includes(request.method)) {
            return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
        }
        if (url.pathname === GAME_PATH) {
            url.pathname += '/';
            return Response.redirect(url.href, 308);
        }
        if (url.pathname === GAME_PATH + '/') url.pathname += 'index.html';
        return env.ASSETS.fetch(new Request(url, request));
    }
};
