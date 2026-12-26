# Step 7: Define positive and negative
# By hand: checking every cut, and typing a search range where the cut is wrong.
# The cuts are on the transformed scale: after a scale change they are worthless
# and this step has to be run again.

# Without a search range, five of ten markers get a wrong cut in at least one Beckman
# file, with no warning. Example: CD38 in case 2 is called 100 % positive.
# Where a file has no gap at all, the cut lands on the edge of the range.
gate_ranges <- list(                  # <- typed by hand after looking at the plots
  `FL9-A`  = c(0.45, 0.52),           # CD19: three peaks. The middle one is granulocytes (high SSC-A)
  `FL10-A` = c(0.40, 0.65),           # CD45
  `FL3-A`  = c(0.32, 0.50),           # CD10
  `FL5-A`  = c(0.45, 0.60),           # CD200
  `FL7-A`  = c(0.30, 0.50))           # CD38

cuts <- lapply(sampleNames(gs), function(sn) {
  fr <- cytoframe_to_flowFrame(gh_pop_get_data(gs[[sn]], "Cells"))
  lapply(panel$channel, function(ch) {
    g <- openCyto::gate_mindensity(fr, ch, gate_range = gate_ranges[[ch]])
    data.frame(name = sn, channel = ch, cut = g@min[[1]],
               percent_positive = round(100 * mean(exprs(fr)[, ch] >= g@min[[1]]), 1))
  }) |> bind_rows()
}) |> bind_rows()

print(cuts |> left_join(panel[, c("channel", "marker")], by = "channel"))
plot_markers(gs, "07_positive_negative.png", "Red line: lowest point between two peaks (openCyto mindensity)",
             type = "histogram", cuts = cuts)
