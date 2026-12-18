"""Repaint generated/CC0 material photographs into UV atlases. Original work for this project. No network."""
from PIL import Image,ImageDraw,ImageFilter,ImageEnhance,ImageOps
import numpy as np,random,math
from pathlib import Path
A=Path(__file__).resolve().parent.parent/'assets';Q=A.parent/'qwen-out';R=random.Random(1449)
def atlas(path,arr,cols,rows):
    im=Image.new('RGB',(cols,rows));im.paste(arr,(0,0)) if False else None
    for i,data in arr.items():
        if data is not None: im.paste(data,(cols*i,0))
    im.save(path)
def split4(img):
    a=img.convert('RGB');w,h=a.size
    return [a.crop((x,y,x+w//2,y+h//2)).resize((512,512),Image.Resampling.LANCZOS) for y in (0,h//2) for x in (0,w//2)]
def tile_patch(img,x,y,w,h):
    rnd=random.Random(int(x*7+y*12+w*3+h))
    return img.crop((x,y,x+w,y+h)).resize((512,512),Image.Resampling.LANCZOS)
def mul(im,col):
    arr=np.array(im.convert('RGB')).astype(float);arr*=np.array(col);return Image.fromarray(np.uint8(np.clip(arr,0,255)))
def save(im,name):im.convert('RGB').save(A/name,optimize=True)
# four cloth/iron surfaces (independent atlas tiles)
m=split4(Image.open(Q/'materials.png'))
# cloth: padded quilt with forged domed fasteners and stitched overlapping rows
qu=ImageEnhance.Contrast(m[0]).enhance(1.33)
qu=ImageEnhance.Color(qu).enhance(.98)
# warped texture: add cloth weave + patina on top of studs
ar=np.array(qu).astype(float);h,w=ar.shape[:2];yy,xx=np.mgrid[0:h,0:w].astype(float)/512
ar[:,:] =ar*np.array([.67,.67,.78])
weave=(np.sin(xx*430)*1.8+np.cos(yy*330)*1.4+np.sin((xx+yy)*115)*2.5)[:,:,None]
noise=np.random.default_rng(1449).normal(0,2,(h,w,1));ar+=weave+noise
save(Image.fromarray(np.uint8(np.clip(ar,0,255))),'cloth_packed.jpg')
# solid iron plates for pauldrons and tassets · scaled offset rows made into bumped lambrequins
sc=ImageEnhance.Brightness(m[1]).enhance(.92)
# actual scale textures carry alternating surface tones, darken valley and blue-black cold patina.
ar=np.array(sc).astype(float);yy,xx=np.mgrid[0:512,0:512].astype(float)/512
ar*=np.array([.89,.985,1.09]);ar*=(1+.10*np.cos((yy-.21)*8*np.pi)+.08*np.sin(xx*2*np.pi))[:,:,None];ar+=np.random.default_rng(8).normal(0,2.4,(512,512,1))
save(Image.fromarray(np.uint8(np.clip(ar,0,255))),'lamellar_packed.jpg')
# deep crimson scarf/under robe from dyed hemp, fibrous warp and mottled grime
f=m[2];ar=np.array(ImageEnhance.Contrast(f).enhance(1.23)).astype(float);ar*=np.array([.77,.58,.56]);yy,xx=np.mgrid[0:512,0:512].astype(float)/512
ar+=(np.sin(xx*560)*4+np.sin(yy*480)*3.2+np.sin(xx*160+yy*170)*3.2)[:,:,None]+np.random.default_rng(2).normal(0,3.3,(512,512,1));ar*=(1+.15*np.sin(xx*6.2+yy*2.5)*np.sin(yy*4.5+1.2))[:,:,None]
save(Image.fromarray(np.uint8(np.clip(ar,0,255))),'vermilion_packed.jpg')
# old brown leather
le=ImageEnhance.Contrast(m[3]).enhance(1.12);ar=np.array(le).astype(float);ar*=np.array([.94,.90,.85]);ar+=np.random.default_rng(1).normal(0,2,(512,512,1))
save(Image.fromarray(np.uint8(np.clip(ar,0,255))),'hide_packed.jpg')
# gloves: refined to dry rough salt-worn flesh; tone matched skin using generated hands (CC0 eye map kept separate)
h=Image.open(Q/'hands.png').convert('RGB');ar=np.array(h).astype(float)
# mild warm brown patina and age variation, keep nails/palms natural
yy,xx=np.mgrid[0:512,0:512].astype(float)/512
ar*=np.array([.91,.84,.78]);ar*= (1+.085*np.cos(yy*3*math.pi)*np.cos(xx*2*math.pi+.6))[:,:,None];ar+=np.random.default_rng(3).normal(0,1.9,(512,512,1))
save(Image.fromarray(np.uint8(np.clip(ar,0,255))),'hands_packed.png')
print('cloth, plate, red linen, leather and working hands painted')
