import html
import re
import streamlit as st

st.set_page_config(page_title="Trắc Nghiệm & Tự Luận", layout="wide")

PARSER_VERSION = "2026.11.complete.v1"

# ==========================================
# CSS TƯƠNG THÍCH CẢ DARK MODE & LIGHT MODE
# ==========================================
st.markdown(
    """
    <style>
    #MainMenu, footer, header {visibility: hidden;}
    .block-container {
        padding-top: 1.5rem !important;
        padding-bottom: 3rem !important;
        max-width: 1000px !important;
    }
    div[role="radiogroup"] { gap: 0.45rem !important; }
    .section-box {
        background-color: #1E293B;
        border: 1px solid #334155;
        border-left: 5px solid #38BDF8;
        border-radius: 10px;
        padding: 1.1rem 1.35rem;
        margin: 1.5rem 0 0.85rem 0;
        color: #F8FAFC !important;
        font-size: 0.97rem;
        line-height: 1.7;
    }
    .q-title {
        font-size: 1.05rem;
        font-weight: 600;
        color: inherit !important;
        margin-bottom: 0.65rem;
        line-height: 1.55;
    }
    .q-num {
        color: #38BDF8;
        font-weight: 700;
    }
    .res-card {
        border-radius: 10px;
        padding: 1rem 1.25rem;
        margin-bottom: 0.75rem;
        color: #0F172A !important;
    }
    .res-card .q-title {
        color: #0F172A !important;
    }
    .res-card .q-num {
        color: #0284C7 !important;
    }
    .res-correct { border: 2px solid #10B981; background: #ECFDF5; }
    .res-wrong { border: 2px solid #EF4444; background: #FEF2F2; }
    .opt-box {
        padding: 0.45rem 0.75rem;
        border-radius: 6px;
        margin: 0.25rem 0;
        background: #FFFFFF;
        border: 1px solid #CBD5E1;
        color: #0F172A !important;
        font-size: 0.93rem;
    }
    .opt-true {
        background: #D1FAE5 !important;
        border-color: #10B981 !important;
        color: #065F46 !important;
        font-weight: 600;
    }
    .opt-false {
        background: #FEE2E2 !important;
        border-color: #EF4444 !important;
        color: #991B1B !important;
        font-weight: 600;
        text-decoration: line-through;
    }
    .exp-box {
        margin-top: 0.6rem;
        padding: 0.55rem 0.8rem;
        background: rgba(255, 255, 255, 0.92);
        border-left: 3px solid #475569;
        border-radius: 4px;
        font-size: 0.9rem;
        color: #1E293B !important;
        line-height: 1.55;
    }
    </style>
    """,
    unsafe_allow_html=True,
)


def format_html_text(text: str) -> str:
    """Chuyển văn bản sang HTML an toàn:
    - Giữ nguyên gạch chân ______ (không bị Markdown biến thành in nghiêng).
    - Xóa khoảng trắng thụt đầu dòng thừa để tiêu đề căn giữa không bị biến thành khung code.
    """
    if not text:
        return ""
    lines = [line.strip() for line in text.replace("\r\n", "\n").split("\n")]
    cleaned = "\n".join(lines)
    escaped = html.escape(cleaned)
    escaped = escaped.replace("_", "&#95;")
    return escaped.replace("\n", "<br>")


# ==========================================
# BỘ PHÂN TÍCH ĐỀ THI TỔNG QUÁT
# ==========================================
OPT_PATTERNS = [
    # 1. Chuẩn dấu chấm chữ hoa: A. B. C. D. (Không bắt nhầm "or D)", "A:", hoặc câu sắp xếp "a. b. c. d.")
    re.compile(r"(?:^|[\n\s])([A-D])\s*\.\s*"),
    # 2. Chuẩn dấu ngoặc đơn chữ hoa: A) B) C) D) (Loại trừ trường hợp nằm sau "or " / "and ")
    re.compile(r"(?:^|[\n\s])(?<!\bor\s)(?<!\band\s)([A-D])\s*\)\s*"),
    # 3. Dấu hai chấm hoặc hỗn hợp nhưng không nằm sau "or "
    re.compile(r"(?:^|[\n\s])(?<!\bor\s)(?<!\band\s)([A-D])\s*[\.\)\:]\s*"),
    # 4. Chữ thường a. b. c. d. hoặc dấu /
    re.compile(r"(?:^|[\n\s])(?<!\bor\s)(?<!\band\s)([A-Da-d])\s*[\.\)\:\/]\s*"),
    # 5. Trường hợp đáp án bị dính sát vào dấu câu hoặc chữ phía trước khi copy từ PDF
    re.compile(r"(?:^|[\n\s\.\;\?\!\,\)\]\}\"\'\/\-])(?<!\bor\s)([A-D])\s*\.\s*"),
    re.compile(r"(?<![A-Za-z])([A-D])\s*\.\s*"),
]

