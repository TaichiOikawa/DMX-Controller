# DMX Controller User Manual

DMX Controller lets you control lighting fixture DMX channels with faders and play lighting changes for each performance manually or in sync with audio. It supports one universe (512 channels) and can output via Art-Net or USB-DMX. Because it uses individual faders, it is best suited to small-scale setups that do not use moving-head fixtures.

[日本語版はこちら](./manual.md)

## 1. Installation and Screen Overview

To install the Windows version, run `DMX Controller Setup <version>.exe`, then launch DMX Controller.

![Screen before a Show is loaded. The project and Shows are on the left, Actions are in the center, and the faders and output monitor are at the bottom](manual-images/overview.jpg)

| Screen Area                          | What You Can Do                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------- |
| **Project / Show** on the left       | Create or open projects, and create or load Shows                                                 |
| Top row                              | Switch between `EDIT` and `SHOW`, check for unsaved changes and USB-DMX status, and open Settings |
| **BLACKOUT** and **GM** at the top   | Temporarily set all channels to 0, or adjust the overall output                                   |
| **CUE** / **Timeline** in the center | After loading a Show, control lighting progression or set times to synchronize with audio         |
| **Action**                           | Recall channel settings used repeatedly, such as work lights                                      |
| Fader banks                          | Switch between banks of 32 channels and set each DMX value from 0 to 255                          |
| **Output Monitor** at the bottom     | Check the output values for all 512 channels, including the effects of GM and BLACKOUT            |

Drag the panel dividers to resize them. Double-click a divider, or select **View → Reset Panel Sizes to Default**, to restore the original layout.

### EDIT and SHOW Modes

Click **EDIT** or **SHOW** at the top of the screen to switch modes. The selected mode is highlighted: EDIT in blue and SHOW in orange.

| Mode     | When to Use It                                                                                                                                                                      | What Happens When You Move a Fader                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **EDIT** | Create or adjust CUEs, GROUPs, Actions, and the Timeline. You can test them with **GO** or **Play** on the Timeline.                                                                | Values are written to the selected CUE or the Action being edited. If nothing is selected for editing, you can preview the lighting with the faders. |
| **SHOW** | Play CUEs or the Timeline during a performance. Editing operations such as adding CUEs or changing GO points are locked; **NOW / NEXT** and automatic GROUP playback are available. | When a Show is loaded, the fader temporarily overrides the current output. Clear the override with **×** below the fader or **RELEASE All**.         |

Save changes to CUEs and the Timeline before switching to **SHOW** for a performance. If output to lighting fixtures is enabled, previews in EDIT mode are also sent to the fixtures.

## 2. Connecting Lighting Fixtures

Open **Settings → Connection** in the top-right corner. Art-Net and USB-DMX are disabled by default. Before enabling output, check the fixtures’ DMX start addresses and operating modes. The fader channel numbers correspond to the DMX channel numbers received by the fixtures.

![Connection tab in Settings. Art-Net is at the top and USB-DMX below; each can be enabled with the checkbox on the right](manual-images/connection.jpg)

### Output via Art-Net

1. Connect the PC and Art-Net node to a network where they can communicate.
2. Enable **ART-NET** and enter the **Destination IP**, **Universe**, **Net**, and **Subnet** to match your equipment. The default IP, `127.0.0.1`, sends to the same PC. For an external node, enter that node’s IP address.
3. Move a fader and check the Output Monitor and the receiving device. Art-Net uses UDP port 6454. **Measured** is the frequency of the app’s internal output loop.

### Output via USB-DMX

1. Connect a supported interface to a USB port on the PC.
2. Under **USB-DMX**, select either **Open DMX USB (FTDI)** or **Pico W (USB Serial)** from **Output Destination**, then select the corresponding device port under **Port**. If the port does not appear, click **Refresh**. A ★ marks a likely device candidate.
3. Enable USB-DMX and check that the status shows **Transmitting**. If you are using a Pico W, do not use Art-Net and USB serial at the same time with the same Pico W.

