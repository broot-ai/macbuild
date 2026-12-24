# Подпись целиком: настоящий IPA, свой сертификат вместо Apple, проверка подписи через OpenSSL. python3 test/sign.py файл.ipa
import datetime,hashlib,io,os,plistlib,subprocess,sys,tempfile,types,zipfile
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'../ios/Engine/py')); H=tempfile.mkdtemp(); os.environ.update(SIBOOT_HOME=H,SIBOOT_IOS='27.3')
from engine import crypto,install
from engine.sign import bundle,codesign
bad=[]
def ok(n,v):
    print('да ' if v else 'НЕТ',n)
    if not v: bad.append(n)
def sh(*a): return subprocess.run(a,check=True,capture_output=True).stdout
sh('openssl','req','-x509','-newkey','rsa:2048','-nodes','-subj','/CN=Apple Development: Test/OU=TEAMID1234','-days','9','-outform','DER','-keyout',H+'/k.pem','-out',H+'/c.der')
sh('openssl','x509','-inform','DER','-in',H+'/c.der','-out',H+'/c.pem'); key=crypto.rsa_from_der(sh('openssl','pkcs8','-topk8','-nocrypt','-in',H+'/k.pem','-outform','DER')); leaf=open(H+'/c.der','rb').read()
ok('ключ хранится байтами, длина подписи 256',isinstance(key,bytes) and crypto.rsa_size(key)==256); install.chain=lambda l:[]
T='TEAMID1234'; until=datetime.datetime(2027,1,1); N=types.SimpleNamespace
class Portal:
    def add_app_id(s,t,i,n): return N(id='1',identifier=i,name=n,expires=0)
    def add_capability(s,*a): pass
    def group_id(s,t,g): return 'g'
    def assign_group(s,*a): return True
    def profile(s,t,a): return b'cms'+plistlib.dumps({'ExpirationDate':until,'Entitlements':{'application-identifier':T+'.'+a.identifier,'get-task-allow':True,'com.apple.security.application-groups':['group.'+a.identifier]}})+b'tail'
ctx=install.Context(Portal(),N(id=T,free=True),'UDID','iPhone',None,lambda t:None,lambda t,p:None)
for path in sys.argv[1:]:
    p=install.sign(ctx,install.Shared(N(der=leaf,key=key,serial='5',machine_id='m'),[]),path,None,None); z=zipfile.ZipFile(p.ipa); names=z.namelist(); n=0
    ok(os.path.basename(path)+': '+p.bundle_id,p.bundle_id.endswith('.'+T) and z.testzip() is None)
    for b in names:
        if not b.endswith('Info.plist') or not any(x in os.path.dirname(b)[-11:] for x in ('.app','.appex','.framework')): continue
        i=plistlib.loads(z.read(b)); e=i.get('CFBundleExecutable'); m=os.path.dirname(b)+'/'+(e or ''); d=z.read(m) if m in names else b''
        if d[:4]==bytes.fromhex('cafebabe'): o,l=int.from_bytes(d[16:20],'big'),int.from_bytes(d[20:24],'big'); d=d[o:o+l]
        if d[:4]!=codesign.THIN: continue
        cs=None; off=32
        for _ in range(int.from_bytes(d[16:20],'little')):
            c,l=int.from_bytes(d[off:off+4],'little'),int.from_bytes(d[off+4:off+8],'little')
            if c==0x1d: cs=int.from_bytes(d[off+8:off+12],'little')
            off+=l
        s=d[cs:]; blobs={int.from_bytes(s[12+8*k:16+8*k],'big'):int.from_bytes(s[16+8*k:20+8*k],'big') for k in range(int.from_bytes(s[8:12],'big'))}
        get=lambda o:s[o:o+int.from_bytes(s[o+4:o+8],'big')]; cd=get(blobs[0]); cms=get(blobs[0x10000])[8:]
        ho,cnt,lim=(int.from_bytes(cd[x:x+4],'big') for x in (16,28,32)); sz=1<<cd[39]
        pages=all(hashlib.sha256(d[k*sz:min((k+1)*sz,lim)]).digest()==cd[ho+32*k:ho+32*k+32] for k in range(cnt))
        open(H+'/cd','wb').write(cd); open(H+'/s','wb').write(cms); r=subprocess.run(['openssl','cms','-verify','-inform','DER','-in',H+'/s','-content',H+'/cd','-binary','-CAfile',H+'/c.pem','-purpose','any','-out','/dev/null'],capture_output=True,text=True)
        n+=1
        if not pages or 'successful' not in r.stderr or cs!=lim: ok(m,False); print(pages,cs,lim,r.stderr[-300:])
    ok('подписано и проверено частей: %d'%n,n)
print('ПРОБЛЕМ',len(bad))
