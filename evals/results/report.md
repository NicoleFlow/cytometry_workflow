# Scores on simulated files

Written by `Rscript evals/run.R`. What the measures mean is in [the README](../README.md).

900 cuts in 90 files.

| Measure | Result | Aim | | Change |
|---|---|---|---|---|
| Silent errors: wrong cuts without "Check" | 2.1 % | 0 % | **missed** |  |
| Needless flags: right cuts with "Check" | 21.7 % | at most 30 % | passed |  |
| Right cuts, of the cuts that can be right | 92.7 % | no mark |  |  |
| Measured spread of the negatives within 25 % of the truth | 97.9 % | 100 % | **missed** |  |
| Cells kept by the suggested gate, lowest file | 99.4 % | at least 98 % | passed |  |
| Debris kept by the suggested gate, highest file | 100.0 % | at most 5 % | **missed** |  |
| Population percentages within 2 points | 91.3 % | 100 % | **missed** |  |
| Cuts that move the percentage by more than 2 points with half of the cells | 0.9 % | 0 % | **missed** |  |

## By scenario

| Scenario | Cuts | Wrong | Silent errors | Flags | Populations off by more than 2 points |
|---|---|---|---|---|---|
| Baseline | 50 | 0 | 0 | 10 | 0 of 35 |
| Large B cell clone | 50 | 5 | 0 | 15 | 0 of 35 |
| Bone marrow with precursors | 50 | 2 | 2 | 5 | 0 of 35 |
| No granulocytes | 50 | 1 | 0 | 20 | 0 of 35 |
| Rare B cells, 0.5 % | 50 | 24 | 0 | 35 | 15 of 35 |
| Few events, 2,000 | 50 | 0 | 0 | 10 | 0 of 35 |
| Dim markers, a quarter | 50 | 0 | 0 | 10 | 0 of 35 |
| Very dim markers, a tenth | 50 | 10 | 0 | 20 | 0 of 35 |
| Wide spread between cells | 50 | 2 | 0 | 15 | 0 of 35 |
| Noise three times higher | 50 | 0 | 0 | 10 | 0 of 35 |
| Glowing granulocytes | 50 | 10 | 5 | 10 | 0 of 35 |
| Matrix wrong by up to 20 % | 50 | 2 | 2 | 10 | 0 of 35 |
| Much debris close to the cells | 50 | 5 | 5 | 5 | 20 of 35 |
| Instrument with 18-bit range | 50 | 5 | 5 | 5 | 20 of 35 |
| Normal and clone together | 100 | 0 | 0 | 20 | 0 of 70 |
| Bright and dim file together | 100 | 0 | 0 | 28 | 0 of 70 |

## Silent errors

| Scenario | Marker | Files | Cells with the marker | Called positive | Basis of the cut |
|---|---|---|---|---|---|
| Bone marrow with precursors | CD10 | 2 of 5 | 49 % | 7 % | background |
| Glowing granulocytes | CD34 | 5 of 5 | 0 % | 41 % | gap |
| Matrix wrong by up to 20 % | CD10 | 2 of 5 | 42 % | 96 % | gap |
| Much debris close to the cells | CD45 | 5 of 5 | 65 % | 38 % | background |
| Instrument with 18-bit range | CD45 | 5 of 5 | 100 % | 57 % | gap |
