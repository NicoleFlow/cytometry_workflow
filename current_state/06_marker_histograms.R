# Step 6: Display markers gated on cells, ordered by laser line
# By hand: which laser excites which dye (the files do not say), and a starting
# cofactor, minimum and maximum. One set of numbers is used for all markers.

plot_type <- if (exists("plot_type")) plot_type else "histogram"    # or "dotplot" (SSC-A on y)

if (!exists("panel")) {
  panel <- tribble(                                     # <- typed by hand
    ~channel, ~marker,          ~laser,
    "FL9-A",  "CD19 PB450",     "Violet",
    "FL10-A", "CD45 KO525",     "Violet",
    "FL1-A",  "Kappa FITC",     "Blue",
    "FL2-A",  "Lambda PE",      "Blue",
    "FL3-A",  "CD10 ECD",       "Blue",
    "FL4-A",  "CD5 PC5.5",      "Blue",
    "FL5-A",  "CD200 PC7",      "Blue",
    "FL6-A",  "CD34 APC",       "Red",
    "FL7-A",  "CD38 APC-A700",  "Red",
    "FL8-A",  "CD20 APC-A750",  "Red") |>
    mutate(cofactor = 1000, min = -5000, max = 5e6)     # <- starting scale, a guess
}
stopifnot("panel names channels that are not in the files" = all(panel$channel %in% colnames(gs)))

# arcsinh that maps min to 0 and max to 1
make_trans <- function(cofactor, min, max) {
  M <- asinh(max / cofactor) / log(10)
  A <- asinh(-min / cofactor) / log(10)
  asinhtGml2_trans(T = max, M = M, A = A)
}
trans <- transformerList(panel$channel, Map(make_trans, panel$cofactor, panel$min, panel$max))
gs <- transform(gs, trans)      # overwrites the data: a new scale means starting from step 1

plot_markers <- function(gs, file, title, type = plot_type, cuts = NULL) {
  values <- lapply(sampleNames(gs), function(sn) {
    m <- exprs(gh_pop_get_data(gs[[sn]], "Cells"))[, c("SSC-A", panel$channel)]
    as.data.frame(m) |> mutate(name = sn)
  }) |> bind_rows() |>
    pivot_longer(all_of(panel$channel), names_to = "channel") |>
    left_join(panel, by = "channel") |>
    mutate(facet = factor(paste0(laser, ": ", marker), paste0(panel$laser, ": ", panel$marker)))

  p <- if (type == "histogram") {
    ggplot(values, aes(value)) + geom_histogram(bins = 128, fill = "grey40") +
      facet_wrap(~ name + facet, scales = "free_y", ncol = nrow(panel) / 2)
  } else {
    ggplot(values, aes(value, `SSC-A`)) + geom_hex(bins = 128) +
      scale_fill_viridis_c(trans = "log10") + ylim(0, 1.4e6) +
      facet_wrap(~ name + facet, ncol = nrow(panel) / 2)
  }
  if (!is.null(cuts)) {
    cuts <- cuts |> left_join(panel, by = "channel") |>
      mutate(facet = factor(paste0(laser, ": ", marker), levels(values$facet)))
    p <- p + geom_vline(data = cuts, aes(xintercept = cut), colour = "red")
  }
  p <- p + coord_cartesian(xlim = c(0, 1)) + theme_bw(base_size = 9) +
    labs(title = title, x = "transformed value (0 = minimum, 1 = maximum)", y = NULL)
  ggsave(file.path(plot_folder, file), p, width = 14, height = 2.3 * 2 * length(gs), dpi = 130)

  # events below the minimum are not on the plot, so count them
  values |> filter(value < 0) |> count(name, marker, name = "hidden_events") |> print(n = Inf)
}
plot_markers(gs, paste0("06_markers_", plot_type, ".png"), "Starting scale: same numbers for every marker")
