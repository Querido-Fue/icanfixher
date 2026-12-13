/**
 * 활성 핵심 채팅은 실시간으로 흐르는 문장들과 별개로 고정합니다.
 * 상호작용은 런타임이 부여한 원래 행 id로 연결합니다.
 */
export function pinnedChatRow({ chats, rect, activeCoreId }) {
    if (!activeCoreId || !Array.isArray(chats) || !(rect?.w > 0 && rect.h > 0)) return null;
    const chat = chats.find(row => row.kind === 'core' && row.active !== false
        && row.coreChatId === activeCoreId);
    return chat ? { id: chat.id, coreChatId: activeCoreId, rect: { ...rect } } : null;
}
