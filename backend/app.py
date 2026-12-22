"""
app.py - Flask Backend Server for NutriVision AI.

Replaces the legacy Google/Gemini API Express server with a self-contained
Python Flask + MobileNetV2 CNN backend supporting all frontend features:
- Authentication (register, login, guest, convert-guest, onboarding, JWT)
- Profile, Settings, Photo upload, Password change, Account deletion
- AI Food Recognition & Analysis (MobileNetV2 + TTA + multi-region plate scan)
- Feedback collection for continuous model retraining (/api/food/feedback)
- Food Catalog Search & Barcode Lookup
- Meals CRUD, Dashboard analytics, Progress, Insights
- Weight, Water, and Exercise tracking
- Local Context-Aware AI Nutrition Coach (/api/coach/chat)
"""

from __future__ import annotations

import copy
import datetime as dt
import os
import secrets
import time
import uuid
from functools import wraps
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional

from dotenv import load_dotenv
from flask import Flask, g, jsonify, request, send_from_directory
from flask_cors import CORS

# Load environment variables from backend/.env or project root .env
BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
load_dotenv(BACKEND_DIR / ".env")
load_dotenv(PROJECT_ROOT / ".env")

from chatbot import chat_with_nutrition_coach
from database import (
    DEFAULT_GOALS,
    DEFAULT_USER_SETTINGS,
    calculate_targets,
    db,
    decode_token,
    generate_token,
    hash_password,
    now_iso,
    sanitize_user,
    verify_password,
)
from nutrition import get_nutrition, lookup_barcode, search_foods
from predict import predict_food, predictor, save_feedback_sample

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 30 * 1024 * 1024  # 30 MB image uploads
CORS(app, resources={r"/api/*": {"origins": "*"}})


# ================= AUTH MIDDLEWARE =================
def _extract_user() -> Optional[Dict[str, Any]]:
    auth_header = request.headers.get("Authorization", "")
    if not auth_header.startswith("Bearer "):
        return None
    token = auth_header.split(" ", 1)[1].strip()
    payload = decode_token(token)
    if not payload or "id" not in payload:
        return None
    return db.find_user_by_id(payload["id"])


def require_auth(fn: Callable) -> Callable:
    @wraps(fn)
    def wrapper(*args, **kwargs):
        user = _extract_user()
        if not user:
            return jsonify({"error": "Authentication required. Please log in."}), 401
        g.user = user
        return fn(*args, **kwargs)

    return wrapper


def optional_auth(fn: Callable) -> Callable:
    @wraps(fn)
    def wrapper(*args, **kwargs):
        g.user = _extract_user()
        return fn(*args, **kwargs)

    return wrapper


def _json() -> Dict[str, Any]:
    return request.get_json(silent=True) or {}


def _today_str() -> str:
    return dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%d")


# ================= ERROR HANDLERS =================
@app.errorhandler(404)
def handle_404(err):
    if request.path.startswith("/api/"):
        return jsonify({"error": "API endpoint not found."}), 404
    dist_index = PROJECT_ROOT / "dist" / "index.html"
    if dist_index.exists():
        return send_from_directory(str(PROJECT_ROOT / "dist"), "index.html")
    return jsonify({"error": "Not found"}), 404


@app.errorhandler(413)
def handle_413(_err):
    return jsonify({"error": "Uploaded file exceeds 30MB limit."}), 413


@app.errorhandler(Exception)
def handle_exception(err):
    if request.path.startswith("/api/"):
        print(f"[API Error] {request.method} {request.path}: {err}")
        return jsonify({"error": str(err) or "An unexpected server error occurred."}), 500
    raise err


# ================= HEALTH & MODEL STATUS =================
@app.route("/api/health", methods=["GET"])
def health():
    return jsonify(
        {
            "status": "healthy",
            "app": "NutriVision AI",
            "backend": "Flask + MobileNetV2",
            "timestamp": now_iso(),
            "aiConfigured": True,
            "model": predictor.get_status(),
            "feedbackSamples": db.get_feedback_count(),
        }
    )


@app.route("/api/model/status", methods=["GET"])
def model_status():
    return jsonify(
        {
            **predictor.get_status(),
            "feedbackSamples": db.get_feedback_count(),
        }
    )


# ================= AUTH ROUTES =================
@app.route("/api/auth/register", methods=["POST"])
def register():
    body = _json()
    name = (body.get("name") or "").strip()
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""
    profile = body.get("profile") or {}
    goals = body.get("goals")

    if not name or not email or not password:
        return jsonify({"error": "Name, email, and password are required."}), 400
    if len(password) < 6:
        return jsonify({"error": "Password must be at least 6 characters."}), 400
    if db.find_user_by_email(email):
        return jsonify({"error": "An account with this email already exists."}), 409

    initial_profile = {
        **profile,
        "dietaryPreferences": profile.get("dietaryPreferences") or [],
        "dietaryRestrictions": profile.get("dietaryRestrictions") or [],
        "preferredUnits": profile.get("preferredUnits") or "metric",
        "onboardingCompleted": bool(
            profile.get("age") or profile.get("heightCm") or profile.get("currentWeightKg")
        ),
    }
    calculated_goals = goals or (
        calculate_targets(initial_profile)
        if initial_profile.get("currentWeightKg") and initial_profile.get("heightCm")
        else copy.deepcopy(DEFAULT_GOALS)
    )

    new_user = {
        "id": f"usr_{int(time.time() * 1000)}_{secrets.token_hex(3)}",
        "name": name,
        "email": email,
        "passwordHash": hash_password(password),
        "profile": initial_profile,
        "goals": calculated_goals,
        "settings": copy.deepcopy(DEFAULT_USER_SETTINGS),
        "createdAt": now_iso(),
    }
    db.create_user(new_user)
    token = generate_token(new_user)
    return jsonify({"message": "Account created successfully", "token": token, "user": sanitize_user(new_user)}), 201


@app.route("/api/auth/login", methods=["POST"])
def login():
    body = _json()
    email = (body.get("email") or "").strip().lower()
    password = body.get("password") or ""

    if not email or not password:
        return jsonify({"error": "Email and password are required."}), 400

    user = db.find_user_by_email(email)
    if not user or not verify_password(password, user.get("passwordHash", "")):
        return jsonify({"error": "Invalid email or password."}), 401

    token = generate_token(user)
    return jsonify({"message": "Login successful", "token": token, "user": sanitize_user(user)})


