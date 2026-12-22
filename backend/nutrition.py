"""
nutrition.py - Comprehensive Nutritional Database & Lookup Engine for NutriVision AI.

Provides nutritional information including:
- calories (kcal)
- protein (g)
- carbs / carbohydrates (g)
- fat (g)
- fiber (g)
- sugar (g)
- micronutrients: vitaminA_mcg, vitaminC_mg, calcium_mg, iron_mg, potassium_mg, sodium_mg

Covers:
- All 101 Food-101 benchmark classes
- Popular Indian & global dishes
- Original NutriVision barcode catalog items
- Fuzzy / token-based search, category filtering, barcode lookup
- Portion scaling, dietary flags, and evidence-based health insights
"""

from __future__ import annotations

import json
import re
from difflib import SequenceMatcher
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple


# Each entry represents a standard single serving.
# Fields: name, category, portion, portionGrams, calories, protein, carbs, fat, fiber, sugar,
#         micronutrients, brand (optional), barcode (optional), dietary (optional list), aliases (optional list)
NUTRITION_DATABASE: List[Dict[str, Any]] = [
    # ==================== ORIGINAL BARCODE CATALOG & STAPLES ====================
    {
        "id": "food_paneer",
        "name": "Paneer (Fresh Cottage Cheese)",
        "brand": "Amul",
        "category": "Dairy",
        "portion": "100g",
        "portionGrams": 100,
        "calories": 265,
        "protein": 18.3,
        "carbs": 3.4,
        "fat": 20.8,
        "fiber": 0.0,
        "sugar": 1.2,
        "barcode": "890126201015",
        "micronutrients": {"calcium_mg": 480, "potassium_mg": 95, "vitaminA_mcg": 65, "vitaminC_mg": 0, "iron_mg": 0.2, "sodium_mg": 22},
        "dietary": ["Vegetarian", "Gluten-Free", "High Protein", "Keto Friendly"],
        "aliases": ["paneer", "cottage cheese", "malai paneer", "palak paneer base"],
    },
    {
        "id": "food_milk",
        "name": "Whole Cow Milk",
        "brand": "Organic Valley",
        "category": "Dairy",
        "portion": "1 cup (244ml)",
        "portionGrams": 244,
        "calories": 149,
        "protein": 7.7,
        "carbs": 11.7,
        "fat": 8.0,
        "fiber": 0.0,
        "sugar": 12.3,
        "barcode": "093966000010",
        "micronutrients": {"calcium_mg": 276, "potassium_mg": 322, "vitaminA_mcg": 112, "vitaminC_mg": 0, "iron_mg": 0.1, "sodium_mg": 105},
        "dietary": ["Vegetarian", "Gluten-Free"],
        "aliases": ["milk", "whole milk", "cow milk", "glass of milk"],
    },
    {
        "id": "food_biryani",
        "name": "Chicken Biryani",
        "brand": "Homemade / Restaurant",
        "category": "Prepared Meals",
        "portion": "1 plate (350g)",
        "portionGrams": 350,
        "calories": 580,
        "protein": 28.0,
        "carbs": 65.0,
        "fat": 22.0,
        "fiber": 4.0,
        "sugar": 3.5,
        "barcode": "890103001019",
        "micronutrients": {"iron_mg": 2.8, "calcium_mg": 45, "potassium_mg": 420, "vitaminA_mcg": 40, "vitaminC_mg": 8, "sodium_mg": 680},
        "dietary": ["High Protein", "Gluten-Free"],
        "aliases": ["biryani", "chicken biryani", "hyderabadi biryani", "dum biryani", "veg biryani"],
    },
    {
        "id": "food_1",
        "name": "Greek Yogurt (Plain 0% Fat)",
        "brand": "Chobani",
        "category": "Dairy",
        "portion": "1 cup (170g)",
        "portionGrams": 170,
        "calories": 100,
        "protein": 18.0,
        "carbs": 6.0,
        "fat": 0.7,
        "fiber": 0.0,
        "sugar": 4.0,
        "barcode": "089470001004",
        "micronutrients": {"calcium_mg": 200, "potassium_mg": 240, "vitaminA_mcg": 10, "vitaminC_mg": 0, "iron_mg": 0.1, "sodium_mg": 65},
        "dietary": ["Vegetarian", "Gluten-Free", "High Protein", "Low Fat"],
        "aliases": ["greek yogurt", "yogurt", "curd", "dahi", "plain yogurt"],
    },
    {
        "id": "food_2",
        "name": "Oatmeal (Rolled Oats)",
        "brand": "Quaker",
        "category": "Grain",
        "portion": "1/2 cup dry (40g)",
        "portionGrams": 40,
        "calories": 150,
        "protein": 5.0,
        "carbs": 27.0,
        "fat": 3.0,
        "fiber": 4.0,
        "sugar": 0.5,
        "barcode": "030000010302",
        "micronutrients": {"iron_mg": 1.8, "calcium_mg": 20, "potassium_mg": 140, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Low Sugar", "Heart Healthy"],
        "aliases": ["oatmeal", "oats", "porridge", "rolled oats"],
    },
    {
        "id": "food_3",
        "name": "Chicken Breast (Grilled)",
        "brand": "Fresh Farm",
        "category": "Protein",
        "portion": "100g cooked",
        "portionGrams": 100,
        "calories": 165,
        "protein": 31.0,
        "carbs": 0.0,
        "fat": 3.6,
        "fiber": 0.0,
        "sugar": 0.0,
        "barcode": "021000001010",
        "micronutrients": {"iron_mg": 1.0, "potassium_mg": 256, "calcium_mg": 15, "vitaminA_mcg": 5, "vitaminC_mg": 0, "sodium_mg": 74},
        "dietary": ["High Protein", "Low Carb", "Keto Friendly", "Gluten-Free", "Dairy Free"],
        "aliases": ["chicken breast", "grilled chicken", "chicken", "roast chicken"],
    },
    {
        "id": "food_4",
        "name": "Almond Milk (Unsweetened)",
        "brand": "Almond Breeze",
        "category": "Beverage",
        "portion": "1 cup (240ml)",
        "portionGrams": 240,
        "calories": 30,
        "protein": 1.0,
        "carbs": 1.0,
        "fat": 2.5,
        "fiber": 1.0,
        "sugar": 0.0,
        "barcode": "041570054238",
        "micronutrients": {"calcium_mg": 450, "potassium_mg": 170, "vitaminA_mcg": 150, "vitaminC_mg": 0, "iron_mg": 0.7, "sodium_mg": 170},
        "dietary": ["Vegan", "Vegetarian", "Dairy Free", "Low Calorie", "Gluten-Free"],
        "aliases": ["almond milk", "plant milk"],
    },
    {
        "id": "food_5",
        "name": "Whey Protein Powder (Vanilla)",
        "brand": "Optimum Nutrition",
        "category": "Supplements",
        "portion": "1 scoop (30g)",
        "portionGrams": 30,
        "calories": 120,
        "protein": 24.0,
        "carbs": 3.0,
        "fat": 1.5,
        "fiber": 0.0,
        "sugar": 1.0,
        "barcode": "748927028669",
        "micronutrients": {"calcium_mg": 140, "iron_mg": 0.7, "potassium_mg": 160, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 130},
        "dietary": ["Vegetarian", "High Protein", "Low Carb", "Gluten-Free"],
        "aliases": ["whey protein", "protein shake", "protein powder"],
    },
    {
        "id": "food_6",
        "name": "Avocado (Hass Medium)",
        "brand": "Fresh Produce",
        "category": "Fruit",
        "portion": "1/2 fruit (100g)",
        "portionGrams": 100,
        "calories": 160,
        "protein": 2.0,
        "carbs": 8.5,
        "fat": 14.7,
        "fiber": 6.7,
        "sugar": 0.7,
        "barcode": "049000006346",
        "micronutrients": {"potassium_mg": 485, "vitaminC_mg": 10, "iron_mg": 0.6, "calcium_mg": 12, "vitaminA_mcg": 7, "sodium_mg": 7},
        "dietary": ["Vegan", "Vegetarian", "Keto Friendly", "High Fiber", "Heart Healthy", "Gluten-Free"],
        "aliases": ["avocado", "guacamole", "avocado toast"],
    },
    {
        "id": "food_7",
        "name": "Brown Jasmine Rice",
        "brand": "Dynasty",
        "category": "Grain",
        "portion": "1 cup cooked (195g)",
        "portionGrams": 195,
        "calories": 218,
        "protein": 4.5,
        "carbs": 45.8,
        "fat": 1.6,
        "fiber": 3.5,
        "sugar": 0.7,
        "barcode": "011110038334",
        "micronutrients": {"iron_mg": 0.8, "potassium_mg": 84, "calcium_mg": 20, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 10},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free", "Dairy Free"],
        "aliases": ["brown rice", "rice", "steamed rice", "white rice", "basmati rice"],
    },
    {
        "id": "food_8",
        "name": "Atlantic Salmon Fillet",
        "brand": "Kirkland",
        "category": "Protein",
        "portion": "150g fillet",
        "portionGrams": 150,
        "calories": 312,
        "protein": 34.0,
        "carbs": 0.0,
        "fat": 18.0,
        "fiber": 0.0,
        "sugar": 0.0,
        "barcode": "078742351864",
        "micronutrients": {"potassium_mg": 580, "calcium_mg": 18, "iron_mg": 0.9, "vitaminA_mcg": 60, "vitaminC_mg": 4, "sodium_mg": 90},
        "dietary": ["High Protein", "Keto Friendly", "Gluten-Free", "Dairy Free", "Omega-3 Rich"],
        "aliases": ["salmon", "grilled salmon", "fish", "salmon fillet"],
    },
    {
        "id": "food_9",
        "name": "Steamed Broccoli Florets",
        "brand": "Green Giant",
        "category": "Vegetable",
        "portion": "1 cup (150g)",
        "portionGrams": 150,
        "calories": 55,
        "protein": 3.7,
        "carbs": 11.0,
        "fat": 0.6,
        "fiber": 5.1,
        "sugar": 2.2,
        "barcode": "045300001018",
        "micronutrients": {"vitaminC_mg": 89, "vitaminA_mcg": 62, "calcium_mg": 62, "iron_mg": 1.0, "potassium_mg": 457, "sodium_mg": 48},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Low Calorie", "Gluten-Free"],
        "aliases": ["broccoli", "steamed broccoli", "roasted broccoli"],
    },
    {
        "id": "food_10",
        "name": "Large Whole Egg",
        "brand": "Vital Farms",
        "category": "Protein",
        "portion": "1 egg (50g)",
        "portionGrams": 50,
        "calories": 72,
        "protein": 6.3,
        "carbs": 0.4,
        "fat": 4.8,
        "fiber": 0.0,
        "sugar": 0.2,
        "barcode": "852300002015",
        "micronutrients": {"vitaminA_mcg": 80, "calcium_mg": 28, "iron_mg": 0.9, "potassium_mg": 69, "vitaminC_mg": 0, "sodium_mg": 71},
        "dietary": ["Vegetarian", "High Protein", "Keto Friendly", "Gluten-Free", "Dairy Free"],
        "aliases": ["egg", "whole egg", "eggs"],
    },
    {
        "id": "food_boiled_egg",
        "name": "Boiled Egg (Hard-Boiled)",
        "brand": "Standard USDA",
        "category": "Protein",
        "portion": "1 egg (50g)",
        "portionGrams": 50,
        "calories": 78,
        "protein": 6.3,
        "carbs": 0.6,
        "fat": 5.3,
        "fiber": 0.0,
        "sugar": 0.6,
        "barcode": "028400001050",
        "micronutrients": {"vitaminA_mcg": 84, "calcium_mg": 25, "iron_mg": 0.6, "potassium_mg": 63, "vitaminC_mg": 0, "sodium_mg": 62},
        "dietary": ["Vegetarian", "High Protein", "Keto Friendly", "Gluten-Free", "Dairy Free"],
        "aliases": ["boiled egg", "hard boiled egg", "soft boiled egg", "poached egg"],
    },
    {
        "id": "food_fried_egg",
        "name": "Fried Egg (Sunny-Side Up)",
        "brand": "Standard Kitchen",
        "category": "Protein",
        "portion": "1 egg (46g)",
        "portionGrams": 46,
        "calories": 90,
        "protein": 6.3,
        "carbs": 0.4,
        "fat": 7.0,
        "fiber": 0.0,
        "sugar": 0.2,
        "micronutrients": {"vitaminA_mcg": 89, "calcium_mg": 28, "iron_mg": 0.9, "potassium_mg": 70, "vitaminC_mg": 0, "sodium_mg": 95},
        "dietary": ["Vegetarian", "High Protein", "Keto Friendly", "Gluten-Free"],
        "aliases": ["fried egg", "sunny side up", "half fry"],
    },
    {
        "id": "food_scrambled_egg",
        "name": "Scrambled Eggs",
        "brand": "Standard Kitchen",
        "category": "Protein",
        "portion": "2 eggs (100g)",
        "portionGrams": 100,
        "calories": 182,
        "protein": 12.2,
        "carbs": 1.6,
        "fat": 14.1,
        "fiber": 0.0,
        "sugar": 1.1,
        "micronutrients": {"vitaminA_mcg": 170, "calcium_mg": 66, "iron_mg": 1.5, "potassium_mg": 150, "vitaminC_mg": 0, "sodium_mg": 160},
        "dietary": ["Vegetarian", "High Protein", "Keto Friendly", "Gluten-Free"],
        "aliases": ["scrambled eggs", "scrambled egg", "egg bhurji"],
    },
    {
        "id": "food_11",
        "name": "Natural Creamy Peanut Butter",
        "brand": "Jif",
        "category": "Fat/Oil",
        "portion": "2 tbsp (32g)",
        "portionGrams": 32,
        "calories": 190,
        "protein": 8.0,
        "carbs": 7.0,
        "fat": 16.0,
        "fiber": 2.0,
        "sugar": 3.0,
        "barcode": "051500255162",
        "micronutrients": {"potassium_mg": 208, "calcium_mg": 17, "iron_mg": 0.6, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 140},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free", "Dairy Free", "Healthy Fats"],
        "aliases": ["peanut butter", "pb"],
    },
    {
        "id": "food_12",
        "name": "Raw Banana",
        "brand": "Chiquita",
        "category": "Fruit",
        "portion": "1 medium (118g)",
        "portionGrams": 118,
        "calories": 105,
        "protein": 1.3,
        "carbs": 27.0,
        "fat": 0.3,
        "fiber": 3.1,
        "sugar": 14.4,
        "barcode": "040110000014",
        "micronutrients": {"potassium_mg": 422, "vitaminC_mg": 10.3, "calcium_mg": 6, "iron_mg": 0.3, "vitaminA_mcg": 4, "sodium_mg": 1},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free", "Dairy Free", "Low Fat"],
        "aliases": ["banana", "ripe banana", "yellow banana"],
    },

    # ==================== FRUITS & VEGETABLES ====================
    {
        "id": "food_apple",
        "name": "Fresh Apple",
        "category": "Fruit",
        "portion": "1 medium (182g)",
        "portionGrams": 182,
        "calories": 95,
        "protein": 0.5,
        "carbs": 25.0,
        "fat": 0.3,
        "fiber": 4.4,
        "sugar": 19.0,
        "micronutrients": {"vitaminC_mg": 8.4, "potassium_mg": 195, "calcium_mg": 11, "iron_mg": 0.2, "vitaminA_mcg": 5, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Low Calorie", "Gluten-Free"],
        "aliases": ["apple", "red apple", "green apple", "granny smith"],
    },
    {
        "id": "food_orange",
        "name": "Fresh Orange",
        "category": "Fruit",
        "portion": "1 medium (131g)",
        "portionGrams": 131,
        "calories": 62,
        "protein": 1.2,
        "carbs": 15.4,
        "fat": 0.2,
        "fiber": 3.1,
        "sugar": 12.2,
        "micronutrients": {"vitaminC_mg": 70.0, "potassium_mg": 237, "calcium_mg": 52, "iron_mg": 0.1, "vitaminA_mcg": 14, "sodium_mg": 0},
        "dietary": ["Vegan", "Vegetarian", "Vitamin C Rich", "Low Calorie", "Gluten-Free"],
        "aliases": ["orange", "mandarin", "clementine", "tangerine"],
    },
    {
        "id": "food_strawberry",
        "name": "Fresh Strawberries",
        "category": "Fruit",
        "portion": "1 cup (152g)",
        "portionGrams": 152,
        "calories": 49,
        "protein": 1.0,
        "carbs": 11.7,
        "fat": 0.5,
        "fiber": 3.0,
        "sugar": 7.4,
        "micronutrients": {"vitaminC_mg": 89.0, "potassium_mg": 233, "calcium_mg": 24, "iron_mg": 0.6, "vitaminA_mcg": 1, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Vitamin C Rich", "Gluten-Free"],
        "aliases": ["strawberry", "strawberries", "berries"],
    },
    {
        "id": "food_mango",
        "name": "Fresh Mango",
        "category": "Fruit",
        "portion": "1 cup diced (165g)",
        "portionGrams": 165,
        "calories": 99,
        "protein": 1.4,
        "carbs": 24.7,
        "fat": 0.6,
        "fiber": 2.6,
        "sugar": 22.5,
        "micronutrients": {"vitaminC_mg": 60.0, "vitaminA_mcg": 89, "potassium_mg": 277, "calcium_mg": 18, "iron_mg": 0.3, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "Vitamin C Rich", "Gluten-Free"],
        "aliases": ["mango", "mangoes", "alphonso"],
    },
    {
        "id": "food_pineapple",
        "name": "Fresh Pineapple",
        "category": "Fruit",
        "portion": "1 cup chunks (165g)",
        "portionGrams": 165,
        "calories": 82,
        "protein": 0.9,
        "carbs": 21.6,
        "fat": 0.2,
        "fiber": 2.3,
        "sugar": 16.3,
        "micronutrients": {"vitaminC_mg": 78.9, "potassium_mg": 180, "calcium_mg": 21, "iron_mg": 0.5, "vitaminA_mcg": 5, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "Vitamin C Rich", "Low Fat", "Gluten-Free"],
        "aliases": ["pineapple"],
    },
    {
        "id": "food_watermelon",
        "name": "Fresh Watermelon",
        "category": "Fruit",
        "portion": "1 cup diced (152g)",
        "portionGrams": 152,
        "calories": 46,
        "protein": 0.9,
        "carbs": 11.5,
        "fat": 0.2,
        "fiber": 0.6,
        "sugar": 9.4,
        "micronutrients": {"vitaminC_mg": 12.3, "vitaminA_mcg": 43, "potassium_mg": 170, "calcium_mg": 11, "iron_mg": 0.4, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Hydrating", "Gluten-Free"],
        "aliases": ["watermelon"],
    },
    {
        "id": "food_grapes",
        "name": "Fresh Grapes",
        "category": "Fruit",
        "portion": "1 cup (151g)",
        "portionGrams": 151,
        "calories": 104,
        "protein": 1.1,
        "carbs": 27.3,
        "fat": 0.2,
        "fiber": 1.4,
        "sugar": 23.4,
        "micronutrients": {"vitaminC_mg": 4.8, "potassium_mg": 288, "calcium_mg": 15, "iron_mg": 0.5, "vitaminA_mcg": 5, "sodium_mg": 3},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free", "Low Fat"],
        "aliases": ["grapes", "grape"],
    },
    {
        "id": "food_cucumber",
        "name": "Fresh Cucumber",
        "category": "Vegetable",
        "portion": "1 cup sliced (104g)",
        "portionGrams": 104,
        "calories": 16,
        "protein": 0.7,
        "carbs": 3.8,
        "fat": 0.1,
        "fiber": 0.5,
        "sugar": 1.7,
        "micronutrients": {"vitaminC_mg": 2.9, "potassium_mg": 152, "calcium_mg": 17, "iron_mg": 0.3, "vitaminA_mcg": 5, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Hydrating", "Gluten-Free"],
        "aliases": ["cucumber"],
    },
    {
        "id": "food_carrot",
        "name": "Fresh Carrot",
        "category": "Vegetable",
        "portion": "1 cup chopped (128g)",
        "portionGrams": 128,
        "calories": 52,
        "protein": 1.2,
        "carbs": 12.3,
        "fat": 0.3,
        "fiber": 3.6,
        "sugar": 6.1,
        "micronutrients": {"vitaminA_mcg": 1069, "vitaminC_mg": 7.6, "potassium_mg": 410, "calcium_mg": 42, "iron_mg": 0.4, "sodium_mg": 88},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Vitamin A Rich", "Gluten-Free"],
        "aliases": ["carrot", "carrots"],
    },
    {
        "id": "food_sweet_potato",
        "name": "Roasted Sweet Potato",
        "category": "Vegetable",
        "portion": "1 medium (130g)",
        "portionGrams": 130,
        "calories": 112,
        "protein": 2.0,
        "carbs": 26.0,
        "fat": 0.1,
        "fiber": 3.8,
        "sugar": 5.4,
        "micronutrients": {"vitaminA_mcg": 1096, "vitaminC_mg": 22.0, "potassium_mg": 542, "calcium_mg": 38, "iron_mg": 0.8, "sodium_mg": 41},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Vitamin A Rich", "Gluten-Free"],
        "aliases": ["sweet potato", "yam"],
    },
    {
        "id": "food_baked_potato",
        "name": "Baked Potato",
        "category": "Vegetable",
        "portion": "1 medium (173g)",
        "portionGrams": 173,
        "calories": 161,
        "protein": 4.3,
        "carbs": 36.6,
        "fat": 0.2,
        "fiber": 3.8,
        "sugar": 2.0,
        "micronutrients": {"potassium_mg": 926, "vitaminC_mg": 16.6, "calcium_mg": 26, "iron_mg": 1.9, "vitaminA_mcg": 1, "sodium_mg": 17},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free", "Low Fat"],
        "aliases": ["potato", "baked potato", "roasted potato", "mashed potato"],
    },
    {
        "id": "food_corn",
        "name": "Sweet Corn",
        "category": "Vegetable",
        "portion": "1 cup (154g)",
        "portionGrams": 154,
        "calories": 132,
        "protein": 5.0,
        "carbs": 29.0,
        "fat": 2.1,
        "fiber": 3.1,
        "sugar": 9.6,
        "micronutrients": {"potassium_mg": 416, "vitaminC_mg": 10.5, "calcium_mg": 3, "iron_mg": 0.8, "vitaminA_mcg": 14, "sodium_mg": 23},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free"],
        "aliases": ["corn", "sweet corn", "corn on the cob"],
    },
    {
        "id": "food_mushroom",
        "name": "Sautéed Mushrooms",
        "category": "Vegetable",
        "portion": "1 cup (108g)",
        "portionGrams": 108,
        "calories": 44,
        "protein": 3.4,
        "carbs": 5.3,
        "fat": 1.5,
        "fiber": 2.2,
        "sugar": 1.8,
        "micronutrients": {"potassium_mg": 356, "vitaminC_mg": 2.2, "calcium_mg": 6, "iron_mg": 1.1, "vitaminA_mcg": 0, "sodium_mg": 18},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Keto Friendly", "Gluten-Free"],
        "aliases": ["mushroom", "mushrooms", "roasted mushrooms"],
    },
    {
        "id": "food_bell_pepper",
        "name": "Bell Pepper (Sweet Pepper)",
        "category": "Vegetable",
        "portion": "1 cup sliced (92g)",
        "portionGrams": 92,
        "calories": 29,
        "protein": 0.9,
        "carbs": 5.5,
        "fat": 0.3,
        "fiber": 1.9,
        "sugar": 3.9,
        "micronutrients": {"vitaminC_mg": 117.0, "vitaminA_mcg": 145, "potassium_mg": 194, "calcium_mg": 6, "iron_mg": 0.4, "sodium_mg": 4},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Vitamin C Rich", "Gluten-Free"],
        "aliases": ["bell pepper", "capsicum", "red pepper", "green pepper"],
    },
    {
        "id": "food_spinach",
        "name": "Steamed Spinach",
        "category": "Vegetable",
        "portion": "1 cup (180g)",
        "portionGrams": 180,
        "calories": 41,
        "protein": 5.3,
        "carbs": 6.8,
        "fat": 0.5,
        "fiber": 4.3,
        "sugar": 0.8,
        "micronutrients": {"vitaminA_mcg": 943, "vitaminC_mg": 17.6, "calcium_mg": 245, "iron_mg": 6.4, "potassium_mg": 839, "sodium_mg": 126},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Iron Rich", "High Fiber", "Gluten-Free"],
        "aliases": ["spinach", "palak", "greens"],
    },
    {
        "id": "food_cauliflower",
        "name": "Roasted Cauliflower",
        "category": "Vegetable",
        "portion": "1 cup (124g)",
        "portionGrams": 124,
        "calories": 58,
        "protein": 2.3,
        "carbs": 6.1,
        "fat": 3.0,
        "fiber": 2.6,
        "sugar": 2.3,
        "micronutrients": {"vitaminC_mg": 55.0, "potassium_mg": 340, "calcium_mg": 27, "iron_mg": 0.5, "vitaminA_mcg": 0, "sodium_mg": 36},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Keto Friendly", "Gluten-Free"],
        "aliases": ["cauliflower", "gobi"],
    },

    # ==================== INDIAN FAVORITES ====================
    {
        "id": "food_dosa",
        "name": "Masala Dosa",
        "category": "Grain",
        "portion": "1 dosa (180g)",
        "portionGrams": 180,
        "calories": 287,
        "protein": 6.5,
        "carbs": 48.0,
        "fat": 8.0,
        "fiber": 3.2,
        "sugar": 2.1,
        "micronutrients": {"iron_mg": 2.1, "calcium_mg": 42, "potassium_mg": 290, "vitaminA_mcg": 18, "vitaminC_mg": 6, "sodium_mg": 420},
        "dietary": ["Vegetarian", "Gluten-Free"],
        "aliases": ["dosa", "masala dosa", "plain dosa"],
    },
    {
        "id": "food_idli",
        "name": "Steamed Idli",
        "category": "Grain",
        "portion": "2 idlis (120g)",
        "portionGrams": 120,
        "calories": 116,
        "protein": 3.8,
        "carbs": 24.0,
        "fat": 0.4,
        "fiber": 1.6,
        "sugar": 0.5,
        "micronutrients": {"iron_mg": 0.8, "calcium_mg": 22, "potassium_mg": 70, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 180},
        "dietary": ["Vegan", "Vegetarian", "Low Fat", "Gluten-Free"],
        "aliases": ["idli", "idly"],
    },
    {
        "id": "food_roti",
        "name": "Whole Wheat Roti (Chapati)",
        "category": "Grain",
        "portion": "1 medium roti (40g)",
        "portionGrams": 40,
        "calories": 104,
        "protein": 3.1,
        "carbs": 18.0,
        "fat": 2.2,
        "fiber": 2.7,
        "sugar": 0.3,
        "micronutrients": {"iron_mg": 1.3, "calcium_mg": 16, "potassium_mg": 102, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 118},
        "dietary": ["Vegetarian", "High Fiber"],
        "aliases": ["roti", "chapati", "phulka", "wheat roti"],
    },
    {
        "id": "food_paratha",
        "name": "Stuffed Aloo Paratha",
        "category": "Grain",
        "portion": "1 paratha (120g)",
        "portionGrams": 120,
        "calories": 290,
        "protein": 6.0,
        "carbs": 40.0,
        "fat": 12.0,
        "fiber": 3.5,
        "sugar": 1.4,
        "micronutrients": {"iron_mg": 1.8, "calcium_mg": 28, "potassium_mg": 265, "vitaminA_mcg": 12, "vitaminC_mg": 5, "sodium_mg": 380},
        "dietary": ["Vegetarian"],
        "aliases": ["paratha", "aloo paratha", "paneer paratha"],
    },
    {
        "id": "food_naan",
        "name": "Garlic Naan Bread",
        "category": "Bakery",
        "portion": "1 naan (90g)",
        "portionGrams": 90,
        "calories": 262,
        "protein": 8.7,
        "carbs": 45.0,
        "fat": 5.1,
        "fiber": 2.0,
        "sugar": 3.0,
        "micronutrients": {"calcium_mg": 85, "iron_mg": 2.8, "potassium_mg": 118, "vitaminA_mcg": 15, "vitaminC_mg": 0, "sodium_mg": 418},
        "dietary": ["Vegetarian"],
        "aliases": ["naan", "garlic naan", "butter naan"],
    },
    {
        "id": "food_dal",
        "name": "Dal Tadka (Yellow Lentils)",
        "category": "Protein",
        "portion": "1 bowl (200g)",
        "portionGrams": 200,
        "calories": 198,
        "protein": 11.2,
        "carbs": 26.0,
        "fat": 5.8,
        "fiber": 6.5,
        "sugar": 2.2,
        "micronutrients": {"iron_mg": 3.2, "potassium_mg": 380, "calcium_mg": 42, "vitaminA_mcg": 30, "vitaminC_mg": 5, "sodium_mg": 460},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Gluten-Free"],
        "aliases": ["dal", "dal tadka", "lentil soup", "sambar", "yellow dal", "dal makhani"],
    },
    {
        "id": "food_chole",
        "name": "Chole (Chickpea Curry)",
        "category": "Protein",
        "portion": "1 bowl (220g)",
        "portionGrams": 220,
        "calories": 270,
        "protein": 12.0,
        "carbs": 38.0,
        "fat": 8.2,
        "fiber": 8.5,
        "sugar": 5.0,
        "micronutrients": {"iron_mg": 3.5, "potassium_mg": 420, "calcium_mg": 68, "vitaminA_mcg": 28, "vitaminC_mg": 7, "sodium_mg": 540},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Gluten-Free"],
        "aliases": ["chole", "chana masala", "chickpea curry"],
    },
    {
        "id": "food_rajma",
        "name": "Rajma (Kidney Bean Curry)",
        "category": "Protein",
        "portion": "1 bowl (220g)",
        "portionGrams": 220,
        "calories": 245,
        "protein": 11.5,
        "carbs": 36.0,
        "fat": 6.0,
        "fiber": 9.0,
        "sugar": 3.8,
        "micronutrients": {"iron_mg": 3.8, "potassium_mg": 490, "calcium_mg": 54, "vitaminA_mcg": 24, "vitaminC_mg": 6, "sodium_mg": 490},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Gluten-Free"],
        "aliases": ["rajma", "kidney beans"],
    },
    {
        "id": "food_paneer_tikka",
        "name": "Paneer Butter Masala / Tikka",
        "category": "Protein",
        "portion": "1 bowl (200g)",
        "portionGrams": 200,
        "calories": 365,
        "protein": 16.0,
        "carbs": 14.0,
        "fat": 27.5,
        "fiber": 2.4,
        "sugar": 6.2,
        "micronutrients": {"calcium_mg": 340, "iron_mg": 1.2, "potassium_mg": 280, "vitaminA_mcg": 120, "vitaminC_mg": 9, "sodium_mg": 620},
        "dietary": ["Vegetarian", "High Protein", "Gluten-Free"],
        "aliases": ["paneer tikka", "paneer butter masala", "shahi paneer", "kadai paneer", "palak paneer"],
    },
    {
        "id": "food_poha",
        "name": "Poha (Flattened Rice)",
        "category": "Grain",
        "portion": "1 bowl (180g)",
        "portionGrams": 180,
        "calories": 225,
        "protein": 4.8,
        "carbs": 37.5,
        "fat": 6.2,
        "fiber": 2.8,
        "sugar": 2.0,
        "micronutrients": {"iron_mg": 2.4, "potassium_mg": 180, "calcium_mg": 24, "vitaminA_mcg": 22, "vitaminC_mg": 8, "sodium_mg": 320},
        "dietary": ["Vegan", "Vegetarian", "Gluten-Free"],
        "aliases": ["poha", "kanda poha"],
    },
    {
        "id": "food_upma",
        "name": "Vegetable Upma",
        "category": "Grain",
        "portion": "1 bowl (180g)",
        "portionGrams": 180,
        "calories": 210,
        "protein": 5.2,
        "carbs": 34.0,
        "fat": 6.0,
        "fiber": 2.9,
        "sugar": 2.1,
        "micronutrients": {"iron_mg": 1.4, "potassium_mg": 145, "calcium_mg": 28, "vitaminA_mcg": 35, "vitaminC_mg": 7, "sodium_mg": 360},
        "dietary": ["Vegan", "Vegetarian"],
        "aliases": ["upma", "rava upma"],
    },

    # ==================== FOOD-101 COMPLETE 101 CATEGORIES ====================
    {"id": "f101_apple_pie", "name": "Apple Pie", "category": "Dessert", "portion": "1 slice (125g)", "portionGrams": 125, "calories": 296, "protein": 2.4, "carbs": 43.0, "fat": 13.8, "fiber": 2.0, "sugar": 19.5, "micronutrients": {"calcium_mg": 11, "iron_mg": 0.9, "potassium_mg": 85, "vitaminA_mcg": 12, "vitaminC_mg": 2, "sodium_mg": 266}},
    {"id": "f101_baby_back_ribs", "name": "Baby Back Ribs", "category": "Protein", "portion": "1 serving (200g)", "portionGrams": 200, "calories": 584, "protein": 36.0, "carbs": 18.0, "fat": 40.0, "fiber": 0.5, "sugar": 14.0, "micronutrients": {"calcium_mg": 40, "iron_mg": 2.4, "potassium_mg": 460, "vitaminA_mcg": 10, "vitaminC_mg": 1, "sodium_mg": 780}},
    {"id": "f101_baklava", "name": "Baklava", "category": "Dessert", "portion": "2 pieces (80g)", "portionGrams": 80, "calories": 342, "protein": 5.4, "carbs": 30.0, "fat": 23.2, "fiber": 2.4, "sugar": 14.5, "micronutrients": {"calcium_mg": 38, "iron_mg": 1.1, "potassium_mg": 145, "vitaminA_mcg": 34, "vitaminC_mg": 1, "sodium_mg": 195}},
    {"id": "f101_beef_carpaccio", "name": "Beef Carpaccio", "category": "Protein", "portion": "1 serving (120g)", "portionGrams": 120, "calories": 195, "protein": 24.0, "carbs": 1.5, "fat": 10.5, "fiber": 0.2, "sugar": 0.5, "micronutrients": {"iron_mg": 2.9, "potassium_mg": 350, "calcium_mg": 65, "vitaminA_mcg": 12, "vitaminC_mg": 2, "sodium_mg": 320}},
    {"id": "f101_beef_tartare", "name": "Beef Tartare", "category": "Protein", "portion": "1 serving (140g)", "portionGrams": 140, "calories": 265, "protein": 26.0, "carbs": 3.0, "fat": 16.5, "fiber": 0.4, "sugar": 0.8, "micronutrients": {"iron_mg": 3.4, "potassium_mg": 390, "calcium_mg": 32, "vitaminA_mcg": 45, "vitaminC_mg": 3, "sodium_mg": 410}},
    {"id": "f101_beet_salad", "name": "Beet Salad", "category": "Vegetable", "portion": "1 bowl (180g)", "portionGrams": 180, "calories": 168, "protein": 5.2, "carbs": 15.0, "fat": 10.2, "fiber": 3.8, "sugar": 10.4, "micronutrients": {"potassium_mg": 480, "vitaminC_mg": 8, "calcium_mg": 95, "iron_mg": 1.4, "vitaminA_mcg": 140, "sodium_mg": 290}},
    {"id": "f101_beignets", "name": "Beignets", "category": "Dessert", "portion": "2 pieces (100g)", "portionGrams": 100, "calories": 370, "protein": 6.0, "carbs": 47.0, "fat": 17.5, "fiber": 1.2, "sugar": 18.0, "micronutrients": {"calcium_mg": 48, "iron_mg": 1.9, "potassium_mg": 92, "vitaminA_mcg": 28, "vitaminC_mg": 0, "sodium_mg": 310}},
    {"id": "f101_bibimbap", "name": "Bibimbap", "category": "Prepared Meals", "portion": "1 bowl (380g)", "portionGrams": 380, "calories": 490, "protein": 22.0, "carbs": 68.0, "fat": 14.0, "fiber": 5.5, "sugar": 8.0, "micronutrients": {"iron_mg": 3.8, "vitaminA_mcg": 220, "vitaminC_mg": 18, "calcium_mg": 78, "potassium_mg": 540, "sodium_mg": 890}},
    {"id": "f101_bread_pudding", "name": "Bread Pudding", "category": "Dessert", "portion": "1 serving (150g)", "portionGrams": 150, "calories": 318, "protein": 7.8, "carbs": 45.0, "fat": 12.2, "fiber": 1.5, "sugar": 26.0, "micronutrients": {"calcium_mg": 140, "iron_mg": 1.4, "potassium_mg": 210, "vitaminA_mcg": 95, "vitaminC_mg": 0, "sodium_mg": 340}},
    {"id": "f101_breakfast_burrito", "name": "Breakfast Burrito", "category": "Prepared Meals", "portion": "1 burrito (250g)", "portionGrams": 250, "calories": 485, "protein": 22.0, "carbs": 46.0, "fat": 23.5, "fiber": 4.2, "sugar": 3.5, "micronutrients": {"calcium_mg": 240, "iron_mg": 3.2, "potassium_mg": 410, "vitaminA_mcg": 110, "vitaminC_mg": 10, "sodium_mg": 980}},
    {"id": "f101_bruschetta", "name": "Bruschetta", "category": "Snack", "portion": "3 pieces (120g)", "portionGrams": 120, "calories": 215, "protein": 5.5, "carbs": 29.0, "fat": 8.6, "fiber": 2.4, "sugar": 3.8, "micronutrients": {"vitaminC_mg": 12, "vitaminA_mcg": 48, "potassium_mg": 220, "calcium_mg": 34, "iron_mg": 1.5, "sodium_mg": 360}},
    {"id": "f101_caesar_salad", "name": "Caesar Salad", "category": "Vegetable", "portion": "1 bowl (220g)", "portionGrams": 220, "calories": 295, "protein": 11.0, "carbs": 14.0, "fat": 22.0, "fiber": 3.2, "sugar": 2.5, "micronutrients": {"vitaminA_mcg": 390, "vitaminC_mg": 22, "calcium_mg": 185, "iron_mg": 1.4, "potassium_mg": 340, "sodium_mg": 640}},
    {"id": "f101_cannoli", "name": "Cannoli", "category": "Dessert", "portion": "1 piece (85g)", "portionGrams": 85, "calories": 290, "protein": 6.5, "carbs": 31.0, "fat": 15.5, "fiber": 1.0, "sugar": 17.5, "micronutrients": {"calcium_mg": 120, "iron_mg": 0.9, "potassium_mg": 98, "vitaminA_mcg": 55, "vitaminC_mg": 0, "sodium_mg": 115}},
    {"id": "f101_caprese_salad", "name": "Caprese Salad", "category": "Vegetable", "portion": "1 plate (180g)", "portionGrams": 180, "calories": 248, "protein": 13.5, "carbs": 5.5, "fat": 19.2, "fiber": 1.4, "sugar": 3.6, "micronutrients": {"calcium_mg": 290, "vitaminC_mg": 18, "vitaminA_mcg": 135, "potassium_mg": 290, "iron_mg": 0.6, "sodium_mg": 380}},
    {"id": "f101_carrot_cake", "name": "Carrot Cake", "category": "Dessert", "portion": "1 slice (120g)", "portionGrams": 120, "calories": 415, "protein": 4.8, "carbs": 56.0, "fat": 19.5, "fiber": 1.8, "sugar": 36.0, "micronutrients": {"vitaminA_mcg": 190, "calcium_mg": 45, "iron_mg": 1.4, "potassium_mg": 155, "vitaminC_mg": 1, "sodium_mg": 325}},
    {"id": "f101_ceviche", "name": "Ceviche", "category": "Protein", "portion": "1 bowl (200g)", "portionGrams": 200, "calories": 180, "protein": 24.0, "carbs": 14.0, "fat": 2.8, "fiber": 2.1, "sugar": 3.5, "micronutrients": {"vitaminC_mg": 28, "potassium_mg": 440, "calcium_mg": 34, "iron_mg": 1.0, "vitaminA_mcg": 36, "sodium_mg": 520}},
    {"id": "f101_cheesecake", "name": "Cheesecake", "category": "Dessert", "portion": "1 slice (125g)", "portionGrams": 125, "calories": 401, "protein": 6.9, "carbs": 31.8, "fat": 28.1, "fiber": 0.5, "sugar": 22.0, "micronutrients": {"calcium_mg": 64, "vitaminA_mcg": 185, "potassium_mg": 112, "iron_mg": 0.8, "vitaminC_mg": 1, "sodium_mg": 438}},
    {"id": "f101_cheese_plate", "name": "Cheese Plate", "category": "Dairy", "portion": "1 serving (100g)", "portionGrams": 100, "calories": 385, "protein": 22.0, "carbs": 4.5, "fat": 31.0, "fiber": 0.4, "sugar": 2.5, "micronutrients": {"calcium_mg": 640, "vitaminA_mcg": 240, "potassium_mg": 98, "iron_mg": 0.4, "vitaminC_mg": 0, "sodium_mg": 650}},
    {"id": "f101_chicken_curry", "name": "Chicken Curry", "category": "Protein", "portion": "1 bowl (260g)", "portionGrams": 260, "calories": 345, "protein": 29.0, "carbs": 14.0, "fat": 19.5, "fiber": 3.2, "sugar": 4.5, "micronutrients": {"iron_mg": 2.4, "potassium_mg": 490, "calcium_mg": 52, "vitaminA_mcg": 68, "vitaminC_mg": 12, "sodium_mg": 680}},
    {"id": "f101_chicken_quesadilla", "name": "Chicken Quesadilla", "category": "Prepared Meals", "portion": "1 quesadilla (210g)", "portionGrams": 210, "calories": 529, "protein": 30.0, "carbs": 39.0, "fat": 28.0, "fiber": 3.1, "sugar": 2.8, "micronutrients": {"calcium_mg": 380, "iron_mg": 2.6, "potassium_mg": 340, "vitaminA_mcg": 95, "vitaminC_mg": 4, "sodium_mg": 940}},
    {"id": "f101_chicken_wings", "name": "Chicken Wings", "category": "Protein", "portion": "6 wings (180g)", "portionGrams": 180, "calories": 470, "protein": 38.0, "carbs": 6.0, "fat": 32.0, "fiber": 0.2, "sugar": 2.0, "micronutrients": {"iron_mg": 1.8, "potassium_mg": 290, "calcium_mg": 28, "vitaminA_mcg": 42, "vitaminC_mg": 0, "sodium_mg": 820}},
    {"id": "f101_chocolate_cake", "name": "Chocolate Cake", "category": "Dessert", "portion": "1 slice (120g)", "portionGrams": 120, "calories": 445, "protein": 5.5, "carbs": 62.0, "fat": 20.4, "fiber": 3.2, "sugar": 42.0, "micronutrients": {"calcium_mg": 52, "iron_mg": 2.5, "potassium_mg": 220, "vitaminA_mcg": 32, "vitaminC_mg": 0, "sodium_mg": 380}},
    {"id": "f101_chocolate_mousse", "name": "Chocolate Mousse", "category": "Dessert", "portion": "1 cup (115g)", "portionGrams": 115, "calories": 265, "protein": 4.8, "carbs": 23.0, "fat": 17.5, "fiber": 1.8, "sugar": 18.0, "micronutrients": {"calcium_mg": 105, "iron_mg": 1.6, "potassium_mg": 195, "vitaminA_mcg": 98, "vitaminC_mg": 0, "sodium_mg": 78}},
    {"id": "f101_churros", "name": "Churros", "category": "Dessert", "portion": "2 churros (90g)", "portionGrams": 90, "calories": 356, "protein": 4.2, "carbs": 42.0, "fat": 19.2, "fiber": 1.5, "sugar": 16.0, "micronutrients": {"calcium_mg": 32, "iron_mg": 1.6, "potassium_mg": 68, "vitaminA_mcg": 18, "vitaminC_mg": 0, "sodium_mg": 295}},
    {"id": "f101_clam_chowder", "name": "Clam Chowder", "category": "Prepared Meals", "portion": "1 bowl (245g)", "portionGrams": 245, "calories": 245, "protein": 11.0, "carbs": 20.0, "fat": 13.5, "fiber": 1.6, "sugar": 3.2, "micronutrients": {"calcium_mg": 145, "iron_mg": 2.8, "potassium_mg": 410, "vitaminA_mcg": 62, "vitaminC_mg": 4, "sodium_mg": 860}},
    {"id": "f101_club_sandwich", "name": "Club Sandwich", "category": "Prepared Meals", "portion": "1 sandwich (260g)", "portionGrams": 260, "calories": 530, "protein": 31.0, "carbs": 44.0, "fat": 25.5, "fiber": 3.8, "sugar": 6.5, "micronutrients": {"calcium_mg": 165, "iron_mg": 3.4, "potassium_mg": 460, "vitaminA_mcg": 88, "vitaminC_mg": 10, "sodium_mg": 1120}},
    {"id": "f101_crab_cakes", "name": "Crab Cakes", "category": "Protein", "portion": "2 cakes (160g)", "portionGrams": 160, "calories": 310, "protein": 21.0, "carbs": 16.0, "fat": 18.0, "fiber": 1.0, "sugar": 1.8, "micronutrients": {"calcium_mg": 110, "iron_mg": 1.5, "potassium_mg": 320, "vitaminA_mcg": 44, "vitaminC_mg": 5, "sodium_mg": 690}},
    {"id": "f101_creme_brulee", "name": "Creme Brulee", "category": "Dessert", "portion": "1 ramekin (125g)", "portionGrams": 125, "calories": 340, "protein": 4.5, "carbs": 29.0, "fat": 23.0, "fiber": 0.0, "sugar": 26.0, "micronutrients": {"calcium_mg": 95, "vitaminA_mcg": 210, "potassium_mg": 112, "iron_mg": 0.4, "vitaminC_mg": 0, "sodium_mg": 65}},
    {"id": "f101_croque_madame", "name": "Croque Madame", "category": "Prepared Meals", "portion": "1 sandwich (250g)", "portionGrams": 250, "calories": 610, "protein": 31.0, "carbs": 38.0, "fat": 37.0, "fiber": 2.0, "sugar": 5.5, "micronutrients": {"calcium_mg": 420, "iron_mg": 2.8, "potassium_mg": 310, "vitaminA_mcg": 195, "vitaminC_mg": 1, "sodium_mg": 1180}},
    {"id": "f101_cup_cakes", "name": "Cupcakes", "category": "Dessert", "portion": "1 cupcake (80g)", "portionGrams": 80, "calories": 305, "protein": 3.0, "carbs": 45.0, "fat": 13.0, "fiber": 0.8, "sugar": 32.0, "micronutrients": {"calcium_mg": 32, "iron_mg": 1.1, "potassium_mg": 70, "vitaminA_mcg": 42, "vitaminC_mg": 0, "sodium_mg": 240}},
    {"id": "f101_deviled_eggs", "name": "Deviled Eggs", "category": "Protein", "portion": "3 halves (90g)", "portionGrams": 90, "calories": 185, "protein": 9.5, "carbs": 1.2, "fat": 15.8, "fiber": 0.1, "sugar": 0.8, "micronutrients": {"vitaminA_mcg": 130, "calcium_mg": 38, "iron_mg": 1.2, "potassium_mg": 98, "vitaminC_mg": 0, "sodium_mg": 260}},
    {"id": "f101_donuts", "name": "Donut (Glazed)", "category": "Dessert", "portion": "1 donut (60g)", "portionGrams": 60, "calories": 252, "protein": 3.0, "carbs": 31.0, "fat": 13.2, "fiber": 1.0, "sugar": 14.5, "micronutrients": {"calcium_mg": 25, "iron_mg": 1.2, "potassium_mg": 68, "vitaminA_mcg": 15, "vitaminC_mg": 0, "sodium_mg": 210}},
    {"id": "f101_dumplings", "name": "Dumplings (Steamed)", "category": "Prepared Meals", "portion": "6 pieces (180g)", "portionGrams": 180, "calories": 270, "protein": 13.0, "carbs": 34.0, "fat": 9.0, "fiber": 2.2, "sugar": 2.5, "micronutrients": {"iron_mg": 2.1, "potassium_mg": 215, "calcium_mg": 36, "vitaminA_mcg": 14, "vitaminC_mg": 4, "sodium_mg": 640}},
    {"id": "f101_edamame", "name": "Edamame", "category": "Protein", "portion": "1 cup shelled (155g)", "portionGrams": 155, "calories": 188, "protein": 18.5, "carbs": 13.8, "fat": 8.1, "fiber": 8.1, "sugar": 3.4, "micronutrients": {"iron_mg": 3.5, "calcium_mg": 98, "potassium_mg": 676, "vitaminC_mg": 9.5, "vitaminA_mcg": 23, "sodium_mg": 9}},
    {"id": "f101_eggs_benedict", "name": "Eggs Benedict", "category": "Prepared Meals", "portion": "1 serving (220g)", "portionGrams": 220, "calories": 553, "protein": 24.0, "carbs": 29.0, "fat": 38.0, "fiber": 1.5, "sugar": 3.2, "micronutrients": {"vitaminA_mcg": 240, "calcium_mg": 115, "iron_mg": 2.9, "potassium_mg": 270, "vitaminC_mg": 1, "sodium_mg": 920}},
    {"id": "f101_escargots", "name": "Escargots", "category": "Protein", "portion": "6 pieces (100g)", "portionGrams": 100, "calories": 215, "protein": 14.0, "carbs": 2.0, "fat": 16.5, "fiber": 0.0, "sugar": 0.2, "micronutrients": {"iron_mg": 3.1, "potassium_mg": 310, "calcium_mg": 22, "vitaminA_mcg": 95, "vitaminC_mg": 2, "sodium_mg": 320}},
    {"id": "f101_falafel", "name": "Falafel", "category": "Protein", "portion": "4 patties (120g)", "portionGrams": 120, "calories": 333, "protein": 13.3, "carbs": 31.8, "fat": 17.8, "fiber": 5.5, "sugar": 2.2, "micronutrients": {"iron_mg": 3.4, "calcium_mg": 54, "potassium_mg": 320, "vitaminA_mcg": 18, "vitaminC_mg": 3, "sodium_mg": 490}},
    {"id": "f101_filet_mignon", "name": "Filet Mignon (Steak)", "category": "Protein", "portion": "170g cooked", "portionGrams": 170, "calories": 380, "protein": 44.0, "carbs": 0.0, "fat": 22.0, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"iron_mg": 4.2, "potassium_mg": 520, "calcium_mg": 16, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 92}},
    {"id": "f101_fish_and_chips", "name": "Fish and Chips", "category": "Prepared Meals", "portion": "1 serving (320g)", "portionGrams": 320, "calories": 685, "protein": 28.0, "carbs": 68.0, "fat": 33.0, "fiber": 5.0, "sugar": 2.0, "micronutrients": {"potassium_mg": 780, "iron_mg": 2.4, "calcium_mg": 45, "vitaminA_mcg": 16, "vitaminC_mg": 12, "sodium_mg": 890}},
    {"id": "f101_foie_gras", "name": "Foie Gras", "category": "Protein", "portion": "1 serving (75g)", "portionGrams": 75, "calories": 347, "protein": 8.6, "carbs": 3.5, "fat": 32.8, "fiber": 0.0, "sugar": 0.5, "micronutrients": {"vitaminA_mcg": 750, "iron_mg": 4.2, "potassium_mg": 115, "calcium_mg": 10, "vitaminC_mg": 1, "sodium_mg": 520}},
    {"id": "f101_french_fries", "name": "French Fries", "category": "Snack", "portion": "1 medium serving (117g)", "portionGrams": 117, "calories": 365, "protein": 4.0, "carbs": 48.0, "fat": 17.0, "fiber": 4.4, "sugar": 0.4, "micronutrients": {"potassium_mg": 677, "vitaminC_mg": 5.5, "calcium_mg": 21, "iron_mg": 1.0, "vitaminA_mcg": 0, "sodium_mg": 246}},
    {"id": "f101_french_onion_soup", "name": "French Onion Soup", "category": "Prepared Meals", "portion": "1 bowl (300g)", "portionGrams": 300, "calories": 285, "protein": 13.0, "carbs": 24.0, "fat": 15.0, "fiber": 2.4, "sugar": 6.5, "micronutrients": {"calcium_mg": 245, "iron_mg": 1.2, "potassium_mg": 290, "vitaminA_mcg": 88, "vitaminC_mg": 5, "sodium_mg": 980}},
    {"id": "f101_french_toast", "name": "French Toast", "category": "Bakery", "portion": "2 slices (135g)", "portionGrams": 135, "calories": 310, "protein": 10.5, "carbs": 39.0, "fat": 12.0, "fiber": 2.0, "sugar": 11.5, "micronutrients": {"calcium_mg": 135, "iron_mg": 2.2, "potassium_mg": 180, "vitaminA_mcg": 90, "vitaminC_mg": 0, "sodium_mg": 420}},
    {"id": "f101_fried_calamari", "name": "Fried Calamari", "category": "Protein", "portion": "1 serving (150g)", "portionGrams": 150, "calories": 350, "protein": 22.0, "carbs": 24.0, "fat": 18.0, "fiber": 1.2, "sugar": 0.8, "micronutrients": {"calcium_mg": 48, "iron_mg": 1.4, "potassium_mg": 265, "vitaminA_mcg": 18, "vitaminC_mg": 4, "sodium_mg": 610}},
    {"id": "f101_fried_rice", "name": "Fried Rice", "category": "Grain", "portion": "1 bowl (250g)", "portionGrams": 250, "calories": 410, "protein": 12.0, "carbs": 56.0, "fat": 15.0, "fiber": 2.8, "sugar": 3.2, "micronutrients": {"iron_mg": 2.2, "potassium_mg": 240, "calcium_mg": 42, "vitaminA_mcg": 95, "vitaminC_mg": 6, "sodium_mg": 780}},
    {"id": "f101_frozen_yogurt", "name": "Frozen Yogurt", "category": "Dessert", "portion": "1 cup (145g)", "portionGrams": 145, "calories": 221, "protein": 5.8, "carbs": 38.0, "fat": 5.5, "fiber": 0.0, "sugar": 34.0, "micronutrients": {"calcium_mg": 210, "potassium_mg": 255, "vitaminA_mcg": 35, "vitaminC_mg": 1, "iron_mg": 0.3, "sodium_mg": 95}},
    {"id": "f101_garlic_bread", "name": "Garlic Bread", "category": "Bakery", "portion": "2 slices (90g)", "portionGrams": 90, "calories": 290, "protein": 7.0, "carbs": 34.0, "fat": 14.0, "fiber": 2.0, "sugar": 2.8, "micronutrients": {"calcium_mg": 68, "iron_mg": 2.2, "potassium_mg": 115, "vitaminA_mcg": 72, "vitaminC_mg": 1, "sodium_mg": 410}},
    {"id": "f101_gnocchi", "name": "Gnocchi", "category": "Grain", "portion": "1 cup (200g)", "portionGrams": 200, "calories": 310, "protein": 8.0, "carbs": 56.0, "fat": 6.0, "fiber": 3.0, "sugar": 3.5, "micronutrients": {"calcium_mg": 45, "iron_mg": 1.6, "potassium_mg": 320, "vitaminA_mcg": 32, "vitaminC_mg": 5, "sodium_mg": 540}},
    {"id": "f101_greek_salad", "name": "Greek Salad", "category": "Vegetable", "portion": "1 bowl (220g)", "portionGrams": 220, "calories": 215, "protein": 6.8, "carbs": 12.0, "fat": 16.0, "fiber": 3.2, "sugar": 5.5, "micronutrients": {"vitaminC_mg": 36, "vitaminA_mcg": 110, "calcium_mg": 195, "iron_mg": 1.2, "potassium_mg": 420, "sodium_mg": 580}},
    {"id": "f101_grilled_cheese_sandwich", "name": "Grilled Cheese Sandwich", "category": "Prepared Meals", "portion": "1 sandwich (150g)", "portionGrams": 150, "calories": 440, "protein": 16.0, "carbs": 34.0, "fat": 27.0, "fiber": 2.2, "sugar": 4.2, "micronutrients": {"calcium_mg": 395, "iron_mg": 2.1, "potassium_mg": 145, "vitaminA_mcg": 185, "vitaminC_mg": 0, "sodium_mg": 780}},
    {"id": "f101_grilled_salmon", "name": "Grilled Salmon", "category": "Protein", "portion": "150g fillet", "portionGrams": 150, "calories": 312, "protein": 34.0, "carbs": 0.0, "fat": 18.0, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"potassium_mg": 580, "calcium_mg": 18, "iron_mg": 0.9, "vitaminA_mcg": 60, "vitaminC_mg": 4, "sodium_mg": 90}},
    {"id": "f101_guacamole", "name": "Guacamole", "category": "Fat/Oil", "portion": "1/2 cup (115g)", "portionGrams": 115, "calories": 182, "protein": 2.3, "carbs": 9.8, "fat": 16.5, "fiber": 7.5, "sugar": 1.2, "micronutrients": {"potassium_mg": 520, "vitaminC_mg": 12, "calcium_mg": 18, "iron_mg": 0.7, "vitaminA_mcg": 18, "sodium_mg": 265}},
    {"id": "f101_gyoza", "name": "Gyoza", "category": "Prepared Meals", "portion": "6 pieces (160g)", "portionGrams": 160, "calories": 285, "protein": 12.0, "carbs": 32.0, "fat": 12.0, "fiber": 2.0, "sugar": 2.4, "micronutrients": {"iron_mg": 1.9, "potassium_mg": 210, "calcium_mg": 32, "vitaminA_mcg": 16, "vitaminC_mg": 4, "sodium_mg": 620}},
    {"id": "f101_hamburger", "name": "Hamburger", "category": "Prepared Meals", "portion": "1 burger (220g)", "portionGrams": 220, "calories": 540, "protein": 27.0, "carbs": 42.0, "fat": 29.0, "fiber": 2.8, "sugar": 8.0, "micronutrients": {"iron_mg": 4.2, "calcium_mg": 180, "potassium_mg": 420, "vitaminA_mcg": 55, "vitaminC_mg": 3, "sodium_mg": 960}},
    {"id": "f101_hot_and_sour_soup", "name": "Hot and Sour Soup", "category": "Prepared Meals", "portion": "1 bowl (250g)", "portionGrams": 250, "calories": 115, "protein": 8.2, "carbs": 12.0, "fat": 3.8, "fiber": 1.5, "sugar": 2.5, "micronutrients": {"iron_mg": 1.4, "potassium_mg": 195, "calcium_mg": 48, "vitaminA_mcg": 34, "vitaminC_mg": 4, "sodium_mg": 980}},
    {"id": "f101_hot_dog", "name": "Hot Dog", "category": "Prepared Meals", "portion": "1 hot dog (115g)", "portionGrams": 115, "calories": 290, "protein": 11.0, "carbs": 24.0, "fat": 17.0, "fiber": 1.1, "sugar": 4.5, "micronutrients": {"iron_mg": 1.8, "calcium_mg": 48, "potassium_mg": 165, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 780}},
    {"id": "f101_huevos_rancheros", "name": "Huevos Rancheros", "category": "Prepared Meals", "portion": "1 plate (280g)", "portionGrams": 280, "calories": 425, "protein": 19.0, "carbs": 36.0, "fat": 23.0, "fiber": 6.5, "sugar": 4.2, "micronutrients": {"vitaminA_mcg": 165, "vitaminC_mg": 18, "calcium_mg": 185, "iron_mg": 3.2, "potassium_mg": 560, "sodium_mg": 740}},
    {"id": "f101_hummus", "name": "Hummus", "category": "Snack", "portion": "1/2 cup (120g)", "portionGrams": 120, "calories": 200, "protein": 9.5, "carbs": 17.0, "fat": 11.5, "fiber": 7.2, "sugar": 0.8, "micronutrients": {"iron_mg": 2.9, "calcium_mg": 46, "potassium_mg": 274, "vitaminA_mcg": 2, "vitaminC_mg": 2, "sodium_mg": 455}},
    {"id": "f101_ice_cream", "name": "Ice Cream", "category": "Dessert", "portion": "1 cup (132g)", "portionGrams": 132, "calories": 273, "protein": 4.6, "carbs": 31.2, "fat": 14.5, "fiber": 0.9, "sugar": 28.0, "micronutrients": {"calcium_mg": 169, "vitaminA_mcg": 156, "potassium_mg": 263, "iron_mg": 0.1, "vitaminC_mg": 0.8, "sodium_mg": 106}},
    {"id": "f101_lasagna", "name": "Lasagna", "category": "Prepared Meals", "portion": "1 piece (250g)", "portionGrams": 250, "calories": 385, "protein": 22.0, "carbs": 34.0, "fat": 18.0, "fiber": 3.0, "sugar": 7.0, "micronutrients": {"calcium_mg": 295, "iron_mg": 2.6, "potassium_mg": 440, "vitaminA_mcg": 135, "vitaminC_mg": 8, "sodium_mg": 780}},
    {"id": "f101_lobster_bisque", "name": "Lobster Bisque", "category": "Prepared Meals", "portion": "1 bowl (240g)", "portionGrams": 240, "calories": 275, "protein": 11.0, "carbs": 14.0, "fat": 19.5, "fiber": 0.6, "sugar": 3.5, "micronutrients": {"calcium_mg": 110, "vitaminA_mcg": 132, "potassium_mg": 240, "iron_mg": 0.6, "vitaminC_mg": 2, "sodium_mg": 860}},
    {"id": "f101_lobster_roll_sandwich", "name": "Lobster Roll Sandwich", "category": "Prepared Meals", "portion": "1 roll (200g)", "portionGrams": 200, "calories": 430, "protein": 24.0, "carbs": 33.0, "fat": 22.0, "fiber": 1.6, "sugar": 3.8, "micronutrients": {"calcium_mg": 115, "iron_mg": 1.8, "potassium_mg": 310, "vitaminA_mcg": 62, "vitaminC_mg": 2, "sodium_mg": 760}},
    {"id": "f101_macaroni_and_cheese", "name": "Macaroni and Cheese", "category": "Prepared Meals", "portion": "1 cup (200g)", "portionGrams": 200, "calories": 376, "protein": 14.5, "carbs": 40.0, "fat": 17.5, "fiber": 1.8, "sugar": 4.8, "micronutrients": {"calcium_mg": 298, "iron_mg": 1.5, "potassium_mg": 215, "vitaminA_mcg": 120, "vitaminC_mg": 0, "sodium_mg": 720}},
    {"id": "f101_macarons", "name": "Macarons", "category": "Dessert", "portion": "3 pieces (54g)", "portionGrams": 54, "calories": 216, "protein": 3.6, "carbs": 30.0, "fat": 9.3, "fiber": 1.5, "sugar": 26.0, "micronutrients": {"calcium_mg": 34, "iron_mg": 0.6, "potassium_mg": 98, "vitaminA_mcg": 24, "vitaminC_mg": 0, "sodium_mg": 45}},
    {"id": "f101_miso_soup", "name": "Miso Soup", "category": "Prepared Meals", "portion": "1 bowl (240g)", "portionGrams": 240, "calories": 72, "protein": 5.5, "carbs": 7.2, "fat": 2.4, "fiber": 1.4, "sugar": 1.6, "micronutrients": {"calcium_mg": 46, "iron_mg": 1.0, "potassium_mg": 165, "vitaminA_mcg": 18, "vitaminC_mg": 1, "sodium_mg": 920}},
    {"id": "f101_mussels", "name": "Steamed Mussels", "category": "Protein", "portion": "1 bowl (200g)", "portionGrams": 200, "calories": 215, "protein": 28.0, "carbs": 8.0, "fat": 7.5, "fiber": 0.0, "sugar": 0.5, "micronutrients": {"iron_mg": 7.2, "potassium_mg": 480, "calcium_mg": 52, "vitaminA_mcg": 88, "vitaminC_mg": 12, "sodium_mg": 620}},
    {"id": "f101_nachos", "name": "Nachos", "category": "Snack", "portion": "1 plate (220g)", "portionGrams": 220, "calories": 580, "protein": 19.0, "carbs": 56.0, "fat": 31.0, "fiber": 6.5, "sugar": 4.2, "micronutrients": {"calcium_mg": 360, "iron_mg": 2.6, "potassium_mg": 480, "vitaminA_mcg": 120, "vitaminC_mg": 10, "sodium_mg": 1020}},
    {"id": "f101_omelette", "name": "Omelette", "category": "Protein", "portion": "1 omelette (150g)", "portionGrams": 150, "calories": 238, "protein": 16.5, "carbs": 2.5, "fat": 18.0, "fiber": 0.5, "sugar": 1.4, "micronutrients": {"vitaminA_mcg": 215, "calcium_mg": 95, "iron_mg": 2.0, "potassium_mg": 210, "vitaminC_mg": 4, "sodium_mg": 320}},
    {"id": "f101_onion_rings", "name": "Onion Rings", "category": "Snack", "portion": "1 serving (115g)", "portionGrams": 115, "calories": 380, "protein": 4.8, "carbs": 44.0, "fat": 20.5, "fiber": 2.5, "sugar": 5.2, "micronutrients": {"calcium_mg": 45, "iron_mg": 1.4, "potassium_mg": 155, "vitaminA_mcg": 10, "vitaminC_mg": 2, "sodium_mg": 490}},
    {"id": "f101_oysters", "name": "Oysters", "category": "Protein", "portion": "6 oysters (120g)", "portionGrams": 120, "calories": 102, "protein": 11.4, "carbs": 5.6, "fat": 3.0, "fiber": 0.0, "sugar": 0.5, "micronutrients": {"iron_mg": 6.8, "calcium_mg": 54, "potassium_mg": 225, "vitaminA_mcg": 86, "vitaminC_mg": 4, "sodium_mg": 265}},
    {"id": "f101_pad_thai", "name": "Pad Thai", "category": "Prepared Meals", "portion": "1 plate (320g)", "portionGrams": 320, "calories": 485, "protein": 20.0, "carbs": 62.0, "fat": 17.5, "fiber": 4.0, "sugar": 11.5, "micronutrients": {"iron_mg": 2.8, "calcium_mg": 78, "potassium_mg": 340, "vitaminA_mcg": 32, "vitaminC_mg": 8, "sodium_mg": 980}},
    {"id": "f101_paella", "name": "Paella", "category": "Prepared Meals", "portion": "1 plate (320g)", "portionGrams": 320, "calories": 470, "protein": 26.0, "carbs": 58.0, "fat": 14.0, "fiber": 3.2, "sugar": 3.5, "micronutrients": {"iron_mg": 3.4, "potassium_mg": 460, "calcium_mg": 62, "vitaminA_mcg": 55, "vitaminC_mg": 18, "sodium_mg": 780}},
    {"id": "f101_pancakes", "name": "Pancakes", "category": "Bakery", "portion": "2 pancakes (150g)", "portionGrams": 150, "calories": 340, "protein": 9.2, "carbs": 52.0, "fat": 10.5, "fiber": 1.8, "sugar": 12.0, "micronutrients": {"calcium_mg": 210, "iron_mg": 2.4, "potassium_mg": 190, "vitaminA_mcg": 55, "vitaminC_mg": 0, "sodium_mg": 610}},
    {"id": "f101_panna_cotta", "name": "Panna Cotta", "category": "Dessert", "portion": "1 serving (125g)", "portionGrams": 125, "calories": 285, "protein": 4.0, "carbs": 24.0, "fat": 19.5, "fiber": 0.2, "sugar": 21.0, "micronutrients": {"calcium_mg": 95, "vitaminA_mcg": 168, "potassium_mg": 105, "iron_mg": 0.1, "vitaminC_mg": 1, "sodium_mg": 45}},
    {"id": "f101_peking_duck", "name": "Peking Duck", "category": "Protein", "portion": "1 serving (180g)", "portionGrams": 180, "calories": 430, "protein": 31.0, "carbs": 14.0, "fat": 27.5, "fiber": 0.8, "sugar": 8.0, "micronutrients": {"iron_mg": 3.8, "potassium_mg": 360, "calcium_mg": 24, "vitaminA_mcg": 62, "vitaminC_mg": 2, "sodium_mg": 680}},
    {"id": "f101_pho", "name": "Pho", "category": "Prepared Meals", "portion": "1 large bowl (450g)", "portionGrams": 450, "calories": 385, "protein": 26.0, "carbs": 52.0, "fat": 7.5, "fiber": 2.5, "sugar": 4.2, "micronutrients": {"iron_mg": 3.2, "potassium_mg": 480, "calcium_mg": 48, "vitaminA_mcg": 28, "vitaminC_mg": 12, "sodium_mg": 1280}},
    {"id": "f101_pizza", "name": "Pizza (Cheese / Pepperoni)", "category": "Prepared Meals", "portion": "1 slice (107g)", "portionGrams": 107, "calories": 285, "protein": 12.2, "carbs": 35.6, "fat": 10.4, "fiber": 2.3, "sugar": 3.8, "micronutrients": {"calcium_mg": 210, "iron_mg": 2.5, "potassium_mg": 180, "vitaminA_mcg": 90, "vitaminC_mg": 1.5, "sodium_mg": 640}, "aliases": ["pizza", "cheese pizza", "pepperoni pizza", "margherita pizza"]},
    {"id": "f101_pork_chop", "name": "Pork Chop (Grilled)", "category": "Protein", "portion": "160g cooked", "portionGrams": 160, "calories": 325, "protein": 41.0, "carbs": 0.0, "fat": 16.5, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"potassium_mg": 560, "iron_mg": 1.3, "calcium_mg": 26, "vitaminA_mcg": 4, "vitaminC_mg": 0, "sodium_mg": 98}},
    {"id": "f101_poutine", "name": "Poutine", "category": "Prepared Meals", "portion": "1 bowl (280g)", "portionGrams": 280, "calories": 645, "protein": 19.0, "carbs": 66.0, "fat": 34.0, "fiber": 5.2, "sugar": 2.5, "micronutrients": {"calcium_mg": 310, "potassium_mg": 780, "iron_mg": 1.8, "vitaminA_mcg": 78, "vitaminC_mg": 6, "sodium_mg": 1120}},
    {"id": "f101_prime_rib", "name": "Prime Rib", "category": "Protein", "portion": "180g cooked", "portionGrams": 180, "calories": 485, "protein": 41.0, "carbs": 0.0, "fat": 34.5, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"iron_mg": 4.0, "potassium_mg": 495, "calcium_mg": 18, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 115}},
    {"id": "f101_pulled_pork_sandwich", "name": "Pulled Pork Sandwich", "category": "Prepared Meals", "portion": "1 sandwich (230g)", "portionGrams": 230, "calories": 510, "protein": 28.0, "carbs": 48.0, "fat": 22.0, "fiber": 2.5, "sugar": 16.0, "micronutrients": {"iron_mg": 2.9, "potassium_mg": 420, "calcium_mg": 85, "vitaminA_mcg": 24, "vitaminC_mg": 3, "sodium_mg": 940}},
    {"id": "f101_ramen", "name": "Ramen", "category": "Prepared Meals", "portion": "1 bowl (420g)", "portionGrams": 420, "calories": 495, "protein": 22.0, "carbs": 62.0, "fat": 17.0, "fiber": 3.5, "sugar": 4.5, "micronutrients": {"iron_mg": 3.1, "potassium_mg": 390, "calcium_mg": 68, "vitaminA_mcg": 75, "vitaminC_mg": 5, "sodium_mg": 1480}},
    {"id": "f101_ravioli", "name": "Ravioli", "category": "Grain", "portion": "1 cup (240g)", "portionGrams": 240, "calories": 340, "protein": 15.0, "carbs": 42.0, "fat": 12.5, "fiber": 3.2, "sugar": 6.0, "micronutrients": {"calcium_mg": 185, "iron_mg": 2.4, "potassium_mg": 340, "vitaminA_mcg": 88, "vitaminC_mg": 8, "sodium_mg": 680}},
    {"id": "f101_red_velvet_cake", "name": "Red Velvet Cake", "category": "Dessert", "portion": "1 slice (120g)", "portionGrams": 120, "calories": 430, "protein": 4.6, "carbs": 58.0, "fat": 20.0, "fiber": 1.2, "sugar": 39.0, "micronutrients": {"calcium_mg": 48, "iron_mg": 1.5, "potassium_mg": 115, "vitaminA_mcg": 112, "vitaminC_mg": 0, "sodium_mg": 350}},
    {"id": "f101_risotto", "name": "Risotto", "category": "Grain", "portion": "1 cup (220g)", "portionGrams": 220, "calories": 365, "protein": 9.5, "carbs": 48.0, "fat": 14.5, "fiber": 1.8, "sugar": 2.2, "micronutrients": {"calcium_mg": 145, "iron_mg": 1.4, "potassium_mg": 195, "vitaminA_mcg": 95, "vitaminC_mg": 3, "sodium_mg": 620}},
    {"id": "f101_samosa", "name": "Samosa", "category": "Snack", "portion": "2 samosas (140g)", "portionGrams": 140, "calories": 370, "protein": 7.0, "carbs": 44.0, "fat": 19.0, "fiber": 4.5, "sugar": 2.8, "micronutrients": {"iron_mg": 2.2, "potassium_mg": 340, "calcium_mg": 28, "vitaminA_mcg": 24, "vitaminC_mg": 8, "sodium_mg": 520}},
    {"id": "f101_sashimi", "name": "Sashimi", "category": "Protein", "portion": "1 serving (140g)", "portionGrams": 140, "calories": 195, "protein": 29.0, "carbs": 0.5, "fat": 8.0, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"potassium_mg": 510, "vitaminA_mcg": 48, "calcium_mg": 16, "iron_mg": 0.9, "vitaminC_mg": 1, "sodium_mg": 72}},
    {"id": "f101_scallops", "name": "Seared Scallops", "category": "Protein", "portion": "150g cooked", "portionGrams": 150, "calories": 185, "protein": 31.0, "carbs": 8.0, "fat": 2.5, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"potassium_mg": 470, "calcium_mg": 18, "iron_mg": 0.9, "vitaminA_mcg": 6, "vitaminC_mg": 0, "sodium_mg": 620}},
    {"id": "f101_seaweed_salad", "name": "Seaweed Salad", "category": "Vegetable", "portion": "1 cup (120g)", "portionGrams": 120, "calories": 95, "protein": 2.6, "carbs": 12.0, "fat": 4.2, "fiber": 2.5, "sugar": 5.5, "micronutrients": {"calcium_mg": 88, "iron_mg": 1.8, "potassium_mg": 180, "vitaminA_mcg": 110, "vitaminC_mg": 6, "sodium_mg": 580}},
    {"id": "f101_shrimp_and_grits", "name": "Shrimp and Grits", "category": "Prepared Meals", "portion": "1 bowl (280g)", "portionGrams": 280, "calories": 430, "protein": 24.0, "carbs": 38.0, "fat": 20.0, "fiber": 2.0, "sugar": 2.5, "micronutrients": {"calcium_mg": 185, "iron_mg": 2.4, "potassium_mg": 320, "vitaminA_mcg": 115, "vitaminC_mg": 4, "sodium_mg": 890}},
    {"id": "f101_spaghetti_bolognese", "name": "Spaghetti Bolognese", "category": "Grain", "portion": "1 plate (320g)", "portionGrams": 320, "calories": 460, "protein": 24.0, "carbs": 56.0, "fat": 15.0, "fiber": 4.8, "sugar": 8.0, "micronutrients": {"iron_mg": 3.8, "potassium_mg": 540, "calcium_mg": 68, "vitaminA_mcg": 72, "vitaminC_mg": 14, "sodium_mg": 690}},
    {"id": "f101_spaghetti_carbonara", "name": "Spaghetti Carbonara", "category": "Grain", "portion": "1 plate (290g)", "portionGrams": 290, "calories": 560, "protein": 22.0, "carbs": 54.0, "fat": 28.0, "fiber": 2.5, "sugar": 3.2, "micronutrients": {"calcium_mg": 220, "iron_mg": 2.6, "potassium_mg": 265, "vitaminA_mcg": 115, "vitaminC_mg": 0, "sodium_mg": 820}},
    {"id": "f101_spring_rolls", "name": "Spring Rolls", "category": "Snack", "portion": "3 rolls (150g)", "portionGrams": 150, "calories": 265, "protein": 7.0, "carbs": 32.0, "fat": 12.0, "fiber": 3.2, "sugar": 4.5, "micronutrients": {"vitaminA_mcg": 95, "vitaminC_mg": 12, "calcium_mg": 38, "iron_mg": 1.6, "potassium_mg": 210, "sodium_mg": 520}},
    {"id": "f101_steak", "name": "Grilled Steak", "category": "Protein", "portion": "180g cooked", "portionGrams": 180, "calories": 415, "protein": 46.0, "carbs": 0.0, "fat": 24.5, "fiber": 0.0, "sugar": 0.0, "micronutrients": {"iron_mg": 4.6, "potassium_mg": 560, "calcium_mg": 22, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 105}},
    {"id": "f101_strawberry_shortcake", "name": "Strawberry Shortcake", "category": "Dessert", "portion": "1 slice (150g)", "portionGrams": 150, "calories": 345, "protein": 4.2, "carbs": 48.0, "fat": 15.0, "fiber": 1.8, "sugar": 29.0, "micronutrients": {"vitaminC_mg": 28, "calcium_mg": 82, "iron_mg": 1.2, "potassium_mg": 145, "vitaminA_mcg": 72, "sodium_mg": 290}},
    {"id": "f101_sushi", "name": "Sushi Rolls", "category": "Prepared Meals", "portion": "6 pieces (180g)", "portionGrams": 180, "calories": 285, "protein": 11.5, "carbs": 44.0, "fat": 6.5, "fiber": 2.4, "sugar": 5.5, "micronutrients": {"potassium_mg": 240, "iron_mg": 1.4, "calcium_mg": 28, "vitaminA_mcg": 34, "vitaminC_mg": 4, "sodium_mg": 620}},
    {"id": "f101_tacos", "name": "Tacos", "category": "Prepared Meals", "portion": "2 tacos (210g)", "portionGrams": 210, "calories": 430, "protein": 22.0, "carbs": 36.0, "fat": 22.0, "fiber": 5.2, "sugar": 3.5, "micronutrients": {"calcium_mg": 195, "iron_mg": 3.2, "potassium_mg": 410, "vitaminA_mcg": 78, "vitaminC_mg": 8, "sodium_mg": 760}},
    {"id": "f101_takoyaki", "name": "Takoyaki", "category": "Snack", "portion": "6 pieces (150g)", "portionGrams": 150, "calories": 280, "protein": 11.0, "carbs": 32.0, "fat": 12.0, "fiber": 1.4, "sugar": 4.2, "micronutrients": {"calcium_mg": 52, "iron_mg": 1.8, "potassium_mg": 195, "vitaminA_mcg": 28, "vitaminC_mg": 2, "sodium_mg": 690}},
    {"id": "f101_tiramisu", "name": "Tiramisu", "category": "Dessert", "portion": "1 slice (120g)", "portionGrams": 120, "calories": 355, "protein": 6.2, "carbs": 34.0, "fat": 21.5, "fiber": 0.8, "sugar": 22.0, "micronutrients": {"calcium_mg": 88, "iron_mg": 1.2, "potassium_mg": 140, "vitaminA_mcg": 162, "vitaminC_mg": 0, "sodium_mg": 98}},
    {"id": "f101_tuna_tartare", "name": "Tuna Tartare", "category": "Protein", "portion": "1 serving (140g)", "portionGrams": 140, "calories": 210, "protein": 28.0, "carbs": 4.0, "fat": 9.0, "fiber": 1.2, "sugar": 1.5, "micronutrients": {"potassium_mg": 460, "iron_mg": 1.4, "calcium_mg": 18, "vitaminA_mcg": 24, "vitaminC_mg": 3, "sodium_mg": 380}},
    {"id": "f101_waffles", "name": "Waffles", "category": "Bakery", "portion": "2 waffles (140g)", "portionGrams": 140, "calories": 395, "protein": 10.5, "carbs": 48.0, "fat": 18.0, "fiber": 2.0, "sugar": 10.5, "micronutrients": {"calcium_mg": 215, "iron_mg": 2.8, "potassium_mg": 195, "vitaminA_mcg": 76, "vitaminC_mg": 0, "sodium_mg": 680}},

    # ==================== BEVERAGES & BAKERY EXTRAS ====================
    {
        "id": "food_coffee",
        "name": "Espresso / Black Coffee",
        "category": "Beverage",
        "portion": "1 cup (240ml)",
        "portionGrams": 240,
        "calories": 5,
        "protein": 0.3,
        "carbs": 0.0,
        "fat": 0.0,
        "fiber": 0.0,
        "sugar": 0.0,
        "micronutrients": {"potassium_mg": 116, "calcium_mg": 5, "iron_mg": 0.0, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 5},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Keto Friendly", "Sugar Free"],
        "aliases": ["coffee", "espresso", "americano", "black coffee"],
    },
    {
        "id": "food_orange_juice",
        "name": "Fresh Orange Juice",
        "category": "Beverage",
        "portion": "1 glass (240ml)",
        "portionGrams": 240,
        "calories": 112,
        "protein": 1.7,
        "carbs": 25.8,
        "fat": 0.5,
        "fiber": 0.5,
        "sugar": 20.8,
        "micronutrients": {"vitaminC_mg": 124, "potassium_mg": 496, "calcium_mg": 27, "iron_mg": 0.5, "vitaminA_mcg": 25, "sodium_mg": 2},
        "dietary": ["Vegan", "Vegetarian", "Vitamin C Rich", "Gluten-Free"],
        "aliases": ["orange juice", "oj", "juice"],
    },
    {
        "id": "food_bagel",
        "name": "Plain Bagel",
        "category": "Bakery",
        "portion": "1 bagel (105g)",
        "portionGrams": 105,
        "calories": 277,
        "protein": 11.0,
        "carbs": 55.0,
        "fat": 1.5,
        "fiber": 2.4,
        "sugar": 5.3,
        "micronutrients": {"iron_mg": 3.8, "calcium_mg": 20, "potassium_mg": 108, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 461},
        "dietary": ["Vegan", "Vegetarian", "Low Fat"],
        "aliases": ["bagel", "bread", "toast", "bun"],
    },
    {
        "id": "food_croissant",
        "name": "Butter Croissant",
        "category": "Bakery",
        "portion": "1 croissant (67g)",
        "portionGrams": 67,
        "calories": 272,
        "protein": 5.5,
        "carbs": 31.0,
        "fat": 14.0,
        "fiber": 1.7,
        "sugar": 7.5,
        "micronutrients": {"calcium_mg": 25, "iron_mg": 1.4, "potassium_mg": 79, "vitaminA_mcg": 138, "vitaminC_mg": 0, "sodium_mg": 284},
        "dietary": ["Vegetarian"],
        "aliases": ["croissant"],
    },
    {
        "id": "food_pretzel",
        "name": "Soft Pretzel",
        "category": "Snack",
        "portion": "1 pretzel (115g)",
        "portionGrams": 115,
        "calories": 389,
        "protein": 10.2,
        "carbs": 80.0,
        "fat": 3.1,
        "fiber": 2.9,
        "sugar": 2.5,
        "micronutrients": {"iron_mg": 4.2, "calcium_mg": 24, "potassium_mg": 145, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 1420},
        "dietary": ["Vegan", "Vegetarian", "Low Fat"],
        "aliases": ["pretzel"],
    },
    {
        "id": "food_burrito",
        "name": "Chicken Burrito",
        "category": "Prepared Meals",
        "portion": "1 burrito (280g)",
        "portionGrams": 280,
        "calories": 565,
        "protein": 29.0,
        "carbs": 62.0,
        "fat": 22.0,
        "fiber": 7.5,
        "sugar": 4.0,
        "micronutrients": {"calcium_mg": 230, "iron_mg": 3.8, "potassium_mg": 520, "vitaminA_mcg": 85, "vitaminC_mg": 10, "sodium_mg": 1080},
        "dietary": ["High Protein"],
        "aliases": ["burrito", "wrap", "shawarma"],
    },
    {
        "id": "food_carbonara",
        "name": "Pasta / Spaghetti",
        "category": "Grain",
        "portion": "1 cup cooked (140g)",
        "portionGrams": 140,
        "calories": 221,
        "protein": 8.1,
        "carbs": 43.2,
        "fat": 1.3,
        "fiber": 2.5,
        "sugar": 0.8,
        "micronutrients": {"iron_mg": 1.8, "potassium_mg": 62, "calcium_mg": 10, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 1},
        "dietary": ["Vegan", "Vegetarian", "Low Fat"],
        "aliases": ["pasta", "spaghetti", "noodles", "macaroni"],
    },
    {
        "id": "food_mashed_potato",
        "name": "Mashed Potatoes",
        "category": "Vegetable",
        "portion": "1 cup (210g)",
        "portionGrams": 210,
        "calories": 214,
        "protein": 4.0,
        "carbs": 35.0,
        "fat": 7.0,
        "fiber": 3.2,
        "sugar": 3.0,
        "micronutrients": {"potassium_mg": 620, "vitaminC_mg": 13, "calcium_mg": 52, "iron_mg": 0.6, "vitaminA_mcg": 48, "sodium_mg": 560},
        "dietary": ["Vegetarian", "Gluten-Free"],
        "aliases": ["mashed potato", "mashed potatoes"],
    },
    {
        "id": "food_soup",
        "name": "Vegetable Soup",
        "category": "Prepared Meals",
        "portion": "1 bowl (245g)",
        "portionGrams": 245,
        "calories": 145,
        "protein": 4.5,
        "carbs": 21.0,
        "fat": 4.5,
        "fiber": 4.2,
        "sugar": 6.5,
        "micronutrients": {"vitaminA_mcg": 240, "vitaminC_mg": 14, "potassium_mg": 410, "calcium_mg": 48, "iron_mg": 1.6, "sodium_mg": 640},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "Gluten-Free"],
        "aliases": ["soup", "vegetable soup", "tomato soup", "consomme"],
    },
    {
        "id": "food_salad",
        "name": "Mixed Garden Salad",
        "category": "Vegetable",
        "portion": "1 bowl (180g)",
        "portionGrams": 180,
        "calories": 95,
        "protein": 3.2,
        "carbs": 12.0,
        "fat": 4.2,
        "fiber": 3.8,
        "sugar": 4.5,
        "micronutrients": {"vitaminA_mcg": 310, "vitaminC_mg": 28, "calcium_mg": 58, "iron_mg": 1.4, "potassium_mg": 420, "sodium_mg": 180},
        "dietary": ["Vegan", "Vegetarian", "Low Calorie", "High Fiber", "Gluten-Free"],
        "aliases": ["salad", "garden salad", "green salad"],
    },
    {
        "id": "food_tofu",
        "name": "Firm Tofu",
        "category": "Protein",
        "portion": "150g",
        "portionGrams": 150,
        "calories": 126,
        "protein": 15.0,
        "carbs": 2.8,
        "fat": 7.2,
        "fiber": 1.5,
        "sugar": 0.9,
        "micronutrients": {"calcium_mg": 525, "iron_mg": 2.9, "potassium_mg": 225, "vitaminA_mcg": 0, "vitaminC_mg": 0, "sodium_mg": 14},
        "dietary": ["Vegan", "Vegetarian", "High Protein", "Keto Friendly", "Gluten-Free", "Dairy Free"],
        "aliases": ["tofu", "soy paneer"],
    },
    {
        "id": "food_quinoa",
        "name": "Cooked Quinoa",
        "category": "Grain",
        "portion": "1 cup cooked (185g)",
        "portionGrams": 185,
        "calories": 222,
        "protein": 8.1,
        "carbs": 39.4,
        "fat": 3.6,
        "fiber": 5.2,
        "sugar": 1.6,
        "micronutrients": {"iron_mg": 2.8, "potassium_mg": 318, "calcium_mg": 31, "vitaminA_mcg": 1, "vitaminC_mg": 0, "sodium_mg": 13},
        "dietary": ["Vegan", "Vegetarian", "High Fiber", "Gluten-Free", "Complete Protein"],
        "aliases": ["quinoa"],
    },
]


