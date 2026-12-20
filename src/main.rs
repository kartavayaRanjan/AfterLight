mod acoustics;
mod server;
mod theater;

use std::env;
use std::path::PathBuf;

fn locate_static_dir() -> PathBuf {
    let cwd_candidate = PathBuf::from("static");
    if cwd_candidate.is_dir() {
        return cwd_candidate;
    }
    if let Ok(exe) = env::current_exe() {
        let mut p = exe.parent().map(|d| d.to_path_buf());
        for _ in 0..4 {
            if let Some(dir) = p {
                let cand = dir.join("static");
                if cand.is_dir() {
                    return cand;
                }
                p = dir.parent().map(|d| d.to_path_buf());
            } else {
                break;
            }
        }
    }
    cwd_candidate
}

fn main() {
    let mut port: u16 = 7878;
    let args: Vec<String> = env::args().collect();
    let mut i = 1;
    while i < args.len() {
        if (args[i] == "--port" || args[i] == "-p") && i + 1 < args.len() {
            if let Ok(p) = args[i + 1].parse::<u16>() {
                port = p;
            }
            i += 2;
        } else {
            i += 1;
        }
    }

    let theater = theater::build_inox_cc2();
    let total_seats = theater.seats.len();
    let sold = theater.seats.iter().filter(|s| s.status == theater::SeatStatus::Sold).count();
    let static_dir = locate_static_dir();

    println!("==============================================================");
    println!("  {} · {}", theater.name, theater.screen_name);
    println!("  Seats modeled: {} ({} available, {} occupied)", total_seats, total_seats - sold, sold);
    println!("  Dolby Atmos speakers: {} | Zero-dep Rust engine", theater.speakers.len());
    println!("  Static assets: {}", static_dir.display());
    println!("==============================================================");

    if let Err(e) = server::run_server(port, theater, static_dir) {
        eprintln!("Failed to start server: {}", e);
        std::process::exit(1);
    }
}
