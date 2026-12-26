# cytometry_workflow
Create a cytometry workflow that reduces effort for data preprocessing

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
