# cytometry_workflow
Create a cytometry workflow that reduces effort for data preprocessing

## How this was built

I set the requirements and made the product decisions. Claude, an AI model, proposed solutions and
wrote the code, the tests and this README.

**I decided**

- What the app is for: less preprocessing, automatic scaling, and use by non-experts.
- The 13 workflow steps it covers, listed under [Current state](#current-state-the-workflow-as-r-scripts).
- The order of work: R scripts of today's workflow first, then wireframes, then the app.
- The design focus: adjusting scales and compensation costs me the most effort today, and scales come first.
- How adjusting works: scales and compensation are set with handles on the plot axes instead of
  sliders, and the full compensation matrix is on the page.
- The goal of the automatic scale: negatives equally wide for every marker, and all cells on the axis.
- One scale per marker, shared by all files, as Claude had recommended.
- That the user picks which FCS keywords become annotations.
- Simulated files with the same markers for this repository, instead of the measured ones.
- That tests must cover every workflow step.

**Claude proposed, I approved**

- Grouping the 13 steps into six screens, approved with the wireframes.
- Measuring the automatic scales again when files are added or removed.

**Claude decided**

- The formulas that work towards my goal for the automatic scale, and the rules for marking a marker
  "Check". I checked the automatic scales for every marker in both synthetic and both Beckman Coulter
  files. I only needed to adjust markers that the app had marked "Check".
- The individual test cases, and Shiny as the framework.

**A mistake I caught:** in Claude's first version of the app, opening a second file replaced the first.
I noticed when trying the app. Files now add up
([PR 5](https://github.com/NicoleFlow/cytometry_workflow/pull/5)), and test cases F-04 and F-18 cover it.

## The app

A Shiny app that takes FCS files to gated populations in six steps: Files, Cells, Scales,
Compensation, Populations, Plots. No code and no typed channel names.
The user flow and wireframes are in [design/](design/README.md).

![All markers with their automatic scale](docs/app-scales.png)

**What it does by itself**

- Reads one or more files of the same panel. Files can be added or removed later. What you set by hand
  stays, and the automatic scales and cuts are measured again.
- Reads the compensation matrix stored in each file and applies it.
- Suggests a gate that leaves out debris: small events that are dark or clearly separate.
- Measures an arcsinh cofactor, a minimum and a positive/negative cut for every marker, shared
  by all files. A marker is marked "Check" if it has too few negative cells to measure, if there is
  no clear gap between negative and positive, if dim cells with high side scatter could be glowing
  granulocytes, or if the shared cut does not suit one of the files.
- Suggests populations if the panel has the markers for them.

**What you adjust by dragging:** cofactor, minimum and cut on the axes of a plot, the maximum of the
FSC and SSC axes, spillover at the top and right of a plot, and the gates. Numbers can be typed as
well. You choose which FCS keywords become annotations.

![Handles for one marker](docs/app-one-marker.png)

### Start it

```r
install.packages(c("BiocManager", "shiny", "jsonlite", "zip", "ggplot2", "htmltools"))
BiocManager::install(c("flowCore", "flowWorkspace"))
shiny::runApp("app")
```

"Try it with the synthetic files" on the first page needs no data of your own. Your files stay on
the computer that runs R.

### How it works

R loads the files, compensates, measures the scales, applies the gates, counts and exports. The
page in the browser draws the plots, so they follow the pointer while you drag. When you let go,
R applies the setting and its counts replace the preview.

A scale only changes how cells are drawn. Cuts and gates are stored in compensated units, so a
new scale does not move a cell in or out of a population.

The automatic scale (`app/R/scaling.R`):

- **Cofactor:** twice the spread (SD) of the negative cells, using the file with the smallest spread.
- **Minimum:** low enough that at most 0.1 % of the cells in any file are hidden.
- **Cut:** the valley between negative and positive cells. A middle peak with a much higher SSC-A
  than its neighbours counts as background, as granulocytes do for CD19, and the marker is marked
  "Check". A cut is never below zero.

"Export plots" saves the plots with counts, scales and annotation as a zip file. "Export R script" saves the
analysis as a script that gives the same counts without the app.

### Limits

- The rules for the automatic scale were developed on four B-cell tubes with one panel, two measured
  and two simulated. Other panels and instruments are untested.
- For research and learning, not for diagnosis.

### Tests

[tests/TEST_CASES.md](tests/TEST_CASES.md) lists the test cases for every step.

```sh
Rscript tests/run.R                                   # needs testthat
Rscript -e 'shiny::runApp("app", port = 7788)' &      # then, with Playwright:
node tests/browser.js
```

### Evaluation

[evals/](evals/README.md) scores the automatic results on simulated files with a known answer. The
[latest scores](evals/results/report.md) list the cases where the app is wrong without saying so.

## Current state: the workflow as R scripts

One script per step, written the way the work is done today with flowCore, flowWorkspace,
ggcyto, openCyto and flowGate. They are the baseline for evaluating the steps. Each script
starts with what has to be done by hand, and `# <-` marks every value that was typed.

| Step | Script | Done by hand today |
|---|---|---|
| 1 Load files | `01_load_files.R` | Folder path |
| 2 Pull metadata from keywords | `02_metadata_from_keywords.R` | Finding the keyword names, which differ between instruments |
| 3 Annotate metadata | `03_annotate_metadata.R` | A pattern for the file names |
| 4 File-internal compensation | `04_compensate.R` | Slot name of the matrix, one matrix per file |
| 5 Gate cells | `05_gate_cells.R` | Axis limits and gate corners. Swapping axes is a setting in the code |
| 6 Histograms or dot plots by laser | `06_marker_histograms.R` | Laser per marker, starting cofactor, minimum and maximum |
| 7 Positive / negative | `07_positive_negative.R` | Checking all cuts, search ranges where the cut is wrong |
| 8 Scale from the data | `08_scale_from_data.R` | **No good solution.** `estimateLogicle()` uses one file and needs trial and error |
| 9 Adjust scales | `09_adjust_scales.R` | Every number, then steps 1 to 7 again |
| 10 Adjust compensation | `10_adjust_compensation.R` | Every number, then steps 1 to 7 again, without a preview |
| 11 Gating hierarchy | `11_gating_hierarchy.R` | The table, with exact channel names |
| 12 Adjust gates | `12_adjust_gates.R` | Redrawing, or typing new numbers |
| 13 Create plots | `13_create_plots.R` | Code for anything beyond the standard plots |

### Run it

```r
install.packages(c("BiocManager", "dplyr", "tidyr", "stringr", "hexbin"))
BiocManager::install(c("flowCore", "flowWorkspace", "ggcyto", "openCyto", "flowGate"))
```

```sh
Rscript current_state/run_all.R test_data   # the synthetic test files
Rscript current_state/run_all.R             # your own files in FCS/
```

Plots are saved in `plots/`. You can also run the scripts one by one in the same R session,
in order, from the top folder. Set `draw_gates <- TRUE` first to draw gates with the mouse.

## Data

The scripts were written for two B-cell tubes from Beckman Coulter's
[DxFLEX 10-color casebook](https://www.beckman.com/resources/disease-research/leukemia-and-lymphoma/standardized-results-clinical-vignettes/dxflex-10c-casebook-download/analysis-files).
Beckman Coulter's terms do not allow sharing them here. Download "Case 1 B Tube" and
"Case 2 B Tube" and put them in `FCS/`.

`test_data/` holds two **synthetic** files with the same ten markers. All events and the
compensation matrix are simulated by `test_data/make_test_files.R` from invented round
numbers, not derived from a measurement. Case 1 imitates mostly normal cells, case 2 a
kappa clone that carries CD5.
