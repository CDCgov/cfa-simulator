import { StreamLanguage } from "@codemirror/language";
import { toml as tomlMode } from "@codemirror/legacy-modes/mode/toml";
import { parse, stringify } from "smol-toml";
import type { Extension } from "@codemirror/state";

export const tomlCodec = {
  parse: (t: string) => parse(t) as Record<string, unknown>,
  stringify: (v: Record<string, unknown>) => stringify(v),
  language: (): Extension => StreamLanguage.define(tomlMode),
};
