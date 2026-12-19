"""Extract direction-dependent Kayseri sightlines from Mapzen Terrarium terrain.
Usage: python scripts/horizon.py /path/to/tiles (files named X-Y.png at z10).
Requires numpy and rasterio. North is sample zero, proceeding clockwise.
"""
import json
import math
import sys
from pathlib import Path
import numpy as np
import rasterio

def elevation(x,y):
    with rasterio.open(Path(sys.argv[1])/f'{x}-{y}.png') as tile:
        r,g,b = tile.read([1,2,3]).astype(float)
        return r*256 + g + b/256 - 32768

dem = np.block([[elevation(x,y) for x in range(611,615)] for y in range(391,394)])
lat = math.radians(38.725)
cx = ((35.5+180)/360*1024-611)*256-0.5
cy = ((1-math.asinh(math.tan(lat))/math.pi)*512-391)*256-0.5
scale = math.cos(lat)*40075017/(256*1024)
eye = dem[round(cy),round(cx)] + 6
result = []
for i in range(1440):
    phi = math.pi*i/720
    distance = np.arange(2500,40000,65)
    x = cx+np.sin(phi)*distance/scale
    y = cy-np.cos(phi)*distance/scale
    a,b = x.astype(int),y.astype(int)
    u,v = x-a,y-b
    h = ((1-u)*dem[b,a]+u*dem[b,a+1])*(1-v)+((1-u)*dem[b+1,a]+u*dem[b+1,a+1])*v
    slopes = (h-eye-distance**2/12742000)/distance
    result.append([int(round(10000*np.max(slopes[distance<=r]))) for r in (8500,16700,40000)])
print('Peak bearing',np.argmax(np.max(result,axis=1))/4,'degrees')
Path('src/lib/horizon.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
