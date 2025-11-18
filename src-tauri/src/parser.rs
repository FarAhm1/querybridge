//! Boolean query parser
//! Grammar (case-insensitive operators):
//! expr := or_expr
//! or_expr := and_expr (OR and_expr)*
//! and_expr := unary_expr (AND unary_expr)*
//! unary_expr := (NOT)* primary
//! primary := TERM | '(' expr ')'
//!
//! TERM is either an unquoted token (letters/numbers/_/-/:) or a quoted phrase "..." or '...'

use crate::models::AstNode;
use anyhow::{bail, Context, Result};

#[derive(Debug, Clone, PartialEq)]
enum Token {
    LParen,
    RParen,
    And,
    Or,
    Not,
    Term(String),
}

pub fn parse_query(input: &str) -> Result<AstNode> {
    let tokens = tokenize(input)?;
    let mut p = Parser { tokens, pos: 0 };
    let ast = p.parse_expr()?;
    if p.peek().is_some() {
        bail!("unexpected token at end")
    }
    Ok(ast)
}

/// Best-effort helper: if the input has more opening '(' than closing ')',
/// append the required number of ')' to the end so it can be parsed.
///
/// This ignores parentheses that appear inside quoted phrases ("..." or '...').
/// It does not attempt to fix other kinds of syntax errors.
pub fn autoclose_parens(input: &str) -> String {
    let chars: Vec<char> = input.chars().collect();
    let mut i = 0usize;
    let mut open_count: i32 = 0;
    while i < chars.len() {
        match chars[i] {
            '"' | '\'' => {
                let quote = chars[i];
                i += 1;
                while i < chars.len() && chars[i] != quote {
                    i += 1;
                }
                // Outer loop will advance past the closing quote below
            }
            '(' => open_count += 1,
            ')' => {
                if open_count > 0 {
                    open_count -= 1;
                }
            }
            _ => {}
        }
        i += 1;
    }
    if open_count > 0 {
        format!("{}{}", input, ")".repeat(open_count as usize))
    } else {
        input.to_string()
    }
}

fn tokenize(s: &str) -> Result<Vec<Token>> {
    let mut tokens = Vec::new();
    let chars: Vec<char> = s.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        match c {
            ' ' | '\t' | '\n' | '\r' => {
                i += 1;
            }
            '(' => {
                tokens.push(Token::LParen);
                i += 1;
            }
            ')' => {
                tokens.push(Token::RParen);
                i += 1;
            }
            '"' | '\'' => {
                let quote = c;
                i += 1;
                let start = i;
                while i < chars.len() && chars[i] != quote {
                    // naive: no escape sequences
                    i += 1;
                }
                if i >= chars.len() {
                    bail!("unterminated quoted phrase")
                }
                let term: String = chars[start..i].iter().collect();
                tokens.push(Token::Term(term));
                i += 1; // skip closing quote
            }
            _ => {
                // collect a word token
                let start = i;
                while i < chars.len() {
                    let ch = chars[i];
                    if ch.is_alphanumeric() || matches!(ch, '_' | '-' | ':' | '/' | '.' ) {
                        i += 1;
                    } else {
                        break;
                    }
                }
                if start == i {
                    // unexpected character (like &), treat as single-char term to be safe
                    let single = chars[i];
                    tokens.push(Token::Term(single.to_string()));
                    i += 1;
                    continue;
                }
                let raw: String = chars[start..i].iter().collect();
                match raw.to_ascii_uppercase().as_str() {
                    "AND" => tokens.push(Token::And),
                    "OR" => tokens.push(Token::Or),
                    "NOT" => tokens.push(Token::Not),
                    _ => tokens.push(Token::Term(raw)),
                }
            }
        }
    }
    Ok(tokens)
}

struct Parser {
    tokens: Vec<Token>,
    pos: usize,
}

impl Parser {
    fn peek(&self) -> Option<&Token> {
        self.tokens.get(self.pos)
    }
    fn next(&mut self) -> Option<Token> {
        if self.pos < self.tokens.len() {
            let t = self.tokens[self.pos].clone();
            self.pos += 1;
            Some(t)
        } else {
            None
        }
    }

    fn expect(&mut self, token: Token) -> Result<()> {
        let next = self.next().context("expected token")?;
        if next == token {
            Ok(())
        } else {
            bail!("unexpected token")
        }
    }

    fn parse_expr(&mut self) -> Result<AstNode> {
        self.parse_or()
    }

    fn parse_or(&mut self) -> Result<AstNode> {
        let mut terms = vec![self.parse_and()?];
        while let Some(Token::Or) = self.peek() {
            self.next();
            terms.push(self.parse_and()?);
        }
        if terms.len() == 1 {
            Ok(terms.remove(0))
        } else {
            Ok(AstNode::Or(terms))
        }
    }

    fn parse_and(&mut self) -> Result<AstNode> {
        let mut terms = vec![self.parse_unary()?];
        loop {
            match self.peek() {
                Some(Token::And) => {
                    // Standard AND chaining
                    self.next();
                    terms.push(self.parse_unary()?);
                }
                Some(Token::Not) => {
                    // Support infix NOT as syntactic sugar for AND NOT <unary>
                    // Example: "A NOT B" -> And([A, Not(B)])
                    self.next(); // consume NOT
                    let rhs = self.parse_unary()?;
                    terms.push(AstNode::Not(Box::new(rhs)));
                }
                _ => break,
            }
        }
        if terms.len() == 1 {
            Ok(terms.remove(0))
        } else {
            Ok(AstNode::And(terms))
        }
    }

