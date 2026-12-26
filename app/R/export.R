# Step 6: export the plots and tables, or an R script that repeats the analysis.
#
# state is a list with everything the user set:
#   annotation   data frame, one row per file, first column file
#   matrices     one per file
#   cells        corners of the cells gate
#   scales       data frame: channel, label, cofactor, min, max, cut (scatter included)
#   populations  see gating.R
#   plots        list(parent, x, y, populations = ids)

# A folder with one PNG per plot and file and two tables. Returns the path of a zip file.
export_plots <- function(gs, state, folder = tempfile("export")) {
  dir.create(folder)
  names_of <- population_names(state$populations)
  files <- flowWorkspace::sampleNames(gs)
  number <- 0
  for (plot in state$plots) {
    number <- number + 1
    for (i in seq_along(files)) {
      file <- files[i]
      shown <- stats::setNames(plot$populations, names_of[plot$populations])
      p <- draw_plot(gs, file, plot$parent, plot$x, plot$y, shown, state$scales)
      name <- sprintf("%02d %s - %s.png", number, shorten(paste(names(shown), collapse = ", "), 80),
                      shorten(tools::file_path_sans_ext(file), 120, i))
      ggplot2::ggsave(file.path(folder, safe_file_name(name)), p, width = 5, height = 5, dpi = 200)
    }
  }
  utils::write.csv(population_table(gs, state), file.path(folder, "populations.csv"), row.names = FALSE)
  utils::write.csv(state$scales, file.path(folder, "scales.csv"), row.names = FALSE)
  out <- paste0(folder, ".zip")
  zip::zipr(out, list.files(folder, full.names = TRUE))
  out
}

# ggsave() reads % in a file name as the start of a page number.
safe_file_name <- function(x) gsub('[/\\\\:*?"<>|%]', "_", x)
# File names can't be longer than 255 bytes. number keeps shortened names apart.
shorten <- function(x, length, number = NULL)
  if (nchar(x) <= length) x else paste(c(trimws(substr(x, 1, length)), number), collapse = " ")

# Names for a GatingSet: no slash, and different within one parent.
population_names <- function(populations) {
  ids <- vapply(populations, `[[`, "", "id")
  names <- gsub("/", "_", trimws(vapply(populations, `[[`, "", "name")))
  names[!nzchar(names)] <- "No name"
  parents <- vapply(populations, `[[`, "", "parent")
  for (p in unique(parents)) names[parents == p] <- make.unique(names[parents == p], sep = " ")
  c(Cells = "Cells", stats::setNames(names, ids))
}

# Paths such as "/Cells/CD45+/B cells", named by id.
population_paths <- function(populations) {
  names <- population_names(populations)
  paths <- c(root = "root", Cells = "/Cells")
  for (p in sort_populations(populations)) paths[[p$id]] <- paste0(paths[[p$parent]], "/", names[[p$id]])
  paths
}

population_table <- function(gs, state) {
  ids <- vapply(state$populations, `[[`, "", "id")
  counts <- count_populations(gs, ids)
  parent <- c(Cells = "root", stats::setNames(vapply(state$populations, `[[`, "", "parent"), ids))
  names <- population_names(state$populations)
  rows <- lapply(colnames(counts), function(file) data.frame(
    state$annotation[match(file, state$annotation$file), , drop = FALSE],
    population = unname(names[names(parent)]),
    inside = unname(c("All events", names[parent[-1]])),
    cells = counts[names(parent), file],
    percent_of_parent = round(100 * counts[names(parent), file] / counts[parent, file], 2),
    row.names = NULL, check.names = FALSE))
  do.call(rbind, rows)
}

# --- R script --------------------------------------------------------------

text <- function(x) encodeString(x, quote = '"')
number <- function(x) ifelse(is.na(x), "NA", vapply(x, format, "", digits = 15, trim = TRUE))
vector_code <- function(x) if (length(x) == 1) x else paste0("c(", paste(x, collapse = ", "), ")")

data_frame_code <- function(d) {
  columns <- vapply(names(d), function(n) {
    v <- d[[n]]
    paste0("  ", text(n), " = ", vector_code(if (is.character(v)) text(v) else number(v)))
  }, "")
  paste0("data.frame(check.names = FALSE,\n", paste(columns, collapse = ",\n"), ")")
}

gate_code <- function(population, gate) {
  if (population$type == "poly") {
    corners <- paste0("cbind(", vector_code(number(gate$points[, 1])), ", ",
                      vector_code(number(gate$points[, 2])), ")")
    return(sprintf("polygon_on_scale(%s, %s, %s, cofactor = %s)", text(population$x), text(population$y),
                   corners, vector_code(number(gate$cofactor))))
  }
  g <- flowcore_gate(population, gate)
  ends <- vapply(names(g@min), function(n)
    sprintf("%s = c(%s, %s)", text(n), format(g@min[[n]], digits = 15), format(g@max[[n]], digits = 15)), "")
  sprintf("rectangleGate(list(%s))", paste(ends, collapse = ", "))
}

