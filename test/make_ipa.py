# Собирает искусственный IPA с известными свойствами, чтобы проверить разбор.
import plistlib, struct, zlib, zipfile, sys, datetime
def macho(platform=2, minos=(17,0), sdk=(26,2), ent=None, extra=b''):
    bv=struct.pack('<IIIIII',0x32,24,platform,minos[0]<<16|minos[1]<<8,sdk[0]<<16|sdk[1]<<8,0)
    cmds=bv+struct.pack('<IIII',0x1d,16,0,0); body=struct.pack('<IiiIIIII',0xfeedfacf,0x100000c,0,2,2,len(cmds),0,0)+cmds+extra; body+=b'\0'*(-len(body)%16)
    team=b'ABCDE12345\0'; cd=struct.pack('>IIIIIIIII',0xfade0c02,52+len(team),0x20400,0,0,0,0,0,0)+struct.pack('>BBBBI',0,0,0,0,0)+struct.pack('>II',0,52); cd=cd[:52]+team
    e=plistlib.dumps(ent or {}); eb=struct.pack('>II',0xfade7171,8+len(e))+e; cms=struct.pack('>II',0xfade0b01,20)+b'x'*12
    blobs=[(0,cd),(5,eb),(0x10000,cms)]; off=12+8*len(blobs); idx=b'';dat=b''
    for t,b in blobs: idx+=struct.pack('>II',t,off+len(dat)); dat+=b
    sig=struct.pack('>III',0xfade0cc0,off+len(dat),len(blobs))+idx+dat; at=len(body); p=32+24
    return body[:p]+struct.pack('<IIII',0x1d,16,at,len(sig))+body[p+16:]+sig
def cgbi(n=120):
    raw=b''.join(b'\0'+bytes([0x6b,0xf3,0xb7,255])*n for _ in range(n)); c=zlib.compressobj(9,zlib.DEFLATED,-15); d=c.compress(raw)+c.flush()
    ch=lambda t,b: struct.pack('>I',len(b))+t+b+struct.pack('>I',zlib.crc32(t+b))
    return b'\x89PNG\r\n\x1a\n'+ch(b'CgBI',b'\x50\0\x20\x02')+ch(b'IHDR',struct.pack('>IIBBBBB',n,n,8,6,0,0,0))+ch(b'IDAT',d)+ch(b'IEND',b'')
info={'CFBundleIdentifier':'com.test.demo','CFBundleDisplayName':'Тест','CFBundleExecutable':'Demo','CFBundleShortVersionString':'1.2','CFBundleVersion':'7','MinimumOSVersion':'17.0','UILaunchScreen':{}}
prof={'Name':'Dev Profile','TeamName':'Test Team','ExpirationDate':datetime.datetime(2026,1,1),'ProvisionedDevices':['a','b'],'Entitlements':{'application-identifier':'ABCDE12345.com.other.app','get-task-allow':True}}
with zipfile.ZipFile(sys.argv[1],'w',zipfile.ZIP_DEFLATED) as z:
    a='Payload/Demo.app/'
    z.writestr(a+'Info.plist',plistlib.dumps(info,fmt=plistlib.FMT_BINARY)); z.writestr(a+'Demo',macho(ent={'get-task-allow':True},extra=b'AVCaptureDevice NSUserDefaults')); z.writestr(a+'AppIcon60x60@2x.png',cgbi())
    z.writestr(a+'embedded.mobileprovision',b'\x30\x82junk'+plistlib.dumps(prof)+b'junk'); z.writestr(a+'Frameworks/Lib.framework/Lib',b'x'*5000)