Output method, destination, and port settings are saved in the PC’s application settings. If you open the same project on another PC, check the connection settings on that PC.

## 3. Creating and Saving a Project

1. Select **File → New Project** and make sure the mode at the top is `EDIT`.
2. Click **+ Show** on the left. Click a Show’s name to edit it. Click **Load** on the Show row to display the `CUE` and `Timeline` tabs in the center. If you are typing a name, press `Enter` to confirm it before continuing.
3. Select **File → Save As...** and save the project as a `.dmxproj` file. After that, use **Save** (`Ctrl+S`) to save changes. You can open the file next time with **File → Open...**.

A **Project** is the file you save. A **Show** is a performance item, such as a song or scene. A **CUE** is a lighting state recalled within a Show. You can organize multiple Shows with **+ Folder**.

Projects created in older versions that used setlists can also be opened. Shows, CUEs, and Timelines are loaded; when you save the project in this version, the old setlist order is removed from the file.

### Recovering a backup

When a newer `.bak` file exists, opening the project displays its path and modification time. To check for an unsaved project's backup, launch the app without opening a file. After recovery, check the contents and use **Save As**.

### Importing a Show from Another Project

Export the Show from the source project. Open the destination project, select **Load Show** on the left and choose the exported `.dmxshow` file. In **Load Show (Patch)**, check the channel assignments to match your fixture layout. You can change assignments channel by channel or shift them together using **Bulk Offset**. If multiple source channels are assigned to the same destination channel, the value from the later source channel overwrites the earlier one.

## 4. Creating CUEs

![CUE tab in EDIT mode. The “Main Theme” row is selected, and the faders below show its registered channels and values](manual-images/cue-edit.jpg)

1. With a Show loaded, switch to `EDIT` and select **CUE → + CUE**. The newly created, empty CUE is selected.
2. Move the faders to create a lighting state. Click the number below a fader to enter a value directly. To edit an existing CUE, click an empty area of its row, then adjust the faders.
3. Click the CUE name or lyrics field to enter text. At the right end of the row, set **In** (time for values to rise), **Out** (time for values to fall), and **Dly** (delay before starting) in milliseconds. For example, `1000` is one second. If **Out** is left blank, it uses the same duration as **In**.
4. Add more CUEs as needed, then reorder them using the handle at the left of a row or the up/down buttons at the right.

A CUE stores values only for the channels registered to it. To turn off a specified channel, register a value of `0` in that CUE. **×** below a fader removes that channel’s assignment from the CUE.

### Grouping Multiple CUEs with a GROUP

![GROUP in EDIT mode. The color-change row has a blue LOOP button, and the warm and cool color CUEs below show their auto-advance settings](manual-images/group.jpg)

1. In `EDIT`, click **+ GROUP** at the top-right of the CUE tab. Click **+ CUE** on the new GROUP row to add child CUEs. Child CUEs are indented below the GROUP row.
2. Click the value next to the fast-forward icon on the right side of a child CUE row and enter the auto-advance delay in milliseconds. In the image, `2000` means the show advances from warm to cool lighting two seconds after the warm CUE starts. Leave the field blank to set it to **OFF** and wait for a manual **GO**.
3. Click **LOOP** on the GROUP row. The button turns blue, and playback returns to the first child CUE after the auto-advance interval configured for the last child CUE. Auto-advance works in **SHOW** mode. While looping, pressing **GO** advances to the next entry in the master sequence—in the image, “End of Show.”

#### GROUP Progression

The following example shows the flow in SHOW mode with LOOP enabled. Solid lines indicate automatic advances triggered by time; dashed lines indicate manual advances using **GO**.

![CUE 1.1, Warm, advances to CUE 1.2, Cool, after 2 seconds, then returns to CUE 1.1 after 2.5 seconds. Pressing GO from either child CUE advances to End of Show](manual-images/group-flow-en.svg)

