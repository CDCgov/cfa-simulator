<script lang="ts">
import { json as jsonLang } from "@codemirror/lang-json";
import type { Extension } from "@codemirror/state";

type Format = "json" | "toml" | "yaml";
type Value = Record<string, unknown>;

interface FormatCodec {
  parse: (t: string) => Value;
  stringify: (v: Value) => string;
  language: () => Extension;
}

const codecs: Partial<Record<Format, FormatCodec>> = {
  json: {
    parse: (t) => JSON.parse(t) as Value,
    stringify: (v) => JSON.stringify(v, null, 2),
    language: () => jsonLang(),
  },
};

const codecLoads: Partial<Record<Format, Promise<FormatCodec>>> = {};

// YAML and TOML parsers + CodeMirror grammars load on demand so the default
// JSON path skips ~42 KB gz of format libraries. Module-scoped so loaded
// codecs are reused synchronously across subsequent mounts.
function loadCodec(f: Format): Promise<FormatCodec> {
  if (codecs[f]) return Promise.resolve(codecs[f]);
  const load =
    f === "yaml"
      ? (codecLoads.yaml ??= import("./yamlFormat")
          .then(({ yamlCodec }) => {
            codecs.yaml = yamlCodec;
            return yamlCodec;
          })
          .catch((err) => {
            delete codecLoads.yaml;
            throw err;
          }))
      : (codecLoads.toml ??= import("./tomlFormat")
          .then(({ tomlCodec }) => {
            codecs.toml = tomlCodec;
            return tomlCodec;
          })
          .catch((err) => {
            delete codecLoads.toml;
            throw err;
          }));
  return load;
}
</script>

