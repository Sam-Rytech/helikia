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

export const compare = {
  kicker: "two ways to say yes",
  title: "one leaves a copy of you behind.",
  serif: "the other doesn’t.",
  today: {
    tag: "today · id upload",
    heading: "your licence, kept by someone else",
    lines: [
      ["licence_front.jpg", "uploaded"],
      ["licence_back.jpg", "uploaded"],
      ["selfie.jpg", "uploaded"],
      ["retention", "per vendor policy"],
    ],
    note: "piles like this leak: about 70,000 id photos may have been exposed through one of discord’s vendors in 2025.",
  },
  helikia: {
    tag: "helikia · on midnight",
    heading: "one line on a public record",
    lines: [
      ["sessions[315cb795…aa80]", "vinoteca"],
      ["passes", "+= 1"],
      ["name, birth date, photo", "never sent"],
      ["issuer", "hidden in the proof"],
    ],
    note: "the shop sees that a trusted issuer says you’re over 18, for this checkout, this hour. there’s nothing else to leak.",
  },
};

export const route = {
  kicker: "how a pass travels",
  title: "from “are you 18?” to an open checkout, in about a",
  serif: "minute.",
  clockLabel: "elapsed",
  /** Seconds on the clock when each stop is reached. */
  stops: [
    {
      label: "the shop",
      t: 0,
      title: "the shop asks",
      body: "checkout stays locked. the shop hands your wallet its site id and a one-time session. no upload form.",
      img: "/landing/shop-locked.jpg",
      alt: "The demo wine shop with checkout locked and a Verify age with Helikia button",
    },
    {
      label: "your wallet",
      t: 3,
      title: "your wallet proves",
      body: "the credential never leaves the tab. a zero-knowledge proof checks the issuer’s signature and the over-18 line.",
      img: "/landing/wallet.jpg",
      alt: "The Helikia wallet with every credential field hidden except Over 18: Yes",
    },
    {
      label: "midnight",
      t: 61,
      title: "midnight records one line",
      body: "the contract verifies the proof and writes only this: this session at this shop passed. checkout unlocks.",
      img: null,
      alt: "",
    },
    {
      label: "anyone",
      t: 64,
      title: "anyone can check",
      body: "an auditor, a judge or you can confirm the pass from the public record. no wallet needed.",
      img: "/landing/checker.jpg",
      alt: "The public checker showing a pass on Preprod",
    },
  ],
  chain: {
    comment: "// the only thing written on chain",
    tx: "tx 000d3d0bc2a6e3d4d516448972e2b2bd51ae101c18ec2b61013136b3eaf2f57a21",
  },
};

export const closing = {
  title: "see it work on a",
  serif: "real",
  titleEnd: "chain.",
  body: "the demo shop and the public checker run live on midnight preprod. try a checkout, or open a pass a browser wallet proved and read it straight from the record.",
  primary: { label: "try the demo shop", href: "/shop" },
  secondary: {
    label: "open a real pass",
    href: "/verify?net=preprod&session=315cb7959ee11736a842ae753325788be6b8154fac0dedce460832080da3aa80",
  },
  wordmark: "helikia",
};

export const footer = {
  note: "test credentials only. nobody on this page is real.",
  built: "built on midnight · compact 0.36.1",
};
