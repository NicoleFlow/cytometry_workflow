# Step 1: Load files
# By hand: the folder path. All files must have the same channels.

library(flowCore)
library(flowWorkspace)
library(ggcyto)
library(openCyto)
library(flowGate)
library(dplyr)
library(tidyr)
library(stringr)

if (!exists("fcs_folder")) fcs_folder <- "FCS"      # <- folder with your FCS files
if (!exists("draw_gates")) draw_gates <- FALSE      # TRUE: draw gates with the mouse (flowGate)
if (!exists("plot_folder")) plot_folder <- "plots"
dir.create(plot_folder, showWarnings = FALSE, recursive = TRUE)

fcs_files <- list.files(fcs_folder, "\\.fcs$", full.names = TRUE)
stopifnot("No FCS files in fcs_folder" = length(fcs_files) > 0)

# keep raw values: no transformation, no cutting of bright events
cs <- load_cytoset_from_fcs(fcs_files, transformation = FALSE, truncate_max_range = FALSE)
gs <- GatingSet(cs)

print(gs)
print(colnames(gs))
print(markernames(gs))
