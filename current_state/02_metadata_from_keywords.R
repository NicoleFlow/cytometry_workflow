# Step 2: Pull metadata from FCS keywords
# By hand: the keyword names. They differ between instruments, so you first have
# to print them all and look: names(keyword(gs_cyto_data(gs)[[1]]))

wanted <- c(date = "$DATE", start = "$BTIM", cytometer = "$CYT", serial = "$CYTSN",
            tube = "TBNM", events = "$TOT")

metadata <- lapply(sampleNames(gs), function(sn) {
  k <- keyword(gs_cyto_data(gs)[[sn]])
  values <- lapply(wanted, function(w) if (is.null(k[[w]])) NA else trimws(k[[w]]))
  data.frame(name = sn, values)
}) |> bind_rows() |>
  mutate(events = as.integer(events))

print(metadata)
