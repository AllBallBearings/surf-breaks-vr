# Screenshots of the running game, tiled into one picture. Needs Playwright, Pillow, Chrome and a server: python3 -m http.server 3000
# python3 tools/shot.py out.jpg W H cols < blocks.txt   (PORT=... for another port). Stdin blocks "query||setup js||camera js" split by "\n%%\n". Each query gets its own page; up to 4 at once.
import sys, os, asyncio, io
from playwright.async_api import async_playwright
from PIL import Image
out,W,H,cols=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4])
SEED="let s=809;Math.random=()=>((s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296);localStorage.clear();"
HELP=r"""()=>{window.run=(n,f)=>{for(let i=0;i<n;i++){f?.(i);G.frameStep(1/60);}};
window.toRide=(t=2)=>{G.setAuto(true);for(let i=0;i<60*40;i++){G.frameStep(1/60);if(G.S.state==='ride'&&G.S.ride.t>t)return i;}return -1;};
window.orbit=(az,el,d,ty=.8,fov=34)=>{const p=G.boardRoot.position,c=G.cam.clone();c.clearViewOffset();c.fov=fov;c.aspect=innerWidth/innerHeight;c.near=.02;c.updateProjectionMatrix();
 const a=az*Math.PI/180-Math.atan2(G.S.h[2],G.S.h[0]),e=el*Math.PI/180;c.position.set(p.x+Math.cos(a)*Math.cos(e)*d,p.y+ty+Math.sin(e)*d,p.z-Math.sin(a)*Math.cos(e)*d);c.lookAt(p.x,p.y+ty,p.z);c.updateMatrixWorld();window.CAM=c;};
window.free=(p,q,fov=60)=>{const c=G.cam.clone();c.clearViewOffset();c.fov=fov;c.aspect=innerWidth/innerHeight;c.updateProjectionMatrix();c.position.set(...p);c.lookAt(...q);c.updateMatrixWorld();window.CAM=c;};}"""
async def main():
    blocks=[[x.strip() for x in (l+'\n||\n||').split('||')[:3]] for l in sys.stdin.read().split('\n%%\n') if l.strip()]
    ims=[None]*len(blocks);groups={}
    for i,b in enumerate(blocks):groups.setdefault(b[0],[]).append(i)
    async with async_playwright() as p:
        br=await p.chromium.launch(channel='chrome',headless=True,args=['--use-angle=metal','--enable-gpu','--ignore-gpu-blocklist'])
        sem=asyncio.Semaphore(4)
        async def go(q,ids):
            async with sem:
                pg=await br.new_page(viewport={'width':W,'height':H});await pg.add_init_script(SEED);seen=set()
                def log(k,t):
                    if (k,t) not in seen: seen.add((k,t));print(f'[{q}] {k}: {t[:900]}')
                pg.on('console',lambda m:log(m.type,m.text) if m.type in('error','warning') else None);pg.on('pageerror',lambda e:log('PAGEERR',str(e)))
                try:
                    await pg.goto(f'http://localhost:{os.environ.get("PORT",3000)}/index.html?test=1&'+q)
                    try: await pg.wait_for_function("document.documentElement.dataset.ready||/Could not/.test(document.querySelector('#load p').textContent)",timeout=30000);assert await pg.evaluate('!!document.documentElement.dataset.ready')
                    except Exception: print(f'[{q}] NOT READY:',await pg.evaluate("document.querySelector('#load p').textContent"));ims[ids[0]]=Image.open(io.BytesIO(await pg.screenshot())).convert('RGB');return
                    await pg.evaluate(HELP)
                    for i in ids:
                        _,s,c=blocks[i]
                        r=await pg.evaluate('async()=>{window.CAM=null;window.OUT=undefined;'+s+'\n;'+c+'\n;if(window.CAM)G.R.render(G.scene,CAM);else G.render();return window.OUT}')
                        if r is not None: print(f'[{q}] #{i}:',r)
                        ims[i]=Image.open(io.BytesIO(await pg.screenshot())).convert('RGB')
                except Exception as e: print(f'[{q}] FAIL {str(e)[:600]}')
                finally: await pg.close()
        await asyncio.gather(*(go(q,i) for q,i in groups.items()))
        await br.close()
    rows=-(-len(ims)//cols);o=Image.new('RGB',(W*cols,H*rows))
    for i,m in enumerate(ims):
        if m:o.paste(m,(i%cols*W,i//cols*H))
    o.save(out,quality=88)
asyncio.run(main())
