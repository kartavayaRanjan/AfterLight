use crate::theater::{Seat, Speaker, Theater};

const SPEED_OF_SOUND_FT_PER_SEC: f32 = 1125.33; // ~343 m/s at 20°C

#[derive(Clone, Debug)]
pub struct SpeakerMetric {
    pub id: String,
    pub name: String,
    pub channel: String,
    pub kind: &'static str,
    pub distance_ft: f32,
    pub delay_ms: f32,
    pub level_db: f32, // relative to nominal reference distance (35 ft)
}

#[derive(Clone, Debug)]
pub struct SeatMetrics {
    pub seat_id: String,
    pub distance_to_screen_ft: f32,
    pub horizontal_offset_deg: f32,
    pub horizontal_fov_deg: f32,
    pub vertical_fov_deg: f32,
    pub neck_tilt_deg: f32, // positive = looking upward, negative = looking down
    pub sightline_clear: bool,
    pub min_head_clearance_ft: f32,
    pub stereo_balance_pct: f32, // 0 = dead balanced, -100 = hard left, +100 = hard right
    pub surround_immersion: f32, // 0..100
    pub acoustic_score: f32,     // 0..100
    pub visual_score: f32,       // 0..100
    pub overall_score: f32,      // 0..100
    pub sweet_spot_label: &'static str,
    pub speaker_metrics: Vec<SpeakerMetric>,
}

fn dist3(ax: f32, ay: f32, az: f32, bx: f32, by: f32, bz: f32) -> f32 {
    let dx = ax - bx;
    let dy = ay - by;
    let dz = az - bz;
    (dx * dx + dy * dy + dz * dz).sqrt()
}

pub fn compute_seat_metrics(theater: &Theater, seat: &Seat) -> SeatMetrics {
    let screen = &theater.screen;
    let screen_center_y = screen.bottom_y + screen.height * 0.5;
    let screen_left_x = -screen.width * 0.5;
    let screen_right_x = screen.width * 0.5;
    let screen_edge_z = screen.center_z + screen.curve_depth;
    let screen_top_y = screen.bottom_y + screen.height;
    let screen_bottom_y = screen.bottom_y;

    let ex = seat.x;
    let ey = seat.eye_y;
    let ez = seat.z;

    let distance_to_screen_ft = dist3(ex, ey, ez, 0.0, screen_center_y, screen.center_z);

    // Horizontal offset angle from dead-center screen axis (0 deg = seat 13!)
    let horiz_dz = (ez - screen.center_z).max(0.1);
    let horizontal_offset_deg = (ex / horiz_dz).atan().to_degrees();

    // Horizontal FOV spanning curved left/right edges of the screen
    let ang_left = (screen_left_x - ex).atan2(ez - screen_edge_z);
    let ang_right = (screen_right_x - ex).atan2(ez - screen_edge_z);
    let horizontal_fov_deg = (ang_right - ang_left).abs().to_degrees();

    // Vertical FOV & neck tilt (to screen center)
    let ang_top = (screen_top_y - ey).atan2(horiz_dz);
    let ang_bot = (screen_bottom_y - ey).atan2(horiz_dz);
    let vertical_fov_deg = (ang_top - ang_bot).abs().to_degrees();
    let neck_tilt_deg = (screen_center_y - ey).atan2(horiz_dz).to_degrees();

    // Ray-cast sightline clearance against row directly in front toward bottom edge of screen
    let mut min_clearance = 10.0f32;
    for other in &theater.seats {
        // Only check seats closer to screen and roughly within ±2.1 ft horizontally
        if other.z < seat.z - 1.5 && (other.x - seat.x).abs() < 1.8 {
            let t = (other.z - seat.z) / (screen.center_z - seat.z);
            let ray_y = ey + t * (screen_bottom_y - ey);
            let blocker_top_y = if matches!(other.status, crate::theater::SeatStatus::Sold) {
                other.eye_y + 0.52 // head crown height of seated figurine
            } else {
                other.y + 3.45 // empty seat backrest height
            };
            let clearance = ray_y - blocker_top_y;
            if clearance < min_clearance {
                min_clearance = clearance;
            }
        }
    }
    let sightline_clear = min_clearance > 0.05;

    // Speaker array acoustics (inverse-square attenuation + arrival delay)
    let mut speaker_metrics: Vec<SpeakerMetric> = Vec::with_capacity(theater.speakers.len());
    let mut min_dist = f32::MAX;
    let mut left_energy = 0.0f32;
    let mut right_energy = 0.0f32;
    let mut surr_energy = 0.0f32;
    let mut atmos_energy = 0.0f32;

    for spk in &theater.speakers {
        let d = dist3(ex, ey, ez, spk.x, spk.y, spk.z).max(1.0);
        if d < min_dist {
            min_dist = d;
        }
        // Relative to 38 ft nominal reference room center
        let level_db = -20.0 * (d / 38.0).log10();
        let delay_ms = (d / SPEED_OF_SOUND_FT_PER_SEC) * 1000.0;
        let energy = 1.0 / (d * d);

        match spk.kind {
            "surround" | "rear" => surr_energy += energy,
            "atmos" => atmos_energy += energy,
            _ => {}
        }
        if spk.x < -1.0 {
            left_energy += energy;
        } else if spk.x > 1.0 {
            right_energy += energy;
        }

        speaker_metrics.push(SpeakerMetric {
            id: spk.id.clone(),
            name: spk.name.clone(),
            channel: spk.channel.clone(),
            kind: spk.kind,
            distance_ft: d,
            delay_ms,
            level_db,
        });
    }

    // Stereo balance (-100 left .. 0 balanced .. +100 right)
    let lr_sum = (left_energy + right_energy).max(1e-6);
    let stereo_balance_pct = ((right_energy - left_energy) / lr_sum) * 100.0;

    // Surround & Atmos immersion (peaks around middle rows F-M center)
    let norm_surr = (surr_energy / 0.009).clamp(0.0, 1.0);
    let norm_atmos = (atmos_energy / 0.0042).clamp(0.0, 1.0);
    let balance_penalty = (stereo_balance_pct.abs() / 42.0).clamp(0.0, 1.0);
    let surround_immersion = ((norm_surr * 0.55 + norm_atmos * 0.45) * 100.0 - balance_penalty * 24.0)
        .clamp(38.0, 99.0);

    // Visual score: SMPTE ideal horizontal FOV ~40-65°, center offset 0°, gentle neck tilt (+2° to +12°)
    let center_score = 100.0 - (horizontal_offset_deg.abs() * 2.1).min(55.0);
    let fov_ideal = 66.0f32;
    let fov_score = 100.0 - ((horizontal_fov_deg - fov_ideal).abs() * 1.15).min(50.0);
    let tilt_penalty = if neck_tilt_deg > 14.0 {
        (neck_tilt_deg - 14.0) * 2.4
    } else if neck_tilt_deg < 0.0 {
        (-neck_tilt_deg) * 1.8
    } else {
        0.0
    };
    let visual_score = (center_score * 0.48 + fov_score * 0.42 + (100.0 - tilt_penalty) * 0.10)
        .clamp(30.0, 100.0);

    // Acoustic score: balance + surround immersion + ideal distance from LCR array (~26-54 ft)
    let dist_ideal_score = 100.0 - ((distance_to_screen_ft - 38.0).abs() * 1.1).min(45.0);
    let balance_score = 100.0 - (stereo_balance_pct.abs() * 1.65).min(50.0);
    let acoustic_score = (balance_score * 0.45 + surround_immersion * 0.35 + dist_ideal_score * 0.20)
        .clamp(35.0, 100.0);

    // Overall weighted score
    let overall_score = (visual_score * 0.62 + acoustic_score * 0.38).clamp(32.0, 99.5);

    let sweet_spot_label = if overall_score >= 92.0 {
        "Director's Sweet Spot"
    } else if overall_score >= 85.0 {
        "Prime Immersion"
    } else if overall_score >= 76.0 {
        "Great Balance"
    } else if overall_score >= 66.0 {
        "Good View"
    } else {
        "Off-Axis / Steep Angle"
    };

    SeatMetrics {
        seat_id: seat.id.clone(),
        distance_to_screen_ft,
        horizontal_offset_deg,
        horizontal_fov_deg,
        vertical_fov_deg,
        neck_tilt_deg,
        sightline_clear,
        min_head_clearance_ft: min_clearance,
        stereo_balance_pct,
        surround_immersion,
        acoustic_score,
        visual_score,
        overall_score,
        sweet_spot_label,
        speaker_metrics,
    }
}

