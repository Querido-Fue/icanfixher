import { broadcastText, integer } from './_aero_live_display_text.mjs';
import { getScaleRatio } from 'display/display_system.js';

/**
 * Canvas가 그린 조작 영역에 브라우저의 탭 이동, 터치, 키보드 활성화와 접근성 이름을 연결합니다.
 * 버튼 객체는 매번 장면에서 다시 얻습니다. UI 풀의 반환된 참조를 DOM 콜백에 남기지 않습니다.
 */
export class AeroLiveControls {
    constructor() {
        this.items = new Map();
        if (typeof document === 'undefined') return;
        const host = document.getElementById('overlaylayerhost');
        if (!host) return;
        this.root = document.createElement('div');
        this.root.className = 'aero-live-controls';
        this.root.hidden = true;
        this.root.addEventListener('mousedown', e => e.stopPropagation());
        this.root.addEventListener('click', e => e.stopPropagation());
        this.root.addEventListener('keydown', e => {
            if ((e.key === 'Enter' || e.key === ' ') && e.repeat) e.preventDefault();
            if (e.key !== 'Tab' || !this.modal) return;
            e.preventDefault();
            const cancel = this.items.get('cancel').node, confirm = this.items.get('confirm').node;
            (e.target === cancel ? confirm : cancel).focus();
        });
        this.status = document.createElement('span');
        this.status.setAttribute('role', 'status');
        this.root.append(this.status);
        if (document.fullscreenEnabled && document.documentElement?.requestFullscreen) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'aero-expand';
            button.hidden = true;
            button.addEventListener('click', async () => {
                try {
                    if (document.fullscreenElement) await document.exitFullscreen();
                    else await document.documentElement.requestFullscreen();
                } catch {
                    this.status.textContent = '브라우저 설정에서 전체 화면 권한을 확인해 주세요.';
                }
            });
            this.root.append(button);
            this.expand = button;
        }
        host.append(this.root);
    }

    #create(id) {
        const node = document.createElement('button');
        node.type = 'button';
        node.dataset.action = id;
        node.addEventListener('click', () => {
            const button = this.items.get(id)?.button;
            if (button?.visible && button.clickAble && !button.aeroDisabled) button.onClick();
        });
        const item = { node };
        this.root.append(node);
        this.items.set(id, item);
        return item;
    }

    #syncButton(id, button, label, pressed) {
        if (!button?.visible) return;
        const item = this.items.get(id) || this.#create(id);
        const { node } = item;
        item.button = button;
        item.revision = this.revision;
        if (node.hidden) node.hidden = false;
        const disabled = !button.clickAble || !!button.aeroDisabled;
        if (node.disabled !== disabled) node.disabled = disabled;
        if (item.label !== label) {
            node.setAttribute('aria-label', label);
            item.label = label;
        }
        if (typeof pressed === 'boolean' && item.pressed !== pressed) {
            node.setAttribute('aria-expanded', String(pressed));
            item.pressed = pressed;
        }
        const { x, y, width, height } = button;
        if (item.x === x && item.y === y && item.width === width && item.height === height && item.scale === this.scale) return;
        const px = n => n / this.scale + 'px';
        Object.assign(node.style, { left: px(x), top: px(y), width: px(width), height: px(height) });
        Object.assign(item, { x, y, width, height, scale: this.scale });
    }

    sync(scene) {
        if (!this.root) return;
        const visible = scene.mode === 'results' || (scene.mode === 'live' && !scene.tutorial?.isActive());
        if (!visible && this.root.hidden) return;
        this.revision = (this.revision || 0) + 1;
        this.scale = Math.max(.0001, getScaleRatio());
        if (visible === this.root.hidden) this.root.hidden = !visible;
        let announcement = '';
        const modal = scene.earlyEndModalOpen;
        if (this.expand) {
            const show = scene.mode === 'live' && visible && !modal;
            if (this.expand.hidden === show) this.expand.hidden = !show;
            if (show && (this.lastLayout !== scene.layout || this.lastScale !== this.scale)) {
                const r = scene.layout.expand;
                const px = n => n / this.scale + 'px';
                Object.assign(this.expand.style, { left: px(r.x), top: px(r.y), width: px(r.w), height: px(r.h) });
                this.lastLayout = scene.layout;
                this.lastScale = this.scale;
            }
            const full = !!document.fullscreenElement;
            if (this.full !== full) {
                this.full = full;
                this.expand.setAttribute('aria-pressed', String(full));
                this.expand.setAttribute('aria-label', '전체 화면');
                this.expand.title = full ? '전체 화면 해제' : '전체 화면';
            }
        }
        if (scene.mode === 'results') {
            this.#syncButton('restart', scene.resultRestartButton, '같은 주제 재방송');
            this.#syncButton('topics', scene.resultTopicsButton, '다른 주제 선택');
        } else if (modal) {
            this.#syncButton('cancel', scene.modalCancelButton, '계속 방송');
            this.#syncButton('confirm', scene.modalConfirmButton, '조기 종료');
        } else if (visible) {
            this.#syncButton('end', scene.endButton, '방송 종료');
            const core = scene.snapshot?.activeCoreChat;
            if (core) {
                const message = broadcastText(core.text, scene.playerName);
                announcement = '핵심 채팅 ' + message;
                this.#syncButton('core', scene.coreRowButtons[0], '핵심 채팅 관리 ' + message, !!scene.selectedCoreChatId);
                for (const button of scene.coreButtons) {
                    this.#syncButton(button.aeroData.id, button, button.aeroData.label);
                }
            }
            const donation = scene.snapshot?.activeDonation;
            if (donation) {
                announcement = '후원 ' + integer(donation.amount) + '원 ' + broadcastText(donation.text, scene.playerName);
                for (const button of scene.donationButtons) {
                    this.#syncButton(button.aeroData.id, button, button.aeroData.label);
                }
            }
        }
        for (const item of this.items.values()) {
            if (item.revision === this.revision || item.node.hidden) continue;
            item.node.hidden = true;
            item.button = null;
        }
        if (visible && !modal && scene.toastText) announcement = broadcastText(scene.toastText, scene.playerName);
        if (announcement !== this.announcement) {
            this.status.textContent = announcement;
            this.announcement = announcement;
        }
        if (this.modal !== modal) {
            this.modal = modal;
            if (modal) {
                this.hasOpened = true;
                this.root.setAttribute('role', 'dialog');
                this.root.setAttribute('aria-modal', 'true');
                this.root.setAttribute('aria-label', '방송을 조기 종료할까요?');
                this.items.get('cancel')?.node.focus({ preventScroll: true });
            } else {
                this.root.removeAttribute('role');
                this.root.removeAttribute('aria-modal');
                this.root.removeAttribute('aria-label');
                if (visible && scene.mode === 'live' && this.hasOpened) this.items.get('end')?.node.focus({ preventScroll: true });
            }
        }
    }

    destroy() {
        this.root?.remove();
        this.root = this.status = this.expand = this.lastLayout = null;
        this.items.clear();
    }
}
