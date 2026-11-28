// Every word on the landing page lives here, so copy changes never touch layout.
export const REPO_URL = "https://github.com/Sam-Rytech/helikia";

export const nav = {
  brand: "helikia",
  links: [
    { label: "how it works", href: "#how" },
    { label: "shop", href: "/shop" },
    { label: "checker", href: "/verify" },
    { label: "github", href: REPO_URL },
  ],
  cta: { label: "try the demo", href: "/shop" },
};

export const hero = {
  /** Three oversized words, staggered across the screen. */
  words: ["your", "age,", "only."],
  lede: "prove you’re over 18 with the id already on your phone. the shop learns yes. nothing else leaves.",
  stats: {
    live: { label: "passes on midnight preprod", fallback: "5" },
    stored: { value: "0", label: "id photos stored" },
    prove: { value: "~60s", label: "to prove in-circuit" },
  },
  scrollCue: "scroll",
};
