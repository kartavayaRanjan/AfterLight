use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};
use std::thread;

use crate::acoustics::{compute_seat_metrics, json_escape, seat_metrics_to_json, speakers_to_json};
use crate::theater::{SeatStatus, Theater};

pub struct AppState {
    pub theater: Mutex<Theater>,
    pub static_dir: PathBuf,
}

pub fn run_server(port: u16, theater: Theater, static_dir: PathBuf) -> std::io::Result<()> {
    let addr = format!("127.0.0.1:{}", port);
    let listener = TcpListener::bind(&addr)?;
    let state = Arc::new(AppState {
        theater: Mutex::new(theater),
        static_dir,
    });

    println!("  INOX CC2 3D Seat Visualizer running at http://{}", addr);
    println!("  Press Ctrl+C to stop.\n");

    for stream in listener.incoming() {
        match stream {
            Ok(stream) => {
                let st = Arc::clone(&state);
                thread::spawn(move || {
                    let _ = handle_client(stream, st);
                });
            }
            Err(e) => eprintln!("Connection error: {}", e),
        }
    }
    Ok(())
}

fn send_response(
    stream: &mut TcpStream,
    status: &str,
    content_type: &str,
    body: &[u8],
) -> std::io::Result<()> {
    let header = format!(
        "HTTP/1.1 {}\r\nContent-Type: {}\r\nContent-Length: {}\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n",
        status,
        content_type,
        body.len()
    );
    stream.write_all(header.as_bytes())?;
    stream.write_all(body)?;
    stream.flush()
}

fn send_json(stream: &mut TcpStream, status: &str, json: &str) -> std::io::Result<()> {
    send_response(stream, status, "application/json; charset=utf-8", json.as_bytes())
}

fn parse_seat_ids(body: &str) -> Vec<String> {
    // Minimal JSON array parser for {"seats":["M13","M14"]}
    let mut ids = Vec::new();
    let Some(start_key) = body.find("\"seats\"") else {
        return ids;
    };
    let rest = &body[start_key..];
    let Some(lb) = rest.find('[') else {
        return ids;
    };
    let Some(rb) = rest[lb..].find(']') else {
        return ids;
    };
    let slice = &rest[lb + 1..lb + rb];
    for item in slice.split(',') {
        let trimmed = item.trim().trim_matches('"').trim_matches('\'').to_uppercase();
        if !trimmed.is_empty() && trimmed.len() <= 6 && trimmed.chars().all(|c| c.is_ascii_alphanumeric()) {
            ids.push(trimmed);
        }
    }
    ids
}

fn theater_to_json(theater: &Theater) -> String {
    let mut rows_json = String::from("[");
    for (i, r) in theater.rows.iter().enumerate() {
        if i > 0 {
            rows_json.push(',');
        }
        rows_json.push_str(&format!(
            r#"{{"label":"{}","row_index":{},"z":{:.2},"y":{:.2},"depth":{:.2},"section_label":"{}","price_label":"{}","has_split_header":{},"is_recliner":{}}}"#,
            json_escape(&r.label),
            r.row_index,
            r.z,
            r.y,
            r.depth,
            json_escape(&r.section_label),
            json_escape(&r.price_label),
            r.has_split_header,
            r.is_recliner
        ));
    }
    rows_json.push(']');

    let mut seats_json = String::from("[");
    for (i, s) in theater.seats.iter().enumerate() {
        if i > 0 {
            seats_json.push(',');
        }
        let m = compute_seat_metrics(theater, s);
        seats_json.push_str(&format!(
            r#"{{"id":"{}","row":"{}","row_index":{},"number":{},"section":"{}","section_label":"{}","block":"{}","price":{},"status":"{}","x":{:.2},"y":{:.2},"z":{:.2},"width":{:.2},"depth":{:.2},"eye_y":{:.2},"yaw":{:.4},"figurine_variant":{},"score":{:.1},"sweet_spot":"{}","distance_ft":{:.1},"offset_deg":{:.1},"hfov_deg":{:.1},"neck_tilt_deg":{:.1},"balance_pct":{:.1},"sightline_clear":{}}}"#,
            json_escape(&s.id),
            json_escape(&s.row),
            s.row_index,
            s.number,
            s.section.as_str(),
            json_escape(s.section.label()),
            s.block.as_str(),
            s.price,
            s.status.as_str(),
            s.x,
            s.y,
            s.z,
            s.width,
            s.depth,
            s.eye_y,
            s.yaw,
            s.figurine_variant,
            m.overall_score,
            json_escape(m.sweet_spot_label),
            m.distance_to_screen_ft,
            m.horizontal_offset_deg,
            m.horizontal_fov_deg,
            m.neck_tilt_deg,
            m.stereo_balance_pct,
            m.sightline_clear
        ));
    }
    seats_json.push(']');

    let mut showtimes_json = String::from("[");
    for (i, st) in theater.showtimes.iter().enumerate() {
        if i > 0 {
            showtimes_json.push(',');
        }
        showtimes_json.push_str(&format!(
            r#"{{"time":"{}","format":"{}","selected":{}}}"#,
            st.time, st.format, st.selected
        ));
    }
    showtimes_json.push(']');

    let speakers_json = speakers_to_json(&theater.speakers);

    let total_seats = theater.seats.len();
    let sold_seats = theater.seats.iter().filter(|s| s.status == SeatStatus::Sold).count();
    let avail_seats = total_seats - sold_seats;

    format!(
        r#"{{"name":"{}","screen_name":"{}","movie":"{}","movie_subtitle":"{}","date_label":"{}","stats":{{"total":{},"available":{},"sold":{}}},"room":{{"width":{:.2},"length":{:.2},"front_ceiling_y":{:.2},"rear_ceiling_y":{:.2}}},"screen":{{"width":{:.2},"height":{:.2},"bottom_y":{:.2},"center_z":{:.2},"curve_depth":{:.2}}},"projector":{{"x":{:.2},"y":{:.2},"z":{:.2}}},"rows":{},"seats":{},"speakers":{},"showtimes":{}}}"#,
        json_escape(&theater.name),
        json_escape(&theater.screen_name),
        json_escape(&theater.movie),
        json_escape(&theater.movie_subtitle),
        json_escape(&theater.date_label),
        total_seats,
        avail_seats,
        sold_seats,
        theater.room.width,
        theater.room.length,
        theater.room.front_ceiling_y,
        theater.room.rear_ceiling_y,
        theater.screen.width,
        theater.screen.height,
        theater.screen.bottom_y,
        theater.screen.center_z,
        theater.screen.curve_depth,
        theater.projector.x,
        theater.projector.y,
        theater.projector.z,
        rows_json,
        seats_json,
        speakers_json,
        showtimes_json
    )
}

