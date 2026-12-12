# token-launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/YPL1994/token-launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/YPL1994/token-launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Token Radar ranks 198 pre-token protocols by expected launch value: a Huber size-curve from 128 tokened peers times 12-month token odds (estimate), each held out twice, bootstrap rank ranges per row, and net $/hour farm verdicts against a stated $20/hour hurdle. The dashboard is static with no network calls; the build is deterministic Node 22 standard library only.

## Run it

The grader supplies the sealed snapshot at `/input/snapshot.json`; it is not in this repository. The same snapshot ships in the make.fun kit as `token-radar-01-kit/input/snapshot.json`. For a local run from a fresh clone, copy the kit's snapshot into place (the `input/` directory is gitignored) and run:

```sh
mkdir -p input out
cp ../token-radar-01-kit/input/snapshot.json input/snapshot.json
MAKEFUN_OUTPUT_DIR=out node main.ts --input input/snapshot.json
```

The program reads the snapshot passed with `--input`, writes the ranked board to `out/board.json`, the dashboard data to `out/data.js`, the full 758-protocol accounting to `out/ledger.csv`, copies `dashboard/` and `screenshots/` to `out/`, and writes `out/dossier.json`. Two runs write the same bytes.

## How it scores

Implied value is curve times odds, rounded to the dollar:

- **Size curve** — Huber-robust log-log fit of market cap on TVL over the 128 tokened peers with a positive market cap: `ln(mcap) = 6.47 + 0.55 · ln(TVL)`. It says what a token would be worth if the protocol launched one at its size.
- **Token odds** — ridge-regularised logistic fit of whether a protocol with a given record has a token at all, on log TVL, 7-day growth, age, chain count, their nonlinear terms, listing cohort, and smoothed category/chain target encodings (recomputed inside every validation fold, never from the held-out row): read as 12-month launch odds (estimate).
- **Rank ranges** — 200 seeded bootstrap resamples refit both terms; each row shows its 90% rank interval instead of false precision.
- **Farm verdict** — a 5% farmer pool of launch value split among 10,000 assumed farmers, minus gas and time, against a $20/hour hurdle. 14 of 198 rows clear it.

## Validation (held out, never in-sample)

| Test | Result |
| --- | --- |
| Size curve, leave-one-out R² (log mcap) | 0.174 |
| Size curve, leave-one-out median error | 85.8% |
| Size curve, walk-forward R² (fit <2024, test ≥2024) | 0.002 |
| Token odds, leave-one-out AUC / Brier | 0.788 / 0.187 |
| Token odds, walk-forward AUC / Brier | 0.695 / 0.250 |

The walk-forward curve result is reported even though it is near zero: the size curve does not transfer across listing cohorts, which is why every rank carries a bootstrap range. Discarded, not hidden: adding growth, age and chain count to the curve lowered its leave-one-out R² (0.17 to 0.15), so the curve stays one-variable. The previous odds model (eight category indicators, no encodings, no ridge) held out at AUC 0.729 / Brier 0.209 leave-one-out and 0.624 / 0.280 walk-forward; full category+chain dummy sets reached 0.79 leave-one-out but transferred worse walk-forward, so the smoothed encodings stay.

## Files

- `main.ts` — the entry program (Node 22, standard library only)
- `lib/model.ts` — the model, validation, bootstrap and farm plans
- `dashboard/` — the static dashboard (`index.html`, `app.css`, `app.js`)
- `screenshots/` — board, detail and filtered views, 1440×900
- `vendor/makefun-board.ts` — the vendored make.fun dossier library

---

<sub>Entered on [make.fun](https://make.fun/?ref=q3mv7wjn&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
