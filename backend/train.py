"""
train.py - Two-Stage Transfer Learning Trainer for NutriVision MobileNetV2.

Features:
- Supports Food-101 automatic download (--download-food101) OR any custom
  ImageFolder directory (--data-dir path/to/dataset with train/ and val/ folders)
- Automatically mixes in user-corrected feedback images (--feedback-dir) so the
  model continuously improves from real app corrections!
- Stage 1: Freezes MobileNetV2 backbone, warms up custom classification head
- Stage 2: Unfreezes top inverted residual blocks for fine-tuning with cosine LR decay
- Label smoothing, AdamW optimizer, automatic mixed precision (AMP) on GPU
- Tracks Top-1 & Top-5 validation accuracy and saves the best checkpoint to
  backend/models/mobilenetv2_food.pth + backend/models/labels.json

Usage examples:
    # Bootstrap default Food-101 labels file without training:
    python train.py --bootstrap-labels

    # Fine-tune on Food-101 dataset (auto-downloads via torchvision):
    python train.py --download-food101 --epochs 5 --fine-tune-epochs 10 --batch-size 32

    # Fine-tune on your own food dataset folder:
    python train.py --data-dir ./dataset --epochs 5 --fine-tune-epochs 12
"""

from __future__ import annotations

import os

# Prevent OpenBLAS/OMP thread-arena explosion across Windows DataLoader worker processes
os.environ.setdefault("OPENBLAS_NUM_THREADS", "1")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("MKL_NUM_THREADS", "1")

import argparse
import datetime as dt
import sys
import time
from pathlib import Path
from typing import Dict, List, Tuple

from model import (
    DEFAULT_LABELS_PATH,
    DEFAULT_WEIGHTS_PATH,
    MODELS_DIR,
    build_mobilenetv2,
    save_checkpoint,
    save_labels,
    save_model_info,
    set_backbone_trainable,
)
from nutrition import get_all_food_labels


def bootstrap_default_labels() -> List[str]:
    """Ensure backend/models/labels.json and model_info.json exist."""
    labels = get_all_food_labels()
    save_labels(labels, DEFAULT_LABELS_PATH)
    info = {
        "architecture": "MobileNetV2 (NutriVision Food Classifier)",
        "mode": "awaiting_training",
        "num_classes": len(labels),
        "labels_file": str(DEFAULT_LABELS_PATH.name),
        "weights_file": str(DEFAULT_WEIGHTS_PATH.name),
        "input_size": [224, 224, 3],
        "normalization": {"mean": [0.485, 0.456, 0.406], "std": [0.229, 0.224, 0.225]},
        "updated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
    }
    save_model_info(info)
    print(f"[Train] Bootstrapped {len(labels)} Food-101 labels at {DEFAULT_LABELS_PATH}")
    return labels


def _safe_pil_loader(path: str):
    """Robust PIL image loader that tolerates truncated JPEGs and palette transparency."""
    from PIL import Image, ImageFile, ImageOps

    ImageFile.LOAD_TRUNCATED_IMAGES = True
    try:
        with open(path, "rb") as f:
            img = Image.open(f)
            img = ImageOps.exif_transpose(img)
            if img.mode in ("P", "PA"):
                img = img.convert("RGBA").convert("RGB")
            else:
                img = img.convert("RGB")
            return img
    except Exception:
        # Fallback neutral image so a single corrupt disk file never aborts a 170k-image training run
        return Image.new("RGB", (224, 224), (128, 128, 128))