<script setup lang="ts">
import {
  ref,
  shallowRef,
  watch,
  useTemplateRef,
  onMounted,
  onUnmounted,
} from "vue";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import {
  bracketMatching,
  defaultHighlightStyle,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from "@codemirror/language";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { Compartment, EditorState } from "@codemirror/state";
import {
  EditorView,
  crosshairCursor,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  highlightActiveLineGutter,
  highlightSpecialChars,
  keymap,
  lineNumbers,
  rectangularSelection,
} from "@codemirror/view";
import Box from "../Box/Box.vue";
import Button from "../Button/Button.vue";
import SelectBox from "../SelectBox/SelectBox.vue";

const props = withDefaults(
  defineProps<{
    value: Value;
    format?: Format;
    height?: string;
    fontSize?: string;
    filename?: string;
  }>(),
  { format: "json", height: "320px", fontSize: "var(--font-size-sm)" },
);

const emit = defineEmits<{ apply: [value: Value] }>();

const formatOptions = [
  { value: "json", label: "JSON" },
  { value: "toml", label: "TOML" },
  { value: "yaml", label: "YAML" },
];

function serialize(v: Value, f: Format): string | undefined {
  return codecs[f]?.stringify(v);
}

function parse(t: string, f: Format): Value {
  const codec = codecs[f];
  if (!codec) throw new Error(`Format ${f} is still loading`);
  return codec.parse(t);
}

const format = ref<Format>(props.format);
const text = ref(serialize(props.value, format.value) ?? "");
const error = ref("");
const language = shallowRef<Extension>(codecs[format.value]?.language() ?? []);
let formatSeq = 0;

if (!codecs[format.value]) {
  const initialFormat = format.value;
  const seq = ++formatSeq;
  void loadCodec(initialFormat).then((codec) => {
    if (seq !== formatSeq || format.value !== initialFormat) return;
    const seeded = codec.stringify(props.value);
    lastSeeded = seeded;
    if (!text.value) text.value = seeded;
    language.value = codec.language();
  });
}

// Clear a previously-surfaced parse error as soon as the text parses
// cleanly again, so the user doesn't have to re-trigger Apply just to
// see the error go away after they fix it.
watch(text, () => {
  if (!error.value) return;
  try {
    parse(text.value, format.value);
    error.value = "";
  } catch {
    // Still broken — keep the error visible.
  }
});

const isMac =
  typeof navigator !== "undefined" &&
  /Mac|iPhone|iPad/.test(navigator.platform);
const applyShortcut = isMac ? "⌘S" : "Ctrl+S";

// External value updates (e.g., parent Reset) re-seed the editor. We
// compare against the last value we sourced from the parent — not
// against the live editor text — so a parent re-render that hands us a
// fresh object ref with the same contents doesn't clobber whatever the
// user is currently typing.
let lastSeeded = text.value;
watch(
  () => props.value,
  (v) => {
    const next = serialize(v, format.value);
    if (next === undefined || next === lastSeeded) return;
    lastSeeded = next;
    text.value = next;
    error.value = "";
  },
  { deep: true },
);

// Convert text between formats by round-tripping through `parse` ->
// `serialize`. If the current text doesn't parse, we keep the old
// format and surface the error.
async function onFormatChange(next: string) {
  const target = next as Format;
  if (target === format.value) return;
  const sourceFormat = format.value;
  const seq = ++formatSeq;
  try {
    const [currentCodec, targetCodec] = await Promise.all([
      loadCodec(sourceFormat),
      loadCodec(target),
    ]);
    if (seq !== formatSeq) return;
    const parsed = currentCodec.parse(text.value);
    text.value = targetCodec.stringify(parsed);
    lastSeeded = targetCodec.stringify(props.value);
    format.value = target;
    language.value = targetCodec.language();
    error.value = "";
  } catch (e) {
    if (seq !== formatSeq) return;
    error.value = `Cannot switch format: ${(e as Error).message}`;
  }
}

function handleApply() {
  try {
    const parsed = parse(text.value, format.value);
    error.value = "";
    emit("apply", parsed);
  } catch (e) {
    error.value = (e as Error).message;
  }
}

// Auto-apply when the editor loses focus, but only when the text parses
// cleanly (we don't want to nag with errors as the user clicks away —
// they can hit Apply explicitly to see what's wrong) and only when the
// parsed value actually differs from `props.value`.
function handleBlur() {
  let parsed: Value;
  try {
    parsed = parse(text.value, format.value);
  } catch {
    return;
  }
  if (serialize(parsed, format.value) === serialize(props.value, format.value))
    return;
  error.value = "";
  emit("apply", parsed);
}

// CodeMirror's contenteditable doesn't fire `blur` when the user clicks
// on a non-focusable element (e.g., empty page area or a chart svg), so
// we watch document pointerdown for clicks outside our wrapper and
// trigger the blur-apply logic ourselves.
const rootRef = useTemplateRef<HTMLElement>("rootRef");

function onDocumentPointerDown(e: PointerEvent) {
  const target = e.target as Node | null;
  if (!rootRef.value || !target) return;
  if (rootRef.value.contains(target)) return;
  handleBlur();
}

onMounted(() => {
  document.addEventListener("pointerdown", onDocumentPointerDown);
});
onUnmounted(() => {
  document.removeEventListener("pointerdown", onDocumentPointerDown);
});

// The editor is a bare EditorView rather than vue-codemirror: that
// wrapper hard-codes CodeMirror's `basicSetup`, which drags the search
// panel, lint and the autocompletion popup into the lazy chunk for
// nothing. The list below is basicSetup without those packages, so there
// is no in-editor Ctrl-F or selection-match highlighting.
const languageCompartment = new Compartment();
function createExtensions(): Extension[] {
  return [
    languageCompartment.of(language.value),
    lineNumbers(),
    highlightActiveLineGutter(),
    highlightSpecialChars(),
    history(),
    foldGutter(),
    drawSelection(),
    dropCursor(),
    EditorState.allowMultipleSelections.of(true),
    indentOnInput(),
    syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
    bracketMatching(),
    closeBrackets(),
    rectangularSelection(),
    crosshairCursor(),
    highlightActiveLine(),
    EditorState.tabSize.of(2),
    indentUnit.of("  "),
    EditorView.lineWrapping,
    EditorView.updateListener.of((update) => {
      if (update.docChanged) {
        const doc = update.state.doc.toString();
        if (doc !== text.value) text.value = doc;
      }
      if (update.focusChanged && !update.view.hasFocus) handleBlur();
    }),
    // Bind Cmd/Ctrl+S to Apply and stop the browser from intercepting it
    // for its own "Save page as…" dialog.
    keymap.of([
      {
        key: "Mod-s",
        preventDefault: true,
        run: () => {
          handleApply();
          return true;
        },
      },
      ...closeBracketsKeymap,
      ...defaultKeymap,
      ...historyKeymap,
      ...foldKeymap,
    ]),
  ];
}

const editorHost = useTemplateRef<HTMLDivElement>("editorHost");
let view: EditorView | undefined;

onMounted(() => {
  view = new EditorView({
    parent: editorHost.value!,
    state: EditorState.create({
      doc: text.value,
      extensions: createExtensions(),
    }),
  });
});
onUnmounted(() => view?.destroy());

watch(text, (next) => {
  if (!view || next === view.state.doc.toString()) return;
  view.dispatch({
    changes: { from: 0, to: view.state.doc.length, insert: next },
  });
});
watch(language, (next) => {
  view?.dispatch({ effects: languageCompartment.reconfigure(next) });
});

// `YYYYMMDD-HHMMSS` in local time — readable, sortable, and filesystem-safe
// on Windows (no colons). Computed at export time so the name reflects
// when the user clicked, not when the editor mounted.
function defaultFilename(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, "0");
  const ts =
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}` +
    `-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
  return `params-${ts}`;
}

