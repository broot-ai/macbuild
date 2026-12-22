# Бургер, путь новичка, загрузка ZIP, проверка до сборки и сообщения в Telegram (Telegram здесь ненастоящий)
import json,os,re,urllib.request,zipfile
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; M='http://localhost:8899'; O='/tmp/look'; os.makedirs(O,exist_ok=True); bad=[]
get=lambda u: json.load(urllib.request.urlopen(u))
def ok(name,v):
    print('да ' if v else 'НЕТ',name)
    if not v: bad.append(name)
def mk(p,files):
    with zipfile.ZipFile(p,'w',zipfile.ZIP_DEFLATED) as z:
        for n,t in files.items(): z.writestr(n,t)
PNG=bytes(range(256))*40
mk('/tmp/look/app.zip',{'MyApp-main/project.yml':'targets:\n  App:\n    platform: iOS\n    deploymentTarget: "26.0"\n','MyApp-main/App/Main.swift':'import SwiftUI // привет\n','MyApp-main/App/Й/Экран.swift':'// ё\n','MyApp-main/App/icon.png':PNG,'MyApp-main/.env':'KEY=1','MyApp-main/node_modules/x/a.js':'1','__MACOSX/MyApp-main/._a':'1','MyApp-main/.github/workflows/x.yml':'a','MyApp-main/big.swift':'// '+'a'*1100000+'\n'})
mk('/tmp/look/part.zip',{'ios/Demo/ContentView.swift':'// новая\n','ios/Demo/New.swift':'// ещё\n'})
def hook(secret,upd): return urllib.request.urlopen(urllib.request.Request(B+'/api/tg',json.dumps(upd).encode(),{'content-type':'application/json','x-telegram-bot-api-secret-token':secret})).status
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True); g=c.new_page(); g.on('pageerror',lambda e:bad.append(str(e)[:300]))
    shot=lambda n:(g.wait_for_timeout(500),g.screenshot(path=f'{O}/x-{n}.png'),ok(f'{n}: не шире экрана',g.evaluate('document.documentElement.scrollWidth-innerWidth')<=0))
    post=lambda u,d:c.request.post(B+u,headers={'origin':B},data=d)
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект'); g.wait_for_timeout(2200); shot('home')
    ok('нижнего меню нет',g.locator('nav[aria-label="Главное"]').count()==0)
    g.click('[aria-label="Меню"]'); g.wait_for_selector('dialog >> text=Инструкции'); shot('menu'); g.click('dialog >> text=Запуски'); g.wait_for_url('**/builds/'); g.wait_for_timeout(300); ok('меню закрылось',g.locator('dialog[open]').count()==0)
    # ZIP в пустой репозиторий
    g.goto(B+'/'); g.click('text=Новый проект'); g.select_option('dialog select','broot-ai/new-app'); g.click('text=У меня есть ZIP'); shot('zip-form')
    g.set_input_files('dialog input[type=file]','/tmp/look/app.zip'); g.wait_for_selector('text=Загрузить в проект'); t=g.inner_text('dialog'); ok('посчитал файлы',"5 файлов" in t); ok('ключи не берёт','.env' in t); shot('zip-plan')
    g.click('text=Загрузить в проект'); g.wait_for_selector('text=Нашли проект Xcode',timeout=20000); shot('zip-done')
    r=get(M+'/_repo?r=new-app'); ok('папки на месте',set(r)=={'README.md','project.yml','App/Main.swift','App/Й/Экран.swift','App/icon.png','big.swift'}); print(sorted(r)); ok('русский текст цел',r['App/Main.swift']=='import SwiftUI // привет\n'); ok('картинка цела',r['App/icon.png'].encode('latin1')==PNG)
    g.click('text=Открыть в студии'); g.wait_for_selector('text=Приложению нужна iOS 26.0'); shot('studio')
    # ZIP поверх кода
    d=post('/api/projects',{'repo':'broot-ai/dalia','name':'Далия','mode':'xcode','root':'ios'}).json()['id']; n0=len(get(M+'/_repo?r=dalia'))
    g.goto(f'{B}/studio/?p={d}'); g.click('nav >> text=Код'); g.wait_for_selector('.cm-content'); g.click('section >> button:has-text(".swift"):visible >> nth=0'); g.wait_for_timeout(300); shot('files'); g.click('button:has-text("Загрузить ZIP"):visible'); g.set_input_files('dialog input[type=file]','/tmp/look/part.zip'); g.wait_for_selector('text=Заменим: 1'); g.click('text=Загрузить в проект'); g.wait_for_selector('text=Архив загружен')
    r=get(M+'/_repo?r=dalia'); ok('поверх: заменил и добавил',r['ios/Demo/ContentView.swift']=='// новая\n' and len(r)==n0+1)
    ok('плохой архив',(g.click('button:has-text("Загрузить ZIP"):visible') if g.locator('button:has-text("Загрузить ZIP"):visible').count() else (g.click('nav >> text=Код'),g.wait_for_timeout(800),g.click('section >> button:has-text(".swift"):visible >> nth=0'),g.click('button:has-text("Загрузить ZIP"):visible')),g.set_input_files('dialog input[type=file]',{'name':'a.zip','mimeType':'application/zip','buffer':b'123456789012345678901234567890'}),g.wait_for_selector('text=Это не ZIP-архив'))[-1] is not None)
    ok('чужой путь отклонён',post('/api/code/import',{'repo':'broot-ai/dalia','files':[{'path':'../x','text':'1'}]}).status==400)
    # проверка до сборки
    e=post('/api/projects',{'repo':'broot-ai/dalia','name':'Не там','mode':'xcode','root':'android'}).json()['id']; r=post('/api/builds',{'project':e}); ok('нет папки: сразу отказ',r.status==400 and 'android' in r.json()['error'])
    post('/api/projects/delete',{'id':e})
    # Telegram
    ok('бота ещё нет',c.request.get(B+'/api/me').json()['tg']=={'bot':None,'on':False}); g.goto(B+'/admin/'); g.wait_for_selector('text=Бот для сообщений'); shot('admin')
    ok('кривой ключ',post('/api/admin/telegram',{'token':'abc'}).status==400 and post('/api/admin/telegram',{'token':'222222:'+'a'*35}).status==400)
    g.fill('[aria-label="Ключ бота"]','111111:'+'a'*35); g.click('text=Подключить'); g.wait_for_selector('text=@verifure_test_bot'); sec=[x for x in get(M+'/_tg') if x['how']=='setWebhook'][-1]['secret_token']
    g.goto(B+'/settings/'); g.wait_for_selector('text=Подключить Telegram'); shot('settings'); code=post('/api/telegram/link',{}).json()['url'].split('start=')[1]
    try: hook('чужой'.encode().hex(),{}); ok('чужой запрос отклонён',False)
    except urllib.error.HTTPError as x: ok('чужой запрос отклонён',x.code==403)
    hook(sec,{'message':{'chat':{'id':55,'type':'private'},'text':'/start '+code}}); ok('подключился',c.request.get(B+'/api/me').json()['tg']['on'])
    told=lambda:[x for x in get(M+'/_tg') if x['how']=='sendMessage']; tick=lambda:urllib.request.urlopen(B+'/cdn-cgi/handler/scheduled?cron=*/2+*+*+*+*').read()
    def build(s): get(M+'/_set?s='+s); r=post('/api/builds',{'project':d}); return r.json()['id']
    k=len(told()); i=build('ipa'); tick(); g.wait_for_timeout(1500); tick(); g.wait_for_timeout(1500); m=told()[k:]; print([x['text'][:60] for x in m]); ok('IPA готов: одно сообщение',len(m)==1 and 'IPA готов' in m[0]['text'])
    get(M+'/_set?s=ok'); [ (tick(),g.wait_for_timeout(900)) for _ in range(3)]; ok('после конца не повторяет',len(told())==k+1)
    hook(sec,{'callback_query':{'id':'1','from':{'id':55},'data':'r:'+i,'message':{'message_id':3,'chat':{'id':55}}}}); a=[x for x in get(M+'/_tg') if x['how']=='answerCallbackQuery']; ok('напоминание поставлено',a[-1]['text']=='Напомню через 6 дней')
    hook(sec,{'callback_query':{'id':'2','from':{'id':66},'data':'r:'+i}}); a=[x for x in get(M+'/_tg') if x['how']=='answerCallbackQuery']; ok('чужую сборку не видно',a[-1]['text']=='Этой сборки уже нет')
    k=len(told()); j=build('bad'); [ (tick(),g.wait_for_timeout(900)) for _ in range(4)]; m=told()[k:]; ok('ошибка: одно сообщение с причиной',len(m)==1 and 'Код использует то' in m[0]['text'])
    g.goto(B+'/'); g.wait_for_selector('text=Далия'); shot('home2')
    build('ok'); [ (tick(),g.wait_for_timeout(900)) for _ in range(4)]; g.goto(B+'/'); g.wait_for_selector('text=Поставьте на iPhone'); shot('home3'); g.click('text=Уже установил'); g.reload(); g.wait_for_selector('text=Далия'); g.wait_for_timeout(500); ok('подсказка больше не мешает',g.locator('text=Поставьте на iPhone').count()==0)
    hook(sec,{'message':{'chat':{'id':55,'type':'private'},'text':'/stop'}}); ok('/stop выключает',not c.request.get(B+'/api/me').json()['tg']['on'])
    ok('ключ бота не лежит открыто','111111:' not in c.request.get(B+'/api/admin').text())
    for w in (320,1440):
        g.set_viewport_size({'width':w,'height':800})
        for u in ('/','/settings/','/admin/','/guide/?t=upload'): g.goto(B+u); g.wait_for_timeout(900); ok(f'{u} {w}',g.evaluate('document.documentElement.scrollWidth-innerWidth')<=0)
    print('ПРОБЛЕМ',len(bad),bad)
