import { broadcastText, clamp, clock, delta, displayedViewerCount, integer, number } from './_aero_live_display_text.mjs';

const endLabels = { normal: '방송 완료', early: '조기 종료', emergency: '긴급 종료' };
const intentLabels = { praise: '칭찬·응원', rebuttal: '반박·중재', provocation: '선동·자극', neutral: '중립', blocked: '전송 불가' };
const eventLabels = {
    'core-chat': '핵심 채팅', 'player-message': '내 채팅', donation: '후원',
    'donation-timeout': '후원 시간 초과', 'early-end': '조기 종료', emergency: '긴급 종료'
};

function element(tag, className, value) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (value != null) node.textContent = String(value);
    return node;
}

function icon(name) {
    const node = element('span', 'report-icon icon-' + name);
    node.setAttribute('aria-hidden', 'true');
    return node;
}

function button(className, title, action) {
    const node = element('button', className, title);
    node.type = 'button';
    node.addEventListener('click', action);
    return node;
}

function stat(label, value, style = '') {
    const row = element('div', 'report-stat ' + style);
    row.append(element('dt', '', label), element('dd', '', value));
    return row;
}

function heading(title, symbol) {
    const h = element('h3');
    h.append(icon(symbol), title);
    return h;
}

function audience(result, metrics) {
    const list = element('dl', 'report-highlights');
    const values = [
        ['시작 시청자', displayedViewerCount(result.startMetrics?.viewers) + '명', 'start'],
        ['종료 시청자', displayedViewerCount(metrics.viewers) + '명', 'end'],
        ['최고 동시 시청자', displayedViewerCount(result.peakViewers ?? metrics.peakViewers ?? metrics.viewers) + '명', 'peak'],
        ['총 후원금', integer(result.donations?.revenue ?? metrics.revenue) + '원', 'revenue']
    ];
    for (const [label, value, key] of values) {
        const row = stat(label, value, key);
        if (key === 'revenue' || key === 'peak') row.prepend(icon(key === 'peak' ? 'audience' : 'won'));
        list.append(row);
    }
    return list;
}

function indicators(result, m) {
    const panel = element('section', 'report-section indicators');
    panel.append(heading('방송 지표', 'console'));
    const sentiment = element('div', 'report-sentiment');
    const hasViewers = number(m.viewers) > 0;
    const positive = hasViewers
        ? clamp(result.positiveViewerRatio ?? number(m.positiveViewers) * 100 / number(m.viewers), 0, 100)
        : 0;
    const negative = hasViewers ? 100 - positive : 0;
    const split = element('div', 'report-split');
    split.style.setProperty('--ratio', positive + '%');
    if (!hasViewers) split.classList.add('empty');
    const label = (title, count, ratio) => title + ' ' + displayedViewerCount(count) + '명 (' + ratio.toFixed(1) + '%)';
    sentiment.append(element('span', 'positive', label('긍정', m.positiveViewers, positive)),
        element('span', 'negative', label('부정', m.negativeViewers, negative)), split);
    panel.append(sentiment);

    const legend = element('div', 'report-legend');
    legend.setAttribute('aria-hidden', 'true');
    legend.append(element('span', '', '종료 시점'), element('span', '', '시작 대비'));
    const meters = element('dl', 'report-meters');
    for (const [key, title] of [['stress','스트레스'], ['affection','호감도'], ['opinion','여론'], ['engagement','참여도']]) {
        const value = number(m[key]);
        const opinion = key === 'opinion';
        const amount = opinion ? delta(value) : integer(value) + '%';
        const row = stat(title, amount, key);
        const movement = number(result.metricDelta?.[key], value - number(result.startMetrics?.[key], value));
        const change = element('small', 'report-change', movement ? delta(movement) : '유지');
        change.setAttribute('aria-label', '시작 대비 ' + change.textContent);
        const bar = element('span', 'report-meter');
        const fill = element('span');
        fill.style.width = clamp(opinion ? (value + 100)/2 : value, 0, 100) + '%';
        bar.append(fill);
        row.append(change, bar);
        meters.append(row);
    }
    panel.append(legend, meters);
    return panel;
}

