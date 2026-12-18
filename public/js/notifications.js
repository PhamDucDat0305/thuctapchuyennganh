/* ========== TOAST NOTIFICATIONS ========== */

const Toast = {
  container: null,

  init() {
    if (document.getElementById("toast-container")) {
      this.container = document.getElementById("toast-container");
      return;
    }
    this.container = document.createElement("div");
    this.container.id = "toast-container";
    this.container.className = "toast-container";
    document.body.appendChild(this.container);
  },

  show(message, type = "info", duration = 3000) {
    this.init();
    const icons = {
      success: '<i class="fa-solid fa-circle-check"></i>',
      error: '<i class="fa-solid fa-circle-xmark"></i>',
      warning: '<i class="fa-solid fa-triangle-exclamation"></i>',
      info: '<i class="fa-solid fa-circle-info"></i>',
    };
    const toast = document.createElement("div");
    toast.className = `toast toast-${type}`;
    const icon = document.createElement("div");
    icon.className = "toast-icon";
    icon.innerHTML = icons[type] || icons.info;
    const text = document.createElement("span");
    text.className = "toast-msg";
    text.textContent = String(message ?? "");
    const close = document.createElement("span");
    close.className = "toast-close";
    close.setAttribute("role", "button");
    close.tabIndex = 0;
    close.setAttribute("aria-label", "Đóng thông báo");
    close.textContent = "✕";
    close.addEventListener("click", () => toast.remove());
    close.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") toast.remove();
    });
    toast.append(icon, text, close);
    this.container.appendChild(toast);
    setTimeout(() => {
      toast.classList.add("removing");
      setTimeout(() => toast.remove(), 300);
    }, duration);
  },

  success(msg) {
    this.show(msg, "success");
  },
  error(msg) {
    this.show(msg, "error");
  },
  warning(msg) {
    this.show(msg, "warning");
  },
  info(msg) {
    this.show(msg, "info");
  },
};

window.JVToast = Toast;

const JVDialog = {
  confirm(message, options = {}) {
    return this._show({ ...options, message, mode: "confirm" });
  },
  prompt(message, options = {}) {
    return this._show({ ...options, message, mode: "prompt" });
  },
  _show({ message, title = "Xác nhận", confirmText = "Xác nhận", cancelText = "Hủy", mode, value = "", placeholder = "", maxLength = 1000 }) {
    return new Promise((resolve) => {
      const previousFocus = document.activeElement;
      const backdrop = document.createElement("div");
      backdrop.className = "jv-dialog-backdrop";
      backdrop.setAttribute("data-jv-dialog-backdrop", "");

      const dialog = document.createElement("section");
      dialog.className = "jv-dialog";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", "jv-dialog-title");

      const heading = document.createElement("h2");
      heading.className = "jv-dialog-title";
      heading.id = "jv-dialog-title";
      heading.textContent = title;

      const body = document.createElement("p");
      body.className = "jv-dialog-message";
      body.textContent = String(message ?? "");
      dialog.append(heading, body);

      let input = null;
      if (mode === "prompt") {
        input = document.createElement("textarea");
        input.className = "jv-dialog-input";
        input.value = value;
        input.maxLength = maxLength;
        input.placeholder = placeholder;
        dialog.appendChild(input);
      }

      const actions = document.createElement("div");
      actions.className = "jv-dialog-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "jv-dialog-cancel";
      cancel.textContent = cancelText;
      const accept = document.createElement("button");
      accept.type = "button";
      accept.className = "jv-dialog-confirm";
      accept.textContent = confirmText;
      actions.append(cancel, accept);
      dialog.appendChild(actions);
      backdrop.appendChild(dialog);

      let finished = false;
      const finish = (result) => {
        if (finished) return;
        finished = true;
        document.removeEventListener("keydown", onKeyDown);
        backdrop.remove();
        if (previousFocus instanceof HTMLElement) previousFocus.focus();
        resolve(result);
      };
      const onKeyDown = (event) => {
        if (event.key === "Escape") finish(mode === "prompt" ? null : false);
        if (event.key === "Enter" && (event.ctrlKey || mode === "confirm")) {
          event.preventDefault();
          finish(mode === "prompt" ? input.value : true);
        }
      };

      cancel.addEventListener("click", () => finish(mode === "prompt" ? null : false));
      accept.addEventListener("click", () => finish(mode === "prompt" ? input.value : true));
      backdrop.addEventListener("click", (event) => {
        if (event.target === backdrop) finish(mode === "prompt" ? null : false);
      });
      document.addEventListener("keydown", onKeyDown);
      document.body.appendChild(backdrop);
      (input || cancel).focus();
    });
  },
};

window.JVDialog = JVDialog;
