# Writes FCS files with the oddities the app has to cope with, made from the synthetic files.
#   Rscript tests/make_test_cases.R folder
suppressPackageStartupMessages(library(flowCore))
out <- commandArgs(TRUE)[1]
dir.create(out, showWarnings = FALSE, recursive = TRUE)
synthetic <- list.files("test_data", "\\.fcs$", full.names = TRUE)
one <- read.FCS(synthetic[1], transformation = FALSE, truncate_max_range = FALSE)
two <- read.FCS(synthetic[2], transformation = FALSE, truncate_max_range = FALSE)
save <- function(ff, name) invisible(suppressWarnings(write.FCS(ff, file.path(out, name))))
without <- function(ff, pattern) ff[, !grepl(pattern, colnames(ff))]

for (i in 1:5) file.copy(synthetic[2 - i %% 2], file.path(out, sprintf("Tube %d.fcs", i)), overwrite = TRUE)
file.copy(synthetic[1], file.path(out, "CAPITALS.FCS"), overwrite = TRUE)
file.copy(synthetic[1], file.path(out, "100% it's \"odd\" & (long), #1.fcs"), overwrite = TRUE)
file.copy(synthetic[1], file.path(out, "wrong type.lmd"), overwrite = TRUE)
dir.create(file.path(out, "other folder"), showWarnings = FALSE)      # another sample, the same name
file.copy(synthetic[2], file.path(out, "other folder", "Tube 1.fcs"), overwrite = TRUE)

save(without(two, "^Time$"), "no time.fcs")
save(two[, rev(colnames(two))], "other order.fcs")
save(without(two, "^FL3-"), "missing channel.fcs")
save(without(two, "^SSC-"), "no side scatter.fcs")
save(two[1, ], "one event.fcs")
set.seed(1)
many <- two
exprs(many) <- exprs(two)[sample(nrow(two), 150000, TRUE), ]
save(many, "150000 events.fcs")
plain <- one
keyword(plain)[["$SPILLOVER"]] <- NULL
save(plain, "no matrix.fcs")
panel <- two
name <- parameters(panel)
at <- which(colnames(panel) == "FL3-A")
pData(name)$desc[at] <- "CD99 ECD-A"
parameters(panel) <- name
keyword(panel)[[paste0("$P", at, "S")]] <- "CD99 ECD-A"
save(panel, "other panel.fcs")

writeLines("this is text", file.path(out, "broken.fcs"))
bytes <- readBin(synthetic[1], "raw", 200000)
writeBin(bytes, file.path(out, "cut off.fcs"))
