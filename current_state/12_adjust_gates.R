# Step 12: Adjust gates
# By hand: drawing the gate again from scratch, or typing new numbers. An existing
# gate cannot be dragged.

print(gs_pop_get_stats(gs, "B cells", type = "count"))

if (draw_gates) {
  gs_gate_interactive(gs, filterId = "B cells", dims = list("FL9-A", "SSC-A"),
                      subset = "CD45+", regate = TRUE)
} else {
  # move the lower edge of the B cell gate, file by file
  shift <- 0.02                                                      # <- typed by hand
  new_gates <- lapply(setNames(nm = sampleNames(gs)), function(sn) {
    g <- gh_pop_get_gate(gs[[sn]], "B cells")
    g@min <- g@min + shift
    g
  })
  gs_pop_set_gate(gs, "B cells", new_gates)
  recompute(gs, "B cells")       # without this line the old counts stay, with no warning
}
print(gs_pop_get_stats(gs, "B cells", type = "count"))
