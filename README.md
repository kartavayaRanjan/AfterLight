# INOX City Centre II · 3D Seat Visualizer (Rust + WebGL2)

A zero-dependency Rust server + custom offline WebGL2 3D auditorium visualizer modeling **INOX City Centre II, Rajarhat, Kolkata (Audi 02)**.

## Quick Start

```powershell
# Build release binary (~8s, zero external crates)
cargo build --release

# Run server (default port 7878)
.\target\release\inox-cc2-3d.exe --port 7878
```

Then open **http://127.0.0.1:7878** in your browser.

## Project Structure

```
inox-cc2-3d/
├── Cargo.toml           # Zero-dependency Rust package manifest
├── src/
│   ├── main.rs          # CLI entry point (--port) & startup summary
│   ├── theater.rs       # Exact INOX CC2 layout (Rows A-P, 308 seats, speakers, screen)
│   ├── acoustics.rs     # Sightline FOV, head clearance, L/R balance & Dolby Atmos delays
│   └── server.rs        # Multi-threaded HTTP/1.1 + REST API + static file server
└── static/
    ├── index.html       # Booking layout, 3D HUD & telemetry markup
    ├── styles.css       # INOX/BookMyShow 2D seat chart + dark cinema 3D glass UI
    ├── theater3d.js     # Custom WebGL2 engine (projector beam, bounce light, figurines, waves)
    └── app.js           # Seat selection, camera presets, zoom controls & API sync
```

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/theater` | Full room geometry, seat coordinates, statuses, speakers & scores |
| `GET` | `/api/seat/<id>` | Detailed sightline & 17-speaker Dolby Atmos delay/dB breakdown |
| `POST` | `/api/book` | Marks `{"seats":["M13"]}` as occupied (adds 3D figurine immediately) |
| `POST` | `/api/reset` | Restores seats to the initial INOX CC2 screenshot snapshot |

## Current First-Draft Features
- Exact **308-seat** layout transcribed from the INOX CC2 screenshot (Seat 13 dead-center)
- Split pricing on Rows F–H (`PRIME ₹420` | `PICTURE PERFECT ₹480` | `PRIME ₹420`)
- Stylized seated **human figurines** on all occupied/sold seats
- Section-aware **Top 360°** camera presets + Left/Right Side Mid views
- Click any empty seat (2D or 3D) to pan to **~6 ft above, 4 ft back**; zoom smoothly from **2 ft** to **6 ft+**
- Volumetric laser **projector beam** with floating dust motes & live **screen bounce lighting**
- Live **Hybrid / Seat View / Movie** rendering directly on the curved cinema screen
- Visible **17-speaker Dolby Atmos** array with animated sound wavefront rays & delay readout

## Cloudflare Hosting (`bestview-inox.pages.dev`)

This repo includes a zero-dependency Cloudflare Pages Advanced Mode bundle (`cloudflare/pages/`) and Workers config (`wrangler.jsonc`) that mirror the Rust sightline & 17-speaker Dolby Atmos acoustics engine at the edge:

- **Cloudflare Pages (Git auto-deploy — recommended):**
  1. Connect `kartavayaRanjan/BestView` (`main` branch) in **Workers & Pages**.
  2. Leave **Build command** empty.
  3. Set **Build output directory** to `cloudflare/pages`.
  4. Save & Deploy → live at `https://bestview-inox.pages.dev` (auto-redeploys on every `git push`).
- **Cloudflare Workers CLI (`wrangler.jsonc`):** `npx wrangler deploy`

## Ideas for v2 Improvements
- Responsive compact HUD layout for narrow split-pane screens
- Real **Rust → WASM** compilation option for pure static hosting (GitHub Pages / Cloudflare)
- Subtle row/seat number labels directly on armrests/risers in 3D
- True first-person seat-eye distortion preview & head-height slider (short / average / tall viewer)
- Interactive movie preview switcher & acoustic heatmap toggle across the 2D/3D seat map
- Sound playback demo (spatial Web Audio test tone matching the selected seat's L/R & Atmos delays)