def _load_persistent_memory() -> None:
    """Load persistent dataset nutrition memory exported into backend/data/*.json."""
    data_dir = Path(__file__).resolve().parent / "data"
    seen_ids = {item["id"] for item in NUTRITION_DATABASE}
    for fname in ("trained_classes_nutrition.json", "indb_nutrition.json", "packaged_foods.json"):
        fpath = data_dir / fname
        if fpath.exists():
            try:
                rows = json.loads(fpath.read_text(encoding="utf-8"))
                if isinstance(rows, list):
                    for row in rows:
                        if isinstance(row, dict) and row.get("id") and row["id"] not in seen_ids:
                            NUTRITION_DATABASE.append(row)
                            seen_ids.add(row["id"])
            except Exception as exc:
                print(f"[Nutrition] Warning loading {fname}: {exc}")


_load_persistent_memory()


def _normalize(text: str) -> str:
    """Normalize a food label for reliable database matching."""
    text = text.lower().strip()
    text = text.replace("_", " ").replace("-", " ")
    text = re.sub(r"[^a-z0-9\s]", "", text)
    return re.sub(r"\s+", " ", text).strip()


# Pre-build fast lookup indexes (prioritize core & dataset-class entries over bulk packaged/INDB names)
_NAME_INDEX: Dict[str, Dict[str, Any]] = {}
_BARCODE_INDEX: Dict[str, Dict[str, Any]] = {}

