/*
  Vocab Definitions — Obsidian plugin

  Injects a 📖 button into every <details><summary>Vocab</summary> block in
  reading view. Clicking the button toggles a definition popover. Clicking
  anywhere outside the popover dismisses it.

  The popover is positioned absolutely inside the <summary> element (which gets
  position:relative), so it scrolls with the page on both platforms.

  Requires jmdict-sidecar.json somewhere in the ancestor directory tree of the
  open note (typically alongside the Markdown files in llm-review/).
  Build it with: node build-jmdict-sidecar.mjs

  Only active in Reading mode (MarkdownPostProcessor).
*/

const { Plugin } = require("obsidian");

// True if a character is Japanese (hiragana, katakana, CJK unified ideographs,
// extension A, compatibility ideographs, iteration mark, prolonged sound mark).
function isJapanese(ch) {
  const cp = ch.codePointAt(0);
  return (
    (cp >= 0x3040 && cp <= 0x309f) || // hiragana
    (cp >= 0x30a0 && cp <= 0x30ff) || // katakana
    (cp >= 0x4e00 && cp <= 0x9fff) || // CJK unified
    (cp >= 0x3400 && cp <= 0x4dbf) || // CJK extension A
    (cp >= 0xf900 && cp <= 0xfaff) || // CJK compatibility
    cp === 0x3005 || // 々 iteration mark
    cp === 0x30fc   // ー prolonged sound mark
  );
}

// Extract leading Japanese tokens from a bullet string, stopping at the first
// token that contains no Japanese characters. Mirrors extractJapaneseTokens
// from shared.mjs so the lookup key matches what the sidecar script wrote.
function extractJapaneseTokens(text) {
  const tokens = [];
  for (const token of text.trim().split(/\s+/)) {
    if (!token) continue;
    if ([...token].some(isJapanese)) tokens.push(token);
    else break;
  }
  return tokens;
}

// Build the canonical sidecar lookup key from a bullet string:
// the leading Japanese tokens joined by a single space.
function bulletKey(bullet) {
  return extractJapaneseTokens(bullet).join(" ");
}

// Render definition cards for an array of JMDict word objects into a container
// element. `tags` is the tag-code → human-readable-label map from the sidecar.
// `bullets` is the parallel array of raw bullet strings (used as the header in
// compact mode). When `compact` is true, shows only the bullet key as the
// header and the first three senses collapsed to one line each (glosses within
// a sense joined by ", "; senses joined by "; "), with no part-of-speech info.
function renderCards(container, words, tags, { compact = false, bullets = [] } = {}) {
  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const card = container.createDiv({ cls: "vocab-def-card" });

    if (compact) {
      // Header: the raw bullet text (e.g. "また 又") — what the user wrote
      const bullet = bullets[i] ?? "";
      // card.createEl("div", { cls: "vocab-def-head", text: bullet });

      // First couple of senses, each collapsed to a comma-joined gloss string,
      // all joined by "; " on one line.
      const senses = (word.sense ?? []).slice(0, 2);
      const more = (word.sense ?? []).length > 2 ? "…" : "";
      const senseLine = senses
        .map((s) =>
          (s.gloss ?? [])
            .filter((g) => g.lang === "eng")
            .map((g) => g.text)
            .join(", "),
        )
        .filter(Boolean)
        .join("; ");
      card.createEl("div", { cls: "vocab-def-compact-senses", text: `${bullet} ${senseLine}${more}` });
    } else {
      // Header: kanji forms · kana forms
      const kanjiTexts = (word.kanji ?? [])
        .filter((k) => !k.tags.includes("iK") && !k.tags.includes("sK"))
        .map((k) => k.text);
      const kanaTexts = (word.kana ?? [])
        .filter((k) => !k.tags.includes("ik") && !k.tags.includes("sk"))
        .map((k) => k.text);
      card.createEl("div", {
        cls: "vocab-def-head",
        text: [...kanjiTexts, ...kanaTexts].join("・"),
      });

      // Senses with part-of-speech
      const ol = card.createEl("ol", { cls: "vocab-def-senses" });
      for (const sense of word.sense ?? []) {
        const li = ol.createEl("li");

        const posCodes = sense.partOfSpeech ?? [];
        if (posCodes.length > 0) {
          const posLabels = posCodes.map((code) => tags[code] ?? code).join(", ");
          li.createEl("span", { cls: "vocab-def-pos", text: posLabels });
          li.appendText(" ");
        }

        const glosses = (sense.gloss ?? [])
          .filter((g) => g.lang === "eng")
          .map((g) => g.text)
          .join("; ");
        li.appendText(glosses);
      }
    }
  }
}

// Minimal CSS injected once into the document head.
const STYLE = `
/* Avoid a large gap between paragraph and details */
.el-p:has(+ .el-details) > p {
  margin-block-end: 0;
}

.vocab-def-btn {
  font-size: 0.75em;
  padding: 0 0.5em;
  margin-left: 0.5em;
  vertical-align: middle;
  cursor: pointer;
  border: 1px solid var(--background-modifier-border);
  border-radius: 4px;
  background: var(--background-secondary);
  color: var(--text-muted);
}
summary.vocab-def-anchor {
  position: relative;
}
.vocab-def-popover {
  position: absolute;
  left: 0;
  top: 2em;
  z-index: 9999;
  max-width: 420px;
  max-height: 60vh;
  overflow-y: auto;
  background: var(--background-primary);
  border: 1px solid var(--background-modifier-border);
  border-radius: 8px;
  box-shadow: 0 4px 20px rgba(0,0,0,0.25);
  padding: 0.75em 1em;
}
.vocab-def-card {
  border-bottom: 1px solid var(--background-modifier-border);
}
.vocab-def-card:last-child {
  border-bottom: none;
}
.vocab-def-head {
  font-size: 1.05em;
  font-weight: 600;
  margin-bottom: 0.2em;
}
.vocab-def-senses {
  margin: 0;
  padding-left: 1.4em;
}
.vocab-def-senses li {
  margin-bottom: 0.15em;
}
.vocab-def-pos {
  font-size: 0.8em;
  color: var(--text-muted);
  font-style: italic;
}
.vocab-def-compact-senses {
  font-size: 0.9em;
  color: var(--text-muted);
}
`;

