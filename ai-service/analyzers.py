import re
import unicodedata
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

from llm_client import call_llm_json


CATEGORY_KEYWORDS = {
    "Groceries": ["grocery", "groceries", "supermarket", "carrefour", "marjane", "food", "market", "produce", "milk", "bread"],
    "Dining": ["dinner", "lunch", "restaurant", "cafe", "coffee", "pizza", "sushi", "breakfast", "brunch", "meal"],
    "Utilities": ["electricity", "water", "internet", "wifi", "fiber", "bill", "utility", "lydec", "gas", "heating", "hvac"],
    "Rent & Housing": ["rent", "apartment", "lease", "loyer", "maintenance", "syndic"],
    "Transport": ["uber", "taxi", "train", "fuel", "gasoline", "careem", "bus", "parking", "toll"],
    "Travel": ["hotel", "riad", "flight", "airbnb", "trip", "booking", "ticket", "excursion", "villa"],
    "Entertainment": ["movie", "cinema", "netflix", "concert", "game", "tickets"],
    "Health": ["pharmacy", "doctor", "medicine", "clinic", "hospital"],
    "Shopping": ["amazon", "ikea", "clothes", "electronics", "furniture"],
}


CURRENCY_PATTERN = r"MAD|DHS?|DIRHAMS?|EUR|USD|€|\$"
AMOUNT_WITH_CURRENCY_RE = re.compile(
    rf"(?<!\w)(\d(?:[\d\s.,]*\d)?|\d+)\s*({CURRENCY_PATTERN})(?!\w)",
    re.IGNORECASE,
)


def _normalise_text(value: str) -> str:
    value = unicodedata.normalize("NFKD", str(value or ""))
    value = "".join(ch for ch in value if not unicodedata.combining(ch))
    return value.lower().strip()


def _parse_number(raw: str) -> Optional[float]:
    """Parse amounts such as 450, 450.50, 1 000,00 or 1,000.00."""
    value = re.sub(r"\s+", "", str(raw)).replace("'", "")
    if not value:
        return None

    if "," in value and "." in value:
        if value.rfind(".") > value.rfind(","):
            value = value.replace(",", "")
        else:
            value = value.replace(".", "").replace(",", ".")
    elif "," in value:
        tail = value.rsplit(",", 1)[1]
        value = value.replace(",", ".") if len(tail) in (1, 2) else value.replace(",", "")
    elif "." in value:
        tail = value.rsplit(".", 1)[1]
        if len(tail) not in (1, 2):
            value = value.replace(".", "")

    try:
        parsed = float(value)
        return parsed if parsed > 0 else None
    except (TypeError, ValueError):
        return None


def _extract_note_amount(note: str) -> Optional[float]:
    """An amount explicitly written in the note takes precedence over the form field."""
    match = AMOUNT_WITH_CURRENCY_RE.search(note or "")
    if match:
        return _parse_number(match.group(1))
    return None


def _safe_amount(value: Any) -> float:
    parsed = _parse_number(str(value)) if value is not None else None
    return parsed or 0.0


def _detect_category(text: str, allowed_categories: List[str]) -> Optional[str]:
    lower = _normalise_text(text)
    allowed_lookup = {_normalise_text(category): category for category in allowed_categories}

    for category, keywords in CATEGORY_KEYWORDS.items():
        for keyword in keywords:
            if re.search(rf"(?<![a-z0-9]){re.escape(_normalise_text(keyword))}(?![a-z0-9])", lower):
                if _normalise_text(category) in allowed_lookup:
                    return allowed_lookup[_normalise_text(category)]
                # Also support category variants returned by the frontend.
                for allowed_normalised, original in allowed_lookup.items():
                    if allowed_normalised.startswith(_normalise_text(category).split()[0]):
                        return original
    return None


def _match_category(text: str, allowed_categories: List[str]) -> str:
    return _detect_category(text, allowed_categories) or (allowed_categories[0] if allowed_categories else "Other")


