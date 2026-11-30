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
