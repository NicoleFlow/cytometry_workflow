# Writes the scores to evals/results: report.md to read, and scores.csv to compare the next run with.
# Plots of the silent errors go to evals/plots, which is not in the repository.

pass_marks <- data.frame(
  measure = c("Silent errors: wrong cuts without \"Check\"", "Needless flags: right cuts with \"Check\"",
              "Right cuts, of the cuts that can be right", "Measured spread of the negatives within 25 % of the truth",
              "Cells kept by the suggested gate, lowest file", "Debris kept by the suggested gate, highest file",
              "Population percentages within 2 points", "Cuts that move the percentage by more than 2 points with half of the cells"),
  aim = c("0 %", "at most 30 %", "no mark", "100 %", "at least 98 %", "at most 5 %", "100 %", "0 %"))

report <- function(cuts, gate, populations, shapes, folder = "evals/results", plots = "evals/plots") {
  dir.create(folder, FALSE, TRUE)
  cuts$silent <- cuts$wrong & !cuts$check
  right <- cuts$separable & !cuts$wrong
  measurable <- !is.na(cuts$true_sd) & !is.na(cuts$sd)
  near <- abs(cuts$sd / cuts$true_sd - 1) <= 0.25
  points <- abs(populations$app - populations$true)
  value <- 100 * c(mean(cuts$silent), mean(cuts$check[right]), mean(!cuts$wrong[cuts$separable]),
                   mean(near[measurable]), min(gate$cells_kept), max(gate$debris_kept, na.rm = TRUE),
                   mean(points <= 2, na.rm = TRUE), mean(cuts$moved > 0.02))
  passed <- c(value[1] == 0, value[2] <= 30, NA, value[4] == 100, value[5] >= 98, value[6] <= 5, value[7] == 100, value[8] == 0)
  summary <- data.frame(scenario = "All", measure = pass_marks$measure, value = round(value, 1))

  each <- do.call(rbind, lapply(names(scenarios), function(name) {
    d <- cuts$scenario == name; p <- populations$scenario == name
    data.frame(scenario = name, cuts = sum(d), wrong = sum(cuts$wrong[d]), silent = sum(cuts$silent[d]),
               flags = sum(cuts$check[d]), off = sum(points[p] > 2, na.rm = TRUE), of = sum(p))
  }))
  now <- rbind(summary, data.frame(scenario = each$scenario, measure = "Silent errors", value = each$silent))

  file <- file.path(folder, "scores.csv")
  before <- if (file.exists(file)) utils::read.csv(file) else now[0, ]
  old <- before$value[match(paste(now$scenario, now$measure), paste(before$scenario, before$measure))]
  since <- function(i) ifelse(is.na(old[i]), "", ifelse(old[i] == now$value[i], "same", sprintf("%+.1f", now$value[i] - old[i])))

  row <- function(...) paste("|", paste(..., sep = " | "), "|")
  marker_scenario <- unique(cuts[cuts$silent, c("scenario", "marker")])
  text <- c("# Scores on simulated files", "",
    "Written by `Rscript evals/run.R`. What the measures mean is in [the README](../README.md).", "",
    sprintf("%d cuts in %d files.", nrow(cuts), nrow(gate)), "",
    "| Measure | Result | Aim | | Change |", "|---|---|---|---|---|",
    row(pass_marks$measure, sprintf("%.1f %%", value), pass_marks$aim,
        ifelse(is.na(passed), "", ifelse(passed, "passed", "**missed**")), since(seq_along(value))), "",
    "## By scenario", "",
    "| Scenario | Cuts | Wrong | Silent errors | Flags | Populations off by more than 2 points |", "|---|---|---|---|---|---|",
    row(each$scenario, each$cuts, each$wrong, each$silent, each$flags, paste(each$off, "of", each$of)), "",
    "## Silent errors", "",
    if (!nrow(marker_scenario)) "None." else c(
      "| Scenario | Marker | Files | Cells with the marker | Called positive | Basis of the cut |", "|---|---|---|---|---|---|",
      vapply(seq_len(nrow(marker_scenario)), function(i) {
        d <- cuts[cuts$scenario == marker_scenario$scenario[i] & cuts$marker == marker_scenario$marker[i], ]
        s <- d[d$silent, ]
        row(marker_scenario$scenario[i], marker_scenario$marker[i], paste(nrow(s), "of", nrow(d)),
            sprintf("%.0f %%", 100 * mean(s$carrying)), sprintf("%.0f %%", 100 * mean(s$positive)),
            paste(unique(s$basis), collapse = ", "))
      }, "")))
  writeLines(text, file.path(folder, "report.md"))
  utils::write.csv(now, file, row.names = FALSE)
  draw_silent(shapes, plots)
  cat(text, sep = "\n")
}

# One panel per scenario and marker with a silent error, from its first file.
draw_silent <- function(shapes, folder) {
  unlink(folder, recursive = TRUE)
  if (is.null(shapes)) return(invisible())
  dir.create(folder)
  shapes$panel <- paste0(shapes$marker, "\n", shapes$scenario)
  first <- !duplicated(shapes$panel)
  keep <- paste(shapes$panel, shapes$seed, shapes$file) %in% paste(shapes$panel, shapes$seed, shapes$file)[first]
  shapes <- shapes[keep, ]
  shapes$kind <- ifelse(shapes$carries, "Carry the marker", "Do not carry it")
  p <- ggplot2::ggplot(shapes, ggplot2::aes(place, fill = kind)) +
    ggplot2::geom_histogram(bins = 90, position = "stack") +
    ggplot2::geom_vline(ggplot2::aes(xintercept = cut), data = shapes[!duplicated(shapes$panel), ],
                        colour = "#0E192D", linetype = "dashed", linewidth = 0.6) +
    ggplot2::facet_wrap(~panel, scales = "free_y", ncol = 3) +
    ggplot2::scale_fill_manual(values = c("Carry the marker" = "#FF7A59", "Do not carry it" = "#1D5BD6")) +
    ggplot2::scale_x_continuous(limits = c(0, 1), breaks = NULL, oob = function(x, ...) x) +
    ggplot2::labs(x = "Brightness on the automatic scale. Dashed line: the cut of the app, positive is to its right",
                  y = "Number of cells", fill = "Simulated cells that") +
    ggplot2::theme_minimal(base_size = 11) +
    ggplot2::theme(panel.grid = ggplot2::element_blank(), legend.position = "top",
                   axis.text.y = ggplot2::element_blank(), strip.text = ggplot2::element_text(hjust = 0))
  rows <- ceiling(length(unique(shapes$panel)) / 3)
  ggplot2::ggsave(file.path(folder, "silent errors.png"), p, width = 9, height = 1.2 + 2.1 * rows, dpi = 200, bg = "white")
}
