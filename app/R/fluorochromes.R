# Which laser usually excites which fluorochrome.
# Used only when a file has no $PnL (wavelength) keyword. Matching ignores case,
# spaces, dots, underscores and hyphens, and the longest name wins, so
# "APC-A750" is not mistaken for "APC".
fluorochrome_lasers <- list(
  UV = c("BUV395", "BUV496", "BUV563", "BUV615", "BUV661", "BUV737", "BUV805",
         "DAPI", "Hoechst"),
  Violet = c("BV421", "BV480", "BV510", "BV570", "BV605", "BV650", "BV711",
             "BV750", "BV785", "BV786", "PB450", "Pacific Blue", "PacBlue",
             "Pacific Orange", "KO525", "KrO", "Krome Orange", "V450", "V500",
             "eFluor 450", "eFluor 506", "SNv428", "SNv605", "SNv786",
             "Violet610", "Violet660", "Violet780", "VioBlue", "VioGreen",
             "Super Bright 436", "Super Bright 600", "Super Bright 702"),
  Blue = c("FITC", "Alexa Fluor 488", "AF488", "A488", "GFP", "EGFP", "BB515", "BB700",
           "CFSE", "PerCP", "PerCP-Cy5.5", "PerCP-Vio700", "PerCP-eFluor 710",
           "PE", "ECD", "PE-CF594", "PE-Texas Red", "PE-Dazzle 594", "PC5", "PC5.5",
           "PE-Cy5", "PE-Cy5.5", "PC7", "PE-Cy7", "PE-Vio770", "7-AAD", "PI",
           "Propidium iodide", "VioBright 515"),
  Red = c("APC", "Alexa Fluor 647", "AF647", "A647", "Alexa Fluor 700", "AF700", "A700",
          "APC-A700", "APC-AF700", "APC-R700", "APC-Alexa Fluor 700", "APC-A750",
          "APC-AF750", "APC-Alexa Fluor 750", "APC-H7", "APC-Cy7", "APC-Fire 750",
          "APC-Fire 810", "APC-Vio770", "APC-eFluor 780", "Cy5", "eFluor 660")
)

laser_order <- c("UV", "Violet", "Blue", "Yellow-Green", "Red", "Infrared", "Unknown")

normalise_name <- function(x) gsub("[^a-z0-9]", "", tolower(x))

fluorochrome_table <- local({
  d <- data.frame(name = unlist(fluorochrome_lasers, use.names = FALSE),
                  laser = rep(names(fluorochrome_lasers), lengths(fluorochrome_lasers)))
  d$key <- normalise_name(d$name)
  d[order(-nchar(d$key)), ]
})

# Find the fluorochrome named in a channel label. Whole words only: "PI" must
# not match inside "Kappi", and "PE" must not match "PEcam".
find_fluorochrome <- function(label) {
  words <- strsplit(trimws(label), "[ _/]+")[[1]]
  words <- words[nzchar(words)]
  if (!length(words)) return(NULL)
  best <- NULL
  for (from in seq_along(words)) for (to in from:min(length(words), from + 3L)) {
    key <- normalise_name(paste(words[from:to], collapse = ""))
    hit <- match(key, fluorochrome_table$key)
    if (!is.na(hit) && (is.null(best) || nchar(key) > nchar(best$key)))
      best <- list(key = key, name = paste(words[from:to], collapse = " "),
                   laser = fluorochrome_table$laser[hit],
                   rest = paste(words[-(from:to)], collapse = " "))
  }
  best
}

wavelength_to_laser <- function(nm) {
  cut_points <- c(0, 385, 440, 520, 600, 700, Inf)
  names <- c("UV", "Violet", "Blue", "Yellow-Green", "Red", "Infrared")
  if (is.na(nm) || nm <= 0) "Unknown" else names[findInterval(nm, cut_points)]
}
