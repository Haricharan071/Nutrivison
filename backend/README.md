# NutriVision AI — Flask + MobileNetV2 Backend

Self-contained Python Flask backend powered by a **MobileNetV2 CNN** food recognition model, a rich built-in nutrition database, SQLite persistence, and a local context-aware nutrition assistant (**no Google / Gemini API required**).

## Project Structure

```
backend/
├── app.py              # Flask REST API server (connects with frontend)
├── model.py            # MobileNetV2 CNN architecture & smart weight loader
├── train.py            # Two-stage transfer learning trainer (Food-101 or custom dataset)
├── preprocess.py       # Image decoding, EXIF fix, 224x224 resize, normalization, TTA, plate crops
├── predict.py          # MobileNetV2 inference engine + multi-region detection + feedback saving
├── nutrition.py        # Nutrition DB (calories, protein, carbs, fat, fiber, sugar, micros, barcodes)
├── chatbot.py          # Local AI nutrition coach (NutriVision Coach)
├── database.py         # SQLite DB manager (users, meals, history, tracking, feedback + JSON migration)
├── models/             # Trained MobileNetV2 weights (.pth), labels.json & model_info.json
└── requirements.txt    # Python dependencies
```

## Quick Start

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python app.py
```

The backend runs on `http://127.0.0.1:5000` (proxied automatically from Vite on `/api`).

## Training MobileNetV2 on a Food Dataset

```bash
# Bootstrap default Food-101 labels file:
python train.py --bootstrap-labels

# Option A: Train on Food-101 (auto-downloaded via torchvision):
python train.py --download-food101 --epochs 5 --fine-tune-epochs 10 --batch-size 32

# Option B: Train on your own dataset folder (train/<class>/img.jpg and val/<class>/img.jpg):
python train.py --data-dir ./my_food_dataset --epochs 5 --fine-tune-epochs 12
```

Best trained weights are automatically saved to `backend/models/mobilenetv2_food.pth` and class names to `backend/models/labels.json`.

## Continuous Self-Improvement

When a user corrects a recognized food item via `POST /api/food/feedback`, the image and corrected label are saved under `backend/data/feedback/<label>/` and logged in the `prediction_feedback` SQLite table so future retraining runs improve accuracy on real-world user photos.
