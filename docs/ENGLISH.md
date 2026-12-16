<h1 align="center">DMX Controller</h1>


<p align="center">
A Simple <strong>Fader</strong> DMX Controller
</p>

<p align="center">
  <a href="./manual-english.md">MANUAL</a> ·
  <a href="https://github.com/TaichiOikawa/DMX-Controller/releases">Release</a> ·
  <a href="https://github.com/TaichiOikawa/DMX-Controller/issues">Issues</a> ·
  <a href="../README.md">README [JAPANESE]</a>
</p>

---

DMX Controller is a desktop application for controlling DMX512 lighting fixtures. It combines manual fader control, CUE creation and playback, an audio-synchronized Timeline, and smartphone remote control in a single app.

With a simple interface that maps one fader to one DMX channel, it is designed for small stages, events, streaming studios, and similar environments.

- **Output Channels**: 1 universe / 512 channels, 0–255 per channel
- **Output Methods**: Art-Net, USB-DMX (Open DMX USB / Raspberry Pi Pico W)
- **Primary Target OS**: Windows
- **Project Format**: `.dmxproj`

![DMX Controller screen](./manual-images/overview.jpg)

## **[User Manual](./manual-english.md)**

## Key Features

### Faders and Output Monitor

- Control 512 channels in banks of 32 channels
- Configurable channel names and bank names
- Grand Master (GM) and BLACKOUT
- Full-channel output monitor reflecting GM and BLACKOUT

### Show / CUE / GROUP

- Manage multiple Shows within a single project
- Organize Shows using folders
- CUEs that store only targeted channels, with tracking
- Per-CUE Fade In / Fade Out / Delay
- Manual progression with GO / BACK / HOLD
- Auto-advance and looping within a GROUP
- SHOW mode to prevent accidental edits during live operation
- Temporary fader override (busking) and RELEASE
- Import Shows from other projects with channel patching

### Timeline / Audio

- Trigger GO points and specific CUE points synchronized to audio playback position
- 3 additional tracks alongside the main audio track for sound effects and other clips
- Waveform display, clip repositioning, and per-track volume, mute, and solo
- Per-track audio output device selection
- Separate volume monitor window

### Action / RGB Fixtures

- Save and recall lighting states (such as work lights or house lights) as Actions
- Instant Action application, plus toggling and releasing with fades
- Fixture definitions grouping 3 channels (R / G / B)
- Separate RGB color picker window

### Remote Control

- Control from a browser on a smartphone or tablet on the same LAN
- Connection via QR code and 4-digit PIN authentication
- Load Shows and operate GO / BACK, BLACKOUT, GM, Actions, and more

### Projects

- Save to `.dmxproj` files with file association
- Undo / Redo in EDIT mode
- Relative path storage and relinking for audio files in a project


## Basic Usage

1. Select **File → New Project**.
2. Click **+ Show** on the left to create a Show, then click **Load**.
3. In **EDIT** mode, select **CUE → + CUE**.
4. Move the faders to create a lighting state, and set Fade In / Fade Out / Delay as needed.
5. Save the `.dmxproj` file via **File → Save As...**.
6. Enable Art-Net or USB-DMX under **Settings → Connection**.
7. Once you have verified operation, switch to **SHOW** mode and run the show with **GO** or **Play** on the Timeline.

> [!WARNING]
> When output is enabled, previews in EDIT mode are also sent to actual lighting fixtures. Check each fixture's DMX start address and operating mode before connecting.

For detailed instructions, refer to the [User Manual](./manual-english.md).

## DMX Output Settings

Art-Net and USB-DMX are disabled by default. You can enable them from **Settings → Connection**.

| Output Method     | Supported Devices / Protocols                                       | Main Settings                                       |
| ----------------- | ------------------------------------------------------------------- | --------------------------------------------------- |
| Art-Net           | Art-Net nodes, visualizers, software nodes                          | Destination IP, Net, Subnet, Universe, Refresh Rate |
| USB-DMX / OpenDMX | FTDI-based interfaces such as Enttec Open DMX USB                   | Serial Port                                         |
| USB-DMX / Pico W  | Raspberry Pi Pico W native USB CDC and DMX-Lighting Serial Protocol | Serial Port                                         |

Art-Net uses UDP port 6454. USB-DMX displays connection status on disconnect or port open failure and reconnects automatically.

Settings such as connection method, destination, and serial port are saved in the PC's local application settings rather than in the project file. When opening a project on another PC, configure the connection settings on that PC.

