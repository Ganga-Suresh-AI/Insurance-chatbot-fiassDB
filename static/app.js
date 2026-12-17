const messages = document.getElementById("messages");
const welcomePanel = document.getElementById("welcomePanel");
const input = document.getElementById("messageInput");
const sendButton = document.getElementById("sendButton");
const newChat = document.getElementById("newChat");
const sidebar = document.getElementById("sidebar");
const sidebarOverlay = document.getElementById("sidebarOverlay");
const menuButton = document.getElementById("menuButton");

function escapeHtml(value) {
    const element = document.createElement("div");
    element.textContent = value;
    return element.innerHTML;
}

function addUserMessage(text) {
    const row = document.createElement("div");
    row.className = "message-row user";
    row.innerHTML = `<div class="message-bubble">${escapeHtml(text)}</div>`;
    messages.appendChild(row);
}

function addAssistantMessage(answer, sources = []) {
    const row = document.createElement("div");
    row.className = "message-row assistant";

    const sourceMarkup = sources.length
        ? `<div class="sources">${sources.map(source => `<span class="source-chip"><i class="fa-regular fa-file-lines"></i> ${escapeHtml(source.source)} · page ${escapeHtml(String(source.page))}</span>`).join("")}</div>`
        : "";

    row.innerHTML = `
        <div class="message-avatar"><i class="fa-solid fa-shield-halved"></i></div>
        <div class="message-bubble">${escapeHtml(answer)}${sourceMarkup}</div>`;
    messages.appendChild(row);
}

function addTyping() {
    const row = document.createElement("div");
    row.id = "typingRow";
    row.className = "message-row assistant";
    row.innerHTML = `
        <div class="message-avatar"><i class="fa-solid fa-shield-halved"></i></div>
        <div class="message-bubble typing"><span></span><span></span><span></span></div>`;
    messages.appendChild(row);
}

function removeTyping() {
    document.getElementById("typingRow")?.remove();
}

async function sendMessage(text) {
    const question = text.trim();
    if (!question) return;

    welcomePanel.style.display = "none";
    addUserMessage(question);
    input.value = "";
    input.style.height = "38px";
    sendButton.disabled = true;
    addTyping();
    scrollToBottom();

    try {
        const response = await fetch("/api/chat", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ message: question })
        });
        const data = await response.json();
        removeTyping();

        if (!response.ok) {
            addAssistantMessage(data.error || "Sorry, I could not complete that request.");
        } else {
            addAssistantMessage(data.answer, data.sources || []);
        }
    } catch (error) {
        removeTyping();
        addAssistantMessage("The chatbot could not connect to the server. Please make sure the Flask backend is running.");
    } finally {
        sendButton.disabled = false;
        scrollToBottom();
    }
}

function scrollToBottom() {
    const conversation = document.getElementById("conversation");
    conversation.scrollTo({ top: conversation.scrollHeight, behavior: "smooth" });
}

sendButton.addEventListener("click", () => sendMessage(input.value));

input.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage(input.value);
    }
});

input.addEventListener("input", () => {
    input.style.height = "38px";
    input.style.height = `${Math.min(input.scrollHeight, 100)}px`;
});

document.querySelectorAll(".quick-card").forEach(card => {
    card.addEventListener("click", () => sendMessage(card.dataset.question));
});

newChat.addEventListener("click", () => {
    messages.innerHTML = "";
    welcomePanel.style.display = "block";
    input.value = "";
    input.focus();
    closeSidebar();
});

menuButton?.addEventListener("click", () => {
    sidebar.classList.add("open");
    sidebarOverlay.classList.add("open");
});

function closeSidebar() {
    sidebar.classList.remove("open");
    sidebarOverlay.classList.remove("open");
}

sidebarOverlay.addEventListener("click", closeSidebar);

fetch("/api/status")
    .then(response => response.ok ? response.json() : null)
    .then(status => {
        if (status && status.ready === false) {
            welcomePanel.querySelector("p").textContent = "The insurance knowledge base is not ready. Add PDF documents to the pdfs folder.";
        }
    })
    .catch(() => {});