function actions(result, stats) {
    const panel = element('section', 'report-section actions');
    const core = result.coreChats || {}, mod = result.moderation || {};
    const gift = result.donations || {}, player = result.playerMessages || {};
    const details = element('dl', 'report-events');
    const totalGifts = number(gift.presented ?? stats.donationsPresented);
    const totalCore = number(core.presented ?? stats.coreChatsPresented);
    const fraction = (count, total) => total ? integer(count) + ' / ' + integer(total) + '건' : '없음';
    details.append(
        stat('핵심 채팅 성공', fraction(core.succeeded ?? stats.coreChatsSucceeded, totalCore)),
        stat('후원 대응 성공', fraction(gift.appropriate ?? stats.donationsAppropriate, totalGifts)),
        stat('강퇴', integer(mod.kicksUsed ?? stats.kicksUsed) + '회'),
        stat('채팅 삭제', integer(mod.deletedMessages ?? stats.coreChatsDeleted) + '건'),
        stat('잘못된 강퇴', integer(core.wrongPositiveKicks ?? stats.wrongPositiveKicks) + '건'),
        stat('후원 대응 실패', integer(gift.failed ?? stats.donationFailures) + '건')
    );
    const usage = element('div', 'report-usage');
    const intents = Array.isArray(player.intents) ? player.intents : [];
    const used = integer(player.used ?? stats.playerMessagesUsed);
    usage.append(element('strong', '', '내 채팅'), element('span', '', used + ' / 3회'));
    const list = element('ol', 'report-intents');
    for (let i = 0; i < 3; i++) {
        const intent = intentLabels[intents[i]];
        const entry = element('li', intent ? 'used' : 'unused');
        entry.append(element('b', '', i + 1), intent || '미사용');
        list.append(entry);
    }
    panel.append(heading('프로듀서 기록', 'chat'), details, usage, list);
    return panel;
}

function summary(snapshot, result, playerName) {
    const metrics = result.finalMetrics || snapshot.metrics || {};
    const parent = element('div', 'report-summary');
    const quote = element('div', 'report-quote');
    quote.append(icon('mic'), element('strong', '', '아쿠아'),
        element('p', '', broadcastText(result.heroComment || '다음 방송에서도 함께해 줘.', playerName)));
    parent.append(audience(result, metrics), indicators(result, metrics), actions(result, snapshot.stats || {}), quote);
    return parent;
}

/** 핵심 채팅의 내부 행동 코드는 결과 화면에 그대로 보이지 않게 합니다. */
function momentText(event, playerName) {
    const shown = broadcastText(event.text || event.label || '', playerName);
    if (event.type !== 'core-chat') return shown;
    return shown
        .replace('을 timeout 방식으로 처리했습니다.', '에 답할 시간이 지났습니다.')
        .replace('을 kick 방식으로 처리했습니다.', ' 작성자를 강퇴했습니다.')
        .replace('을 player-message 방식으로 처리했습니다.', '에 직접 답했습니다.')
        .replace('을 ignore 방식으로 처리했습니다.', '을 그대로 두었습니다.');
}

function history(snapshot, result, memories, playerName) {
    const parent = element('div', 'report-history');
    const conversations = element('section', 'report-section conversations');
    const timeline = element('section', 'report-section timeline');
    conversations.append(heading('아쿠아와 나눈 대화', 'chat'));
    for (const pair of memories) {
        const exchange = element('article', 'report-pair');
        const caption = element('header');
        caption.append(element('time', '', clock(pair.atSeconds)), element('strong', '', intentLabels[pair.intent] || '내 채팅'));
        exchange.append(caption);
        for (const [who, message] of [[playerName, pair.playerMessage], ['아쿠아', pair.heroReply], [pair.viewerReply?.author, pair.viewerReply?.text]]) {
            if (!message) continue;
            const line = element('p');
            line.append(element('b', '', who), broadcastText(message, playerName));
            exchange.append(line);
        }
        conversations.append(exchange);
    }
    if (!memories.length) {
        conversations.append(element('p', 'report-empty', result.playerMessages?.used
            ? '이번 방송에는 아쿠아의 직접 답변이 없습니다.'
            : '이번 방송에서는 직접 채팅을 보내지 않았습니다.'));
    }

    timeline.append(heading('주요 순간', 'clock'));
    const moments = snapshot.stats?.majorMoments || result.majorMoments || [];
    const list = element('ol');
    for (const item of moments) {
        const row = element('li');
        row.dataset.event = item.type;
        row.append(element('time', '', clock(item.atSeconds)), element('strong', '', eventLabels[item.type] || '방송'),
            element('p', '', momentText(item, playerName)));
        list.append(row);
    }
    if (!list.childElementCount) timeline.append(element('p', 'report-empty', '기록된 사건이 없습니다.'));
    else timeline.append(list);
    parent.append(conversations, timeline);
    return parent;
}

