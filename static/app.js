const form = document.querySelector("#chat-form");
const input = document.querySelector("#prompt");
const sendButton = document.querySelector("#send-button");
const messagesNode = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const chatList = document.querySelector("#chat-list");
const sidebar = document.querySelector("#sidebar");
const scrim = document.querySelector("#mobile-scrim");

let messages = [];
let chats = [];
let busy = false;
let activeChatId = null;
let nextChatId = 1;

function resizeInput() {
  input.style.height = "auto";
  input.style.height = `${Math.min(input.scrollHeight, 180)}px`;
  sendButton.disabled = busy || !input.value.trim();
}

function escapeHtml(text) {
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderInlineMarkdown(text) {
  const preserved = [];
  const preserve = (html) => {
    const token = `\u0000${preserved.length}\u0000`;
    preserved.push(html);
    return token;
  };

  let html = escapeHtml(text);
  html = html.replace(/`([^`\n]+)`/g, (_, code) => preserve(`<code>${code}</code>`));
  html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) =>
    preserve(`<a href="${url}" target="_blank" rel="noopener noreferrer">${label}</a>`));
  html = html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^\*])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
  html = html.replace(/~~(.+?)~~/g, "<del>$1</del>");
  return html.replace(/\u0000(\d+)\u0000/g, (_, index) => preserved[Number(index)]);
}

function renderMarkdown(text) {
  const output = [];
  const paragraph = [];
  let list = null;
  let code = null;

  const flushParagraph = () => {
    if (paragraph.length) {
      output.push(`<p>${renderInlineMarkdown(paragraph.join(" "))}</p>`);
      paragraph.length = 0;
    }
  };
  const flushList = () => {
    if (list) {
      output.push(`<${list.type}>${list.items.map((item) => `<li>${renderInlineMarkdown(item)}</li>`).join("")}</${list.type}>`);
      list = null;
    }
  };

  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (code) {
      if (/^\s*```/.test(line)) {
        output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
        code = null;
      } else {
        code.push(line);
      }
      continue;
    }
    if (/^\s*```/.test(line)) {
      flushParagraph();
      flushList();
      code = [];
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const level = heading[1].length;
      output.push(`<h${level}>${renderInlineMarkdown(heading[2])}</h${level}>`);
      continue;
    }

    const item = line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/);
    if (item) {
      flushParagraph();
      const type = item[2] ? "ol" : "ul";
      if (list && list.type !== type) flushList();
      if (!list) list = { type, items: [] };
      list.items.push(item[3]);
      continue;
    }

    flushList();
    paragraph.push(line);
  }

  flushParagraph();
  flushList();
  if (code) output.push(`<pre><code>${escapeHtml(code.join("\n"))}</code></pre>`);
  return output.join("");
}

function createCopyButton(text, label, className) {
  const button = document.createElement("button");
  button.className = `copy-button ${className}`;
  button.type = "button";
  button.title = label;
  button.setAttribute("aria-label", label);
  button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"></rect><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"></path></svg>';
  const status = document.createElement("span");
  status.className = "copy-status";
  button.append(status);

  button.addEventListener("click", async (event) => {
    event.stopPropagation();
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error("Clipboard access is unavailable in this browser.");
      }
      await navigator.clipboard.writeText(text);
      button.classList.add("copied");
      button.classList.remove("copy-failed");
      button.title = "Copied";
      button.setAttribute("aria-label", "Copied");
      status.textContent = "Copied";
      window.setTimeout(() => {
        if (!button.isConnected) return;
        button.classList.remove("copied");
        button.title = label;
        button.setAttribute("aria-label", label);
        status.textContent = "";
      }, 1600);
    } catch (error) {
      console.error("Could not copy text to the clipboard.", error);
      button.classList.add("copy-failed");
      button.title = "Copy failed";
      button.setAttribute("aria-label", "Copy failed");
      status.textContent = "Copy failed";
    }
  });
  return button;
}

function appendMessage(role, text) {
  const article = document.createElement("article");
  article.className = `message ${role}`;

  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "assistant" ? "✳" : "Y";

  const content = document.createElement("div");
  content.className = "message-content";
  const label = document.createElement("div");
  label.className = "message-role";
  label.textContent = role === "assistant" ? "Assistant" : "You";
  const body = document.createElement("div");
  body.className = "message-text";
  if (role === "assistant") {
    body.innerHTML = renderMarkdown(text);
    body.querySelectorAll("pre code").forEach((code) => {
      code.parentElement.append(createCopyButton(code.textContent, "Copy code", "code-copy-button"));
    });
  } else {
    body.textContent = text;
  }

  content.append(label, body);
  if (role === "assistant") {
    const actions = document.createElement("div");
    actions.className = "message-actions";
    actions.append(createCopyButton(text, "Copy answer", "answer-copy-button"));
    content.append(actions);
  }
  article.append(avatar, content);
  messagesNode.append(article);
  article.scrollIntoView({ behavior: "smooth", block: "end" });
  return article;
}

function renderChatList() {
  chatList.replaceChildren();
  chats.forEach((chat) => {
    const item = document.createElement("button");
    item.className = "chat-item";
    item.type = "button";
    const title = document.createElement("span");
    title.textContent = chat.title;
    item.append(title);
    item.addEventListener("click", () => {
      activeChatId = chat.id;
      messages = chat.messages.map((message) => ({ ...message }));
      renderMessages();
      closeSidebar();
    });
    chatList.append(item);
  });
}

function renderMessages() {
  messagesNode.replaceChildren();
  welcome.hidden = messages.length > 0;
  messages.forEach((message) => appendMessage(message.role, message.content));
}

function closeSidebar() {
  sidebar.classList.remove("open");
  scrim.classList.remove("visible");
}

async function submitMessage(text) {
  if (busy || !text.trim()) return;

  const userMessage = { role: "user", content: text.trim() };
  messages.push(userMessage);
  welcome.hidden = true;
  appendMessage("user", userMessage.content);
  input.value = "";
  resizeInput();
  busy = true;
  sendButton.disabled = true;

  const pending = document.createElement("article");
  pending.className = "message assistant";
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "✳";
  const dots = document.createElement("div");
  dots.className = "typing-dots";
  dots.setAttribute("aria-label", "Assistant is thinking");
  dots.innerHTML = "<i></i><i></i><i></i>";
  pending.append(avatar, dots);
  messagesNode.append(pending);
  pending.scrollIntoView({ behavior: "smooth", block: "end" });

  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The request failed.");
    if (!result.message || typeof result.message.content !== "string") {
      throw new Error("The assistant returned an empty response.");
    }
    messages.push(result.message);
    pending.remove();
    appendMessage("assistant", result.message.content);

    if (activeChatId === null) {
      activeChatId = nextChatId++;
      chats.unshift({ id: activeChatId, title: userMessage.content.slice(0, 40), messages: [...messages] });
    } else {
      const currentChat = chats.find((chat) => chat.id === activeChatId);
      if (currentChat) currentChat.messages = [...messages];
    }
    renderChatList();
  } catch (error) {
    pending.remove();
    const errorMessage = error instanceof Error ? error.message : "Something went wrong.";
    const errorNode = document.createElement("div");
    errorNode.className = "error-text";
    errorNode.textContent = errorMessage;
    const lastMessage = messagesNode.lastElementChild;
    if (lastMessage) lastMessage.append(errorNode);
    else appendMessage("assistant", errorMessage);
  } finally {
    busy = false;
    resizeInput();
  }
}

function startNewChat() {
  activeChatId = null;
  messages = [];
  messagesNode.replaceChildren();
  welcome.hidden = false;
  input.value = "";
  resizeInput();
  closeSidebar();
  input.focus();
}

input.addEventListener("input", resizeInput);
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});
form.addEventListener("submit", (event) => {
  event.preventDefault();
  submitMessage(input.value);
});
document.querySelector("#new-chat").addEventListener("click", startNewChat);
document.querySelector("#top-new-chat").addEventListener("click", startNewChat);
document.querySelector("#menu-button").addEventListener("click", () => {
  sidebar.classList.add("open");
  scrim.classList.add("visible");
});
document.querySelector("#sidebar-close").addEventListener("click", closeSidebar);
scrim.addEventListener("click", closeSidebar);
document.querySelectorAll(".suggestion").forEach((button) => {
  button.addEventListener("click", () => {
    input.value = button.dataset.prompt || "";
    resizeInput();
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  });
});