for _item in NUTRITION_DATABASE:
    _is_bulk = str(_item.get("id", "")).startswith(("indb_", "pkg_"))
    _keys = [
        _normalize(_item["name"]),
        _normalize(_item["id"].replace("f101_", "").replace("food_", "").replace("ds_", "")),
    ] + [_normalize(a) for a in _item.get("aliases", [])]
    for _k in _keys:
        if not _k:
            continue
        if not _is_bulk or _k not in _NAME_INDEX:
            _NAME_INDEX[_k] = _item
    if _item.get("barcode"):
        _BARCODE_INDEX[str(_item["barcode"]).strip()] = _item


def get_all_food_labels() -> List[str]:
    """Return sorted list of Food-101 canonical label keys."""
    labels = sorted(
        item["id"].replace("f101_", "")
        for item in NUTRITION_DATABASE
        if item["id"].startswith("f101_")
    )
    return labels


def get_nutrition(food_name: str, portion_grams: Optional[float] = None) -> Optional[Dict[str, Any]]:
    """
    Retrieve nutritional info (calories, protein, carbs, fat, fiber, sugar, micronutrients)
    for a given food item name using exact, alias, substring, and fuzzy matching.
    """
    if not food_name:
        return None

    key = _normalize(food_name)
    match: Optional[Dict[str, Any]] = _NAME_INDEX.get(key)

    # Substring match
    if match is None:
        for idx_key, entry in _NAME_INDEX.items():
            if len(idx_key) >= 3 and (idx_key in key or key in idx_key):
                match = entry
                break

    # Token overlap + SequenceMatcher fuzzy fallback
    if match is None:
        best_score = 0.0
        query_tokens = set(key.split())
        for idx_key, entry in _NAME_INDEX.items():
            seq = SequenceMatcher(None, key, idx_key).ratio()
            entry_tokens = set(idx_key.split())
            overlap = len(query_tokens & entry_tokens) / max(1, len(query_tokens | entry_tokens))
            score = max(seq, overlap * 0.95)
            if score > best_score:
                best_score = score
                match = entry
        if best_score < 0.52:
            return None

    result = dict(match)
    if portion_grams is not None and portion_grams > 0:
        result = scale_nutrition(result, portion_grams)
    return result


