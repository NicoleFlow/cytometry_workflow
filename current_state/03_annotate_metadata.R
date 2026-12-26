# Step 3: Annotate metadata
# By hand: the pattern of the file names, and anything the name does not contain.
# Files that are named differently come out as NA.

metadata <- metadata |>
  mutate(case  = str_extract(name, "(?<=Case )\\d+"),
         panel = str_extract(name, "\\w+(?= Tube)"),
         group = NA_character_)          # <- type your own annotation here

rownames(metadata) <- metadata$name      # pData() needs row names that match sampleNames()
pData(gs) <- metadata[sampleNames(gs), ]
print(pData(gs)[, names(metadata)])
