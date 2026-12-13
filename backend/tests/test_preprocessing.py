import json

from app.services.preprocessing_service import (
    clean_comment_text,
    detect_language,
    detect_noise,
    export_processed_dataset,
    normalize_text,
    preprocess_comment,
    preprocess_comments,
)


def comment(comment_id="C1", text="Please explain RAG", source_type="own", **extra):
    record = {
        "comment_id": comment_id,
        "video_id": "V1",
        "text": text,
        "like_count": 5,
        "reply_count": 2,
        "published_at": "2026-12-10T10:30:00Z",
        "updated_at": "2026-12-10T10:31:00Z",
        "channel_id": "UC1",
        "channel_name": "Example",
        "video_title": "RAG introduction",
        "video_url": "https://www.youtube.com/watch?v=V1",
        "source_type": source_type,
    }
    record.update(extra)
    return record


def test_empty_input():
    result = preprocess_comments([])
    assert result.statistics.total_input_comments == 0
    assert result.statistics.unique_comment_records == 0
    assert result.processed_comments == []


def test_missing_required_fields_and_invalid_records():
    result = preprocess_comments([
        {},
        {"comment_id": "C1"},
        {"comment_id": "C2", "text": "valid", "source_type": "unknown"},
    ])
    assert result.statistics.invalid_records == 3
    assert result.statistics.unique_comment_records == 0


def test_whitespace_html_unicode_and_emojis():
    raw = "  Bhai   RAG ka project banao &amp; deploy karo \U0001f525  "
    assert normalize_text(raw) == "Bhai RAG ka project banao & deploy karo \U0001f525"
    assert clean_comment_text(raw) == "Bhai RAG ka project banao & deploy karo \U0001f525"
    assert "नमस्ते" in normalize_text("नमस्ते")


def test_hindi_hinglish_and_mixed_script_language():
    assert detect_language("भाई पूरा प्रोजेक्ट बनाओ")["language"] == "hindi"
    assert detect_language("Bhai RAG ka project banao")["language"] == "hinglish"
    assert detect_language("RAG tutorial भैया")["script"] == "mixed"


def test_emoji_only_repeated_noise_and_url_only():
    assert "emoji_only" in detect_noise("\U0001f525\U0001f525")["quality_flags"]
    assert "repeated_character_noise" in detect_noise("aaaaaaaaaaaaaaa")["quality_flags"]
    assert "url_only" in detect_noise("https://example.com")["quality_flags"]


def test_url_extraction_and_comment_citation_url():
    processed, reason = preprocess_comment(comment(
        text="Please explain this https://example.com/project",
    ))
    assert reason is None
    assert processed.extracted_urls == ["https://example.com/project"]
    assert processed.cleaned_text == "Please explain this"
    assert processed.comment_url == "https://www.youtube.com/watch?v=V1&lc=C1"
    assert processed.original_text == "Please explain this https://example.com/project"


def test_promotional_spam_and_meaningful_short_comments():
    spam, _ = preprocess_comment(comment(text="Subscribe to my channel and earn money"))
    assert spam.is_suspected_spam
    assert "possible_promotional_spam" in spam.quality_flags

    meaningful = [
        "RAG?",
        "Python please",
        "Part 2?",
        "Hindi tutorial?",
        "Not working",
    ]
    for text in meaningful:
        processed, _ = preprocess_comment(comment(text=text))
        assert not processed.is_suspected_spam
        assert processed.embedding_eligible


def test_negation_and_programming_terms_preserved():
    processed, _ = preprocess_comment(
        comment(text="This RAG implementation is not working without API keys")
    )
    assert "not" in processed.cleaned_text
    assert "RAG" in processed.cleaned_text
    assert "API" in processed.cleaned_text


def test_duplicate_ids_removed_and_identical_text_preserved():
    result = preprocess_comments([
        comment("C1", "Please make a RAG tutorial"),
        comment("C1", "Please make a RAG tutorial"),
        comment("C2", "Please make a RAG tutorial"),
        comment("C3", "Please make a RAG tutorial"),
    ])
    stats = result.statistics
    assert stats.total_input_comments == 4
    assert stats.invalid_records == 0
    assert stats.duplicate_comment_ids_removed == 1
    assert stats.unique_comment_records == 3
    assert stats.duplicate_text_groups == 1
    assert len({item.text_hash for item in result.processed_comments}) == 1
    assert all(item.duplicate_text_count == 3 for item in result.processed_comments)


def test_text_fingerprint_is_deterministic_and_metadata_preserved():
    first, _ = preprocess_comment(comment("C1", "  Bhai   RAG ka project banao "))
    second, _ = preprocess_comment(comment("C2", "bhai rag ka project banao"))
    assert len(first.text_hash) == 64
    assert first.text_hash == second.text_hash

    first_result, _ = preprocess_comment(comment(
        "C3",
        "Please explain",
        source_type="competitor",
    ))
    assert first_result.source_type == "competitor"
    assert first_result.channel_id == "UC1"
    assert first_result.video_title == "RAG introduction"
    assert first_result.original_text == "Please explain"


def test_statistics_reconcile_and_embedding_eligibility():
    result = preprocess_comments([
        comment("C1", "RAG tutorial"),
        comment("C2", "\U0001f525\U0001f525"),
        {"comment_id": "C3", "text": "missing source"},
    ])
    stats = result.statistics
    assert stats.invalid_records + stats.duplicate_comment_ids_removed + stats.unique_comment_records == stats.total_input_comments
    assert stats.embedding_eligible_comments + stats.embedding_ineligible_comments == stats.unique_comment_records


def test_utf8_json_export(tmp_path):
    result = preprocess_comments([
        comment("C1", "भाई RAG project बनाओ 🔥"),
        comment("C2", "Bhai RAG ka project banao"),
    ])
    output = tmp_path / "nested" / "processed.json"
    exported = export_processed_dataset(result, output)
    payload = json.loads(exported.read_text(encoding="utf-8"))
    text = exported.read_text(encoding="utf-8")
    assert "भाई" in text
    assert "🔥" in text
    assert len(payload["processed_comments"]) == 2
