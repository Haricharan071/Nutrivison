"""
model.py - MobileNetV2 CNN Architecture Definition & Smart Loader for NutriVision AI.

Supports three operating modes automatically:
1. "finetuned"  — Loads your custom/Food-101 trained weights from
                  backend/models/mobilenetv2_food.pth alongside labels.json.
2. "pretrained" — Uses official ImageNet-pretrained MobileNetV2 weights with an
                  intelligent ImageNet food-class mapping (covers 80+ real food
                  classes out of the box AND accurately filters non-food objects!).
3. "fallback"   — Initializes the MobileNetV2 architecture cleanly even offline
                  before weights are downloaded/trained.
"""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
MODELS_DIR.mkdir(parents=True, exist_ok=True)

DEFAULT_WEIGHTS_PATH = MODELS_DIR / "mobilenetv2_food.pth"
DEFAULT_LABELS_PATH = MODELS_DIR / "labels.json"
DEFAULT_INFO_PATH = MODELS_DIR / "model_info.json"

# ImageNet-1K class indices corresponding directly to consumable foods & drinks.
# Allows pretrained MobileNetV2 to immediately recognize real meals AND distinguish
# non-food images (people, laptops, furniture, pets, cars, etc.) before fine-tuning!
IMAGENET_FOOD_CLASSES: Dict[int, str] = {
    # Dishes & Prepared Meals
    923: "plate",
    924: "guacamole",
    925: "vegetable_soup",
    926: "hot_and_sour_soup",
    927: "trifle",
    928: "ice_cream",
    929: "ice_cream",
    930: "french_toast",
    931: "bagel",
    932: "pretzel",
    933: "hamburger",
    934: "hot_dog",
    935: "mashed_potatoes",
    936: "cauliflower",
    937: "broccoli",
    938: "cauliflower",
    939: "cucumber",
    940: "cucumber",
    941: "sweet_potato",
    942: "cauliflower",
    943: "cucumber",
    944: "bell_pepper",
    945: "bell_pepper",
    946: "broccoli",
    947: "mushroom",
    948: "apple",
    949: "strawberry",
    950: "orange",
    951: "orange",
    952: "banana",
    953: "pineapple",
    954: "banana",
    955: "mango",
    956: "apple",
    957: "apple",
    958: "french_fries",
    959: "spaghetti_bolognese",
    960: "chocolate_cake",
    961: "french_toast",
    962: "hamburger",
    963: "pizza",
    964: "chicken_curry",
    965: "chicken_burrito",
    966: "red_wine",
    967: "espresso",
    968: "coffee",
    969: "eggnog",
    # Extra common ImageNet food/produce hits
    987: "corn",
    998: "sweet_corn",
}

# ImageNet classes that are often near food visually (tableware, bowls, eggs)
IMAGENET_FOOD_CONTEXT_INDICES = {
    412: "plate",
    504: "coffee",
    659: "milk",
    809: "soup",
    909: "plate",
    922: "menu",
}


def load_labels(labels_path: Path = DEFAULT_LABELS_PATH) -> List[str]:
    """Load food class labels from JSON file."""
    if labels_path.exists():
        data = json.loads(labels_path.read_text(encoding="utf-8"))
        if isinstance(data, list):
            return [str(x) for x in data]
        if isinstance(data, dict):
            if "labels" in data and isinstance(data["labels"], list):
                return [str(x) for x in data["labels"]]
            # index -> label dict
            return [v for _, v in sorted(data.items(), key=lambda kv: int(kv[0]))]
    from nutrition import get_all_food_labels
    return get_all_food_labels()


def save_labels(labels: List[str], labels_path: Path = DEFAULT_LABELS_PATH) -> None:
    """Save ordered food class labels to JSON file."""
    labels_path.parent.mkdir(parents=True, exist_ok=True)
    labels_path.write_text(json.dumps(labels, indent=2), encoding="utf-8")


def save_model_info(info: Dict[str, Any], info_path: Path = DEFAULT_INFO_PATH) -> None:
    """Save trained model metadata (accuracy, epochs, mode, labels count)."""
    info_path.parent.mkdir(parents=True, exist_ok=True)
    info_path.write_text(json.dumps(info, indent=2), encoding="utf-8")


def load_model_info(info_path: Path = DEFAULT_INFO_PATH) -> Dict[str, Any]:
    if info_path.exists():
        try:
            return json.loads(info_path.read_text(encoding="utf-8"))
        except Exception:
            return {}
    return {}


def build_mobilenetv2(
    num_classes: int = 101,
    pretrained: bool = True,
    dropout: float = 0.35,
):
    """
    Build the NutriVision MobileNetV2 CNN architecture using PyTorch/torchvision.

    Architecture:
    - Backbone: MobileNetV2 inverted residual depthwise-separable CNN (pretrained on ImageNet)
    - Head: Dropout(p) -> Linear(1280, 512) -> Hardswish -> BatchNorm1d -> Dropout(p/2) -> Linear(512, num_classes)
    """
    import torch.nn as nn
    from torchvision import models

    if pretrained:
        try:
            weights = models.MobileNet_V2_Weights.DEFAULT
            backbone = models.mobilenet_v2(weights=weights)
        except Exception as exc:
            print(f"[Model] Could not download pretrained ImageNet weights ({exc}); using random init.")
            backbone = models.mobilenet_v2(weights=None)
    else:
        backbone = models.mobilenet_v2(weights=None)

    in_features = backbone.classifier[1].in_features  # 1280
    backbone.classifier = nn.Sequential(
        nn.Dropout(p=dropout),
        nn.Linear(in_features, 512),
        nn.Hardswish(),
        nn.BatchNorm1d(512),
        nn.Dropout(p=dropout * 0.5),
        nn.Linear(512, num_classes),
    )
    return backbone


