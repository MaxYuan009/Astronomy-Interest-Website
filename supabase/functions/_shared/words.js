// Generated star names ("Brave Comet 42") and secret words ("ruby-orbit-falcon-17") for students,
// plus the preset comment phrases and report reasons. Shared with the Edge Functions (see tools/sync_shared.mjs).
// Children never type a username or password of their own, so they can't put personal details in them.

const ADJECTIVES = ["Brave", "Bright", "Clever", "Curious", "Gentle", "Happy", "Kind", "Lucky", "Mighty", "Quiet", "Swift", "Wise",
  "Bold", "Calm", "Cosmic", "Golden", "Silver", "Shining", "Starry", "Sunny", "Daring", "Merry", "Noble", "Polar"];
const NOUNS = ["Comet", "Nebula", "Quasar", "Pulsar", "Nova", "Meteor", "Orbit", "Galaxy", "Rocket", "Moon", "Planet", "Star",
  "Aurora", "Eclipse", "Asteroid", "Telescope", "Phoenix", "Pegasus", "Dragon", "Lyra", "Lynx", "Falcon", "Dolphin", "Owl"];
const SECRET_WORDS = ["amber", "anchor", "apple", "arrow", "badger", "basil", "beacon", "berry", "breeze", "bubble", "cactus", "candle",
  "canyon", "cedar", "cherry", "cloud", "clover", "coral", "cosmos", "crystal", "daisy", "dragon", "falcon", "feather",
  "fern", "forest", "garnet", "glacier", "harbor", "hazel", "honey", "island", "jade", "jasper", "kite", "lantern",
  "lemon", "lotus", "maple", "meadow", "mint", "orbit", "otter", "pebble", "pepper", "pine", "planet", "puffin",
  "quartz", "rain", "river", "rocket", "ruby", "sage", "sail", "shell", "spruce", "summit", "thunder", "tiger",
  "tulip", "velvet", "willow", "zebra"];

function randInt(n) {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0] % n;
}
const pick = (list) => list[randInt(list.length)];

export function makeStarName() {
  return `${pick(ADJECTIVES)} ${pick(NOUNS)} ${10 + randInt(90)}`;
}
export function makeSecretWords() {
  return `${pick(SECRET_WORDS)}-${pick(SECRET_WORDS)}-${pick(SECRET_WORDS)}-${10 + randInt(90)}`;
}
export const normaliseSecret = (s) => String(s || "").toLowerCase().trim().replace(/[\s_.]+/g, "-");
// Class codes use A–Z and 2–9 without the easily confused I, L, O, 0 and 1.
export const normaliseCode = (s) => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Index = number stored in the database (0–11)
export const PHRASES = ["⭐ Amazing!", "I love your myth!", "What a beautiful shape!", "How did you think of this?",
  "This would look great in the night sky!", "Your Latin name is clever!", "I want to visit this solar system!",
  "This galaxy is stunning!", "Great storytelling!", "So creative!", "I learned something new!", "Can you make another one?"];

export const REPORT_REASONS = { unkind: "It’s unkind or bullying", rude: "It has a rude word or shape", personal: "It shares someone’s personal information", scary: "It’s scary or upsetting", other: "Something else is wrong" };
