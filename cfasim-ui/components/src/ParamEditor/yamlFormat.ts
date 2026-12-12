import { yaml as yamlLang } from "@codemirror/lang-yaml";
import { parse, stringify } from "yaml";
import type { Extension } from "@codemirror/state";

export const yamlCodec = {
  parse: (t: string) => parse(t) as Record<string, unknown>,
  stringify: (v: Record<string, unknown>) => stringify(v),
  language: (): Extension => yamlLang(),
};
