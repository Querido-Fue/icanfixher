import { getData } from 'data/data_handler.js';

const artwork = getData('AERO_LIVE_SCENE_CONSTANTS').ASSET.TOPIC_SELECT_ARTWORK;

// 한 장의 원화에서 인접한 아이콘이나 손끝이 함께 보이지 않도록 투명한 여백을 따라 경계를 잡습니다.
// 비트맵과 캐릭터의 종횡비는 유지합니다.
const topics = {
    game: {
        title: '게임', description: '공포 게임 「모럴하자드」 첫 플레이',
        outline: [[16,0],[386,0],[386,142],[434,158],[435,238],[407,244],[407,358],[244,358],[192,338],[152,338],[146,372],[48,372],[45,272],[16,258]]
    },
    cooking: {
        title: '요리', description: '마르게리타 피자 만들기',
        outline: [[400,22],[809,22],[808,337],[439,337],[439,163],[408,148]]
    },
    chatting: {
        title: '저스트 채팅', description: '시청자 사연 읽기와 근황 토크',
        outline: [[0,383],[145,375],[151,346],[200,342],[251,363],[408,362],[400,437],[376,509],[375,576],[331,620],[225,624],[195,606],[131,629],[0,638]]
    },
    movie: {
        title: '영화', description: '히어로 영화 「닥터 노멀」 함께 보기',
        outline: [[408,341],[785,341],[781,620],[606,685],[446,686],[355,649],[354,608],[377,575],[377,508],[402,434]]
    },
    issue: {
        title: '이슈', description: '인터넷 만화 검열 강화에 대한 토론',
        outline: [[10,640],[126,634],[163,617],[220,618],[303,634],[347,672],[447,665],[456,942],[10,952]]
    }
};

function sprite(outline) {
    const frame = document.createElement('span');
    frame.className = 'aero-topic-sprite';
    frame.setAttribute('aria-hidden', 'true');
    const image = new Image();
    image.alt = '';
    image.draggable = false;
    image.src = artwork.PATH;
    const xs = outline.map(point => point[0]), ys = outline.map(point => point[1]);
    const x = Math.min(...xs), y = Math.min(...ys);
    const w = Math.max(...xs) - x, h = Math.max(...ys) - y;
    const points = outline.map(([u,v]) => `${100*u/artwork.SOURCE_WIDTH}% ${100*v/artwork.SOURCE_HEIGHT}%`);
    frame.style.aspectRatio = w + '/' + h;
    Object.assign(image.style, {
        width: 100 * artwork.SOURCE_WIDTH / w + '%',
        top: -100 * y / h + '%',
        left: -100 * x / w + '%',
        clipPath: 'polygon(' + points.join(',') + ')'
    });
    frame.append(image);
    return frame;
}

