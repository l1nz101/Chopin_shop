// Liste déroulante avec recherche (wilaya, baladiya), utilisable au clavier et sur mobile.
import { html, render } from "./utils.js";

/** "Béjaïa" → "bejaia", pour chercher sans accents. */
const fold = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/**
 * @param {HTMLElement} root
 * @param {{ id: string, label: string, onChange: (value: string) => void }} opts
 * Options attendues par setOptions : [{ value, text, ar, group? }]
 */
export function createPicker(root, { id, label, onChange }) {
  render(root, html`
    <span class="label" id="${id}-label">${label} *</span>
    <button type="button" class="input picker-btn" id="${id}" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="${id}-label ${id}-value">
      <span id="${id}-value" class="picker-value is-empty">Choose</span>
    </button>
    <div class="picker-panel" hidden>
      <input class="picker-search" type="text" role="combobox" aria-expanded="true" aria-autocomplete="list" aria-controls="${id}-list"
        aria-label="Search your ${label.toLowerCase()}" placeholder="Search your ${label.toLowerCase()}" autocomplete="off" spellcheck="false">
      <ul class="picker-list" id="${id}-list" role="listbox" aria-labelledby="${id}-label"></ul>
    </div>`);

  const btn = root.querySelector(".picker-btn");
  const valueEl = root.querySelector(".picker-value");
  const panel = root.querySelector(".picker-panel");
  const search = root.querySelector(".picker-search");
  const list = root.querySelector(".picker-list");
  let options = [];
  let value = "";
  let active = -1;

  function draw() {
    const q = fold(search.value.trim());
    // Pendant une recherche, on ignore le groupe « Main cities » pour éviter les doublons.
    const shown = q ? options.filter((o) => !o.shortcut && (fold(o.text).includes(q) || o.ar.includes(search.value.trim()))) : options;
    let group = "";
    render(list, shown.length ? shown.map((o, i) => {
      const head = !q && o.group && o.group !== group ? html`<li class="picker-group" role="presentation">${o.group}</li>` : "";
      group = o.group;
      return html`${head}<li role="option" id="${id}-o${i}" data-value="${o.value}" aria-selected="${String(o.value === value)}"><span>${o.text}</span><span lang="ar" dir="rtl">${o.ar}</span></li>`;
    }) : html`<li class="picker-group" role="presentation">No match. Check the spelling.</li>`);
    move(q && shown.length ? 0 : -1);
  }

  function move(i) {
    const items = [...list.querySelectorAll("[role=option]")];
    items[active]?.classList.remove("is-active");
    active = items.length && i >= 0 ? Math.min(i, items.length - 1) : -1;
    const el = items[active];
    if (el) {
      el.classList.add("is-active");
      el.scrollIntoView({ block: "nearest" });
      search.setAttribute("aria-activedescendant", el.id);
    } else search.removeAttribute("aria-activedescendant");
  }

  function open() {
    if (btn.disabled) return;
    search.value = "";
    panel.hidden = false;
    btn.setAttribute("aria-expanded", "true");
    draw();
    list.scrollTop = 0;
    search.focus();
  }
  function close(focus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    btn.setAttribute("aria-expanded", "false");
    if (focus) btn.focus();
  }
  function set(v, notify = true) {
    value = v;
    const o = options.find((x) => x.value === v);
    valueEl.textContent = o ? o.text : "Choose";
    valueEl.classList.toggle("is-empty", !o);
    root.classList.remove("has-error");
    if (notify) onChange?.(v);
  }

  btn.addEventListener("click", () => (panel.hidden ? open() : close()));
  search.addEventListener("input", draw);
  search.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown") { e.preventDefault(); move(active + 1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); move(Math.max(0, active - 1)); }
    else if (e.key === "Escape") { e.preventDefault(); close(true); }
    else if (e.key === "Enter") {
      e.preventDefault(); // ne pas envoyer le formulaire
      const el = list.querySelector(".is-active");
      if (el) { set(el.dataset.value); close(true); }
    }
  });
  list.addEventListener("click", (e) => {
    const el = e.target.closest("[role=option]");
    if (el) { set(el.dataset.value); close(true); }
  });
  document.addEventListener("pointerdown", (e) => { if (!root.contains(e.target)) close(); });
  root.addEventListener("focusout", (e) => { if (e.relatedTarget && !root.contains(e.relatedTarget)) close(); });

  return {
    get value() { return value; },
    setOptions(list) { options = list; set("", false); },
    set disabled(v) { btn.disabled = v; },
    showError() { root.classList.add("has-error"); btn.focus(); },
  };
}
