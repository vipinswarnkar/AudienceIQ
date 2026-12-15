import hashlib
import html
import json
import logging
import re
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Iterable, Optional

from app.core.config import settings
from app.schemas.comment import (
    PreprocessingResult,
    PreprocessingStatistics,
    ProcessedComment,
)

logger = logging.getLogger(__name__)

URL_PATTERN = re.compile(
    r"https?://[^\s]+",
    flags=re.IGNORECASE,
)

HINGLISH_WORDS = {
    "bhai", "bhaiya", "banao", "bana", "karo", "kijiye", "ka", "ki",
    "ke", "hai", "hain", "nahi", "nahin", "kya", "kaise", "mein", "me",
    "se", "aur", "ye", "yeh", "wala", "wali", "plz", "please",
}

ENGLISH_WORDS = {
    "please", "make", "project", "tutorial", "python", "video", "explain",
    "part", "working", "how", "why", "what", "when", "where", "the",
    "and", "with", "for", "this", "that", "database", "data", "code",
}


def normalize_text(text: str) -> str:
    if not isinstance(text, str):
        return ""

    text = html.unescape(text)
    text = unicodedata.normalize("NFC", text)
    cleaned_chars = []
    for character in text:
        category = unicodedata.category(character)
        if character in "\t\r\n":
            cleaned_chars.append(" ")
        elif category.startswith("C") and character not in "\u200d":
            continue
        else:
            cleaned_chars.append(character)

    text = "".join(cleaned_chars)
    text = re.sub(r"[ \t\f\v]+", " ", text)
    text = re.sub(r"\n+", "\n", text)
    text = re.sub(r"\s*\n\s*", "\n", text)
    text = re.sub(r"[^\S\r\n]+", " ", text)
    return text.strip()


def extract_urls(text: str) -> list[str]:
    if not isinstance(text, str):
        return []

    urls = []
    for match in URL_PATTERN.findall(normalize_text(text)):
        url = match.rstrip(".,;!?)]}")
        if url:
            urls.append(url)
    return list(dict.fromkeys(urls))


def clean_comment_text(text: str) -> str:
    normalized = normalize_text(text)
    if not normalized:
        return ""

    cleaned = normalized
    for url in extract_urls(normalized):
        cleaned = cleaned.replace(url, " ")
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    cleaned = re.sub(r"\s+([,.!?;:)])", r"\1", cleaned)
    cleaned = re.sub(r"([(])\s+", r"\1", cleaned)
    cleaned = re.sub(r"^\s*[|,;:\-]+\s*", "", cleaned)
    cleaned = re.sub(r"\s*[|,;:\-]+\s*$", "", cleaned)
    return cleaned.strip()


def _is_repeated_character_noise(text: str) -> bool:
    compact = re.sub(r"\s+", "", text).lower()
    if len(compact) < 8:
        return False
    return bool(re.fullmatch(r"(.)\1{7,}", compact))


def _is_emoji_only(text: str) -> bool:
    if not text:
        return False

    emoji_ranges = (
        (0x1F000, 0x1FAFF),
        (0x2600, 0x27BF),
        (0xFE00, 0xFE0F),
    )
    non_emoji = []
    for character in text:
        codepoint = ord(character)
        if character.isspace() or unicodedata.category(character).startswith("P"):
            continue
        if any(start <= codepoint <= end for start, end in emoji_ranges):
            continue
        if unicodedata.category(character) in {"Sk", "So"}:
            continue
        non_emoji.append(character)
    return not non_emoji


def detect_noise(text: str) -> dict:
    normalized = normalize_text(text)
    cleaned = clean_comment_text(normalized)
    urls = extract_urls(normalized)
    quality_flags: list[str] = []

    if not normalized:
        quality_flags.append("empty")
    if cleaned == "" and urls:
        quality_flags.append("url_only")
    if _is_emoji_only(normalized):
        quality_flags.append("emoji_only")
    if _is_repeated_character_noise(cleaned):
        quality_flags.append("repeated_character_noise")
    if len(urls) >= 3:
        quality_flags.append("excessive_repeated_links")

    is_noise = bool(set(quality_flags) & {
        "empty",
        "url_only",
        "emoji_only",
        "repeated_character_noise",
    })
    return {
        "is_noise": is_noise,
        "is_suspected_spam": False,
        "quality_flags": quality_flags,
        "embedding_eligible": not is_noise,
    }


