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
