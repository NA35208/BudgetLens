import re
from datetime import datetime
from typing import Any, Dict, List, Optional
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


def _match_category(text: str, allowed_categories: List[str]) -> str:
    lower = text.lower()
    for cat, keywords in CATEGORY_KEYWORDS.items():
        if any(kw in lower for kw in keywords):
            for allowed in allowed_categories:
                if cat.split(" ")[0].lower() in allowed.lower():
                    return allowed
            return cat
    return allowed_categories[0] if allowed_categories else "Other"


def _compute_equal_shares(total_amount: float, participants: List[Dict[str, str]]) -> List[Dict[str, Any]]:
    total_cents = round(total_amount * 100)
    count = len(participants)
    if count == 0:
        return []
    base = total_cents // count
    remainder = total_cents - base * count
    result = []
    for idx, m in enumerate(participants):
        cents = base + (1 if idx < remainder else 0)
        amt = round(cents / 100, 2)
        pct = round((cents / total_cents) * 100, 2) if total_cents > 0 else 0.0
        result.append({
            "userId": m["id"],
            "name": m["name"],
            "amount": amt,
            "percentage": pct,
        })
    return result


def suggest_split_logic(data: Dict[str, Any]) -> Dict[str, Any]:
    note = str(data.get("note", "")).strip()
    amount: Optional[float] = data.get("amount")
    title = str(data.get("title") or "").strip()
    currency = str(data.get("currency") or "MAD")
    members: List[Dict[str, str]] = data.get("members") or []
    categories: List[str] = data.get("categories") or list(CATEGORY_KEYWORDS.keys())

    # Try LLM first if configured
    llm_result = call_llm_json(
        system_prompt=(
            "You are BudgetLens AI Split Assistant. Parse natural-language shared expense notes "
            "and return ONLY valid JSON with keys: suggestedTitle, suggestedCategory, suggestedAmount, "
            "splitMethod ('equal'|'percentage'|'exact'|'custom'|'excluded'), participantIds (array of member IDs), "
            "excludedMemberIds (array of member IDs), suggestedShares (array of {userId, name, amount, percentage}), "
            "explanation (concise string), confidence (0..1)."
        ),
        user_prompt=json_prompt_suggest(note, amount, title, currency, members, categories),
    )

    if llm_result and isinstance(llm_result.get("participantIds"), list) and len(llm_result["participantIds"]) > 0:
        llm_result["source"] = "ai"
        return llm_result

    # Rule-based NLP fallback
    lower = note.lower()

    parsed_amount = float(amount) if amount and float(amount) > 0 else 0.0
    if parsed_amount <= 0:
        m = re.search(r"(\d+(?:[.,]\d{1,2})?)\s*(?:mad|dh|eur|usd|\$|€)?", note, re.IGNORECASE)
        if m:
            parsed_amount = float(m.group(1).replace(",", "."))
        else:
            parsed_amount = 100.0

    excluded_ids: List[str] = []
    explicit_ids: List[str] = []

    for member in members:
        uid = member["id"]
        name = member["name"]
        first = name.split(" ")[0].lower()
        full = name.lower()
        if first not in lower and full not in lower:
            continue

        absent_pattern = (
            rf"(?:without|absent|except|excluding|not|sans|hors)\s+{re.escape(first)}"
            rf"|{re.escape(first)}\s+(?:was\s+absent|is\s+absent|absent|away|excluded|didn't|did\s+not)"
        )
        if re.search(absent_pattern, lower, re.IGNORECASE):
            excluded_ids.append(uid)
        else:
            explicit_ids.append(uid)

    # Check percentage pattern like "60% / 40%" or "70% nadia 30% karim"
    pct_matches = re.findall(r"(\d{1,3}(?:\.\d+)?)\s*%", note)

    active_members = [m for m in members if m["id"] not in excluded_ids]
    # If note explicitly lists companions ("with Karim" + "Sara was absent") or ("only Karim and Sara")
    if explicit_ids and not excluded_ids and re.search(r"\b(?:only|just|between|for)\b", lower):
        active_set = set(explicit_ids)
        if len(active_set) == 1 and members:
            active_set.add(members[0]["id"])
        active_members = [m for m in members if m["id"] in active_set]

    if not active_members:
        active_members = list(members)

    split_method = "excluded" if excluded_ids else "equal"
    suggested_shares = _compute_equal_shares(parsed_amount, active_members)

    if len(pct_matches) == len(active_members):
        pcts = [float(p) for p in pct_matches]
        if abs(sum(pcts) - 100.0) <= 0.1:
            split_method = "percentage"
            total_cents = round(parsed_amount * 100)
            suggested_shares = []
            running = 0
            for idx, m in enumerate(active_members):
                if idx == len(active_members) - 1:
                    cents = total_cents - running
                else:
                    cents = round(total_cents * pcts[idx] / 100.0)
                    running += cents
                suggested_shares.append({
                    "userId": m["id"],
                    "name": m["name"],
                    "amount": round(cents / 100, 2),
                    "percentage": round(pcts[idx], 2),
                })

    suggested_category = _match_category(f"{title} {note}", categories)
    suggested_title = title or _derive_title(note, suggested_category)

    excluded_names = [m["name"] for m in members if m["id"] in excluded_ids]
    included_names = [m["name"].split(" ")[0] for m in active_members]

    if excluded_names:
        explanation = (
            f"Excluded {', '.join(excluded_names)} based on absence in your note. "
            f"Divided {parsed_amount:.2f} {currency} equally across {len(active_members)} active members ({', '.join(included_names)})."
        )
    elif split_method == "percentage":
        explanation = (
            f"Detected custom percentage split ({'/'.join(pct_matches)}%) across "
            f"{', '.join(included_names)} totaling {parsed_amount:.2f} {currency}."
        )
    else:
        explanation = (
            f"Categorized as {suggested_category} and split {parsed_amount:.2f} {currency} equally "
            f"among {len(active_members)} participant(s)."
        )

    return {
        "suggestedTitle": suggested_title,
        "suggestedCategory": suggested_category,
        "suggestedAmount": round(parsed_amount, 2),
        "splitMethod": split_method,
        "participantIds": [m["id"] for m in active_members],
        "excludedMemberIds": excluded_ids,
        "suggestedShares": suggested_shares,
        "explanation": explanation,
        "confidence": 0.87 if excluded_ids or split_method == "percentage" else 0.81,
        "source": "fallback",
    }


