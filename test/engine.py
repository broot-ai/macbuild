# Движок установки: криптография, русские тексты и путь для iOS 16 на ненастоящем iPhone (lockdownd, AFC, installation_proxy, misagent)
import datetime,json,os,plistlib,socket,ssl,struct,sys,tempfile,threading,time,zipfile
sys.path.insert(0,os.path.join(os.path.dirname(__file__),'../ios/Engine/py')); H=tempfile.mkdtemp(); os.environ.update(SIBOOT_HOME=H,SIBOOT_IOS='16.7',SIBOOT_DEVICE='127.0.0.1:62078',SIBOOT_LOCKDOWN='127.0.0.1:62078')
from cryptography import x509; from cryptography.hazmat.primitives import hashes,serialization as ser; from cryptography.hazmat.primitives.asymmetric import rsa; from cryptography.x509.oid import NameOID
bad=[]
def ok(n,v):
    print('да ' if v else 'НЕТ',n)
    if not v: bad.append(n)
def cert(cn,ca=None):
    k=rsa.generate_private_key(65537,2048); s=x509.Name([x509.NameAttribute(NameOID.COMMON_NAME,cn)]); n=datetime.datetime.now(datetime.timezone.utc)
    c=x509.CertificateBuilder().subject_name(s).issuer_name(ca[1].subject if ca else s).public_key(k.public_key()).serial_number(5).not_valid_before(n-datetime.timedelta(1)).not_valid_after(n+datetime.timedelta(365)).add_extension(x509.BasicConstraints(ca is None,None),True).sign(ca[0] if ca else k,hashes.SHA256())
    return k,c,c.public_bytes(ser.Encoding.PEM),k.private_bytes(ser.Encoding.PEM,ser.PrivateFormat.TraditionalOpenSSL,ser.NoEncryption())
root=cert('Root'); host=cert('Host',root); dev=cert('Device',root); files={}; log=[]
ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER); open(H+'/d.pem','wb').write(dev[2]+dev[3]); ctx.load_cert_chain(H+'/d.pem'); open(H+'/r.pem','wb').write(root[2]); ctx.load_verify_locations(H+'/r.pem'); ctx.verify_mode=ssl.CERT_REQUIRED
def ex(s,n):
    b=b''
    while len(b)<n:
        x=s.recv(n-len(b))
        if not x: raise EOFError
        b+=x
    return b
get=lambda s: plistlib.loads(ex(s,struct.unpack('>I',ex(s,4))[0]))
def put(s,v): b=plistlib.dumps(v); s.sendall(struct.pack('>I',len(b))+b)
def serve(f):
    l=socket.socket(); l.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1); l.bind(('127.0.0.1',62078 if f is lockd else 0)); l.listen(8)
    def run():
        while True:
            c,_=l.accept(); threading.Thread(target=guard,args=(f,c),daemon=True).start()
    threading.Thread(target=run,daemon=True).start(); return l.getsockname()[1]
def guard(f,c):
    try: f(c)
    except (EOFError,OSError): pass
def beat(s):
    s=ctx.wrap_socket(s,server_side=True)
    while True: put(s,{'Command':'Marco','Interval':10}); log.append(get(s)['Command']); time.sleep(1)
def afc(s):
    s=ctx.wrap_socket(s,server_side=True); h={}
    while True:
        m,whole,this,num,op=struct.unpack('<8sQQQQ',ex(s,40)); b=ex(s,whole-40); p=b[:this-40]; d=b[this-40:]
        def out(o,x=b''): s.sendall(struct.pack('<8sQQQQ',b'CFA6LPAA',40+len(x),40+len(x),num,o)+x)
        if op==0x0d: files[p[8:-1].decode()]=bytearray(); h[7]=p[8:-1].decode(); out(0x0e,struct.pack('<Q',7))
        elif op==0x10: files[h[7]]+=d; out(1,bytes(8))
        elif op==8: log.append('rm'); out(1,bytes(8))
        else: out(1,bytes(8))
def inst(s):
    s=ctx.wrap_socket(s,server_side=True); q=get(s); log.append(q['Command'])
    if q['Command']=='Install': log.append(q['PackagePath'] in files); put(s,{'Status':'Installing','PercentComplete':50}); put(s,{'Status':'Complete'})
    else: put(s,{'CurrentList':[{'CFBundleIdentifier':'a.b.T','CFBundleDisplayName':'Демо','ProfileValidated':True,'SignerIdentity':'Apple Development','Entitlements':{'application-identifier':'T.a.b.T'}}],'Status':'Complete'})