def _compute_equal_shares(total_amount: float, participants: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    total_cents = int(round(total_amount * 100))
    count = len(participants)
    if count == 0:
        return []

    base, remainder = divmod(total_cents, count)
    result: List[Dict[str, Any]] = []
    for index, member in enumerate(participants):
        cents = base + (1 if index < remainder else 0)
        result.append({
            "userId": str(member["id"]),
            "name": str(member.get("name") or member.get("email") or member["id"]),
            "amount": round(cents / 100, 2),
            "percentage": round((cents / total_cents) * 100, 2) if total_cents else 0.0,
        })
    return result


def _member_aliases(member: Dict[str, Any]) -> List[str]:
    """Return name and email aliases, including the part before @ in an email."""
    values = [member.get("name"), member.get("email"), member.get("username")]
    aliases = set()
    for value in values:
        if not value:
            continue
        normalised = _normalise_text(str(value))
        if "@" in normalised:
            normalised = normalised.split("@", 1)[0]
        normalised = normalised.strip()
        if len(normalised) >= 2:
            aliases.add(normalised)
            # A full name is useful, but also match its first name.
            first = normalised.split()[0]
            if len(first) >= 2:
                aliases.add(first)
    return sorted(aliases, key=len, reverse=True)


def _contains_alias(text: str, alias: str) -> bool:
    # Word boundaries are implemented explicitly so names such as member1 do not
    # accidentally match member10.
    return bool(re.search(rf"(?<![a-z0-9]){re.escape(alias)}(?![a-z0-9])", text))


def _detect_excluded_members(note: str, members: List[Dict[str, Any]]) -> List[str]:
    text = _normalise_text(note)
    excluded: List[str] = []

    for member in members:
        uid = str(member.get("id", ""))
        for alias in _member_aliases(member):
            if not _contains_alias(text, alias):
                continue

            escaped = re.escape(alias)
            before = rf"(?:without|absent|except|excluding|not|sans|hors|sauf)\s+(?:the\s+)?{escaped}"
            after = (
                rf"{escaped}\s+(?:(?:was|is|were|remain(?:ed)?|n['’]etait|n['’]etaient)\s+)?"
                rf"(?:absent|away|excluded|not\s+present|wasn['’]t\s+there|didn['’]t\s+attend|"
                rf"did\s+not\s+attend|didn['’]t\s+participate|did\s+not\s+participate|"
                rf"n['’]etait\s+pas\s+present|n['’]a\s+pas\s+participe)\b"
            )
            if re.search(before, text) or re.search(after, text):
                if uid and uid not in excluded:
                    excluded.append(uid)
                break

    return excluded


def _parse_percentages(note: str, active_members: List[Dict[str, Any]]) -> Optional[List[float]]:
    matches = re.findall(r"(\d{1,3}(?:\.\d+)?)\s*%", note or "")
    if len(matches) != len(active_members):
        return None
    values = [float(value) for value in matches]
    if abs(sum(values) - 100.0) <= 0.1:
        return values
    return None


def _percentage_shares(total_amount: float, members: List[Dict[str, Any]], percentages: List[float]) -> List[Dict[str, Any]]:
    total_cents = int(round(total_amount * 100))
    shares: List[Dict[str, Any]] = []
    allocated = 0
    for index, (member, percentage) in enumerate(zip(members, percentages)):
        cents = total_cents - allocated if index == len(members) - 1 else int(round(total_cents * percentage / 100.0))
        allocated += cents
        shares.append({
            "userId": str(member["id"]),
            "name": str(member.get("name") or member.get("email") or member["id"]),
            "amount": round(cents / 100, 2),
            "percentage": round(float(percentage), 2),
        })
    return shares


def _derive_title(note: str, category: str) -> str:
    cleaned = AMOUNT_WITH_CURRENCY_RE.sub("", note or "")
    # Do not turn an absence explanation into part of the expense title.
    parts = re.split(r"[.!?;]\s*", cleaned)
    parts = [
        part for part in parts
        if part.strip() and not re.search(
            r"\b(absent|away|excluded|not present|did not attend|didn['’]t attend|n['’]etait pas present)\b",
            _normalise_text(part),
        )
    ]
    cleaned = re.sub(r"\s+", " ", " ".join(parts)).strip(" .,-")
    if len(cleaned) >= 4:
        return cleaned[:52].strip().capitalize()
    return f"Shared {category}"


def _make_fallback_result(
    note: str,
    amount: float,
    title: str,
    currency: str,
    members: List[Dict[str, Any]],
    categories: List[str],
) -> Dict[str, Any]:
    excluded_ids = _detect_excluded_members(note, members)
    active_members = [m for m in members if str(m.get("id")) not in excluded_ids]

    # Keep a valid, non-empty split if the note accidentally excludes everyone.
    if not active_members:
        active_members = list(members)
        excluded_ids = []

    percentages = _parse_percentages(note, active_members)
    split_method = "excluded" if excluded_ids else "equal"
    if percentages:
        split_method = "percentage"
        shares = _percentage_shares(amount, active_members, percentages)
    else:
        shares = _compute_equal_shares(amount, active_members)

    category = _match_category(f"{title} {note}", categories)
    suggested_title = title or _derive_title(note, category)
    excluded_names = [str(m.get("name") or m.get("email") or m.get("id")) for m in members if str(m.get("id")) in excluded_ids]
    included_names = [str(m.get("name") or m.get("email") or m.get("id")) for m in active_members]

    if excluded_names:
        explanation = (
            f"Excluded {', '.join(excluded_names)} because the note says they were absent. "
            f"Split {amount:.2f} {currency} equally among {len(active_members)} participant(s): "
            f"{', '.join(included_names)}."
        )
    elif percentages:
        explanation = f"Detected a percentage split totaling 100% for {amount:.2f} {currency}."
    else:
        explanation = f"Categorized as {category} and split {amount:.2f} {currency} equally among {len(active_members)} participant(s)."

    return {
        "suggestedTitle": suggested_title,
        "suggestedCategory": category,
        "suggestedAmount": round(amount, 2),
        "splitMethod": split_method,
        "participantIds": [str(m["id"]) for m in active_members],
        "excludedMemberIds": excluded_ids,
        "suggestedShares": shares,
        "explanation": explanation,
        "confidence": 0.93 if excluded_ids or percentages else 0.78,
        "source": "fallback",
    }


def _normalise_llm_result(
    llm_result: Dict[str, Any],
    fallback: Dict[str, Any],
    members: List[Dict[str, Any]],
    effective_amount: float,
    note: str,
    title: str,
    categories: List[str],
    currency: str,
) -> Optional[Dict[str, Any]]:
    known_ids = {str(member.get("id")) for member in members if member.get("id") is not None}
    if not known_ids:
        return None

    # Rule-based detection of absence is deliberately authoritative: a model must
    # not re-include someone explicitly described as absent.
    excluded_ids = list(fallback.get("excludedMemberIds") or [])
    model_excluded = [str(value) for value in llm_result.get("excludedMemberIds", []) if str(value) in known_ids]
    excluded_ids = list(dict.fromkeys(excluded_ids + model_excluded))

    if excluded_ids:
        participant_ids = [str(member["id"]) for member in members if str(member.get("id")) not in excluded_ids]
    else:
        raw_ids = llm_result.get("participantIds")
        participant_ids = [str(value) for value in raw_ids if str(value) in known_ids] if isinstance(raw_ids, list) else []
        if not participant_ids:
            participant_ids = list(fallback.get("participantIds") or [])

    participant_ids = list(dict.fromkeys(participant_ids))
    if not participant_ids:
        return None

    active_members = [member for member in members if str(member.get("id")) in participant_ids]
    if not active_members:
        return None

    method = str(llm_result.get("splitMethod") or fallback.get("splitMethod") or "equal").lower()
    if method not in {"equal", "percentage", "exact", "custom", "excluded"}:
        method = "equal"
    if excluded_ids and method == "equal":
        method = "excluded"

    # Recompute equal/excluded shares from trusted IDs and amount. For custom AI
    # shares, accept them only when every selected member appears exactly once and
    # the amounts reconcile to the total within one cent.
    shares = []
    raw_shares = llm_result.get("suggestedShares")
    if method in {"percentage", "exact", "custom"} and isinstance(raw_shares, list):
        parsed_shares = []
        seen = set()
        valid = True
        for item in raw_shares:
            if not isinstance(item, dict):
                valid = False
                break
            uid = str(item.get("userId", ""))
            share_amount = _safe_amount(item.get("amount"))
            if uid not in participant_ids or uid in seen:
                valid = False
                break
            seen.add(uid)
            parsed_shares.append({
                "userId": uid,
                "name": next((str(m.get("name") or m.get("email") or uid) for m in active_members if str(m.get("id")) == uid), uid),
                "amount": round(share_amount, 2),
                "percentage": round(float(item.get("percentage") or 0), 2),
            })
        if valid and seen == set(participant_ids) and abs(round(sum(s["amount"] for s in parsed_shares) * 100) - round(effective_amount * 100)) <= 1:
            shares = parsed_shares
        else:
            method = "excluded" if excluded_ids else "equal"

    if not shares:
        percentages = _parse_percentages(note, active_members) if method == "percentage" else None
        if percentages:
            shares = _percentage_shares(effective_amount, active_members, percentages)
        else:
            shares = _compute_equal_shares(effective_amount, active_members)
            if method not in {"excluded"}:
                method = "equal"

    rule_category = _detect_category(note, categories) if note else None
    llm_category = str(llm_result.get("suggestedCategory") or "").strip()
    category = rule_category or llm_category or fallback["suggestedCategory"]
    if categories and category not in categories:
        category = fallback["suggestedCategory"]

    excluded_names = [str(m.get("name") or m.get("email") or m.get("id")) for m in members if str(m.get("id")) in excluded_ids]
    if excluded_names:
        explanation = (
            f"Excluded {', '.join(excluded_names)} because the note says they were absent. "
            f"Split {effective_amount:.2f} {currency} among {len(active_members)} participant(s)."
        )
    else:
        explanation = str(llm_result.get("explanation") or fallback.get("explanation") or "AI split generated.")

    try:
        confidence = float(llm_result.get("confidence", 0.85))
    except (TypeError, ValueError):
        confidence = 0.85

    return {
        "suggestedTitle": str(llm_result.get("suggestedTitle") or title or fallback["suggestedTitle"]),
        "suggestedCategory": category,
        "suggestedAmount": round(effective_amount, 2),
        "splitMethod": method,
        "participantIds": participant_ids,
        "excludedMemberIds": excluded_ids,
        "suggestedShares": shares,
        "explanation": explanation,
        "confidence": max(0.0, min(1.0, confidence)),
        "source": "ai",
    }


def suggest_split_logic(data: Dict[str, Any]) -> Dict[str, Any]:
    note = str(data.get("note", "")).strip()
    form_amount = _safe_amount(data.get("amount"))
    # Important: the natural-language amount wins over the amount input when the
    # note contains an explicit currency amount (e.g. note=450 MAD, field=1000).
    note_amount = _extract_note_amount(note)
    effective_amount = note_amount if note_amount is not None else form_amount
    if effective_amount <= 0:
        effective_amount = 100.0

    title = str(data.get("title") or "").strip()
    currency = str(data.get("currency") or "MAD")
    members: List[Dict[str, Any]] = data.get("members") or []
    categories: List[str] = data.get("categories") or list(CATEGORY_KEYWORDS.keys())

    fallback = _make_fallback_result(note, effective_amount, title, currency, members, categories)

    if not note or not members:
        return fallback

    prompt_payload = {
        "note": note,
        "formAmount": form_amount,
        "effectiveAmount": effective_amount,
        "currency": currency,
        "title": title,
        "members": [
            {
                "id": str(member.get("id", "")),
                "name": str(member.get("name") or ""),
                "email": str(member.get("email") or ""),
                "aliases": _member_aliases(member),
            }
            for member in members
        ],
        "categories": categories,
    }

    llm_result = call_llm_json(
        system_prompt=(
            "You are BudgetLens AI Split Assistant. Analyze the note carefully. "
            "Return ONLY valid JSON with keys: suggestedTitle, suggestedCategory, suggestedAmount, "
            "splitMethod ('equal'|'percentage'|'exact'|'custom'|'excluded'), participantIds (array of exact member IDs), "
            "excludedMemberIds (array of exact member IDs), suggestedShares (array of {userId, name, amount, percentage}), "
            "explanation (concise string), confidence (0..1).\n"
            "Rules: The amount explicitly written in the note takes precedence over formAmount. "
            "Match people by name, email, or aliases, but always return their exact ID. "
            "A person described as absent, not present, away, or excluded must not be included in participantIds. "
            "Do not invent members or IDs. If a note says 'with member1' and 'member2 was absent', "
            "include the payer/group members except member2, unless the note explicitly says otherwise. "
            "For an equal split, divide the total among included participants and make the amounts add up exactly."
        ),
        user_prompt=__import__("json").dumps(prompt_payload, ensure_ascii=False),
    )

    if isinstance(llm_result, dict) and isinstance(llm_result.get("participantIds"), list) and llm_result.get("participantIds"):
        normalised = _normalise_llm_result(
            llm_result, fallback, members, effective_amount, note, title, categories, currency
        )
        if normalised:
            return normalised

    return fallback


def detect_anomaly_logic(data: Dict[str, Any]) -> Dict[str, Any]:
    expense = data.get("expense") or {}
    history = data.get("history") or []
    currency = str(data.get("currency") or "MAD")

    amount = float(expense.get("amount") or 0)
    title = str(expense.get("title") or "")
    category = str(expense.get("category") or "Other")
    notes = str(expense.get("notes") or "")
    exp_date_str = str(expense.get("expenseDate") or "")
    participant_count = int(expense.get("participantCount") or 1)
    group_member_count = int(expense.get("groupMemberCount") or 1)

    try:
        exp_dt = datetime.fromisoformat(exp_date_str.replace("Z", "+00:00"))
    except Exception:
        exp_dt = datetime.utcnow()

    for history_item in history:
        history_amount = float(history_item.get("amount") or 0)
        if abs(history_amount - amount) < 0.01:
            try:
                history_dt = datetime.fromisoformat(str(history_item.get("expenseDate", "")).replace("Z", "+00:00"))
                hours_diff = abs((exp_dt - history_dt).total_seconds()) / 3600.0
            except Exception:
                hours_diff = 999
            history_title = str(history_item.get("title") or "").strip().lower()
            if hours_diff <= 48 and (history_title == title.strip().lower() or history_item.get("category") == category):
                return {
                    "isAnomaly": True,
                    "severity": "review_needed",
                    "category": "potential_duplicate",
                    "reason": f"Potential duplicate transaction: '{title}' ({amount:.2f} {currency}) matches '{history_item.get('title')}' recorded within {hours_diff:.0f} hours.",
                    "confidence": 0.92,
                    "source": "fallback",
                }

    if len(history) >= 3:
        amounts = [float(item.get("amount") or 0) for item in history]
        average = sum(amounts) / len(amounts)
        if average > 0 and amount > average * 2.5 and amount > 200:
            ratio = amount / average
            return {
                "isAnomaly": True,
                "severity": "review_needed" if ratio >= 3.8 else "watch",
                "category": "high_amount",
                "reason": f"Charge of {amount:.2f} {currency} is {ratio:.1f}x above the group's historical average ({average:.2f} {currency}).",
                "confidence": 0.88,
                "source": "fallback",
            }

        category_amounts = [float(item.get("amount") or 0) for item in history if item.get("category") == category]
        if len(category_amounts) >= 2:
            category_average = sum(category_amounts) / len(category_amounts)
            if category_average > 0 and amount > category_average * 2.2:
                return {
                    "isAnomaly": True,
                    "severity": "watch",
                    "category": "category_spike",
                    "reason": f"{category} spend ({amount:.2f} {currency}) is {(amount / category_average):.1f}x the typical {category} average ({category_average:.2f} {currency}).",
                    "confidence": 0.83,
                    "source": "fallback",
                }

    if re.search(r"\b(urgent|error|mistake|refund|dispute|double|unknown|verify|reimburse)\b", notes, re.IGNORECASE):
        return {
            "isAnomaly": True,
            "severity": "info",
            "category": "unusual_note",
            "reason": f'Expense note flagged for member review: "{notes[:80]}".',
            "confidence": 0.76,
            "source": "fallback",
        }

    if group_member_count >= 3 and participant_count == 1:
        return {
            "isAnomaly": True,
            "severity": "info",
            "category": "split_inconsistency",
            "reason": f"Only 1 participant selected in a {group_member_count}-member shared group.",
            "confidence": 0.75,
            "source": "fallback",
        }

    import json
    llm_result = call_llm_json(
        system_prompt=(
            "You are BudgetLens Anomaly Guard. Return JSON with keys: isAnomaly (bool), "
            "severity ('info'|'watch'|'review_needed'), category ('high_amount'|'potential_duplicate'|'category_spike'|'unusual_note'|'split_inconsistency'), "
            "reason (string), confidence (0..1)."
        ),
        user_prompt=json.dumps(data, ensure_ascii=False),
    )
    if llm_result and isinstance(llm_result.get("isAnomaly"), bool):
        llm_result["source"] = "ai"
        return llm_result

    return {
        "isAnomaly": False,
        "severity": "info",
        "category": "high_amount",
        "reason": "Expense aligns with normal group spending patterns.",
        "confidence": 0.91,
        "source": "fallback",
    }


def monthly_digest_logic(data: Dict[str, Any]) -> Dict[str, Any]:
    import json
    llm_result = call_llm_json(
        system_prompt=(
            "You are BudgetLens Financial Digest Analyst. Given monthly shared-expense metrics, "
            "return ONLY JSON with keys: insights (array of 3 concise insight strings) and "
            "recommendations (array of 2-3 actionable recommendation strings)."
        ),
        user_prompt=json.dumps(data, ensure_ascii=False),
    )
    if (
        llm_result
        and isinstance(llm_result.get("insights"), list)
        and isinstance(llm_result.get("recommendations"), list)
        and len(llm_result["insights"]) > 0
        and len(llm_result["recommendations"]) > 0
    ):
        llm_result["source"] = "ai"
        return llm_result

    month = data.get("month", "")
    group_name = data.get("groupName", "your groups")
    currency = data.get("currency", "MAD")
    total = float(data.get("totalSpending") or 0)
    previous = float(data.get("previousMonthSpending") or 0)
    change_percentage = float(data.get("changePercentage") or 0)
    categories = data.get("categoryBreakdown") or []
    contributors = data.get("topContributors") or []
    unusual_count = int(data.get("unusualExpensesCount") or 0)
    outstanding = float(data.get("outstandingTotal") or 0)

    insights = []
    if previous > 0:
        direction = "rose" if change_percentage >= 0 else "dropped"
        insights.append(f"Spending in {group_name} {direction} by {abs(change_percentage):.1f}% in {month} ({total:,.2f} {currency} vs {previous:,.2f} {currency} last month).")
    else:
        insights.append(f"{group_name} recorded {total:,.2f} {currency} in total shared expenses during {month}.")

    if categories:
        top_category = categories[0]
        insights.append(f"{top_category['category']} accounted for the largest share at {top_category['amount']:,.2f} {currency} ({top_category['percentage']:.1f}% across {top_category['count']} transaction(s)).")

    if contributors:
        top_contributor = contributors[0]
        insights.append(f"{top_contributor['name']} led upfront contributions with {top_contributor['totalPaid']:,.2f} {currency} paid across {top_contributor['expenseCount']} shared expense(s).")

    recommendations = []
    if outstanding > 0:
        recommendations.append(f"Clear {outstanding:,.2f} {currency} in pending group balances using suggested settlements to start next month balanced.")
    else:
        recommendations.append("All member balances are reconciled for this period — keep recording settlements promptly.")

    if unusual_count > 0:
        recommendations.append(f"Inspect {unusual_count} unusual charge alert(s) in AI Alerts to confirm receipts or request adjustments.")
    else:
        recommendations.append("No spending anomalies detected; consider reviewing your top category budget cap for next month.")

    return {"insights": insights, "recommendations": recommendations, "source": "fallback"}
