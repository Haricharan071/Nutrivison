"""
database.py - SQLite Database Manager for NutriVision AI.

Manages:
- Users, authentication (bcrypt password hashing + JWT tokens)
- User profiles, nutrition goals (Mifflin-St Jeor calculation), and settings
- Meals and detected food item records
- Weight tracking history
- Water intake history
- Exercise logs
- Custom recipes
- Food recognition feedback samples (for continuous model improvement / retraining)

Automatically migrates existing data from ../data/db.json on first run so no
existing users or logged meals are lost.
"""

from __future__ import annotations

import copy
import datetime as dt
import json
import os
import secrets
import sqlite3
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import bcrypt
import jwt

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = Path(os.environ.get("DATABASE_PATH", str(DATA_DIR / "nutrivision.db")))
LEGACY_JSON_PATH = BASE_DIR.parent / "data" / "db.json"

JWT_SECRET = os.environ.get("JWT_SECRET", "nutrivision-demo-secret-key-college-proj-2026")
JWT_ALGORITHM = "HS256"
JWT_EXPIRE_DAYS = 30

DEFAULT_USER_SETTINGS: Dict[str, Any] = {
    "theme": "dark",
    "units": {"weight": "kg", "height": "cm", "water": "ml"},
    "language": "en",
    "notifications": {
        "mealReminders": True,
        "waterReminders": True,
        "dailySummary": True,
        "weeklyProgress": True,
    },
    "nutrition": {"targetMode": "recommended"},
}

DEFAULT_GOALS: Dict[str, Any] = {
    "dailyCalories": 2000,
    "dailyProtein": 120,
    "dailyCarbs": 250,
    "dailyFat": 65,
    "dailyFiber": 28,
    "dailyWaterMl": 2500,
}


def now_iso() -> str:
    return dt.datetime.now(dt.timezone.utc).isoformat().replace("+00:00", "Z")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt(rounds=10)).decode("utf-8")


def verify_password(password: str, password_hash: str) -> bool:
    if not password or not password_hash:
        return False
    # Node bcryptjs uses $2a$/$2b$ which Python bcrypt supports natively
    try:
        return bcrypt.checkpw(password.encode("utf-8"), password_hash.encode("utf-8"))
    except Exception:
        return False


