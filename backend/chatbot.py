"""
chatbot.py - NutriVision AI Local Nutrition Assistant ("NutriVision Coach").

Zero external / Google API dependencies. Combines:
1. Context-aware reasoning using the user's real daily logs, macro targets, hydration,
   fitness goal, diet preference, and dietary restrictions.
2. Live nutrition database lookups ("How many calories in paneer?", "Protein in eggs?").
3. Diet-filtered meal & snack recommendations fitted to remaining calories/protein.
4. Intent classification for fiber, water, weight loss, muscle gain, sugar, meal planning,
   healthy swaps, and today's summary.
"""

from __future__ import annotations

import re
from typing import Any, Dict, List, Optional

from nutrition import NUTRITION_DATABASE, get_nutrition


# Curated meal & snack suggestion bank tagged by meal_type, diet, calories, and protein.
MEAL_SUGGESTIONS: List[Dict[str, Any]] = [
    {"name": "Grilled Chicken Quinoa Bowl with Broccoli", "type": "dinner", "diet": ["non_vegetarian"], "calories": 480, "protein": 44, "carbs": 42, "fat": 13, "fiber": 7},
    {"name": "Baked Salmon with Sweet Potato & Greens", "type": "dinner", "diet": ["non_vegetarian"], "calories": 510, "protein": 38, "carbs": 34, "fat": 22, "fiber": 6},
    {"name": "Egg Bhurji with 2 Whole Wheat Rotis", "type": "dinner", "diet": ["non_vegetarian", "eggetarian"], "calories": 410, "protein": 21, "carbs": 39, "fat": 18, "fiber": 6},
    {"name": "Paneer Tikka with Mixed Salad & Mint Chutney", "type": "dinner", "diet": ["vegetarian", "eggetarian"], "calories": 420, "protein": 24, "carbs": 16, "fat": 28, "fiber": 4},
    {"name": "Dal Tadka with Brown Rice & Cucumber Salad", "type": "dinner", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 435, "protein": 16, "carbs": 74, "fat": 8, "fiber": 11},
    {"name": "Tofu & Broccoli Stir-Fry with Quinoa", "type": "dinner", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 405, "protein": 27, "carbs": 48, "fat": 12, "fiber": 10},
    {"name": "Chole (Chickpea Curry) with 2 Rotis", "type": "dinner", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 478, "protein": 18, "carbs": 74, "fat": 12, "fiber": 14},
    {"name": "Oatmeal with Banana & Peanut Butter", "type": "breakfast", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 385, "protein": 12, "carbs": 56, "fat": 13, "fiber": 8},
    {"name": "3 Boiled Eggs with Whole Wheat Toast & Avocado", "type": "breakfast", "diet": ["eggetarian", "non_vegetarian"], "calories": 445, "protein": 24, "carbs": 26, "fat": 27, "fiber": 7},
    {"name": "Greek Yogurt Parfait with Strawberries & Oats", "type": "breakfast", "diet": ["vegetarian", "eggetarian"], "calories": 299, "protein": 24, "carbs": 44, "fat": 4, "fiber": 7},
    {"name": "Vegetable Poha with Peanuts & Side Curd", "type": "breakfast", "diet": ["vegetarian", "eggetarian"], "calories": 325, "protein": 13, "carbs": 44, "fat": 10, "fiber": 4},
    {"name": "Steamed Idli (3) with Sambar & Chutney", "type": "breakfast", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 290, "protein": 10, "carbs": 54, "fat": 3, "fiber": 6},
    {"name": "Greek Yogurt (170g) with Berries", "type": "snack", "diet": ["vegetarian", "eggetarian"], "calories": 149, "protein": 19, "carbs": 18, "fat": 1, "fiber": 3},
    {"name": "Whey Protein Shake with Water", "type": "snack", "diet": ["vegetarian", "eggetarian"], "calories": 120, "protein": 24, "carbs": 3, "fat": 1.5, "fiber": 0},
    {"name": "Roasted Edamame (1 cup)", "type": "snack", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 188, "protein": 18.5, "carbs": 14, "fat": 8, "fiber": 8},
    {"name": "2 Boiled Eggs with Black Pepper", "type": "snack", "diet": ["eggetarian", "non_vegetarian"], "calories": 156, "protein": 12.6, "carbs": 1.2, "fat": 10.6, "fiber": 0},
    {"name": "Apple Slices with 1 tbsp Peanut Butter", "type": "snack", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 190, "protein": 4.5, "carbs": 29, "fat": 8.3, "fiber": 5.4},
    {"name": "Hummus (1/3 cup) with Carrot & Cucumber Sticks", "type": "snack", "diet": ["vegan", "vegetarian", "eggetarian"], "calories": 165, "protein": 7.5, "carbs": 20, "fat": 8, "fiber": 6},
]


