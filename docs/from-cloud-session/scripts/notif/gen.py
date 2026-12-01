import html
P=[ # (name, when, title, body, status, ru_title, ru_body)
("П1. Водитель назначен (поездка с попутчиком)","второму пассажиру, когда его подсадили к водителю","Водитель назначен — поездка с попутчиком","Вы едете с попутчиком: 42,00 € вместо 60,00 €.","ok"),
("П2. К вам присоединился попутчик","первому пассажиру (он уже в машине), когда к нему подсадили второго","К вам присоединился попутчик","Ваша цена теперь 42,00 €.","ok"),
("П3. Поездка с попутчиком подтверждена","обоим, когда пара предзаказа подтверждена","Поездка с попутчиком подтверждена","Ваша цена теперь 42,00 €.","ok"),
("П4. Водитель назначен (попутчик предзаказа)","второму пассажиру пары, когда водитель взял пару","Водитель назначен","Andreas назначен на вашу поездку с попутчиком — следите за ним на карте.","ok"),
("П5. Попутчик не поедет","оставшемуся пассажиру, если второй отменил","Попутчик не поедет","Вы едете один по обычной цене — без скидки.","ok"),
("П6. Поездка с попутчиком не состоялась","обоим, если ни один водитель не взял пару","Поездка с попутчиком не состоялась","Ни один водитель не взял совместную поездку — вы едете один по обычной цене.","ok"),
("П7. Нашёлся попутчик (предложение)","пассажиру, которому предлагают попутчика — висит, пока не ответит","👥 Нашёлся попутчик","взрослых: 1, чемоданов: 1 · +6 мин · дешевле на €18.00 — нажмите, чтобы ответить","ok"),
("П8. Водитель прибыл","когда водитель нажал «На месте»","Your driver has arrived","Your driver is waiting at the pickup point.","en","Водитель прибыл","Водитель ждёт вас на месте посадки."),
("П9. Водитель на остановке","когда водитель приехал на промежуточную остановку","Arrived at your stop","Your driver is at the stop. Tell them when you are ready to continue.","en","Вы на остановке","Водитель на остановке. Скажите ему, когда будете готовы ехать дальше."),
("П10. Нет свободных водителей","когда никого не нашли","No driver available","We couldn’t find a driver right now. Tap to try again.","en","Нет свободных водителей","Сейчас не удалось найти водителя. Нажмите, чтобы попробовать снова."),
("П11. Водитель назначен","когда водитель принял заказ","Driver assigned","A driver is on the way — track them live.","en","Водитель назначен","Водитель уже едет — следите за ним на карте."),
("П12. Водитель нашёлся (свободный заказ)","когда водитель сам взял заказ из списка","Driver found","A driver took your ride and is on the way — track them live.","en","Водитель найден","Водитель взял ваш заказ и уже едет — следите за ним на карте."),
("П13. Водитель подтверждён (предзаказ)","когда водитель заранее взял предзаказ","Driver confirmed","Andreas will pick you up at 10:00.","en","Водитель подтверждён","Andreas заберёт вас в 10:00."),
("П14. Водитель назначен (предзаказ начался)","когда предзаказ стал активным","Driver assigned","Andreas is assigned to your ride — track them live.","en","Водитель назначен","Andreas назначен на вашу поездку — следите за ним на карте."),
("П15. Смена водителя (предзаказ)","если водитель предзаказа отказался","Driver change","Your confirmed driver can no longer make it. We will find you another driver automatically before pickup.","en","Смена водителя","Ваш водитель не сможет приехать. Мы автоматически найдём другого до времени посадки."),
("П16. Ищем вам водителя (предзаказ)","если водитель предзаказа не вышел на линию вовремя","Finding you a driver","(текст зависит от причины)","en","Ищем вам водителя","(текст зависит от причины)"),
("П17. Ищем другого водителя","если водителя сменили или он стал недоступен","Finding you another driver","Your driver was changed — we’re matching you again.","en","Ищем другого водителя","Водитель сменился — подбираем нового."),
("П18. Поездка отменена — неявка","если пассажир не вышел","Ride canceled — no-show","The driver waited but you did not come. A no-show fee of €5.00 applies.","en","Поездка отменена — неявка","Водитель ждал, но вы не вышли. Начислен сбор за неявку 5,00 €."),
("П19. Напоминание о предзаказе","примерно за час до предзаказа","Your pre-booked ride is in about an hour","Pickup at 10:00 (Cyprus time) — Larnaca Airport.","en","Ваш предзаказ примерно через час","Посадка в 10:00 (время Кипра) — Larnaca Airport."),
]
D=[
("В1. Новый заказ","предложение заказа, висит 10 секунд","🚕 Новый заказ","Larnaca Airport · ~4 мин до клиента — нажмите, чтобы открыть","ok"),
("В2. Попутчик по пути (предложение)","водителю, когда предлагают подсадить попутчика","👥 Попутчик по пути","+6 мин · €84.00 вместо €60.00 — нажмите, чтобы ответить","ok"),
("В3. Попутчик вышел из поездки","если один пассажир пары отменил","Попутчик вышел из поездки","Один пассажир отказался от совместной поездки. Второй платит полную цену.","ok"),
("В4. Пассажир добавил остановку","во время поездки","Stop added by the passenger","New stop: Makariou Ave","en","Пассажир добавил остановку","Новая остановка: Makariou Ave"),
("В5. Пассажир убрал остановку","во время поездки","Stop removed by the passenger","The passenger removed the stop.","en","Пассажир убрал остановку","Пассажир убрал остановку."),
("В6. Код посадки включён","пассажир включил код","Start code switched on","Ask the passenger for the 4-digit code to start the trip.","en","Код посадки включён","Спросите у пассажира 4-значный код, чтобы начать поездку."),
("В7. Код посадки выключен","пассажир выключил код","Start code switched off","No start code needed for this trip.","en","Код посадки выключен","Для этой поездки код не нужен."),
("В8. Скоро предзаказ","напоминание выйти на линию","Upcoming pre-booked ride","Pickup 10:00 at Larnaca Airport · flight A3 612. Go online in time.","en","Скоро предзаказ","Посадка в 10:00, Larnaca Airport · рейс A3 612. Выйдите на линию вовремя."),
("В9. Предзаказ стал активным","когда пора ехать к клиенту","Pre-booked ride is now active","Pickup 10:00 at Larnaca Airport. Head to the pickup in time.","en","Предзаказ активен","Посадка в 10:00, Larnaca Airport. Выезжайте вовремя."),
("В10. Изменение по предзаказу","предзаказ отменён пассажиром / передан другому / снят","Pre-booked ride update","A ride you pre-booked was canceled by the passenger.","en","Изменение по предзаказу","Пассажир отменил ваш предзаказ."),
("В11. Пассажир отменил поездку","если пассажир отменил текущий заказ","Ride canceled","The passenger canceled this ride.","en","Поездка отменена","Пассажир отменил поездку."),
]
def card(t,b):
    return f'<div class="n"><img src="file:///home/claude/cyprus_taxi/public/icons/icon-192.png"><div class="tx"><div class="hd"><b>IL-Y</b><span>сейчас</span></div><div class="t">{html.escape(t)}</div><div class="b">{html.escape(b)}</div></div></div>'
