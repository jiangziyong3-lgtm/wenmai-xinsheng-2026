"""Use the already installed local Qwen-image service for original project textures. Runs are serialized."""
import sys,json,time,urllib.request,urllib.parse,uuid,argparse
from pathlib import Path
BASE='http://127.0.0.1:8188'
def get(p):
    with urllib.request.urlopen(BASE+p,timeout=30) as r:return json.load(r)
def post(p,d):
    with urllib.request.urlopen(urllib.request.Request(BASE+p,json.dumps(d).encode(),{'Content-Type':'application/json'}),timeout=30) as r:return json.load(r)
def up(path):
    bd=uuid.uuid4().hex
    body=(f'--{bd}\r\nContent-Disposition: form-data; name="image"; filename="reference-{path.name}"\r\nContent-Type: image/png\r\n\r\n'.encode()+path.read_bytes()+f'\r\n--{bd}--\r\n'.encode())
    r=urllib.request.urlopen(urllib.request.Request(BASE+'/upload/image',body,{'Content-Type':'multipart/form-data; boundary='+bd}),timeout=30);d=json.load(r);return '/'.join(filter(None,[d.get('subfolder'),d['name']]))
ap=argparse.ArgumentParser();ap.add_argument('prompt');ap.add_argument('out');ap.add_argument('--size',type=int,default=512);ap.add_argument('--steps',type=int,default=25);ap.add_argument('--edit',type=Path);ap.add_argument('--seed',type=int,default=1387);ap.add_argument('--wait',type=int,default=520);a=ap.parse_args()
while get('/queue').get('queue_running') or get('/queue').get('queue_pending'):time.sleep(3)
p={'1':{'class_type':'UnetLoaderGGUF','inputs':{'unet_name':'qwen-image-2.1-UC-Q4_K_M.gguf'}},'2':{'class_type':'CLIPLoader','inputs':{'clip_name':'qwen3vl_8b_int8_convrot.safetensors','type':'qwen_image','device':'default'}},'3':{'class_type':'VAELoader','inputs':{'vae_name':'qwen_image_2.1_vae_bf16.safetensors'}},'4':{'class_type':'TextEncodeQwenImage21','inputs':{'clip':['2',0],'prompt':a.prompt,'negative_prompt':'','resolution':a.size}},'5':{'class_type':'QwenImage21Cache','inputs':{'model':['1',0],'device':'cpu','dtype':'default'}},'6':{'class_type':'KSampler','inputs':{'model':['5',0],'positive':['4',0],'negative':['4',1],'latent_image':['8',0],'seed':a.seed,'steps':a.steps,'cfg':1.0,'sampler_name':'euler','scheduler':'simple','denoise':1.0}},'7':{'class_type':'VAEDecode','inputs':{'samples':['6',0],'vae':['3',0]}},'8':{'class_type':'EmptyLatentImage','inputs':{'width':a.size,'height':a.size,'batch_size':1}},'9':{'class_type':'SaveImage','inputs':{'images':['7',0],'filename_prefix':'Qwen21/'+Path(a.out).stem}}}
if a.edit:
    ref=up(a.edit);p['8']={'class_type':'LoadImage','inputs':{'image':ref}};p['4']['inputs'].update({'images.image_1':['8',0],'vae':['3',0]});p['6']['inputs']['latent_image']=['4',2]
print('SUBMIT',p['9']['inputs']['filename_prefix'],flush=True)
try: pid=post('/prompt',{'prompt':p,'client_id':'WENMAI-OWNED'})['prompt_id']
except urllib.error.HTTPError as e:print(e.read().decode()[:1200]);raise SystemExit(1)
start=time.monotonic()
while time.monotonic()-start<a.wait:
    h=get('/history/'+pid)
    if pid in h:break
    time.sleep(3)
else:print('STILL RUNNING',pid);raise SystemExit(2)
item=h[pid];print('STATUS',item['status']['status_str'],'SECONDS',round(time.monotonic()-start));
if item['status']['status_str']=='success':
    out=item['outputs']['9']['images'][0]
    with urllib.request.urlopen(BASE+'/view?'+urllib.parse.urlencode(out),timeout=30) as r:Path(a.out).write_bytes(r.read())
    print('SAVED',a.out,out);Path(a.out+'.json').write_text(json.dumps({'prompt':a.prompt,'edit_reference':str(a.edit) if a.edit else None,'version':'Qwen-Image-2.1 local','seed':a.seed,'output':out},ensure_ascii=False,indent=2),encoding='utf8')
else: print(str(item['status'])[:1200]);raise SystemExit(1)
