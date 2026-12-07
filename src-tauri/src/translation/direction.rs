//! Which way "auto" translates. The island speaks Spanish: a text that already reads as
//! Spanish goes to English, and anything else comes into Spanish. A few foreign words in
//! a Spanish text (a name, a quoted term) must not flip it, or the text is "translated"
//! into the language it is already in and comes back unchanged.

/// The owner's language, and the one their own writing is translated into.
pub(super) const HOME: &str = "es";
pub(super) const AWAY: &str = "en";

pub(super) fn languages(direction: &str, text: &str) -> Option<(&'static str, &'static str)> {
    if let Some((source, target)) = direction.split_once('/') {
        let source = if source == "auto" { "auto" } else { language(source)?.0 };
        let target = match target {
            "auto" if source == "auto" => return languages("auto", text),
            "auto" if source == HOME => AWAY,
            "auto" => HOME,
            _ => language(target)?.0,
        };
        return Some((source, target));
    }
    Some(match direction {
        "auto" => match guess(text) {
            Some(Guess::Home) => (HOME, AWAY),
            Some(Guess::Away) => (AWAY, HOME),
            // Another language, or too little to tell: the service detects it.
            None => ("auto", HOME),
        },
        "en-zh" => ("en", "zh-CN"),
        "zh-en" => ("zh-CN", "en"),
        "es-en" => ("es", "en"),
        "en-es" => ("en", "es"),
        "ja-en" => ("ja", "en"),
        "en-ja" => ("en", "ja"),
        "ko-en" => ("ko", "en"),
        "en-ko" => ("en", "ko"),
        _ => return None,
    })
}

pub(super) fn language_name(code: &str) -> &str {
    language(code).map_or(code, |(_, name)| name)
}

fn language(code: &str) -> Option<(&'static str, &'static str)> {
    // Keep in sync with TRANSLATION_LANGUAGES in the frontend.
    const LANGUAGES: [(&str, &str); 25] = [
        ("zh-CN", "Simplified Chinese"), ("zh-TW", "Traditional Chinese"), ("en", "English"),
        ("ja", "Japanese"), ("ko", "Korean"), ("es", "Spanish"), ("fr", "French"),
        ("de", "German"), ("it", "Italian"), ("pt", "Portuguese"), ("ru", "Russian"),
        ("uk", "Ukrainian"), ("ar", "Arabic"), ("hi", "Hindi"), ("id", "Indonesian"),
        ("vi", "Vietnamese"), ("th", "Thai"), ("tr", "Turkish"), ("nl", "Dutch"),
        ("pl", "Polish"), ("ms", "Malay"), ("sv", "Swedish"), ("cs", "Czech"),
        ("fa", "Persian"), ("he", "Hebrew"),
    ];
    LANGUAGES.into_iter().find(|(id, _)| *id == code)
}

#[derive(Debug, PartialEq)]
pub(super) enum Guess {
    Home,
    Away,
}

/// Words that all but settle it: they are common in Spanish and are not English words.
const SPANISH_SURE: [&str; 34] = [
    "el", "los", "las", "del", "y", "pero", "muy", "también", "está", "están", "qué", "cómo",
    "porque", "hasta", "desde", "yo", "nos", "este", "esta", "esto", "para", "por", "más",
    "cuando", "donde", "hay", "ser", "tengo", "tiene", "quiero", "hola", "gracias", "ahora", "bien",
];
/// Common in Spanish, and shared with French, Italian or Portuguese.
const SPANISH_SHARED: [&str; 20] = [
    "de", "la", "que", "en", "un", "una", "es", "se", "lo", "su", "al", "con", "como", "sin",
    "sobre", "entre", "mi", "tu", "le", "ya",
];
const ENGLISH: [&str; 40] = [
    "the", "of", "and", "to", "in", "is", "that", "it", "for", "with", "on", "this", "are",
    "was", "you", "be", "at", "by", "have", "not", "or", "from", "but", "they", "an", "we",
    "can", "will", "your", "if", "what", "how", "my", "do", "does", "there", "which", "when",
    "hello", "thanks",
];

