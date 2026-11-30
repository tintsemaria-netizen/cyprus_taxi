import type { MsgKey } from '@/i18n/I18nProvider';

// Tools in the staff search «🔍» (2026-11-29, operator): settings and buttons inside the pages, found by
// their name or by everyday words (ru + en). A tap opens the page and lights the item up («find» = the
// text shown there). Admin and dispatcher only — the fleet owner gets no tools (operator).
// When a tool is added to a page, add its line here.

export interface SearchTool {
  label: MsgKey;           // shown in the results
  find?: MsgKey;           // the text on the page to light up (defaults to label)
  note?: MsgKey;           // shown under the label instead of the page name
  href: string;
  roles: ('ADMIN' | 'DISPATCHER')[];
  owner?: boolean;         // superadmin only
  words: string;
}

const A: SearchTool['roles'] = ['ADMIN'];
const AD: SearchTool['roles'] = ['ADMIN', 'DISPATCHER'];

export const SEARCH_TOOLS: SearchTool[] = [
  // Settings
  { label: 'staff.settings.operator', href: '/admin/settings', roles: A, words: 'оператор компания фирма название operator company name' },
  { label: 'staff.settings.operatorAddress', href: '/admin/settings', roles: A, words: 'адрес юридический address legal' },
  { label: 'staff.settings.supportPhone', href: '/admin/settings', roles: A, words: 'телефон поддержки номер поддержка support phone' },
  { label: 'staff.settings.supportEmail', href: '/admin/settings', roles: A, words: 'почта email имейл поддержка support mail' },
  { label: 'staff.settings.googleReview', href: '/admin/settings', roles: A, words: 'отзыв гугл google review place' },
  { label: 'staff.settings.schedMin', href: '/admin/settings', roles: A, words: 'предзаказ заранее минимум минут prebook advance scheduled' },
  { label: 'staff.settings.schedMax', href: '/admin/settings', roles: A, words: 'предзаказ дней максимум вперёд prebook days scheduled' },
  { label: 'staff.settings.shareMode', href: '/admin/settings', roles: A, words: 'попутчик пп время прибытия выезда share ride time' },
  { label: 'staff.settings.shareSlot', href: '/admin/settings', roles: A, words: 'попутчик пп часы выезда слот интервал share slot' },
  { label: 'staff.settings.shareMin', href: '/admin/settings', roles: A, words: 'попутчик пп предзаказ заранее share prebook' },
  { label: 'staff.settings.minStop', href: '/admin/settings', roles: A, words: 'расстояние минимальное метры остановка distance' },
  { label: 'staff.settings.area', href: '/admin/settings', roles: A, words: 'зона обслуживания полигон граница территория service area' },
  // Tariffs (2026-11-29)
  { label: 'staff.tariffs.markupPct', href: '/admin/tariffs', roles: A, words: 'тариф цена надбавка счётчик процент стоимость поездки tariff price markup meter' },
  { label: 'staff.tariffs.xlPct', href: '/admin/tariffs', roles: A, words: 'xl минивэн надбавка тариф цена minivan tariff' },
  { label: 'staff.tariffs.lateCancelFeeCents', href: '/admin/tariffs', roles: A, words: 'неявка штраф отмена клиент не пришёл no-show fee cancel' },
  { label: 'staff.tariffs.prebookCancelFeeCents', href: '/admin/tariffs', roles: A, words: 'отмена предзаказа штраф поздняя отмена prebook cancel fee' },
  { label: 'staff.search.tool.shareDiscount', find: 'staff.tariffs.shareDiscountPct', href: '/admin/tariffs', roles: A, words: 'попутчик пп скидка процент share discount' },
  { label: 'staff.search.tool.shareNoShow', find: 'staff.tariffs.shareNoShowFeeCents', href: '/admin/tariffs', roles: A, words: 'попутчик пп неявка штраф пара share no-show' },
  { label: 'staff.tariffs.commissionPct', href: '/admin/tariffs', roles: A, words: 'комиссия процент сервиса commission' },
  // Drivers, cars, fleets, clients
  { label: 'staff.drivers.add', href: '/admin/drivers', roles: A, words: 'добавить водителя новый водитель создать add new driver' },
  { label: 'staff.search.tool.bind', find: 'staff.drivers.bind', href: '/admin/drivers', roles: A, words: 'привязать машину водителю машина bind car vehicle' },
  { label: 'staff.search.tool.driverPw', find: 'staff.drivers.resetPw', href: '/admin/drivers', roles: A, words: 'сбросить пароль водителя забыл пароль reset password driver' },
  { label: 'staff.search.tool.addCar', find: 'staff.vehicles.add', href: '/admin/vehicles', roles: A, words: 'добавить машину автомобиль новая машина add car vehicle' },
  { label: 'staff.fleets.add', href: '/admin/fleets', roles: A, words: 'создать автопарк таксопарк новый fleet create' },
  { label: 'staff.search.tool.paxPw', note: 'staff.search.tool.inClient', href: '/admin/passengers', roles: A, words: 'сбросить пароль клиента пассажир забыл пароль reset password client passenger' },
  // Superadmin
  { label: 'staff.search.tool.addStaff', find: 'staff.team.add', href: '/admin/staff', roles: A, owner: true, words: 'сотрудник добавить диспетчер админ новый staff dispatcher admin add' },
  { label: 'staff.search.tool.staffMfa', find: 'staff.team.resetMfa', href: '/admin/staff', roles: A, owner: true, words: '2fa двухфакторный сбросить код сотрудник reset mfa' },
  { label: 'staff.search.tool.staffOff', find: 'staff.team.disable', href: '/admin/staff', roles: A, owner: true, words: 'выключить доступ сотрудник уволить заблокировать disable staff' },
  { label: 'staff.acc.vatTitle', href: '/admin/accounting', roles: A, owner: true, words: 'ндс налог оборот порог vat tax' },
  // Card payouts to fleets and accountants (2026-11-30).
  { label: 'staff.fleetPay.title', note: 'staff.search.tool.inFleet', href: '/admin/fleets', roles: A, words: 'выплаты выплата выплатить карта картой автопарк таксопарк iban payout payouts card fleet' },
  { label: 'staff.fleetPay.mark', find: 'staff.fleetPay.title', note: 'staff.search.tool.inFleet', href: '/admin/fleets', roles: A, owner: true, words: 'отметить выплату выплаты выплачено оплачено перевод mark payout payouts paid' },
  { label: 'staff.search.tool.addAccountant', find: 'staff.team.add', href: '/admin/staff', roles: A, owner: true, words: 'бухгалтер бухгалтерия доступ бухгалтеру сотрудник accountant books' },
  { label: 'staff.acc.custom', href: '/admin/accounting', roles: A, owner: true, words: 'свои даты период с по бухгалтерия own dates period accounting' },
  // «Лупа находит все инструменты» (2026-11-30, operator): every page's buttons and settings.
  { label: 'staff.search.tool.appReview', find: 'staff.apps.pending', href: '/admin/applications', roles: A, words: 'заявка заявки регистрация новый водитель проверить документы одобрить отклонить application approve reject' },
  { label: 'staff.search.tool.viewAs', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, owner: true, words: 'глазами водителя приложение водителя посмотреть как видит view as driver' },
  { label: 'staff.search.tool.blockDriver', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, words: 'заблокировать блокировка закрыть доступ водитель бан наказать block ban driver' },
  { label: 'staff.search.tool.writeDriver', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, words: 'написать водителю сообщение одному водителю message driver' },
  { label: 'staff.search.tool.driverReport', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, words: 'отчёт заработок часы на линии км пробег наличные карта выполнено отказы report earnings hours' },
  { label: 'staff.search.tool.driverStatement', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, words: 'выписка месяц pdf налоговая statement monthly' },
  { label: 'staff.search.tool.driverDocs', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, words: 'документы права паспорт лицензия срок истекает documents licence expiry' },
  { label: 'staff.search.tool.driverTrips', note: 'staff.search.tool.inDriver', href: '/admin/drivers', roles: A, words: 'поездки водителя история маршрут trips history' },
  { label: 'staff.search.tool.carDocs', href: '/admin/vehicles', roles: A, words: 'страховка лицензия такси техосмотр регистрация машины документы insurance taxi licence car documents' },
  { label: 'staff.search.tool.blockPax', note: 'staff.search.tool.inClient', href: '/admin/passengers', roles: A, words: 'заблокировать клиента пассажира блокировка бан block client passenger' },
  { label: 'staff.search.tool.paxRides', find: 'staff.pax.ridesTitle', note: 'staff.search.tool.inClient', href: '/admin/passengers', roles: A, words: 'поездки клиента история пассажира trips client' },
  { label: 'staff.search.tool.tickets', find: 'staff.tickets.title', href: '/admin/tickets', roles: A, words: 'обращение обращения жалоба поддержка забытая вещь потерял нашёл спор цена ticket support complaint lost found' },
  { label: 'staff.search.tool.ticketReply', note: 'staff.search.tool.inTicket', href: '/admin/tickets', roles: A, words: 'ответить ответ обращение поддержка reply ticket' },
  { label: 'staff.search.tool.ticketAssign', note: 'staff.search.tool.inTicket', href: '/admin/tickets', roles: A, words: 'ответственный назначить обращение assign ticket' },
  { label: 'staff.search.tool.ticketNote', note: 'staff.search.tool.inTicket', href: '/admin/tickets', roles: A, words: 'заметка внутренняя скрытая обращение internal note' },
  { label: 'staff.search.tool.newsSend', find: 'staff.news.send', href: '/admin/news', roles: A, words: 'объявление объявления рассылка новости водителям всем городу автопарку announcement broadcast news' },
  { label: 'staff.search.tool.newsRead', find: 'staff.news.sent', href: '/admin/news', roles: A, words: 'прочитал прочитали объявление непрочитано read announcement' },
  { label: 'staff.search.tool.analytics', href: '/admin/analytics', roles: A, words: 'аналитика статистика заказы отказы время подачи график analytics statistics' },
  { label: 'staff.search.tool.reliability', find: 'staff.rel.title', href: '/admin/reliability', roles: A, words: 'надёжность рейтинг gps отказы пропуски водители reliability rating' },
  { label: 'staff.search.tool.alerts', find: 'staff.alerts.title', href: '/admin/reliability', roles: A, words: 'сигналы ошибки письма не отправлено система alerts errors emails' },
  { label: 'staff.search.tool.fixedPrices', find: 'staff.fixed.newZone', href: '/admin/fixed-prices', roles: A, words: 'фикс фиксированная цена аэропорт ларнака пафос зона fixed price airport' },
  { label: 'staff.search.tool.minFares', find: 'staff.minFare.newZone', href: '/admin/min-fares', roles: A, words: 'минимальная цена минимум предзаказ зона minimum fare' },
  { label: 'staff.search.tool.noGo', href: '/admin/no-go', roles: A, words: 'запретная зона не возим нельзя no-go forbidden zone' },
  { label: 'staff.search.tool.pickupPoints', href: '/admin/pickup-points', roles: A, words: 'точка посадки территория место встречи pickup point' },
  { label: 'staff.search.tool.stands', href: '/admin/stands', roles: A, words: 'стоянка очередь такси стоянки stand queue' },
  { label: 'staff.search.tool.changes', find: 'staff.changes.title', href: '/admin/changes', roles: A, owner: true, words: 'журнал изменения кто что поменял история аудит change log audit' },
  { label: 'staff.search.tool.accIncome', find: 'staff.acc.addIncome', href: '/admin/accounting', roles: A, owner: true, words: 'доход добавить приход income add' },
  { label: 'staff.search.tool.accExpense', find: 'staff.acc.addExpense', href: '/admin/accounting', roles: A, owner: true, words: 'расход добавить затраты оплата expense add' },
  { label: 'staff.search.tool.accRecurring', find: 'staff.acc.addRecurring', href: '/admin/accounting', roles: A, owner: true, words: 'регулярный ежемесячный подписка сервер домен recurring subscription' },
  { label: 'staff.search.tool.accExport', find: 'staff.acc.export', href: '/admin/accounting', roles: A, owner: true, words: 'выгрузить excel csv бухгалтер экспорт export' },
  { label: 'staff.search.tool.accProfit', find: 'staff.acc.profit', href: '/admin/accounting', roles: A, owner: true, words: 'прибыль доход расход налог корпоративный оборот profit tax income' },
  { label: 'staff.search.tool.dispPhones', find: 'staff.settings.dispPhones', href: '/admin/settings', roles: A, owner: true, words: 'диспетчер номера телефонов видит клиента водителя dispatcher phones' },
  { label: 'staff.search.tool.tariffApprove', href: '/admin/tariffs', roles: A, owner: true, words: 'подтвердить тариф одобрить изменение цены approve tariff' },
  { label: 'staff.search.tool.fleetIban', note: 'staff.search.tool.inFleet', href: '/admin/fleets', roles: A, words: 'iban счёт автопарк реквизиты bank account fleet' },
  { label: 'staff.search.tool.fleetOwnerPw', find: 'staff.drivers.resetPw', href: '/admin/fleets', roles: A, words: 'пароль владелец автопарка сбросить reset password fleet owner' },
  { label: 'staff.search.tool.fleetOff', find: 'staff.deactivate', href: '/admin/fleets', roles: A, words: 'выключить деактивировать автопарк deactivate fleet' },
  { label: 'staff.search.tool.notify', href: '/staff/security', roles: AD, words: 'уведомления push пуш колокольчик телефон notifications' },
  { label: 'staff.search.tool.preorders', href: '/dispatch', roles: AD, words: 'предзаказ предзаказы заранее запланированные prebook scheduled' },
  { label: 'staff.search.tool.assignOverride', note: 'staff.search.tool.inOrder', href: '/dispatch', roles: AD, words: 'вручную назначить диспетчер ручное назначение manual assign' },
  // Admin and dispatcher
  { label: 'staff.sec.tfa', href: '/staff/security', roles: AD, words: '2fa двухфакторная безопасность код вход security two factor' },
  { label: 'staff.search.tool.findOrder', find: 'staff.dispatch.search', href: '/dispatch', roles: AD, words: 'найти заказ по телефону номер заказа очередь заказов find order phone' },
  { label: 'staff.search.tool.carsMap', find: 'staff.dispatch.map', href: '/dispatch', roles: AD, words: 'карта машины на линии где машины map cars online' },
  { label: 'staff.booking.assignDriver', note: 'staff.search.tool.inOrder', href: '/dispatch', roles: AD, words: 'назначить водителя вручную переназначить assign driver manual' },
  { label: 'staff.booking.cancelConfirm', note: 'staff.search.tool.inOrder', href: '/dispatch', roles: AD, words: 'отменить заказ отмена cancel order' },
];

/** Tools this person may use: no tools for the fleet owner; owner-only tools for the superadmin. */
export function toolsFor(role: string, isOwner: boolean): SearchTool[] {
  if (role !== 'ADMIN' && role !== 'DISPATCHER') return [];
  return SEARCH_TOOLS.filter((x) => x.roles.includes(role) && (!x.owner || isOwner));
}