# Nhận diện điểm bắt đầu của một Phần mới (PART / PHẦN / SECTION / Hướng dẫn bài đọc)
SECTION_HEADER_RE = re.compile(
    r"(?:\n\s*[=_-]{3,}\s*)?(?:\n|\s{2,})\s*(?="
    r"(?:PART|PHẦN|SECTION|UNIT|TASK|EXERCISE)\s*[\dIVX]+\b[\.\:\-\(\s]|"
    r"(?:[IVX]+)\s*[\.\:]\s*(?:VOCABULARY|GRAMMAR|READING|WRITING|CONVERSATION|LISTENING|PRONUNCIATION|USE OF ENGLISH)|"
    r"Read the (?:following )?(?:passage|text|article|conversation|email|letter|advertisement|notice)|"
    r"Choose the (?:best|most|correct) (?:answer|appropriate|word|option)|"
    r"Mark the letter A,\s*B,\s*C,\s*or\s*D|"
    r"Rewrite or complete|Complete the second sentence"
    r")",
    re.IGNORECASE,
)


def split_exam_and_answer_key(raw_text: str):
    """Tự động tách phần Đề bài và phần Answer Key nếu người dùng dán gộp vào cùng 1 ô."""
    pattern = re.compile(
        r"(?:\n\s*[=_-]{4,}\s*)?\n\s*(?:ANSWER KEY(?:\s*&\s*EXPLANATIONS)?|ĐÁP ÁN(?:\s*&\s*GIẢI THÍCH)?|BẢNG ĐÁP ÁN)\b[^\n]*\n(?:\s*[=_-]{4,}\s*\n)?",
        re.IGNORECASE,
    )
    m = pattern.search(raw_text)
    if m:
        q_part = raw_text[: m.start()].strip()
        a_part = raw_text[m.end() :].strip()
        return q_part, a_part
    return raw_text, ""


def split_section_from_chunk(text_chunk: str):
    """Tách tiêu đề PART / Hướng dẫn bài đọc nếu xuất hiện trong khối văn bản."""
    m = SECTION_HEADER_RE.search(text_chunk)
    if m:
        clean_part = text_chunk[: m.start()].strip()
        next_section = text_chunk[m.end() :].strip()
        return clean_part, next_section
    return text_chunk.strip(), ""


def _find_ordered_seq(matches, target_letters=("A", "B", "C", "D")):
    """Tìm chuỗi đáp án A -> B -> C -> D đầu tiên hợp lệ của câu hỏi.
    Nếu trước B có nhiều chữ A (VD: 'Mr. A.' hoặc 'A:' ở phần dẫn), luôn chọn chữ A nằm ngay sát trước B.
    """
    first_letter = target_letters[0]
    second_letter = target_letters[1]

    b_indices = [idx for idx, m in enumerate(matches) if m.group(1).upper() == second_letter]
    for b_idx in b_indices:
        # Tìm chữ A gần nhất nằm ngay trước B
        a_idx = None
        for idx in range(b_idx - 1, -1, -1):
            if matches[idx].group(1).upper() == first_letter:
                a_idx = idx
                break
        if a_idx is None:
            continue

        seq = {first_letter: matches[a_idx], second_letter: matches[b_idx]}
        last_pos = b_idx
        ok = True
        for target in target_letters[2:]:
            found_next = None
            for next_idx in range(last_pos + 1, len(matches)):
                if matches[next_idx].group(1).upper() == target:
                    found_next = next_idx
                    break
            if found_next is None:
                ok = False
                break
            seq[target] = matches[found_next]
            last_pos = found_next

        if ok:
            return seq
    return None


