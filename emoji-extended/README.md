# Emoji Extended

By **naudh1r**.

Turn it on in Mods to replace the row of eight beside the phone's composer with a smiley.
It works offline. The picker and supported sent messages use OpenMoji colour artwork.

## Using the picker

- Pick several emoji at the caret without closing the panel. Escape, right-click outside a field or a press outside the panel closes it.
- Recent starts with the phone's eight and keeps up to 24 distinct picks. The star ranks that same history by use. Each pick earns a point, and a point loses half its weight every seven days. Recency breaks ties.
- Search across categories by name, keyword or alias. Try `lol`, `:joy:`, `phoenix` or a country name. Hover or focus a cell to see its name and alias. Aliases work in picker search only.
- Press Down from the focused smiley to open search, or Down from search to enter the results. Use the arrows to move, Up from the first row to return to search, and Enter to pick. Enter in search picks its first result.
- The hand changes the tone on supported people and gestures, including in Recent. Choose yellow to reset. The tone selector offers one tone at a time. Incoming mixed-tone sequences can still display their own artwork.
- One to three emoji with no caption appear large in supported messages. Ordinary text uses smaller inline pictures. One-line previews can request inline sizing. The phone can omit the bubble behind large emoji.
- The native input, unhooked screens and messages with the mod disabled use the system font. Flags or newer emoji may look different there. If a picture is missing, the mod falls back to the original characters.

## Data and compatibility

Only Unicode text is inserted. There are no new AI calls, save migrations or remote image requests.
The existing localStorage key `vu-emoji:prefs` stores recent picks, frequency scores and tone on this device. If storage is blocked the picker still works for the session.
The installed mod implements `emojiTool` and `sentText`. A comment box or preview must use those hooks to get the corresponding enhancement. The composer controls undo, focus and caret behavior.

## 1.1.0

- Bundle offline OpenMoji 17 artwork for 3,944 Unicode sequences, including flags, with 1,914 base choices and 330 sets of five tones.
- Show the smiley immediately and prepare recent emoji during idle time. Replace per-glyph canvas encoding with small WebP sheets.
- Add frequently used emoji, keyword and alias search, a clear button, a hover and focus preview and arrow-key navigation.
- Keep the panel on the stage near its edges and avoid picking while confirming an IME composition in search.
- Skip segmentation for ASCII, preserve text presentation and improve handling of keycaps, flags and toned gestures.

## 1.0.0

- The panel: every emoji in tabs, search, the ones you used last first and one skin tone for
  every hand and person, beside the phone's box and any mod's that takes the game's emoji tool.
- Emoji in texts, posts and comments a size up from the words, and a message of one to three
  drawn big.
- Built from its own folder in `naudh1r/vx-mods` with `vxmod`, no longer part of the game.
  Your recent emoji and skin tone are kept.

## Building

The generated artwork and data are checked in. With the release kit built, run these commands from this folder.

```sh
node "$KIT/bin/vxmod.mjs" pack
node "$KIT/bin/vxmod.mjs" check release/emoji-extended-1.1.0.zip
```

For regeneration, use Python 3.11+ with Pillow 12.3.0 (libwebp 1.6.0 for the recorded build).
Run `node scripts/emojiData.mjs` or pass a cache directory as the first argument. Set `PYTHON` to choose an interpreter.
The first run fetches three checksum-verified inputs. Subsequent runs can use the cache offline.
The script verifies Unicode and artwork coverage, all five simple variants per tone set, tile uniqueness and lossless round trips.
It regenerates the JSON under `src/`, credits and 3×3 pages under `assets/openmoji/`.
Each 72 px picture has a two-pixel transparent gutter. Keep the page geometry in sync with EmojiArt.tsx and EmojiText.css.

The kit copies assets beside the renderer and serves them under the installed mod's `vxmod://emoji-extended/` address.
Keep the ID stable. A built-in host integration needs its own asset routing. See [verification notes](VERIFICATION.md) for the exact test scope.

## Credits and licences

Emoji artwork and search metadata by [OpenMoji](https://openmoji.org/), [release 17.0.0](https://github.com/hfg-gmuend/openmoji/releases/tag/17.0.0).
The colour PNGs were arranged into lossless WebP pages and the metadata was filtered and normalized.
These assets remain under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
See [credits](assets/openmoji/CREDITS.txt), [changes](assets/openmoji/NOTICE.txt) and the [licence](assets/openmoji/CC-BY-SA-4.0.txt).
Unicode Emoji 17.0 data © Unicode, Inc. under the [Unicode licence](assets/UNICODE-LICENSE.txt).
The independent mod code retains the repository's AGPL-3.0-only licence.