function handleExport() {
  const ext = format.value === "yaml" ? "yml" : format.value;
  const mime =
    format.value === "json"
      ? "application/json"
      : format.value === "yaml"
        ? "application/yaml"
        : "application/toml";
  const base = props.filename ?? defaultFilename();
  const blob = new Blob([text.value], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${base}.${ext}`;
  a.click();
  URL.revokeObjectURL(url);
}

const fileInput = useTemplateRef<HTMLInputElement>("fileInput");

function handleImport() {
  fileInput.value?.click();
}

function inferFormat(filename: string): Format {
  const n = filename.toLowerCase();
  if (n.endsWith(".yaml") || n.endsWith(".yml")) return "yaml";
  if (n.endsWith(".toml")) return "toml";
  return "json";
}

async function onFileChange(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const seq = ++formatSeq;
  const raw = await file.text();
  const inferred = inferFormat(file.name);
  const codec = await loadCodec(inferred);
  if (seq !== formatSeq) return;
  format.value = inferred;
  lastSeeded = codec.stringify(props.value);
  language.value = codec.language();
  text.value = raw;
  try {
    codec.parse(raw);
    error.value = "";
  } catch (err) {
    error.value = (err as Error).message;
  }
  input.value = "";
}
</script>

<template>
  <div ref="rootRef" class="param-editor">
    <div class="param-editor-toolbar">
      <SelectBox
        :model-value="format"
        aria-label="Format"
        :options="formatOptions"
        @update:model-value="(v: string | undefined) => v && onFormatChange(v)"
      />
      <div class="param-editor-actions">
        <Button variant="secondary" @click="handleImport">Import</Button>
        <Button variant="secondary" @click="handleExport">Export</Button>
        <Button @click="handleApply">Apply</Button>
      </div>
      <input
        ref="fileInput"
        type="file"
        accept=".json,.toml,.yaml,.yml,application/json,text/plain"
        class="visually-hidden"
        tabindex="-1"
        aria-hidden="true"
        @change="onFileChange"
      />
    </div>
    <div
      ref="editorHost"
      class="param-editor-cm"
      :style="{ height, fontSize }"
    />
    <div class="param-editor-error-region" role="status">
      <Box v-if="error" variant="error" class="param-editor-error">
        {{ error }}
      </Box>
    </div>
    <p class="param-editor-shortcut-hint">
      Press <kbd>{{ applyShortcut }}</kbd> to apply, or click outside the
      editor.
    </p>
  </div>
</template>

<style scoped>
.param-editor {
  display: flex;
  flex-direction: column;
  gap: 0.5em;
  min-width: 0;
}

.param-editor-toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5em;
  align-items: center;
  justify-content: space-between;
}

.param-editor-actions {
  display: flex;
  gap: 0.25em;
}

.param-editor-cm {
  border: 1px solid var(--color-border);
  border-radius: 0.375em;
  overflow: hidden;
}

.param-editor-cm :deep(.cm-editor) {
  height: 100%;
  outline: none;
}

.param-editor-cm :deep(.cm-editor.cm-focused) {
  outline: none;
}

.param-editor-cm :deep(.cm-scroller) {
  font-family: var(--font-family-mono);
}

.param-editor-error {
  white-space: pre-wrap;
  word-break: break-word;
}

.param-editor-shortcut-hint {
  margin: 0;
  font-size: var(--font-size-xs, 0.75em);
  color: var(--color-text-secondary, #666);
}

.param-editor-shortcut-hint kbd {
  font-family: inherit;
  padding: 0.1em 0.35em;
  border: 1px solid var(--color-border);
  border-radius: 0.25em;
  background: var(--color-bg-1, transparent);
  font-size: 0.95em;
}
</style>
