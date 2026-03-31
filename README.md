# Vocab Definitions

An Obsidian plugin that shows JMDict dictionary definitions for annotated
vocabulary blocks, without leaving the reading view.

## How it works

In reading view, every `<details><summary>Vocab</summary>` block gets a 📖
button injected into the summary line. Clicking the button opens a compact
popup showing definitions for each word in the block. Click the button again,
or click anywhere outside the popup, to dismiss it. Works on desktop and iOS.

The popup shows each bullet's key (the Japanese tokens you wrote) followed by
the first two senses from JMDict, collapsed to one line.

## Setup

The plugin reads from `jmdict-sidecar.json`, a pre-built lookup file that lives
alongside your Markdown files. Generate it from the `llm-review` project:

```
cd /path/to/obsidian/docs
node build-jmdict-sidecar.mjs
# or: npm run sidecar
```

Re-run after annotating new vocabulary. The sidecar syncs to iOS automatically
via whatever Obsidian sync you use.

The plugin finds `jmdict-sidecar.json` by walking up the directory tree from
the open note, so it works as long as the sidecar is somewhere above the note
in the vault hierarchy.

## Vocabulary format

The plugin looks for blocks in this format:

```markdown
また夜…
<details><summary>Vocab</summary>
- また 又
- よる 夜
</details>
```

Each bullet's leading Japanese tokens (hiragana, katakana, kanji) are used as
the dictionary lookup key. Any non-Japanese trailing text in a bullet (notes,
sense hints) is ignored for lookup purposes.

## Files

- `main.js` — plugin source (plain CommonJS, no build step)
- `manifest.json` — Obsidian plugin manifest
- `jmdict-sidecar.json` — generated lookup data (not in this directory,
  lives with the content)