With LOOP off, playback waits for **GO** on the last child CUE, “Cool.”

### RGB Picker

Register each fixture’s R, G, and B channels under **Settings → Fixtures**. Open the separate window using **RGB Picker** near the faders. Selecting a color updates the corresponding three channels.

### Registering and Recalling Lighting States with Actions

Actions let you recall frequently used lighting states, such as work lights or house lights, with a button. They are available in any Show within the same project.

#### Creating an Action

1. In **EDIT**, click **+ Action**. If the Action panel is collapsed, click its **Action** heading to display the cards.
2. When the card shows **Editing · Create with Faders**, move the faders for the channels you need. To edit an existing Action, select it with the pencil button at the bottom of the card.
3. Click the name at the bottom of the card and enter a name such as “Work Lights,” then save the project.

#### Recalling an Action

| Button on the Card                           | What It Does                                                                                                                     |
| -------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Name button on the left (e.g. “Work Lights”) | Immediately applies the values for the registered channels                                                                       |
| Seconds button on the right (e.g. “2s”)      | Transitions to the registered values over the displayed duration. Set the duration under **Fade** at the top-right of the panel. |

#### Temporarily Overriding Output with an Action

This example uses a “Work Lights” Action with **CH 1 = 180**. In either **EDIT** or **SHOW**, pressing the Action button turns it green and overrides the output for its registered channels. The upper row shows CUE progression; the blue line below shows the override interval. The output values shown assume GM at 100% and BLACKOUT off.

![While progressing from CUE 1 to CUE 4, the Action overrides CH 1 output to 180. When the Action is released during CUE 3, the output returns to 120](manual-images/action-output-en.svg)

- Even as you advance through CUE 2 and CUE 3, CH 1 remains at `180` while the Action is active.
- Press the same Action’s name button again to clear it immediately. In the diagram, the output returns to the CUE 3 value of `120`. Press the seconds button again to clear it over the specified duration. **RELEASE All** while a Show is loaded clears overrides immediately.
- When you press the seconds button for a different Action, its newly specified channels transition to their registered values. Channels specified only by the previous Action transition to the values from the current CUE or manual faders over the same duration. If you switch Actions during a transition, the next fade starts from the value at that moment.
- Empty Actions cannot be recalled. A channel registered with a value of `0` can be recalled as an instruction to turn off that channel.

## 5. Advancing Manually

Click **Load** on the Show row on the left, then open the **CUE** tab. Use **EDIT** to check the show during rehearsal and **SHOW** during a performance. In SHOW mode, **NOW / NEXT** displays the current and next CUE.

![CUE screen. The “Opening” CUE is fading in, and the faders below show its assigned channels](manual-images/cue.jpg)

| Button              | Action                                                                                              |
| ------------------- | --------------------------------------------------------------------------------------------------- |
| **Clear Selection** | Returns to the position before playback starts. Press **GO** next to start the first CUE.           |
| **GO**              | Advances to the next CUE. In a looping GROUP, it advances to the next entry in the master sequence. |
| **BACK**            | Goes back one step.                                                                                 |
| **HOLD**            | Stops the current fade at its current value.                                                        |

## 6. Synchronizing Audio and Lighting with the Timeline

![Timeline screen. An “Opening” marker is on the GO lane, with waveforms for the main audio and sound effects below](manual-images/timeline.jpg)

1. Load a Show, switch to `EDIT`, and open **Timeline**.
2. Click **+ Audio** on the **Main** row to select a song or other audio file. There are three additional tracks for placing multiple sound effects or other clips. Click the time ruler to choose where to add a clip, then click **+ Audio** on the track and select a file. Drag added clips to move them.
3. In the CUE tab, select the CUE you want to link, then return to the Timeline. Click the time ruler to move the red playhead and click **+ GO Point**. Use the GO point selector to change the target CUE. Select **Sequential (GO)** to advance to the next CUE when the point is reached.
4. Click **Play** to check the audio and lighting timing. Click **Stop** to return to the beginning. Adjust each track’s volume, `M` (mute), `S` (solo), and output device. **Monitor** opens a volume meter in a separate window.
5. Save the project. Audio files are referenced by the project, so copy them along if you move the project to another PC. If you save audio files in the project folder or one of its subfolders, you can move the folder while preserving its structure.

