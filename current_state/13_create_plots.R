# Step 13: Create plots
# By hand: custom ggplot2 code for anything beyond the standard gate plots.

# one image per file with all gates. A few extreme events squeeze the FSC-A vs SSC-A
# panel into a corner; fixing that takes separate code for that one plot (step 5).
for (sn in sampleNames(gs)) {
  p <- autoplot(gs[[sn]], bins = 100) + ggcyto_par_set(limits = "data") + theme_bw()
  png(file.path(plot_folder, paste0("13_gates_", tools::file_path_sans_ext(sn), ".png")),
      width = 14, height = 10, units = "in", res = 130)
  print(p)
  dev.off()
}

# table of all populations
stats <- gs_pop_get_stats(gs, type = "count") |>
  left_join(gs_pop_get_stats(gs, type = "percent"), by = c("sample", "pop")) |>
  mutate(percent_of_parent = round(100 * percent, 2)) |>
  select(sample, pop, count, percent_of_parent)
write.csv(stats, file.path(plot_folder, "13_populations.csv"), row.names = FALSE)
print(stats)
