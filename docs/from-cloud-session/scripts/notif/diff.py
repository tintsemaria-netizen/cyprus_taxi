import html
def card(t,b):
    return f'<div class="n"><img src="file:///home/claude/cyprus_taxi/public/icons/icon-192.png"><div class="tx"><div class="hd"><b>IL-Y</b><span>сейчас</span></div><div class="t">{html.escape(t)}</div><div class="b">{html.escape(b)}</div></div></div>'
NONE='<div class="none">Уведомление не приходит</div>'
def item(name, note, before, after):
    h=f'<div class="it"><div class="nm">{html.escape(name)}</div>'
    if note: h+=f'<div class="wh">{html.escape(note)}</div>'
    h+='<div class="tag was">Было:</div>'+''.join(card(*c) if c else NONE for c in before)
    h+='<div class="tag now">Стало:</div>'+''.join(card(*c) if c else NONE for c in after)
    return h+'</div>'
P=[
item('П1. Водитель назначен (с попутчиком)','',[('Водитель назначен — поездка с попутчиком','Вы едете с попутчиком: 42,00 € вместо 60,00 €.')],[('Водитель назначен — поездка с попутчиком','Вы едете с попутчиком: скидка −30%.')]),
item('П2. К вам присоединился попутчик','',[('К вам присоединился попутчик','Ваша цена теперь 42,00 €.')],[('К вам присоединился попутчик','Ваша поездка теперь со скидкой −30%.')]),
item('П3. Поездка с попутчиком подтверждена','Предзаказ: теперь приходит сразу, без вопроса',[('Поездка с попутчиком подтверждена','Ваша цена теперь 42,00 €.')],[('Поездка с попутчиком подтверждена','Ваша поездка со скидкой −30%.')]),
item('П7. Нашёлся попутчик — пассажир уже едет','Вопрос задаётся только тому, кто уже в машине',[('👥 Нашёлся попутчик','взрослых: 1, чемоданов: 1 · +6 мин · дешевле на €18.00 — нажмите, чтобы ответить')],[('👥 Нашёлся попутчик','взрослых: 1, чемоданов: 1 · +6 мин · −30% — нажмите, чтобы ответить')]),
item('П7. Нашёлся попутчик — предзаказ (и табло)','Оба уже выбрали «Попутчик» со своим временем «быть на месте» — пара подтверждается сама',[('👥 Нашёлся попутчик','взрослых: 1, чемоданов: 1 · +6 мин · дешевле на €18.00 — нажмите, чтобы ответить')],[None,('Поездка с попутчиком подтверждена','Ваша поездка со скидкой −30%.')]),
item('П12. Водитель взял заказ из свободных','Как П11 — клиент не знает про свободные заказы',[('Driver found','A driver took your ride and is on the way — track them live.')],[('Водитель назначен','Водитель уже едет — следите за ним на карте.')]),
item('П15. Смена водителя (предзаказ)','Примечание: и раньше на деле не приходило — правило 19.11 «смены водителя предзаказа не объявлять»',[('Driver change','Your confirmed driver can no longer make it. We will find you another driver automatically before pickup.')],[None]),
item('П16. Водитель не вышел на линию вовремя','Теперь приходит всегда (раньше по предзаказам не приходило)',[('Finding you a driver','Your confirmed driver could not make it in time. We are finding you another driver automatically.')],[('Меняем водителя','К сожалению, водитель не успел выйти на линию вовремя. Мы сейчас назначим другого водителя.')]),
item('П19. Напоминания о предзаказе','Заказ на 10:00 → 09:00 и 09:30',[('Your pre-booked ride is in about an hour','Pickup at 10:00 (Cyprus time) — Larnaca Airport.')],[('Ваш предзаказ примерно через час','Посадка в 10:00 — Larnaca Airport.'),('Ваш предзаказ через 30 минут','Посадка в 10:00 — Larnaca Airport.')]),
]
D=[
item('В2. Попутчик по пути (предложение водителю)','',[('👥 Попутчик по пути','+6 мин · €84.00 вместо €60.00 — нажмите, чтобы ответить')],[('👥 Попутчик по пути','+6 мин · увеличит заработок на +40% — нажмите, чтобы ответить')]),
item('В3. Попутчик вышел из поездки','Попутчик просто пропадает с экрана поездки',[('Попутчик вышел из поездки','Один пассажир отказался от совместной поездки. Второй платит полную цену.')],[None]),
item('В4. Пассажир добавил остановку','Навигатор сам строит новый маршрут через остановку',[('Stop added by the passenger','New stop: Makariou Ave')],[('Пассажир добавил остановку','Построен новый маршрут.')]),
item('В5. Пассажир убрал остановку','Навигатор сам перестраивает маршрут',[('Stop removed by the passenger','The passenger removed the stop.')],[('Пассажир убрал остановку','Строим новый маршрут.')]),
item('В6. Код посадки включён','',[('Start code switched on','Ask the passenger for the 4-digit code to start the trip.')],[None]),
item('В7. Код посадки выключен','',[('Start code switched off','No start code needed for this trip.')],[None]),
item('В8. Напоминания водителю о предзаказе','Заказ на 10:00 → 09:00 и 09:25',[('Upcoming pre-booked ride','Pickup Mon 23 Nov, 10:00 at Larnaca Airport · flight A3 612. Go online in time.')],[('Скоро предзаказ','Посадка в 10:00, Larnaca Airport · рейс A3 612. Выйдите на линию вовремя.'),('Предзаказ через 35 минут','Посадка в 10:00, Larnaca Airport · рейс A3 612. Выйдите на линию вовремя.')]),
]
css='''body{margin:0;background:#1b1f22;font:15px/1.35 -apple-system,system-ui,sans-serif;color:#eef2ef;padding:18px;width:430px}
h1{font-size:22px;margin:4px 0 14px;color:#C8FF46}.it{background:#252b2f;border-radius:16px;padding:12px;margin:0 0 12px}
.nm{font-weight:800;font-size:16.5px}.wh{color:#9aa6a0;font-size:13.5px;margin:2px 0 6px}
.tag{font-size:12.5px;font-weight:700;margin:8px 0 4px}.was{color:#ff8a7a}.now{color:#C8FF46}
.none{border:1.5px dashed #59646b;border-radius:14px;padding:12px;color:#9aa6a0;text-align:center;font-size:14px;margin-bottom:6px}
.n{display:flex;gap:10px;background:rgba(245,245,247,.96);color:#111;border-radius:18px;padding:10px 12px;box-shadow:0 2px 8px rgba(0,0,0,.4);margin-bottom:6px}
.n img{width:38px;height:38px;border-radius:9px}.tx{flex:1;min-width:0}.hd{display:flex;justify-content:space-between;font-size:12px;color:#666}
.hd b{color:#333;font-weight:600}.t{font-weight:700;font-size:14.5px;margin-top:1px}.b{font-size:14px;color:#222}'''
pages=[('d-pax1','Пассажиру: было → стало (1/2)',P[:5]),('d-pax2','Пассажиру: было → стало (2/2)',P[5:]),('d-drv','Водителю: было → стало',D)]
for fn,t,rows in pages:
    open(f'/tmp/notif/{fn}.html','w').write(f'<html><head><meta charset="utf-8"><style>{css}</style></head><body><h1>{t}</h1>'+''.join(rows)+'</body></html>')
