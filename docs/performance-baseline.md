# Production client and Lab preview baseline

Measured on dd36cc0 with Apple M1 Pro, macOS 27.2.1 arm64 and Node 24.14.0.
From the repository root with lockfile dependencies installed, run sequentially
without other builds or tests running.

```sh
npm run build
node --import tsx scripts/bundle-size.ts
node --import tsx packages/triangle-core/scripts/benchmark-preview.ts
```

## Client JavaScript

The script prints every JS file in build/client/assets, compressed individually
with Node's default gzip settings. Use these byte counts for comparisons since
the build log can use different compression settings. The React Router manifest
identifies the entry and its static imports. Other JS includes lazy routes,
shared dependencies and the manifest itself. A first visit also loads the
matched route modules. These totals exclude CSS, server code and HTTP overhead.

| File or group | Gzip bytes |
| --- | ---: |
| Entry plus four imports | 257,887 |
| entry.client alone | 97,757 |
| esm | 115,718 |
| jsx-runtime | 42,673 |
| react-dom | 1,391 |
| funnel | 348 |
| Other JS combined (218 files) | 738,417 |
| sketch-workspace | 196,642 |
| docs-view | 110,155 |
| feed | 51,368 |
| lab | 47,076 |
| schemas | 32,599 |

The five files below the other JS total are its largest chunks. Shared files
such as sketch-workspace are counted once across routes.

## Inline SVG preview

The benchmark times the synchronous generate and renderSvg calls from
use-lab-preview.ts in Node. It uses the v1 green-field fixture (1080 × 1080,
2,500 designs), engine 2.17.0 and seed `pat-346`. Parsing happens once before
10 warmups and 20 consecutive timed calls in one process with normal GC.
This isolates computation and excludes the 160 ms debounce, React updates,
browser paint and server raster previews.

Milliseconds in execution order, rounded after computing statistics with
performance.now().

```text
4.38 4.64 5.04 4.15 5.47 4.45 4.31 5.23 4.91 4.93
3.98 4.92 4.89 5.52 4.46 4.66 4.45 4.96 5.00 4.63
```

Mean 4.75 ms, sample variance 0.1703 ms², standard deviation 0.413 ms.

## Advisory review thresholds

- Investigate growth above 10% for the entry with imports (283,676 bytes)
  or any listed route or shared chunk relative to its own baseline. For
  example, review sketch-workspace above 216,306 bytes. Check for code moving
  between chunks before attributing a regression.
- Investigate a mean above 5.70 ms on comparable hardware if it repeats in
  a second fresh process. The 20% margin exceeds two observed standard
  deviations and allows more noise than the size comparison.

These are prompts for review only. Neither the script nor CI enforces them.
