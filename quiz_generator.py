"""
AI-Powered Quiz Generator — MCQ Generator
==========================================
Reads slide content from a *file path* (FIX 8) instead of passing the raw
text as a command-line argument, which would break for large files due to
the OS argument-length limit (~2 MB on Linux/macOS).

Usage:
    python quiz_generator.py <content_file_path> [num_questions] [difficulty]

Where:
    content_file_path — path to a UTF-8 text file containing the slide text
    num_questions     — integer 5–30 (default: 5)
    difficulty        — "simple" | "medium" | "complex" (default: "simple")
"""

import sys
import json
import os
import re
import random

# ──────────────────────────────────────────────────────────────
# Optional AI SDK imports
# ──────────────────────────────────────────────────────────────

try:
    from openai import OpenAI
    HAS_OPENAI = True
except ImportError:
    HAS_OPENAI = False

try:
    import anthropic
    HAS_ANTHROPIC = True
except ImportError:
    HAS_ANTHROPIC = False


# ──────────────────────────────────────────────────────────────
# Main entry point
# ──────────────────────────────────────────────────────────────

def generate_quiz_with_ai(content: str, num_questions: int = 5, difficulty: str = "simple") -> list:
    """
    Generate MCQs from slide content.

    Tries OpenAI → Anthropic → template fallback in that order.

    Args:
        content       (str): Extracted text from PowerPoint slides.
        num_questions (int): Number of questions to generate (5–30).
        difficulty    (str): "simple", "medium", or "complex".

    Returns:
        list: List of question dicts.
    """
    openai_key    = os.environ.get("OPENAI_API_KEY")
    anthropic_key = os.environ.get("ANTHROPIC_API_KEY")

    if openai_key and HAS_OPENAI:
        try:
            return generate_with_openai(content, num_questions, difficulty)
        except Exception as e:
            print(f"OpenAI generation failed: {e}", file=sys.stderr)

    if anthropic_key and HAS_ANTHROPIC:
        try:
            return generate_with_anthropic(content, num_questions, difficulty)
        except Exception as e:
            print(f"Anthropic generation failed: {e}", file=sys.stderr)

    # Fallback: template-based generator
    return generate_template_quiz(content, num_questions, difficulty)


# ──────────────────────────────────────────────────────────────
# OpenAI generator
# ──────────────────────────────────────────────────────────────

def generate_with_openai(content: str, num_questions: int, difficulty: str) -> list:
    """Generate questions using OpenAI API."""
    client = OpenAI(api_key=os.environ.get("OPENAI_API_KEY"))

    difficulty_instructions = {
        "simple":  "Create basic recall questions that test understanding of key facts and definitions.",
        "medium":  "Create questions that require comprehension and application of concepts.",
        "complex": "Create challenging questions that require analysis, synthesis, and evaluation."
    }

    prompt = f"""You are an expert quiz generator. Based on the following content from a PowerPoint presentation,
generate {num_questions} multiple-choice questions at "{difficulty}" difficulty level.

{difficulty_instructions.get(difficulty, difficulty_instructions['simple'])}

Content:
{content[:8000]}

Return ONLY a valid JSON array (no markdown fences, no other text) with this structure:
[
  {{
    "question": "What is...?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctAnswer": 0,
    "explanation": "Explanation of why this is correct",
    "topic": "Topic name"
  }}
]

Rules:
- Generate exactly {num_questions} questions.
- Each question must have exactly 4 options.
- Distractors must be plausible but clearly wrong.
- correctAnswer is the 0-based index of the correct option.
"""

    response = client.chat.completions.create(
        model="gpt-3.5-turbo",
        messages=[
            {"role": "system", "content": "You are a helpful quiz generator that outputs valid JSON only."},
            {"role": "user",   "content": prompt}
        ],
        temperature=0.7,
        max_tokens=4000
    )

    raw = response.choices[0].message.content.strip()
    questions = _parse_json_response(raw)
    return _validate_questions(questions)


# ──────────────────────────────────────────────────────────────
# Anthropic generator
# ──────────────────────────────────────────────────────────────

