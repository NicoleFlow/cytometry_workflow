# Test cases

The browser cases use the app the way a user does: they click, type, drag and save files. The R cases
check the calculations. How to run them is in the header of [browser.js](browser.js) and [run.R](run.R).

## In the browser

### Step 1: load files

| Case | Expected |
|---|---|
| F-01 | Steps 2 to 6 stay closed until files are loaded |
| F-02 | The synthetic files load with one click |
| F-03 | Your own files replace the synthetic ones |
| F-04 | A file chosen later is added to the open ones |
| F-05 | A single file can be removed and added again |
| F-06 | "Remove all" goes back to the start |
| F-07 | Several files can be chosen at once |
| F-08 | Every step shows all five files |
| F-09 | Several files can be dropped, and dropped files are added |
| F-10 | A file that is open is not loaded twice |
| F-11 | Another sample with the same file name gets a number |
| F-12 | A file that can't be used is explained, and the open files stay |
| F-13 | A missing Time channel or another channel order is no problem |
| F-14 | Another marker on the same channel is pointed out |
| F-15 | Capital letters and special characters in file names work |
| F-16 | A file with one event, or without a matrix, can be used |
| F-17 | With more than 100,000 events the plots use a sample and the counts use all |
| F-18 | What was set before stays when a file is added |

### Step 1: keywords and annotation

| Case | Expected |
|---|---|
| A-01 | No keyword is imported until it is ticked |
| A-02 | A ticked keyword becomes a column with one value per file |
| A-03 | The column goes away when the keyword is unticked |
| A-04 | The table says whether a keyword differs between the files |
| A-05 | Technical keywords are hidden at first and can be searched |
| A-06 | Your own columns can be named, filled in and removed |
| A-07 | The annotation is in the exported table and script |

### Step 2: cells

| Case | Expected |
|---|---|
| C-01 | A gate that leaves out debris is suggested |
| C-02 | The numbers during a drag are the ones R counts afterwards |
| C-03 | Swapped axes show the same gate and the same cells |
| C-04 | The gate moves in all files, also when it is dragged in the second |
| C-05 | A corner can be moved with the arrow keys |
| C-06 | "Back to the suggested gate" brings back the first gate |
| C-07 | All later steps count inside this gate |
| C-08 | A gate without any cells does not stop the app |
| C-09 | Dragging the end of an axis changes its maximum in all files, not the counts |
| C-10 | The maximum can be typed, moved with the arrow keys and set back |
| C-11 | Swapped axes keep their maximum |
| C-12 | A corner beyond the end of the axis stays where it is until it is dragged |

### Step 3: scales, positive and negative

| Case | Expected |
|---|---|
| S-01 | One plot per marker, ordered by laser line |
| S-02 | Histograms can be switched to dot plots with SSC-A |
| S-03 | Markers the app could not measure are named |
| S-04 | The automatic scale hides next to no cells and its limits enclose the cut |
| S-05 | Dragging the cofactor also moves the minimum, not the cut |
| S-06 | Dragging the minimum leaves the cofactor and unties the two |
| S-07 | Moving the cut changes the share of positive cells |
| S-08 | "Reset to automatic" brings back all three |
| S-09 | Numbers can be typed, and impossible ones are ignored |
| S-10 | The app warns when a setting misleads |
| S-11 | Handles can be moved with the arrow keys |
| S-12 | A scale can be copied to other markers |
| S-13 | Saving walks through all markers to check |
| S-14 | A scale set by hand stays when the cells gate changes |
| S-15 | The settings are in the exported table |
| S-16 | The SSC-A maximum can be changed on the dot plots and is used everywhere |

### Step 4: compensation

| Case | Expected |
|---|---|
| K-01 | The matrix stored in the file is shown and applied |
| K-02 | The right handle changes x into y and stays under the pointer |
| K-03 | The top handle changes y into x |
| K-04 | Other steps say that changes are not saved, and can discard them |
| K-05 | A saved matrix changes the counts, for this file only |
| K-06 | Two values, or the whole matrix, can be reset |
| K-07 | A click in the matrix plots that pair |
| K-08 | Choosing the same marker for both axes swaps them |
| K-09 | Impossible values are ignored |
| K-10 | Handles can be moved with the arrow keys |
| K-11 | The changed value is in the exported script |