def _matches_diet(item: Dict[str, Any], diet_pref: str, restrictions: List[str]) -> bool:
    pref = (diet_pref or "no_preference").lower()
    if pref in ("vegan", "vegetarian", "eggetarian"):
        if pref not in item["diet"]:
            return False
    lower_name = item["name"].lower()
    for r in restrictions:
        rl = r.lower().strip()
        if "gluten" in rl and any(w in lower_name for w in ("wheat", "roti", "toast", "oats")):
            return False
        if "dairy" in rl and any(w in lower_name for w in ("yogurt", "paneer", "curd", "whey", "milk")):
            return False
        if "nut" in rl and any(w in lower_name for w in ("peanut", "almond")):
            return False
    return True


def _extract_food_query(message: str) -> Optional[Dict[str, Any]]:
    """Try to find a food mentioned in the user's message inside our nutrition DB."""
    lower = message.lower()
    # Check longest matching aliases/names first
    candidates = []
    for entry in NUTRITION_DATABASE:
        names = [entry["name"].lower()] + [a.lower() for a in entry.get("aliases", [])]
        for nm in names:
            clean = re.sub(r"\([^)]*\)", "", nm).strip()
            if len(clean) >= 3 and re.search(rf"\b{re.escape(clean)}\b", lower):
                candidates.append((len(clean), entry))
    if candidates:
        candidates.sort(key=lambda pair: -pair[0])
        return candidates[0][1]
    return None


def _pick_suggestions(
    meal_type: str,
    max_cal: int,
    diet_pref: str,
    restrictions: List[str],
    high_protein: bool = False,
    limit: int = 3,
) -> List[Dict[str, Any]]:
    pool = [
        m for m in MEAL_SUGGESTIONS
        if m["type"] == meal_type and _matches_diet(m, diet_pref, restrictions)
    ]
    if not pool:
        pool = [m for m in MEAL_SUGGESTIONS if m["type"] == meal_type]

    within_budget = [m for m in pool if m["calories"] <= max(max_cal, 180)]
    chosen = within_budget if within_budget else sorted(pool, key=lambda x: x["calories"])

    if high_protein:
        chosen = sorted(chosen, key=lambda x: (-x["protein"], abs(x["calories"] - max_cal)))
    else:
        chosen = sorted(chosen, key=lambda x: abs(x["calories"] - min(max_cal, 480)))

    return chosen[:limit]


def _format_suggestions(items: List[Dict[str, Any]]) -> str:
    return "\n".join(
        f"- **{m['name']}** — {m['calories']} kcal | {m['protein']}g P · {m['carbs']}g C · {m['fat']}g F · {m['fiber']}g fiber"
        for m in items
    )


