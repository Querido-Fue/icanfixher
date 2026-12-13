/**
 * 일반 피드의 높이는 브라우저가 실제 줄바꿈으로 결정합니다.
 * 핵심 채팅 하나만 입력칸 위에 고정해 새 채팅 도착과 스크롤에 영향을 받지 않게 합니다.
 */
export function pinnedChatRow({ chats, rect, activeCoreId, scale = 1 }) {
    if (!activeCoreId || !Array.isArray(chats) || !(rect?.w > 0 && rect.h > 0)) return null;
    const index = chats.findIndex(chat => chat?.kind === 'core' && chat.active !== false
        && chat.coreChatId === activeCoreId);
    if (index < 0) return null;
    const chat = chats[index];
    const unit = Number.isFinite(scale) && scale > 0 ? scale : 1;
    // 긴 메시지에는 두 줄을 확보하고, 한 줄이 확실한 경우에만 카드를 줄입니다.
    const oneLine = Array.from(chat.text || '').length * 15 <= rect.w / unit - 34;
    const h = Math.min(rect.h, (oneLine ? 66 : 86) * unit);
    return { id: chat.id, coreChatId: activeCoreId, rect: {
        x: rect.x, y: rect.y + rect.h - h, w: rect.w, h
    } };
}
