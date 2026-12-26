# Step 1: load files, describe their channels, list their keywords.

# Loads FCS files that belong together. Returns what the app needs about them:
#   cs         the raw events, as a cytoset
#   files      file names
#   markers    one row per marker, in laser order
#   detectors  channels of the compensation matrix that affect a marker
#   matrices   one compensation matrix per file, as stored in the file
#   stored     which files have a matrix
#   fsc, ssc   scatter channels
#   notice     what the user should know about the files, or ""
load_files <- function(paths) {
  bad <- !grepl("\\.fcs$", paths, ignore.case = TRUE)
  if (any(bad)) stop("The app reads FCS files. It can't read ",
                     paste(basename(paths[bad]), collapse = ", "), ".", call. = FALSE)
  for (path in paths) {
    if (!isTRUE(tryCatch(flowCore::isFCSfile(path)[[1]], error = function(e) FALSE)))
      stop(basename(path), " is not a valid FCS file.", call. = FALSE)
  }
  # Raw values: no transformation, and no cutting of bright events.
  frames <- lapply(paths, function(path) tryCatch(
    flowWorkspace::load_cytoframe_from_fcs(path, transformation = FALSE, truncate_max_range = FALSE),
    error = function(e) stop(basename(path), " could not be read. ",
                             gsub(path, basename(path), conditionMessage(e), fixed = TRUE), call. = FALSE)))
  names(frames) <- basename(paths)
  empty <- vapply(frames, nrow, 0) == 0
  if (any(empty)) stop(paste(names(frames)[empty], collapse = ", "), " has no events.", call. = FALSE)
  described <- lapply(frames, describe_channels)
  check_same_channels(described)
  stored <- lapply(frames, stored_matrix)
  # Channels that are not in every file, such as Time, are not needed.
  common <- Reduce(intersect, lapply(frames, flowCore::colnames))
  frames <- lapply(frames, function(cf) if (ncol(cf) > length(common)) cf[, common] else cf)
  cs <- flowWorkspace::cytoset(frames)

  channels <- described[[1]][described[[1]]$channel %in% common, ]
  markers <- marker_channels(channels)
  # One range for all markers. Some software writes the highest value of each channel as its
  # range, so a single dim channel says little about the instrument.
  markers$range <- max(markers$range)
  detectors <- intersect(coupled_channels(markers$channel, stored), common)
  extra <- setdiff(detectors, markers$channel)
  list(cs = cs, files = names(frames), markers = markers, detectors = detectors,
       detector_names = c(markers$marker, channels$marker[match(extra, channels$channel)]),
       stored = !vapply(stored, is.null, TRUE),
       matrices = lapply(stored, restrict_matrix, detectors),
       fsc = scatter_channel(channels, "fsc"), ssc = scatter_channel(channels, "ssc"),
       notice = marker_differences(described, markers))
}

# Files are compared on the same axes, so they need the same scatter and marker channels.
check_same_channels <- function(described) {
  used <- lapply(names(described), function(file) {
    d <- described[[file]]
    c(marker_channels(d)$channel, scatter_channel(d, "fsc", file), scatter_channel(d, "ssc", file))
  })
  if (length(used[[1]]) == 2) stop("The files have no fluorescence channels.", call. = FALSE)
  for (i in seq_along(used)[-1]) {
    extra <- setdiff(used[[i]], used[[1]]); missing <- setdiff(used[[1]], used[[i]])
    if (!length(extra) && !length(missing)) next
    stop("Load files with the same channels together. ", names(described)[i], " differs from ", names(described)[1], ": ",
         paste(c(if (length(missing)) paste("it has no", paste(missing, collapse = ", ")),
                 if (length(extra)) paste("only it has", paste(extra, collapse = ", "))), collapse = ", and "),
         ".", call. = FALSE)
  }
}

# The app names a channel after the marker in the first file. Says where other files disagree, for
# example when tubes with different panels are loaded together.
marker_differences <- function(described, markers) {
  first <- names(described)[1]
  parts <- unlist(lapply(names(described)[-1], function(file) {
    here <- described[[file]]$marker[match(markers$channel, described[[file]]$channel)]
    other <- which(normalise_name(here) != normalise_name(markers$marker))
    if (length(other)) paste0(file, ": ", paste0(here[other], " instead of ", markers$marker[other], collapse = ", "))
  }))
  if (!length(parts)) return("")
  paste0("The app uses the marker names of ", first, ". On the same channels, other files have other markers. ",
         paste(parts, collapse = ". "), ".")
}