def extract_options_and_passage(block: str):
    """Tách (stem, options, trailing_passage) từ một khối câu hỏi.
    Tự động cắt các đoạn văn Reading hoặc tiêu đề nằm ở các dòng sau đáp án cuối cùng.
    """
    pre_clean_block, explicit_section = split_section_from_chunk(block)

    valid_seq = None
    for pat in OPT_PATTERNS:
        all_m = list(pat.finditer(pre_clean_block))
        seq = _find_ordered_seq(all_m, ("A", "B", "C", "D"))
        if seq:
            valid_seq = seq
            break

    # Dự phòng đề gõ nhầm nhãn đáp án (VD: A. ... B. ... C. ... C. ...)
    if not valid_seq:
        for pat in OPT_PATTERNS[:3]:
            all_m = list(pat.finditer(pre_clean_block))
            if len(all_m) >= 4 and all_m[0].group(1).upper() == "A":
                valid_seq = {
                    letter: all_m[idx]
                    for idx, letter in enumerate(["A", "B", "C", "D"])
                }
                break

    # Dự phòng câu chỉ có 3 hoặc 2 đáp án (A, B, C hoặc True/False A, B)
    if not valid_seq:
        for targets in [("A", "B", "C"), ("A", "B")]:
            for pat in OPT_PATTERNS[:3]:
                all_m = list(pat.finditer(pre_clean_block))
                seq = _find_ordered_seq(all_m, targets)
                if seq:
                    valid_seq = seq
                    break
            if valid_seq:
                break

    if not valid_seq:
        return None, None, explicit_section

    letters = [k for k in ["A", "B", "C", "D"] if k in valid_seq]
    stem = pre_clean_block[: valid_seq[letters[0]].start(1)].strip()
    options = {}
    for idx, letter in enumerate(letters):
        c_start = valid_seq[letter].end()
        c_end = (
            valid_seq[letters[idx + 1]].start(1)
            if idx + 1 < len(letters)
            else len(pre_clean_block)
        )
        options[letter] = pre_clean_block[c_start:c_end].strip()

    # Kiểm tra đáp án cuối cùng (thường là D):
    # Nếu các đáp án A, B, C đều nằm trên 1 dòng mà sau đáp án D lại có xuống dòng (chứa bài Reading / tiêu đề),
    # thì dòng đầu tiên là nội dung đáp án D, các dòng phía sau là bài Reading của câu kế tiếp.
    last_key = letters[-1]
    last_val = options[last_key]
    extra_passage = ""

    if "\n" in last_val and all("\n" not in options[k] for k in letters[:-1]):
        first_line, rest_lines = last_val.split("\n", 1)
        options[last_key] = first_line.strip()
        extra_passage = rest_lines.strip()

    combined_trailing = "\n\n".join(p for p in [extra_passage, explicit_section] if p).strip()
    return stem, options, combined_trailing


