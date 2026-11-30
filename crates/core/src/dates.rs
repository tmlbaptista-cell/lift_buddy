//! Just enough calendar math for "YYYY-MM-DD" strings: day numbers,
//! weekdays and Monday-based weeks. Proleptic Gregorian, no time zones —
//! the phone always passes its local date.

/// Days since 1970-01-01 (negative before). `None` if malformed.
pub fn day_number(date: &str) -> Option<i64> {
    let b = date.as_bytes();
    if b.len() != 10 || b[4] != b'-' || b[7] != b'-' {
        return None;
    }
    let y: i64 = date.get(0..4)?.parse().ok()?;
    let m: i64 = date.get(5..7)?.parse().ok()?;
    let d: i64 = date.get(8..10)?.parse().ok()?;
    if !(1..=12).contains(&m) || d < 1 || d > days_in_month(y, m) {
        return None;
    }
    // Howard Hinnant's days_from_civil.
    let y = if m <= 2 { y - 1 } else { y };
    let era = y.div_euclid(400);
    let yoe = y - era * 400;
    let mp = (m + 9) % 12;
    let doy = (153 * mp + 2) / 5 + d - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    Some(era * 146_097 + doe - 719_468)
}

/// Inverse of [`day_number`].
pub fn from_day_number(z: i64) -> String {
    let z = z + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}")
}

fn days_in_month(y: i64, m: i64) -> i64 {
    match m {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        _ if (y % 4 == 0 && y % 100 != 0) || y % 400 == 0 => 29,
        _ => 28,
    }
}

/// 0 = Monday … 6 = Sunday.
pub fn weekday(day: i64) -> i64 {
    // 1970-01-01 was a Thursday (3).
    (day + 3).rem_euclid(7)
}

/// Day number of the Monday starting the week that contains `day`.
pub fn week_start(day: i64) -> i64 {
    day - weekday(day)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn round_trips_and_weekdays() {
        for d in [
            "1970-01-01",
            "2000-02-29",
            "2026-10-04",
            "2028-12-31",
            "1999-03-01",
        ] {
            assert_eq!(from_day_number(day_number(d).unwrap()), d);
        }
        assert_eq!(day_number("1970-01-01"), Some(0));
        // 2026-10-04 is a Sunday, 2026-09-28 the Monday before it.
        let sun = day_number("2026-10-04").unwrap();
        assert_eq!(weekday(sun), 6);
        assert_eq!(from_day_number(week_start(sun)), "2026-09-28");
        assert_eq!(from_day_number(week_start(sun + 1)), "2026-10-05");
        assert!(day_number("2026-02-29").is_none());
        assert!(day_number("2026-13-01").is_none());
        assert!(day_number("26-10-04").is_none());
    }
}