A GO point at zero fires once when playback starts after Stop. Loading another Show stops playback and resets the position to zero. If the output device cannot be selected, tracks routed to it stay silent. Choose an available device in the mixer.

Legacy `groups[]` entries run in order on one master sequence. With groups A and B, the first GO starts A even if the old `groupId` says B. To jump to B, assign its first CUE to the GO point. Manual overrides are temporary and release immediately. The saved `releaseFadeMs` field is retained for compatibility.

## 7. Running a Performance in SHOW Mode

1. Click **Load** on the Show row on the left, then switch to **SHOW** at the top.
2. To advance manually, click **GO** in the **CUE** tab. To follow audio, click **Play** in the **Timeline** tab.
3. To move to the next performance item, click **Stop** if the Timeline is playing, then load the next Show from the list on the left.

When a Show is loaded, moving a fader creates a temporary override (busking). Clear it with **×** below an individual fader or **RELEASE All**.

When **BLACKOUT** is enabled, all output channels are set to 0. Press it again to disable it. **GM** adjusts the overall output level, and **FULL** returns GM to 100%.

## 8. Remote Control from a Smartphone

1. On the PC, open **Settings → Remote Control** and enable the feature.
2. On a smartphone connected to the same LAN, scan the QR code displayed on the screen or open the connection URL in a browser.
3. Enter the 4-digit PIN displayed on the PC. In the browser, select a performance using **Load Show**, then operate **GO**, **BACK**, **BLACKOUT**, **GM**, Actions, and more.

Remote control uses unencrypted communication and PIN authentication. Use it only on a trusted LAN, and disable it in Settings after use.

## 9. Keyboard Shortcuts

| Windows Key               | Action                                              |
| ------------------------- | --------------------------------------------------- |
| `Ctrl+N` / `Ctrl+O`       | New Project / Open                                  |
| `Ctrl+S` / `Ctrl+Shift+S` | Save / Save As                                      |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo in EDIT mode                            |
| `Ctrl+,`                  | Settings                                            |
| `Space`                   | GO in the CUE tab; Play / Pause in the Timeline tab |
| `→`                       | GO                                                  |
| `←` / `Backspace`         | BACK                                                |

When an input field has focus, the arrow keys, `Space`, and `Backspace` operate on that field instead.

## 10. Troubleshooting

| Symptom                                             | What to Check                                                                                                                                                                                      |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| CUE / Timeline is not displayed                     | Click **Load** on the Show row. A loaded Show displays **Unload**.                                                                                                                                 |
| CUEs or GO points cannot be edited                  | Switch to `EDIT` at the top and make sure the target Show is loaded.                                                                                                                               |
| The lighting does not respond when you move a fader | Check BLACKOUT, GM, and the Output Monitor values. If output values are shown, check that the output method is enabled and that the fixture’s DMX start address or Art-Net destination is correct. |
| USB-DMX port is not found                           | Reconnect the USB device and click **Refresh**. Check the port in Windows Device Manager. For Open DMX USB, also check the FTDI driver.                                                            |
| USB-DMX port cannot be opened                       | Close other apps using the same port, then reselect the correct device port and output destination.                                                                                                |
| Audio file is not found                             | Open **Window → Relink Files...**, select the moved audio file, and save the project.                                                                                                              |
| Waveform is visible but there is no sound           | Check each track’s volume, `M`, `S`, and output device. On another PC, you may need to select the output device again.                                                                             |
| Cannot connect from a smartphone                    | Check that remote control is enabled, that the PC and smartphone are on the same LAN and can communicate with each other, and that you are using the displayed URL and PIN.                        |
