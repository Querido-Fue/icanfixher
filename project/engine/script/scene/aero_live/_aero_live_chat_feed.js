import { getScaleRatio } from 'display/display_system.js';
import { broadcastText } from './_aero_live_display_text.mjs';
import { commentTracks, placeComment } from './_aero_live_comment_flow.mjs';

// 닉네임마다 같은 색을 유지합니다. 색이나 장식으로 게임 판정 결과를 미리 알려주지 않습니다.
const inks = ['#99efff', '#ffc9e6', '#bdf890', '#ffdb92', '#c6ccff', '#98fbdc', '#ffa99b', '#f3c0ff'];
function authorInk(name) {
    let key = 0;
    for (const ch of name) key = (key * 31 + ch.codePointAt(0)) >>> 0;
    return inks[key % inks.length];
}

function node(tag, className, parent) {
    const el = document.createElement(tag);
    el.className = className;
    parent.append(el);
    return el;
}

/**
 * 화면을 가로지르는 짧은 댓글과, 닉네임·본문을 읽고 스크롤할 수 있는 기록을
 * 같은 런타임 행 id로 연결합니다. 닉네임을 포함한 문자열은 모두 텍스트로만 씁니다.
 */
export class AeroLiveChatFeed {
    constructor() {
        this.nodes = new Map();
        this.flying = new Map();
        this.occupied = [];
        this.open = false;
        if (typeof document === 'undefined') return;
        const host = document.getElementById('overlaylayerhost');
        if (!host) return;
        this.flow = node('div', 'aero-comments', host);
        this.flow.setAttribute('aria-hidden', 'true');
        this.root = node('section', 'aero-feed', host);
        this.root.id = 'onair-history';
        this.root.setAttribute('aria-label', '지난 채팅');
        this.root.hidden = true;
        const header = node('header', '', this.root);
        node('strong', '', header).textContent = '실시간 채팅';
        const close = node('button', 'feed-close', header);
        close.type = 'button';
        close.textContent = '×';
        close.setAttribute('aria-label', '채팅 기록 닫기');
        close.addEventListener('click', () => this.toggle(false));
        this.scroll = node('div', 'aero-scroll', this.root);
        this.scroll.setAttribute('role', 'log');
        this.scroll.setAttribute('aria-label', '실시간 채팅');
        this.scroll.setAttribute('aria-relevant', 'additions');
        this.scroll.tabIndex = 0;
        this.list = node('ol', '', this.scroll);
        this.latest = node('button', 'feed-latest', this.root);
        this.latest.type = 'button';
        this.latest.textContent = '↓  최신 채팅';
        this.latest.setAttribute('aria-label', '최신 채팅');
        this.latest.hidden = true;
        this.scroll.addEventListener('scroll', () => {
            this.latest.hidden = this.#pinned();
        }, { passive: true });
        this.latest.addEventListener('click', () => this.#jump());
        for (const name of ['mousedown', 'click', 'wheel']) {
            this.root.addEventListener(name, event => event.stopPropagation());
        }
        this.motion = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
    }

    #pinned() {
        return this.scroll.scrollHeight - this.scroll.scrollTop - this.scroll.clientHeight < 4;
    }