@app.route("/api/auth/google", methods=["POST"])
def google_compat_login():
    """Compatibility route for frontend's quick email sign-in (local DB, no Google API)."""
    body = _json()
    email = (body.get("email") or "").strip().lower()
    name = body.get("name")
    avatar_url = body.get("avatarUrl") or ""
    google_id = body.get("googleId")

    if not email:
        return jsonify({"error": "Email is required."}), 400

    user = db.find_user_by_email(email)
    if not user:
        user = {
            "id": f"usr_g_{int(time.time() * 1000)}_{secrets.token_hex(3)}",
            "name": name or email.split("@")[0],
            "email": email,
            "passwordHash": hash_password(f"local_{secrets.token_hex(8)}"),
            "googleId": google_id or f"local_{int(time.time() * 1000)}",
            "avatarUrl": avatar_url,
            "profile": {
                "dietaryPreferences": [],
                "dietaryRestrictions": [],
                "preferredUnits": "metric",
                "onboardingCompleted": False,
            },
            "goals": copy.deepcopy(DEFAULT_GOALS),
            "settings": copy.deepcopy(DEFAULT_USER_SETTINGS),
            "createdAt": now_iso(),
        }
        db.create_user(user)

    token = generate_token(user)
    return jsonify({"message": "Sign-in successful", "token": token, "user": sanitize_user(user)})


@app.route("/api/auth/guest", methods=["POST"])
def create_guest():
    guest_id = f"guest_{secrets.token_hex(4).upper()}"
    session_id = f"sess_{int(time.time() * 1000)}_{secrets.token_hex(3)}"
    guest_user = {
        "id": guest_id,
        "name": "Guest User",
        "email": f"{guest_id.lower()}@guest.nutrivision.ai",
        "passwordHash": "guest_ephemeral_token",
        "isGuest": True,
        "guestSessionId": session_id,
        "profile": {
            "dietaryPreferences": [],
            "dietaryRestrictions": [],
            "preferredUnits": "metric",
            "onboardingCompleted": False,
        },
        "goals": copy.deepcopy(DEFAULT_GOALS),
        "settings": copy.deepcopy(DEFAULT_USER_SETTINGS),
        "createdAt": now_iso(),
    }
    db.create_user(guest_user)
    token = generate_token(guest_user)
    return (
        jsonify(
            {
                "message": "Guest session created successfully",
                "token": token,
                "guestId": guest_id,
                "sessionId": session_id,
                "user": sanitize_user(guest_user),
            }
        ),
        201,
    )


@app.route("/api/auth/convert-guest", methods=["POST"])
@require_auth
def convert_guest():
    user = g.user
    if not user.get("isGuest"):
        return jsonify({"error": "Current account is already a permanent account."}), 400

    body = _json()
    email = (body.get("email") or "").strip().lower()
    name = body.get("name")
    password = body.get("password")
    google_id = body.get("googleId")

    if not email:
        return jsonify({"error": "A valid email address is required to create your permanent account."}), 400

    existing = db.find_user_by_email(email)
    if existing and existing["id"] != user["id"]:
        return jsonify({"error": "An account with this email already exists. Please choose another email."}), 409

    pw_hash = user["passwordHash"]
    if password:
        if len(password) < 6:
            return jsonify({"error": "Password must be at least 6 characters."}), 400
        pw_hash = hash_password(password)
    elif google_id:
        pw_hash = hash_password(f"local_{secrets.token_hex(8)}")

    updated = db.update_user(
        user["id"],
        {
            "name": (name or "").strip() or user.get("name") or "NutriVision Member",
            "email": email,
            "passwordHash": pw_hash,
            "googleId": google_id,
            "isGuest": False,
            "guestSessionId": None,
        },
    )
    token = generate_token(updated)
    return jsonify(
        {
            "message": "Account successfully converted! All your guest data and history have been saved.",
            "token": token,
            "user": sanitize_user(updated),
        }
    )


@app.route("/api/auth/guest-logout", methods=["POST"])
@require_auth
def guest_logout():
    body = _json()
    if g.user.get("isGuest") and body.get("discardData", True) is not False:
        db.delete_guest_session(g.user["id"])
    return jsonify({"message": "Guest session ended successfully"})


@app.route("/api/auth/onboarding", methods=["POST"])
@require_auth
def onboarding():
    user = g.user
    body = _json()
    cur_prof = user.get("profile") or {}
    cur_weight = float(body["currentWeightKg"]) if body.get("currentWeightKg") else (
        cur_prof.get("currentWeightKg") or cur_prof.get("weightKg")
    )
    diet_pref = body.get("dietPreference") or cur_prof.get("dietPreference") or "no_preference"
    diet_prefs = body.get("dietaryPreferences")
    if not isinstance(diet_prefs, list):
        diet_prefs = [diet_pref] if body.get("dietPreference") else (cur_prof.get("dietaryPreferences") or [])

    updated_profile = {
        **cur_prof,
        "gender": body.get("gender") if body.get("gender") is not None else cur_prof.get("gender", "prefer_not_to_say"),
        "age": int(body["age"]) if body.get("age") else cur_prof.get("age"),
        "dateOfBirth": body.get("dateOfBirth") or cur_prof.get("dateOfBirth"),
        "heightCm": float(body["heightCm"]) if body.get("heightCm") else cur_prof.get("heightCm"),
        "startingWeightKg": cur_weight,
        "currentWeightKg": cur_weight,
        "weightKg": cur_weight,
        "targetWeightKg": float(body["targetWeightKg"]) if body.get("targetWeightKg") else cur_prof.get("targetWeightKg"),
        "fitnessGoal": body.get("fitnessGoal") or cur_prof.get("fitnessGoal") or "maintain",
        "pace": body.get("pace") or cur_prof.get("pace") or "moderate",
        "activityLevel": body.get("activityLevel") or cur_prof.get("activityLevel") or "moderate",
        "dietPreference": diet_pref,
        "dietaryPreferences": diet_prefs,
        "dietaryRestrictions": body["dietaryRestrictions"] if isinstance(body.get("dietaryRestrictions"), list) else (cur_prof.get("dietaryRestrictions") or []),
        "nutritionFocus": body["nutritionFocus"] if isinstance(body.get("nutritionFocus"), list) else (cur_prof.get("nutritionFocus") or ["Calories", "Protein"]),
        "preferredUnits": body.get("preferredUnits") or cur_prof.get("preferredUnits") or "metric",
        "onboardingCompleted": True,
    }
    new_goals = calculate_targets(updated_profile)

    if updated_profile.get("currentWeightKg"):
        db.add_weight_entry(
            {
                "id": f"wt_onboard_{int(time.time() * 1000)}",
                "userId": user["id"],
                "weightKg": float(updated_profile["currentWeightKg"]),
                "date": now_iso(),
                "notes": "Initial weight recorded during onboarding",
            }
        )

    if body.get("preferredUnits"):
        imp = body["preferredUnits"] == "imperial"
        db.update_user_settings(
            user["id"],
            {"units": {"weight": "lb" if imp else "kg", "height": "ft_in" if imp else "cm", "water": "oz" if imp else "ml"}},
        )

    updated_user = db.update_user(
        user["id"],
        {
            "name": (body.get("name") or "").strip() or user["name"],
            "profile": updated_profile,
            "goals": new_goals,
        },
    )
    return jsonify({"message": "Onboarding completed successfully", "user": sanitize_user(updated_user)})