def detect_language(text: str) -> dict:
    if not text or not text.strip():
        return {
            "language": "unknown",
            "script": "unknown",
            "language_detection_method": "heuristic",
        }

    scripts = set()
    has_latin = False
    has_devanagari = False

    for character in unicodedata.normalize("NFC", text):
        name = unicodedata.name(character, "")
        codepoint = ord(character)
        if "DEVANAGARI" in name:
            scripts.add("devanagari")
            has_devanagari = True
        elif ("LATIN" in unicodedata.normalize("NFD", character)[0:1]
              or ("A" <= character.upper() <= "Z")):
            scripts.add("latin")
            has_latin = True
        elif character.isalpha():
            scripts.add("other")

    if has_latin and has_devanagari:
        script = "mixed"
    elif has_latin:
        script = "latin"
    elif has_devanagari:
        script = "devanagari"
    elif scripts:
        script = "other"
    else:
        script = "unknown"

    words = set(re.findall(r"[A-Za-z]+", text.lower()))

    if has_devanagari and not has_latin:
        language = "hindi"
    elif has_latin and has_devanagari:
        language = "hinglish"
    elif words & HINGLISH_WORDS:
        language = "hinglish"
    elif words & ENGLISH_WORDS:
        language = "english"
    elif has_latin:
        language = "unknown"
    else:
        language = "unknown"

    return {
        "language": language,
        "script": script,
        "language_detection_method": "heuristic",
    }


def _fingerprint(text: str) -> str:
    canonical = unicodedata.normalize("NFC", text)
    canonical = re.sub(r"\s+", " ", canonical).strip().casefold()
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def _is_suspected_promotional_spam(text: str, urls: list[str]) -> tuple[bool, list[str]]:
    if not settings.flag_promotional_spam:
        return False, []

    lowered = text.casefold()
    flags: list[str] = []

    direct_promotional_phrases = (
        "subscribe to my channel",
        "visit my channel",
        "check out my channel",
        "dm me",
        "whatsapp",
        "earn money",
        "make money",
        "business enquiry",
        "sponsor me",
        "buy now",
    )
    spam_phrase_matches = [phrase for phrase in direct_promotional_phrases if phrase in lowered]
    if spam_phrase_matches:
        flags.append("possible_promotional_spam")

    if "giveaway" in lowered and any(
        phrase in lowered for phrase in ("winner", "prize", "win", "link", "click")
    ):
        flags.append("suspicious_giveaway")

    if re.search(r"\bsubscribe\b", lowered) and re.search(r"\b(earn|money|view|views|subscriber)\b", lowered):
        flags.append("engagement_farming")

    if (
        re.search(r"\b(subscribe|subscription)\b", lowered)
        and re.search(r"\b(channel|please)\b", lowered)
        and len(text.split()) <= 12
    ):
        flags.append("repetitive_subscription_request")

    if len(urls) >= 3:
        flags.append("excessive_repeated_links")

    spam_flags = {
        "possible_promotional_spam",
        "suspicious_giveaway",
        "engagement_farming",
        "repetitive_subscription_request",
    }
    return bool(set(flags) & spam_flags), list(dict.fromkeys(flags))


def preprocess_comment(comment: dict) -> tuple[Optional[ProcessedComment], Optional[str]]:
    if not isinstance(comment, dict):
        return None, "invalid_record"

    comment_id = comment.get("comment_id")
    if not isinstance(comment_id, str) or not comment_id.strip():
        return None, "missing_comment_id"

    original_text = comment.get("text")
    if not isinstance(original_text, str):
        return None, "invalid_text"

    source_type = comment.get("source_type")
    if source_type not in {"own", "competitor"}:
        return None, "invalid_source_type"

    original_text = unicodedata.normalize("NFC", original_text)
    cleaned_full = clean_comment_text(original_text)
    max_length = max(0, settings.max_comment_text_length)
    truncated = len(cleaned_full) > max_length
    cleaned_text = cleaned_full[:max_length] if truncated else cleaned_full
    urls = extract_urls(original_text)
    language = detect_language(cleaned_text)

    noise = detect_noise(original_text)
    is_suspected_spam, spam_flags = _is_suspected_promotional_spam(cleaned_text, urls)
    quality_flags = list(dict.fromkeys(noise["quality_flags"] + spam_flags))
    if truncated:
        quality_flags.append("text_truncated")

    embedding_eligible = (
        noise["embedding_eligible"]
        and not (is_suspected_spam or len(cleaned_text) == 0)
    )
    if settings.exclude_emoji_only_from_embeddings and "emoji_only" in quality_flags:
        embedding_eligible = False

    video_id = comment.get("video_id")
    comment_url = None
    if isinstance(video_id, str) and video_id and isinstance(comment_id, str):
        comment_url = (
            f"https://www.youtube.com/watch?v={video_id}&lc={comment_id}"
        )

    def optional_int(value):
        if isinstance(value, bool):
            return int(value)
        if isinstance(value, (int, float)) and not isinstance(value, bool):
            return int(value)
        if isinstance(value, str):
            try:
                return int(value)
            except (TypeError, ValueError):
                return None
        return None

    processed = ProcessedComment(
        comment_id=comment_id,
        video_id=video_id,
        channel_id=comment.get("channel_id"),
        channel_name=comment.get("channel_name"),
        video_title=comment.get("video_title"),
        video_url=comment.get("video_url"),
        comment_url=comment_url,
        source_type=source_type,
        original_text=original_text,
        cleaned_text=cleaned_text,
        embedding_text=cleaned_text,
        extracted_urls=urls,
        language=language["language"],
        script=language["script"],
        language_detection_method=language["language_detection_method"],
        character_count=len(cleaned_text),
        word_count=len(cleaned_text.split()),
        like_count=optional_int(comment.get("like_count")),
        reply_count=optional_int(comment.get("reply_count")),
        published_at=comment.get("published_at"),
        updated_at=comment.get("updated_at"),
        text_hash=_fingerprint(cleaned_text),
        is_noise=noise["is_noise"],
        is_suspected_spam=is_suspected_spam,
        quality_flags=quality_flags,
        embedding_eligible=embedding_eligible,
        truncated=truncated,
    )
    return processed, None