def item(r):
    name,when,t,b,st=r[:5]
    h=f'<div class="it"><div class="nm">{html.escape(name)}</div><div class="wh">Когда: {html.escape(when)}</div>'
    if st=='ok':
        h+='<div class="tag ok">✓ уже на языке телефона (8 языков)</div>'+card(t,b)
    else:
        h+='<div class="tag en">Сейчас приходит на английском:</div>'+card(t,b)+'<div class="tag fut">После перевода (по-русски):</div>'+card(r[5],r[6])
    return h+'</div>'
css='''body{margin:0;background:#1b1f22;font:15px/1.35 -apple-system,system-ui,sans-serif;color:#eef2ef;padding:18px;width:430px}
h1{font-size:22px;margin:4px 0 14px;color:#C8FF46}.it{background:#252b2f;border-radius:16px;padding:12px;margin:0 0 12px}
.nm{font-weight:800;font-size:16.5px}.wh{color:#9aa6a0;font-size:13.5px;margin:2px 0 8px}
.tag{font-size:12.5px;font-weight:700;margin:6px 0 4px}.ok{color:#C8FF46}.en{color:#ffb547}.fut{color:#9ad1ff}
.n{display:flex;gap:10px;background:rgba(245,245,247,.96);color:#111;border-radius:18px;padding:10px 12px;box-shadow:0 2px 8px rgba(0,0,0,.4)}
.n img{width:38px;height:38px;border-radius:9px}.tx{flex:1;min-width:0}.hd{display:flex;justify-content:space-between;font-size:12px;color:#666}
.hd b{color:#333;font-weight:600;letter-spacing:.3px}.t{font-weight:700;font-size:14.5px;margin-top:1px}.b{font-size:14px;color:#222}'''
pages=[('pax1','Пассажиру — с попутчиком (уже переведено)',P[:7]),('pax2','Пассажиру — обычные (1/2)',P[7:13]),('pax3','Пассажиру — обычные (2/2)',P[13:]),('drv1','Водителю (1/2)',D[:6]),('drv2','Водителю (2/2)',D[6:])]
for fn,title,rows in pages:
    open(f'/tmp/notif/{fn}.html','w').write(f'<html><head><meta charset="utf-8"><style>{css}</style></head><body><h1>{title}</h1>'+''.join(item(r) for r in rows)+'</body></html>')
