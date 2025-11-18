//! Tauri backend for QueryBridge
//! - Provides commands to load/save queries and rules
//! - Parses boolean queries with parentheses and precedence into an AST
//! - Formats the AST according to database-specific rules

mod parser;
mod formatter;
mod models;
mod util;

use crate::formatter::{format_ast_for_db, DbRulesMap};
use crate::models::{SavedQuery, SaveQueriesRequest};
use crate::parser::{parse_query, autoclose_parens};
use crate::util::{ensure_data_files, load_rules_from_data_dir, queries_path, read_json_file, write_json_file, academic_rules_path};
use anyhow::Result;
use serde_json::Value;
use tauri::{AppHandle, Manager};

#[tauri::command]
async fn read_rules(app: AppHandle) -> Result<Value, String> {
    ensure_data_files(&app).map_err(|e| e.to_string())?;
    let rules = load_rules_from_data_dir(&app).map_err(|e| e.to_string())?;
    Ok(serde_json::to_value(rules).map_err(|e| e.to_string())?)
}

/// Return the raw academic rules JSON (as authored), without conversion.
#[tauri::command]
async fn read_academic_rules_raw(app: AppHandle) -> Result<Value, String> {
    ensure_data_files(&app).map_err(|e| e.to_string())?;
    let path = academic_rules_path(&app).map_err(|e| e.to_string())?;
    let v: Value = read_json_file(&path).map_err(|e| e.to_string())?;
    Ok(v)
}

#[tauri::command]
async fn load_queries(app: AppHandle) -> Result<Vec<SavedQuery>, String> {
    ensure_data_files(&app).map_err(|e| e.to_string())?;
    let path = queries_path(&app).map_err(|e| e.to_string())?;
    let queries: Vec<SavedQuery> = read_json_file(&path).map_err(|e| e.to_string())?;
    Ok(queries)
}

#[tauri::command]
async fn save_queries(app: AppHandle, req: SaveQueriesRequest) -> Result<(), String> {
    let path = queries_path(&app).map_err(|e| e.to_string())?;
    write_json_file(&path, &req.queries).map_err(|e| e.to_string())?
        ;
    Ok(())
}

#[tauri::command]
async fn format_query(app: AppHandle, db: String, raw: String) -> Result<String, String> {
    ensure_data_files(&app).map_err(|e| e.to_string())?;
    let rules_map: DbRulesMap = load_rules_from_data_dir(&app).map_err(|e| e.to_string())?;
    // First try to parse as-is
    let ast = match parse_query(&raw) {
        Ok(ast) => ast,
        Err(e) => {
            // If parsing fails, try a lenient pass that auto-closes missing ')'
            let fixed = autoclose_parens(&raw);
            if fixed != raw {
                parse_query(&fixed).map_err(|e2| format!("{} (after autoclose)", e2))?
            } else {
                return Err(e.to_string());
            }
        }
    };
    let out = format_ast_for_db(&ast, &db, &rules_map).map_err(|e| e.to_string())?;
    Ok(out)
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![read_rules, read_academic_rules_raw, load_queries, save_queries, format_query])
        .setup(|app| {
            // Ensure required data files exist at startup
            ensure_data_files(&app.handle())?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
