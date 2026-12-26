# Step 11: Define the gating hierarchy
# By hand: the table, with exact channel names. "FL9-A" instead of "CD19" is easy to
# get wrong, and R does not notice if it is the wrong marker.

if (draw_gates) {
  GatingTable <- tribble(
    ~filterId,   ~dims,                    ~subset,
    "CD45+",     list("FL10-A", "SSC-A"),  "Cells",
    "B cells",   list("FL9-A", "SSC-A"),   "CD45+",
    "CD19-",     list("FL9-A", "SSC-A"),   "CD45+",
    "Kappa+",    list("FL1-A", "FL2-A"),   "B cells",
    "Lambda+",   list("FL1-A", "FL2-A"),   "B cells",
    "CD5+ B",    list("FL4-A", "FL9-A"),   "B cells",
    "T cells",   list("FL4-A", "FL9-A"),   "CD19-")
  gs_apply_gating_strategy(gs, gating_strategy = GatingTable)
} else {
  # same tree without drawing, from the cuts of step 7 (one cut per marker and file)
  GatingTable <- tribble(
    ~name,       ~parent,    ~above,    ~below,
    "CD45+",     "Cells",    "FL10-A",  NA,
    "B cells",   "CD45+",    "FL9-A",   NA,
    "CD19-",     "CD45+",    NA,        "FL9-A",
    "Kappa+",    "B cells",  "FL1-A",   "FL2-A",
    "Lambda+",   "B cells",  "FL2-A",   "FL1-A",
    "CD5+ B",    "B cells",  "FL4-A",   NA,
    "T cells",   "CD19-",    "FL4-A",   NA)
  for (i in seq_len(nrow(GatingTable))) {
    g <- GatingTable[i, ]
    gates <- lapply(setNames(nm = sampleNames(gs)), function(sn) {
      cut <- with(cuts[cuts$name == sn, ], setNames(cut, channel))
      limits <- list()
      if (!is.na(g$above)) limits[[g$above]] <- c(cut[[g$above]], Inf)
      if (!is.na(g$below)) limits[[g$below]] <- c(-Inf, cut[[g$below]])
      rectangleGate(filterId = g$name, .gate = limits)
    })
    gs_pop_add(gs, gates, parent = g$parent, name = g$name)
  }
  recompute(gs)
}
print(gs_get_pop_paths(gs))
print(gs_pop_get_stats(gs, type = "percent"))
