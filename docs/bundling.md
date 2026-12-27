# Measuring @hostlib/unplugin

Keep ordinary imports by default. Try the [plugin](../packages/unplugin/README.md)
when a route loads a chunk containing only a globals binding. Compare the
waterfall and the interaction time. A request saved can be a parallel request
that barely affects the user.

## API explorer

The [example](../bench/unplugin/app) searches 21,499 entries from hostlib’s
generated coverage index and groups the matches by host profile. The entry
uses a type-only Window import. Both views are lazy and use named globals
imports. Chrome loaded the data before each run, searched for `AbortSignal`,
then opened the counts view. The harness checked every rendered item in order.

Vite 8.1.6 emitted four JS files without the plugin and three with it. The
total changed from 3,118 to 2,841 bytes, or 1,459 to 1,297 bytes with Brotli.
The first view fetched two JS files without the plugin and one with it.
The second fetched one in both builds.

| Click to DOM update | Off p50 / p95 (ms) | On p50 / p95 (ms) |
| --- | ---: | ---: |
| Search, loopback | 5.30 / 8.50 | 4.40 / 6.00 |
| Counts, loopback | 3.70 / 5.50 | 3.75 / 6.00 |
| Search, 40 ms per JS response | 45.45 / 47.20 | 45.55 / 47.90 |
| Counts, 40 ms per JS response | 45.30 / 47.20 | 44.80 / 47.10 |

Vite preloaded the shared module in parallel. The small differences here
do not establish a user-visible speedup. These are synthetic clicks on a
working application, timed through the DOM mutation observer. They exclude
initial page load, data transfer before the click, paint and real user input.
The delay is a server timer on loopback, without bandwidth shaping.

[Application samples](measurements/application.csv) include 30 paired
navigations per delay after two warmup pairs. Order alternates. Each new
document uses a unique path and `no-store`. The browser process is reused.
An [earlier run](measurements/application-repeat.csv) measured 45.60 ms
off and 45.30 ms on for the delayed search. The change reversed direction
on repetition.

## Build cost

| Vite production build | Off p50 / p95 (ms) | On p50 / p95 (ms) | Median paired change |
| --- | ---: | ---: | ---: |
| New process | 201.03 / 220.47 | 230.51 / 248.37 | +24.28 ms |
| Repeated build | 8.45 / 10.40 | 10.13 / 15.04 | +1.46 ms |

New processes include startup, plugin loading and output writes (20 pairs).
Repeated builds reuse one process and still write output (40 pairs).
Each series discards two warmup pairs. Neither flushes the OS file cache.

The [Rollup stress test](measurements/scale.csv) exports functions from
1,000 modules through a single entry. The first pass emits ESM and source
maps in memory. The second changes one module and reuses the Rollup cache.
Each cell gives the median of ten builds after one warmup pair.

| Modules importing globals | Full off / on (ms) | Cached edit off / on (ms) |
| ---: | ---: | ---: |
| 0 | 520.93 / 528.29 | 98.84 / 107.26 |
| 10 | 535.36 / 533.80 | 103.16 / 104.16 |
| 1,000 | 539.52 / 743.50 | 117.02 / 206.84 |

A distinct virtual module per importer grows the graph. For an eager graph
like this there is no lazy request to remove. Limit the plugin to routes
where measurements justify it. All other repository checks had finished before this stress run.
Treat small timing differences as noise. Median paired changes use the
within-pair differences. The p95 uses the nearest rank.

## Browser matrix

[All 160 cases](measurements/web.csv) cover five layouts, four source forms
and eight build configurations. The two-route case below shares only the
globals module. Sizes sum emitted JS compressed per file. Savings exclude
maps, license sidecars, HTML and headers.

| Build | JS files | First route requests | Raw saved | gzip saved | Brotli saved |
| --- | ---: | ---: | ---: | ---: | ---: |
| Rollup 4.62.2 | 4 → 3 | 2 → 1 | 20 | 60 | 33 |
| Rolldown 1.3.4 | 5 → 4 | 2 → 1 | 23 | 77 | 95 |
| Rolldown with inline common chunks | 4 → 4 | 1 → 1 | 688 | 361 | 344 |
| Vite 8.1.6 | 4 → 3 | 2 → 1 | 253 | 189 | 208 |
| esbuild 0.28.1 | 4 → 3 | 2 → 1 | 71 | 95 | 58 |
| webpack 5.112.2 | 3 → 3 | 1 → 1 | 262 | 122 | 136 |
| Rspack 2.3.7 | 3 → 3 | 1 → 1 | 78 | 42 | 33 |
| Bun 1.5.0 | 4 → 3 | 2 → 1 | 104 | 116 | 119 |

Entry and second-route request counts were unchanged. Sharing an additional
object removed the first-route request difference on every bundler. The
ten-route case visits the first two routes. The eager and unused cases
exercise startup. Chrome checks route values, title and global identity
where used. The four forms are named imports, a handwritten local binding,
direct globalThis access and named imports with the packed plugin.

Rollup emits unminified ESM. Other builds use production minification.
Standalone Rolldown uses strict execution order, with common chunk inlining
at 256 bytes in the extra configuration. Vite uses Rolldown 1.1.8.
The browser matrix uses Node 24.19.0, macOS arm64, Chrome 154.0.8037.93,
`@hostlib/web@2.0.1`, `@hostlib/unplugin@0.1.0` and `unplugin@3.3.0`.
See the [reproduction instructions](../bench/unplugin/README.md).

## Native modules

Two dynamic consumers imported the same named export, either through hostlib
or directly. Only the native specifier was external. These are build results.
There was no browser request test for server modules.

| Import | Rollup JS files, wrapper → native | esbuild JS files, wrapper → native | esbuild Brotli saved |
| --- | ---: | ---: | ---: |
| `readFile` from `node:fs/promises` | 3 → 3 | 5 → 3 | 547 |
| `connect` from `cloudflare:sockets` | 3 → 3 | 4 → 3 | 184 |
| `WorkerEntrypoint` from `cloudflare:workers` | 3 → 3 | 4 → 3 | 242 |

Rollup produced equal sizes in each pair. Keep native rewrites outside a
globals plugin. Node wrappers expose defaults and Cloudflare wrappers can
restrict the exported names. Replacing a namespace import or re-export
could change the public API. Node and workerd deployments also have
different externalization rules from browsers.

[Native results](measurements/native.csv) use the earlier comparison of
`@hostlib/node@26.6.2` and `@hostlib/workerd@5.20261223.1` at `72b1bc6`.