# Shiny renames uploads. This copies them to a new folder under their own names and returns the
# paths. A file that is already open is left out. A different file with a name that is taken gets
# a number.
name_uploads <- function(uploads, names, open = character()) {
  folder <- tempfile("upload"); dir.create(folder)
  names <- basename(names); open <- as.character(open)
  known <- paste(basename(open), tools::md5sum(open))
  out <- character()
  for (i in seq_along(uploads)) {
    id <- paste(names[i], tools::md5sum(uploads[i]))
    if (id %in% known) next
    known <- c(known, id)
    stem <- tools::file_path_sans_ext(names[i]); end <- substring(names[i], nchar(stem) + 1)
    name <- names[i]; k <- 2
    while (name %in% basename(c(open, out))) { name <- paste0(stem, " (", k, ")", end); k <- k + 1 }
    path <- file.path(folder, name)
    if (!file.copy(uploads[i], path)) stop(names[i], " could not be copied.", call. = FALSE)
    out <- c(out, path)
  }
  out
}

# --- Channels --------------------------------------------------------------

describe_channels <- function(cf) {
  p <- flowCore::pData(flowCore::parameters(cf))
  channel_table(as.character(p$name), as.character(p$desc), flowCore::keyword(cf))
}

# One row per channel: marker, fluorochrome, laser, and whether to show it.
channel_table <- function(name, desc, keywords = list()) {
  desc <- trimws(desc); desc[is.na(desc)] <- ""
  upper <- toupper(name)
  measure <- ifelse(grepl("(-W|WIDTH)$", upper), "width",
             ifelse(grepl("(-H|HEIGHT|PEAK)( LIN| LOG)?$", upper), "height", "area"))
  type <- ifelse(grepl("^TIME", upper), "time",
          ifelse(grepl("^(FSC|FS)([- ]|$)", upper), "fsc",
          ifelse(grepl("^(SSC|SS)([- ]|$)", upper), "ssc", "marker")))
  strip <- function(x) trimws(sub("(-[AHW]|[- ](INT|PEAK|TOF)( LIN| LOG)?)$", "", x,
                                  ignore.case = TRUE))
  one <- function(i) {
    label <- strip(desc[i]); base <- strip(name[i])
    dye <- find_fluorochrome(label)
    marker <- if (is.null(dye)) label else dye$rest
    if (is.null(dye)) dye <- find_fluorochrome(base)
    # $PnL holds the excitation wavelength, but many instruments leave it out.
    wavelength <- first_number(keywords[[paste0("$P", i, "L")]])
    laser <- if (!is.na(wavelength)) wavelength_to_laser(wavelength)
             else if (!is.null(dye)) dye$laser else "Unknown"
    if (!nzchar(marker)) marker <- if (is.null(dye)) base else dye$name
    top <- first_number(keywords[[paste0("$P", i, "R")]])
    data.frame(channel = name[i], marker = marker,
               fluorochrome = if (is.null(dye) || dye$name == marker) "" else dye$name,
               laser = laser, range = if (is.na(top)) 262144 else top)
  }
  out <- do.call(rbind, lapply(seq_along(name), one))
  out$type <- type
  out$measure <- measure
  scatter <- type != "marker"
  out$marker[scatter] <- name[scatter]
  # Many instruments store every marker twice, as area and height. Show the area.
  base <- strip(name)
  out$shown <- measure == "area" | (measure == "height" & !base %in% base[measure == "area"])
  # Two channels with the same marker name: add the channel to tell them apart.
  use <- which(!scatter & out$shown)
  twice <- use[out$marker[use] %in% out$marker[use][duplicated(out$marker[use])]]
  out$marker[twice] <- paste(out$marker[twice], out$channel[twice])
  out
}

first_number <- function(x) {
  if (is.null(x)) return(NA_real_)
  suppressWarnings(as.numeric(strsplit(as.character(x)[1], ",")[[1]][1]))
}

