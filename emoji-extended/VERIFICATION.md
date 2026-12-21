# Emoji Extended 1.1.0 candidate verification

Standalone base b5a6c31. Kit b1f3502c, vxmod 0.7.0. Linux x86-64, Node 24.19.0, Electron 43.7.0 on a virtual display with GPU acceleration disabled. Results are local engineering measurements.

## Package

- Two pack runs produced identical 4,738,679-byte ZIPs. SHA-256 `c631f23f1ffb38fcb5bc371b9f4e9eb00ade9cdb25f581a0c2743ab4031bf637`. The kit's check command reported that the mod would load.
- Verified ZIP integrity and notices. Extracted all 3,944 tiles from the 444 packaged sheets by their catalogue indices. Compared premultiplied pixels to their respective upstream PNGs. All matched. The nine standalone components and 542 extra records are intentionally excluded.
- The importer verifies the source digests. Run `node scripts/emojiData.mjs` twice with the same cache, then compare the generated files. Python with Pillow 12.3.0 and libwebp 1.6.0 reproduced the same files.
- A normalized 3,944-entry comparison ZIP with level-9 DEFLATE took 4.74 MB for individual SVGs and 7.16 MB for individual PNGs. The final 4.74 MB WebP package includes code, metadata and licences.
- In a separate Electron file-URL probe, 20 trials of 80 fresh Smileys URLs or the ten covering sheets took median 64.8 ms PNG, 184.2 ms SVG and 31.7 ms WebP through Image.decode. Respective p95 values were 83.1, 231.4 and 124.7 ms. WebP improved median time, with a slow tail. This probe bypassed the normal idle preload and used distinct query strings. It does not predict picker latency by itself.

## First open

The fixture loaded the unpacked renderer through an esbuild test entry with the kit's React and Motion, the extracted Bunnyboard composer, dismissal logic and real mod URL resolver. It used a local test protocol handler, stand-ins for hook registration, gestures and Send, and a simplified stage and theme. The install directory contained a space. No remote artwork requests were needed.

For 20 trials per history, reset browser cache and reload the renderer, click the trigger programmatically and measure until the grid contains populated artwork with no pending tiles. Close and repeat without reloading. Cold trials suppressed idle preparation. The idle case allowed 250 ms after mount. The last column measures the next animation frame callback after DOM readiness. Neither marker measures physical display time.

| History | First open median / p95 | Reopen median / p95 | First frame callback p95 |
|---|---:|---:|---:|
| Default eight, cold | 7.6 / 11.6 ms | 2.6 / 3.9 ms | 25.0 ms |
| 24 spread across categories, cold | 45.5 / 56.5 ms | 3.2 / 4.6 ms | 61.1 ms |
| Same 24 after idle preparation | 6.3 / 14.0 ms | 3.4 / 5.1 ms | 14.8 ms |

A scattered cold history can exceed the 50 ms goal. A preliminary 128-tile page design needed about 351 ms for a scattered history in one trial. A 16-tile design reached 77.3 ms p95 on the 24-item benchmark. Nine tiles fit the eight defaults and the tone hand, and limit redundant decoding across a varied history. The 32 retained images represent roughly 6.35 MiB of decoded RGBA pixels, excluding browser caches and pending work.

Three passes through the category tabs scrolling 230 px per two animation frames peaked at 104 grid buttons. After forced collection, the renderer held 428 DOM nodes and 399 event listeners each time. JS heap was 5.38, 5.46 and 5.50 MB. This short run does not establish a long-term memory plateau or a Windows frame rate.

## Text and interactions

Median milliseconds over 21 batches of 200 direct Node calls to the bare predicate and production JSX text function. This excludes mounting nested artwork components, layout and paint.

| Repeated input | 1.0.0 | 1.1.0 |
|---|---:|---:|
| hello there! | 2.74 | 0.04 |
| hello 😂! | 2.66 | 0.92 |
| hello there! repeated 50 times | 36.49 | 0.16 |
| a😂 repeated 40 times | 7.44 | 4.64 |
| 👍🏽 ❤️ | 5.55 | 0.83 |

- Standalone TypeScript check against the kit passed. All four mod tests in test/emoji.test.ts passed in the kit's Vitest environment using automatic JSX and symlink preservation. All 3,944 fully qualified sequences independently passed emojiOnly in Node.
- The kit baseline passed npm run typecheck. npm test had 3,192 passes, four skips and one expected Linux failure at test/mainServices.test.ts:188, “refuses every name that lands anywhere else, and refuses it permanently”. The kit's own bundled 1.0.0 copy was left unchanged. The standalone checks above exercise the candidate.
- Electron fixture checks passed for selection replacement and caret, toned picks, search and alias Enter, simulated composition guard, arrow scrolling, Escape, outside press, disable/re-enable, unmount, inline and large output, Unicode preservation, missing-page fallback, and four corners at three simulated stage scales.
- Before public release, check the real installed Windows game with the bundled mod ID, native IME, quick switching between threads, receipts, feed and any hooked comment boxes, and large mixed threads at target zoom levels. Confirm frame presentation and sustained memory on the target device. Native field undo and refocus remain host behavior.
