from pathlib import Path
import collections
import gzip
import hashlib
import json
import struct
import tempfile
from urllib.request import urlopen

import numpy as np
from PIL import Image, ImageDraw, ImageFont

BASE = "https://raw.githubusercontent.com/zalandoresearch/fashion-mnist/master/data/fashion/"
FILES = {
    "train-images-idx3-ubyte.gz":"8d4fb7e6c68d591d4c3dfef9ec88bf0d",
    "train-labels-idx1-ubyte.gz":"25c81989df183df01b3e8a0aad5dffbe",
    "t10k-images-idx3-ubyte.gz":"bef4ecab320f06d8554ea6380940ec79",
    "t10k-labels-idx1-ubyte.gz":"bb300cfdad3c16e7a12a480ee83cd310",
}
LABELS = ["T-shirt/top","Trouser","Pullover","Dress","Coat","Sandal","Shirt","Sneaker","Bag","Ankle boot"]

def load_idx(name):
    cache = Path(tempfile.gettempdir()) / ("chebli-portfolio-fashion-"+name)
    if cache.exists():
        payload = cache.read_bytes()
    else:
        with urlopen(BASE+name,timeout=30) as stream:
            payload = stream.read()
    if hashlib.md5(payload).hexdigest() != FILES[name]:
        raise ValueError("Dataset checksum mismatch: "+name)
    cache.write_bytes(payload)
    data = gzip.decompress(payload)
    magic,count = struct.unpack_from(">II",data)
    if magic == 2049:
        values = np.frombuffer(data,dtype=np.uint8,offset=8)
        return values.reshape(count)
    if magic == 2051:
        rows,cols = struct.unpack_from(">II",data,8)
        values = np.frombuffer(data,dtype=np.uint8,offset=16)
        return values.reshape(count,rows*cols)
    raise ValueError("Unknown IDX data type")

def font(size, bold=False):
    return ImageFont.truetype("C:/Windows/Fonts/"+("segoeuib.ttf" if bold else "segoeui.ttf"),size)

if __name__ == "__main__":
    train = load_idx("train-images-idx3-ubyte.gz")
    train_y = load_idx("train-labels-idx1-ubyte.gz")
    test = load_idx("t10k-images-idx3-ubyte.gz")
    test_y = load_idx("t10k-labels-idx1-ubyte.gz")
    centroids = np.stack([train[train_y==label].mean(axis=0,dtype=np.float32) for label in range(10)])
    # The shared squared norm of each test image does not affect the closest centroid.
    distances = np.square(centroids).sum(axis=1) - 2*(test.astype(np.float32) @ centroids.T)
    predicted = distances.argmin(axis=1)
    pairs = collections.Counter((int(t),int(p)) for t,p in zip(test_y,predicted) if t != p)
    common = pairs.most_common(6)
    assets = Path(__file__).resolve().parent / "assets"
    gallery = Image.new("RGB",(900,590),"#f3f4eb")
    draw = ImageDraw.Draw(gallery)
    draw.text((30,23),"Where the model gets it wrong",fill="#16251f",font=font(29,True))
    draw.text((30,66),"Fashion-MNIST · nearest-centroid baseline",fill="#52625a",font=font(18))
    examples = []
    for i,((actual,prediction),count) in enumerate(common):
        index = int(np.flatnonzero((test_y==actual) & (predicted==prediction))[0])
        x,y = 30+285*(i%3),119+217*(i//3)
        draw.rounded_rectangle((x,y,x+265,y+197),5,fill="#fffef8",outline="#c9d2c5")
        image = Image.fromarray(test[index].reshape(28,28)).resize((105,105),Image.Resampling.NEAREST)
        gallery.paste(image.convert("RGB"),(x+13,y+14))
        draw.text((x+13,y+129),"Actual: "+LABELS[actual],fill="#16251f",font=font(17,True))
        draw.text((x+13,y+157),"Predicted: "+LABELS[prediction],fill="#52625a",font=font(17))
        examples.append({"actual":LABELS[actual],"predicted":LABELS[prediction],"count":count,"exampleIndex":index})
    draw.text((30,555),"Images: Fashion-MNIST, Zalando SE (MIT). See the bundled upstream license.",fill="#52625a",font=font(16))
    gallery.save(assets/"fashion-errors.png")
    result = {"accuracy":float((predicted == test_y).mean()),"trainingCount":len(train),"testCount":len(test),"cases":examples}
    (assets/"fashion-results.json").write_text(json.dumps(result,indent=2)+"\n",encoding="utf-8")
    license_url = "https://raw.githubusercontent.com/zalandoresearch/fashion-mnist/master/LICENSE"
    with urlopen(license_url,timeout=30) as stream:
        (assets/"fashion-mnist-license.txt").write_bytes(stream.read())
    print(json.dumps(result,indent=2))