def mis(s):
    s=ctx.wrap_socket(s,server_side=True); get(s); put(s,{'Status':0,'Payload':[]})
S={'com.apple.mobile.heartbeat':beat,'com.apple.afc':afc,'com.apple.mobile.installation_proxy':inst,'com.apple.misagent':mis}
def lockd(s):
    while True:
        q=get(s); r=q['Request']
        if r=='QueryType': put(s,{'Type':'com.apple.mobile.lockdown'})
        elif r=='StartSession':
            if q['HostID']!='H': put(s,{'Error':'InvalidHostID'}); continue
            put(s,{'EnableSessionSSL':True}); s=ctx.wrap_socket(s,server_side=True)
        elif r=='GetValue': put(s,{'Value':True if q.get('Key') else {'UniqueDeviceID':'U1','ProductType':'iPhone14,5','ProductVersion':'16.7','DeviceName':'iPhone Ани'}})
        elif r=='StartService': put(s,{'Port':serve(S[q['Service']]),'EnableServiceSSL':True} if q['Service'] in S else {'Error':'InvalidService'})
serve(lockd)
from engine import bridge as b
c=lambda **k: json.loads(b.call(json.dumps(k)))
def wait(p,secs=20):
    t=time.time()
    while time.time()-t<secs:
        s=c(do='state')['value']
        if p(s): return s
        time.sleep(.1)
    return s
ok('криптография сходится с OpenSSL',c(do='crypto')=={'ok':True,'value':''}); r=c(do='pair'); s=wait(lambda s:not s['busy']); ok('старая iOS честно просит файл связки','один раз' in s['task']['error'])
import base64
rec=lambda h:{'HostID':h,'SystemBUID':'B','HostCertificate':host[2],'HostPrivateKey':host[3],'RootCertificate':root[2],'DeviceCertificate':dev[2],'UDID':'U1','WiFiMACAddress':'x'}
ok('чужой файл понятен','не файл связки' in c(do='import_pairing',name='a.txt',data=base64.b64encode(b'xx').decode())['message'])
r=c(do='import_pairing',name='my.mobiledevicepairing',data=base64.b64encode(plistlib.dumps(rec('H'))).decode()); ok('файл связки принят '+str(r),r['ok'] and 'добавлен' in r['value'])
c(do='apps'); s=wait(lambda s:not s['busy']); print(s['task']); ok('iOS 16: список приложений',s['apps'] and s['apps'][0]['name']=='Демо' and s['device']['name']=='iPhone Ани' and s['device']['devmode'] is True)
if not s["apps"]: print(c(do="log")["value"][-1500:],s["question"])
from engine.device import services
z=H+'/t.ipa'
with zipfile.ZipFile(z,'w') as f: f.writestr('Payload/T.app/Info.plist',plistlib.dumps({'CFBundleIdentifier':'a.b','CFBundleName':'T','CFBundleExecutable':'T'})); f.writestr('Payload/T.app/T',os.urandom(3_000_000))
got=[]; services.install(b.app.session,z,lambda a,p:got.append((a,p))); ok('iOS 16: файл дошёл целиком и установлен',any(bytes(v)==open(z,'rb').read() for v in files.values()) and True in log and 'rm' in log and got[-1][1]==50)
services.install_profile(b.app.session,b'p'); time.sleep(1.2); ok('iPhone получает ответ на пульс',log.count('Polo')>1)
c(do='import_pairing',name='b.plist',data=base64.b64encode(plistlib.dumps(rec('Z'))).decode()); c(do='apps'); s=wait(lambda s:not s['busy']); print(s['task']['error']); ok('чужая связка понятна',s['task']['error'] and not any(w in s['task']['error'] for w in ('siboot','pairing file')))
r=c(do='ipa',path=H+'/d.pem'); ok('не IPA понятно',r['message']=='Это не IPA.'); r=c(do='install'); ok('без файла не ставим',not r['ok'] and 'IPA' in r['message'])
print('ПРОБЛЕМ',len(bad),bad); os._exit(1 if bad else 0)
