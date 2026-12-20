(function () {
  "use strict";

  const state = {
    theater: null,
    selectedIds: new Set(["M13"]),
    focusedSeatId: "M13",
    activeZone: "prime",
    viewMode: "2d", // Default: clean 2D booking page; 3D opens only when clicked
    screenModes: ["hybrid", "seatview", "movie"],
    screenModeIdx: 0,
    toastTimer: null,
  };

  const els = {
    workspace: document.getElementById("workspace"),
    showtimesList: document.getElementById("showtimesList"),
    seatChart: document.getElementById("seatChart"),
    camModeLabel: document.getElementById("camModeLabel"),
    toggleViewBtn: document.getElementById("toggleViewBtn"),
    toggleViewLabel: document.getElementById("toggleViewLabel"),
    open3dSideBtn: document.getElementById("open3dSideBtn"),
    floating3dBtn: document.getElementById("floating3dBtn"),
    backTo2dBtn: document.getElementById("backTo2dBtn"),
    expand3dBtn: document.getElementById("expand3dBtn"),
    resetSeatsBtn: document.getElementById("resetSeatsBtn"),
    clearSelectionBtn: document.getElementById("clearSelectionBtn"),
    bookNowBtn: document.getElementById("bookNowBtn"),
    selectedSummary: document.getElementById("selectedSummary"),
    totalPrice: document.getElementById("totalPrice"),
    hudToast: document.getElementById("hudToast"),
    zoomSlider: document.getElementById("zoomSlider"),
    zoomFeetLabel: document.getElementById("zoomFeetLabel"),
    toggleRayBeam: document.getElementById("toggleRayBeam"),
    toggleSoundWaves: document.getElementById("toggleSoundWaves"),
    toggleSightline: document.getElementById("toggleSightline"),
    cycleScreenMode: document.getElementById("cycleScreenMode"),
    toggleAtmosDrawer: document.getElementById("toggleAtmosDrawer"),
    atmosDrawer: document.getElementById("atmosDrawer"),
    telSeatId: document.getElementById("telSeatId"),
    telSection: document.getElementById("telSection"),
    telSweetSpot: document.getElementById("telSweetSpot"),
    telScore: document.getElementById("telScore"),
    telDist: document.getElementById("telDist"),
    telOffset: document.getElementById("telOffset"),
    telFov: document.getElementById("telFov"),
    telClear: document.getElementById("telClear"),
    telBalanceText: document.getElementById("telBalanceText"),
    balanceMarker: document.getElementById("balanceMarker"),
  };

  let viewer = null;

  function showToast(msg, isInfo = false) {
    els.hudToast.textContent = msg;
    els.hudToast.classList.remove("hidden", "info");
    if (isInfo) els.hudToast.classList.add("info");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.hudToast.classList.add("hidden");
    }, 2600);
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    els.workspace.classList.remove("mode-split", "mode-2d", "mode-3d");
    els.workspace.classList.add(`mode-${mode}`);
    document.body.classList.toggle("pure-2d", mode === "2d");
    els.toggleViewLabel.textContent = mode === "2d" ? "3D View" : "← Seat Map";
    els.expand3dBtn.textContent = mode === "3d" ? "Split" : "Full 3D";
    if (viewer) {
      viewer.setPaused(mode === "2d");
      if (mode !== "2d") {
        viewer.drawScreenCanvas(0);
      }
    }
  }

  function setCamChipActive(cam) {
    document.querySelectorAll(".cam-chip").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.cam === cam);
    });
  }

  function setZonePillActive(zone) {
    state.activeZone = zone;
    document.querySelectorAll(".zone-pill").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.zone === zone);
    });
  }

  function updateZoomHUD(distFt) {
    const val = Math.max(1.5, Math.min(42, distFt));
    els.zoomSlider.value = val.toFixed(2);
    els.zoomFeetLabel.textContent = `${val.toFixed(1)} ft`;
    document.querySelectorAll(".zoom-pill").forEach(p => {
      const target = parseFloat(p.dataset.zoom);
      p.classList.toggle("active", Math.abs(val - target) < 0.6);
    });
  }

  async function fetchTheater() {
    const res = await fetch("/api/theater");
    if (!res.ok) throw new Error("Failed to load theater data");
    state.theater = await res.json();
    renderShowtimes();
    renderSeatChart();
    updateBookingDock();
    updateTelemetry(state.focusedSeatId);
    if (viewer) {
      viewer.setTheaterData(state.theater);
      viewer.updateSeatsState(state.selectedIds, state.focusedSeatId, null);
    }
  }

  function renderShowtimes() {
    els.showtimesList.innerHTML = "";
    state.theater.showtimes.forEach((st, idx) => {
      const btn = document.createElement("button");
      btn.className = "showtime-pill" + (st.selected ? " active" : "") + (idx >= 1 && idx <= 3 ? " fast-filling" : "");
      btn.innerHTML = `<span>${st.time}</span>${st.format !== "2D" ? `<small>${st.format}</small>` : ""}`;
      btn.addEventListener("click", () => {
        document.querySelectorAll(".showtime-pill").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        showToast(`Switched preview to ${st.time} (${st.format})`, true);
      });
      els.showtimesList.appendChild(btn);
    });
  }

  function makeSeatButton(seat) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seat-btn";
    btn.dataset.id = seat.id;
    if (seat.status === "sold") {
      btn.classList.add("sold");
      btn.textContent = "×";
      btn.title = `${seat.id} · Occupied (figurine in 3D)`;
    } else {
      btn.textContent = seat.number;
      if (seat.status === "bestseller") btn.classList.add("bestseller");
      if (state.selectedIds.has(seat.id)) btn.classList.add("selected");
      if (state.focusedSeatId === seat.id) btn.classList.add("focused");
      if (seat.number === 13 && seat.row !== "A") btn.classList.add("center-seat");
      btn.title = `${seat.id} · ${seat.section_label} ₹${seat.price} · Score ${seat.score}/100`;
    }
    btn.addEventListener("click", () => handleSeatClick(seat));
    return btn;
  }

  function renderSeatChart() {
    const t = state.theater;
    const byRow = new Map();
    for (const s of t.seats) {
      if (!byRow.has(s.row)) byRow.set(s.row, []);
      byRow.get(s.row).push(s);
    }

    els.seatChart.innerHTML = "";

    const addBanner = (text, zone) => {
      const div = document.createElement("div");
      div.className = "section-banner";
      div.innerHTML = `<span>${text}</span><button class="sec-3d-btn" data-zone="${zone}">3D Top</button>`;
      div.querySelector("button").addEventListener("click", () => jumpToZone(zone));
      els.seatChart.appendChild(div);
    };

    const addSplitBanner = () => {
      const div = document.createElement("div");
      div.className = "split-banner";
      div.innerHTML = `
        <span></span>
        <div class="split-tag">PRIME ₹420</div>
        <span></span>
        <div class="split-tag">PICTURE PERFECT : ₹480</div>
        <span></span>
        <div class="split-tag">PRIME ₹420</div>
      `;
      els.seatChart.appendChild(div);
    };

    for (const r of t.rows) {
      if (r.label === "A") addBanner("RECLINER ROWS : ₹700", "recliner");
      else if (r.label === "B") addBanner("PRIME PLUS ROWS : ₹480", "prime_plus");
      else if (r.label === "F") addSplitBanner();
      else if (r.label === "I") addBanner("PRIME ROWS : ₹420", "prime");
      else if (r.label === "O") addBanner("CLASSIC ROWS : ₹350", "classic");

      const seats = byRow.get(r.label) || [];
      const rowEl = document.createElement("div");
      rowEl.className = "seat-row" + (r.is_recliner ? " recliner-row" : "");

      const lbl = document.createElement("span");
      lbl.className = "row-label";
      lbl.textContent = r.label;
      rowEl.appendChild(lbl);

      if (r.is_recliner) {
        const blk = document.createElement("div");
        blk.className = "seat-block recliner-block";
        seats.sort((a, b) => a.number - b.number).forEach(s => blk.appendChild(makeSeatButton(s)));
        rowEl.appendChild(blk);
      } else {
        const left = seats.filter(s => s.block === "left").sort((a, b) => a.number - b.number);
        const center = seats.filter(s => s.block === "center").sort((a, b) => a.number - b.number);
        const right = seats.filter(s => s.block === "right").sort((a, b) => a.number - b.number);

        const bL = document.createElement("div");
        bL.className = "seat-block";
        left.forEach(s => bL.appendChild(makeSeatButton(s)));

        const a1 = document.createElement("div");
        const bC = document.createElement("div");
        bC.className = "seat-block";
        center.forEach(s => bC.appendChild(makeSeatButton(s)));

        const a2 = document.createElement("div");
        const bR = document.createElement("div");
        bR.className = "seat-block";
        right.forEach(s => bR.appendChild(makeSeatButton(s)));

        rowEl.append(bL, a1, bC, a2, bR);
      }

      els.seatChart.appendChild(rowEl);
    }
  }

  function refreshSeatClasses() {
    document.querySelectorAll(".seat-btn").forEach(btn => {
      const id = btn.dataset.id;
      btn.classList.toggle("selected", state.selectedIds.has(id));
      btn.classList.toggle("focused", state.focusedSeatId === id);
    });
  }

  function handleSeatClick(seat) {
    if (seat.status === "sold") {
      showToast(`Seat ${seat.id} is occupied — choose an empty seat`, false);
      return;
    }

    // Toggle selection cleanly while updating focused seat
    if (state.selectedIds.has(seat.id) && state.focusedSeatId === seat.id) {
      state.selectedIds.delete(seat.id);
    } else {
      state.selectedIds.add(seat.id);
      state.focusedSeatId = seat.id;
    }

    if (state.selectedIds.size === 0) {
      state.focusedSeatId = seat.id;
    } else if (!state.selectedIds.has(state.focusedSeatId)) {
      state.focusedSeatId = [...state.selectedIds][state.selectedIds.size - 1];
    }

    refreshSeatClasses();
    updateBookingDock();
    updateTelemetry(seat.id);

    if (viewer) {
      viewer.updateSeatsState(state.selectedIds, seat.id, null);
      // Only pan the 3D camera if the 3D view is actually open;
      // clicking seats on the 2D page keeps 3D hidden until the user clicks 3D View.
      if (state.viewMode !== "2d") {
        viewer.panToSeat(seat.id, 4.0);
        setCamChipActive("seat_eye");
        els.camModeLabel.textContent = `Seat ${seat.id} · 4 ft Back (Zoom 2–6 ft)`;
      }
    }
  }

  function jumpToZone(zone) {
    if (state.viewMode === "2d") setViewMode("3d");
    setZonePillActive(zone);
    const names = {
      recliner: "Recliner Row · Top 360°",
      prime_plus: "Prime Plus · Top 360°",
      picture_perfect: "Picture Perfect · Top 360°",
      prime: "Prime Row · Top 360°",
      classic: "Classic Row · Top 360°",
      left_side: "Left Side Block · Mid Top",
      right_side: "Right Side Block · Mid Top",
    };
    els.camModeLabel.textContent = names[zone] || "Top 360°";
    setCamChipActive(zone === "left_side" ? "side_left" : (zone === "right_side" ? "side_right" : "zone_top"));
    if (viewer) viewer.setZoneTopView(zone);
  }

  function updateBookingDock() {
    const seats = state.theater.seats.filter(s => state.selectedIds.has(s.id));
    if (seats.length === 0) {
      els.selectedSummary.textContent = "No seats selected — click any available seat";
      els.totalPrice.textContent = "₹0";
      els.bookNowBtn.disabled = true;
      return;
    }
    const total = seats.reduce((sum, s) => sum + s.price, 0);
    els.selectedSummary.textContent = seats.map(s => `${s.id} (${s.section_label} ₹${s.price})`).join(" · ");
    els.totalPrice.textContent = `₹${total}`;
    els.bookNowBtn.disabled = false;
  }

  async function updateTelemetry(seatId) {
    const seat = state.theater.seats.find(s => s.id === seatId);
    if (!seat) return;
    els.telSeatId.textContent = seat.id;
    els.telSection.textContent = `${seat.section_label} · ₹${seat.price}`;
    els.telSweetSpot.textContent = seat.sweet_spot;
    els.telScore.textContent = Math.round(seat.score);
    els.telDist.textContent = `${seat.distance_ft.toFixed(1)} ft`;
    const offStr = Math.abs(seat.offset_deg) < 0.2 ? "0.0° Ctr" : `${seat.offset_deg > 0 ? "+" : ""}${seat.offset_deg.toFixed(1)}°`;
    els.telOffset.textContent = offStr;
    els.telFov.textContent = `${Math.round(seat.hfov_deg)}°`;
    els.telClear.textContent = seat.sightline_clear ? "Clear ✓" : "Partial";
    els.telClear.className = seat.sightline_clear ? "good" : "warn";

    const bal = seat.balance_pct;
    const clampedPct = Math.max(-100, Math.min(100, bal));
    els.balanceMarker.style.left = `${50 + clampedPct * 0.45}%`;
    els.telBalanceText.textContent = Math.abs(bal) < 2.5
      ? `Balanced Sound (${bal.toFixed(0)}%)`
      : (bal < 0 ? `Left Bias (${Math.abs(bal).toFixed(0)}%)` : `Right Bias (${bal.toFixed(0)}%)`);

    try {
      const res = await fetch(`/api/seat/${seat.id}`);
      if (!res.ok) return;
      const detail = await res.json();
      els.atmosDrawer.innerHTML = detail.speakers.map(sp => `
        <div class="atmos-row">
          <span class="ch">${sp.channel}</span>
          <span>${sp.name}</span>
          <span class="db">${sp.level_db >= 0 ? "+" : ""}${sp.level_db.toFixed(1)}dB</span>
          <span class="ms">${sp.delay_ms.toFixed(1)}ms</span>
        </div>
      `).join("");
    } catch (_) {
      // Keep base summary visible
    }
  }

  function wireControls() {
    els.toggleViewBtn.addEventListener("click", () => {
      if (state.viewMode === "2d") {
        setViewMode("3d");
        jumpToZone(state.activeZone);
      } else {
        setViewMode("2d");
      }
    });
    els.open3dSideBtn.addEventListener("click", () => {
      setViewMode("3d");
      jumpToZone(state.activeZone);
    });
    els.floating3dBtn.addEventListener("click", () => {
      setViewMode("3d");
      jumpToZone(state.activeZone);
    });
    els.backTo2dBtn.addEventListener("click", () => {
      setViewMode("2d");
    });
    els.expand3dBtn.addEventListener("click", () => {
      setViewMode(state.viewMode === "3d" ? "split" : "3d");
    });

    document.querySelectorAll(".zone-pill").forEach(btn => {
      btn.addEventListener("click", () => jumpToZone(btn.dataset.zone));
    });

    document.querySelectorAll(".cam-chip").forEach(btn => {
      btn.addEventListener("click", () => {
        const cam = btn.dataset.cam;
        setCamChipActive(cam);
        if (cam === "zone_top") jumpToZone(state.activeZone);
        else if (cam === "side_left") jumpToZone("left_side");
        else if (cam === "side_right") jumpToZone("right_side");
        else if (cam === "full_hall") {
          els.camModeLabel.textContent = "Full Auditorium · 360° Overview";
          viewer.setFullHallView();
        } else if (cam === "seat_eye") {
          els.camModeLabel.textContent = `Seat ${state.focusedSeatId} · Close View (2 ft)`;
          viewer.setSeatEyeView(state.focusedSeatId);
        }
      });
    });

    // Zoom pills (2 ft, 4 ft, 6 ft) + slider
    document.querySelectorAll(".zoom-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        const z = parseFloat(btn.dataset.zoom);
        if (viewer.cam.mode !== "seat_pan") {
          viewer.panToSeat(state.focusedSeatId, z);
          els.camModeLabel.textContent = `Seat ${state.focusedSeatId} · ${z} ft View`;
        } else {
          viewer.setZoomDistance(z);
          els.camModeLabel.textContent = `Seat ${state.focusedSeatId} · ${z} ft View`;
        }
        updateZoomHUD(z);
      });
    });
    els.zoomSlider.addEventListener("input", () => {
      const z = parseFloat(els.zoomSlider.value);
      viewer.setZoomDistance(z);
      els.zoomFeetLabel.textContent = `${z.toFixed(1)} ft`;
    });

    // FX toggles
    els.toggleRayBeam.addEventListener("click", () => {
      viewer.showBeam = !viewer.showBeam;
      els.toggleRayBeam.classList.toggle("active", viewer.showBeam);
    });
    els.toggleSoundWaves.addEventListener("click", () => {
      viewer.showSound = !viewer.showSound;
      els.toggleSoundWaves.classList.toggle("active", viewer.showSound);
    });
    els.toggleSightline.addEventListener("click", () => {
      viewer.showSightlines = !viewer.showSightlines;
      els.toggleSightline.classList.toggle("active", viewer.showSightlines);
    });
    els.cycleScreenMode.addEventListener("click", () => {
      state.screenModeIdx = (state.screenModeIdx + 1) % state.screenModes.length;
      const mode = state.screenModes[state.screenModeIdx];
      viewer.screenMode = mode;
      const labels = { hybrid: "Screen: Hybrid", seatview: "Screen: Seat View", movie: "Screen: Movie" };
      els.cycleScreenMode.textContent = labels[mode];
      viewer.drawScreenCanvas(0);
    });

    els.toggleAtmosDrawer.addEventListener("click", () => {
      const open = els.atmosDrawer.classList.toggle("hidden");
      els.toggleAtmosDrawer.textContent = open ? "Dolby Atmos Delays ▾" : "Dolby Atmos Delays ▴";
    });

    els.clearSelectionBtn.addEventListener("click", () => {
      state.selectedIds.clear();
      refreshSeatClasses();
      updateBookingDock();
      viewer.updateSeatsState(state.selectedIds, state.focusedSeatId, null);
    });

    els.bookNowBtn.addEventListener("click", async () => {
      const ids = [...state.selectedIds];
      if (!ids.length) return;
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seats: ids }),
      });
      if (res.ok) {
        const data = await res.json();
        showToast(`Booked ${data.booked.join(", ")}! Figurines placed in 3D.`, true);
        state.selectedIds.clear();
        await fetchTheater();
      }
    });

    els.resetSeatsBtn.addEventListener("click", async () => {
      await fetch("/api/reset", { method: "POST" });
      state.selectedIds = new Set(["M13"]);
      state.focusedSeatId = "M13";
      await fetchTheater();
      showToast("Restored original INOX CC2 seating chart", true);
    });
  }

  async function init() {
    const canvas = document.getElementById("glCanvas");
    viewer = new window.Theater3D(canvas, {
      onSeatClick: (seat) => handleSeatClick(seat),
      onZoomChange: (dist) => updateZoomHUD(dist),
    });
    wireControls();
    setViewMode("2d");
    await fetchTheater();
    // Pre-position camera overhead Prime Row (ready instantly when user clicks 3D View)
    viewer.setZoneTopView("prime");
  }

  init().catch(err => {
    console.error(err);
    showToast("Could not connect to Rust backend");
  });
})();
