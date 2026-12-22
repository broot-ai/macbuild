# Снимки оформления после входа: меню, проекты, запуски, шаги сборки
import os,re
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; M='http://localhost:8899'; O='/tmp/look'; os.makedirs(O,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(); errs=[]
    c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True); g=c.new_page(); g.on('pageerror',lambda e:errs.append(str(e)[:300]))
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект')
    post=lambda u,d:g.evaluate("([u,d])=>fetch('/api'+u,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(d)}).then(r=>r.json())",[u,d])
    pr=post('/projects',{'repo':'broot-ai/dalia','name':'Saya-IPA','mode':'xcode'}); ids=[]
    for s in ['bad','ok','hold']:
        g.request.get(M+'/_set?s='+s); r=post('/builds',{'project':pr['id'],'sim':{'fast':s=='bad'}}); ids.append(r['id'])
        for _ in range(4 if s!='hold' else 1): g.evaluate("i=>fetch('/api/builds/'+i).then(r=>r.json())",r['id'])
    pages={'projects':'/','runs':'/builds/','live':'/builds/?id='+ids[2]}
    def snap(tag):
        for n,u in pages.items():
            g.goto(B+u); g.wait_for_timeout(1800); g.screenshot(path=f'{O}/{n}-{tag}.png'); print(tag,n,'лишняя ширина',g.evaluate('document.documentElement.scrollWidth-innerWidth'))
    snap('390'); g.click('[aria-label="Меню"]'); g.wait_for_timeout(700); g.screenshot(path=f'{O}/drawer-390.png'); g.keyboard.press('Escape')
    g.request.get(M+'/_set?s=bad'); g.evaluate("i=>fetch('/api/builds/'+i)",ids[0]); g.evaluate("i=>fetch('/api/builds/'+i)",ids[0])
    g.goto(B+'/builds/?id='+ids[0]); g.wait_for_timeout(2500); g.screenshot(path=f'{O}/bad-390.png',full_page=True)
    g.goto(B+'/install/'); g.wait_for_timeout(1500); g.screenshot(path=f'{O}/install-390.png'); g.goto(B+'/studio/?p='+pr['id']); g.wait_for_timeout(2500); g.screenshot(path=f'{O}/studio-390.png')
    g.request.get(M+'/_set?s=hold'); g.set_viewport_size({'width':320,'height':640}); snap('320'); g.set_viewport_size({'width':1440,'height':900}); snap('1440')
    g.goto(B+'/builds/'); g.wait_for_timeout(1200); g.click('main >> text=Собрать'); g.wait_for_selector('text=Новая сборка'); print('форма сборки есть')
    print('ошибки',errs)
