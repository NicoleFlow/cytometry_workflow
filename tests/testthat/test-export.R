test_that("file names for plots are valid and stay different", {
  expect_equal(safe_file_name('50% a/b "c": <d>?.png'), "50_ a_b _c__ _d__.png")
  long <- strrep("x", 200)
  expect_equal(nchar(shorten(long, 80)), 80)
  expect_false(shorten(long, 80, 1) == shorten(long, 80, 2))
  expect_equal(shorten("short", 80, 1), "short")
})

test_that("two annotation columns with the same name are both kept", {
  now <- list(loaded = list(files = c("a.fcs", "b.fcs")), matrices = NULL, corners = NULL)
  column <- function(name, ...) list(name = name, values = list(...))
  state <- read_state(list(annotation = list(column("Case", "1", "2"), column("Case", "x", ""), column("file", "y", "z"))), now)
  expect_equal(names(state$annotation), c("file", "Case", "Case 1", "file 1"))
  expect_equal(state$annotation$Case, c("1", "2"))
  expect_equal(state$annotation$file, c("a.fcs", "b.fcs"))
})

test_that("population names work as paths", {
  p <- function(id, name, parent = "Cells") list(id = id, name = name, parent = parent)
  names <- population_names(list(p("1", "T/NK"), p("2", "T/NK"), p("3", " "), p("4", "T/NK", "1")))
  expect_equal(unname(names), c("Cells", "T_NK", "T_NK 1", "No name", "T_NK"))
})
