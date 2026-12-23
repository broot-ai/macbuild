# Инструкции: каждая тема открывается, ничего не вылезает за экран; «Новый файл» в студии создаёт и сохраняет файл
import os
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; O='/tmp/look'; os.makedirs(O,exist_ok=True); bad=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2); g=c.new_page(); g.on('pageerror',lambda e:bad.append(str(e)[:300]))
    over=lambda n:(lambda w:bad.append(f'{n} шире на {w}') if w>0 else None)(g.evaluate('document.documentElement.scrollWidth-innerWidth'))
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект'); g.wait_for_timeout(2500); g.screenshot(path=O+'/g-home.png',full_page=True); over('главная')
    for w in (320,390,1440):
        g.set_viewport_size({'width':w,'height':844}); g.goto(B+'/guide/'); g.wait_for_selector('h1:has-text("Инструкции")'); over(f'список {w}'); g.wait_for_timeout(2300); g.screenshot(path=f'{O}/g-list-{w}.png',full_page=True)
        ids=g.eval_on_selector_all('main ol a',"a=>a.map(x=>x.getAttribute('href'))")
        if len(ids)!=18: bad.append(f'тем {len(ids)}')
        for h in ids:
            g.goto(B+h); g.wait_for_selector('text=Все инструкции'); g.wait_for_timeout(150); over(h+f' {w}')
            for l in g.eval_on_selector_all('main a[href^="/guide/?t="]',"a=>a.map(x=>x.getAttribute('href'))"):
                if l not in ids: bad.append('битая ссылка '+l)
            if w==390: g.wait_for_timeout(1900); g.screenshot(path=f"{O}/g-{h.split('=')[1]}.png",full_page=True)
    g.set_viewport_size({'width':390,'height':844}); g.goto(B+'/guide/'); g.click('main >> text=Войти через GitHub'); g.click('text=Дальше'); g.wait_for_selector('h1:has-text("Создать репозиторий")')
    g.click('[aria-label="Поиск"]'); g.fill('dialog input','загрузить'); g.click('dialog >> text=Загрузить готовый код'); g.wait_for_selector('h1:has-text("Загрузить готовый код")')
    pid=c.request.post(B+'/api/projects',headers={'origin':B},data={'repo':'broot-ai/dalia','name':'Далия','mode':'xcode','root':'ios'}).json()['id']
    g.goto(f'{B}/studio/?p={pid}'); g.click('nav >> text=Код'); g.wait_for_selector('.cm-content'); g.click('section >> button:has-text(".swift"):visible >> nth=0'); g.click('button:has-text("Новый файл"):visible'); g.wait_for_timeout(300); g.screenshot(path=O+'/g-newfile.png')
    f=g.locator('dialog input')
    for v,t in (('','Напишите имя'),('App/One','расширение'),('App//x.swift','Проверьте путь'),('.github/workflows/a.yml','менять нельзя')):
        f.fill(v); g.click('dialog >> text=Создать файл'); g.wait_for_selector(f'dialog >> text={t}')
    f.fill('App/Views/SettingsView.swift'); g.click('dialog >> text=Создать файл'); g.wait_for_selector('.cm-content >> text=struct SettingsView'); g.wait_for_timeout(300); g.screenshot(path=O+'/g-made.png')
    g.click('header >> [aria-label^="Сохранить файлов"]'); g.wait_for_selector('text=Сохранено на GitHub'); fs=c.request.get(f'{B}/api/code/files?project={pid}').json()['files']
    if not any(x['path']=='App/Views/SettingsView.swift' for x in fs): bad.append('файл не сохранился')
    print('ПРОБЛЕМ',len(bad),bad)