def chat_with_nutrition_coach(
    message: str,
    user_context: Dict[str, Any],
    chat_history: Optional[List[Dict[str, Any]]] = None,
) -> str:
    """
    Generate a personalized, science-grounded nutrition assistant response using
    user context + local nutrition knowledge base (no external API required).
    """
    msg = (message or "").strip()
    lower = msg.lower()

    name = user_context.get("userName") or "there"
    profile = user_context.get("profile") or {}
    goals = user_context.get("goals") or {}
    totals = user_context.get("todayTotals") or {}
    today_meals = user_context.get("todayMeals") or []

    goal_cal = int(goals.get("dailyCalories") or 2000)
    goal_prot = int(goals.get("dailyProtein") or 120)
    goal_carbs = int(goals.get("dailyCarbs") or 250)
    goal_fat = int(goals.get("dailyFat") or 65)
    goal_fiber = int(goals.get("dailyFiber") or 28)
    goal_water = int(goals.get("dailyWaterMl") or 2500)

    cal_done = int(round(float(totals.get("calories") or 0)))
    prot_done = round(float(totals.get("protein") or 0), 1)
    carbs_done = round(float(totals.get("carbs") or 0), 1)
    fat_done = round(float(totals.get("fat") or 0), 1)
    fiber_done = round(float(totals.get("fiber") or 0), 1)
    water_done = int(round(float(totals.get("waterMl") or 0)))

    cal_rem = max(0, goal_cal - cal_done)
    prot_rem = round(max(0.0, goal_prot - prot_done), 1)
    fiber_rem = round(max(0.0, goal_fiber - fiber_done), 1)
    water_rem = max(0, goal_water - water_done)

    diet_pref = profile.get("dietPreference") or "no_preference"
    restrictions = profile.get("dietaryRestrictions") or []
    fitness_goal = (profile.get("fitnessGoal") or "maintain").replace("_", " ")

    # Detect diet overrides mentioned directly in the prompt
    if "vegan" in lower:
        diet_pref = "vegan"
    elif "vegetarian" in lower or "veg " in lower or lower.endswith("veg"):
        diet_pref = "vegetarian"

    # Extract explicit calorie ceiling from user question e.g. "under 500 kcal"
    cal_cap_match = re.search(r"(?:under|below|less than|<)\s*(\d{2,4})", lower)
    explicit_cal_cap = int(cal_cap_match.group(1)) if cal_cap_match else None

    # 1. Greetings
    if re.match(r"^(hi|hello|hey|good morning|good afternoon|good evening|hii+)\b", lower) and len(lower) < 30:
        return (
            f"Hello **{name}**! Here is your snapshot for today:\n"
            f"- **Calories:** {cal_done} / {goal_cal} kcal ({cal_rem} remaining)\n"
            f"- **Protein:** {prot_done}g / {goal_prot}g ({prot_rem}g remaining)\n"
            f"- **Water:** {water_done}ml / {goal_water}ml ({water_rem}ml remaining)\n\n"
            f"Ask me about meal ideas, macros for any food, hydration, fiber, or how to hit your **{fitness_goal}** goal!"
        )

    # 2. Specific food nutrition lookup ("calories in paneer", "protein in banana", "nutrition of dosa")
    nutrition_ask = any(
        kw in lower for kw in ("calorie", "kcal", "protein", "carb", "fat", "fiber", "sugar", "macro", "nutrition", "healthy", "how much", "how many")
    )
    mentioned_food = _extract_food_query(msg)
    if mentioned_food and nutrition_ask and not any(kw in lower for kw in ("today", "left", "remain", "need", "my ")):
        micros = mentioned_food.get("micronutrients") or {}
        return (
            f"**{mentioned_food['name']}** (*{mentioned_food['portion']}*):\n"
            f"- **Calories:** {mentioned_food['calories']} kcal\n"
            f"- **Protein:** {mentioned_food['protein']} g\n"
            f"- **Carbohydrates:** {mentioned_food['carbs']} g\n"
            f"- **Fat:** {mentioned_food['fat']} g\n"
            f"- **Fiber:** {mentioned_food['fiber']} g\n"
            f"- **Sugar:** {mentioned_food.get('sugar', 0)} g\n\n"
            f"**Key micronutrients:** Calcium {micros.get('calcium_mg', 0)} mg · Iron {micros.get('iron_mg', 0)} mg · "
            f"Potassium {micros.get('potassium_mg', 0)} mg · Vitamin C {micros.get('vitaminC_mg', 0)} mg.\n\n"
            f"Fits nicely into your remaining **{cal_rem} kcal** today!"
        )

    # 3. Remaining calories / daily summary
    if any(kw in lower for kw in ("calories do i have left", "calories left", "how many calories", "remaining calories", "today's summary", "my progress", "status")):
        meal_lines = "\n".join(
            f"- {m.get('mealType', 'meal').title()}: **{m.get('mealTitle', 'Meal')}** ({m.get('totalCalories', 0)} kcal, {m.get('totalProtein', 0)}g P)"
            for m in today_meals
        ) or "- No meals logged yet today. Scan a meal in the **Analyze** tab to get started!"
        return (
            f"You have **{cal_rem} kcal remaining** today ({cal_done} / {goal_cal} kcal consumed).\n\n"
            f"**Remaining Macros:**\n"
            f"- Protein: **{prot_rem}g** left ({prot_done} / {goal_prot}g)\n"
            f"- Carbs: **{round(max(0, goal_carbs - carbs_done), 1)}g** left ({carbs_done} / {goal_carbs}g)\n"
            f"- Fat: **{round(max(0, goal_fat - fat_done), 1)}g** left ({fat_done} / {goal_fat}g)\n"
            f"- Fiber: **{fiber_rem}g** left ({fiber_done} / {goal_fiber}g)\n"
            f"- Water: **{water_rem}ml** left ({water_done} / {goal_water}ml)\n\n"
            f"**Logged Today:**\n{meal_lines}"
        )

    # 4. Protein remaining / high-protein advice
    if "protein" in lower and any(kw in lower for kw in ("need", "left", "remain", "still", "goal", "how much", "hit", "more")):
        snacks = _pick_suggestions("snack", min(cal_rem or 250, 260), diet_pref, restrictions, high_protein=True, limit=3)
        return (
            f"You still need **{prot_rem}g of protein** today (currently at **{prot_done}g / {goal_prot}g**).\n\n"
            f"Easy ways to close that gap within your **{cal_rem} kcal** budget:\n"
            f"{_format_suggestions(snacks)}\n\n"
            f"Spacing **20–40g protein** across meals optimizes recovery and keeps hunger low."
        )

    # 5. Snack suggestions
    if "snack" in lower:
        budget = explicit_cal_cap or min(max(cal_rem, 150), 300)
        high_p = "protein" in lower
        picks = _pick_suggestions("snack", budget, diet_pref, restrictions, high_protein=high_p, limit=3)
        return (
            f"Here are smart {'high-protein ' if high_p else ''}snack ideas under **~{budget} kcal** "
            f"(tailored for **{diet_pref.replace('_', ' ')}**):\n"
            f"{_format_suggestions(picks)}\n\n"
            f"You currently have **{cal_rem} kcal** and **{prot_rem}g protein** remaining today."
        )

    # 6. Breakfast suggestions
    if "breakfast" in lower:
        budget = explicit_cal_cap or min(max(cal_rem, 300), 500)
        picks = _pick_suggestions("breakfast", budget, diet_pref, restrictions, high_protein=("protein" in lower), limit=3)
        return (
            f"Balanced breakfast ideas around **{budget} kcal**:\n"
            f"{_format_suggestions(picks)}\n\n"
            f"Pairing fiber + protein in the morning keeps blood sugar steady until lunch."
        )

    # 7. Dinner / lunch / meal suggestions
    if any(kw in lower for kw in ("dinner", "lunch", "what should i eat", "suggest a", "meal idea", "recipe", "meal plan")):
        budget = explicit_cal_cap or (cal_rem if 250 <= cal_rem <= 750 else 500)
        picks = _pick_suggestions("dinner", budget, diet_pref, restrictions, high_protein=(prot_rem > 25 or "protein" in lower), limit=3)
        return (
            f"Based on your **{cal_rem} kcal** remaining and **{prot_rem}g protein** target "
            f"(budget ~{budget} kcal, **{diet_pref.replace('_', ' ')}**):\n"
            f"{_format_suggestions(picks)}\n\n"
            f"Let me know if you want a lighter option or a quick breakdown of any food!"
        )

    # 8. Fiber guidance
    if "fiber" in lower or "digestion" in lower or "gut" in lower:
        return (
            f"You've logged **{fiber_done}g / {goal_fiber}g fiber** today (**{fiber_rem}g remaining**).\n\n"
            f"Top whole-food fiber boosters:\n"
            f"- **Rajma / Chole / Dal** — 6.5–9g fiber per bowl\n"
            f"- **Avocado (1/2)** — 6.7g fiber\n"
            f"- **Steamed Broccoli (1 cup)** — 5.1g fiber\n"
            f"- **Quinoa (1 cup cooked)** — 5.2g fiber\n"
            f"- **Apple / Oats** — 4–4.4g fiber per serving\n\n"
            f"Increase fiber gradually and drink plenty of water for best digestive comfort."
        )

    # 9. Water / hydration guidance
    if any(kw in lower for kw in ("water", "hydrat", "drink", "thirst")):
        pct = round((water_done / max(1, goal_water)) * 100)
        return (
            f"Your hydration today is **{water_done}ml / {goal_water}ml** ({pct}% — **{water_rem}ml remaining**).\n\n"
            f"Simple tips to hit your target:\n"
            f"- Drink **1 glass (250ml)** before every meal.\n"
            f"- Keep a refillable bottle nearby and sip steadily rather than chugging.\n"
            f"- Add **+500ml** on days with heavy workouts or hot weather."
        )

    # 10. Sugar / sweet cravings
    if "sugar" in lower or "sweet" in lower or "craving" in lower:
        return (
            "General guideline: keep **added sugars below ~10% of daily calories** "
            f"(about **{round(goal_cal * 0.10 / 4)}g/day** for your {goal_cal} kcal target).\n\n"
            "Smart swaps when sweet cravings hit:\n"
            "- Swap soda/juice for sparkling water + lemon.\n"
            "- Swap ice cream for **Greek yogurt + strawberries** (~149 kcal, 19g protein).\n"
            "- Pair fruit with **peanut butter or nuts** to slow sugar absorption."
        )

    # 11. Weight loss / muscle gain guidance
    if any(kw in lower for kw in ("lose weight", "weight loss", "fat loss", "deficit", "cut")):
        return (
            f"For sustainable fat loss targeting your **{goal_cal} kcal** goal:\n"
            f"- Aim for a steady **250–500 kcal daily deficit** (~0.25–0.5 kg/week).\n"
            f"- Prioritize protein (**{goal_prot}g/day**) and fiber (**{goal_fiber}g/day**) to stay full.\n"
            f"- Watch liquid calories and cooking oils — they add up quickly.\n"
            f"- Today you have **{cal_rem} kcal** left. Log every meal to keep trends accurate!"
        )

    if any(kw in lower for kw in ("build muscle", "muscle gain", "bulk", "hypertrophy", "gain weight")):
        return (
            f"To support muscle growth with your **{goal_cal} kcal** goal:\n"
            f"- Hit **{goal_prot}g protein/day** spread over 3–4 meals (you're at **{prot_done}g** today).\n"
            f"- Combine progressive resistance training with a modest **250–400 kcal surplus**.\n"
            f"- Fuel workouts with complex carbs (oats, rice, sweet potato, roti) and prioritize 7–9 hours of sleep."
        )

    # 12. Fallback helpful summary
    return (
        f"Here's where you stand today, **{name}**:\n"
        f"- **Calories:** {cal_done} / {goal_cal} kcal (**{cal_rem} left**)\n"
        f"- **Protein:** {prot_done}g / {goal_prot}g (**{prot_rem}g left**)\n"
        f"- **Fiber:** {fiber_done}g / {goal_fiber}g\n"
        f"- **Water:** {water_done}ml / {goal_water}ml\n\n"
        f"You can ask me things like:\n"
        f"- *\"What should I eat for dinner?\"*\n"
        f"- *\"How many calories in chicken biryani?\"*\n"
        f"- *\"Suggest a high-protein vegetarian snack under 250 kcal\"*\n"
        f"- *\"How much fiber and water do I still need today?\"*"
    )