def generate_token(user: Dict[str, Any]) -> str:
    payload = {
        "id": user["id"],
        "email": user["email"],
        "name": user["name"],
        "exp": dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=JWT_EXPIRE_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def decode_token(token: str) -> Optional[Dict[str, Any]]:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except Exception:
        return None


def calculate_targets(profile: Dict[str, Any]) -> Dict[str, int]:
    """Calculate nutrition and hydration targets using Mifflin-St Jeor BMR equation."""
    age = float(profile.get("age") or 25)
    weight = float(profile.get("currentWeightKg") or profile.get("weightKg") or 70)
    height = float(profile.get("heightCm") or 175)
    gender = profile.get("gender") or "male"
    activity = profile.get("activityLevel") or "moderate"
    goal = profile.get("fitnessGoal") or "maintain"
    pace = profile.get("pace") or "moderate"
    focus = profile.get("nutritionFocus") or []
    prefs = profile.get("dietaryPreferences") or []

    bmr = 10 * weight + 6.25 * height - 5 * age
    if gender == "male":
        bmr += 5
    elif gender == "female":
        bmr -= 161
    else:
        bmr -= 78

    multipliers = {
        "sedentary": 1.2,
        "light": 1.375,
        "moderate": 1.55,
        "very_active": 1.725,
        "extra_active": 1.9,
    }
    tdee = round(bmr * multipliers.get(activity, 1.55))

    target_calories = tdee
    protein_per_kg = 1.6

    if goal == "lose_weight":
        deficit = 250 if pace == "slow" else (700 if pace == "faster" else 500)
        floor = 1200 if gender == "female" else 1400
        target_calories = max(floor, tdee - deficit)
        protein_per_kg = 1.9
    elif goal == "gain_weight":
        surplus = 250 if pace == "slow" else (600 if pace == "faster" else 400)
        target_calories = tdee + surplus
        protein_per_kg = 1.7
    elif goal == "build_muscle":
        target_calories = tdee + 300
        protein_per_kg = 2.1
    elif goal == "improve_fitness":
        target_calories = tdee - 100
        protein_per_kg = 1.8

    if "Protein" in focus or "High Protein" in prefs:
        protein_per_kg = max(protein_per_kg, 2.2)

    daily_protein = round(weight * protein_per_kg)
    protein_kcal = daily_protein * 4

    fat_ratio = 0.40 if "Low Carb" in prefs else 0.28
    fat_kcal = round(target_calories * fat_ratio)
    daily_fat = round(fat_kcal / 9)

    carbs_kcal = max(0, target_calories - protein_kcal - fat_kcal)
    daily_carbs = round(carbs_kcal / 4)
    daily_fiber = max(25, round((target_calories / 1000) * 14))

    daily_water_ml = max(2000, round((weight * 35) / 100) * 100)
    if activity in ("very_active", "extra_active"):
        daily_water_ml += 500

    return {
        "dailyCalories": int(round(target_calories)),
        "dailyProtein": int(daily_protein),
        "dailyCarbs": int(daily_carbs),
        "dailyFat": int(daily_fat),
        "dailyFiber": int(daily_fiber),
        "dailyWaterMl": int(daily_water_ml),
    }


def sanitize_user(user: Dict[str, Any]) -> Dict[str, Any]:
    return {k: v for k, v in user.items() if k != "passwordHash"}


def generate_seed_meals(user_id: str) -> List[Dict[str, Any]]:
    now = dt.datetime.now(dt.timezone.utc)
    today_breakfast = now.replace(hour=8, minute=30, second=0, microsecond=0).isoformat().replace("+00:00", "Z")
    today_lunch = now.replace(hour=13, minute=15, second=0, microsecond=0).isoformat().replace("+00:00", "Z")
    suffix = uuid.uuid4().hex[:6]

    return [
        {
            "id": f"meal_seed_1_{suffix}",
            "userId": user_id,
            "mealTitle": "Avocado Toast & Poached Eggs",
            "mealType": "breakfast",
            "date": today_breakfast,
            "image": "https://images.unsplash.com/photo-1525351484163-7529414344d8?w=800&auto=format&fit=crop&q=80",
            "detectedFoods": [
                {
                    "id": f"item_1_{suffix}",
                    "name": "Whole Grain Sourdough Toast",
                    "portion": "2 slices (80g)",
                    "portionGrams": 80,
                    "calories": 190,
                    "protein": 8,
                    "carbs": 36,
                    "fat": 2,
                    "fiber": 4,
                    "micronutrients": {"iron_mg": 1.8, "calcium_mg": 30, "potassium_mg": 110, "vitaminA_mcg": 0, "vitaminC_mg": 0},
                    "confidence": 94,
                    "foodCategory": "Grain",
                    "notes": "Toasted artisan sourdough",
                },
                {
                    "id": f"item_2_{suffix}",
                    "name": "Poached Eggs",
                    "portion": "2 large eggs (100g)",
                    "portionGrams": 100,
                    "calories": 144,
                    "protein": 13,
                    "carbs": 1,
                    "fat": 10,
                    "fiber": 0,
                    "micronutrients": {"vitaminA_mcg": 160, "calcium_mg": 56, "iron_mg": 1.8, "potassium_mg": 138, "vitaminC_mg": 0},
                    "confidence": 96,
                    "foodCategory": "Protein",
                    "notes": "Soft poached",
                },
                {
                    "id": f"item_3_{suffix}",
                    "name": "Fresh Avocado Mash",
                    "portion": "1/2 medium avocado (75g)",
                    "portionGrams": 75,
                    "calories": 120,
                    "protein": 2,
                    "carbs": 6,
                    "fat": 11,
                    "fiber": 5,
                    "micronutrients": {"potassium_mg": 360, "vitaminC_mg": 7.5, "calcium_mg": 9, "iron_mg": 0.45, "vitaminA_mcg": 5},
                    "confidence": 91,
                    "foodCategory": "Fat/Fruit",
                    "notes": "Mashed with lemon & chili flakes",
                },
            ],
            "totalCalories": 454,
            "totalProtein": 23,
            "totalCarbs": 43,
            "totalFat": 23,
            "totalFiber": 9,
            "totalMicronutrients": {"vitaminA_mcg": 165, "vitaminC_mg": 7.5, "calcium_mg": 95, "iron_mg": 4.05, "potassium_mg": 608},
            "averageConfidence": 94,
            "healthInsights": [
                "Balanced breakfast rich in monounsaturated healthy fats and complete proteins.",
                "High satiety index to keep energy stable throughout the morning.",
            ],
            "dietaryFlags": ["High Protein", "Rich in Fiber", "Heart Healthy"],
            "notes": "Morning fuel after 30 min cardio",
            "createdAt": today_breakfast,
        },
        {
            "id": f"meal_seed_2_{suffix}",
            "userId": user_id,
            "mealTitle": "Grilled Herb Chicken Bowl with Quinoa",
            "mealType": "lunch",
            "date": today_lunch,
            "image": "https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=800&auto=format&fit=crop&q=80",
            "detectedFoods": [
                {
                    "id": f"item_4_{suffix}",
                    "name": "Grilled Herb Chicken Breast",
                    "portion": "160g",
                    "portionGrams": 160,
                    "calories": 265,
                    "protein": 48,
                    "carbs": 0,
                    "fat": 6,
                    "fiber": 0,
                    "micronutrients": {"iron_mg": 1.6, "potassium_mg": 410, "calcium_mg": 24, "vitaminA_mcg": 8, "vitaminC_mg": 0},
                    "confidence": 95,
                    "foodCategory": "Protein",
                    "notes": "Skinless breast seasoned with rosemary & olive oil",
                },
                {
                    "id": f"item_5_{suffix}",
                    "name": "Steamed Tricolor Quinoa",
                    "portion": "1 cup cooked (185g)",
                    "portionGrams": 185,
                    "calories": 222,
                    "protein": 8,
                    "carbs": 39,
                    "fat": 4,
                    "fiber": 5,
                    "micronutrients": {"iron_mg": 2.8, "potassium_mg": 318, "calcium_mg": 31, "vitaminA_mcg": 0, "vitaminC_mg": 0},
                    "confidence": 90,
                    "foodCategory": "Grain",
                    "notes": "Fluffy whole grain",
                },
                {
                    "id": f"item_6_{suffix}",
                    "name": "Roasted Broccoli & Cherry Tomatoes",
                    "portion": "150g",
                    "portionGrams": 150,
                    "calories": 68,
                    "protein": 4,
                    "carbs": 11,
                    "fat": 2,
                    "fiber": 4,
                    "micronutrients": {"vitaminC_mg": 75, "vitaminA_mcg": 90, "calcium_mg": 55, "iron_mg": 1.1, "potassium_mg": 420},
                    "confidence": 93,
                    "foodCategory": "Vegetable",
                    "notes": "Tossed with light olive oil spray",
                },
            ],
            "totalCalories": 555,
            "totalProtein": 60,
            "totalCarbs": 50,
            "totalFat": 12,
            "totalFiber": 9,
            "totalMicronutrients": {"vitaminA_mcg": 98, "vitaminC_mg": 75, "calcium_mg": 110, "iron_mg": 5.5, "potassium_mg": 1148},
            "averageConfidence": 93,
            "healthInsights": [
                "Excellent lean protein density supporting muscle recovery.",
                "Low glycemic index complex carbohydrates from whole quinoa.",
            ],
            "dietaryFlags": ["High Protein", "Gluten-Free", "High Micronutrients"],
            "notes": "Post-workout lunch bowl",
            "createdAt": today_lunch,
        },
    ]


class Database:
    """Thread-safe SQLite database wrapper for NutriVision AI."""

    def __init__(self, db_path: Path = DB_PATH):
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._init_schema()
        self._maybe_migrate_legacy_json()
        self._ensure_default_users()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=30.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.executescript(
                """
                CREATE TABLE IF NOT EXISTS users (
                    id TEXT PRIMARY KEY,
                    name TEXT NOT NULL,
                    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
                    password_hash TEXT NOT NULL,
                    avatar_url TEXT,
                    google_id TEXT,
                    is_guest INTEGER DEFAULT 0,
                    guest_session_id TEXT,
                    profile_json TEXT NOT NULL,
                    goals_json TEXT NOT NULL,
                    settings_json TEXT NOT NULL,
                    created_at TEXT NOT NULL
                );

                CREATE TABLE IF NOT EXISTS meals (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    meal_title TEXT NOT NULL,
                    meal_type TEXT NOT NULL,
                    date TEXT NOT NULL,
                    image TEXT,
                    detected_foods_json TEXT NOT NULL,
                    total_calories REAL NOT NULL,
                    total_protein REAL NOT NULL,
                    total_carbs REAL NOT NULL,
                    total_fat REAL NOT NULL,
                    total_fiber REAL NOT NULL,
                    total_micronutrients_json TEXT,
                    average_confidence REAL,
                    health_insights_json TEXT,
                    dietary_flags_json TEXT,
                    notes TEXT,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_meals_user_date ON meals(user_id, date DESC);

                CREATE TABLE IF NOT EXISTS weight_entries (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    weight_kg REAL NOT NULL,
                    date TEXT NOT NULL,
                    notes TEXT,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_weight_user_date ON weight_entries(user_id, date ASC);

                CREATE TABLE IF NOT EXISTS water_entries (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    amount_ml INTEGER NOT NULL,
                    date TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_water_user_date ON water_entries(user_id, date DESC);

                CREATE TABLE IF NOT EXISTS exercise_entries (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    type TEXT NOT NULL,
                    duration_minutes INTEGER NOT NULL,
                    calories_burned REAL NOT NULL,
                    date TEXT NOT NULL,
                    notes TEXT,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );
                CREATE INDEX IF NOT EXISTS idx_exercise_user_date ON exercise_entries(user_id, date DESC);

                CREATE TABLE IF NOT EXISTS recipes (
                    id TEXT PRIMARY KEY,
                    user_id TEXT NOT NULL,
                    name TEXT NOT NULL,
                    servings INTEGER NOT NULL,
                    ingredients_json TEXT NOT NULL,
                    total_calories REAL,
                    total_protein REAL,
                    total_carbs REAL,
                    total_fat REAL,
                    total_fiber REAL,
                    created_at TEXT NOT NULL,
                    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
                );

                CREATE TABLE IF NOT EXISTS prediction_feedback (
                    id TEXT PRIMARY KEY,
                    user_id TEXT,
                    predicted_label TEXT,
                    corrected_label TEXT NOT NULL,
                    confidence REAL,
                    image_path TEXT,
                    created_at TEXT NOT NULL
                );
                """
            )
            conn.commit()

    def _maybe_migrate_legacy_json(self) -> None:
        """One-time migration from legacy Node/Express data/db.json."""
        if not LEGACY_JSON_PATH.exists():
            return
        with self._lock, self._connect() as conn:
            count = conn.execute("SELECT COUNT(*) FROM users").fetchone()[0]
            if count > 0:
                return
            try:
                raw = json.loads(LEGACY_JSON_PATH.read_text(encoding="utf-8"))
            except Exception as exc:
                print(f"[DB] Could not parse legacy db.json: {exc}")
                return

            user_ids = set()
            for u in raw.get("users", []):
                uid = u.get("id")
                email = (u.get("email") or "").strip().lower()
                if not uid or not email:
                    continue
                try:
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO users
                        (id, name, email, password_hash, avatar_url, google_id, is_guest,
                         guest_session_id, profile_json, goals_json, settings_json, created_at)
                        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            uid,
                            u.get("name", "User"),
                            email,
                            u.get("passwordHash", ""),
                            u.get("avatarUrl"),
                            u.get("googleId"),
                            1 if u.get("isGuest") else 0,
                            u.get("guestSessionId"),
                            json.dumps(u.get("profile") or {}),
                            json.dumps(u.get("goals") or DEFAULT_GOALS),
                            json.dumps(u.get("settings") or DEFAULT_USER_SETTINGS),
                            u.get("createdAt") or now_iso(),
                        ),
                    )
                    user_ids.add(uid)
                except Exception:
                    continue

            for m in raw.get("meals", []):
                if m.get("userId") not in user_ids:
                    continue
                conn.execute(
                    """
                    INSERT OR IGNORE INTO meals
                    (id, user_id, meal_title, meal_type, date, image, detected_foods_json,
                     total_calories, total_protein, total_carbs, total_fat, total_fiber,
                     total_micronutrients_json, average_confidence, health_insights_json,
                     dietary_flags_json, notes, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        m["id"],
                        m["userId"],
                        m.get("mealTitle", "Logged Meal"),
                        m.get("mealType", "lunch"),
                        m.get("date") or now_iso(),
                        m.get("image") or "",
                        json.dumps(m.get("detectedFoods") or []),
                        float(m.get("totalCalories") or 0),
                        float(m.get("totalProtein") or 0),
                        float(m.get("totalCarbs") or 0),
                        float(m.get("totalFat") or 0),
                        float(m.get("totalFiber") or 0),
                        json.dumps(m.get("totalMicronutrients") or {}),
                        float(m.get("averageConfidence") or 0),
                        json.dumps(m.get("healthInsights") or []),
                        json.dumps(m.get("dietaryFlags") or []),
                        m.get("notes") or "",
                        m.get("createdAt") or now_iso(),
                    ),
                )

            for w in raw.get("weightEntries", []):
                if w.get("userId") not in user_ids:
                    continue
                conn.execute(
                    "INSERT OR IGNORE INTO weight_entries (id, user_id, weight_kg, date, notes) VALUES (?, ?, ?, ?, ?)",
                    (w["id"], w["userId"], float(w.get("weightKg") or 0), w.get("date") or now_iso(), w.get("notes") or ""),
                )

            for w in raw.get("waterEntries", []):
                if w.get("userId") not in user_ids:
                    continue
                conn.execute(
                    "INSERT OR IGNORE INTO water_entries (id, user_id, amount_ml, date) VALUES (?, ?, ?, ?)",
                    (w["id"], w["userId"], int(w.get("amountMl") or 0), w.get("date") or now_iso()),
                )

            for e in raw.get("exerciseEntries", []):
                if e.get("userId") not in user_ids:
                    continue
                conn.execute(
                    """
                    INSERT OR IGNORE INTO exercise_entries
                    (id, user_id, type, duration_minutes, calories_burned, date, notes)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        e["id"],
                        e["userId"],
                        e.get("type", "walking"),
                        int(e.get("durationMinutes") or 0),
                        float(e.get("caloriesBurned") or 0),
                        e.get("date") or now_iso(),
                        e.get("notes") or "",
                    ),
                )

            conn.commit()
            print(f"[DB] Migrated {len(user_ids)} users from legacy data/db.json into SQLite.")

    def _ensure_default_users(self) -> None:
        if not self.find_user_by_email("demo@nutrivision.ai"):
            self.create_user(
                {
                    "id": "usr_demo_101",
                    "name": "Alex Rivera",
                    "email": "demo@nutrivision.ai",
                    "passwordHash": hash_password("demo123"),
                    "profile": {
                        "age": 26,
                        "gender": "male",
                        "heightCm": 178,
                        "weightKg": 74,
                        "currentWeightKg": 74,
                        "targetWeightKg": 72,
                        "activityLevel": "moderate",
                        "fitnessGoal": "build_muscle",
                        "dietPreference": "no_preference",
                        "dietaryRestrictions": [],
                        "preferredUnits": "metric",
                        "waterTargetMl": 2800,
                        "onboardingCompleted": True,
                    },
                    "goals": {
                        "dailyCalories": 2200,
                        "dailyProtein": 140,
                        "dailyCarbs": 230,
                        "dailyFat": 65,
                        "dailyFiber": 30,
                        "dailyWaterMl": 2800,
                    },
                    "settings": copy.deepcopy(DEFAULT_USER_SETTINGS),
                    "createdAt": now_iso(),
                }
            )
        if not self.find_user_by_email("testemail@gmail.com"):
            self.create_user(
                {
                    "id": "usr_test_account",
                    "name": "Test User",
                    "email": "testemail@gmail.com",
                    "passwordHash": hash_password("123456@test"),
                    "profile": {
                        "age": 25,
                        "gender": "male",
                        "heightCm": 175,
                        "weightKg": 70,
                        "currentWeightKg": 70,
                        "targetWeightKg": 68,
                        "activityLevel": "moderate",
                        "fitnessGoal": "maintain",
                        "dietPreference": "no_preference",
                        "dietaryRestrictions": [],
                        "preferredUnits": "metric",
                        "waterTargetMl": 2500,
                        "onboardingCompleted": True,
                    },
                    "goals": {
                        "dailyCalories": 2200,
                        "dailyProtein": 130,
                        "dailyCarbs": 240,
                        "dailyFat": 65,
                        "dailyFiber": 30,
                        "dailyWaterMl": 2500,
                    },
                    "settings": copy.deepcopy(DEFAULT_USER_SETTINGS),
                    "createdAt": now_iso(),
                }
            )

    # ---------- Row Mappers ----------
    @staticmethod
    def _row_to_user(row: Optional[sqlite3.Row]) -> Optional[Dict[str, Any]]:
        if row is None:
            return None
        goals = json.loads(row["goals_json"] or "{}")
        for k, v in DEFAULT_GOALS.items():
            goals.setdefault(k, v)
        settings = json.loads(row["settings_json"] or "{}")
        if not settings:
            settings = copy.deepcopy(DEFAULT_USER_SETTINGS)
        user: Dict[str, Any] = {
            "id": row["id"],
            "name": row["name"],
            "email": row["email"],
            "passwordHash": row["password_hash"],
            "avatarUrl": row["avatar_url"],
            "googleId": row["google_id"],
            "isGuest": bool(row["is_guest"]),
            "guestSessionId": row["guest_session_id"],
            "profile": json.loads(row["profile_json"] or "{}"),
            "goals": goals,
            "settings": settings,
            "createdAt": row["created_at"],
        }
        return user

    @staticmethod
    def _row_to_meal(row: sqlite3.Row) -> Dict[str, Any]:
        return {
            "id": row["id"],
            "userId": row["user_id"],
            "mealTitle": row["meal_title"],
            "mealType": row["meal_type"],
            "date": row["date"],
            "image": row["image"] or "",
            "detectedFoods": json.loads(row["detected_foods_json"] or "[]"),
            "totalCalories": round(float(row["total_calories"] or 0)),
            "totalProtein": round(float(row["total_protein"] or 0), 1),
            "totalCarbs": round(float(row["total_carbs"] or 0), 1),
            "totalFat": round(float(row["total_fat"] or 0), 1),
            "totalFiber": round(float(row["total_fiber"] or 0), 1),
            "totalMicronutrients": json.loads(row["total_micronutrients_json"] or "{}"),
            "averageConfidence": round(float(row["average_confidence"] or 0)),
            "healthInsights": json.loads(row["health_insights_json"] or "[]"),
            "dietaryFlags": json.loads(row["dietary_flags_json"] or "[]"),
            "notes": row["notes"] or "",
            "createdAt": row["created_at"],
        }

    # ---------- Users ----------
    def find_user_by_id(self, user_id: str) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()
            return self._row_to_user(row)

    def find_user_by_email(self, email: str) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM users WHERE LOWER(email) = LOWER(?)", (email.strip(),)
            ).fetchone()
            return self._row_to_user(row)

    def create_user(self, user: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO users
                (id, name, email, password_hash, avatar_url, google_id, is_guest,
                 guest_session_id, profile_json, goals_json, settings_json, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    user["id"],
                    user["name"],
                    user["email"].strip().lower(),
                    user["passwordHash"],
                    user.get("avatarUrl"),
                    user.get("googleId"),
                    1 if user.get("isGuest") else 0,
                    user.get("guestSessionId"),
                    json.dumps(user.get("profile") or {}),
                    json.dumps(user.get("goals") or DEFAULT_GOALS),
                    json.dumps(user.get("settings") or DEFAULT_USER_SETTINGS),
                    user.get("createdAt") or now_iso(),
                ),
            )
            conn.commit()
        return user

    def update_user(self, user_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        existing = self.find_user_by_id(user_id)
        if not existing:
            return None
        merged = {**existing, **updates}
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE users SET
                    name = ?,
                    email = ?,
                    password_hash = ?,
                    avatar_url = ?,
                    google_id = ?,
                    is_guest = ?,
                    guest_session_id = ?,
                    profile_json = ?,
                    goals_json = ?,
                    settings_json = ?
                WHERE id = ?
                """,
                (
                    merged["name"],
                    merged["email"].strip().lower(),
                    merged["passwordHash"],
                    merged.get("avatarUrl"),
                    merged.get("googleId"),
                    1 if merged.get("isGuest") else 0,
                    merged.get("guestSessionId"),
                    json.dumps(merged.get("profile") or {}),
                    json.dumps(merged.get("goals") or DEFAULT_GOALS),
                    json.dumps(merged.get("settings") or DEFAULT_USER_SETTINGS),
                    user_id,
                ),
            )
            conn.commit()
        return merged

    def update_user_settings(self, user_id: str, updates: Dict[str, Any]) -> Dict[str, Any]:
        user = self.find_user_by_id(user_id)
        current = copy.deepcopy(user.get("settings") if user else DEFAULT_USER_SETTINGS)
        for key in ("theme", "language"):
            if key in updates:
                current[key] = updates[key]
        for section in ("units", "notifications", "nutrition"):
            if isinstance(updates.get(section), dict):
                current[section] = {**(current.get(section) or {}), **updates[section]}
        if user:
            self.update_user(user_id, {"settings": current})
        return current

    def delete_user(self, user_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM users WHERE id = ?", (user_id,))
            conn.commit()
            return cur.rowcount > 0

    def clear_user_data(self, user_id: str) -> bool:
        user = self.find_user_by_id(user_id)
        if not user:
            return False
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM meals WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM weight_entries WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM water_entries WHERE user_id = ?", (user_id,))
            conn.execute("DELETE FROM exercise_entries WHERE user_id = ?", (user_id,))
            conn.commit()
        if user.get("isGuest"):
            self.update_user(
                user_id,
                {
                    "profile": {"preferredUnits": "metric", "onboardingCompleted": True},
                    "goals": copy.deepcopy(DEFAULT_GOALS),
                    "settings": copy.deepcopy(DEFAULT_USER_SETTINGS),
                },
            )
        return True

    def delete_guest_session(self, user_id: str) -> bool:
        user = self.find_user_by_id(user_id)
        if not user or not user.get("isGuest"):
            return False
        return self.delete_user(user_id)

    # ---------- Meals ----------
    def get_meals_by_user_id(
        self,
        user_id: str,
        filter_mode: Optional[str] = None,
        date_str: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM meals WHERE user_id = ? ORDER BY date DESC", (user_id,)
            ).fetchall()
        meals = [self._row_to_meal(r) for r in rows]

        if date_str:
            return [m for m in meals if m["date"].startswith(date_str)]
        if filter_mode and filter_mode != "all":
            now = dt.datetime.now(dt.timezone.utc)
            start_today = now.replace(hour=0, minute=0, second=0, microsecond=0)
            start_yesterday = start_today - dt.timedelta(days=1)
            start_week = start_today - dt.timedelta(days=7)
            start_month = start_today - dt.timedelta(days=30)

            filtered = []
            for m in meals:
                try:
                    d_str = m["date"].replace("Z", "+00:00")
                    md = dt.datetime.fromisoformat(d_str)
                    if md.tzinfo is None:
                        md = md.replace(tzinfo=dt.timezone.utc)
                except Exception:
                    continue
                if filter_mode == "today" and md >= start_today:
                    filtered.append(m)
                elif filter_mode == "yesterday" and start_yesterday <= md < start_today:
                    filtered.append(m)
                elif filter_mode == "this_week" and md >= start_week:
                    filtered.append(m)
                elif filter_mode == "this_month" and md >= start_month:
                    filtered.append(m)
            return filtered
        return meals

    def get_meal_by_id(self, meal_id: str, user_id: str) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM meals WHERE id = ? AND user_id = ?", (meal_id, user_id)
            ).fetchone()
            return self._row_to_meal(row) if row else None

    def create_meal(self, meal: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO meals
                (id, user_id, meal_title, meal_type, date, image, detected_foods_json,
                 total_calories, total_protein, total_carbs, total_fat, total_fiber,
                 total_micronutrients_json, average_confidence, health_insights_json,
                 dietary_flags_json, notes, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    meal["id"],
                    meal["userId"],
                    meal["mealTitle"],
                    meal["mealType"],
                    meal["date"],
                    meal.get("image") or "",
                    json.dumps(meal.get("detectedFoods") or []),
                    float(meal.get("totalCalories") or 0),
                    float(meal.get("totalProtein") or 0),
                    float(meal.get("totalCarbs") or 0),
                    float(meal.get("totalFat") or 0),
                    float(meal.get("totalFiber") or 0),
                    json.dumps(meal.get("totalMicronutrients") or {}),
                    float(meal.get("averageConfidence") or 0),
                    json.dumps(meal.get("healthInsights") or []),
                    json.dumps(meal.get("dietaryFlags") or []),
                    meal.get("notes") or "",
                    meal.get("createdAt") or now_iso(),
                ),
            )
            conn.commit()
        return meal

    def update_meal(self, meal_id: str, user_id: str, updates: Dict[str, Any]) -> Optional[Dict[str, Any]]:
        existing = self.get_meal_by_id(meal_id, user_id)
        if not existing:
            return None
        merged = {**existing, **updates}
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE meals SET
                    meal_title = ?, meal_type = ?, detected_foods_json = ?,
                    total_calories = ?, total_protein = ?, total_carbs = ?,
                    total_fat = ?, total_fiber = ?, notes = ?
                WHERE id = ? AND user_id = ?
                """,
                (
                    merged["mealTitle"],
                    merged["mealType"],
                    json.dumps(merged.get("detectedFoods") or []),
                    float(merged.get("totalCalories") or 0),
                    float(merged.get("totalProtein") or 0),
                    float(merged.get("totalCarbs") or 0),
                    float(merged.get("totalFat") or 0),
                    float(merged.get("totalFiber") or 0),
                    merged.get("notes") or "",
                    meal_id,
                    user_id,
                ),
            )
            conn.commit()
        return merged

    def delete_meal(self, meal_id: str, user_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM meals WHERE id = ? AND user_id = ?", (meal_id, user_id))
            conn.commit()
            return cur.rowcount > 0

    # ---------- Weight Entries ----------
    def get_weight_entries(self, user_id: str) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM weight_entries WHERE user_id = ? ORDER BY date ASC", (user_id,)
            ).fetchall()
        return [
            {
                "id": r["id"],
                "userId": r["user_id"],
                "weightKg": float(r["weight_kg"]),
                "date": r["date"],
                "notes": r["notes"] or "",
            }
            for r in rows
        ]

    def add_weight_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO weight_entries (id, user_id, weight_kg, date, notes) VALUES (?, ?, ?, ?, ?)",
                (entry["id"], entry["userId"], float(entry["weightKg"]), entry["date"], entry.get("notes") or ""),
            )
            conn.commit()
        return entry

    def update_weight_entry(
        self, entry_id: str, user_id: str, weight_kg: float, notes: Optional[str] = None
    ) -> Optional[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM weight_entries WHERE id = ? AND user_id = ?", (entry_id, user_id)
            ).fetchone()
            if not row:
                return None
            new_notes = notes if notes is not None else (row["notes"] or "")
            conn.execute(
                "UPDATE weight_entries SET weight_kg = ?, notes = ? WHERE id = ? AND user_id = ?",
                (float(weight_kg), new_notes, entry_id, user_id),
            )
            conn.commit()
            return {"id": entry_id, "userId": user_id, "weightKg": float(weight_kg), "date": row["date"], "notes": new_notes}

    def delete_weight_entry(self, entry_id: str, user_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute("DELETE FROM weight_entries WHERE id = ? AND user_id = ?", (entry_id, user_id))
            conn.commit()
            return cur.rowcount > 0

    # ---------- Water Entries ----------
    def get_water_entries(self, user_id: str, date_str: Optional[str] = None) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            if date_str:
                rows = conn.execute(
                    "SELECT * FROM water_entries WHERE user_id = ? AND date LIKE ? ORDER BY date DESC",
                    (user_id, f"{date_str}%"),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM water_entries WHERE user_id = ? ORDER BY date DESC", (user_id,)
                ).fetchall()
        return [
            {"id": r["id"], "userId": r["user_id"], "amountMl": int(r["amount_ml"]), "date": r["date"]}
            for r in rows
        ]

    def add_water_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute(
                "INSERT INTO water_entries (id, user_id, amount_ml, date) VALUES (?, ?, ?, ?)",
                (entry["id"], entry["userId"], int(entry["amountMl"]), entry["date"]),
            )
            conn.commit()
        return entry

    def remove_water_entry(self, user_id: str, date_str: str, amount_ml: int = 250) -> bool:
        with self._lock, self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM water_entries WHERE user_id = ? AND date LIKE ? ORDER BY date DESC LIMIT 1",
                (user_id, f"{date_str}%"),
            ).fetchone()
            if not row:
                return False
            if int(row["amount_ml"]) <= amount_ml:
                conn.execute("DELETE FROM water_entries WHERE id = ?", (row["id"],))
            else:
                conn.execute(
                    "UPDATE water_entries SET amount_ml = ? WHERE id = ?",
                    (int(row["amount_ml"]) - int(amount_ml), row["id"]),
                )
            conn.commit()
            return True

    # ---------- Exercise Entries ----------
    def get_exercise_entries(self, user_id: str, date_str: Optional[str] = None) -> List[Dict[str, Any]]:
        with self._lock, self._connect() as conn:
            if date_str:
                rows = conn.execute(
                    "SELECT * FROM exercise_entries WHERE user_id = ? AND date LIKE ? ORDER BY date DESC",
                    (user_id, f"{date_str}%"),
                ).fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM exercise_entries WHERE user_id = ? ORDER BY date DESC", (user_id,)
                ).fetchall()
        return [
            {
                "id": r["id"],
                "userId": r["user_id"],
                "type": r["type"],
                "durationMinutes": int(r["duration_minutes"]),
                "caloriesBurned": float(r["calories_burned"]),
                "date": r["date"],
                "notes": r["notes"] or "",
            }
            for r in rows
        ]

    def add_exercise_entry(self, entry: Dict[str, Any]) -> Dict[str, Any]:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO exercise_entries
                (id, user_id, type, duration_minutes, calories_burned, date, notes)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry["id"],
                    entry["userId"],
                    entry["type"],
                    int(entry["durationMinutes"]),
                    float(entry["caloriesBurned"]),
                    entry["date"],
                    entry.get("notes") or "",
                ),
            )
            conn.commit()
        return entry

    def delete_exercise_entry(self, entry_id: str, user_id: str) -> bool:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM exercise_entries WHERE id = ? AND user_id = ?", (entry_id, user_id)
            )
            conn.commit()
            return cur.rowcount > 0

    # ---------- Demo Seeding ----------
    def seed_demo_data_for_user(self, user_id: str) -> Dict[str, int]:
        meals = generate_seed_meals(user_id)
        for m in meals:
            self.create_meal(m)

        now = dt.datetime.now(dt.timezone.utc)
        tag = secrets.token_hex(3)
        self.add_weight_entry({"id": f"wt_{tag}_1", "userId": user_id, "weightKg": 75.2, "date": (now - dt.timedelta(days=14)).isoformat().replace("+00:00", "Z"), "notes": "Initial check-in"})
        self.add_weight_entry({"id": f"wt_{tag}_2", "userId": user_id, "weightKg": 74.8, "date": (now - dt.timedelta(days=7)).isoformat().replace("+00:00", "Z"), "notes": "Mid-week weigh-in"})
        self.add_weight_entry({"id": f"wt_{tag}_3", "userId": user_id, "weightKg": 74.0, "date": now.isoformat().replace("+00:00", "Z"), "notes": "Morning weigh-in"})

        for i, amt in enumerate((500, 750, 500)):
            self.add_water_entry({"id": f"water_{tag}_{i}", "userId": user_id, "amountMl": amt, "date": now.isoformat().replace("+00:00", "Z")})

        self.add_exercise_entry({
            "id": f"ex_{tag}_1",
            "userId": user_id,
            "type": "running",
            "durationMinutes": 30,
            "caloriesBurned": 290,
            "date": now.isoformat().replace("+00:00", "Z"),
            "notes": "Morning outdoor jogging",
        })
        return {"mealsCount": len(meals)}

    # ---------- Feedback for Self-Improving Model ----------
    def record_feedback(
        self,
        user_id: Optional[str],
        predicted_label: Optional[str],
        corrected_label: str,
        confidence: Optional[float] = None,
        image_path: Optional[str] = None,
    ) -> Dict[str, Any]:
        record = {
            "id": f"fb_{uuid.uuid4().hex[:10]}",
            "userId": user_id,
            "predictedLabel": predicted_label,
            "correctedLabel": corrected_label,
            "confidence": confidence,
            "imagePath": image_path,
            "createdAt": now_iso(),
        }
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                INSERT INTO prediction_feedback
                (id, user_id, predicted_label, corrected_label, confidence, image_path, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    record["id"],
                    record["userId"],
                    record["predictedLabel"],
                    record["correctedLabel"],
                    record["confidence"],
                    record["imagePath"],
                    record["createdAt"],
                ),
            )
            conn.commit()
        return record

    def get_feedback_count(self) -> int:
        with self._lock, self._connect() as conn:
            return int(conn.execute("SELECT COUNT(*) FROM prediction_feedback").fetchone()[0])


# Global database instance
db = Database()
