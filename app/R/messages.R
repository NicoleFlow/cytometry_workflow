# Translation between R objects and the messages of the page.

matrix_rows <- function(m) lapply(seq_len(nrow(m)), function(i) as.list(unname(m[i, ])))
rows_matrix <- function(rows) do.call(rbind, lapply(rows, function(r) vapply(r, or_na, 0)))
or_na <- function(x) if (is.null(x)) NA_real_ else as.numeric(x)

read_matrix <- function(rows, detectors) {
  m <- rows_matrix(rows)
  dimnames(m) <- list(detectors, detectors)
  m
}

# Raw events of one file as 32-bit numbers: forward scatter, side scatter, then the detectors, one
# channel after the other. In random order, so that the first rows are a fair sample.
events_to_draw <- function(loaded, file, limit) {
  m <- flowCore::exprs(loaded$cs[[file]])[, c(loaded$fsc, loaded$ssc, loaded$detectors), drop = FALSE]
  rows <- sample.int(nrow(m), min(limit, nrow(m)))
  list(shown = length(rows), bytes = writeBin(as.vector(m[rows, ]), raw(), size = 4, endian = "little"))
}

scales_message <- function(scales) lapply(scales, function(s) {
  s$disagree <- as.list(s$disagree - 1)       # the page counts files from 0
  s
})

read_population <- function(p) {
  p$gates <- lapply(p$gates, function(g) {
    if (p$type == "poly") return(list(points = rows_matrix(g$points), cofactor = vapply(g$cofactor, or_na, 0)))
    list(x = vapply(g$x, or_na, 0), y = vapply(g$y, or_na, 0))
  })
  p
}

# Everything export.R needs.
read_state <- function(data, now) {
  annotation <- data.frame(file = now$loaded$files)
  # Two columns can have the same name, for example a keyword and a column of the user.
  for (column in data$annotation) annotation[[ncol(annotation) + 1]] <- as.character(unlist(column$values))
  names(annotation) <- make.unique(c("file", vapply(data$annotation, `[[`, "", "name")), sep = " ")
  field <- function(name, missing) vapply(data$scales, function(s) if (is.null(s[[name]])) missing else s[[name]], missing)
  list(annotation = annotation, matrices = now$matrices, cells = now$corners,
       scales = data.frame(channel = field("channel", ""), label = field("label", ""),
                           cofactor = as.numeric(field("cofactor", NA_real_)), min = as.numeric(field("min", NA_real_)),
                           max = as.numeric(field("max", NA_real_)), cut = as.numeric(field("cut", NA_real_))),
       populations = lapply(data$populations, read_population),
       plots = lapply(data$plots, function(p) { p$populations <- unlist(p$populations); p }))
}
