# Display scales and positive cuts.
#
# A scale is list(cofactor, min, max). min and max are the ends of the axis in
# compensated units. A scale only changes what is drawn: cuts and gates are stored in
# compensated units too, so they stay valid when the scale changes.
# to_axis() and from_axis() are in plots.R, because exported scripts need them too.

# Cofactor before looking at the data: 150 for an 18-bit range, 1000 for the wider
# range of instruments such as CytoFLEX and DxFLEX.
starting_cofactor <- function(range) if (range <= 2^18) 150 else 1000

quantile_of <- function(x, p) stats::quantile(x, p, names = FALSE)

# --- Peaks -----------------------------------------------------------------

# Smoothed counts along an axis from 0 to 1. y is a list with one vector per file. Each
# file counts the same, however many cells it has.
axis_density <- function(y, bandwidth = 0.014) {
  each <- lapply(y, function(v) {
    v <- v[v >= 0 & v <= 1]
    if (length(v) < 20) return(rep(0, 512))
    stats::density(v, bw = bandwidth, from = 0, to = 1, n = 512)$y
  })
  list(x = seq(0, 1, length.out = 512), y = Reduce(`+`, each) / length(each), files = each)
}

# Peaks at least min_height of the tallest, separated by a dip of at least min_dip of the
# lower of the two. Returns positions in d$x.
find_peaks <- function(d, min_height = 0.03, min_dip = 0.3) {
  h <- c(0, d$y, 0)
  at <- which(diff(sign(diff(h))) < 0)
  at <- at[d$y[at] >= min_height * max(d$y)]
  while (length(at) > 1) {
    dip <- vapply(seq_len(length(at) - 1), function(i)
      1 - min(d$y[at[i]:at[i + 1]]) / min(d$y[at[c(i, i + 1)]]), 0)
    i <- which.min(dip)
    if (dip[i] >= min_dip) break
    at <- at[-(if (d$y[at[i]] < d$y[at[i + 1]]) i else i + 1)]
  }
  at
}

# Lowest point between each peak and the next. Returns positions in d$x.
find_valleys <- function(d, peaks) vapply(seq_along(peaks[-1]), function(i) {
  between <- peaks[i]:peaks[i + 1]
  between[which.min(d$y[between])]
}, 0L)

# Leaves out peaks that end below zero. Nothing real lies there: a matrix that takes away too
# much pushes some of the cells down, away from the other negatives.
from_zero <- function(d, peaks, s, zero = 0) {
  below <- from_axis(d$x[find_valleys(d, peaks)], s) < zero
  peaks[!c(below, FALSE)[seq_along(peaks)]]
}

# --- Cofactor, minimum and maximum -----------------------------------------

# Spread (standard deviation) of the negative cells in one file, measured in two ways. NA
# where it cannot be measured.
#   noise: from the cells below zero. Nothing real lies below zero, so this is a lower limit.
#   peak:  from the left half of the lowest peak. Too wide if that peak is dim positive cells.
# Negatives usually scatter around zero, so without cells below zero a peak counts as negative only
# if it is close to zero. On a DxFLEX, such negatives lay at up to twice the starting cofactor.
negative_spread <- function(x, start) {
  x <- x[is.finite(x)]
  out <- c(noise = NA_real_, peak = NA_real_)
  if (length(x) < 100) return(out)
  below <- x[x < 0]
  if (length(below) >= max(20, 0.005 * length(x)))
    out[["noise"]] <- stats::median(-below) / 0.6745
  s <- list(cofactor = start, min = min(-start, quantile_of(x, 0.001)),
            max = max(20 * start, quantile_of(x, 0.999)))
  d <- axis_density(list(to_axis(x, s)))
  # The starting cofactor can split the negatives in two around zero, which is not such a peak.
  peaks <- from_zero(d, find_peaks(d, min_dip = 0.1), s, zero = -start)
  centre <- if (length(peaks)) from_axis(d$x[peaks[1]], s) else Inf
  # A lowest peak far from zero means that the file has no negative cells to measure.
  # 31.7 % of a normal half lies more than one standard deviation from the centre.
  if (centre <= (if (is.na(out[["noise"]])) 3 else 10) * start) out[["peak"]] <- centre - quantile_of(x[x <= centre], 0.3173)
  out
}

