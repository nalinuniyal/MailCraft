import type * as Monaco from "monaco-editor";

let registered = false;

/**
 * Registers "html-merge": HTML highlighting plus generic template tags:
 * {{ merge_tags }}, {% logic %} and *|PIPE_TAGS|*.
 */
export function registerEmailLanguages(monaco: typeof Monaco) {
  if (registered) return;
  registered = true;
  const mergeRules: Monaco.languages.IMonarchLanguageRule[] = [
    [/\{\{[\s\S]*?\}\}/, "merge.tag"],
    [/\{%[\s\S]*?%\}/, "merge.logic"],
    [/\*\|[A-Z0-9_:]+\|\*/, "merge.tag"],
  ];
  monaco.languages.register({ id: "html-merge", extensions: [".html"] });
  monaco.languages.setMonarchTokensProvider("html-merge", {
    ignoreCase: true,
    tokenizer: {
      root: [
        ...mergeRules,
        [/<!--/, "comment", "@htmlComment"],
        [/<style[^>]*>/, { token: "tag", next: "@style", nextEmbedded: "css" }],
        [/<\/?[\w:-]+/, { token: "tag", next: "@tag" }],
        [/&\w+;|&#\d+;|&#x[0-9a-f]+;/, "string.escape"],
        [/[^<{*&]+/, ""],
        [/[<{*&]/, ""],
      ],
      htmlComment: [[/-->/, "comment", "@pop"], [/[^-]+/, "comment"], [/./, "comment"]],
      style: [[/<\/style\s*>/, { token: "tag", next: "@pop", nextEmbedded: "@pop" }]],
      tag: [
        [/\/?>/, { token: "tag", next: "@pop" }],
        ...mergeRules,
        [/[\w:-]+(?=\s*=)/, "attribute.name"],
        [/"[^"]*"/, "attribute.value"],
        [/'[^']*'/, "attribute.value"],
        [/=/, "delimiter"],
        [/\s+/, ""],
      ],
    },
  } as Monaco.languages.IMonarchLanguage);
}
