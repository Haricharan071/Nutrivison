"""
predict.py - Food Recognition & Nutritional Analysis Engine using MobileNetV2.

Features:
- Lazy singleton model loader (fast startup, thread-safe)
- Test-Time Augmentation (TTA) across center, flipped, inner-crop, and full-frame views
- Multi-region plate scanning to detect multiple distinct foods when present
- Non-food rejection when using ImageNet-pretrained MobileNetV2 or low entropy confidence
- Seamless lookup in nutrition.py (calories, protein, carbs, fat, fiber, sugar, micros)
- Automatic dietary flags, health insights, and dynamic meal title generation
- Feedback capture (`save_feedback_sample`) for continuous retraining / self-improvement
"""

from __future__ import annotations

import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np

from model import (
    IMAGENET_FOOD_CLASSES,
    IMAGENET_FOOD_CONTEXT_INDICES,
    load_food_model,
)
from nutrition import (
    derive_dietary_flags,
    generate_health_insights,
    get_nutrition_or_estimate,
)
from preprocess import (
    decode_image,
    generate_plate_regions,
    generate_tta_views,
    preprocess_batch_pil,
    validate_image,
)

FEEDBACK_DIR = Path(__file__).resolve().parent / "data" / "feedback"
FEEDBACK_DIR.mkdir(parents=True, exist_ok=True)

DISCLAIMER = (
    "Nutritional values are AI estimates based on MobileNetV2 visual food recognition and "
    "standard portion models. Actual values may vary depending on exact cooking oils, "
    "ingredients, sauces, and portion sizes."
)