module.exports = class VocabDefinitionsPlugin extends Plugin {
  // Cached sidecar data: { tags, entries } or null if not found.
  // undefined = not yet searched.
  sidecar = undefined;

  async onload() {
    const styleEl = document.head.createEl("style", { attr: { id: "vocab-def-styles" } });
    styleEl.textContent = STYLE;

    this.registerMarkdownPostProcessor((el, ctx) => {
      el.querySelectorAll("details").forEach((details) => {
        const summary = details.querySelector("summary");
        if (!summary || summary.textContent.trim() !== "Vocab") return;

        // Mark the <details> as the positioning parent for the popover.
                // <summary> is the positioning parent so the popover scrolls with the page.
        summary.classList.add("vocab-def-anchor");

        const btn = createEl("button", {
          cls: "vocab-def-btn",
          text: "📖",
          attr: { title: "Show definitions" },
        });
        summary.appendChild(btn);

        btn.addEventListener("click", async (evt) => {
          evt.stopPropagation(); // don't toggle <details>
          evt.preventDefault();

          const existing = summary.querySelector(".vocab-def-popover");
          if (existing) {
            existing.remove();
            return;
          }

          if (this.sidecar === undefined) {
            this.sidecar = await this.findSidecar(ctx.sourcePath);
          }
          const { words, bullets, tags } = this.resolveWords(details);
          this.showPopover(summary, words, bullets, tags);
        });
      });
    });
  }

  onunload() {
    document.getElementById("vocab-def-styles")?.remove();
  }

  // Walk ancestor directories of sourcePath looking for jmdict-sidecar.json.
  // Returns parsed sidecar object or null.
  async findSidecar(sourcePath) {
    const adapter = this.app.vault.adapter;
    const parts = sourcePath.split("/");
    for (let i = parts.length - 1; i >= 0; i--) {
      const dir = parts.slice(0, i).join("/");
      const candidate = (dir ? dir + "/" : "") + "jmdict-sidecar.json";
      if (await adapter.exists(candidate)) {
        try {
          const raw = await adapter.read(candidate);
          console.log("Vocab Definitions: loaded sidecar from", candidate);
          return JSON.parse(raw);
        } catch (e) {
          console.error("Vocab Definitions: failed to parse sidecar:", e);
          return null;
        }
      }
    }
    console.warn("Vocab Definitions: jmdict-sidecar.json not found for", sourcePath);
    return null;
  }

  // Extract bullets from the <details> DOM node and look each up in the sidecar.
  // Returns { words, bullets, tags } where bullets[i] is the raw bullet string
  // for words[i] (used as the compact header).
  resolveWords(details) {
    const text = details.textContent ?? "";
    const lines = text.split("\n");
    const words = [];
    const bullets = [];
    const missing = [];
    const tags = this.sidecar?.tags ?? {};
    const entries = this.sidecar?.entries ?? {};

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith("- ")) continue;
      const bullet = trimmed.slice(2).trim();
      if (!bullet) continue;
      const key = bulletKey(bullet);
      if (!key) continue;
      if (entries[bullet]) {
        words.push(entries[bullet]);
        bullets.push(bullet);
      } else if (entries[key]) {
        // Fallback: match by Japanese-tokens-only key for bullets with trailing notes
        words.push(entries[key]);
        bullets.push(key);
      } else {
        missing.push(bullet);
      }
    }

    if (missing.length > 0) {
      console.warn("Vocab Definitions: no sidecar entry for:", missing);
    }
    return { words, bullets, tags };
  }

  // Create and insert the popover div inside `summary` (absolutely positioned).
  // Dismisses when the user clicks anywhere outside it.
  showPopover(summary, words, bullets, tags) {
    const popover = summary.createDiv({ cls: "vocab-def-popover" });

    if (words.length === 0) {
      popover.createEl("p", {
        cls: "vocab-def-empty",
        text: this.sidecar
          ? "No definitions found — is the sidecar up to date?"
          : "jmdict-sidecar.json not found. Run: node build-jmdict-sidecar.mjs",
      });
    } else {
      renderCards(popover, words, tags, { compact: true, bullets });
    }

    // Dismiss on any click outside the popover.
    const onClickOutside = (evt) => {
      // Ignore clicks inside the summary (which contains both the button and
      // the popover) — the button's own handler manages toggle from there.
      if (summary.contains(evt.target)) return;
      popover.remove();
      document.removeEventListener("click", onClickOutside, { capture: true });
    };
    // Capture phase so we see clicks before they're stopped by anything else.
    // Timeout so this very click (which opened the popover) doesn't immediately close it.
    setTimeout(() => {
      document.addEventListener("click", onClickOutside, { capture: true });
    }, 0);
  }
};