def preprocess_comments(comments: list[dict]) -> PreprocessingResult:
    if not isinstance(comments, list):
        raise ValueError("comments must be provided as a list")

    valid_records: list[ProcessedComment] = []
    invalid_records = 0
    invalid_reasons: Counter[str] = Counter()

    for comment in comments:
        processed, reason = preprocess_comment(comment)
        if processed is None:
            invalid_records += 1
            invalid_reasons[reason or "invalid_record"] += 1
        else:
            valid_records.append(processed)

    unique_records: list[ProcessedComment] = []
    seen_comment_ids: set[str] = set()
    duplicate_comment_ids_removed = 0
    for processed in valid_records:
        if processed.comment_id in seen_comment_ids:
            duplicate_comment_ids_removed += 1
            continue
        seen_comment_ids.add(processed.comment_id)
        unique_records.append(processed)

    text_hash_counts = Counter(
        processed.text_hash
        for processed in unique_records
    )
    for processed in unique_records:
        processed.duplicate_text_count = text_hash_counts[processed.text_hash]

    language_distribution = Counter(
        processed.language
        for processed in unique_records
    )
    script_distribution = Counter(
        processed.script
        for processed in unique_records
    )
    quality_flag_distribution: Counter[str] = Counter()
    for processed in unique_records:
        for flag in processed.quality_flags:
            quality_flag_distribution[flag] += 1

    warnings: list[str] = []
    if invalid_records:
        details = ", ".join(
            f"{reason}={count}"
            for reason, count in sorted(invalid_reasons.items())
        )
        warnings.append(f"Skipped {invalid_records} invalid comment record(s): {details}")

    statistics = PreprocessingStatistics(
        total_input_comments=len(comments),
        invalid_records=invalid_records,
        duplicate_comment_ids_removed=duplicate_comment_ids_removed,
        unique_comment_records=len(unique_records),
        embedding_eligible_comments=sum(
            1 for processed in unique_records if processed.embedding_eligible
        ),
        embedding_ineligible_comments=sum(
            1 for processed in unique_records if not processed.embedding_eligible
        ),
        suspected_spam_comments=sum(
            1 for processed in unique_records if processed.is_suspected_spam
        ),
        noise_comments=sum(
            1 for processed in unique_records if processed.is_noise
        ),
        duplicate_text_groups=sum(
            1 for count in text_hash_counts.values() if count > 1
        ),
        own_comments=sum(
            1 for processed in unique_records if processed.source_type == "own"
        ),
        competitor_comments=sum(
            1 for processed in unique_records
            if processed.source_type == "competitor"
        ),
        language_distribution=dict(sorted(language_distribution.items())),
        script_distribution=dict(sorted(script_distribution.items())),
        quality_flag_distribution=dict(sorted(quality_flag_distribution.items())),
        warnings=warnings,
    )

    reconciled = (
        statistics.invalid_records
        + statistics.duplicate_comment_ids_removed
        + statistics.unique_comment_records
    )
    if reconciled != statistics.total_input_comments:
        raise RuntimeError("Preprocessing comment counts do not reconcile")
    if (
        statistics.embedding_eligible_comments
        + statistics.embedding_ineligible_comments
        != statistics.unique_comment_records
    ):
        raise RuntimeError("Embedding eligibility counts do not reconcile")
    if (
        statistics.own_comments
        + statistics.competitor_comments
        != statistics.unique_comment_records
    ):
        raise RuntimeError("Source comment counts do not reconcile")

    return PreprocessingResult(
        processed_comments=[
            processed.model_copy(deep=True)
            for processed in unique_records
        ],
        statistics=statistics,
    )


def export_processed_dataset(
    result: PreprocessingResult,
output_path: str | Path = (
    Path(__file__).resolve().parents[2]
    / "data"
    / "processed_comments.json"
),
) -> Path:
    path = Path(output_path)
    path.parent.mkdir(parents=True, exist_ok=True)

    payload = {
        "processed_comments": [
            comment.model_dump(mode="json")
            for comment in result.processed_comments
        ],
        "preprocessing_statistics": result.statistics.model_dump(mode="json"),
    }
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return path
