import os
import sys
import unittest
from pathlib import Path

# Ensure ai-service root is on sys.path and no real LLM call is made during unit tests
AI_ROOT = Path(__file__).resolve().parents[1]
if str(AI_ROOT) not in sys.path:
    sys.path.insert(0, str(AI_ROOT))

os.environ["LLM_API_KEY"] = ""
os.environ["OPENAI_API_KEY"] = ""

from app import app  # noqa: E402


class AiServiceTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        self.members = [
            {"id": "u1", "name": "Nadia Ouchchikh", "email": "nadia@budgetlens.app"},
            {"id": "u2", "name": "Karim Bennani", "email": "karim@budgetlens.app"},
            {"id": "u3", "name": "Sara El Amrani", "email": "sara@budgetlens.app"},
        ]

    def test_health_endpoint(self):
        resp = self.client.get("/health")
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertTrue(data["success"])
        self.assertEqual(data["service"], "budgetlens-ai-service")

    def test_suggest_split_requires_note(self):
        resp = self.client.post("/ai/suggest-split", json={"members": self.members})
        self.assertEqual(resp.status_code, 400)

    def test_suggest_split_excludes_absent_member(self):
        resp = self.client.post(
            "/ai/suggest-split",
            json={
                "note": "450 MAD groceries for dinner with Karim. Sara was absent.",
                "amount": 450,
                "currency": "MAD",
                "members": self.members,
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["splitMethod"], "excluded")
        self.assertIn("u3", data["excludedMemberIds"])
        self.assertEqual(len(data["participantIds"]), 2)
        self.assertAlmostEqual(sum(s["amount"] for s in data["suggestedShares"]), 450.0, places=2)

    def test_suggest_split_percentage(self):
        resp = self.client.post(
            "/ai/suggest-split",
            json={
                "note": "Electricity bill split 50% / 30% / 20%",
                "amount": 1000,
                "currency": "MAD",
                "members": self.members,
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["splitMethod"], "percentage")
        self.assertEqual([s["amount"] for s in data["suggestedShares"]], [500.0, 300.0, 200.0])

    def test_detect_anomaly_duplicate_and_outlier(self):
        dup_resp = self.client.post(
            "/ai/detect-anomaly",
            json={
                "currency": "MAD",
                "expense": {
                    "title": "Marjane Groceries",
                    "amount": 450,
                    "category": "Groceries",
                    "notes": "",
                    "expenseDate": "2026-12-06T12:00:00Z",
                    "participantCount": 3,
                    "groupMemberCount": 3,
                },
                "history": [
                    {
                        "title": "Marjane Groceries",
                        "amount": 450,
                        "category": "Groceries",
                        "expenseDate": "2026-12-06T08:00:00Z",
                    }
                ],
            },
        )
        self.assertEqual(dup_resp.status_code, 200)
        dup_data = dup_resp.get_json()
        self.assertTrue(dup_data["isAnomaly"])
        self.assertEqual(dup_data["category"], "potential_duplicate")

        outlier_resp = self.client.post(
            "/ai/detect-anomaly",
            json={
                "currency": "MAD",
                "expense": {
                    "title": "Emergency Compressor",
                    "amount": 3500,
                    "category": "Utilities",
                    "notes": "AC repair",
                    "expenseDate": "2026-12-07T12:00:00Z",
                    "participantCount": 3,
                    "groupMemberCount": 3,
                },
                "history": [
                    {"title": "Bill 1", "amount": 300, "category": "Utilities", "expenseDate": "2026-11-01T12:00:00Z"},
                    {"title": "Bill 2", "amount": 350, "category": "Utilities", "expenseDate": "2026-11-10T12:00:00Z"},
                    {"title": "Bill 3", "amount": 320, "category": "Utilities", "expenseDate": "2026-11-20T12:00:00Z"},
                ],
            },
        )
        self.assertEqual(outlier_resp.status_code, 200)
        outlier_data = outlier_resp.get_json()
        self.assertTrue(outlier_data["isAnomaly"])
        self.assertEqual(outlier_data["category"], "high_amount")

    def test_monthly_digest_endpoint(self):
        resp = self.client.post(
            "/ai/monthly-digest",
            json={
                "month": "2026-12",
                "groupName": "Casa Oasis Apartment",
                "currency": "MAD",
                "totalSpending": 2000,
                "previousMonthSpending": 1000,
                "changePercentage": 100.0,
                "categoryBreakdown": [{"category": "Rent & Housing", "amount": 1500, "percentage": 75.0, "count": 1}],
                "topContributors": [{"name": "Nadia Ouchchikh", "totalPaid": 2000, "expenseCount": 2}],
                "unusualExpensesCount": 1,
                "outstandingTotal": 500,
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["source"], "fallback")
        self.assertGreaterEqual(len(data["insights"]), 1)
        self.assertGreaterEqual(len(data["recommendations"]), 1)


if __name__ == "__main__":
    unittest.main()
