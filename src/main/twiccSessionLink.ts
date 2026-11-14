export type TwiccSessionLink = { id: string; title: string; url: string };

// Runs in the embedded page. Keep this function self-contained for serialization.
export function installTwiccSessionLinks() {
  const scope = window as Window & { boatyardInsertSessionLink?: (link: TwiccSessionLink) => Promise<boolean> };
  if (scope.boatyardInsertSessionLink) return;
  const mime = "application/x-boatyard-session-link";
  function target() {
    const match = location.pathname.match(/\/session\/([^/]+)\/?$/);
    if (!match) return null;
    return [...document.querySelectorAll<HTMLElement>("[data-session-link-drop]")]
      .find(el => el.dataset.sessionLinkDrop === decodeURIComponent(match[1]) && el.getClientRects().length
        && el.querySelector(".message-input")) || null;
  }
  async function insert(link: TwiccSessionLink): Promise<boolean> {
    const chat = target();
    if (!chat || !link || typeof link.title !== "string" || typeof link.url !== "string" || !link.url || typeof link.id !== "string" || !link.id) return false;
    const url = new URL(link.url, location.href);
    if (url.origin !== location.origin || !/\/project\/[^/]+\/session\/[^/]+$/.test(url.pathname)
      || !url.pathname.endsWith(`/session/${encodeURIComponent(link.id)}`)) return false;
    const label = link.title.replace(/[\r\n]+/g, " ").replace(/[\\[\]`*<>~&_]/g, "\\$&");
    let text = `[${label}](${url.pathname})`;
    const collapsed = chat.querySelector<HTMLElement>(".message-input.collapsed .message-input-collapsed-bar");
    collapsed?.click();
    if (collapsed) await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    if (target() !== chat) return false;
    const input = chat.querySelector(".message-input wa-textarea")?.shadowRoot?.querySelector("textarea");
    if (!input || input.disabled || input.readOnly || chat.querySelector(".message-input.collapsed")) return false;
    const before = input.value.slice(0, input.selectionStart);
    const after = input.value.slice(input.selectionEnd);
    text = (before && !/\s$/.test(before) ? " " : "") + text + (after && !/^\s/.test(after) ? " " : "");
    const transfer = new DataTransfer();
    transfer.setData("text/plain", text);
    // TwiCC's normal drop handler owns draft updates, selection and focus.
    chat.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: transfer }));
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    return input.value === before + text + after;
  }
  scope.boatyardInsertSessionLink = insert;
  let hint: HTMLElement | null = null;
  function clear() { hint?.remove(); hint = null; }
  document.addEventListener("dragover", event => {
    if (!event.dataTransfer?.types.includes(mime)) return;
    const chat = target();
    if (!chat || !(event.target instanceof Node) || !chat.contains(event.target)) { clear(); return; }
    event.preventDefault();
    event.stopImmediatePropagation();
    event.dataTransfer.dropEffect = "copy";
    if (!hint) {
      hint = document.createElement("div");
      hint.textContent = "Drop to insert session link";
      hint.style.cssText = "position:fixed;bottom:24px;left:50%;transform:translateX(-50%);padding:12px 20px;border-radius:8px;background:#123e49;color:white;z-index:2147483647;pointer-events:none";
      document.body.append(hint);
    }
  }, true);
  document.addEventListener("drop", event => {
    if (!event.dataTransfer?.types.includes(mime)) return;
    clear();
    event.preventDefault();
    event.stopImmediatePropagation();
    const chat = target();
    if (!chat || !(event.target instanceof Node) || !chat.contains(event.target)) return;
    try { void insert(JSON.parse(event.dataTransfer.getData(mime))).catch(() => {}); } catch { /* Ignore malformed external drags. */ }
  }, true);
  document.addEventListener("dragleave", event => { if (!event.relatedTarget) clear(); }, true);
  document.addEventListener("dragend", clear, true);
}

export function createTwiccSessionLinkScript(link?: TwiccSessionLink): string {
  return `(() => { (${installTwiccSessionLinks.toString()})(); return ${link
    ? `window.boatyardInsertSessionLink(${JSON.stringify(link)})` : "true"}; })()`;
}
