// Text safety checks for kids' creations (titles, Latin names, myths).
// Runs unchanged in the browser and in the Supabase Edge Function (a copy lives in supabase/functions/_shared).
//
// Result categories:
//   blocked  → the text cannot be submitted (profanity/slurs, personal information, contact attempts)
//   flags    → allowed, but highlighted for the reviewing adult (unkind words, possible self-harm, names/schools)
import { RegExpMatcher, englishDataset, englishRecommendedTransformers } from "../vendor/obscenity.mjs";
import { ALLOW_WORDS, ALLOW_PHRASES } from "./allowlist.js";

const matcher = new RegExpMatcher({ ...englishDataset.build(), ...englishRecommendedTransformers });

export const LIMITS = { title: 40, latin: 40, myth: 1500 };

// Zero-width and other invisible characters that can be used to sneak words past a filter
const INVISIBLE = /[­͏؜ᅟᅠ឴឵᠎​-‏‪-‮⁠-⁯ㅤ︀-️﻿]/g;

export function normalise(text) {
  return String(text ?? "").normalize("NFKC").replace(INVISIBLE, "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

// Replace allowlisted words/phrases (e.g. "Eridanus", "summa cum laude") with spaces so they are never matched.
function maskAllowed(text) {
  let out = text;
  for (const phrase of ALLOW_PHRASES) {
    const re = new RegExp(phrase.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"), "giu");
    out = out.replace(re, (m) => " ".repeat(m.length));
  }
  out = out.replace(/[\p{L}’']+/gu, (w) => (ALLOW_WORDS.has(w.toLowerCase().replace(/[’']s$/, "")) ? " ".repeat(w.length) : w));
  return out;
}

// "f u c k", "f.u.c.k", "f-u-c-k": join runs of 3+ single letters so they can be checked as one word.
function joinSpacedLetters(text) {
  const runs = [];
  const re = /(?:^|[^\p{L}])((?:\p{L}[\s.\-_*·]+){2,}\p{L})(?![\p{L}])/gu;
  let m;
  while ((m = re.exec(text))) runs.push(m[1].replace(/[^\p{L}]/gu, ""));
  return runs;
}

const PII = [
  { re: /[\w.+-]+@[\w-]+(\.[\w-]+)+/i, why: "an email address" },
  { re: /\b(https?:\/\/|www\.)\S+/i, why: "a web link" },
  { re: /\b[\w-]+\.(com|net|org|io|gg|co|uk|us|ca|au|me|tv|app|xyz|info|biz|ly|link)\b/i, why: "a website address" },
  { re: /(?:\+?\d[\s().-]*){9,}\d|\(\d{3}\)\s*\d{3}[\s.-]?\d{4}|\b\d{3}[\s.-]\d{3}[\s.-]\d{4}\b/, why: "a phone number" },
  { re: /(^|\s)@[A-Za-z0-9_.]{2,}/, why: "a social media username" },
  { re: /\b\d{1,5}\s+([A-Z][a-z]+\s+){0,3}(street|st|avenue|ave|road|rd|lane|ln|drive|dr|boulevard|blvd|court|ct|way|place|pl|terrace|close|crescent)\b/i, why: "a street address" },
  { re: /\b(snapchat|snap ?me|insta(gram)?|tik ?tok|discord|whats ?app|telegram|kik|messenger|facebook|fb|twitter|x\.com|youtube|twitch|roblox user(name)?|fortnite (name|id)|my (user ?name|gamertag|ign))\b/i, why: "a social media or game account" },
  { re: /\b(text|call|message|dm|email|add|follow|meet)\s+me\b/i, why: "a request to contact you" },
  { re: /\b(my|our) (home )?address\b|\bi live (at|on|in)\b|\bmy (phone|number|password)\b/i, why: "personal details" },
];

// Allowed but shown to the reviewing adult
const FLAGS = [
  { re: /\b(kill (yo)?u?rself|kys|want to die|wanna die|end my life|hurt myself|cut myself|suicide|self[- ]harm)\b/i, why: "possible self-harm language: please check on this child", level: "urgent" },
  { re: /\b(stupid|idiot|dumb|ugly|fat|loser|shut up|hate (you|him|her|them)|nobody likes|you suck|weirdo|freak)\b/i, why: "unkind words" },
  { re: /\bmy name is\b|\bmy (real|full|last) name\b/i, why: "may include a real name" },
  { re: /(?:\d[\s().-]?){7,8}/, why: "contains a long number (could be a phone number)" },
  { re: /\b(school|academy|elementary|primary|middle school|high school|grade \d+|year \d+ (at|in))\b/i, why: "mentions a school or grade" },
];

/**
 * Check one text field.
 * @returns {{ ok: boolean, text: string, blocked: {why: string, match?: string}[], flags: {why: string, level?: string}[] }}
 */
export function checkText(raw, field = "myth") {
  const text = normalise(raw).trim();
  const blocked = [], flags = [];
  const max = LIMITS[field] ?? 1500;
  if (text.length > max) blocked.push({ why: `is too long (${text.length} of ${max} characters)` });

  const masked = maskAllowed(text);
  const hits = matcher.getAllMatches(masked, true);
  for (const h of hits) blocked.push({ why: "contains a word that isn’t allowed here", match: text.slice(h.startIndex, h.endIndex + 1) });
  for (const joined of joinSpacedLetters(masked)) {
    if (matcher.hasMatch(joined) && !ALLOW_WORDS.has(joined.toLowerCase())) blocked.push({ why: "contains a hidden word that isn’t allowed here", match: joined });
  }
  for (const p of PII) {
    const m = masked.match(p.re);
    if (m) blocked.push({ why: `looks like it contains ${p.why}. Keep personal details private!`, match: m[0].trim() });
  }
  for (const f of FLAGS) {
    const m = masked.match(f.re);
    if (m) flags.push({ why: f.why, level: f.level || "info", match: m[0] });
  }
  return { ok: blocked.length === 0, text, blocked, flags };
}