def generate_with_anthropic(content: str, num_questions: int, difficulty: str) -> list:
    """Generate questions using Anthropic Claude API."""
    client = anthropic.Anthropic(api_key=os.environ.get("ANTHROPIC_API_KEY"))

    difficulty_instructions = {
        "simple":  "Create basic recall questions that test understanding of key facts and definitions.",
        "medium":  "Create questions that require comprehension and application of concepts.",
        "complex": "Create challenging questions that require analysis, synthesis, and evaluation."
    }

    prompt = f"""Based on the following PowerPoint content, generate {num_questions} multiple-choice questions at "{difficulty}" difficulty level.

{difficulty_instructions.get(difficulty, difficulty_instructions['simple'])}

Content:
{content[:8000]}

Return ONLY a valid JSON array (no markdown fences) with this structure:
[
  {{
    "question": "What is...?",
    "options": ["Option A", "Option B", "Option C", "Option D"],
    "correctAnswer": 0,
    "explanation": "Explanation of why this is correct",
    "topic": "Topic name"
  }}
]

Generate exactly {num_questions} questions with 4 options each. Make distractors plausible."""

    response = client.messages.create(
        model="claude-3-haiku-20240307",
        max_tokens=4000,
        temperature=0.7,
        messages=[{"role": "user", "content": prompt}]
    )

    raw = response.content[0].text.strip()
    questions = _parse_json_response(raw)
    return _validate_questions(questions)


# ──────────────────────────────────────────────────────────────
# Helpers shared by AI generators
# ──────────────────────────────────────────────────────────────

def _parse_json_response(text: str) -> list:
    """Strip optional markdown code fences and parse JSON."""
    # Remove ```json ... ``` or ``` ... ``` wrappers
    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.MULTILINE)
    text = re.sub(r"\s*```$", "", text, flags=re.MULTILINE)
    return json.loads(text.strip())


def _validate_questions(questions: list) -> list:
    """Ensure each question has the expected shape."""
    validated = []
    for q in questions:
        opts = q.get("options", [])
        if len(opts) > 4:
            opts = opts[:4]
        elif len(opts) < 4:
            opts = opts + [f"Option {chr(65 + len(opts) + i)}" for i in range(4 - len(opts))]

        ca = q.get("correctAnswer", 0)
        if not isinstance(ca, int) or ca < 0 or ca > 3:
            ca = 0

        validated.append({
            "question":     q.get("question", "Question text missing"),
            "options":      opts,
            "correctAnswer": ca,
            "explanation":  q.get("explanation", "Review the slide content for more details."),
            "topic":        q.get("topic", "General")
        })
    return validated


# ──────────────────────────────────────────────────────────────
# FIX 9: Improved template-based fallback generator
# ──────────────────────────────────────────────────────────────

def generate_template_quiz(content: str, num_questions: int, difficulty: str) -> list:
    """
    Generate meaningful MCQs from slide content without an AI API.

    Strategy:
    1. Extract key–value style facts from lines that contain ": " or " - ",
       e.g. "Capital: Paris" → "What is the capital?" / correct: "Paris"
    2. Extract definition-style facts from bullet lines that are short enough
       to serve as answers.
    3. Use the pool of extracted facts to form distractors (wrong answers) from
       *other* facts in the same category — much more plausible than raw
       sentence fragments.
    4. If fewer facts are found than requested, fall back to fill-in-the-blank
       questions created from longer sentences.
    """

    facts = _extract_facts(content)
    questions = []

    # Shuffle so we don't always pick the first N slides
    random.shuffle(facts)

    for fact in facts:
        if len(questions) >= num_questions:
            break
        q = _fact_to_question(fact, facts, difficulty)
        if q:
            questions.append(q)

    # If we still need more questions, use fill-in-the-blank from sentences
    if len(questions) < num_questions:
        sentences = _extract_sentences(content)
        random.shuffle(sentences)
        for sent in sentences:
            if len(questions) >= num_questions:
                break
            q = _sentence_to_question(sent, sentences, difficulty)
            if q:
                questions.append(q)

    # Last resort padding (should rarely be needed)
    while len(questions) < num_questions:
        questions.append({
            "question":      "Which of the following best describes the presentation content?",
            "options":       [
                "Review the provided slides for the correct answer",
                "The content is unrelated to the topic",
                "None of the above statements are accurate",
                "All options are equally correct"
            ],
            "correctAnswer": 0,
            "explanation":   "Please review the slide content for the correct answer.",
            "topic":         "General"
        })

    return questions[:num_questions]


# ── Fact extraction ────────────────────────────────────────────

def _extract_facts(content: str) -> list:
    """
    Extract (key, value, topic) tuples from lines that look like facts.

    Patterns matched:
        "Term: Definition"
        "Term — Definition"
        "Term - Definition"
        "Term = Value"
    """
    facts = []
    topic = "General"
    for line in content.split("\n"):
        line = line.strip()

        # Use slide headers as topic context
        if line.startswith("[Slide") and line.endswith("]"):
            topic = line.strip("[]")
            continue

        # Check for key-value patterns
        for sep in (": ", " — ", " - ", " = "):
            if sep in line:
                parts = line.split(sep, 1)
                key   = parts[0].strip()
                value = parts[1].strip()
                # Only accept short, meaningful key and value
                if (4 <= len(key) <= 80) and (4 <= len(value) <= 120):
                    facts.append({"key": key, "value": value, "topic": topic})
                break  # only the first separator per line

    return facts


