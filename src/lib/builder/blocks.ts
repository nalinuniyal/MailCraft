import type { Block, BlockProps, BlockType, Design, DesignSettings } from "./types";

export const FONT_STACKS: { label: string; value: string }[] = [
  { label: "System sans-serif", value: "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif" },
  { label: "Arial / Helvetica", value: "Arial, Helvetica, sans-serif" },
  { label: "Georgia (serif)", value: "Georgia, 'Times New Roman', Times, serif" },
  { label: "Verdana", value: "Verdana, Geneva, sans-serif" },
  { label: "Trebuchet MS", value: "'Trebuchet MS', Helvetica, sans-serif" },
  { label: "Courier (mono)", value: "'Courier New', Courier, monospace" },
];

export const DEFAULT_SETTINGS: DesignSettings = {
  width: 600,
  backgroundColor: "#f1f5f9",
  contentColor: "#ffffff",
  textColor: "#334155",
  headingColor: "#0f172a",
  linkColor: "#4f46e5",
  accentColor: "#4f46e5",
  fontFamily: FONT_STACKS[0].value,
  baseFontSize: 16,
  radius: 8,
  preheader: "",
  darkMode: true,
};

const PH = (w: number, h: number, label = "Image") => `https://placehold.co/${w}x${h}/e2e8f0/475569?text=${encodeURIComponent(label)}`;

export const BLOCK_DEFAULTS: { [K in BlockType]: BlockProps[K] } = {
  logo: { src: PH(160, 48, "Logo"), alt: "Company logo", width: 140, href: "https://example.com", align: "center", backgroundColor: "" },
  heading: { text: "Your headline goes here", level: 1, align: "left", color: "" },
  text: { text: "Write your message here. Use **bold**, *italic* and [links](https://example.com). Press Enter twice for a new paragraph.", align: "left", fontSize: 0, color: "" },
  button: { label: "Shop now", href: "https://example.com", align: "left", backgroundColor: "", textColor: "#ffffff", fullWidth: false },
  image: { src: PH(600, 300), alt: "Describe the image", href: "", width: 100, align: "center" },
  divider: { color: "#e2e8f0", thickness: 1, padding: 8 },
  spacer: { height: 32 },
  hero: { image: PH(600, 280, "Hero image"), alt: "", title: "Big news this season", text: "A short line that makes people want to read on.", buttonLabel: "Find out more", buttonUrl: "https://example.com", backgroundColor: "#eef2ff", textColor: "", align: "center" },
  columns: {
    count: 2,
    stackOnMobile: true,
    items: [0, 1, 2].map((i) => ({ image: PH(280, 180, `Item ${i + 1}`), alt: "", title: `Feature ${i + 1}`, text: "A sentence or two about this.", buttonLabel: "Learn more", buttonUrl: "https://example.com" })),
  },
  product: { image: PH(240, 240, "Product"), alt: "Product photo", name: "Product name", price: "$49.00", description: "One line that sells it.", buttonLabel: "Buy now", buttonUrl: "https://example.com" },
  social: { align: "center", links: [{ label: "Instagram", url: "https://instagram.com" }, { label: "LinkedIn", url: "https://linkedin.com" }, { label: "X", url: "https://x.com" }] },
  footer: { company: "Your Company Inc.", address: "123 Main Street, City, Country", unsubscribeUrl: "{{ unsubscribe_url }}", preferencesUrl: "{{ preferences_url }}", note: "You're receiving this email because you signed up on our website." },
  html: { code: "<p style=\"margin:0;\">Custom HTML</p>" },
};

