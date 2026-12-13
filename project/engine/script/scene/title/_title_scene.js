import { BaseScene } from 'scene/_base_scene.js';
import { STUDIO_TARGETS } from 'data/scene/title/studio_tracks.mjs';
import { StudioRoom } from './_studio_room.js';

// 액정, 레코드, 문의 투영 범위에 각각 베젤, 재킷, 손잡이를 포함합니다.
// 안내 문구는 액정 바깥의 스탠드와 선반, 문에만 놓습니다.
const stations = [
    { id: 'desk', label: '방송 시작', pad: [.013, .02, .014, .13], marker: [.604, .728],
        path: '<path d="M8 5 19 12 8 19Z" fill="currentColor" stroke-linejoin="round"/>' },
    { id: 'shelf', label: '플레이 가이드', pad: [.04, .012, .04, .153], marker: [.3, .461],
        path: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5m0-9v.8"/>' },
    { id: 'door', label: '게임 종료', pad: [0, 0, -.013, -.13], marker: [.116, .35],
        path: '<path d="M12 5H5v14h7m-1-7h10m-4-4 4 4-4 4"/>' }
];

function stationButton(station, index) {
    const { id, label, pad, marker, path } = station;
    const quad = STUDIO_TARGETS[id];
    const xs = quad.map(point => point[0]), ys = quad.map(point => point[1]);
    const x = Math.max(0, Math.min(...xs) - pad[0]), y = Math.max(0, Math.min(...ys) - pad[1]);
    const w = Math.max(...xs) + pad[2] - x, h = Math.max(...ys) + pad[3] - y;
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.station = id;
    button.setAttribute('aria-label', label);
    const percent = n => (n * 100).toFixed(4) + '%';
    Object.assign(button.style, { left: percent(x), top: percent(y), width: percent(w), height: percent(h) });
    button.style.setProperty('--x', percent((marker[0] - x) / w));
    button.style.setProperty('--y', percent((marker[1] - y) / h));
    button.style.setProperty('--index', index);
    button.innerHTML = `<span class="studio-marker">
        <i aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor"
            stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${path}</svg></i>${label}
    </span>`;
    return button;
}

export class TitleScene extends BaseScene {
    constructor(sceneSystem) {
        super(sceneSystem);
        this.events = new AbortController();
        const { signal } = this.events;
        this.root = document.createElement('main');
        this.root.className = 'studio-title';
        this.root.setAttribute('aria-label', 'I Can Fix Her! 방송실');
        this.root.innerHTML = `
            <div class="studio-stage">
                <h1 class="studio-name" lang="en">I Can Fix Her!</h1>
                <div class="studio-view" aria-hidden="true"></div>
                <nav class="studio-menu" aria-label="타이틀 메뉴"></nav>
                <section class="studio-detail" aria-labelledby="studio-detail-heading" hidden>
                    <h2 id="studio-detail-heading"></h2>
                    <div class="studio-detail-body"></div>
                    <div class="studio-actions"></div>
                </section>
            </div>`;
        this.host = this.root.querySelector('.studio-view');
        this.panel = this.root.querySelector('.studio-detail');
        this.menu = this.root.querySelector('.studio-menu');
        document.body.append(this.root);
        this.room = new StudioRoom(this.host);
        this.buttons = stations.map((station, index) => {
            const button = stationButton(station, index);
            const prepare = () => { if (!this.busy) this.room.prepare(station.id); };
            button.addEventListener('pointerenter', prepare);
            button.addEventListener('focus', prepare);
            button.addEventListener('click', () => this.activate(station.id));
            this.menu.append(button);
            return button;
        });
        const track = event => {
            if (!this.menu.hidden && event.isPrimary) this.room.surface.move(event);
        };
        for (const name of ['pointermove', 'pointerdown', 'pointerup']) {
            this.root.addEventListener(name, track, { signal, passive: true });
        }
        for (const name of ['pointerleave', 'pointercancel']) {
            this.root.addEventListener(name, () => this.room.surface.clearPointer(), { signal });
        }
        window.addEventListener('keydown', e => this.onKey(e), { signal });
    }

    whenReadyForTransition() { return this.room.ready; }
    resize() { this.room?.resize(); }
    draw() { this.room?.render(); }

    update() {
        if (!this.pending || !this.room.advance()) return;
        const id = this.pending;
        this.pending = null;
        if (id === 'desk') {
            this.sceneSystem.startScene('aeroLive');
            return;
        }
        this.busy = false;
        if (id === 'overview') {
            const index = stations.findIndex(station => station.id === this.root.dataset.shot);
            delete this.root.dataset.shot;
            this.menu.hidden = false;
            this.buttons[index].focus({ preventScroll: true });
        } else {
            this.showPanel(id);
        }
    }

    activate(id) {
        if (this.busy || this.menu.hidden) return;
        this.busy = true;
        this.menu.hidden = true;
        this.root.dataset.shot = this.pending = id;
        this.room.go(id);
    }

    showPanel(id) {
        this.panel.hidden = false;
        const heading = this.panel.querySelector('h2');
        const body = this.panel.querySelector('.studio-detail-body');
        const actions = this.panel.querySelector('.studio-actions');
        actions.replaceChildren();
        if (id === 'shelf') {
            heading.textContent = '플레이 가이드';
            body.innerHTML = `<dl>
                <dt>방송 준비</dt><dd>닉네임을 입력하고 아쿠아가 방송할 주제를 고르세요.</dd>
                <dt>채팅 관리</dt><dd>종이비행기로 방송마다 세 번 채팅을 보내세요. 빨간 채팅은 자막 옆 휴지통으로 삭제하거나 글을 눌러 강퇴·무시할 수 있어요.</dd>
                <dt>후원 대응</dt><dd>시청자의 후원에 어울리는 반응을 고르세요. 오른쪽 위 LIVE를 누르면 아쿠아의 상태를 볼 수 있어요.</dd>
            </dl>`;
        } else if (id === 'door') {
            heading.textContent = '방송실을 나갈까요?';
            body.textContent = '';
        } else {
            heading.textContent = '방송실을 나왔어요.';
            body.textContent = '이제 이 탭을 닫아도 됩니다.';
        }
        const add = (label, action) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.textContent = label;
            button.addEventListener('click', action);
            actions.append(button);
            return button;
        };
        const back = add(id === 'door' ? '머무르기' : '타이틀로 돌아가기', () => this.returnHome());
        if (id === 'door') add('게임 종료', () => {
            if (window.nw?.Window && typeof window.Game?.close === 'function') window.Game.close();
            else this.showPanel('closed');
        });
        back.focus({ preventScroll: true });
    }

    returnHome() {
        if (this.busy || this.panel.hidden) return;
        this.panel.hidden = true;
        this.busy = true;
        this.pending = 'overview';
        this.room.go(this.root.dataset.shot, true);
    }

    onKey(event) {
        if (event.altKey || event.ctrlKey || event.metaKey || this.busy) return;
        if (event.key === 'Escape') {
            if (!this.panel.hidden) this.returnHome();
            else document.activeElement?.blur();
            event.preventDefault();
            return;
        }
        const choices = this.menu.hidden ? [...this.panel.querySelectorAll('button')] : this.buttons;
        const current = choices.indexOf(document.activeElement);
        const left = this.menu.hidden ? -1 : 1;
        const step = { ArrowDown: 1, ArrowUp: -1, ArrowLeft: left, ArrowRight: -left }[event.key];
        if (step) {
            const next = current < 0 ? (step > 0 ? 0 : choices.length-1)
                : (current + step + choices.length) % choices.length;
            choices[next].focus({ preventScroll: true });
            event.preventDefault();
        } else if (event.key === 'Enter' && (event.repeat || current < 0)) {
            if (!event.repeat) choices[0].click();
            event.preventDefault();
        }
    }

    destroy() {
        this.events.abort();
        this.pending = null;
        this.room?.dispose();
        this.room = null;
        this.root.remove();
    }
}