/// Whether the prose of `text` reads as Spanish, as English, or as neither. Code in
/// backticks, links and email addresses are left out: they stay as they are in any language.
pub(super) fn guess(text: &str) -> Option<Guess> {
    let (mut spanish, mut english, mut sure) = (0, 0, false);
    for word in prose_words(text) {
        if SPANISH_SURE.contains(&word.as_str()) {
            spanish += 2;
            sure = true;
        } else if SPANISH_SHARED.contains(&word.as_str()) {
            spanish += 1;
        } else if ENGLISH.contains(&word.as_str()) {
            english += 2;
        }
        // Only Spanish writes these.
        if word.contains('ñ') {
            spanish += 2;
            sure = true;
        }
    }
    let marks = text.chars().filter(|ch| matches!(ch, '¿' | '¡')).count();
    spanish += 3 * marks;
    // Shared words alone ("le", "la", "de") are not enough: French and Italian have them too.
    if (sure || marks > 0) && spanish > english {
        Some(Guess::Home)
    } else if english >= 2 && english > spanish {
        Some(Guess::Away)
    } else {
        None
    }
}

fn prose_words(text: &str) -> Vec<String> {
    let mut prose = String::with_capacity(text.len());
    let mut in_code = false;
    for ch in text.chars() {
        if ch == '`' {
            in_code = !in_code;
            prose.push(' ');
        } else if !in_code {
            prose.push(ch);
        }
    }
    prose
        .split_whitespace()
        .filter(|token| !is_link_or_address(token))
        .flat_map(|token| token.split(|ch: char| !ch.is_alphabetic()))
        .filter(|word| !word.is_empty())
        .map(str::to_lowercase)
        .collect()
}

fn is_link_or_address(token: &str) -> bool {
    let lower = token.to_ascii_lowercase();
    lower.contains("://")
        || lower.starts_with("www.")
        || token
            .split_once('@')
            .is_some_and(|(name, domain)| !name.is_empty() && domain.contains('.'))
}

#[cfg(test)]
mod tests {
    use super::{guess, languages, Guess};

    #[test]
    fn fixed_pairs_preserve_language_codes() {
        assert_eq!(languages("ja-en", "こんにちは"), Some(("ja", "en")));
        assert_eq!(languages("en-ko", "Hello"), Some(("en", "ko")));
        assert_eq!(languages("es-en", "Hola"), Some(("es", "en")));
        assert_eq!(languages("invalid", "Hello"), None);
        assert_eq!(languages("fr/ja", "Bonjour"), Some(("fr", "ja")));
        assert_eq!(languages("auto/uk", "Bonjour"), Some(("auto", "uk")));
        assert_eq!(languages("zh-TW/zh-CN", "您好"), Some(("zh-TW", "zh-CN")));
        assert_eq!(languages("xx/en", "Hello"), None);
    }

    #[test]
    fn auto_brings_other_languages_into_spanish_and_sends_spanish_to_english() {
        assert_eq!(languages("auto", "The quick brown fox jumps over the lazy dog."), Some(("en", "es")));
        assert_eq!(languages("auto", "¿Dónde queda la estación de tren?"), Some(("es", "en")));
        assert_eq!(languages("auto/auto", "Mañana te mando el presupuesto."), Some(("es", "en")));
        assert_eq!(languages("auto", "今天天气很好"), Some(("auto", "es")));
        assert_eq!(languages("auto", "Le chat est sur la table."), Some(("auto", "es")));
        // An automatic target is Spanish, or English when the source is Spanish.
        assert_eq!(languages("ja/auto", "こんにちは"), Some(("ja", "es")));
        assert_eq!(languages("es/auto", "Hola"), Some(("es", "en")));
    }

    #[test]
    fn a_few_foreign_words_do_not_flip_the_text() {
        let text = "Ayer hablé con el equipo sobre el roadmap del trimestre: primero sale el \
            onboarding nuevo y después revisamos la pricing page, cuando estén los datos.";
        assert_eq!(guess(text), Some(Guess::Home));
        assert_eq!(guess("Please tell Señor Muñoz that the meeting is on Friday."), Some(Guess::Away));
    }

    #[test]
    fn code_links_and_addresses_do_not_count() {
        let text = "Mirá `if the value is not in the list` y escribime a the.team@example.com \
            o en https://docs.example.com/how/to/do/this para el detalle.";
        assert_eq!(guess(text), Some(Guess::Home));
    }

    #[test]
    fn too_little_to_tell_is_left_to_the_service() {
        assert_eq!(guess("12345 + 67890 = ?"), None);
        assert_eq!(guess("Vibe Island"), None);
        assert_eq!(guess("la table"), None);
    }
}
