import { getData } from 'data/data_handler.js';
import { getCanvasOffset, getScaleRatio } from 'display/display_system.js';

const AERO_CONSTANTS = getData('AERO_LIVE_SCENE_CONSTANTS');

/**
 * I Can Fix Her! 자유 채팅 form의 생성, Canvas 정렬과 정리를 전담합니다.
 */
export class AeroLiveDomComposer {
    /**
     * @param {{onSubmit?:(message:string)=>void,onEscape?:()=>void,onOpen?:()=>void}} [options={}] - 입력 동작 콜백입니다.
     */
    constructor(options = {}) {
        this.onOpen = options.onOpen;
        this.onSubmit = typeof options.onSubmit === 'function' ? options.onSubmit : () => {};
        this.onEscape = typeof options.onEscape === 'function' ? options.onEscape : () => {};
        this.destroyed = false;
        this.expanded = false;
        this.compositionActive = false;
        this.compositionSubmitSuppressed = false;
        this.compositionSuppressionGeneration = 0;
        this.compositionEnterSubmitPending = false;
        this.compositionEnterSubmitGeneration = 0;
        this.lastSyncSignature = '';
        this.#createDom();
    }

    /**
     * 현재 단일 행 입력값을 반환합니다.
     * @returns {string} 입력 원문입니다.
     */
    getValue() {
        return this.input?.value || '';
    }

    /**
     * 전송이 확정된 입력 내용을 비웁니다.
     */
    clear() {
        if (this.input) {
            this.input.value = '';
            this.#markDraft();
        }
        this.close();
    }

    /** 화면을 가리지 않는 작은 전송 버튼과 실제 입력칸을 전환합니다. */
    open() {
        if (this.destroyed || !this.visible || this.disabled || this.expanded) return;
        this.expanded = true;
        this.#showField();
        this.input.focus({ preventScroll: true });
        this.#fitKeyboard();
        this.onOpen?.();
    }

    close() {
        if (!this.expanded) return;
        const restore = this.form.contains(document.activeElement);
        this.expanded = false;
        this.#showField();
        this.#fitKeyboard();
        if (restore && this.visible && !this.disabled) this.launcher.focus({ preventScroll: true });
    }

