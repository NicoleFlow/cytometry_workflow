# Compensation matrices. Rows are the dye that leaks, columns the detector it leaks into.

# The matrix stored in a file, or NULL. The keyword differs between instruments.
stored_matrix <- function(cf) {
  found <- tryCatch(flowCore::spillover(cf), error = function(e) NULL)
  m <- Filter(Negate(is.null), as.list(found))
  if (!length(m)) return(NULL)
  m <- m[[1]]
  colnames(m) <- trimws(colnames(m))
  if (!all(colnames(m) %in% flowCore::colnames(cf))) return(NULL)
  rownames(m) <- colnames(m)
  m
}

# The marker channels plus every channel that exchanges light with them. Instruments that
# store area and height keep them in separate blocks, so this usually adds nothing.
coupled_channels <- function(channels, matrices) {
  repeat {
    more <- unlist(lapply(matrices, function(m) {
      if (is.null(m)) return(NULL)
      here <- intersect(channels, rownames(m))
      if (!length(here)) return(NULL)
      linked <- colSums(m[here, , drop = FALSE] != 0) > 0 | rowSums(m[, here, drop = FALSE] != 0) > 0
      colnames(m)[linked]
    }))
    more <- setdiff(more, channels)
    if (!length(more)) return(channels)
    channels <- c(channels, more)
  }
}

# The part of a matrix for the given detectors. No matrix means no spillover.
restrict_matrix <- function(m, detectors) {
  out <- diag(length(detectors))
  dimnames(out) <- list(detectors, detectors)
  here <- intersect(detectors, rownames(m))
  if (length(here)) out[here, here] <- m[here, here]
  out
}

# The matrices for a new set of files: those in use for files that were open before, and the stored
# ones for new files.
keep_matrices <- function(loaded, before, matrices) {
  out <- loaded$matrices
  if (!identical(loaded$detectors, before$detectors)) return(out)
  for (i in which(loaded$files %in% before$files))
    out[[i]] <- matrices[[match(loaded$files[i], before$files)]]
  out
}

# A compensated copy of the raw events, ready for gating.
compensated_gating_set <- function(loaded, matrices = loaded$matrices) {
  gs <- flowWorkspace::GatingSet(flowWorkspace::realize_view(loaded$cs))
  invertible <- vapply(matrices, function(m) rcond(m) > 1e-6, TRUE)
  if (!all(invertible)) stop("The matrix of ", paste(loaded$files[!invertible], collapse = ", "),
                             " can't be used: two dyes have the same spillover. Lower one of the ",
                             "values you changed.", call. = FALSE)
  names(matrices) <- loaded$files
  flowWorkspace::compensate(gs, lapply(matrices, flowCore::compensation))
  gs
}
