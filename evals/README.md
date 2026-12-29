# Evaluation of the automatic results

The tests in [tests/](../tests/TEST_CASES.md) show that the app works. The evaluation asks another
question: are the scales, cuts, "Check" marks and populations it suggests right? It gives scores
that can rise or fall, not a pass or fail for every change.

```sh
Rscript evals/run.R        # about a minute on four cores. Needs Node, for the suggested populations
```

The result is [results/report.md](results/report.md). Each run also shows the change since the run
before it, and draws every silent error into `evals/plots`.

## How it works

`simulate.R` makes FCS files in which the population and the markers of every cell are known. Each
scenario changes one thing about a normal blood sample, for example the noise or the amount of
debris. `score.R` runs the functions of the app on them, from loading to the suggested populations,
and compares the result with the truth.

| Measure | Meaning |
|---|---|
| Wrong cut | F1 is more than 0.05 below the F1 of the best possible cut. If no cell carries the marker: more than 2 % are called positive |
| Silent error | A wrong cut on a marker that the app does not mark "Check" |
| Needless flag | "Check" on a cut that is right. Some are unavoidable: if no cell or every cell carries a marker, there is no gap to find |
| Spread of the negatives | What the app measures to set the cofactor, against the spread of the cells that carry no dye |
| Populations | Percent of the parent population, against the simulated cells |
| Half of the cells | The scales are measured again on a random half. The percentage of positive cells should hardly move |

A cut is compared with the best possible one because dim cells can overlap with the negatives, and
then no cut is perfect. If even the best cut stays below an F1 of 0.8, it does not count as wrong.

## Limits

- The overall percentages depend on which scenarios are in the list. They show whether a change
  helps, not how often the app is wrong on real samples.
- Two decisions stay with the user, because the numbers alone do not settle them: whether dim cells
  with high side scatter are positive or glow by themselves, and where a marker without a gap begins.
- Simulated files only contain the problems someone thought of. Real files marked by an expert come next.
- Granulocytes count as carrying CD10, as mature neutrophils do.
