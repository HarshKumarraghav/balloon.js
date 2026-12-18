const ADJECTIVES = [
  "bouncy",
  "breezy",
  "bright",
  "bubbly",
  "cosmic",
  "crisp",
  "dapper",
  "fizzy",
  "floaty",
  "fluffy",
  "gentle",
  "glowing",
  "jolly",
  "lively",
  "lucky",
  "mellow",
  "nimble",
  "peppy",
  "plucky",
  "rosy",
  "snappy",
  "sparkly",
  "sunny",
  "swift",
  "vivid",
  "witty",
  "zesty",
];

const NOUNS = [
  "balloon",
  "breeze",
  "cloud",
  "comet",
  "dream",
  "feather",
  "galaxy",
  "glider",
  "kite",
  "lantern",
  "meadow",
  "nebula",
  "orbit",
  "pebble",
  "rocket",
  "sky",
  "spark",
  "sunrise",
  "voyage",
  "wave",
  "zephyr",
];

function pick<T>(list: readonly T[], random: () => number): T {
  return list[Math.floor(random() * list.length)] as T;
}

/** A friendly, valid package name such as `sunny-kite`. */
export function randomProjectName(random: () => number = Math.random): string {
  return `${pick(ADJECTIVES, random)}-${pick(NOUNS, random)}`;
}