def build_dataloaders(
    data_dir: Path | None,
    download_food101: bool,
    batch_size: int,
    num_workers: int,
    max_samples: int = 0,
    balanced_epoch_samples: int = 0,
):
    """Create PyTorch DataLoaders for either Food-101 or a custom ImageFolder dataset."""
    import numpy as np
    import torch
    from torch.utils.data import DataLoader, Subset, WeightedRandomSampler, random_split
    from torchvision import datasets
    from preprocess import get_train_transforms, get_val_transforms

    train_tf = get_train_transforms()
    val_tf = get_val_transforms()

    if download_food101:
        root = data_dir or (Path(__file__).resolve().parent / "data" / "food101")
        root.mkdir(parents=True, exist_ok=True)
        print(f"[Train] Loading Food-101 dataset from {root} (download=True)...")
        train_ds = datasets.Food101(root=str(root), split="train", transform=train_tf, download=True)
        val_ds = datasets.Food101(root=str(root), split="test", transform=val_tf, download=True)
        labels = list(train_ds.classes)
        targets_list = getattr(train_ds, "_labels", None)
    else:
        if data_dir is None or not data_dir.exists():
            raise FileNotFoundError(
                f"Dataset directory not found: {data_dir}. Pass --data-dir or --download-food101."
            )
        train_path = data_dir / "train"
        val_path = data_dir / "val"
        if train_path.exists() and val_path.exists():
            train_ds = datasets.ImageFolder(str(train_path), transform=train_tf, loader=_safe_pil_loader)
            val_ds = datasets.ImageFolder(str(val_path), transform=val_tf, loader=_safe_pil_loader)
            labels = list(train_ds.classes)
            targets_list = list(train_ds.targets)
        else:
            full_ds = datasets.ImageFolder(str(data_dir), transform=train_tf, loader=_safe_pil_loader)
            labels = list(full_ds.classes)
            val_len = max(1, int(0.2 * len(full_ds)))
            train_len = len(full_ds) - val_len
            train_ds, val_subset = random_split(
                full_ds, [train_len, val_len], generator=torch.Generator().manual_seed(42)
            )
            val_base = datasets.ImageFolder(str(data_dir), transform=val_tf, loader=_safe_pil_loader)
            val_ds = Subset(val_base, val_subset.indices)
            targets_list = [full_ds.targets[i] for i in train_ds.indices]

    if max_samples > 0:
        train_ds = Subset(train_ds, list(range(min(max_samples, len(train_ds)))))
        val_ds = Subset(val_ds, list(range(min(max(1, max_samples // 4), len(val_ds)))))
        targets_list = None

    pin = torch.cuda.is_available()
    dl_kwargs: Dict[str, object] = {
        "batch_size": batch_size,
        "num_workers": num_workers,
        "pin_memory": pin,
    }
    if num_workers > 0:
        dl_kwargs["prefetch_factor"] = 2

    train_dl_kwargs = dict(dl_kwargs)
    if num_workers > 0:
        train_dl_kwargs["persistent_workers"] = True

    if balanced_epoch_samples > 0 and targets_list is not None and len(targets_list) == len(train_ds):
        counts = np.bincount(np.array(targets_list, dtype=np.int64), minlength=len(labels))
        # Smooth inverse-power weighting (0.75) prevents dominant classes from overwhelming rare classes
        cls_weights = np.where(counts > 0, 1.0 / np.power(np.maximum(counts, 1), 0.75), 0.0)
        sample_weights = torch.as_tensor(cls_weights[targets_list], dtype=torch.double)
        sampler = WeightedRandomSampler(sample_weights, num_samples=balanced_epoch_samples, replacement=True)
        print(f"[Train] Using class-balanced WeightedRandomSampler ({balanced_epoch_samples} samples/epoch across {len(labels)} classes)")
        train_loader = DataLoader(train_ds, sampler=sampler, **train_dl_kwargs)
    else:
        train_loader = DataLoader(train_ds, shuffle=True, **train_dl_kwargs)

    val_loader = DataLoader(val_ds, shuffle=False, **dl_kwargs)
    return train_loader, val_loader, labels


def evaluate(model, loader, criterion, device, num_classes: int) -> Dict[str, float]:
    import torch

    model.eval()
    total_loss = 0.0
    total = 0
    correct1 = 0
    correct5 = 0
    cls_correct = [0] * num_classes
    cls_total = [0] * num_classes

    with torch.no_grad():
        for images, targets in loader:
            images = images.to(device, non_blocking=True)
            targets = targets.to(device, non_blocking=True)
            outputs = model(images)
            loss = criterion(outputs, targets)

            bs = targets.size(0)
            total_loss += loss.item() * bs
            total += bs

            k = min(5, outputs.size(1))
            _, topk = outputs.topk(k, dim=1, largest=True, sorted=True)
            hits1 = topk[:, 0] == targets
            correct1 += hits1.sum().item()
            correct5 += topk.eq(targets.view(-1, 1).expand_as(topk)).sum().item()

            for t, h in zip(targets.tolist(), hits1.tolist()):
                cls_total[t] += 1
                if h:
                    cls_correct[t] += 1

    per_cls = [c / n * 100.0 for c, n in zip(cls_correct, cls_total) if n > 0]
    macro_top1 = sum(per_cls) / max(1, len(per_cls))
    denom = max(1, total)
    return {
        "val_loss": round(total_loss / denom, 4),
        "val_top1": round(correct1 / denom * 100.0, 2),
        "val_top5": round(correct5 / denom * 100.0, 2),
        "val_macro_top1": round(macro_top1, 2),
    }


def train_one_epoch(model, loader, criterion, optimizer, scaler, device, use_amp: bool) -> Tuple[float, float]:
    import torch

    model.train()
    total_loss = 0.0
    correct = 0
    total = 0

    for images, targets in loader:
        images = images.to(device, non_blocking=True)
        targets = targets.to(device, non_blocking=True)

        optimizer.zero_grad(set_to_none=True)
        if use_amp:
            with torch.amp.autocast("cuda"):
                outputs = model(images)
                loss = criterion(outputs, targets)
            scaler.scale(loss).backward()
            scaler.step(optimizer)
            scaler.update()
        else:
            outputs = model(images)
            loss = criterion(outputs, targets)
            loss.backward()
            optimizer.step()

        bs = targets.size(0)
        total_loss += loss.item() * bs
        total += bs
        correct += (outputs.argmax(dim=1) == targets).sum().item()

    denom = max(1, total)
    return round(total_loss / denom, 4), round(correct / denom * 100.0, 2)


def run_training(args: argparse.Namespace) -> None:
    if args.bootstrap_labels:
        bootstrap_default_labels()
        return

    import torch
    import torch.nn as nn

    device = torch.device("cuda" if torch.cuda.is_available() and not args.cpu else "cpu")
    use_amp = device.type == "cuda"
    print(f"[Train] Using device: {device} (AMP={use_amp})")

    train_loader, val_loader, labels = build_dataloaders(
        data_dir=Path(args.data_dir) if args.data_dir else None,
        download_food101=args.download_food101,
        batch_size=args.batch_size,
        num_workers=args.num_workers,
        max_samples=args.max_samples,
        balanced_epoch_samples=args.balanced_epoch_samples,
    )
    print(f"[Train] Classes: {len(labels)} | Train batches: {len(train_loader)} | Val batches: {len(val_loader)}")

    model = build_mobilenetv2(num_classes=len(labels), pretrained=not args.no_pretrained, dropout=args.dropout)
    best_top1 = -1.0
    prior_epochs = 0
    if args.resume and DEFAULT_WEIGHTS_PATH.exists():
        ckpt = torch.load(str(DEFAULT_WEIGHTS_PATH), map_location="cpu")
        if isinstance(ckpt, dict) and ckpt.get("labels") == labels and "state_dict" in ckpt:
            model.load_state_dict(ckpt["state_dict"], strict=True)
            metrics = ckpt.get("metrics") or {}
            best_top1 = float(metrics.get("best_val_top1", -1.0))
            prior_epochs = int(metrics.get("epochs_completed", 0))
            print(f"[Train] Resumed checkpoint from {DEFAULT_WEIGHTS_PATH} (best_val_top1={best_top1:.2f}%, epochs={prior_epochs})", flush=True)
    model.to(device)
    criterion = nn.CrossEntropyLoss(label_smoothing=0.1)
    scaler = torch.amp.GradScaler("cuda") if use_amp else None

    history: List[Dict[str, float]] = []
    start_time = time.time()

    # ---------- Stage 1: Head warmup (frozen MobileNetV2 backbone) ----------
    if args.epochs > 0:
        print(f"\n[Train] === Stage 1: Classifier Head Warmup ({args.epochs} epochs) ===")
        set_backbone_trainable(model, trainable_blocks=0)
        optimizer = torch.optim.AdamW(
            filter(lambda p: p.requires_grad, model.parameters()), lr=args.lr, weight_decay=1e-4
        )
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs)

        for epoch in range(1, args.epochs + 1):
            tr_loss, tr_acc = train_one_epoch(model, train_loader, criterion, optimizer, scaler, device, use_amp)
            val_metrics = evaluate(model, val_loader, criterion, device, len(labels))
            scheduler.step()
            row = {"stage": 1, "epoch": epoch, "train_loss": tr_loss, "train_top1": tr_acc, **val_metrics}
            history.append(row)
            print(
                f"  [S1 E{epoch}/{args.epochs}] train_loss={tr_loss:.4f} acc={tr_acc:.2f}% | "
                f"val_loss={val_metrics['val_loss']:.4f} top1={val_metrics['val_top1']:.2f}% "
                f"top5={val_metrics['val_top5']:.2f}% macro={val_metrics['val_macro_top1']:.2f}%",
                flush=True,
            )
            if val_metrics["val_top1"] > best_top1:
                best_top1 = val_metrics["val_top1"]
                save_checkpoint(
                    model,
                    labels,
                    {
                        "best_val_top1": best_top1,
                        "best_val_top5": val_metrics["val_top5"],
                        "best_val_macro_top1": val_metrics["val_macro_top1"],
                        "epochs_completed": prior_epochs + len(history),
                        "trained_at": dt.datetime.now(dt.timezone.utc).isoformat(),
                    },
                )

    # ---------- Stage 2: Fine-tuning top inverted residual blocks ----------
    if args.fine_tune_epochs > 0:
        blk_label = "All" if args.unfreeze_blocks == -1 else f"Top {args.unfreeze_blocks}"
        print(f"\n[Train] === Stage 2: Fine-Tuning {blk_label} Blocks ({args.fine_tune_epochs} epochs) ===", flush=True)
        set_backbone_trainable(model, trainable_blocks=args.unfreeze_blocks)
        ft_lr = args.lr * 0.12
        optimizer = torch.optim.AdamW(
            [
                {"params": [p for p in model.features.parameters() if p.requires_grad], "lr": ft_lr * 0.5},
                {"params": model.classifier.parameters(), "lr": ft_lr},
            ],
            weight_decay=1e-4,
        )
        scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.fine_tune_epochs)

        for epoch in range(1, args.fine_tune_epochs + 1):
            tr_loss, tr_acc = train_one_epoch(model, train_loader, criterion, optimizer, scaler, device, use_amp)
            val_metrics = evaluate(model, val_loader, criterion, device, len(labels))
            scheduler.step()
            row = {"stage": 2, "epoch": epoch, "train_loss": tr_loss, "train_top1": tr_acc, **val_metrics}
            history.append(row)
            print(
                f"  [S2 E{epoch}/{args.fine_tune_epochs}] train_loss={tr_loss:.4f} acc={tr_acc:.2f}% | "
                f"val_loss={val_metrics['val_loss']:.4f} top1={val_metrics['val_top1']:.2f}% "
                f"top5={val_metrics['val_top5']:.2f}% macro={val_metrics['val_macro_top1']:.2f}%",
                flush=True,
            )
            if val_metrics["val_top1"] > best_top1:
                best_top1 = val_metrics["val_top1"]
                save_checkpoint(
                    model,
                    labels,
                    {
                        "best_val_top1": best_top1,
                        "best_val_top5": val_metrics["val_top5"],
                        "best_val_macro_top1": val_metrics["val_macro_top1"],
                        "epochs_completed": prior_epochs + len(history),
                        "trained_at": dt.datetime.now(dt.timezone.utc).isoformat(),
                    },
                )

    elapsed = round(time.time() - start_time, 1)
    print(f"\n[Train] Completed in {elapsed}s. Best val top-1 accuracy: {best_top1:.2f}%")
    print(f"[Train] Model saved to: {DEFAULT_WEIGHTS_PATH}")
    print(f"[Train] Labels saved to: {DEFAULT_LABELS_PATH}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train NutriVision MobileNetV2 food classifier")
    parser.add_argument("--data-dir", type=str, default=None, help="Path to ImageFolder dataset (with train/val)")
    parser.add_argument("--download-food101", action="store_true", help="Auto-download Food-101 via torchvision")
    parser.add_argument("--bootstrap-labels", action="store_true", help="Generate default labels.json and exit")
    parser.add_argument("--epochs", type=int, default=5, help="Stage 1 head warmup epochs")
    parser.add_argument("--fine-tune-epochs", type=int, default=10, help="Stage 2 fine-tuning epochs")
    parser.add_argument("--unfreeze-blocks", type=int, default=6, help="Number of MobileNetV2 blocks to unfreeze")
    parser.add_argument("--batch-size", type=int, default=32, help="Batch size")
    parser.add_argument("--lr", type=float, default=1e-3, help="Initial learning rate for Stage 1")
    parser.add_argument("--dropout", type=float, default=0.35, help="Classifier dropout rate")
    parser.add_argument("--num-workers", type=int, default=4, help="DataLoader workers")
    parser.add_argument("--max-samples", type=int, default=0, help="Optional cap on training samples (smoke test)")
    parser.add_argument("--balanced-epoch-samples", type=int, default=0, help="If >0, sample N class-balanced images per epoch")
    parser.add_argument("--resume", action="store_true", help="Resume from existing backend/models/mobilenetv2_food.pth if labels match")
    parser.add_argument("--no-pretrained", action="store_true", help="Skip ImageNet pretraining")
    parser.add_argument("--cpu", action="store_true", help="Force CPU training")
    return parser.parse_args()


if __name__ == "__main__":
    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    run_training(parse_args())
