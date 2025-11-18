use serde::{Deserialize, Serialize};

/// A user-saved query record
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SavedQuery {
    pub id: String,
    pub name: String,
    pub database: String,
    pub raw: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SaveQueriesRequest {
    pub queries: Vec<SavedQuery>,
}

/// AST for boolean queries
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
pub enum AstNode {
    Term(String),
    Not(Box<AstNode>),
    And(Vec<AstNode>),
    Or(Vec<AstNode>),
}

/// Rules to format a query for a specific database
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DbRules {
    pub and: String,
    pub or: String,
    pub not: String,
    /// Surround phrase terms (containing spaces) with this quote char, e.g., " or '
    pub phrase_quote: String,
    /// Whether to insert spaces around parentheses
    pub space_around_parens: bool,
}