@app.route("/api/auth/me", methods=["GET"])
@require_auth
def get_me():
    return jsonify({"user": sanitize_user(g.user)})


# ================= PROFILE, SETTINGS & ACCOUNT =================
@app.route("/api/profile", methods=["GET"])
@app.route("/api/auth/profile", methods=["GET"])
@require_auth
def get_profile():
    user = g.user
    return jsonify(
        {
            "user": sanitize_user(user),
            "name": user["name"],
            "email": user["email"],
            "avatarUrl": user.get("avatarUrl"),
            "profile": user.get("profile") or {},
            "goals": user.get("goals") or DEFAULT_GOALS,
            "settings": user.get("settings") or DEFAULT_USER_SETTINGS,
        }
    )


@app.route("/api/profile", methods=["PUT"])
@app.route("/api/auth/profile", methods=["PUT"])
@require_auth
def update_profile():
    user = g.user
    body = _json()
    name = body.get("name")
    input_profile = body.get("profile") or {}
    custom_goals = body.get("customGoals")
    auto_calc = bool(body.get("autoCalculateGoals"))

    updated_name = user["name"]
    if name is not None:
        if not isinstance(name, str) or not name.strip():
            return jsonify({"error": "Name cannot be blank."}), 400
        if len(name.strip()) > 60:
            return jsonify({"error": "Name cannot exceed 60 characters."}), 400
        updated_name = name.strip()

    for field, low, high, label in (
        ("age", 1, 120, "Age"),
        ("heightCm", 50, 300, "Height"),
        ("currentWeightKg", 20, 400, "Weight"),
        ("targetWeightKg", 20, 400, "Target weight"),
    ):
        val = input_profile.get(field)
        if val is not None:
            try:
                num = float(val)
            except (TypeError, ValueError):
                return jsonify({"error": f"{label} must be a valid number."}), 400
            if num < low or num > high:
                return jsonify({"error": f"{label} must be between {low} and {high}."}), 400

    cur_profile = user.get("profile") or {}
    updated_profile = {**cur_profile, **input_profile}
    if "currentWeightKg" in input_profile and input_profile["currentWeightKg"]:
        updated_profile["weightKg"] = float(input_profile["currentWeightKg"])
        updated_profile["currentWeightKg"] = float(input_profile["currentWeightKg"])
        if updated_profile["currentWeightKg"] != cur_profile.get("currentWeightKg"):
            db.add_weight_entry(
                {
                    "id": f"wt_{int(time.time() * 1000)}",
                    "userId": user["id"],
                    "weightKg": updated_profile["currentWeightKg"],
                    "date": now_iso(),
                    "notes": "Profile weight update",
                }
            )

    settings = user.get("settings") or DEFAULT_USER_SETTINGS
    cur_goals = user.get("goals") or DEFAULT_GOALS
    updated_goals = cur_goals
    recalculated = False

    if custom_goals and (custom_goals.get("dailyCalories") or custom_goals.get("dailyProtein")):
        new_cal = max(800, int(custom_goals.get("dailyCalories") or cur_goals["dailyCalories"]))
        new_pro = max(20, int(custom_goals.get("dailyProtein") or cur_goals["dailyProtein"]))
        new_carbs = int(custom_goals.get("dailyCarbs") or cur_goals["dailyCarbs"] or round(new_cal * 0.45 / 4))
        new_fat = int(custom_goals.get("dailyFat") or cur_goals["dailyFat"] or round(new_cal * 0.25 / 9))
        new_fiber = int(custom_goals.get("dailyFiber") or cur_goals["dailyFiber"] or 28)
        new_water = int(custom_goals.get("dailyWaterMl") or cur_goals["dailyWaterMl"] or 2500)
        updated_goals = {
            "dailyCalories": new_cal,
            "dailyProtein": new_pro,
            "dailyCarbs": new_carbs,
            "dailyFat": new_fat,
            "dailyFiber": new_fiber,
            "dailyWaterMl": new_water,
        }
        db.update_user_settings(
            user["id"],
            {
                "nutrition": {
                    "targetMode": "custom",
                    "customCalories": new_cal,
                    "customProtein": new_pro,
                    "customCarbs": new_carbs,
                    "customFat": new_fat,
                    "customWaterMl": new_water,
                }
            },
        )
    elif auto_calc or (settings.get("nutrition", {}).get("targetMode") != "custom" and input_profile):
        updated_goals = calculate_targets(updated_profile)
        recalculated = True
        db.update_user_settings(
            user["id"],
            {"nutrition": {**(settings.get("nutrition") or {}), "targetMode": "recommended"}},
        )

    updated_user = db.update_user(
        user["id"],
        {"name": updated_name, "profile": updated_profile, "goals": updated_goals},
    )
    return jsonify({"message": "Profile updated successfully", "recalculated": recalculated, "user": sanitize_user(updated_user)})


@app.route("/api/settings", methods=["GET"])
@require_auth
def get_settings():
    return jsonify({"settings": g.user.get("settings") or DEFAULT_USER_SETTINGS})


