# Optimasi gambar untuk deploy: perkecil dimensi & kompresi JPEG/PNG di public/uploads.
# Pakai: python scripts/optimize_images.py [--out DIR] [--width 900] [--quality 78]
import io
import os
import sys

from PIL import Image

SRC = os.path.join('public', 'uploads')
MAX_WIDTH = 900
QUALITY = 78
OUT = None

args = sys.argv[1:]
if '--out' in args:
    OUT = args[args.index('--out') + 1]
if '--width' in args:
    MAX_WIDTH = int(args[args.index('--width') + 1])
if '--quality' in args:
    QUALITY = int(args[args.index('--quality') + 1])

target_root = OUT or SRC
total_before = 0
total_after = 0
count = 0
failed = []

for root, _dirs, files in os.walk(SRC):
    for name in files:
        ext = os.path.splitext(name)[1].lower()
        if ext not in ('.jpg', '.jpeg', '.png', '.webp'):
            continue
        path = os.path.join(root, name)
        rel = os.path.relpath(path, SRC)
        dest = os.path.join(target_root, rel) if OUT else path
        os.makedirs(os.path.dirname(dest), exist_ok=True)
        size_before = os.path.getsize(path)
        total_before += size_before
        try:
            with Image.open(path) as im:
                im = im.convert('RGB') if ext != '.png' else im.convert('RGBA')
                if im.width > MAX_WIDTH:
                    ratio = MAX_WIDTH / float(im.width)
                    im = im.resize((MAX_WIDTH, max(1, int(im.height * ratio))), Image.LANCZOS)
                buf = io.BytesIO()
                if ext == '.png':
                    im.save(buf, 'PNG', optimize=True)
                else:
                    # Ekstensi asli dipertahankan agar path di database tetap valid.
                    im.save(buf, 'JPEG', quality=QUALITY, optimize=True, progressive=True)
            data = buf.getvalue()
            if os.path.exists(dest) and dest != path:
                pass
            with open(dest, 'wb') as fh:
                fh.write(data)
            total_after += len(data)
            count += 1
        except Exception as exc:  # noqa: BLE001
            failed.append((rel, str(exc)))
            total_after += size_before

print('Gambar diproses : %d' % count)
print('Ukuran sebelum  : %.1f MB' % (total_before / 1048576.0))
print('Ukuran sesudah  : %.1f MB' % (total_after / 1048576.0))
if failed:
    print('Gagal           : %d' % len(failed))
    for rel, err in failed[:10]:
        print('  - %s: %s' % (rel, err))
