test_that("files are described from their own keywords", {
  loaded <- load_files(synthetic)
  expect_equal(loaded$markers$marker[1:3], c("CD19", "CD45", "Kappa"))
  expect_equal(unique(loaded$markers$laser), c("Violet", "Blue", "Red"))
  expect_equal(c(loaded$fsc, loaded$ssc), c("FSC-A", "SSC-A"))
  expect_true(all(loaded$stored))
  expect_equal(dim(loaded$matrices[[1]]), c(10, 10))
  # The matrices differ because the second file was "measured" with other gains.
  expect_false(isTRUE(all.equal(loaded$matrices[[1]], loaded$matrices[[2]])))

  keywords <- list_keywords(loaded)
  value <- function(id) Filter(function(k) k$id == id, keywords)[[1]]$values
  expect_equal(unname(value("name:Case")), c("1", "2"))
  expect_equal(unname(value("name:Panel")), c("B", "B"))
  expect_equal(unname(value("$DATE")), c("01-Jan-2026", "15-Jan-2026"))
})

test_that("a name part is found once", {
  parts <- name_parts(c("Donor_12 CD4.fcs", "Donor_7 CD8.fcs"))
  expect_equal(vapply(parts, `[[`, "", "label"), c("Donor", "CD"))
  expect_length(name_parts(c("a.fcs", "b c.fcs")), 0)
  expect_equal(vapply(name_parts(c("blood.fcs", "marrow.fcs")), `[[`, "", "label"), "Name part 1")
})

test_that("problems are explained", {
  other <- tempfile(fileext = ".lmd"); writeLines("x", other)
  expect_error(load_files(other), "reads FCS files")
  broken <- tempfile(fileext = ".fcs"); writeLines("not an fcs file", broken)
  expect_error(load_files(broken), "not a valid FCS file")
  few <- file.path(tempdir(), "few.fcs")
  ff <- flowCore::read.FCS(synthetic[1], transformation = FALSE)
  suppressWarnings(flowCore::write.FCS(ff[, 1:10], few))
  expect_error(load_files(c(synthetic[1], few)), "same channels")
})

test_that("one file without a matrix can be used", {
  ff <- flowCore::read.FCS(synthetic[1], transformation = FALSE)
  flowCore::keyword(ff)[["$SPILLOVER"]] <- NULL
  path <- file.path(tempdir(), "Plain 3.fcs")
  suppressWarnings(flowCore::write.FCS(ff, path))
  loaded <- load_files(path)
  expect_false(loaded$stored)
  expect_equal(unname(loaded$matrices[[1]]), diag(10))
  gs <- compensated_gating_set(loaded)
  expect_equal(unname(file_events(gs, "Plain 3.fcs", "root", "FL1-A")[, 1]),
               unname(flowCore::exprs(ff)[, "FL1-A"]), tolerance = 1e-5)
})

test_that("added files keep their names and are not loaded twice", {
  uploads <- file.path(tempdir(), c("0.fcs", "1.fcs")); file.copy(synthetic, uploads, overwrite = TRUE)
  first <- name_uploads(uploads[1], "Tube.fcs", NULL)
  expect_equal(basename(first), "Tube.fcs")
  expect_length(name_uploads(uploads[1], "Tube.fcs", first), 0)
  # The same name from another folder is another sample.
  second <- name_uploads(uploads, c("Tube.fcs", "Tube.fcs"), first)
  expect_equal(basename(second), "Tube (2).fcs")
  expect_equal(load_files(c(first, second))$files, c("Tube.fcs", "Tube (2).fcs"))
})

test_that("added files get their stored matrix, open files keep theirs", {
  one <- load_files(synthetic[2]); both <- load_files(synthetic)
  changed <- one$matrices; changed[[1]][1, 2] <- 0.123
  kept <- keep_matrices(both, one, changed)
  expect_equal(names(kept), names(both$matrices))
  expect_equal(kept[[1]], both$matrices[[1]])
  expect_equal(kept[[2]], changed[[1]])
})

test_that("only the channels the app uses have to be the same", {
  folder <- tempdir()
  two <- flowCore::read.FCS(synthetic[2], transformation = FALSE, truncate_max_range = FALSE)
  save <- function(ff, name) { p <- file.path(folder, name); suppressWarnings(flowCore::write.FCS(ff, p)); p }
  no_time <- save(two[, rev(setdiff(flowCore::colnames(two), "Time"))], "no time.fcs")
  loaded <- load_files(c(synthetic[1], no_time))
  expect_false("Time" %in% flowCore::colnames(loaded$cs))
  expect_equal(loaded$notice, "")
  expect_equal(nrow(loaded$markers), 10)
  full <- load_files(synthetic)
  a <- flowCore::exprs(loaded$cs[[2]]); b <- flowCore::exprs(full$cs[[2]])
  expect_equal(a[, "FL9-A"], b[, "FL9-A"], tolerance = 1e-6)
  expect_equal(unname(loaded$matrices[[2]]), unname(full$matrices[[2]]), tolerance = 1e-6)

  fewer <- save(two[, !grepl("^FL3-", flowCore::colnames(two))], "fewer.fcs")
  expect_error(load_files(c(synthetic[1], fewer)), "fewer.fcs differs from .*: it has no FL3-A")
  expect_error(load_files(c(fewer, synthetic[1])), "only it has FL3-A")
})

test_that("other markers on the same channels are reported, another spelling is not", {
  described <- list(a = data.frame(channel = c("FL1-A", "FL2-A"), marker = c("CD19", "HLA-DR")),
                    b = data.frame(channel = c("FL2-A", "FL1-A"), marker = c("HLA DR", "cd19")),
                    c = data.frame(channel = c("FL1-A", "FL2-A"), marker = c("CD19", "CD3")))
  markers <- described$a
  expect_equal(marker_differences(described[1:2], markers), "")
  expect_match(marker_differences(described, markers), "c: CD3 instead of HLA-DR", fixed = TRUE)
})

test_that("a file with one event does not stop the app", {
  two <- flowCore::read.FCS(synthetic[2], transformation = FALSE, truncate_max_range = FALSE)
  path <- file.path(tempdir(), "one.fcs"); suppressWarnings(flowCore::write.FCS(two[1, ], path))
  loaded <- load_files(path); gs <- compensated_gating_set(loaded)
  corners <- suggest_cells(gs, "FSC-A", "SSC-A", scatter_limits(gs, "FSC-A", "SSC-A"))
  expect_true(all(is.finite(corners)))
  expect_equal(nrow(corners), 4)
})
