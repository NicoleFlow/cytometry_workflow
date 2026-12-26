# Step 9: Adjust scale settings by hand
# By hand: every number. Look at the plot, type a new value, run steps 1, 4, 5, 6
# and 7 again, look again. Repeat until it fits.

new_scales <- tribble(                  # <- typed by hand after looking at the plots
  ~channel, ~cofactor, ~min,
  "FL4-A",  2000,      -1e4,      # CD5
  "FL6-A",  2000,      -1e4,      # CD34
  "FL8-A",  2000,      -1e4)      # CD20

panel <- panel |> rows_update(new_scales, by = "channel")

source("current_state/01_load_files.R")
source("current_state/02_metadata_from_keywords.R")
source("current_state/03_annotate_metadata.R")
source("current_state/04_compensate.R")
source("current_state/05_gate_cells.R")
source("current_state/06_marker_histograms.R")
source("current_state/07_positive_negative.R")
