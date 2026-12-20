(function () {
  "use strict";

  const FEE_PER_TICKET = 30;
  const MAX_SEATS = 8;
  const CHECK_SVG = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>`;
  const SUN_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19m0-14-1.5 1.5m-11 11L5 19"/></svg>`;
  const MOON_SVG = `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20.5 15.2A8.8 8.8 0 0 1 8.8 3.5 8.8 8.8 0 1 0 20.5 15.2Z"/></svg>`;

  const state = {
    theater: null,
    selectedIds: new Set(["M13"]),
    focusedSeatId: "M13",
    activeZone: "prime",
    activeTime: "11:40 AM",
    viewMode: "2d", // Default: clean Figma afterlight. 2D booking page; 3D opens only when clicked
    theme: "light",
    modalStage: null, // null | "review" | "done"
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
    summary3dBtn: document.getElementById("summary3dBtn"),
    floating3dBtn: document.getElementById("floating3dBtn"),
    backTo2dBtn: document.getElementById("backTo2dBtn"),
    expand3dBtn: document.getElementById("expand3dBtn"),
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    themeIcon: document.getElementById("themeIcon"),
    themeLabel: document.getElementById("themeLabel"),
    resetSeatsBtn: document.getElementById("resetSeatsBtn"),
    clearSelectionBtn: document.getElementById("clearSelectionBtn"),
    bookNowBtn: document.getElementById("bookNowBtn"),
    selectedSummary: document.getElementById("selectedSummary"),
    summaryTimeText: document.getElementById("summaryTimeText"),
    ticketCount: document.getElementById("ticketCount"),
    subtotalPrice: document.getElementById("subtotalPrice"),
    feePrice: document.getElementById("feePrice"),
    totalPrice: document.getElementById("totalPrice"),
    bookingNotice: document.getElementById("bookingNotice"),
    stepSeats: document.getElementById("stepSeats"),
    stepReview: document.getElementById("stepReview"),
    reviewDialog: document.getElementById("reviewDialog"),
    dialogTitle: document.getElementById("dialogTitle"),
    dialogSubtitle: document.getElementById("dialogSubtitle"),
    dialogBox: document.getElementById("dialogBox"),
    dialogConfirmBtn: document.getElementById("dialogConfirmBtn"),
    dialogCloseBtn: document.getElementById("dialogCloseBtn"),
    hudToast: document.getElementById("hudToast"),
    zoomSlider: document.getElementById("zoomSlider"),
    zoomFeetLabel: document.getElementById("zoomFeetLabel"),
    toggleRayBeam: document.getElementById("toggleRayBeam"),
    toggleSoundWaves: document.getElementById("toggleSoundWaves"),
    toggleSightline: document.getElementById("toggleSightline"),
    cycleScreenMode: document.getElementById("cycleScreenMode"),
    toggleAtmosDrawer: document.getElementById("toggleAtmosDrawer"),
    atmosDrawer: document.getElementById("atmosDrawer"),
    seatTelemetry: document.getElementById("seatTelemetry"),
    toggleTelCollapse: document.getElementById("toggleTelCollapse"),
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

  function money(n) {
    return `₹${n.toLocaleString("en-IN")}`;
  }

  function showNotice(msg, highlight = false) {
    const span = els.bookingNotice.querySelector("span");
    if (span) span.innerHTML = msg;
    els.bookingNotice.classList.toggle("highlight", highlight);
  }

  function showToast(msg, isInfo = false) {
    els.hudToast.textContent = msg;
    els.hudToast.classList.remove("hidden", "info");
    if (isInfo) els.hudToast.classList.add("info");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => els.hudToast.classList.add("hidden"), 2600);
  }

  function setTheme(theme) {
    state.theme = theme;
    document.body.setAttribute("data-theme", theme);
    const isDark = theme === "dark";
    els.themeToggleBtn.setAttribute("aria-pressed", String(isDark));
    els.themeIcon.innerHTML = isDark ? SUN_SVG : MOON_SVG;
    els.themeLabel.textContent = isDark ? "Light mode" : "Dark mode";
  }

  function setViewMode(mode) {
    state.viewMode = mode;
    els.workspace.classList.remove("mode-split", "mode-2d", "mode-3d");
    els.workspace.classList.add(`mode-${mode}`);
    document.body.classList.toggle("pure-2d", mode === "2d");
    document.body.classList.toggle("mode-3d-open", mode === "3d");
    document.body.classList.toggle("mode-split-open", mode === "split");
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

  const DEMO_STORAGE_KEY = "bestview_demo_booked_v1";

  function loadDemoBooked() {
    try {
      const raw = localStorage.getItem(DEMO_STORAGE_KEY);
      return raw ? new Set(JSON.parse(raw)) : new Set();
    } catch (_) {
      return new Set();
    }
  }

  function saveDemoBooked(set) {
    try {
      localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify([...set]));
    } catch (_) {}
  }

  async function fetchTheater() {
    const res = await fetch("/api/theater");
    if (!res.ok) throw new Error("Failed to load theater data");
    state.theater = await res.json();
    const demoBooked = loadDemoBooked();
    if (demoBooked.size > 0) {
      for (const s of state.theater.seats) {
        if (demoBooked.has(s.id)) s.status = "sold";
      }
      if (state.selectedIds.size === 1 && state.selectedIds.has("M13") && demoBooked.has("M13")) {
        state.selectedIds.clear();
      }
    }
    renderShowtimes();
    renderSeatChart();
    updateBookingSummary();
    updateTelemetry(state.focusedSeatId);
    if (viewer) {
      viewer.setTheaterData(state.theater);
      viewer.updateSeatsState(state.selectedIds, state.focusedSeatId, null);
    }
  }

  function renderShowtimes() {
    els.showtimesList.innerHTML = "";
    state.theater.showtimes.forEach((st) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "showtime-pill" + (st.time === state.activeTime ? " active" : "");
      btn.innerHTML = `<span>${st.time}</span>${st.format !== "2D" ? `<small>${st.format}</small>` : ""}`;
      btn.addEventListener("click", () => {
        state.activeTime = st.time;
        document.querySelectorAll(".showtime-pill").forEach(p => p.classList.remove("active"));
        btn.classList.add("active");
        els.summaryTimeText.textContent = `Sun, 20 Dec · ${st.time}`;
        showNotice(`Previewing showtime <strong>${st.time}</strong> (${st.format}).`, false);
      });
      els.showtimesList.appendChild(btn);
    });
  }

  function syncSeatButtonContent(btn, seat) {
    if (seat.status === "sold") {
      btn.classList.add("sold");
      btn.innerHTML = "×";
      btn.title = `${seat.id} · Taken (figurine in 3D)`;
      return;
    }
    const isSel = state.selectedIds.has(seat.id);
    btn.classList.toggle("selected", isSel);
    btn.classList.toggle("focused", state.focusedSeatId === seat.id);
    btn.innerHTML = isSel ? CHECK_SVG : String(seat.number);
    btn.title = `${seat.id} · ${seat.section_label} ${money(seat.price)} · Score ${seat.score}/100`;
  }

  function makeSeatButton(seat) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "seat-btn";
    btn.dataset.id = seat.id;
    if (seat.status !== "sold") {
      if (seat.status === "bestseller") btn.classList.add("bestseller");
      if (seat.number === 13 && seat.row !== "A") btn.classList.add("center-seat");
    }
    syncSeatButtonContent(btn, seat);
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
      div.innerHTML = `<span>${text}</span><button type="button" class="sec-3d-btn" data-zone="${zone}">3D Top</button>`;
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
        <div class="split-tag">PICTURE PERFECT · ₹480</div>
        <span></span>
        <div class="split-tag">PRIME ₹420</div>
      `;
      els.seatChart.appendChild(div);
    };

    // Order rows from front (P closest to top Screen SVG) -> wait! Keep exact INOX CC2 order:
    // Screen sits at top in afterlight., so let's render P..A closest-to-screen?
    // Wait: user screenshot explicitly has row P closest to screen and A at the back!
    // Putting P right beneath the top Screen SVG matches REAL auditorium geometry (front row next to screen!).
    const rowsScreenFirst = [...t.rows].reverse();
    let lastLabel = "";
    for (const r of rowsScreenFirst) {
      if (r.label === "P" && lastLabel !== "classic") {
        addBanner("Classic · ₹350", "classic"); lastLabel = "classic";
      } else if (r.label === "N" && lastLabel !== "prime") {
        addBanner("Prime · ₹420", "prime"); lastLabel = "prime";
      } else if (r.label === "H" && lastLabel !== "split") {
        addSplitBanner(); lastLabel = "split";
      } else if (r.label === "E" && lastLabel !== "prime_plus") {
        addBanner("Prime Plus · ₹480", "prime_plus"); lastLabel = "prime_plus";
      } else if (r.label === "A" && lastLabel !== "recliner") {
        addBanner("Recliner · ₹700", "recliner"); lastLabel = "recliner";
      }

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
    const byId = new Map(state.theater.seats.map(s => [s.id, s]));
    document.querySelectorAll(".seat-btn").forEach(btn => {
      const seat = byId.get(btn.dataset.id);
      if (seat) syncSeatButtonContent(btn, seat);
    });
  }

  function handleSeatClick(seat) {
    if (seat.status === "sold") {
      showToast(`Seat ${seat.id} is occupied — choose an empty seat`, false);
      showNotice(`Seat <strong>${seat.id}</strong> is already taken.`, true);
      return;
    }

    if (state.selectedIds.has(seat.id)) {
      state.selectedIds.delete(seat.id);
      if (state.focusedSeatId === seat.id) {
        state.focusedSeatId = state.selectedIds.size
          ? [...state.selectedIds][state.selectedIds.size - 1]
          : seat.id;
      }
      showNotice(`Removed seat <strong>${seat.id}</strong>.`, false);
    } else if (state.selectedIds.size >= MAX_SEATS) {
      showToast(`Maximum ${MAX_SEATS} seats per showing`, false);
      showNotice(`You can select up to ${MAX_SEATS} seats per showing.`, true);
      return;
    } else {
      state.selectedIds.add(seat.id);
      state.focusedSeatId = seat.id;
      showNotice(`Selected <strong>${seat.id}</strong> (${seat.section_label} · ${money(seat.price)}).`, false);
    }

    refreshSeatClasses();
    updateBookingSummary();
    updateTelemetry(state.focusedSeatId);

    if (viewer) {
      viewer.updateSeatsState(state.selectedIds, state.focusedSeatId, null);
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

  function updateBookingSummary() {
    const seats = state.theater.seats
      .filter(s => state.selectedIds.has(s.id))
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));

    const subtotal = seats.reduce((sum, s) => sum + s.price, 0);
    const fee = seats.length * FEE_PER_TICKET;
    const total = subtotal + fee;

    els.ticketCount.textContent = String(seats.length);
    els.subtotalPrice.textContent = money(subtotal);
    els.feePrice.textContent = money(fee);
    els.totalPrice.textContent = money(total);
    els.bookNowBtn.disabled = seats.length === 0;
    els.clearSelectionBtn.style.visibility = seats.length > 0 ? "visible" : "hidden";

    if (seats.length === 0) {
      els.selectedSummary.innerHTML = `<p class="al-empty-note">No seats selected yet.</p>`;
    } else {
      els.selectedSummary.innerHTML = seats
        .map(s => `<span class="al-seat-pill">${s.id}</span>`)
        .join("");
    }
  }

  function openReviewModal(stage) {
    state.modalStage = stage;
    if (stage === "review") {
      els.stepSeats.removeAttribute("aria-current");
      els.stepReview.setAttribute("aria-current", "step");
      const seats = state.theater.seats.filter(s => state.selectedIds.has(s.id));
      const subtotal = seats.reduce((sum, s) => sum + s.price, 0);
      const total = subtotal + seats.length * FEE_PER_TICKET;
      const ticketLabel = `${seats.length} ${seats.length === 1 ? "ticket" : "tickets"}`;
      els.dialogTitle.textContent = "Review your tickets";
      els.dialogSubtitle.textContent = "Check your showing and seats. Confirming places figurines on these seats in 3D.";
      els.dialogBox.innerHTML = `
        <strong>Dune: Part Three</strong><br>
        Sun, 20 Dec · ${state.activeTime}<br>
        ${ticketLabel} · ${seats.map(s => s.id).join(", ")}
        <div class="al-dialog-total">Total: ${money(total)}</div>
      `;
      els.dialogConfirmBtn.textContent = "Confirm demo booking";
      if (!els.reviewDialog.open) els.reviewDialog.showModal();
    } else if (stage === "done") {
      els.dialogTitle.textContent = "Demo booking complete";
      els.dialogSubtitle.textContent = "No payment was taken. Your booked seats now show seated figurines in 3D View.";
      els.dialogConfirmBtn.textContent = "Back to seat map";
    } else {
      els.stepReview.removeAttribute("aria-current");
      els.stepSeats.setAttribute("aria-current", "step");
      if (els.reviewDialog.open) els.reviewDialog.close();
    }
  }

  async function updateTelemetry(seatId) {
    const seat = state.theater.seats.find(s => s.id === seatId);
    if (!seat) return;
    els.telSeatId.textContent = seat.id;
    els.telSection.textContent = `${seat.section_label} · ${money(seat.price)}`;
    els.telSweetSpot.textContent = seat.sweet_spot;
    els.telScore.textContent = Math.round(seat.score);
    els.telDist.textContent = `${seat.distance_ft.toFixed(1)} ft`;
    els.telOffset.textContent = Math.abs(seat.offset_deg) < 0.2 ? "0.0° Ctr" : `${seat.offset_deg > 0 ? "+" : ""}${seat.offset_deg.toFixed(1)}°`;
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
      // Base metrics remain visible
    }
  }

  function wireControls() {
    els.themeToggleBtn.addEventListener("click", () => {
      setTheme(state.theme === "light" ? "dark" : "light");
    });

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
    els.summary3dBtn.addEventListener("click", () => {
      setViewMode("3d");
      if (viewer && state.focusedSeatId) {
        viewer.panToSeat(state.focusedSeatId, 4.0);
        setCamChipActive("seat_eye");
        els.camModeLabel.textContent = `Seat ${state.focusedSeatId} · 4 ft Back (Zoom 2–6 ft)`;
      } else {
        jumpToZone(state.activeZone);
      }
    });
    els.backTo2dBtn.addEventListener("click", () => setViewMode("2d"));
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

    document.querySelectorAll(".zoom-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        const z = parseFloat(btn.dataset.zoom);
        if (viewer.cam.mode !== "seat_pan") {
          viewer.panToSeat(state.focusedSeatId, z);
        } else {
          viewer.setZoomDistance(z);
        }
        els.camModeLabel.textContent = `Seat ${state.focusedSeatId} · ${z} ft View`;
        updateZoomHUD(z);
      });
    });
    els.zoomSlider.addEventListener("input", () => {
      const z = parseFloat(els.zoomSlider.value);
      viewer.setZoomDistance(z);
      els.zoomFeetLabel.textContent = `${z.toFixed(1)} ft`;
    });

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
      const hidden = els.atmosDrawer.classList.toggle("hidden");
      els.toggleAtmosDrawer.textContent = hidden ? "Dolby Atmos Delays ▾" : "Dolby Atmos Delays ▴";
    });

    if (els.toggleTelCollapse && els.seatTelemetry) {
      els.toggleTelCollapse.addEventListener("click", () => {
        const collapsed = els.seatTelemetry.classList.toggle("mobile-collapsed");
        els.toggleTelCollapse.setAttribute("aria-expanded", String(!collapsed));
        els.toggleTelCollapse.textContent = collapsed ? "Details ▴" : "Hide ▾";
      });
    }

    els.clearSelectionBtn.addEventListener("click", () => {
      state.selectedIds.clear();
      refreshSeatClasses();
      updateBookingSummary();
      viewer.updateSeatsState(state.selectedIds, state.focusedSeatId, null);
    });

    els.bookNowBtn.addEventListener("click", () => {
      if (state.selectedIds.size > 0) openReviewModal("review");
    });

    els.dialogCloseBtn.addEventListener("click", () => openReviewModal(null));
    els.reviewDialog.addEventListener("cancel", (e) => {
      e.preventDefault();
      openReviewModal(null);
    });
    els.dialogConfirmBtn.addEventListener("click", async () => {
      if (state.modalStage === "done") {
        openReviewModal(null);
        return;
      }
      const ids = [...state.selectedIds];
      if (!ids.length) {
        openReviewModal(null);
        return;
      }
      const res = await fetch("/api/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seats: ids }),
      });
      if (res.ok) {
        const data = await res.json();
        const demoBooked = loadDemoBooked();
        for (const id of data.booked || []) demoBooked.add(id);
        saveDemoBooked(demoBooked);
        state.selectedIds.clear();
        await fetchTheater();
        openReviewModal("done");
        showNotice(`Booked <strong>${data.booked.join(", ")}</strong> — figurines placed in 3D View!`, true);
      }
    });

    els.resetSeatsBtn.addEventListener("click", async () => {
      await fetch("/api/reset", { method: "POST" });
      saveDemoBooked(new Set());
      state.selectedIds = new Set(["M13"]);
      state.focusedSeatId = "M13";
      await fetchTheater();
      showNotice("Restored original INOX CC2 seating chart.", false);
    });
  }

  async function init() {
    const canvas = document.getElementById("glCanvas");
    viewer = new window.Theater3D(canvas, {
      onSeatClick: (seat) => handleSeatClick(seat),
      onZoomChange: (dist) => updateZoomHUD(dist),
    });
    wireControls();
    setTheme("light");
    setViewMode("2d");
    await fetchTheater();
    viewer.setZoneTopView("prime");
  }

  init().catch(err => {
    console.error(err);
    showToast("Could not connect to Rust backend");
  });
})();