# The analysis as one readable R script without the app. It expects the FCS files in the
# folder given on its first line. loaded comes from load_files().
analysis_script <- function(loaded, state) {
  file_code <- text(loaded$files)
  label_of <- stats::setNames(state$scales$label, state$scales$channel)
  names_of <- population_names(state$populations)
  paths <- population_paths(state$populations)

  changes <- unlist(lapply(seq_along(loaded$files), function(i) {
    new <- state$matrices[[i]]; old <- loaded$matrices[[i]]
    at <- which(abs(new - old) > 1e-9, arr.ind = TRUE)
    if (!nrow(at)) return(NULL)
    from <- rownames(new)[at[, 1]]; into <- colnames(new)[at[, 2]]
    sprintf("comp[[%s]][%s, %s] <- %s", file_code[i], text(from), text(into), number(new[at]))
  }))

  gates <- unlist(lapply(sort_populations(state$populations), function(p) {
    code <- vapply(p$gates, gate_code, "", population = p)
    gate <- if (length(unique(code)) == 1) code[1] else
      paste0("list(\n", paste0("  ", file_code, " = ", code, collapse = ",\n"), ")")
    sprintf("gs_pop_add(gs, %s,\n           parent = %s, name = %s)", gate, text(paths[[p$parent]]),
            text(names_of[[p$id]]))
  }))

  plots <- vapply(state$plots, function(p) sprintf(
    "  list(parent = %s, x = %s, y = %s,\n       populations = c(%s))", text(paths[[p$parent]]), text(p$x),
    text(p$y), paste(text(names_of[p$populations]), "=", text(paths[p$populations]), collapse = ", ")), "")

  c("# Flow cytometry analysis, exported from the cytometry workflow app.",
    'fcs_folder <- "FCS"        # <- folder with your FCS files',
    'plot_folder <- "plots"',
    "",
    "library(flowCore)",
    "library(flowWorkspace)",
    "library(ggplot2)",
    "",
    "# --- Load files and annotation ---",
    paste0("files <- ", vector_code(file_code)),
    "cs <- load_cytoset_from_fcs(file.path(fcs_folder, files), transformation = FALSE,",
    "                            truncate_max_range = FALSE)",
    "sampleNames(cs) <- files",
    "gs <- GatingSet(cs)",
    paste0("annotation <- ", data_frame_code(state$annotation)),
    "pData(gs) <- data.frame(name = files, annotation, row.names = files, check.names = FALSE)",
    "",
    "# --- Compensation: the matrix stored in each file ---",
    function_source("stored_matrix", "compensation.R"),
    paste0("detectors <- ", vector_code(text(loaded$detectors))),
    "comp <- lapply(files, function(f) {",
    "  m <- stored_matrix(gs_cyto_data(gs)[[f]])",
    "  if (is.null(m)) {",
    "    m <- diag(length(detectors))      # no matrix in this file",
    "    dimnames(m) <- list(detectors, detectors)",
    "  }",
    "  m",
    "})",
    "names(comp) <- files",
    if (length(changes)) c("# changed by hand: row = dye that leaks, column = detector it leaks into", changes),
    "compensate(gs, lapply(comp, compensation))",
    "",
    "# --- Gates, in compensated units ---",
    function_source("trace_polygon", "gating.R"),
    "polygon_on_scale <- function(x, y, points, cofactor) {",
    "  corners <- trace_polygon(points, cofactor)",
    "  colnames(corners) <- c(x, y)",
    "  polygonGate(.gate = corners)",
    "}",
    sprintf("cells <- cbind(%s, %s)", vector_code(number(state$cells[, 1])), vector_code(number(state$cells[, 2]))),
    sprintf("colnames(cells) <- c(%s, %s)", text(loaded$fsc), text(loaded$ssc)),
    'gs_pop_add(gs, polygonGate(.gate = cells), parent = "root", name = "Cells")',
    gates,
    "recompute(gs)",
    "",
    "# --- Scales: arcsinh cofactor, minimum and maximum per marker ---",
    "# cut is where positive begins. NA in cofactor is a linear axis.",
    paste0("scales <- ", data_frame_code(state$scales)),
    "",
    "# --- Tables and plots ---",
    readLines(app_file("plots.R")),
    "",
    "dir.create(plot_folder, showWarnings = FALSE, recursive = TRUE)",
    'write.csv(gs_pop_get_stats(gs, type = "count"), file.path(plot_folder, "counts.csv"), row.names = FALSE)',
    "plots <- list(",
    paste(plots, collapse = ",\n"),
    ")",
    "for (i in seq_along(plots)) for (f in files) {",
    "  p <- plots[[i]]",
    "  image <- draw_plot(gs, f, p$parent, p$x, p$y, p$populations, scales)",
    '  ggsave(file.path(plot_folder, sprintf("%02d %s.png", i, gsub("%", "_", tools::file_path_sans_ext(f)))), image,',
    "         width = 5, height = 5, dpi = 200)",
    "}")
}

app_file <- function(name) {
  folder <- getOption("cytometry_app_folder", ".")
  file.path(folder, "R", name)
}

# The text of a function as it stands in the app, so that a script never drifts from it.
function_source <- function(name, file) {
  code <- parse(app_file(file), keep.source = TRUE)
  is_it <- vapply(code, function(e) is.call(e) && identical(as.character(e[[1]]), "<-") &&
                    identical(as.character(e[[2]]), name), TRUE)
  as.character(attr(code, "srcref")[[which(is_it)]], useSource = TRUE)
}
