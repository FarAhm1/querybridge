use crate::formatter::DbRulesMap;
use crate::models::DbRules;
use anyhow::{anyhow, Context, Result};
use serde::de::DeserializeOwned;
use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

const ACADEMIC_RULES_FILE: &str = "academic_database_query_rules.json";
const QUERIES_FILE: &str = "user_queries.json";

pub fn data_dir(app: &AppHandle) -> Result<PathBuf> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| anyhow!("path error: {e}"))?;
    Ok(dir)
}

pub fn academic_rules_path(app: &AppHandle) -> Result<PathBuf> {
    Ok(data_dir(app)?.join(ACADEMIC_RULES_FILE))
}

pub fn queries_path(app: &AppHandle) -> Result<PathBuf> {
    Ok(data_dir(app)?.join(QUERIES_FILE))
}

/// Ensure the app data directory exists and default files are copied there if missing.
pub fn ensure_data_files(app: &AppHandle) -> Result<()> {
    let dir = data_dir(app)?;
    if !dir.exists() {
        fs::create_dir_all(&dir).with_context(|| format!("creating data dir: {}", dir.display()))?;
    }

    // Ensure academic rules file exists in data dir; copy from resources if missing
    let academic_dest = academic_rules_path(app)?;
    if !academic_dest.exists() {
        let default_academic = include_str!("../resources/academic_database_query_rules.json");
        write_string(&academic_dest, default_academic)?;
    }

    // Copy default queries if missing
    let queries_dest = queries_path(app)?;
    if !queries_dest.exists() {
        let default_queries = include_str!("../resources/user_queries.json");
        write_string(&queries_dest, default_queries)?;
    }
    Ok(())
}

fn write_string(path: &Path, contents: &str) -> Result<()> {
    let mut f = fs::File::create(path).with_context(|| format!("create {}", path.display()))?;
    f.write_all(contents.as_bytes())
        .with_context(|| format!("write {}", path.display()))?;
    Ok(())
}

pub fn read_json_file<T: DeserializeOwned>(path: &Path) -> Result<T> {
    let s = fs::read_to_string(path).with_context(|| format!("read {}", path.display()))?;
    let v = serde_json::from_str::<T>(&s).with_context(|| format!("parse json {}", path.display()))?;
    Ok(v)
}

pub fn write_json_file<T: Serialize>(path: &Path, value: &T) -> Result<()> {
    let s = serde_json::to_string_pretty(value).context("serialize json")?;
    write_string(path, &s)
}

pub fn load_rules_from_data_dir(app: &AppHandle) -> Result<DbRulesMap> {
    // Academic rules are the only supported source.
    let academic = academic_rules_path(app)?;
    if !academic.exists() {
        // Attempt to create it from bundled resource and try again
        ensure_data_files(app)?;
    }
    if !academic.exists() {
        return Err(anyhow!(
            "Rules file missing: {}",
            academic.display()
        ));
    }
    read_academic_and_convert(&academic)
}

// ---- Academic rules conversion ----
use serde::Deserialize;
use std::collections::HashMap;

#[derive(Debug, Deserialize, Default)]
struct AcademicDbRule {
    #[serde(default)]
    boolean_operators: Vec<String>,
    #[serde(default)]
    phrase_searching: String,
    // additional fields are ignored
}

type AcademicRules = HashMap<String, AcademicDbRule>;

fn read_academic_and_convert(path: &Path) -> Result<DbRulesMap> {
    let rules: AcademicRules = read_json_file(path)?;
    Ok(convert_academic_to_db_rules(&rules))
}

fn convert_academic_to_db_rules(src: &AcademicRules) -> DbRulesMap {
    let mut out: DbRulesMap = DbRulesMap::new();
    for (name, r) in src.iter() {
        // Normalize database key to lowercase without spaces
        let key = name.to_ascii_lowercase();
        // Determine operators; fall back to conventional tokens if missing
        let mut and_tok = "AND".to_string();
        let mut or_tok = "OR".to_string();
        let mut not_tok = "NOT".to_string();
        for op in &r.boolean_operators {
            let up = op.to_ascii_uppercase();
            match up.as_str() {
                s if s.contains("AND NOT") => {
                    // We keep NOT as the unary token; infix NOT is handled by the parser
                    not_tok = "NOT".into();
                }
                "AND" => and_tok = "AND".into(),
                "OR" => or_tok = "OR".into(),
                "NOT" => not_tok = "NOT".into(),
                _ => {}
            }
        }

        // Phrase quote heuristic: default to double quotes; if string mentions single quotes, use ' instead
        let phrase = if r
            .phrase_searching
            .to_ascii_lowercase()
            .contains("single")
        {
            "'".to_string()
        } else {
            "\"".to_string()
        };

        let rules = DbRules {
            and: and_tok,
            or: or_tok,
            not: not_tok,
            phrase_quote: phrase,
            space_around_parens: false,
        };
        out.insert(key, rules);
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn convert_academic_rules_basic() {
        let mut src = AcademicRules::new();
        src.insert(
            "Scopus".into(),
            AcademicDbRule {
                boolean_operators: vec!["AND".into(), "OR".into(), "AND NOT".into()],
                phrase_searching: "Use double quotes".into(),
            },
        );
        src.insert(
            "PubMed".into(),
            AcademicDbRule {
                boolean_operators: vec!["AND".into(), "OR".into(), "NOT".into()],
                phrase_searching: "Use double quotes".into(),
            },
        );
        let map = convert_academic_to_db_rules(&src);
        let scopus = map.get("scopus").unwrap();
        assert_eq!(scopus.and, "AND");
        assert_eq!(scopus.or, "OR");
        assert_eq!(scopus.not, "NOT");
        assert_eq!(scopus.phrase_quote, "\"");
        let pubmed = map.get("pubmed").unwrap();
        assert_eq!(pubmed.not, "NOT");
    }
}
