# User flow and wireframes

The design of the app, drawn before building it. The app does the first pass, and the user checks what it flags. Six pages cover the 13 steps of the R workflow.

All plots show synthetic data, simulated from invented numbers.

## User flow

![The six pages of the app, with what the app does and what the user does on each](images/user-flow.png)

Adjusting scales takes the most effort in the R scripts, because every change means running earlier steps again. In the app, a scale changes only the drawing. Cuts and gates are stored in the units of the data, so they stay valid.

![Adjusting a scale: the app measures and checks every marker, and the user adjusts the flagged ones](images/user-flow-scale.png)

## Wireframes

### 1 Files

The app lists the keywords of the loaded FCS files. The user ticks the ones to import as annotation and can add their own columns.

![Files page with a table of keywords and the resulting annotation](images/1-files.png)

### 2 Cells

The compensation stored in each file is already applied. The app suggests a gate on FSC-A and SSC-A, and the axes can be swapped.

![Cells page with a gate on FSC-A and SSC-A in two files](images/2-cells.png)

### 3 Scales

Every marker gets its own arcsinh cofactor, minimum and positive cut, measured on the negative cells. All files share one scale per marker, so they can be compared. The app flags markers it could not measure.

![Overview of ten markers, three of them flagged](images/3a-scales-overview.png)

The user drags the cofactor or the minimum on the x-axis. The minimum follows the cofactor unless that is switched off.

![One marker in two files with handles for cofactor, minimum and cut](images/3b-scales-one-marker.png)

### 4 Compensation

The handle on the right axis changes the spillover from x into y, and the handle at the top changes y into x. The full matrix is beside the plot, and clicking a value plots that pair. Each file has its own matrix.

![Compensation page with a dot plot, two handles and the full matrix](images/4-compensation.png)

### 5 Populations

Each population is one gate inside another population. The user chooses the parent, the channels and the gate type (range, rectangle, polygon or quadrants), then drags the gate. A gate can be shared by all files or set per file.

![Populations page with the gating hierarchy and a rectangle gate in two files](images/5-populations.png)

### 6 Plots

One plot per gate and file, drawn with the saved scales. The user can export the plots and an R script.

![Plots page with four gate plots per file](images/6-plots.png)
