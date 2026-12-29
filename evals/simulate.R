# Simulated FCS files with a known answer for every cell. All numbers are invented.
#
# Each scenario changes one thing about the baseline, a normal blood sample measured on an instrument
# with a wide range. The shapes are kept simple on purpose: a wrong cut here has a cause that can be named.

dyes <- c("Kappa FITC", "Lambda PE", "CD10 ECD", "CD5 PC5.5", "CD200 PC7", "CD34 APC",
          "CD38 APC-A700", "CD20 APC-A750", "CD19 PB450", "CD45 KO525")
fluorescence <- paste0("FL", 1:10, "-A")

# Typical brightness of each population, 0 if it does not carry the marker.
#                    Kappa Lambda CD10 CD5  CD200 CD34 CD38 CD20 CD19 CD45   FSC    SSC
brightness <- rbind(
  t_cells      = c(0,    0,    0,   8e4, 0,    0,   1e4, 0,   0,   3e5,   5e5,   1e5),
  nk_cells     = c(0,    0,    0,   0,   0,    0,   3e4, 0,   0,   3e5,   5.5e5, 1.2e5),
  b_kappa      = c(6e4,  0,    0,   0,   2e4,  0,   1e4, 2e5, 5e4, 2.5e5, 5e5,   1e5),
  b_lambda     = c(0,    9e4,  0,   0,   2e4,  0,   1e4, 2e5, 5e4, 2.5e5, 5e5,   1e5),
  b_clone      = c(2e4,  0,    0,   3e4, 6e4,  0,   1e4, 4e4, 4e4, 2e5,   4.5e5, 0.9e5),
  precursors   = c(0,    0,    8e4, 0,   3e4,  3e4, 1e5, 0,   3e4, 5e4,   5e5,   1e5),
  monocytes    = c(0,    0,    0,   0,   0,    0,   4e4, 0,   0,   2e5,   8e5,   3e5),
  granulocytes = c(0,    0,    2e4, 0,   0,    0,   0,   0,   0,   7e4,   9e5,   7e5),
  debris       = c(0,    0,    0,   0,   0,    0,   0,   0,   0,   0,     1.2e5, 0.5e5))
colnames(brightness) <- c(fluorescence, "FSC-A", "SSC-A")

normal <- c(t_cells = 6000, nk_cells = 1500, b_kappa = 1200, b_lambda = 800, b_clone = 0,
            precursors = 0, monocytes = 1500, granulocytes = 8000, debris = 1500)
with_cells <- function(...) { n <- normal; new <- c(...); n[names(new)] <- new; n }

# spread        cell-to-cell variation (SD of the logarithm)
# noise         electronic noise, SD in the units of the file
# dim           factor on the brightness of all markers
# glow          brightness of granulocytes in every channel without the marker (autofluorescence)
# matrix_error  the stored matrix is wrong by up to this share per value
# debris_size   factor on the size of debris
# units         factor on all values and on the range of the instrument
baseline <- list(cells = normal, spread = 0.35, noise = 500, dim = 1, glow = 0, matrix_error = 0,
                 debris_size = 1, units = 1)
change <- function(...) utils::modifyList(baseline, list(...))
clone <- with_cells(t_cells = 3000, nk_cells = 500, b_kappa = 150, b_lambda = 100, b_clone = 12000,
                    granulocytes = 3000)
marrow <- with_cells(precursors = 1500, granulocytes = 9000)

