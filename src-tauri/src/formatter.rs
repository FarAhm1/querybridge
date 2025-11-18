//! Format AST into database-specific query strings.
use crate::models::{AstNode, DbRules};
use anyhow::{anyhow, Result};
use std::collections::HashMap;

pub type DbRulesMap = HashMap<String, DbRules>;

/// Public entry: format an AST for a specific database name using loaded rules map
pub fn format_ast_for_db(ast: &AstNode, db: &str, map: &DbRulesMap) -> Result<String> {
    let key = db.to_string();
    let rules = map
        .get(&key)
        .or_else(|| map.get(&db.to_ascii_lowercase()))
        .ok_or_else(|| anyhow!("unknown database: {db}"))?;
    Ok(format_with_prec(ast, rules, Prec::Lowest))
}

#[derive(Copy, Clone, Eq, PartialEq, Ord, PartialOrd)]
enum Prec {
    Lowest,  // outside
    Or,
    And,
    Not,
    Atom,
}

fn node_prec(ast: &AstNode) -> Prec {
    match ast {
        AstNode::Or(_) => Prec::Or,
        AstNode::And(_) => Prec::And,
        AstNode::Not(_) => Prec::Not,
        AstNode::Term(_) => Prec::Atom,
    }
}

fn maybe_paren(s: String, wrap: bool, rules: &DbRules) -> String {
    if wrap {
        if rules.space_around_parens {
            format!("( {} )", s)
        } else {
            format!("({})", s)
        }
    } else {
        s
    }
}

fn format_with_prec(ast: &AstNode, rules: &DbRules, parent_prec: Prec) -> String {
    match ast {
        AstNode::Term(t) => format_term(t, rules),
        AstNode::Not(inner) => {
            let inner_str = format_with_prec(inner, rules, Prec::Not);
            let needs = node_prec(inner) < Prec::Not;
            let body = maybe_paren(inner_str, needs, rules);
            format!("{} {}", rules.not, body)
        }
        AstNode::And(list) => {
            let parts: Vec<String> = list
                .iter()
                .map(|n| {
                    let s = format_with_prec(n, rules, Prec::And);
                    let needs = node_prec(n) < Prec::And;
                    maybe_paren(s, needs, rules)
                })
                .collect();
            let joined = parts.join(&format!(" {} ", rules.and));
            let needs = parent_prec > Prec::And;
            maybe_paren(joined, needs, rules)
        }
        AstNode::Or(list) => {
            let parts: Vec<String> = list
                .iter()
                .map(|n| {
                    let s = format_with_prec(n, rules, Prec::Or);
                    let needs = node_prec(n) < Prec::Or;
                    maybe_paren(s, needs, rules)
                })
                .collect();
            let joined = parts.join(&format!(" {} ", rules.or));
            let needs = parent_prec > Prec::Or;
            maybe_paren(joined, needs, rules)
        }
    }
}

fn format_term(t: &str, rules: &DbRules) -> String {
    // If it contains whitespace, quote as phrase
    if t.chars().any(|c| c.is_whitespace()) {
        format!("{q}{t}{q}", q = rules.phrase_quote)
    } else {
        t.to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    fn rules() -> DbRules {
        DbRules { and: "AND".into(), or: "OR".into(), not: "NOT".into(), phrase_quote: '"'.into(), space_around_parens: false }
    }

    #[test]
    fn test_prec() {
        let ast = AstNode::Or(vec![
            AstNode::And(vec![AstNode::Term("a".into()), AstNode::Term("b".into())]),
            AstNode::Term("c".into()),
        ]);
        let s = format_with_prec(&ast, &rules(), Prec::Lowest);
        // Minimal parentheses printing keeps implicit precedence: AND binds tighter than OR
        assert_eq!(s, "a AND b OR c");
    }

    #[test]
    fn test_not_precedence_printing() {
        // (A AND NOT B) OR C
        let ast = AstNode::Or(vec![
            AstNode::And(vec![AstNode::Term("A".into()), AstNode::Not(Box::new(AstNode::Term("B".into())))]),
            AstNode::Term("C".into()),
        ]);
        let s = format_with_prec(&ast, &rules(), Prec::Lowest);
        // Minimal parentheses: AND binds tighter than OR
        assert_eq!(s, "A AND NOT B OR C");
    }

    #[test]
    fn test_phrase_quoting() {
        let ast = AstNode::And(vec![AstNode::Term("heart failure".into()), AstNode::Term("beta-blocker".into())]);
        let s = format_with_prec(&ast, &rules(), Prec::Lowest);
        assert_eq!(s, "\"heart failure\" AND beta-blocker");
    }
}