def _derive_title(note: str, category: str) -> str:
    cleaned = re.sub(r"\b\d+(?:[.,]\d{1,2})?\s*(?:mad|dh|eur|usd|\$|€)?\b", "", note, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s+", " ", cleaned).strip(" .,-")
    if len(cleaned) >= 4:
        return cleaned[:52].strip().capitalize()
    return f"Shared {category}"


def json_prompt_suggest(note, amount, title, currency, members, categories) -> str:
    import json
    return json.dumps({
        "note": note,
        "amount": amount,
        "title": title,
        "currency": currency,
        "members": members,
        "categories": categories,
    })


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

    # 1. Duplicate transaction check (within 48h, matching amount & similar title/category)
    for h in history:
        h_amt = float(h.get("amount") or 0)
        if abs(h_amt - amount) < 0.01:
            try:
                h_dt = datetime.fromisoformat(str(h.get("expenseDate", "")).replace("Z", "+00:00"))
                hours_diff = abs((exp_dt - h_dt).total_seconds()) / 3600.0
            except Exception:
                hours_diff = 999
            h_title = str(h.get("title") or "").strip().lower()
            if hours_diff <= 48 and (h_title == title.strip().lower() or h.get("category") == category):
                return {
                    "isAnomaly": True,
                    "severity": "review_needed",
                    "category": "potential_duplicate",
                    "reason": (
                        f"Potential duplicate transaction: '{title}' ({amount:.2f} {currency}) "
                        f"matches '{h.get('title')}' recorded within {hours_diff:.0f} hours."
                    ),
                    "confidence": 0.92,
                    "source": "fallback",
                }

    # 2. Statistical high amount outlier
    if len(history) >= 3:
        amounts = [float(h.get("amount") or 0) for h in history]
        avg = sum(amounts) / len(amounts)
        if avg > 0 and amount > avg * 2.5 and amount > 200:
            ratio = amount / avg
            return {
                "isAnomaly": True,
                "severity": "review_needed" if ratio >= 3.8 else "watch",
                "category": "high_amount",
                "reason": (
                    f"Charge of {amount:.2f} {currency} is {ratio:.1f}x above the group's "
                    f"historical average ({avg:.2f} {currency})."
                ),
                "confidence": 0.88,
                "source": "fallback",
            }

        # 3. Category spike
        cat_amounts = [float(h.get("amount") or 0) for h in history if h.get("category") == category]
        if len(cat_amounts) >= 2:
            cat_avg = sum(cat_amounts) / len(cat_amounts)
            if cat_avg > 0 and amount > cat_avg * 2.2:
                return {
                    "isAnomaly": True,
                    "severity": "watch",
                    "category": "category_spike",
                    "reason": (
                        f"{category} spend ({amount:.2f} {currency}) is {(amount / cat_avg):.1f}x "
                        f"the typical {category} average ({cat_avg:.2f} {currency})."
                    ),
                    "confidence": 0.83,
                    "source": "fallback",
                }

    # 4. Unusual note keywords
    if re.search(r"\b(urgent|error|mistake|refund|dispute|double|unknown|verify|reimburse)\b", notes, re.IGNORECASE):
        return {
            "isAnomaly": True,
            "severity": "info",
            "category": "unusual_note",
            "reason": f"Expense note flagged for member review: \"{notes[:80]}\".",
            "confidence": 0.76,
            "source": "fallback",
        }

    # 5. Split inconsistency
    if group_member_count >= 3 and participant_count == 1:
        return {
            "isAnomaly": True,
            "severity": "info",
            "category": "split_inconsistency",
            "reason": f"Only 1 participant selected in a {group_member_count}-member shared group.",
            "confidence": 0.75,
            "source": "fallback",
        }

    # Optional LLM refinement if configured
    import json
    llm_res = call_llm_json(
        system_prompt=(
            "You are BudgetLens Anomaly Guard. Return JSON with keys: isAnomaly (bool), "
            "severity ('info'|'watch'|'review_needed'), category ('high_amount'|'potential_duplicate'|'category_spike'|'unusual_note'|'split_inconsistency'), "
            "reason (string), confidence (0..1)."
        ),
        user_prompt=json.dumps(data),
    )
    if llm_res and isinstance(llm_res.get("isAnomaly"), bool):
        llm_res["source"] = "ai"
        return llm_res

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
    llm_res = call_llm_json(
        system_prompt=(
            "You are BudgetLens Financial Digest Analyst. Given monthly shared-expense metrics, "
            "return ONLY JSON with keys: insights (array of 3 concise insight strings) and "
            "recommendations (array of 2-3 actionable recommendation strings)."
        ),
        user_prompt=json.dumps(data),
    )
    if (
        llm_res
        and isinstance(llm_res.get("insights"), list)
        and isinstance(llm_res.get("recommendations"), list)
        and len(llm_res["insights"]) > 0
        and len(llm_res["recommendations"]) > 0
    ):
        llm_res["source"] = "ai"
        return llm_res

    month = data.get("month", "")
    group_name = data.get("groupName", "your groups")
    currency = data.get("currency", "MAD")
    total = float(data.get("totalSpending") or 0)
    prev = float(data.get("previousMonthSpending") or 0)
    change_pct = float(data.get("changePercentage") or 0)
    categories = data.get("categoryBreakdown") or []
    contributors = data.get("topContributors") or []
    unusual_count = int(data.get("unusualExpensesCount") or 0)
    outstanding = float(data.get("outstandingTotal") or 0)

    insights = []
    if prev > 0:
        direction = "rose" if change_pct >= 0 else "dropped"
        insights.append(
            f"Spending in {group_name} {direction} by {abs(change_pct):.1f}% in {month} "
            f"({total:,.2f} {currency} vs {prev:,.2f} {currency} last month)."
        )
    else:
        insights.append(
            f"{group_name} recorded {total:,.2f} {currency} in total shared expenses during {month}."
        )

    if categories:
        top_cat = categories[0]
        insights.append(
            f"{top_cat['category']} accounted for the largest share at {top_cat['amount']:,.2f} {currency} "
            f"({top_cat['percentage']:.1f}% across {top_cat['count']} transaction(s))."
        )

    if contributors:
        top_c = contributors[0]
        insights.append(
            f"{top_c['name']} led upfront contributions with {top_c['totalPaid']:,.2f} {currency} "
            f"paid across {top_c['expenseCount']} shared expense(s)."
        )

    recommendations = []
    if outstanding > 0:
        recommendations.append(
            f"Clear {outstanding:,.2f} {currency} in pending group balances using suggested settlements to start next month balanced."
        )
    else:
        recommendations.append(
            "All member balances are reconciled for this period — keep recording settlements promptly."
        )

    if unusual_count > 0:
        recommendations.append(
            f"Inspect {unusual_count} unusual charge alert(s) in AI Alerts to confirm receipts or request adjustments."
        )
    else:
        recommendations.append(
            "No spending anomalies detected; consider reviewing your top category budget cap for next month."
        )

    return {
        "insights": insights,
        "recommendations": recommendations,
        "source": "fallback",
    }