    fn parse_unary(&mut self) -> Result<AstNode> {
        let mut not_count = 0usize;
        while let Some(Token::Not) = self.peek() {
            self.next();
            not_count += 1;
        }
        let mut node = self.parse_primary()?;
        for _ in 0..not_count {
            node = AstNode::Not(Box::new(node));
        }
        Ok(node)
    }

    fn parse_primary(&mut self) -> Result<AstNode> {
        match self.peek() {
            Some(Token::LParen) => {
                self.next();
                let expr = self.parse_expr()?;
                match self.next() {
                    Some(Token::RParen) => Ok(expr),
                    _ => bail!("expected closing ')'")
                }
            }
            Some(Token::Term(_)) => {
                // Merge adjacent bare terms into a single phrase-like term.
                // This allows inputs like: (immunotherapy OR checkpoint inhibitor)
                // to be parsed without requiring explicit quotes around multi-word terms.
                let first = match self.next() { Some(Token::Term(s)) => s, _ => unreachable!() };
                let mut acc = first;
                while let Some(Token::Term(_)) = self.peek() {
                    if let Some(Token::Term(next)) = self.next() {
                        acc.push(' ');
                        acc.push_str(&next);
                    }
                }
                Ok(AstNode::Term(acc))
            }
            Some(t) => bail!("unexpected token: {:?}", t),
            None => bail!("unexpected end of input"),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_parse_simple() {
        let ast = parse_query("heart AND lung OR kidney").unwrap();
        match ast { AstNode::Or(_) => {}, _ => panic!("expected OR root") }
    }

    #[test]
    fn test_parse_parentheses() {
        let ast = parse_query("(heart AND lung) OR kidney").unwrap();
        match ast { AstNode::Or(_) => {}, _ => panic!("expected OR root") }
    }

    #[test]
    fn test_not() {
        let ast = parse_query("NOT cancer").unwrap();
        match ast { AstNode::Not(_) => {}, _ => panic!("expected NOT") }
    }

    #[test]
    fn test_infix_not_simple() {
        let ast = parse_query("A NOT B").unwrap();
        match ast {
            AstNode::And(list) => {
                assert_eq!(list.len(), 2);
                assert!(matches!(list[0], AstNode::Term(_)));
                assert!(matches!(list[1], AstNode::Not(_)));
            }
            _ => panic!("expected AND with NOT rhs"),
        }
    }

    #[test]
    fn test_infix_not_precedence_with_or() {
        // A NOT B OR C  ==> (A AND NOT B) OR C
        let ast = parse_query("A NOT B OR C").unwrap();
        match ast {
            AstNode::Or(list) => {
                assert_eq!(list.len(), 2);
                match &list[0] {
                    AstNode::And(and_list) => {
                        assert_eq!(and_list.len(), 2);
                        assert!(matches!(and_list[0], AstNode::Term(_)));
                        assert!(matches!(and_list[1], AstNode::Not(_)));
                    }
                    _ => panic!("left side should be AND group"),
                }
                assert!(matches!(list[1], AstNode::Term(_)));
            }
            _ => panic!("expected OR at root"),
        }
    }

    #[test]
    fn test_autoclose_parens_enables_parse() {
        let raw = "heart AND (lung OR kidney"; // missing ')'
        let fixed = autoclose_parens(raw);
        assert_eq!(fixed, "heart AND (lung OR kidney)");
        let ast = parse_query(&fixed).unwrap();
        // Should parse into AND node at root
        assert!(matches!(ast, AstNode::And(_)));
    }

    #[test]
    fn test_phrase_and_symbols_tokenization() {
        let ast = parse_query("\"heart failure\" AND ti:heart-attack/2000.01").unwrap();
        match ast {
            AstNode::And(list) => {
                assert_eq!(list.len(), 2);
                match &list[0] { AstNode::Term(s) => assert_eq!(s, "heart failure"), _ => panic!() }
                match &list[1] { AstNode::Term(s) => assert_eq!(s, "ti:heart-attack/2000.01"), _ => panic!() }
            }
            _ => panic!("expected AND root"),
        }
    }

    #[test]
    fn test_unquoted_phrase_within_parens_and_trailing_not() {
        let q = "(cancer OR tumor) AND (immunotherapy OR checkpoint inhibitor) NOT melanoma";
        let ast = parse_query(q).expect("should parse without requiring quotes on phrase");
        match ast {
            AstNode::And(list) => {
                // Expect three items: (cancer OR tumor), (immunotherapy OR "checkpoint inhibitor"), NOT melanoma
                assert_eq!(list.len(), 3);
                // First group OR
                assert!(matches!(&list[0], AstNode::Or(_)));
                // Second group OR, containing the unquoted phrase merged as a term
                if let AstNode::Or(v) = &list[1] {
                    assert_eq!(v.len(), 2);
                    let mut has_phrase = false;
                    for node in v {
                        if let AstNode::Term(s) = node {
                            if s == "checkpoint inhibitor" { has_phrase = true; }
                        }
                    }
                    assert!(has_phrase, "second OR group should include the merged phrase");
                } else {
                    panic!("second term should be OR group");
                }
                // Third should be NOT melanoma
                match &list[2] {
                    AstNode::Not(inner) => match inner.as_ref() {
                        AstNode::Term(s) => assert_eq!(s, "melanoma"),
                        _ => panic!("NOT should wrap a term"),
                    },
                    _ => panic!("third term should be a NOT"),
                }
            }
            _ => panic!("root should be AND group"),
        }
    }
}
