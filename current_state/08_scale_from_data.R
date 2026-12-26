# Step 8: Adjust the scale so that negative events are visible
# No good solution today. No function used here picks an arcsinh cofactor and
# minimum. The closest is estimateLogicle(): it picks a different kind of scale
# (logicle), from ONE file, and applies it to all files.

source("current_state/01_load_files.R")        # undo the transformation of step 6
source("current_state/04_compensate.R")
source("current_state/05_gate_cells.R")

# With the default m = 4.5 this stops on the Beckman files: "w is negative! Try to
# increase 'm'". Which m to use is trial and error.
logicle <- estimateLogicle(gs[[1]], panel$channel, m = 6)   # <- file 1 decides for all files
gs_logicle <- transform(gs, logicle)

for (sn in sampleNames(gs_logicle)) {
  m <- exprs(gh_pop_get_data(gs_logicle[[sn]], "Cells"))[, panel$channel]
  long <- as.data.frame(m) |> pivot_longer(everything(), names_to = "channel") |>
    left_join(panel, by = "channel") |>
    mutate(facet = factor(paste0(laser, ": ", marker), paste0(panel$laser, ": ", panel$marker)))
  p <- ggplot(long, aes(value)) + geom_histogram(bins = 128, fill = "grey40") +
    facet_wrap(~ facet, scales = "free", ncol = 5) + theme_bw(base_size = 9) +
    labs(title = paste(sn, "- logicle scale estimated from", sampleNames(gs_logicle)[1]),
         x = "transformed value", y = NULL)
  ggsave(file.path(plot_folder, paste0("08_logicle_", tools::file_path_sans_ext(sn), ".png")), p,
         width = 14, height = 5, dpi = 130)
}