> [!NOTE]
> DMX-Lighting Serial Protocol is a dedicated communication protocol for [DMX-Lighting for TZ-10D](https://github.com/TaichiOikawa/DMX-Lighting-for-TZ-10D), created by @TaichiOikawa. See the repository for details.

## Timeline Audio Files

Audio files are referenced from the project. When moving the project to another PC, copy the audio files along with it.

Placing audio files in the same folder as the project file (or in a subfolder) before saving stores them as relative paths, making it easy to move the entire folder together. If audio files cannot be found after moving, you can re-specify them via **Window → Relink Files...**.

## Controlling from a Smartphone

1. On your PC, open **Settings → Remote Control** and enable the feature.
2. On a smartphone connected to the same LAN as the PC, scan the displayed QR code or open the URL.
3. Enter the 4-digit PIN displayed on the PC.

Remote control uses plain HTTP and simple 4-digit PIN authentication. Use it only on a trusted LAN, and disable it when no longer needed. The default listening port is `3939`, and the feature is disabled by default.

## Keyboard Shortcuts

| Key                       | Action                                              |
| ------------------------- | --------------------------------------------------- |
| `Ctrl+N` / `Ctrl+O`       | New Project / Open                                  |
| `Ctrl+S` / `Ctrl+Shift+S` | Save / Save As                                      |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / Redo in EDIT mode                            |
| `Ctrl+,`                  | Open Settings                                       |
| `Space`                   | GO in the CUE tab; Play / Pause in the Timeline tab |
| `→`                       | GO                                                  |
| `←` / `Backspace`         | BACK                                                |

When an input field has focus, keyboard input for that field takes priority.

## For Developers

### Prerequisites
- Node.js 24.x
- pnpm

### Cloning the Repository and Installing Dependencies
```sh
git clone https://github.com/TaichiOikawa/DMX-Controller.git
cd DMX-Controller
pnpm install --frozen-lockfile
```

### Running in Development Mode
```sh
pnpm dev
```
This launches the Vite development server and Electron. Changes to the Renderer are hot-reloaded, while changes to Main or Preload restart Electron.

### Commands

| Command           | Description                                         |
| ----------------- | --------------------------------------------------- |
| `pnpm dev`        | Start Vite + Electron in development mode           |
| `pnpm build`      | Build Renderer / Main / Preload after type-checking |
| `pnpm typecheck`  | Run TypeScript type-checking                        |
| `pnpm lint`       | Run ESLint                                          |
| `pnpm test`       | Run Vitest unit tests                               |
| `pnpm test:watch` | Run tests in watch mode                             |

Before submitting changes, please run the following checks:

```sh
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```

### Build Artifacts

Running `pnpm build` primarily generates the following files:

| Output Path                 | Description                 |
| --------------------------- | --------------------------- |
| `dist/`                     | React-based Renderer        |
| `dist-electron/main.js`     | Electron Main process (ESM) |
| `dist-electron/preload.cjs` | Preload script (CommonJS)   |

### Building Windows Distribution Packages

```sh
# Build an unpacked app to verify behavior
pnpm build
pnpm exec electron-builder --dir

# Build an NSIS installer
pnpm build
pnpm exec electron-builder --win
```

Output artifacts are generated in `release/`. Please build Windows packages on Windows.

> [!NOTE]
> Currently, the `pack` and `dist*` scripts in `package.json` invoke `yarn build` internally. If building exclusively with pnpm, use `pnpm build` and `pnpm exec electron-builder` as shown above.

## Architecture

The DMX output loop runs in Electron's Main process rather than the Renderer, which can be throttled in the background. Engine acts as the single source of truth for lighting state; the Renderer sends user intents via IPC and subscribes to state updates.

```text
┌──────────────────────────────┐      IPC         ┌──────────────────────────────┐
│  Renderer (React)            │ ─── Command ──▶  │  Main / EngineHost           │
│   · Fader / CUE / Show       │                  │   · Engine / Output loop     │
│   · Timeline / Audio         │ ◀── Update ───   │   · IPC / File I/O           │
│   · Output Monitor           │      State       │   · Art-Net / USB-DMX        │
└──────────────────────────────┘                  └──────────────────────────────┘
```

- **Engine**: An Electron-independent TypeScript implementation that manages CUEs, fades, compositing, Timeline, Undo / Redo, and more.
- **EngineHost**: Consolidates Electron / Node.js-dependent I/O and connects Engine with the Renderer and output devices.
- **Renderer**: Handles the UI and audio playback, reporting the audio playback position to Engine.
- **Output Clock**: Outputs at approximately 40 Hz by default with drift compensation.

## Directory Structure

```text
src/
├── engine/       # Electron-independent lighting engine and unit tests
├── main/         # Electron Main, IPC, Art-Net, USB-DMX, remote server
├── preload/      # Typed API exposed via contextBridge
├── renderer/     # React UI, Zustand, Timeline, and components
└── shared/       # Shared types, IPC definitions, persistence, settings migrations

docs/             # User manual and images
scripts/          # Helper scripts such as Art-Net reception verification
```

## Tech Stack

| Area             | Technology                                           |
| ---------------- | ---------------------------------------------------- |
| Desktop          | Electron 42                                          |
| UI               | React 19, TypeScript 6, Tailwind CSS 4, lucide-react |
| State Management | Zustand                                              |
| Build            | Vite 8, vite-plugin-electron, React Compiler         |
| Audio            | Web Audio API, wavesurfer.js                         |
| DMX Output       | Node.js `dgram`, serialport                          |
| Testing          | Vitest                                               |
| Packaging        | electron-builder, electron-updater                   |


## License

This project is licensed under the [Apache License 2.0](../LICENCE.md).

Copyright 2026 Taichi Oikawa.
