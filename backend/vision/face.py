"""OpenCV camera worker and offline dataset check. No image or feature logging."""
import argparse
import base64
import collections
import hashlib
import json
import math
from pathlib import Path
import shutil
import sys
import tempfile
import urllib.request

ROOT = Path(__file__).resolve().parent / "models"
MODELS = {
    "face_detection_yunet_2023mar.onnx": ("face_detection_yunet", "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4"),
    "face_recognition_sface_2021dec.onnx": ("face_recognition_sface", "0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79"),
}


def install_models():
    ROOT.mkdir(exist_ok=True)
    for name, (repo, expected) in MODELS.items():
        target = ROOT / name
        if target.exists() and hashlib.sha256(target.read_bytes()).hexdigest() == expected:
            continue
        url = f"https://huggingface.co/opencv/{repo}/resolve/main/{name}"
        with tempfile.NamedTemporaryFile(dir=ROOT, delete=False) as f:
            temp = Path(f.name)
        try:
            with urllib.request.urlopen(url, timeout=60) as response, temp.open("wb") as out:
                shutil.copyfileobj(response, out)
            if hashlib.sha256(temp.read_bytes()).hexdigest() != expected:
                raise RuntimeError(f"SHA-256 mismatch: {name}")
            temp.replace(target)
        finally:
            temp.unlink(missing_ok=True)
        print(name)


class FrameError(ValueError):
    pass


class Encoder:
    def __init__(self):
        import cv2
        import numpy as np
        self.cv, self.np = cv2, np
        cv2.setNumThreads(1)
        detector, recognizer = (str(ROOT / name) for name in MODELS)
        self.detector = cv2.FaceDetectorYN.create(detector, "", (320, 320), 0.88)
        self.recognizer = cv2.FaceRecognizerSF.create(recognizer, "")

    def extract(self, raw):
        cv, np = self.cv, self.np
        image = cv.imdecode(np.frombuffer(raw, dtype=np.uint8), cv.IMREAD_COLOR) if raw else None
        if image is None:
            raise FrameError("invalid")
        height, width = image.shape[:2]
        scale = min(1.0, 640 / max(height, width))
        if scale < 1:
            image = cv.resize(image, (max(1, round(width * scale)), max(1, round(height * scale))))
        self.detector.setInputSize((image.shape[1], image.shape[0]))
        _, faces = self.detector.detect(image)
        if faces is None or len(faces) == 0:
            raise FrameError("missing")
        if len(faces) != 1:
            raise FrameError("multiple")
        face = faces[0]
        if min(face[2:4]) < 72:
            raise FrameError("small")
        eyes = sorted([face[4:6], face[6:8]], key=lambda p: p[0])
        tilt = math.degrees(math.atan2(eyes[1][1] - eyes[0][1], eyes[1][0] - eyes[0][0]))
        aligned = self.recognizer.alignCrop(image, face)
        vector = self.recognizer.feature(aligned).flatten()
        norm = np.linalg.norm(vector)
        if vector.size != 128 or not np.isfinite(norm) or norm <= 0:
            raise FrameError("invalid")
        return {"vector": (vector / norm).tolist(), "tilt": tilt}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("command", choices=["setup", "extract", "dataset"])
    parser.add_argument("folder", nargs="?", type=Path)
    args = parser.parse_args()
    if args.command == "setup":
        install_models()
        encoder = Encoder()
        # Exercise both models on synthetic pixels before declaring the runtime ready.
        blank = encoder.np.zeros((320, 320, 3), dtype=encoder.np.uint8)
        encoder.detector.detect(blank)
        feature = encoder.recognizer.feature(blank[:112, :112].copy())
        if feature.size != 128 or not encoder.np.isfinite(feature).all():
            raise RuntimeError("SFace did not produce a valid descriptor.")
        print(f"OpenCV {encoder.cv.__version__}: YuNet + SFace OK")
        return
    encoder = Encoder()
    if args.command == "extract":
        frames = json.load(sys.stdin)
        result = []
        for index, frame in enumerate(frames):
            try:
                result.append(encoder.extract(base64.b64decode(frame, validate=True)))
            except FrameError as exc:
                print(json.dumps({"error": str(exc), "frame": index}))
                return
        print(json.dumps({"frames": result}, allow_nan=False))
        return
    folder = args.folder
    if folder is None:
        import kagglehub
        folder = Path(kagglehub.dataset_download("shavaizbutt/ai-face-dataset-3000-images"))
    if not folder.is_dir():
        parser.error("Chọn thư mục đã giải nén từ Kaggle.")
    counts = collections.Counter(dict.fromkeys(
        ("one_usable_face", "missing", "multiple", "small", "invalid"), 0
    ))
    directories = collections.Counter()
    metadata = []
    for path in sorted(folder.rglob("*")):
        if path.is_file() and path.suffix.lower() in {".csv", ".json", ".jsonl", ".tsv", ".txt", ".xml", ".parquet"}:
            metadata.append(path.relative_to(folder).as_posix())
        if path.is_file() and path.suffix.lower() in {".jpg", ".jpeg", ".png", ".webp", ".bmp"}:
            directories[path.parent.relative_to(folder).as_posix()] += 1
            try:
                encoder.extract(path.read_bytes())
                counts["one_usable_face"] += 1
            except FrameError as exc:
                counts[str(exc)] += 1
            except (OSError, encoder.cv.error):
                counts["invalid"] += 1
    if not directories:
        parser.error("Không tìm thấy ảnh.")
    print(json.dumps({
        "images": sum(counts.values()),
        "outcomes": counts,
        "image_directory_count": len(directories),
        "largest_image_directories": directories.most_common(20),
        "metadata_file_count": len(metadata),
        "metadata_files": metadata[:30],
        "identity_accuracy": None,
    }, ensure_ascii=False))


if __name__ == "__main__":
    main()
