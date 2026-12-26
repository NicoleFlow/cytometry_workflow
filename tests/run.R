# Tests of the R functions. Run from the top folder: Rscript tests/run.R
library(testthat)
suppressPackageStartupMessages(library(flowWorkspace))
root <- normalizePath(".")
options(cytometry_app_folder = file.path(root, "app"))
for (f in list.files("app/R", "\\.R$", full.names = TRUE)) source(f)
synthetic <- list.files(file.path(root, "test_data"), "\\.fcs$", full.names = TRUE)
test_dir("tests/testthat", env = globalenv(), stop_on_failure = TRUE)
