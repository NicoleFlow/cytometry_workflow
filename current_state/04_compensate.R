# Step 4: Apply the compensation stored in each file
# By hand: the slot name ($SPILLOVER here, SPILL in other instruments' files).
# Taking the matrix of file 1 for all files is shorter and gives no warning, but is
# wrong when detector gains changed between runs. So this uses one matrix per file.

if (!exists("comp")) {
  comp <- lapply(sampleNames(gs), function(sn)
    spillover(gs_cyto_data(gs)[[sn]])$`$SPILLOVER`)
  names(comp) <- sampleNames(gs)
}
stopifnot("A file has no $SPILLOVER matrix" = !any(sapply(comp, is.null)))

compensate(gs, comp)      # changes gs in place: running it twice compensates twice

# do the files share one matrix?
print(sapply(comp, function(m) isTRUE(all.equal(m, comp[[1]]))))
