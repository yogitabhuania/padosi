// PADOSI help chat: a floating "Ask PADOSI" button on every page. Answers come from /api/help,
// which asks the Pinecone Assistant. It answers only from the files uploaded to it.
(() => {
  const css = `
  .ph-btn{position:fixed;right:20px;bottom:20px;z-index:9998;display:flex;align-items:center;gap:8px;
    padding:12px 18px;min-height:48px;border:0;border-radius:999px;background:#1f5f45;color:#fff;
    font:600 15px/1 Inter,system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.22);cursor:pointer}
  .ph-btn:focus-visible,.ph-panel button:focus-visible,.ph-panel textarea:focus-visible{outline:3px solid #f4b942;outline-offset:2px}
  .ph-btn .ph-dot{width:9px;height:9px;border-radius:50%;background:#f4b942}
  .ph-panel{position:fixed;right:20px;bottom:84px;z-index:9999;width:min(380px,calc(100vw - 24px));
    height:min(560px,calc(100vh - 110px));display:none;flex-direction:column;background:#fbfdfb;color:#17211b;
    border:1px solid #cfe0d5;border-radius:16px;box-shadow:0 12px 40px rgba(0,0,0,.25);overflow:hidden;
    font:15px/1.5 Inter,system-ui,sans-serif}
  .ph-panel.open{display:flex}
  .ph-head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;background:#1f5f45;color:#fff}
  .ph-head b{font-size:15px}.ph-head small{display:block;opacity:.8;font-size:12px}
  .ph-x{background:none;border:0;color:#fff;font-size:22px;width:40px;height:40px;cursor:pointer;border-radius:8px}
  .ph-log{flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
  .ph-msg{max-width:88%;padding:9px 12px;border-radius:12px;white-space:pre-wrap;overflow-wrap:anywhere}
  .ph-user{align-self:flex-end;background:#1f5f45;color:#fff;border-bottom-right-radius:4px}
  .ph-bot{align-self:flex-start;background:#e9f2ec;border-bottom-left-radius:4px}
  .ph-err{align-self:flex-start;background:#fdecea;color:#8a1c12}
  .ph-src{display:block;margin-top:6px;font-size:12px;color:#55665c}
  .ph-chips{display:flex;flex-wrap:wrap;gap:6px}
  .ph-chip{border:1px solid #b9d3c3;background:#fff;color:#1f5f45;border-radius:999px;padding:7px 11px;
    font:500 13px/1.2 Inter,system-ui,sans-serif;cursor:pointer;min-height:34px}
  .ph-form{display:flex;gap:8px;padding:10px;border-top:1px solid #dbe7df;background:#fff}
  .ph-panel .ph-form textarea{flex:1;resize:none;height:44px;min-height:44px;max-height:120px;width:auto;margin:0;box-shadow:none;padding:10px;border:1px solid #c4d8cb;
    border-radius:10px;font:16px/1.4 Inter,system-ui,sans-serif;color:#17211b;background:#fff}
  .ph-panel .ph-send{margin:0;height:44px;border:0;border-radius:10px;background:#f4b942;color:#1b1400;font:700 15px Inter,system-ui,sans-serif;
    padding:0 16px;min-width:64px;cursor:pointer}
  .ph-panel .ph-send:disabled{opacity:.5;cursor:default}
  .ph-typing{align-self:flex-start;color:#55665c;font-size:13px}
  @media (max-width:480px){.ph-panel{right:12px;left:12px;width:auto;bottom:76px}.ph-btn{right:12px;bottom:12px}}
  @media (prefers-reduced-motion:reduce){.ph-btn,.ph-panel{transition:none}}`;
  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  // Light formatting only: escape everything, then allow **bold**.
  const fmt = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");

  const btn = document.createElement("button");
  btn.className = "ph-btn";
  btn.type = "button";
  btn.setAttribute("aria-expanded", "false");
  btn.setAttribute("aria-controls", "ph-panel");
  btn.innerHTML = '<span class="ph-dot" aria-hidden="true"></span>Ask PADOSI';

  const panel = document.createElement("section");
  panel.className = "ph-panel";
  panel.id = "ph-panel";
  panel.setAttribute("aria-label", "Ask PADOSI help chat");
  panel.innerHTML = `
    <div class="ph-head"><div><b>Ask PADOSI</b><small>Questions about how PADOSI works</small></div>
      <button class="ph-x" type="button" aria-label="Close help chat">×</button></div>
    <div class="ph-log" role="log" aria-live="polite"></div>
    <form class="ph-form"><textarea rows="1" aria-label="Your question" placeholder="Ask a question…"></textarea>
      <button class="ph-send" type="submit">Send</button></form>`;
  document.body.append(btn, panel);

  const log = panel.querySelector(".ph-log");
  const form = panel.querySelector(".ph-form");
  const input = form.querySelector("textarea");
  const send = form.querySelector(".ph-send");
  const history = [];
  const starters = ["How much does PADOSI cost?", "Do my customers need a new app?", "Which languages can it read?", "Does the AI calculate prices?"];

  function add(cls, html) {
    const d = document.createElement("div");
    d.className = "ph-msg " + cls;
    d.innerHTML = html;
    log.appendChild(d);
    log.scrollTop = log.scrollHeight;
    return d;
  }

  function greet() {
    add("ph-bot", "Namaskara! Ask me anything about PADOSI: setup, languages, prices, WhatsApp, what's coming next.");
    const chips = document.createElement("div");
    chips.className = "ph-chips";
    chips.innerHTML = starters.map((s) => `<button type="button" class="ph-chip">${esc(s)}</button>`).join("");
    chips.addEventListener("click", (e) => {
      const b = e.target.closest(".ph-chip");
      if (b) { chips.remove(); ask(b.textContent); }
    });
    log.appendChild(chips);
  }

  function toggle(open) {
    panel.classList.toggle("open", open);
    btn.setAttribute("aria-expanded", String(open));
    if (open) {
      if (!log.childElementCount) greet();
      input.focus();
    } else {
      btn.focus();
    }
  }

  async function ask(question) {
    question = question.trim();
    if (!question || send.disabled) return;
    add("ph-user", esc(question));
    history.push({ role: "user", content: question });
    input.value = "";
    send.disabled = true;
    const typing = document.createElement("div");
    typing.className = "ph-typing";
    typing.textContent = "Looking it up…";
    log.appendChild(typing);
    log.scrollTop = log.scrollHeight;
    try {
      const res = await fetch("/api/help", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: history }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error((data && data.detail) || "The help chat could not answer right now.");
      history.push({ role: "assistant", content: data.answer });
      const src = data.sources && data.sources.length
        ? `<span class="ph-src">Source: ${data.sources.map(esc).join(" · ")}</span>` : "";
      add("ph-bot", fmt(data.answer) + src);
    } catch (err) {
      history.pop(); // let the person ask the same question again
      add("ph-err", esc(err.message) + " For help, call Yogita Bhuwania on 9430107341.");
    } finally {
      typing.remove();
      send.disabled = false;
      input.focus();
    }
  }

  btn.addEventListener("click", () => toggle(!panel.classList.contains("open")));
  panel.querySelector(".ph-x").addEventListener("click", () => toggle(false));
  panel.addEventListener("keydown", (e) => { if (e.key === "Escape") toggle(false); });
  form.addEventListener("submit", (e) => { e.preventDefault(); ask(input.value); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input.value); }
  });
})();
