"""
preprocess.py - Image Preprocessing Pipeline for MobileNetV2 Food Recognition.

Handles:
- Decoding base64 data URLs, raw bytes, file paths, or PIL images
- EXIF auto-orientation & RGB conversion
- Validation (format, corruption, blank/solid image detection, resolution)
- Aspect-preserving resize & center crop to MobileNetV2 input size (224x224)
- Normalization using ImageNet mean/std ([0.485, 0.456, 0.406], [0.229, 0.224, 0.225])
- Test-Time Augmentation (TTA) multi-view generation for higher inference accuracy
- Multi-region quadrant cropping for detecting multiple food items on a single plate
- Training & validation torchvision transform builders for train.py
"""

from __future__ import annotations

import base64
import io
from pathlib import Path
from typing import Any, List, Tuple, Union

import numpy as np
from PIL import Image, ImageOps

# Standard MobileNetV2 ImageNet normalization constants
IMAGE_SIZE = 224
IMAGENET_MEAN = (0.485, 0.456, 0.406)
IMAGENET_STD = (0.229, 0.224, 0.225)


def decode_image(source: Union[str, bytes, Path, Image.Image]) -> Image.Image:
    """
    Decode an image from a base64 string (with or without data URL prefix),
    raw bytes, file path, or existing PIL Image into an EXIF-oriented RGB PIL Image.
    """
    if isinstance(source, Image.Image):
        img = source
    elif isinstance(source, Path):
        img = Image.open(source)
    elif isinstance(source, (bytes, bytearray)):
        img = Image.open(io.BytesIO(source))
    elif isinstance(source, str):
        text = source.strip()
        if text.startswith("data:") or (len(text) > 256 and not Path(text).exists()):
            if "," in text and text.startswith("data:"):
                text = text.split(",", 1)[1].strip()
            raw = base64.b64decode(text)
            img = Image.open(io.BytesIO(raw))
        else:
            img = Image.open(text)
    else:
        raise ValueError(f"Unsupported image source type: {type(source).__name__}")

    img = ImageOps.exif_transpose(img)
    if img.mode != "RGB":
        img = img.convert("RGB")
    return img


def validate_image(img: Image.Image) -> Tuple[bool, str]:
    """
    Validate that an uploaded image is large enough and not completely blank/solid.
    Returns (is_valid, error_message).
    """
    w, h = img.size
    if w < 32 or h < 32:
        return False, "Image resolution is too small. Please upload a clearer photo."

    arr = np.asarray(img.resize((64, 64)), dtype=np.float32)
    # Check global variance (blank / solid color screen)
    std_val = float(arr.std())
    if std_val < 5.0:
        return False, "Image appears blank or uniform. Please capture a clear photo of your meal."

    return True, ""