export const BLOCK_META: { type: BlockType; label: string; description: string; group: "Content" | "Layout" | "Commerce" | "Advanced" }[] = [
  { type: "logo", label: "Logo", description: "Brand logo with link", group: "Content" },
  { type: "heading", label: "Heading", description: "Title text", group: "Content" },
  { type: "text", label: "Text", description: "Paragraphs with bold, italic and links", group: "Content" },
  { type: "button", label: "Button", description: "Bulletproof call to action", group: "Content" },
  { type: "image", label: "Image", description: "Full-width or sized image", group: "Content" },
  { type: "hero", label: "Hero", description: "Image, title, text and button", group: "Layout" },
  { type: "columns", label: "Columns", description: "2 or 3 cards side by side", group: "Layout" },
  { type: "divider", label: "Divider", description: "Horizontal line", group: "Layout" },
  { type: "spacer", label: "Spacer", description: "Empty space", group: "Layout" },
  { type: "product", label: "Product", description: "Image, name, price, button", group: "Commerce" },
  { type: "social", label: "Social links", description: "Links to your profiles", group: "Advanced" },
  { type: "footer", label: "Footer", description: "Address and unsubscribe links", group: "Advanced" },
  { type: "html", label: "Custom HTML", description: "Paste your own code", group: "Advanced" },
];

let counter = 0;
export function newId() {
  counter = (counter + 1) % 1e6;
  return `b${Date.now().toString(36)}${counter.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

export function createBlock<T extends BlockType>(type: T): Block {
  const props = structuredClone(BLOCK_DEFAULTS[type]);
  const padding = type === "spacer" || type === "divider" ? { top: 0, bottom: 0, x: 32 } : type === "hero" ? { top: 0, bottom: 0, x: 0 } : { top: 12, bottom: 12, x: 32 };
  return { id: newId(), type, props, padding, backgroundColor: "", hideOnMobile: false } as Block;
}

export function cloneBlock(b: Block): Block {
  return { ...structuredClone(b), id: newId() } as Block;
}

function withProps<T extends BlockType>(type: T, patch: Partial<BlockProps[T]>): Block {
  const b = createBlock(type);
  Object.assign(b.props, patch);
  return b;
}

export const DESIGN_PRESETS: { id: string; name: string; description: string; build: () => Design }[] = [
  { id: "blank", name: "Blank", description: "Start from an empty canvas", build: () => ({ version: 1, settings: { ...DEFAULT_SETTINGS }, blocks: [] }) },
  {
    id: "newsletter", name: "Newsletter", description: "Logo, hero, two stories, footer",
    build: () => ({ version: 1, settings: { ...DEFAULT_SETTINGS, preheader: "This month's highlights in two minutes." }, blocks: [
      withProps("logo", {}), createBlock("hero"),
      withProps("heading", { text: "What's new this month", level: 2 }), createBlock("text"), createBlock("columns"),
      createBlock("divider"), createBlock("social"), createBlock("footer"),
    ] }),
  },
  {
    id: "promo", name: "Promotion", description: "Bold offer with products",
    build: () => ({ version: 1, settings: { ...DEFAULT_SETTINGS, accentColor: "#e11d48", linkColor: "#e11d48", preheader: "Our biggest sale of the year starts now." }, blocks: [
      withProps("logo", {}), withProps("heading", { text: "30% off everything", align: "center" }),
      withProps("text", { text: "This weekend only. Use code **SAVE30** at checkout.", align: "center" }), withProps("button", { label: "Shop the sale", align: "center" }),
      createBlock("spacer"), createBlock("product"), createBlock("product"), createBlock("footer"),
    ] }),
  },
  {
    id: "welcome", name: "Welcome", description: "Greeting and next steps",
    build: () => ({ version: 1, settings: { ...DEFAULT_SETTINGS, preheader: "Three quick steps to get started." }, blocks: [
      withProps("logo", {}), withProps("heading", { text: "Welcome, {{ first_name | default: \"there\" }}!" }),
      withProps("text", { text: "Thanks for joining. Here's how to get the most out of your account:\n\n**1. Complete your profile.** It takes a minute.\n\n**2. Invite your team.** Work together from day one." }),
      withProps("button", { label: "Get started" }), createBlock("divider"), createBlock("footer"),
    ] }),
  },
];

export function isDesign(value: unknown): value is Design {
  return !!value && typeof value === "object" && (value as Design).version === 1 && Array.isArray((value as Design).blocks) && typeof (value as Design).settings === "object";
}
