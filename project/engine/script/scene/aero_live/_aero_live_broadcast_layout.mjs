/**
 * 방송 카메라는 화면을 채우고 모든 조작은 그 위에서 같은 좌표계를 사용합니다.
 * u는 디자인 단위에서 Canvas로 가는 비율입니다. 모바일 배치는 CSS 뷰포트를 기준으로 고릅니다.
 */
export function createBroadcastLayout({ x = 0, w, h, scaleRatio = 1, coreActions, instructions }) {
    const portrait = w / h < 1.19;
    const compact = !portrait && (h / scaleRatio < 570 || w / scaleRatio < 1020);
    const u = portrait ? Math.min(w / 390, h / 700)
        : compact ? Math.min(w / 968, h / 504) : Math.min(w / 1150, h / 720);
    const W = w / u, H = h / u;
    const rect = (left, top, width, height) => ({
        x: x + left*u, y: top*u, w: width*u, h: height*u
    });
    const grid = (items, left, top, width, height, gap) => {
        const cell = (width - (items.length - 1) * gap) / items.length;
        return items.map((item, i) => ({
            id: item.id, ...rect(left + i * (cell + gap), top, cell, height)
        }));
    };
    const pad = portrait ? 13 : compact ? 15 : 24;
    const spacing = portrait ? 9 : 18;
    const chatW = portrait ? W - pad*2 : compact ? 344 : Math.min(W*.336, 422);
    const chatX = W - pad - chatW;
    const screen = { x, y: 0, w, h };
    const endW = portrait ? 46 : 108;
    const topBar = rect(pad, pad, portrait ? Math.min(407, W - 2*pad - 110) : 524, 46);
    const endButton = rect(W - pad - endW, pad, endW, 46);
    const expand = rect(W - pad - endW - 55, pad, 46, 46);

    const metrics = ['stress', 'affection', 'opinion', 'engagement'].map(id => ({ id }));
    const rowMetrics = portrait;
    const statW = portrait ? W - pad*2 : compact ? 149 : 174;
    const statY = pad + (portrait ? 53 : 60);
    const producerFrame = rect(pad, statY, statW, rowMetrics ? 47 : compact ? 155 : 178);
    const metricRects = rowMetrics ? grid(metrics, pad+11, statY+10, statW-22, 29, 12)
        : metrics.map(({ id }, i) => ({ id, ...rect(pad+15, statY+14+i*(compact ? 34 : 39), statW-30, 31) }));
    const captionH = portrait ? 115 : compact ? 116 : 138;
    const captionY = portrait ? H - Math.max(438, Math.min(485, H * .535)) : H - pad - captionH;
    const captionW = portrait ? W - pad*2 : Math.min(chatX - pad - spacing, 980);
    const captionX = portrait ? pad : pad + Math.max(0, chatX - spacing - pad - captionW) / 2;
    const heroDialogue = rect(captionX, captionY, captionW, captionH);
    const actorH = portrait ? Math.min(captionY + 2, W*1.35) : H;
    const actorY = portrait ? captionY + 102 - actorH : Math.max(18, (compact ? 71 : 79) - H*.049);
    const centerX = portrait ? W * .493 : (W - chatW) * .55;
    const actor = rect(centerX-actorH*.55, actorY, actorH*1.1, actorH);

    const composerY = H - pad - 46;
    const composer = rect(chatX, composerY, chatW, 46);
    const chatEnd = composerY - 44;
    const chatTop = portrait ? captionY + captionH + spacing : Math.max(pad + 68, chatEnd - 436);
    const chatH = chatEnd - chatTop;
    const feed = rect(chatX, chatTop, chatW, chatH);
    const giftH = 171;
    const giftY = chatEnd - giftH;
    return {
        portrait, compact, rowMetrics, pixelScale: u, safe: pad*u, gap: spacing*u, panelPad: pad*u,
        backdrop: screen, mainFrame: screen, heroStage: screen, actor, heroDialogue,
        center: screen, mainStatus: topBar, topBar, endButton, expand,
        producerFrame, left: producerFrame, metricRects,
        chatFrame: feed, right: feed, chatArea: feed, normalChatArea: feed,
        chatTitleBar: rect(chatX, composerY-41, chatW, 36),
        freeChatCount: rect(chatX+chatW-175, composerY-41, 175, 36),
        managedChatArea: rect(chatX, chatTop, chatW, chatH-51),
        chatExample: rect(chatX, chatEnd-94, chatW, 89),
        coreExample: rect(chatX, chatEnd-136, chatW, 76),
        coreActionRects: grid(coreActions, chatX, chatEnd-43, chatW, 43, 8),
        composer,
        donationArea: rect(chatX, giftY, chatW, giftH),
        donationCard: rect(chatX, giftY, chatW, 91),
        donationActionRects: grid(instructions, chatX+9, giftY+101, chatW-18, 61, 5),
        donationAlert: portrait
            ? rect(pad, 121, 87, 95)
            : rect(pad, statY + (compact ? 165 : 196), statW, compact ? 112 : 144)
    };
}