    #showField() {
        this.field.hidden = !this.expanded && this.preview !== 'chat-send';
        this.launcher.setAttribute('aria-expanded', String(this.expanded));
        this.launcher.setAttribute('aria-label', this.expanded ? '채팅 입력 접기' : '채팅 입력 열기');
        this.form.classList.toggle('is-open', this.expanded);
        this.lastSyncSignature = '';
    }

    #markDraft() {
        this.launcher.classList.toggle('has-draft', !!this.getValue());
    }

    #fitKeyboard() {
        if (!this.form) return;
        const viewport = globalThis.visualViewport;
        const overlap = this.expanded && viewport
            ? Math.max(0, this.fieldBottom + 12 - viewport.height - viewport.offsetTop) : 0;
        this.form.style.setProperty('--lift', -overlap + 'px');
    }

    /** 입력창은 실시간 캔버스와 같은 좌표에서 열고, 모바일 키보드의 실제 높이를 반영합니다. */
    sync(state) {
        if (this.destroyed || !this.form || !state?.rect) return;
        const ratio = Math.max(.0001, getScaleRatio());
        const offset = this.host?.id === 'overlaylayerhost' ? { x: 0, y: 0 } : getCanvasOffset();
        const { rect, launcher } = state;
        const signature = [
            state.visible, state.disabled, state.pending, state.messagesRemaining, state.playerName, state.preview,
            rect.x, rect.y, rect.w, rect.h, launcher.x, launcher.y, launcher.w, ratio, offset.x, offset.y
        ].join('|');
        if (signature === this.lastSyncSignature) return;
        if (this.preview !== state.preview) {
            this.preview = state.preview;
            this.form.inert = !!state.preview;
            this.form.dataset.preview = state.preview;
            this.#showField();
        }
        this.lastSyncSignature = signature;
        this.visible = state.visible;
        this.disabled = state.disabled;
        const place = (node, box) => Object.assign(node.style, {
            left: offset.x + box.x / ratio + 'px', top: offset.y + box.y / ratio + 'px',
            width: box.w / ratio + 'px', height: box.h / ratio + 'px'
        });
        place(this.field, rect);
        place(this.launcher, launcher);
        this.fieldBottom = offset.y + (rect.y + rect.h) / ratio;
        this.form.style.setProperty('--field-height', rect.h / ratio + 'px');
        this.form.hidden = !state.visible;
        this.input.disabled = this.sendButton.disabled = state.disabled;
        const spent = state.messagesRemaining <= 0;
        this.launcher.disabled = spent || state.pending;
        this.form.setAttribute('aria-busy', String(state.pending));
        const left = spent ? '남은 채팅이 없습니다' : '남은 채팅 ' + state.messagesRemaining + '회';
        this.launcher.title = spent ? left : (this.expanded ? '채팅 접기' : '채팅 열기 (Enter)') + ' · ' + left;
        this.launcher.setAttribute('aria-description', left);
        const narrow = rect.w / ratio < 300;
        this.input.placeholder = state.pending ? (narrow ? '전송 중' : '보낸 채팅을 확인하고 있어요')
            : (narrow ? '채팅 입력' : '채팅을 입력하세요');
        this.input.setAttribute('aria-description', state.playerName + ' · ' + left);
        this.count.textContent = state.messagesRemaining + ' / 3';
        for (let i = 0; i < this.beads.length; i++) {
            this.beads[i].classList.toggle('left', i < state.messagesRemaining);
        }
        if (spent) this.close();
        this.#fitKeyboard();
    }

    /**
     * form과 연결 참조를 문서에서 완전히 제거합니다.
     */
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        globalThis.visualViewport?.removeEventListener('resize', this.fitKeyboard);
        globalThis.visualViewport?.removeEventListener('scroll', this.fitKeyboard);
        this.fitKeyboard = this.onOpen = null;
        if (this.form?.parentNode) {
            this.form.parentNode.removeChild(this.form);
        }
        this.form = null;
        this.host = null;
        this.launcher = this.field = this.count = this.beads = null;
        this.input = null;
        this.sendButton = null;
        this.compositionActive = false;
        this.compositionSubmitSuppressed = false;
        this.compositionSuppressionGeneration += 1;
        this.compositionEnterSubmitPending = false;
        this.compositionEnterSubmitGeneration += 1;
        this.lastSyncSignature = '';
        this.onSubmit = () => {};
        this.onEscape = () => {};
    }

    /** IME 확정 이벤트와 같은 macrotask의 form 제출을 한 번 억제합니다. @private */
    #suppressCompositionSubmit() {
        this.compositionSubmitSuppressed = true;
        this.compositionSuppressionGeneration += 1;
        const generation = this.compositionSuppressionGeneration;
        const schedule = typeof window !== 'undefined' && typeof window.setTimeout === 'function'
            ? window.setTimeout.bind(window)
            : setTimeout;
        schedule(() => {
            if (!this.destroyed && generation === this.compositionSuppressionGeneration) {
                this.compositionSubmitSuppressed = false;
            }
        }, 0);
    }

    /** 한글 조합을 끝낸 Enter를 조합 종료 직후 한 번만 전송합니다. @private */
    #queueCompositionEnterSubmit() {
        this.compositionEnterSubmitPending = true;
        this.compositionEnterSubmitGeneration += 1;
        const generation = this.compositionEnterSubmitGeneration;
        const schedule = typeof window !== 'undefined' && typeof window.setTimeout === 'function'
            ? window.setTimeout.bind(window)
            : setTimeout;
        schedule(() => {
            if (this.destroyed
                || generation !== this.compositionEnterSubmitGeneration
                || this.compositionActive
                || !this.compositionEnterSubmitPending) {
                return;
            }
            this.compositionEnterSubmitPending = false;
            this.compositionSubmitSuppressed = false;
            this.onSubmit(this.getValue());
        }, 0);
    }

    /**
     * form, 단일 행 입력과 전송 버튼을 생성해 문서에 연결합니다.
     * @private
     */
    #createDom() {
        this.host = typeof document.getElementById === 'function'
            ? (document.getElementById('overlaylayerhost') || document.body)
            : document.body;
        this.form = document.createElement('form');
        this.form.className = 'aero-live-composer';
        this.form.setAttribute('aria-label', 'I Can Fix Her! 자유 채팅 입력');
        this.form.hidden = true;
        this.launcher = document.createElement('button');
        this.launcher.type = 'button';
        this.launcher.className = 'aero-compose-open';
        this.launcher.setAttribute('aria-keyshortcuts', 'Enter');
        this.launcher.setAttribute('aria-controls', 'aero-compose-field');
        this.launcher.addEventListener('click', () => this.expanded ? this.close() : this.open());
        const dots = document.createElement('span');
        dots.className = 'compose-beads';
        dots.setAttribute('aria-hidden', 'true');
        this.beads = [0,1,2].map(() => dots.appendChild(document.createElement('i')));
        this.launcher.append(dots);
        this.field = document.createElement('div');
        this.field.className = 'aero-compose-field';
        this.field.id = 'aero-compose-field';
        this.count = document.createElement('span');
        this.count.className = 'compose-count';
        this.count.setAttribute('aria-hidden', 'true');

        this.input = document.createElement('input');
        this.input.type = 'text';
        this.input.maxLength = AERO_CONSTANTS.AI.PLAYER_MESSAGE_MAX_CHARS;
        this.input.placeholder = AERO_CONSTANTS.INPUT.PLACEHOLDER;
        this.input.autocomplete = 'off';
        this.input.enterKeyHint = 'send';
        this.input.setAttribute('aria-label', AERO_CONSTANTS.INPUT.PLACEHOLDER);
        this.input.spellcheck = false;

        this.sendButton = document.createElement('button');
        this.sendButton.type = 'submit';
        this.sendButton.className = 'aero-compose-send';
        this.sendButton.title = AERO_CONSTANTS.INPUT.SEND_LABEL;
        this.sendButton.setAttribute('aria-label', '자유 채팅 전송');
        this.field.append(this.count, this.input, this.sendButton);
        this.form.append(this.launcher, this.field);
        this.input.addEventListener('input', () => this.#markDraft());
        this.fitKeyboard = () => this.#fitKeyboard();
        globalThis.visualViewport?.addEventListener('resize', this.fitKeyboard);
        globalThis.visualViewport?.addEventListener('scroll', this.fitKeyboard);
        this.#showField();
        for (const eventName of ['mousedown', 'click']) {
            this.form.addEventListener(eventName, (event) => {
                event.stopPropagation();
            });
        }
        this.form.addEventListener('submit', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (this.compositionActive
                || this.compositionSubmitSuppressed
                || this.compositionEnterSubmitPending) {
                this.#queueCompositionEnterSubmit();
                return;
            }
            this.onSubmit(this.getValue());
        });
        this.input.addEventListener('compositionstart', () => {
            this.compositionActive = true;
        });
        this.input.addEventListener('compositionend', () => {
            this.compositionActive = false;
            this.#suppressCompositionSubmit();
            if (this.compositionEnterSubmitPending) {
                this.#queueCompositionEnterSubmit();
            }
        });
        this.input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') {
                if (event.isComposing
                    || this.compositionActive
                    || event.keyCode === 229) {
                    this.#suppressCompositionSubmit();
                    this.#queueCompositionEnterSubmit();
                    event.stopPropagation();
                    return;
                }
                this.compositionEnterSubmitPending = false;
                this.compositionEnterSubmitGeneration += 1;
                this.compositionSubmitSuppressed = false;
                event.preventDefault();
                event.stopPropagation();
                if (!event.shiftKey && !event.repeat) {
                    this.onSubmit(this.getValue());
                }
                return;
            }
            if (event.key === 'Escape') {
                if (this.compositionActive || event.isComposing || event.keyCode === 229) {
                    event.stopPropagation();
                    return;
                }
                event.preventDefault();
                event.stopPropagation();
                this.close();
                this.onEscape();
            }
        });
        this.host.appendChild(this.form);
    }
}