def get_nutrition_or_estimate(food_name: str, portion_grams: Optional[float] = None) -> Dict[str, Any]:
    """Return nutrition from database at its standard portion, or sensible macro estimate if unknown."""
    found = get_nutrition(food_name, portion_grams=portion_grams if portion_grams else None)
    if found:
        return found

    est_grams = float(portion_grams) if portion_grams else 120.0
    clean_name = food_name.replace("_", " ").strip().title()
    scale = max(0.25, est_grams / 100.0)
    return {
        "id": f"est_{_normalize(food_name).replace(' ', '_')}",
        "name": clean_name,
        "category": "General",
        "portion": f"1 serving ({int(round(est_grams))}g)",
        "portionGrams": int(round(est_grams)),
        "calories": int(round(165 * scale)),
        "protein": round(8.0 * scale, 1),
        "carbs": round(20.0 * scale, 1),
        "fat": round(6.0 * scale, 1),
        "fiber": round(2.5 * scale, 1),
        "sugar": round(4.0 * scale, 1),
        "micronutrients": {
            "vitaminA_mcg": int(round(25 * scale)),
            "vitaminC_mg": round(4.0 * scale, 1),
            "calcium_mg": int(round(35 * scale)),
            "iron_mg": round(1.1 * scale, 1),
            "potassium_mg": int(round(180 * scale)),
            "sodium_mg": int(round(220 * scale)),
        },
        "dietary": ["Custom Meal"],
    }


