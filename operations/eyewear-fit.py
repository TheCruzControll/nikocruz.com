from pathlib import Path
import sys
from xml.etree import ElementTree

folder = Path(sys.argv[1]) if len(sys.argv) > 1 else Path.home() / 'Downloads' / 'Model'
data = []
for shape in ['Heart', 'Star']:
    name = f'AccessoryGlass{shape}0'
    path = folder / f'{name}.Nin_NX_NVN' / f'{name}.dae'
    arrays = ElementTree.parse(path).findall('.//{*}geometry/{*}mesh/{*}source/{*}float_array')
    points = [float(n) for array in arrays if array.get('id', '').endswith('-position-array')
              for n in array.text.split()]
    if len(points) < 30 or len(points) % 3:
        raise ValueError(f'Unexpected mesh layout in {path}')
    width, height, depth = (max(points[i::3]) - min(points[i::3]) for i in range(3))
    if not (0 < depth < height < width):
        raise ValueError(f'Unexpected frame orientation in {path}')
    data.append(f'export const {shape.lower()}Ratio = {height / width:.5f}')
Path('src/guys/eyewear-fit.mjs').write_text('\n'.join(data) + '\n')
