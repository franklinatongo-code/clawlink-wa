(() => {
  "use strict";

  const bridge = window.ClawLink || null;
  const MOBILE_LAYOUT_QUERY = "(max-width:760px), (hover:none) and (pointer:coarse), (max-width:1000px) and (max-height:500px) and (orientation:landscape)";
  // Clawlink is distributed as a native Android app; always use the phone layout in its WebView.
  const isMobileLayout = () => true;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  // The single bottom slot keeps its primary-navigation markup so composer
  // modes (chat and Assistant) can hand the dock back without losing tabs.
  const bottomNavTemplate = $(".bottom-nav")?.innerHTML || "";

  function homeAssistantComposer() {
    const page = $("#page-assistant");
    const form = $("#assistant-form");
    const tray = $("#assistant-attachments");
    if (form && page && form.parentElement !== page) page.appendChild(form);
    if (tray && page && tray.parentElement !== page && form) page.insertBefore(tray, form);
    if (form) form.hidden = true;
  }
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
    volume: '<path d="M4 10v4h4l5 4V6l-5 4H4Z"/><path d="M17 9a5 5 0 0 1 0 6M19.5 6.5a9 9 0 0 1 0 11"/>',
    radio: '<circle cx="12" cy="12" r="2"/><path d="M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8M2.8 2.8a13 13 0 0 0 0 18.4M21.2 2.8a13 13 0 0 1 0 18.4"/>',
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
    "play-solid": '<path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l11-6.8a.8.8 0 0 0 0-1.4l-11-6.8A.8.8 0 0 0 8 5.2Z" fill="currentColor" stroke="none"/>',
    pause: '<rect x="6.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" stroke="none"/><rect x="13.5" y="5" width="4" height="14" rx="1.4" fill="currentColor" stroke="none"/>',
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
    reply: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 6 6v4"/>',
  };

  const iconSvg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.info}</svg>`;
  const assistantAudio = { key: [], send: null, reply: null, loop: null, lastKeyAt: 0 };
  const assistantAttachments = [];
  let pendingAssistantRequest = null;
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
      backgroundSync: true, wakeLock: true, messageSound: true, sentSound: false, vibration: true, alwaysReadAllMessages: true, audioReadDisabledChats: [], audioReadEnabledChats: [],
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
    selectedChatIds: [],
    query: "",
    selectedId: bridge ? null : "maya@c.us",
    // Paint the last known real chat list immediately while native storage refreshes.
    chats: parseJson(localStorage.getItem("clawlink-chat-list-cache-v1"), []).map(chat => ({
      ...chat,
      isChannel: Boolean(chat.isChannel || chat.type === "channel" || String(chat.id || "").endsWith("@newsletter")),
    })),
    messages: {},
    typing: {},
    typingStartedAt: {},
    typingExpiryTimers: {},
    typingDurationByMessage: parseJson(localStorage.getItem("clawlink-typing-durations-v1"), {}),
    pendingTypingDuration: {},
    assistant: [],
    rules: [],
    quickReplies: [],
    scheduled: [],
    wallpaperData: "",
    wallpaperAsset: localStorage.getItem("clawlink-global-chat-wallpaper") || Object.values(parseJson(localStorage.getItem("clawlink-chat-wallpapers"), {}))[0] || "default-chat.jpg",
    wallpapersByChat: parseJson(localStorage.getItem("clawlink-chat-wallpapers"), {}),
    wallpaperLoaded: false,
    settings: {},
    connection: {},
    stats: { unread: 0, selectedChats: 0 },
    version: "2.0.0",
    preview: !bridge,
    composerDrafts: {},
    replyTo: null,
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
      // Keep a lightweight copy of real conversations so the next launch can
      // paint the actual list immediately, then reconcile it with native storage.
      try {
        const cache = state.chats.map(({ id, name, isGroup, isChannel, type, lastMessage, timestamp, unread, aiMode, pinned, muted }) =>
          ({ id, name, isGroup, isChannel, type, lastMessage, timestamp, unread, aiMode, pinned, muted }));
        localStorage.setItem("clawlink-chat-list-cache-v1", JSON.stringify(cache));
      } catch (_) {}
      state.settings = data.settings || state.settings;
      state.selectedChatIds = Array.isArray(data.selectedChatIds) ? data.selectedChatIds : [];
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

  let keyboardClosedViewportHeight = Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight);
  let reportedKeyboardInset = 0;

  function applyKeyboardInset() {
    const currentHeight = Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight);
    const viewportAlreadyResized = reportedKeyboardInset > 0 && keyboardClosedViewportHeight - currentHeight > 100;
    const effectiveInset = viewportAlreadyResized ? 0 : reportedKeyboardInset;
    document.documentElement.style.setProperty("--android-keyboard-inset", `${effectiveInset}px`);
  }

  window.addEventListener("resize", () => {
    if (!reportedKeyboardInset) {
      keyboardClosedViewportHeight = Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight);
    } else {
      applyKeyboardInset();
    }
  }, { passive: true });

  window.visualViewport?.addEventListener("resize", applyKeyboardInset, { passive: true });

  function setSystemInsets(top, bottom, keyboard) {
    const style = document.documentElement.style;
    reportedKeyboardInset = Math.max(0, Number(keyboard) || 0);
    if (!reportedKeyboardInset) {
      keyboardClosedViewportHeight = Math.min(window.innerHeight, window.visualViewport?.height || window.innerHeight);
    }
    style.setProperty("--android-status-inset", `${Math.max(0, Number(top) || 0)}px`);
    style.setProperty("--android-nav-inset", `${Math.max(0, Number(bottom) || 0)}px`);
    applyKeyboardInset();
    document.documentElement.dataset.keyboardOpen = reportedKeyboardInset > 0 ? "true" : "false";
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

  function defaultAvatarSource(kind = "contact") {
    const key = kind === "group" ? "groupDefaultAvatar" : kind === "channel" ? "channelDefaultAvatar" : "defaultAvatar";
    const selected = String(state.settings[key] || "");
    if (/^data:image\/(?:jpeg|png|webp);base64,/i.test(selected)) return selected;
    if (selected.startsWith("template:")) return `profile-templates/${encodeURIComponent(selected.slice(9))}`;
    if (!selected && kind === "group") return "profile-defaults/Group.jpeg";
    if (!selected && kind === "channel") return "profile-defaults/Channel.jpeg";
    return "profile-default.jpg";
  }

  function avatar(chat, extra = "") {
    const kind = chat.isChannel || chat.type === "channel" || String(chat.id || "").endsWith("@newsletter") ? "channel" : chat.isGroup ? "group" : "contact";
    const fallback = `<img class="avatar-placeholder" src="${esc(defaultAvatarSource(kind))}" alt="" loading="lazy" decoding="async">`;
    const picture = chat.avatarData ? `<img class="avatar-photo" src="${esc(chat.avatarData)}" alt="" loading="lazy" decoding="async" onerror="this.remove()">` : "";
    return `<span class="avatar ${kind === "group" ? "group" : ""} ${kind === "channel" ? "channel" : ""} ${extra}" data-chat-avatar="${esc(chat.id)}" style="--avatar:${avatarColor(chat.name)}">${fallback}${picture}</span>`;
  }

  function openChatAvatarModal(chat) {
    if (!chat) return;
    const kind = chat.isChannel || chat.type === "channel" || String(chat.id || "").endsWith("@newsletter") ? "channel" : chat.isGroup ? "group" : "contact";
    const src = chat.avatarData || defaultAvatarSource(kind);
    openModal(`<div class="modal-header"><div><h2>${esc(chat.name || "Profile picture")}</h2><p>${chat.customAvatar ? "Your personal picture is being used." : "WhatsApp's current profile picture is shown automatically when available."}</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="chat-avatar-zoom-wrap"><img class="chat-avatar-zoom" id="chat-avatar-zoom" src="${esc(src)}" alt="${esc(chat.name || "Profile picture")}"></div><div class="modal-actions chat-avatar-modal-actions"><label class="button primary" for="chat-avatar-file">Change image</label><input id="chat-avatar-file" type="file" accept="image/*" hidden>${chat.customAvatar ? `<button class="button danger-secondary" id="chat-avatar-remove" type="button">Remove my image</button>` : ""}</div>`);
    $("#chat-avatar-file")?.addEventListener("change", async event => {
      const file = event.target.files?.[0]; if (!file) return;
      try {
        const data = await imageAsProfileData(file);
        if (!nativeCall("setChatAvatar", chat.id, data)) throw new Error("Could not save this profile picture.");
        chat.avatarData = data; chat.customAvatar = true;
        renderChats(); closeModal();
      } catch (error) { toast(error.message || "Could not save the image.", "error"); }
    });
    $("#chat-avatar-remove")?.addEventListener("click", () => {
      if (!nativeCall("clearChatAvatar", chat.id)) { toast("Could not remove your profile picture.", "error"); return; }
      closeModal(); loadSnapshot();
    });
  }

  function renderProfileSettings() {
    [["contact", "defaultAvatar"], ["group", "groupDefaultAvatar"], ["channel", "channelDefaultAvatar"]].forEach(([kind, key]) => {
      const selected = String(state.settings[key] || "");
      const preview = $(`#${kind === "contact" ? "default" : kind}-avatar-preview`);
      if (preview) preview.src = defaultAvatarSource(kind);
      const label = $(`#${kind === "contact" ? "default" : kind}-avatar-label`);
      if (label) label.textContent = selected.startsWith("data:image/") ? "Custom image" : selected.startsWith("template:") ? `Template ${selected.match(/template-(\d+)/)?.[1] || ""}` : "ClawLink default";
    });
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
      if (state.filter === "leads" && (!chat.leadStatus || chat.leadStatus === "NONE")) return false;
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
    list.classList.remove("is-loading");
    list.removeAttribute("aria-label");
    renderCustomFilters();
    const CHAT_BATCH = 60;
    const viewKey = state.filter + "\u0001" + state.query;
    if (list._clawViewKey !== viewKey) {
      list._clawViewKey = viewKey;
      list._clawRenderLimit = CHAT_BATCH;
    }
    const chats = filteredChats();
    if (!chats.length) {
      list._clawRows = new Map();
      list.dataset.clawRenderKey = "";
      const message = state.query ? "No conversations match that search." : state.chats.length ? "Nothing in this filter right now." : "No conversations yet. Link WhatsApp and your chats will appear here.";
      list.innerHTML = `<div class="empty-list"><span data-icon="chat"></span><b>Quiet in here</b><p>${esc(message)}</p></div>`;
      hydrateIcons(list);
      return;
    }
    const renderLimit = Math.max(CHAT_BATCH, Number(list._clawRenderLimit) || CHAT_BATCH);
    const shownChats = chats.length > renderLimit ? chats.slice(0, renderLimit) : chats;
    // Keyed DOM diff: only changed rows are rebuilt, so incoming messages no
    // longer re-parse every avatar and row in the whole conversation list.
    const existing = list._clawRows instanceof Map
      ? list._clawRows
      : new Map(Array.from(list.querySelectorAll(":scope > .chat-row")).map(node => [node.dataset.chatId, node]));
    // First-paint skeleton rows and stale empty/load-more placeholders must
    // leave as soon as real rows arrive, otherwise they pile up above the list.
    list.querySelectorAll(":scope > .empty-list, :scope > .chat-skeleton-row, :scope > .chat-load-more-wrap").forEach(node => node.remove());
    const nextRows = new Map();
    const fragment = document.createDocumentFragment();
    for (const chat of shownChats) {
      const last = chat.lastMessage || "No messages yet";
      const time = timeLabel(chat.timestamp);
      const selected = state.selectedId === chat.id;
      const preview = last.length > 72 ? `${last.slice(0, 72)}…` : last;
      const avatarData = chat.avatarData ? String(chat.avatarData) : "";
      const avatarToken = avatarData ? `${avatarData.length}:${avatarData.slice(0, 40)}:${avatarData.slice(-24)}` : "";
      const sig = [chat.id, chat.name, last, chat.timestamp, chat.unread, chat.aiMode, chat.pinned ? 1 : 0, chat.muted ? 1 : 0, chat.isGroup ? 1 : 0, selected ? 1 : 0, avatarToken].join("\u0001");
      let node = existing.get(chat.id);
      if (!node || node._clawSig !== sig) {
        const holder = document.createElement("div");
        holder.innerHTML = `<button class="chat-row ${selected ? "selected" : ""} ${chat.unread ? "unread" : ""}" data-chat-id="${esc(chat.id)}" role="listitem" aria-label="Open conversation with ${esc(chat.name)}">
        ${avatar(chat)}
        <span class="chat-row-main">
          <span class="chat-row-top"><span class="chat-name">${esc(chat.name)}</span><span class="chat-row-tools">${chat.pinned ? `<span class="chat-pinned-mark" title="Pinned" aria-label="Pinned">${iconSvg("pin")}</span>` : ""}${chat.muted ? `<span class="chat-muted-mark" title="Muted">◌</span>` : ""}<span class="chat-time">${esc(time)}</span><span class="chat-row-more" role="button" tabindex="0" data-chat-menu="${esc(chat.id)}" aria-label="More options for ${esc(chat.name)}">${iconSvg("more")}</span></span></span>
          <span class="chat-row-bottom"><span class="chat-preview">${esc(preview)}</span><span class="chat-meta">${chat.aiMode === "ALWAYS" ? `<span class="ai-mini">${iconSvg("sparkles")}AI</span>` : ""}${chat.unread ? `<span class="unread-badge">${chat.unread}</span>` : ""}</span></span>
        </span>
      </button>`;
        const fresh = holder.firstElementChild;
        fresh._clawSig = sig;
        hydrateIcons(fresh);
        node = fresh;
      }
      nextRows.set(chat.id, node);
      fragment.appendChild(node);
    }
    const keepNodes = new Set(nextRows.values());
    Array.from(list.children).forEach(child => {
      if (child.classList?.contains("chat-row") && !keepNodes.has(child)) child.remove();
    });
    list.appendChild(fragment);
    if (shownChats.length < chats.length) {
      const remaining = chats.length - shownChats.length;
      const more = document.createElement("div");
      more.className = "chat-load-more-wrap";
      more.innerHTML = `<button type="button" class="chat-load-more" data-chat-load-more>Load more conversations<small>${remaining} more</small></button>`;
      list.appendChild(more);
    }
    list._clawRows = nextRows;
    list.dataset.clawRenderKey = "keyed";
    if (list.dataset.clawDelegated !== "true") {
      list.dataset.clawDelegated = "true";
      list.addEventListener("click", (event) => {
        const menuButton = event.target.closest("[data-chat-menu]");
        if (menuButton) {
          event.preventDefault(); event.stopPropagation();
          openChatMenu(menuButton.dataset.chatMenu);
          return;
        }
        const avatarNode = event.target.closest(".chat-row .avatar");
        if (avatarNode) {
          event.preventDefault(); event.stopPropagation();
          const chat = state.chats.find(item => item.id === avatarNode.dataset.chatAvatar);
          openChatAvatarModal(chat);
          return;
        }
        const row = event.target.closest(".chat-row");
        if (row) selectChat(row.dataset.chatId);
      });
      list.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        const menuButton = event.target.closest("[data-chat-menu]");
        if (!menuButton) return;
        event.preventDefault(); event.stopPropagation();
        openChatMenu(menuButton.dataset.chatMenu);
      });
      list.addEventListener("click", (event) => {
        const more = event.target.closest("[data-chat-load-more]");
        if (!more) return;
        event.preventDefault(); event.stopPropagation();
        list._clawRenderLimit = (Number(list._clawRenderLimit) || 60) + 60;
        renderChats();
      });
      list.addEventListener("scroll", () => {
        if (list._clawScrollRaf) return;
        list._clawScrollRaf = requestAnimationFrame(() => {
          list._clawScrollRaf = 0;
          if (list.scrollTop + list.clientHeight < list.scrollHeight - 280) return;
          const total = filteredChats().length;
          const current = Number(list._clawRenderLimit) || 60;
          if (current >= total) return;
          list._clawRenderLimit = current + 60;
          renderChats();
        });
      }, { passive: true });
    }
    $$(".connection-pill").forEach((pill) => hydrateIcons(pill));
    const searchFab = $("#home-search-fab");
    const addFab = $("#home-add-contact-fab");
    if (searchFab && searchFab.dataset.clawBound !== "true") {
      searchFab.dataset.clawBound = "true";
      searchFab.addEventListener("click", openConversationSearch);
    }
    if (addFab && addFab.dataset.clawBound !== "true") {
      addFab.dataset.clawBound = "true";
      addFab.addEventListener("click", openAddContact);
    }
  }

  function openAddContact() {
    const countries = [
      ["GH","Ghana","+233"],["NG","Nigeria","+234"],["US","United States","+1"],["GB","United Kingdom","+44"],
      ["CA","Canada","+1"],["ZA","South Africa","+27"],["KE","Kenya","+254"],["UG","Uganda","+256"],
      ["CI","Côte d’Ivoire","+225"],["LR","Liberia","+231"],["SL","Sierra Leone","+232"],["GM","Gambia","+220"],
      ["DE","Germany","+49"],["FR","France","+33"],["IT","Italy","+39"],["ES","Spain","+34"],
      ["IN","India","+91"],["AE","United Arab Emirates","+971"],["SA","Saudi Arabia","+966"],["AU","Australia","+61"],
      ["BR","Brazil","+55"],["CN","China","+86"],["JP","Japan","+81"],["OTHER","Other / enter code",""]
    ];
    openModal('<div class="modal-header"><div><h2>Add contact</h2><p>Save a new contact to your phone.</p></div><button class="icon-button" data-modal-close aria-label="Close">' + iconSvg("x") + '</button></div>' +
      '<div class="field"><label for="new-contact-name">Name</label><input id="new-contact-name" type="text" maxlength="80" autocomplete="name" placeholder="Contact name"></div>' +
      '<div class="field"><label for="new-contact-country">Country</label><select id="new-contact-country" class="contact-country-select">' + countries.map(c => '<option value="' + c[0] + '"' + (c[0] === "GH" ? " selected" : "") + '>' + c[1] + ' (' + (c[2] || "custom code") + ')</option>').join("") + '</select></div>' +
      '<div class="field"><label for="new-contact-phone">Phone number</label><div class="contact-phone-row"><input id="new-contact-code" type="text" inputmode="tel" maxlength="6" value="+233" aria-label="Country calling code"><input id="new-contact-phone" type="tel" maxlength="20" autocomplete="tel-national" inputmode="tel" placeholder="24 123 4567"></div></div>' +
      '<div class="field"><label for="new-contact-email">Email (optional)</label><input id="new-contact-email" type="email" maxlength="120" autocomplete="email" placeholder="name@example.com"></div>' +
      '<div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="save-new-contact">Save contact</button></div>');
    const country = $("#new-contact-country");
    const code = $("#new-contact-code");
    country.addEventListener("change", () => {
      const item = countries.find(c => c[0] === country.value);
      code.value = item?.[2] || "";
      if (!item?.[2]) code.focus();
    });
    $("#save-new-contact").addEventListener("click", () => {
      const name = $("#new-contact-name").value.trim();
      const localPhone = $("#new-contact-phone").value.trim();
      const callingCode = code.value.trim();
      const email = $("#new-contact-email").value.trim();
      const fullPhone = (callingCode + " " + localPhone).trim();
      const digits = fullPhone.replace(/[^0-9]/g, "");
      if (!name) { toast("Enter the contact name.", "error"); $("#new-contact-name").focus(); return; }
      if (!/^\+[0-9]{1,5}$/.test(callingCode)) { toast("Enter a valid country calling code.", "error"); code.focus(); return; }
      if (digits.length < 7 || digits.length > 15) { toast("Enter a valid phone number.", "error"); $("#new-contact-phone").focus(); return; }
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { toast("Enter a valid email address.", "error"); $("#new-contact-email").focus(); return; }
      if (!nativeCall("openAddContact", name, fullPhone, email)) { toast("Could not open your phone contacts.", "error"); return; }
      closeModal();
    });
  }

  function openConversationSearch() {
    openModal('<div class="modal-header"><div><h2>Search conversations</h2><p>Find a person, group, channel or message preview.</p></div><button class="icon-button" data-modal-close aria-label="Close">' + iconSvg("x") + '</button></div><label class="home-search-field">' + iconSvg("search") + '<input id="home-search-input" type="search" placeholder="Search chats..." autocomplete="off"></label><div class="home-search-results" id="home-search-results"></div>');
    const input = $("#home-search-input");
    const results = $("#home-search-results");
    const paint = () => {
      const q = input.value.trim().toLowerCase();
      const matches = q ? state.chats.filter(chat => (chat.name || "").toLowerCase().includes(q) || (chat.lastMessage || "").toLowerCase().includes(q)).slice(0, 30) : [];
      results.innerHTML = q ? (matches.length ? matches.map(chat => '<button type="button" class="home-search-result" data-search-chat="' + esc(chat.id) + '">' + avatar(chat) + '<span><b>' + esc(chat.name || "Unknown contact") + '</b><small>' + esc(chat.lastMessage || "No messages yet") + '</small></span></button>').join("") : '<p class="home-search-empty">No matching conversations.</p>') : '<p class="home-search-empty">Start typing to search your conversations.</p>';
      hydrateIcons(results);
    };
    input.addEventListener("input", paint);
    results.addEventListener("click", event => {
      const row = event.target.closest("[data-search-chat]");
      if (!row) return;
      const id = row.dataset.searchChat;
      closeModal();
      selectChat(id);
    });
    paint();
    input.focus();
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
    clearReplyTarget();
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

  const autoAudioRequested = new Set();
  function autoDownloadPendingAudio(chatId) {
    if (!bridge || !chatId) return;
    const list = state.messages[chatId] || [];
    for (const message of list) {
      if (!message || (message.type !== "ptt" && message.type !== "audio")) continue;
      if (!message.id || safeInlineMediaUrl(message.mediaUrl)) continue;
      const key = chatId + "|" + message.id;
      if (autoAudioRequested.has(key)) continue;
      autoAudioRequested.add(key);
      const requested = nativeCall("downloadMedia", chatId, message.id);
      if (!(requested === true || requested === "true")) autoAudioRequested.delete(key);
    }
  }

  function mergeMessageHistory(chatId, incoming) {
    const merged = new Map();
    const existing = Array.isArray(state.messages[chatId]) ? state.messages[chatId] : [];
    for (const message of existing) {
      const id = String(message?.id || "");
      if (id) merged.set(id, message);
    }
    for (const message of Array.isArray(incoming) ? incoming : []) {
      const id = String(message?.id || "");
      if (id) merged.set(id, { ...(merged.get(id) || {}), ...message });
    }
    return [...merged.values()].sort((a, b) => {
      const time = Number(a.timestamp || 0) - Number(b.timestamp || 0);
      if (time) return time;
      return Number(a.cursor || 0) - Number(b.cursor || 0);
    });
  }

  function loadMessages(chatId) {
    if (bridge) {
      const raw = nativeCall("getMessages", chatId);
      const data = parseJson(raw, null);
      if (Array.isArray(data)) {
        const imported = parseJson(localStorage.getItem(`clawlink-imported-messages:${chatId}`), []);
        state.messages[chatId] = mergeMessageHistory(chatId, [...data, ...(Array.isArray(imported) ? imported : [])]);
      }
    } else if (!state.messages[chatId]) {
      state.messages[chatId] = [];
    }
    const chat = state.chats.find((item) => item.id === chatId);
    if (chat) chat.unread = 0;
    updateUnread();
  }

  function loadOlderMessageBatch(chat, scroll) {
    if (!chat || !scroll || scroll._clawLoadingOlder || scroll._clawHistoryExhausted) return false;
    const all = (state.messages[chat.id] || []).filter(isRenderableMessage);
    const start = Math.max(0, Number(scroll._clawWindowStart) || 0);
    const end = Math.min(all.length, Number(scroll._clawWindowEnd) || all.length);
    let older = [];

    if (start > 0) {
      const nextStart = Math.max(0, start - 50);
      older = all.slice(nextStart, start);
      scroll._clawWindowStart = nextStart;
    } else {
      const firstStored = all.find((message) => Number(message.cursor) > 0);
      if (!bridge || !firstStored) {
        scroll._clawHistoryExhausted = true;
        return false;
      }
      scroll._clawLoadingOlder = true;
      const beforeHeight = scroll.scrollHeight;
      const beforeTop = scroll.scrollTop;
      const firstVisible = scroll.querySelector(".message-row[data-message-id]");
      const anchorId = firstVisible?.dataset.messageId || "";
      const anchorTop = firstVisible?.getBoundingClientRect().top || 0;
      try {
        const raw = nativeCall("getOlderMessages", chat.id, String(firstStored.timestamp || 0), String(firstStored.cursor), "80");
        const page = parseJson(raw, []);
        if (!Array.isArray(page) || !page.length) {
          scroll._clawHistoryExhausted = true;
          return false;
        }
        const existingIds = new Set((state.messages[chat.id] || []).map((message) => String(message.id || "")));
        older = page.filter((message) => message && message.id && isRenderableMessage(message) && !existingIds.has(String(message.id)));
        if (!older.length) {
          scroll._clawHistoryExhausted = true;
          return false;
        }
        state.messages[chat.id] = mergeMessageHistory(chat.id, older);
        scroll._clawWindowStart = 0;
        scroll._clawWindowEnd = (state.messages[chat.id] || []).filter(isRenderableMessage).length;
      } catch (error) {
        console.warn("Could not load older chat messages", error);
        return false;
      } finally {
        scroll._clawLoadingOlder = false;
      }
      const firstCurrent = scroll.querySelector(".message-row[data-message-id]");
      const dayRef = { day: firstCurrent ? dayLabel(Number((state.messages[chat.id] || []).find((m) => String(m.id) === firstCurrent.dataset.messageId)?.timestamp || 0)) : "" };
      const holder = document.createElement("div");
      holder.innerHTML = older.map((message) => messageRowHtml(message, chat, dayRef)).join("");
      const fragment = document.createDocumentFragment();
      while (holder.firstChild) fragment.appendChild(holder.firstChild);
      scroll.insertBefore(fragment, scroll.firstChild);
      const firstAfter = anchorId ? [...scroll.querySelectorAll(".message-row[data-message-id]")].find((node) => node.dataset.messageId === anchorId) : null;
      if (firstAfter) scroll.scrollTop = beforeTop + (firstAfter.getBoundingClientRect().top - anchorTop);
      else scroll.scrollTop = beforeTop + Math.max(0, scroll.scrollHeight - beforeHeight);
      const visibleNow = (state.messages[chat.id] || []).filter(isRenderableMessage);
      scroll._clawShownIds = visibleNow.map((message) => message.id);
      scroll._clawShownSigs = visibleNow.map(messageRenderSignature);
      scroll._clawChatId = chat.id;
      scroll.dataset.clawRendered = "1";
      chatEdgeLight.refresh();
      return true;
    }

    if (!older.length) return false;
    const beforeHeight = scroll.scrollHeight;
    const beforeTop = scroll.scrollTop;
    const firstCurrent = scroll.querySelector(".message-row[data-message-id]");
    const dayRef = { day: firstCurrent ? dayLabel(Number(all.find((m) => String(m.id) === firstCurrent.dataset.messageId)?.timestamp || 0)) : "" };
    const holder = document.createElement("div");
    holder.innerHTML = older.map((message) => messageRowHtml(message, chat, dayRef)).join("");
    const fragment = document.createDocumentFragment();
    while (holder.firstChild) fragment.appendChild(holder.firstChild);
    scroll.insertBefore(fragment, scroll.firstChild);
    scroll._clawWindowEnd = end;
    const firstAfter = firstCurrent?.isConnected ? firstCurrent : null;
    if (firstAfter) {
      const addedHeight = scroll.scrollHeight - beforeHeight;
      scroll.scrollTop = beforeTop + addedHeight;
    } else {
      scroll.scrollTop = beforeTop + Math.max(0, scroll.scrollHeight - beforeHeight);
    }
    const visible = all.slice(scroll._clawWindowStart, end);
    scroll._clawShownIds = visible.map((message) => message.id);
    scroll._clawShownSigs = visible.map(messageRenderSignature);
    scroll._clawChatId = chat.id;
    scroll.dataset.clawRendered = "1";
    chatEdgeLight.refresh();
    return true;
  }

  function safeInlineMediaUrl(value) {
    if (typeof value !== "string") return "";
    return /^(https:\/\/appassets\.androidplatform\.net\/media\/|https:\/\/(?:pps|mmg)\.whatsapp\.net\/|blob:|data:(?:image|audio|video)\/)/i.test(value) ? value : "";
  }

  const MEDIA_MESSAGE_LABELS = { image: "Photo", video: "Video", ptt: "Voice message", audio: "Audio", document: "Document", sticker: "Sticker" };
  // WhatsApp emits many internal protocol/notification message types (gp2,
  // protocol, e2e_notification, notification_template, album, revoked…). They
  // have no user-visible content and used to render as a bare "File" card.
  const SYSTEM_MESSAGE_TYPES = new Set([
    "gp2", "protocol", "e2e_notification", "notification_template", "notification",
    "message_history_notice", "group-history", "album", "ciphertext", "revoked",
    "unknown", "poll_creation", "poll_result_snapshot", "rich_response", "call_log",
    "ciphertext_v2", "sender_key_distribution", "payment", "product", "order",
    "buttons_response", "template_button_reply", "scheduled_call", "call",
  ]);
  function isRenderableMessage(message) {
    if (!message) return false;
    const type = String(message.type || "chat");
    if (SYSTEM_MESSAGE_TYPES.has(type)) return false;
    if (type === "chat") return Boolean(String(message.body || "").trim());
    if (MEDIA_MESSAGE_LABELS[type] || type === "location" || type === "vcard") return true;
    // Unknown type: only show it when it carries real text.
    return Boolean(String(message.body || "").trim());
  }

  function messageMedia(message, chatId) {
    if (!message.type || message.type === "chat") return "";
    const mediaUrl = safeInlineMediaUrl(message.mediaUrl);
    const labels = MEDIA_MESSAGE_LABELS;
    const icons = { image: "image", video: "video", ptt: "mic", audio: "mic", document: "file", sticker: "image" };
    const name = esc(message.filename || message.mediaDesc || labels[message.type] || "Attachment");
    const localMedia = mediaUrl.startsWith("https://appassets.androidplatform.net/media/");
    const supportedMedia = ["image", "video", "ptt", "audio", "document", "sticker"].includes(message.type);
    const mediaAttrs = ' data-media-kind="' + esc(message.type) + '" data-media-url="' + esc(mediaUrl) + '" data-media-name="' + name + '" data-media-local="' + (localMedia ? "true" : "false") + '" data-media-chat-id="' + esc(chatId || message.chatId || "") + '" data-media-message-id="' + esc(message.id || "") + '"';
    const download = localMedia ? '<button class="message-media-save" type="button" data-save-media-url="' + esc(mediaUrl) + '" data-save-media-name="' + name + '" aria-label="Save ' + name + '">Save file</button>' : "";
    const autoCachedMedia = ["image", "document", "ptt", "audio", "sticker"].includes(message.type);
    const autoAudio = message.type === "ptt" || message.type === "audio";
    const fetchButton = !localMedia && supportedMedia && message.id && !autoAudio ? '<button class="message-media-save" type="button" data-download-chat-id="' + esc(chatId || message.chatId || "") + '" data-download-message-id="' + esc(message.id) + '">Download now</button>' : "";
    const image = '<button type="button" class="message-media-image"' + mediaAttrs + ' aria-label="View ' + labels[message.type] + '"><img src="' + esc(mediaUrl) + '" alt="' + name + '" loading="lazy" draggable="false"></button>';
    if (mediaUrl && message.type === "sticker") return '<div class="message-sticker-wrap">' + image + '</div>';
    if (mediaUrl && message.type === "image") return '<div class="message-media-wrap image-message-wrap">' + image + '</div>';
    if (mediaUrl && message.type === "video") return '<div class="message-media-wrap video-message-wrap"><video class="message-media-player" controls playsinline preload="metadata" src="' + esc(mediaUrl) + '"></video>' + download + fetchButton + '</div>';
    if (mediaUrl && ["ptt", "audio"].includes(message.type)) return audioMessageHtml(message, mediaUrl);
    if (message.type === "document") {
      const ext = String(message.filename || "").split(".").pop().slice(0, 5).toUpperCase() || "FILE";
      const action = localMedia ? ' data-open-media="' + esc(mediaUrl) + '"' : "";
      const tag = localMedia ? "button" : "div";
      const attrs = localMedia ? ' type="button"' : "";
      return '<div class="message-media-wrap"><' + tag + ' class="message-document-card"' + attrs + action + '><span class="document-art"><b>' + esc(ext) + '</b>' + iconSvg("file") + '</span><span class="document-info"><strong>' + name + '</strong><small>' + esc(ext + " document") + '</small></span><span class="document-open">' + iconSvg(localMedia ? "external" : "download") + '</span></' + tag + '>' + download + fetchButton + '</div>';
    }
    if (supportedMedia && message.id) return '<div class="message-media-wrap"><span class="media-placeholder">' + iconSvg(icons[message.type] || "file") + '<span>' + name + (autoAudio ? ' · Downloading automatically…' : autoCachedMedia ? ' · Not downloaded yet' : '') + '</span></span>' + fetchButton + '</div>';
    return '<span class="media-placeholder">' + iconSvg(icons[message.type] || "file") + '<span>' + name + '</span></span>';
  }

  const AUDIO_WAVE_BARS = 44;
  const audioWaveformCache = new Map();
  const audioControllers = new WeakMap();
  let activeAudioController = null;
  let sharedAudioContext = null;

  function formatAudioTime(seconds) {
    if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
    const total = Math.floor(seconds + 0.0001);
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    return minutes + ":" + String(secs).padStart(2, "0");
  }

  function audioSeedNumber(seed) {
    let hash = 2166136261 >>> 0;
    const text = String(seed || "clawlink");
    for (let i = 0; i < text.length; i++) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619) >>> 0;
    }
    return hash >>> 0;
  }

  function syntheticAudioPeaks(seed, count = AUDIO_WAVE_BARS) {
    let hash = audioSeedNumber(seed);
    const phase = (audioSeedNumber("phase:" + seed) % 628) / 100;
    const peaks = [];
    let smooth = 0.5;
    for (let i = 0; i < count; i++) {
      hash = Math.imul(hash ^ (hash >>> 15), 2246822519) >>> 0;
      hash = Math.imul(hash ^ (hash >>> 13), 3266489917) >>> 0;
      hash ^= hash >>> 16;
      const noise = (hash >>> 0) / 4294967295;
      smooth = smooth * 0.42 + noise * 0.58;
      const envelope = 0.58 + 0.42 * Math.abs(Math.sin((i / Math.max(1, count - 1)) * Math.PI * 2.3 + phase));
      peaks.push(Math.max(0.14, Math.min(1, (0.28 + smooth * 0.72) * envelope)));
    }
    return peaks;
  }

  function audioBarsMarkup(peaks) {
    return peaks.map(value => {
      const capped = Math.max(0.08, Math.min(1, Number(value) || 0.35));
      return '<i style="--h:' + Math.round(5 + capped * 25) + 'px"></i>';
    }).join("");
  }

  function audioMessageHtml(message, mediaUrl) {
    const isVoice = message.type === "ptt";
    const rawTitle = isVoice ? "Voice message" : String(message.filename || message.mediaDesc || "Audio file");
    const title = rawTitle.length > 42 ? rawTitle.slice(0, 39) + "…" : rawTitle;
    const peaks = syntheticAudioPeaks((message.id || "") + "|" + (message.filename || "") + "|" + mediaUrl);
    const bars = audioBarsMarkup(peaks);
    return `<div class="message-media-wrap audio-message-wrap">
      <div class="audio-player${isVoice ? " is-voice" : ""}" data-audio-player data-audio-url="${esc(mediaUrl)}" data-audio-name="${esc(rawTitle)}" data-audio-kind="${isVoice ? "ptt" : "audio"}">
        <button type="button" class="audio-play" data-audio-toggle aria-label="Play ${esc(rawTitle)}">${iconSvg("play-solid")}</button>
        <div class="audio-body">
          <div class="audio-head"><span class="audio-label">${iconSvg(isVoice ? "mic" : "volume")}<span class="audio-label-text">${esc(title)}</span></span><span class="audio-time"><span data-audio-current>0:00</span><span class="audio-slash">/</span><span data-audio-duration>--:--</span></span></div>
          <div class="audio-wave" data-audio-wave role="slider" tabindex="0" aria-label="Seek ${esc(rawTitle)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
            <div class="audio-wave-layer audio-wave-rest" aria-hidden="true">${bars}</div>
            <div class="audio-wave-layer audio-wave-played" aria-hidden="true">${bars}</div>
          </div>
          <div class="audio-foot"><span class="audio-state" data-audio-state>Tap to play</span><button type="button" class="audio-speed" data-audio-speed aria-label="Playback speed, 1 times">1×</button></div>
        </div>
      </div>
    </div>`;
  }

  function applyAudioPeaks(player, peaks) {
    if (!player || !Array.isArray(peaks)) return;
    player.querySelectorAll(".audio-wave-layer").forEach(layer => {
      const bars = layer.children;
      for (let i = 0; i < bars.length; i++) {
        const value = Math.max(0.08, Math.min(1, Number(peaks[i] ?? 0.35)));
        bars[i].style.setProperty("--h", Math.round(5 + value * 25) + "px");
      }
    });
  }

  function computeAudioPeaks(buffer, count = AUDIO_WAVE_BARS) {
    const channels = Math.min(2, buffer.numberOfChannels || 1);
    const length = buffer.length || 0;
    if (!length) return [];
    const block = Math.max(1, Math.floor(length / count));
    const data = [];
    for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c));
    const raw = [];
    let maxValue = 0;
    for (let b = 0; b < count; b++) {
      const start = b * block;
      const end = Math.min(length, start + block);
      const step = Math.max(1, Math.floor((end - start) / 220));
      let energy = 0, peak = 0, samples = 0;
      for (let c = 0; c < channels; c++) {
        const channel = data[c];
        for (let i = start; i < end; i += step) {
          const value = channel[i] || 0;
          energy += value * value;
          samples++;
          const amplitude = Math.abs(value);
          if (amplitude > peak) peak = amplitude;
        }
      }
      const rms = Math.sqrt(energy / Math.max(1, samples));
      const value = Math.pow(Math.max(rms * 1.85, peak * 0.72), 0.72);
      raw.push(value);
      if (value > maxValue) maxValue = value;
    }
    const scale = maxValue > 0 ? 1 / maxValue : 1;
    return raw.map(value => 0.12 + Math.min(1, value * scale) * 0.88);
  }

  function decodeAudioBytes(ctx, bytes) {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ok = value => { if (!settled) { settled = true; resolve(value); } };
      const fail = error => { if (!settled) { settled = true; reject(error); } };
      try {
        const maybe = ctx.decodeAudioData(bytes.slice(0), ok, fail);
        if (maybe && typeof maybe.then === "function") maybe.then(ok, fail);
      } catch (error) { fail(error); }
    });
  }

  function cancelAudioFrame(c) {
    if (c?.raf) cancelAnimationFrame(c.raf);
    if (c) c.raf = 0;
  }

  function updateAudioUi(c) {
    if (!c) return;
    const audio = c.audio;
    const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : c.duration;
    const pendingPreview = !c.dragging && c.pendingSeekRatio != null;
    const current = c.dragging ? c.dragRatio * (duration || 0)
      : pendingPreview ? c.pendingSeekRatio * (duration || 0)
      : (Number.isFinite(audio.currentTime) ? audio.currentTime : 0);
    const ratio = c.dragging ? c.dragRatio
      : pendingPreview ? c.pendingSeekRatio
      : (duration > 0 ? Math.min(1, Math.max(0, current / duration)) : 0);
    c.player.style.setProperty("--audio-progress", (ratio * 100).toFixed(2) + "%");
    if (c.currentEl) c.currentEl.textContent = formatAudioTime(current);
    if (c.durationEl) c.durationEl.textContent = duration > 0 ? formatAudioTime(duration) : "--:--";
    if (c.wave) {
      c.wave.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
      c.wave.setAttribute("aria-valuetext", formatAudioTime(current) + (duration > 0 ? " of " + formatAudioTime(duration) : ""));
    }
  }

  function startAudioFrame(c) {
    cancelAudioFrame(c);
    const tick = () => {
      if (!c.player.isConnected) {
        try { c.audio.pause(); } catch (_) {}
        return;
      }
      if (!c.dragging) updateAudioUi(c);
      if (!c.audio.paused && !c.audio.ended) c.raf = requestAnimationFrame(tick);
      else c.raf = 0;
    };
    c.raf = requestAnimationFrame(tick);
  }

  function applyPendingAudioSeek(c) {
    if (!c || c.pendingSeekRatio == null) return false;
    const duration = Number.isFinite(c.audio.duration) && c.audio.duration > 0 ? c.audio.duration : c.duration;
    if (!(duration > 0)) return false;
    const target = c.pendingSeekRatio * duration;
    try { c.audio.currentTime = target; } catch (_) {}
    const actual = Number.isFinite(c.audio.currentTime) ? c.audio.currentTime : 0;
    const tolerance = Math.max(0.35, duration * 0.02);
    if (Math.abs(actual - target) <= tolerance) {
      c.pendingSeekRatio = null;
      return true;
    }
    return false;
  }

  function seekAudioTo(c, ratio) {
    if (!c) return;
    c.dragging = false;
    c.pendingSeekRatio = Math.min(1, Math.max(0, Number(ratio) || 0));
    const applied = applyPendingAudioSeek(c);
    if (!applied && c.pendingSeekRatio != null) {
      // Ended media can reset an immediate seek to zero and unload its data.
      // Reload and reapply the position once media data is available.
      try { c.audio.load(); } catch (_) {}
      if (c.stateEl && !c.player.classList.contains("is-error")) c.stateEl.textContent = "Seeking…";
    }
    updateAudioUi(c);
  }

  function ensureAudioController(player) {
    let c = audioControllers.get(player);
    if (c) return c;
    const url = player.dataset.audioUrl || "";
    if (!url) return null;
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = url;
    const name = player.dataset.audioName || "audio";
    c = {
      player, audio, url, name, duration: 0, dragging: false,
      dragRatio: 0, pendingSeekRatio: null, raf: 0, speedIndex: 0, analyzed: false,
      wave: player.querySelector("[data-audio-wave]"),
      currentEl: player.querySelector("[data-audio-current]"),
      durationEl: player.querySelector("[data-audio-duration]"),
      stateEl: player.querySelector("[data-audio-state]"),
      playBtn: player.querySelector("[data-audio-toggle]"),
      speedBtn: player.querySelector("[data-audio-speed]"),
    };
    audioControllers.set(player, c);
    const setPlayUi = playing => {
      player.classList.toggle("is-playing", playing);
      if (c.playBtn) {
        c.playBtn.innerHTML = iconSvg(playing ? "pause" : "play-solid");
        c.playBtn.setAttribute("aria-label", (playing ? "Pause " : "Play ") + name);
      }
    };
    const syncDuration = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) c.duration = audio.duration;
      applyPendingAudioSeek(c);
      updateAudioUi(c);
    };
    audio.addEventListener("loadedmetadata", syncDuration);
    audio.addEventListener("durationchange", syncDuration);
    audio.addEventListener("loadeddata", () => {
      const solved = applyPendingAudioSeek(c);
      if (solved && c.stateEl && !player.classList.contains("is-error") && audio.paused) {
        c.stateEl.textContent = c.pendingSeekRatio == null && audio.currentTime > 0 ? "Paused" : "Tap to play";
      }
      updateAudioUi(c);
    });
    audio.addEventListener("timeupdate", () => { if (!c.dragging) updateAudioUi(c); });
    audio.addEventListener("play", () => {
      player.classList.remove("is-error");
      setPlayUi(true);
      if (c.stateEl) c.stateEl.textContent = "Playing";
      startAudioFrame(c);
    });
    audio.addEventListener("pause", () => {
      setPlayUi(false);
      cancelAudioFrame(c);
      if (!audio.ended && c.stateEl && !player.classList.contains("is-error")) {
        c.stateEl.textContent = audio.currentTime > 0 ? "Paused" : "Tap to play";
      }
      updateAudioUi(c);
    });
    audio.addEventListener("ended", () => {
      setPlayUi(false);
      cancelAudioFrame(c);
      if (c.stateEl) c.stateEl.textContent = "Finished";
      updateAudioUi(c);
    });
    audio.addEventListener("error", () => {
      setPlayUi(false);
      cancelAudioFrame(c);
      player.classList.add("is-error");
      if (c.stateEl) c.stateEl.textContent = "Audio unavailable";
    });
    audio.addEventListener("ratechange", () => {
      if (c.speedBtn) c.speedBtn.textContent = (Number(audio.playbackRate) || 1) + "×";
    });
    return c;
  }

  async function analyzeAudioPlayer(c) {
    if (!c || c.analyzed) return;
    c.analyzed = true;
    const cached = audioWaveformCache.get(c.url);
    if (cached) { applyAudioPeaks(c.player, cached); return; }
    try {
      const response = await fetch(c.url, { credentials: "omit" });
      if (!response.ok) return;
      const bytes = await response.arrayBuffer();
      if (!bytes || bytes.byteLength > 18 * 1024 * 1024) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      if (!sharedAudioContext) sharedAudioContext = new AudioCtx();
      const decoded = await decodeAudioBytes(sharedAudioContext, bytes);
      if (!decoded || !decoded.length) return;
      const peaks = computeAudioPeaks(decoded);
      if (!peaks.length) return;
      audioWaveformCache.set(c.url, peaks);
      applyAudioPeaks(c.player, peaks);
      if (!c.duration && decoded.duration) c.duration = decoded.duration;
      updateAudioUi(c);
    } catch (_) {}
  }

  function toggleAudioPlayer(player) {
    const c = ensureAudioController(player);
    if (!c) return;
    if (c.audio.paused) {
      if (activeAudioController && activeAudioController !== c) {
        try { activeAudioController.audio.pause(); } catch (_) {}
      }
      activeAudioController = c;
      analyzeAudioPlayer(c);
      const playback = c.audio.play();
      if (playback && typeof playback.catch === "function") playback.catch(() => {
        player.classList.add("is-error");
        if (c.stateEl) c.stateEl.textContent = "Audio unavailable";
        if (c.playBtn) c.playBtn.innerHTML = iconSvg("play-solid");
        toast("This audio could not be played.", "error");
      });
    } else {
      c.audio.pause();
    }
  }

  function cycleAudioSpeed(player) {
    const c = ensureAudioController(player);
    if (!c) return;
    const rates = [1, 1.5, 2];
    c.speedIndex = (c.speedIndex + 1) % rates.length;
    const rate = rates[c.speedIndex];
    c.audio.playbackRate = rate;
    if (c.speedBtn) {
      c.speedBtn.textContent = rate + "×";
      c.speedBtn.setAttribute("aria-label", "Playback speed, " + rate + " times");
    }
  }

  function pauseDetachedAudio() {
    if (activeAudioController && !activeAudioController.player.isConnected) {
      try { activeAudioController.audio.pause(); } catch (_) {}
      activeAudioController = null;
    }
  }

  function showMessageMediaPreview(item) {
    const url = safeInlineMediaUrl(item.dataset.mediaUrl || "");
    if (!url) return;
    const isImage = (item.dataset.mediaKind || "image") === "image";
    const local = item.dataset.mediaLocal === "true";
    const mediaName = item.dataset.mediaName || "Photo";
    const isSticker = item.dataset.mediaKind === "sticker";
    openModal(`<div class="media-preview-dialog">
      <header class="media-preview-topbar">
        <button class="icon-button media-preview-close" data-modal-close aria-label="Close preview">${iconSvg("x")}</button>
        <div class="media-preview-title"><b>${esc(mediaName)}</b><small>${isImage ? "Photo" : "Media"}</small></div>
        <div class="media-preview-actions">
          ${local ? '<button type="button" class="media-edit-button" id="media-preview-save">' + iconSvg("download") + '<span>Save</span></button>' : ''}
          ${isImage && !isSticker ? '<button type="button" class="media-edit-button" id="media-edit-open">' + iconSvg("edit") + '<span>Edit</span></button>' : ''}
        </div>
      </header>
      <div class="media-zoom-viewport" id="media-zoom-viewport"><img id="media-zoom-image" src="${esc(url)}" alt="${esc(mediaName)}" draggable="false" /></div>
      <div class="media-preview-zoombar" role="group" aria-label="Zoom controls">
        <button type="button" class="icon-button" data-zoom-out aria-label="Zoom out">−</button>
        <button type="button" class="icon-button" data-zoom-reset aria-label="Reset zoom">100%</button>
        <button type="button" class="icon-button" data-zoom-in aria-label="Zoom in">+</button>
      </div>
    </div>`);
    $("#modal-root .modal-backdrop")?.classList.add("media-preview-backdrop");
    $("#modal-root .modal")?.classList.add("media-preview-shell");
    const viewport = $("#media-zoom-viewport");
    const image = $("#media-zoom-image");
    let scale = 1, x = 0, y = 0, pointers = new Map(), pinchStart = null, dragStart = null;
    const paint = () => { image.style.transform = `translate3d(${x}px,${y}px,0) scale(${scale})`; };
    const reset = () => { scale = 1; x = 0; y = 0; paint(); };
    const zoom = (factor, cx = viewport.clientWidth / 2, cy = viewport.clientHeight / 2) => {
      const next = Math.max(1, Math.min(6, scale * factor));
      const ratio = next / scale;
      const px=cx-viewport.clientWidth/2, py=cy-viewport.clientHeight/2; x = px - (px - x) * ratio; y = py - (py - y) * ratio; scale = next; paint();
    };
    $("#modal-root [data-zoom-in]")?.addEventListener("click", () => zoom(1.25));
    $("#modal-root [data-zoom-out]")?.addEventListener("click", () => zoom(0.8));
    $("#modal-root [data-zoom-reset]")?.addEventListener("click", reset);
    viewport?.addEventListener("wheel", event => { event.preventDefault(); const r = viewport.getBoundingClientRect(); zoom(event.deltaY < 0 ? 1.12 : 0.89, event.clientX - r.left, event.clientY - r.top); }, { passive: false });
    viewport?.addEventListener("dblclick", event => { const r = viewport.getBoundingClientRect(); if (scale > 1) reset(); else zoom(2, event.clientX - r.left, event.clientY - r.top); });
    viewport?.addEventListener("pointerdown", event => {
      viewport.setPointerCapture?.(event.pointerId); pointers.set(event.pointerId, {x:event.clientX,y:event.clientY});
      if (pointers.size === 1) dragStart = {x:event.clientX,y:event.clientY,ox:x,oy:y};
      if (pointers.size === 2) { const pts=[...pointers.values()],r=viewport.getBoundingClientRect(); pinchStart={distance:Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y),scale,x,y,cx:(pts[0].x+pts[1].x)/2-r.left,cy:(pts[0].y+pts[1].y)/2-r.top}; dragStart=null; }
    });
    viewport?.addEventListener("pointermove", event => {
      if (!pointers.has(event.pointerId)) return;
      pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if (pointers.size === 2 && pinchStart) {
        const pts=[...pointers.values()], distance=Math.hypot(pts[0].x-pts[1].x,pts[0].y-pts[1].y);
        scale=Math.max(1,Math.min(6,pinchStart.scale*distance/Math.max(1,pinchStart.distance))); const cx=(pts[0].x+pts[1].x)/2-viewport.getBoundingClientRect().left-viewport.clientWidth/2,cy=(pts[0].y+pts[1].y)/2-viewport.getBoundingClientRect().top-viewport.clientHeight/2,ratio=scale/pinchStart.scale; x=cx-(pinchStart.cx-viewport.clientWidth/2-pinchStart.x)*ratio; y=cy-(pinchStart.cy-viewport.clientHeight/2-pinchStart.y)*ratio; paint();
      } else if (pointers.size === 1 && dragStart && scale > 1) {
        x=dragStart.ox+event.clientX-dragStart.x; y=dragStart.oy+event.clientY-dragStart.y; paint();
      }
    });
    const releasePointer = event => { pointers.delete(event.pointerId); if (pointers.size < 2) pinchStart=null; if (!pointers.size) dragStart=null; };
    viewport?.addEventListener("pointerup",releasePointer); viewport?.addEventListener("pointercancel",releasePointer);
    $("#media-preview-save")?.addEventListener("click", (event) => {
      const button = event.currentTarget;
      if (button.disabled) return;
      button.disabled = true;
      const saved = nativeCall("saveMedia", url, mediaName || "ClawLink-media");
      if (saved === true || saved === "true") {
        button.querySelector("span").textContent = "Saved";
        toast("Attachment saved to Downloads/ClawLink.");
      } else {
        button.disabled = false;
        toast("Could not save this attachment.", "error");
      }
    });
    $("#media-edit-open")?.addEventListener("click", () => openImageEditor(item));
  }

  function openImageEditor(item) {
    const url = safeInlineMediaUrl(item.dataset.mediaUrl || "");
    if (!url) return;
    const source = new Image();
    source.crossOrigin = "anonymous";
    source.onload = () => {
      const maxSide = 2048, factor = Math.min(1, maxSide / Math.max(source.naturalWidth, source.naturalHeight));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(source.naturalWidth * factor));
      canvas.height = Math.max(1, Math.round(source.naturalHeight * factor));
      const ctx = canvas.getContext("2d", {willReadFrequently:true});
      ctx.drawImage(source,0,0,canvas.width,canvas.height);
      try { ctx.getImageData(0,0,1,1); } catch (_) { toast("This image must be downloaded into ClawLink before it can be edited.", "error"); return; }
      const history=[canvas.toDataURL("image/png")]; let historyIndex=0, mode="draw", color="#ffffff", drawing=false, lastPoint=null, cropStart=null, cropRect=null;
      const snapshot=()=>{ syncCanvas(); const shot=canvas.toDataURL("image/png"); history.splice(historyIndex+1); history.push(shot); if(history.length>24)history.shift(); historyIndex=history.length-1; updateHistory(); };
      const restore=direction=>{ const next=historyIndex+direction; if(next<0||next>=history.length)return; historyIndex=next; const img=new Image(); img.onload=()=>{canvas.width=img.width;canvas.height=img.height;ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0);liveCanvas.width=img.width;liveCanvas.height=img.height;liveCtx.clearRect(0,0,liveCanvas.width,liveCanvas.height);liveCtx.drawImage(img,0,0);updateHistory();};img.src=history[historyIndex]; };
      const updateHistory=()=>{const u=$("#editor-undo"),r=$("#editor-redo");if(u)u.disabled=historyIndex<=0;if(r)r.disabled=historyIndex>=history.length-1;};
      const setMode=next=>{mode=next;$$("[data-editor-mode]").forEach(b=>b.classList.toggle("active",b.dataset.editorMode===mode));const hint=$("#editor-hint");if(hint)hint.textContent=mode==="draw"?"Draw with your finger or mouse":mode==="crop"?"Drag over the image to select a crop area":mode==="text"?"Tap the image to place text":"Tap the image to place an emoji";};
      openModal(`<div class="image-editor">
        <div class="image-editor-top"><button class="icon-button" data-modal-close aria-label="Close editor">${iconSvg("x")}</button><div><b>Edit photo</b><small>Changes stay local until you send</small></div><button class="button primary editor-send" id="editor-send">Send</button></div>
        <div class="image-editor-stage"><canvas id="image-editor-canvas"></canvas><div id="image-editor-crop" hidden></div></div>
        <div class="image-editor-hint" id="editor-hint">Draw with your finger or mouse</div>
        <div class="image-editor-history"><button class="icon-button" id="editor-undo" aria-label="Undo" title="Undo">↶</button><button class="icon-button" id="editor-redo" aria-label="Redo" title="Redo">↷</button><span>Undo / Redo</span></div>
        <div class="image-editor-tools">
          <button type="button" class="editor-tool active" data-editor-mode="draw">${iconSvg("edit")}<span>Draw</span></button>
          <button type="button" class="editor-tool" data-editor-mode="text"><b>T</b><span>Text</span></button>
          <button type="button" class="editor-tool" data-editor-mode="emoji"><span class="editor-emoji">☺</span><span>Emoji</span></button>
          <button type="button" class="editor-tool" data-editor-mode="crop">${iconSvg("image")}<span>Crop</span></button>
          <button type="button" class="editor-tool" id="editor-rotate">↻<span>Rotate</span></button>
        </div>
        <div class="image-editor-options"><div class="editor-colors"><button data-editor-color="#ffffff" class="active" style="--swatch:#fff" aria-label="White"></button><button data-editor-color="#ff4d4f" style="--swatch:#ff4d4f" aria-label="Red"></button><button data-editor-color="#ffd43b" style="--swatch:#ffd43b" aria-label="Yellow"></button><button data-editor-color="#38d9a9" style="--swatch:#38d9a9" aria-label="Green"></button><button data-editor-color="#339af0" style="--swatch:#339af0" aria-label="Blue"></button></div><button class="button secondary" id="editor-apply-crop" hidden>Apply crop</button></div>
      </div>`);
      $("#modal-root .modal-backdrop")?.classList.add("image-editor-backdrop");
      $("#modal-root .modal")?.classList.add("image-editor-shell");
      const liveCanvas=$("#image-editor-canvas"), liveCtx=liveCanvas.getContext("2d");
      liveCanvas.width=canvas.width;liveCanvas.height=canvas.height;liveCtx.drawImage(canvas,0,0);
      const syncCanvas=()=>{ctx.clearRect(0,0,canvas.width,canvas.height);ctx.drawImage(liveCanvas,0,0);};
      const point=event=>{const r=liveCanvas.getBoundingClientRect();return{x:(event.clientX-r.left)*liveCanvas.width/r.width,y:(event.clientY-r.top)*liveCanvas.height/r.height};};
      const cropBox=$("#image-editor-crop"), cropButton=$("#editor-apply-crop");
      $$("[data-editor-mode]").forEach(b=>b.addEventListener("click",()=>{setMode(b.dataset.editorMode);cropBox.hidden=true;cropButton.hidden=true;}));
      $$("[data-editor-color]").forEach(b=>b.addEventListener("click",()=>{color=b.dataset.editorColor;$$("[data-editor-color]").forEach(x=>x.classList.toggle("active",x===b));}));
      $("#editor-undo")?.addEventListener("click",()=>{restore(-1);});
      $("#editor-redo")?.addEventListener("click",()=>{restore(1);});
      $("#editor-rotate")?.addEventListener("click",()=>{const temp=document.createElement("canvas");temp.width=liveCanvas.height;temp.height=liveCanvas.width;const t=temp.getContext("2d");t.translate(temp.width/2,temp.height/2);t.rotate(Math.PI/2);t.drawImage(liveCanvas,-liveCanvas.width/2,-liveCanvas.height/2);liveCanvas.width=temp.width;liveCanvas.height=temp.height;liveCtx.drawImage(temp,0,0);canvas.width=temp.width;canvas.height=temp.height;ctx.drawImage(temp,0,0);snapshot();});
      liveCanvas.addEventListener("pointerdown",event=>{liveCanvas.setPointerCapture(event.pointerId);const p=point(event);if(mode==="draw"){drawing=true;lastPoint=p;liveCtx.strokeStyle=color;liveCtx.lineWidth=Math.max(4,liveCanvas.width/420);liveCtx.lineCap="round";liveCtx.lineJoin="round";liveCtx.beginPath();liveCtx.moveTo(p.x,p.y);}else if(mode==="crop"){cropStart=p;cropRect={x:p.x,y:p.y,w:0,h:0};cropBox.hidden=false;cropButton.hidden=false;}else if(mode==="text"||mode==="emoji"){const value=window.prompt(mode==="text"?"Enter text to add":"Enter an emoji to add",mode==="emoji"?"😊":"");if(value){liveCtx.fillStyle=color;liveCtx.textAlign="center";liveCtx.font=`bold ${Math.max(28,liveCanvas.width/16)}px sans-serif`;liveCtx.shadowColor="rgba(0,0,0,.55)";liveCtx.shadowBlur=5;liveCtx.fillText(value.slice(0,80),p.x,p.y);liveCtx.shadowBlur=0;snapshot();}}});
      liveCanvas.addEventListener("pointermove",event=>{const p=point(event);if(mode==="draw"&&drawing){liveCtx.lineTo(p.x,p.y);liveCtx.stroke();lastPoint=p;}else if(mode==="crop"&&cropStart){cropRect={x:Math.min(cropStart.x,p.x),y:Math.min(cropStart.y,p.y),w:Math.abs(p.x-cropStart.x),h:Math.abs(p.y-cropStart.y)};const r=liveCanvas.getBoundingClientRect(),stage=$("#image-editor-stage")?.getBoundingClientRect()||liveCanvas.parentElement.getBoundingClientRect();cropBox.style.left=(r.left-stage.left+cropRect.x/liveCanvas.width*r.width)+"px";cropBox.style.top=(r.top-stage.top+cropRect.y/liveCanvas.height*r.height)+"px";cropBox.style.width=(cropRect.w/liveCanvas.width*r.width)+"px";cropBox.style.height=(cropRect.h/liveCanvas.height*r.height)+"px";}});
      const finishDraw=()=>{if(drawing){drawing=false;snapshot();}cropStart=null;};
      liveCanvas.addEventListener("pointerup",finishDraw);liveCanvas.addEventListener("pointercancel",finishDraw);
      cropButton?.addEventListener("click",()=>{if(!cropRect||cropRect.w<8||cropRect.h<8)return;const x=Math.round(cropRect.x),y=Math.round(cropRect.y),w=Math.round(cropRect.w),h=Math.round(cropRect.h),temp=document.createElement("canvas");temp.width=w;temp.height=h;temp.getContext("2d").drawImage(liveCanvas,x,y,w,h,0,0,w,h);liveCanvas.width=w;liveCanvas.height=h;liveCtx.drawImage(temp,0,0);canvas.width=w;canvas.height=h;ctx.drawImage(temp,0,0);cropRect=null;cropBox.hidden=true;cropButton.hidden=true;snapshot();});
      $("#editor-send")?.addEventListener("click",()=>{try{const data=liveCanvas.toDataURL("image/png");const chatId=item.dataset.mediaChatId||state.selectedId;const filename=(item.dataset.mediaName||"ClawLink-photo").replace(/\.[^.]+$/,"")+".png";const caption=String($("#chat-input")?.value||"").trim();const result=parseJson(nativeCall("sendMedia",chatId,data,filename,caption,false,false),null);if(!result||result.error){toast(result?.error||"Could not send the edited image.","error");return;}closeModal();toast("Edited photo queued to WhatsApp.");}catch(error){toast(error.message||"Could not export this edit.","error");}});
      updateHistory();setMode("draw");
    };
    source.onerror=()=>toast("This image could not be loaded for editing. Download it first, then try again.","error");
    source.src=url;
  }

  function showMessageMediaActions(item) {
    const kind = item.dataset.mediaKind || "image";
    const local = item.dataset.mediaLocal === "true";
    const url = item.dataset.mediaUrl || "";
    const name = item.dataset.mediaName || (kind === "sticker" ? "Sticker" : "Photo");
    const chatId = item.dataset.mediaChatId || "";
    const messageId = item.dataset.mediaMessageId || "";
    const defaultStickerName = (() => {
      const base = String(name || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim();
      return /^(sticker|photo|image|attachment)$/i.test(base) ? "" : base;
    })();
    const actions = [];
    if (kind === "sticker" && local) {
      actions.push(`<button id="media-hold-save-sticker">${iconSvg("sticker")}<span><b>Save sticker</b><small>Name it and save to your sticker library</small></span></button>`);
      actions.push(`<button id="media-hold-favourite-sticker"><span class="media-hold-star" aria-hidden="true">★</span><span><b>Add to favourites</b><small>Pin it to the Favourites section</small></span></button>`);
    }
    if (local) actions.push(`<button id="media-hold-save-file">${iconSvg("download")}<span><b>Save to device</b><small>Keep a copy in Downloads</small></span></button>`);
    else if (messageId && !["image", "document"].includes(kind)) actions.push(`<button id="media-hold-download">${iconSvg("download")}<span><b>Download ${kind === "sticker" ? "sticker" : kind}</b><small>Load this media into ClawLink</small></span></button>`);
    if (!actions.length) return false;
    openModal(`<div class="modal-header"><div><h2>${kind === "sticker" ? "Sticker options" : "Image options"}</h2><p>${esc(name)}</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="overflow-menu-list media-hold-actions">${actions.join("")}</div>`);
    $("#media-hold-save-sticker")?.addEventListener("click", async () => {
      const chosen = await promptStickerName({
        title: "Save sticker",
        confirmLabel: "Save",
        defaultName: defaultStickerName,
        hint: "Give this sticker a name so you can search for it in your sticker library.",
      });
      if (!chosen) return;
      try { await saveIncomingSticker(url, chosen); } catch (error) { toast(error.message || "Could not save this sticker.", "error"); }
    });
    $("#media-hold-favourite-sticker")?.addEventListener("click", async () => {
      const chosen = await promptStickerName({
        title: "Add to favourites",
        confirmLabel: "Add to favourites",
        defaultName: defaultStickerName,
        hint: "Name this sticker. It will be saved to your library and shown first in Favourites.",
      });
      if (!chosen) return;
      try {
        const id = await saveIncomingSticker(url, chosen);
        if (id && !favoriteStickerIds.includes(id)) {
          favoriteStickerIds = [id, ...favoriteStickerIds];
          localStorage.setItem("clawlink-favorite-stickers", JSON.stringify(favoriteStickerIds));
        }
        toast("Sticker added to favourites.");
      } catch (error) { toast(error.message || "Could not add this sticker to favourites.", "error"); }
    });
    $("#media-hold-save-file")?.addEventListener("click", () => {
      const result = nativeCall("saveMedia", url, name || "ClawLink-media");
      closeModal();
      if (!(result === true || result === "true")) toast("Could not save this media.", "error");
    });
    $("#media-hold-download")?.addEventListener("click", () => {
      const result = nativeCall("downloadMedia", chatId, messageId);
      closeModal();
      if (!(result === true || result === "true")) toast("This media is not available to download.", "error");
    });
    return true;
  }

  function senderAvatarUrl(value) {
    return typeof value === "string" && /^(data:image\/(?:jpeg|png|webp);base64,|https:\/\/(?:pps|mmg)\.whatsapp\.net\/)/i.test(value) ? value : "";
  }

  function initialsFor(name) {
    return initialsForName(String(name || "").replace(/^\+/, "")) || "?";
  }

  function formatTypingDuration(milliseconds) {
    const seconds = Math.max(1, Math.round(milliseconds / 1000));
    if (seconds < 60) return `${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return remainder ? `${minutes}m ${remainder}s` : `${minutes}m`;
  }

  function persistTypingDuration(messageId, milliseconds) {
    if (!messageId || !Number.isFinite(milliseconds) || milliseconds < 1000 || milliseconds > 600000) return;
    state.typingDurationByMessage[messageId] = Math.round(milliseconds);
    state.typingDurationByMessage = Object.fromEntries(Object.entries(state.typingDurationByMessage).slice(-500));
    try { localStorage.setItem("clawlink-typing-durations-v1", JSON.stringify(state.typingDurationByMessage)); } catch (_) {}
  }

  function finishTypingTimer(chatId) {
    const started = state.typingStartedAt[chatId];
    if (!started) return;
    state.pendingTypingDuration[chatId] = Math.min(600000, Math.max(0, Date.now() - started));
    delete state.typingStartedAt[chatId];
    clearTimeout(state.typingExpiryTimers[chatId]);
    delete state.typingExpiryTimers[chatId];
  }

  function renderLinkedMessageText(value) {
    const text = String(value || "");
    const pattern = /((?:https?:\/\/|www\.)[^\s<>"']+)/gi;
    let output = "", last = 0, match;
    while ((match = pattern.exec(text))) {
      const raw = match[0];
      const trailing = raw.match(/[),.!?;:]+$/)?.[0] || "";
      const candidate = raw.slice(0, raw.length - trailing.length);
      if (!candidate) continue;
      output += esc(text.slice(last, match.index));
      const href = /^www\./i.test(candidate) ? "https://" + candidate : candidate;
      output += '<a class="message-link" href="' + esc(href) + '" data-open-link="' + esc(href) + '">' + esc(candidate) + '</a>' + esc(trailing);
      last = match.index + raw.length;
    }
    return output + esc(text.slice(last));
  }

  function messageRowHtml(message, chat, lastDayRef) {
    const day = dayLabel(message.timestamp);
    const divider = day !== lastDayRef.day ? `<div class="day-divider"><span>${esc(day)}</span></div>` : "";
    lastDayRef.day = day;
    const own = Boolean(message.fromMe);
    const media = messageMedia(message, chat.id);
    const emojiBody = String(message.body || "").trim();
    const emojiOnly = !media && Boolean(emojiBody) && EMOJI_ONLY_SET.has(emojiBody);
    const hasText = Boolean(String(message.body || "").trim());
    const isVisualMedia = media && (message.type === "image" || message.type === "video");
    const isAudioMedia = media && (message.type === "ptt" || message.type === "audio");
    const bubbleClasses = ["message-bubble"];
    if (emojiOnly) bubbleClasses.push("emoji-only-bubble");
    if (message.type === "sticker") bubbleClasses.push("sticker-bubble");
    if (media && message.type !== "sticker") {
      bubbleClasses.push("has-media");
      if (!hasText) bubbleClasses.push("media-only");
      if (isVisualMedia) bubbleClasses.push("media-visual");
      if (isAudioMedia) bubbleClasses.push("media-audio");
      if (message.type === "document") bubbleClasses.push("media-document");
    }
    const bubbleClass = bubbleClasses.join(" ");
    const body = media + (message.body ? `<div class="message-text${emojiOnly ? " emoji-only-text" : ""}">${emojiOnly ? esc(emojiBody) : renderLinkedMessageText(message.body)}</div>` : "");
    const typedDuration = !own ? state.typingDurationByMessage[message.id] : 0;
    const typedLabel = typedDuration ? `<span class="message-duration" title="Observed WhatsApp typing duration">typed for ${esc(formatTypingDuration(typedDuration))}</span>` : "";
    const receiptStatus = String(message.status || "sent").toLowerCase();
    const receipt = !own || message.pending ? "" : receiptStatus === "read"
      ? `<span class="message-status is-read" role="img" aria-label="Read" title="Read"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 12 4 4L16 6"/><path d="m11 14 2 2L23 6"/></svg></span>`
      : receiptStatus === "delivered"
        ? `<span class="message-status is-delivered" role="img" aria-label="Delivered" title="Delivered"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 12 4 4L16 6"/><path d="m11 14 2 2L23 6"/></svg></span>`
        : `<span class="message-status is-sent" role="img" aria-label="Sent" title="Sent"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6"/></svg></span>`;
    const meta = `<div class="message-meta"><span>${message.pending ? "Sending…" : esc(fullTime(message.timestamp))}</span>${typedLabel}${receipt}</div>`;
    const reactionChip = message.reaction ? `<span class="message-reaction-chip" aria-label="Reaction ${esc(message.reaction)}">${esc(message.reaction)}</span>` : "";
    const msgIdAttr = ` data-message-id="${esc(message.id || "")}" data-chat-id="${esc(chat.id || "")}"`;
    const quoteHtml = message.quotedId || message.quotedBody ? `<div class="message-quote"><b>${esc(message.quotedSender || "Replied message")}</b><span>${esc(String(message.quotedBody || "").slice(0, 180))}</span></div>` : "";
    if (chat.isGroup && !chat.isChannel && chat.type !== "channel" && !String(chat.id || "").endsWith("@newsletter") && !own) {
      const senderName = String(message.sender || message.senderPhone || "Group participant");
      const avatarUrl = senderAvatarUrl(message.senderAvatar);
      const phoneTitle = message.senderPhone && message.senderPhone !== senderName ? ` title="${esc(message.senderPhone)}"` : "";
      const avatarHtml = `<span class="message-sender-avatar" aria-hidden="true"><img class="sender-avatar-placeholder" src="${esc(defaultAvatarSource("group"))}" alt="" loading="lazy" decoding="async"><img class="sender-avatar-photo" src="${esc(avatarUrl || defaultAvatarSource("group"))}" alt="" loading="lazy" decoding="async" onerror="this.remove()"></span>`;
      return `${divider}<div class="message-row group-incoming"${msgIdAttr}><span class="swipe-reply-indicator" aria-hidden="true">${iconSvg("reply")}</span>${avatarHtml}<div class="message-stack"><div class="message-sender"${phoneTitle}>${esc(senderName)}</div><div class="${bubbleClass}">${quoteHtml}${body}${meta}${reactionChip}</div></div></div>`;
    }
    return `${divider}<div class="message-row ${own ? "own" : ""}"${msgIdAttr}><span class="swipe-reply-indicator" aria-hidden="true">${iconSvg("reply")}</span><div class="${bubbleClass}">${quoteHtml}${body}${meta}${reactionChip}</div></div>`;
  }

  function renderMessages(chat) {
    const raw = state.messages[chat.id] || [];
    const messages = raw.filter(isRenderableMessage);
    if (!messages.length) {
      chat._clawInitialWindowStart = 0;
      chat._clawInitialWindowEnd = 0;
      return `<div class="empty-list"><span data-icon="chat"></span><b>No local messages yet</b><p>This conversation will fill in as ClawLink syncs. Older history is requested inside the app when available.</p></div>`;
    }
    // Start with a warm, recent window. Older messages are already cached in
    // the local array and are prepended in small batches as the reader scrolls.
    const start = Math.max(0, messages.length - 120);
    chat._clawInitialWindowStart = start;
    chat._clawInitialWindowEnd = messages.length;
    const lastDayRef = { day: "" };
    return messages.slice(start).map((message) => messageRowHtml(message, chat, lastDayRef)).join("") + (state.typing[chat.id] ? '<div class="typing-indicator" aria-live="polite"><span class="typing-bubble"><i></i><i></i><i></i></span></div>' : "");
  }

  function messageRenderSignature(message) {
    return [message.id, message.timestamp, message.body, message.status, message.pending ? 1 : 0,
      message.mediaUrl || "", message.filename || "", message.mediaDesc || "", message.reaction || "",
      message.senderAvatar || ""].join("\u0001");
  }

  function updateVisibleConversationMessages() {
    const scroll = $("#message-scroll");
    const chat = state.chats.find((item) => item.id === state.selectedId);
    if (!scroll || !chat) return;
    const raw = state.messages[chat.id] || [];
    const messages = raw.filter(isRenderableMessage);
    const wasAtBottom = scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 48;
    const previousTop = scroll.scrollTop;
    const sameChat = scroll._clawChatId === chat.id && scroll.dataset.clawRendered === "1";
    const start = wasAtBottom
      ? Math.max(0, messages.length - 120)
      : Math.min(Math.max(0, Number(scroll._clawWindowStart) || 0), Math.max(0, messages.length - 1));
    const visible = messages.slice(start);
    const shownIds = scroll._clawShownIds || [];
    const shownSigs = scroll._clawShownSigs || [];
    // Append-only updates avoid rebuilding and re-decoding every older bubble.
    let canAppend = sameChat && visible.length > shownIds.length && shownIds.length > 0;
    if (canAppend) {
      for (let i = 0; i < shownIds.length; i++) {
        if (!visible[i] || messageRenderSignature(visible[i]) !== shownSigs[i]) { canAppend = false; break; }
      }
    }
    if (canAppend) {
      const lastDayRef = { day: scroll._clawLastDay || "" };
      const holder = document.createElement("div");
      holder.innerHTML = visible.slice(shownIds.length).map((message) => messageRowHtml(message, chat, lastDayRef)).join("");
      scroll.querySelector(".typing-indicator")?.remove();
      while (holder.firstChild) scroll.appendChild(holder.firstChild);
      scroll._clawLastDay = lastDayRef.day;
    } else {
      const lastDayRef = { day: "" };
      scroll.innerHTML = visible.length
        ? visible.map((message) => messageRowHtml(message, chat, lastDayRef)).join("") + (state.typing[chat.id] ? '<div class="typing-indicator" aria-live="polite"><span class="typing-bubble"><i></i><i></i><i></i></span></div>' : "")
        : `<div class="empty-list"><span data-icon="chat"></span><b>No local messages yet</b><p>This conversation will fill in as ClawLink syncs. Older history is requested inside the app when available.</p></div>`;
      if (visible.length) hydrateIcons(scroll);
      scroll._clawLastDay = lastDayRef.day;
      pauseDetachedAudio();
    }
    scroll._clawWindowStart = start;
    scroll._clawWindowEnd = messages.length;
    scroll._clawShownIds = visible.map((message) => message.id);
    scroll._clawShownSigs = visible.map(messageRenderSignature);
    scroll._clawChatId = chat.id;
    scroll.dataset.clawRendered = "1";
    scroll.scrollTop = wasAtBottom ? scroll.scrollHeight : Math.min(previousTop, scroll.scrollHeight);
    chatEdgeLight.refresh();
  }

  // Light a composer's top edge when a message bubble touches/crosses it.
  // Bubble positions are measured once (start/resize/scroll-end) so scrolling
  // never performs per-bubble layout reads inside the animation frame.
  function createEdgeLight(getScroll, getDock) {
    let scroll = null;
    let dock = null;
    let raf = 0;
    let settleTimer = 0;
    let bubbles = [];
    let scrollTopViewport = 0;
    let dockTopViewport = 0;
    let active = false;

    function measure() {
      if (!scroll?.isConnected || !dock?.isConnected) return;
      const scrollRect = scroll.getBoundingClientRect();
      const dockRect = dock.getBoundingClientRect();
      scrollTopViewport = scrollRect.top;
      dockTopViewport = dockRect.top;
      const list = scroll.querySelectorAll('.message-bubble');
      const next = new Array(list.length);
      const base = scroll.scrollTop;
      for (let i = 0; i < list.length; i++) {
        const rect = list[i].getBoundingClientRect();
        next[i] = [rect.top - scrollRect.top + base, rect.bottom - scrollRect.top + base];
      }
      bubbles = next;
      paint();
    }

    function paint() {
      if (!scroll?.isConnected || !dock?.isConnected) return;
      // Position of the composer's top edge in the scroll container's content coordinates.
      const edge = scroll.scrollTop + (dockTopViewport - scrollTopViewport);
      let crossed = false;
      // Bubbles are in DOM order (ascending top). Walk from the end only while
      // their bottom can still reach the edge.
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const top = bubbles[i][0], bottom = bubbles[i][1];
        if (bottom < edge - 4) break;
        if (top <= edge + 3 && bottom >= edge - 3) { crossed = true; break; }
      }
      if (crossed !== active) {
        active = crossed;
        dock.classList.toggle('message-edge-active', crossed);
      }
    }

    function queue() {
      if (!raf) raf = requestAnimationFrame(() => { raf = 0; paint(); });
      // Re-measure after the user stops scrolling (lazy media may change heights).
      clearTimeout(settleTimer);
      settleTimer = setTimeout(measure, 140);
    }
    function refresh() { queue(); measure(); }
    function stop() {
      if (raf) cancelAnimationFrame(raf);
      raf = 0;
      clearTimeout(settleTimer);
      scroll?.removeEventListener('scroll', queue);
      window.removeEventListener('resize', refresh);
      dock?.classList.remove('message-edge-active');
      active = false;
      bubbles = [];
      scroll = null; dock = null;
    }
    function start() {
      stop();
      scroll = getScroll();
      dock = getDock();
      if (!scroll || !dock) return;
      scroll.addEventListener('scroll', queue, { passive: true });
      window.addEventListener('resize', refresh, { passive: true });
      measure();
    }
    return { start, stop, refresh };
  }

  const chatEdgeLight = createEdgeLight(
    () => $('#message-scroll'),
    () => $('#app-shell.chat-open nav.bottom-nav.chat-composer-dock'),
  );
  const assistantEdgeLight = createEdgeLight(
    () => $('#assistant-scroll'),
    () => $('#assistant-form'),
  );

  function renderConversation() {
    const pane = $("#conversation-pane");
    if (!pane) return;
    const persistentWallpaperVideo = pane.querySelector(":scope > .chat-wallpaper-video");
    const persistentWallpaperAudioToggle = pane.querySelector(":scope > .wallpaper-video-audio-toggle");
    const previousScroll = $("#message-scroll");
    const previousInput = $("#chat-input");
    const wasAtBottom = !previousScroll || previousScroll.scrollHeight - previousScroll.scrollTop - previousScroll.clientHeight < 48;
    const previousScrollTop = previousScroll?.scrollTop || 0;
    const restoreInputFocus = Boolean(previousInput && document.activeElement === previousInput);
    const selectionStart = previousInput?.selectionStart ?? 0;
    const selectionEnd = previousInput?.selectionEnd ?? selectionStart;
    const chat = state.chats.find((item) => item.id === state.selectedId);
    if (!chat) {
      chatEdgeLight.stop();
      pane.innerHTML = `<div class="conversation-empty"><div class="empty-conversation-content">
        <div class="empty-illustration" data-icon="chat"></div>
        <h2>Your conversations,<br>with a little more intelligence.</h2>
        <p>Choose a conversation to read and reply. ClawLink keeps WhatsApp close, while the AI follows the rules you set.</p>
        <div class="empty-features"><span>${iconSvg("shield")}Local-first</span><span>${iconSvg("sparkles")}You control AI</span><span>${iconSvg("check")}Real WhatsApp</span></div>
      </div></div>`;
      hydrateIcons(pane);
      return;
    }
    const aiOn = chat.aiMode === "ALWAYS";
    const autoReadOn = (state.settings.audioReadEnabledChats || []).includes(chat.id) || (Boolean(state.settings.alwaysReadAllMessages) && !(state.settings.audioReadDisabledChats || []).includes(chat.id));
    pane.innerHTML = `<div class="conversation-header conversation-floating-controls">
      ${avatar(chat)}
      <div class="conversation-actions">
        <button class="ai-control ${aiOn ? "active" : ""}" id="chat-ai-toggle" aria-pressed="${aiOn}" title="${aiOn ? "AI replies on for this chat" : "AI replies off for this chat"}">${iconSvg("sparkles")}<span>${aiOn ? "AI on" : "AI off"}</span></button>
        <button class="icon-button chat-auto-read-indicator ${autoReadOn ? "is-on" : ""}" id="chat-read-aloud" aria-label="Read this conversation aloud" aria-pressed="${autoReadOn}" title="${autoReadOn ? "Automatic reading is enabled for this chat" : "Automatic reading is disabled for this chat"}">${iconSvg("volume")}</button>
        <button class="icon-button more-chat-action" id="chat-more" aria-label="More chat options" title="More options">${iconSvg("more")}</button>
      </div>
    </div>
    <div class="message-scroll" id="message-scroll">${renderMessages(chat)}</div>
    ${isMobileLayout() ? "" : '<div class="desktop-chat-dock" id="desktop-chat-dock"></div>'}
`;
    if (persistentWallpaperVideo) pane.prepend(persistentWallpaperVideo);
    if (persistentWallpaperAudioToggle) pane.append(persistentWallpaperAudioToggle);
    renderChatDock(chat);
    hydrateIcons(pane);
    autoDownloadPendingAudio(chat.id);
    pauseDetachedAudio();
    const scroll = $("#message-scroll");
    if (scroll) {
      const visibleMessages = (state.messages[chat.id] || []).filter(isRenderableMessage);
      scroll._clawWindowStart = Math.max(0, Number(chat._clawInitialWindowStart) || 0);
      scroll._clawWindowEnd = visibleMessages.length;
      const initialVisible = visibleMessages.slice(scroll._clawWindowStart);
      scroll._clawShownIds = initialVisible.map((message) => message.id);
      scroll._clawShownSigs = initialVisible.map(messageRenderSignature);
      scroll._clawChatId = chat.id;
      scroll.dataset.clawRendered = "1";
      scroll._clawLastDay = initialVisible.length ? dayLabel(initialVisible[initialVisible.length - 1].timestamp) : "";
      scroll._clawHistoryExhausted = false;
      scroll.scrollTop = wasAtBottom ? scroll.scrollHeight : Math.min(previousScrollTop, scroll.scrollHeight);
    }
    applyWallpaperToConversation();
    chatEdgeLight.start();
    $("#chat-ai-toggle")?.addEventListener("click", () => toggleChatAi(chat));
    $("#chat-read-aloud")?.addEventListener("click", () => {
      const enabledChats = new Set(state.settings.audioReadEnabledChats || []);
      const disabledChats = new Set(state.settings.audioReadDisabledChats || []);
      const currentlyEnabled = enabledChats.has(chat.id) || (Boolean(state.settings.alwaysReadAllMessages) && !disabledChats.has(chat.id));
      const next = !currentlyEnabled;
      if (next) { enabledChats.add(chat.id); disabledChats.delete(chat.id); }
      else { enabledChats.delete(chat.id); disabledChats.add(chat.id); }
      updateSettings({ audioReadEnabledChats: [...enabledChats], audioReadDisabledChats: [...disabledChats] });
      nativeCall("setChatNarrationEnabled", chat.id, next);
      renderConversation();
      toast(next ? "Automatic reading enabled for this chat." : "Automatic reading disabled for this chat.");
    });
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
  let stickerPickerAssistantMode = false;
  let stickerPickerReactionTarget = null;
  let stickerPickerTab = "emoji";
  let stickerPickerBusy = false;
  let stickerSearch = "";
  let stickerSearchOpen = false;
  let stickerCategory = "all";
  let stickerObjectUrls = [];
  let favoriteStickerIds = JSON.parse(localStorage.getItem("clawlink-favorite-stickers") || "[]");
  let gifRequestSequence = 0;
  const EMOJI_GROUPS = window.CLAWLINK_EMOJI_GROUPS || {};
  const EMOJI_ONLY_SET = new Set(Object.values(EMOJI_GROUPS).flat());
  let recentEmojis = (() => { try { const value=JSON.parse(localStorage.getItem("clawlink-recent-emojis")||"[]"); return Array.isArray(value)?value.filter(x=>typeof x==="string" && x.length<=16).slice(0,32):[]; } catch (_) { return []; } })();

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
    const id = `chat-${uid()}`;
    const cleanName = String(name || "").trim() || "Saved WhatsApp sticker";
    await saveStickerRecord({ id, name: cleanName, blob, mime: blob.type, source: "conversation" });
    toast("Sticker saved to your local library.");
    return id;
  }

  function promptStickerName({ title = "Save sticker", confirmLabel = "Save", defaultName = "", hint = "Give this sticker a name so you can search for it in your sticker library." } = {}) {
    return new Promise(resolve => {
      let settled = false;
      const finish = value => { if (settled) return; settled = true; resolve(value); };
      openModal(`<div class="modal-header"><div><h2>${esc(title)}</h2><p>${esc(hint)}</p></div><button class="icon-button" id="sticker-name-close" aria-label="Close">${iconSvg("x")}</button></div>
        <label class="sticker-name-field" for="sticker-name-input"><span>Sticker name</span><input id="sticker-name-input" type="text" maxlength="60" placeholder="e.g. Funny cat" value="${esc(defaultName)}" autocomplete="off"></label>
        <div class="modal-actions"><button type="button" class="button secondary" data-modal-close id="sticker-name-cancel">Cancel</button><button type="button" class="button primary" id="sticker-name-save">${esc(confirmLabel)}</button></div>`);
      const input = $("#sticker-name-input");
      const save = () => {
        const value = String(input?.value || "").trim();
        if (!value) { toast("Enter a name for this sticker.", "warning"); input?.focus(); return; }
        finish(value); closeModal();
      };
      const cancel = () => { finish(null); closeModal(); };
      $("#sticker-name-save")?.addEventListener("click", save);
      $("#sticker-name-cancel")?.addEventListener("click", cancel);
      $("#sticker-name-close")?.addEventListener("click", cancel);
      $("#modal-root .modal-backdrop")?.addEventListener("mousedown", event => { if (event.target === event.currentTarget) finish(null); });
      input?.addEventListener("keydown", event => { if (event.key === "Enter") { event.preventDefault(); save(); } });
      setTimeout(() => { input?.focus(); input?.select(); }, 60);
    });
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
    return { smileys:EMOJI_GROUPS.Smileys||[], people:EMOJI_GROUPS.People||[], nature:EMOJI_GROUPS.Nature||[], food:EMOJI_GROUPS.Food||[], travel:EMOJI_GROUPS.Travel||[], activities:EMOJI_GROUPS.Activities||[], objects:EMOJI_GROUPS.Objects||[], symbols:EMOJI_GROUPS.Symbols||[], flags:EMOJI_GROUPS.Flags||[] };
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
    const recentMarkup=`<section id="emoji-section-recent" class="emoji-group"><h4>Recents</h4>${recentEmojis.length?`<div>${recentEmojis.map(e=>`<button type="button" class="emoji-choice" data-emoji="${esc(e)}" aria-label="Insert ${esc(e)}">${e}</button>`).join("")}</div>`:`<p class="emoji-recents-empty">No recently used emojis yet.</p>`}</section>`;
    const groupMarkup=Object.entries(groups).map(([id,items])=>`<section id="emoji-section-${id}" class="emoji-group"><h4>${({smileys:"Smileys & people",people:"People & body",nature:"Animals & nature",food:"Food & drink",travel:"Travel & places",activities:"Activities",objects:"Objects",symbols:"Symbols",flags:"Flags"})[id]||id}</h4><div>${items.map(e=>`<button type="button" class="emoji-choice" data-emoji="${esc(e)}" aria-label="Insert ${esc(e)}">${e}</button>`).join("")}</div></section>`).join("");
    grid.innerHTML=recentMarkup+groupMarkup;
  }
  function stickerCategoryMarkup() {
    return `<button type="button" class="picker-category-button active" data-sticker-category="all" aria-label="Favourites and all stickers" title="Favourites first">★</button><button type="button" class="picker-category-button" data-sticker-category="saved" aria-label="Saved stickers" title="Saved">${iconSvg("sticker")}</button><button type="button" class="picker-category-button" data-sticker-category="online" aria-label="Online stickers" title="Online">＋</button>`;
  }
  async function renderStickerGrid() {
    const grid=$("#sticker-grid"); if(!grid)return;
    revokeStickerObjectUrls(); grid.classList.remove("emoji-grid");
    grid.innerHTML='<div class="sticker-empty">Loading stickers…</div>';
    try {
      const query=stickerSearch.trim().toLowerCase();
      const match=item=>((item.name||"")+" "+(item.code||"")).toLowerCase().includes(query);
      const savedItems=await listSavedStickers();
      const favItems=savedItems.filter(item=>favoriteStickerIds.includes(item.id));
      const onlineItems=onlineStickerItems();
      const savedTile=item=>{
        const url=URL.createObjectURL(item.blob); stickerObjectUrls.push(url);
        const fav=favoriteStickerIds.includes(item.id);
        return `<button type="button" class="gboard-sticker-tile${fav?" is-favourite":""}" data-sticker-send="${esc(item.id)}" aria-label="Send ${esc(item.name||"sticker")}" title="${esc(item.name||"sticker")}"><img src="${url}" alt="" loading="lazy">${fav?'<span class="sticker-fav-badge" aria-hidden="true">★</span>':''}</button>`;
      };
      const onlineTile=item=>`<button type="button" class="gboard-sticker-tile" data-online-sticker-send="${esc(item.id)}" aria-label="Send ${esc(item.name)}" title="${esc(item.name)}"><img src="${esc(item.url)}" alt="" loading="lazy"></button>`;
      const createTile=`<button type="button" class="gboard-create-sticker" id="sticker-create-tile" aria-label="Create sticker"><span class="create-sticker-plus">＋</span><b>Create<br>sticker</b></button>`;
      const favFiltered=favItems.filter(match), savedFiltered=savedItems.filter(match), onlineFiltered=onlineItems.filter(match);
      const section=(id,title,body,empty)=>`<section class="sticker-section" id="sticker-section-${id}" data-sticker-section="${id}"><h4 class="sticker-section-title">${title}</h4><div class="sticker-section-grid">${body||`<div class="sticker-empty">${empty}</div>`}</div></section>`;
      const sections=[];
      if (stickerCategory==="all" || stickerCategory==="favorites") {
        const body=favFiltered.map(savedTile).join("");
        if (stickerCategory!=="all" || !query || body) sections.push(section("favourites","Favourites",body,query?"No matching favourite stickers.":"No favourites yet. Tap a sticker and choose Add to favourites."));
      }
      if (stickerCategory==="all" || stickerCategory==="saved") {
        const body=savedFiltered.map(savedTile).join("");
        if (stickerCategory!=="all" || !query || body) sections.push(section("saved","Saved",createTile+body,query?"No matching saved stickers.":"Save stickers from your chats and they will appear here."));
      }
      if (stickerCategory==="all" || stickerCategory==="online") {
        const body=onlineFiltered.map(onlineTile).join("");
        if (stickerCategory!=="all" || !query || body) sections.push(section("online","Online",body,query?"No matching online stickers.":"No online stickers found."));
      }
      if (!sections.length) { grid.innerHTML='<div class="sticker-empty">No matching stickers.</div>'; return; }
      grid.innerHTML=`<div class="sticker-sections">${sections.join("")}</div>`;
    } catch(error) { grid.innerHTML=`<div class="sticker-empty">${esc(error.message||"Sticker library unavailable.")}</div>`; }
  }
  async function loadGiphyResults(query="") {
    const grid=$("#sticker-grid"); if(!grid)return;
    grid.classList.remove("emoji-grid");
    const apiKey=(localStorage.getItem("clawlink-giphy-api-key")||window.CLAWLINK_GIPHY_API_KEY||"").trim();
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
  function openStickerPicker(chat, reactionTarget = null) {
    stickerPickerChatId=chat.id; stickerPickerAssistantMode=state.page==="assistant" && !reactionTarget; stickerPickerReactionTarget=reactionTarget; stickerPickerTab="emoji"; stickerCategory="all"; stickerSearch=""; stickerSearchOpen=false;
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
    const close=()=>{revokeStickerObjectUrls();picker?.remove();stickerPickerAssistantMode=false;stickerPickerReactionTarget=null;};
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
      else { $("#gboard-category-rail").innerHTML=stickerCategoryMarkup(); stickerCategory="all"; renderStickerGrid(); }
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
      const input=stickerPickerAssistantMode?$("#assistant-input"):$("#chat-input");if(!input)return;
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
      if(stickerButton){stickerCategory=stickerButton.dataset.stickerCategory;$$("[data-sticker-category]",picker).forEach(item=>item.classList.toggle("active",item===stickerButton));const content=$("#sticker-grid");if(content)content.scrollTop=0;renderStickerGrid();return;}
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
        if (stickerPickerReactionTarget) {
          const target = stickerPickerReactionTarget;
          close();
          applyMessageReaction(target.message, target.chat, value);
          return;
        }
        const input=stickerPickerAssistantMode?$("#assistant-input"):$("#chat-input");if(input){const start=input.selectionStart??input.value.length,end=input.selectionEnd??input.value.length;input.value=input.value.slice(0,start)+value+input.value.slice(end);input.setSelectionRange(start+value.length,start+value.length);input.dispatchEvent(new Event("input",{bubbles:true}));input.focus();}
        return;
      }
      if(event.target.closest("#sticker-create-tile")){ $("#sticker-local-file")?.click(); return; }
      const send=event.target.closest("[data-sticker-send]");
      const online=event.target.closest("[data-online-sticker-send]");
      const gif=event.target.closest("[data-giphy-send]");
      if (stickerPickerReactionTarget && (send || online || gif)) {
        toast("WhatsApp reactions support emoji only. Stickers and GIFs cannot be attached as reactions by the current message protocol.", "warning");
        return;
      }
      if(stickerPickerBusy)return;
      try {
        stickerPickerBusy=true;
        if(send){const item=(await listSavedStickers()).find(x=>x.id===send.dataset.stickerSend);if(!item)throw new Error("Saved sticker is unavailable.");if(stickerPickerAssistantMode){addAssistantFiles([new File([item.blob],item.name||"sticker.webp",{type:item.mime||item.blob.type||"image/webp"})]);close();}else{await sendStickerBlob(stickerPickerChatId,item.blob,item.name,"");close();}}
        else if(online){const item=onlineStickerItems().find(x=>x.id===online.dataset.onlineStickerSend);if(!item)throw new Error("Sticker not found.");const response=await fetch(item.url);if(!response.ok)throw new Error("Could not load this sticker.");const blob=await response.blob();if(stickerPickerAssistantMode){addAssistantFiles([new File([blob],`${item.code}.png`,{type:blob.type||"image/png"})]);close();}else{await sendStickerBlob(stickerPickerChatId,blob,`${item.code}.png`,"");close();}}
        else if(gif){if(stickerPickerAssistantMode){const url=gif.dataset.giphyMp4||gif.dataset.giphyUrl;const response=await fetch(url);if(!response.ok)throw new Error("Could not load this GIF.");const blob=await response.blob();addAssistantFiles([new File([blob],gif.dataset.giphyMp4?"reaction.mp4":"reaction.gif",{type:blob.type||(gif.dataset.giphyMp4?"video/mp4":"image/gif")})]);close();}else{await sendGiphyItem(gif);close();}}
      } catch(error){toast(error.message||"Media action failed.","error");}
      finally{stickerPickerBusy=false;}
    });
    if(stickerPickerTab==="emoji")renderEmojiGrid();
  }

  function renderChatDock(chat) {
    const mobile = isMobileLayout();
    const nav = mobile ? $(".bottom-nav") : $("#desktop-chat-dock");
    if (!nav) return;
    if (mobile) {
      // Park the Assistant composer before reusing its shared bottom slot.
      if ($("#assistant-form")?.parentElement === nav) {
        homeAssistantComposer();
        nav.classList.remove("assistant-composer-dock");
      }
      $("#app-shell")?.classList.remove("assistant-chat-open");
      nav.hidden = false;
      nav.classList.add("chat-composer-dock");
      nav.classList.remove("assistant-composer-dock");
      nav.classList.toggle("ai-active", chat.aiMode === "ALWAYS");
      nav.setAttribute("aria-label", chat.aiMode === "ALWAYS" ? "Message composer, AI active" : "Message composer");
    }
    // The existing navbar stays intact; only its controls transition in chat mode.
    // On desktop/tablet layouts the same composer renders in the conversation footer.
    nav.innerHTML =
      '<div class="chat-reply-bar" id="chat-reply-bar" hidden>' +
        '<span class="chat-reply-accent" aria-hidden="true"></span>' +
        '<span class="chat-reply-copy"><b id="chat-reply-name"></b><span id="chat-reply-text"></span></span>' +
        '<button class="chat-reply-cancel" id="chat-reply-cancel" type="button" aria-label="Cancel reply">' + iconSvg("x") + '</button>' +
      '</div>' +
      '<button class="chat-dock-back" id="chat-dock-back" type="button" aria-label="Back to conversations" title="Back to chats">' + iconSvg("chevron-left") + '</button>' +
      '<textarea class="chat-nav-input" id="chat-input" rows="1" maxlength="100000" aria-label="Message ' + esc(chat.name) + '" placeholder="Message">' + esc(state.composerDrafts[chat.id] || "") + '</textarea>' +
      '<input id="chat-media-input" type="file" accept="*/*" hidden>' +
      '<button class="chat-nav-sticker" id="chat-stickers" type="button" aria-label="Open sticker library" title="Stickers">' + iconSvg("sticker") + '</button>' +
      '<button class="chat-nav-image" id="chat-attach" type="button" aria-label="Attach a file" title="Attach photo, video, audio, sticker or document">' + iconSvg("paperclip") + '</button>' +
      '<button class="chat-nav-mic" id="chat-record" type="button" aria-label="Record voice message" title="Tap to record">' + iconSvg("mic") + '</button>' +
      '<button class="chat-nav-send" id="chat-send" type="button" aria-label="Send message" hidden>' + iconSvg("send") + '</button>' +
      '';
    $("#chat-dock-back")?.addEventListener("click", closeConversation);
    $("#chat-reply-cancel")?.addEventListener("click", () => { clearReplyTarget(chat.id); });
    updateReplyBar(chat.id);
    const input = $("#chat-input");
    const resizeComposer = () => {
      if (!input) return;
      const wasExpanded = nav.classList.contains("composer-expanded");
      // Measure wrapping in the original compact layout so switching to the
      // full-width row cannot immediately undo itself and cause layout flicker.
      if (wasExpanded) nav.classList.remove("composer-expanded");
      input.style.height = "auto";
      const compactHeight = input.scrollHeight;
      const expanded = compactHeight > 42;
      nav.classList.toggle("composer-expanded", expanded);
      input.style.height = "auto";
      const maxHeight = Math.min(136, Math.max(96, Math.floor(window.innerHeight * 0.22)));
      const contentHeight = input.scrollHeight;
      input.style.setProperty("height", Math.min(contentHeight, maxHeight) + "px", "important");
      input.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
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
    const messageScroll = $("#message-scroll");
    let historyScrollFrame = 0;
    messageScroll?.addEventListener("scroll", () => {
      if (historyScrollFrame) return;
      historyScrollFrame = requestAnimationFrame(() => {
        historyScrollFrame = 0;
        // Load the next older batch well before the reader reaches the top.
        if (messageScroll.scrollTop < 620) loadOlderMessageBatch(chat, messageScroll);
      });
    }, { passive: true });
    let mediaHoldTimer = 0;
    let heldMediaTarget = null;
    let suppressMediaClick = false;
    messageScroll?.addEventListener("pointerdown", event => {
      const target = event.target.closest("[data-media-kind]");
      if (!target || event.pointerType === "mouse" && event.button !== 0) return;
      // Message rows use one unified long-press sheet so media, stickers and
      // text messages all expose the same reaction controls.
      if (target.closest(".message-row")) return;
      heldMediaTarget = target;
      suppressMediaClick = false;
      mediaHoldTimer = window.setTimeout(() => {
        mediaHoldTimer = 0;
        suppressMediaClick = true;
        showMessageMediaActions(target);
      }, 550);
    });
    const cancelMediaHold = () => {
      if (mediaHoldTimer) window.clearTimeout(mediaHoldTimer);
      mediaHoldTimer = 0;
    };
    messageScroll?.addEventListener("pointerup", cancelMediaHold);
    messageScroll?.addEventListener("pointercancel", cancelMediaHold);
    messageScroll?.addEventListener("pointerleave", cancelMediaHold);
    messageScroll?.addEventListener("pointerdown", event => {
      const wave = event.target.closest("[data-audio-wave]");
      if (!wave) return;
      const player = wave.closest("[data-audio-player]");
      if (!player) return;
      const c = ensureAudioController(player);
      if (!c) return;
      event.preventDefault();
      try { wave.setPointerCapture(event.pointerId); } catch (_) {}
      c.dragging = true;
      const ratioAt = ev => {
        const rect = wave.getBoundingClientRect();
        return Math.min(1, Math.max(0, rect.width > 0 ? (ev.clientX - rect.left) / rect.width : 0));
      };
      const paint = ev => { c.dragRatio = ratioAt(ev); updateAudioUi(c); };
      const finish = ev => {
        if (ev && ev.type !== "pointercancel") c.dragRatio = ratioAt(ev);
        wave.removeEventListener("pointermove", paint);
        wave.removeEventListener("pointerup", finish);
        wave.removeEventListener("pointercancel", finish);
        const targetRatio = c.dragRatio;
        seekAudioTo(c, targetRatio);
      };
      paint(event);
      wave.addEventListener("pointermove", paint);
      wave.addEventListener("pointerup", finish);
      wave.addEventListener("pointercancel", finish);
    });
    messageScroll?.addEventListener("keydown", event => {
      const wave = event.target.closest("[data-audio-wave]");
      if (!wave) return;
      const player = wave.closest("[data-audio-player]");
      if (!player) return;
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        toggleAudioPlayer(player);
        return;
      }
      let delta = 0;
      if (event.key === "ArrowRight" || event.key === "ArrowUp") delta = 5;
      else if (event.key === "ArrowLeft" || event.key === "ArrowDown") delta = -5;
      else if (event.key === "Home") delta = -Infinity;
      else if (event.key === "End") delta = Infinity;
      else return;
      event.preventDefault();
      const c = ensureAudioController(player);
      if (!c) return;
      const duration = Number.isFinite(c.audio.duration) && c.audio.duration > 0 ? c.audio.duration : c.duration;
      if (!duration) return;
      const base = c.pendingSeekRatio != null ? c.pendingSeekRatio * duration : c.audio.currentTime;
      const next = delta === -Infinity ? 0 : delta === Infinity ? duration : Math.min(duration, Math.max(0, base + delta));
      seekAudioTo(c, next / duration);
    });
    messageScroll?.addEventListener("click", async event => {
      const audioToggle = event.target.closest("[data-audio-toggle]");
      if (audioToggle) {
        event.preventDefault();
        const player = audioToggle.closest("[data-audio-player]");
        if (player) toggleAudioPlayer(player);
        return;
      }
      const audioSpeed = event.target.closest("[data-audio-speed]");
      if (audioSpeed) {
        event.preventDefault();
        const player = audioSpeed.closest("[data-audio-player]");
        if (player) cycleAudioSpeed(player);
        return;
      }
      const mediaTarget = event.target.closest("[data-media-kind]");
      if (mediaTarget) {
        event.preventDefault();
        if (suppressMediaClick) { suppressMediaClick = false; return; }
        if (mediaTarget.dataset.mediaKind === "sticker") {
          if (showMessageMediaActions(mediaTarget)) return;
        }
        showMessageMediaPreview(mediaTarget);
        return;
      }
      const linkTarget = event.target.closest("[data-open-link]");
      if (linkTarget) {
        event.preventDefault();
        if (!nativeCall("openExternalLink", linkTarget.dataset.openLink)) toast("No app could open this link.", "error");
        return;
      }
      const fetchTarget = event.target.closest("[data-download-message-id]");
      if (fetchTarget) {
        event.preventDefault();
        fetchTarget.disabled = true;
        const requested = nativeCall("downloadMedia", fetchTarget.dataset.downloadChatId || chat.id, fetchTarget.dataset.downloadMessageId);
        if (requested === true || requested === "true") {
          fetchTarget.textContent = "Downloading…";
          toast("ClawLink is downloading the attachment.");
        } else {
          fetchTarget.disabled = false;
          toast("This attachment is not available for in-app download.", "error");
        }
        return;
      }
      const downloadTarget = event.target.closest("[data-save-media-url]");
      if (downloadTarget) {
        event.preventDefault();
        downloadTarget.disabled = true;
        const saved = nativeCall("saveMedia", downloadTarget.dataset.saveMediaUrl, downloadTarget.dataset.saveMediaName || "ClawLink-attachment");
        if (saved === true || saved === "true") {
          downloadTarget.textContent = "✓ Downloaded";
          toast("Attachment saved to Downloads/ClawLink.");
        } else {
          downloadTarget.disabled = false;
          toast("Could not download this attachment.", "error");
        }
        return;
      }
      const openTarget = event.target.closest("[data-open-media]");
      if (openTarget) {
        event.preventDefault();
        if (!nativeCall("openMedia", openTarget.dataset.openMedia)) toast("No app can open this attachment.", "error");
        return;
      }
      const button = event.target.closest("[data-save-sticker-url]");
      if (!button || button.disabled) return;
      button.disabled = true;
      try {
        const chosen = await promptStickerName({ title: "Save sticker", confirmLabel: "Save", defaultName: String(button.dataset.saveStickerName || "").replace(/\.[a-z0-9]{2,5}$/i, "").trim() });
        if (!chosen) { button.disabled = false; return; }
        await saveIncomingSticker(button.dataset.saveStickerUrl, chosen); button.textContent = "✓ Saved";
      }
      catch (error) { toast(error.message || "Could not save this sticker.", "error"); button.disabled = false; }
    });
    const handleMedia = event => {
      const file = event.target.files?.[0]; if (!file) return;
      if (file.size > 16 * 1024 * 1024) { toast("Choose a file up to 16 MB.", "error"); event.target.value = ""; return; }
      const reader = new FileReader();
      reader.onerror = () => toast("That file could not be read.", "error");
      reader.onload = () => {
        if (!bridge) { toast("Media sending is available in the Android app.", "error"); return; }
        const caption = String($("#chat-input")?.value || "").trim();
        const audioFile = file.type.startsWith("audio/");
        const result = parseJson(nativeCall("sendMedia", chat.id, String(reader.result || ""), file.name || "Attachment", caption, false, false), null);
        if (!result || result.error) { toast(result?.error || "Could not send this attachment.", "error"); return; }
        state.composerDrafts[chat.id] = ""; if ($("#chat-input")) $("#chat-input").value = ""; syncSend();
        toast(audioFile ? "Audio file queued inside ClawLink." : "Attachment queued inside ClawLink.");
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
    setupBubbleGestures(messageScroll, chat);
    syncSend();
  }

  // WhatsApp-style message gestures: swipe a bubble right to reply, long-press
  // it to open the action sheet (reactions, reply, copy, delete).
  function setupBubbleGestures(messageScroll, chat) {
    if (!messageScroll) return;
    let gesture = null;
    const LONG_PRESS_MS = 460;
    const SWIPE_START = 9;
    const SWIPE_REPLY_AT = 58;
    const MOVE_CANCEL = 10;
    const findMessage = (row) => {
      const id = row?.dataset?.messageId;
      if (!id) return null;
      return (state.messages[chat.id] || []).find((message) => String(message.id) === String(id)) || null;
    };
    const resetBubble = (g) => {
      if (!g) return;
      g.bubble.style.transform = "";
      g.bubble.classList.remove("is-swiping");
      g.row.classList.remove("swipe-reply-active");
      g.row.style.removeProperty("--swipe-reply");
    };
    const cancelGesture = () => {
      if (!gesture) return;
      clearTimeout(gesture.timer);
      resetBubble(gesture);
      gesture = null;
    };
    messageScroll.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (gesture) return;
      const bubble = event.target.closest(".message-bubble");
      if (!bubble) return;
      if (event.target.closest("[data-audio-wave], [data-audio-toggle], [data-audio-speed], [data-media-kind], button, a, input, textarea, select")) return;
      const row = bubble.closest(".message-row");
      if (!row || !row.dataset.messageId) return;
      const g = { bubble, row, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, dragging: false, fired: false, timer: 0 };
      gesture = g;
      g.timer = window.setTimeout(() => {
        if (gesture !== g || g.dragging) return;
        g.fired = true;
        const message = findMessage(row);
        resetBubble(g);
        gesture = null;
        if (message) openMessageActions(message, chat);
      }, LONG_PRESS_MS);
    });
    messageScroll.addEventListener("pointermove", (event) => {
      const g = gesture;
      if (!g || event.pointerId !== g.pointerId) return;
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      if (!g.dragging) {
        if (Math.abs(dy) > MOVE_CANCEL && Math.abs(dy) >= Math.abs(dx)) { cancelGesture(); return; }
        if (dx > SWIPE_START && dx > Math.abs(dy) * 1.35) {
          g.dragging = true;
          clearTimeout(g.timer);
          g.bubble.classList.add("is-swiping");
          g.row.classList.add("swipe-reply-active");
        } else if (dx < -SWIPE_START && Math.abs(dx) > Math.abs(dy) * 1.35) {
          cancelGesture();
          return;
        }
      }
      if (!g.dragging) return;
      const pull = Math.min(dx * 0.55, 82);
      g.bubble.style.transform = `translateX(${Math.max(0, pull)}px)`;
      g.row.style.setProperty("--swipe-reply", Math.min(1, Math.max(0, dx / SWIPE_REPLY_AT)).toFixed(2));
    });
    const finish = (event) => {
      const g = gesture;
      if (!g || event.pointerId !== g.pointerId) return;
      clearTimeout(g.timer);
      const dx = event.clientX - g.startX;
      const reply = g.dragging && dx >= SWIPE_REPLY_AT && event.type !== "pointercancel";
      const message = reply ? findMessage(g.row) : null;
      resetBubble(g);
      gesture = null;
      if (message) setReplyTarget(chat, message);
    };
    messageScroll.addEventListener("pointerup", finish);
    messageScroll.addEventListener("pointercancel", finish);
    messageScroll.addEventListener("scroll", () => { if (gesture && !gesture.dragging) cancelGesture(); }, { passive: true });
  }

  function updateReplyBar(chatId) {
    const bar = $("#chat-reply-bar");
    if (!bar) return;
    const target = state.replyTo && (!chatId || state.replyTo.chatId === chatId) ? state.replyTo : null;
    if (!target) { bar.hidden = true; return; }
    bar.hidden = false;
    const name = $("#chat-reply-name");
    const text = $("#chat-reply-text");
    if (name) name.textContent = target.sender || "Replying";
    if (text) text.textContent = target.body || "";
  }

  function setReplyTarget(chat, message) {
    if (!chat || !message) return;
    const body = String(message.body || "").trim() || MEDIA_MESSAGE_LABELS[message.type] || "Message";
    state.replyTo = {
      chatId: chat.id,
      messageId: String(message.id || ""),
      sender: message.fromMe ? "You" : String(message.sender || "Message"),
      body: body.slice(0, 180),
    };
    updateReplyBar(chat.id);
    if (navigator.vibrate) { try { navigator.vibrate(8); } catch (_) {} }
    const input = $("#chat-input");
    if (input) input.focus({ preventScroll: true });
  }

  function clearReplyTarget(chatId) {
    if (chatId && state.replyTo && state.replyTo.chatId !== chatId) return;
    state.replyTo = null;
    updateReplyBar(chatId);
  }

  function applyMessageReaction(message, chat, emoji) {
    if (!message || !chat || !bridge || !message.id || String(message.id).startsWith("local-")) {
      toast("Reactions are available only for synced WhatsApp messages.", "warning");
      return;
    }
    const current = String(message.reaction || "");
    const next = emoji === current ? "" : String(emoji || "");
    const ok = nativeCall("react", chat.id, String(message.id), next);
    if (ok === null || ok === false || ok === "false") {
      toast("Could not send that reaction.", "error");
      return;
    }
    message.reaction = next;
    updateVisibleConversationMessages();
  }

  function openMessageActions(message, chat) {
    if (!message || !chat) return;
    const bodyText = String(message.body || "").trim();
    const label = MEDIA_MESSAGE_LABELS[message.type] || "Message";
    const preview = (bodyText || label).slice(0, 160);
    const current = String(message.reaction || "");
    const canReact = Boolean(bridge && message.id && !String(message.id).startsWith("local-"));
    const canDelete = Boolean(bridge && message.id && !String(message.id).startsWith("local-"));
    const quick = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
    if (navigator.vibrate) { try { navigator.vibrate(12); } catch (_) {} }
    openModal(`<div class="menu-sheet-handle" aria-hidden="true"></div>
      ${canReact ? `<div class="reaction-strip" role="group" aria-label="React to this message">${quick.map((emoji) => `<button type="button" class="reaction-pick${current === emoji ? " is-active" : ""}" data-react-emoji="${emoji}" aria-label="React with ${emoji}">${emoji}</button>`).join("")}${current ? `<button type="button" class="reaction-pick reaction-clear" data-react-emoji="" aria-label="Remove reaction">${iconSvg("x")}</button>` : ""}<button type="button" class="reaction-pick reaction-more" data-react-more aria-label="More reactions" title="More reactions">+</button></div>` : ""}
      <div class="message-action-preview"><b>${esc(message.fromMe ? "You" : (message.sender || "Message"))}</b><span>${esc(preview)}</span></div>
      <div class="overflow-menu-list menu-sheet-list message-action-list">
        <button type="button" data-message-action="reply">${iconSvg("reply")}<span><b>Reply</b><small>Quote this message in your reply</small></span></button>
        ${bodyText ? `<button type="button" data-message-action="copy">${iconSvg("copy")}<span><b>Copy text</b><small>Copy the message to the clipboard</small></span></button>` : ""}
        ${canDelete ? `<button type="button" data-message-action="delete" class="menu-danger">${iconSvg("trash")}<span><b>Delete message</b><small>Remove it from ClawLink on this device</small></span></button>` : ""}
      </div>`, "menu-sheet");
    $$("[data-react-emoji]").forEach((button) => button.addEventListener("click", () => {
      const emoji = button.dataset.reactEmoji || "";
      closeModal();
      applyMessageReaction(message, chat, emoji);
    }));
    $$("[data-react-more]").forEach((button) => button.addEventListener("click", () => {
      closeModal();
      openStickerPicker(chat, { message, chat, current });
    }));
    $$("[data-message-action]").forEach((button) => button.addEventListener("click", async () => {
      const action = button.dataset.messageAction;
      closeModal();
      if (action === "reply") {
        setReplyTarget(chat, message);
      } else if (action === "copy") {
        try { await navigator.clipboard.writeText(bodyText); toast("Message text copied."); }
        catch (_) {
          try {
            const helper = document.createElement("textarea");
            helper.value = bodyText; helper.style.position = "fixed"; helper.style.opacity = "0";
            document.body.appendChild(helper); helper.select(); document.execCommand("copy"); helper.remove();
          } catch (__) { toast("Could not copy the message text.", "error"); }
        }
      } else if (action === "delete") {
        const raw = nativeCall("deleteMessage", chat.id, String(message.id));
        if (raw === null || raw === false || raw === "false") { toast("Could not delete that message.", "error"); return; }
        state.messages[chat.id] = (state.messages[chat.id] || []).filter((item) => String(item.id) !== String(message.id));
        updateVisibleConversationMessages();
        loadSnapshot();
        renderChats();
      }
    }));
  }

  function restoreBottomNav() {
    const nav = $(".bottom-nav");
    homeAssistantComposer();
    if (nav) {
      const docked = nav.classList.contains("chat-composer-dock") || nav.classList.contains("assistant-composer-dock");
      if (docked && bottomNavTemplate) {
        nav.innerHTML = bottomNavTemplate;
        hydrateIcons(nav);
      }
      nav.classList.remove("chat-composer-dock", "assistant-composer-dock", "ai-active", "composer-expanded");
      nav.setAttribute("aria-label", "Primary navigation");
      nav.hidden = false;
    }
    $("#app-shell")?.classList.remove("chat-open", "assistant-chat-open");
  }

  function closeConversation() {
    stopAssistantTypingSound();
    clearReplyTarget();
    $("#sticker-picker")?.remove();
    chatEdgeLight.stop();
    $("#page-chats").classList.remove("chat-open");
    $(".app-shell")?.classList.remove("chat-open");
    if (isMobileLayout()) {
      restoreBottomNav();
      state.selectedId = null;
      // Keep the already-rendered chat rows in place while a conversation is
      // open. Rebuilding a large list on every return caused a blank pause.
      // Chat/message sync handlers already refresh the list when its data changes.
      const list = $("#chat-list");
      if (list?.children.length) {
        $$(".chat-row", list).forEach(row => row.classList.remove("selected"));
      } else {
        renderChats();
      }
      renderConversation();
      updateUnread();
    }
    nativeCall("setChatWallpaper", "");
    syncSystemBarIcons();
  }

  function toggleChatAi(chat) {
    if (chat.aiMode === "ALWAYS") {
      chat.aiMode = "NEVER";
      nativeCall("setChatMode", chat.id, "NEVER");
    } else {
      chat.aiMode = "ALWAYS";
      nativeCall("setChatMode", chat.id, "ALWAYS");
    }
    renderChats();
    renderConversation();
  }

  function sendChatMessage(chat) {
    const input = $("#chat-input");
    const text = String(input?.value || "").trim();
    if (!text) { input?.focus(); return; }
    if (bridge) {
      const replyTarget = state.replyTo && state.replyTo.chatId === chat.id ? state.replyTo : null;
      const quotedId = replyTarget?.messageId || null;
      const raw = quotedId ? nativeCall("sendMessage", chat.id, text, quotedId) : nativeCall("sendMessage", chat.id, text);
      const result = parseJson(raw, null);
      if (!result || result.error) {
        toast(result?.error || "Could not send that message.", "error");
        return;
      }
      state.composerDrafts[chat.id] = "";
      state.messages[chat.id] = state.messages[chat.id] || [];
      state.messages[chat.id].push({ id: `local-${result.requestId}`, body: text, sender: "Me", timestamp: Date.now(), fromMe: true, type: "chat", pending: true, quotedId: quotedId || "", quotedBody: replyTarget?.body || "", quotedSender: replyTarget?.sender || "" });
      if (replyTarget) clearReplyTarget(chat.id);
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


  function renderAssistant() {
    const content = $("#assistant-content");
    if (!content) return;
    const renderKey = JSON.stringify(state.assistant.map(m => [m.role, m.body, m.timestamp, m.fromMe]));
    if (content.dataset.renderKey !== renderKey) {
      const scroll = $("#assistant-scroll");
      const wasNearBottom = !scroll || scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 100;
      content.dataset.renderKey = renderKey;
      let lastAssistantDay = "";
      content.innerHTML = state.assistant.map(message => {
        const own = message.role === "user" || message.fromMe;
        const body = own ? esc(message.body) : assistantMarkdown(message.body);
        const day = dayLabel(message.timestamp);
        const divider = day !== lastAssistantDay ? `<div class="day-divider"><span>${esc(day)}</span></div>` : "";
        lastAssistantDay = day;
        const receipt = own ? `<span class="message-status is-delivered" role="img" aria-label="Sent to assistant" title="Sent"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m2 12 4 4L16 6"/><path d="m11 14 2 2L23 6"/></svg></span>` : "";
        return `${divider}<div class="message-row ${own ? "own" : ""}"><div class="message-bubble"><div class="message-text">${body}</div><div class="message-meta"><span>${esc(fullTime(message.timestamp))}</span>${receipt}</div></div></div>`;
      }).join("");
      if (scroll && wasNearBottom) scroll.scrollTop = scroll.scrollHeight;
    }
    renderAssistantDock();
    applyWallpaperToConversation($("#page-assistant"), true);
  }

  // The Assistant keeps the primary bottom navigation fully visible. Its
  // composer is a separate, solid dock inside the assistant page, directly
  // above the floating navigation bar.
  function renderAssistantDock() {
    const page = $("#page-assistant");
    const nav = $(".bottom-nav");
    const form = $("#assistant-form");
    if (!page || !nav || !form) return;
    const active = state.page === "assistant" && page.classList.contains("active");
    if (active) {
      if (form.parentElement !== page || (nav.classList.contains("assistant-composer-dock") || nav.classList.contains("chat-composer-dock"))) {
        if (bottomNavTemplate && (nav.classList.contains("assistant-composer-dock") || nav.classList.contains("chat-composer-dock"))) {
          nav.innerHTML = bottomNavTemplate;
          hydrateIcons(nav);
          nav.classList.remove("assistant-composer-dock", "chat-composer-dock", "ai-active", "composer-expanded");
          nav.setAttribute("aria-label", "Primary navigation");
        }
      }
      homeAssistantComposer();
      // Keep the DOM order explicit: transcript, attachments, composer.
      const scroll = $("#assistant-scroll");
      const tray = $("#assistant-attachments");
      if (scroll && scroll.parentElement === page) {
        if (tray) page.appendChild(tray);
        page.appendChild(form);
      }
      nav.hidden = true;
      form.hidden = false;
      $("#app-shell")?.classList.add("assistant-chat-open");
      renderAssistantAttachments();
      syncAssistantComposer();
      hydrateIcons(form);
      if (tray) hydrateIcons(tray);
      assistantEdgeLight.start();
    } else {
      homeAssistantComposer();
      assistantEdgeLight.stop();
      $("#app-shell")?.classList.remove("assistant-chat-open");
    }
  }

  function renderAssistantAttachments() {
    const tray = $("#assistant-attachments");
    if (!tray) return;
    tray.hidden = assistantAttachments.length === 0;
    const icons = { image: "image", audio: "mic", text: "file", document: "file", video: "video", archive: "file", other: "file" };
    tray.innerHTML = assistantAttachments.map((file, index) =>
      '<span class="assistant-attachment-chip"><span data-icon="' + (icons[file.kind] || "file") + '"></span><span>' + esc(file.name) + '</span><button type="button" data-remove-assistant-file="' + index + '" aria-label="Remove ' + esc(file.name) + '">' + iconSvg("x") + '</button></span>'
    ).join("");
    hydrateIcons(tray);
  }

  function syncAssistantComposer() {
    const input = $("#assistant-input");
    const hasText = Boolean(input?.value.trim());
    const hasFiles = assistantAttachments.length > 0;
    const send = $("#assistant-send"), mic = $("#assistant-mic");
    if (send) send.hidden = !(hasText || hasFiles);
    if (mic) mic.hidden = hasText || hasFiles;
    if (!input) return;
    const nav = input.closest(".bottom-nav.assistant-composer-dock");
    const wasExpanded = Boolean(nav?.classList.contains("composer-expanded"));
    if (wasExpanded) nav.classList.remove("composer-expanded");
    input.style.height = "auto";
    const compactHeight = input.scrollHeight;
    if (nav) nav.classList.toggle("composer-expanded", compactHeight > 42);
    input.style.height = "auto";
    const maxHeight = Math.min(136, Math.max(96, Math.floor(window.innerHeight * .22)));
    const contentHeight = input.scrollHeight;
    input.style.setProperty("height", Math.min(contentHeight, maxHeight) + "px", "important");
    input.style.overflowY = contentHeight > maxHeight ? "auto" : "hidden";
  }

  function addAssistantFiles(fileList) {
    const extension = (name) => (name.split(".").pop() || "").toLowerCase();
    Array.from(fileList || []).forEach(file => {
      const ext = extension(file.name);
      const kind = ext === "svg" ? "text" : file.type.startsWith("image/") || ["jpg","jpeg","png","webp","gif","bmp","heic","tif","tiff"].includes(ext) ? "image"
        : file.type.startsWith("audio/") || ["mp3","m4a","ogg","opus","wav","aac","amr","flac"].includes(ext) ? "audio"
        : file.type.startsWith("video/") || ["mp4","m4v","mov","webm","mkv","3gp","avi"].includes(ext) ? "video"
        : file.type === "application/pdf" || ["pdf","docx","xlsx","pptx","rtf","odt","ods","odp","epub"].includes(ext) ? "document"
        : file.type === "application/zip" || ext === "zip" ? "archive"
        : file.type.startsWith("text/") || ["application/json","application/xml"].includes(file.type) || ["txt","md","csv","json","xml","html","htm","xhtml","css","js","log"].includes(ext) ? "text"
        : "other";
      if (assistantAttachments.length >= 12) { toast("You can attach up to 12 files at once.", "error"); return; }
      if (kind === "image" && file.size > 5900000) { toast(file.name + " is too large. Choose an image under 6 MB.", "error"); return; }
      if (kind === "audio" && file.size > 8000000) { toast(file.name + " is too large. Choose audio under 8 MB.", "error"); return; }
      if (file.size > 15 * 1024 * 1024) { toast(file.name + " is larger than 15 MB.", "error"); return; }
      const reader = new FileReader();
      reader.onerror = () => toast("Could not read " + file.name, "error");
      reader.onload = () => {
        const data = String(reader.result || "");
        if (assistantAttachments.length >= 12) { toast("You can attach up to 12 files at once.", "error"); return; }
        const total = assistantAttachments.reduce((sum, item) => sum + item.data.length, 0);
        if (total + data.length > 24000000) { toast("Attachments are too large together. Keep the total around 18 MB.", "error"); return; }
        assistantAttachments.push({ name:file.name, mime:file.type || "application/octet-stream", data, kind });
        renderAssistantAttachments(); syncAssistantComposer();
      };
      reader.readAsDataURL(file);
    });
  }

  function askAssistant(text) {
    if (state.settings.aiEnabled === false) { toast("AI is paused globally. Turn it on from AI controls.", "error"); return; }
    const clean = String(text || "").trim();
    if ((!clean && !assistantAttachments.length) || state.assistantLoading) return;
    state.assistantLoading = true;
    const attachments = assistantAttachments.slice();
    const requestId = uid();
    if (pendingAssistantRequest?.watchdog) clearTimeout(pendingAssistantRequest.watchdog);
    const display = clean || (attachments.length ? "Please review the attached file(s)." : "");
    const optimisticMessage = { role: "user", body: display + (attachments.length ? " [" + attachments.map(file => file.name).join(", ") + "]" : ""), timestamp: Date.now() };
    const discardOptimistic = () => {
      const index = state.assistant.indexOf(optimisticMessage);
      if (index >= 0) state.assistant.splice(index, 1);
    };
    pendingAssistantRequest = {
      requestId, text: clean, attachments, message: optimisticMessage, discardOptimistic,
      watchdog: setTimeout(() => {
        if (!pendingAssistantRequest || pendingAssistantRequest.requestId !== requestId) return;
        state.assistantLoading = false;
        pendingAssistantRequest = null;
        stopAssistantTypingSound();
        discardOptimistic();
        renderAssistant();
        toast("The AI request timed out. Your draft has been kept; check the provider connection and retry.", "error");
        syncAssistantComposer();
      }, 140000)
    };
    state.assistant.push(optimisticMessage);
    playAssistantSample("send"); stopAssistantTypingSound(); renderAssistant();
    // Keep the draft and attachments until the native AI request confirms success.
    syncAssistantComposer();
    if (bridge) {
      try {
        nativeCall("askAssistant", clean, "", requestId, JSON.stringify(attachments));
      } catch (error) {
        state.assistantLoading = false;
        pendingAssistantRequest = null;
        discardOptimistic();
        renderAssistant();
        toast("Could not start the AI request. Your message is still in the composer.", "error");
      }
    } else {
      setTimeout(() => {
        state.assistantLoading = false; stopAssistantTypingSound(); playAssistantSample("reply");
        state.assistant.push({ role:"assistant", body:"The AI bridge is unavailable in this preview. Open Clawlink on your phone to use the configured provider.", timestamp:Date.now() }); renderAssistant();
        pendingAssistantRequest = null;
      }, 850);
    }
  }

  function setupSwipeNavigation() {
    if (document.documentElement.dataset.swipeNavigationBound === "true") return;
    document.documentElement.dataset.swipeNavigationBound = "true";
    const tabs = ["chats", "assistant", "whatsapp", "settings"];
    const shell = $("#app-shell");
    const main = $(".main-shell");
    let gesture = null;
    let settleTimer = 0;
    let dragFrame = 0;
    let pendingDragX = 0;
    const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const clearPreview = () => {
      if (settleTimer) clearTimeout(settleTimer);
      if (dragFrame) cancelAnimationFrame(dragFrame);
      settleTimer = 0;
      dragFrame = 0;
      $$(".page").forEach(page => {
        page.classList.remove("swipe-drag-current", "swipe-drag-next", "swipe-settling");
        page.hidden = page.id !== `page-${state.page}`;
        [page, ...page.querySelectorAll(".conversation-pane,.chat-list-pane")].forEach(el => {
          ["transform", "transition", "z-index", "position", "inset", "width", "display"].forEach(prop => el.style.removeProperty(prop));
        });
      });
      $("#page-chats")?.classList.remove("swipe-chat-return");
      shell?.classList.remove("swipe-chat-to-assistant");
    };
    const previewFor = direction => {
      if (!gesture || gesture.direction === direction) return;
      clearPreview();
      gesture.direction = direction;
      const currentPage = $("#page-" + state.page);
      if (!currentPage) return;
      const chatOpen = state.page === "chats" && currentPage.classList.contains("chat-open");
      if (chatOpen && direction === "left") {
        // From an open conversation, a leftward drawer gesture reveals AI.
        gesture.chatOpen = false;
        const assistantPage = $("#page-assistant");
        if (!assistantPage) return;
        gesture.chatToAssistant = true;
        // The chat composer is a fixed, app-wide dock. Hide it while the AI
        // page is being revealed so it cannot float over the incoming page.
        shell?.classList.add("swipe-chat-to-assistant");
        gesture.current = currentPage;
        gesture.next = assistantPage;
        gesture.target = "assistant";
        const headerHeight = $(".mobile-header")?.offsetHeight || 0;
        assistantPage.hidden = false;
        assistantPage.classList.add("swipe-drag-next");
        assistantPage.style.position = "absolute";
        assistantPage.style.inset = `${headerHeight}px 0 0`;
        assistantPage.style.width = "100%";
        assistantPage.style.display = "flex";
        assistantPage.style.zIndex = "1";
        assistantPage.style.transition = "none";
        assistantPage.style.transform = "translateX(100%)";
        currentPage.classList.add("swipe-drag-current");
        currentPage.style.position = "relative";
        currentPage.style.zIndex = "2";
        currentPage.style.transition = "none";
        currentPage.style.transform = "translateX(0px)";
        return;
      }
      if (chatOpen && direction === "right") {
        // From an open conversation, a rightward drawer gesture reveals Chats.
        const list = $("#chat-list-pane");
        const conversation = $("#conversation-pane");
        currentPage.classList.add("swipe-chat-return");
        if (list) {
          list.style.display = "flex";
          list.style.position = "absolute";
          list.style.inset = "0";
          list.style.width = "100%";
          list.style.zIndex = "1";
          list.style.transform = "translateX(0px)";
        }
        if (conversation) {
          conversation.classList.add("swipe-drag-current");
          conversation.style.position = "absolute";
          conversation.style.inset = "0";
          conversation.style.width = "100%";
          conversation.style.transition = "none";
          conversation.style.transform = "translateX(0px)";
          conversation.style.zIndex = "2";
        }
        gesture.chatOpen = true;
        gesture.current = conversation;
        gesture.next = list;
        return;
      }
      const index = tabs.indexOf(state.page);
      const targetIndex = index + (direction === "left" ? 1 : -1);
      if (targetIndex < 0 || targetIndex >= tabs.length) return;
      const nextPage = $("#page-" + tabs[targetIndex]);
      if (!nextPage) return;
      gesture.current = currentPage;
      gesture.next = nextPage;
      gesture.target = tabs[targetIndex];
      const headerHeight = $(".mobile-header")?.offsetHeight || 0;
      nextPage.hidden = false;
      nextPage.classList.add("swipe-drag-next");
      nextPage.style.position = "absolute";
      nextPage.style.inset = `${headerHeight}px 0 0`;
      nextPage.style.width = "100%";
      nextPage.style.display = (tabs[targetIndex] === "chats" || tabs[targetIndex] === "assistant") ? "flex" : "block";
      nextPage.style.zIndex = "1";
      nextPage.style.transition = "none";
      nextPage.style.transform = `translateX(${direction === "left" ? 100 : -100}%)`;
      currentPage.classList.add("swipe-drag-current");
      currentPage.style.position = "relative";
      currentPage.style.zIndex = "2";
      currentPage.style.transition = "none";
      currentPage.style.transform = "translateX(0px)";
    };
    const applyDrag = dx => {
      if (!gesture) return;
      const direction = dx < 0 ? "left" : "right";
      previewFor(direction);
      const width = Math.max(1, main?.clientWidth || window.innerWidth);
      const bounded = Math.max(-width, Math.min(width, dx));
      if (gesture.chatOpen) {
        if (gesture.current) gesture.current.style.transform = `translateX(${Math.max(0, bounded)}px)`;
        if (gesture.next) gesture.next.style.transform = "translateX(0px)";
      } else if (gesture.current && gesture.next) {
        const validDirection = gesture.direction === "left" ? Math.min(0, bounded) : Math.max(0, bounded);
        gesture.current.style.transform = `translateX(${validDirection}px)`;
        gesture.next.style.transform = `translateX(${gesture.direction === "left" ? width + validDirection : -width + validDirection}px)`;
      }
      gesture.dx = dx;
      gesture.width = width;
    };
    const queueDrag = dx => {
      pendingDragX = dx;
      if (dragFrame) return;
      dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        applyDrag(pendingDragX);
      });
    };
    document.addEventListener("touchstart", event => {
      if (event.touches.length !== 1 || gesture) return;
      const target = event.target;
      if (target.closest("input,textarea,select,[contenteditable=\"true\"],[role=\"dialog\"],[data-no-swipe],video,audio,.modal-backdrop,.sheet-overlay,.sticker-picker-backdrop,.message-bubble")) return;
      const now = performance.now();
      gesture = { x: event.touches[0].clientX, y: event.touches[0].clientY, at: now, lastX: event.touches[0].clientX, lastAt: now, velocity: 0, dx: 0, direction: null, current: null, next: null };
    }, { passive: true, capture: true });
    document.addEventListener("touchmove", event => {
      if (!gesture || event.touches.length !== 1) return;
      const touch = event.touches[0];
      const dx = touch.clientX - gesture.x;
      const dy = touch.clientY - gesture.y;
      if (!gesture.locked) {
        if (Math.abs(dx) < 9 && Math.abs(dy) < 9) return;
        if (Math.abs(dy) > Math.abs(dx) * 1.15) { gesture = null; return; }
        gesture.locked = true;
      }
      if (Math.abs(dx) > Math.abs(dy) * 1.1) {
        if (event.cancelable) event.preventDefault();
        const now = performance.now();
        const sampleTime = Math.max(1, now - gesture.lastAt);
        gesture.velocity = (touch.clientX - gesture.lastX) / sampleTime;
        gesture.lastX = touch.clientX;
        gesture.lastAt = now;
        queueDrag(dx);
      }
    }, { passive: false, capture: true });
    document.addEventListener("touchcancel", () => { if (gesture) finish(false); }, { passive: true, capture: true });
    document.addEventListener("touchend", event => {
      if (!gesture || event.changedTouches.length !== 1) return;
      const touch = event.changedTouches[0];
      const dx = touch.clientX - gesture.x;
      const width = gesture.width || main?.clientWidth || window.innerWidth;
      const progress = Math.abs(dx) / Math.max(1, width);
      const fingerVelocity = Math.abs(gesture.velocity || 0);
      // A deliberate drag commits by distance; a short, decisive flick can
      // commit by velocity. Tiny accidental movements always spring back.
      const commit = Boolean(
        gesture.locked && gesture.direction && progress >= .24 ||
        gesture.locked && gesture.direction && fingerVelocity >= .48 && Math.abs(dx) >= 36
      );
      finish(commit, dx);
    }, { passive: true, capture: true });
    function finish(commit, finalDx) {
      if (!gesture) return;
      const g = gesture;
      if (Number.isFinite(finalDx)) {
        if (dragFrame) cancelAnimationFrame(dragFrame);
        dragFrame = 0;
        applyDrag(finalDx);
      }
      gesture = null;
      if (!g.direction || (!g.current && !g.chatOpen)) { clearPreview(); return; }
      const width = g.width || main?.clientWidth || window.innerWidth;
      const directionSign = g.direction === "left" ? -1 : 1;
      const shouldCommit = commit && (g.chatOpen ? g.direction === "right" : Boolean(g.target));
      const remaining = shouldCommit
        ? Math.max(0, width - Math.abs(g.dx || 0))
        : Math.abs(g.dx || 0);
      const speed = Math.max(.35, Math.abs(g.velocity || 0));
      const settleMs = reducedMotion() ? 1 : Math.max(170, Math.min(330, remaining / speed));
      const duration = settleMs + "ms";
      [g.current, g.next].filter(Boolean).forEach(el => {
        el.style.willChange = "transform";
        el.style.transition = "transform " + duration + " cubic-bezier(.18,.78,.22,1)";
      });
      if (g.chatOpen) {
        if (shouldCommit) {
          if (g.current) g.current.style.transform = `translateX(${width}px)`;
          if (g.next) g.next.style.transform = "translateX(0px)";
          settleTimer = setTimeout(() => { clearPreview(); closeConversation(); }, settleMs + 12);
        } else {
          if (g.current) g.current.style.transform = "translateX(0px)";
          if (g.next) g.next.style.transform = "translateX(0px)";
          settleTimer = setTimeout(() => clearPreview(), settleMs + 12);
        }
      } else {
        const finalCurrent = shouldCommit ? directionSign * width : 0;
        const finalNext = shouldCommit ? 0 : (g.direction === "left" ? width : -width);
        if (g.current) g.current.style.transform = `translateX(${finalCurrent}px)`;
        if (g.next) g.next.style.transform = `translateX(${finalNext}px)`;
        settleTimer = setTimeout(() => {
          clearPreview();
          if (shouldCommit && g.target) navigate(g.target);
        }, settleMs + 12);
      }
    }
  }

  function navigate(page) {
    $("#sticker-picker")?.remove();
    if (state.page === "assistant" && page !== "assistant") { restoreBottomNav(); $("#app-shell")?.classList.remove("chat-open", "assistant-chat-open"); const pane=$("#page-assistant"); pane?.querySelectorAll(":scope > .chat-wallpaper-video, :scope > .wallpaper-video-audio-toggle").forEach(node=>node.remove()); pane?.style.removeProperty("background-image"); }
    // Leaving the Chats tab while a conversation is open must restore the
    // app chrome (dock, canvas and system-bar icon mode) before switching.
    if (page !== "chats" && $("#page-chats")?.classList.contains("chat-open")) {
      closeConversation();
    }
    if (page !== "chats" || !$("#page-chats")?.classList.contains("chat-open")) {
      nativeCall("setChatWallpaper", "");
      // Restore status-bar icon contrast for the app canvas after a wallpaper.
      syncSystemBarIcons();
    }
    const pageOrder = ["chats", "assistant", "whatsapp", "settings"];
    const previousPageIndex = Math.max(0, pageOrder.indexOf(state.page));
    const nextPageIndex = Math.max(0, pageOrder.indexOf(page));
    const navigationDirection = nextPageIndex >= previousPageIndex ? "right" : "left";
    state.page = page;
    const shell = $("#app-shell");
    if (shell) shell.dataset.navigationDirection = navigationDirection;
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
    if (page !== "assistant" && isMobileLayout() && !$("#page-chats")?.classList.contains("chat-open")) { restoreBottomNav(); $("#app-shell")?.classList.remove("assistant-chat-open"); }
    if (page === "assistant") { renderAssistant(); }
    if (page === "chats") renderChats();
    if (page === "whatsapp") renderConnectionPage();
    if (isMobileLayout()) {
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
      CONNECTED: "WhatsApp is connected",
      OFFLINE: "Waiting for a network",
      LOGGED_OUT: "Link your WhatsApp",
      NOT_LINKED: "Link your WhatsApp",
      ERROR: "Connection needs a nudge",
      CONNECTING: restoring ? "Restoring your session" : "Preparing secure pairing",
    };
    const descriptions = {
      CONNECTED: "Your linked session is active. Chats, messages and supported attachments stay inside ClawLink.",
      OFFLINE: restoring ? "ClawLink will reconnect automatically when your network returns." : "Connect to a network to link WhatsApp.",
      LOGGED_OUT: "Start in-app pairing to show a temporary QR code here. ClawLink will not open an external screen.",
      NOT_LINKED: "No active account is linked. Start in-app pairing to show the QR code here.",
      ERROR: "Try reconnecting. Your saved browser data has not been cleared.",
      CONNECTING: restoring ? "Your WhatsApp session is being restored. No need to scan again." : "ClawLink is preparing the in-app pairing screen.",
    };
    $("#connection-title").textContent = titles[type] || titles.NOT_LINKED;
    $("#connection-description").textContent = descriptions[type] || descriptions.NOT_LINKED;
    const openLabel = $("#open-live-label");
    if (openLabel) openLabel.textContent = notLinked ? "Start in-app pairing" : "Refresh connection";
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
    const replyDelayValue = $("#reply-delay-value");
    if (replyDelayValue) replyDelayValue.textContent = `${Number(state.settings.replyDelaySec ?? 2)}s`;
    populateArchiveSettings();
    // Reflect each sound setting on its speaker button: accent when enabled, normal surface when disabled.
    $$("[data-sound-preview]").forEach(button => {
      const key = button.dataset.soundPreview === "sent" ? "sentSound" : button.dataset.soundPreview === "vibration" ? "vibration" : "messageSound";
      const enabled = Boolean(state.settings[key]);
      button.classList.toggle("is-on", enabled);
      button.setAttribute("aria-pressed", String(enabled));
    });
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
    const allowStatus = $("#ai-allowlist-status");
    if (allowStatus) {
      const count = Array.isArray(state.selectedChatIds) ? state.selectedChatIds.length : 0;
      allowStatus.textContent = count
        ? `${count} chat${count === 1 ? "" : "s"} on the allowlist. Only these chats can be auto-replied to when a scope is set to Selected.`
        : "No chats on the allowlist yet. Choose chats that the “Only chats I explicitly turn on” scope may reply to. Channels are always excluded.";
    }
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
    if (!state.quickReplies.length) { toast("Add a quick reply in Settings → Automation first.", "warning"); return; }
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
          video.playbackRate = 1.35;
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
    { file: "default-chat.jpg", label: "Default" },
    { file: "default.png", label: "Classic" },
    { file: "san-francisco-bay.jpg", label: "San Francisco Bay" },
    { file: "sonoma-horizon.jpg", label: "Sonoma Horizon" },
    { file: "theme-1.jpg", label: "Theme 1" },
    { file: "theme-2.jpg", label: "Theme 2" },
    { file: "utah-evening.jpg", label: "Utah Evening" },
  ];

  const WALLPAPER_VIDEO_ASSETS = [
    { file: "itachi-sharingan-red-moon.mp4", label: "Itachi · Sharingan Red Moon" },
    { file: "luffy-moonlight-meditation.mp4", label: "Luffy · Moonlight Meditation" },
    { file: "demonslayer-4k-live-wallpaper.mp4", label: "Demon Slayer · 4K AMOLED" },
    { file: "zoro-king-of-hell.mp4", label: "Zoro · King of Hell" },
    { file: "sharingan-eye-live-wallpaper.mp4", label: "Sharingan Eye · Dark Live Wallpaper" },
    { file: "goku-explosive-aura-phone.mp4", label: "Goku · Explosive Aura (Portrait)" },
    { file: "goku-explosive-aura-landscape.mp4", label: "Goku · Explosive Aura (Wide)" },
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

  function applyWallpaperVideoAsset(file) {
    if (!WALLPAPER_VIDEO_ASSETS.some((item) => item.file === file)) return;
    state.wallpaperAsset = `video:${file}`;
    state.wallpaperLoaded = true;
    localStorage.setItem("clawlink-global-chat-wallpaper", state.wallpaperAsset);
    state.wallpapersByChat = {};
    localStorage.removeItem("clawlink-chat-wallpapers");
    applyWallpaperToConversation();
    closeModal();
    toast("Video wallpaper applied to all conversations.");
  }

  function openWallpaperPicker(chatId) {
    const cards = WALLPAPER_ASSETS.map((item) => `
      <button class="wallpaper-choice" type="button" data-wallpaper-choice="${esc(item.file)}">
        <img src="wallpapers/previews/${esc(item.file).replace(/\.[^.]+$/, ".jpg")}" alt="" loading="lazy" decoding="async" fetchpriority="low">
        <span>${esc(item.label)}</span>
      </button>`).join("");
    const videoCards = WALLPAPER_VIDEO_ASSETS.map((item) => {
      const preview = item.file.replace(/\.mp4$/i, ".jpg");
      return `
        <button class="wallpaper-choice video-wallpaper-choice" type="button" data-wallpaper-video-choice="${esc(item.file)}">
          <img src="wallpapers/video-previews/${esc(preview)}" alt="" loading="lazy" decoding="async" fetchpriority="low">
          <span>${esc(item.label)} <small>· Video</small></span>
        </button>`;
    }).join("");
    openModal(`<div class="modal-header"><div><h2>Chat wallpaper</h2><p>Choose a portrait image or a looping video for all conversations.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <h3 class="wallpaper-section-title">Portrait images</h3>
      <div class="wallpaper-choice-grid">${cards}</div>
      <h3 class="wallpaper-section-title">Video wallpapers</h3>
      <div class="wallpaper-choice-grid">${videoCards}</div>`);
    $$("[data-wallpaper-choice]").forEach((button) => button.addEventListener("click", () => applyWallpaperAsset(button.dataset.wallpaperChoice, chatId)));
    $$("[data-wallpaper-video-choice]").forEach((button) => button.addEventListener("click", () => applyWallpaperVideoAsset(button.dataset.wallpaperVideoChoice)));
  }

  async function ensureDefaultWallpaper() {
    const saved = localStorage.getItem("clawlink-global-chat-wallpaper");
    state.wallpaperAsset = !saved || saved === "default.png" ? "default-chat.jpg" : saved;
    if (!saved || saved === "default.png") localStorage.setItem("clawlink-global-chat-wallpaper", state.wallpaperAsset);
    state.wallpaperLoaded = true;
    applyWallpaperToConversation();
  }

  const wallpaperImageCache = new Map();
  function preloadWallpaperImage(asset) {
    if (wallpaperImageCache.has(asset)) return wallpaperImageCache.get(asset);
    const promise = new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = reject;
      image.src = `wallpapers/${asset}`;
    });
    wallpaperImageCache.set(asset, promise);
    promise.catch(() => wallpaperImageCache.delete(asset));
    return promise;
  }

  function applyWallpaperToConversation(targetPane = $("#conversation-pane"), isAssistant = false) {
    const pane = targetPane;
    const shell = $("#app-shell");
    // A selected chat can remain cached after closing it on desktop. Only tint
    // Android's system bar while the conversation view is actually visible.
    if (!isAssistant && !$("#page-chats")?.classList.contains("chat-open")) {
      nativeCall("setChatWallpaper", "");
      syncSystemBarIcons();
      return;
    }
    const chatId = isAssistant ? "clawlink-assistant" : (state.selectedId || "");
    const asset = localStorage.getItem("clawlink-global-chat-wallpaper") || state.wallpaperAsset || "default-chat.jpg";
    state.wallpaperAsset = asset;
    const videoFile = asset.startsWith("video:") ? asset.slice(6) : "";
    if (videoFile && WALLPAPER_VIDEO_ASSETS.some((item) => item.file === videoFile)) {
      nativeCall("setChatWallpaper", "");
      document.documentElement.style.setProperty("--chat-wallpaper-image", "none");
      if (pane) {
        pane.style.backgroundImage = "none";
        let video = pane.querySelector(":scope > .chat-wallpaper-video");
        if (!video || !video.src.endsWith(`/videos/${videoFile}`)) {
          video?.remove();
          video = document.createElement("video");
          video.className = "chat-wallpaper-video";
          video.autoplay = true;
          video.muted = true;
          video.loop = true;
          video.playsInline = true;
          video.preload = "auto";
          video.playbackRate = 1.35;
          video.poster = `wallpapers/video-previews/${encodeURIComponent(videoFile.replace(/\.mp4$/i, ".jpg"))}`;
          video.classList.remove("wallpaper-video-ready");
          video.src = `videos/${encodeURIComponent(videoFile)}`;
          video.setAttribute("aria-hidden", "true");
          video.addEventListener("loadeddata", () => video.classList.add("wallpaper-video-ready"), { once: true });
          pane.prepend(video);
        }
        const audioEnabled = localStorage.getItem("clawlink-video-wallpaper-audio") === "on";
        video.muted = !audioEnabled;
        video.playbackRate = 1.35;
        let audioToggle = pane.querySelector(":scope > .wallpaper-video-audio-toggle");
        if (!audioToggle) {
          audioToggle = document.createElement("button");
          audioToggle.type = "button";
          audioToggle.className = "wallpaper-video-audio-toggle";
          audioToggle.addEventListener("click", () => {
            const next = video.muted;
            video.muted = !next;
            localStorage.setItem("clawlink-video-wallpaper-audio", next ? "on" : "off");
            audioToggle.textContent = next ? "Audio on" : "Audio off";
            audioToggle.setAttribute("aria-pressed", String(next));
            video.play().catch(() => {});
          });
          pane.append(audioToggle);
        }
        audioToggle.textContent = audioEnabled ? "Audio on" : "Audio off";
        audioToggle.setAttribute("aria-pressed", String(audioEnabled));
        pane.classList.add("chat-wallpaper-video-active");
        video.play().catch(() => {});
      }
      shell?.classList.add("wallpaper-ready");
      syncSystemBarIcons();
      return;
    }
    pane?.querySelectorAll(":scope > .chat-wallpaper-video, :scope > .wallpaper-video-audio-toggle").forEach((node) => node.remove());
    pane?.classList.remove("chat-wallpaper-video-active");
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
    const scroll = pane?.querySelector(".message-scroll");
    if (scroll) {
      scroll.style.backgroundImage = "none";
      scroll.style.backgroundColor = "transparent";
    }
    preloadWallpaperImage(asset).then((probe) => {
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
    }).catch(() => {
      pane?.classList.remove("wallpaper-ready");
      shell?.classList.remove("wallpaper-ready");
      console.error("ClawLink wallpaper asset failed to load:", asset);
    });
  }

  function populateArchiveSettings() {
    const status = parseJson(nativeCall("getArchiveStatus"), {});
    const local = $("#local-sync-enabled"), obs = $("#obsidian-sync-enabled");
    if (!local) return;
    local.checked = Boolean(state.settings.localArchiveEnabled); obs.checked = Boolean(state.settings.obsidianEnabled);
    const archiveError = String(status.lastWriteError || "").trim();
    const archiveQueued = Number(status.queued || 0);
    $("#local-sync-status").textContent = !status.localSelected
      ? (state.settings.localArchiveEnabled ? "Choose a folder to begin; queued messages will be kept." : "Choose a folder to begin.")
      : archiveError
        ? `Write failed · ${archiveQueued} waiting · ${archiveError}`
        : archiveQueued
          ? `Folder selected · ${archiveQueued} waiting to write`
          : status.lastWriteAt
            ? `Archive up to date · last write ${new Date(status.lastWriteAt).toLocaleTimeString()}`
            : "Folder selected · waiting for messages";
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
      if (e.target.checked && !status.localSelected) { e.target.checked = false; toast("Choose an archive folder first.", "warning"); nativeCall("chooseArchiveFolder"); return; }
      updateSettings({ localArchiveEnabled: e.target.checked }); populateArchiveSettings();
    });
    $("#obsidian-test").addEventListener("click", () => {
      const box = $("#obsidian-result");
      if (bridge) {
        const button = $("#obsidian-test");
        const requestId = uid();
        state.pendingObsidianTest = requestId;
        if (button) button.disabled = true;
        box.textContent = "Testing Obsidian connection…";
        nativeCall("testObsidian", requestId, $("#obsidian-url").value, $("#obsidian-key").value, $("#obsidian-path").value);
        return;
      }
      const result = parseJson(nativeCall("testObsidian", $("#obsidian-url").value, $("#obsidian-key").value, $("#obsidian-path").value), {});
      box.textContent = result.message || "Connection test failed.";
    });
    $("#obsidian-save").addEventListener("click", async () => {
      const key = $("#obsidian-key").value;
      const patch = { obsidianBaseUrl: $("#obsidian-url").value.trim(), obsidianVaultPath: $("#obsidian-path").value.trim() || "ClawVault" };
      if (key) patch.obsidianApiKey = key;
      updateSettings(patch);
      if (key && !bridge) state.settings.hasObsidianApiKey = true;
      $("#obsidian-key").value = ""; $("#obsidian-result").textContent = "Obsidian settings saved. Test the connection before enabling sync."; populateArchiveSettings();
    });
    $("#obsidian-sync-enabled").addEventListener("change", async e => {
      const configured = state.settings.obsidianBaseUrl && state.settings.hasObsidianApiKey;
      if (e.target.checked && !configured) { e.target.checked = false; toast("Configure and test Obsidian first.", "warning"); return; }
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
    else if (["temperature", "maxTokens", "contextMessages", "replyDelaySec"].includes(key)) value = Number(input.value);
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

  function applyModelsResult(payload) {
    const request = state.pendingProviderRequest;
    if (!request || payload.requestId !== request.requestId) return;
    state.pendingProviderRequest = null;
    const button = $("#test-provider");
    if (button) button.disabled = false;
    const box = $("#provider-result");
    if (!payload.ok) {
      if (box) { box.hidden = false; box.className = "inline-result error"; box.textContent = payload.error || "Could not load models."; }
      return;
    }
    const models = Array.isArray(payload.models) ? payload.models : [];
    const modelSelect = $("#model-name");
    const fallbackSelect = $("#fallback-model");
    const current = modelSelect?.value || state.settings.model;
    const fallback = fallbackSelect?.value || state.settings.fallbackModel;
    const options = models.map((id) => `<option value="${esc(id)}">${esc(id)}</option>`).join("");
    if (modelSelect) {
      modelSelect.innerHTML = options;
      modelSelect.value = models.includes(current) ? current : (models[0] || "");
    }
    if (fallbackSelect) {
      fallbackSelect.innerHTML = '<option value="">No fallback</option>' + options;
      fallbackSelect.value = models.includes(fallback) ? fallback : "";
    }
    const patch = {
      provider: request.provider,
      baseUrl: request.baseUrl,
      model: modelSelect?.value || "",
      fallbackModel: fallbackSelect?.value || "",
    };
    if (request.key) patch.apiKey = request.key;
    updateSettings(patch);
    if (request.key) {
      state.settings.hasApiKey = true;
      const apiInput = $("#api-key");
      if (apiInput) apiInput.value = "";
    }
    const keyStatus = $("#key-status");
    if (keyStatus) {
      keyStatus.textContent = state.settings.hasApiKey ? "API key verified and stored securely on this device" : "Local provider connected";
      keyStatus.style.color = state.settings.hasApiKey ? "var(--accent-ink)" : "";
    }
    if (box) {
      box.hidden = false;
      box.className = "inline-result success";
      box.textContent = `Connected. ${models.length} models loaded. Choose your primary and optional fallback model.`;
    }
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
    const request = { requestId: uid(), provider, baseUrl, key };
    state.pendingProviderRequest = request;
    try {
      if (!bridge) {
        // Browser preview: show the discovery flow without calling a provider.
        setTimeout(() => window.ClawLinkApp.onNativeEvent("modelsResult", { requestId: request.requestId, ok: true, models: ["gpt-4o-mini", "gpt-4.1-mini", "gpt-4.1"] }), 250);
        return;
      }
      if (typeof bridge.discoverModels !== "function") throw new Error("Update the Android app to load provider models.");
      bridge.discoverModels(request.requestId, baseUrl, key);
    } catch (error) {
      state.pendingProviderRequest = null;
      if (box) { box.className = "inline-result error"; box.textContent = error.message || "Connection failed."; }
      button.disabled = false;
    }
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
    if (!bridge) toast("Your browser download should now be available.", "warning");
  }

  function openChatMenu(chatId) {
    const chat = state.chats.find((item) => item.id === chatId); if (!chat) return;
    const muted = Boolean(chat.muted);
    openModal(`<div class="menu-sheet-handle" aria-hidden="true"></div>
      <div class="menu-sheet-head">
        <span class="menu-sheet-identity" style="--menu-avatar:${avatarColor(chat.name)}" aria-hidden="true">${esc(initials(chat.name))}</span>
        <div class="menu-sheet-title"><h2>${esc(chat.name)}</h2><p>Conversation options</p></div>
        <button class="icon-button menu-sheet-close" data-modal-close aria-label="Close">${iconSvg("x")}</button>
      </div>
      <div class="overflow-menu-list menu-sheet-list">
        <div class="overflow-menu-section menu-sheet-section"><b>Read aloud</b><small>Voice controls for this conversation.</small></div>
        <button data-chat-action="read-aloud">${iconSvg("volume")}<span><b>Read unread messages</b><small>Play unread messages in order</small></span></button>
        <button data-chat-action="pause-narration">${iconSvg("pause")}<span><b>Pause reading</b><small>Pause the current narration</small></span></button>
        <button data-chat-action="resume-narration">${iconSvg("play")}<span><b>Resume reading</b><small>Continue the narration queue</small></span></button>
        <button data-chat-action="skip-narration">${iconSvg("skip-forward")}<span><b>Skip message</b><small>Keep the skipped message unread</small></span></button>
        <div class="overflow-menu-divider"></div>
        <button data-chat-action="profile">${iconSvg("user")}<span><b>Contact intelligence profile</b><small>Save context, interests and conversation notes</small></span></button>
        <button data-chat-action="export-txt">${iconSvg("download")}<span><b>Export chat</b><small>Save a readable text copy</small></span></button>
        <button data-chat-action="export-json">${iconSvg("file")}<span><b>Export chat data</b><small>Save messages as JSON</small></span></button>
        <button data-chat-action="import">${iconSvg("upload")}<span><b>Import chat</b><small>Load a text or ClawLink JSON export locally</small></span></button>
        <button data-chat-action="mute">${iconSvg(muted ? "volume" : "moon")}<span><b>${muted ? "Unmute chat" : "Mute chat"}</b><small>Save this preference in ClawLink</small></span></button>
        <button data-chat-action="pin">${iconSvg(chat.pinned ? "pin" : "check")}<span><b>${chat.pinned ? "Unpin chat" : "Pin chat"}</b><small>Keep this conversation at the top</small></span></button>
        <button data-chat-action="quick-replies">${iconSvg("chat")}<span><b>Quick replies</b><small>Insert a saved snippet into the message box</small></span></button>
        <button data-chat-action="wallpaper">${iconSvg("image")}<span><b>Chat wallpaper</b><small>Choose a background for all conversations</small></span></button>
        <button data-chat-action="block" class="menu-danger">${iconSvg("shield")}<span><b>Block contact</b><small>Not yet supported inside ClawLink</small></span></button>
        <button data-chat-action="ai">${iconSvg("sparkles")}<span><b>AI automation rules</b><small>Configure replies for this conversation</small></span></button>
      </div>`, "menu-sheet");
    $$('[data-chat-action]').forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.chatAction; closeModal();
      if (action === "read-aloud") {
        const narration = parseJson(nativeCall("getPendingNarration", chat.id), []);
        if (Array.isArray(narration) && narration.length) nativeCall("startNarration", JSON.stringify(narration.slice(0, 400)));
        else toast("There are no unread messages waiting to be read in this conversation.", "error");
      } else if (action === "pause-narration") nativeCall("controlNarration", "pause");
      else if (action === "resume-narration") nativeCall("controlNarration", "resume");
      else if (action === "skip-narration") nativeCall("controlNarration", "skip");
      else if (action === "export-txt") exportChat(chat, "txt");
      else if (action === "export-json") exportChat(chat, "json");
      else if (action === "import") openChatImport(chat);
      else if (action === "mute" || action === "pin") {
        chat[action === "mute" ? "muted" : "pinned"] = !chat[action === "mute" ? "muted" : "pinned"];
        nativeCall("updateChatMeta", chat.id, JSON.stringify({ [action === "mute" ? "muted" : "pinned"]: chat[action === "mute" ? "muted" : "pinned"] }));
        renderChats(); if (state.selectedId === chat.id) renderConversation();
        toast(action === "mute" ? (chat.muted ? "Chat marked as muted in ClawLink." : "Chat unmuted in ClawLink.") : (chat.pinned ? "Chat pinned." : "Chat unpinned."));
      } else if (action === "profile") {
        openContactProfile(chat);
      } else if (action === "quick-replies") {
        openQuickReplyPicker(chat);
      } else if (action === "wallpaper") {
        openWallpaperPicker(chat.id);
      } else if (action === "block") {
        toast("Blocking is not available inside ClawLink yet. No external WhatsApp screen was opened.", "error");
      } else if (action === "ai") openChatRules(chat);
    }));
  }

  function openContactProfile(chat) {
    const labels = Array.isArray(chat.labels) ? chat.labels.join(", ") : String(chat.labels || "");
    openModal(`<div class="modal-header"><div><h2>Contact intelligence</h2><p>Private notes stored locally on this device. Review and edit them at any time.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="field"><label for="profile-labels">Interests and tags</label><input id="profile-labels" maxlength="400" value="${esc(labels)}" placeholder="e.g. customer, football, prefers calls"><small>Separate tags with commas.</small></div>
      <label class="list-contact-option"><input type="checkbox" id="profile-ai-context" ${chat.aiContextEnabled ? "checked" : ""}><span>Use this profile in AI replies</span><small>Off by default. When enabled, tags and notes for this chat are included with AI requests.</small></label>
      <div class="field"><label for="profile-notes">Useful context</label><textarea id="profile-notes" rows="6" maxlength="4000" placeholder="Important preferences, recurring topics, commitments and communication notes">${esc(chat.notes || "")}</textarea><small>Only store information you have a legitimate reason to keep. Avoid sensitive personal details.</small></div>
      <div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="profile-save">Save profile</button></div>`);
    $("#profile-save").addEventListener("click", () => {
      const nextLabels = $("#profile-labels").value.split(",").map(v => v.trim()).filter(Boolean).slice(0, 12);
      const notes = $("#profile-notes").value.slice(0, 4000);
      const aiContextEnabled = $("#profile-ai-context").checked;
      if (bridge && !nativeCall("updateChatMeta", chat.id, JSON.stringify({ labels: nextLabels, notes, aiContextEnabled }))) { toast("Profile could not be saved.", "error"); return; }
      chat.labels = nextLabels; chat.notes = notes; chat.aiContextEnabled = aiContextEnabled; closeModal(); renderChats(); toast("Contact profile saved on this device.");
    });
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
          const parser = window.ClawLinkChatImport && window.ClawLinkChatImport.parseTxtTranscript;
          if (typeof parser !== "function") throw new Error("The transcript parser is unavailable.");
          imported = parser(raw, Date.now()).map((message, index) => ({ ...message, id: `import-${uid()}-${index}` }));
          if (!imported.length) throw new Error("No readable lines were found in this text file.");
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
    openModal(`<div class="menu-sheet-handle" aria-hidden="true"></div>
      <div class="menu-sheet-head">
        <span class="menu-sheet-identity menu-sheet-brand" aria-hidden="true">${iconSvg("sparkles")}</span>
        <div class="menu-sheet-title"><h2>More options</h2><p>ClawLink</p></div>
        <button class="icon-button menu-sheet-close" data-modal-close aria-label="Close">${iconSvg("x")}</button>
      </div>
      <div class="overflow-menu-list menu-sheet-list">
        <div class="overflow-menu-section menu-sheet-section"><b>Sounds</b><small>Audio and read-aloud preferences</small></div>
        <div class="menu-sound-row audio-master-row"><span><b>Always read all new messages</b><small>Automatically read incoming messages aloud. You can turn this off for individual chats.</small></span><label class="switch"><input type="checkbox" id="global-audio-reading" ${state.settings.alwaysReadAllMessages ? "checked" : ""}><span></span></label></div>
        <div class="overflow-menu-divider"></div>
        <button data-top-action="export-all">${iconSvg("download")}<span><b>Export all chats</b><small>Download your locally synced conversations</small></span></button>
        <button data-top-action="refresh">${iconSvg("refresh")}<span><b>Refresh chats</b><small>Reload local WhatsApp sync data</small></span></button>
        <button data-top-action="whatsapp">${iconSvg("whatsapp")}<span><b>Connection</b><small>Manage the linked session in ClawLink</small></span></button>
        <button data-top-action="settings">${iconSvg("settings")}<span><b>Settings</b><small>Manage ClawLink preferences</small></span></button>
      </div>
      <div class="menu-usage-footer"><span>Time spent in ClawLink today</span><strong class="usage-timer" id="usage-timer">00:00</strong></div>`, "menu-sheet");
    usageTimer.render();
    $("#global-audio-reading")?.addEventListener("change", event => {
      const enabled = event.target.checked;
      updateSettings({ alwaysReadAllMessages: enabled });
      nativeCall("setLiveNarration", enabled);
      (state.settings.audioReadDisabledChats || []).forEach(chatId => nativeCall("setChatNarrationEnabled", chatId, false));
    });
    $$('[data-top-action]').forEach((button) => button.addEventListener("click", () => {
      const action = button.dataset.topAction; closeModal();
      if (action === "create-list") openCreateListModal();
      else if (action === "export-all") {
        const chats = state.chats.map(chatExportPayload);
        const saved = downloadText("clawlink-all-chats.json", JSON.stringify({ format: "clawlink-all-chats", version: 1, exportedAt: new Date().toISOString(), chats }, null, 2), "application/json");
        if (!bridge && saved) toast("Your browser download should now be available.", "warning");
      }
      else if (action === "refresh") { loadSnapshot(); renderChats(); toast("Chats refreshed."); }
      else if (action === "whatsapp") navigate("whatsapp");
      else if (action === "settings") navigate("settings");
    }));
  }

  function openCreateListModal() {
    const options = state.chats.map((chat) => { const isChannel = Boolean(chat.isChannel || String(chat.id).endsWith("@newsletter")); return `<label class="list-contact-option"><input type="checkbox" value="${esc(chat.id)}" ${isChannel ? "disabled" : ""}><span>${esc(chat.name)}</span><small>${isChannel ? "Channel" : chat.isGroup ? "Group" : "Contact"}</small></label>`; }).join("");
    openModal(`<div class="modal-header"><div><h2>Create a list</h2><p>Choose contacts and groups to keep together.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="field"><label for="custom-list-name">List name</label><input id="custom-list-name" maxlength="28" placeholder="e.g. Work, Family, Project team"></div><div class="list-contact-picker">${options || "<p>No chats available yet.</p>"}</div><label class="list-contact-option"><input type="checkbox" id="custom-list-ai-allow"><span>Let AI reply only to this list</span><small>Native allowlist</small></label><div class="field"><small>Enforced by the Android send policy. It also sets the direct and group scopes to “Only chats I explicitly turn on”; channels are never automated.</small></div><div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="save-custom-list">Create list</button></div>`);
    $("#save-custom-list").addEventListener("click", () => {
      const name = $("#custom-list-name").value.trim();
      const chatIds = $$(".list-contact-picker input:checked").map((input) => input.value);
      if (!name) { toast("Enter a list name.", "error"); return; }
      if (!chatIds.length) { toast("Select at least one contact or group.", "error"); return; }
      const allowAi = Boolean($("#custom-list-ai-allow")?.checked);
      if (allowAi) {
        if (bridge && !nativeCall("setSelectedChats", JSON.stringify(chatIds))) { toast("The AI allowlist could not be saved.", "error"); return; }
        state.selectedChatIds = chatIds.slice();
      }
      const item = { id: uid(), name, chatIds };
      state.customLists.push(item);
      localStorage.setItem("clawlink-custom-lists", JSON.stringify(state.customLists));
      state.filter = `list:${item.id}`;
      if (allowAi) updateSettings({ directScope: "SELECTED", groupScope: "SELECTED" });
      closeModal();
      renderChats();
      renderAutomationLists();
      toast(allowAi ? "List created. AI replies are limited to this list." : "List created.");
    });
  }

  function openAllowlistModal() {
    const selected = new Set(state.selectedChatIds);
    const chats = state.chats.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
    const options = chats.map((chat) => {
      const isChannel = Boolean(chat.isChannel || String(chat.id).endsWith("@newsletter"));
      return `<label class="list-contact-option"><input type="checkbox" value="${esc(chat.id)}" ${selected.has(chat.id) && !isChannel ? "checked" : ""} ${isChannel ? "disabled" : ""}><span>${esc(chat.name)}</span><small>${isChannel ? "Channel — not automated" : chat.isGroup ? "Group" : "Contact"}</small></label>`;
    }).join("");
    const scopesSelected = state.settings.directScope === "SELECTED" && state.settings.groupScope === "SELECTED";
    openModal(`<div class="modal-header"><div><h2>AI reply allowlist</h2><p>Only these chats can receive automatic replies when a scope is set to “Only chats I explicitly turn on”.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div>
      <div class="list-contact-picker">${options || "<p>No chats available yet.</p>"}</div>
      <label class="list-contact-option"><input type="checkbox" id="allowlist-apply-scopes" ${scopesSelected ? "checked" : ""}><span>Apply to direct and group scopes</span><small>Sets both to Selected</small></label>
      <div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="save-allowlist">Save allowlist</button></div>`);
    $("#save-allowlist").addEventListener("click", () => {
      const chatIds = $$(".list-contact-picker input:checked").map((input) => input.value);
      if (bridge && !nativeCall("setSelectedChats", JSON.stringify(chatIds))) { toast("The AI allowlist could not be saved.", "error"); return; }
      state.selectedChatIds = chatIds;
      if ($("#allowlist-apply-scopes").checked) updateSettings({ directScope: "SELECTED", groupScope: "SELECTED" });
      closeModal();
      renderAutomationLists();
      toast(chatIds.length ? `AI reply allowlist saved (${chatIds.length} chat${chatIds.length === 1 ? "" : "s"}).` : "AI reply allowlist cleared.");
    });
  }

  function openModal(content, variant = "") {
    state.lastFocus = document.activeElement;
    const root = $("#modal-root");
    const variantClass = variant ? ` ${esc(variant)}` : "";
    root.innerHTML = `<div class="modal-backdrop${variantClass ? variantClass + "-backdrop" : ""}"><section class="modal${variantClass}" role="dialog" aria-modal="true">${content}</section></div>`;
    hydrateIcons(root);
    $$("[data-modal-close]", root).forEach((button) => button.addEventListener("click", closeModal));
    const backdrop = $(".modal-backdrop", root);
    backdrop.addEventListener("mousedown", (event) => { if (event.target === backdrop) closeModal(); });
    const modal = $(".modal", root);
    if (variant === "menu-sheet") {
      modal.tabIndex = -1;
      setTimeout(() => modal.focus({ preventScroll: true }), 40);
    } else {
      setTimeout(() => $(".modal button, .modal input, .modal textarea")?.focus(), 40);
    }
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

  function openPairing() {
    navigate("whatsapp");
    const notLinked = state.connection.connection === "NOT_LINKED" || state.connection.connection === "LOGGED_OUT";
    if (notLinked) {
      $("#pairing-qr-panel").dataset.mode = "phone";
      $("#pairing-qr-panel").hidden = false;
      $("#pairing-qr-image").hidden = true;
      $("#phone-pairing-controls").hidden = false;
      $("#qr-pairing-footnote").hidden = true;
      $("#phone-pairing-code").hidden = true;
      $("#pairing-qr-status").textContent = "Enter your WhatsApp number, including country code. WhatsApp will generate a one-time code.";
      return;
    }
    if (bridge) nativeCall("reconnect");
    else toast("The Android app reconnects inside ClawLink.", "warning");
  }

  function requestAssistantSummary() {
    if (!state.selectedId) {
      toast("Choose a conversation first, then ask for its summary.", "warning");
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
    else if (kind === "vibration") { try { navigator.vibrate?.(55); } catch (_) {} }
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
    const text = String(message || "").trim();
    const region = $("#toast-region");
    if (!text || !region) return;
    // Routine success confirmations stay silent; only errors and actionable warnings surface.
    if (type !== "error" && type !== "warning") return;
    const node = document.createElement("div");
    node.className = "toast" + (type === "error" ? " error" : " warning");
    node.setAttribute("role", type === "error" ? "alert" : "status");
    node.innerHTML = iconSvg(type === "error" ? "info" : type === "warning" ? "info" : "check") + "<span></span>";
    node.lastElementChild.textContent = text;
    region.appendChild(node);
    while (region.children.length > 3) region.firstElementChild.remove();
    setTimeout(() => {
      node.style.opacity = "0";
      node.style.transform = "translateY(6px)";
      setTimeout(() => node.remove(), 220);
    }, 3200);
  }

  function onNativeEvent(type, payload = {}) {
    if (!payload || typeof payload !== "object") payload = {};
    switch (type) {
      case "typing": {
        const chatId = String(payload.chatId || "");
        const isTyping = Boolean(payload.typing || payload.recording);
        const wasTyping = Boolean(state.typing[chatId]);
        state.typing[chatId] = isTyping;
        if (isTyping && !wasTyping) {
          state.typingStartedAt[chatId] = Date.now();
          clearTimeout(state.typingExpiryTimers[chatId]);
          state.typingExpiryTimers[chatId] = setTimeout(() => {
            finishTypingTimer(chatId);
            delete state.pendingTypingDuration[chatId];
            state.typing[chatId] = false;
            if (chatId === state.selectedId) document.querySelector("#message-scroll .typing-indicator")?.remove();
          }, 600000);
        } else if (!isTyping && wasTyping) {
          finishTypingTimer(chatId);
        }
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
            indicator.innerHTML = '<span class="typing-bubble"><i></i><i></i><i></i></span>';
            scroll.appendChild(indicator);
            if (scroll.scrollHeight - scroll.scrollTop - scroll.clientHeight < 96) scroll.scrollTop = scroll.scrollHeight;
          } else if (!state.typing[payload.chatId]) indicator?.remove();
        }
        break;
      }
      case "mediaError": {
        const message = String(payload.error || "ClawLink could not download this attachment.");
        const limitHit = /limit|too large|exceeds/i.test(message) && /\bMB\b/.test(message);
        Array.from(document.querySelectorAll("[data-download-message-id]"))
          .filter(item => item.dataset.downloadMessageId === payload.messageId)
          .forEach(button => {
            button.disabled = limitHit;
            button.textContent = limitHit ? "File too large" : "Retry download";
          });
        toast(message, "error");
        break;
      }
      case "phone_pairing": {
        const status = $("#pairing-qr-status");
        const code = $("#phone-pairing-code");
        if (status && payload.detail) status.textContent = payload.detail;
        if (payload.status === "CANCELLED") {
          if (code) { code.textContent = ""; code.hidden = true; }
        } else if (payload.status === "CODE_READY" && typeof payload.code === "string" && /^[A-Z0-9]{8}$/.test(payload.code)) {
          if (code) { code.textContent = payload.code; code.hidden = false; }
        } else if (payload.status === "ERROR") {
          if (code) { code.textContent = ""; code.hidden = true; }
          toast(payload.detail || "WhatsApp could not create a linking code.", "error");
        }
        break;
      }
      case "qr": {
        const panel = $("#pairing-qr-panel");
        const image = $("#pairing-qr-image");
        const status = $("#pairing-qr-status");
        // WhatsApp may emit its default QR while the phone-number flow is starting.
        // Do not let that background event replace the number-entry form.
        if (panel?.dataset.mode === "phone") break;
        if (payload.clear) {
          if (image) { image.removeAttribute("src"); image.hidden = true; }
          if (panel) panel.hidden = true;
        } else if (typeof payload.data === "string" && payload.data.startsWith("data:image/png;base64,") && payload.data.length < 250000) {
          if (image) { image.src = payload.data; image.hidden = false; }
          $("#phone-pairing-controls").hidden = true;
          $("#qr-pairing-footnote").hidden = false;
          if (panel) panel.hidden = false;
          if (status) status.textContent = "On your phone, go to WhatsApp → Linked devices → Link a device, then scan this code.";
        }
        break;
      }
      case "state":
        state.connection = { ...state.connection, ...payload };
        if (String(payload.connection || "").toUpperCase() === "CONNECTED") {
          const code = $("#phone-pairing-code");
          if (code) { code.textContent = ""; code.hidden = true; }
          const panel = $("#pairing-qr-panel");
          if (panel) { panel.hidden = true; panel.dataset.mode = "connected"; }
        }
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
      case "message": {
        const incoming = payload.message && !payload.message.fromMe;
        if (incoming && payload.message.id) {
          const started = state.typingStartedAt[payload.chatId];
          const elapsed = started ? Date.now() - started : state.pendingTypingDuration[payload.chatId];
          if (started) finishTypingTimer(payload.chatId);
          delete state.pendingTypingDuration[payload.chatId];
          persistTypingDuration(String(payload.message.id), elapsed || 0);
        }
        if (payload.chatId === state.selectedId) { loadMessages(state.selectedId); autoDownloadPendingAudio(state.selectedId); }
        loadSnapshot();
        renderChats();
        updateVisibleConversationMessages();
        break;
      }
      case "messages":
        if (payload.chatId === state.selectedId) {
          loadMessages(payload.chatId);
          autoDownloadPendingAudio(payload.chatId);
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
      case "obsidianResult": {
        const button = $("#obsidian-test");
        if (button) button.disabled = false;
        const box = $("#obsidian-result");
        if (box) box.textContent = payload.message || (payload.ok ? "Obsidian REST API connection successful." : "Connection test failed.");
        if (payload.ok) toast("Obsidian connection works.");
        state.pendingObsidianTest = null;
        break;
      }
      case "modelsResult":
        applyModelsResult(payload);
        break;
      case "archiveStatus":
        populateArchiveSettings();
        break;
      case "settings":
        state.settings = { ...state.settings, ...payload };
        renderGlobalAiControl();
        applyAppearance();
        applySettingsToForm();
        break;
      case "aiResult":
        finishChatAi();
        state.assistantLoading = false;
        if (payload.kind === "assistant") {
          stopAssistantTypingSound();
          const pending = pendingAssistantRequest;
          if (pending && (!payload.requestId || payload.requestId === pending.requestId)) {
            if (pending.watchdog) clearTimeout(pending.watchdog);
            if (!payload.error && String(payload.text || "").trim()) {
              const input = $("#assistant-input");
              if (input && input.value.trim() === pending.text) {
                input.value = "";
                input.style.height = "auto";
              }
              pending.attachments.forEach(file => {
                const index = assistantAttachments.indexOf(file);
                if (index >= 0) assistantAttachments.splice(index, 1);
              });
              playAssistantSample("reply");
            } else {
              pending.discardOptimistic?.();
              if (payload.error) toast(payload.error + " Your draft has been kept so you can retry.", "error");
            }
            pendingAssistantRequest = null;
            renderAssistantAttachments();
            syncAssistantComposer();
          } else if (payload.error) {
            toast(payload.error, "error");
          } else if (String(payload.text || "").trim()) {
            playAssistantSample("reply");
          }
          loadSnapshot();
          renderAssistant();
        } else if (payload.kind === "test") {
          applyTestResult(payload);
        } else if (payload.error) {
          toast(payload.error, "error");
        } else if (payload.kind === "summary") {
          openModal(`<div class="modal-header"><div><h2>Review contact insights</h2><p>Check the summary, topics and explicitly stated preferences. Nothing is saved until you confirm.</p></div><button class="icon-button" data-modal-close aria-label="Close">${iconSvg("x")}</button></div><div class="field"><label for="summary-review">Summary and suggested contact insights</label><textarea id="summary-review" rows="10" maxlength="4000">${esc(payload.text || "")}</textarea></div><div class="modal-actions"><button class="button secondary" data-modal-close>Discard</button><button class="button primary" id="summary-save-profile">Save to contact notes</button></div>`);
          $("#summary-save-profile").addEventListener("click", () => {
            const target = state.chats.find((chat) => chat.id === payload.chatId); if (!target) { toast("Conversation is no longer available.", "error"); return; }
            const summary = $("#summary-review").value.trim().slice(0, 4000);
            const notes = [String(target.notes || "").trim(), summary].filter(Boolean).join("\n\n").slice(0, 4000);
            if (bridge && !nativeCall("updateChatMeta", target.id, JSON.stringify({ notes }))) { toast("Summary could not be saved.", "error"); return; }
            target.notes = notes; closeModal(); toast("Reviewed insights saved to contact notes. Enable AI context separately if you want them used in replies.");
          });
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
        if (!payload.opened) toast("WhatsApp opened. Use its search box if the conversation did not appear automatically.", "warning");
        break;
      case "activity":
        if (payload.message) toast(payload.message, payload.level === "error" ? "error" : "warning");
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
    if ($("#sticker-picker")) { $("#sticker-picker")?.click(); return true; }
    if ($("#modal-root").children.length) { closeModal(); return true; }
    if (!$("#page-chats").hidden && $("#page-chats").classList.contains("chat-open") && isMobileLayout()) {
      closeConversation();
      return true;
    }
    if (state.page !== "chats") { navigate("chats"); return true; }
    return false;
  }

  let viewportSyncTimer = 0;
  let lastLayoutSignature = "";
  const layoutSignature = () => `${isMobileLayout()}:${innerWidth}`;

  function syncLayoutMode() {
    const mobile = isMobileLayout();
    const page = state.page;
    const chatsPage = $("#page-chats");
    const chatOpen = Boolean(chatsPage && !chatsPage.hidden && chatsPage.classList.contains("chat-open") && state.selectedId);
    const nav = $(".bottom-nav");
    if (nav) {
      if (nav.classList.contains("chat-composer-dock") || nav.classList.contains("ai-active")) {
        if (!chatOpen || page !== "chats") restoreBottomNav();
      } else if (nav.classList.contains("assistant-composer-dock") && page !== "assistant") {
        restoreBottomNav();
      }
    }
    if (page === "assistant") {
      renderAssistant();
      syncAssistantComposer();
    } else if (page === "chats") {
      if (chatOpen) renderConversation();
      else renderChats();
    }
    closeAssistantControlMenu(true);
    lastLayoutSignature = layoutSignature();
  }

  function scheduleLayoutSync() {
    clearTimeout(viewportSyncTimer);
    viewportSyncTimer = setTimeout(() => {
      const signature = layoutSignature();
      if (signature === lastLayoutSignature) return;
      syncLayoutMode();
    }, 150);
  }

  let assistantControlCloseTimer = 0;

  function openAssistantControlMenu() {
    const button = $("#assistant-control-button");
    const menu = $("#assistant-control-menu");
    const scrim = $("#assistant-control-scrim");
    if (!menu) return;
    clearTimeout(assistantControlCloseTimer);
    renderGlobalAiControl();
    menu.classList.remove("is-open");
    if (scrim) { scrim.hidden = false; scrim.classList.remove("is-open"); }
    menu.hidden = false;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      menu.classList.add("is-open");
      scrim?.classList.add("is-open");
    }));
    button?.setAttribute("aria-expanded", "true");
  }

  function closeAssistantControlMenu(immediate = false) {
    const button = $("#assistant-control-button");
    const menu = $("#assistant-control-menu");
    const scrim = $("#assistant-control-scrim");
    if (!menu) return;
    clearTimeout(assistantControlCloseTimer);
    button?.setAttribute("aria-expanded", "false");
    if (menu.hidden) { if (scrim) scrim.hidden = true; return; }
    menu.classList.remove("is-open");
    scrim?.classList.remove("is-open");
    if (immediate || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      menu.hidden = true;
      if (scrim) scrim.hidden = true;
      return;
    }
    assistantControlCloseTimer = setTimeout(() => {
      menu.hidden = true;
      if (scrim) scrim.hidden = true;
    }, 190);
  }

  function renderGlobalAiControl() {
    const enabled = state.settings.aiEnabled !== false;
    const toggle = $("#assistant-global-enabled");
    if (toggle) toggle.checked = enabled;
    const status = $("#assistant-global-status");
    if (status) status.textContent = enabled ? "AI is active" : "All AI activity is paused";
    $("#assistant-control-menu")?.classList.toggle("is-paused", !enabled);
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
    // New-chat creation stays disabled until native contact discovery is implemented.
    // Both mobile and desktop overflow controls must open the shared top menu.
    $("#mobile-overflow-button")?.addEventListener("click", openTopMenu);
    $("#top-overflow-button")?.addEventListener("click", openTopMenu);
    $("#create-list-button")?.addEventListener("click", openCreateListModal);
    $("#connection-pill").addEventListener("click", () => navigate("whatsapp"));
    $("#start-phone-pairing")?.addEventListener("click", () => {
      const input = $("#pairing-phone-number");
      const phone = String(input?.value || "").trim();
      const digits = phone.replace(/\D/g, "");
      if (!/^\+?[0-9\s()-]{7,20}$/.test(phone) || digits.length < 7 || digits.length > 15) {
        toast("Enter a valid WhatsApp number with country code.", "error"); input?.focus(); return;
      }
      $("#pairing-qr-panel").dataset.mode = "phone";
      $("#pairing-qr-panel").hidden = false;
      $("#phone-pairing-code").textContent = "";
      $("#phone-pairing-code").hidden = true;
      $("#pairing-qr-status").textContent = "Starting WhatsApp phone-number linking…";
      $("#pairing-qr-image").hidden = true;
      $("#phone-pairing-controls").hidden = false;
      $("#qr-pairing-footnote").hidden = true;
      if (bridge) nativeCall("requestPhonePairing", phone);
      else toast("Phone-number pairing is available in the Android app.", "warning");
    });
    $("#use-qr-pairing")?.addEventListener("click", () => {
      $("#pairing-qr-panel").dataset.mode = "qr";
      $("#phone-pairing-controls").hidden = true;
      $("#qr-pairing-footnote").hidden = false;
      $("#pairing-qr-image").hidden = false;
      $("#pairing-qr-status").textContent = "On your phone, go to WhatsApp → Linked devices → Link a device, then scan this code.";
      if (bridge) nativeCall("requestPairing");
    });
    $("#open-live").addEventListener("click", openPairing);
    $("#pairing-open").addEventListener("click", openPairing);
    $("#reconnect").addEventListener("click", () => {
      if (bridge) {
        if (state.connection.connection === "NOT_LINKED" || state.connection.connection === "LOGGED_OUT") openPairing();
        else nativeCall("reconnect");
      } else toast("Preview: the Android app would reconnect inside ClawLink.", "warning");
    });
    $$("[data-live-capability]").forEach((button) => button.addEventListener("click", () => {
      const capability = button.dataset.liveCapability;
      if (capability === "chats") navigate("chats");
      else if (capability === "status") {
        toast("Status and channel views are not yet verified in ClawLink. No external screen was opened.", "warning");
      } else if (capability === "media") {
        navigate("chats");
        toast("Open a conversation to attach a supported file.", "warning");
      } else if (capability === "voice") {
        toast("Voice-note support is still being verified inside ClawLink.", "warning");
      }
    }));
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
        openPairing();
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
    [["group", "groupDefaultAvatar"], ["channel", "channelDefaultAvatar"]].forEach(([kind, key]) => {
      $(`#${kind}-avatar-file`)?.addEventListener("change", async event => {
        const file = event.target.files?.[0]; event.target.value = "";
        if (!file) return;
        try { const data = await imageAsProfileData(file); updateSettings({ [key]: data }); toast(`Default ${kind} picture saved.`); }
        catch (error) { toast(error.message || "Image could not be selected.", "error"); }
      });
      $(`#reset-${kind}-avatar`)?.addEventListener("click", () => { updateSettings({ [key]: "" }); toast(`ClawLink default ${kind} picture restored.`); });
    });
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
          if (input.dataset.setting === "replyDelaySec") {
            const output = $("#reply-delay-value");
            if (output) output.textContent = `${Number(input.value)}s`;
          } else {
            $("#temperature-value").textContent = Number(input.value).toFixed(1);
          }
        });
        input.addEventListener("change", () => collectSetting(input));
      }
    });
    $$("[data-theme-choice]").forEach((button) => button.addEventListener("click", () => updateSettings({ theme: button.dataset.themeChoice })));
    $$("[data-accent-choice]").forEach((button) => button.addEventListener("click", () => updateSettings({ accent: button.dataset.accentChoice })));
    $("#manage-chat-rules").addEventListener("click", () => {
      navigate("chats");
      toast("Open a conversation and use its AI button to set a per-chat rule.", "warning");
    });
    $("#edit-ai-allowlist")?.addEventListener("click", openAllowlistModal);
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
    $("#assistant-back")?.addEventListener("click", () => navigate("chats"));
    $("#assistant-read-aloud")?.addEventListener("click", () => {
      const latest = [...state.assistant].reverse().find(message => message.role !== "user" && !message.fromMe)?.body;
      if (!latest || !("speechSynthesis" in window)) { toast("No AI response is available to read aloud.", "warning"); return; }
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(String(latest));
      window.speechSynthesis.speak(utterance);
    });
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
    renderGlobalAiControl();
    aiControlButton?.addEventListener("click", () => {
      if (!aiControlMenu) return;
      if (aiControlMenu.hidden || !aiControlMenu.classList.contains("is-open")) openAssistantControlMenu();
      else closeAssistantControlMenu();
    });
    $("#assistant-control-scrim")?.addEventListener("click", () => closeAssistantControlMenu());
    aiControlMenu?.querySelector("[data-open-settings]")?.addEventListener("click", () => {
      closeAssistantControlMenu(true);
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
      if (aiControlMenu && !aiControlMenu.hidden && !event.target.closest("#assistant-control-menu, #assistant-control-button, #assistant-control-scrim")) {
        closeAssistantControlMenu();
      }
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && aiControlMenu && !aiControlMenu.hidden) {
        closeAssistantControlMenu();
        aiControlButton?.focus();
      }
    });
    $("#assistant-send")?.addEventListener("click", () => {
      const form = $("#assistant-form");
      if (form && !form.contains($("#assistant-send"))) form.requestSubmit();
    });
    $("#assistant-form").addEventListener("submit", (event) => {
      event.preventDefault();
      askAssistant($("#assistant-input").value);
    });
    $("#assistant-attach")?.addEventListener("click", () => openStickerPicker({id:"assistant"}));
    $("#assistant-image")?.addEventListener("click", () => $("#assistant-file")?.click());
    $("#assistant-file")?.addEventListener("change", event => { addAssistantFiles(event.target.files); event.target.value = ""; });
    $("#assistant-image-file")?.addEventListener("change", event => { addAssistantFiles(event.target.files); event.target.value = ""; });
    $("#assistant-attachments")?.addEventListener("click", event => {
      const button = event.target.closest("[data-remove-assistant-file]");
      if (!button) return;
      assistantAttachments.splice(Number(button.dataset.removeAssistantFile), 1);
      renderAssistantAttachments(); syncAssistantComposer();
    });
    $("#assistant-input").addEventListener("input", event => {
      playAssistantKey();
      event.target.style.height = "auto";
      const maxHeight = Math.round(window.innerHeight * 0.38);
      event.target.style.height = `${Math.min(event.target.scrollHeight, maxHeight)}px`;
      event.target.style.overflowY = event.target.scrollHeight > maxHeight ? "auto" : "hidden";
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
        assistantRecorder.start(); $("#assistant-mic").classList.add("recording"); toast("Recording voice note. Tap the microphone again to finish.", "warning");
      } catch (_) { toast("Microphone permission was not granted.", "error"); }
    });
    syncAssistantComposer();
    $("#assistant-input").addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        $("#assistant-form").requestSubmit();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && $("#modal-root").children.length) { closeModal(); return; }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        navigate("chats");
      }
    });
    const media = matchMedia("(prefers-color-scheme: dark)");
    media.addEventListener?.("change", applyAppearance);
    window.addEventListener("resize", scheduleLayoutSync);
    window.addEventListener("orientationchange", scheduleLayoutSync);
    screen.orientation?.addEventListener?.("change", scheduleLayoutSync);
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
    let ticks = 0;
    setInterval(() => {
      render();
      // Persist elapsed usage periodically rather than writing localStorage each second.
      if (++ticks % 15 === 0) save();
    }, 1000);
    window.addEventListener("pagehide", save);
    return { setActive, render };
  })();

  let introIndex = 0;
  function renderIntroSlide(index) {
    const slides = $$("[data-intro-slide]");
    if (!slides.length) return;
    introIndex = Math.max(0, Math.min(slides.length - 1, Number(index) || 0));
    slides.forEach((slide, i) => {
      const active = i === introIndex;
      slide.hidden = !active;
      slide.classList.toggle("active", active);
      slide.setAttribute("aria-hidden", String(!active));
    });
    $$("[data-intro-go]").forEach((dot, i) => {
      const active = i === introIndex;
      dot.classList.toggle("active", active);
      if (active) dot.setAttribute("aria-current", "step");
      else dot.removeAttribute("aria-current");
    });
    const back = $("#intro-back");
    const next = $("#intro-next");
    if (back) back.disabled = introIndex === 0;
    if (next) next.innerHTML = introIndex === slides.length - 1 ? "Get started <span aria-hidden=\"true\">→</span>" : "Continue <span aria-hidden=\"true\">→</span>";
  }

  function completeIntro() {
    try { localStorage.setItem("clawlink-intro-completed-v1", "true"); } catch (_) {}
    const screen = $("#intro-screen");
    if (screen) {
      screen.hidden = true;
      screen.setAttribute("aria-hidden", "true");
    }
    navigate("chats");
  }

  function setupIntro() {
    const screen = $("#intro-screen");
    if (!screen || screen.dataset.bound === "true") return;
    screen.dataset.bound = "true";
    $("#replay-intro")?.addEventListener("click", () => {
      try { localStorage.removeItem("clawlink-intro-completed-v1"); } catch (_) {}
      screen.hidden = false;
      screen.setAttribute("aria-hidden", "false");
      renderIntroSlide(0);
      requestAnimationFrame(() => $("#intro-skip")?.focus());
    });
    let lastNextAt = 0;
    let lastBackAt = 0;
    $("#intro-skip")?.addEventListener("click", completeIntro);
    $("#intro-back")?.addEventListener("click", () => {
      const now = Date.now();
      if (now - lastBackAt < 350) return;
      lastBackAt = now;
      renderIntroSlide(introIndex - 1);
    });
    $("#intro-next")?.addEventListener("click", () => {
      const now = Date.now();
      if (now - lastNextAt < 450) return;
      lastNextAt = now;
      const total = $$("[data-intro-slide]").length;
      if (introIndex >= total - 1) completeIntro();
      else renderIntroSlide(introIndex + 1);
    });
    $$("[data-intro-go]").forEach(dot => dot.addEventListener("click", () => renderIntroSlide(dot.dataset.introGo)));
    let touchStartX = null;
    screen.addEventListener("pointerdown", event => {
      if (event.target.closest("button")) return;
      touchStartX = event.clientX;
    });
    screen.addEventListener("pointerup", event => {
      if (touchStartX === null) return;
      const delta = event.clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(delta) < 55) return;
      if (delta < 0) {
        if (introIndex === $$("[data-intro-slide]").length - 1) completeIntro();
        else renderIntroSlide(introIndex + 1);
      } else renderIntroSlide(introIndex - 1);
    });
    screen.addEventListener("keydown", event => {
      if (screen.hidden || event.target.closest("button")) return;
      if (event.key === "ArrowRight") { event.preventDefault(); renderIntroSlide(introIndex + 1); }
      if (event.key === "ArrowLeft") { event.preventDefault(); renderIntroSlide(introIndex - 1); }
      if (event.key === "Escape") { event.preventDefault(); completeIntro(); }
    });
    let completed = false;
    try { completed = localStorage.getItem("clawlink-intro-completed-v1") === "true"; } catch (_) {}
    if (!completed) {
      screen.hidden = false;
      screen.setAttribute("aria-hidden", "false");
      renderIntroSlide(0);
      requestAnimationFrame(() => $("#intro-skip")?.focus());
    }
  }

  function initialise() {
    hydrateIcons();
    // Keep the first-paint shimmer visible while the native snapshot is fetched.
    // Its row count was derived from the real cached/native chat count in index.html.
    if (!bridge) loadSnapshot();
    applyAppearance();
    applySettingsToForm();
    renderHeaderStatus();
    // Render cached conversations immediately; native snapshot refresh follows
    // without leaving a blocking skeleton on the main screen.
    renderChats();
    renderConversation();
    renderConnectionPage();
    renderAssistant();
    updateUnread();
    setupEvents();
    setupSwipeNavigation();
    setupIntro();
    lastLayoutSignature = layoutSignature();
    void ensureDefaultWallpaper();
    establishPreviewNotice();
    if (state.preview) {
      $("#save-provider").title = "Preview: settings use local browser memory";
    }
    if (bridge) {
      setTimeout(() => {
        loadSnapshot();
        applyAppearance();
        applySettingsToForm();
        renderHeaderStatus();
        renderChats();
        renderConversation();
        renderConnectionPage();
        renderAssistant();
        updateUnread();
      }, 0);
    }
  }

  function receiveSharedContent(payload) {
    if (!payload || !payload.data || !String(payload.data).startsWith("data:")) return;
    if (String(payload.data).length > 23 * 1024 * 1024) { toast("This shared file is too large. Maximum size is 16 MB.", "error"); return; }
    const eligible = state.chats.filter(chat => !chat.isChannel && !chat.isBroadcast);
    if (!eligible.length) { toast("No conversations are available to receive this item.", "error"); return; }
    openModal('<div class="modal-header"><div><h2>Share with contacts</h2><p>' + esc(payload.name || "Shared item") + '</p></div><button class="icon-button" data-modal-close aria-label="Close">' + iconSvg("x") + '</button></div><input id="share-contact-search" class="field" placeholder="Search contacts or groups"><div class="share-contact-list" id="share-contact-list">' + eligible.map(chat => '<label class="share-contact-option"><input type="checkbox" value="' + esc(chat.id) + '"><span>' + esc(chat.name || chat.id) + '</span></label>').join("") + '</div><div class="modal-actions"><button class="button secondary" data-modal-close>Cancel</button><button class="button primary" id="share-send-selected">Send</button></div>');
    const list = $("#share-contact-list");
    $("#share-contact-search").addEventListener("input", event => {
      const query = event.target.value.toLowerCase();
      $$(".share-contact-option", list).forEach(row => row.hidden = !row.textContent.toLowerCase().includes(query));
    });
    $("#share-send-selected").addEventListener("click", () => {
      const ids = $$('input[type="checkbox"]:checked', list).map(input => input.value);
      if (!ids.length) { toast("Select at least one conversation.", "error"); return; }
      let sent = 0, failed = 0;
      ids.forEach(id => {
        const result = parseJson(nativeCall("sendMedia", id, payload.data, payload.name || "Shared file", "", false, false), null);
        if (result && !result.error) sent++; else failed++;
      });
      closeModal();
      if (failed) toast(sent + " shared; " + failed + " could not be queued.", "warning");
    });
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
    openChatFromNotification: (chatId) => { if (chatId) selectChat(String(chatId)); },
    receiveShare: receiveSharedContent,
    setUsageActive: (active) => usageTimer.setActive(Boolean(active)),
  };
  initialise();
})();
