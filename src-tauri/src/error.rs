use std::fmt::Display;

/// Errors cross the IPC bridge as `message` or `message|detail`; the frontend translates `message`.
pub type Result<T> = std::result::Result<T, String>;

pub fn with_detail(message: &str, detail: impl Display) -> String {
    format!("{message}|{detail}")
}
