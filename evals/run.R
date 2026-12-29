# Scores the automatic decisions of the app on simulated files. See evals/README.md.
# Run from the top folder: Rscript evals/run.R
#   REPEATS   files per scenario, each with other random numbers (default 3)
#   CORES     processes at the same time (default: all but one)
suppressPackageStartupMessages(library(flowWorkspace))
for (f in list.files("app/R", "\\.R$", full.names = TRUE)) source(f)
for (f in c("simulate.R", "score.R", "report.R")) source(file.path("evals", f))

repeats <- as.integer(Sys.getenv("REPEATS", "3"))
cores <- as.integer(Sys.getenv("CORES", max(1, parallel::detectCores() - 1)))
spill <- stored_matrix(load_cytoframe_from_fcs("test_data/Synthetic Case 1 B Tube.fcs"))[fluorescence, fluorescence]

runs <- expand.grid(seed = seq_len(repeats), scenario = names(scenarios), stringsAsFactors = FALSE)
results <- parallel::mclapply(seq_len(nrow(runs)), function(i) {
  scored <- evaluate(scenarios[[runs$scenario[i]]], spill, 1000 * match(runs$scenario[i], names(scenarios)) + runs$seed[i])
  lapply(scored, function(d) if (!is.null(d)) cbind(scenario = runs$scenario[i], seed = runs$seed[i], d))
}, mc.cores = cores, mc.preschedule = FALSE)
failed <- vapply(results, inherits, TRUE, "try-error")
if (any(failed)) stop("Failed: ", paste(unique(runs$scenario[failed]), collapse = ", "), "\n", results[[which(failed)[1]]])

together <- function(part) do.call(rbind, lapply(results, `[[`, part))
if (nzchar(Sys.getenv("KEEP"))) saveRDS(lapply(c("cuts", "gate", "populations"), together), Sys.getenv("KEEP"))
report(together("cuts"), together("gate"), together("populations"), together("shapes"))