pub fn json_escape(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c => out.push(c),
        }
    }
    out
}

pub fn speakers_to_json(speakers: &[Speaker]) -> String {
    let mut out = String::from("[");
    for (i, spk) in speakers.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            r#"{{"id":"{}","name":"{}","channel":"{}","kind":"{}","x":{:.2},"y":{:.2},"z":{:.2}}}"#,
            json_escape(&spk.id),
            json_escape(&spk.name),
            json_escape(&spk.channel),
            spk.kind,
            spk.x,
            spk.y,
            spk.z
        ));
    }
    out.push(']');
    out
}

pub fn seat_metrics_to_json(m: &SeatMetrics) -> String {
    let mut spks = String::from("[");
    for (i, sm) in m.speaker_metrics.iter().enumerate() {
        if i > 0 {
            spks.push(',');
        }
        spks.push_str(&format!(
            r#"{{"id":"{}","name":"{}","channel":"{}","kind":"{}","distance_ft":{:.2},"delay_ms":{:.2},"level_db":{:.2}}}"#,
            json_escape(&sm.id),
            json_escape(&sm.name),
            json_escape(&sm.channel),
            sm.kind,
            sm.distance_ft,
            sm.delay_ms,
            sm.level_db
        ));
    }
    spks.push(']');

    format!(
        r#"{{"seat_id":"{}","distance_to_screen_ft":{:.2},"horizontal_offset_deg":{:.2},"horizontal_fov_deg":{:.2},"vertical_fov_deg":{:.2},"neck_tilt_deg":{:.2},"sightline_clear":{},"min_head_clearance_ft":{:.2},"stereo_balance_pct":{:.2},"surround_immersion":{:.1},"acoustic_score":{:.1},"visual_score":{:.1},"overall_score":{:.1},"sweet_spot_label":"{}","speakers":{}}}"#,
        json_escape(&m.seat_id),
        m.distance_to_screen_ft,
        m.horizontal_offset_deg,
        m.horizontal_fov_deg,
        m.vertical_fov_deg,
        m.neck_tilt_deg,
        m.sightline_clear,
        m.min_head_clearance_ft,
        m.stereo_balance_pct,
        m.surround_immersion,
        m.acoustic_score,
        m.visual_score,
        m.overall_score,
        json_escape(m.sweet_spot_label),
        spks
    )
}