def scale_nutrition(entry: Dict[str, Any], target_grams: float) -> Dict[str, Any]:
    """Scale a nutrition dictionary to a target serving weight in grams."""
    base_grams = float(entry.get("portionGrams") or 100.0)
    factor = float(target_grams) / base_grams if base_grams > 0 else 1.0
    micros = entry.get("micronutrients") or {}
    scaled = dict(entry)
    scaled["portionGrams"] = int(round(target_grams))
    scaled["portion"] = f"{int(round(target_grams))} g"
    scaled["calories"] = int(round(float(entry.get("calories", 0)) * factor))
    scaled["protein"] = round(float(entry.get("protein", 0)) * factor, 1)
    scaled["carbs"] = round(float(entry.get("carbs", 0)) * factor, 1)
    scaled["fat"] = round(float(entry.get("fat", 0)) * factor, 1)
    scaled["fiber"] = round(float(entry.get("fiber", 0)) * factor, 1)
    scaled["sugar"] = round(float(entry.get("sugar", 0)) * factor, 1)
    scaled["micronutrients"] = {
        "vitaminA_mcg": int(round(float(micros.get("vitaminA_mcg", 0)) * factor)),
        "vitaminC_mg": round(float(micros.get("vitaminC_mg", 0)) * factor, 1),
        "calcium_mg": int(round(float(micros.get("calcium_mg", 0)) * factor)),
        "iron_mg": round(float(micros.get("iron_mg", 0)) * factor, 1),
        "potassium_mg": int(round(float(micros.get("potassium_mg", 0)) * factor)),
        "sodium_mg": int(round(float(micros.get("sodium_mg", 0)) * factor)),
    }
    return scaled


