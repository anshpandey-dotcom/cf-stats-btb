export class Toast {
  constructor(root) {
    this.el = document.createElement('div');
    this.el.className = 'toasts';
    this.el.setAttribute('role', 'status');
    this.el.setAttribute('aria-live', 'polite');
    root.appendChild(this.el);
  }

  show(text, icon = '', duration = 1800) {
    const item = document.createElement('div');
    item.className = 'toast';
    item.innerHTML = `${icon ? `<span class="toast-icon">${icon}</span>` : ''}<span></span>`;
    item.lastChild.textContent = text;
    this.el.appendChild(item);
    while (this.el.children.length > 3) this.el.firstChild.remove();
    requestAnimationFrame(() => item.classList.add('in'));
    setTimeout(() => {
      item.classList.remove('in');
      setTimeout(() => item.remove(), 300);
    }, duration);
  }
}