def parse_questions(raw_text: str):
    if not raw_text or not raw_text.strip():
        return [], "Chưa nhập đề bài."

    text = raw_text.replace("\r\n", "\n").replace("\r", "\n")
    text = text.replace("\u00a0", " ").replace("\u200b", "").replace("\t", " ")
    text = text.replace("．", ".").replace("：", ":").replace("）", ")")

    # Cắt bỏ phần END OF TEST / --- HẾT --- ở cuối đề
    text = re.sub(
        r"\n\s*[=_-]{3,}\s*\n\s*(?:END OF TEST|HẾT)\s*\n\s*[=_-]{3,}[\s\S]*$",
        "",
        text,
        flags=re.IGNORECASE,
    )
    text = re.sub(
        r"\n+\s*[-=_]{2,}\s*(?:HẾT|END OF TEST)\s*[-=_]{2,}[\s\S]*$",
        "",
        text,
        flags=re.IGNORECASE,
    ).strip()

    text = re.sub(
        r"(?<!^)(?<!\n)(?<![\(\[])\s+((?:Câu|Bài|Question)\s*\d{1,3}\s*[\.\:\)\-])",
        r"\n\1",
        text,
        flags=re.IGNORECASE,
    )

    q_pattern = re.compile(
        r"(?:^|\n)\s*(?:(?P<prefix>Câu|Bài|Question)\s*(?P<num1>\d{1,3})\s*[\.\:\)\-]?|(?P<num2>\d{1,3})\s*[\.\:\)])\s*",
        re.IGNORECASE,
    )
    all_matches = list(q_pattern.finditer(text))
    matches = [
        m for m in all_matches
        if 1 <= int(m.group("num1") or m.group("num2")) <= 250
    ]
    if not matches:
        return [], "Không nhận diện được câu hỏi (Bắt đầu bằng Câu 1:, Bài 1., 1., 1)...)."

    first_intro = text[: matches[0].start()].strip()
    first_intro = re.sub(r"^[=_-]{4,}\s*|\s*[=_-]{4,}$", "", first_intro, flags=re.MULTILINE).strip()

    raw_items = []
    for i, m in enumerate(matches):
        b_start = m.end()
        b_end = matches[i + 1].start() if i + 1 < len(matches) else len(text)
        body = text[b_start:b_end].strip()
        full_seg = text[m.start() : b_end].strip()
        has_prefix = m.group("prefix") is not None
        num_val = int(m.group("num1") or m.group("num2"))

        if raw_items and not has_prefix:
            prev_num = raw_items[-1]["num"]
            prev_has_opts = extract_options_and_passage(raw_items[-1]["body"])[1] is not None
            curr_has_opts = extract_options_and_passage(body)[1] is not None
            is_next_seq = num_val == prev_num + 1

            if not is_next_seq and (not prev_has_opts or not curr_has_opts):
                raw_items[-1]["body"] += "\n" + full_seg
                continue

        raw_items.append({"num": num_val, "body": body})

    parsed = []
    pending_intro = first_intro

    for idx, item in enumerate(raw_items):
        q_num = idx + 1
        current_intro = pending_intro
        pending_intro = ""

        stem, options, trailing_passage = extract_options_and_passage(item["body"])
        if trailing_passage:
            pending_intro = trailing_passage

        if options:
            parsed.append(
                {
                    "id": q_num,
                    "type": "mcq",
                    "stem": stem if stem else f"(Chỗ trống số {q_num})",
                    "options": options,
                    "section_intro": current_intro,
                }
            )
        else:
            clean_block, next_sec = split_section_from_chunk(item["body"])
            if next_sec:
                pending_intro = next_sec

            prefix_hint = ""
            hint_m = re.search(r"->\s*([A-Za-z][^\n_]*?)\s*_{3,}", clean_block)
            if hint_m and not hint_m.group(1).lower().startswith("write "):
                prefix_hint = hint_m.group(1).strip()

            parsed.append(
                {
                    "id": q_num,
                    "type": "text",
                    "stem": clean_block,
                    "options": {},
                    "prefix_hint": prefix_hint,
                    "section_intro": current_intro,
                }
            )

    return parsed, None


