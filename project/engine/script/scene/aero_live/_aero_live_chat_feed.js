import { getScaleRatio } from 'display/display_system.js';
import { broadcastText } from './_aero_live_display_text.mjs';

// 닉네임마다 같은 색을 유지합니다. 색이나 장식으로 게임 판정 결과를 미리 알려주지 않습니다.
const inks = ['#99efff', '#ffc9e6', '#bdf890', '#ffdb92', '#c6ccff', '#98fbdc', '#ffa99b', '#f3c0ff'];
function authorInk(name) {
    let key = 0;
    for (const ch of name) key = (key * 31 + ch.codePointAt(0)) >>> 0;
    return inks[key % inks.length];
}

/**
 * 실시간 메시지를 영상 위에 겹칩니다. 엔진 피드의 id로 행을 재사용하고
 * 핵심 행은 바로 아래의 Canvas 조작 영역에 한 번만 표시합니다.
 */
export class AeroLiveChatFeed {
    constructor() {
        this.nodes = new Map();
        if (typeof document === 'undefined') return;
        const host = document.getElementById('overlaylayerhost');
        if (!host) return;
        this.root = document.createElement('div');
        this.root.className = 'aero-feed';
        this.root.hidden = true;
        this.scroll = document.createElement('div');
        this.scroll.className = 'aero-scroll';
        this.scroll.setAttribute('role', 'log');
        this.scroll.setAttribute('aria-label', '실시간 채팅');
        this.scroll.setAttribute('aria-relevant', 'additions');
        this.scroll.tabIndex = 0;
        this.list = document.createElement('ol');
        this.scroll.append(this.list);
        this.latest = document.createElement('button');
        this.latest.type = 'button';
        this.latest.textContent = '↓  최신 채팅';
        this.latest.setAttribute('aria-label', '최신 채팅');
        this.latest.hidden = true;
        this.root.append(this.scroll, this.latest);
        this.scroll.addEventListener('scroll', () => {
            this.latest.hidden = this.#pinned();
        }, { passive: true });
        this.latest.addEventListener('click', () => {
            this.scroll.scrollTop = this.scroll.scrollHeight;
            this.latest.hidden = true;
            this.scroll.focus({ preventScroll: true });
        });
        for (const name of ['mousedown', 'click', 'wheel']) {
            this.root.addEventListener(name, event => event.stopPropagation());
        }
        this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
        host.append(this.root);
    }

    #pinned() {
        return this.scroll.scrollHeight - this.scroll.scrollTop - this.scroll.clientHeight < 4;
    }

    #create(chat, playerName) {
        const row = document.createElement('li');
        const player = chat.source === 'player' && chat.masked;
        const label = document.createElement('b');
        const name = player ? playerName : broadcastText(chat.author || chat.viewer_id || '시청자', playerName, 24);
        label.style.color = player ? '#a0ffff' : authorInk(name);
        label.textContent = name;
        row.classList.toggle('mine', player);
        row.append(label, document.createTextNode(' ' + broadcastText(chat.text, playerName)));
        return row;
    }

    sync(scene) {
        if (!this.root) return;
        if (scene.mode !== 'live' || scene.tutorial?.isActive()) {
            if (!this.root.hidden) {
                this.root.hidden = this.latest.hidden = true;
                this.list.replaceChildren();
                this.nodes.clear();
                this.revision = '';
                this.geometry = '';
            }
            return;
        }
        if (this.root.hidden) this.root.hidden = false;
        const modal = !!scene.earlyEndModalOpen;
        if (this.modal !== modal) {
            this.modal = this.root.inert = modal;
            this.root.classList.toggle('obscured', modal);
        }
        const { activeCoreChat: core, activeDonation, chats } = scene.snapshot;
        const coreId = core?.coreChatId || core?.id || '';
        const l = scene.layout;
        const box = l.chatArea;
        const scale = Math.max(.0001, getScaleRatio());
        const blocker = activeDonation ? l.donationArea : core && scene.coreRow?.rect;
        const height = blocker ? Math.max(0, blocker.y - 8*l.pixelScale - box.y) : box.h;
        const geometry = [box.x, box.y, box.w, height, scale, l.pixelScale].join('|');
        const revision = [chats.length, chats[0]?.id, chats.at(-1)?.id, coreId].join('|');
        if (geometry === this.geometry && revision === this.revision) return;

        // 새 메시지가 올라오더라도 과거 대화를 읽고 있는 위치를 빼앗지 않습니다.
        const follow = !this.geometry || this.#pinned();

        if (geometry !== this.geometry) {
            const px = n => n / scale + 'px';
            Object.assign(this.root.style, {
                left: px(box.x), top: px(box.y), width: px(box.w), height: px(height),
                fontSize: px(l.pixelScale * (l.portrait ? 15.5 : 16.8))
            });
            this.geometry = geometry;
        }
        let appended = 0;
        if (revision !== this.revision) {
            const valid = new Set(chats.filter(chat => !coreId || chat.coreChatId !== coreId).map(chat => chat.id));
            for (const [id, node] of this.nodes) {
                if (!valid.has(id)) {
                    node.remove();
                    this.nodes.delete(id);
                }
            }
            let previous = null;
            for (const chat of chats) {
                if (!valid.has(chat.id)) continue;
                let row = this.nodes.get(chat.id);
                if (!row) {
                    row = this.#create(chat, scene.playerName);
                    this.nodes.set(chat.id, row);
                    this.list.insertBefore(row, previous ? previous.nextSibling : this.list.firstChild);
                    appended++;
                }
                previous = row;
            }
            this.revision = revision;
        }
        if (follow) {
            this.scroll.scrollTop = this.scroll.scrollHeight;
            this.latest.hidden = true;
            const row = this.list.lastElementChild;
            if (appended === 1 && row && !this.motion?.matches && this.list.animate) {
                const distance = Math.min(row.offsetHeight + 6, this.scroll.clientHeight);
                this.animation?.cancel();
                this.animation = this.list.animate(
                    [{ transform: 'translateY(' + distance + 'px)' }, { transform: 'translateY(0)' }],
                    { duration: 225, easing: 'cubic-bezier(.15,.7,.24,1)' }
                );
            }
        } else {
            this.latest.hidden = this.#pinned();
        }
    }

    destroy() {
        this.animation?.cancel();
        this.root?.remove();
        this.nodes.clear();
        this.root = this.list = this.scroll = this.latest = this.animation = null;
    }
}
