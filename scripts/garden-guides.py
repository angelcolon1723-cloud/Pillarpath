"""Bake MakeHuman core meshes into compact, pre-fitted Garden guides.
Requires Python 3, numpy and Pillow. Pass the extracted makehuman-data package path.
"""
import hashlib,json,sys,struct,tarfile,tempfile,urllib.request
from pathlib import Path
import numpy as np
from PIL import Image

out=Path(__file__).resolve().parents[1]/'public/plaza'
# Use only data, never execute code from the source archive.
if len(sys.argv)>1:
    root=Path(sys.argv[1])
else:
    scratch=tempfile.TemporaryDirectory()
    archive=Path(scratch.name)/"data.tgz"
    urllib.request.urlretrieve("https://registry.npmjs.org/makehuman-data/-/makehuman-data-0.0.2.tgz",archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!="86f5d0072e2701031f8bb71606d9b948fc82ccca36a304661b0a46395b9d9e5e":
        raise RuntimeError("Model data checksum mismatch")
    with tarfile.open(archive) as src:
        src.extractall(scratch.name,filter="data")
    root=Path(scratch.name)/"package"
data=root/'public/data'
def read(path):
    return json.loads(path.read_text())
base=read(data/'models/human_full_size.json')
joints=read(root/'src/json/rigs/default.json')['joints']
keys=sorted(read(root/'src/json/targets/target-list.json')['targets'])
targets=np.memmap(data/'targets/targets.bin',mode='r',dtype='<i2',shape=(len(keys),19158,3))
def delta(name):
    return targets[keys.index('data/targets/'+name+'.target')]*.001
def load(name):
    file=next(data.glob('proxies/*/'+name+'/*.json'))
    return read(file),file.parent
def texture(path,name,size):
    img=Image.open(path)
    img.thumbnail((size,size),Image.Resampling.LANCZOS)
    img.save(out/('guide-'+name+'.webp'),quality=89)
names=['root','spine03','neck01','head']+[part+'.'+s for s in 'LR' for part in ['upperleg01','lowerleg01','foot','upperarm01','lowerarm01','wrist']]
def remap(i):
    while i>=0:
        b=base['bones'][i]
        n=b['name'].split('____')[0]
        if n in names:return names.index(n)
        i=b['parent']
    return 0
mapping=np.array([remap(i) for i in range(len(base['bones']))])
def bake(index,skin,suit,shoe):
    buf=bytearray()
    def put(values,dtype='<f4'):
        buf.extend(np.asarray(values,dtype=dtype).tobytes())
    race,gender=skin.split('_')
    v=np.array(base['vertices']).reshape(-1,3)+delta('macrodetails/'+race+'-'+gender+'-young')
    pivot=np.array([v[joints[n+'____head']].mean(0) for n in names])
    # Keep the original guide buffers byte stable. The optional articulation
    # file restores the source rig indices in the original vertex order.
    digits=['finger%d-%d.%s'%(i,k,side) for side in "LR" for i in range(1,6) for k in range(1,4)]
    points=[v[joints[n+'____head']].mean(0).round(5).tolist() for n in digits]
    def finger(i):
        while i>=0:
            b=base['bones'][i]
            n=b['name'].split('____')[0]
            if n in digits:return len(names)+digits.index(n)
            i=b['parent']
        return 0
    digitMap=np.array([finger(i) for i in range(len(base['bones']))])
    expr='expression/units/'+race+'/'
    morphs=[delta(expr+'mouth-corner-puller'),delta(expr+'eye-left-closure')+delta(expr+'eye-right-closure'),delta('nose/nose-scale-horiz-incr')]
    texture(next((data/('skins/young_'+skin)/'textures').glob('*diffuse*.png')),skin,2048)
    mask=np.logical_or(*[load(n)[0]['metadata']['deleteVerts'] for n in [suit,shoe]])
    attrs=[]
    for name in [skin,suit,shoe,'HighPolyEyes','eyebrow001','ponytail01','short02','bob01']:
        if name==skin:
            a,p=base,v
        else:
            a,path=load(name)
            p=(v[a['ref_vIdxs']]*np.array(a['weights'])[:,:,None]).sum(1)+a['offsets']
            if name=='bob01':
                # Sweep the fringe away from the eye, keeping the parting and hairline.
                eye=pivot[3]
                falloff=np.clip((eye[1]+.94-p[:,1])/.67,0,1)
                fringe=np.clip((p[:,2]-eye[2]-.25)/.6,0,1)*np.clip((.36-p[:,0])/.36,0,1)
                p[:,0]-=.48*falloff*fringe*np.exp(-((p[:,0]+.18)/.46)**2)
            if name==suit:
                p[:,2]+=.024*np.sign(p[:,2])*(p[:,1]>pivot[1,1])
            img=a['materials'][0]['mapDiffuse']
            if name=='HighPolyEyes':img='textures/brown_eye.png'
            texture(path/img,name,1024 if name==suit else 512)
            if name==suit and 'mapNormal' in a['materials'][0]:texture(path/a['materials'][0]['mapNormal'],name+'-normal',512)
        faces=a['faces']
        pos=0
        pairs={}
        tris=[]
        while pos<len(faces):
            code=faces[pos]
            assert code in (10,11),code
            n=3+(code&1)
            vs=faces[pos+1:pos+1+n]
            mat=faces[pos+n+1]
            uv=faces[pos+n+2:pos+2*n+2]
            pos+=2*n+2
            if a is base and (mat!=0 or mask[vs].all() or p[vs,1].max()<-3):continue
            # Discard the hidden sock cuffs under the full-length trousers.
            if name==shoe and p[vs,1].min()>pivot[6,1]+.44:continue
            f=[pairs.setdefault(pair,len(pairs)) for pair in zip(vs,uv)]
            tris.extend(f[:3])
            if n==4:tris.extend([f[2],f[3],f[0]])
        ids,uvs=np.array(list(pairs)).T
        w=np.array(a['skinWeights']).reshape(len(p),-1)[ids]
        bones=mapping[np.array(a['skinIndices']).reshape(len(p),-1)[ids]]
        if a is base:
            labels=digitMap[np.array(a['skinIndices']).reshape(len(p),-1)[ids]]
            edits=[[int(row),int(slot),int(labels[row,slot])] for row,slot in zip(*np.nonzero(labels*(w>0)))]
            (out/('guide-%d-hands.json'%index)).write_text(json.dumps(dict(pivots=points,edits=edits),separators=(',',':'))+'\n')
        if name in ['eyebrow001','HighPolyEyes','ponytail01','short02','bob01']:bones[:]=3
        if name==shoe:
            bones[:]=np.where(p[ids,0:1]>0,6,12)
            bottom=float(p[ids,1].min())
        def pad(arr):
            return np.pad(arr,((0,0),(0,4-arr.shape[1])))
        put(p[ids])
        put(np.array(a['uvs'][0]).reshape(-1,2)[uvs])
        put(pad(bones),'u1')
        put(np.rint(pad(w)*255),'u1')
        if a is base:
            top=float(p[ids,1].max())
            for m in morphs:put(np.rint(m[ids]*10000),'<i2')
        put(tris,'<u2')
        while len(buf)%4:buf.append(0)
        attrs.append([name,len(ids),len(tris)])
    head=json.dumps(dict(parts=attrs,pivots=pivot.tolist(),bottom=bottom,top=top)).encode()
    head+=b' '*(-len(head)%4)
    (out/f'guide-{index}.bin').write_bytes(struct.pack('<I',len(head))+head+buf)
    print(index,top,bottom,len(buf))
for i,row in enumerate([('african_female','female_casualsuit01','shoes05'),('caucasian_male','male_casualsuit01','shoes06'),('asian_female','female_casualsuit01','shoes06')]):
    bake(i,*row)
