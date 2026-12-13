/**
 * Wireframe ver3의 1920×1080 좌표를 기준으로 영상을 가득 채우고, 화면이
 * 좁아지면 가독성과 터치 면적을 위해 컨트롤을 영상과 독립적으로 확대합니다.
 */
export function createBroadcastLayout({ x = 0, w, h, scaleRatio = 1, coreActions, instructions }) {
    const portrait = w / h < 1.16 || (w / scaleRatio < 480 && w / h < 1.45);
    const compact = !portrait && (h / scaleRatio < 570 || w / scaleRatio < 1020);
    const d = portrait ? Math.min(w / 590, h / 840)
        : compact ? Math.min(w / 1180, h / 654)
        : Math.min(w / 1920, h / 1080);
    const W = w / d, H = h / d;
    const unit = d / scaleRatio;
    const rect = (left, top, width, height) => ({
        x: x + left*d, y: top*d, w: width*d, h: height*d
    });
    const grid = (items, left, top, width, height, gap) => {
        const cell = (width - (items.length - 1) * gap) / items.length;
        return items.map((item, i) => ({
            id: item.id, ...rect(left + i * (cell + gap), top, cell, height)
        }));
    };
    const screen = { x, y: 0, w, h };
    const pad = portrait ? 20 : compact ? 24 : 45;
    const top = portrait || compact ? pad : 51;
    const toolbarSize = portrait || compact ? 64 : 54;
    const tool = index => rect(pad + index * (toolbarSize + 12), top, toolbarSize, toolbarSize);
    const topBar = rect(W - pad - 238, top, 238, 115);
    // 세로 비율이 짧은 기기에서도 후원 반응 줄 아래에 눈이 오도록 구도를 맞춥니다.
    const actorH = portrait
        ? Math.min(H*.94, (H - 390) / .72, Math.max(H*.73, W*1.71))
        : H*1.035;
    const actorY = portrait ? H - actorH + 26 : H*.047;
    const actor = rect(W*.49 - actorH*.55, actorY, actorH*1.1, actorH);

    // 자막 옆의 종이비행기와 휴지통은 메시지 길이와 상관없이 제자리에 둡니다.
    const side = portrait ? 77 : 69;
    const gutter = portrait ? 10 : compact ? 23 : 51;
    const captionHeight = portrait ? 105 : compact ? 90 : 77;
    const bottom = portrait ? 26 : compact ? 22 : 39;
    const captionWidth = Math.min(1013, W - 2*(pad + side + gutter));
    const captionX = (W - captionWidth) / 2 - (portrait ? 0 : .5);
    const captionY = H - bottom - captionHeight;
    const expandedY = portrait ? H - bottom - 91 : compact ? H - 122 : H - 116.5;
    const inputHeight = portrait ? 72 : compact ? 66 : 55;
    const inputWidth = Math.min(581, W - 2*(pad + side + 10));
    const composer = rect((W - inputWidth) / 2, expandedY, inputWidth, inputHeight);
    const expandedCaption = rect(portrait ? pad : captionX, expandedY - captionHeight - (portrait ? 14 : 29.5),
        portrait ? W - pad*2 : captionWidth, captionHeight);
    const heroDialogue = rect(captionX, captionY, captionWidth, captionHeight);
    const toolY = captionY + (captionHeight - side) / 2;
    const trash = rect(captionX + captionWidth + gutter, toolY, side, side);
    const launcher = rect(captionX - gutter - side, toolY, side, side);

    // 59:2에서 확정된 2번안. 입력창이 열리면 앞 프레임의 높이로 채팅을 올립니다.
    const coreWidth = portrait ? W - 2*pad : Math.min(603, W*.46);
    const coreHeight = portrait ? 96 : compact ? 87 : 69;
    const coreLeft = portrait ? pad : W - (compact ? pad : 67) - coreWidth;
    const coreY = captionY - coreHeight - (portrait ? 20 : 27);
    const openedY = (expandedCaption.y / d) - coreHeight - (portrait ? 24 : compact ? 26 : 59);
    const core = rect(coreLeft, coreY, coreWidth, coreHeight);
    const raised = rect(portrait ? pad : W - (compact ? pad : 30) - coreWidth,
        openedY, coreWidth, coreHeight);
    const choices = grid(coreActions.filter(action => action.id !== 'delete'),
        coreLeft + coreWidth - 274, coreY - 73, 274, 60, 12);
    const coreActionRects = coreActions.map(({ id }) => id === 'delete'
        ? { id, ...trash } : choices.find(choice => choice.id === id));

    const historyWidth = Math.min(570, portrait ? W - 2*pad : W*.42);
    const historyTop = top + 133;
    const history = rect(W - pad - historyWidth, historyTop, historyWidth,
        Math.max(138, Math.min(720, openedY - historyTop - 18)));
    const panelWidth = Math.min(480, W - pad*2);
    const producerFrame = rect(W - pad - panelWidth, historyTop, panelWidth, 273);

    const center = portrait ? W/2 : compact ? 230 : 278.8;
    const giftTop = portrait ? top + 127 : compact ? top + 84 : 166;
    const giftWidth = portrait ? W - 2*pad : compact ? 438 : 492;
    const giftLeft = center - giftWidth / 2;
    // 실제 글꼴의 최소 크기에서도 후원자의 이름·최장 문장·타이머를 함께 표시합니다.
    const copyH = portrait ? Math.min(187, Math.max(150, 70/unit)) : compact ? Math.max(148, (unit < .55 ? 98 : 92) / unit)
        : Math.max(143, 90 / unit);
    const actionH = portrait ? 86 : compact ? 77 : 82;
    const artSpace = H - bottom - Math.max(captionHeight, 78/unit) - giftTop - copyH - actionH - 12;
    const imageW = portrait ? 118 : compact ? Math.min(177, Math.max(35, artSpace) / .75) : 285.85;
    const imageH = imageW*.75;
    const giftGraphic = rect(portrait ? giftLeft + 8 : center - imageW / 2, giftTop, imageW, imageH);
    const labelY = giftTop + (portrait ? 0 : imageH + (compact ? 5 : 13));
    const giftActionsY = labelY + copyH + 7;
    const donationArea = rect(giftLeft, giftTop, giftWidth, giftActionsY + actionH - giftTop);
    const donationCard = rect(giftLeft, labelY, giftWidth, copyH);
    const beside = Math.max(captionX, giftLeft + giftWidth + 18);
    const giftCaption = compact ? rect(beside, expandedY - captionHeight - 29.5,
        Math.min(captionWidth, W - pad - beside), captionHeight) : expandedCaption;
    const afterGift = giftActionsY + actionH + 14;
    const room = expandedCaption.y / d - afterGift - 12;
    const giftHistory = portrait
        ? rect(W - pad - historyWidth, afterGift, historyWidth, Math.min(room, 720)) : history;
    const giftMetrics = portrait
        ? rect(W - pad - panelWidth, afterGift, panelWidth, Math.min(room, 273)) : producerFrame;

    return {
        portrait, compact, designScale: d, pixelScale: 1.5*d, safe: pad*d, gap: 14*d, panelPad: pad*d,
        backdrop: screen, mainFrame: screen, heroStage: screen, actor, heroDialogue, expandedCaption,
        mainStatus: topBar, topBar, chatHistoryButton: tool(0), expand: tool(1), endButton: tool(2),
        producerFrame, history, giftHistory, giftMetrics, launcher, composer,
        chatArea: core, normalChatArea: core, managedChatArea: raised, coreActionRects,
        chatExample: expandedCaption, coreExample: core, freeChatCount: launcher,
        donationArea, donationCard, giftCaption, donationAlert: giftGraphic,
        donationActionRects: grid(instructions, giftLeft, giftActionsY, giftWidth, actionH, 6)
    };
}

