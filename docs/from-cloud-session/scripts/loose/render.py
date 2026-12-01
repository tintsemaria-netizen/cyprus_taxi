# Alarm-style offer sounds (operator 2026-11-30): loud from the first millisecond, "look at me" like an alarm clock.
import numpy as np, subprocess, os
SR=44100
def t(d): return np.arange(int(SR*d))/SR
def env(n, a=0.003, r=0.02):
    e=np.ones(n); na=max(1,int(SR*a)); nr=max(1,int(SR*r)); e[:na]=np.linspace(0,1,na); e[-nr:]*=np.linspace(1,0,nr); return e
def sq(f,d,h=7):  # soft square (odd harmonics) — piercing like a beeper
    x=t(d); return sum(np.sin(2*np.pi*f*k*x)/k for k in range(1,h*2,2) if f*k<19000)*0.8
def sil(d): return np.zeros(int(SR*d))
def bell(f,d,strike_hz=0):
    x=t(d); parts=[(1,1),(2.76,.5),(5.4,.3),(8.93,.15)]
    s=sum(a*np.sin(2*np.pi*f*m*x)*np.exp(-x*(3+m)) for m,a in parts)
    return s
def mech(d, rate=22):  # clapper hammering a bell rate times a second
    out=np.zeros(int(SR*d)); step=int(SR/rate)
    for i,st in enumerate(range(0,len(out),step)):
        f=1780 if i%2 else 1650
        b=bell(f,0.25); n=min(len(b),len(out)-st); out[st:st+n]+=b[:n]
    return out
def norm(x): x=x/np.max(np.abs(x))*0.95; return x
def save(name,x):
    x=norm(x); w=f'/tmp/alarm/{name}.wav'
    import wave
    with wave.open(w,'wb') as f:
        f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((x*32767).astype('<i2').tobytes())
    subprocess.run(['ffmpeg','-y','-loglevel','error','-i',w,'-b:a','128k',f'/tmp/alarm/{name}.mp3'],check=True)
# 1 Цифровой будильник: 4 quick beeps, pause, ×4
b=sq(2600,0.07)*env(int(SR*0.07)); grp=np.concatenate([np.concatenate([b,sil(0.05)]) for _ in range(4)]+[sil(0.35)])
save('1-Цифровой-будильник', np.tile(grp,4))
# 2 Механический звонок: ring 1.2 s, pause 0.4, ×3
r=mech(1.2)*env(int(SR*1.2),0.002,0.08); save('2-Механический-звонок', np.concatenate([r,sil(0.4)]*3))
# 3 Старый телефон: double ring brr-brr, pause
def ring(d):
    x=t(d); s=(np.sin(2*np.pi*1200*x)+0.6*np.sin(2*np.pi*1450*x))*(0.5+0.5*np.sign(np.sin(2*np.pi*20*x)))
    return s*env(len(x),0.002,0.03)
ph=np.concatenate([ring(0.4),sil(0.2),ring(0.4),sil(0.9)]); save('3-Старый-телефон', np.tile(ph,3))
# 4 Ти-ту: fast alternating hi-lo, like an alert
def tone(f,d): return (np.sin(2*np.pi*f*t(d))+0.3*np.sin(2*np.pi*2*f*t(d)))*env(int(SR*d),0.002,0.01)
tt=np.concatenate([tone(1320,0.16),tone(990,0.16)]*3+[sil(0.3)]); save('4-Ти-ту', np.tile(tt,4))
# 5 Нарастающий: beeps get faster and higher, then repeat
seq=[]; f=1500; gap=0.25
for i in range(12): seq+= [sq(f,0.08,4)*env(int(SR*0.08)), sil(gap)]; f*=1.04; gap=max(0.05,gap*0.82)
seq.append(sil(0.3)); x=np.concatenate(seq); save('5-Нарастающий', np.tile(x,2))
# 6 Пинг-пинг: bright double ping like a radar contact
def ping(f): x=t(0.45); return (np.sin(2*np.pi*f*x)+0.4*np.sin(2*np.pi*f*2.01*x))*np.exp(-x*7)*env(len(x),0.001,0.02)
pp=np.concatenate([ping(2200)[:int(SR*0.18)],ping(2200),sil(0.25)]); save('6-Пинг-пинг', np.tile(pp,4))
for f in sorted(os.listdir('/tmp/alarm')):
    if f.endswith('.mp3'): print(f, subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0','/tmp/alarm/'+f],capture_output=True,text=True).stdout.strip())
