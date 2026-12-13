import { keyboardViewport, onViewportChange } from './_aero_live_keyboard.mjs';
import { getData } from 'data/data_handler.js';
import { getCanvasOffset, getScaleRatio } from 'display/display_system.js';
import {
    AERO_LIVE_PLAYER_NAME_MAX_CHARS,
    AERO_LIVE_PLAYER_NAME_MIN_CHARS,
    normalizeAeroLivePlayerName
} from './_aero_live_player_identity.mjs';

const ASSET = getData('AERO_LIVE_SCENE_CONSTANTS').ASSET;
const hint = `한글·영문·숫자·밑줄 ${AERO_LIVE_PLAYER_NAME_MIN_CHARS}~${AERO_LIVE_PLAYER_NAME_MAX_CHARS}자`;

/** 방송 전 닉네임 입력과 한글 조합, 유효성 안내를 맡습니다. */
export class AeroLiveNicknameComposer {
    constructor({ onSubmit = () => {}, onEdit = () => {}, onBack = () => {} } = {}) {
        this.onSubmit = onSubmit;
        this.onEdit = onEdit;
        this.onBack = onBack;
        this.destroyed = false;
        this.visible = false;
        this.compositionActive = false;
        this.compositionSubmitSuppressed = false;
        this.compositionSuppressionGeneration = 0;
        this.lastSyncSignature = '';
        this.#createDom();
        this.offViewport = onViewportChange(() => this.#fitKeyboard());
    }

    getValue() {
        return this.input?.value || '';
    }

    focus() {
        this.input?.focus({ preventScroll: true });
        this.input?.select();
    }

    /** 표시 중인 폼만 갱신해 조합 도중 입력값과 선택 영역을 보존합니다. */
    sync({ visible, rect, invalid, reason, playerName }) {
        if (this.destroyed || !this.form || !rect) return;
        if (!visible) {
            this.form.hidden = true;
            this.visible = false;
            this.lastSyncSignature = '';
            return;
        }
        const scale = Math.max(0.0001, getScaleRatio());
        const offset = this.host.id === 'overlaylayerhost' ? { x: 0, y: 0 } : getCanvasOffset();
        const signature = [rect.x, rect.y, rect.w, rect.h, scale, offset.x, offset.y, Boolean(invalid), reason].join('|');
        if (signature === this.lastSyncSignature) return;
        this.lastSyncSignature = signature;
        Object.assign(this.form.style, {
            left: `${offset.x + rect.x / scale}px`,
            top: `${offset.y + rect.y / scale}px`,
            width: `${rect.w / scale}px`,
            height: `${rect.h / scale}px`
        });
        this.#showError(invalid ? reason || '닉네임을 확인해 주세요.' : '');
        if (!this.visible) {
            this.form.hidden = false;
            this.visible = true;
            this.input.value = playerName || '';
            this.#updateCount();
            requestAnimationFrame(() => {
                if (!this.destroyed && this.visible) this.focus();
            });
        }
        this.#fitKeyboard();
    }

    #fitKeyboard() {
        if (!this.visible || !this.form) return;
        const vp = keyboardViewport();
        this.form.classList.toggle('with-keyboard', !!vp);
        if (vp) {
            const compact = vp.height < 265;
            const available = compact ? Math.min(vp.height - 12, 178) : vp.height * .71;
            this.form.style.setProperty('--name-center', vp.top + vp.height * (compact ? .5 : .57) + 'px');
            this.form.style.setProperty('--name-room', Math.max(98, available) + 'px');
        }
    }

    #showError(reason) {
        this.input.setAttribute('aria-invalid', String(!!reason));
        this.help.textContent = reason || hint;
    }

    #updateCount() {
        const count = Array.from(normalizeAeroLivePlayerName(this.input.value)).length;
        this.counter.textContent = `${count} / ${AERO_LIVE_PLAYER_NAME_MAX_CHARS}`;
    }

    destroy() {
        if (this.destroyed) return;
        this.destroyed = true;
        this.offViewport?.();
        this.form?.remove();
        this.form = this.host = this.help = this.counter = this.input = this.submitButton = null;
        this.compositionActive = false;
        this.compositionSubmitSuppressed = false;
        this.compositionSuppressionGeneration += 1;
        this.onSubmit = this.onEdit = this.onBack = () => {};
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

    #createDom() {
        if (typeof document === 'undefined' || !document.createElement) return;
        this.host = document.getElementById('overlaylayerhost') || document.body;
        if (!this.host) return;
        this.form = document.createElement('form');
        this.form.className = 'aero-live-nickname-composer aero-entry';
        this.form.hidden = true;
        this.form.setAttribute('aria-labelledby', 'aero-name-heading');
        this.form.innerHTML = `
            <img alt="" class="aero-headset" width="110" height="110">
            <h2 id="aero-name-heading"><label for="aero-player-name">방송 닉네임</label></h2>
            <div class="aero-name-line">
                <span class="aero-name-field">
                    <input type="text" id="aero-player-name" aria-label="플레이어 닉네임"
                        aria-describedby="aero-name-help" autocomplete="off" spellcheck="false"
                        enterkeyhint="done" placeholder="닉네임을 입력하세요">
                    <span class="aero-name-count" aria-hidden="true"></span>
                </span>
                <button type="submit" aria-label="닉네임 확정" class="aero-entry-next">다음
                    <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h12M9 3l5 5-5 5"/></svg>
                </button>
            </div>
            <span id="aero-name-help" role="status"></span>
            <button type="button" class="aero-entry-back">
                <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M14 8H2m5-5L2 8l5 5"/></svg>방송실로
            </button>`;
        this.form.querySelector('img').src = ASSET.HEADSET_PATH;
        this.input = this.form.querySelector('input');
        this.input.maxLength = AERO_LIVE_PLAYER_NAME_MAX_CHARS;
        this.submitButton = this.form.querySelector('[type=submit]');
        this.help = this.form.querySelector('#aero-name-help');
        this.counter = this.form.querySelector('.aero-name-count');
        this.form.querySelector('.aero-entry-back').addEventListener('click', () => this.onBack());
        this.input.addEventListener('input', () => {
            this.#updateCount();
            if (this.input.getAttribute('aria-invalid') === 'true') {
                this.#showError('');
                this.onEdit();
            }
        });
        for (const name of ['mousedown', 'click']) {
            this.form.addEventListener(name, event => event.stopPropagation());
        }
        this.form.addEventListener('submit', (event) => {
            event.preventDefault();
            event.stopPropagation();
            if (this.compositionActive || this.compositionSubmitSuppressed) {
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
        });
        this.input.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter') {
                return;
            }
            if (event.isComposing
                || this.compositionActive
                || event.keyCode === 229
                || this.compositionSubmitSuppressed) {
                this.#suppressCompositionSubmit();
                event.stopPropagation();
                return;
            }
            this.compositionSubmitSuppressed = false;
            event.preventDefault();
            event.stopPropagation();
            this.onSubmit(this.getValue());
        });
        this.host.appendChild(this.form);
    }
}
