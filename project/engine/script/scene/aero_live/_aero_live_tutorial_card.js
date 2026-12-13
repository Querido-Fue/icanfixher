import { getScaleRatio } from 'display/display_system.js';

/** 실제 안내 위치와 포커스를 Canvas의 비네팅 타임라인에 맞춥니다. */
export class AeroLiveTutorialCard {
    constructor({ advance, skip }) {
        const host = typeof document !== 'undefined' && document.getElementById('overlaylayerhost');
        if (!host) return;
        const make = (tag, name, parent) => {
            const el = document.createElement(tag);
            el.className = 'aero-coach-' + name;
            parent.append(el);
            return el;
        };
        this.root = make('section', 'card', host);
        this.root.hidden = true;
        this.root.setAttribute('role', 'dialog');
        this.root.setAttribute('aria-modal', 'true');
        this.root.setAttribute('aria-labelledby', 'aero-coach-step');
        this.root.setAttribute('aria-describedby', 'aero-coach-instruction');
        const head = make('header', 'head', this.root);
        make('span', 'symbol', head).setAttribute('aria-hidden', 'true');
        this.title = make('h2', 'title', head);
        this.title.id = 'aero-coach-step';
        this.step = make('span', 'progress', head);
        this.message = make('p', 'message', this.root);
        this.message.id = 'aero-coach-instruction';
        this.message.setAttribute('aria-live', 'polite');
        const footer = make('footer', 'footer', this.root);
        this.skip = make('button', 'skip', footer);
        this.skip.type = 'button';
        this.skip.textContent = '건너뛰기';
        this.skip.setAttribute('aria-keyshortcuts', 'Escape');
        this.next = make('button', 'next', footer);
        this.next.type = 'button';
        this.next.setAttribute('aria-keyshortcuts', 'Space Enter');
        this.root.addEventListener('mousedown', event => event.stopPropagation());
        this.root.addEventListener('click', event => {
            event.stopPropagation();
            if (this.skip.contains(event.target)) skip();
            else advance();
        });
        this.root.addEventListener('keydown', event => {
            if (event.key === 'Tab') {
                event.preventDefault();
                (event.target === this.next && !this.skip.hidden ? this.skip : this.next).focus({ preventScroll: true });
            }
        });
    }

    sync(state, layout) {
        if (!this.root) return;
        const text = state?.text;
        if (!text || text.opacity <= .001) {
            if (!this.root.hidden) this.root.hidden = true;
            this.index = -1;
            this.signature = '';
            return;
        }
        const u = layout.pixelScale;
        const scale = Math.max(.0001, getScaleRatio());
        const box = text.targetRect;
        const screen = layout.backdrop;
        const gift = state.target === 'producer';
        const separate = gift && !layout.portrait;
        const width = Math.min(screen.w - 32*u, (layout.portrait ? 365 : 450)*u,
            separate ? screen.w - (box.x + box.w) - 44*u : Infinity);
        const left = separate ? (screen.w + box.x + box.w - width) / 2 : (screen.w - width) / 2;
        const bottom = gift ? screen.h * (separate ? .72 : .969)
            : Math.min(screen.h*.78, box.y - 29*u);
        const signature = [left, bottom, width, scale, text.opacity, text.scale, state.canAdvance].join('|');
        const changed = this.index !== state.stepIndex;
        if (!changed && signature === this.signature) return;
        this.signature = signature;
        if (changed) {
            this.index = state.stepIndex;
            const final = state.stepIndex + 1 === state.stepCount;
            this.root.dataset.step = String(state.stepIndex);
            this.title.textContent = text.title;
            this.step.textContent = (state.stepIndex + 1) + ' / ' + state.stepCount;
            this.message.textContent = text.text;
            this.skip.hidden = final;
            this.next.textContent = final ? '방송 시작' : '다음';
            this.next.setAttribute('aria-label', this.next.textContent);
            this.root.hidden = false;
        }
        Object.assign(this.root.style, {
            left: left/scale + 'px', top: bottom/scale + 'px', width: width/scale + 'px',
            transform: 'translateY(-100%) scale(' + text.scale + ')', opacity: String(text.opacity)
        });
        this.next.setAttribute('aria-disabled', String(!state.canAdvance));
        if (state.canAdvance && !this.root.contains(document.activeElement)) {
            this.next.focus({ preventScroll: true });
        }
    }

    destroy() {
        this.root?.remove();
        this.root = this.title = this.message = this.step = this.next = this.skip = null;
    }
}
