/** Block-based email design. Stored as JSON on the project and rendered to table-based HTML. */

export type Align = "left" | "center" | "right";

export interface DesignSettings {
  width: number;            // content width in px (480–800)
  backgroundColor: string;  // page background
  contentColor: string;     // email body background
  textColor: string;
  headingColor: string;
  linkColor: string;
  accentColor: string;      // default button colour
  fontFamily: string;
  baseFontSize: number;
  radius: number;           // button / card corner radius
  preheader: string;
  darkMode: boolean;        // add prefers-color-scheme styles
}

export interface ColumnItem { image: string; alt: string; title: string; text: string; buttonLabel: string; buttonUrl: string }

export type BlockProps = {
  logo: { src: string; alt: string; width: number; href: string; align: Align; backgroundColor: string };
  heading: { text: string; level: 1 | 2 | 3; align: Align; color: string };
  text: { text: string; align: Align; fontSize: number; color: string };
  button: { label: string; href: string; align: Align; backgroundColor: string; textColor: string; fullWidth: boolean };
  image: { src: string; alt: string; href: string; width: number; align: Align };
  divider: { color: string; thickness: number; padding: number };
  spacer: { height: number };
  hero: { image: string; alt: string; title: string; text: string; buttonLabel: string; buttonUrl: string; backgroundColor: string; textColor: string; align: Align };
  columns: { count: 2 | 3; items: ColumnItem[]; stackOnMobile: boolean };
  product: { image: string; alt: string; name: string; price: string; description: string; buttonLabel: string; buttonUrl: string };
  social: { align: Align; links: { label: string; url: string }[] };
  footer: { company: string; address: string; unsubscribeUrl: string; preferencesUrl: string; note: string };
  html: { code: string };
};

export type BlockType = keyof BlockProps;

export type Block<T extends BlockType = BlockType> = T extends BlockType
  ? { id: string; type: T; props: BlockProps[T]; padding: { top: number; bottom: number; x: number }; backgroundColor: string; hideOnMobile: boolean }
  : never;

export interface Design {
  version: 1;
  settings: DesignSettings;
  blocks: Block[];
}
