import { fitBroadcastKeyboard, fitBroadcastPanels } from './_aero_live_broadcast_layout.mjs';
import { broadcastText, clock, delta, displayedViewerCount, integer, number } from './_aero_live_display_text.mjs';

export function node(tag, name, parent, label = '') {
    const el = document.createElement(tag);
    el.className = name;
    if (label) el.textContent = label;
    if (tag === 'button') el.type = 'button';
    parent.append(el);
    return el;
}

export function position(el, rect, scale) {
    const px = n => n / scale + 'px';
    Object.assign(el.style, { left: px(rect.x), top: px(rect.y), width: px(rect.w), height: px(rect.h) });
}

const indicators = [
    ['stress', '스트레스'], ['affection', '호감도'], ['opinion', '여론'], ['engagement', '참여도']
];

const sampleGift = {
    author: '바다유리', amount: 5000, timeRemainingSeconds: 21,
    text: '오늘 방송 재밌어요! 다음 방송도 기다릴게요.'
};

function caption(scene) {
    const { snapshot, playerName } = scene;
    return broadcastText(scene.heroResponseText || snapshot.currentBeat?.heroText || '방송을 준비하고 있어요.', playerName);
}

/** 영상 모서리의 방송 상태, 눌러서 보는 관리 지표, 자막과 후원 메시지입니다. */
export class AeroLiveBroadcastHud {
    constructor(parent) {
        const root = this.root = node('div', 'onair-hud', parent);
        this.live = node('button', 'onair-status', root);
        this.live.title = '방송 지표 보기';
        this.live.setAttribute('aria-label', '방송 지표');
        this.live.setAttribute('aria-controls', 'onair-metrics');
        this.live.setAttribute('aria-expanded', 'false');
        const pill = node('span', 'onair-pill', this.live);
        node('span', 'onair-label', pill, 'LIVE');
        this.clock = node('time', 'onair-clock', pill);
        const progress = node('span', 'onair-progress', this.live);
        this.fill = node('i', '', progress);
        this.audience = node('span', 'onair-audience', this.live);
        this.metrics = node('section', 'onair-metrics', root);
        this.metrics.id = 'onair-metrics';
        this.metrics.setAttribute('aria-label', '방송 상세 지표');
        this.metrics.hidden = true;
        const heading = node('header', '', this.metrics);
        this.topic = node('strong', '', heading);
        this.step = node('span', '', heading);
        const grid = node('dl', '', this.metrics);
        this.meters = indicators.map(([id, title]) => {
            const row = node('div', 'onair-meter meter-' + id, grid);
            node('dt', '', row, title);
            return { id, row, value: node('dd', '', row) };
        });
        const footer = node('footer', '', this.metrics);
        this.revenue = node('span', '', footer);
        this.remaining = node('span', '', footer);
        this.live.addEventListener('click', () => {
            if (this.inputLift || this.pan) this.composer.close();
            this.feed?.toggle(false);
            this.showMetrics(this.metrics.hidden);
        });
        this.history = node('button', 'onair-history', root);
        this.history.setAttribute('aria-label', '채팅 기록');
        this.history.setAttribute('aria-expanded', 'false');
        this.history.setAttribute('aria-controls', 'onair-history');
        this.history.title = '채팅 기록';
        this.history.addEventListener('click', () => {
            if (this.inputLift || this.pan) this.composer.close();
            this.showMetrics(false);
            this.feed?.toggle();
        });
        this.subtitle = node('div', 'onair-subtitle', root);
        this.subtitle.setAttribute('role', 'status');
        this.subtitle.setAttribute('aria-label', '아쿠아의 대사');
        this.line = node('p', '', this.subtitle);
        this.notice = node('div', 'onair-notice', root);
        this.notice.hidden = true;
        this.gift = node('section', 'onair-donation', root);
        this.gift.hidden = true;
        this.gift.setAttribute('aria-label', '시청자 후원');
        const label = node('header', '', this.gift);
        this.giver = node('strong', '', label);
        this.amount = node('b', '', label);
        node('span', '', label, '후원!');
        this.message = node('p', '', this.gift);
        const timer = node('div', 'donation-timer', this.gift);
        this.timer = node('time', '', timer);
        this.timeBar = node('span', '', timer);
    }

    showMetrics(open) {
        if (open === !this.metrics.hidden) return;
        this.metrics.hidden = !open;
        this.live.setAttribute('aria-expanded', String(open));
        this.live.title = open ? '방송 지표 닫기' : '방송 지표 보기';
    }