/** 화살표, 숫자, 터치와 포인터가 같은 주제 선택을 실행합니다. */
export class AeroLiveTopicPicker {
    constructor({ onPick, onRename }) {
        this.onPick = onPick;
        this.onRename = onRename;
        this.active = 0;
        this.rows = [];
        if (typeof document === 'undefined' || !document.createElement) return;
        this.host = document.getElementById('overlaylayerhost') || document.body;
        this.root = document.createElement('section');
        this.root.className = 'aero-topic-picker aero-entry';
        this.root.hidden = true;
        this.root.setAttribute('aria-labelledby', 'aero-topic-heading');
        this.root.innerHTML = `
            <div class="aero-topic-art" aria-hidden="true">
                <img alt="" draggable="false">
                <div class="aero-topic-preview"></div>
            </div>
            <div class="aero-topic-sheet">
                <header>
                    <h2 id="aero-topic-heading">방송 주제 선택</h2>
                    <button type="button" aria-label="닉네임 변경" class="aero-rename">
                        <span></span>
                        <svg viewBox="0 0 18 18" aria-hidden="true">
                            <path d="m2 16 1-4L13 2q1-1 2 0l1 1q1 1 0 2L6 15ZM11 4l3 3M3 12l3 3"/>
                        </svg>
                    </button>
                </header>
                <div class="aero-topic-list"></div>
            </div>`;
        const hero = this.root.querySelector('.aero-topic-art img');
        hero.addEventListener('error', () => { this.root?.classList.add('no-art'); });
        hero.src = artwork.PATH;
        this.rename = this.root.querySelector('.aero-rename');
        this.rename.addEventListener('click', () => this.onRename());
        this.preview = this.root.querySelector('.aero-topic-preview');
        this.list = this.root.querySelector('.aero-topic-list');
        // 창 내부의 클릭은 네이티브 버튼에서 한 번만 처리합니다.
        this.root.addEventListener('mousedown', event => event.stopPropagation());
        this.root.addEventListener('click', event => event.stopPropagation());
        this.events = new AbortController();
        window.addEventListener('keydown', event => this.#onKey(event), { signal: this.events.signal });
        this.host.append(this.root);
    }

    #createRow(topic, i) {
        const data = topics[topic.id] || {};
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'aero-topic-row';
        button.setAttribute('aria-keyshortcuts', String(i + 1));
        button.innerHTML = `
            <span class="aero-topic-icon"></span>
            <span class="aero-topic-copy"><strong></strong><span></span></span>
            <kbd aria-hidden="true"></kbd>
            <svg viewBox="0 0 18 18" aria-hidden="true"><path d="m6 3 6 6-6 6"/></svg>`;
        if (data.outline) button.firstElementChild.append(sprite(data.outline));
        button.querySelector('strong').textContent = data.title || topic.title;
        button.querySelector('.aero-topic-copy span').textContent = data.description || topic.concept;
        button.querySelector('kbd').textContent = String(i + 1);
        button.addEventListener('focus', () => this.#preview(i));
        button.addEventListener('pointerenter', () => this.#preview(i));
        button.addEventListener('click', () => this.onPick(i));
        return button;
    }

    #preview(index) {
        if (this.active === index && this.preview.firstElementChild) return;
        this.rows[this.active]?.classList.remove('current');
        this.active = index;
        this.rows[index]?.classList.add('current');
        const icon = this.rows[index]?.querySelector('.aero-topic-sprite');
        this.preview.replaceChildren(...(icon ? [icon.cloneNode(true)] : []));
    }

    #onKey(event) {
        if (this.root.hidden || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
        const number = /^(?:Digit|Numpad)([1-5])$/.exec(event.code);
        if (number) {
            event.preventDefault();
            if (!event.repeat) this.rows[Number(number[1]) - 1]?.click();
            return;
        }
        const index = this.rows.indexOf(document.activeElement);
        const count = this.rows.length;
        let next = null;
        if (event.key === 'ArrowDown') next = index < 0 ? this.active : (index + 1) % count;
        if (event.key === 'ArrowUp') next = index < 0 ? count - 1 : (index + count - 1) % count;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = count - 1;
        if (next != null) {
            event.preventDefault();
            this.rows[next]?.focus({ preventScroll: true });
        } else if (event.key === 'Enter' && (event.repeat || !this.root.contains(document.activeElement))) {
            event.preventDefault();
            if (!event.repeat) this.rows[this.active]?.click();
        }
    }

    sync({ visible, playerName, summaries, layout }) {
        if (!this.root) return;
        if (this.root.hidden === !visible && (!visible || (this.summaries === summaries && this.layout === layout))) return;
        this.root.hidden = !visible;
        if (!visible) return;
        if (this.layout !== layout) {
            this.layout = layout;
            const { topicPanel: sheet, backdrop, topicCards: [first, second] } = layout;
            const percent = (value, total) => value / total * 100 + '%';
            const style = this.root.style;
            style.setProperty('--panel-x', percent(sheet.x - backdrop.x, backdrop.w));
            style.setProperty('--panel-y', percent(sheet.y, backdrop.h));
            style.setProperty('--panel-w', percent(sheet.w, backdrop.w));
            style.setProperty('--panel-h', percent(sheet.h, backdrop.h));
            style.setProperty('--inset', percent(first.x - sheet.x, sheet.w));
            style.setProperty('--head', percent(first.y - sheet.y, sheet.h));
            const gutter = second ? second.y - first.y - first.h : 0;
            const listHeight = first.h * summaries.length + gutter * (summaries.length - 1);
            style.setProperty('--list-height', percent(listHeight, sheet.h));
            style.setProperty('--gutter', percent(gutter, listHeight));
        }
        if (this.summaries !== summaries) {
            this.summaries = summaries;
            this.rows = summaries.map((topic, i) => this.#createRow(topic, i));
            this.list.replaceChildren(...this.rows);
            this.preview.replaceChildren();
        }
        this.rename.querySelector('span').textContent = playerName;
        this.rename.title = playerName + ' · 닉네임 변경';
        this.#preview(Math.min(this.active, this.rows.length - 1));
    }

    destroy() {
        this.events?.abort();
        this.root?.remove();
        this.rows = [];
        this.root = this.list = this.preview = this.rename = this.host = null;
        this.onPick = this.onRename = () => {};
    }
}
