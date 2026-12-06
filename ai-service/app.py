import os
from datetime import datetime, timezone
from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from analyzers import detect_anomaly_logic, monthly_digest_logic, suggest_split_logic

load_dotenv()

app = Flask(__name__)
CORS(app)


@app.get("/health")
def health():
    return jsonify({
        "success": True,
        "service": "budgetlens-ai-service",
        "llmConfigured": bool(os.getenv("LLM_API_KEY") or os.getenv("OPENAI_API_KEY")),
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }), 200


@app.post("/ai/suggest-split")
def suggest_split():
    payload = request.get_json(silent=True) or {}
    if not payload.get("note"):
        return jsonify({"success": False, "message": "Field 'note' is required"}), 400
    result = suggest_split_logic(payload)
    return jsonify(result), 200


@app.post("/ai/detect-anomaly")
def detect_anomaly():
    payload = request.get_json(silent=True) or {}
    if not payload.get("expense"):
        return jsonify({"success": False, "message": "Field 'expense' is required"}), 400
    result = detect_anomaly_logic(payload)
    return jsonify(result), 200


@app.post("/ai/monthly-digest")
def monthly_digest():
    payload = request.get_json(silent=True) or {}
    result = monthly_digest_logic(payload)
    return jsonify(result), 200


if __name__ == "__main__":
    port = int(os.getenv("PORT", "5001"))
    app.run(host="0.0.0.0", port=port, debug=os.getenv("FLASK_ENV") == "development")
