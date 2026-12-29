# Scores on simulated files

Written by `Rscript evals/run.R`. What the measures mean is in [the README](../README.md).

960 cuts in 96 files.

| Measure | Result | Aim | | Change |
|---|---|---|---|---|
| Silent errors: wrong cuts without "Check" | 0.1 % | 0 % | **missed** | -5.6 |
| Needless flags: right cuts with "Check" | 33.9 % | at most 30 % | **missed** | +13.7 |
| Right cuts, of the cuts that can be right | 90.6 % | no mark |  | +1.7 |
| Measured spread of the negatives within 25 % of the truth | 95.6 % | 100 % | **missed** | +0.1 |
| Cells kept by the suggested gate, lowest file | 99.2 % | at least 98 % | passed | -0.1 |
| Debris kept by the suggested gate, highest file | 0.5 % | at most 5 % | passed | -99.5 |
| Population percentages within 2 points | 95.5 % | 100 % | **missed** | +9.3 |
| Cuts that move the percentage by more than 2 points with half of the cells | 0.9 % | 0 % | **missed** | -0.8 |

## By scenario

| Scenario | Cuts | Wrong | Silent errors | Flags | Populations off by more than 2 points |
|---|---|---|---|---|---|
| Baseline | 30 | 0 | 0 | 6 | 0 of 21 |
| Large B cell clone | 30 | 3 | 0 | 9 | 0 of 21 |
| Bone marrow with precursors | 30 | 2 | 0 | 5 | 0 of 21 |
| No granulocytes | 30 | 0 | 0 | 12 | 0 of 21 |
| Rare B cells, 0.5 % | 30 | 15 | 0 | 21 | 9 of 21 |
| Few events, 2,000 | 30 | 0 | 0 | 6 | 0 of 21 |
| Dim markers, a quarter | 30 | 0 | 0 | 9 | 0 of 21 |
| Very dim markers, a tenth | 30 | 6 | 0 | 15 | 0 of 21 |
| Wide spread between cells | 30 | 1 | 0 | 9 | 0 of 21 |
| Noise three times higher | 30 | 0 | 0 | 9 | 0 of 21 |
| Glowing granulocytes | 30 | 6 | 0 | 27 | 0 of 21 |
| Matrix wrong by up to 20 % | 30 | 0 | 0 | 6 | 0 of 21 |
| Much debris close to the cells | 30 | 0 | 0 | 6 | 0 of 21 |
| Instrument with 18-bit range | 30 | 0 | 0 | 6 | 0 of 21 |
| Normal and clone together | 60 | 0 | 0 | 12 | 0 of 42 |
| Bright and dim file together | 60 | 0 | 0 | 22 | 0 of 42 |
| 18-bit range, more noise | 30 | 3 | 0 | 12 | 0 of 21 |
| Weak glow | 30 | 3 | 0 | 9 | 0 of 21 |
| Strong glow | 30 | 3 | 0 | 27 | 1 of 21 |
| Glow with rare B cells | 30 | 21 | 0 | 27 | 15 of 21 |
| Bone marrow, half as bright | 30 | 2 | 0 | 6 | 0 of 21 |
| Bone marrow with glow | 30 | 6 | 0 | 30 | 0 of 21 |
| Bone marrow with glow, 18-bit | 30 | 1 | 0 | 28 | 0 of 21 |
| Clone with much debris | 30 | 3 | 0 | 9 | 0 of 21 |
| Larger debris | 30 | 0 | 0 | 6 | 0 of 21 |
| Mostly lymphocytes | 30 | 0 | 0 | 6 | 0 of 21 |
| Few lymphocytes | 30 | 10 | 0 | 21 | 5 of 21 |
| Matrix wrong by up to 35 % | 30 | 1 | 1 | 7 | 0 of 21 |
| Clone, matrix wrong by up to 20 % | 30 | 2 | 0 | 9 | 0 of 21 |
| Clone, wide spread and more noise | 30 | 2 | 0 | 11 | 0 of 21 |

## Silent errors

| Scenario | Marker | Files | Cells with the marker | Called positive | Basis of the cut |
|---|---|---|---|---|---|
| Matrix wrong by up to 35 % | CD200 | 1 of 3 | 11 % | 39 % | gap |