@app.route("/api/settings", methods=["PUT"])
@require_auth
def update_settings():
    user = g.user
    settings_in = _json().get("settings")
    if not isinstance(settings_in, dict):
        return jsonify({"error": "Settings object is required."}), 400

    updated_settings = db.update_user_settings(user["id"], settings_in)
    nutrition = settings_in.get("nutrition")
    if isinstance(nutrition, dict):
        cur_goals = user.get("goals") or DEFAULT_GOALS
        if nutrition.get("targetMode") == "custom":
            new_goals = {
                "dailyCalories": int(nutrition.get("customCalories") or cur_goals["dailyCalories"]),
                "dailyProtein": int(nutrition.get("customProtein") or cur_goals["dailyProtein"]),
                "dailyCarbs": int(nutrition.get("customCarbs") or cur_goals["dailyCarbs"]),
                "dailyFat": int(nutrition.get("customFat") or cur_goals["dailyFat"]),
                "dailyFiber": int(cur_goals.get("dailyFiber") or 28),
                "dailyWaterMl": int(nutrition.get("customWaterMl") or cur_goals["dailyWaterMl"]),
            }
            db.update_user(user["id"], {"goals": new_goals})
        elif nutrition.get("targetMode") == "recommended" and (user.get("profile") or {}).get("currentWeightKg"):
            db.update_user(user["id"], {"goals": calculate_targets(user["profile"])})

    refreshed = db.find_user_by_id(user["id"])
    return jsonify({"message": "Settings updated successfully", "settings": updated_settings, "user": sanitize_user(refreshed)})


@app.route("/api/profile/photo", methods=["POST"])
@require_auth
def upload_photo():
    photo = _json().get("photo")
    if photo is not None and not isinstance(photo, str):
        return jsonify({"error": "Photo data must be a valid string."}), 400
    updated = db.update_user(g.user["id"], {"avatarUrl": photo or None})
    return jsonify(
        {
            "message": "Profile photo updated successfully" if photo else "Profile photo removed successfully",
            "avatarUrl": updated.get("avatarUrl"),
            "user": sanitize_user(updated),
        }
    )


@app.route("/api/profile/photo", methods=["DELETE"])
@require_auth
def remove_photo():
    updated = db.update_user(g.user["id"], {"avatarUrl": None})
    return jsonify({"message": "Profile photo removed successfully", "avatarUrl": None, "user": sanitize_user(updated)})


@app.route("/api/account/change-password", methods=["POST"])
@require_auth
def change_password():
    user = g.user
    if user.get("isGuest"):
        return jsonify({"error": "Guest accounts do not have passwords."}), 400
    body = _json()
    current_pw = body.get("currentPassword") or ""
    new_pw = body.get("newPassword") or ""
    if not current_pw or not new_pw:
        return jsonify({"error": "Current password and new password are required."}), 400
    if len(new_pw) < 6:
        return jsonify({"error": "New password must be at least 6 characters long."}), 400
    if not verify_password(current_pw, user.get("passwordHash", "")):
        return jsonify({"error": "Current password is incorrect."}), 400
    db.update_user(user["id"], {"passwordHash": hash_password(new_pw)})
    return jsonify({"message": "Password changed successfully."})


@app.route("/api/account", methods=["DELETE"])
@require_auth
def delete_account():
    if not db.delete_user(g.user["id"]):
        return jsonify({"error": "User could not be found to delete."}), 404
    return jsonify({"message": "Account and all associated records permanently deleted."})


@app.route("/api/account/clear-guest-data", methods=["POST"])
@require_auth
def clear_guest_data():
    if not g.user.get("isGuest"):
        return jsonify({"error": "Only temporary guest accounts can clear session data here."}), 400
    db.clear_user_data(g.user["id"])
    refreshed = db.find_user_by_id(g.user["id"])
    return jsonify({"message": "Guest session data cleared successfully.", "user": sanitize_user(refreshed) if refreshed else None})


# ================= AI FOOD RECOGNITION, SEARCH & MEALS =================
@app.route("/api/food/analyze", methods=["POST"])
@app.route("/api/analyze", methods=["POST"])
@optional_auth
def analyze_food():
    image_source = None
    if "file" in request.files:
        image_source = request.files["file"].read()
    elif "image" in request.files:
        image_source = request.files["image"].read()
    else:
        body = _json()
        image_source = body.get("image")

    if not image_source:
        return jsonify({"error": "Please upload or capture an image to analyze."}), 400

    try:
        result = predict_food(image_source)
        return jsonify(result)
    except Exception as exc:
        print(f"[Analyze] MobileNetV2 prediction error: {exc}")
        return jsonify({"error": str(exc) or "Unable to analyze this image."}), 500


@app.route("/api/food/feedback", methods=["POST"])
@optional_auth
def submit_feedback():
    """Save a corrected food label + optional image for self-improving model retraining."""
    body = _json()
    corrected = (body.get("correctedLabel") or "").strip()
    if not corrected:
        return jsonify({"error": "correctedLabel is required."}), 400

    image_path = None
    if body.get("image"):
        image_path = save_feedback_sample(body["image"], corrected)

    rec = db.record_feedback(
        user_id=g.user["id"] if g.user else None,
        predicted_label=body.get("predictedLabel"),
        corrected_label=corrected,
        confidence=body.get("confidence"),
        image_path=image_path,
    )
    return jsonify(
        {
            "message": "Thank you! Feedback saved to improve future model training.",
            "feedback": rec,
            "nutrition": get_nutrition(corrected),
        }
    ), 201


@app.route("/api/food/search", methods=["GET"])
@optional_auth
def food_search():
    q = request.args.get("q", "")
    category = request.args.get("category", "All")
    results = search_foods(q, category)
    return jsonify({"results": results, "count": len(results)})


@app.route("/api/food/barcode/<code>", methods=["GET"])
@optional_auth
def food_barcode(code: str):
    food = lookup_barcode(code)
    if food:
        return jsonify({"found": True, "food": food})
    return (
        jsonify(
            {
                "found": False,
                "message": f"Barcode {code} not found in database. You can manually enter food details or scan a photo.",
            }
        ),
        404,
    )


@app.route("/api/food/recent", methods=["GET"])
@require_auth
def food_recent():
    meals = db.get_meals_by_user_id(g.user["id"], "all")
    freq_map: Dict[str, Dict[str, Any]] = {}
    recent: List[Dict[str, Any]] = []
    seen = set()

    for meal in meals:
        for item in meal.get("detectedFoods") or []:
            key = (item.get("name") or "").lower().strip()
            if not key:
                continue
            if key in freq_map:
                freq_map[key]["count"] += 1
            else:
                freq_map[key] = {"count": 1, "item": item}
            if key not in seen and len(recent) < 8:
                seen.add(key)
                recent.append(item)

    frequent = [v["item"] for v in sorted(freq_map.values(), key=lambda x: -x["count"])[:8]]
    return jsonify({"frequent": frequent, "recent": recent})