class FoodPredictor:
    """Thread-safe MobileNetV2 food predictor with TTA and multi-region scanning."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._loaded = False
        self.model = None
        self.labels: List[str] = []
        self.mode = "uninitialized"
        self.device = "cpu"
        self.metadata: Dict[str, Any] = {}
        self._aux_imagenet_model = None
        self._aux_imagenet_categories: List[str] = []

    def ensure_loaded(self) -> None:
        with self._lock:
            if self._loaded:
                return
            self.model, self.labels, self.mode, self.device, self.metadata = load_food_model()
            # Load lightweight auxiliary ImageNet MobileNetV2 for non-food rejection & global food fallback
            if self.mode == "finetuned":
                try:
                    import torch
                    from torchvision import models

                    weights = models.MobileNet_V2_Weights.DEFAULT
                    aux = models.mobilenet_v2(weights=weights)
                    aux.to(torch.device(self.device))
                    aux.eval()
                    self._aux_imagenet_model = aux
                    self._aux_imagenet_categories = list(weights.meta.get("categories", []))
                except Exception as exc:
                    print(f"[Predict] Auxiliary ImageNet gate skipped ({exc})")
            self._loaded = True
            print(f"[Predict] MobileNetV2 ready | mode={self.mode} | device={self.device} | classes={len(self.labels)}")

    def get_status(self) -> Dict[str, Any]:
        return {
            "loaded": self._loaded,
            "mode": self.mode,
            "device": self.device,
            "num_classes": len(self.labels),
            "metadata": self.metadata,
        }

    def _run_batch_probs(self, pil_views: List[Any]) -> np.ndarray:
        """Run MobileNetV2 forward pass over a list of PIL views and return mean softmax probs."""
        import torch

        batch = preprocess_batch_pil(pil_views, return_tensor=True).to(self.device)
        temp = 0.70 if self.mode == "finetuned" else 1.0
        with torch.no_grad():
            logits = self.model(batch)
            probs = torch.softmax(logits / temp, dim=1).cpu().numpy()
        return probs

    def _decode_predictions(
        self, probs_vec: np.ndarray, top_k: int = 5
    ) -> Tuple[bool, List[Tuple[str, float]], float]:
        """
        Convert a 1D probability vector into (is_food, [(label, confidence_0_1), ...], food_prob_mass).
        """
        if self.mode == "finetuned":
            top_indices = np.argsort(probs_vec)[::-1][:top_k]
            preds = [(self.labels[int(i)], float(probs_vec[int(i)])) for i in top_indices]
            max_conf = preds[0][1] if preds else 0.0
            # Very flat distribution -> likely non-food or unrecognizable
            is_food = max_conf >= 0.14
            return is_food, preds, float(min(1.0, max_conf))

        # pretrained_imagenet mode: filter ImageNet-1K probability mass on food classes
        food_scores: Dict[str, float] = {}
        food_mass = 0.0
        for idx, canonical in IMAGENET_FOOD_CLASSES.items():
            if idx < len(probs_vec) and canonical not in ("plate", "menu"):
                p = float(probs_vec[idx])
                food_mass += p
                food_scores[canonical] = food_scores.get(canonical, 0.0) + p

        context_mass = sum(
            float(probs_vec[idx]) for idx in IMAGENET_FOOD_CONTEXT_INDICES if idx < len(probs_vec)
        )
        plate_mass = float(probs_vec[923]) if 923 < len(probs_vec) else 0.0
        total_food_evidence = food_mass + context_mass + plate_mass * 0.5

        top_idx = int(np.argmax(probs_vec))
        top_raw_conf = float(probs_vec[top_idx])

        # Check if dominant non-food object strongly wins
        is_food = total_food_evidence >= 0.12 or (
            top_idx in IMAGENET_FOOD_CLASSES and top_raw_conf >= 0.08
        )

        sorted_foods = sorted(food_scores.items(), key=lambda kv: -kv[1])[:top_k]
        # Calibrate visual confidence smoothly for UI display
        calibrated = []
        norm_denom = max(food_mass, 1e-6)
        for name, score in sorted_foods:
            # Blend raw probability with relative share among food classes
            rel_share = score / norm_denom
            blended = min(0.98, 0.55 * rel_share + 0.45 * min(1.0, score * 1.4))
            if score >= 0.02:
                calibrated.append((name, blended))

        return is_food, calibrated, total_food_evidence

    def _build_food_item(self, label: str, confidence: float, idx: int) -> Dict[str, Any]:
        """Build a frontend-compatible FoodItem enriched with nutrition.py data."""
        info = get_nutrition_or_estimate(label)
        conf_pct = int(round(min(99.0, max(10.0, confidence * 100.0))))
        micros = info.get("micronutrients") or {}
        return {
            "id": f"food_item_{int(time.time() * 1000)}_{idx}",
            "name": info["name"],
            "quantity": 1,
            "unit": "portion",
            "portion": info.get("portion", f"{info.get('portionGrams', 100)} g"),
            "portionGrams": int(info.get("portionGrams", 100)),
            "calories": int(round(info.get("calories", 0))),
            "protein": round(float(info.get("protein", 0)), 1),
            "carbs": round(float(info.get("carbs", 0)), 1),
            "fat": round(float(info.get("fat", 0)), 1),
            "fiber": round(float(info.get("fiber", 0)), 1),
            "sugar": round(float(info.get("sugar", 0)), 1),
            "micronutrients": {
                "vitaminA_mcg": int(micros.get("vitaminA_mcg", 0)),
                "vitaminC_mg": round(float(micros.get("vitaminC_mg", 0)), 1),
                "calcium_mg": int(micros.get("calcium_mg", 0)),
                "iron_mg": round(float(micros.get("iron_mg", 0)), 1),
                "potassium_mg": int(micros.get("potassium_mg", 0)),
            },
            "confidence": conf_pct,
            "foodCategory": info.get("category", "General"),
            "notes": f"Recognized by MobileNetV2 ({self.mode.replace('_', ' ')})",
        }

    def _check_aux_imagenet(self, tta_views: List[Any]) -> Tuple[bool, Optional[Tuple[str, float]]]:
        """
        Use auxiliary ImageNet-1K MobileNetV2 as a fast non-food rejection gate and
        global-food fallback (for Western/global dishes outside the fine-tuned classes).
        Returns (looks_non_food, optional_imagenet_food_pred).
        """
        if self._aux_imagenet_model is None:
            return False, None
        import torch

        # Check center + full-frame views (indices 0 and -1)
        views = [tta_views[0], tta_views[-1]] if len(tta_views) > 1 else [tta_views[0]]
        batch = preprocess_batch_pil(views, return_tensor=True).to(self.device)
        with torch.no_grad():
            probs = torch.softmax(self._aux_imagenet_model(batch), dim=1).mean(dim=0).cpu().numpy()

        food_mass = sum(float(probs[i]) for i in IMAGENET_FOOD_CLASSES if i < len(probs))
        ctx_mass = sum(float(probs[i]) for i in IMAGENET_FOOD_CONTEXT_INDICES if i < len(probs))
        top_idx = int(np.argmax(probs))
        top_prob = float(probs[top_idx])

        # Known food-adjacent ImageNet tableware/kitchenware indices shouldn't trigger non-food rejection
        tableware_indices = {412, 462, 504, 526, 567, 653, 659, 667, 738, 761, 809, 849, 859, 868, 909, 922, 923}
        is_non_food_object = (
            top_idx not in IMAGENET_FOOD_CLASSES
            and top_idx not in IMAGENET_FOOD_CONTEXT_INDICES
            and top_idx not in tableware_indices
            and top_prob >= 0.55
            and (food_mass + ctx_mass) < 0.08
        )

        # Best ImageNet food class (excluding generic 'plate'/'menu')
        best_food: Optional[Tuple[str, float]] = None
        for idx, name in IMAGENET_FOOD_CLASSES.items():
            if idx < len(probs) and name not in ("plate", "menu"):
                p = float(probs[idx])
                if best_food is None or p > best_food[1]:
                    best_food = (name, p)

        return is_non_food_object, best_food

    def predict(self, image_source: Any, top_k: int = 3) -> Dict[str, Any]:
        """
        Analyze a meal image using MobileNetV2 CNN + TTA + multi-region plate scan
        and return the complete AnalysisResult JSON structure expected by the frontend.
        """
        img = decode_image(image_source)
        valid, err_msg = validate_image(img)
        if not valid:
            return self._non_food_result(err_msg)

        self.ensure_loaded()
        if self.model is None:
            raise RuntimeError(
                "MobileNetV2 model weights are not loaded yet. Please install PyTorch/torchvision "
                "from backend/requirements.txt and run `python backend/train.py`."
            )

        # 1. Global Test-Time Augmentation pass
        tta_views = generate_tta_views(img)
        tta_probs = self._run_batch_probs(tta_views)
        mean_probs = tta_probs.mean(axis=0)
        is_food, primary_preds, food_evidence = self._decode_predictions(mean_probs, top_k=5)

        if self.mode == "finetuned":
            aux_non_food, aux_food = self._check_aux_imagenet(tta_views)
            top_ft_conf = primary_preds[0][1] if primary_preds else 0.0
            if aux_non_food and top_ft_conf < 0.78:
                return self._non_food_result(
                    "No recognizable food was detected in this image. Please upload a clear photo of your meal or snack."
                )
            if aux_food and aux_food[1] >= 0.45 and top_ft_conf < 0.32:
                # Global/Western ImageNet food (e.g. guacamole, broccoli, espresso, strawberry) outside dataset classes
                primary_preds = [(aux_food[0], min(0.95, max(0.65, aux_food[1] * 1.15)))] + primary_preds[:4]
                is_food = True
                food_evidence = max(food_evidence, aux_food[1])

        if not is_food or not primary_preds:
            return self._non_food_result(
                "No recognizable food was detected in this image. Please upload a clearer photo of your meal or snack."
            )

        # 2. Multi-region plate scan for additional distinct visible food items
        chosen: List[Tuple[str, float]] = [primary_preds[0]]
        seen_names = {primary_preds[0][0]}

        regions = generate_plate_regions(img)
        if regions:
            reg_imgs = [im for _, im in regions]
            reg_probs = self._run_batch_probs(reg_imgs)
            for row_probs in reg_probs:
                r_is_food, r_preds, _ = self._decode_predictions(row_probs, top_k=2)
                if r_is_food and r_preds:
                    r_label, r_conf = r_preds[0]
                    if r_label not in seen_names and r_conf >= 0.42:
                        seen_names.add(r_label)
                        chosen.append((r_label, r_conf * 0.92))
                        if len(chosen) >= top_k:
                            break

        # 3. Enrich detections with nutritional profiles
        items = [self._build_food_item(lbl, conf, idx) for idx, (lbl, conf) in enumerate(chosen)]

        # Compute totals directly from detected items
        total_calories = sum(i["calories"] for i in items)
        total_protein = round(sum(i["protein"] for i in items), 1)
        total_carbs = round(sum(i["carbs"] for i in items), 1)
        total_fat = round(sum(i["fat"] for i in items), 1)
        total_fiber = round(sum(i.get("fiber", 0) for i in items), 1)
        total_sugar = round(sum(i.get("sugar", 0) for i in items), 1)

        total_micros = {
            "vitaminA_mcg": sum(i["micronutrients"].get("vitaminA_mcg", 0) for i in items),
            "vitaminC_mg": round(sum(i["micronutrients"].get("vitaminC_mg", 0) for i in items), 1),
            "calcium_mg": sum(i["micronutrients"].get("calcium_mg", 0) for i in items),
            "iron_mg": round(sum(i["micronutrients"].get("iron_mg", 0) for i in items), 1),
            "potassium_mg": sum(i["micronutrients"].get("potassium_mg", 0) for i in items),
        }

        avg_conf = int(round(sum(i["confidence"] for i in items) / max(1, len(items))))
        is_uncertain = avg_conf < 60
        confidence_label = "Low confidence — please verify this food." if is_uncertain else None
        meal_title = " + ".join(i["name"] for i in items)

        return {
            "mealTitle": meal_title,
            "isFood": True,
            "isUncertain": is_uncertain,
            "detectedFoods": items,
            "totalCalories": total_calories,
            "totalProtein": total_protein,
            "totalCarbs": total_carbs,
            "totalFat": total_fat,
            "totalFiber": total_fiber,
            "totalSugar": total_sugar,
            "totalMicronutrients": total_micros,
            "averageConfidence": avg_conf,
            "confidenceLabel": confidence_label,
            "healthInsights": generate_health_insights(items),
            "dietaryFlags": derive_dietary_flags(items),
            "disclaimer": DISCLAIMER,
            "modelInfo": {
                "architecture": "MobileNetV2",
                "mode": self.mode,
                "device": self.device,
                "foodEvidence": round(food_evidence, 3),
                "topCandidates": [
                    {"label": lbl, "confidence": round(conf * 100.0, 1)}
                    for lbl, conf in primary_preds[:5]
                ],
            },
        }

    @staticmethod
    def _non_food_result(message: str) -> Dict[str, Any]:
        return {
            "mealTitle": "No Food Detected",
            "isFood": False,
            "unidentifiedMessage": message,
            "detectedFoods": [],
            "totalCalories": 0,
            "totalProtein": 0,
            "totalCarbs": 0,
            "totalFat": 0,
            "totalFiber": 0,
            "totalSugar": 0,
            "averageConfidence": None,
            "confidenceLabel": "Confidence unavailable",
            "healthInsights": [],
            "dietaryFlags": [],
            "disclaimer": "Nutritional values cannot be calculated for non-food items.",
        }


def save_feedback_sample(image_source: Any, corrected_label: str) -> Optional[str]:
    """
    Save a user-corrected food image under backend/data/feedback/<label>/ so it can
    be folded directly into the next `train.py` run for continuous self-improvement.
    """
    try:
        safe_label = "".join(c if c.isalnum() or c in ("_", "-") else "_" for c in corrected_label.lower().strip())
        if not safe_label:
            return None
        label_dir = FEEDBACK_DIR / safe_label
        label_dir.mkdir(parents=True, exist_ok=True)
        img = decode_image(image_source)
        out_path = label_dir / f"{uuid.uuid4().hex[:12]}.jpg"
        img.save(out_path, format="JPEG", quality=92)
        return str(out_path)
    except Exception:
        return None


# Global lazy predictor singleton
predictor = FoodPredictor()


def predict_food(image_source: Any, top_k: int = 3) -> Dict[str, Any]:
    """Convenience function used by app.py."""
    return predictor.predict(image_source, top_k=top_k)
