use std::collections::HashSet;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SectionKind {
    Recliner,
    PrimePlus,
    PicturePerfect,
    Prime,
    Classic,
}

impl SectionKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            SectionKind::Recliner => "recliner",
            SectionKind::PrimePlus => "prime_plus",
            SectionKind::PicturePerfect => "picture_perfect",
            SectionKind::Prime => "prime",
            SectionKind::Classic => "classic",
        }
    }

    pub fn label(&self) -> &'static str {
        match self {
            SectionKind::Recliner => "RECLINER",
            SectionKind::PrimePlus => "PRIME PLUS",
            SectionKind::PicturePerfect => "PICTURE PERFECT",
            SectionKind::Prime => "PRIME",
            SectionKind::Classic => "CLASSIC",
        }
    }

    pub fn price(&self) -> u32 {
        match self {
            SectionKind::Recliner => 700,
            SectionKind::PrimePlus => 480,
            SectionKind::PicturePerfect => 480,
            SectionKind::Prime => 420,
            SectionKind::Classic => 350,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum SeatStatus {
    Available,
    Sold,
    Bestseller,
}

impl SeatStatus {
    pub fn as_str(&self) -> &'static str {
        match self {
            SeatStatus::Available => "available",
            SeatStatus::Sold => "sold",
            SeatStatus::Bestseller => "bestseller",
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum BlockKind {
    Left,
    Center,
    Right,
    Recliner,
}

impl BlockKind {
    pub fn as_str(&self) -> &'static str {
        match self {
            BlockKind::Left => "left",
            BlockKind::Center => "center",
            BlockKind::Right => "right",
            BlockKind::Recliner => "recliner",
        }
    }
}

#[derive(Clone, Debug)]
pub struct Seat {
    pub id: String,
    pub row: String,
    pub row_index: usize,
    pub number: u32,
    pub section: SectionKind,
    pub block: BlockKind,
    pub price: u32,
    pub status: SeatStatus,
    pub initial_status: SeatStatus,
    /// Center position of the seat base on its riser (in feet).
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub width: f32,
    pub depth: f32,
    /// Seated eye height in world Y (feet).
    pub eye_y: f32,
    /// Slight inward toe-in yaw angle toward screen center (radians).
    pub yaw: f32,
    /// Deterministic figurine variant for sold seats (0..=5).
    pub figurine_variant: u8,
}

#[derive(Clone, Debug)]
pub struct RowDef {
    pub label: String,
    pub row_index: usize,
    pub z: f32,
    pub y: f32,
    pub depth: f32,
    pub section_label: String,
    pub price_label: String,
    pub has_split_header: bool,
    pub is_recliner: bool,
}

#[derive(Clone, Debug)]
pub struct Speaker {
    pub id: String,
    pub name: String,
    pub channel: String,
    pub x: f32,
    pub y: f32,
    pub z: f32,
    pub kind: &'static str, // "screen", "sub", "surround", "rear", "atmos"
}

#[derive(Clone, Debug)]
pub struct ScreenSpec {
    pub width: f32,
    pub height: f32,
    pub bottom_y: f32,
    pub center_z: f32,
    pub curve_depth: f32, // edge bends toward audience (+Z) by this many feet
}

#[derive(Clone, Debug)]
pub struct ProjectorSpec {
    pub x: f32,
    pub y: f32,
    pub z: f32,
}

#[derive(Clone, Debug)]
pub struct RoomSpec {
    pub width: f32,
    pub length: f32,
    pub front_ceiling_y: f32,
    pub rear_ceiling_y: f32,
}

#[derive(Clone, Debug)]
pub struct Showtime {
    pub time: &'static str,
    pub format: &'static str,
    pub selected: bool,
}

#[derive(Clone, Debug)]
pub struct Theater {
    pub name: String,
    pub screen_name: String,
    pub movie: String,
    pub movie_subtitle: String,
    pub date_label: String,
    pub room: RoomSpec,
    pub screen: ScreenSpec,
    pub projector: ProjectorSpec,
    pub rows: Vec<RowDef>,
    pub seats: Vec<Seat>,
    pub speakers: Vec<Speaker>,
    pub showtimes: Vec<Showtime>,
}

fn sold_set(nums: &[u32]) -> HashSet<u32> {
    nums.iter().copied().collect()
}

fn range_vec(start: u32, end: u32) -> Vec<u32> {
    (start..=end).collect()
}

pub fn build_inox_cc2() -> Theater {
    let room = RoomSpec {
        width: 56.0,         // -28 ft to +28 ft
        length: 82.0,        // 0 ft (screen wall) to 82 ft (rear wall)
        front_ceiling_y: 29.0,
        rear_ceiling_y: 32.5,
    };

    let screen = ScreenSpec {
        width: 46.0,
        height: 20.4,
        bottom_y: 4.1,
        center_z: 1.6,
        curve_depth: 2.6,
    };

    let projector = ProjectorSpec {
        x: 0.0,
        y: 26.8,
        z: 81.2,
    };

    // Row definitions ordered from back (A) to front (P) just like the booking site
    let row_configs: Vec<(&str, f32, f32, f32, &str, &str, bool, bool)> = vec![
        ("A", 75.5, 14.3, 5.2, "RECLINER ROWS", "₹700", false, true),
        ("B", 69.0, 13.0, 3.6, "PRIME PLUS ROWS", "₹480", false, false),
        ("C", 65.4, 12.05, 3.6, "PRIME PLUS ROWS", "₹480", false, false),
        ("D", 61.8, 11.1, 3.6, "PRIME PLUS ROWS", "₹480", false, false),
        ("E", 58.2, 10.15, 3.6, "PRIME PLUS ROWS", "₹480", false, false),
        ("F", 54.0, 9.05, 3.6, "PICTURE PERFECT", "₹480", true, false),
        ("G", 50.4, 8.1, 3.6, "PICTURE PERFECT", "₹480", true, false),
        ("H", 46.8, 7.15, 3.6, "PICTURE PERFECT", "₹480", true, false),
        ("I", 41.6, 5.9, 3.6, "PRIME ROWS", "₹420", false, false),
        ("J", 38.0, 5.05, 3.6, "PRIME ROWS", "₹420", false, false),
        ("K", 34.4, 4.2, 3.6, "PRIME ROWS", "₹420", false, false),
        ("L", 30.8, 3.35, 3.6, "PRIME ROWS", "₹420", false, false),
        ("M", 27.2, 2.5, 3.6, "PRIME ROWS", "₹420", false, false),
        ("N", 23.6, 1.65, 3.6, "PRIME ROWS", "₹420", false, false),
        ("O", 20.0, 0.85, 3.6, "CLASSIC ROWS", "₹350", false, false),
        ("P", 16.4, 0.0, 3.6, "CLASSIC ROWS", "₹350", false, false),
    ];

    let rows: Vec<RowDef> = row_configs
        .iter()
        .enumerate()
        .map(|(idx, &(label, z, y, depth, sec_lbl, price_lbl, split, is_rec))| RowDef {
            label: label.to_string(),
            row_index: idx,
            z,
            y,
            depth,
            section_label: sec_lbl.to_string(),
            price_label: price_lbl.to_string(),
            has_split_header: split,
            is_recliner: is_rec,
        })
        .collect();

    let mut seats = Vec::with_capacity(320);

    // Helper for deterministic figurine look
    let hash_variant = |r: usize, n: u32| -> u8 {
        ((r.wrapping_mul(31) + n as usize * 17 + 7) % 6) as u8
    };

    // Exact seat statuses transcribed from the uploaded INOX City Centre II screenshot
    for row in &rows {
        let r_idx = row.row_index;
        let rl = row.label.as_str();

        if rl == "A" {
            // Row A: 17 wide recliner seats; sold: 1-5, 7-13, 15-16; bestseller blue: 6, 14, 17
            let sold = sold_set(&[1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12, 13, 15, 16]);
            let best = sold_set(&[6, 14, 17]);
            let pitch = 2.55f32;
            for num in 1..=17u32 {
                let x = (num as f32 - 9.0) * pitch;
                let status = if sold.contains(&num) {
                    SeatStatus::Sold
                } else if best.contains(&num) {
                    SeatStatus::Bestseller
                } else {
                    SeatStatus::Available
                };
                // Gentle inward toe-in for side recliners
                let yaw = (-x / (row.z * 1.4)).clamp(-0.22, 0.22);
                seats.push(Seat {
                    id: format!("A{}", num),
                    row: "A".to_string(),
                    row_index: r_idx,
                    number: num,
                    section: SectionKind::Recliner,
                    block: BlockKind::Recliner,
                    price: SectionKind::Recliner.price(),
                    status,
                    initial_status: status,
                    x,
                    y: row.y,
                    z: row.z,
                    width: 2.25,
                    depth: 2.75,
                    eye_y: row.y + 4.15,
                    yaw,
                    figurine_variant: hash_variant(r_idx, num),
                });
            }
            continue;
        }

        // Standard rows B..=P with exact left (1-4), center (7-19), right (22-25) blocks
        let (left_exists, center_section, side_section) = match rl {
            "B" | "C" | "D" | "E" => (true, SectionKind::PrimePlus, SectionKind::PrimePlus),
            "F" | "G" | "H" => (true, SectionKind::PicturePerfect, SectionKind::Prime),
            "I" | "J" => (true, SectionKind::Prime, SectionKind::Prime),
            "K" | "L" | "M" | "N" => (false, SectionKind::Prime, SectionKind::Prime),
            "O" | "P" => (false, SectionKind::Classic, SectionKind::Classic),
            _ => (false, SectionKind::Prime, SectionKind::Prime),
        };

        let sold: HashSet<u32> = match rl {
            "B" => sold_set(&[3, 4, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 22, 23]),
            "C" => sold_set(&[4, 9, 10, 11, 12, 13, 22, 23]),
            "D" => sold_set(&range_vec(7, 18)),
            "E" => sold_set(&range_vec(7, 18)),
            "F" => {
                let mut v = range_vec(7, 19);
                v.extend(22..=25);
                sold_set(&v)
            }
            "G" => {
                let mut v = range_vec(7, 16);
                v.extend([18, 19, 22, 23]);
                sold_set(&v)
            }
            "H" => {
                let mut v = vec![3, 4, 7, 8];
                v.extend(10..=19);
                sold_set(&v)
            }
            "I" => sold_set(&range_vec(7, 18)),
            "J" => sold_set(&range_vec(8, 19)),
            "K" => sold_set(&[9, 10, 12, 13, 15, 18, 19]),
            "L" => sold_set(&[12, 13, 14]),
            "M" => HashSet::new(),
            "N" => HashSet::new(),
            "O" => sold_set(&[7]),
            "P" => HashSet::new(),
            _ => HashSet::new(),
        };

        let best: HashSet<u32> = match rl {
            "C" => sold_set(&[7, 8, 14, 15, 16, 17, 18, 19]),
            _ => HashSet::new(),
        };

        let pitch = 2.0f32;

        let push_seat = |seats: &mut Vec<Seat>, num: u32, block: BlockKind, sec: SectionKind, x: f32| {
            let status = if sold.contains(&num) {
                SeatStatus::Sold
            } else if best.contains(&num) {
                SeatStatus::Bestseller
            } else {
                SeatStatus::Available
            };
            // Subtle ergonomic toe-in toward screen center on outer wings
            let yaw = if block == BlockKind::Center {
                (-x / (row.z * 2.5)).clamp(-0.09, 0.09)
            } else {
                (-x / (row.z * 1.55)).clamp(-0.24, 0.24)
            };
            seats.push(Seat {
                id: format!("{}{}", rl, num),
                row: rl.to_string(),
                row_index: r_idx,
                number: num,
                section: sec,
                block,
                price: sec.price(),
                status,
                initial_status: status,
                x,
                y: row.y,
                z: row.z,
                width: 1.78,
                depth: 1.92,
                eye_y: row.y + 3.85,
                yaw,
                figurine_variant: hash_variant(r_idx, num),
            });
        };

        // Left block 1..=4
        if left_exists {
            for num in 1..=4u32 {
                // seat 7 is at -12.0; leave clear aisle of 3.9 ft -> seat 4 at -17.8
                let x = -12.0 - 5.8 - (4 - num) as f32 * pitch;
                push_seat(&mut seats, num, BlockKind::Left, side_section, x);
            }
        }

        // Center block 7..=19 (seat 13 is EXACTLY x = 0.0 ft dead center!)
        for num in 7..=19u32 {
            let x = (num as f32 - 13.0) * pitch;
            push_seat(&mut seats, num, BlockKind::Center, center_section, x);
        }

        // Right block 22..=25
        for num in 22..=25u32 {
            let x = 12.0 + 5.8 + (num - 22) as f32 * pitch;
            push_seat(&mut seats, num, BlockKind::Right, side_section, x);
        }
    }

    // Dolby Atmos 7.1.4 + Screen Array speaker positions (in feet)
    let speakers = vec![
        // Behind-screen LCR + Dual Subwoofers
        Speaker { id: "L".into(), name: "Left Main".into(), channel: "L".into(), x: -16.5, y: 13.5, z: 0.9, kind: "screen" },
        Speaker { id: "C".into(), name: "Center Dialogue".into(), channel: "C".into(), x: 0.0, y: 13.5, z: 0.7, kind: "screen" },
        Speaker { id: "R".into(), name: "Right Main".into(), channel: "R".into(), x: 16.5, y: 13.5, z: 0.9, kind: "screen" },
        Speaker { id: "LFE1".into(), name: "Subwoofer L".into(), channel: "LFE".into(), x: -9.5, y: 3.0, z: 0.8, kind: "sub" },
        Speaker { id: "LFE2".into(), name: "Subwoofer R".into(), channel: "LFE".into(), x: 9.5, y: 3.0, z: 0.8, kind: "sub" },
        // Side wall surround arrays (Left)
        Speaker { id: "SL1".into(), name: "Side Surround L1".into(), channel: "SL".into(), x: -27.4, y: 16.5, z: 28.0, kind: "surround" },
        Speaker { id: "SL2".into(), name: "Side Surround L2".into(), channel: "SL".into(), x: -27.4, y: 19.0, z: 45.0, kind: "surround" },
        Speaker { id: "SL3".into(), name: "Side Surround L3".into(), channel: "SL".into(), x: -27.4, y: 21.5, z: 62.0, kind: "surround" },
        // Side wall surround arrays (Right)
        Speaker { id: "SR1".into(), name: "Side Surround R1".into(), channel: "SR".into(), x: 27.4, y: 16.5, z: 28.0, kind: "surround" },
        Speaker { id: "SR2".into(), name: "Side Surround R2".into(), channel: "SR".into(), x: 27.4, y: 19.0, z: 45.0, kind: "surround" },
        Speaker { id: "SR3".into(), name: "Side Surround R3".into(), channel: "SR".into(), x: 27.4, y: 21.5, z: 62.0, kind: "surround" },
        // Rear wall surrounds
        Speaker { id: "RL".into(), name: "Rear Surround L".into(), channel: "RL".into(), x: -13.0, y: 23.0, z: 81.2, kind: "rear" },
        Speaker { id: "RR".into(), name: "Rear Surround R".into(), channel: "RR".into(), x: 13.0, y: 23.0, z: 81.2, kind: "rear" },
        // Ceiling Dolby Atmos overhead arrays
        Speaker { id: "ATL1".into(), name: "Atmos Top L1".into(), channel: "TFL".into(), x: -11.0, y: 29.5, z: 30.0, kind: "atmos" },
        Speaker { id: "ATR1".into(), name: "Atmos Top R1".into(), channel: "TFR".into(), x: 11.0, y: 29.5, z: 30.0, kind: "atmos" },
        Speaker { id: "ATL2".into(), name: "Atmos Top L2".into(), channel: "TRL".into(), x: -11.0, y: 31.0, z: 54.0, kind: "atmos" },
        Speaker { id: "ATR2".into(), name: "Atmos Top R2".into(), channel: "TRR".into(), x: 11.0, y: 31.0, z: 54.0, kind: "atmos" },
    ];

    let showtimes = vec![
        Showtime { time: "11:40 AM", format: "2D", selected: true },
        Showtime { time: "12:40 PM", format: "3D", selected: false },
        Showtime { time: "04:05 PM", format: "3D", selected: false },
        Showtime { time: "06:05 PM", format: "3D", selected: false },
        Showtime { time: "07:30 PM", format: "3D", selected: false },
        Showtime { time: "10:55 PM", format: "3D", selected: false },
    ];

    Theater {
        name: "INOX City Centre II, Rajarhat, Kolkata".to_string(),
        screen_name: "Audi 02 · Dolby Atmos · 4K Laser".to_string(),
        movie: "Dune: Part Three".to_string(),
        movie_subtitle: "Also showing: Avengers: Doomsday (20 Dec, 11:40 AM)".to_string(),
        date_label: "Sun 20 Dec".to_string(),
        room,
        screen,
        projector,
        rows,
        seats,
        speakers,
        showtimes,
    }
}
