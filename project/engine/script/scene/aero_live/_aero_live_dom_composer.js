import { getData } from 'data/data_handler.js';
import { getCanvasOffset, getScaleRatio } from 'display/display_system.js';

const AERO_CONSTANTS = getData('AERO_LIVE_SCENE_CONSTANTS');

/**
 * I Can Fix Her! 자유 채팅 form의 생성, Canvas 정렬과 정리를 전담합니다.
 */
export class AeroLiveDomComposer {
    /**
     * @param {{onSubmit?:(message:string)=>void,onEscape?:()=>void}} [options={}] - 입력 동작 콜백입니다.
     */
    constructor(options = {}) {
        this.onSubmit = typeof options.onSubmit === 'function' ? options.onSubmit : () => {};
        this.onEscape = typeof options.onEscape === 'function' ? options.onEscape : () => {};
        this.destroyed = false;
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
        }
    }

    /**
     * DOM form을 현재 Canvas 사각형과 입력 상태에 맞춥니다.
     * @param {{rect:{x:number,y:number,w:number,h:number},visible:boolean,disabled:boolean,pending:boolean,messagesRemaining:number,playerName?:string}} state - 표시 상태입니다.
     */
    sync(state) {
        if (this.destroyed || !this.form || !state?.rect) {
            return;
        }

        const rect = state.rect;
        const scaleRatio = Math.max(0.0001, getScaleRatio());
        const canvasOffset = getCanvasOffset();
        const insideOverlayHost = this.host?.id === 'overlaylayerhost';
        const hostOffsetX = insideOverlayHost ? 0 : canvasOffset.x;
        const hostOffsetY = insideOverlayHost ? 0 : canvasOffset.y;
        const syncSignature = JSON.stringify([
            state.visible === true,
            state.disabled === true,
            state.pending === true,
            Number(state.messagesRemaining),
            String(state.playerName || ''),
            rect.x,
            rect.y,
            rect.w,
            rect.h,
            scaleRatio,
            hostOffsetX,
            hostOffsetY
        ]);
        if (syncSignature === this.lastSyncSignature) {
            return;
        }
        this.lastSyncSignature = syncSignature;

        Object.assign(this.form.style, {
            display: state.visible ? 'grid' : 'none',
            left: `${hostOffsetX + rect.x / scaleRatio}px`,
            top: `${hostOffsetY + rect.y / scaleRatio}px`,
            width: `${rect.w / scaleRatio}px`,
            height: `${rect.h / scaleRatio}px`
        });
        const spent = state.messagesRemaining <= 0;
        this.input.disabled = state.disabled;
        this.sendButton.disabled = state.disabled;
        this.maskLabel.textContent = String(state.playerName || '플레이어');
        this.maskLabel.title = this.maskLabel.textContent;
        this.form.setAttribute('aria-busy', String(state.pending));
        this.sendButton.textContent = state.pending ? '전송 중' : AERO_CONSTANTS.INPUT.SEND_LABEL;
        this.input.placeholder = spent ? '이번 방송의 채팅을 모두 썼어요' : '채팅을 입력하세요';
        this.input.setAttribute('aria-description', spent ? '남은 채팅이 없습니다' : `남은 채팅 ${state.messagesRemaining}회`);
    }

    /**
     * form과 연결 참조를 문서에서 완전히 제거합니다.
     */
    destroy() {
        if (this.destroyed) {
            return;
        }
        this.destroyed = true;
        if (this.form?.parentNode) {
            this.form.parentNode.removeChild(this.form);
        }
        this.form = null;
        this.host = null;
        this.maskLabel = null;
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
        this.form.style.display = 'none';
        this.maskLabel = document.createElement('span');
        this.maskLabel.textContent = '플레이어';
        this.maskLabel.className = 'aero-live-speaker';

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
        this.sendButton.textContent = AERO_CONSTANTS.INPUT.SEND_LABEL;
        this.sendButton.setAttribute('aria-label', '자유 채팅 전송');
        this.form.append(this.maskLabel, this.input, this.sendButton);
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
                if (!event.shiftKey) {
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
                this.onEscape();
            }
        });
        this.host.appendChild(this.form);
    }
}