/** 종료 순간의 값만 읽어 결과를 한 번 만듭니다. 재방송·주제 변경 시 대화 노드를 모두 해제합니다. */
export class AeroLiveReport {
    constructor({ onRestart, onTopics }) {
        this.onRestart = onRestart;
        this.onTopics = onTopics;
        this.host = typeof document !== 'undefined' && document.getElementById('overlaylayerhost');
    }

    sync(snapshot, memories, playerName) {
        if (!snapshot) {
            if (this.root) this.#remove();
            return;
        }
        if (this.root || !this.host) return;
        const result = snapshot.result || {};
        const end = result.endType || snapshot.endType || 'normal';
        const root = this.root = element('section', 'aero-report');
        root.setAttribute('aria-labelledby', 'report-heading');
        root.dataset.end = end;
        const heading = element('header', 'report-heading');
        const title = element('h2', '', endLabels[end] || '방송 종료');
        title.id = 'report-heading';
        const topic = snapshot.topic?.title || result.topic?.title || '방송';
        const duration = clock(result.durationSeconds ?? snapshot.elapsedSeconds);
        const detail = element('span', 'report-detail', topic + ' · ' + duration);
        const head = element('div', 'report-title');
        head.append(title, detail);
        heading.append(icon(end === 'normal' ? 'trophy' : end === 'emergency' ? 'stop' : 'clock'), head);
        const tabs = element('div', 'report-tabs');
        tabs.setAttribute('role', 'tablist');
        tabs.setAttribute('aria-label', '방송 결과');
        heading.append(tabs);
        const pages = [summary(snapshot, result, playerName), history(snapshot, result, memories, playerName)];
        const select = (index, focus = true) => {
            pages.forEach((page, i) => {
                const tab = tabs.children[i];
                tab.setAttribute('aria-selected', String(i === index));
                tab.tabIndex = i === index ? 0 : -1;
                page.hidden = i !== index;
            });
            if (focus) tabs.children[index].focus({ preventScroll: true });
        };
        for (const [index, page] of pages.entries()) {
            const tab = button('', index === 0 ? '방송 요약' : '대화와 기록', () => select(index));
            tab.id = 'report-tab-' + index;
            page.id = 'report-page-' + index;
            tab.setAttribute('role', 'tab');
            tab.setAttribute('aria-controls', page.id);
            page.setAttribute('role', 'tabpanel');
            page.setAttribute('aria-labelledby', tab.id);
            page.tabIndex = 0;
            tabs.append(tab);
        }
        tabs.addEventListener('keydown', event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
            event.preventDefault();
            select(event.key === 'Home' ? 0 : event.key === 'End' ? 1 : event.target === tabs.firstChild ? 1 : 0);
        });
        const footer = element('footer', 'report-footer');
        const restart = button('report-primary', '같은 주제 재방송', this.onRestart);
        const topics = button('report-secondary', '다른 주제 선택', this.onTopics);
        footer.append(restart, topics);
        root.append(heading, ...pages, footer);
        for (const name of ['mousedown', 'click', 'wheel']) {
            root.addEventListener(name, event => event.stopPropagation());
        }
        root.addEventListener('keydown', event => {
            if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault();
        });
        this.host.append(root);
        select(0, false);
        title.tabIndex = -1;
        title.focus({ preventScroll: true });
    }

    #remove() {
        this.root?.remove();
        this.root = null;
    }

    destroy() {
        this.#remove();
        this.host = this.onRestart = this.onTopics = null;
    }
}
