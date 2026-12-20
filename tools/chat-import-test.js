"use strict";
const assert = require("assert");
const path = require("path");
const { parseTimestamp, parseTxtTranscript } = require(path.join(__dirname, "..", "android/app/src/main/assets/app/chat_import.js"));

// Exported bracket format written by ClawLink (toLocaleString + You/Sender).
const exported = parseTimestamp("12/19/2026, 10:45:03 AM");
assert.strictEqual(new Date(exported).getFullYear(), 2026);
assert.strictEqual(new Date(exported).getMonth(), 11);
assert.strictEqual(new Date(exported).getDate(), 19);
assert.strictEqual(new Date(exported).getHours(), 10);
assert.strictEqual(new Date(exported).getMinutes(), 45);
assert.strictEqual(new Date(exported).getSeconds(), 3);

assert.strictEqual(new Date(parseTimestamp("12/19/2026, 3:05:00 PM")).getHours(), 15);
assert.strictEqual(new Date(parseTimestamp("12/19/2026, 12:00:00 AM")).getHours(), 0);
assert.strictEqual(new Date(parseTimestamp("2026-12-19 10:45")).getHours(), 10);
assert.ok(Number.isNaN(parseTimestamp("not a date")));

const now = new Date(2026, 11, 19, 12, 0, 0).getTime();
const iso = parseTxtTranscript([
  "Maya Chen",
  "=========",
  "[12/19/2026, 10:45:03 AM] You: Hello there",
  "[12/19/2026, 10:46:10 AM] Maya Chen: Hi there: friend",
  "12/19/26, 10:47 AM - Maya Chen: Android style line",
  "[2026-12-19 10:48] Sam: ISO style line",
  "Untimestamped follow-up",
  "Me: Me label counts as outgoing",
].join("\n"), now);

assert.strictEqual(iso.length, 6);
assert.strictEqual(iso[0].body, "Hello there");
assert.strictEqual(iso[0].sender, "You");
assert.strictEqual(iso[0].fromMe, true);
assert.strictEqual(iso[0].timestamp, new Date(2026, 11, 19, 10, 45, 3).getTime());
assert.strictEqual(iso[1].body, "Hi there: friend");
assert.strictEqual(iso[1].sender, "Maya Chen");
assert.strictEqual(iso[1].fromMe, false);
assert.strictEqual(new Date(iso[2].timestamp).getHours(), 10);
assert.strictEqual(iso[2].sender, "Maya Chen");
assert.strictEqual(iso[3].body, "ISO style line");
assert.strictEqual(iso[4].body, "Untimestamped follow-up");
assert.strictEqual(iso[4].timestamp, iso[3].timestamp + 1);
assert.strictEqual(iso[5].fromMe, true);
assert.strictEqual(iso[5].body, "Me label counts as outgoing");

const untimed = parseTxtTranscript("First line\nSecond line", now);
assert.strictEqual(untimed.length, 2);
assert.strictEqual(untimed[0].timestamp, now);
assert.strictEqual(untimed[1].timestamp, now + 1);

const empty = parseTxtTranscript("   \n=====\n", now);
assert.strictEqual(empty.length, 0);

console.log("chat_import tests passed");
