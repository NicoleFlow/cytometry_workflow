loaded <- load_files(synthetic)
gs <- compensated_gating_set(loaded)
set_cells(gs, cbind(c(2.2e5, 1.4e6, 1.4e6, 2.2e5), c(0, 0, 1.4e6, 1.4e6)), "FSC-A", "SSC-A")
both <- function(gate) list(gate, gate)
rect <- function(id, parent, x, y, gx = c(NA, NA), gy = c(NA, NA), name = id)
  list(id = id, name = name, parent = parent, type = "rect", x = x, y = y, gates = both(list(x = gx, y = gy)))
polygon <- list(id = "clone", name = "Clone / kappa", parent = "b", type = "poly", x = "FL1-A", y = "FL4-A",
                gates = both(list(points = cbind(c(4000, 2e5, 3e5, 6000), c(3000, 2000, 2e5, 3e5)), cofactor = c(1300, 900))))
populations <- list(polygon,                                  # listed before its parent on purpose
                    rect("b", "Cells", "FL9-A", "SSC-A", c(4500, NA)),
                    rect("open", "Cells", "FL9-A", "count"),
                    rect("t", "Cells", "FL4-A", "FL9-A", c(4000, NA), c(NA, 4500)))

test_that("compensation matches flowCore and removes the simulated spillover", {
  ff <- flowCore::read.FCS(synthetic[1], transformation = FALSE, truncate_max_range = FALSE)
  expected <- flowCore::exprs(flowCore::compensate(ff, flowCore::spillover(ff)$`$SPILLOVER`))
  mine <- file_events(gs, loaded$files[1], "root", loaded$detectors)
  expect_equal(unname(mine), unname(expected[, loaded$detectors]), tolerance = 1e-4)
})

test_that("a singular matrix is refused with an explanation", {
  m <- loaded$matrices
  m[[2]][] <- 1
  expect_error(compensated_gating_set(loaded, m), "Synthetic Case 2")
})

test_that("the suggested gate removes debris and keeps cells", {
  limits <- scatter_limits(gs, "FSC-A", "SSC-A")
  g <- suggest_cells(gs, "FSC-A", "SSC-A", limits)
  expect_gt(g[1, "x"], 1.6e5); expect_lt(g[1, "x"], 3.2e5)     # debris is at 1.2e5, cells from 4.5e5
})

test_that("debris close to the cells is found by its darkness, lymphocytes are kept", {
  set.seed(1)
  size <- c(rnorm(9000, 2.2e5, 2.5e4), rnorm(5000, 5e5, 4e4), rnorm(6000, 9e5, 7e4))
  m <- cbind(`FSC-A` = size, `SSC-A` = size / 5,
             `FL1-A` = c(rnorm(9000, 0, 500), rnorm(5000, 3e5, 3e4), rnorm(6000, 7e4, 7e3)))
  small <- flowWorkspace::GatingSet(flowWorkspace::flowSet_to_cytoset(flowCore::flowSet(a = flowCore::flowFrame(m))))
  g <- suggest_cells(small, "FSC-A", "SSC-A", scatter_limits(small, "FSC-A", "SSC-A"), "FL1-A")
  expect_gt(g[1, "x"], 2.7e5); expect_lt(g[1, "x"], 4.2e5)
})

test_that("counts match a direct calculation", {
  counts <- apply_populations(gs, populations)
  again <- apply_populations(gs, populations)
  expect_equal(counts, again)
  for (f in loaded$files) {
    m <- file_events(gs, f, "Cells", c("SSC-A", loaded$markers$channel))
    b <- m[, "FL9-A"] >= 4500
    expect_equal(counts[["Cells", f]], nrow(m))
    expect_equal(counts[["open", f]], nrow(m))
    expect_equal(counts[["b", f]], sum(b))
    expect_equal(counts[["t", f]], sum(m[, "FL4-A"] >= 4000 & !b))
    # The polygon, tested on the arcsinh axes it was drawn on.
    p <- polygon$gates[[1]]$points
    inside <- flowCore::filter(
      flowCore::flowFrame(cbind(a = asinh(m[b, "FL1-A"] / 1300), b = asinh(m[b, "FL4-A"] / 900))),
      flowCore::polygonGate(.gate = cbind(a = asinh(p[, 1] / 1300), b = asinh(p[, 2] / 900))))
    expect_lte(abs(counts[["clone", f]] - sum(inside@subSet)), 1)
  }
  expect_gt(counts[["clone", loaded$files[2]]], 5000)        # the simulated clone is in the second file
})

test_that("the exported script gives the same counts and plots as the app", {
  matrices <- loaded$matrices
  matrices[[2]]["FL1-A", "FL2-A"] <- 0.25
  changed <- compensated_gating_set(loaded, matrices)
  corners <- cbind(x = c(2.2e5, 1.4e6, 1.4e6, 2.2e5), y = c(0, 0, 1.4e6, 1.4e6))
  set_cells(changed, corners, "FSC-A", "SSC-A")
  own <- populations
  own[[2]]$gates[[2]]$x[1] <- 6000                           # one gate that differs per file
  own <- c(own, list(rect("split", "Cells", "FL1-A", "FL2-A", c(5000, NA), c(NA, 6000), 'a "quoted" name')))
  scales <- rbind(data.frame(channel = c("FSC-A", "SSC-A"), label = c("FSC-A", "SSC-A"), cofactor = NA,
                             min = 0, max = 1.4e6, cut = NA),
                  data.frame(channel = loaded$markers$channel, label = loaded$markers$marker, cofactor = 1200,
                             min = -3000, max = 1e6, cut = 4500))
  state <- list(annotation = data.frame(file = loaded$files, Case = c("1", "2"), check.names = FALSE),
                matrices = matrices, cells = corners, scales = scales, populations = own,
                plots = list(list(parent = "root", x = "FSC-A", y = "SSC-A", populations = "Cells"),
                             list(parent = "b", x = "FL1-A", y = "FL4-A", populations = "clone"),
                             list(parent = "Cells", x = "FL9-A", y = "count", populations = "open")))
  counts <- apply_populations(changed, own)

  folder <- tempfile("script"); dir.create(file.path(folder, "FCS"), recursive = TRUE)
  file.copy(synthetic, file.path(folder, "FCS"))
  writeLines(analysis_script(loaded, state), file.path(folder, "analysis.R"))
  old <- setwd(folder); on.exit(setwd(old))
  output <- system2(file.path(R.home("bin"), "Rscript"), "analysis.R", stdout = TRUE, stderr = TRUE)
  expect_null(attr(output, "status"), info = paste(output, collapse = "\n"))
  expect_length(list.files("plots", "png$"), 6)
  table <- read.csv("plots/counts.csv")
  paths <- population_paths(own)
  for (f in loaded$files) for (id in c("Cells", vapply(own, `[[`, "", "id")))
    expect_equal(table$count[table$sample == f & table$pop == paths[[id]]], counts[[id, f]], info = paste(f, id))
  setwd(old)

  zip_file <- export_plots(changed, state)
  inside <- utils::unzip(zip_file, list = TRUE)$Name
  expect_equal(sum(grepl("png$", inside)), 6)
  expect_true(all(c("populations.csv", "scales.csv") %in% inside))
  exported <- population_table(changed, state)
  expect_equal(exported$cells[exported$file == loaded$files[2] & exported$population == "Clone _ kappa"],
               counts[["clone", loaded$files[2]]])
  expect_equal(unique(exported$Case), c("1", "2"))
})