def search_foods(query: str = "", category: str = "All", limit: int = 50) -> List[Dict[str, Any]]:
    """Search the food database by name, brand, barcode, or alias."""
    q = _normalize(query) if query else ""
    raw_q = (query or "").strip()
    cat = (category or "All").strip().lower()

    results: List[Tuple[int, Dict[str, Any]]] = []
    for item in NUTRITION_DATABASE:
        item_cat = (item.get("category") or "").lower()
        if cat and cat != "all" and cat not in item_cat:
            continue

        if not q:
            results.append((1, _to_catalog_dto(item)))
            continue

        norm_name = _normalize(item["name"])
        brand = _normalize(item.get("brand", ""))
        barcode = str(item.get("barcode", ""))
        aliases = [_normalize(a) for a in item.get("aliases", [])]

        score = 0
        if barcode and raw_q in barcode:
            score = 100
        elif norm_name == q or q in aliases:
            score = 95
        elif norm_name.startswith(q):
            score = 85
        elif q in norm_name:
            score = 75
        elif any(q in a for a in aliases):
            score = 70
        elif brand and q in brand:
            score = 60
        else:
            sim = SequenceMatcher(None, q, norm_name).ratio()
            if sim >= 0.55:
                score = int(sim * 60)

        if score > 0:
            results.append((score, _to_catalog_dto(item)))

    results.sort(key=lambda pair: (-pair[0], pair[1]["name"]))
    return [dto for _, dto in results[:limit]]


