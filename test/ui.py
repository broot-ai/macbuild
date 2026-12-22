# Полный путь вайбкодера на имитации GitHub: код, запуск, ошибка, ИИ, исправление, возврат версии.
import urllib.request, json, os, zipfile, io
from playwright.sync_api import sync_playwright
from PIL import Image
B='http://localhost:8787'; M='http://localhost:8899'; O='/tmp/shots'; os.makedirs(O,exist_ok=True)
get=lambda u: json.load(urllib.request.urlopen(M+u))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':1440,'height':900},accept_downloads=True,permissions=['clipboard-read','clipboard-write']); g=c.new_page(); errs=[]
    g.on('pageerror',lambda e:errs.append(('js',g.url,str(e)[:300]))); g.on('console',lambda m:m.type=='error' and errs.append(('log',g.url,m.text[:200])))
    def shot(n,pg=None,wait=400):
        pg=pg or g; pg.wait_for_timeout(wait); pg.screenshot(path=f'{O}/{n}.png'); o=pg.evaluate('document.documentElement.scrollWidth-innerWidth'); o>0 and print('!! шире экрана',n,o)
    g.goto(B); g.wait_for_selector('h1'); shot('guest-d')
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект')
    # старт с нуля
    g.click('button:has-text("Новый проект") >> nth=0'); g.wait_for_selector('dialog select'); g.select_option('dialog select >> nth=0','broot-ai/new-app'); g.wait_for_selector('text=Чистое приложение'); g.fill('dialog input >> nth=0','Мой "трекер"'); shot('form'); g.click('text=Создать приложение'); g.wait_for_selector('.cm-content'); print('старт:',list(get('/_repo?r=new-app'))); print(get('/_repo?r=new-app')['project.yml'][250:420])
    # существующий проект
    g.goto(B); g.click('button:has-text("Новый проект")'); g.wait_for_selector('dialog select'); g.select_option('dialog select >> nth=0','broot-ai/dalia'); g.wait_for_selector('text=Нашли проект Xcode'); g.click('text=Открыть в студии'); g.wait_for_selector('.cm-content >> text=ContentView'); shot('empty-d'); url=g.url
    # правка и черновик переживает перезагрузку
    g.click('.cm-content >> text=Foo'); g.keyboard.press('End'); g.keyboard.type(' // проба'); g.wait_for_selector('text=не сохранено'); g.reload(); g.wait_for_selector('.cm-content >> text=проба'); print('черновик жив')
    get('/_set?s=bad'); g.click('header >> text=Запустить'); g.wait_for_selector('text=Mac собирает проект',timeout=30000); shot('live-d'); print('сохранено при запуске:','проба' in get('/_repo?r=dalia')['ios/Demo/ContentView.swift'], 'файл сборки:','.github/workflows/vibemac.yml' in get('/_repo?r=dalia'))
    g.wait_for_selector('section >> text=Исправить с ИИ',timeout=40000); g.wait_for_selector('.cm-content >> text=проба',timeout=5000); shot('bad-d')
    g.click('button:has-text("строка 5")'); g.wait_for_timeout(300); print('курсор:',g.inner_text('.cm-activeLine'),'| метка',g.locator('.cm-lint-marker-error').count())
    g.click('text=Исправить с ИИ >> nth=0'); g.click('text=Скопировать задачу'); g.wait_for_selector('text=Задача скопирована'); t=g.evaluate('navigator.clipboard.readText()'); print('--- задача ИИ ---\n'+t+'\n---')
    bad='=== FILE: ios/Demo/ContentView.swift ===\n```swift\nstruct A {\n// ... остальной код без изменений\n}\n```\n=== FILE: ios/Demo/New.swift ===\n```\nlet a = 1\n```'
    g.fill('[aria-label="Ответ ИИ"]',bad); g.wait_for_selector('text=сократил'); print('предупреждения:',g.locator('aside p[role=alert]').all_inner_texts())
    fix='Заменил Foo.\n\n=== FILE: ios/Demo/ContentView.swift ===\n```swift\nimport SwiftUI\n\nstruct ContentView: View {\n    var body: some View {\n        Text("Привет")\n    }\n}\n```\nГотово!'
    g.fill('[aria-label="Ответ ИИ"]',fix); g.wait_for_selector('text=Вставить в проект: 1'); shot('ai-d'); g.click('text=Вставить в проект: 1'); g.wait_for_selector('.cm-content >> text=Привет')
    # кто-то поменял файл на GitHub
    get('/_push'); g.click('header button:has-text("Сохранить")'); g.wait_for_selector('text=Код изменился на GitHub'); shot('clash-d'); g.wait_for_timeout(600); g.click('text=Оставить мои правки'); g.wait_for_selector('text=Ваши правки сохранены'); print('после конфликта:','Привет' in get('/_repo?r=dalia')['ios/Demo/ContentView.swift'])
    get('/_set?s=ok'); g.click('header >> text=Запустить'); g.wait_for_selector('text=iPhone 17, iOS 26.5',timeout=45000); g.click('role=tab[name=Файлы]'); g.wait_for_selector('.cm-content >> text=Привет',timeout=5000); shot('ok-d',wait=900)
    g.click('role=tab[name=Версии]'); g.wait_for_selector('text=Чужая правка'); shot('ver-d'); g.locator('button:has-text("Вернуть")').last.click(); g.click('dialog >> button:has-text("Вернуть")'); g.wait_for_selector('text=Версия возвращена'); g.wait_for_selector('.cm-content >> text=Foo',timeout=6000); print('возврат:','Foo()' in get('/_repo?r=dalia')['ios/Demo/ContentView.swift'])
    g.wait_for_selector('text=Код с тех пор изменился')
    pid=url.split('p=')[1]; bid=[x for x in c.request.get(B+'/api/builds').json() if x['status']=='success'][0]['id']; J=lambda path,d:(lambda r:(r.status,r.json().get('error','')[:60]))(c.request.post(B+path,headers={'origin':B},data=d))
    for path in ['.github/workflows/x.yml','../a','a//b','/a']: print('запрет',path,J('/api/code/save',{'project':pid,'files':[{'path':path,'text':'x','was':None}]}))
    print('чужой',J('/api/code/save',{'project':'zz','files':[]}),b.new_context().request.get(f'{B}/api/code/files?project={pid}').status)
    g.goto(f'{B}/screenshots/?build={bid}'); g.wait_for_selector('[aria-label=Предпросмотр]'); g.fill('textarea','Учите арабский каждый день'); shot('store-d',wait=1200)
    with g.expect_download() as d: g.click('button:has-text("Скачать этот")')
    d.value.save_as(O+'/store.png'); print('снимок',Image.open(O+'/store.png').size)
    for n in ['','builds/','builds/?id='+bid,'toolkit/','storage/','settings/','admin/','ipa/']: g.goto(f'{B}/{n}'); g.wait_for_selector('h1'); shot('p-'+(n.split('/')[0] or 'home')+('-one' if 'id=' in n else ''),wait=900)
    g.goto(B+'/ipa/'); g.set_input_files('input[type=file]','/tmp/test.ipa'); g.wait_for_selector('text=Состояние сборки')
    for i in ['plist','json','swift','assets','icon','color','device','crash','log','size','deep','universal','a11y','privacy']: g.goto(f'{B}/toolkit/?tool={i}'); g.wait_for_selector('h1')
    # телефон
    m=b.new_context(viewport={'width':390,'height':844},storage_state=c.storage_state(),has_touch=True).new_page(); m.on('pageerror',lambda e:errs.append(('js-m',str(e)[:300])))
    m.goto(url); m.wait_for_selector('text=iPhone 17, iOS 26.5',timeout=20000); shot('m-phone',m,900)
    for n,t in [('m-code','Код'),('m-issues','Ошибки'),('m-ai','ИИ'),('m-ver','Версии')]: m.click(f'nav >> text={t}'); shot(n,m,700)
    m.click('nav >> text=Код'); m.click('section button >> nth=0'); shot('m-files',m)
    for n in ['','toolkit/','builds/']: m.goto(f'{B}/{n}'); m.wait_for_selector('h1'); shot('m-'+(n.strip('/') or 'home'),m,800)
    k=b.new_context(viewport={'width':390,'height':844}).new_page(); k.goto(B); k.wait_for_selector('h1'); shot('m-guest',k)
    print('ERR',*errs,sep='\n')