def _fact_to_question(fact: dict, all_facts: list, difficulty: str) -> dict | None:
    """Turn a (key, value) fact into an MCQ with plausible distractors."""
    key   = fact["key"]
    value = fact["value"]
    topic = fact["topic"]

    # Build question text based on difficulty
    if difficulty == "simple":
        question = f"What is {key}?"
    elif difficulty == "medium":
        question = f"Which of the following correctly describes {key}?"
    else:
        question = f"Evaluate the following: Which statement about {key} is most accurate?"

    # Correct answer
    correct_text = value

    # Distractors: pull values from other facts (different key, different value)
    distractors = [
        f["value"] for f in all_facts
        if f["value"] != value and f["key"] != key and len(f["value"]) <= 120
    ]
    random.shuffle(distractors)
    distractors = distractors[:3]

    # If not enough distractors, generate synthetic ones
    while len(distractors) < 3:
        distractors.append(_synthetic_distractor(correct_text, len(distractors)))

    options = [correct_text] + distractors
    random.shuffle(options)
    correct_idx = options.index(correct_text)

    return {
        "question":      question,
        "options":       [opt[:120] for opt in options],
        "correctAnswer": correct_idx,
        "explanation":   f"{key} is defined as: {value}",
        "topic":         topic
    }


# ── Sentence-based fallback ────────────────────────────────────

def _extract_sentences(content: str) -> list:
    """Split content into meaningful sentences (30–200 chars)."""
    sentences = []
    for line in content.split("\n"):
        line = line.strip()
        if not line or len(line) < 30:
            continue
        # Split on ". ", "! ", "? "
        parts = re.split(r"(?<=[.!?])\s+", line)
        for part in parts:
            part = part.strip()
            if 30 <= len(part) <= 200:
                sentences.append(part)
    return list(set(sentences))  # deduplicate


def _sentence_to_question(sentence: str, all_sentences: list, difficulty: str) -> dict | None:
    """Create a 'Which statement is accurate?' question from a sentence."""
    words = sentence.split()
    if len(words) < 6:
        return None

    # Pick a content word to blank for medium/complex
    if difficulty == "simple":
        question = f"Which of the following is stated in the presentation?"
    else:
        # Find a noun/term to ask about (heuristic: word with initial capital, not first word)
        candidates = [w.rstrip(".,;:") for w in words[1:] if w[0].isupper() and len(w) > 3]
        if candidates:
            term = random.choice(candidates)
            question = f"What is described by the term '{term}' in the presentation?"
        else:
            question = f"Which of the following is stated in the presentation?"

    # Correct answer is the sentence itself (truncated)
    correct_text = sentence[:120]

    # Distractors: other sentences (so they are at least grammatically plausible)
    distractors = [s[:120] for s in all_sentences if s != sentence]
    random.shuffle(distractors)
    distractors = distractors[:3]

    while len(distractors) < 3:
        distractors.append(_synthetic_distractor(correct_text, len(distractors)))

    options = [correct_text] + distractors
    random.shuffle(options)
    correct_idx = options.index(correct_text)

    return {
        "question":      question,
        "options":       options,
        "correctAnswer": correct_idx,
        "explanation":   f"This is directly stated in the slide content: \"{sentence}\"",
        "topic":         "General"
    }


def _synthetic_distractor(correct: str, index: int) -> str:
    """Generate a clearly labelled synthetic distractor when real ones are unavailable."""
    labels = [
        "This information is not covered in the presentation",
        "None of the provided options are accurate",
        "The content does not specify this detail"
    ]
    return labels[index % len(labels)]


# ──────────────────────────────────────────────────────────────
# FIX 8: __main__ reads content from a file path
# ──────────────────────────────────────────────────────────────

if __name__ == "__main__":
    if len(sys.argv) < 2:
        print(json.dumps({"error": "No content file path provided"}))
        sys.exit(1)

    content_file  = sys.argv[1]
    num_questions = int(sys.argv[2]) if len(sys.argv) > 2 else 5
    difficulty    = sys.argv[3]      if len(sys.argv) > 3 else "simple"

    # Read content from the temp file (FIX 8)
    try:
        with open(content_file, "r", encoding="utf-8") as fh:
            content = fh.read()
    except Exception as e:
        print(json.dumps({"error": f"Failed to read content file: {e}"}))
        sys.exit(1)

    if not content.strip():
        print(json.dumps({"error": "Content file is empty"}))
        sys.exit(1)

    questions = generate_quiz_with_ai(content, num_questions, difficulty)
    print(json.dumps({"questions": questions}))