### Step 5: gating hierarchy

| Case | Expected |
|---|---|
| P-01 | A tree for the panel is suggested, following the cuts |
| P-02 | Every gate type counts the same during a drag as R does afterwards |
| P-03 | Four quadrants together hold all cells of their parent |
| P-04 | Polygon corners can be added and removed |
| P-05 | A polygon keeps its cells when the scale changes |
| P-06 | Limits can be typed, and an empty limit is open |
| P-07 | "Start again from the cuts" goes back to the cut |
| P-08 | Untouched gates follow a new cut, changed gates stay |
| P-09 | Populations can be added, renamed, deleted and restored |
| P-10 | A missing or repeated name is pointed out |
| P-11 | A population can move to another parent, never into itself |
| P-12 | Deleting a population also deletes what is inside, and Undo restores all |
| P-13 | Channels can be changed, and swapped axes keep the cells |
| P-14 | A range can be drawn on a histogram |
| P-15 | A gate can differ between files, or be shared again |
| P-16 | A gate that ends beyond the maximum of SSC-A keeps its cells |
| P-17 | The last population can be deleted and a new one started |

### Step 6: plots and export

| Case | Expected |
|---|---|
| E-01 | One plot per gate and file |
| E-02 | The plots show the counts of the Populations step |
| E-03 | The zip file has every plot of every file and two tables |
| E-04 | A plot that is switched off is left out |
| E-05 | The script names all files and populations |
| E-06 | Population names with special characters and long names can be exported |
| E-07 | At the width of a phone no page is wider than the screen |

## In R

| File | Checks |
|---|---|
| test-export.R | File names for plots are valid and stay different |
| test-export.R | Two annotation columns with the same name are both kept |
| test-export.R | Population names work as paths |
| test-files.R | Files are described from their own keywords |
| test-files.R | A name part is found once |
| test-files.R | Problems are explained |
| test-files.R | One file without a matrix can be used |
| test-files.R | Added files keep their names and are not loaded twice |
| test-files.R | Added files get their stored matrix, open files keep theirs |
| test-files.R | Only the channels the app uses have to be the same |
| test-files.R | Other markers on the same channels are reported, another spelling is not |
| test-files.R | A file with one event does not stop the app |
| test-gating.R | Compensation matches flowCore and removes the simulated spillover |
| test-gating.R | A singular matrix is refused with an explanation |
| test-gating.R | The suggested gate removes debris and keeps cells |
| test-gating.R | Debris close to the cells is found by its darkness, lymphocytes are kept |
| test-gating.R | Counts match a direct calculation |
| test-gating.R | The exported script gives the same counts and plots as the app |
| test-scaling.R | Cofactor, minimum and cut follow the data |
| test-scaling.R | The axis hides at most 0.1 % of the cells of any file |
| test-scaling.R | Dim positive cells in one file do not widen the scale |
| test-scaling.R | What can't be measured is reported |
| test-scaling.R | A middle peak counts as background only with high side scatter |
| test-scaling.R | A marker is to be checked when the app could not decide by itself |
| test-scaling.R | Dim cells with high side scatter may only glow |
| test-scaling.R | Cells pushed below zero by the matrix are not taken for the negatives |
| test-scaling.R | Negatives can lie a little above zero |
| test-scaling.R | Positive cells close to zero are not taken for the negatives |
| test-scaling.R | Empty and constant channels do not stop the app |
| test-scaling.R | Axis positions can be reversed |

## By hand

These need a real desktop, so nobody has automated them:

| Case | Expected |
|---|---|
| H-01 | In the file dialog of macOS, hold Cmd to select several files. All of them load |
| H-02 | Drag several files from the Finder onto the page. All of them load |
| H-03 | The app in Safari, and in the viewers of VS Code and RStudio, loads one file after another |
| H-04 | Drag a cofactor, a spillover handle and a gate with the trackpad. The plot follows without delay |
