# Plots for export. An exported R script contains this file as it is, so everything here
# works without the rest of the app.
#
# scales is a data frame with one row per channel: channel, label, cofactor, min, max.
# A cofactor of NA means a linear axis.

scale_of <- function(scales, channel) as.list(scales[match(channel, scales$channel), ])

# Position on the axis: 0 is the left edge, 1 the right edge.
to_axis <- function(x, s) {
  f <- if (is.na(s$cofactor)) identity else function(v) asinh(v / s$cofactor)
  (f(x) - f(s$min)) / (f(s$max) - f(s$min))
}

from_axis <- function(p, s) {
  if (is.na(s$cofactor)) return(s$min + p * (s$max - s$min))
  ends <- asinh(c(s$min, s$max) / s$cofactor)
  sinh(ends[1] + p * (ends[2] - ends[1])) * s$cofactor
}

axis_ticks <- function(s) {
  at <- if (is.na(s$cofactor)) pretty(c(s$min, s$max), 4) else c(-10^(6:1), 0, 10^(1:7))
  p <- to_axis(at, s)
  keep <- p >= 0.02 & p <= 0.98 & (at == 0 | abs(p - to_axis(0, s)) >= 0.07)
  at <- at[keep]
  size <- abs(at)
  label <- ifelse(size >= 1e6, paste0(at / 1e6, "M"), ifelse(size >= 1e3, paste0(at / 1e3, "k"), at))
  list(at = p[keep], label = label)
}

# Outline of a gate in axis positions.
gate_outline <- function(gate, x, y, scales) {
  if (methods::is(gate, "polygonGate")) {
    v <- gate@boundaries
    corners <- data.frame(x = v[, x], y = v[, y])
  } else {
    ends <- function(channel) if (channel %in% names(gate@min))
      c(gate@min[[channel]], gate@max[[channel]]) else c(-Inf, Inf)
    a <- ends(x); b <- ends(y)
    corners <- data.frame(x = a[c(1, 2, 2, 1)], y = b[c(1, 1, 2, 2)])
  }
  place <- function(v, channel) {
    p <- if (channel == "count") ifelse(v > 0, 1, 0) else to_axis(v, scale_of(scales, channel))
    pmin(pmax(p, 0), 1)
  }
  data.frame(x = place(corners$x, x), y = place(corners$y, y))
}

# One plot of the cells in a population, with the gates that were drawn on it.
#   parent       population that is shown
#   populations  the gated populations: names are shown, values are their paths in gs
#   y = "count"  gives a histogram
draw_plot <- function(gs, file, parent, x, y, populations, scales, max_dots = 20000) {
  gh <- gs[[file]]
  channels <- setdiff(c(x, y), "count")
  cells <- flowCore::exprs(flowWorkspace::gh_pop_get_data(gh, parent))[, channels, drop = FALSE]
  sx <- scale_of(scales, x)
  dots <- data.frame(x = to_axis(cells[, x], sx))
  tx <- axis_ticks(sx)
  p <- ggplot2::ggplot() +
    ggplot2::scale_x_continuous(breaks = tx$at, labels = tx$label, limits = c(0, 1), expand = c(0, 0)) +
    ggplot2::coord_cartesian(clip = "off") +
    ggplot2::theme_bw(base_size = 11) +
    ggplot2::theme(panel.grid = ggplot2::element_blank(), aspect.ratio = 1,
                   plot.margin = ggplot2::margin(8, 14, 8, 8)) +
    ggplot2::labs(title = tools::file_path_sans_ext(file), x = sx$label)
  if (y == "count") {
    inside <- dots$x[dots$x >= 0 & dots$x <= 1]
    h <- graphics::hist(inside, breaks = seq(0, 1, length.out = 129), plot = FALSE)
    bars <- data.frame(x = h$mids, y = h$counts / max(h$counts, 1) * 0.95)
    p <- p + ggplot2::geom_area(data = bars, ggplot2::aes(x, y), fill = "#DEE7FB", colour = "#1D5BD6") +
      ggplot2::scale_y_continuous(breaks = NULL, limits = c(0, 1), expand = c(0, 0)) +
      ggplot2::labs(y = "Number of cells")
  } else {
    sy <- scale_of(scales, y)
    ty <- axis_ticks(sy)
    dots$y <- to_axis(cells[, y], sy)
    dots <- dots[dots$x >= 0 & dots$x <= 1 & dots$y >= 0 & dots$y <= 1, ]
    if (nrow(dots) > max_dots) dots <- dots[round(seq(1, nrow(dots), length.out = max_dots)), ]
    p <- p + ggplot2::geom_point(data = dots, ggplot2::aes(x, y), colour = "#1D5BD6", alpha = 0.4,
                                 size = 0.5, stroke = 0) +
      ggplot2::scale_y_continuous(breaks = ty$at, labels = ty$label, limits = c(0, 1), expand = c(0, 0)) +
      ggplot2::labs(y = sy$label)
  }
  total <- nrow(cells)
  for (name in names(populations)) {
    path <- populations[[name]]
    outline <- gate_outline(flowWorkspace::gh_pop_get_gate(gh, path), x, y, scales)
    count <- flowWorkspace::gh_pop_get_count(gh, path)
    text <- paste0(name, if (total) sprintf(" %.1f %%", 100 * count / total))
    # At the top of the gate, on the side with more room.
    right <- mean(range(outline$x)) > 0.5
    label <- data.frame(x = if (right) max(outline$x) - 0.015 else min(outline$x) + 0.015,
                        y = max(outline$y) - 0.015, text = text)
    p <- p + ggplot2::geom_polygon(data = outline, ggplot2::aes(x, y), fill = NA, colour = "#0E192D",
                                   linewidth = 0.6) +
      ggplot2::geom_label(data = label, ggplot2::aes(x, y, label = text), hjust = as.numeric(right),
                          vjust = 1, size = 3, linewidth = 0, colour = "#0E192D",
                          fill = ggplot2::alpha("white", 0.75))
  }
  p
}