    #layout(l, scale, expanded, donated) {
        const rect = expanded ? (donated ? l.giftCaption : l.expandedCaption) : l.heroDialogue;
        if (this.layout !== l || scale !== this.scale || this.donated !== donated) {
            this.donated = donated;
            this.layout = l;
            this.scale = scale;
            this.currentCaption = null;
            position(this.live, l.topBar, scale);
            position(this.history, l.chatHistoryButton, scale);
            this.panelCaption = null;
            position(this.gift, l.donationCard, scale);
        }
        if (this.currentCaption === rect) return;
        this.currentCaption = rect;
        this.lastCaption = null;
        const bottom = (l.backdrop.h - rect.y - rect.h) / scale;
        Object.assign(this.subtitle.style, {
            left: rect.x / scale + 'px', width: rect.w / scale + 'px',
            bottom: bottom + 'px', minHeight: rect.h / scale + 'px'
        });
    }

    #panels(scene, scale) {
        const l = this.layout;
        const captionTop = this.currentCaption.y - this.overhang;
        const row = scene.coreRow?.rect;
        const options = scene.selectedCoreChatId ? l.coreActionRects[0] : row;
        const coreTop = options ? options.y - this.overhang : null;
        if (captionTop !== this.panelCaption || coreTop !== this.panelCore) {
            this.panelCaption = captionTop;
            this.panelCore = coreTop;
            const panels = fitBroadcastPanels(l, { captionTop, coreTop, donation: this.donated });
            this.historyRect = panels.history;
            const stats = panels.metrics;
            this.panelHeight = stats.h / scale;
            if (l.portrait && this.panelHeight < 92) {
                stats.x = l.backdrop.x + l.safe;
                stats.w = l.backdrop.w - 2 * l.safe;
            }
            position(this.metrics, stats, scale);
            this.metrics.classList.toggle('small', stats.h < 260 * l.designScale || this.panelHeight < 117);
            this.metrics.classList.toggle('short', this.panelHeight < 92);
            this.metrics.tabIndex = this.panelHeight < 92 ? 0 : -1;
        }
        // 지표나 채팅 기록을 읽을 높이가 부족할 때만 입력창을 접고 초안은 보존합니다.
        if ((!this.metrics.hidden || this.feed.open) && this.panelHeight < 88 && scene.composer?.expanded) {
            scene.composer.close();
        }
    }

    #status(scene) {
        const { currentBeat: beat, metrics, elapsedSeconds, topic, resources } = scene.snapshot;
        const t = Math.floor(number(elapsedSeconds));
        if (this.second !== t) {
            this.second = t;
            this.clock.textContent = clock(t);
        }
        const viewers = number(metrics.viewers);
        const change = viewers - number(scene.startViewers, viewers);
        const stage = number(beat?.index) + 1;
        const total = Math.max(1, number(beat?.total, 5));
        const state = [viewers, change, stage, total, topic?.id, metrics.stress, metrics.affection,
            metrics.opinion, metrics.engagement, metrics.revenue, resources.playerMessagesRemaining].join('|');
        if (state === this.readings) return;
        this.readings = state;
        const diff = (change > 0 ? '+' : '') + displayedViewerCount(change);
        const shown = displayedViewerCount(viewers);
        this.audience.textContent = shown + '(' + diff + ')';
        this.audience.title = '시청자 ' + shown + '명 · 시작 대비 ' + diff + '명';
        this.live.setAttribute('aria-description', this.audience.title + ' · 방송 진행 ' + stage + ' / ' + total);
        this.fill.style.width = Math.min(100, stage / total * 100) + '%';
        this.topic.textContent = topic?.title || '방송';
        this.step.textContent = '방송 진행 ' + stage + ' / ' + total;
        for (const { id, row, value } of this.meters) {
            const n = Math.round(number(metrics[id]));
            value.textContent = id === 'opinion' ? delta(n) : n + '%';
            row.style.setProperty('--value', (id === 'opinion' ? (n + 100)/2 : n) + '%');
        }
        this.revenue.textContent = '후원 ' + integer(metrics.revenue) + '원';
        this.remaining.textContent = '남은 채팅 ' + integer(resources.playerMessagesRemaining) + '회';
    }

    #donation(scene, present) {
        const gift = present ? sampleGift : scene.snapshot.activeDonation;
        if (!gift) {
            if (!this.gift.hidden) this.gift.hidden = true;
            this.lastGift = null;
            return;
        }
        const signature = [gift.author, gift.amount, gift.text].join('|');
        if (signature !== this.lastGift) {
            this.lastGift = signature;
            this.gift.hidden = false;
            this.giver.textContent = broadcastText(gift.author || gift.viewer_id || '시청자', scene.playerName) + '님이';
            this.amount.textContent = integer(gift.amount) + '원';
            this.message.textContent = broadcastText(gift.text, scene.playerName);
        }
        const seconds = Math.max(0, number(gift.timeRemainingSeconds));
        const label = scene.inputClassificationPending ? '응답 대기' : Math.ceil(seconds) + '초';
        if (this.timer.textContent !== label) {
            this.timer.textContent = label;
            this.gift.classList.toggle('urgent', seconds <= 5);
        }
        this.timeBar.style.setProperty('--time', Math.min(1, seconds / scene.timerMaximums.donation));
    }

    #keyboard(scene, scale) {
        this.composer = scene.composer;
        const lift = (this.composer?.keyboardLift || 0) * scale;
        const top = (this.composer?.keyboardTop || 0) * scale;
        if (!lift && !this.inputLift && !top && !this.pan) {
            this.pinnedLift = this.overhang;
            this.inputLift = this.giftLift = 0;
            return;
        }
        const core = !!scene.snapshot.activeCoreChat;
        const donation = !!scene.snapshot.activeDonation;
        const key = [lift, top, core, donation, this.overhang, scale].join('|');
        if (this.keyboardKey === key && this.keyboardLayout === this.layout) return;
        this.keyboardKey = key;
        this.keyboardLayout = this.layout;
        this.inputLift = lift;
        this.pan = top;
        const fit = lift || top ? fitBroadcastKeyboard(this.layout, {
            lift, top, scale, overhang: this.overhang, core, donation
        }) : null;
        this.pinnedLift = fit?.coreLift ?? this.overhang;
        this.giftLift = fit?.giftLift || 0;
        this.commentBottom = fit ? Math.max(0, fit.limit / scale) : null;
        this.commentTop = fit ? (top + this.layout.topBar.y + this.layout.topBar.h) / scale + 5 : 0;
        this.subtitle.style.translate = lift ? '0 ' + (-lift / scale) + 'px' : '';
        this.subtitle.style.visibility = fit?.hideCaption ? 'hidden' : '';
        this.gift.style.translate = this.giftLift ? '0 ' + (-this.giftLift / scale) + 'px' : '';
        this.gift.style.visibility = fit?.hideGiftCard ? 'hidden' : '';
        const panel = this.root.parentElement;
        panel.style.setProperty('--keyboard-pan', top / scale + 'px');
        panel.classList.toggle('tight-keyboard', !!fit?.hideTools);
        panel.classList.toggle('compact-gift', !!this.giftLift);
    }

    sync(scene, scale, step) {
        const live = scene.mode === 'live' && !scene.earlyEndModalOpen;
        if (!live) {
            this.showMetrics(false);
            this.root.hidden = true;
            this.lastGift = null;
            this.readings = '';
            this.lastCaption = '';
            return;
        }
        if (this.root.hidden) this.root.hidden = false;
        const help = step != null;
        if (this.root.inert !== help) this.root.inert = help;
        if (this.feed !== scene.chatFeed) {
            this.feed = scene.chatFeed;
            this.feed.trigger = this.history;
        }
        const expanded = scene.composer?.expanded || step === 'chat-send';
        this.#layout(scene.layout, scale, expanded, !!scene.snapshot.activeDonation);
        this.#status(scene);
        this.#donation(scene, step === 'producer');
        const text = help && step === 'core' ? '강조된 채팅을 관리하거나 직접 답해 주세요.' : caption(scene);
        if (this.lastCaption !== text) {
            this.lastCaption = text;
            this.line.textContent = text;
            this.line.scrollTop = 0;
            // 줄이 늘어난 만큼 핵심 채팅과 댓글의 경계를 함께 올립니다.
            this.overhang = Math.max(0, Math.round(this.subtitle.offsetHeight * scale - this.currentCaption.h));
            const overflow = this.line.scrollHeight > this.line.clientHeight + 2;
            this.line.tabIndex = overflow ? 0 : -1;
            this.line.classList.toggle('long', overflow);
        }
        this.#keyboard(scene, scale);
        this.#panels(scene, scale);
        if (this.toast !== scene.toastText) {
            this.toast = scene.toastText;
            this.notice.hidden = !this.toast;
            this.notice.textContent = broadcastText(this.toast, scene.playerName);
        }
    }
}