def _normalize_food_items(raw_items: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    ts = int(time.time() * 1000)
    normalized = []
    for idx, f in enumerate(raw_items):
        micros = f.get("micronutrients") or {}
        normalized.append(
            {
                "id": f.get("id") or f"item_{ts}_{idx}",
                "name": f.get("name") or "Food Item",
                "portion": f.get("portion") or f"{f.get('portionGrams') or 100} g",
                "portionGrams": int(round(float(f.get("portionGrams") or 100))),
                "calories": int(round(float(f.get("calories") or 0))),
                "protein": round(float(f.get("protein") or 0), 1),
                "carbs": round(float(f.get("carbs") or 0), 1),
                "fat": round(float(f.get("fat") or 0), 1),
                "fiber": round(float(f.get("fiber") or 0), 1),
                "sugar": round(float(f.get("sugar") or 0), 1),
                "micronutrients": {
                    "vitaminA_mcg": int(round(float(micros.get("vitaminA_mcg") or 0))),
                    "vitaminC_mg": round(float(micros.get("vitaminC_mg") or 0), 1),
                    "calcium_mg": int(round(float(micros.get("calcium_mg") or 0))),
                    "iron_mg": round(float(micros.get("iron_mg") or 0), 1),
                    "potassium_mg": int(round(float(micros.get("potassium_mg") or 0))),
                },
                "confidence": int(round(float(f.get("confidence") or 85))),
                "foodCategory": f.get("foodCategory") or "General",
                "notes": f.get("notes") or "",
            }
        )
    return normalized


@app.route("/api/meals", methods=["POST"])
@require_auth
def create_meal():
    body = _json()
    raw_foods = body.get("detectedFoods")
    if not isinstance(raw_foods, list) or len(raw_foods) == 0:
        return jsonify({"error": "A meal must contain at least one food item."}), 400

    foods = _normalize_food_items(raw_foods)
    comp_cal = sum(i["calories"] for i in foods)
    comp_prot = round(sum(i["protein"] for i in foods), 1)
    comp_carbs = round(sum(i["carbs"] for i in foods), 1)
    comp_fat = round(sum(i["fat"] for i in foods), 1)
    comp_fiber = round(sum(i["fiber"] for i in foods), 1)
    comp_micros = {
        "vitaminA_mcg": sum(i["micronutrients"]["vitaminA_mcg"] for i in foods),
        "vitaminC_mg": round(sum(i["micronutrients"]["vitaminC_mg"] for i in foods), 1),
        "calcium_mg": sum(i["micronutrients"]["calcium_mg"] for i in foods),
        "iron_mg": round(sum(i["micronutrients"]["iron_mg"] for i in foods), 1),
        "potassium_mg": sum(i["micronutrients"]["potassium_mg"] for i in foods),
    }
    comp_conf = round(sum(i["confidence"] for i in foods) / len(foods))

    new_meal = {
        "id": f"meal_{int(time.time() * 1000)}_{secrets.token_hex(3)}",
        "userId": g.user["id"],
        "mealTitle": (body.get("mealTitle") or "").strip() or "Logged Meal",
        "mealType": body.get("mealType") or "lunch",
        "date": body.get("date") or now_iso(),
        "image": body.get("image") or "",
        "detectedFoods": foods,
        "totalCalories": int(round(float(body["totalCalories"]))) if body.get("totalCalories") is not None else comp_cal,
        "totalProtein": round(float(body["totalProtein"]), 1) if body.get("totalProtein") is not None else comp_prot,
        "totalCarbs": round(float(body["totalCarbs"]), 1) if body.get("totalCarbs") is not None else comp_carbs,
        "totalFat": round(float(body["totalFat"]), 1) if body.get("totalFat") is not None else comp_fat,
        "totalFiber": round(float(body["totalFiber"]), 1) if body.get("totalFiber") is not None else comp_fiber,
        "totalMicronutrients": body.get("totalMicronutrients") or comp_micros,
        "averageConfidence": int(round(float(body["averageConfidence"]))) if body.get("averageConfidence") is not None else comp_conf,
        "healthInsights": body.get("healthInsights") if isinstance(body.get("healthInsights"), list) else [],
        "dietaryFlags": body.get("dietaryFlags") if isinstance(body.get("dietaryFlags"), list) else [],
        "notes": body.get("notes") or "",
        "createdAt": now_iso(),
    }
    saved = db.create_meal(new_meal)
    return jsonify({"message": "Meal saved successfully", "meal": saved}), 201


@app.route("/api/meals", methods=["GET"])
@require_auth
def list_meals():
    filter_mode = request.args.get("filter")
    date_str = request.args.get("date")
    meals = db.get_meals_by_user_id(g.user["id"], filter_mode, date_str)
    return jsonify({"meals": meals, "count": len(meals)})


@app.route("/api/meals/<meal_id>", methods=["GET"])
@require_auth
def get_meal(meal_id: str):
    meal = db.get_meal_by_id(meal_id, g.user["id"])
    if not meal:
        return jsonify({"error": "Meal not found"}), 404
    return jsonify({"meal": meal})


@app.route("/api/meals/<meal_id>", methods=["PUT"])
@require_auth
def update_meal(meal_id: str):
    existing = db.get_meal_by_id(meal_id, g.user["id"])
    if not existing:
        return jsonify({"error": "Meal not found"}), 404

    body = _json()
    foods = _normalize_food_items(body.get("detectedFoods") or existing["detectedFoods"])
    updated = db.update_meal(
        meal_id,
        g.user["id"],
        {
            "mealTitle": (body.get("mealTitle") or "").strip() or existing["mealTitle"],
            "mealType": body.get("mealType") or existing["mealType"],
            "detectedFoods": foods,
            "totalCalories": sum(i["calories"] for i in foods),
            "totalProtein": round(sum(i["protein"] for i in foods), 1),
            "totalCarbs": round(sum(i["carbs"] for i in foods), 1),
            "totalFat": round(sum(i["fat"] for i in foods), 1),
            "totalFiber": round(sum(i["fiber"] for i in foods), 1),
            "notes": body["notes"] if "notes" in body else existing.get("notes", ""),
        },
    )
    return jsonify({"message": "Meal updated successfully", "meal": updated})


@app.route("/api/meals/<meal_id>", methods=["DELETE"])
@require_auth
def delete_meal(meal_id: str):
    if not db.delete_meal(meal_id, g.user["id"]):
        return jsonify({"error": "Meal not found or already deleted"}), 404
    return jsonify({"message": "Meal deleted successfully"})


# ================= DASHBOARD =================
@app.route("/api/dashboard", methods=["GET"])
@require_auth
def dashboard():
    user = g.user
    user_id = user["id"]
    goals = user.get("goals") or DEFAULT_GOALS
    today_str = _today_str()

    today_meals = db.get_meals_by_user_id(user_id, "today")
    recent_meals = db.get_meals_by_user_id(user_id, "this_week")

    micros = {"vitaminA_mcg": 0, "vitaminC_mg": 0.0, "calcium_mg": 0, "iron_mg": 0.0, "potassium_mg": 0}
    totals = {"calories": 0, "protein": 0.0, "carbs": 0.0, "fat": 0.0, "fiber": 0.0, "micronutrients": micros}

    for meal in today_meals:
        totals["calories"] += int(round(meal.get("totalCalories") or 0))
        totals["protein"] += float(meal.get("totalProtein") or 0)
        totals["carbs"] += float(meal.get("totalCarbs") or 0)
        totals["fat"] += float(meal.get("totalFat") or 0)
        totals["fiber"] += float(meal.get("totalFiber") or 0)
        mm = meal.get("totalMicronutrients") or {}
        micros["vitaminA_mcg"] += int(round(float(mm.get("vitaminA_mcg") or 0)))
        micros["vitaminC_mg"] += float(mm.get("vitaminC_mg") or 0)
        micros["calcium_mg"] += int(round(float(mm.get("calcium_mg") or 0)))
        micros["iron_mg"] += float(mm.get("iron_mg") or 0)
        micros["potassium_mg"] += int(round(float(mm.get("potassium_mg") or 0)))

    totals["protein"] = round(totals["protein"], 1)
    totals["carbs"] = round(totals["carbs"], 1)
    totals["fat"] = round(totals["fat"], 1)
    totals["fiber"] = round(totals["fiber"], 1)
    micros["vitaminC_mg"] = round(micros["vitaminC_mg"], 1)
    micros["iron_mg"] = round(micros["iron_mg"], 1)

    water_entries = db.get_water_entries(user_id, today_str)
    water_consumed = sum(w["amountMl"] for w in water_entries)
    water_target = int(goals.get("dailyWaterMl") or 2500)

    ex_entries = db.get_exercise_entries(user_id, today_str)
    ex_burned = sum(e["caloriesBurned"] for e in ex_entries)
    ex_minutes = sum(e["durationMinutes"] for e in ex_entries)

    weight_entries = db.get_weight_entries(user_id)
    prof = user.get("profile") or {}
    cur_weight = weight_entries[-1]["weightKg"] if weight_entries else (prof.get("currentWeightKg") or prof.get("weightKg"))
    target_weight = prof.get("targetWeightKg")
    height_m = (float(prof["heightCm"]) / 100.0) if prof.get("heightCm") else None
    bmi = round(float(cur_weight) / (height_m * height_m), 1) if (cur_weight and height_m) else None

    breakdown = {
        k: {"calories": 0, "protein": 0.0, "count": 0, "meals": []}
        for k in ("breakfast", "lunch", "dinner", "snack")
    }
    for meal in today_meals:
        mtype = (meal.get("mealType") or "snack").lower()
        if mtype in breakdown:
            breakdown[mtype]["calories"] += int(round(meal["totalCalories"]))
            breakdown[mtype]["protein"] = round(breakdown[mtype]["protein"] + meal["totalProtein"], 1)
            breakdown[mtype]["count"] += 1
            breakdown[mtype]["meals"].append(
                {
                    "id": meal["id"],
                    "title": meal["mealTitle"],
                    "calories": meal["totalCalories"],
                    "protein": meal["totalProtein"],
                    "foodsCount": len(meal.get("detectedFoods") or []),
                    "foods": [f.get("name") for f in (meal.get("detectedFoods") or [])],
                }
            )

    now = dt.datetime.now(dt.timezone.utc)
    last_7 = []
    for i in range(6, -1, -1):
        d = now - dt.timedelta(days=i)
        ds = d.strftime("%Y-%m-%d")
        dmeals = [m for m in recent_meals if m["date"].startswith(ds)]
        last_7.append(
            {
                "date": ds,
                "day": d.strftime("%a"),
                "calories": sum(m["totalCalories"] for m in dmeals),
                "protein": round(sum(m["totalProtein"] for m in dmeals)),
                "mealCount": len(dmeals),
            }
        )

    macro_kcal = totals["protein"] * 4 + totals["carbs"] * 4 + totals["fat"] * 9
    macro_dist = (
        {
            "proteinPercent": round(totals["protein"] * 4 / macro_kcal * 100),
            "carbsPercent": round(totals["carbs"] * 4 / macro_kcal * 100),
            "fatPercent": round(totals["fat"] * 9 / macro_kcal * 100),
        }
        if macro_kcal > 0
        else {"proteinPercent": 30, "carbsPercent": 45, "fatPercent": 25}
    )

    return jsonify(
        {
            "todayTotals": totals,
            "goals": goals,
            "progress": {
                "caloriesPercent": min(100, round(totals["calories"] / (goals.get("dailyCalories") or 2000) * 100)),
                "proteinPercent": min(100, round(totals["protein"] / (goals.get("dailyProtein") or 120) * 100)),
                "carbsPercent": min(100, round(totals["carbs"] / (goals.get("dailyCarbs") or 250) * 100)),
                "fatPercent": min(100, round(totals["fat"] / (goals.get("dailyFat") or 65) * 100)),
                "fiberPercent": min(100, round(totals["fiber"] / (goals.get("dailyFiber") or 28) * 100)),
                "waterPercent": min(100, round(water_consumed / water_target * 100)),
            },
            "caloriesRemaining": max(0, int(round(goals.get("dailyCalories", 2000) - totals["calories"] + ex_burned))),
            "water": {
                "consumedMl": water_consumed,
                "targetMl": water_target,
                "remainingMl": max(0, water_target - water_consumed),
            },
            "exercise": {"caloriesBurned": round(ex_burned), "durationMinutes": ex_minutes},
            "weight": {"currentKg": cur_weight, "targetKg": target_weight, "bmi": bmi},
            "mealBreakdown": breakdown,
            "last7Days": last_7,
            "macroDistribution": macro_dist,
            "todayMealCount": len(today_meals),
            "recentMeals": recent_meals[:4],
        }
    )


# ================= WEIGHT TRACKING =================
@app.route("/api/weight", methods=["GET"])
@require_auth
def get_weight():
    user = g.user
    entries = db.get_weight_entries(user["id"])
    prof = user.get("profile") or {}
    cur_w = entries[-1]["weightKg"] if entries else float(prof.get("currentWeightKg") or 70)
    target_w = float(prof.get("targetWeightKg") or cur_w)
    h_m = float(prof.get("heightCm") or 175) / 100.0
    bmi = round(cur_w / (h_m * h_m), 1)
    cat = "Underweight" if bmi < 18.5 else ("Normal weight" if bmi < 25 else ("Overweight" if bmi < 30 else "Obesity"))
    return jsonify({"entries": entries, "currentWeight": cur_w, "targetWeight": target_w, "bmi": bmi, "bmiCategory": cat})


@app.route("/api/weight", methods=["POST"])
@require_auth
def add_weight():
    body = _json()
    try:
        w = float(body.get("weightKg") or 0)
    except (TypeError, ValueError):
        w = 0
    if w <= 0:
        return jsonify({"error": "Valid weight in kg is required"}), 400
    entry = {
        "id": f"wt_{int(time.time() * 1000)}_{uuid.uuid4().hex[:5]}",
        "userId": g.user["id"],
        "weightKg": w,
        "date": body.get("date") or now_iso(),
        "notes": body.get("notes") or "",
    }
    saved = db.add_weight_entry(entry)
    db.update_user(g.user["id"], {"profile": {**(g.user.get("profile") or {}), "currentWeightKg": w, "weightKg": w}})
    return jsonify({"message": "Weight logged successfully", "entry": saved}), 201


@app.route("/api/weight/<entry_id>", methods=["PUT"])
@require_auth
def update_weight(entry_id: str):
    body = _json()
    updated = db.update_weight_entry(entry_id, g.user["id"], float(body.get("weightKg") or 0), body.get("notes"))
    if not updated:
        return jsonify({"error": "Entry not found"}), 404
    return jsonify({"message": "Weight updated", "entry": updated})


@app.route("/api/weight/<entry_id>", methods=["DELETE"])
@require_auth
def delete_weight(entry_id: str):
    if not db.delete_weight_entry(entry_id, g.user["id"]):
        return jsonify({"error": "Entry not found"}), 404
    return jsonify({"message": "Weight entry deleted"})


# ================= WATER TRACKING =================
@app.route("/api/water", methods=["GET"])
@require_auth
def get_water():
    date_str = request.args.get("date") or _today_str()
    entries = db.get_water_entries(g.user["id"], date_str)
    total_ml = sum(e["amountMl"] for e in entries)
    target_ml = int((g.user.get("goals") or {}).get("dailyWaterMl") or 2500)
    pct = min(100, round(total_ml / max(1, target_ml) * 100))
    return jsonify(
        {
            "entries": entries,
            "totalMl": total_ml,
            "targetMl": target_ml,
            "percentage": pct,
            "remainingMl": max(0, target_ml - total_ml),
        }
    )


@app.route("/api/water", methods=["POST"])
@require_auth
def add_water():
    body = _json()
    amount = int(body.get("amountMl") or 250)
    entry = {
        "id": f"water_{int(time.time() * 1000)}_{uuid.uuid4().hex[:5]}",
        "userId": g.user["id"],
        "amountMl": amount,
        "date": body.get("date") or now_iso(),
    }
    db.add_water_entry(entry)
    return jsonify({"message": f"Added {amount}ml water", "entry": entry}), 201


@app.route("/api/water", methods=["DELETE"])
@require_auth
def remove_water():
    date_str = request.args.get("date") or _today_str()
    amount = int(request.args.get("amount") or 250)
    success = db.remove_water_entry(g.user["id"], date_str, amount)
    return jsonify({"success": success, "message": f"Removed {amount}ml water"})


# ================= EXERCISE TRACKING =================
@app.route("/api/exercise", methods=["GET"])
@require_auth
def get_exercise():
    date_str = request.args.get("date")
    entries = db.get_exercise_entries(g.user["id"], date_str)
    return jsonify(
        {
            "entries": entries,
            "totalMinutes": sum(e["durationMinutes"] for e in entries),
            "totalCaloriesBurned": round(sum(e["caloriesBurned"] for e in entries)),
        }
    )


@app.route("/api/exercise", methods=["POST"])
@require_auth
def add_exercise():
    body = _json()
    ex_type = body.get("type") or "walking"
    duration = int(body.get("durationMinutes") or 30)
    rates = {"running": 11, "cycling": 9, "gym": 7, "swimming": 10, "walking": 4.5, "yoga": 4, "other": 6}
    burned = float(body["caloriesBurned"]) if body.get("caloriesBurned") else round(duration * rates.get(ex_type, 6))
    entry = {
        "id": f"ex_{int(time.time() * 1000)}_{uuid.uuid4().hex[:5]}",
        "userId": g.user["id"],
        "type": ex_type,
        "durationMinutes": duration,
        "caloriesBurned": burned,
        "date": body.get("date") or now_iso(),
        "notes": body.get("notes") or "",
    }
    saved = db.add_exercise_entry(entry)
    return jsonify({"message": "Exercise logged", "entry": saved}), 201


@app.route("/api/exercise/<entry_id>", methods=["DELETE"])
@require_auth
def delete_exercise(entry_id: str):
    if not db.delete_exercise_entry(entry_id, g.user["id"]):
        return jsonify({"error": "Entry not found"}), 404
    return jsonify({"message": "Exercise deleted"})


# ================= AI NUTRITION COACH =================
@app.route("/api/coach/chat", methods=["POST"])
@require_auth
def coach_chat():
    body = _json()
    message = (body.get("message") or "").strip()
    if not message:
        return jsonify({"error": "Message cannot be empty"}), 400

    today_meals = db.get_meals_by_user_id(g.user["id"], "today")
    water_ml = sum(w["amountMl"] for w in db.get_water_entries(g.user["id"], _today_str()))
    today_totals = {
        "calories": sum(m["totalCalories"] for m in today_meals),
        "protein": round(sum(m["totalProtein"] for m in today_meals), 1),
        "carbs": round(sum(m["totalCarbs"] for m in today_meals), 1),
        "fat": round(sum(m["totalFat"] for m in today_meals), 1),
        "fiber": round(sum(m.get("totalFiber", 0) for m in today_meals), 1),
        "waterMl": water_ml,
    }
    reply = chat_with_nutrition_coach(
        message,
        {
            "userName": g.user["name"],
            "profile": g.user.get("profile") or {},
            "goals": g.user.get("goals") or DEFAULT_GOALS,
            "todayTotals": today_totals,
            "todayMeals": today_meals,
        },
        body.get("history") or [],
    )
    return jsonify({"reply": reply})


# ================= INSIGHTS, PROGRESS & DEMO SEED =================
@app.route("/api/insights", methods=["GET"])
@require_auth
def get_insights():
    user_id = g.user["id"]
    goals = g.user.get("goals") or DEFAULT_GOALS
    today_meals = db.get_meals_by_user_id(user_id, "today")
    week_meals = db.get_meals_by_user_id(user_id, "this_week")
    today_water = sum(w["amountMl"] for w in db.get_water_entries(user_id, _today_str()))
    today_protein = round(sum(m["totalProtein"] for m in today_meals))
    today_fiber = round(sum(m.get("totalFiber", 0) for m in today_meals))

    insights = []
    prot_diff = int(goals.get("dailyProtein", 120)) - today_protein
    if prot_diff > 20:
        insights.append(
            {
                "id": "ins_protein",
                "category": "protein",
                "title": f"{prot_diff}g Protein Remaining Today",
                "description": f"You've reached {today_protein}g of your {goals.get('dailyProtein')}g goal. Try adding Greek yogurt, eggs, paneer, or lean poultry to your next meal.",
                "action": "View High Protein Foods",
            }
        )
    else:
        insights.append(
            {
                "id": "ins_protein_good",
                "category": "protein",
                "title": "Protein Target on Track!",
                "description": f"Great job! You've logged {today_protein}g protein out of your {goals.get('dailyProtein')}g goal.",
            }
        )

    water_target = int(goals.get("dailyWaterMl") or 2500)
    if water_target - today_water > 500:
        insights.append(
            {
                "id": "ins_water",
                "category": "water",
                "title": "Hydration Check",
                "description": f"You have consumed {today_water}ml today. Aim for {water_target - today_water}ml more to hit your {water_target}ml target.",
                "action": "Log Water",
            }
        )

    fiber_target = int(goals.get("dailyFiber") or 28)
    if today_fiber < fiber_target - 10:
        insights.append(
            {
                "id": "ins_fiber",
                "category": "balance",
                "title": "Boost Dietary Fiber",
                "description": f"You've logged {today_fiber}g fiber today. Oats, lentils, berries, avocado, or broccoli will support digestion and fullness.",
            }
        )

    unique_days = len({m["date"].split("T")[0] for m in week_meals})
    insights.append(
        {
            "id": "ins_consistency",
            "category": "consistency",
            "title": f"{unique_days}/7 Days Logged This Week",
            "description": (
                "Excellent logging consistency! Consistent tracking is the strongest predictor of long-term body composition goals."
                if unique_days >= 4
                else "Keep building momentum! Tracking every meal helps uncover hidden calories and macro gaps."
            ),
        }
    )
    return jsonify({"insights": insights})


@app.route("/api/progress", methods=["GET"])
@require_auth
def get_progress():
    user_id = g.user["id"]
    all_meals = db.get_meals_by_user_id(user_id, "all")
    weight_entries = db.get_weight_entries(user_id)
    goals = g.user.get("goals") or DEFAULT_GOALS

    now = dt.datetime.now(dt.timezone.utc)
    past_14 = []
    total_cals = 0
    total_prot = 0
    days_with_meals = 0

    for i in range(13, -1, -1):
        d = now - dt.timedelta(days=i)
        ds = d.strftime("%Y-%m-%d")
        dmeals = [m for m in all_meals if m["date"].startswith(ds)]
        cals = sum(m["totalCalories"] for m in dmeals)
        prot = round(sum(m["totalProtein"] for m in dmeals))
        carbs = round(sum(m["totalCarbs"] for m in dmeals))
        fat = round(sum(m["totalFat"] for m in dmeals))
        if dmeals:
            total_cals += cals
            total_prot += prot
            days_with_meals += 1
        past_14.append(
            {
                "date": ds,
                "label": d.strftime("%a, %m/%d"),
                "calories": cals,
                "protein": prot,
                "carbs": carbs,
                "fat": fat,
                "mealCount": len(dmeals),
            }
        )

    avg_cal = round(total_cals / days_with_meals) if days_with_meals else 0
    avg_prot = round(total_prot / days_with_meals) if days_with_meals else 0
    goal_cal = float(goals.get("dailyCalories") or 2000)
    goal_ach = min(100, round(100 - abs(avg_cal - goal_cal) / goal_cal * 100)) if (goal_cal > 0 and avg_cal > 0) else 0

    return jsonify(
        {
            "past14Days": past_14,
            "avgCalories": avg_cal,
            "avgProtein": avg_prot,
            "goalAchievement": max(0, goal_ach),
            "totalMealsLogged": len(all_meals),
            "weightHistory": weight_entries,
        }
    )


@app.route("/api/demo/seed", methods=["POST"])
@require_auth
def seed_demo():
    result = db.seed_demo_data_for_user(g.user["id"])
    return jsonify({"message": "Demo presentation data loaded successfully.", **result})


# ================= OPTIONAL FRONTEND STATIC SERVING =================
@app.route("/", defaults={"path": ""})
@app.route("/<path:path>")
def serve_frontend(path: str):
    dist_dir = PROJECT_ROOT / "dist"
    if not dist_dir.exists():
        return jsonify({"message": "NutriVision AI Flask Backend is running.", "health": "/api/health"})
    target = dist_dir / path
    if path and target.exists() and target.is_file():
        return send_from_directory(str(dist_dir), path)
    return send_from_directory(str(dist_dir), "index.html")


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5000"))
    debug = os.environ.get("FLASK_DEBUG", "false").lower() == "true"
    print(f"NutriVision AI Flask Backend starting on http://127.0.0.1:{port}")
    app.run(host="0.0.0.0", port=port, debug=debug)
