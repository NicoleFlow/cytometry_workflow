# Cytometry workflow app. Start it from the top folder of the repository:
#   shiny::runApp("app")
#
# R does the analysis: it loads and compensates the files, measures the scales, gates, counts and
# exports. The page in www/ draws the plots, so that they can follow the mouse. The browser sends
# requests with an action and its data, and R answers with messages.

library(shiny)

options(shiny.maxRequestSize = 2 * 1024^3)       # uploads of up to 2 GB
options(cytometry_app_folder = normalizePath("."))

# Events sent to the browser for drawing. Counts always use all events.
max_events_per_file <- 100000
max_events <- 1e6

ui <- htmlTemplate("index.html",
                   files = fileInput("files", NULL, multiple = TRUE, accept = ".fcs"))

server <- function(input, output, session) {
  now <- new.env()                       # the open analysis: paths, example, loaded, gs, corners,
                                         # suggested, matrices
  tell <- function(type, ...) session$sendCustomMessage(type, list(...))
  # Runs code and shows the user what went wrong instead of ending the app.
  attempt <- function(code) tryCatch(code, error = function(e) {
    message("Problem: ", conditionMessage(e))
    tell("problem", text = conditionMessage(e))
  })
  # Downloads for the page: a private address for this session.
  offer <- function(name, content, type) {
    session$registerDataObj(name, content, function(data, request)
      httpResponse(200, type, data, headers = list("Cache-Control" = "no-store")))
  }

  measure <- function() {
    channels <- c(now$loaded$ssc, now$loaded$markers$channel)
    auto_scales(cells_per_file(now$gs, channels), now$loaded$markers, now$loaded$ssc)
  }
  cell_counts <- function() as.list(unname(count_populations(now$gs)["Cells", ]))

  # Opens a set of files. keep: files were added or removed, so the matrices and the cells gate the
  # user changed stay. Nothing changes if one of the files can't be used.
  open_files <- function(paths, keep = FALSE, example = FALSE) {
    loaded <- load_files(paths)
    matrices <- if (keep) keep_matrices(loaded, now$loaded, now$matrices) else loaded$matrices
    gs <- compensated_gating_set(loaded, matrices)
    limits <- scatter_limits(gs, loaded$fsc, loaded$ssc)
    suggested <- suggest_cells(gs, loaded$fsc, loaded$ssc, limits, loaded$markers$channel)
    adjusted <- keep && !isTRUE(all.equal(now$corners, now$suggested, check.attributes = FALSE))
    corners <- if (adjusted) now$corners else suggested
    set_cells(gs, corners, loaded$fsc, loaded$ssc)
    now$paths <- paths; now$example <- example; now$suggested <- suggested
    now$loaded <- loaded; now$gs <- gs; now$corners <- corners; now$matrices <- matrices

    limit <- min(max_events_per_file, floor(max_events / length(loaded$files)))
    events <- lapply(loaded$files, function(f) events_to_draw(loaded, f, limit))
    totals <- count_populations(gs)["root", ]
    tell("session", keep = keep, example = example, notice = loaded$notice,
         events = offer("events", unlist(lapply(events, `[[`, "bytes")), "application/octet-stream"),
         files = lapply(seq_along(loaded$files), function(i) list(
           name = loaded$files[i], total = totals[[i]], shown = events[[i]]$shown,
           stored = loaded$stored[[i]])),
         markers = lapply(seq_len(nrow(loaded$markers)), function(i)
           as.list(loaded$markers[i, c("channel", "marker", "fluorochrome", "laser")])),
         detectors = as.list(loaded$detectors), detector_names = as.list(loaded$detector_names),
         matrices = lapply(loaded$matrices, matrix_rows) |> unname(),
         applied = lapply(matrices, matrix_rows) |> unname(),
         keywords = lapply(list_keywords(loaded), function(k) {
           k$values <- as.list(unname(k$values)); k
         }),
         fsc = loaded$fsc, ssc = loaded$ssc, limits = as.list(unname(limits)),
         cells = matrix_rows(corners), suggested = matrix_rows(suggested), adjusted = adjusted,
         scales = scales_message(measure()))
  }

  observeEvent(input$files, attempt({
    # New files join the ones that are open. Only the synthetic files make room for them.
    before <- if (!isTRUE(now$example)) now$paths
    added <- name_uploads(input$files$datapath, input$files$name, before)
    if (!length(added)) stop(if (nrow(input$files) > 1) "These files are" else paste(input$files$name, "is"),
                             " already loaded.")
    open_files(c(before, added), keep = length(before) > 0)
  }))

  observeEvent(input$request, {
    request <- jsonlite::fromJSON(input$request, simplifyVector = FALSE)
    data <- request$data
    attempt(switch(request$action,
      example = {
        paths <- list.files(file.path("..", "test_data"), "\\.fcs$", full.names = TRUE)
        if (!length(paths)) stop("The folder test_data with the synthetic files is missing.")
        open_files(paths, example = TRUE)
      },
      remove = {
        left <- now$paths[!basename(now$paths) %in% unlist(data$files)]
        if (length(left)) open_files(left, keep = TRUE, example = now$example)
        else {
          rm(list = ls(now), envir = now)
          tell("closed")
        }
      },
      cells = {
        now$corners <- rows_matrix(data$corners)
        set_cells(now$gs, now$corners, now$loaded$fsc, now$loaded$ssc)
        tell("cells", number = request$number, counts = cell_counts(), scales = scales_message(measure()))
      },
      matrices = {
        matrices <- lapply(data$matrices, read_matrix, detectors = now$loaded$detectors)
        gs <- compensated_gating_set(now$loaded, matrices)
        set_cells(gs, now$corners, now$loaded$fsc, now$loaded$ssc)
        now$gs <- gs; now$matrices <- matrices
        tell("saved", scales = scales_message(measure()), cells = cell_counts())
      },
      populations = {
        counts <- apply_populations(now$gs, lapply(data$populations, read_population))
        tell("counts", number = request$number,
             counts = lapply(split(counts, rownames(counts)), as.list))
      },
      plots = {
        state <- read_state(data, now)
        apply_populations(now$gs, state$populations)
        path <- export_plots(now$gs, state)
        url <- offer("plots", readBin(path, "raw", file.size(path)), "application/zip")
        tell("download", url = url, name = "cytometry plots.zip")
      },
      script = {
        code <- paste(enc2utf8(analysis_script(now$loaded, read_state(data, now))), collapse = "\n")
        url <- offer("script", charToRaw(paste0(code, "\n")), "text/plain")
        tell("download", url = url, name = "cytometry analysis.R")
      }))
  })
}

shinyApp(ui, server)