# Marker channels to show, ordered by laser line, then by detector.
marker_channels <- function(channels) {
  d <- channels[channels$type == "marker" & channels$shown, ]
  d <- d[order(match(d$laser, laser_order), seq_len(nrow(d))), ]
  rownames(d) <- NULL
  d
}

scatter_channel <- function(channels, type, file = "The file") {
  d <- channels[channels$type == type, ]
  if (!nrow(d)) stop(file, " has no ", toupper(type), " channel.", call. = FALSE)
  d$channel[order(match(d$measure, c("area", "height", "width")))][1]
}

# --- Keywords --------------------------------------------------------------

common_keywords <- c("$DATE" = "Date", "$BTIM" = "Start time", "TBNM" = "Tube name",
                     "TUBE NAME" = "Tube name", "$SRC" = "Source", "SAMPLE ID" = "Sample ID",
                     "$SMNO" = "Specimen number", "EXPERIMENT NAME" = "Experiment",
                     "$CYT" = "Instrument", "$CYTSN" = "Serial number", "$OP" = "Operator")

# Everything a user could import as annotation, one entry per keyword with one value per
# file. Nothing is chosen here. technical marks the keywords the app hides at first.
list_keywords <- function(loaded) {
  all <- lapply(loaded$files, function(f) flowCore::keyword(loaded$cs[[f]]))
  ids <- unique(unlist(lapply(all, names)))
  # Leave out channel settings, byte offsets and what flowCore adds.
  ids <- ids[!grepl("^\\$?P\\d+|^\\$(BEGIN|END)|^\\$NEXTDATA|SPILL|COMP|^flowCore|^FCSversion|^GUID|^FILENAME|^transformation", ids)]
  value <- function(k, id) {
    v <- k[[id]]
    if (is.null(v) || length(v) != 1) "" else trimws(as.character(v))
  }
  entry <- function(id) {
    values <- vapply(all, value, "", id = id)
    known <- id %in% names(common_keywords)
    if (id %in% c("$TOT", "$PAR")) values <- sub("^0+(?=\\d)", "", values, perl = TRUE)
    list(id = id, label = if (known) common_keywords[[id]] else id,
         origin = if (known) id else "", values = values, technical = !known)
  }
  entries <- lapply(ids, entry)
  entries <- Filter(function(e) any(nzchar(e$values)) && all(nchar(e$values) <= 80), entries)
  rank <- vapply(entries, function(e) match(e$id, names(common_keywords), 1000L), 0L)
  c(name_parts(loaded$files), entries[order(rank)])
}

# Values hidden in the file names: "Case 1 B Tube" gives Case = 1 and Panel = B.
name_parts <- function(files) {
  base <- tools::file_path_sans_ext(files)
  out <- list()
  add <- function(label, values)
    out[[length(out) + 1]] <<- list(id = paste0("name:", label), label = label,
                                    origin = "from the file name", values = values, technical = FALSE)
  words <- regmatches(base, gregexpr("[A-Za-z]+[ _-]?\\d+", base))
  split <- lapply(words, function(w) stats::setNames(sub("^[A-Za-z]+[ _-]?", "", w), sub("[ _-]?\\d+$", "", w)))
  for (label in Reduce(intersect, lapply(split, names)))
    if (nchar(label) > 1) add(label, vapply(split, function(s) s[[label]], ""))
  panel <- regmatches(base, regexpr("[A-Za-z0-9]+(?=[ _-](Tube|Panel))", base, perl = TRUE))
  if (length(panel) == length(base)) add("Panel", panel)
  # Other parts that differ between the files, when all names have the same number of parts.
  parts <- strsplit(base, "[ _-]+")
  if (length(files) > 1 && length(unique(lengths(parts))) == 1) {
    m <- do.call(rbind, parts)
    known <- lapply(out, `[[`, "values")
    for (i in seq_len(ncol(m))) {
      new <- !any(vapply(known, function(v) all(endsWith(m[, i], v)), TRUE))
      if (length(unique(m[, i])) > 1 && new) add(paste("Name part", i), m[, i])
    }
  }
  out
}