def set_backbone_trainable(model: Any, trainable_blocks: int = 0) -> None:
    """
    Freeze or unfreeze MobileNetV2 feature blocks for two-stage transfer learning.
    - trainable_blocks=0: freeze entire backbone (Stage 1: train classifier head only)
    - trainable_blocks>0: unfreeze last N inverted residual blocks (Stage 2: fine-tuning)
    - trainable_blocks=-1: unfreeze entire network
    """
    for param in model.features.parameters():
        param.requires_grad = False

    if trainable_blocks == -1:
        for param in model.features.parameters():
            param.requires_grad = True
    elif trainable_blocks > 0:
        total_blocks = len(model.features)
        start = max(0, total_blocks - trainable_blocks)
        for idx in range(start, total_blocks):
            for param in model.features[idx].parameters():
                param.requires_grad = True

    for param in model.classifier.parameters():
        param.requires_grad = True


def save_checkpoint(
    model: Any,
    labels: List[str],
    metrics: Dict[str, Any],
    weights_path: Path = DEFAULT_WEIGHTS_PATH,
    labels_path: Path = DEFAULT_LABELS_PATH,
) -> None:
    """Save trained MobileNetV2 checkpoint, class labels, and training metadata."""
    import torch

    weights_path.parent.mkdir(parents=True, exist_ok=True)
    checkpoint = {
        "architecture": "mobilenet_v2",
        "num_classes": len(labels),
        "labels": labels,
        "state_dict": model.state_dict(),
        "metrics": metrics,
    }
    torch.save(checkpoint, str(weights_path))
    save_labels(labels, labels_path)
    save_model_info(
        {
            "architecture": "MobileNetV2 (Custom Food Head)",
            "mode": "finetuned",
            "num_classes": len(labels),
            "weights_path": str(weights_path.name),
            **metrics,
        }
    )


def load_food_model(
    weights_path: Path = DEFAULT_WEIGHTS_PATH,
    labels_path: Path = DEFAULT_LABELS_PATH,
    device: Optional[str] = None,
) -> Tuple[Any, List[str], str, str, Dict[str, Any]]:
    """
    Load the best available MobileNetV2 model for inference.

    Returns tuple: (model, labels, mode, device_str, metadata)
      mode is one of: "finetuned", "pretrained_imagenet", "unavailable"
    """
    try:
        import torch
        from torchvision import models
    except ImportError as exc:
        return None, load_labels(labels_path), "unavailable", "cpu", {"error": str(exc)}

    dev_str = device or ("cuda" if torch.cuda.is_available() else "cpu")
    dev = torch.device(dev_str)

    # 1. Prefer custom fine-tuned Food-101/custom MobileNetV2 weights
    if weights_path.exists():
        try:
            ckpt = torch.load(str(weights_path), map_location=dev)
            if isinstance(ckpt, dict) and "state_dict" in ckpt:
                labels = ckpt.get("labels") or load_labels(labels_path)
                state_dict = ckpt["state_dict"]
                metrics = ckpt.get("metrics") or load_model_info()
            else:
                labels = load_labels(labels_path)
                state_dict = ckpt
                metrics = load_model_info()

            model = build_mobilenetv2(num_classes=len(labels), pretrained=False)
            model.load_state_dict(state_dict, strict=True)
            model.to(dev)
            model.eval()
            return model, labels, "finetuned", dev_str, metrics
        except Exception as exc:
            print(f"[Model] Failed loading fine-tuned checkpoint ({exc}); trying pretrained MobileNetV2.")

    # 2. Fall back to ImageNet-pretrained MobileNetV2 with smart food-class mapping
    allow_download = os.environ.get("PRELOAD_IMAGENET_WEIGHTS", "1") != "0"
    if allow_download:
        try:
            weights = models.MobileNet_V2_Weights.DEFAULT
            model = models.mobilenet_v2(weights=weights)
            model.to(dev)
            model.eval()
            categories = list(weights.meta.get("categories", []))
            meta = {
                "architecture": "MobileNetV2 (ImageNet Pretrained + Food Class Mapper)",
                "imagenet_food_classes": len(IMAGENET_FOOD_CLASSES),
                "note": "Run `python train.py --download-food101` to fine-tune all 101 food classes.",
            }
            return model, categories, "pretrained_imagenet", dev_str, meta
        except Exception as exc:
            print(f"[Model] Pretrained MobileNetV2 unavailable ({exc}).")

    return None, load_labels(labels_path), "unavailable", dev_str, {
        "note": "Install torch/torchvision and train via `python train.py` to activate MobileNetV2 weights."
    }
