/* Pure chat-transcript import helper shared by the WebView app and Node tests. */
(function (root) {
  function parseTimestamp(text) {
    if (!text) return NaN;
    const cleaned = String(text).trim().replace(/\u202f/g, " ").replace(/\u00a0/g, " ");
    if (!cleaned) return NaN;
    let m = cleaned.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (m) return new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] || 0)).getTime();
    m = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*([AaPp]\.?[Mm]\.?)?$/);
    if (m) {
      let year = +m[3];
      if (year < 100) year += 2000;
      let hour = +m[4];
      const ampm = (m[7] || "").toLowerCase();
      if (ampm.startsWith("p") && hour < 12) hour += 12;
      if (ampm.startsWith("a") && hour === 12) hour = 0;
      return new Date(year, +m[1] - 1, +m[2], hour, +m[5], +(m[6] || 0)).getTime();
    }
    const parsed = Date.parse(cleaned);
    return Number.isFinite(parsed) ? parsed : NaN;
  }

  function parseTxtTranscript(raw, fallbackNow) {
    const lines = String(raw || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    const now = Number.isFinite(fallbackNow) ? fallbackNow : Date.now();
    const out = [];
    let lastTimestamp = NaN;
    for (let index = 0; index < lines.length; index++) {
      const line = lines[index];
      if (/^[=\-_*]{3,}$/.test(line)) continue;
      // A plain title underlined with "====" is the export header, not a message.
      if (!line.startsWith("[") && /^={3,}$/.test(lines[index + 1] || "")) { index++; continue; }
      let timestamp = NaN;
      let rest = line;
      if (line.startsWith("[")) {
        const close = line.indexOf("]");
        if (close > 1) {
          timestamp = parseTimestamp(line.slice(1, close));
          if (Number.isFinite(timestamp)) rest = line.slice(close + 1).trim();
        }
      }
      if (!Number.isFinite(timestamp)) {
        // Android-style export: "12/19/26, 10:45 AM - Sender: message"
        const dash = line.match(/^(.+?)\s+-\s+(.*)$/);
        if (dash) {
          const candidate = parseTimestamp(dash[1]);
          if (Number.isFinite(candidate)) { timestamp = candidate; rest = dash[2]; }
        }
      }
      let sender = "Imported";
      let body = rest;
      const sep = rest.indexOf(": ");
      if (sep > 0 && sep <= 80) {
        sender = rest.slice(0, sep).trim();
        body = rest.slice(sep + 2).trim();
      }
      if (!body && !rest) continue;
      if (Number.isFinite(timestamp)) lastTimestamp = timestamp;
      else if (Number.isFinite(lastTimestamp)) timestamp = lastTimestamp + 1;
      else timestamp = now + out.length;
      out.push({
        timestamp,
        sender,
        fromMe: /^(you|me)$/i.test(sender),
        body: body.trim(),
        type: "chat",
        imported: true,
      });
    }
    return out;
  }

  const api = { parseTimestamp, parseTxtTranscript };
  root.ClawLinkChatImport = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
