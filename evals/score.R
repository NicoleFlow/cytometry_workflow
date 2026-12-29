# Compares what the app decides by itself with the truth of the simulated files.

# How well "x >= cut" finds the cells that carry the marker, and the best that any cut could do.
# F1 combines the share of true cells found and the share of found cells that are true, so it also
# shows errors in rare populations, where the percentage hardly changes.
score_cut <- function(x, carries, cut) {
  f1 <- function(found, true, all) 2 * true / (found + all)
  positive <- x >= cut
  all <- sum(carries)
  out <- data.frame(carrying = mean(carries), positive = mean(positive), f1 = NA, best_f1 = NA)
  if (all > 0) {
    order <- order(x, decreasing = TRUE)
    out$f1 <- f1(sum(positive), sum(positive & carries), all)
    out$best_f1 <- max(f1(seq_along(x), cumsum(carries[order]), all))
  }
  # Without any true positives there is no F1: up to 2 % false positives are accepted.
  out$separable <- all == 0 || out$best_f1 >= 0.8
  out$wrong <- out$separable && (if (all == 0) out$positive > 0.02 else out$f1 < out$best_f1 - 0.05)
  out
}

# Runs the app's own steps on one set of files that are opened together: load, compensate, suggest
# the cells gate, measure scales and cuts, suggest populations.
evaluate <- function(settings, spill, seed) {
  set.seed(seed)
  folder <- tempfile("evaluation"); dir.create(folder); on.exit(unlink(folder, recursive = TRUE))
  paths <- file.path(folder, paste0("file ", seq_along(settings), ".fcs"))
  truth <- Map(simulate_file, paths, settings, MoreArgs = list(spill = spill))
  loaded <- load_files(paths)
  gs <- compensated_gating_set(loaded)
  limits <- scatter_limits(gs, loaded$fsc, loaded$ssc)
  set_cells(gs, suggest_cells(gs, loaded$fsc, loaded$ssc, limits, loaded$markers$channel), loaded$fsc, loaded$ssc)
  markers <- loaded$markers
  cells <- cells_per_file(gs, c(loaded$ssc, markers$channel))
  auto <- auto_scales(cells, markers, loaded$ssc)
  # The same with a random half of the cells.
  half <- auto_scales(lapply(cells, function(m) m[sample(nrow(m), nrow(m) %/% 2), , drop = FALSE]),
                      markers, loaded$ssc)

  inside <- lapply(loaded$files, function(f) flowWorkspace::gh_pop_get_indices(gs[[f]], "Cells"))
  carries <- Map(function(t, i) t$carries[i, , drop = FALSE], truth, inside)
  dark <- Map(function(t, i) t$dark[i, , drop = FALSE], truth, inside)
  cuts <- do.call(rbind, lapply(seq_len(nrow(markers)), function(k) {
    channel <- markers$channel[k]
    a <- auto[[channel]]
    # The spread the app looks for: that of the dark cells, in the narrowest file.
    spread <- vapply(seq_along(cells), function(i) {
      none <- cells[[i]][dark[[i]][, channel], channel]
      if (length(none) < 100) NA_real_ else stats::mad(none)
    }, 0)
    do.call(rbind, lapply(seq_along(cells), function(i) {
      x <- cells[[i]][, channel]
      cbind(file = i, marker = markers$marker[k], score_cut(x, carries[[i]][, channel], a$cut),
            check = a$check, basis = a$basis, cut = a$cut, sd = a$sd, cofactor = a$cofactor,
            true_sd = if (all(is.na(spread))) NA else min(spread, na.rm = TRUE),
            hidden = mean(x < a$min), moved = abs(mean(x >= a$cut) - mean(x >= half[[channel]]$cut)))
    }))
  }))

  # Cells of the silent errors, for the plots.
  silent <- which(cuts$wrong & !cuts$check)
  shapes <- do.call(rbind, lapply(silent, function(j) {
    channel <- markers$channel[match(cuts$marker[j], markers$marker)]
    x <- cells[[cuts$file[j]]][, channel]
    rows <- sample(length(x), min(length(x), 5000))
    a <- auto[[channel]]
    data.frame(marker = cuts$marker[j], file = cuts$file[j], place = to_axis(x[rows], a),
               carries = carries[[cuts$file[j]]][rows, channel], cut = to_axis(a$cut, a))
  }))

  gate <- do.call(rbind, Map(function(t, i) {
    debris <- t$population == "debris"
    data.frame(cells_kept = mean(i[!debris]), debris_kept = mean(i[debris]))
  }, truth, inside))
  gate$file <- seq_along(settings)
  list(cuts = cuts, gate = gate, shapes = shapes,
       populations = score_populations(gs, loaded, limits, auto, truth))
}

# Percent of the parent population, in the app and in truth. The truth of a gate follows from its
# open sides: above the cut means that a cell carries the marker, below that it does not.
score_populations <- function(gs, loaded, limits, auto, truth) {
  input <- tempfile(fileext = ".json"); on.exit(unlink(input))
  jsonlite::write_json(list(
    session = list(fsc = loaded$fsc, ssc = loaded$ssc, limits = unname(limits), files = lapply(loaded$files, function(f) list(name = f)),
                   markers = lapply(seq_len(nrow(loaded$markers)), function(i) as.list(loaded$markers[i, c("channel", "marker")]))),
    scales = lapply(auto, function(a) list(cut = a$cut))), input, auto_unbox = TRUE, digits = NA)
  answer <- system2("node", c("evals/populations.mjs", shQuote(input)), stdout = TRUE)
  populations <- lapply(jsonlite::fromJSON(paste(answer, collapse = ""), simplifyVector = FALSE), read_population)
  counts <- apply_populations(gs, populations)
  do.call(rbind, lapply(seq_along(loaded$files), function(i) {
    member <- list(Cells = truth[[i]]$population != "debris")
    do.call(rbind, lapply(sort_populations(populations), function(p) {
      inside <- member[[p$parent]]
      for (axis in c("x", "y")) {
        ends <- p$gates[[i]][[axis]]; channel <- p[[axis]]
        if (!channel %in% colnames(truth[[i]]$carries)) next
        if (!is.na(ends[1])) inside <- inside & truth[[i]]$carries[, channel]
        if (!is.na(ends[2])) inside <- inside & !truth[[i]]$carries[, channel]
      }
      member[[p$id]] <<- inside
      n <- counts[c(p$parent, p$id), loaded$files[i]]
      data.frame(file = i, population = p$name, app = 100 * n[[2]] / n[[1]],
                 true = 100 * sum(inside) / sum(member[[p$parent]]))
    }))
  }))
}