def lookup_barcode(barcode: str) -> Optional[Dict[str, Any]]:
    """Look up a food product by its barcode string."""
    item = _BARCODE_INDEX.get(str(barcode).strip())
    return _to_catalog_dto(item) if item else None


def _to_catalog_dto(item: Dict[str, Any]) -> Dict[str, Any]:
    """Convert internal nutrition record to the frontend DatabaseFood schema."""
    return {
        "id": item["id"],
        "name": item["name"],
        "brand": item.get("brand", "NutriVision DB"),
        "category": item.get("category", "General"),
        "portion": item.get("portion", f"{item.get('portionGrams', 100)}g"),
        "portionGrams": int(item.get("portionGrams", 100)),
        "calories": int(round(item.get("calories", 0))),
        "protein": round(float(item.get("protein", 0)), 1),
        "carbs": round(float(item.get("carbs", 0)), 1),
        "fat": round(float(item.get("fat", 0)), 1),
        "fiber": round(float(item.get("fiber", 0)), 1),
        "sugar": round(float(item.get("sugar", 0)), 1),
        "barcode": item.get("barcode"),
        "micronutrients": {
            "vitaminA_mcg": int(item.get("micronutrients", {}).get("vitaminA_mcg", 0)),
            "vitaminC_mg": round(float(item.get("micronutrients", {}).get("vitaminC_mg", 0)), 1),
            "calcium_mg": int(item.get("micronutrients", {}).get("calcium_mg", 0)),
            "iron_mg": round(float(item.get("micronutrients", {}).get("iron_mg", 0)), 1),
            "potassium_mg": int(item.get("micronutrients", {}).get("potassium_mg", 0)),
        },
    }


