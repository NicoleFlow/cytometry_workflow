# Creates the two synthetic test files in this folder.
# Run from the top folder of the repository: Rscript test_data/make_test_files.R
#
# Everything here is invented: population sizes, intensities, noise and spillover
# are round numbers chosen from general knowledge of a B-cell panel. No value was
# taken from, or fitted to, a real measurement. Not for biological conclusions.

library(flowCore)

dyes <- c("Kappa FITC", "Lambda PE", "CD10 ECD", "CD5 PC5.5", "CD200 PC7", "CD34 APC",
          "CD38 APC-A700", "CD20 APC-A750", "CD19 PB450", "CD45 KO525")
fl <- paste0("FL", 1:10)

# Typical brightness of each population (0 = negative), before spillover.
#                      Kappa  Lambda CD10  CD5   CD200 CD34  CD38  CD20  CD19  CD45   FSC   SSC
populations <- rbind(
  "T cells"        = c(0,     0,     0,    8e4,  1e3,  0,    6e3,  0,    0,    3e5,   5e5,  1e5),
  "NK cells"       = c(0,     0,     0,    0,    0,    0,    2e4,  0,    0,    3e5,   5.5e5,1.2e5),
  "B kappa"        = c(6e4,   0,     0,    0,    1e4,  0,    5e3,  2e5,  4e4,  2.5e5, 5e5,  1e5),
  "B lambda"       = c(0,     9e4,   0,    0,    1e4,  0,    5e3,  2e5,  4e4,  2.5e5, 5e5,  1e5),
  "B clone"        = c(2e4,   0,     0,    3e4,  5e4,  0,    3e3,  3e4,  3e4,  2e5,   4.5e5,0.9e5),
  "B precursors"   = c(0,     0,     5e4,  0,    3e4,  2e4,  9e4,  3e3,  2e4,  4e4,   5e5,  1e5),
  "Monocytes"      = c(1e3,   1e3,   0,    0,    0,    0,    3e4,  0,    0,    2e5,   8e5,  3e5),
  "Granulocytes"   = c(0,     0,     1e4,  0,    0,    0,    8e3,  0,    0,    6e4,   9e5,  7e5),
  "Debris"         = c(0,     0,     0,    0,    0,    0,    0,    0,    0,    3e3,   1.2e5,0.5e5))
colnames(populations) <- c(fl, "FSC", "SSC")

# Case 1: mostly normal cells. Case 2: a kappa clone that carries CD5.
sizes <- list(
  "Synthetic Case 1 B Tube.fcs" = c(9000, 1500, 1800, 1200, 0, 100, 1200, 4000, 1200),
  "Synthetic Case 2 B Tube.fcs" = c(3000, 500, 200, 150, 13000, 50, 500, 1600, 1000))

spill <- diag(10); dimnames(spill) <- list(fl, fl)
leak <- function(from, into, value) spill[cbind(from, into)] <<- value
leak("FL1", c("FL2", "FL3", "FL4"), c(0.20, 0.06, 0.01))
leak("FL2", c("FL1", "FL3", "FL4", "FL5"), c(0.01, 0.30, 0.05, 0.01))
leak("FL3", c("FL2", "FL4", "FL5"), c(0.05, 0.25, 0.02))
leak("FL4", c("FL5", "FL6", "FL7"), c(0.15, 0.01, 0.04))
leak("FL5", c("FL4", "FL8"), c(0.01, 0.05))
leak("FL6", c("FL4", "FL7", "FL8"), c(0.01, 0.30, 0.08))
leak("FL7", c("FL5", "FL6", "FL8"), c(0.03, 0.02, 0.25))
leak("FL8", c("FL5", "FL7"), c(0.04, 0.03))
leak("FL9", "FL10", 0.08)
leak("FL10", c("FL1", "FL2", "FL9"), c(0.03, 0.02, 0.02))

# Detector gain relative to case 1. Changed gains change the matrix, as in real runs.
gains <- list(rep(1, 10), c(1, 1, 1, 1, 1, 0.9, 0.95, 1, 1, 1.1))

make_file <- function(i) {
  n <- sizes[[i]]
  pop <- rep(seq_along(n), n)
  total <- length(pop)
  # biological spread: log-normal around the typical brightness
  dye <- sapply(fl, function(f) populations[pop, f] * exp(rnorm(total, 0, 0.35)))
  gain <- gains[[i]]
  matrix_i <- sweep(sweep(spill, 2, gain, "*"), 1, gain, "/")
  light <- sweep(dye, 2, gain, "*") %*% matrix_i
  # counting noise grows with the signal, electronic noise does not. Compensation
  # turns both into events below zero.
  area <- light + rnorm(length(light), 0, sqrt(25 * light)) + rnorm(length(light), 0, 500)
  scatter <- function(what, spread) populations[pop, what] * exp(rnorm(total, 0, spread))
  fsc <- scatter("FSC", 0.12); ssc <- scatter("SSC", 0.18)
  near <- function(x) x * rnorm(length(x), 0.9, 0.03)      # height is close to area

  events <- cbind(near(fsc), fsc, near(ssc), ssc)
  names_out <- c("FSC-H", "FSC-A", "SSC-H", "SSC-A"); desc <- names_out
  for (k in 1:10) {
    events <- cbind(events, near(area[, k]), area[, k])
    names_out <- c(names_out, paste0(fl[k], c("-H", "-A")))
    desc <- c(desc, paste0(dyes[k], c("-H", "-A")))
  }
  events <- cbind(events, seq_len(total) * 50)
  names_out <- c(names_out, "Time"); desc <- c(desc, "Time")
  events <- events[sample(total), ]
  events[, ncol(events)] <- sort(events[, ncol(events)])
  dimnames(events) <- list(NULL, names_out)

  ff <- flowFrame(events)
  p <- pData(parameters(ff))
  p$desc <- desc; p$range <- 16777215; p$minRange <- 0; p$maxRange <- 16777215
  pData(parameters(ff)) <- p
  both <- kronecker(diag(2), matrix_i)                   # heights first, then areas
  colnames(both) <- c(paste0(fl, "-H"), paste0(fl, "-A"))
  keyword(ff)[["$SPILLOVER"]] <- both
  keyword(ff)[["$CYT"]] <- "SYNTHETIC"
  keyword(ff)[["$CYTSN"]] <- "none"
  keyword(ff)[["$DATE"]] <- c("01-Jan-2026", "15-Jan-2026")[i]
  keyword(ff)[["$BTIM"]] <- "10:00:00"
  keyword(ff)[["TBNM"]] <- "Synthetic B Tube"
  keyword(ff)[["$COM"]] <- "SYNTHETIC DATA - simulated events, not a measurement"
  write.FCS(ff, file.path("test_data", names(sizes)[i]))
}

set.seed(2026)
for (i in seq_along(sizes)) make_file(i)
