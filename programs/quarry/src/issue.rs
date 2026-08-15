use anchor_lang::prelude::*;
use anchor_lang::solana_program::hash::hash;

use crate::errors::QuarryError;

pub const MAX_ISSUE_URL: usize = 128;
pub const MAX_TITLE: usize = 96;
pub const MAX_WORK_URL: usize = 128;

/// Canonical form: `https://github.com/{owner}/{repo}/issues/{n}` (lowercase, no trailing slash).
pub fn normalize_issue_url(raw: &str) -> Result<String> {
    let url = strip_to_path(raw);
    let rest = url
        .strip_prefix("https://github.com/")
        .ok_or(QuarryError::InvalidIssueUrl)?;
    let parts: Vec<&str> = rest.split('/').collect();
    require!(parts.len() == 4, QuarryError::InvalidIssueUrl);
    require!(parts[2] == "issues", QuarryError::InvalidIssueUrl);
    require!(
        is_github_name(parts[0]) && is_github_name(parts[1]) && is_issue_number(parts[3]),
        QuarryError::InvalidIssueUrl
    );
    let canonical = format!(
        "https://github.com/{}/{}/issues/{}",
        parts[0], parts[1], parts[3]
    );
    require!(canonical.len() <= MAX_ISSUE_URL, QuarryError::IssueUrlTooLong);
    Ok(canonical)
}

pub fn normalize_work_url(raw: &str) -> Result<String> {
    let url = strip_to_path(raw);
    let rest = url
        .strip_prefix("https://github.com/")
        .ok_or(QuarryError::InvalidWorkUrl)?;
    let parts: Vec<&str> = rest.split('/').collect();
    require!(parts.len() == 4, QuarryError::InvalidWorkUrl);
    require!(parts[2] == "pull", QuarryError::InvalidWorkUrl);
    require!(
        is_github_name(parts[0]) && is_github_name(parts[1]) && is_issue_number(parts[3]),
        QuarryError::InvalidWorkUrl
    );
    let canonical = format!(
        "https://github.com/{}/{}/pull/{}",
        parts[0], parts[1], parts[3]
    );
    require!(canonical.len() <= MAX_WORK_URL, QuarryError::WorkUrlTooLong);
    Ok(canonical)
}

pub fn hash_issue(canonical_url: &str) -> [u8; 32] {
    hash(canonical_url.as_bytes()).to_bytes()
}

fn strip_to_path(raw: &str) -> String {
    let lower = raw.trim().to_ascii_lowercase();
    let without_hash = lower.split('#').next().unwrap_or("");
    let without_query = without_hash.split('?').next().unwrap_or("");
    without_query.trim_end_matches('/').to_string()
}

fn is_github_name(name: &str) -> bool {
    let len = name.len();
    if len == 0 || len > 100 {
        return false;
    }
    let bytes = name.as_bytes();
    if !bytes[0].is_ascii_alphanumeric() || !bytes[len - 1].is_ascii_alphanumeric() {
        return false;
    }
    bytes
        .iter()
        .all(|b| b.is_ascii_alphanumeric() || *b == b'-' || *b == b'_' || *b == b'.')
}

fn is_issue_number(n: &str) -> bool {
    !n.is_empty() && n.len() <= 10 && n.bytes().all(|b| b.is_ascii_digit()) && n != "0"
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn canonical_issue_url() {
        let url = normalize_issue_url(
            "HTTPS://GitHub.com/Airway/Colosseum-Eternal/issues/1/?utm=1#section",
        )
        .unwrap();
        assert_eq!(url, "https://github.com/airway/colosseum-eternal/issues/1");
        let h = hash_issue(&url);
        assert_eq!(h, hash(url.as_bytes()).to_bytes());
    }

    #[test]
    fn rejects_non_issue_paths() {
        assert!(normalize_issue_url("https://github.com/airway/colosseum-eternal").is_err());
        assert!(normalize_issue_url("https://github.com/airway/colosseum-eternal/pull/1").is_err());
        assert!(normalize_issue_url("https://gitlab.com/airway/repo/issues/1").is_err());
    }

    #[test]
    fn canonical_pr_url() {
        let url = normalize_work_url("https://GitHub.com/Airway/Colosseum-Eternal/pull/12/").unwrap();
        assert_eq!(url, "https://github.com/airway/colosseum-eternal/pull/12");
    }
}