def resize_and_center_crop(img: Image.Image, size: int = IMAGE_SIZE, resize_short: int = 256) -> Image.Image:
    """
    Resize preserving aspect ratio so the shorter edge equals `resize_short`,
    then center-crop to `size x size`.
    """
    w, h = img.size
    if w <= 0 or h <= 0:
        raise ValueError("Invalid image dimensions.")
    if w < h:
        new_w = resize_short
        new_h = int(round(h * (resize_short / w)))
    else:
        new_h = resize_short
        new_w = int(round(w * (resize_short / h)))

    resized = img.resize((new_w, new_h), Image.Resampling.BILINEAR)
    left = max(0, (new_w - size) // 2)
    top = max(0, (new_h - size) // 2)
    return resized.crop((left, top, left + size, top + size))


def normalize_to_array(img: Image.Image) -> np.ndarray:
    """
    Convert a 224x224 RGB PIL Image into a CHW float32 numpy array
    normalized with MobileNetV2 ImageNet mean and standard deviation.
    """
    arr = np.asarray(img, dtype=np.float32) / 255.0
    mean = np.asarray(IMAGENET_MEAN, dtype=np.float32).reshape(1, 1, 3)
    std = np.asarray(IMAGENET_STD, dtype=np.float32).reshape(1, 1, 3)
    norm = (arr - mean) / std
    return np.transpose(norm, (2, 0, 1)).astype(np.float32)


def preprocess_image(
    source: Union[str, bytes, Path, Image.Image],
    size: int = IMAGE_SIZE,
    return_tensor: bool = True,
) -> Any:
    """
    Full inference preprocessing:
    decode -> EXIF fix -> RGB -> resize & center crop -> normalize -> (1, 3, 224, 224).
    Returns a PyTorch tensor if `return_tensor=True` and torch is available,
    otherwise returns a numpy float32 batch array.
    """
    img = decode_image(source)
    cropped = resize_and_center_crop(img, size=size, resize_short=int(round(size * 256 / 224)))
    chw = normalize_to_array(cropped)
    batch = np.expand_dims(chw, axis=0)

    if return_tensor:
        import torch
        return torch.from_numpy(batch)
    return batch


def generate_tta_views(img: Image.Image, size: int = IMAGE_SIZE) -> List[Image.Image]:
    """
    Generate Test-Time Augmentation (TTA) views for higher single-image accuracy:
    1. Standard center crop
    2. Horizontal flip of center crop
    3. Slightly zoomed inner crop (85%)
    4. Resized full-frame view (preserves context for multi-item plates)
    """
    views: List[Image.Image] = []
    center = resize_and_center_crop(img, size=size, resize_short=256)
    views.append(center)
    views.append(ImageOps.mirror(center))

    w, h = img.size
    margin_w = int(w * 0.08)
    margin_h = int(h * 0.08)
    if w - 2 * margin_w >= 32 and h - 2 * margin_h >= 32:
        inner = img.crop((margin_w, margin_h, w - margin_w, h - margin_h))
        views.append(inner.resize((size, size), Image.Resampling.BILINEAR))

    views.append(img.resize((size, size), Image.Resampling.BILINEAR))
    return views


def generate_plate_regions(img: Image.Image, size: int = IMAGE_SIZE) -> List[Tuple[str, Image.Image]]:
    """
    Extract overlapping plate quadrants + center crop so the classifier can
    spot multiple distinct food items on the same plate.
    """
    w, h = img.size
    cw, ch = int(w * 0.62), int(h * 0.62)
    regions: List[Tuple[str, Image.Image]] = [
        ("top_left", img.crop((0, 0, cw, ch)).resize((size, size), Image.Resampling.BILINEAR)),
        ("top_right", img.crop((w - cw, 0, w, ch)).resize((size, size), Image.Resampling.BILINEAR)),
        ("bottom_left", img.crop((0, h - ch, cw, h)).resize((size, size), Image.Resampling.BILINEAR)),
        ("bottom_right", img.crop((w - cw, h - ch, w, h)).resize((size, size), Image.Resampling.BILINEAR)),
    ]
    return regions


def preprocess_batch_pil(images: List[Image.Image], return_tensor: bool = True) -> Any:
    """Normalize a list of already-sized RGB PIL images into a single (N, 3, H, W) batch."""
    arrays = [normalize_to_array(im) for im in images]
    batch = np.stack(arrays, axis=0)
    if return_tensor:
        import torch
        return torch.from_numpy(batch)
    return batch


def get_train_transforms(size: int = IMAGE_SIZE):
    """Build strong torchvision data augmentation transforms for training MobileNetV2."""
    from torchvision import transforms

    return transforms.Compose(
        [
            transforms.RandomResizedCrop(size, scale=(0.65, 1.0), ratio=(0.8, 1.25)),
            transforms.RandomHorizontalFlip(p=0.5),
            transforms.RandomRotation(degrees=18),
            transforms.ColorJitter(brightness=0.25, contrast=0.25, saturation=0.25, hue=0.04),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
            transforms.RandomErasing(p=0.15, scale=(0.02, 0.12)),
        ]
    )


def get_val_transforms(size: int = IMAGE_SIZE):
    """Build deterministic validation/evaluation torchvision transforms."""
    from torchvision import transforms

    return transforms.Compose(
        [
            transforms.Resize(int(round(size * 256 / 224))),
            transforms.CenterCrop(size),
            transforms.ToTensor(),
            transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD),
        ]
    )