# One entry per scenario, one list of settings per file. Files of a scenario are opened together.
scenarios <- list(
  "Baseline"                          = list(baseline),
  "Large B cell clone"                = list(change(cells = clone)),
  "Bone marrow with precursors"       = list(change(cells = marrow)),
  "No granulocytes"                   = list(change(cells = with_cells(granulocytes = 0))),
  "Rare B cells, 0.5 %"               = list(change(cells = with_cells(b_kappa = 60, b_lambda = 40))),
  "Few events, 2,000"                 = list(change(cells = round(normal / 10))),
  "Dim markers, a quarter"            = list(change(dim = 0.25)),
  "Very dim markers, a tenth"         = list(change(dim = 0.1)),
  "Wide spread between cells"         = list(change(spread = 0.8)),
  "Noise three times higher"          = list(change(noise = 1500)),
  "Glowing granulocytes"              = list(change(glow = 4000)),
  "Matrix wrong by up to 20 %"        = list(change(matrix_error = 0.2)),
  "Much debris close to the cells"    = list(change(cells = with_cells(debris = 10000), debris_size = 1.8)),
  "Instrument with 18-bit range"      = list(change(units = 1 / 64)),
  "Normal and clone together"         = list(baseline, change(cells = clone)),
  "Bright and dim file together"      = list(baseline, change(dim = 0.25)),
  # Added after the rules had been changed for the scenarios above, to see whether they hold elsewhere.
  "18-bit range, more noise"          = list(change(units = 1 / 64, noise = 3800)),
  "Weak glow"                         = list(change(glow = 2000)),
  "Strong glow"                       = list(change(glow = 10000)),
  "Glow with rare B cells"            = list(change(glow = 4000, cells = with_cells(b_kappa = 60, b_lambda = 40))),
  "Bone marrow, half as bright"       = list(change(cells = marrow, dim = 0.5)),
  "Bone marrow with glow"             = list(change(cells = marrow, glow = 3000)),
  "Bone marrow with glow, 18-bit"     = list(change(cells = marrow, glow = 4000, units = 1 / 64)),
  "Clone with much debris"            = list(change(cells = replace(clone, "debris", 8000), debris_size = 1.6)),
  "Larger debris"                     = list(change(cells = with_cells(debris = 6000), debris_size = 2.2)),
  "Mostly lymphocytes"                = list(change(cells = with_cells(granulocytes = 1500, debris = 500))),
  "Few lymphocytes"                   = list(change(cells = with_cells(t_cells = 900, nk_cells = 200, b_kappa = 150,
                                                                       b_lambda = 100, granulocytes = 14000))),
  "Matrix wrong by up to 35 %"        = list(change(matrix_error = 0.35)),
  "Clone, matrix wrong by up to 20 %" = list(change(cells = clone, matrix_error = 0.2)),
  "Clone, wide spread and more noise" = list(change(cells = clone, spread = 0.6, noise = 1000)))

# Writes one file. Returns the truth: population of every event, which markers it carries, and which
# channels are dark (no marker and no glow).
simulate_file <- function(path, settings, spill) {
  population <- sample(rep(names(settings$cells), settings$cells))
  n <- length(population)
  typical <- brightness[population, fluorescence]
  carries <- typical > 0
  vary <- function(v, sd) v * exp(stats::rnorm(length(v), 0, sd))
  dye <- vary(typical * settings$dim, settings$spread)
  glowing <- population == "granulocytes" & !carries
  dye[glowing] <- vary(rep(settings$glow, sum(glowing)), 0.35)
  light <- dye %*% spill
  # Counting noise grows with the signal, electronic noise does not.
  area <- light + stats::rnorm(length(light), 0, sqrt(25 * pmax(light, 0) + settings$noise^2))

  size <- brightness[population, c("FSC-A", "SSC-A")]
  size[population == "debris", ] <- size[population == "debris", ] * settings$debris_size
  events <- cbind(vary(size[, 1], 0.12), vary(size[, 2], 0.18), area) * settings$units
  dimnames(events) <- list(NULL, c("FSC-A", "SSC-A", fluorescence))
  off <- row(spill) != col(spill)
  stored <- spill
  stored[off] <- spill[off] * stats::runif(sum(off), 1 - settings$matrix_error, 1 + settings$matrix_error)

  ff <- flowCore::flowFrame(events)
  p <- flowCore::pData(flowCore::parameters(ff))
  p$desc <- c("FSC-A", "SSC-A", paste0(dyes, "-A"))
  p$range <- 2^24 * settings$units; p$minRange <- 0; p$maxRange <- p$range
  flowCore::pData(flowCore::parameters(ff)) <- p
  flowCore::keyword(ff)[["$SPILLOVER"]] <- stored
  suppressWarnings(flowCore::write.FCS(ff, path))
  list(population = population, carries = carries, dark = !carries & !(glowing & settings$glow > 0))
}
