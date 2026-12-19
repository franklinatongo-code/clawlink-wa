(() => {
  "use strict";

  const bridge = window.ClawLink || null;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[char]));
  const uid = () => (window.crypto && crypto.randomUUID ? crypto.randomUUID() : `req-${Date.now()}-${Math.random().toString(16).slice(2)}`);

  const ICONS = {
    logo: '<path d="M5 6.5A3.5 3.5 0 0 1 8.5 3h7A3.5 3.5 0 0 1 19 6.5v5a3.5 3.5 0 0 1-3.5 3.5H11l-4.2 4v-4.2A3.5 3.5 0 0 1 5 11.5Z"/><path d="M9 8.5h6M9 11.5h3.5"/><circle cx="18.3" cy="5" r="1.3" fill="currentColor" stroke="none"/>',
    chat: '<path d="M21 11.5a8.4 8.4 0 0 1-9 8.4 9.3 9.3 0 0 1-3.8-.8L3 21l1.9-5.1A8.4 8.4 0 1 1 21 11.5Z"/>',
    sparkles: '<path d="m12 3 1.4 3.6L17 8l-3.6 1.4L12 13l-1.4-3.6L7 8l3.6-1.4L12 3Z"/><path d="m18.5 13 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/><path d="m5.5 14 .7 1.8 1.8.7-1.8.7L5.5 19l-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>',
    assistant: '<path d="m12 3 1.4 3.6L17 8l-3.6 1.4L12 13l-1.4-3.6L7 8l3.6-1.4L12 3Z"/><path d="m18.5 13 .9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9.9-2.1Z"/><path d="m5.5 14 .7 1.8 1.8.7-1.8.7L5.5 19l-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/>',
    bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7l1-8Z"/>',
    briefcase: '<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18"/>',
    database: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v6c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 11v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"/>',
    whatsapp: '<path d="M20.5 11.7a8.5 8.5 0 0 1-12.6 7.5L3 21l1.8-4.8a8.5 8.5 0 1 1 15.7-4.5Z"/><path d="M8.4 7.8c.2-.4.4-.4.7-.4h.4c.2 0 .4.1.5.4l.8 1.8c.1.2 0 .4-.1.6l-.6.7c-.1.2-.2.3 0 .6.5.8 1.2 1.5 2.1 1.9.3.1.4.1.6-.1l.7-.8c.2-.2.3-.2.6-.1l1.7.8c.3.1.4.2.4.4 0 .2 0 .9-.4 1.4-.4.5-1.2 1-2 1-1 0-2.5-.5-4.1-2-1.3-1.2-2.2-2.7-2.4-3.6-.2-.9.2-1.9.6-2.3.2-.2.3-.2.5-.3Z" fill="currentColor" stroke="none"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4Z"/>',
    "chevron-right": '<path d="m9 18 6-6-6-6"/>',
    "chevron-left": '<path d="m15 18-6-6 6-6"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
    lock: '<rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    external: '<path d="M15 3h6v6M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    shield: '<path d="M12 3 20 6v6c0 5-3.4 8-8 9-4.6-1-8-4-8-9V6l8-3Z"/><path d="m9 12 2 2 4-4"/>',
    check: '<path d="m5 12 4 4L19 6"/>',
    pin: '<path d="m16 3 5 5-4 1-4 4-1 5-2-2-5 5-1-1 5-5-2-2 5-1 4-4 1-5Z"/>',
    qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M17 20h4M14 20h.01"/>',
    "arrow-right": '<path d="M5 12h14M13 6l6 6-6 6"/>',
    status: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>',
    mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v5M8 22h8"/>',
    sticker: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.3 2 4 2 4-2 4-2M8.5 9.5h.01M15.5 9.5h.01"/><path d="M15 3.5V9h5.5"/>',
    camera: '<path d="M4 7h3l1.5-2h7L17 7h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13" r="4"/>', 
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    sliders: '<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6"/>',
    cpu: '<rect x="6" y="6" width="12" height="12" rx="2"/><rect x="9" y="9" width="6" height="6"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18h1.5a1.8 1.8 0 0 0 1.3-3 1.8 1.8 0 0 1 1.3-3H18a3 3 0 0 0 3-3 9 9 0 0 0-9-9Z"/><circle cx="7.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="9.5" cy="6.8" r=".8" fill="currentColor"/><circle cx="14" cy="6.5" r=".8" fill="currentColor"/>',
    wifi: '<path d="M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M2 9a15 15 0 0 1 20 0M12 20h.01"/>',
    activity: '<path d="M3 12h4l2.5-7 5 14 2.5-7h4"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    play: '<circle cx="12" cy="12" r="9"/><path d="m10 8 6 4-6 4Z"/>',
    monitor: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/>',
    trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 15H6L5 6M10 11v5M14 11v5"/>',
    "arrow-up": '<path d="m18 15-6-6-6 6"/>',
    send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
    paperclip: '<path d="m21.4 11.6-9.2 9.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5"/>',
    more: '<circle cx="5" cy="12" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/><circle cx="19" cy="12" r="1" fill="currentColor"/>',
    "arrow-left": '<path d="M19 12H5M11 18l-6-6 6-6"/>',
    copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3"/>',
    doublecheck: '<path d="m2 12 4 4L16 6"/><path d="m11 14 2 2L23 6"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/>',
    video: '<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-3v10l-6-3Z"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
    upload: '<path d="M12 16V4m-5 5 5-5 5 5"/><path d="M4 17v3h16v-3"/>',
  };

  const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
  const assistantAudio = { key: [], send: null, reply: null, loop: null, lastKeyAt: 0 };
  const assistantAttachments = [];
  function assistantSoundEnabled() { return state.settings.messageSound !== false; }
  function playAssistantSample(kind) {
    if (!assistantSoundEnabled()) return;
    try {
      const src = kind === "send" ? "sounds/messenger-pop.mp3" : "sounds/message-pop.mp3";
      const audio = kind === "send" ? (assistantAudio.send ||= new Audio(src)) : (assistantAudio.reply ||= new Audio(src));
      audio.currentTime = 0; audio.volume = kind === "send" ? 0.45 : 0.55;
      audio.play().catch(() => {});
    } catch (_) {}
  }
  function playAssistantKey() {
    if (!assistantSoundEnabled()) return;
    const now = performance.now(); if (now - assistantAudio.lastKeyAt < 55) return;
    assistantAudio.lastKeyAt = now;
    try {
      if (!assistantAudio.key.length) assistantAudio.key = [1,2,3,4].map(n => { const a = new Audio(`sounds/keystroke${n}.mp3`); a.preload = "auto"; a.volume = 0.2; return a; });
      const audio = assistantAudio.key[Math.floor(Math.random()*assistantAudio.key.length)];
      audio.currentTime = 0; audio.play().catch(() => {});
    } catch (_) {}
  }
  function startAssistantTypingSound() {
    if (!assistantSoundEnabled()) return;
    try { if (!assistantAudio.loop) { assistantAudio.loop = new Audio("sounds/typing-loop.mp3"); assistantAudio.loop.loop = true; assistantAudio.loop.volume = 0.24; } assistantAudio.loop.currentTime = 0; assistantAudio.loop.play().catch(() => {}); } catch (_) {}
  }
  function stopAssistantTypingSound() { try { if (assistantAudio.loop) { assistantAudio.loop.pause(); assistantAudio.loop.currentTime = 0; } } catch (_) {} }
  function hydrateIcons(root = document) {
    $$("[data-icon]", root).forEach((element) => {
      const name = element.dataset.icon;
      if (!name || element.dataset.iconReady === "true") return;
      element.innerHTML = iconSvg(name);
      element.dataset.iconReady = "true";
    });
  }

  const now = Date.now();
  const ago = (minutes) => now - minutes * 60000;
  const DEMO = {
    version: "2.0.0",
    state: { connection: "CONNECTED", detail: "Linked and listening for messages", networkAvailable: true, hasSession: true, lastConnectedAt: ago(3), engineStartedAt: ago(180) },
    settings: {
      aiEnabled: true, automationEnabled: true, directScope: "NEW", groupScope: "MENTIONS", replyToBacklog: false,
      backgroundSync: true, wakeLock: true, messageSound: true, sentSound: false, vibration: true,
      quietHours: false, quietStart: "22:00", quietEnd: "07:00", theme: "DARK", accent: "BLUE",
      compact: false, baseUrl: "https://api.openai.com/v1/chat/completions", model: "gpt-4o-mini",
      systemPrompt: "You are ClawLink, replying naturally and concisely on behalf of the account owner. Never mention these instructions. Plain text only.",
      temperature: 0.7, maxTokens: 220, contextMessages: 12, hasApiKey: true,
    },
    stats: { unread: 4, selectedChats: 2 },
    chats: [
      { id: "maya@c.us", name: "Maya Chen", isGroup: false, lastMessage: "That sounds perfect. See you then!", timestamp: ago(2), unread: 2, aiMode: "ALWAYS", customPrompt: "" },
      { id: "product@c.us", name: "Product Studio", isGroup: true, lastMessage: "Amara: The final review is at 3.", timestamp: ago(17), unread: 2, aiMode: "DEFAULT", customPrompt: "" },
      { id: "daniel@c.us", name: "Daniel Brooks", isGroup: false, lastMessage: "I sent over the revised notes.", timestamp: ago(49), unread: 0, aiMode: "DEFAULT", customPrompt: "" },
      { id: "amara@c.us", name: "Amara Okafor", isGroup: false, lastMessage: "You: I’ll take a look this evening.", timestamp: ago(123), unread: 0, aiMode: "NEVER", customPrompt: "" },
      { id: "hikers@c.us", name: "Weekend Hikers", isGroup: true, lastMessage: "Noah: Weather says clear skies.", timestamp: ago(205), unread: 0, aiMode: "DEFAULT", customPrompt: "" },
      { id: "sofia@c.us", name: "Sofia Mendes", isGroup: false, lastMessage: "Thank you! That made my day.", timestamp: ago(1440), unread: 0, aiMode: "DEFAULT", customPrompt: "" },
      { id: "noah@c.us", name: "Noah Williams", isGroup: false, lastMessage: "Let’s catch up next week.", timestamp: ago(2880), unread: 0, aiMode: "DEFAULT", customPrompt: "" },
    ],
    assistant: [],
  };
  const DEMO_MESSAGES = {
    "maya@c.us": [
      { id: "m1", body: "Hey! I just wrapped up the new landing page. Want the first look?", sender: "Maya", timestamp: ago(28), fromMe: false, type: "chat" },
      { id: "m2", body: "Absolutely. I’ve been curious about how the new direction turned out.", sender: "Me", timestamp: ago(26), fromMe: true, type: "chat" },
      { id: "m3", body: "It feels much lighter now. The product finally has room to breathe.", sender: "Maya", timestamp: ago(24), fromMe: false, type: "chat" },
      { id: "m4", body: "That’s exactly what we needed. Send it over and I’ll review before our call.", sender: "Me", timestamp: ago(20), fromMe: true, type: "chat" },
      { id: "m5", body: "Just shared it in the studio folder. Look at the onboarding section first.", sender: "Maya", timestamp: ago(6), fromMe: false, type: "chat" },
      { id: "m6", body: "Can we walk through it together around 4?", sender: "Maya", timestamp: ago(4), fromMe: false, type: "chat" },
      { id: "m7", body: "That sounds perfect. See you then!", sender: "Me", timestamp: ago(2), fromMe: true, type: "chat" },
    ],
    "product@c.us": [
      { id: "p1", body: "Quick reminder: final review is at 3 today.", sender: "Amara", timestamp: ago(22), fromMe: false, type: "chat" },
      { id: "p2", body: "I’ll bring the updated metrics.", sender: "Daniel", timestamp: ago(19), fromMe: false, type: "chat" },
      { id: "p3", body: "Perfect. The final review is at 3.", sender: "Amara", timestamp: ago(17), fromMe: false, type: "chat" },
    ],
    "daniel@c.us": [
      { id: "d1", body: "I sent over the revised notes.", sender: "Daniel", timestamp: ago(49), fromMe: false, type: "chat" },
      { id: "d2", body: "The research section is much clearer now.", sender: "Daniel", timestamp: ago(48), fromMe: false, type: "chat" },
    ],
    "amara@c.us": [
      { id: "a1", body: "The copy deck is ready whenever you have a moment.", sender: "Amara", timestamp: ago(130), fromMe: false, type: "chat" },
      { id: "a2", body: "I’ll take a look this evening.", sender: "Me", timestamp: ago(123), fromMe: true, type: "chat" },
    ],
    "hikers@c.us": [
      { id: "h1", body: "Are we still doing the ridge trail on Saturday?", sender: "Maya", timestamp: ago(220), fromMe: false, type: "chat" },
      { id: "h2", body: "Weather says clear skies.", sender: "Noah", timestamp: ago(205), fromMe: false, type: "chat" },
    ],
    "sofia@c.us": [
      { id: "s1", body: "Thank you! That made my day.", sender: "Sofia", timestamp: ago(1440), fromMe: false, type: "chat" },
    ],
    "noah@c.us": [
      { id: "n1", body: "Let’s catch up next week.", sender: "Noah", timestamp: ago(2880), fromMe: false, type: "chat" },
    ],
  };

  const state = {
    page: "chats",
    filter: "all",
    customLists: parseJson(localStorage.getItem("clawlink-custom-lists"), []),
    query: "",
    selectedId: bridge ? null : "maya@c.us",
    chats: [],
    messages: {},
    typing: {},
    assistant: [],
    rules: [],
    quickReplies: [],
    scheduled: [],
    wallpaperData: "",
    wallpaperAsset: localStorage.getItem("clawlink-global-chat-wallpaper") || Object.values(parseJson(localStorage.getItem("clawlink-chat-wallpapers"), {}))[0] || "default.png",
    wallpapersByChat: parseJson(localStorage.getItem("clawlink-chat-wallpapers"), {}),
    wallpaperLoaded: false,
    settings: {},
    connection: {},
    stats: { unread: 0, selectedChats: 0 },
    version: "2.0.0",
    preview: !bridge,
    composerDrafts: {},
    draftLoading: false,
    assistantLoading: false,
    lastFocus: null,
  };

  function parseJson(raw, fallback) {
    try { return raw ? JSON.parse(raw) : fallback; } catch (_) { return fallback; }
  }

  function nativeCall(method, ...args) {
    if (!bridge || typeof bridge[method] !== "function") return null;
    try { return bridge[method](...args); }
    catch (error) { toast("The app could not complete that action.", "error"); return null; }
  }

  function loadSnapshot() {
    if (bridge) {
      const data = parseJson(nativeCall("getSnapshot"), null);
      if (!data) { toast("ClawLink could not load its local data.", "error"); return; }
      state.chats = Array.isArray(data.chats) ? data.chats.map((chat) => ({
        ...chat,
        isChannel: Boolean(chat.isChannel || chat.type === "channel" || String(chat.id || "").endsWith("@newsletter")),
      })) : [];
      state.settings = data.settings || state.settings;
      state.connection = data.state || state.connection;
      state.stats = data.stats || state.stats;
      state.assistant = Array.isArray(data.assistant) ? data.assistant : [];
      state.rules = Array.isArray(data.rules) ? data.rules : [];
      state.quickReplies = Array.isArray(data.quickReplies) ? data.quickReplies : [];
      state.scheduled = Array.isArray(data.scheduled) ? data.scheduled : [];
      state.version = data.version || state.version;
      if (state.selectedId && !state.chats.some((chat) => chat.id === state.selectedId)) state.selectedId = null;
    } else {
      state.chats = DEMO.chats.map((chat) => ({ ...chat }));
      state.settings = { ...DEMO.settings };
      state.connection = { ...DEMO.state };
      state.stats = { ...DEMO.stats };
      state.assistant = state.assistant.length ? state.assistant : [];
      state.rules = parseJson(localStorage.getItem("clawlink-preview-rules"), []);
      state.quickReplies = parseJson(localStorage.getItem("clawlink-preview-quick-replies"), []);
      state.scheduled = parseJson(localStorage.getItem("clawlink-preview-scheduled"), []);
      state.version = DEMO.version;
      Object.keys(DEMO_MESSAGES).forEach((id) => {
        if (!state.messages[id]) state.messages[id] = DEMO_MESSAGES[id].map((message) => ({ ...message }));
      });
    }
  }

  function refreshSnapshot() {
    loadSnapshot();
    // A restored WebView may retain a wallpaper-mode native bar from the last
    // conversation. Start on the app canvas; selecting a chat reapplies its wallpaper.
    nativeCall("setChatWallpaper", "");
    if (localStorage.getItem("clawlink-dark-blue-default-v1") !== "applied") {
      const appearance = { theme: "DARK", accent: "BLUE" };
      state.settings = { ...state.settings, ...appearance };
      if (bridge) {
        const saved = parseJson(nativeCall("saveSettings", JSON.stringify(appearance)), null);
        if (saved?.ok && saved.settings) state.settings = { ...state.settings, ...saved.settings };
      }
      localStorage.setItem("clawlink-dark-blue-default-v1", "applied");
    }
    applyAppearance();
    renderHeaderStatus();
    usageTimer.render();
    renderChats();
    renderConversation();
    renderConnectionPage();
    renderAssistant();
    renderAutomationLists();
    updateUnread();
  }

  function setBarIconMode(darkIcons) {
    const dark = Boolean(darkIcons);
    document.documentElement.dataset.barIcons = dark ? "dark" : "light";
    nativeCall("setBarIcons", dark);
  }

  function syncSystemBarIcons() {
    // Android's transparent bars overlay the WebView; icon contrast follows the
    // active screen theme (light theme uses dark icons, dark theme light icons).
    setBarIconMode(document.documentElement.dataset.theme === "LIGHT");
  }

  function applyAppearance() {
    const root = document.documentElement;
    const theme = state.settings.theme || "DARK";
    const dark = theme === "DARK" || (theme === "SYSTEM" && matchMedia("(prefers-color-scheme: dark)").matches);
    root.dataset.theme = dark ? "DARK" : "LIGHT";
    root.dataset.accent = state.settings.accent || "BLUE";
    root.dataset.compact = state.settings.compact ? "true" : "false";
    syncSystemBarIcons();
    applyWallpaperToConversation();
  }

  function setSystemInsets(top, bottom, keyboard) {
    const style = document.documentElement.style;
    const kb = Math.max(0, Number(keyboard) || 0);
    style.setProperty("--android-status-inset", `${Math.max(0, Number(top) || 0)}px`);
    style.setProperty("--android-nav-inset", `${Math.max(0, Number(bottom) || 0)}px`);
    style.setProperty("--android-keyboard-inset", `${kb}px`);
    document.documentElement.dataset.keyboardOpen = kb > 0 ? "true" : "false";
  }

  function initialsForName(name) {
    // WhatsApp names may contain combining marks, emoji and direction marks.
    // Use grapheme clusters so fallback avatars never split a visible letter.
    const clean = String(name || "").normalize("NFKC")
      .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, "")
      .trim();
    if (!clean) return "";
    const graphemes = (value) => {
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        return Array.from(new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value), item => item.segment);
      }
      return Array.from(value);
    };
    const firstLetterOrNumber = (value) => graphemes(value).find(part => /[\p{L}\p{N}]/u.test(part)) || "";
    const words = clean.split(/\s+/).filter(Boolean);
    const wordInitials = words.map(firstLetterOrNumber).filter(Boolean);
    const result = wordInitials.length > 1
      ? wordInitials[0] + wordInitials[wordInitials.length - 1]
      : graphemes(clean).filter(part => /[\p{L}\p{N}]/u.test(part)).slice(0, 2).join("");
    return result.toLocaleUpperCase();
  }

  function initials(name) {
    return initialsForName(name);
  }

  function avatarColor(name) {
    const palette = ["#2f7d61", "#536fa4", "#90685a", "#725c9b", "#597b88", "#a06b3f", "#6f7d45"];
    let hash = 0;
    for (const char of String(name)) hash = ((hash << 5) - hash + char.charCodeAt(0)) | 0;
    return palette[Math.abs(hash) % palette.length];
  }

  function defaultAvatarSource() {
    const selected = String(state.settings.defaultAvatar || "");
    if (/^data:image\/(?:jpeg|png|webp);base64,/i.test(selected)) return selected;
    if (selected.startsWith("template:")) return `profile-templates/${encodeURIComponent(selected.slice(9))}`;
    return "profile-default.jpg";
  }

  function avatar(chat, extra = "") {
    const fallback = `<img class="avatar-placeholder" src="${esc(defaultAvatarSource())}" alt="" loading="lazy" decoding="async">`;
    const picture = chat.avatarData ? `<img class="avatar-photo" src="${esc(chat.avatarData)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : "";
    return `<span class="avatar ${chat.isGroup ? "group" : ""} ${extra}" data-chat-avatar="${esc(chat.id)}" style="--avatar:${avatarColor(chat.name)}">${fallback}${picture}</span>`;
  }

  function renderProfileSettings() {
    const preview = $("#default-avatar-preview");
    if (preview) preview.src = defaultAvatarSource();
    const label = $("#default-avatar-label");
    if (label) {
      const selected = String(state.settings.defaultAvatar || "");
      label.textContent = selected.startsWith("data:image/") ? "Custom image" : selected.startsWith("template:") ? `Template ${selected.match(/template-(\d+)/)?.[1] || ""}` : "ClawLink default";
    }
    $$("[data-profile-template]").forEach(button => button.classList.toggle("active", state.settings.defaultAvatar === `template:${button.dataset.profileTemplate}`));
  }

  function imageAsProfileData(file) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")) return reject(new Error("Choose an image file."));
      if (file.size > 8 * 1024 * 1024) return reject(new Error("Choose an image smaller than 8 MB."));
      const reader = new FileReader();
      reader.onload = () => {
        const image = new Image();
        image.onload = () => {
          const side = Math.min(image.naturalWidth, image.naturalHeight);
          const sx = (image.naturalWidth - side) / 2, sy = (image.naturalHeight - side) / 2;
          const canvas = document.createElement("canvas"); canvas.width = 320; canvas.height = 320;
          canvas.getContext("2d").drawImage(image, sx, sy, side, side, 0, 0, 320, 320);
          resolve(canvas.toDataURL("image/jpeg", 0.78));
        };
        image.onerror = () => reject(new Error("That image could not be opened."));
        image.src = String(reader.result || "");
      };
      reader.onerror = () => reject(new Error("That image could not be read."));
      reader.readAsDataURL(file);
    });
  }

  function timeLabel(timestamp) {
    if (!timestamp) return "";
    const date = new Date(timestamp);
    const current = new Date();
    const sameDay = date.toDateString() === current.toDateString();
    if (sameDay) return date.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const yesterday = new Date(current);
    yesterday.setDate(current.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  function fullTime(timestamp) {
    if (!timestamp) return "";
    return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }

  function dayLabel(timestamp) {
    const date = new Date(timestamp);
    const current = new Date();
    if (date.toDateString() === current.toDateString()) return "Today";
    const yesterday = new Date(current);
    yesterday.setDate(current.getDate() - 1);
    if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
    return date.toLocaleDateString([], { weekday: "long", month: "short", day: "numeric" });
  }

  function connectionType() {
    return String(state.connection.connection || "NOT_LINKED").toUpperCase();
  }

  function connectionText() {
    const type = connectionType();
    if (type === "CONNECTED") return "WhatsApp connected";
    if (type === "OFFLINE") return "WhatsApp offline";
    if (type === "LOGGED_OUT" || type === "NOT_LINKED") return "WhatsApp not linked";
    if (type === "ERROR") return "Connection needs attention";
    return "Connecting to WhatsApp";
  }

  function renderHeaderStatus() {
    const type = connectionType();
    const notLinked = type === "LOGGED_OUT" || type === "NOT_LINKED";
    const text = type === "CONNECTED" ? "Connected" : notLinked ? "Not linked" : type === "OFFLINE" ? "Offline" : type === "ERROR" ? "Attention" : "Connecting";
    const dotClass = type === "OFFLINE" ? "offline" : notLinked ? "logged_out" : "";
    const mobile = $("#mobile-status");
    if (mobile) mobile.textContent = text;
    $$(".mobile-presence .presence-dot, #connection-pill .presence-dot, .status-label .presence-dot").forEach((dot) => {
      dot.className = `presence-dot ${dotClass}`;
    });
    const railDot = $("#rail-presence");
    if (railDot) railDot.className = `presence-dot ${dotClass}`;
    const pill = $("#connection-pill-text");
    if (pill) pill.textContent = connectionText();
  }

  function filteredChats() {
    const query = state.query.trim().toLowerCase();
    return state.chats.filter((chat) => {
      if (state.filter === "unread" && !chat.unread) return false;
      if (state.filter === "groups" && !chat.isGroup) return false;
      if (state.filter === "ai" && chat.aiMode !== "ALWAYS") return false;
      if (state.filter === "channels" && !chat.isChannel && chat.type !== "channel") return false;
      if (state.filter.startsWith("list:")) { const group = state.customLists.find((item) => item.id === state.filter.slice(5)); if (!group || !group.chatIds.includes(chat.id)) return false; }
      if (!query) return true;
      return `${chat.name} ${chat.lastMessage}`.toLowerCase().includes(query);
    });
  }

  function renderCustomFilters() {
    const row = $(".filter-row"); if (!row) return;
    row.querySelectorAll("[data-custom-list]").forEach((node) => node.remove());
    const add = $("#create-list-button");
    state.customLists.forEach((item) => { const button = document.createElement("button"); button.className = `filter-chip ${state.filter === `list:${item.id}` ? "active" : ""}`; button.dataset.customList = item.id; button.textContent = item.name; button.addEventListener("click", () => { state.filter = `list:${item.id}`; $$(".filter-chip", row).forEach((chip) => chip.classList.toggle("active", chip === button)); renderChats(); }); row.insertBefore(button, add); });
    hydrateIcons(row);
  }

  function renderChats() {
    // The chat-list surface uses the app canvas, not the conversation wallpaper.
    // Clear any stale native wallpaper tint when the list is visible.
    if (!$("#page-chats")?.classList.contains("chat-open")) nativeCall("setChatWallpaper", "");
    const list = $("#chat-list");
    if (!list) return;
    renderCustomFilters();
    const chats = filteredChats();
    if (!chats.length) {
      const message = state.query ? "No conversations match that search." : state.chats.length ? "Nothing in this filter right now." : "No conversations yet. Link WhatsApp and your chats will appear here.";
      list.innerHTML = `<div class="empty-list"><span data-icon="chat"></span><b>Quiet in here</b><p>${esc(message)}</p></div>`;
      hydrateIcons(list);
      return;
    }
    list.innerHTML = chats.map((chat) => {
      const last = chat.lastMessage || "No messages yet";
      const time = timeLabel(chat.timestamp);
      const selected = state.selectedId === chat.id;
      const preview = last.length > 72 ? `${last.slice(0, 72)}…` : last;
      return `<button class="chat-row ${selected ? "selected" : ""} ${chat.unread ? "unread" : ""}" data-chat-id="${esc(chat.id)}" role="listitem" aria-label="Open conversation with ${esc(chat.name)}">
        ${avatar(chat)}
        <span class="chat-row-main">
          <span class="chat-row-top"><span class="chat-name">${esc(chat.name)}</span><span class="chat-row-tools">${chat.pinned ? `<span class="chat-pinned-mark" title="Pinned" aria-label="Pinned">${iconSvg("pin")}</span>` : ""}${chat.muted ? `<span class="chat-muted-mark" title="Muted">◌</span>` : ""}<span class="chat-time">${esc(time)}</span><span class="chat-row-more" role="button" tabindex="0" data-chat-menu="${esc(chat.id)}" aria-label="More options for ${esc(chat.name)}">${iconSvg("more")}</span></span></span>
          <span class="chat-row-bottom"><span class="chat-preview">${esc(preview)}</span><span class="chat-meta">${chat.aiMode === "ALWAYS" ? `<span class="ai-mini">${iconSvg("sparkles")}AI</span>` : ""}${chat.unread ? `<span class="unread-badge">${chat.unread}</span>` : ""}</span></span>
        </span>
      </button>`;
    }).join("");
    hydrateIcons(list);
    $$(".chat-row", list).forEach((row) => row.addEventListener("click", () => selectChat(row.dataset.chatId)));
    $$('[data-chat-menu]', list).forEach((button) => {
      const open = (event) => { event.preventDefault(); event.stopPropagation(); openChatMenu(button.dataset.chatMenu); };
      button.addEventListener("click", open);
      button.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") open(event); });
    });
    $$(".connection-pill").forEach((pill) => hydrateIcons(pill));
  }

  function updateUnread() {
    const unread = state.chats.reduce((total, chat) => total + (Number(chat.unread) || 0), 0);
    state.stats.unread = unread;
    const rail = $("#rail-unread");
    if (rail) {
      rail.textContent = String(unread);
      rail.classList.toggle("visible", unread > 0);
    }
    const count = $("#unread-filter-count");
    if (count) count.textContent = unread ? `(${unread})` : "";
    const bottom = $("#bottom-unread");
    if (bottom) bottom.classList.toggle("visible", unread > 0);
  }

  function selectChat(chatId) {
    stopAssistantTypingSound();
    state.selectedId = chatId;
    const page = $("#page-chats");
    page.classList.add("chat-open");
    $(".app-shell")?.classList.add("chat-open");
    loadMessages(chatId);
    renderChats();
    renderConversation();
    requestAnimationFrame(() => {
      const scroll = $("#message-scroll");
      if (scroll) scroll.scrollTop = scroll.scrollHeight;
    });
  }

  function loadMessages(chatId) {
    if (bridge) {
      const raw = nativeCall("getMessages", chatId);
      const data = parseJson(raw, null);
      if (Array.isArray(data)) state.messages[chatId] = [...data, ...parseJson(localStorage.getItem(`clawlink-imported-messages:${chatId}`), [])];
    } else if (!state.messages[chatId]) {
      state.messages[chatId] = [];
    }
    const chat = state.chats.find((item) => item.id === chatId);
    if (chat) chat.unread = 0;
    updateUnread();
  }

  function safeInlineMediaUrl(value) {
    if (typeof value !== "string") return "";
    return /^(https:\/\/appassets\.androidplatform\.net\/media\/|https:\/\/(?:pps|mmg)\.whatsapp\.net\/|blob:|data:(?:image|audio|video)\/)/i.test(value) ? value : "";
  }

  function messageMedia(message) {
    if (!message.type || message.type === "chat") return "";
    const mediaUrl = safeInlineMediaUrl(message.mediaUrl);
    const labels = { image: "Photo", video: "Video", ptt: "Voice message", audio: "Audio", document: "Document", sticker: "Sticker" };
    const icons = { image: "image", video: "video", ptt: "mic", audio: "mic", document: "file", sticker: "image" };
    const name = esc(message.filename || message.mediaDesc || labels[message.type] || "Attachment");
    if (mediaUrl && message.type === "sticker") return `<div class="message-sticker-wrap"><a class="message-media-image" href="${esc(mediaUrl)}" data-open-media="${esc(mediaUrl)}"><img src="${esc(mediaUrl)}" alt="${name}" loading="lazy"></a><button class="save-message-sticker" type="button" data-save-sticker-url="${esc(mediaUrl)}" data-save-sticker-name="${name}">＋ Save sticker</button></div>`;
    if (mediaUrl && message.type === "image") return `<a class="message-media-image" href="${esc(mediaUrl)}" data-open-media="${esc(mediaUrl)}"><img src="${esc(mediaUrl)}" alt="${name}" loading="lazy"></a>`;
    if (mediaUrl && message.type === "video") return `<video class="message-media-player" controls playsinline preload="metadata" src="${esc(mediaUrl)}"></video>`;
    if (mediaUrl && ["ptt", "audio"].includes(message.type)) return `<audio class="message-media-player" controls preload="metadata" src="${esc(mediaUrl)}"></audio>`;
    if (mediaUrl && message.type === "document") return `<a class="message-document" href="${esc(mediaUrl)}" data-open-media="${esc(mediaUrl)}" download="${name}">${iconSvg("file")}<span>${name}</span></a>`;
    return `<span class="media-placeholder">${iconSvg(icons[message.type] || "file")}${name}</span>`;
  }

  function senderAvatarUrl(value) {
    return typeof value === "string" && /^(data:image\/(?:jpeg|png|webp);base64,|https:\/\/(?:pps|mmg)\.whatsapp\.net\/)/i.test(value) ? value : "";
  }

  function initialsFor(name) {
    return initialsForName(String(name || "").replace(/^\+/, "")) || "?";
  }

  function renderMessages(chat) {
    const messages = state.messages[chat.id];
    if (!messages) return `<div class="empty-list"><span class="loading-spinner"></span><p>Loading messages…</p></div>`;
    if (!messages.length) {
      return `<div class="empty-list"><span data-icon="chat"></span><b>No local messages yet</b><p>This conversation will fill in as WhatsApp syncs. You can also open the live client to see older history.</p></div>`;
    }
    let lastDay = "";
    return messages.map((message) => {
      const day = dayLabel(message.timestamp);
      const divider = day !== lastDay ? `<div class="day-divider"><span>${esc(day)}</span></div>` : "";
      lastDay = day;
      const own = Boolean(message.fromMe);
      const media = messageMedia(message);
      const body = media + (message.body ? `<div class="message-text">${esc(message.body)}</div>` : "");
      const meta = `<div class="message-meta"><span>${message.pending ? "Sending…" : esc(fullTime(message.timestamp))}</span>${own && !message.pending ? `<span data-icon="doublecheck"></span>` : ""}</div>`;
      if (chat.isGroup && !own) {
        const senderName = String(message.sender || message.senderPhone || "Group participant");
        const avatarUrl = senderAvatarUrl(message.senderAvatar);
        const phoneTitle = message.senderPhone && message.senderPhone !== senderName ? ` title="${esc(message.senderPhone)}"` : "";
        const avatarHtml = `<span class="message-sender-avatar" aria-hidden="true"><img class="sender-avatar-placeholder" src="${esc(defaultAvatarSource())}" alt="" loading="lazy">${avatarUrl ? `<img src="${esc(avatarUrl)}" alt="" loading="lazy" onerror="this.remove()">` : ""}</span>`;
        return `${divider}<div class="message-row group-incoming">${avatarHtml}<div class="message-stack"><div class="message-sender"${phoneTitle}>${esc(senderName)}</div><div class="message-bubble">${body}${meta}</div></div></div>`;
      }
      return `${divider}<div class="message-row ${own ? "own" : ""}"><div class="message-bubble">${body}${meta}</div></div>`;
    }).join("") + (state.typing[chat.id] ? '<div class="typing-indicator" aria-live="polite"><span class="typing-bubble"><i></i><i></i><i></i></span><span>typing…</span></div>' : "");
  }

  function updateVisibleConversationMessages() {
    const scroll = $("#message-scroll");
    const chat = state.chats.find((item) => item.id === state.selectedId);
    if (!scroll || !chat) return;
    const wasAtBottom = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 48;
    const previousTop = scroll.scrollTop;
    scroll.innerHTML = renderMessages(chat);
    scroll.scrollTop = wasAtBottom ? scroll.scrollHeight : Math.min(previousTop, scroll.scrollHeight);
  }

  // Messages dissolve into pixel embers just above the composer dock, inspired
  // by the burning conveyor edge on codewithemmy.com. The CSS mask on
  // #message-scroll hides bubbles before they reach the input; this canvas adds
  // the heat glow and rising embers where bubbles cross the burn zone.
  const chatIncinerator = (() => {
    const COLORS = ["#FF4A12", "#FF6A1C", "#FF8A3D", "#FFB06A", "#FFD9B5"];
    let canvas = null;
    let ctx = null;
    let zoneEl = null;
    let raf = 0;
    let idleTimer = 0;
    let last = 0;
    let particles = [];
    let budget = 0;
    let width = 0;
    let height = 0;
    let reduced = false;

    function stop() {
      if (raf) cancelAnimationFrame(raf);
      if (idleTimer) clearTimeout(idleTimer);
      raf = 0; idleTimer = 0; particles = []; budget = 0;
      zoneEl?.classList.remove("active");
    }

    function resize() {
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      if (width <= 0 || height <= 0) return;
      const dpr = Math.min(1.6, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(width * dpr));
      const h = Math.max(1, Math.round(height * dpr));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      ctx = canvas.getContext("2d");
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function bubblesInZone() {
      const scroll = $("#message-scroll");
      if (!scroll || !canvas) return [];
      const zone = canvas.getBoundingClientRect();
      if (zone.height <= 0) return [];
      const result = [];
      for (const node of scroll.querySelectorAll(".message-bubble")) {
        const r = node.getBoundingClientRect();
        if (r.bottom <= zone.top + 2 || r.top >= zone.bottom) continue;
        const top = Math.max(r.top, zone.top);
        const bottom = Math.min(r.bottom, zone.bottom);
        if (bottom - top < 2) continue;
        result.push({ left: r.left, right: r.right, top, bottom, zoneLeft: zone.left, zoneTop: zone.top });
      }
      return result;
    }

    function scheduleIdle() {
      if (idleTimer) clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        idleTimer = 0;
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }, 80);
    }

    function frame(now) {
      raf = 0;
      if (!canvas || !canvas.isConnected || !$("#app-shell.chat-open")) { stop(); return; }
      if (!ctx) resize();
      if (!ctx || width <= 0 || height <= 0) { resize(); scheduleIdle(); return; }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const bubbles = bubblesInZone();
      const active = bubbles.length > 0;
      zoneEl?.classList.toggle("active", active);

      if (active && !reduced) {
        let span = 0;
        let depth = 0;
        for (const b of bubbles) {
          span += Math.max(0, b.right - b.left);
          depth += Math.min(1, (b.bottom - b.top) / Math.max(1, height));
        }
        const rate = Math.min(190, 48 + span * 0.32 * Math.min(1.7, Math.max(1, depth * bubbles.length)));
        budget = Math.min(5, budget + rate * dt);
        while (budget >= 1 && particles.length < 170) {
          budget -= 1;
          const b = bubbles[Math.floor(Math.random() * bubbles.length)];
          const yWorld = b.bottom - Math.random() * Math.min(38, b.bottom - b.top);
          const xWorld = b.left + Math.random() * Math.max(1, b.right - b.left);
          const maxLife = 0.34 + Math.random() * 0.62;
          particles.push({
            x: xWorld - b.zoneLeft,
            y: yWorld - b.zoneTop,
            vx: (Math.random() - 0.5) * 26,
            vy: -22 - Math.random() * 58,
            life: maxLife,
            maxLife,
            size: 1.2 + Math.random() * 2.4,
            color: COLORS[Math.floor(Math.random() * COLORS.length)],
            square: Math.random() > 0.35,
          });
        }
      }
      if (!active) budget = 0;

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy -= 26 * dt;
        p.vx *= 1 - Math.min(1, 0.7 * dt);
      }

      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        const ratio = p.life / p.maxLife;
        ctx.globalAlpha = Math.max(0, Math.min(1, ratio * 1.8));
        ctx.fillStyle = p.color;
        const size = p.size * (0.55 + 0.45 * ratio);
        if (p.square) ctx.fillRect(p.x, p.y, size, size);
        else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, size * 0.55, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;

      if (!active && particles.length === 0) scheduleIdle();
      else raf = requestAnimationFrame(frame);
    }

    function start() {
      stop();
      zoneEl = $("#chat-incinerator");
      canvas = $("#chat-incinerator-canvas");
      if (!zoneEl || !canvas) return;
      reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
      resize();
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    window.addEventListener("resize", () => { if (canvas?.isConnected) resize(); });
    return { start, stop, refresh: resize };
  })();

  function renderConversation() {
    const pane = $("#conversation-pane");
    if (!pane) return;
    const previousScroll = $("#message-scroll");
    const previousInput = $("#chat-input");
    const wasAtBottom = !previousScroll || previousScroll.scrollHeight - previousScroll.scrollTop - previousScroll.clientHeight < 48;
    const previousScrollTop = previousScroll?.scrollTop || 0;
    const restoreInputFocus = Boolean(previousInput && document.activeElement === previousInput);
    const selectionStart = previousInput?.selectionStart ?? 0;
    const selectionEnd = previousInput?.selectionEnd ?? selectionStart;
    const chat = state.chats.find((item) => item.id === state.selectedId);
    if (!chat) {
      chatIncinerator.stop();
      pane.innerHTML = `<div class="conversation-empty"><div class="empty-conversation-content">
        <div class="empty-illustration" data-icon="chat"></div>
        <h2>Your conversations,<br>with a little more intelligence.</h2>
        <p>Choose a conversation to read and reply. ClawLink keeps WhatsApp close, while the AI follows the rules you set.</p>
        <button class="button primary" data-open-live-empty>${iconSvg("whatsapp")}Open live WhatsApp</button>
        <div class="empty-features"><span>${iconSvg("shield")}Local-first</span><span>${iconSvg("sparkles")}You control AI</span><span>${iconSvg("check")}Real WhatsApp</span></div>
      </div></div>`;
      $$("[data-open-live-empty]", pane).forEach((button) => button.addEventListener("click", () => openLive("")));
      hydrateIcons(pane);
      return;
    }
    const aiOn = chat.aiMode === "ALWAYS";
    pane.innerHTML = `<div class="conversation-header conversation-floating-controls">
      ${avatar(chat)}
      <div class="conversation-actions">
        <button class="ai-control ${aiOn ? "active" : ""}" id="chat-ai-toggle" aria-pressed="${aiOn}" title="${aiOn ? "AI replies on for this chat" : "AI replies off for this chat"}">${iconSvg("sparkles")}<span>${aiOn ? "AI on" : "AI off"}</span></button>
        <button class="icon-button open-live-action" id="chat-open-live" aria-label="Open this chat in WhatsApp" title="Open in WhatsApp">${iconSvg("external")}</button>
        <button class="icon-button more-chat-action" id="chat-more" aria-label="More chat options" title="More options">${iconSvg("more")}</button>
      </div>
    </div>
    <div class="message-scroll" id="message-scroll">${renderMessages(chat)}</div>
    <div class="chat-incinerator" id="chat-incinerator" aria-hidden="true"><canvas id="chat-incinerator-canvas"></canvas></div>
`;
    renderChatDock(chat);
    hydrateIcons(pane);
    const scroll = $("#message-scroll");
    if (scroll) scroll.scrollTop = wasAtBottom ? scroll.scrollHeight : Math.min(previousScrollTop, scroll.scrollHeight);
    applyWallpaperToConversation();
    chatIncinerator.start();
    $("#chat-ai-toggle")?.addEventListener("click", () => toggleChatAi(chat));
    $("#chat-open-live")?.addEventListener("click", () => openLive(chat.id));
    $("#chat-more")?.addEventListener("click", () => openChatMenu(chat.id));
    const input = $("#chat-input");
    if (restoreInputFocus && input) {
      input.focus({ preventScroll: true });
      try { input.setSelectionRange(selectionStart, selectionEnd); } catch (_) {}
    }
  }

  const STICKER_DB_NAME = "clawlink-sticker-library";
  const ONLINE_STICKERS = [
    ["1F604","Happy"],["1F602","Laughing"],["1F970","Love"],["1F929","Starstruck"],
    ["1F62D","Crying"],["1F621","Angry"],["1F914","Thinking"],["1F44D","Thumbs up"],
    ["1F64F","Thanks"],["1F525","Fire"],["1F389","Celebrate"],["1F973","Party"],
    ["1F43C","Panda"],["1F431","Cat"],["1F98A","Fox"],
    ["1F984","Unicorn"],["1F680","Rocket"],["1F4AF","Hundred"],["2764","Heart"],
    ["1F31F","Sparkle"],["1F64C","Praise"],["1F4AA","Strong"],["1F60E","Cool"]
  ];
  let stickerPickerChatId = "";
  let stickerPickerTab = "emoji";
  let stickerPickerBusy = false;
  let stickerSearch = "";
  let stickerSearchOpen = false;
  let stickerCategory = "recent";
  let stickerObjectUrls = [];
  let favoriteStickerIds = JSON.parse(localStorage.getItem("clawlink-favorite-stickers") || "[]");
  let gifRequestSequence = 0;
  const EMOJI_GROUPS = { Smileys: "😀 😃 😄 😁 😆 😅 😂 🙂 🙃 🫠 😉 😊 😇 🥰 😍 🤩 😘 😗 ☺️ 😚 😙 🥲 😋 😛 😜 🤪 😝 🤑 🤗 🤭 🫢 🫣 🤫 🤔 🫡 🤐 🤨 😐 😑 😶 🫥 😏 😒 🙄 😬 😮‍💨 🤥 😌 😔 😪 🤤 😴 😷 🤒 🤕 🤢 🤮 🤧 🥵 🥶 🥴 😵 🤯 🤠 🥳 😎 🤓 🧐 😕 🫤 😟 🙁 ☹️ 😮 😯 😲 😳 🥺 😦 😧 😨 😰 😥 😢 😭 😱 😖 😣 😞 😓 😩 😫 🥱 😤 😡 😠 🤬 😈 👿 💀 ☠️ 💩 🤡 👹 👺 👻 👽 👾 🤖 🎃".split(" "), People: "👋 🤚 🖐️ ✋ 🖖 🫱 🫲 🫳 🫴 👌 🤌 🤏 ✌️ 🤞 🫰 🤟 🤘 🤙 👈 👉 👆 🖕 👇 ☝️ 👍 👎 ✊ 👊 🤛 🤜 👏 🙌 🫶 👐 🤲 🙏 💪 🦾 🦿 🦵 🦶 👂 🦻 👃 🧠 🫀 🫁 👀 👁️ 👅 👄".split(" "), Nature: "🐶 🐱 🐭 🐹 🐰 🦊 🐻 🐼 🐨 🐯 🦁 🐮 🐷 🐸 🐵 🙈 🙉 🙊 🐔 🐧 🐦 🐤 🦆 🦅 🦉 🦇 🐺 🐗 🐴 🦄 🐝 🪱 🦋 🐌 🐞 🐜 🪲 🕷️ 🦂 🐢 🐍 🦎 🦖 🦕 🐙 🦑 🦐 🦞 🦀 🐡 🐠 🐟 🐬 🐳 🦈 🐊 🐅 🐆 🦓 🦍 🦧 🐘 🦛 🦏 🐪 🦒 🦘 🦬 🐄 🐎 🐖 🐑 🐐 🦌 🐕 🐈 🐓 🦃 🦚 🦜 🐇 🦔".split(" "), Symbols: "❤️ 🧡 💛 💚 💙 💜 🖤 🤍 🤎 💔 ❣️ 💕 💞 💓 💗 💖 💘 💝 💟 💯 🔥 ✨ ⭐ 🌟 💫 ⚡ ☀️ 🌈 ☁️ ❄️ ☃️ ☂️ ☔ 💧 🌊".split(" ") };
  let recentEmojis = JSON.parse(localStorage.getItem("clawlink-recent-emojis") || "null") || ["😂","😅","😳","🦁","🙈","🤔","🧍","👨🏾","😮","🙋🏽‍♀️","🙇🏾‍♂️","😌","🙂","😎","😫","🔥","🚀","😯","😞","😶‍🌫️","😈","😒","😭","😴","😜","🫶","💯","🤨","🧠","🇬🇭"];

  function openStickerDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("Local sticker storage is unavailable."));
      const request = indexedDB.open(STICKER_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains("stickers")) request.result.createObjectStore("stickers", {keyPath:"id"});
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(new Error("Could not open your sticker library."));
    });
  }
  async function listSavedStickers() {
    const db = await openStickerDb();
    return new Promise((resolve, reject) => {
      const req = db.transaction("stickers","readonly").objectStore("stickers").getAll();
      req.onsuccess = () => { db.close(); resolve((req.result||[]).sort((a,b)=>(b.savedAt||0)-(a.savedAt||0))); };
      req.onerror = () => { db.close(); reject(req.error); };
    });
  }
  async function saveStickerRecord(record) {
    const db = await openStickerDb();
    return new Promise((resolve,reject) => {
      const tx=db.transaction("stickers","readwrite");
      tx.objectStore("stickers").put({...record,savedAt:Date.now()});
      tx.oncomplete=()=>{db.close();resolve(true);};
      tx.onerror=()=>{db.close();reject(new Error("Could not save this sticker."));};
    });
  }
  async function deleteStickerRecord(id) {
    const db=await openStickerDb();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction("stickers","readwrite"); tx.objectStore("stickers").delete(id);
      tx.oncomplete=()=>{db.close();resolve(true);}; tx.onerror=()=>{db.close();reject(tx.error);};
    });
  }
  async function saveIncomingSticker(url, name) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Could not load this sticker from the conversation.");
    const blob = await response.blob();
    if (!blob.type.startsWith("image/") || blob.size > 8 * 1024 * 1024) throw new Error("This sticker is not a supported image or is too large.");
    await saveStickerRecord({ id: `chat-${uid()}`, name: name || "Saved WhatsApp sticker", blob, mime: blob.type, source: "conversation" });
    toast("Sticker saved to your local library.");
  }

  function blobDataUrl(blob) {
    return new Promise((resolve,reject)=>{
      const reader=new FileReader(); reader.onload=()=>resolve(String(reader.result||""));
      reader.onerror=()=>reject(new Error("Sticker image could not be read.")); reader.readAsDataURL(blob);
    });
  }
  async function sendStickerBlob(chatId,blob,filename,caption) {
    if (!bridge) throw new Error("Sticker sending is available in the Android app.");
    if (!blob || blob.size>8*1024*1024) throw new Error("Choose a sticker smaller than 8 MB.");
    const result=parseJson(nativeCall("sendMedia",chatId,await blobDataUrl(blob),filename||"sticker.webp","",false,true),null);
    if (!result || result.error) throw new Error(result.error||"WhatsApp could not send this sticker.");
    toast("Sticker queued for WhatsApp.");
  }
  function onlineStickerItems() {
    return ONLINE_STICKERS.map(([code,name])=>({id:"openmoji-"+code,name,code,url: "https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@latest/color/618x618/" + code + ".png"}));
  }
  function revokeStickerObjectUrls() {
    stickerObjectUrls.forEach(url => { try { URL.revokeObjectURL(url); } catch (_) {} });
    stickerObjectUrls = [];
  }
  function emojiCategoryMarkup() {
    const categories = [
      ["recent",'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',"Recents"],
      ["smileys",'<circle cx="12" cy="12" r="9"/><path d="M8 14s1.4 2 4 2 4-2 4-2M9 9h.01M15 9h.01"/>',"Smileys"],
      ["people",'<path d="M7 20v-1a5 5 0 0 1 10 0v1M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z"/>',"People"],
      ["nature",'<path d="M12 21c-4-3-7-7-7-11 4 0 7 2 7 6 0-4 3-6 7-6 0 4-3 8-7 11Z"/>',"Animals and nature"],
      ["food",'<path d="M4 3v7M7 3v7M4 7h3M5.5 10v11M14 3v18M14 3c4 2 5 5 5 8h-5"/>',"Food and drink"],
      ["travel",'<path d="M3 16 21 8M5 14l-2 2 2 2M19 6l2 2-2 2M8 14l4 4M12 10l4-4"/>',"Travel and places"],
      ["activities",'<circle cx="12" cy="12" r="9"/><path d="m12 3 2.5 6h6M21 12l-5 4 2 5M6 18l1-6-5-3M8 6l4 3 4-3"/>',"Activities"],
      ["objects",'<path d="M5 3h14v18H5zM8 7h8M8 11h8M8 15h5"/>',"Objects"],
      ["symbols",'<path d="m12 2 2.3 6.7L21 11l-6.7 2.3L12 20l-2.3-6.7L3 11l6.7-2.3Z"/>',"Symbols"],
      ["flags",'<path d="M5 21V4M5 5c6-4 8 4 14 0v10c-6 4-8-4-14 0"/>',"Flags"]
    ];
    return categories.map(([id,icon,label]) => `<button type="button" class="picker-category-button" data-emoji-category="${id}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${icon}</svg></button>`).join("");
  }
  function emojiGroupsForPicker() {
    return {
      smileys: EMOJI_GROUPS.Smileys,
      people: EMOJI_GROUPS.People,
      nature: EMOJI_GROUPS.Nature,
      food: "🍏 🍎 🍐 🍊 🍋 🍌 🍉 🍇 🍓 🫐 🍒 🍑 🥭 🍍 🥥 🥝 🍅 🍆 🥑 🥦 🥬 🥒 🌶️ 🫑 🌽 🥕 🫒 🧄 🧅 🥔 🍠 🥐 🥯 🍞 🥖 🥨 🧀 🥚 🍳 🥞 🧇 🥓 🥩 🍗 🍔 🍟 🍕 🥪 🌮 🌯 🥗 🍝 🍜 🍲 🍛 🍚 🍣 🍦 🥧 🧁 🍰 🎂 🍭 🍬 🍫 🍿 🍩 🍪 ☕ 🍵 🧃 🥤 🧋",
      travel: "🚗 🚕 🚙 🚌 🚎 🏎️ 🚓 🚑 🚒 🚐 🛻 🚚 🚛 🚜 🏍️ 🛵 🚲 🛴 🚏 ✈️ 🛫 🛬 🚁 🚀 🛸 ⛵ 🚤 🚢 ⚓ 🏖️ 🏝️ 🏜️ 🌋 ⛰️ 🏔️ 🏕️ 🏙️ 🌆 🌇 🌃 🏘️ 🏠 🏡 🏢 🏥 🏦 🏨 🏫 🏰 🗼 🗽 ⛩️ 🕌 ⛪ 🎡 🎢 🎠",
      activities: "⚽ 🏀 🏈 ⚾ 🎾 🏐 🏉 🎱 🥏 🎳 🏓 🏸 🥊 🥋 🛹 🛼 ⛸️ 🎿 🏂 🏄 🚣 🧗 🚵 🚴 🏇 🏊 🏋️ 🚶 🏃 🕺 💃 🎮 🎲 🎯 🎨 🎭 🎤 🎧 🎸 🥁 🎺 🎻 🎹 🎼",
      objects: "⌚ 📱 💻 ⌨️ 🖥️ 🖨️ 🖱️ 🕹️ 💽 💾 💿 📷 📸 📹 🎥 📞 ☎️ 📺 📻 🎙️ ⏰ ⏳ 🔋 🔌 💡 🔦 🕯️ 🧯 🧺 🚿 🛁 🧼 🪥 🧽 🧹 🚽 🔧 🔨 🛠️ ⚙️ 🧲 🔭 🔬 🛒 🚪 🪟 📦 ✂️ 📌 📎 🖊️ 📝 ✏️ 🔍 🔒 🔓 📩 📧 📬 📜 📄 📆 📅 📋 📊 📈 📉 🔖 🔗 🗺️ 🧭 💼 📁 📂",
      symbols: EMOJI_GROUPS.Symbols,
      flags: "🏳️ 🏴 🏁 🚩 🏳️‍🌈 🏳️‍⚧️ 🇬🇭 🇳🇬 🇰🇪 🇿🇦 🇺🇸 🇬🇧 🇨🇦 🇦🇺 🇫🇷 🇩🇪 🇮🇹 🇪🇸 🇵🇹 🇳🇱 🇸🇪 🇳🇴 🇩🇰 🇫🇮 🇵🇱 🇬🇷 🇹🇷 🇷🇺 🇺🇦 🇮🇳 🇵🇰 🇧🇩 🇨🇳 🇯🇵 🇰🇷 🇸🇬 🇧🇷 🇦🇷 🇲🇽 🇯🇲 🇹🇿 🇺🇬 🇿🇲 🇿🇼 🇨🇮 🇸🇳 🇲🇱 🇧🇫 🇨🇲 🇸🇩"
    };
  }
  function renderEmojiGrid() {
    const grid=$("#sticker-grid"); if(!grid)return;
    grid.classList.add("emoji-grid");
    const groups=emojiGroupsForPicker();
    const q=stickerSearch.trim().toLowerCase();
    if(q) {
      const matches=Object.values(groups).flat().filter((emoji,index,array)=>array.indexOf(emoji)===index && emoji.toLowerCase().includes(q));
      grid.innerHTML=matches.length?`<div class="picker-emoji-grid">${matches.map(e=>`<button type="button" class="emoji-choice" data-emoji="${esc(e)}" aria-label="Insert ${esc(e)}">${e}</button>`).join("")}</div>`:`<div class="sticker-empty">No matching emoji.</div>`;
      return;
    }
    const recentMarkup=`<section id="emoji-section-recent" class="emoji-group"><h4>Recents</h4><div>${recentEmojis.map(e=>`<button type="button" class="emoji-choice" data-emoji="${esc(e)}" aria-label="Insert ${esc(e)}">${e}</button>`).join("")}</div></section>`;
    const groupMarkup=Object.entries(groups).map(([id,items])=>`<section id="emoji-section-${id}" class="emoji-group"><h4>${({smileys:"Smileys & people",people:"People & body",nature:"Animals & nature",food:"Food & drink",travel:"Travel & places",activities:"Activities",objects:"Objects",symbols:"Symbols",flags:"Flags"})[id]||id}</h4><div>${items.map(e=>`<button type="button" class="emoji-choice" data-emoji="${esc(e)}" aria-label="Insert ${esc(e)}">${e}</button>`).join("")}</div></section>`).join("");
    grid.innerHTML=recentMarkup+groupMarkup;
  }
  function stickerCategoryMarkup() {
    return `<button type="button" class="picker-category-button active" data-sticker-category="recent" aria-label="Recent stickers">${iconSvg("refresh")}</button><button type="button" class="picker-category-button" data-sticker-category="favorites" aria-label="Favourite stickers">★</button><button type="button" class="picker-category-button sticker-pack-shortcut" data-sticker-category="pack-funny" aria-label="Funny sticker pack">😂</button><button type="button" class="picker-category-button sticker-pack-shortcut" data-sticker-category="pack-cute" aria-label="Cute sticker pack">🐶</button><button type="button" class="picker-category-button sticker-pack-shortcut" data-sticker-category="pack-love" aria-label="Love sticker pack">❤️</button><button type="button" class="picker-category-button" data-sticker-category="online" aria-label="Browse sticker packs">＋</button>`;
  }
  async function renderStickerGrid() {
    const grid=$("#sticker-grid"); if(!grid)return;
    revokeStickerObjectUrls(); grid.classList.remove("emoji-grid");
    grid.innerHTML='<div class="sticker-empty">Loading stickers…</div>';
    try {
      if(stickerCategory.startsWith("pack-") || stickerCategory==="online") {
        const words=stickerCategory==="pack-funny"?["laughing","happy","crying","angry","thinking","party","celebrate"]:stickerCategory==="pack-cute"?["panda","cat","dog","fox","unicorn"]:stickerCategory==="pack-love"?["love","heart","thanks","praise"]:[];
        const items=onlineStickerItems().filter(item=>!words.length||words.some(word=>item.name.toLowerCase().includes(word)));
        const filtered=items.filter(item=>(item.name+" "+item.code).toLowerCase().includes(stickerSearch.toLowerCase()));
        grid.innerHTML=`<button type="button" class="gboard-create-sticker" id="sticker-create-tile"><span class="create-sticker-plus">＋</span><b>Create<br>sticker</b></button>${filtered.map(item=>`<button type="button" class="gboard-sticker-tile" data-online-sticker-send="${esc(item.id)}" aria-label="Send ${esc(item.name)}"><img src="${esc(item.url)}" alt="" loading="lazy"></button>`).join("")}`;
        return;
      }
      const items=await listSavedStickers();
      const categoryItems=stickerCategory==="favorites"?items.filter(item=>favoriteStickerIds.includes(item.id)):items;
      const filtered=categoryItems.filter(item=>(item.name||"").toLowerCase().includes(stickerSearch.toLowerCase()));
      const tiles=filtered.map(item=>{
        const url=URL.createObjectURL(item.blob); stickerObjectUrls.push(url);
        return `<button type="button" class="gboard-sticker-tile" data-sticker-send="${esc(item.id)}" aria-label="Send ${esc(item.name||"sticker")}"><img src="${url}" alt="" loading="lazy"></button>`;
      }).join("");
      grid.innerHTML=`<button type="button" class="gboard-create-sticker" id="sticker-create-tile"><span class="create-sticker-plus">＋</span><b>Create<br>sticker</b></button>${tiles || `<div class="sticker-empty">Your recent stickers will appear here.</div>`}`;
    } catch(error) { grid.innerHTML=`<div class="sticker-empty">${esc(error.message||"Sticker library unavailable.")}</div>`; }
  }
  async function loadGiphyResults(query="") {
    const grid=$("#sticker-grid"); if(!grid)return;
    grid.classList.remove("emoji-grid");
    const apiKey=(localStorage.getItem("clawlink-giphy-api-key")||"").trim();
    if(!apiKey) {
      grid.innerHTML=`<div class="giphy-connect-state"><div class="giphy-state-icon">GIF</div><strong>GIFs are ready to connect</strong><p>Add your GIPHY API key to load trending GIFs and search results. The key stays in this app on this device.</p><button type="button" id="giphy-connect">Connect GIPHY</button><small>Powered by GIPHY</small></div>`;
      $("#giphy-connect")?.addEventListener("click",()=>{
        const key=window.prompt("Enter your GIPHY API key. It will be stored locally on this device.");
        if(!key||!key.trim())return;
        localStorage.setItem("clawlink-giphy-api-key",key.trim()); loadGiphyResults($("#sticker-search-input")?.value||"");
      });
      return;
    }
    const request=++gifRequestSequence;
    grid.innerHTML='<div class="giphy-loading"><i></i><i></i><i></i><i></i><i></i><i></i></div>';
    try {
      const endpoint=query.trim()?"search":"trending";
      const params=new URLSearchParams({api_key:apiKey,limit:"24",rating:"g",bundle:"messaging_non_clips"});
      if(query.trim())params.set("q",query.trim());
      const response=await fetch(`https://api.giphy.com/v1/gifs/${endpoint}?${params}`,{cache:"no-store"});
      if(!response.ok)throw new Error(response.status===403?"GIPHY rejected this API key. Check the key and try again.":`GIF search failed (${response.status}).`);
      const payload=await response.json();
      if(request!==gifRequestSequence)return;
      const results=payload.data||[];
      if(!results.length){grid.innerHTML='<div class="sticker-empty">No GIFs found. Try another search.</div>';return;}
      grid.innerHTML=`<div class="giphy-masonry">${results.map(gif=>{
        const images=gif.images||{}; const preview=images.fixed_width_small?.webp||images.fixed_width_small?.url||images.preview_gif?.url||images.original?.url||"";
        const mp4=images.original?.mp4||images.fixed_width?.mp4||images.downsized_small?.mp4||"";
        const ratio=images.fixed_width_small?.width&&images.fixed_width_small?.height?Number(images.fixed_width_small.width)/Number(images.fixed_width_small.height):1;
        return `<button type="button" class="giphy-tile" data-giphy-send="${esc(gif.id)}" data-giphy-mp4="${esc(mp4)}" data-giphy-url="${esc(images.original?.url||"")}" data-giphy-title="${esc(gif.title||"GIF")}" style="aspect-ratio:${Math.max(.62,Math.min(1.7,ratio))}"><img src="${esc(preview)}" alt="${esc(gif.title||"GIF")}" loading="lazy"><span>GIF</span></button>`;
      }).join("")}</div><div class="giphy-credit">Powered by <b>GIPHY</b></div>`;
    } catch(error) {
      if(request!==gifRequestSequence)return;
      grid.innerHTML=`<div class="sticker-empty">${esc(error.message||"Could not load GIFs.")}<button type="button" class="giphy-retry" id="giphy-retry">Try again</button></div>`;
      $("#giphy-retry")?.addEventListener("click",()=>loadGiphyResults($("#sticker-search-input")?.value||""));
    }
  }
  async function sendGiphyItem(button) {
    const mp4=button.dataset.giphyMp4, fallback=button.dataset.giphyUrl;
    const url=mp4||fallback;
    if(!url)throw new Error("This GIF has no downloadable media rendition.");
    const response=await fetch(url); if(!response.ok)throw new Error("Could not download this GIF.");
    const blob=await response.blob(); if(blob.size>16*1024*1024)throw new Error("This GIF is too large to send.");
    const data=await blobDataUrl(blob); const video=Boolean(mp4);
    const result=parseJson(nativeCall("sendMedia",stickerPickerChatId,data,video?"reaction.mp4":"reaction.gif","",false,false),null);
    if(!result||result.error)throw new Error(result?.error||"WhatsApp could not send this GIF.");
    toast("GIF queued for WhatsApp.");
  }
  function openStickerPicker(chat) {
    stickerPickerChatId=chat.id; stickerPickerTab="emoji"; stickerCategory="recent"; stickerSearch=""; stickerSearchOpen=false;
    $("#sticker-picker")?.remove();
    document.body.insertAdjacentHTML("beforeend",`
      <div class="sticker-picker-backdrop" id="sticker-picker" role="dialog" aria-modal="true" aria-label="Emoji, GIF and sticker picker">
        <section class="sticker-picker-sheet">
          <div class="gboard-handle-wrap"><span class="gboard-handle"></span></div>
          <header class="gboard-picker-header">
            <button type="button" class="gboard-header-icon" id="sticker-search-toggle" aria-label="Search emoji, GIFs and stickers" title="Search">${iconSvg("search")}</button>
            <nav class="gboard-segmented" aria-label="Choose emoji, GIF or stickers">
              <button type="button" class="active" data-sticker-tab="emoji" aria-label="Emoji" title="Emoji">☻</button>
              <button type="button" data-sticker-tab="gif" aria-label="GIFs">GIF</button>
              <button type="button" data-sticker-tab="stickers" aria-label="Stickers" title="Stickers">${iconSvg("sticker")}</button>
            </nav>
            <button type="button" class="gboard-header-icon gboard-backspace" id="sticker-backspace" aria-label="Delete previous character" title="Delete"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 4H9L2.5 12 9 20h12z"/><path d="m11 9 6 6m0-6-6 6"/></svg></button>
            <button type="button" class="gboard-manage" id="sticker-manage" hidden>Manage</button>
          </header>
          <div class="gboard-search-row" id="gboard-search-row" hidden><span>${iconSvg("search")}</span><input id="sticker-search-input" type="search" placeholder="Search emoji, GIFs or stickers" autocomplete="off"><button type="button" id="sticker-search-clear" aria-label="Clear search">×</button></div>
          <div class="sticker-grid gboard-picker-content" id="sticker-grid"></div>
          <nav class="gboard-category-rail" id="gboard-category-rail" aria-label="Emoji categories">${emojiCategoryMarkup()}</nav>
          <input id="sticker-local-file" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden>
        </section>
      </div>`);
    const picker=$("#sticker-picker");
    const close=()=>{revokeStickerObjectUrls();picker?.remove();};
    $(".gboard-handle-wrap",picker)?.addEventListener("click",close);
    picker?.addEventListener("click",event=>{if(event.target===picker)close();});
    $$("[data-sticker-tab]",picker).forEach(button=>button.addEventListener("click",()=>{
      stickerPickerTab=button.dataset.stickerTab; stickerSearch="";
      const search=$("#sticker-search-input"); if(search)search.value="";
      $$("[data-sticker-tab]",picker).forEach(tab=>tab.classList.toggle("active",tab===button));
      $("#sticker-manage").hidden=stickerPickerTab!=="stickers";
      $("#sticker-backspace").hidden=stickerPickerTab==="stickers";
      $("#gboard-category-rail").hidden=stickerPickerTab==="gif";
      if(stickerPickerTab==="emoji") { $("#gboard-category-rail").innerHTML=emojiCategoryMarkup(); renderEmojiGrid(); }
      else if(stickerPickerTab==="gif")loadGiphyResults("");
      else { $("#gboard-category-rail").innerHTML=stickerCategoryMarkup(); stickerCategory="recent"; renderStickerGrid(); }
    }));
    $("#sticker-search-toggle")?.addEventListener("click",()=>{
      stickerSearchOpen=!stickerSearchOpen; $("#gboard-search-row").hidden=!stickerSearchOpen;
      if(stickerSearchOpen)$("#sticker-search-input")?.focus();
      else {stickerSearch="";const input=$("#sticker-search-input");if(input)input.value=""; if(stickerPickerTab==="emoji")renderEmojiGrid();else if(stickerPickerTab==="gif")loadGiphyResults("");else renderStickerGrid();}
    });
    $("#sticker-search-input")?.addEventListener("input",event=>{
      stickerSearch=event.target.value;
      if(stickerPickerTab==="emoji")renderEmojiGrid();
      else if(stickerPickerTab==="gif") {clearTimeout(window.__clawGifSearchTimer);window.__clawGifSearchTimer=setTimeout(()=>loadGiphyResults(stickerSearch),420);}
      else renderStickerGrid();
    });
    $("#sticker-search-clear")?.addEventListener("click",()=>{stickerSearch="";const input=$("#sticker-search-input");if(input)input.value="";if(stickerPickerTab==="emoji")renderEmojiGrid();else if(stickerPickerTab==="gif")loadGiphyResults("");else renderStickerGrid();});
    $("#sticker-backspace")?.addEventListener("click",()=>{
      const input=$("#chat-input");if(!input)return;
      const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;
      if(start!==end)input.value=input.value.slice(0,start)+input.value.slice(end);
      else if(start>0){const chars=Array.from(input.value.slice(0,start));chars.pop();const prefix=chars.join("");input.value=prefix+input.value.slice(end);input.setSelectionRange(prefix.length,prefix.length);}
      input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();
    });
    $("#sticker-manage")?.addEventListener("click",()=>$("#sticker-local-file")?.click());
    $("#sticker-local-file")?.addEventListener("change",async event=>{
      const files=Array.from(event.target.files||[]);if(!files.length)return;
      try {
        for(const file of files){if(!file.type.startsWith("image/")||file.size>8*1024*1024)continue;await saveStickerRecord({id:`local-${uid()}`,name:file.name||"My sticker",blob:file,mime:file.type,source:"device"});}
        await renderStickerGrid();toast("Sticker added to your library.");
      } catch(error){toast(error.message||"Could not save sticker.","error");}
      event.target.value="";
    });
    $("#gboard-category-rail")?.addEventListener("click",event=>{
      const stickerButton=event.target.closest("[data-sticker-category]");
      if(stickerButton){stickerCategory=stickerButton.dataset.stickerCategory;$$("[data-sticker-category]",picker).forEach(item=>item.classList.toggle("active",item===stickerButton));renderStickerGrid();return;}
      const button=event.target.closest("[data-emoji-category]");if(!button)return;
      const id=button.dataset.emojiCategory;
      if(id==="recent")$("#emoji-section-recent")?.scrollIntoView({block:"start",behavior:"smooth"});
      else $(`#emoji-section-${id}`)?.scrollIntoView({block:"start",behavior:"smooth"});
      $$("[data-emoji-category]",picker).forEach(item=>item.classList.toggle("active",item===button));
    });
    $("#sticker-grid")?.addEventListener("contextmenu",event=>{
      const tile=event.target.closest("[data-sticker-send]");if(!tile)return;
      event.preventDefault();const id=tile.dataset.stickerSend;
      favoriteStickerIds=favoriteStickerIds.includes(id)?favoriteStickerIds.filter(x=>x!==id):[...favoriteStickerIds,id];
      localStorage.setItem("clawlink-favorite-stickers",JSON.stringify(favoriteStickerIds));
      toast(favoriteStickerIds.includes(id)?"Added to favourites.":"Removed from favourites.");
      renderStickerGrid();
    });
    $("#sticker-grid")?.addEventListener("click",async event=>{
      const emoji=event.target.closest("[data-emoji]");
      if(emoji){
        const value=emoji.dataset.emoji;recentEmojis=[value,...recentEmojis.filter(x=>x!==value)].slice(0,32);
        localStorage.setItem("clawlink-recent-emojis",JSON.stringify(recentEmojis));
        const input=$("#chat-input");if(input){const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;input.value=input.value.slice(0,start)+value+input.value.slice(end);input.setSelectionRange(start+value.length,start+value.length);input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();}
        return;
      }
      if(event.target.closest("#sticker-create-tile")){ $("#sticker-local-file")?.click(); return; }
      const send=event.target.closest("[data-sticker-send]");
      const online=event.target.closest("[data-online-sticker-send]");
      const gif=event.target.closest("[data-giphy-send]");
      if(stickerPickerBusy)return;
      try {
        stickerPickerBusy=true;
        if(send){const item=(await listSavedStickers()).find(x=>x.id===send.dataset.stickerSend);if(!item)throw new Error("Saved sticker is unavailable.");await sendStickerBlob(stickerPickerChatId,item.blob,item.name,"");close();}
        else if(online){const item=onlineStickerItems().find(x=>x.id===online.dataset.onlineStickerSend);if(!item)throw new Error("Sticker not found.");const response=await fetch(item.url);if(!response.ok)throw new Error("Could not load this sticker.");await sendStickerBlob(stickerPickerChatId,await response.blob(),`${item.code}.png`,"");close();}
        else if(gif){await sendGiphyItem(gif);close();}
      } catch(error){toast(error.message||"Media action failed.","error");}
      finally{stickerPickerBusy=false;}
    });
    if(stickerPickerTab==="emoji")renderEmojiGrid();
  }

  function renderChatDock(chat) {
    const nav = $(".bottom-nav");
    if (!nav) return;
    nav.classList.add("chat-composer-dock");
    nav.classList.toggle("ai-active", chat.aiMode === "ALWAYS");
    nav.setAttribute("aria-label", chat.aiMode === "ALWAYS" ? "Message composer, AI active" : "Message composer");
    // The existing navbar stays intact; only its controls transition in chat mode.
    nav.innerHTML =
      '<button class="chat-dock-back" id="chat-dock-back" type="button" aria-label="Back to conversations" title="Back to chats">' + iconSvg("chevron-left") + '</button>' +
      '<textarea class="chat-nav-input" id="chat-input" rows="1" maxlength="100000" aria-label="Message ' + esc(chat.name) + '" placeholder="Message">' + esc(state.composerDrafts[chat.id] || "") + '</textarea>' +
      '<input id="chat-media-input" type="file" hidden>' +
      '<button class="chat-nav-sticker" id="chat-stickers" type="button" aria-label="Open sticker library" title="Stickers">' + iconSvg("sticker") + '</button>' +
      '<button class="chat-nav-image" id="chat-attach" type="button" aria-label="Attach a file" title="Attach photo, video, audio, sticker or document">' + iconSvg("paperclip") + '</button>' +
      '<button class="chat-nav-mic" id="chat-record" type="button" aria-label="Record voice message" title="Tap to record">' + iconSvg("mic") + '</button>' +
      '<button class="chat-nav-send" id="chat-send" type="button" aria-label="Send message" hidden>' + iconSvg("send") + '</button>' +
      '';
    $("#chat-dock-back")?.addEventListener("click", closeConversation);
    const input = $("#chat-input");
    const resizeComposer = () => {
      if (!input) return;
      input.style.height = "auto";
      const maxHeight = Math.max(120, Math.floor(window.innerHeight * 0.38));
      input.style.setProperty("height", Math.min(input.scrollHeight, maxHeight) + "px", "important");
      input.style.overflowY = input.scrollHeight > maxHeight ? "auto" : "hidden";
    };
    const syncSend = () => {
      const hasText = Boolean(input && input.value.trim());
      resizeComposer();
      $("#chat-send").hidden = !hasText;
      $("#chat-record").hidden = hasText;
      $("#chat-attach").hidden = false;
    };
    input?.addEventListener("input", () => { state.composerDrafts[chat.id] = input.value; syncSend(); });
    input?.addEventListener("keydown", event => {
      if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); sendChatMessage(chat); }
    });
    $("#chat-send")?.addEventListener("click", () => sendChatMessage(chat));
    $("#chat-attach")?.addEventListener("click", () => $("#chat-media-input")?.click());
    $("#chat-stickers")?.addEventListener("click", () => openStickerPicker(chat));
    $("#message-scroll")?.addEventListener("click", async event => {
      const openTarget = event.target.closest("[data-open-media]");
      if (openTarget) {
        event.preventDefault();
        if (!nativeCall("openMedia", openTarget.dataset.openMedia)) toast("No app can open this attachment.", "error");
        return;
      }
      const button = event.target.closest("[data-save-sticker-url]");
      if (!button || button.disabled) return;
      button.disabled = true;
      try { await saveIncomingSticker(button.dataset.saveStickerUrl, button.dataset.saveStickerName); button.textContent = "✓ Saved"; }
      catch (error) { toast(error.message || "Could not save this sticker.", "error"); button.disabled = false; }
    });
    const handleMedia = event => {
      const file = event.target.files?.[0]; if (!file) return;
      if (file.size > 16 * 1024 * 1024) { toast("Choose a file smaller than 16 MB.", "error"); event.target.value = ""; return; }
      const reader = new FileReader();
      reader.onerror = () => toast("That file could not be read.", "error");
      reader.onload = () => {
        if (!bridge) { toast("Media sending is available in the Android app.", "error"); return; }
        const caption = String($("#chat-input")?.value || "").trim();
        const voice = file.type.startsWith("audio/");
        const result = parseJson(nativeCall("sendMedia", chat.id, String(reader.result || ""), file.name || "Photo", caption, voice, false), null);
        if (!result || result.error) { toast(result?.error || "Could not send this attachment.", "error"); return; }
        state.composerDrafts[chat.id] = ""; if ($("#chat-input")) $("#chat-input").value = ""; syncSend();
        toast(voice ? "Audio queued for WhatsApp." : "Attachment queued for WhatsApp.");
        event.target.value = "";
      };
      reader.readAsDataURL(file);
    };
    $("#chat-media-input")?.addEventListener("change", handleMedia);
     let recorder=null, chunks=[];
    $("#chat-record")?.addEventListener("click", async () => {
      const button=$("#chat-record");
      if (recorder?.state === "recording") { recorder.stop(); button.classList.remove("recording"); button.title="Tap to record"; return; }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("Voice recording is not supported on this device.", "error"); return; }
      try {
        const stream=await navigator.mediaDevices.getUserMedia({audio:true});
        const mime=["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(t=>MediaRecorder.isTypeSupported(t));
        recorder=new MediaRecorder(stream,mime?{mimeType:mime}:undefined); chunks=[];
        recorder.ondataavailable=e=>{if(e.data?.size) chunks.push(e.data);};
        recorder.onstop=()=>{
          stream.getTracks().forEach(t=>t.stop());
          const blob=new Blob(chunks,{type:recorder.mimeType||"audio/webm"});
          const reader=new FileReader();
          reader.onload=()=>{
            if(!bridge){toast("Voice message sending is available in the Android app.","error");return;}
            const result=parseJson(nativeCall("sendMedia",chat.id,String(reader.result||""),"voice-message.webm","",true,false),null);
            if(!result||result.error) toast(result?.error||"Could not send the voice message.","error");
            else toast("Voice message queued for WhatsApp.");
          };
          reader.readAsDataURL(blob);
        };
        recorder.start(); button.classList.add("recording"); button.title="Tap to stop recording";
      } catch (_) { toast("Microphone permission was not granted.", "error"); }
    });
    syncSend();
  }

  let assistantComposerPlaceholder = null;

  function renderAssistantDock() {
    const nav = $(".bottom-nav");
    const form = $("#assistant-form");
    if (!nav || !form) return;
    if (!assistantComposerPlaceholder) {
      assistantComposerPlaceholder = document.createComment("assistant composer position");
      form.parentNode.insertBefore(assistantComposerPlaceholder, form);
    }
    nav.classList.remove("chat-composer-dock");
    nav.classList.add("assistant-composer-dock");
    nav.setAttribute("aria-label", "AI assistant message composer");
    nav.replaceChildren(form);
    const back = document.createElement("button");
    back.type = "button";
    back.className = "assistant-dock-back";
    back.setAttribute("aria-label", "Back to navigation");
    back.title = "Back to chats";
    back.innerHTML = iconSvg("chevron-left");
    back.addEventListener("click", () => navigate("chats"));
    nav.prepend(back);
    form.classList.add("assistant-nav-form");
    $("#assistant-input")?.setAttribute("placeholder", "Message ClawLink Assistant");
    syncAssistantComposer();
  }

  function restoreAssistantComposer() {
    const form = $("#assistant-form");
    if (!form || !assistantComposerPlaceholder?.parentNode) return;
    assistantComposerPlaceholder.parentNode.insertBefore(form, assistantComposerPlaceholder);
    assistantComposerPlaceholder.remove();
    assistantComposerPlaceholder = null;
    form.classList.remove("assistant-nav-form");
    const nav = $(".bottom-nav");
    nav?.classList.remove("assistant-composer-dock");
  }

  function restoreBottomNav() {
    const nav=$(".bottom-nav"); if(!nav) return;
    nav.classList.remove("chat-composer-dock", "assistant-composer-dock", "ai-active");
    restoreAssistantComposer();
    nav.setAttribute("aria-label","Primary navigation");
    nav.innerHTML=`
      <button class="active" data-page-link="chats" aria-current="page"><span data-icon="chat"></span><span>Chats</span><i id="bottom-unread"></i></button>
      <button data-page-link="assistant"><span data-icon="assistant"></span><span>Assistant</span></button>
      <button data-page-link="whatsapp"><span data-icon="whatsapp"></span><span>WhatsApp</span></button>
      <button data-page-link="settings"><span data-icon="settings"></span><span>Settings</span></button>`;
    hydrateIcons(nav);
  }

  function closeConversation() {
    stopAssistantTypingSound();
    chatIncinerator.stop();
    $("#page-chats").classList.remove("chat-open");
    $(".app-shell")?.classList.remove("chat-open");
    restoreBottomNav();
    nativeCall("setChatWallpaper", "");
    syncSystemBarIcons();
    if (innerWidth <= 760) {
      state.selectedId = null;
      renderChats();
      renderConversation();
    }
  }

  function toggleChatAi(chat) {
    if (chat.aiMode === "ALWAYS") {
      chat.aiMode = "NEVER";
      nativeCall("setChatMode", chat.id, "NEVER");
      toast("AI replies turned off for this conversation.");
    } else {
      chat.aiMode = "ALWAYS";
      nativeCall("setChatMode", chat.id, "ALWAYS");
      toast("AI replies turned on. The master switch and quiet hours still apply.");
    }
    renderChats();
    renderConversation();
  }

  function sendChatMessage(chat) {
    const input = $("#chat-input");
    const text = String(input?.value || "").trim();
    if (!text) { input?.focus(); return; }
    if (bridge) {
      const raw = nativeCall("sendMessage", chat.id, text);
      const result = parseJson(raw, null);
      if (!result || result.error) {
        toast(result?.error || "Could not send that message.", "error");
        return;
      }
      state.composerDrafts[chat.id] = "";
      state.messages[chat.id] = state.messages[chat.id] || [];
      state.messages[chat.id].push({ id: `local-${result.requestId}`, body: text, sender: "Me", timestamp: Date.now(), fromMe: true, type: "chat", pending: true });
      chat.lastMessage = text;
      chat.timestamp = Date.now();
      renderChats();
      renderConversation();
    } else {
      state.composerDrafts[chat.id] = "";
      state.messages[chat.id] = state.messages[chat.id] || [];
      state.messages[chat.id].push({ id: uid(), body: text, sender: "Me", timestamp: Date.now(), fromMe: true, type: "chat" });
      chat.lastMessage = text;
      chat.timestamp = Date.now();
      renderChats();
      renderConversation();
      playPreviewSound("sent");
    }
  }

  function requestChatAi(chat, kind) {
    if (state.draftLoading) return;
    state.draftLoading = true;
    const button = $("#chat-draft");
    if (button) button.innerHTML = '<span class="loading-spinner"></span>';
    const requestId = uid();
    if (bridge) {
      nativeCall("generate", chat.id, kind, requestId);
    } else {
      setTimeout(() => {
        const result = kind === "summary"
          ? "Maya has finished the new landing page and shared it in the studio folder. She wants a walkthrough around 4 PM. You agreed to review the onboarding section first and meet then. No open blocker."
          : "Thanks, Maya — I’ve got it. I’ll look at the onboarding section first and we can walk through the rest at 4.";
        window.ClawLinkApp.onNativeEvent("aiResult", { requestId, chatId: chat.id, kind, text: result });
      }, 700);
    }
  }

  function finishChatAi() {
    state.draftLoading = false;
    const button = $("#chat-draft");
    if (button) {
      button.innerHTML = iconSvg("sparkles");
      button.dataset.iconReady = "true";
    }
  }

  function assistantInlineMarkdown(value) {
    let html = esc(value);
    html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
    html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    html = html.replace(/(^|[^*])\*([^*]+)\*/g, '$1<em>$2</em>');
    html = html.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return html;
  }

  function assistantMarkdown(value) {
    const lines = String(value || '').replace(/\r/g, '').split('\n');
    const out = [];
    let paragraph = [], list = null, code = null, codeLines = [];
    const flushParagraph = () => { if (paragraph.length) { out.push('<p>' + assistantInlineMarkdown(paragraph.join(' ')) + '</p>'); paragraph = []; } };
    const flushList = () => { if (list) { out.push('</' + list + '>'); list = null; } };
    for (const line of lines) {
      const fence = line.match(/^\s*```([\w.+-]*)\s*$/);
      if (fence) {
        flushParagraph(); flushList();
        if (code === null) { code = fence[1] || 'text'; codeLines = []; }
        else { out.push('<pre><div class="assistant-code-head"><span>' + esc(code) + '</span><button type="button" data-copy-code>Copy</button></div><code>' + esc(codeLines.join('\n')) + '</code></pre>'); code = null; }
        continue;
      }
      if (code !== null) { codeLines.push(line); continue; }
      if (!line.trim()) { flushParagraph(); flushList(); continue; }
      const heading = line.match(/^\s*(#{1,3})\s+(.+)$/);
      const item = line.match(/^\s*([-*+] |\d+\. )(.+)$/);
      if (heading) { flushParagraph(); flushList(); const level = heading[1].length; out.push('<h' + level + '>' + assistantInlineMarkdown(heading[2]) + '</h' + level + '>'); continue; }
      if (item) { flushParagraph(); const nextList = /^\d/.test(item[1]) ? 'ol' : 'ul'; if (list !== nextList) { flushList(); list = nextList; out.push('<' + list + '>'); } out.push('<li>' + assistantInlineMarkdown(item[2]) + '</li>'); continue; }
      const quote = line.match(/^\s*>\s?(.*)$/);
      if (quote) { flushParagraph(); flushList(); out.push('<blockquote>' + assistantInlineMarkdown(quote[1]) + '</blockquote>'); continue; }
      flushList(); paragraph.push(line.trim());
    }
    if (code !== null) out.push('<pre><div class="assistant-code-head"><span>' + esc(code) + '</span><button type="button" data-copy-code>Copy</button></div><code>' + esc(codeLines.join('\n')) + '</code></pre>');
    flushParagraph(); flushList();
    return out.join('');
  }

  function setAssistantOrbState(nextState, label) {
    const stage = $("#assistant-orb-stage");
    const status = $("#assistant-orb-status");
    if (!stage) return;
    stage.dataset.state = nextState;
    if (status) status.textContent = label || ({ idle: "Ready when you are", listening: "Listening to your thoughts", thinking: "Thinking through it", responding: "Putting it together", paused: "AI is paused" }[nextState] || "Ready when you are");
  }

  function renderAssistant() {
    const content = $("#assistant-content");
    if (!content) return;
    const renderKey = JSON.stringify(state.assistant.map(m => [m.role, m.body, m.timestamp, m.fromMe]));
    const page = $("#page-assistant");
    if (page) page.classList.toggle("assistant-has-history", state.assistant.length > 0);
    if (state.settings.aiEnabled === false) setAssistantOrbState("paused");
    else if (state.assistantLoading) setAssistantOrbState("thinking");
    else setAssistantOrbState("idle");
    if (content.dataset.renderKey === renderKey) return;
    const scroll = $("#assistant-scroll");
    const wasNearBottom = !scroll || scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 100;
    content.dataset.renderKey = renderKey;
    if (!state.assistant.length) {
      content.innerHTML = `<div class="assistant-welcome"><span class="assistant-welcome-kicker">YOUR AI WORKSPACE</span><h2>What’s on your mind?</h2><p>Think out loud, explore an idea, or get help with the next thing you need to do.</p></div>`;
      hydrateIcons(content);
      return;
    }
    content.innerHTML = state.assistant.map((message) => {
      const own = message.role === "user" || message.fromMe;
      const body = own ? esc(message.body) : assistantMarkdown(message.body);
      return `<div class="assistant-message ${own ? "user" : ""}">${own ? "" : `<span class="assistant-logo">${iconSvg("sparkles")}</span>`}<div class="assistant-message-bubble"><div class="assistant-message-content">${body}</div>${own ? "" : `<button type="button" class="assistant-copy-message" data-copy-assistant="${esc(message.body)}" aria-label="Copy response">Copy</button>`}<span class="assistant-message-time">${esc(fullTime(message.timestamp))}</span></div></div>`;
    }).join("");
    if (scroll && wasNearBottom) scroll.scrollTop = scroll.scrollHeight;
  }

  function renderAssistantAttachments() {
    const tray = $("#assistant-attachments");
    if (!tray) return;
    tray.hidden = assistantAttachments.length === 0;
    tray.innerHTML = assistantAttachments.map((file, index) =>
      '<span class="assistant-attachment-chip"><span data-icon="file"></span><span>' + esc(file.name) + '</span><button type="button" data-remove-assistant-file="' + index + '" aria-label="Remove ' + esc(file.name) + '">' + iconSvg("x") + '</button></span>'
    ).join("");
  }

  function syncAssistantComposer() {
    const hasText = Boolean($("#assistant-input")?.value.trim());
    const hasFiles = assistantAttachments.length > 0;
    $("#assistant-send").hidden = !(hasText || hasFiles);
    $("#assistant-mic").hidden = hasText || hasFiles;
  }

  function addAssistantFiles(fileList) {
    Array.from(fileList || []).forEach(file => {
      if (file.size > 15 * 1024 * 1024) { toast(file.name + " is larger than 15 MB.", "error"); return; }
      const allowed = file.type.startsWith("image/") || file.type.startsWith("audio/") || file.type.startsWith("text/") || ["application/json", "application/xml"].includes(file.type) || ["txt","md","csv","json","xml","html","css","js","log"].includes((file.name.split(".").pop() || "").toLowerCase());
      if (!allowed) { toast(file.name + " is not a supported AI attachment. Use an image, audio or text-based file.", "error"); return; }
      const reader = new FileReader();
      reader.onerror = () => toast("Could not read " + file.name, "error");
      reader.onload = () => {
        assistantAttachments.push({ name:file.name, mime:file.type || "application/octet-stream", data:String(reader.result || "") });
        renderAssistantAttachments(); syncAssistantComposer();
      };
      reader.readAsDataURL(file);
    });
  }

  function askAssistant(text) {
    if (state.settings.aiEnabled === false) { toast("AI is paused globally. Turn it on from AI controls.", "error"); return; }
    const clean = text.trim();
    if ((!clean && !assistantAttachments.length) || state.assistantLoading) return;
    state.assistantLoading = true;
    setAssistantOrbState("thinking", "Thinking through it");
    const attachments = assistantAttachments.splice(0);
    const display = clean || (attachments.length ? "Please review the attached file(s)." : "");
    state.assistant.push({ role: "user", body: display + (attachments.length ? " [" + attachments.map(file => file.name).join(", ") + "]" : ""), timestamp: Date.now() });
    playAssistantSample("send"); stopAssistantTypingSound(); renderAssistant();
    $("#assistant-input").value = ""; $("#assistant-input").style.height = "auto";
    renderAssistantAttachments(); syncAssistantComposer();
    const requestId = uid();
    if (bridge) {
      nativeCall("askAssistant", clean, "", requestId, JSON.stringify(attachments));
    } else {
      setTimeout(() => {
        state.assistantLoading = false; setAssistantOrbState("idle"); stopAssistantTypingSound(); playAssistantSample("reply");
        state.assistant.push({ role:"assistant", body:"Attachments can be processed in the Android app when the AI provider is configured.", timestamp:Date.now() }); renderAssistant();
      }, 850);
    }
  }

  function navigate(page) {
    if (state.page === "assistant" && page !== "assistant") restoreBottomNav();
    // Leaving the Chats tab while a conversation is open must restore the
    // app chrome (dock, canvas and system-bar icon mode) before switching.
    if (page !== "chats" && $("#page-chats")?.classList.contains("chat-open")) {
      closeConversation();
    }
    if (page !== "chats" || !$("#page-chats")?.classList.contains("chat-open")) {
      nativeCall("setChatWallpaper", "");
    }
    state.page = page;
    const shell = $("#app-shell");
    if (shell) shell.dataset.page = page;
    $$(".page").forEach((section) => {
      const isActive = section.id === `page-${page}`;
      section.hidden = !isActive;
      section.classList.toggle("active", isActive);
    });
    $$("[data-page-link]").forEach((button) => {
      const active = button.dataset.pageLink === page;
      button.classList.toggle("active", active);
      if (active) button.setAttribute("aria-current", "page"); else button.removeAttribute("aria-current");
    });
    if (page === "settings") populateSettings();
    if (page === "assistant") { renderAssistant(); if (innerWidth <= 760) renderAssistantDock(); }
    if (page === "chats") renderChats();
    if (page === "whatsapp") renderConnectionPage();
    if (innerWidth <= 760) {
      const pageRoot = $(`#page-${page}`);
      if (pageRoot) pageRoot.scrollTop = 0;
    }
  }

  function renderConnectionPage() {
    const type = connectionType();
    const label = $("#connection-status-label");
    if (!label) return;
    const notLinked = type === "LOGGED_OUT" || type === "NOT_LINKED";
    const restoring = Boolean(state.connection.hasSession);
    const labelText = notLinked ? "NOT LINKED" : type.replace("_", " ");
    label.innerHTML = `<span class="presence-dot ${type === "OFFLINE" ? "offline" : notLinked ? "logged_out" : ""}"></span>${esc(labelText)}`;
    const titles = {
      CONNECTED: "WhatsApp is right here",
      OFFLINE: "Waiting for a network",
      LOGGED_OUT: "Link your WhatsApp",
      NOT_LINKED: "Link your WhatsApp",
      ERROR: "Connection needs a nudge",
      CONNECTING: restoring ? "Restoring your session" : "Opening WhatsApp Web",
    };
    const descriptions = {
      CONNECTED: "Your session is linked and listening for new messages.",
      OFFLINE: restoring ? "ClawLink will reconnect automatically when your network returns." : "Connect to a network to link WhatsApp.",
      LOGGED_OUT: "Open the live client to scan the QR code from WhatsApp → Linked devices, or link with your phone number.",
      NOT_LINKED: "No account is linked yet. Open the live client to scan the QR code or link with your phone number.",
      ERROR: "Open the live client or reconnect to restore your session.",
      CONNECTING: restoring ? "Your WhatsApp session is being restored. No need to scan again." : "Loading the official WhatsApp Web client so you can link your account.",
    };
    $("#connection-title").textContent = titles[type] || titles.NOT_LINKED;
    $("#connection-description").textContent = descriptions[type] || descriptions.NOT_LINKED;
    const openLabel = $("#open-live-label");
    if (openLabel) openLabel.textContent = notLinked ? "Link WhatsApp" : "Open WhatsApp";
    const reconnect = $("#reconnect");
    if (reconnect) reconnect.hidden = type === "NOT_LINKED" || type === "LOGGED_OUT" || (type === "CONNECTING" && !restoring);
    // Unlinking is only offered while WhatsApp confirms an active, linked session.
    const unlink = $("#unlink-button");
    if (unlink) unlink.hidden = type !== "CONNECTED";
    const last = Number(state.connection.lastConnectedAt || 0);
    $("#last-active").textContent = last ? `Last connected ${timeLabel(last).toLowerCase()} at ${fullTime(last)}` : "No previous connection recorded";
  }

  function applySettingsToForm() {
    $$("[data-setting]").forEach((input) => {
      const key = input.dataset.setting;
      if (!(key in state.settings)) return;
      if (input.type === "checkbox") input.checked = Boolean(state.settings[key]);
      else input.value = state.settings[key] ?? "";
    });
    $("#temperature-value").textContent = Number(state.settings.temperature ?? 0.7).toFixed(1);
    populateArchiveSettings();
    if ($("#provider-choice")) {
      $("#provider-choice").value = state.settings.provider || "openai";
      $("#custom-endpoint-field").hidden = $("#provider-choice").value !== "custom";
      if (state.settings.model) {
        const modelSelect = $("#model-name");
        if (!modelSelect.querySelector(`option[value="${CSS.escape(state.settings.model)}"]`)) modelSelect.innerHTML = `<option value="${esc(state.settings.model)}">${esc(state.settings.model)}</option>`;
        modelSelect.value = state.settings.model;
      }
      if (state.settings.fallbackModel) {
        const fallbackSelect = $("#fallback-model");
        if (!fallbackSelect.querySelector(`option[value="${CSS.escape(state.settings.fallbackModel)}"]`)) fallbackSelect.insertAdjacentHTML("beforeend", `<option value="${esc(state.settings.fallbackModel)}">${esc(state.settings.fallbackModel)}</option>`);
        fallbackSelect.value = state.settings.fallbackModel;
      }
    }
    $("#key-status").textContent = state.settings.hasApiKey ? "A key is saved securely on this device" : "No key saved yet";
    $("#key-status").style.color = state.settings.hasApiKey ? "var(--accent-ink)" : "";
    $("#quiet-time-fields").hidden = !state.settings.quietHours;
    $$("[data-theme-choice]").forEach((button) => button.classList.toggle("active", button.dataset.themeChoice === state.settings.theme));
    $$("[data-accent-choice]").forEach((button) => button.classList.toggle("active", button.dataset.accentChoice === state.settings.accent));
    const assistantModelLabel = $("#assistant-model-label");
    if (assistantModelLabel) assistantModelLabel.textContent = state.settings.model ? `${state.settings.model} · your rules apply` : "Your thoughtful second pair of hands";
    $("#version-label").textContent = `Version ${state.version} · Open-source core`;
    renderProfileSettings();
  }

  function renderAutomationLists() {
    const rules = $("#rules-list");
    const quick = $("#quick-replies-list");
    const scheduled = $("#scheduled-list");
    if (rules) {
      rules.innerHTML = state.rules.length ? state.rules.map((item) => `
        <div class="manage-item"><div class="manage-item-copy"><b>${esc(item.pattern)}</b><small>${esc(item.matchType || "contains")} · ${item.enabled === false ? "Paused" : "Active"}</small><p>${esc(item.response)}</p></div>
          <div class="manage-item-actions"><button class="icon-button soft" data-rule-edit="${Number(item.id)}" aria-label="Edit keyword rule">${iconSvg("edit")}</button><button class="icon-button soft" data-rule-delete="${Number(item.id)}" aria-label="Delete keyword rule">${iconSvg("trash")}</button></div></div>`).join("") : `<p class="manage-empty">No keyword rules yet. Add one for a predictable FAQ response.</p>`;
      $$('[data-rule-edit]', rules).forEach((button) => button.addEventListener("click", () => openRuleEditor(Number(button.dataset.ruleEdit))));
      $$('[data-rule-delete]', rules).forEach((button) => button.addEventListener("click", () => deleteRule(Number(button.dataset.ruleDelete))));
    }
    if (quick) {
      quick.innerHTML = state.quickReplies.length ? state.quickReplies.map((item) => `
        <div class="manage-item"><div class="manage-item-copy"><b>${esc(item.title || "Quick reply")}</b><small>${item.shortcut ? `/${esc(item.shortcut)}` : "No shortcut"}</small><p>${esc(item.body)}</p></div>
          <div class="manage-item-actions"><button class="icon-button soft" data-quick-edit="${Number(item.id)}" aria-label="Edit quick reply">${iconSvg("edit")}</button><button class="icon-button soft" data-quick-delete="${Number(item.id)}" aria-label="Delete quick reply">${iconSvg("trash")}</button></div></div>`).join("") : `<p class="manage-empty">No quick replies yet. Save common responses to reuse them in chats.</p>`;
      $$('[data-quick-edit]', quick).forEach((button) => button.addEventListener("click", () => openQuickReplyEditor(Number(button.dataset.quickEdit))));
      $$('[data-quick-delete]', quick).forEach((button) => button.addEventListener("click", () => deleteQuickReply(Number(button.dataset.quickDelete))));
    }
    if (scheduled) {
      scheduled.innerHTML = state.scheduled.length ? state.scheduled.map((item) => `
        <div class="manage-item"><div class="manage-item-copy"><b>${esc(item.chatName || item.chatId || "Conversation")}</b><small>${esc(new Date(Number(item.sendAt)).toLocaleString())} · ${esc(item.status || "pending")}</small><p>${esc(item.body)}</p></div>
          <div class="manage-item-actions"><button class="icon-button soft" data-scheduled-delete="${Number(item.id)}" aria-label="Cancel scheduled message">${iconSvg("trash")}</button></div></div>`).join("") : `<p class="manage-empty">No messages scheduled.</p>`;
      $$('[data-scheduled-delete]', scheduled).forEach((button) => button.addEventListener("click", () => deleteScheduled(Number(button.dataset.scheduledDelete))));
    }
  }

  function openRuleEditor(id = 0) {
    const item = state.rules.find((entry) => Number(entry.id) === Number(id));
    openModal(`<div class="modal-header"><div><h2>${item ? "Edit keyword rule" : "Add keyword rule"}</h2><p>Use deterministic responses for FAQs. Keep patterns specific.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="field"><label for="rule-pattern">Keyword or phrase</label><input id="rule-pattern" maxlength="300" value="${esc(item?.pattern || "")}" placeholder="e.g. opening hours"></div>
      <div class="field"><label for="rule-match">Match type</label><select id="rule-match"><option value="contains">Contains phrase</option><option value="exact">Exact message</option><option value="prefix">Starts with</option><option value="regex">Regular expression</option></select></div>
      <div class="field"><label for="rule-response">Automatic response</label><textarea id="rule-response" rows="4" maxlength="3000" placeholder="Write the exact response…">${esc(item?.response || "")}</textarea></div>
      <label class="setting-row"><span>Rule enabled</span><input id="rule-enabled" type="checkbox" ${item?.enabled === false ? "" : "checked"}></label>
      <div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="rule-save">Save rule</button></div>`);
    $("#rule-match").value = item?.matchType || "contains";
    $("#rule-save").addEventListener("click", () => {
      const record = { id: Number(item?.id || 0), pattern: $("#rule-pattern").value.trim(), matchType: $("#rule-match").value, response: $("#rule-response").value.trim(), enabled: $("#rule-enabled").checked };
      if (!record.pattern || !record.response) { toast("Enter both a keyword and a response.", "error"); return; }
      if (bridge) {
        const savedId = Number(nativeCall("saveRule", JSON.stringify(record)));
        if (savedId <= 0) { toast("The keyword rule could not be saved.", "error"); return; }
        loadSnapshot();
      } else {
        if (record.id) state.rules = state.rules.map((entry) => Number(entry.id) === record.id ? record : entry);
        else state.rules.push({ ...record, id: Date.now() });
        localStorage.setItem("clawlink-preview-rules", JSON.stringify(state.rules));
      }
      closeModal(); renderAutomationLists(); toast("Keyword rule saved.");
    });
  }

  function deleteRule(id) {
    confirmModal({ title: "Delete keyword rule?", body: "This rule will no longer send automatic FAQ responses.", confirmLabel: "Delete rule", onConfirm: () => {
      if (bridge) { nativeCall("deleteRule", id); loadSnapshot(); }
      else { state.rules = state.rules.filter((item) => Number(item.id) !== id); localStorage.setItem("clawlink-preview-rules", JSON.stringify(state.rules)); }
      renderAutomationLists(); toast("Keyword rule deleted.");
    }});
  }

  function openQuickReplyEditor(id = 0) {
    const item = state.quickReplies.find((entry) => Number(entry.id) === Number(id));
    openModal(`<div class="modal-header"><div><h2>${item ? "Edit quick reply" : "Add quick reply"}</h2><p>Save a reusable message. It will not be sent until you choose it in a chat.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="field"><label for="quick-title">Title</label><input id="quick-title" maxlength="80" value="${esc(item?.title || "")}" placeholder="e.g. Business hours"></div>
      <div class="field"><label for="quick-shortcut">Shortcut (optional)</label><input id="quick-shortcut" maxlength="24" value="${esc(item?.shortcut || "")}" placeholder="hours"></div>
      <div class="field"><label for="quick-body">Message</label><textarea id="quick-body" rows="5" maxlength="4000" placeholder="Write the reusable message…">${esc(item?.body || "")}</textarea></div>
      <div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="quick-save">Save quick reply</button></div>`);
    $("#quick-save").addEventListener("click", () => {
      const record = { id: Number(item?.id || 0), title: $("#quick-title").value.trim(), shortcut: $("#quick-shortcut").value.trim(), body: $("#quick-body").value.trim() };
      if (!record.body) { toast("Enter the quick reply message.", "error"); return; }
      if (bridge) {
        const savedId = Number(nativeCall("saveQuickReply", JSON.stringify(record)));
        if (savedId <= 0) { toast("The quick reply could not be saved.", "error"); return; }
        loadSnapshot();
      } else {
        if (record.id) state.quickReplies = state.quickReplies.map((entry) => Number(entry.id) === record.id ? record : entry);
        else state.quickReplies.push({ ...record, id: Date.now() });
        localStorage.setItem("clawlink-preview-quick-replies", JSON.stringify(state.quickReplies));
      }
      closeModal(); renderAutomationLists(); toast("Quick reply saved.");
    });
  }

  function deleteQuickReply(id) {
    confirmModal({ title: "Delete quick reply?", body: "This removes the saved snippet from ClawLink.", confirmLabel: "Delete", onConfirm: () => {
      if (bridge) { nativeCall("deleteQuickReply", id); loadSnapshot(); }
      else { state.quickReplies = state.quickReplies.filter((item) => Number(item.id) !== id); localStorage.setItem("clawlink-preview-quick-replies", JSON.stringify(state.quickReplies)); }
      renderAutomationLists(); toast("Quick reply deleted.");
    }});
  }

  function openQuickReplyPicker(chat) {
    if (!state.quickReplies.length) { toast("Add a quick reply in Settings → Automation first."); return; }
    openModal(`<div class="modal-header"><div><h2>Quick replies</h2><p>Choose a saved snippet to place in this chat’s composer.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="quick-picker-list">${state.quickReplies.map((item) => `<button class="quick-picker-item" data-quick-use="${Number(item.id)}"><b>${esc(item.title || "Quick reply")}</b><small>${esc(item.body)}</small></button>`).join("")}</div>`);
    $$('[data-quick-use]').forEach((button) => button.addEventListener("click", () => {
      const item = state.quickReplies.find((entry) => Number(entry.id) === Number(button.dataset.quickUse));
      if (!item) return;
      state.composerDrafts[chat.id] = item.body;
      closeModal(); renderConversation(); $("#chat-input")?.focus();
    }));
  }

  function localDateTimeValue(timestamp) {
    const date = new Date(timestamp - new Date(timestamp).getTimezoneOffset() * 60000);
    return date.toISOString().slice(0, 16);
  }

  function openScheduledEditor() {
    if (!state.chats.length) { toast("Link WhatsApp and load a conversation before scheduling a message.", "error"); return; }
    openModal(`<div class="modal-header"><div><h2>Schedule a message</h2><p>The message will be sent automatically at the selected time when WhatsApp is connected.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="field"><label for="scheduled-chat">Conversation</label><select id="scheduled-chat">${state.chats.map((chat) => `<option value="${esc(chat.id)}">${esc(chat.name)}</option>`).join("")}</select></div>
      <div class="field"><label for="scheduled-time">Send at</label><input id="scheduled-time" type="datetime-local" value="${localDateTimeValue(Date.now() + 3600000)}"></div>
      <div class="field"><label for="scheduled-body">Message</label><textarea id="scheduled-body" rows="4" maxlength="12000" placeholder="Write the message to send later…"></textarea></div>
      <div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="scheduled-save">Schedule message</button></div>`);
    $("#scheduled-save").addEventListener("click", () => {
      const chatId = $("#scheduled-chat").value;
      const body = $("#scheduled-body").value.trim();
      const sendAt = new Date($("#scheduled-time").value).getTime();
      if (!chatId || !body || !Number.isFinite(sendAt) || sendAt <= Date.now()) { toast("Choose a conversation, enter a message and select a future time.", "error"); return; }
      if (bridge) {
        const savedId = Number(nativeCall("addScheduled", chatId, body, sendAt));
        if (savedId <= 0) { toast("The message could not be scheduled.", "error"); return; }
        loadSnapshot();
      } else {
        const chat = state.chats.find((entry) => entry.id === chatId);
        state.scheduled.push({ id: Date.now(), chatId, chatName: chat?.name || chatId, body, sendAt, status: "pending" });
        localStorage.setItem("clawlink-preview-scheduled", JSON.stringify(state.scheduled));
      }
      closeModal(); renderAutomationLists(); toast("Message scheduled.");
    });
  }

  function deleteScheduled(id) {
    confirmModal({ title: "Cancel scheduled message?", body: "This message will not be sent.", confirmLabel: "Cancel message", onConfirm: () => {
      if (bridge) { nativeCall("deleteScheduled", id); loadSnapshot(); }
      else { state.scheduled = state.scheduled.filter((item) => Number(item.id) !== id); localStorage.setItem("clawlink-preview-scheduled", JSON.stringify(state.scheduled)); }
      renderAutomationLists(); toast("Scheduled message cancelled.");
    }});
  }

  const BACKGROUND_DB = "clawlink-background-media";
  const BACKGROUND_STORE = "files";
  const backgroundObjectUrls = { home: "", chat: "" };
  const backgroundSelections = {
    home: parseJson(localStorage.getItem("clawlink-home-background"), { type: "none" }),
    chat: parseJson(localStorage.getItem("clawlink-chat-background"), { type: "none" }),
  };

  function openBackgroundDb() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(BACKGROUND_DB, 1);
      request.onupgradeneeded = () => { if (!request.result.objectStoreNames.contains(BACKGROUND_STORE)) request.result.createObjectStore(BACKGROUND_STORE); };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Background storage is unavailable."));
    });
  }

  async function saveBackgroundBlob(key, blob) {
    const db = await openBackgroundDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BACKGROUND_STORE, "readwrite");
      tx.objectStore(BACKGROUND_STORE).put(blob, key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error || new Error("Could not save this background.")); };
    });
  }

  async function readBackgroundBlob(key) {
    const db = await openBackgroundDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BACKGROUND_STORE, "readonly");
      const request = tx.objectStore(BACKGROUND_STORE).get(key);
      request.onsuccess = () => { const value = request.result || null; db.close(); resolve(value); };
      request.onerror = () => { db.close(); reject(request.error); };
    });
  }

  async function deleteBackgroundBlob(key) {
    const db = await openBackgroundDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(BACKGROUND_STORE, "readwrite");
      tx.objectStore(BACKGROUND_STORE).delete(key);
      tx.oncomplete = () => { db.close(); resolve(); };
      tx.onerror = () => { db.close(); reject(tx.error); };
    });
  }

  function backgroundTargetLabel(target) { return target === "home" ? "Chats home screen" : "Chat interface"; }

  async function applyCustomBackground(target) {
    const selection = backgroundSelections[target] || { type: "none" };
    const host = target === "home" ? $("#page-chats") : $("#conversation-pane");
    if (!host) return;
    if (backgroundObjectUrls[target]) URL.revokeObjectURL(backgroundObjectUrls[target]);
    backgroundObjectUrls[target] = "";
    host.querySelectorAll(`:scope > .custom-background-video`).forEach(node => node.remove());
    host.style.backgroundImage = "";
    host.classList.remove("custom-background-active", "custom-background-video-active");
    if (!selection || selection.type === "none" || (!selection.key && !selection.asset)) return;
    try {
      let url;
      if (selection.asset) {
        url = `videos/${encodeURIComponent(selection.asset)}`;
      } else {
        const blob = await readBackgroundBlob(selection.key);
        if (!blob) return;
        url = URL.createObjectURL(blob); backgroundObjectUrls[target] = url;
      }
      if (selection.type === "video") {
        const video = document.createElement("video");
        video.className = "custom-background-video";
        video.autoplay = true; video.muted = true; video.loop = true; video.playsInline = true; video.preload = "auto";
        video.src = url; video.setAttribute("aria-hidden", "true");
        host.prepend(video); host.classList.add("custom-background-video-active");
        video.play().catch(() => {});
      } else {
        host.style.backgroundImage = `url("${url}")`;
        host.style.backgroundSize = "cover"; host.style.backgroundPosition = "center center"; host.style.backgroundRepeat = "no-repeat";
        host.classList.add("custom-background-active");
      }
    } catch (error) { console.warn("Could not restore custom background", target, error); }
  }

  async function setCustomBackground(target, file) {
    if (!file) return;
    const isVideo = file.type.startsWith("video/");
    if (!isVideo && !file.type.startsWith("image/")) { toast("Choose an image or video file.", "error"); return; }
    const limit = isVideo ? 35 : 12;
    if (file.size > limit * 1024 * 1024) { toast(`Choose a ${isVideo ? "video" : "image"} smaller than ${limit} MB.`, "error"); return; }
    try {
      const key = `${target}-${Date.now()}-${uid()}`;
      await saveBackgroundBlob(key, file);
      const previous = backgroundSelections[target];
      backgroundSelections[target] = { type: isVideo ? "video" : "image", key, name: file.name || "Background" };
      localStorage.setItem(target === "home" ? "clawlink-home-background" : "clawlink-chat-background", JSON.stringify(backgroundSelections[target]));
      if (previous?.key) await deleteBackgroundBlob(previous.key);
      await applyCustomBackground(target);
      closeModal();
      toast(`${backgroundTargetLabel(target)} updated.`);
    } catch (error) { toast(error.message || "Could not save this background.", "error"); }
  }

  async function clearCustomBackground(target) {
    const previous = backgroundSelections[target];
    backgroundSelections[target] = { type: "none" };
    localStorage.setItem(target === "home" ? "clawlink-home-background" : "clawlink-chat-background", JSON.stringify(backgroundSelections[target]));
    if (previous?.key) await deleteBackgroundBlob(previous.key).catch(() => {});
    await applyCustomBackground(target);
    closeModal(); toast(`${backgroundTargetLabel(target)} background cleared.`);
  }

  function openBackgroundCustomizer(initialTarget = "home") {
    const home = backgroundSelections.home || { type: "none" };
    const chat = backgroundSelections.chat || { type: "none" };
    const status = item => item.type === "none" ? "Using ClawLink theme" : `${item.type === "video" ? "Video" : "Image"} · ${esc(item.name || "Custom background")}`;
    const builtInVideos = [
      { file: "goku-explosive-aura.mp4", label: "Goku · Explosive Aura" },
      { file: "luffy-moonlight-meditation.mp4", label: "Luffy · Moonlight Meditation" },
      { file: "zoro-king-of-hell.mp4", label: "Zoro · King of Hell" },
    ];
    const videoChoices = target => builtInVideos.map(item => `<button class="background-video-choice" type="button" data-background-preset="${target}" data-background-asset="${item.file}"><span>${esc(item.label)}</span><small>Use video</small></button>`).join("");
    openModal(`<div class="modal-header"><div><h2>Customize backgrounds</h2><p>Choose a built-in video or use your own image or looping video. Backgrounds fill the selected screen.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="background-customizer">
        <section class="background-target-card" data-background-target="home"><div><b>Chats home screen</b><small>${status(home)}</small></div><div class="background-target-actions"><button class="button secondary" type="button" data-background-upload="home" data-background-kind="image">Choose image</button><button class="button secondary" type="button" data-background-upload="home" data-background-kind="video">Choose video</button><button class="text-button" type="button" data-background-clear="home">Reset</button></div><div class="background-video-gallery"><b>Built-in videos</b>${videoChoices("home")}</div></section>
        <section class="background-target-card" data-background-target="chat"><div><b>Chat interface</b><small>${status(chat)}</small></div><div class="background-target-actions"><button class="button secondary" type="button" data-background-upload="chat" data-background-kind="image">Choose image</button><button class="button secondary" type="button" data-background-upload="chat" data-background-kind="video">Choose video</button><button class="text-button" type="button" data-background-clear="chat">Reset</button></div><div class="background-video-gallery"><b>Built-in videos</b>${videoChoices("chat")}</div></section>
        <p class="background-storage-note">Images are limited to 12 MB and videos to 35 MB. Videos play muted and loop. Your files stay on this device.</p>
      </div>
      <input id="custom-background-image" type="file" accept="image/*" hidden><input id="custom-background-video" type="file" accept="video/*" hidden>`);
    let pendingTarget = initialTarget;
    $$('[data-background-upload]').forEach(button => button.addEventListener("click", () => {
      pendingTarget = button.dataset.backgroundUpload;
      const input = $(button.dataset.backgroundKind === "video" ? "#custom-background-video" : "#custom-background-image");
      input.value = ""; input.click();
    }));
    $("#custom-background-image").addEventListener("change", event => setCustomBackground(pendingTarget, event.target.files?.[0]));
    $("#custom-background-video").addEventListener("change", event => setCustomBackground(pendingTarget, event.target.files?.[0]));
    $$('[data-background-clear]').forEach(button => button.addEventListener("click", () => clearCustomBackground(button.dataset.backgroundClear)));
    $$('[data-background-preset]').forEach(button => button.addEventListener("click", async () => {
      const target = button.dataset.backgroundPreset;
      const previous = backgroundSelections[target];
      backgroundSelections[target] = { type: "video", asset: button.dataset.backgroundAsset, name: button.querySelector("span")?.textContent || "Built-in video" };
      localStorage.setItem(target === "home" ? "clawlink-home-background" : "clawlink-chat-background", JSON.stringify(backgroundSelections[target]));
      if (previous?.key) await deleteBackgroundBlob(previous.key).catch(() => {});
      await applyCustomBackground(target);
      closeModal(); toast(`${backgroundTargetLabel(target)} updated.`);
    }));
  }

  const WALLPAPER_ASSETS = [
    { file: "default.png", label: "Default" },
    { file: "san-francisco-bay.jpg", label: "San Francisco Bay" },
    { file: "sonoma-horizon.jpg", label: "Sonoma Horizon" },
    { file: "theme-1.jpg", label: "Theme 1" },
    { file: "theme-2.jpg", label: "Theme 2" },
    { file: "utah-evening.jpg", label: "Utah Evening" },
  ];

  function applyWallpaperAsset(file, chatId) {
    if (!WALLPAPER_ASSETS.some((item) => item.file === file)) return;
    // Chat wallpaper is a shared app preference: changing it updates every
    // conversation rather than leaving different chats with different images.
    state.wallpaperAsset = file;
    state.wallpaperLoaded = true;
    localStorage.setItem("clawlink-global-chat-wallpaper", file);
    state.wallpapersByChat = {};
    localStorage.removeItem("clawlink-chat-wallpapers");
    applyWallpaperToConversation();
    closeModal();
    toast("Chat background updated for all conversations.");
  }

  function openWallpaperPicker(chatId) {
    const cards = WALLPAPER_ASSETS.map((item) => `
      <button class="wallpaper-choice" type="button" data-wallpaper-choice="${esc(item.file)}">
        <img src="wallpapers/${esc(item.file)}" alt="">
        <span>${esc(item.label)}</span>
      </button>`).join("");
    openModal(`<div class="modal-header"><div><h2>Chat wallpaper</h2><p>Choose a background for all conversations.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="wallpaper-choice-grid">${cards}</div>`);
    $$("[data-wallpaper-choice]").forEach((button) => button.addEventListener("click", () => applyWallpaperAsset(button.dataset.wallpaperChoice, chatId)));
  }

  async function ensureDefaultWallpaper() {
    state.wallpaperAsset = localStorage.getItem("clawlink-global-chat-wallpaper") || state.wallpaperAsset || "default.png";
    state.wallpaperLoaded = true;
    applyWallpaperToConversation();
  }

  function applyWallpaperToConversation() {
    const pane = $("#conversation-pane");
    const shell = $("#app-shell");
    // A selected chat can remain cached after closing it on desktop. Only tint
    // Android's system bar while the conversation view is actually visible.
    if (!$("#page-chats")?.classList.contains("chat-open")) {
      nativeCall("setChatWallpaper", "");
      return;
    }
    const chatId = state.selectedId || "";
    const asset = localStorage.getItem("clawlink-global-chat-wallpaper") || state.wallpaperAsset || "default.png";
    state.wallpaperAsset = asset;
    nativeCall("setChatWallpaper", asset);
    const dark = document.documentElement.dataset.theme === "DARK";
    const opacity = Math.min(0.85, Math.max(0, Number(state.settings.wallpaperDim ?? 35) / 100));
    const tint = dark ? `rgba(18, 24, 22, ${opacity})` : `rgba(255, 255, 255, ${opacity})`;
    const image = `linear-gradient(${tint}, ${tint}), url("wallpapers/${asset}")`;
    // A single shared CSS variable keeps every layer (including the app canvas,
    // composer gutters and bottom navigation dock) on the same selected image.
    document.documentElement.style.setProperty("--chat-wallpaper-image", image);
    for (const layer of [pane]) {
      if (!layer) continue;
      layer.style.backgroundImage = image;
      layer.style.backgroundSize = "cover";
      layer.style.backgroundPosition = "center center";
      layer.style.backgroundRepeat = "no-repeat";
      layer.dataset.wallpaper = asset;
    }
    const scroll = $("#message-scroll");
    if (scroll) {
      scroll.style.backgroundImage = "none";
      scroll.style.backgroundColor = "transparent";
    }
    const probe = new Image();
    probe.onload = () => {
      pane?.classList.add("wallpaper-ready");
      shell?.classList.add("wallpaper-ready");
      // Pick system-bar icon contrast from the actual pixels that sit behind
      // the status bar (wallpaper + the same tint applied by CSS).
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 32; canvas.height = 8;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const stripHeight = Math.max(1, Math.round((probe.naturalHeight || 1) * 0.10));
        ctx.drawImage(probe, 0, 0, probe.naturalWidth || 1, stripHeight, 0, 0, 32, 8);
        const pixels = ctx.getImageData(0, 0, 32, 8).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < pixels.length; i += 4) {
          r += pixels[i]; g += pixels[i + 1]; b += pixels[i + 2]; count++;
        }
        r /= count; g /= count; b /= count;
        const tintColor = dark ? [18, 24, 22] : [255, 255, 255];
        r = r * (1 - opacity) + tintColor[0] * opacity;
        g = g * (1 - opacity) + tintColor[1] * opacity;
        b = b * (1 - opacity) + tintColor[2] * opacity;
        const linear = (value) => {
          const channel = value / 255;
          return channel <= 0.03928 ? channel / 12.92 : Math.pow((channel + 0.055) / 1.055, 2.4);
        };
        const luminance = 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
        // Equal-contrast point for dark vs light icons over a luminance surface.
        setBarIconMode(luminance > 0.18);
      } catch (_) {
        syncSystemBarIcons();
      }
    };
    probe.onerror = () => {
      pane?.classList.remove("wallpaper-ready");
      shell?.classList.remove("wallpaper-ready");
      console.error("ClawLink wallpaper asset failed to load:", asset, probe.src);
    };
    probe.src = `wallpapers/${asset}`;
  }

  function populateArchiveSettings() {
    const status = parseJson(nativeCall("getArchiveStatus"), {});
    const local = $("#local-sync-enabled"), obs = $("#obsidian-sync-enabled");
    if (!local) return;
    local.checked = Boolean(state.settings.localArchiveEnabled); obs.checked = Boolean(state.settings.obsidianEnabled);
    $("#local-sync-status").textContent = status.localSelected ? `Folder selected · ${status.queued || 0} queued` : "Choose a folder to begin.";
    $("#local-sync-folder-label").textContent = status.localSelected ? "Archive folder configured" : "No folder selected";
    $("#obsidian-url").value = state.settings.obsidianBaseUrl || "";
    $("#obsidian-path").value = state.settings.obsidianVaultPath || "ClawVault";
    $("#obsidian-key-status").textContent = state.settings.hasObsidianApiKey ? "API key stored securely" : "No API key saved";
    $("#obsidian-sync-status").textContent = status.obsidianConfigured ? "Connection configured" : "Not connected";
    $("#archive-interval").value = String(state.settings.archiveIntervalSec || 0);
  }

  function bindArchiveSettings() {
    if (!$("#local-sync-enabled")) return;
    $("#local-sync-folder").addEventListener("click", () => nativeCall("chooseArchiveFolder"));
    $("#local-sync-enabled").addEventListener("change", async e => {
      const status = parseJson(nativeCall("getArchiveStatus"), {});
      if (e.target.checked && !status.localSelected) { e.target.checked = false; toast("Choose an archive folder first."); nativeCall("chooseArchiveFolder"); return; }
      updateSettings({ localArchiveEnabled: e.target.checked }); populateArchiveSettings();
    });
    $("#obsidian-test").addEventListener("click", () => {
      const result = parseJson(nativeCall("testObsidian", $("#obsidian-url").value, $("#obsidian-key").value, $("#obsidian-path").value), {});
      $("#obsidian-result").textContent = result.message || "Connection test failed.";
    });
    $("#obsidian-save").addEventListener("click", async () => {
      const key = $("#obsidian-key").value;
      const patch = { obsidianBaseUrl: $("#obsidian-url").value.trim(), obsidianVaultPath: $("#obsidian-path").value.trim() || "ClawVault" };
      if (key) patch.obsidianApiKey = key;
      updateSettings(patch);
      $("#obsidian-key").value = ""; $("#obsidian-result").textContent = "Obsidian settings saved. Test the connection before enabling sync."; populateArchiveSettings();
    });
    $("#obsidian-sync-enabled").addEventListener("change", async e => {
      const configured = state.settings.obsidianBaseUrl && state.settings.hasObsidianApiKey;
      if (e.target.checked && !configured) { e.target.checked = false; toast("Configure and test Obsidian first."); return; }
      updateSettings({ obsidianEnabled: e.target.checked }); populateArchiveSettings();
    });
    $("#archive-interval").addEventListener("change", e => updateSettings({ archiveIntervalSec: Number(e.target.value) }));
  }

  function populateSettings() {
    applySettingsToForm();
    populateArchiveSettings();
    renderAutomationLists();
  }

  function updateSettings(patch) {
    state.settings = { ...state.settings, ...patch };
    applyAppearance();
    const save = $("#save-state");
    if (save) {
      save.classList.add("saving");
      save.innerHTML = '<span class="loading-spinner"></span>Saving';
    }
    if (bridge) {
      const raw = nativeCall("saveSettings", JSON.stringify(patch));
      const result = parseJson(raw, null);
      if (!result?.ok) {
        toast(result?.error || "Settings could not be saved.", "error");
        if (save) save.innerHTML = `${iconSvg("x")}Not saved`;
        return;
      }
      state.settings = { ...state.settings, ...result.settings };
    }
    setTimeout(() => {
      if (save) {
        save.classList.remove("saving");
        save.innerHTML = `${iconSvg("check")}Saved`;
        hydrateIcons(save);
      }
    }, bridge ? 180 : 420);
    applySettingsToForm();
  }

  function collectSetting(input) {
    const key = input.dataset.setting;
    let value;
    if (input.type === "checkbox") value = input.checked;
    else if (["temperature", "maxTokens", "contextMessages"].includes(key)) value = Number(input.value);
    else value = input.value;
    updateSettings({ [key]: value });
  }

  const PROVIDER_ENDPOINTS = {
    openai: "https://api.openai.com/v1/chat/completions",
    openrouter: "https://openrouter.ai/api/v1/chat/completions",
    groq: "https://api.groq.com/openai/v1/chat/completions",
    deepseek: "https://api.deepseek.com/v1/chat/completions",
    together: "https://api.together.xyz/v1/chat/completions",
    mistral: "https://api.mistral.ai/v1/chat/completions",
    nvidia: "https://integrate.api.nvidia.com/v1/chat/completions",
    gemini: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    opencode: "https://opencode.ai/inference/openai/v1/chat/completions",
  };

  function providerChanged() {
    const provider = $("#provider-choice").value;
    const custom = provider === "custom";
    $("#custom-endpoint-field").hidden = !custom;
    if (!custom) updateSettings({ provider, baseUrl: PROVIDER_ENDPOINTS[provider] });
    $("#model-name").innerHTML = '<option value="">Connect to load models</option>';
    $("#fallback-model").innerHTML = '<option value="">No fallback</option>';
  }

  function connectProvider() {
    const provider = $("#provider-choice").value;
    const baseUrl = provider === "custom" ? $("#base-url").value.trim() : PROVIDER_ENDPOINTS[provider];
    const key = $("#api-key").value.trim();
    const box = $("#provider-result");
    if (!baseUrl || (!key && !state.settings.hasApiKey)) { box.hidden = false; box.textContent = "Enter your API key before connecting."; return; }
    box.hidden = false; box.className = "inline-result";
    box.innerHTML = '<span class="loading-spinner"></span>Connecting and loading available models…';
    const button = $("#test-provider"); button.disabled = true;
    try {
      if (!bridge || typeof bridge.discoverModels !== "function") throw new Error("Connect model discovery is available in the Android app.");
      const raw = bridge.discoverModels(baseUrl, key);
      const result = JSON.parse(raw);
      if (!result.ok) throw new Error(result.error || "Could not load models.");
      const models = result.models || [];
      const current = $("#model-name").value || state.settings.model;
      const fallback = $("#fallback-model").value || state.settings.fallbackModel;
      const options = models.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join("");
      $("#model-name").innerHTML = options;
      $("#fallback-model").innerHTML = '<option value="">No fallback</option>' + options;
      $("#model-name").value = models.includes(current) ? current : models[0];
      $("#fallback-model").value = models.includes(fallback) ? fallback : "";
      const patch = { provider, baseUrl, model: $("#model-name").value, fallbackModel: $("#fallback-model").value };
      if (key) patch.apiKey = key;
      updateSettings(patch);
      if (key) { $("#api-key").value = ""; state.settings.hasApiKey = true; }
      $("#key-status").textContent = state.settings.hasApiKey ? "API key verified and stored securely on this device" : "Local provider connected";
      box.className = "inline-result success";
      box.textContent = `Connected. ${models.length} models loaded. Choose your primary and optional fallback model.`;
    } catch (error) {
      box.className = "inline-result error"; box.textContent = error.message || "Connection failed.";
    } finally { button.disabled = false; }
  }

  function saveProvider() {
    const patch = {
      baseUrl: $("#base-url").value.trim(),
      model: $("#model-name").value.trim(),
      fallbackModel: $("#fallback-model").value.trim(),
      provider: $("#provider-choice").value,
      systemPrompt: $("#system-prompt").value.trim(),
    };
    const key = $("#api-key").value.trim();
    if (key) { toast("Connect & load models first to verify this key.", "error"); return; }
    updateSettings(patch);
    if (key) {
      state.settings.hasApiKey = true;
      $("#api-key").value = "";
      $("#key-status").textContent = "A key is saved securely on this device";
      $("#key-status").style.color = "var(--accent-ink)";
      toast("AI provider and encrypted key saved.");
    } else {
      toast("AI provider settings saved.");
    }
  }

  function testProvider() {
    const button = $("#test-provider");
    const resultBox = $("#provider-result");
    resultBox.hidden = false;
    resultBox.className = "inline-result";
    resultBox.innerHTML = '<span class="loading-spinner"></span>Testing the AI endpoint…';
    button.disabled = true;
    const requestId = uid();
    if (bridge) nativeCall("testAi", requestId);
    else setTimeout(() => window.ClawLinkApp.onNativeEvent("testResult", { requestId, text: "OK" }), 700);
  }

  function openChatRules(chat) {
    openModal(`<div class="modal-header"><div><h2>AI rules for ${esc(chat.name)}</h2><p>This overrides your default scope for this conversation.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="mode-options">
        <button class="mode-option ${chat.aiMode === "DEFAULT" ? "active" : ""}" data-mode="DEFAULT"><span></span><span><b>Use my default</b><small>Follow the direct or group scope in Settings.</small></span></button>
        <button class="mode-option ${chat.aiMode === "ALWAYS" ? "active" : ""}" data-mode="ALWAYS"><span></span><span><b>Always allow</b><small>Override the default while the master AI switch is on.</small></span></button>
        <button class="mode-option ${chat.aiMode === "NEVER" ? "active" : ""}" data-mode="NEVER"><span></span><span><b>Never reply here</b><small>This always wins, even if the chat is selected elsewhere.</small></span></button>
      </div>
      <div class="field"><label for="chat-custom-prompt">Extra instructions for this chat</label><textarea id="chat-custom-prompt" rows="4" maxlength="4000" placeholder="Optional: tone, context, or things the AI should never say…">${esc(chat.customPrompt || "")}</textarea><small>These add to your global instructions. They cannot weaken your safety boundaries.</small></div>
      <div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="save-chat-rules">Save rules</button></div>`);
    let mode = chat.aiMode;
    $$("[data-mode]").forEach((button) => button.addEventListener("click", () => {
      mode = button.dataset.mode;
      $$("[data-mode]").forEach((item) => item.classList.toggle("active", item === button));
    }));
    $("#save-chat-rules").addEventListener("click", () => {
      chat.aiMode = mode;
      chat.customPrompt = $("#chat-custom-prompt").value.trim();
      if (bridge) {
        nativeCall("setChatMode", chat.id, mode);
        nativeCall("setChatPrompt", chat.id, chat.customPrompt);
      }
      closeModal();
      renderChats();
      renderConversation();
      toast("AI rules updated for this conversation.");
    });
  }

  function openTextModal(title, text, options = {}) {
    const use = options.useDraft ? `<button class="button primary" id="modal-use-text">${iconSvg("edit")}Use draft</button>` : "";
    openModal(`<div class="modal-header"><div><h2>${esc(title)}</h2><p>${options.subtitle ? esc(options.subtitle) : "Generated on this device and ready for review."}</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="draft-modal-text">${esc(text)}</div><div class="modal-actions"><button class="button secondary" id="modal-copy-text">${iconSvg("copy")}Copy</button>${use}</div>`);
    $("#modal-copy-text").addEventListener("click", () => copyText(text));
    const useButton = $("#modal-use-text");
    if (useButton) useButton.addEventListener("click", () => {
      const chatId = options.chatId || state.selectedId;
      state.composerDrafts[chatId] = text;
      closeModal();
      renderConversation();
      $("#chat-input")?.focus();
    });
  }

  async function copyText(text) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Copied to clipboard.");
    } catch (_) {
      const area = document.createElement("textarea");
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
      toast("Copied to clipboard.");
    }
  }

  function downloadText(filename, text, mime = "text/plain") {
    if (bridge && typeof bridge.saveExportFile === "function") {
      const started = nativeCall("saveExportFile", filename, mime, text);
      if (!started) toast("Could not open the save dialog. Check available storage and try again.", "error");
      return Boolean(started);
    }
    const url = URL.createObjectURL(new Blob([text], { type: `${mime};charset=utf-8` }));
    const link = document.createElement("a"); link.href = url; link.download = filename; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    return true;
  }

  function chatExportPayload(chat) {
    const fullMessages = bridge ? parseJson(nativeCall("getExportMessages", chat.id), null) : null;
    const messages = Array.isArray(fullMessages) ? fullMessages : (state.messages[chat.id] || []);
    return { format: "clawlink-chat-export", version: 1, exportedAt: new Date().toISOString(), chat: { id: chat.id, name: chat.name, isGroup: Boolean(chat.isGroup) }, messages };
  }

  function exportChat(chat, format = "txt") {
    const payload = chatExportPayload(chat);
    const safe = chat.name.replace(/[^a-z0-9-_]+/gi, "-").replace(/^-|-$/g, "") || "chat";
    if (format === "json") downloadText(`${safe}-chat.json`, JSON.stringify(payload, null, 2), "application/json");
    else {
      const lines = payload.messages.map((m) => `[${new Date(Number(m.timestamp) || Date.now()).toLocaleString()}] ${m.fromMe ? "You" : (m.sender || chat.name)}: ${m.body || `[${m.type || "attachment"}]`}`);
      downloadText(`${safe}-chat.txt`, `${chat.name}\n${"=".repeat(chat.name.length)}\n\n${lines.join("\n")}`, "text/plain");
    }
    if (!bridge) toast("Your browser download should now be available.");
  }

  function openChatMenu(chatId) {
    const chat = state.chats.find((item) => item.id === chatId); if (!chat) return;
    const muted = Boolean(chat.muted);
    openModal(`<div class="modal-header"><div><h2>${esc(chat.name)}</h2><p>Conversation options</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="overflow-menu-list">
        <button data-chat-action="export-txt">${iconSvg("download")}<span><b>Export chat</b><small>Save a readable text copy</small></span></button>
        <button data-chat-action="export-json">${iconSvg("file")}<span><b>Export chat data</b><small>Save messages as JSON</small></span></button>
        <button data-chat-action="import">${iconSvg("upload")}<span><b>Import chat</b><small>Load a text or ClawLink JSON export locally</small></span></button>
        <button data-chat-action="mute">${iconSvg("moon")}<span><b>${muted ? "Unmute chat" : "Mute chat"}</b><small>Save this preference in ClawLink</small></span></button>
        <button data-chat-action="pin">${iconSvg("check")}<span><b>${chat.pinned ? "Unpin chat" : "Pin chat"}</b><small>Keep this conversation at the top</small></span></button>
        <button data-chat-action="block">${iconSvg("shield")}<span><b>Block contact in WhatsApp</b><small>Open WhatsApp to complete its native block action</small></span></button>
        <button data-chat-action="ai">${iconSvg("sparkles")}<span><b>AI automation rules</b><small>Configure replies for this conversation</small></span></button>
      </div>`);
    $$('[data-chat-action]').forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.chatAction; closeModal();
      if (action === "export-txt") exportChat(chat, "txt");
      else if (action === "export-json") exportChat(chat, "json");
      else if (action === "import") openChatImport(chat);
      else if (action === "mute" || action === "pin") {
        chat[action === "mute" ? "muted" : "pinned"] = !chat[action === "mute" ? "muted" : "pinned"];
        nativeCall("updateChatMeta", chat.id, JSON.stringify({ [action === "mute" ? "muted" : "pinned"]: chat[action === "mute" ? "muted" : "pinned"] }));
        renderChats(); if (state.selectedId === chat.id) renderConversation();
        toast(action === "mute" ? (chat.muted ? "Chat marked as muted in ClawLink." : "Chat unmuted in ClawLink.") : (chat.pinned ? "Chat pinned." : "Chat unpinned."));
      } else if (action === "block") {
        confirmModal({ title: "Block in WhatsApp", body: "ClawLink cannot silently change WhatsApp's native block list. Open this conversation in WhatsApp, then use its contact or group menu to block or report it.", confirmLabel: "Open WhatsApp", danger: false, onConfirm: () => openLive(chat.id) });
      } else if (action === "ai") openChatRules(chat);
    }));
  }

  function openChatImport(chat) {
    openModal(`<div class="modal-header"><div><h2>Import chat</h2><p>Import a ClawLink JSON export or a plain-text chat transcript. Nothing will be sent to WhatsApp.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="field"><label for="chat-import-file">Chat file</label><input id="chat-import-file" type="file" accept=".json,.txt,text/plain,application/json"></div><div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="chat-import-confirm">Import locally</button></div>`);
    $("#chat-import-confirm").addEventListener("click", async () => {
      const file = $("#chat-import-file")?.files?.[0]; if (!file) { toast("Choose a chat file first.", "error"); return; }
      if (file.size > 8 * 1024 * 1024) { toast("Choose a file smaller than 8 MB.", "error"); return; }
      try {
        const raw = await file.text(); let imported = [];
        if (file.name.toLowerCase().endsWith(".json")) {
          const parsed = JSON.parse(raw);
          if (parsed.format !== "clawlink-chat-export" || !Array.isArray(parsed.messages)) throw new Error("Unsupported JSON export.");
          imported = parsed.messages;
        } else {
          imported = raw.split(/\r?\n/).filter(Boolean).map((line, index) => ({ id: `import-${uid()}-${index}`, body: line, sender: "Imported", timestamp: Date.now() + index, fromMe: false, type: "chat", imported: true }));
        }
        const key = `clawlink-imported-messages:${chat.id}`;
        const existing = parseJson(localStorage.getItem(key), []);
        const merged = [...existing, ...imported].slice(-5000);
        localStorage.setItem(key, JSON.stringify(merged));
        state.messages[chat.id] = [...(state.messages[chat.id] || []), ...imported];
        closeModal(); if (state.selectedId === chat.id) renderConversation();
        toast(`${imported.length} imported messages added locally. They were not sent.`);
      } catch (error) { toast(error.message || "Could not import this file.", "error"); }
    });
  }

  function openTopMenu() {
    openModal(`<div class="modal-header"><div><h2>More options</h2><p>ClawLink</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="overflow-menu-list">
      <button data-top-action="export-all">${iconSvg("download")}<span><b>Export all chats</b><small>Download your locally synced conversations</small></span></button>
      <button data-top-action="refresh">${iconSvg("refresh")}<span><b>Refresh chats</b><small>Reload local WhatsApp sync data</small></span></button>
      <button data-top-action="whatsapp">${iconSvg("whatsapp")}<span><b>Open WhatsApp</b><small>Open the linked WhatsApp client</small></span></button>
      <button data-top-action="settings">${iconSvg("settings")}<span><b>Settings</b><small>Manage ClawLink preferences</small></span></button>
    </div><div class="menu-usage-footer"><span>Time spent in ClawLink today</span><strong class="usage-timer" id="usage-timer">00:00</strong></div>`);
    usageTimer.render();
    $$('[data-top-action]').forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.topAction; closeModal();
      if (action === "export-all") {
        const chats = state.chats.map(chatExportPayload);
        const saved = downloadText("clawlink-all-chats.json", JSON.stringify({ format: "clawlink-all-chats", version: 1, exportedAt: new Date().toISOString(), chats }, null, 2), "application/json");
        if (!bridge && saved) toast("Your browser download should now be available.");
      }
      else if (action === "refresh") { loadSnapshot(); renderChats(); toast("Chats refreshed."); }
      else if (action === "whatsapp") openLive("");
      else if (action === "settings") switchPage("settings");
    }));
  }

  function openCreateListModal() {
    const options = state.chats.map((chat) => `<label class="list-contact-option"><input type="checkbox" value="${esc(chat.id)}"><span>${esc(chat.name)}</span><small>${chat.isGroup ? "Group" : "Contact"}</small></label>`).join("");
    openModal(`<div class="modal-header"><div><h2>Create a list</h2><p>Choose contacts and groups to keep together.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="field"><label for="custom-list-name">List name</label><input id="custom-list-name" maxlength="28" placeholder="e.g. Work, Family, Project team"></div><div class="list-contact-picker">${options || "<p>No chats available yet.</p>"}</div><div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="save-custom-list">Create list</button></div>`);
    $("#save-custom-list").addEventListener("click", () => { const name = $("#custom-list-name").value.trim(); const chatIds = $$(".list-contact-option input:checked").map((input) => input.value); if (!name) { toast("Enter a list name.", "error"); return; } if (!chatIds.length) { toast("Select at least one contact or group.", "error"); return; } const item = { id: uid(), name, chatIds }; state.customLists.push(item); localStorage.setItem("clawlink-custom-lists", JSON.stringify(state.customLists)); state.filter = `list:${item.id}`; closeModal(); renderChats(); toast("List created."); });
  }

  function openModal(content) {
    state.lastFocus = document.activeElement;
    const root = $("#modal-root");
    root.innerHTML = `<div class="modal-backdrop"><section class="modal" role="dialog" aria-modal="true">${content}</section></div>`;
    hydrateIcons(root);
    $$("[data-modal-close]", root).forEach((button) => button.addEventListener("click", closeModal));
    const backdrop = $(".modal-backdrop", root);
    backdrop.addEventListener("mousedown", (event) => { if (event.target === backdrop) closeModal(); });
    setTimeout(() => $(".modal button, .modal input, .modal textarea")?.focus(), 40);
  }

  function closeModal() {
    $("#modal-root").innerHTML = "";
    if (state.lastFocus && typeof state.lastFocus.focus === "function") state.lastFocus.focus();
    state.lastFocus = null;
  }

  function confirmModal({ title, body, confirmLabel, onConfirm, danger = true }) {
    openModal(`<div class="modal-header"><div><h2>${esc(title)}</h2><p>${esc(body)}</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button ${danger ? "danger-secondary" : "primary"}" id="modal-confirm">${esc(confirmLabel)}</button></div>`);
    $("#modal-confirm").addEventListener("click", () => { closeModal(); onConfirm(); });
  }

  function openLive(chatId = "") {
    if (bridge) {
      nativeCall("openWhatsApp", chatId);
    } else {
      toast("Preview only: in the Android app this opens the real WhatsApp Web client.");
    }
  }

  function requestAssistantSummary() {
    if (!state.selectedId) {
      toast("Choose a conversation first, then ask for its summary.");
      navigate("chats");
      return;
    }
    const chat = state.chats.find((item) => item.id === state.selectedId);
    if (!chat) return;
    state.assistantLoading = true;
    const requestId = uid();
    if (bridge) nativeCall("generate", chat.id, "summary", requestId);
    else setTimeout(() => window.ClawLinkApp.onNativeEvent("aiResult", {
      requestId, chatId: chat.id, kind: "summary",
      text: "Maya shared the finished landing page and wants to review it at 4 PM. You agreed to check the onboarding section first. The only next step is the walkthrough.",
    }), 700);
  }

  function previewSound(kind) {
    if (bridge) nativeCall("previewSound", kind);
    else playPreviewSound(kind);
  }

  function playPreviewSound(kind) {
    const audio = kind === "sent" ? $("#sent-audio") : $("#incoming-audio");
    if (audio) {
      audio.currentTime = 0;
      audio.play().catch(() => {});
    }
  }

  function toast(message, type = "default") {
    const region = $("#toast-region");
    if (!region) return;
    const element = document.createElement("div");
    element.className = `toast ${type === "error" ? "error" : ""}`;
    element.innerHTML = `${iconSvg(type === "error" ? "info" : "check")}<span>${esc(message)}</span>`;
    region.appendChild(element);
    setTimeout(() => {
      element.style.opacity = "0";
      element.style.transform = "translateY(6px)";
      setTimeout(() => element.remove(), 180);
    }, 3900);
  }

  function onNativeEvent(type, payload = {}) {
    if (!payload || typeof payload !== "object") payload = {};
    switch (type) {
      case "typing":
        state.typing[payload.chatId] = Boolean(payload.typing || payload.recording);
        const isVisibleChatTyping = payload.chatId === state.selectedId && $("#page-chats")?.classList.contains("chat-open") && !$("#page-chats")?.hidden;
        if (isVisibleChatTyping && state.typing[payload.chatId]) startAssistantTypingSound();
        else if (!isVisibleChatTyping || !state.typing[payload.chatId]) stopAssistantTypingSound();
        // Typing updates arrive frequently. Update only the indicator instead of
        // replacing the entire conversation DOM (which causes visible blinking,
        // loses transient input state, and repeatedly reapplies the wallpaper).
        if (payload.chatId === state.selectedId) {
          const scroll = $("#message-scroll");
          let indicator = scroll?.querySelector(".typing-indicator");
          if (state.typing[payload.chatId] && scroll && !indicator) {
            indicator = document.createElement("div");
            indicator.className = "typing-indicator";
            indicator.setAttribute("aria-live", "polite");
            indicator.innerHTML = '<span class="typing-bubble"><i></i><i></i><i></i></span><span>typing…</span>';
            scroll.appendChild(indicator);
            if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 96) scroll.scrollTop = scroll.scrollHeight;
          } else if (!state.typing[payload.chatId]) indicator?.remove();
        }
        break;
      case "state":
        state.connection = { ...state.connection, ...payload };
        renderHeaderStatus();
        renderConnectionPage();
        break;
      case "chatAvatar": {
        const chat = state.chats.find((item) => item.id === payload.chatId);
        if (chat && payload.avatarData) {
          chat.avatarData = payload.avatarData;
          document.querySelectorAll(".avatar[data-chat-avatar]").forEach((node) => {
            if (node.dataset.chatAvatar !== chat.id) return;
            let photo = node.querySelector(".avatar-photo");
            if (!photo) {
              photo = document.createElement("img");
              photo.className = "avatar-photo";
              photo.alt = "";
              photo.loading = "lazy";
              photo.decoding = "async";
              photo.onerror = () => { photo.style.display = "none"; };
              node.appendChild(photo);
            }
            photo.src = payload.avatarData;
            photo.style.display = "block";
          });
        }
        break;
      }
      case "senderAvatar": {
        const avatar = senderAvatarUrl(payload.avatarData);
        const senderId = payload.senderId;
        if (!avatar || !senderId) break;
        let touchedSelected = false;
        for (const [chatId, list] of Object.entries(state.messages || {})) {
          if (!Array.isArray(list)) continue;
          for (const message of list) {
            if (message && message.senderId === senderId) {
              message.senderAvatar = avatar;
              if (chatId === state.selectedId) touchedSelected = true;
            }
          }
        }
        if (touchedSelected) updateVisibleConversationMessages();
        break;
      }
      case "chats": {
        // Chat-list syncs can arrive while the user is typing. Refresh only the
        // list; rebuilding the conversation replaces its textarea and loses input.
        loadSnapshot();
        if (state.selectedId && !state.chats.some((chat) => chat.id === state.selectedId)) {
          state.selectedId = null;
          renderConversation();
        }
        renderChats();
        updateUnread();
        break;
      }
      case "message":
        if (payload.chatId === state.selectedId) loadMessages(state.selectedId);
        loadSnapshot();
        renderChats();
        updateVisibleConversationMessages();
        break;
      case "messages":
        if (payload.chatId === state.selectedId) {
          loadMessages(payload.chatId);
          updateVisibleConversationMessages();
        }
        loadSnapshot();
        renderChats();
        break;
      case "sent":
        loadSnapshot();
        if (payload.chatId === state.selectedId) loadMessages(payload.chatId);
        renderChats();
        updateVisibleConversationMessages();
        break;
      case "sendError":
        toast(payload.error || "WhatsApp could not send the message.", "error");
        if (payload.chatId === state.selectedId) loadMessages(payload.chatId);
        updateVisibleConversationMessages();
        break;
      case "exportResult":
        if (payload.ok) toast(payload.message || "Export saved successfully.");
        else if (!payload.cancelled) toast(payload.message || "Export could not be saved.", "error");
        break;
      case "archiveStatus":
        populateArchiveSettings();
        break;
      case "settings":
        state.settings = { ...state.settings, ...payload };
        if (typeof renderGlobalAiControl === "function") renderGlobalAiControl();
        applyAppearance();
        applySettingsToForm();
        break;
      case "aiResult":
        finishChatAi();
        state.assistantLoading = false;
        if (payload.kind === "assistant") { stopAssistantTypingSound(); if (!payload.error) playAssistantSample("reply"); }
        if (payload.kind === "assistant") {
          if (payload.error) toast(payload.error, "error");
          loadSnapshot();
          renderAssistant();
          setAssistantOrbState(payload.error ? "idle" : "responding", payload.error ? "Ready when you are" : "Response received");
        } else if (payload.kind === "test") {
          applyTestResult(payload);
        } else if (payload.error) {
          toast(payload.error, "error");
        } else if (payload.kind === "summary") {
          openTextModal("Conversation summary", payload.text || "", { subtitle: state.chats.find((chat) => chat.id === payload.chatId)?.name });
        } else {
          openTextModal("A reply, ready when you are", payload.text || "", { useDraft: true, chatId: payload.chatId });
        }
        break;
      case "testResult":
        applyTestResult(payload);
        break;
      case "assistant":
        // The user message is already rendered optimistically by askAssistant().
        // Re-reading the whole snapshot here caused a redundant repaint/flicker.
        break;
      case "chatOpened":
        if (!payload.opened) toast("WhatsApp opened. Use its search box if the conversation did not appear automatically.");
        break;
      case "activity":
        if (payload.message) toast(payload.message, payload.level === "warning" ? "error" : "default");
        break;
      case "assistantCleared":
        state.assistant = [];
        renderAssistant();
        break;
      case "rules":
      case "quickReplies":
      case "scheduled":
        loadSnapshot();
        renderAutomationLists();
        break;
    }
  }

  function applyTestResult(payload) {
    const button = $("#test-provider");
    if (button) button.disabled = false;
    const box = $("#provider-result");
    if (!box) return;
    box.hidden = false;
    if (payload.error) {
      box.className = "inline-result error";
      box.textContent = payload.error;
    } else {
      box.className = "inline-result success";
      box.textContent = "Connection works. The AI provider responded successfully.";
    }
  }

  function handleBack() {
    if ($("#modal-root").children.length) { closeModal(); return true; }
    if (!$("#page-chats").hidden && $("#page-chats").classList.contains("chat-open") && innerWidth <= 760) {
      closeConversation();
      return true;
    }
    if (state.page !== "chats") { navigate("chats"); return true; }
    return false;
  }

  function setupEvents() {
    document.addEventListener("click", (event) => {
      const pageLink = event.target.closest("[data-page-link]");
      if (pageLink) {
        event.preventDefault();
        navigate(pageLink.dataset.pageLink);
      }
    });
    $$(".filter-chip:not(.filter-add)").forEach((button) => button.addEventListener("click", () => {
      state.filter = button.dataset.filter;
      $$(".filter-chip").forEach((item) => item.classList.toggle("active", item === button));
      renderChats();
    }));
    $("#new-chat-button").addEventListener("click", () => openLive(""));
    // Both mobile and desktop overflow controls must open the shared top menu.
    $("#mobile-overflow-button")?.addEventListener("click", openTopMenu);
    $("#top-overflow-button")?.addEventListener("click", openTopMenu);
    $("#create-list-button").addEventListener("click", openCreateListModal);
    $("#connection-pill").addEventListener("click", () => navigate("whatsapp"));
    $("#open-live").addEventListener("click", () => openLive(""));
    $("#pairing-open").addEventListener("click", () => openLive(""));
    $("#reconnect").addEventListener("click", () => {
      if (bridge) nativeCall("reconnect");
      else toast("Preview: the real Android app would reconnect now.");
    });
    $$("[data-live-capability]").forEach((button) => button.addEventListener("click", () => openLive("")));
    $("#unlink-button").addEventListener("click", () => confirmModal({
      title: "Unlink this WhatsApp session?",
      body: "The next live screen will ask you to scan a QR code. Your ClawLink settings and local message history are not removed.",
      confirmLabel: "Unlink session",
      onConfirm: () => {
        nativeCall("logout");
        if (!bridge) {
          state.connection = { ...state.connection, connection: "LOGGED_OUT", detail: "Scan the QR code to link WhatsApp", hasSession: false, lastConnectedAt: 0 };
          renderHeaderStatus(); renderConnectionPage();
        }
        openLive("");
      },
    }));

    $("#add-rule").addEventListener("click", () => openRuleEditor());
    $("#add-quick-reply").addEventListener("click", () => openQuickReplyEditor());
    $("#add-scheduled").addEventListener("click", openScheduledEditor);
    $("#default-avatar-file")?.addEventListener("change", async event => {
      const file = event.target.files?.[0]; event.target.value = "";
      if (!file) return;
      try { const data = await imageAsProfileData(file); updateSettings({ defaultAvatar: data }); toast("Default profile picture saved."); }
      catch (error) { toast(error.message || "Image could not be selected.", "error"); }
    });
    $("#reset-default-avatar")?.addEventListener("click", () => { updateSettings({ defaultAvatar: "" }); toast("ClawLink default profile picture restored."); });
    $$("[data-profile-template]").forEach(button => button.addEventListener("click", () => {
      updateSettings({ defaultAvatar: `template:${button.dataset.profileTemplate}` });
      toast("Template profile picture selected.");
    }));
    bindArchiveSettings();
    $("#open-background-settings")?.addEventListener("click", () => openBackgroundCustomizer("home"));
    $$("[data-settings-tab]").forEach((button) => button.addEventListener("click", () => {
      $$("[data-settings-tab]").forEach((item) => item.classList.toggle("active", item === button));
      $$("[data-settings-panel]").forEach((panel) => {
        const active = panel.dataset.settingsPanel === button.dataset.settingsTab;
        panel.classList.toggle("active", active);
        panel.hidden = !active;
      });
    }));
    $$("[data-setting]").forEach((input) => {
      input.addEventListener("change", () => collectSetting(input));
      if (input.type === "range") {
        input.addEventListener("input", () => {
          $("#temperature-value").textContent = Number(input.value).toFixed(1);
        });
        input.addEventListener("change", () => collectSetting(input));
      }
    });
    $$("[data-theme-choice]").forEach((button) => button.addEventListener("click", () => updateSettings({ theme: button.dataset.themeChoice })));
    $$("[data-accent-choice]").forEach((button) => button.addEventListener("click", () => updateSettings({ accent: button.dataset.accentChoice })));
    $("#manage-chat-rules").addEventListener("click", () => {
      navigate("chats");
      toast("Open a conversation and use its AI button to set a per-chat rule.");
    });
    $("#toggle-key").addEventListener("click", () => {
      const input = $("#api-key");
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      $("#toggle-key").innerHTML = iconSvg(showing ? "eye" : "x");
      $("#toggle-key").dataset.iconReady = "true";
      $("#toggle-key").setAttribute("aria-label", showing ? "Show API key" : "Hide API key");
    });
    $("#save-provider").addEventListener("click", saveProvider);
    $("#test-provider").addEventListener("click", connectProvider);
    $("#provider-choice").addEventListener("change", providerChanged);
    $$("[data-sound-preview]").forEach((button) => button.addEventListener("click", () => previewSound(button.dataset.soundPreview)));
    $("#clear-history").addEventListener("click", () => confirmModal({
      title: "Clear local message history?",
      body: "This removes messages and assistant history stored by ClawLink. WhatsApp itself is not changed and nothing is sent.",
      confirmLabel: "Clear history",
      onConfirm: () => {
        nativeCall("clearHistory");
        if (!bridge) {
          state.messages = {};
          state.assistant = [];
          state.chats.forEach((chat) => { chat.lastMessage = ""; chat.timestamp = 0; chat.unread = 0; });
        }
        state.assistant = [];
        renderChats(); renderConversation(); renderAssistant(); updateUnread();
        toast("Local ClawLink history cleared.");
      },
    }));
    $("#assistant-content")?.addEventListener("click", async event => {
      const messageButton = event.target.closest("[data-copy-assistant]");
      const codeButton = event.target.closest("[data-copy-code]");
      if (!messageButton && !codeButton) return;
      const text = messageButton ? messageButton.dataset.copyAssistant : codeButton.closest("pre")?.querySelector("code")?.textContent || "";
      try { await navigator.clipboard.writeText(text); toast("Copied to clipboard."); }
      catch (_) { toast("Clipboard access is unavailable.", "error"); }
    });
    const aiControlButton = $("#assistant-control-button");
    const aiControlMenu = $("#assistant-control-menu");
    const globalAiToggle = $("#assistant-global-enabled");
    function renderGlobalAiControl() {
      const enabled = state.settings.aiEnabled !== false;
      if (globalAiToggle) globalAiToggle.checked = enabled;
      const status = $("#assistant-global-status");
      if (status) status.textContent = enabled ? "AI is active" : "All AI activity is paused";
      aiControlMenu?.classList.toggle("is-paused", !enabled);
    }
    renderGlobalAiControl();
    aiControlButton?.addEventListener("click", () => {
      const open = aiControlMenu?.hidden;
      if (aiControlMenu) aiControlMenu.hidden = !open;
      aiControlButton.setAttribute("aria-expanded", String(Boolean(open)));
      renderGlobalAiControl();
    });
    aiControlMenu?.querySelector("[data-open-settings]")?.addEventListener("click", () => {
      aiControlMenu.hidden = true;
      aiControlButton?.setAttribute("aria-expanded", "false");
      navigate("settings");
      document.querySelector('[data-settings-tab="automation"]')?.click();
    });
    globalAiToggle?.addEventListener("change", () => {
      const enabled = globalAiToggle.checked;
      const result = parseJson(nativeCall("saveSettings", JSON.stringify({ aiEnabled: enabled })), null);
      if (bridge && (!result?.ok || !result.settings)) {
        globalAiToggle.checked = !enabled;
        toast("Could not update the global AI switch.", "error");
        return;
      }
      state.settings = { ...state.settings, aiEnabled: enabled, ...(result?.settings || {}) };
      renderGlobalAiControl();
      toast(enabled ? "AI activity resumed." : "All AI activity paused.");
    });
    document.addEventListener("click", event => {
      if (aiControlMenu && !aiControlMenu.hidden && !event.target.closest("#assistant-control-menu, #assistant-control-button")) {
        aiControlMenu.hidden = true; aiControlButton?.setAttribute("aria-expanded", "false");
      }
    });
    $("#assistant-form").addEventListener("submit", (event) => {
      event.preventDefault();
      askAssistant($("#assistant-input").value);
    });
    $("#assistant-attach")?.addEventListener("click", () => $("#assistant-file")?.click());
    $("#assistant-image")?.addEventListener("click", () => $("#assistant-image-file")?.click());
    $("#assistant-file")?.addEventListener("change", event => { addAssistantFiles(event.target.files); event.target.value = ""; });
    $("#assistant-image-file")?.addEventListener("change", event => { addAssistantFiles(event.target.files); event.target.value = ""; });
    $("#assistant-attachments")?.addEventListener("click", event => {
      const button = event.target.closest("[data-remove-assistant-file]");
      if (!button) return;
      assistantAttachments.splice(Number(button.dataset.removeAssistantFile), 1);
      renderAssistantAttachments(); syncAssistantComposer();
    });
    $("#assistant-prompts")?.addEventListener("click", event => {
      const button = event.currentTarget;
      const suggestions = $("#assistant-suggestions");
      const expanded = button.getAttribute("aria-expanded") !== "false";
      button.setAttribute("aria-expanded", String(!expanded));
      if (suggestions) suggestions.hidden = expanded;
    });
    $("#assistant-input").addEventListener("input", event => {
      playAssistantKey();
      event.target.style.height = "auto";
      const maxHeight = Math.round(window.innerHeight * 0.38);
      event.target.style.height = `${Math.min(event.target.scrollHeight, maxHeight)}px`;
      event.target.style.overflowY = event.target.scrollHeight > maxHeight ? "auto" : "hidden";
      setAssistantOrbState(event.target.value.trim() ? "listening" : "idle");
      syncAssistantComposer();
    });
    let assistantRecorder = null, assistantChunks = [];
    $("#assistant-mic")?.addEventListener("click", async () => {
      if (assistantRecorder?.state === "recording") { assistantRecorder.stop(); return; }
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { toast("Voice recording is not supported on this device.", "error"); return; }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({audio:true});
        const mime = ["audio/webm;codecs=opus","audio/webm","audio/mp4"].find(type => MediaRecorder.isTypeSupported(type));
        assistantRecorder = new MediaRecorder(stream, mime ? {mimeType:mime} : undefined); assistantChunks = [];
        assistantRecorder.ondataavailable = event => { if (event.data?.size) assistantChunks.push(event.data); };
        assistantRecorder.onstop = () => {
          stream.getTracks().forEach(track => track.stop());
          const blob = new Blob(assistantChunks, {type:assistantRecorder.mimeType || "audio/webm"});
          const file = new File([blob], "voice-note.webm", {type:blob.type}); addAssistantFiles([file]);
        };
        assistantRecorder.start(); $("#assistant-mic").classList.add("recording"); toast("Recording voice note. Tap the microphone again to finish.");
      } catch (_) { toast("Microphone permission was not granted.", "error"); }
    });
    syncAssistantComposer();
    $("#assistant-input").addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        $("#assistant-form").requestSubmit();
      }
    });
    $$("#assistant-suggestions button").forEach((button) => button.addEventListener("click", () => {
      if (button.dataset.action === "summarize-selected") requestAssistantSummary();
      else if (button.dataset.prompt) askAssistant(button.dataset.prompt);
    }));
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && $("#modal-root").children.length) { closeModal(); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigate("chats");
      }
    });
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener?.("change", applyAppearance);
  }

  const usageTimer = (() => {
    const key = "clawlink-usage-today";
    let day = "";
    let accumulated = 0;
    let startedAt = 0;
    let active = !document.hidden;
    const dayKey = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`; };
    const load = () => {
      const today = dayKey();
      if (today !== day) {
        day = today;
        try { const saved = JSON.parse(localStorage.getItem(key) || "{}"); accumulated = saved.day === today ? Math.max(0, Number(saved.ms) || 0) : 0; } catch (_) { accumulated = 0; }
        if (active) startedAt = Date.now();
      }
    };
    const save = () => { load(); const current = accumulated + (active && startedAt ? Math.max(0, Date.now() - startedAt) : 0); try { localStorage.setItem(key, JSON.stringify({day, ms: current})); } catch (_) {} };
    const format = (ms) => { const sec = Math.floor(ms / 1000); const h = Math.floor(sec / 3600); const m = Math.floor((sec % 3600) / 60); const s = sec % 60; return h ? `${String(h).padStart(2,"0")}:${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}` : `${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`; };
    const render = () => { load(); const el = $("#usage-timer"); if (el) { const total = accumulated + (active && startedAt ? Math.max(0, Date.now() - startedAt) : 0); el.textContent = format(total); el.setAttribute("aria-label", `Time spent in ClawLink today: ${format(total)}`); } };
    const setActive = (next) => {
      load();
      if (active === next) { if (next && !startedAt) startedAt = Date.now(); return; }
      if (active && startedAt) accumulated += Math.max(0, Date.now() - startedAt);
      startedAt = next ? Date.now() : 0;
      active = next;
      save(); render();
    };
    if (active) startedAt = Date.now();
    document.addEventListener("visibilitychange", () => setActive(!document.hidden));
    setInterval(() => { render(); save(); }, 1000);
    return { setActive, render };
  })();

  function initialise() {
    hydrateIcons();
    loadSnapshot();
    applyAppearance();
    applySettingsToForm();
    renderHeaderStatus();
    renderChats();
    renderConversation();
    renderConnectionPage();
    renderAssistant();
    updateUnread();
    setupEvents();
    void ensureDefaultWallpaper();
    establishPreviewNotice();
    if (state.preview) {
      $("#save-provider").title = "Preview: settings use local browser memory";
    }
  }

  function establishPreviewNotice() {
    if (!state.preview) return;
    const heading = document.querySelector(".heading-row h1");
    if (heading) {
      const badge = document.createElement("span");
      badge.className = "demo-badge";
      badge.textContent = "Demo";
      badge.title = "Browser preview with sample conversations. Install the Android app to link WhatsApp.";
      heading.after(badge);
    }
    $$("[data-setting]").forEach((input) => input.addEventListener("change", () => {
      if (["baseUrl", "model", "systemPrompt"].includes(input.dataset.setting)) {
        localStorage.setItem("clawlink-preview-settings", JSON.stringify(state.settings));
      }
    }));
  }

  window.ClawLinkApp = {
    onNativeEvent,
    handleBack,
    setSystemInsets,
    refreshAppearance: applyAppearance,
    setUsageActive: (active) => usageTimer.setActive(Boolean(active)),
  };
  initialise();
})();
