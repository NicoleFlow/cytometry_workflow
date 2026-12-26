# Runs all steps in order. Start it from the top folder of the repository:
#   Rscript current_state/run_all.R             your files in FCS/
#   Rscript current_state/run_all.R test_data   the synthetic test files

folder <- commandArgs(trailingOnly = TRUE)
if (length(folder)) fcs_folder <- folder[1]

for (script in sort(list.files("current_state", "^\\d{2}_.*\\.R$", full.names = TRUE))) {
  message("\n=== ", basename(script))
  source(script)
}
