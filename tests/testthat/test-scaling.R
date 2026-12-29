negatives <- function(n, sd) rnorm(n, 0, sd)
bright <- function(n, at) at * exp(rnorm(n, 0, 0.3))
# side scatter without information
flat <- function(values) lapply(values, function(v) rep(1, length(v)))
decide <- function(values, side = flat(values)) {
  s <- auto_scale(values, 2^24)
  c(s, auto_cut(values, side, s))
}

test_that("cofactor, minimum and cut follow the data", {
  set.seed(1)
  for (sd in c(100, 500, 4000)) {
    s <- decide(list(c(negatives(5000, sd), bright(3000, 100 * sd))))
    expect_equal(s$sd, sd, tolerance = 0.1)
    expect_equal(s$cofactor, 2 * sd, tolerance = 0.15)
    expect_lt(s$min, -3 * sd)
    expect_equal(s$basis, "gap")
    expect_gt(s$cut, 3 * sd); expect_lt(s$cut, 50 * sd)
  }
})

test_that("the axis hides at most 0.1 % of the cells of any file", {
  set.seed(2)
  values <- list(negatives(20000, 300), c(negatives(20000, 900), -1e6))
  s <- auto_scale(values, 2^24)
  expect_true(all(vapply(values, function(v) mean(v < s$min), 0) <= 0.001))
  expect_gt(s$min, -1e5)                   # one extreme event does not set the axis
})

test_that("dim positive cells in one file do not widen the scale", {
  set.seed(3)
  s <- auto_scale(list(c(negatives(3000, 400), bright(5000, 3e5)), bright(8000, 5000) + 2000), 2^24)
  expect_equal(s$sd, 400, tolerance = 0.15)
})

test_that("what can't be measured is reported", {
  set.seed(4)
  only_bright <- decide(list(bright(5000, 1e5)))
  expect_true(is.na(only_bright$sd))
  expect_equal(only_bright$cofactor, 1000)
  expect_equal(only_bright$basis, "estimate")
  expect_equal(auto_scale(list(bright(5000, 1e5)), 2^18)$cofactor, 150)

  only_negative <- decide(list(negatives(5000, 500)))
  expect_equal(only_negative$basis, "estimate")
  expect_equal(only_negative$cut, 1500, tolerance = 0.2)

  # Dim cells in the second file fill the gap that the first file has.
  apart <- decide(list(c(negatives(500, 500), runif(3000, 0, 3000), bright(7000, 1e6)),
                       c(negatives(2000, 500), 6000 * exp(rnorm(8000, 0, 0.7)))))
  expect_gt(apart$cut, 1e4)
  expect_equal(apart$disagree, 2)
})

test_that("a middle peak counts as background only with high side scatter", {
  set.seed(5)
  values <- list(c(negatives(3000, 500), bright(3000, 8000), bright(4000, 3e5)))
  high <- list(rep(c(1, 5, 1), c(3000, 3000, 4000)))
  expect_lt(decide(values)$cut, 8000)
  with_side <- decide(values, high)
  expect_equal(with_side$basis, "background")
  expect_gt(with_side$cut, 12000)
})

test_that("a marker is to be checked when the app could not decide by itself", {
  sure <- list(sd = 100, basis = "gap", disagree = integer())
  expect_false(needs_check(sure))
  expect_true(needs_check(modifyList(sure, list(sd = NA_real_))))
  for (basis in c("estimate", "background", "glow")) expect_true(needs_check(modifyList(sure, list(basis = basis))))
  expect_true(needs_check(modifyList(sure, list(disagree = 2L))))
})

test_that("dim cells with high side scatter may only glow", {
  set.seed(6)
  high <- list(rep(c(1, 5), c(5000, 5000)))
  basis <- function(at, side) decide(list(c(negatives(5000, 500), bright(5000, at))), side)$basis
  expect_equal(basis(5000, high), "glow")
  expect_equal(basis(50000, high), "gap")           # too bright for a glow
  expect_equal(basis(5000, list(rep(1, 10000))), "gap")
})

test_that("cells pushed below zero by the matrix are not taken for the negatives", {
  set.seed(7)
  s <- decide(list(c(rnorm(800, -8000, 1500), negatives(6000, 500), bright(4000, 5e4))))
  expect_gt(s$cut, 1500); expect_lt(s$cut, 25000)
  expect_lt(s$sd, 1000)                             # the cells below zero spread by 1500
})

test_that("negatives can lie a little above zero", {
  set.seed(9)
  s <- decide(list(c(rnorm(6000, 2000, 500), bright(4000, 5e4))))
  expect_equal(s$sd, 500, tolerance = 0.15)
  expect_equal(s$basis, "gap")
})

test_that("positive cells close to zero are not taken for the negatives", {
  set.seed(8)
  s <- auto_scale(list(c(bright(5000, 1100), bright(5000, 5000))), 2^18)
  expect_true(is.na(s$sd))
})

test_that("empty and constant channels do not stop the app", {
  expect_true(is.na(decide(list(numeric()))$sd))
  expect_true(is.finite(decide(list(rep(0, 1000)))$cut))
  s <- decide(list(rep(5e4, 1000), numeric()))
  expect_lt(s$min, s$max)
})

test_that("axis positions can be reversed", {
  s <- list(cofactor = 700, min = -2000, max = 1e5)
  expect_equal(from_axis(to_axis(c(-500, 0, 3e4), s), s), c(-500, 0, 3e4))
  expect_equal(to_axis(c(-2000, 1e5), s), c(0, 1))
  expect_equal(to_axis(5, list(cofactor = NA, min = 0, max = 10)), 0.5)
})
