# Бот целиком: обязательная привязка, экраны, сборка, файлы, правка кода, виджеты, вход из Telegram (Telegram здесь ненастоящий)
import json,os,re,time,urllib.request,urllib.parse,zipfile,hmac,hashlib
from playwright.sync_api import sync_playwright
B='http://localhost:8787'; M='http://localhost:8899'; O='/tmp/look'; os.makedirs(O,exist_ok=True); bad=[]; KEY='111111:'+'a'*35
get=lambda u: json.load(urllib.request.urlopen(u))
def ok(name,v):
    print('да ' if v else 'НЕТ',name)
    if not v: bad.append(name)
def hook(upd): return urllib.request.urlopen(urllib.request.Request(B+'/api/tg',json.dumps(upd).encode(),{'content-type':'application/json','x-telegram-bot-api-secret-token':sec})).status
def html(x): return (x.get('rich_message') or {}).get('html') or x.get('text') or ''
def btns(x): return [b for r in (x.get('reply_markup') or {}).get('inline_keyboard',[]) for b in r]
def after(f):
    k=len(get(M+'/_tg')); f(); m=get(M+'/_tg')[k:]
    for x in m:
        h=html(x)
        # Разметка должна быть парной, иначе Telegram откажет
        st=[]
        for c,t in re.findall(r'<(/?)([a-z][a-z0-9-]*)[^>]*>',h):
            if t in('br','hr'): continue
            if c: ok(f'разметка: </{t}>',bool(st) and st.pop()==t) if not st or st[-1]!=t else st.pop()
            else: st.append(t)
        if st: ok('разметка не закрыта '+str(st)+h[:80],False)
    return m
