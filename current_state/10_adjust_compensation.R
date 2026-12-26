# Step 10: Adjust compensation by hand
# By hand: finding the wrong pair in the plots and typing a new value. There is no
# preview. Every try means running steps 1 and 4 to 7 again.

file_to_fix <- names(comp)[1]
from <- "FL4-A"                 # dye that leaks (row)
into <- "FL7-A"                 # detector it leaks into (column)
rownames(comp[[file_to_fix]]) <- colnames(comp[[file_to_fix]])     # the file has no row names
old_value <- comp[[file_to_fix]][from, into]
new_value <- old_value + 0.01   # <- typed by hand. An example, not a recommendation

plot_pair <- function(title) {
  ggcyto(gs[file_to_fix], aes(x = !!rlang::sym(from), y = !!rlang::sym(into)), subset = "Cells") +
    geom_hex(bins = 128) + theme_bw() + ggtitle(title)
}
before <- plot_pair(sprintf("Before: %.4f", old_value))

comp[[file_to_fix]][from, into] <- new_value     # 04_compensate.R uses comp if it exists
source("current_state/01_load_files.R")
source("current_state/02_metadata_from_keywords.R")
source("current_state/03_annotate_metadata.R")
source("current_state/04_compensate.R")
source("current_state/05_gate_cells.R")
source("current_state/06_marker_histograms.R")
source("current_state/07_positive_negative.R")

after <- plot_pair(sprintf("After: %.4f", new_value))
ggsave(file.path(plot_folder, "10_compensation_before.png"), before, width = 5, height = 5, dpi = 150)
ggsave(file.path(plot_folder, "10_compensation_after.png"), after, width = 5, height = 5, dpi = 150)

# back to the matrix from the file: remove the next two lines to keep the change
comp[[file_to_fix]][from, into] <- old_value
for (s in c("01_load_files", "02_metadata_from_keywords", "03_annotate_metadata", "04_compensate",
            "05_gate_cells", "06_marker_histograms", "07_positive_negative"))
  source(file.path("current_state", paste0(s, ".R")))
