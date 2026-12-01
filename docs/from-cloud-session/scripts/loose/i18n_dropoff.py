import json,re
T={
'ru':dict(c='Изменить',t='Куда едем теперь?',p='Новая цена: {fare}',w='было {fare}',ok='Подтвердить',n='Водитель получит уведомление, маршрут перестроится.',d='Клиент изменил адрес высадки',dk='Понятно',e='В поездке с попутчиком адрес высадки меняется только через водителя.'),
'en':dict(c='Change',t='Where to now?',p='New price: {fare}',w='was {fare}',ok='Confirm',n='The driver will be notified and the route will be rebuilt.',d='The passenger changed the destination',dk='OK',e='In a ride with a co-rider, ask the driver to change the destination.'),
'el':dict(c='Αλλαγή',t='Πού πάμε τώρα;',p='Νέα τιμή: {fare}',w='ήταν {fare}',ok='Επιβεβαίωση',n='Ο οδηγός θα ειδοποιηθεί και η διαδρομή θα υπολογιστεί ξανά.',d='Ο επιβάτης άλλαξε τον προορισμό',dk='Εντάξει',e='Σε διαδρομή με συνεπιβάτη, ζητήστε από τον οδηγό να αλλάξει τον προορισμό.'),
'de':dict(c='Ändern',t='Wohin jetzt?',p='Neuer Preis: {fare}',w='vorher {fare}',ok='Bestätigen',n='Der Fahrer wird benachrichtigt und die Route neu berechnet.',d='Der Fahrgast hat das Ziel geändert',dk='OK',e='Bei einer Fahrt mit Mitfahrer bitten Sie den Fahrer, das Ziel zu ändern.'),
'fr':dict(c='Modifier',t='Où allons-nous maintenant ?',p='Nouveau prix : {fare}',w='avant {fare}',ok='Confirmer',n='Le chauffeur sera prévenu et l’itinéraire recalculé.',d='Le passager a changé la destination',dk='OK',e='Pour un trajet avec covoyageur, demandez au chauffeur de changer la destination.'),
'pl':dict(c='Zmień',t='Dokąd teraz?',p='Nowa cena: {fare}',w='było {fare}',ok='Potwierdź',n='Kierowca dostanie powiadomienie, trasa zostanie przeliczona.',d='Pasażer zmienił cel podróży',dk='OK',e='W przejeździe ze współpasażerem poproś kierowcę o zmianę celu.'),
'he':dict(c='שינוי',t='לאן עכשיו?',p='מחיר חדש: {fare}',w='היה {fare}',ok='אישור',n='הנהג יקבל הודעה והמסלול יחושב מחדש.',d='הנוסע שינה את היעד',dk='הבנתי',e='בנסיעה עם נוסע משותף, בקשו מהנהג לשנות את היעד.'),
'ar':dict(c='تغيير',t='إلى أين الآن؟',p='السعر الجديد: {fare}',w='كان {fare}',ok='تأكيد',n='سيتم إبلاغ السائق وإعادة حساب المسار.',d='غيّر الراكب الوجهة',dk='حسنًا',e='في رحلة مع راكب مشارك، اطلب من السائق تغيير الوجهة.'),
}
def ins(path, anchor, lines):
    s=open(path,encoding='utf-8').read().split('\n')
    i=next(k for k,l in enumerate(s) if l.startswith(anchor))
    s[i+1:i+1]=lines
    open(path,'w',encoding='utf-8').write('\n'.join(s))
q=lambda v: json.dumps(v,ensure_ascii=False)
for l,v in T.items():
    b=f'src/i18n/messages/{l}'
    ins(f'{b}/track.ts','  stopRepriceNote:',[f'  dropoffChange: {q(v["c"])},',f'  dropoffTitle: {q(v["t"])},',f'  dropoffNewPrice: {q(v["p"])},',f'  dropoffWas: {q(v["w"])},',f'  dropoffConfirm: {q(v["ok"])},',f'  dropoffNote: {q(v["n"])},'])
    ins(f'{b}/driver.ts','  rideRemoved:',[f'  dropoffChanged: {q(v["d"])},',f'  dropoffChangedOk: {q(v["dk"])},'])
    ins(f'{b}/errors.ts','  SHARE_NO_STOP:',[f'  SHARE_NO_DROPOFF_CHANGE: {q(v["e"])},'])
