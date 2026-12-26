# Gates. Everything is stored in compensated units, never in positions on an axis.
#
# A population is a list:
#   id, name, parent ("Cells" or the id of another population)
#   type   "rect" or "poly". Ranges and quadrants are rectangles with open sides.
#   x, y   channels. y may be "count" for a range drawn on a histogram.
#   gates  one entry per file. rect: list(x = c(from, to), y = c(from, to)), NA is open.
#          poly: list(points = matrix with columns x and y, cofactor = c(x, y))
#
# The sides of a polygon are straight only on the scale it was drawn on. Its cofactors are
# kept with it, so the same cells stay inside when the display scale changes later.
# NA is a linear axis.

# --- Cells -----------------------------------------------------------------

# Upper end of the scatter axes. A few extreme events must not stretch them.
scatter_limits <- function(gs, fsc, ssc) {
  top <- function(channel) max(vapply(flowWorkspace::sampleNames(gs), function(f)
    quantile_of(file_events(gs, f, "root", channel)[, 1], 0.995), 0))
  limits <- pmax(c(top(fsc), top(ssc)), 1) * 1.1
  stats::setNames(signif(limits, 2), c(fsc, ssc))
}

# Suggested gate on forward and side scatter that leaves out debris: small events with low
# side scatter, separated from the cells by a dip. Without a dip the gate starts at a third
# of the main peak. Returns the four corners.
suggest_cells <- function(gs, fsc, ssc, limits) {
  size <- lapply(flowWorkspace::sampleNames(gs), function(f)
    file_events(gs, f, "root", fsc)[, 1] / limits[[fsc]])
  d <- axis_density(size)
  peaks <- find_peaks(d, min_height = 0.02)
  main <- peaks[which.max(d$y[peaks])]
  if (!length(main)) return(cbind(x = c(0, 0.97, 0.97, 0) * limits[[fsc]], y = c(0, 0, 0.97, 0.97) * limits[[ssc]]))
  small <- peaks[d$x[peaks] < 0.4 * d$x[main]]
  from <- d$x[main] / 3
  if (length(small)) {
    between <- max(small):main
    from <- d$x[between[which.min(d$y[between])]]
  }
  x <- signif(c(from, 0.97) * limits[[fsc]], 3)
  y <- signif(c(0, 0.97) * limits[[ssc]], 3)
  cbind(x = x[c(1, 2, 2, 1)], y = y[c(1, 1, 2, 2)])
}

set_cells <- function(gs, corners, fsc, ssc) {
  if ("/Cells" %in% flowWorkspace::gs_get_pop_paths(gs)) flowWorkspace::gs_pop_remove(gs, "Cells")
  colnames(corners) <- c(fsc, ssc)
  flowWorkspace::gs_pop_add(gs, flowCore::polygonGate(filterId = "Cells", .gate = corners),
                            parent = "root")
  flowWorkspace::recompute(gs)
  invisible(gs)
}

file_events <- function(gs, file, population, channels) {
  flowCore::exprs(flowWorkspace::gh_pop_get_data(gs[[file]], population))[, channels, drop = FALSE]
}

cells_per_file <- function(gs, channels) {
  files <- flowWorkspace::sampleNames(gs)
  stats::setNames(lapply(files, function(f) file_events(gs, f, "Cells", channels)), files)
}

# --- Populations -----------------------------------------------------------

# A flowCore gate for one file, or NULL for a rectangle that is open on all sides.
flowcore_gate <- function(population, gate, id = population$id) {
  if (population$type == "poly") {
    corners <- trace_polygon(gate$points, gate$cofactor)
    colnames(corners) <- c(population$x, population$y)
    return(flowCore::polygonGate(filterId = id, .gate = corners))
  }
  limits <- list()
  for (axis in c("x", "y")) {
    channel <- population[[axis]]
    ends <- gate[[axis]]
    if (is.null(ends) || channel == "count" || all(is.na(ends))) next
    limits[[channel]] <- ifelse(is.na(ends), c(-Inf, Inf), ends)
  }
  if (!length(limits)) limits[[population$x]] <- c(-Inf, Inf)
  flowCore::rectangleGate(filterId = id, .gate = limits)
}

# Corners in compensated units. A side that is straight on an arcsinh axis is a curve in
# those units, so it is followed in small steps.
trace_polygon <- function(points, cofactor, steps = 40) {
  forward <- function(v, k) if (is.na(cofactor[k])) v else asinh(v / cofactor[k])
  back <- function(v, k) if (is.na(cofactor[k])) v else sinh(v) * cofactor[k]
  if (all(is.na(cofactor))) return(unname(points))
  n <- nrow(points)
  t <- seq(0, 1, length.out = steps + 1)[-(steps + 1)]
  follow <- function(k) {
    v <- forward(points[, k], k)
    back(as.vector(vapply(seq_len(n), function(i) v[i] + t * (v[i %% n + 1] - v[i]), t)), k)
  }
  unname(cbind(follow(1), follow(2)))
}

# Parents before their children, whatever order the app sends.
sort_populations <- function(populations) {
  done <- "Cells"; out <- list()
  while (length(populations)) {
    ready <- vapply(populations, function(p) p$parent %in% done, TRUE)
    if (!any(ready)) stop("A population has no parent.", call. = FALSE)
    out <- c(out, populations[ready])
    done <- c(done, vapply(populations[ready], `[[`, "", "id"))
    populations <- populations[!ready]
  }
  out
}

# Replaces all populations below Cells and counts them.
apply_populations <- function(gs, populations) {
  for (child in flowWorkspace::gs_pop_get_children(gs, "Cells")) flowWorkspace::gs_pop_remove(gs, child)
  files <- flowWorkspace::sampleNames(gs)
  for (p in sort_populations(populations)) {
    gates <- stats::setNames(lapply(p$gates, flowcore_gate, population = p), files)
    flowWorkspace::gs_pop_add(gs, gates, parent = p$parent, name = p$id)
  }
  if (length(populations)) flowWorkspace::recompute(gs, "Cells")
  count_populations(gs, vapply(populations, `[[`, "", "id"))
}

# Cells per population (rows) and file (columns).
count_populations <- function(gs, ids = character()) {
  ids <- c("root", "Cells", ids)
  files <- flowWorkspace::sampleNames(gs)
  counts <- vapply(files, function(f) vapply(ids, function(id)
    as.numeric(flowWorkspace::gh_pop_get_count(gs[[f]], id)), 0), numeric(length(ids)))
  matrix(counts, nrow = length(ids), dimnames = list(ids, files))
}
