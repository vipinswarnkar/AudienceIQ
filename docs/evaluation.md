# Evaluation (Milestone 9)

All numbers on this page came from running the code in this repository. Nothing here is estimated.

## How to reproduce

```bash
cd backend
python evaluate_audience_signals.py          # tables below
python evaluate_audience_signals.py --json   # adds every mislabeled comment
pytest tests/test_evaluation_milestone9.py   # CI guard against regressions
```

No API key or network is needed.

## Dataset

`backend/tests/evaluation/audience_signals_eval.json` holds 60 short comments written in the style of public YouTube comments: English, Hinglish, Hindi (Devanagari) and emoji. **They are hand-written, not copied from real users**, so no personal data is committed. Gold labels were written before looking at the labeler output. About a dozen items are deliberately hard (sarcasm, slang, comments with no keywords) so the scores show real weaknesses.

Limitations: 60 items is small, one person labeled them, and several labels have only 2–3 examples, so per-label scores move a lot when one item changes. Treat this as a regression check and a rough quality signal, not a benchmark.

## Results: rule-based labeler (`label_comment`)

### Emotions

Items: 60 · exact set match: 73% · macro-F1: 0.83 · micro-F1: 0.80

| Label | Support | Precision | Recall | F1 |
|---|---|---|---|---|
| amusement | 6 | 1.00 | 0.33 | 0.50 |
| appreciation | 7 | 0.62 | 0.71 | 0.67 |
| aspiration | 2 | 1.00 | 1.00 | 1.00 |
| confusion | 2 | 1.00 | 1.00 | 1.00 |
| curiosity | 7 | 0.88 | 1.00 | 0.93 |
| disappointment | 3 | 1.00 | 0.67 | 0.80 |
| emotional_relief | 2 | 1.00 | 1.00 | 1.00 |
| excitement | 2 | 1.00 | 1.00 | 1.00 |
| frustration | 6 | 1.00 | 0.33 | 0.50 |
| inspiration | 3 | 1.00 | 0.67 | 0.80 |
| nostalgia | 6 | 1.00 | 0.83 | 0.91 |
| relatability | 6 | 1.00 | 0.67 | 0.80 |

### Intents

Items: 60 · exact set match: 68% · macro-F1: 0.76 · micro-F1: 0.75

| Label | Support | Precision | Recall | F1 |
|---|---|---|---|---|
| comparison | 2 | 1.00 | 0.50 | 0.67 |
| complaint | 5 | 1.00 | 0.40 | 0.57 |
| explicit_content_request | 5 | 1.00 | 0.60 | 0.75 |
| general_reaction | 17 | 0.64 | 0.94 | 0.76 |
| generic_appreciation | 4 | 1.00 | 0.50 | 0.67 |
| pain_point | 3 | 1.00 | 0.67 | 0.80 |
| personal_experience | 7 | 1.00 | 0.57 | 0.73 |
| preference | 2 | 1.00 | 1.00 | 1.00 |
| question | 7 | 0.78 | 1.00 | 0.88 |
| shared_memory | 6 | 1.00 | 0.67 | 0.80 |
| specific_appreciation | 3 | 0.20 | 0.33 | 0.25 |
| suggestion | 2 | 1.00 | 1.00 | 1.00 |
| unmet_need | 2 | 1.00 | 1.00 | 1.00 |

### What goes wrong (from `--json`)

- **Sarcasm is read as praise.** "Oh great, another 20 minute intro" and "Wow, so original" are labeled appreciation. Keyword rules cannot see tone. This is the main reason the app has the AI name themes from representative comments and labels emotions as interpretations.
- **Recall is low for frustration and amusement** when the comment has no trigger word ("The audio is too low", "I died at the ending", "The thumbnail is clickbait").
- **Personal experiences without "I have/I tried"** ("This video motivated me…", "This feels like my hostel room") fall back to general reaction.
- **Hinglish without the listed words** ("Pura class aisa hi tha humara", "Is video ke baad maine phone kam use kiya") gets no emotion.
- **Precision is high** for most labels (1.00 on 10 of 12 emotions): when the rules fire, they are usually right. Errors are mostly missed labels, which is the safer failure for a tool that must not overstate demand.

## Results: opportunity grounding

The same 60 comments are grouped into themes and turned into opportunities with no AI model, then every evidence claim is checked:

- themes: 6
- opportunities: 7
- cited_ids_exist: 7
- count_matches_ids: 7
- explicit_has_request_comment: 0
- explicit_total: 0
- niche_without_comment_claims: 1
- niche_total: 1


All 7 opportunities cite only comment IDs that exist, and every stated comment count equals the number of cited IDs. The niche-based idea claims no comment support. In this run no theme was labeled as an explicit request (only 5 of 60 comments ask for a video, and rule grouping spread them), so the explicit-demand check had nothing to test here. `tests/test_opportunities_milestone5.py` covers that case with fixed themes.

## Not measured yet: comparing recommendation approaches

The plan was to compare three ways of suggesting videos on the same analysis: (1) the original RAG prompt, (2) templates only, (3) the new opportunity engine plus AI. That comparison needs a working AI model key and real channel data, which were not available while building this, so it has **not** been run and no result is claimed. To run it later: analyze one channel, ask the chat "What should I create next?", open Content Opportunities, and score each suggestion for (a) cites real comments, (b) evidence label is correct, (c) not a near copy of an existing upload or competitor title. Criteria (a) and (c) are checked automatically by the engine; (b) needs a human.
