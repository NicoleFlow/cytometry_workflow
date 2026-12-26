# Step 5: Gate cells on FSC-A vs SSC-A
# By hand: axis limits, and the gate itself (drawn, or typed as corner points).
# One gate is used for all files.

swap_axes  <- FALSE                                          # TRUE: SSC-A on the x-axis
cell_axes  <- if (swap_axes) c("SSC-A", "FSC-A") else c("FSC-A", "SSC-A")
cell_limits <- list(`FSC-A` = c(0, 1.5e6), `SSC-A` = c(0, 1.5e6))   # <- typed by hand

if (draw_gates) {
  gs_gate_interactive(gs, filterId = "Cells", dims = as.list(cell_axes))
} else {
  corners <- cbind(`FSC-A` = c(2.2e5, 1.4e6, 1.4e6, 2.2e5),        # <- typed by hand
                   `SSC-A` = c(0,     0,     1.4e6, 1.4e6))
  gs_pop_add(gs, polygonGate(filterId = "Cells", .gate = corners), parent = "root")
  recompute(gs)
}

p <- ggcyto(gs, aes(x = !!rlang::sym(cell_axes[1]), y = !!rlang::sym(cell_axes[2])), subset = "root") +
  geom_hex(bins = 7000) +      # so many because a few extreme events stretch the grid
  geom_gate("Cells") + geom_stats() +
  ggcyto_par_set(limits = list(x = cell_limits[[cell_axes[1]]], y = cell_limits[[cell_axes[2]]])) +
  theme_bw()
ggsave(file.path(plot_folder, "05_cells.png"), p, width = 10, height = 5, dpi = 150)