def derive_dietary_flags(items: List[Dict[str, Any]]) -> List[str]:
    """Compute accurate dietary tags from detected meal items."""
    if not items:
        return []

    total_cal = sum(float(i.get("calories", 0)) for i in items)
    total_prot = sum(float(i.get("protein", 0)) for i in items)
    total_carbs = sum(float(i.get("carbs", 0)) for i in items)
    total_fat = sum(float(i.get("fat", 0)) for i in items)
    total_fiber = sum(float(i.get("fiber", 0)) for i in items)
    total_sugar = sum(float(i.get("sugar", 0)) for i in items)

    flags: List[str] = []
    if total_prot >= 20 or (total_cal > 0 and (total_prot * 4) / total_cal >= 0.25):
        flags.append("High Protein")
    if total_fiber >= 5:
        flags.append("High Fiber")
    if total_carbs <= 15 and total_cal > 0:
        flags.append("Low Carb")
    if total_sugar <= 5 and total_cal > 0:
        flags.append("Low Sugar")
    if total_cal <= 250 and total_cal > 0:
        flags.append("Low Calorie")
    if total_fat <= 6 and total_cal > 0:
        flags.append("Low Fat")

    non_veg_keywords = (
        "chicken", "beef", "pork", "steak", "ribs", "salmon", "fish", "tuna",
        "shrimp", "crab", "lobster", "oyster", "mussel", "clam", "duck",
        "bacon", "ham", "turkey", "meat", "calamari", "tartare", "escargot",
        "hot dog", "hamburger", "pulled pork", "foie gras",
    )
    all_names = " ".join(i.get("name", "").lower() for i in items)
    if not any(kw in all_names for kw in non_veg_keywords):
        flags.append("Vegetarian")

    if not flags:
        flags.append("Balanced Meal")
    return flags[:4]


def generate_health_insights(items: List[Dict[str, Any]]) -> List[str]:
    """Generate concise, science-grounded health insights for a meal."""
    if not items:
        return []

    total_cal = int(round(sum(float(i.get("calories", 0)) for i in items)))
    total_prot = round(sum(float(i.get("protein", 0)) for i in items), 1)
    total_carbs = round(sum(float(i.get("carbs", 0)) for i in items), 1)
    total_fat = round(sum(float(i.get("fat", 0)) for i in items), 1)
    total_fiber = round(sum(float(i.get("fiber", 0)) for i in items), 1)
    total_sugar = round(sum(float(i.get("sugar", 0)) for i in items), 1)

    insights: List[str] = []
    if total_prot >= 25:
        insights.append(f"Strong protein hit ({total_prot}g) — great for muscle maintenance and satiety.")
    elif total_prot < 10 and total_cal >= 300:
        insights.append(f"Light on protein ({total_prot}g). Consider pairing with eggs, Greek yogurt, tofu, or lean meat.")

    if total_fiber >= 6:
        insights.append(f"Rich in dietary fiber ({total_fiber}g), supporting gut health and steadier blood sugar.")
    elif total_fiber < 2 and total_carbs >= 35:
        insights.append("Low fiber relative to carbs — adding vegetables or whole grains will improve fullness.")

    if total_sugar >= 20:
        insights.append(f"Contains ~{total_sugar}g sugar; enjoy mindfully alongside protein or fiber to blunt energy spikes.")

    if total_fat > 0 and total_cal > 0 and (total_fat * 9) / total_cal > 0.45:
        insights.append("Calorie-dense due to higher fat content; watch portion sizes if targeting a calorie deficit.")

    if not insights:
        insights.append(
            f"Balanced dish providing approximately {total_cal} kcal ({total_prot}g P / {total_carbs}g C / {total_fat}g F)."
        )

    return insights[:3]