/** 긴 답변으로 올라간 자막과 관리 버튼 위까지만 보조 창을 펼칩니다. */
export function fitBroadcastPanels(l, { captionTop, coreTop, donation }) {
    // 가로로 긴 소형 기기에서는 오른쪽에 있는 핵심 채팅의 반대편을 사용합니다.
    const left = l.compact && coreTop != null && !donation;
    const limit = (left || coreTop == null ? captionTop : Math.min(captionTop, coreTop)) - 10 * l.designScale;
    const fit = box => {
        const x = left ? l.backdrop.x + l.safe : box.x;
        const y = left ? l.endButton.y + l.endButton.h + l.gap : box.y;
        return { x, y, w: box.w, h: Math.max(0, Math.min(box.h, limit - y)) };
    };
    return {
        history: fit(donation ? l.giftHistory : l.history),
        metrics: fit(donation ? l.giftMetrics : l.producerFrame)
    };
}

/**
 * 키보드가 표시 영역 일부를 차지해도 카메라와 캐릭터의 원래 화각은 유지합니다.
 * 응답에 필요한 채팅과 버튼을 먼저 확보하고, 여백이 없을 때만 자막·장식을 접습니다.
 */
export function fitBroadcastKeyboard(l, { lift, top, scale, overhang, core, donation }) {
    const gap = 8 * scale;
    const upper = top + l.topBar.y + l.topBar.h + 5 * scale;
    const inputY = Math.min(l.composer.y, l.launcher.y) - lift;
    const subtitleY = l.expandedCaption.y - lift - overhang;
    let coreY = l.managedChatArea.y - lift - overhang;
    const end = l.donationArea.y + l.donationArea.h;
    const giftLift = donation ? Math.max(-top, end + gap - inputY) : 0;
    const hideCaption = core ? coreY < upper
        : subtitleY < (donation ? Math.max(upper, end - giftLift + gap) : upper);
    if (core && hideCaption) coreY = inputY - gap - l.managedChatArea.h;
    const giftTop = l.donationCard.y - giftLift;
    const actionsY = l.donationActionRects[0].y - giftLift;
    const hideGiftCard = donation && giftTop < top + gap;
    const first = core ? coreY : donation ? (hideGiftCard ? actionsY : giftTop)
        : hideCaption ? inputY : subtitleY;
    return {
        coreLift: l.managedChatArea.y - coreY, giftLift, hideCaption, hideGiftCard,
        hideTools: first < upper, limit: first - gap
    };
}
