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

export const redaction = {
  kicker: "what a shop sees",
  steps: [
    {
      title: "today, an age check takes",
      serif: "everything.",
      body: "a photo of your licence goes to a vendor you’ve never heard of: your face, name, birth date, address and document number, kept on someone else’s server.",
    },
    {
      title: "helikia checks it all, then",
      serif: "hides it.",
      body: "your phone proves the issuer’s signature and the over-18 line inside a zero-knowledge proof. none of these fields leave your device.",
    },
    {
      title: "one fact",
      serif: "survives.",
      body: "midnight records that a trusted issuer says you’re over 18 for this checkout. no name, no birth date, not even which authority signed it.",
    },
  ],
  countLabel: "things the shop can read",
  cardTitle: "mobile driving licence",
  cardLabel: "A sample mobile driving licence. Scrolling hides every field until only an over-18 seal is left.",
  /** Sample data: this person doesn't exist. */
  fields: [
    { label: "surname", value: "Okafor" },
    { label: "given names", value: "Amara" },
    { label: "birth date", value: "14.03.2001" },
    { label: "document no", value: "TEST-DL-0417" },
    { label: "address", value: "12 Marina Road, Lagos", wide: true },
    { label: "issued by", value: "Test authority" },
    { label: "expires", value: "01.06.2033" },
  ],
  mrz: ["DLNGAOKAFOR<<AMARA<<<<<<<<<<<<<<", "TESTDL0417<2NGA0103149F3306011<<"],
  sealRing: "verified on midnight · over eighteen · ",
  close: { before: "that’s all the shop", serif: "learns." },
};