    #jump() {
        this.scroll.scrollTop = this.scroll.scrollHeight;
        this.latest.hidden = true;
        this.scroll.focus({ preventScroll: true });
    }

    toggle(show = !this.open) {
        if (!this.root || show === this.open) return;
        const restore = !show && this.root.contains(document.activeElement);
        this.open = show;
        this.root.hidden = !show;
        if (show) this.#jump();
        else if (restore) this.trigger?.focus({ preventScroll: true });
        this.trigger?.setAttribute('aria-expanded', String(show));
    }

    #append(chat, playerName) {
        const row = document.createElement('li');
        const player = chat.source === 'player' && chat.masked;
        const label = node('b', '', row);
        const name = player ? playerName : broadcastText(chat.author || chat.viewer_id || '시청자', playerName, 24);
        label.style.color = player ? '#a0ffff' : authorInk(name);
        label.textContent = name;
        row.classList.toggle('mine', player);
        row.append(document.createTextNode(' ' + broadcastText(chat.text, playerName)));
        return row;
    }

    #clear() {
        this.toggle(false);
        this.nodes.clear();
        this.flying.clear();
        this.list.replaceChildren();
        this.flow.replaceChildren();
        this.occupied = [];
        this.geometry = this.revision = '';
        this.lastTime = -1;
    }

    #syncMessages(scene, coreId, rebuild) {
        const { chats, elapsedSeconds } = scene.snapshot;
        const valid = new Set(chats.filter(c => !coreId || c.coreChatId !== coreId).map(c => c.id));
        for (const [id, row] of this.nodes) {
            if (!valid.has(id)) {
                row.remove();
                this.nodes.delete(id);
                this.flying.get(id)?.el.remove();
                this.flying.delete(id);
            }
        }
        const path = this.path;
        let previous = null;
        const fresh = [];
        for (const chat of chats) {
            if (!valid.has(chat.id)) continue;
            let row = this.nodes.get(chat.id);
            const added = !row;
            if (added) {
                row = this.#append(chat, scene.playerName);
                this.nodes.set(chat.id, row);
                this.list.insertBefore(row, previous ? previous.nextSibling : this.list.firstChild);
            }
            previous = row;
            if (!path.rows.length || (!added && !rebuild) || chat.kind === 'core' || elapsedSeconds - chat.atSeconds > 14) continue;
            const el = node('span', row.classList.contains('mine') ? 'mine' : '', this.flow);
            el.textContent = broadcastText(chat.text, scene.playerName);
            fresh.push({ el, chat });
        }
        // DOM 쓰기와 폭 측정을 묶어 새 행이 없는 프레임에서는 레이아웃을 읽지 않습니다.
        const widths = fresh.map(item => item.el.offsetWidth);
        fresh.forEach(({ el, chat }, i) => {
            const width = widths[i];
            const id = Number(String(chat.id).split('-').at(-1)) || this.nodes.size;
            const preferred = (id - 1) % path.rows.length;
            const { start, lane } = this.reduced
                ? { start: chat.atSeconds, lane: preferred }
                : placeComment(path, this.occupied, preferred, chat.atSeconds, width);
            const track = path.rows[lane];
            el.style.top = track.y + 'px';
            if (this.reduced) {
                for (const [key, entry] of this.flying) {
                    if (entry.lane !== lane) continue;
                    entry.el.remove();
                    this.flying.delete(key);
                }
                if (track.start) el.style.maxWidth = Math.max(1, path.width - track.start - path.gap) + 'px';
                const left = lane % 2 ? track.start + path.gap : path.width - path.gap - width;
                el.style.left = Math.max(track.start, Math.min(left, path.width - width)) + 'px';
            }
            this.flying.set(chat.id, { el, start, lane, width });
        });
    }

    #move(elapsed) {
        const { rows, speed, width } = this.path;
        for (const [id, item] of this.flying) {
            const age = elapsed - item.start;
            const edge = rows[item.lane].start;
            const x = width - age * speed;
            if (this.reduced ? age >= 6.3 : x + item.width <= edge) {
                item.el.remove();
                this.flying.delete(id);
                continue;
            }
            if (this.reduced) continue;
            item.el.style.transform = 'translate3d(' + x.toFixed(2) + 'px,0,0)';
            if (edge) item.el.style.clipPath = x < edge ? 'inset(0 0 0 ' + (edge-x) + 'px)' : '';
        }
        this.lastTime = elapsed;
    }

    sync(scene) {
        if (!this.root) return;
        if (scene.mode !== 'live' || scene.tutorial?.isActive()) {
            if (this.geometry) this.#clear();
            return;
        }
        const { activeCoreChat, activeDonation, chats, elapsedSeconds } = scene.snapshot;
        const l = scene.layout;
        const coreId = activeCoreChat?.coreChatId || activeCoreChat?.id || '';
        const scale = Math.max(.0001, getScaleRatio());
        const box = scene.controls?.hud?.historyRect ?? (activeDonation ? l.giftHistory : l.history);
        const base = scene.coreRow?.rect ?? (scene.composer?.expanded ? l.expandedCaption : l.heroDialogue);
        const limitY = base.y - (scene.controls?.hud?.overhang || 0);
        const reduced = !!this.motion?.matches;
        const geometry = [l.backdrop.w,l.backdrop.h,scale,box.x,box.y,box.h,limitY,!!scene.selectedCoreChatId,!!activeDonation,reduced].join('|');
        const revision = [chats.length,chats[0]?.id,chats.at(-1)?.id,coreId].join('|');
        if (this.modal !== scene.earlyEndModalOpen) {
            this.modal = this.flow.hidden = !!scene.earlyEndModalOpen;
            if (this.modal) this.toggle(false);
        }
        const rebuild = geometry !== this.geometry;
        if (rebuild || revision !== this.revision) {
            const follow = this.open && this.#pinned();
            if (rebuild) {
                const px = n => n / scale + 'px';
                Object.assign(this.root.style, {
                    left: px(box.x), top: px(box.y), width: px(box.w), height: px(box.h),
                    fontSize: Math.max(13, l.designScale*23/scale) + 'px'
                });
                this.root.classList.toggle('short', box.h / scale < 104);
                this.path = commentTracks(l, scale, limitY - (scene.selectedCoreChatId ? 73*l.designScale : 0), activeDonation);
                this.reduced = reduced;
                this.flow.style.fontSize = this.path.size + 'px';
                this.flow.style.lineHeight = this.path.line + 'px';
                this.flow.classList.toggle('still', reduced);
                this.flying.clear();
                this.flow.replaceChildren();
                this.occupied = [];
                this.geometry = geometry;
            }
            this.#syncMessages(scene, coreId, rebuild);
            this.revision = revision;
            if (follow) this.scroll.scrollTop = this.scroll.scrollHeight;
            if (this.open) this.latest.hidden = this.#pinned();
            this.lastTime = -1;
        }
        // 키보드 애니메이션 도중 댓글을 재시작하지 않고 완전히 보이는 줄만 남깁니다.
        const top = scene.controls?.hud?.commentTop || 0;
        const bottom = scene.controls?.hud?.commentBottom;
        if (this.top !== top || this.bottom !== bottom || (bottom != null && this.lastTime === -1)) {
            this.top = top;
            this.bottom = bottom;
            for (const { el, lane } of this.flying.values()) {
                const { y } = this.path.rows[lane];
                el.style.visibility = bottom != null && (y < top || y + this.path.line > bottom) ? 'hidden' : '';
            }
        }
        if (elapsedSeconds !== this.lastTime) this.#move(elapsedSeconds);
    }

    destroy() {
        this.flow?.remove();
        this.root?.remove();
        this.nodes.clear();
        this.flying.clear();
        this.root = this.list = this.scroll = this.latest = this.flow = this.trigger = null;
    }
}