def parse_answers(raw_ans: str, questions: list):
    if not raw_ans or not raw_ans.strip():
        return {}, {}, "Chưa nhập đáp án."

    total_q = len(questions)
    q_type_map = {q["id"]: q["type"] for q in questions}
    clean = raw_ans.replace("\r\n", "\n").replace("\r", "\n").strip()

    ans_map = {}
    exp_map = {}

    line_pattern = re.compile(
        r"(?:^|\n)\s*(?:(?:Câu|Bài|Question)\s*)?(\d{1,3})\s*[\.\:\)\-]\s*",
        re.IGNORECASE,
    )
    line_matches = list(line_pattern.finditer(clean))

    if len(line_matches) >= max(1, total_q // 2):
        for i, m in enumerate(line_matches):
            q_num = int(m.group(1))
            if q_num < 1 or q_num > total_q:
                continue
            b_start = m.end()
            b_end = line_matches[i + 1].start() if i + 1 < len(line_matches) else len(clean)
            seg = clean[b_start:b_end].strip()

            seg = re.sub(
                r"\n\s*(?:[=_-]{3,}|PART\s+\d+|PHẦN\s+\d+|SECTION\s+\d+)[\s\S]*$",
                "",
                seg,
                flags=re.IGNORECASE,
            ).strip()

            q_type = q_type_map.get(q_num, "mcq")
            if q_type == "mcq":
                m_opt = re.match(r"^([A-Da-d])(?:\b|[\.\)\:\-\s])(.*)$", seg, flags=re.DOTALL)
                if m_opt:
                    ans_map[q_num] = m_opt.group(1).upper()
                    exp_text = m_opt.group(2).strip().lstrip(".:-)").strip()
                    if exp_text:
                        exp_map[q_num] = exp_text
            else:
                parts = re.split(
                    r"\n\s*(?=\(\s*Giải thích)|\s*\(\s*Giải thích\s*\:",
                    seg,
                    maxsplit=1,
                    flags=re.IGNORECASE,
                )
                main_ans = parts[0].strip()
                main_ans = re.sub(
                    r"\s*\(\s*hoặc\s*\:.*?\)\s*$",
                    "",
                    main_ans,
                    flags=re.IGNORECASE,
                ).strip()
                ans_map[q_num] = main_ans
                if len(parts) > 1:
                    exp_text = parts[1].strip().rstrip(")").strip()
                    if exp_text:
                        exp_map[q_num] = exp_text

    if len(ans_map) < total_q:
        if re.search(r"\d", clean):
            pairs = re.findall(r"(\d{1,3})\s*[\.\:\-\)\/\s]*([A-Da-d])(?![A-Za-z])", clean)
            for q_str, ch in pairs:
                qn = int(q_str)
                if qn not in ans_map and q_type_map.get(qn) == "mcq":
                    ans_map[qn] = ch.upper()
        else:
            letters = re.findall(r"[A-Da-d]", clean)
            for idx, ch in enumerate(letters):
                qn = idx + 1
                if qn not in ans_map and q_type_map.get(qn) == "mcq":
                    ans_map[qn] = ch.upper()

    missing = [i for i in range(1, total_q + 1) if i not in ans_map]
    if missing:
        return {}, {}, f"Thiếu đáp án của câu: {', '.join(map(str, missing))}"

    return ans_map, exp_map, None


# ==========================================
# CHẤM ĐIỂM TRẮC NGHIỆM & TỰ LUẬN
# ==========================================
CONTRACTIONS = [
    (r"\bwon't\b", "will not"),
    (r"\bcan't\b", "cannot"),
    (r"\bdon't\b", "do not"),
    (r"\bdoesn't\b", "does not"),
    (r"\bdidn't\b", "did not"),
    (r"\bhaven't\b", "have not"),
    (r"\bhasn't\b", "has not"),
    (r"\bhadn't\b", "had not"),
    (r"\bwouldn't\b", "would not"),
    (r"\bcouldn't\b", "could not"),
    (r"\bshouldn't\b", "should not"),
    (r"\bi'm\b", "i am"),
    (r"\byou're\b", "you are"),
    (r"\bwe're\b", "we are"),
    (r"\bthey're\b", "they are"),
    (r"\bi've\b", "i have"),
    (r"\byou've\b", "you have"),
    (r"\bwe've\b", "we have"),
    (r"\bthey've\b", "they have"),
    (r"\bi'd\s+rather\b", "i would rather"),
    (r"\byou'd\s+rather\b", "you would rather"),
    (r"\bwe'd\s+rather\b", "we would rather"),
    (r"\bthey'd\s+rather\b", "they would rather"),
    (r"\bhe'd\s+rather\b", "he would rather"),
    (r"\bshe'd\s+rather\b", "she would rather"),
    (r"\bi'll\b", "i will"),
    (r"\byou'll\b", "you will"),
    (r"\bwe'll\b", "we will"),
    (r"\bthey'll\b", "they will"),
    (r"\bhe'll\b", "he will"),
    (r"\bshe'll\b", "she will"),
]


def _normalize_eng(s: str, expand_contractions: bool = True) -> str:
    if not s:
        return ""
    s = s.lower().strip()
    s = s.replace("’", "'").replace("‘", "'").replace("`", "'")
    if expand_contractions:
        for pat, repl in CONTRACTIONS:
            s = re.sub(pat, repl, s)
    s = re.sub(r"[\.\?\!\,\;\:\"']", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def check_answer(q: dict, user_ans: str, correct_ans: str) -> bool:
    if not user_ans or not str(user_ans).strip():
        return False
    if q.get("type") == "mcq":
        return str(user_ans).strip().upper() == str(correct_ans).strip().upper()

    candidates = [user_ans.strip()]
    prefix_hint = q.get("prefix_hint", "")
    if prefix_hint:
        candidates.append(f"{prefix_hint} {user_ans.strip()}")

    valid_targets = [t.strip() for t in str(correct_ans).split("/") if t.strip()]
    for cand in candidates:
        for target in valid_targets:
            if _normalize_eng(cand, True) == _normalize_eng(target, True):
                return True
            if _normalize_eng(cand, False) == _normalize_eng(target, False):
                return True
    return False


# ==========================================
# STATE & TỰ ĐỘNG CẬP NHẬT BỘ TÁCH ĐỀ MỚI
# ==========================================
for k, v in {
    "mode": "input",
    "raw_q": "",
    "raw_a": "",
    "questions": [],
    "answer_key": {},
    "explanations": {},
    "user_answers": {},
    "attempt": 0,
    "parser_version": "",
}.items():
    if k not in st.session_state:
        st.session_state[k] = v

if st.session_state.parser_version != PARSER_VERSION:
    st.session_state.parser_version = PARSER_VERSION
    if st.session_state.raw_q:
        q_text, auto_a = split_exam_and_answer_key(st.session_state.raw_q)
        a_text = st.session_state.raw_a if st.session_state.raw_a else auto_a
        qs, err_q = parse_questions(q_text)
        if not err_q:
            st.session_state.questions = qs
            ak, exps, err_a = parse_answers(a_text, qs)
            if not err_a:
                st.session_state.answer_key = ak
                st.session_state.explanations = exps


# --- MÀN HÌNH 1: NHẬP ĐỀ ---
if st.session_state.mode == "input":
    c1, c2 = st.columns([3, 2], gap="medium")
    with c1:
        st.markdown("**Nội dung đề bài** *(Có thể dán gộp cả đề + ANSWER KEY vào đây)*")
        raw_q = st.text_area(
            "Đề bài",
            value=st.session_state.raw_q,
            height=420,
            label_visibility="collapsed",
            placeholder="Dán đề bài vào đây (Hỗ trợ Reading, Cloze Test, Trắc nghiệm A, B, C, D và Tự luận Writing)...",
        )
    with c2:
        st.markdown("**Đáp án đúng** *(Để trống nếu đã dán kèm ANSWER KEY ở ô bên trái)*")
        raw_a = st.text_area(
            "Đáp án",
            value=st.session_state.raw_a,
            height=360,
            label_visibility="collapsed",
            placeholder="VD: 1A 2B 3C hoặc dán nguyên bảng ANSWER KEY & EXPLANATIONS vào đây...",
        )
        if st.button("Bắt đầu làm bài", type="primary", use_container_width=True):
            q_text, auto_a_text = split_exam_and_answer_key(raw_q)
            final_a_text = raw_a.strip() if raw_a.strip() else auto_a_text

            st.session_state.raw_q = q_text
            st.session_state.raw_a = final_a_text

            qs, err_q = parse_questions(q_text)
            if err_q:
                st.error(err_q)
            else:
                ak, exps, err_a = parse_answers(final_a_text, qs)
                if err_a:
                    st.error(err_a)
                else:
                    st.session_state.questions = qs
                    st.session_state.answer_key = ak
                    st.session_state.explanations = exps
                    st.session_state.user_answers = {}
                    st.session_state.attempt += 1
                    st.session_state.mode = "quiz"
                    st.rerun()


# --- MÀN HÌNH 2: LÀM BÀI ---
elif st.session_state.mode == "quiz":
    qs = st.session_state.questions
    total = len(qs)
    att = st.session_state.attempt

    done = 0
    for q in qs:
        key = f"q_{q['id']}_{att}"
        val = st.session_state.get(key)
        if val is not None and str(val).strip() != "":
            st.session_state.user_answers[q["id"]] = str(val).strip()
        elif q.get("type") == "text" and key in st.session_state:
            st.session_state.user_answers.pop(q["id"], None)

        if str(st.session_state.user_answers.get(q["id"], "")).strip():
            done += 1

    top1, top2 = st.columns([4, 1])
    with top1:
        st.progress(done / total if total else 0, text=f"Đã làm: {done}/{total} câu")
    with top2:
        if st.button("Tạo đề mới", use_container_width=True):
            st.session_state.mode = "input"
            st.rerun()

    for q in qs:
        qid = q["id"]
        if q.get("section_intro"):
            st.markdown(
                f'<div class="section-box">{format_html_text(q["section_intro"])}</div>',
                unsafe_allow_html=True,
            )

        saved = st.session_state.user_answers.get(qid)

        with st.container(border=True):
            st.markdown(
                f'<div class="q-title"><span class="q-num">Câu {qid}:</span> {format_html_text(q["stem"])}</div>',
                unsafe_allow_html=True,
            )
            if q.get("type") == "mcq":
                opts = list(q["options"].keys())
                idx = opts.index(saved) if saved in opts else None
                choice = st.radio(
                    f"Câu {qid}",
                    options=opts,
                    index=idx,
                    format_func=lambda k, o=q["options"]: f"{k}. {o[k]}",
                    key=f"q_{qid}_{att}",
                    label_visibility="collapsed",
                )
                if choice:
                    st.session_state.user_answers[qid] = choice
            else:
                ans_text = st.text_input(
                    f"Câu {qid}",
                    value=saved if saved else "",
                    placeholder="Nhập câu trả lời của bạn vào đây...",
                    key=f"q_{qid}_{att}",
                    label_visibility="collapsed",
                )
                if ans_text.strip():
                    st.session_state.user_answers[qid] = ans_text.strip()
                else:
                    st.session_state.user_answers.pop(qid, None)

    if st.button("Nộp bài", type="primary", use_container_width=True):
        st.session_state.mode = "result"
        st.rerun()


# --- MÀN HÌNH 3: KẾT QUẢ ---
elif st.session_state.mode == "result":
    qs = st.session_state.questions
    ak = st.session_state.answer_key
    exps = st.session_state.explanations
    ua = st.session_state.user_answers
    total = len(qs)

    correct = sum(1 for q in qs if check_answer(q, ua.get(q["id"]), ak.get(q["id"])))
    score = round((correct / total) * 10, 2) if total else 0

    c_score, c_btn1, c_btn2 = st.columns([3, 1, 1])
    with c_score:
        st.markdown(f"### Điểm: `{score}/10` — Đúng `{correct}/{total}` câu")
    with c_btn1:
        if st.button("Làm lại bài này", type="primary", use_container_width=True):
            st.session_state.user_answers = {}
            st.session_state.attempt += 1
            st.session_state.mode = "quiz"
            st.rerun()
    with c_btn2:
        if st.button("Tạo đề mới", use_container_width=True):
            st.session_state.mode = "input"
            st.rerun()

    for q in qs:
        qid = q["id"]
        if q.get("section_intro"):
            st.markdown(
                f'<div class="section-box">{format_html_text(q["section_intro"])}</div>',
                unsafe_allow_html=True,
            )

        u_ans = ua.get(qid)
        c_ans = ak.get(qid)
        exp = exps.get(qid, "")
        is_ok = check_answer(q, u_ans, c_ans)
        cls = "res-correct" if is_ok else "res-wrong"

        opts_html = ""
        if q.get("type") == "mcq":
            for k, v in q["options"].items():
                o_cls = "opt-box"
                if k == c_ans:
                    o_cls += " opt-true"
                elif k == u_ans and not is_ok:
                    o_cls += " opt-false"
                opts_html += f'<div class="{o_cls}"><b>{k}.</b> {format_html_text(v)}</div>'

        u_text = format_html_text(u_ans) if u_ans else "Chưa làm"
        c_text = format_html_text(str(c_ans))
        exp_html = f'<div class="exp-box">💡 <b>Giải thích:</b> {format_html_text(exp)}</div>' if exp else ""

        st.markdown(
            f"""
            <div class="res-card {cls}">
                <div class="q-title"><span class="q-num">Câu {qid}:</span> {format_html_text(q["stem"])}</div>
                {opts_html}
                <div style="margin-top:0.5rem; font-weight:600; font-size:0.92rem; color:#0F172A;">
                    Bạn trả lời: {u_text} <br> Đáp án đúng: {c_text}
                </div>
                {exp_html}
            </div>
            """,
            unsafe_allow_html=True,
        )