# One scale for all files. values is a list with the cells of each file.
#
# Cofactor: twice the spread of the negative cells. Below that spread, arcsinh tears the
# negatives into two false peaks around zero. Far above it, dim cells merge with them.
# Noise is similar in all files of a run, so the narrowest negative peak is the cleanest
# measurement. The spread is never less than the noise below zero in any file.
# Minimum: low enough that at most 0.1 % of the cells of any file are off the axis.
auto_scale <- function(values, range) {
  start <- starting_cofactor(range)
  spread <- vapply(values, negative_spread, c(noise = 0, peak = 0), start = start)
  measured <- c(if (!all(is.na(spread["peak", ]))) min(spread["peak", ], na.rm = TRUE),
                spread["noise", !is.na(spread["noise", ])])
  sd <- if (length(measured)) max(measured) else NA_real_
  cofactor <- if (is.na(sd)) start else signif(max(2 * sd, 1), 2)
  filled <- values[lengths(values) > 0]
  low <- if (length(filled)) min(vapply(filled, quantile_of, 0, p = 0.001)) else 0
  high <- if (length(filled)) max(vapply(filled, quantile_of, 0, p = 0.999)) else 0
  high <- max(high, 20 * cofactor)
  s <- list(cofactor = cofactor, min = min(low, -0.5 * cofactor), max = high)
  ends <- signif(from_axis(c(-0.05, 1.05), s), 2)
  list(cofactor = cofactor, min = ends[1], max = ends[2],
       sd = sd,       # spread of the negatives, NA if it could not be measured
       low = low,     # lowest 0.1 % of the cells, the app keeps this in view
       high = high)
}

# --- Positive from ---------------------------------------------------------

# Cut between negative and positive for one marker, shared by all files.
# side is the side scatter of the same cells.
#
# basis: "gap"        lowest point between the negatives and the next peak
#        "background" as gap, but a middle peak of cells with high side scatter
#                     (granulocytes glow by themselves) counts as negative
#        "glow"       as gap, but the first cells above it are dim and have high side scatter, so
#                     they may be glowing granulocytes instead of positive cells
#        "estimate"   no gap: three spreads above the negative peak
# disagree: files that would get a clearly different result with a cut of their own.
auto_cut <- function(values, side, s) {
  shared <- find_cut(values, side, s)
  disagree <- integer()
  if (length(values) > 1 && shared$basis != "estimate") {
    disagree <- which(vapply(seq_along(values), function(i) {
      own <- find_cut(values[i], side[i], s)
      own$basis != "estimate" &&
        abs(mean(values[[i]] >= own$cut) - mean(values[[i]] >= shared$cut)) > 0.1
    }, TRUE))
  }
  c(shared, list(disagree = disagree))
}

find_cut <- function(values, side, s) {
  y <- lapply(values, to_axis, s = s)
  d <- axis_density(y)
  peaks <- from_zero(d, find_peaks(d), s)
  if (is.na(s$sd) || length(peaks) < 2) {
    centre <- if (length(peaks)) from_axis(d$x[peaks[1]], s) else 0
    if (is.na(s$sd) || centre > 10 * s$cofactor) centre <- 0
    spread <- if (is.na(s$sd)) s$cofactor else s$sd
    return(list(cut = signif(max(centre, 0) + 3 * spread, 2), basis = "estimate"))
  }
  valleys <- d$x[find_valleys(d, peaks)]
  group <- factor(findInterval(unlist(y), valleys) + 1, seq_along(peaks))
  height <- tapply(unlist(side), group, stats::median)
  glows <- isTRUE(height[2] > 2 * height[1])
  first <- 1; basis <- "gap"
  if (glows && length(peaks) > 2 && isTRUE(height[2] > 2 * height[3])) {
    first <- 2; basis <- "background"
  } else if (glows && from_axis(d$x[peaks[2]], s) < 20 * s$sd) {
    basis <- "glow"
  }
  list(cut = signif(from_axis(valleys[first], s), 2), basis = basis)
}

# Whether the user is asked to check a marker: the app could not decide by itself. Glowing and
# positive granulocytes look the same, so every cut that depends on the difference is included.
needs_check <- function(s) is.na(s$sd) || s$basis != "gap" || length(s$disagree) > 0

# Scale and cut of every marker. cells: one matrix per file, columns named by channel.
auto_scales <- function(cells, markers, side_channel) {
  side <- lapply(cells, function(m) m[, side_channel])
  out <- lapply(seq_len(nrow(markers)), function(i) {
    values <- lapply(cells, function(m) m[, markers$channel[i]])
    s <- auto_scale(values, markers$range[i])
    s <- c(s, auto_cut(values, side, s))
    c(s, list(check = needs_check(s)))
  })
  names(out) <- markers$channel
  out
}
