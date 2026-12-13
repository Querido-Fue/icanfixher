import { AeroLiveBroadcastHud, position } from './_aero_live_broadcast_hud.js';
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
        this.hud = new AeroLiveBroadcastHud(this.root);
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
            node.title = label;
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

    closePanel() {
        if (this.hud && !this.hud.metrics.hidden) {
            this.hud.showMetrics(false);
            return true;
        }
        return false;
    }

    #core(scene, preview) {
        const core = preview ? { text: '이런 식으로 계속 방송할 거야?', timeRemainingSeconds: 7 }
            : scene.snapshot.activeCoreChat;
        if (!core) return '';
        const message = broadcastText(core.text, scene.playerName);
        const selected = preview || !!scene.selectedCoreChatId;
        const row = scene.coreRowButtons[0];
        const lift = preview ? 0 : this.hud.pinnedLift;
        if (row) row.y = scene.coreRow.rect.y - lift;
        const example = scene.layout.coreExample;
        this.#syncButton('core', preview ? {
            visible: true, clickAble: false, x: example.x, y: example.y, width: example.w, height: example.h
        } : row, '핵심 채팅 관리 ' + message, selected);
        const control = this.items.get('core')?.node;
        if (control) {
            if (this.message !== message) {
                this.message = message;
                control.textContent = message;
                control.classList.toggle('multiline', Array.from(message).length > (scene.layout.portrait ? 19 : 24));
            }
            const time = Math.max(0, core.timeRemainingSeconds / scene.timerMaximums.core);
            control.style.setProperty('--time', Math.min(1, time));
            control.classList.toggle('urgent', time <= 1/3);
        }
        for (const [index, button] of scene.coreButtons.entries()) {
            const { id, label } = button.aeroData;
            button.y = scene.layout.coreActionRects[index].y - (id === 'delete' ? this.hud.inputLift : lift);
            const visible = preview || button.visible;
            if (!visible) continue;
            this.#syncButton(id, preview ? { ...button, visible: true, clickAble: false } : button, label);
            const node = this.items.get(id).node;
            const copy = id === 'kick' ? '강퇴 ' + integer(scene.snapshot.resources.kicksRemaining) + '회'
                : id === 'delete' ? '' : label;
            if (node.textContent !== copy) node.textContent = copy;
        }
        return '핵심 채팅 ' + message;
    }

    #donation(scene, preview) {
        const donation = scene.snapshot.activeDonation;
        if (!donation && !preview) return '';
        for (const [index, button] of scene.donationButtons.entries()) {
            const { id, label } = button.aeroData;
            button.y = scene.layout.donationActionRects[index].y - this.hud.giftLift;
            this.#syncButton(id, button, label);
            const item = this.items.get(id);
            if (!item || item.node.textContent === label) continue;
            item.node.className = 'onair-response';
            item.node.textContent = label;
        }
        return donation ? '후원 ' + integer(donation.amount) + '원 ' + broadcastText(donation.text, scene.playerName) : '';
    }

    sync(scene, help) {
        if (!this.root) return;
        const visible = scene.mode === 'live';
        if (!visible && this.root.hidden) return;
        this.revision = (this.revision || 0) + 1;
        this.scale = Math.max(.0001, getScaleRatio());
        if (visible === this.root.hidden) this.root.hidden = !visible;
        const step = help?.active ? help.target : null;
        const modal = scene.earlyEndModalOpen;
        if (this.root.inert !== !!step) this.root.inert = !!step;
        if (this.step !== step) {
            this.step = step;
            this.root.dataset.preview = step || '';
        }
        const l = scene.layout;
        if (this.lastLayout !== l || this.lastScale !== this.scale) {
            this.root.style.setProperty('--d', l.designScale/this.scale + 'px');
            this.root.classList.toggle('portrait', l.portrait);
            this.root.classList.toggle('compact', l.compact);
            if (this.expand) position(this.expand, l.expand, this.scale);
            this.lastLayout = l;
            this.lastScale = this.scale;
            this.message = null;
        }
        this.hud.sync(scene, this.scale, step);
        let announcement = '';
        if (this.expand) {
            const show = visible && !modal && !step;
            if (this.expand.hidden === show) this.expand.hidden = !show;
            const full = !!document.fullscreenElement;
            if (this.full !== full) {
                this.full = full;
                this.expand.setAttribute('aria-pressed', String(full));
                this.expand.setAttribute('aria-label', '전체 화면');
                this.expand.title = full ? '전체 화면 해제' : '전체 화면';
            }
        }
        if (modal) {
            this.#syncButton('cancel', scene.modalCancelButton, '계속 방송');
            this.#syncButton('confirm', scene.modalConfirmButton, '조기 종료');
        } else if (visible) {
            this.#syncButton('end', scene.endButton, '방송 종료');
            announcement = this.#core(scene, step === 'core') || this.#donation(scene, step === 'producer');
        }
        for (const item of this.items.values()) {
            if (item.revision === this.revision || item.node.hidden) continue;
            item.node.hidden = true;
            item.button = null;
        }
        if (visible && !modal && scene.inputClassificationPending) announcement = '보낸 채팅을 확인하고 있어요.';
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
        this.hud = null;
        this.root = this.status = this.expand = this.lastLayout = null;
        this.items.clear();
    }
}