fn content_type_for(path: &str) -> &'static str {
    if path.ends_with(".html") {
        "text/html; charset=utf-8"
    } else if path.ends_with(".css") {
        "text/css; charset=utf-8"
    } else if path.ends_with(".js") {
        "application/javascript; charset=utf-8"
    } else if path.ends_with(".svg") {
        "image/svg+xml"
    } else if path.ends_with(".png") {
        "image/png"
    } else if path.ends_with(".json") {
        "application/json; charset=utf-8"
    } else {
        "application/octet-stream"
    }
}

fn handle_client(mut stream: TcpStream, state: Arc<AppState>) -> std::io::Result<()> {
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line)? == 0 {
        return Ok(());
    }

    let parts: Vec<&str> = request_line.trim().split_whitespace().collect();
    if parts.len() < 2 {
        return send_response(&mut stream, "400 Bad Request", "text/plain", b"Bad Request");
    }
    let method = parts[0];
    let raw_path = parts[1];
    let path = raw_path.split('?').next().unwrap_or(raw_path);

    let mut content_length = 0usize;
    loop {
        let mut line = String::new();
        let n = reader.read_line(&mut line)?;
        if n == 0 || line == "\r\n" || line == "\n" {
            break;
        }
        let lower = line.to_ascii_lowercase();
        if let Some(val) = lower.strip_prefix("content-length:") {
            if let Ok(len) = val.trim().parse::<usize>() {
                content_length = len.min(65536);
            }
        }
    }

    let mut body = vec![0u8; content_length];
    if content_length > 0 {
        reader.read_exact(&mut body)?;
    }

    // API Routes
    if method == "GET" && path == "/api/theater" {
        let guard = state.theater.lock().unwrap();
        let json = theater_to_json(&guard);
        return send_json(&mut stream, "200 OK", &json);
    }

    if method == "GET" && path.starts_with("/api/seat/") {
        let id = path.trim_start_matches("/api/seat/").to_uppercase();
        let guard = state.theater.lock().unwrap();
        if let Some(seat) = guard.seats.iter().find(|s| s.id == id) {
            let m = compute_seat_metrics(&guard, seat);
            let json = seat_metrics_to_json(&m);
            return send_json(&mut stream, "200 OK", &json);
        }
        return send_json(&mut stream, "404 Not Found", r#"{"error":"Seat not found"}"#);
    }

    if method == "POST" && path == "/api/book" {
        let body_str = String::from_utf8_lossy(&body);
        let ids = parse_seat_ids(&body_str);
        if ids.is_empty() {
            return send_json(&mut stream, "400 Bad Request", r#"{"error":"No seats provided"}"#);
        }
        let mut guard = state.theater.lock().unwrap();
        let mut booked = Vec::new();
        let mut rejected = Vec::new();
        for id in ids {
            if let Some(seat) = guard.seats.iter_mut().find(|s| s.id == id) {
                if seat.status == SeatStatus::Sold {
                    rejected.push(id);
                } else {
                    seat.status = SeatStatus::Sold;
                    booked.push(id);
                }
            } else {
                rejected.push(id);
            }
        }
        let booked_json = booked.iter().map(|s| format!("\"{}\"", json_escape(s))).collect::<Vec<_>>().join(",");
        let rej_json = rejected.iter().map(|s| format!("\"{}\"", json_escape(s))).collect::<Vec<_>>().join(",");
        let resp = format!(r#"{{"ok":true,"booked":[{}],"rejected":[{}]}}"#, booked_json, rej_json);
        return send_json(&mut stream, "200 OK", &resp);
    }

    if method == "POST" && path == "/api/reset" {
        let mut guard = state.theater.lock().unwrap();
        for seat in &mut guard.seats {
            seat.status = seat.initial_status;
        }
        return send_json(&mut stream, "200 OK", r#"{"ok":true}"#);
    }

    // Static files (prevent path traversal)
    if method == "GET" {
        let rel = if path == "/" { "index.html" } else { path.trim_start_matches('/') };
        if rel.contains("..") || rel.contains('\\') || rel.starts_with('/') {
            return send_response(&mut stream, "403 Forbidden", "text/plain", b"Forbidden");
        }
        let file_path = state.static_dir.join(rel);
        if file_path.is_file() {
            let bytes = fs::read(&file_path)?;
            return send_response(&mut stream, "200 OK", content_type_for(rel), &bytes);
        }
        return send_response(&mut stream, "404 Not Found", "text/plain", b"Not Found");
    }

    send_response(&mut stream, "405 Method Not Allowed", "text/plain", b"Method Not Allowed")
}