say=lambda t,chat=55,**k: after(lambda:hook({'message':{'chat':{'id':chat,'type':'private'},'text':t,**k}}))
tap=lambda d,chat=55: after(lambda:hook({'callback_query':{'id':'1','from':{'id':chat},'data':d,'message':{'message_id':3,'text':'x','chat':{'id':chat,'type':'private'}}}}))
wid=lambda d,chat=55: after(lambda:hook({'widget_query':{'id':'w','from':{'id':chat},'chat':{'id':chat,'type':'private'},'message_id':7,'data':d}}))
def send(path,name,**k): get(M+'/_tgfile?id=f1&path='+urllib.parse.quote(path)); return after(lambda:hook({'message':{'chat':{'id':55,'type':'private'},'document':{'file_id':'f1','file_name':name},**k}}))
last=lambda m:[x for x in m if x['how'] in('editMessageText','sendRichMessage','sendMessage')][-1]
find=lambda x,t: next((b.get('callback_data') for b in btns(x) if t in b['text']),None)
tick=lambda:urllib.request.urlopen(B+'/cdn-cgi/handler/scheduled?cron=*/2+*+*+*+*').read()
def init(uid,key=KEY,when=None):
    f={'user':json.dumps({'id':uid,'first_name':'Аня','username':'anya'}),'auth_date':str(int(when or time.time())),'signature':'xx'}
    f['hash']=hmac.new(hmac.new(b'WebAppData',key.encode(),hashlib.sha256).digest(),'\n'.join(f'{k}={f[k]}' for k in sorted(f)).encode(),hashlib.sha256).hexdigest(); return urllib.parse.urlencode(f)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); V=dict(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True); c=b.new_context(**V); g=c.new_page(); g.on('pageerror',lambda e:bad.append(str(e)[:300]))
    shot=lambda n,g=None:((g or G[0]).wait_for_timeout(500),(g or G[0]).screenshot(path=f'{O}/b-{n}.png'),ok(f'{n}: не шире экрана',(g or G[0]).evaluate('document.documentElement.scrollWidth-innerWidth')<=0)); G=[g]
    post=lambda u,d,c=c:c.request.post(B+u,headers={'origin':B},data=d); me=lambda:c.request.get(B+'/api/me').json()['tg']
    g.goto(B+'/setup'); st=g.get_attribute('form','action').split('state=')[1]; g.goto(f'{B}/setup/done?code=x&state={st}'); g.wait_for_selector('text=Откройте первый проект')
    ok('без бота сервис открыт',me()=={'bot':None,'on':False,'must':False}); d=post('/api/projects',{'repo':'broot-ai/dalia','name':'Далия','mode':'xcode','root':'ios'}).json()['id']
    # подключение бота
    g.goto(B+'/admin/'); ok('кривой ключ',post('/api/admin/telegram',{'token':'abc'}).status==400 and post('/api/admin/telegram',{'token':'222222:'+'a'*35}).status==400)
    g.fill('[aria-label="Ключ бота"]',KEY); g.click('text=Подключить'); g.wait_for_selector('text=@verifure_test_bot'); T=get(M+'/_tg'); w=[x for x in T if x['how']=='setWebhook'][-1]; sec=w['secret_token']; ok('события виджетов включены','widget_query' in w['allowed_updates']); ok('команды и кнопка меню',{'setMyCommands','setChatMenuButton','setMyDescription'}<={x['how'] for x in T}); shot('admin')
    # привязка обязательна
    g.goto(B+'/'); g.wait_for_selector('text=Привяжите Telegram'); g.wait_for_selector('text=Открыть бота'); shot('gate')
    for u in ('/studio/?p='+d,'/toolkit/','/settings/'): g.goto(B+u); g.wait_for_selector('text=Привяжите Telegram')
    ok('сервер тоже не пускает',c.request.get(B+'/api/projects').status==428 and post('/api/builds',{'project':d}).status==428); ok('админка открыта',c.request.get(B+'/api/admin').status==200)
    href=g.get_attribute('text=Открыть бота','href'); code=href.split('start=')[1]; good=sec; sec='00'
    try: hook({}); ok('чужой запрос отклонён',False)
    except urllib.error.HTTPError as x: ok('чужой запрос отклонён',x.code==403)
    sec=good; m=say('/start'); ok('незнакомцу: войти','войдите через GitHub' in html(last(m)))
    m=say('/start '+code); ok('привязался, видно чей аккаунт',me()['on'] and 'broot-ai' in html(m[0])); ok('меню с проектом',find(last(m),'Далия')=='p:'+d); g.wait_for_selector('h1:has-text("Настройки")',timeout=8000); ok('сайт открылся сам',True); shot('settings')
    ok('ссылка одноразовая','устарела' in html(last(say('/start '+code,77))))
    # экраны
    for s in ('m','ps:0','p:'+d,'bs','h:'+d,'n:0','se','tl','he','off','ap'): m=tap(s); ok('экран '+s,m[0]['how']=='answerCallbackQuery' and last(m)['how']=='editMessageText' and len(btns(last(m)))>0)
    for s in ('/menu','/new','/builds','/tools','/settings','/help','/stats','/projects'): ok(s,len(btns(last(say(s))))>0)
    ok('чужой человек ничего не видит','войдите' in html(last(tap('p:'+d,66)))); ok('чужой проект не открыть','уже нет' in html(last(tap('p:zzz'))))
    # сборка
    get(M+'/_set?s=ipa'); m=tap('r:'+d); w=[x for x in m if x['how']=='sendWidget']; ok('живая карточка',len(w)==1 and w[0]['allow_queries'] and json.loads(w[0]['chat_data'])['n']=='Далия'); i=json.loads(w[0]['chat_data'])['o']
    m=wid('s:'+i); a=json.loads(m[0]['data']); ok('виджет получил состояние',m[0]['how']=='answerWidgetQuery' and a['o']==i); print(a)
    m=after(lambda:[(tick(),time.sleep(.7)) for _ in range(4)]); docs=[x for x in m if x['how']=='sendDocument']; ok('IPA пришёл файлом один раз',len(docs)==1 and 'Далия.ipa' in docs[0]['form']); ok('карточка обновляется',any(x['how']=='editMessageWidgetData' for x in m)); ok('IPA по кнопке',any(x['how']=='sendDocument' for x in tap('i:'+i)))
    get(M+'/_set?s=ok'); m=after(lambda:[(tick(),time.sleep(.7)) for _ in range(4)]); ok('снимки пришли альбомом один раз',sum(x['how'] in('sendMediaGroup','sendPhoto') for x in m)==1 and not any(x['how']=='sendDocument' for x in m)); ok('экран сборки','Собрано' in html(last(tap('b:'+i)))); ok('после конца молчит',not after(lambda:(tick(),tick())))
    m=tap('g:'+i); ok('напоминание',m[-1].get('text')=='Напомню через 6 дней'); s=c.request.get(B+'/api/signs').json(); ok('подпись на сайте',len(s)==1 and s[0]['id']==i); m=tap('w:signs'); ok('виджет подписей',json.loads(m[-1]['chat_data'])['l'][0][0]==i); m=wid('k:'+i); ok('подпись убрана',json.loads(m[0]['data'])['l']==[] and c.request.get(B+'/api/signs').json()==[])
    ok('чужую сборку не видно',c.request.post(B+'/api/signs',headers={'origin':B},data={'id':'zzz'}).status==404)
    # ошибка сборки
    get(M+'/_set?s=bad'); i=json.loads([x for x in tap('rf:'+d) if x['how']=='sendWidget'][0]['chat_data'])['o']; m=after(lambda:[(tick(),time.sleep(.7)) for _ in range(4)]); e=[x for x in m if x['how']=='sendRichMessage']; ok('ошибка: одно сообщение с причиной',len(e)==1 and 'Код использует то' in html(e[0])); ok('есть задача для ИИ',find(e[0],'Задача')=='a:'+i)
    m=tap('a:'+i); ok('задача файлом',any(x['how']=='sendDocument' and 'Задача для ИИ.txt' in x['form'] for x in m)); m=tap('l:'+i); ok('журнал файлом',any('Журнал.txt' in x.get('form',[]) for x in m))
    # ответ ИИ
    t='Вот код:\n=== FILE: ios/Demo/ContentView.swift ===\n// из телеграма\n=== FILE: ios/Demo/Плюс.swift ===\n// ещё'; m=say(t,entities=[]); ok('показывает изменения','Изменить' in html(last(m)) and 'Создать' in html(last(m))); R=lambda:get(M+'/_repo?r=dalia'); ok('до подтверждения не сохраняет','ios/Demo/Плюс.swift' not in R())
    get(M+'/_set?s=ok'); m=tap('sv:1'); r=R(); ok('сохранил',r['ios/Demo/ContentView.swift'].strip()=='// из телеграма' and 'ios/Demo/Плюс.swift' in r); ok('и собрал',any(x['how']=='sendWidget' for x in m)); ok('дважды не сохраняет','уже сохранены' in html(last(tap('sv:1'))))
    # код: папки, файл, правка, удаление, новый
    x=last(tap('f:'+d)); x=last(tap(find(x,'ios'))); x=last(tap(find(x,'Demo'))); f=find(x,'ContentView'); x=last(tap(f)); ok('файл виден','из телеграма' in html(x)); ok('файл документом',any(y['how']=='sendDocument' for y in tap(find(x,'Файлом'))))
    e=find(x,'Заменить'); dl=find(x,'Удалить'); tap(e); m=say('let a = 1\nlet b = "x"',entities=[{'type':'pre','offset':0,'length':21,'language':'swift'}]); tap('sv:0'); ok('код заменён',R()['ios/Demo/ContentView.swift']=='let a = 1\nlet b = "x"\n')
    tap('nf:'+d); ok('плохой путь','расширением' in html(last(say('../../x')))); say('ios/Demo/New.swift'); say('// новый'); tap('sv:0'); ok('новый файл',R()['ios/Demo/New.swift']=='// новый\n')
    x=last(tap(dl)); ok('спросил про удаление','Удалить' in html(x)); tap('cx'); ok('отмена работает','ios/Demo/ContentView.swift' in R())
    # версии
    x=last(tap('vs:'+d)); v=[b['callback_data'] for b in btns(x) if b['callback_data'].startswith('vr:')][0]; x=last(tap(v)); tap(find(x,'Вернуть')); ok('версия возвращена','ios/Demo/New.swift' not in R())
    # ZIP и файлы
    with zipfile.ZipFile('/tmp/look/b.zip','w') as z: [z.writestr(n,t) for n,t in {'A/project.yml':'targets:\n  App:\n    platform: iOS\n','A/App/Main.swift':'// zip','A/App/i.png':bytes(range(256)),'A/.env':'K=1'}.items()]
    m=send('/tmp/look/b.zip','b.zip'); ok('ZIP загружен','загружено файлов: 3' in html(last(m)) and '.env' in html(last(m)) and R()['App/i.png'].encode('latin1')==bytes(range(256)))
    x=last(tap('n:0')); x=last(tap(find(x,'new-app'))); ok('пустой репозиторий',find(x,'Чистое')=='ns'); tap('ns'); m=say('Мои заметки'); ok('стартовое приложение','Мои заметки' in html(last(m)) and 'project.yml' in get(M+'/_repo?r=new-app'))
    open('/tmp/look/e.log','w').write('x\nfoo.swift:3:5: error: cannot find \'Foo\' in scope\n'); ok('журнал объяснён',len(html(last(send('/tmp/look/e.log','e.log'))))>40); ok('текст ошибки',len(html(last(say("App/A.swift:3:5: error: cannot find 'Foo' in scope"))))>40)
    m=tap('apf'); ok('бот присылает приложение',any('Coder Verifure.ipa' in x.get('form',[]) for x in m))
    # Пульт, настройки
    m=wid('d:'); ok('пульт',len(json.loads(m[0]['data'])['l'])==2); m=wid('o:'+d); ok('открыл проект из пульта','Далия' in html(last(m))); m=wid('w:'+d); ok('смотреть из пульта',any(y['how']=='sendWidget' for y in m)); m=wid('zzz:1'); ok('мусор из виджета получил ответ',m[0]['how']=='answerWidgetQuery')
    for k in ('desk','signs','color'): ok('виджет '+k,any(y['how']=='sendWidget' for y in tap('w:'+k)))
    x=last(tap('t:ipa')); ok('переключатель','выключено' in str(btns(x)))
    # доступ GitHub продлевается сам
    get(M+'/_ghexp?s=60'); g.goto(B+'/login'); g.wait_for_timeout(800); n=len(get(M+'/_ghexp?s=28800')); m=[tap('f:'+d),tap('vs:'+d)]; ok('доступ продлён один раз',len(get(M+'/_ghexp?s=28800'))==n+1 and all('закончился' not in html(last(x)) for x in m)); g.goto(B+'/login'); g.wait_for_timeout(800)
    # вход из Telegram
    ok('поддельная подпись',post('/api/telegram/enter',{'data':init(55,'111111:'+'b'*35)},c).status==400 and post('/api/telegram/enter',{'data':init(55,when=1)},c).status==400)
    def tele(uid,ctx=None):
        cc=b.new_context(**V) if ctx is None else ctx; cc.add_init_script("window.TelegramWebviewProxy={postEvent(n,d){(window.__p??=[]).push(n)}}"); q=cc.new_page(); q.on('pageerror',lambda e:bad.append('mini '+str(e)[:300])); q.goto(B+'/#tgWebAppData='+urllib.parse.quote(init(uid))+'&tgWebAppVersion=9.0'); return cc,q
    cc,q=tele(55); q.wait_for_selector('text=Далия'); ok('Mini App входит без GitHub','tgWebApp' not in q.url and 'web_app_ready' in q.evaluate('window.__p')); shot('mini',q); cc.close()
    cc,q=tele(99); q.wait_for_timeout(1500); ok('чужой Telegram не входит',cc.request.get(B+'/api/me').json()['user'] is None); cc.close()
    say('/settings'); tap('offy'); ok('отвязка из бота',not me()['on']); cc,q=tele(88,b.new_context(storage_state=c.storage_state(),**V)); q.wait_for_selector('text=Привязать: @anya'); ok('сама не привязывает',not me()['on']); shot('gate-mini',q); q.click('text=Привязать: @anya'); q.wait_for_selector('text=Далия'); ok('привязка одной кнопкой',me()['on']); cc.close()
    evil=b.new_context(**V); q=evil.new_page(); q.goto(B+'/#tgWebAppData='+urllib.parse.quote(init(88))); q.wait_for_timeout(1500); ok('ссылка с чужими данными вне Telegram не работает',evil.request.get(B+'/api/me').json()['user'] is None)
    # выключатель
    post('/api/telegram/off',{}); ok('снова закрыто',c.request.get(B+'/api/projects').status==428); post('/api/admin/telegram',{'must':False}); ok('выключатель работает',c.request.get(B+'/api/projects').status==200)
    ok('ключ бота не лежит открыто','111111:' not in c.request.get(B+'/api/admin').text())
    # приложение
    g.goto(B+'/'); g.wait_for_selector('text=Поставьте приложение'); shot('offer'); g.click('section >> text=Установить'); g.wait_for_selector('text=Скачать IPA'); g.wait_for_selector('text=Версия 1.0'); shot('mobile'); r=c.request.get(B+'/app/CoderVerifure.ipa'); ok('IPA скачивается',r.status==200 and r.body()[:2]==b'PK' and 'attachment' in r.headers['content-disposition'])
    ia=b.new_context(storage_state=c.storage_state(),user_agent='Mozilla/5.0 (iPhone) CoderVerifureApp/1.0',**V); q=ia.new_page(); q.goto(B+'/toolkit/?tool=project'); q.wait_for_selector('pre'); ok('внутри приложения нет шапки сайта',not q.locator('[data-bar]').is_visible() and not q.locator('main h1').first.is_visible()); shot('inapp',q); ia.close()
    # новые инструменты и студия
    g.goto(B+'/toolkit/'); shot('toolkit')
    for t in ('project','perms','codable','prompt','store','strings','scale','diff'):
        g.goto(f'{B}/toolkit/?tool={t}'); g.wait_for_selector('h1')
        if t=='codable': g.fill('textarea','[{"id":1,"user_name":"a"}]'); g.wait_for_selector('text=struct Response')
        if t=='prompt': g.locator('textarea').first.fill('Считает воду'); g.wait_for_selector('text=СЧИТАЕТ' if 0 else 'pre >> text=Считает воду')
        if t=='store': g.locator('input.field').first.fill('Очень длинное название приложения для заметок'); g.wait_for_selector('text=лишних символов')
        if t=='strings': g.locator('textarea').nth(0).fill('"a" = "Hello %@";'); g.locator('textarea').nth(1).fill('"b" = "x";'); g.wait_for_selector('text=Нет перевода')
        if t=='diff': g.locator('textarea').nth(0).fill('a\nb'); g.locator('textarea').nth(1).fill('a\nc'); g.wait_for_selector('text=Добавлено строк: 1')
        if t=='scale':
            with g.expect_download() as dn: g.set_input_files('input[type=file]',{'name':'кот 1.png','mimeType':'image/png','buffer':open('/tmp/look/b-gate.png','rb').read()})
            z=zipfile.ZipFile(dn.value.path()); ok('картинки трёх размеров',len(z.namelist())==4 and any('@3x' in n for n in z.namelist())); g.wait_for_selector('text=точек')
        shot('tool-'+t)
    g.goto(f'{B}/studio/?p={d}'); g.click('nav >> text=Код'); g.wait_for_selector('.cm-content'); g.click('section >> button:has-text(".swift"):visible >> nth=0'); shot('files'); g.click('button:has-text("Переименовать"):visible'); g.fill('dialog input','ios/Demo/Другое.swift'); g.click('dialog button[type=submit]'); g.wait_for_selector('text=Готово. Сохраните правки'); g.click('[aria-label^="Сохранить файлов"]'); g.wait_for_selector('text=Сохранено на GitHub'); ok('файл переименован','ios/Demo/Другое.swift' in R())
    g.goto(B+'/install/'); g.wait_for_selector('text=Мои подписи'); g.locator('button:has-text("Поставил «")').first.click(); g.wait_for_selector('text=Осталось 7 дн.'); g.locator('text=Мои подписи').scroll_into_view_if_needed(); shot('signs')
    for w in (320,1440):
        g.set_viewport_size({'width':w,'height':800})
        for u in ('/settings/','/admin/','/mobile/','/toolkit/?tool=project','/toolkit/?tool=store','/install/'): g.goto(B+u); g.wait_for_timeout(700); ok(f'{u} {w}',g.evaluate('document.documentElement.scrollWidth-innerWidth')<=0)
    print('ПРОБЛЕМ',len(bad),bad)
