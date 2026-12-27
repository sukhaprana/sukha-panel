/* =====================================================================
   SUKHA PRANA · ПАНЕЛЬ КОМАНДЫ
   Блок для Тильды (вставить целиком в блок T123 «HTML-код»).
   Как устроен код: он разбит на БЛОКИ с подписями «Что делает / Можно менять / Не трогать».
   Ищите по слову «БЛОК» (Ctrl+F).
     БЛОК 1  · НАСТРОЙКИ ......... режим demo / gas, адрес сервера (в рабочей версии — config.js)
     БЛОК 2  · УТИЛИТЫ ........... даты, деньги, экранирование
     БЛОК 3  · РОЛИ И ПРАВА ...... кто что видит (то же проверяет сервер)
     БЛОК 3а · ДОГОВОР АДМИНА .... смены, проценты, KPI, штрафы
     БЛОК 3б · ФИНАНСЫ ........... строки доходов и расходов
     БЛОК 4  · ДАННЫЕ И СЕРВЕР ... действия сервера (общие с Google Apps Script)
     БЛОК 4б · СВЯЗЬ С СЕРВЕРОМ .. демо-хранилище и Api.call
     БЛОК 5  · ВХОД
     БЛОК 6  · ЗАДАЧИ: ВЫБОРКИ
     БЛОК 7  · ЭКРАНЫ ............ вся вёрстка, по экрану на функцию
     БЛОК 8  · CSV И PDF
     БЛОК 9  · КНОПКИ И ФОРМЫ
     БЛОК 10 · ОБНОВЛЕНИЕ, ПУШ, СТАРТ
   ===================================================================== */
(function(){
'use strict';
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function(){});

/* ВЕРСИЯ СБОРКИ ПАНЕЛИ. Показывается на экране входа и в профиле; сервер сверяет её
   при каждом обновлении данных (bootstrap.build) и подсказывает, какая из сторон устарела.
   При публикации новой версии: увеличьте BUILD здесь, CORE_BUILD (общий с сервером) и ?v=… в index.html. */
const BUILD = 12;
const BUILD_NAME = 'v12 · 27 декабря 2026';

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 1 · НАСТРОЙКИ (CONFIG)
   Что делает:   режим работы, адрес сервера, сроки по умолчанию, ссылки на карты.
   Можно менять: значения справа от двоеточий. В рабочей версии всё нужное задаётся в config.js — сюда лезть не обязательно.
   Не трогать:   имена слева от двоеточий.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 1. CONFIG ---------- */
const CONFIG = Object.assign({
  MODE: 'gas',            // 'demo' — данные в браузере (прототип); 'gas' — Google Таблица через Apps Script
  API_URL: '',             // URL веб-приложения Apps Script (…/exec), нужен для MODE:'gas'
  DEFAULT_DUE_TIME: '20:00',
  GEN_DAYS_AHEAD: 7,       // на сколько дней вперёд создавать регулярные задачи
  REOPEN_FALLBACK: 90,     // до какого % опускается прогресс, если готовую задачу вернули «в работу»
  HTML2PDF_URL: 'vendor/html2pdf-0.14.0.bundle.min.js',
  MAMMOTH_URL: 'vendor/mammoth-1.13.0.min.js', // чтение .docx в браузере
  IMG_MAX_SIDE: 1200,      // фото из Word уменьшаются до этого размера по длинной стороне
  GUIDE_MAX_STEPS: 12,
  /* Карточки студии на картах. Отзывы с них подтягивает сервер (Apps Script) по расписанию */
  YANDEX_ORG_ID: '156323077282',
  TWOGIS_FIRM_ID: '70000001102493524',
  /* Рабочая версия (MODE:'gas') */
  TG_BOT: '',              // имя Telegram-бота без @ — для кнопки «Подключить Telegram»
  FIREBASE: null,          // настройки веб-приложения Firebase — для пушей на телефон
  VAPID_KEY: '',           // ключ Web Push из Firebase (Cloud Messaging → Web Push certificates)
  REFRESH_SEC: 60          // как часто подтягивать изменения коллег с сервера
}, (typeof window!=='undefined' && window.SP_CONFIG) || {});  // window.SP_CONFIG — из config.js, перекрывает значения выше

/*@CORE-START — отсюда и до @CORE-END код общий для браузера и Google Apps Script */
/* Версия данных/протокола: панель и сервер сверяют её, чтобы подсказать, что нужно обновить.
   panel.js BUILD == Code.gs CORE_BUILD в одной поставке. */
const CORE_BUILD = 12;
/* ════════════════════════════════════════════════════════════════════════
   БЛОК 2 · УТИЛИТЫ
   Что делает:   даты, деньги, экранирование текста — мелкие помощники для всего кода.
   Можно менять: названия месяцев и дней недели.
   Не трогать:   остальное: этим пользуются все блоки и сервер Google.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 2. УТИЛИТЫ ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeUrl = u => { const s = String(u ?? '').trim(); return /^(?:https?:|mailto:|tel:|\/|#)/i.test(s) ? esc(s) : '#'; };
const sheetText = v => typeof v==='string' && /^[\s]*[=+@\-]/.test(v) ? "'" + v : v;
const safeImg = s => { const str = String(s ?? '').trim(); return (/^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);base64,/i.test(str) || /^https?:\/\//i.test(str)) ? esc(str) : ''; };
/* private: — ссылка внутри базы, никогда не публичный URL. */
const photoAttrs = value => /^private:[A-Za-z0-9_-]{10,160}$/.test(String(value||''))
  ? `src="data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7" data-private-photo="${esc(value.slice(8))}"`
  : `src="${safeImg(value)}"`;
/* Границы доверия общие для демо и Apps Script. Денежные значения храним с точностью до копейки. */
const validDate = s => typeof s==='string' && /^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$/.test(s) && ymd(parseYmd(s))===s;
const amountValue = value => { const n=Number(value); return value!=='' && value!=null && Number.isFinite(n) && n>=0 && n<=1e9 ? Math.round(n*100)/100 : null; };
const debtBalance = (rows, owner) => Math.round((rows||[]).filter(x=>!owner||x.owner===owner).reduce((v,x)=>v+(x.type==='loan'||x.type==='borrow'?1:-1)*Number(x.amount||0),0)*100)/100;
const monthBounds = month => { const [y,m]=month.split('-').map(Number); return {from:month+'-01',to:ymd(new Date(y,m,0))}; };
const shiftedMonth = (month,n) => {const [y,m]=month.split('-').map(Number);return ymd(new Date(y,m-1+n,1)).slice(0,7);};
/* Файлы содержат только base64 без data:-префикса. Проверяем тип и сигнатуру, а не расширение само по себе. */
function attachmentSpec(file){
  const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',pdf:'application/pdf',txt:'text/plain',csv:'text/csv'};
  if (!file || typeof file!=='object') return null;
  const name=String(file.name||'').normalize('NFKC').replace(/[\\/<>:"|?*\x00-\x1f\x7f]/g,'_').slice(0,120);
  const ext=name.split('.').pop().toLowerCase(), mime=types[ext], data=file.data;
  if (!mime || typeof data!=='string' || !data.length || data.length>1398104 || data.length%4 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return null;
  const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';let bits=0,acc=0;const head=[];
  for(const c of data.slice(0,32)){if(c==='=')break;acc=(acc<<6)|alphabet.indexOf(c);bits+=6;if(bits>=8){bits-=8;head.push((acc>>bits)&255);}}
  const starts=(bytes)=>bytes.every((b,i)=>head[i]===b);
  if (mime==='image/jpeg' && !starts([255,216,255])) return null;
  if (mime==='image/png' && !starts([137,80,78,71,13,10,26,10])) return null;
  if (mime==='image/webp' && !(starts([82,73,70,70]) && head.slice(8,12).join(',')==='87,69,66,80')) return null;
  if (mime==='application/pdf' && !starts([37,80,68,70,45])) return null;
  if (mime.startsWith('text/') && (head.some(b=>b===0) || starts([77,90]) || starts([80,75]))) return null;
  const size=data.length/4*3-(data.endsWith('==')?2:data.endsWith('=')?1:0);
  return size>0 && size<=1048576 ? {name,mime,data,size} : null;
}
const pad = n => String(n).padStart(2,'0');
const ymd = d => `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;
const parseYmd = s => { const [y,m,d] = s.split('-').map(Number); return new Date(y, m-1, d); };
const addDays = (s,n) => { const d = parseYmd(s); d.setDate(d.getDate()+n); return ymd(d); };
const todayStr = () => ymd(new Date());
const nowIso = () => new Date().toISOString();
const MONTHS_GEN = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
const MONTHS = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
const DOW = ['вс','пн','вт','ср','чт','пт','сб'];
const DOW_FULL = ['воскресенье','понедельник','вторник','среда','четверг','пятница','суббота'];
const fmtDay = s => { const d = parseYmd(s); return `${d.getDate()} ${MONTHS_GEN[d.getMonth()]}`; };
const fmtDayShort = s => { const d = parseYmd(s); return `${pad(d.getDate())}.${pad(d.getMonth()+1)}`; };
const fmtDT = iso => { if(!iso) return ''; const d = new Date(iso); return `${pad(d.getDate())}.${pad(d.getMonth()+1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const money = n => (Number(n)||0).toLocaleString('ru-RU') + ' ₽';
const uid = p => p + (typeof Utilities!=='undefined' && Utilities.getUuid ? Utilities.getUuid() : typeof crypto!=='undefined' && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36)+Math.random().toString(36).slice(2));
const hash = s => { let h = 2166136261; for (const c of s) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; };
const weekStart = s => { const d = parseYmd(s); const k = (d.getDay()+6)%7; d.setDate(d.getDate()-k); return ymd(d); };
/* ════════════════════════════════════════════════════════════════════════
   БЛОК 3 · РОЛИ И ПРАВА
   Что делает:   кто что видит и что может менять. Те же правила проверяет сервер, поэтому подмена кода в браузере ничего не даст.
   Можно менять: подписи ролей, статусов, приоритетов; поля отчёта по умолчанию; аватары.
   Не трогать:   функции Rules.* — после правки их нужно обновить и на сервере (файл 01_Core.gs собирается из этого же кода).
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 3. ПРАВИЛА ---------- */
/* Аватары-зверята: выбор в профиле */
const AVATARS = ['🦊','🐼','🐨','🦁','🐯','🐸','🐙','🦉','🦄','🐢','🐬','🐝','🦋','🐧','🐰','🐱','🐶','🦔','🦥','🦦','🐳','🐞','🦩','🐿️','🦘','🐹','🦭','🐻','🐮','🐷'];
const ROLES = { owner:'Владелец', manager:'Управляющий', admin:'Администратор', smm:'СММ', trainer:'Тренер' };
const LEVELS = { owners:'Собственники', management:'Управление', team:'Команда', smm:'СММ' };
/* Какие разделы задач видит роль. СММ не видит ничьих задач, кроме своих (он в них ответственный или помощник).
   «Тренер» — только совмещаемая роль: сотрудник с ней видит раздел «Команда» и попадает в категорию «Тренеры» в «Продажах и зарплате». */
const ROLE_LEVELS = { owner:['owners','management','team','smm'], manager:['management','team','smm'], admin:['team'], smm:[], trainer:['team'] };
const STATUS = { todo:'Не начато', work:'В работе', wait:'Ждёт решения', done:'Готово', cancel:'Отменено', over:'Просрочено' };
const PRIO = { urgent:'Срочно', high:'Высокий', mid:'Средний', low:'Низкий' };
const PRIO_W = { urgent:4, high:3, mid:2, low:1 };
const isParticipant = (u,t) => !!u && (t.assignee===u.id || t.helper===u.id);
/* Совмещение должностей: основная роль + дополнительные (например, управляющий, который выходит и администратором) */
const rolesOf = u => !u ? [] : [u.role, ...((u.extraRoles||[]).filter(r => r!==u.role))];
const hasRole = (u, r) => rolesOf(u).includes(r);
const isOwner = u => hasRole(u,'owner'), isManager = u => hasRole(u,'manager'), isAdminRole = u => hasRole(u,'admin');
const isPureAdmin = u => isAdminRole(u) && !isOwner(u) && !isManager(u);
const isPureSmm = u => hasRole(u,'smm') && rolesOf(u).length===1;

const Rules = {
  /* Задачу видит: роль, которой открыт раздел, ИЛИ участник (ответственный / помощник) — даже если раздел выше его роли */
  canSeeTask: (u,t) => Rules.levelsFor(u).includes(t.level) || isParticipant(u,t),
  /* Менять название, срок, людей, раздел, связи — владелец, управляющий (в своих разделах) и автор задачи */
  canEditTask: (u,t) => Rules.canSeeTask(u,t) && (isOwner(u) || (isManager(u) && ROLE_LEVELS.manager.includes(t.level)) || t.createdBy===u.id),
  canDeleteTask: (u,t) => (isOwner(u) || isManager(u)) && Rules.canSeeTask(u,t),
  /* разделы, где человек может создавать задачи: свои + «СММ» для роли СММ (только себе) */
  createLevels: u => [...new Set([...Rules.levelsFor(u), ...(hasRole(u,'smm') ? ['smm'] : [])])],
  levelsFor: u => ['owners','management','team','smm'].filter(l => rolesOf(u).some(r => (ROLE_LEVELS[r]||[]).includes(l))),
  /* Снять «Готово» с закрытой задачи может только: тот, кто закрыл, автор задачи или владелец. Остальные — только «вернуть в работу» */
  canLowerDone: (u,t) => isOwner(u) || u.id===t.createdBy || u.id===t.doneBy,
  isLockedFor: (u,t) => t.status==='done' && !Rules.canLowerDone(u,t),
  seeAmounts: u => isOwner(u),
  canCreatePayout: u => isOwner(u),
  canIssuePayout: u => isOwner(u) || isManager(u) || isAdminRole(u),
  canConfirmReview: u => isOwner(u) || isManager(u),
  canEditGuide: u => isOwner(u) || isManager(u),
  /* Важные контакты: редактируют владельцы, управляющий и администраторы; СММ — только читает */
  canEditContacts: u => isOwner(u) || isManager(u) || isAdminRole(u),
  canManageTeam: u => isOwner(u),
  /* Учёт доступен операционной команде; удаление — владельцу и управляющему. */
  canUseInventory: u => isOwner(u) || isManager(u) || isAdminRole(u),
  canDeleteInventory: u => isOwner(u) || isManager(u),
  canEditTemplates: u => isOwner(u) || isManager(u),
  canEditSchedule: u => isOwner(u) || isManager(u),
  canSyncReviews: u => isOwner(u) || isManager(u),
  canSeePayroll: u => isOwner(u) || isManager(u),   // продажи и зарплата админов
  canSeeFinance: u => isOwner(u),                             // доходы и расходы студии
  /* Статистика «вниз по иерархии»: админ видит только админов, управляющий — себя и админов, владелец — всех */
  statsRoles: u => isOwner(u) ? ['owner','manager','admin','smm'] : isManager(u) ? ['manager','admin','smm'] : isAdminRole(u) ? ['admin'] : hasRole(u,'smm') ? ['smm'] : [],
  canDeleteComment: (u,c) => isOwner(u) || c.by===u.id
};

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 3а · ДОГОВОР АДМИНИСТРАТОРА (Приложения 1 и 2)
   Что делает:   ставки за смены, проценты с продаж, KPI и штрафы — по договору.
   Можно менять: суммы и проценты, если договор поменяется.
   Не трогать:   ключи (k, code) — по ним хранятся уже введённые данные.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 3а. СПРАВОЧНИКИ ДОГОВОРА АДМИНИСТРАТОРА (Приложения 1 и 2) ---------- */
const SHIFT_TYPES = [
  { k:'std',     name:'Стандартный',            time:'08:30–21:30', pay:2000 },
  { k:'morning', name:'Расширенный утренний',   time:'07:45–21:30', pay:2300 },
  { k:'evening', name:'Расширенный вечерний',   time:'08:30–22:30', pay:2350 },
  { k:'full',    name:'Полный расширенный',     time:'07:45–22:30', pay:2650 }
];
const SHIFT_KEYS = ['std','morning','evening','full'];
const DEFAULT_RATES = { std:2000, morning:2300, evening:2350, full:2650, halfFactor:0.5 };
const SHIFT_DEFAULT = { start:'09:00', end:'21:00' };
const toMin = t => { const [h,m] = String(t||'0:0').split(':').map(Number); return h*60+m; };
/* Тип смены по времени: раньше 08:30 — расширенное утро, позже 21:30 — расширенный вечер, оба — полный период. Можно задать тип вручную. */
function shiftKind(sh){ if (SHIFT_KEYS.includes(sh.type)) return sh.type; const early = sh.start < '08:30', late = sh.end > '21:30'; return early&&late ? 'full' : early ? 'morning' : late ? 'evening' : 'std'; }
function shiftPay(sh, rates){
  const r = { ...DEFAULT_RATES, ...(rates||{}) }; const kind = shiftKind(sh);
  return { kind, pay: Math.round(r[kind] * (sh.half ? r.halfFactor : 1)), hours: Math.max(0, (toMin(sh.end)-toMin(sh.start))/60), units: sh.half ? r.halfFactor : 1 };
}
function periodLabel(from, to){
  const a = parseYmd(from), b = parseYmd(to); const last = new Date(b.getFullYear(), b.getMonth()+1, 0).getDate();
  if (a.getDate()===1 && b.getDate()===last) return `${MONTHS[a.getMonth()]} ${a.getFullYear()}`;
  return `${a.getDate()}–${b.getDate()} ${MONTHS_GEN[a.getMonth()]} ${a.getFullYear()}`;
}
/* Поля отчёта смены — владелец может переименовать, добавить, удалить и поменять порядок */
const DEFAULT_REPORT_FIELDS = [
  { k:'card', label:'Карта', emoji:'💳', type:'money', inTotal:true },
  { k:'cash', label:'Наличными', emoji:'💴', type:'money', inTotal:true },
  { k:'online', label:'Онлайн', emoji:'💸', type:'money', inTotal:true },
  { k:'renewals', label:'Количество продлений после Знакомства/СУПЕР', emoji:'1️⃣', type:'count' },
  { k:'nonRenewals', label:'Количество не продлений после Знакомства/СУПЕР', emoji:'2️⃣', type:'count' },
  { k:'goods', label:'Проданные товары', emoji:'3️⃣', type:'count' },
  { k:'cashInRegister', label:'В кассе наличными', emoji:'', type:'money' },
  { k:'cashNote', label:'Пояснение к кассе', emoji:'', type:'text', attachTo:'cashInRegister' }
];
const REPORT_TYPES = { money:'Сумма, ₽', count:'Количество', text:'Текст' };
/* Ставки: тренеры — за занятие или фикс в месяц; управляющий — фикс; админ — фикс в месяц или по договору (смены + % + KPI) */
const RATE_MODES_TRAINER = { perClass:'за занятие', fixed:'фикс в месяц' };
const RATE_MODES_MANAGER = { fixed:'фикс в месяц', params:'оклад + % от выручки' };
const RATE_MODES_SMM = { fixed:'фикс в месяц', perPost:'за публикацию' };
/* Ключ начисления: тренер tr:<id>, управляющий mgr:<id>, СММ smm:<id>. Администраторы считаются по договору (payroll). */
const PAY_KINDS = { tr:{ title:'Тренеры', unit:'занятий', rates:'trainers', modes:RATE_MODES_TRAINER }, mgr:{ title:'Управляющий', unit:'', rates:'manager', modes:RATE_MODES_MANAGER }, smm:{ title:'СММ', unit:'публикаций', rates:'smm', modes:RATE_MODES_SMM } };
const RATE_MODES_ADMIN = { contract:'по договору: смены + % + KPI', shift:'только фикс за смену', fixed:'фикс в месяц' };
const payoutMonth = p => (p.periodFrom || p.plannedDate || p.createdAt || '').slice(0,7);
/* Настройки уведомлений по умолчанию — у каждого свои.
   shiftRemindMin — за сколько минут до начала смены напомнить (0 — выключено);
   shiftEveAt — в какое время накануне напомнить о завтрашней смене ('' — выключено). */
function defaultNotify(role){
  return { push:true, telegram:false, tgChat:'', remindMin:60, quietFrom:'22:00', quietTo:'08:00', offDays:[], offDates:[], onlyShifts: role==='admin',
    shiftRemindMin:60, shiftEveAt:'19:00', birthdayDays:7,
    types:{ assigned:true, deadline:true, overdue:true, comments:true, schedule:true, report:true, signup: role==='owner', payout:true, birthday:role==='owner'||role==='manager' } };
}
/* Дни рождения — без возраста в уведомлении. 29 февраля в невисокосный год
   отмечаем 28 февраля. UTC-разница дат не зависит от перехода на летнее время. */
const canManageBirthdays = u => isOwner(u)||isManager(u);
const birthdayMD=value=>String(value||'').slice(-5);
const validBirthday = value => value==='' || (typeof value==='string'&&(/^\d{2}-\d{2}$/.test(value)?validDate('2000-'+value):(validDate(value)&&value>='1900-01-01'&&value<=todayStr())));
/* Тренеры без отдельного входа тоже сотрудники; совмещения не дублируем. */
function birthdayStaff(db){
  return [...(db.users||[]).filter(u=>!(rolesOf(u).length===1&&hasRole(u,'trainer')&&(db.trainers||[]).some(t=>t.userId===u.id&&t.active===false))).map(u=>({...u,personKind:'user',recordId:u.id})),...(db.trainers||[]).filter(t=>!t.userId).map(t=>({...t,id:'trainer:'+t.id,recordId:t.id,personKind:'trainer',role:'trainer',status:t.active===false?'inactive':'active',active:t.active!==false}))];
}
/* Совместимость: прежнее число дней читаем как один срок; новые настройки допускают несколько. */
function birthdayOffsets(settings={}){return [...new Set((Array.isArray(settings.birthdayOffsets)?settings.birthdayOffsets:[settings.birthdayDays??7]).map(Number).filter(n=>Number.isInteger(n)&&n>=0&&n<=60))].sort((a,b)=>a-b);}
function birthdayReminders(users, viewer, settings={}, today=todayStr(), scheduledOnly=false){
  if(!canManageBirthdays(viewer)||settings.types?.birthday===false) return [];
  const offsets=birthdayOffsets(settings);const lead=Math.max(0,...offsets);
  const year=Number(today.slice(0,4));
  const utc=s=>Date.UTC(Number(s.slice(0,4)),Number(s.slice(5,7))-1,Number(s.slice(8,10)));
  return users.filter(u=>u.active&&u.status==='active'&&validBirthday(u.birthDate)&&u.birthDate).flatMap(u=>{
    const month=Number(birthdayMD(u.birthDate).slice(0,2)),day=Number(birthdayMD(u.birthDate).slice(3,5));
    const atYear=y=>`${y}-${pad(month)}-${pad(Math.min(day,new Date(y,month,0).getDate()))}`;
    let date=atYear(year);if(date<today) date=atYear(year+1);
    const days=Math.round((utc(date)-utc(today))/864e5);
    if(days>lead||(scheduledOnly&&!offsets.includes(days)&&days!==0)) return [];
    const reminderLead=scheduledOnly?days:offsets.find(n=>n>=days)??lead;
    return [{id:`bd-${u.id}-${date}-${days===0?'today':'ahead'+reminderLead}`,date,days,at:(days===0?date:addDays(date,-reminderLead))+'T09:00:00',icon:'🎂',title:days===0?'Сегодня день рождения':'Скоро день рождения',text:`${u.fullName||u.name} · ${fmtDayShort(date)}${days?' · через '+days+' дн.':''}`,view:'birthdays'}];
  });
}
const RECEIPT_PLACEHOLDER = 'data:image/svg+xml;utf8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="360" viewBox="0 0 240 360"><rect width="240" height="360" fill="#fffdf6"/><g fill="#9a9a9a" font-family="monospace" font-size="13"><text x="24" y="40">SUKHA PRANA</text><text x="24" y="64">КАССОВЫЙ ЧЕК</text><text x="24" y="100">Отчёт о закрытии смены</text><text x="24" y="130">Безнал ......... 25960</text><text x="24" y="152">Наличные ........... 0</text><text x="24" y="190">ИТОГ ........... 25960</text><text x="24" y="320">(пример фото чека)</text></g><path d="M24 210h192M24 220h150M24 230h170M24 240h120" stroke="#ccc" stroke-width="4"/></svg>');

/* Товары и услуги студии. line — строка доходов в финансах; group — правило процента для админа */
const PRODUCTS = [
  { k:'trial_super', name:'Пробное «СУПЕР Знакомство»', price:2400,  group:'trial',      line:'trial_super' },
  { k:'trial',       name:'Пробное «Знакомство»',       price:900,   group:'trial',      line:'trial' },
  { k:'single',      name:'Разовое посещение',          price:1800,  group:'single',     line:'single' },
  { k:'ab4',         name:'Абонемент на 4 занятия',     price:6400,  group:'ab',         line:'ab4' },
  { k:'ab6',         name:'Абонемент на 6 занятий',     price:9000,  group:'ab',         line:'ab6' },
  { k:'ab8',         name:'Абонемент на 8 занятий',     price:11600, group:'ab',         line:'ab8' },
  { k:'ab16',        name:'Абонемент на 16 занятий',    price:21600, group:'ab',         line:'ab16' },
  { k:'unlim',       name:'Месячный безлимит',          price:30000, group:'ab',         line:'unlim' },
  { k:'dayunlim',    name:'Дневной безлимит',           price:14000, group:'ab',         line:'dayunlim' },
  { k:'morning8',    name:'Абонемент «8 утренний»',     price:0,     group:'ab',         line:'morning8' },
  { k:'personal',    name:'Персональное занятие / сплит', price:0,   group:'personal',   line:'personal' },
  { k:'pregnant',    name:'Занятие для беременных',     price:0,     group:'special',    line:'pregnant' },
  { k:'sound',       name:'Звуковая медитация',         price:0,     group:'special',    line:'sound' },
  { k:'commercial',  name:'Коммерческий класс (мастер-класс, интенсив)', price:0, group:'commercial', line:'commercial' },
  { k:'freeze',      name:'Заморозка',                  price:0,     group:'other',      line:'freeze' },
  { k:'goods',       name:'Товары (одежда, аксессуары, питание)', price:0, group:'goods', line:'rentgoods' },
  { k:'rent',        name:'Аренда зала',                price:0,     group:'other',      line:'rentgoods' },
  { k:'fitmost',     name:'Фитмост',                    price:0,     group:'other',      line:'fitmost' }
];
const PRODUCT = Object.fromEntries(PRODUCTS.map(p => [p.k, p]));
const CLIENT_TYPES = { new:'Новый клиент (первая покупка)', return:'Возврат (не был 30+ дней)', current:'Действующий клиент' };
/* Процент администратору с продажи — Приложение 1, раздел 2 */
function commission(s){
  const p = PRODUCT[s.product] || { group:'other' }; const price = Number(s.price)||0; const disc = Number(s.discount)||0;
  const r = (rate, note) => ({ rate, sum: Math.round(price*rate/100), note: note||'' });
  switch (p.group){
    case 'ab':
      if (s.clientType==='new') return r(10);
      if (s.clientType==='return'){
        if (!s.crmTouch) return r(0, 'нет касания в CRM за 24 ч до покупки — возврат не засчитан');
        return r(8, disc>22 ? 'скидка больше 22% — проверьте' : '');
      }
      return r(0, 'продажа действующему клиенту — 0%');
    case 'single': return r(5);
    case 'trial': return r(0);
    case 'personal': return s.clientType==='current' ? r(0) : r(5, disc>25 ? 'скидка больше 25% — проверьте' : '');
    case 'commercial': return s.clientType==='current' ? r(0, 'клиент уже был на коммерческом классе') : r(5);
    case 'goods': return r(10);
    default: return r(0);
  }
}
/* KPI — Приложение 1, раздел 3. auto — значение считается из данных панели, но его можно поправить вручную */
const KPIS = [
  { k:'conversion', name:'Конверсия «пробное → абонемент»', unit:'%',         target:'70% и выше — 4 000 ₽', calc:v => v>=70 ? 4000 : 0 },
  { k:'renewals',   name:'Доля продлений абонементов',     unit:'%',         target:'60–69% — 2 000 · 70–79% — 3 000 · 80%+ — 4 000 ₽', calc:v => v>=80 ? 4000 : v>=70 ? 3000 : v>=60 ? 2000 : 0 },
  { k:'sleeping',   name:'Работа со спящей базой',         unit:'контактов', target:'150+ — 2 000 ₽', calc:v => v>=150 ? 2000 : 0 },
  { k:'reviews',    name:'Отзывы о студии',                unit:'шт.',       target:'5 и более — 1 000 ₽', calc:v => v>=5 ? 1000 : 0, auto:true },
  { k:'returns',    name:'Возврат ушедших клиентов',       unit:'клиентов',  target:'8 и более — 4 000 ₽', calc:v => v>=8 ? 4000 : 0, auto:true },
  { k:'clean',      name:'Поддержание чистоты',            unit:'замечаний', target:'0 — 5 000 · 1–2 — 2 500 ₽', calc:v => v===0 ? 5000 : v<=2 ? 2500 : 0 },
  { k:'commercial', name:'Продажи «Коммерческий класс»',   unit:'продаж',    target:'30 и более — 2 000 ₽', calc:v => v>=30 ? 2000 : 0, auto:true },
  { k:'personal',   name:'Продажи «Персональное занятие»', unit:'продаж',    target:'20 и более — 2 000 ₽', calc:v => v>=20 ? 2000 : 0, auto:true }
];
const KPI_PLAN_BONUS = 3000, KPI_MIN_SHIFTS = 13, KPI_MAX = 27000;
/* Неустойки — Приложение 2. [код, текст, первичная, повторная]; null — «расторжение договора»; extra — к сумме добавляется величина ущерба */
const PEN_CATS = { 1:'Критические', 2:'Работа с клиентами', 3:'Операционные', 4:'Коммуникация', 5:'Дисциплина', 6:'Клиентская база' };
const PENALTIES = [
  ['1.1','Грубое или неуважительное обращение с клиентом',1000,1750],
  ['1.2','Недостача денежных средств в кассе (+ сумма недостачи)',500,1000,'extra'],
  ['1.3','Незакрытие кассовой смены',500,1000],
  ['1.4','Ошибка при проведении операции через ККТ',300,700],
  ['1.5','Оставлен включённым обогреватель',1000,1750],
  ['1.6','Оставлено включённым освещение',300,700],
  ['1.7','Утрата ключей / карты доступа (повторно — стоимость замены)',1500,0,'extra'],
  ['1.8','Разглашение конфиденциальной информации',1750,null],
  ['1.9','Обсуждение данных или поведения клиентов при других клиентах',1000,1750],
  ['1.10','Конфликт с тренером при клиентах',1000,1750],
  ['1.11','Помещение не поставлено на охрану / не снято с охраны',500,1000],
  ['2.1','Не подтверждена запись клиента в системе бронирования',200,400],
  ['2.2','Не отмечен визит клиента в системе',200,400],
  ['2.3','Ошибка при записи клиента (время / направление)',300,600],
  ['2.4','Не подтверждена запись на утренние занятия (08:00)',300,600],
  ['2.5','Клиенту не предложено записаться на следующее занятие',200,400],
  ['2.6','Клиент не проинформирован о правилах абонемента',300,600],
  ['2.7','Клиент не проинформирован о правилах отмены записи',300,600],
  ['2.8','Зона ожидания без напитков / угощения',100,200],
  ['2.9','Не проведена беседа после пробного занятия',500,1000],
  ['2.10','Не проведён вводный инструктаж новому клиенту',300,600],
  ['2.11','Занятие не отменено в одной из систем',1000,2000],
  ['2.12','Неверная информация клиенту о правилах, акциях, расписании',1000,1000],
  ['3.1','Не заполнено расписание в системе бронирования',300,600],
  ['3.2','Не отменено утреннее занятие без записей (п. 3.3 договора)',500,1000],
  ['3.3','Тренер не вовремя уведомлён об отмене занятия',500,1000],
  ['3.4','Тренер приехал на отменённое занятие по вине исполнителя (+ 50% ставки тренеру)',700,1400,'extra'],
  ['3.5','Не поставлена задача в CRM по клиенту',200,400],
  ['3.6','Задача в CRM не выполнена в срок',300,600],
  ['3.7','Не сообщено о закупке расходников (остаток меньше 3 шт.)',300,600],
  ['3.8','Ошибки в ежедневном отчёте',200,400],
  ['3.9','Клиент не подтверждён на утренний класс и не дошёл',300,600],
  ['4.1','Ответ в мессенджере дольше 40 минут (09:00–21:00)',200,400],
  ['4.2','Ответ в мессенджере дольше 1 часа (09:00–21:00)',300,500],
  ['4.3','Нет перезвона по пропущенному вызову в течение 40 минут',300,500],
  ['4.4','Ежедневный отчёт не отправлен до 23:00',500,1000],
  ['4.5','Ежедневный отчёт не по формату',500,1000],
  ['5.1','Опоздание до 15 минут',200,400],
  ['5.2','Опоздание 15–30 минут',400,800],
  ['5.3','Опоздание более 30 минут',700,700],
  ['5.4','Не поддерживается чистота и порядок',200,400],
  ['5.5','Студия не подготовлена к следующему дню',400,400],
  ['5.6','Нет расходников / заявка на закупку не вовремя',200,400],
  ['5.7','Внешний вид не по стандарту',200,400],
  ['5.8','Нет бейджа',100,200],
  ['5.9','Личный телефон при клиентах (не по работе)',300,600],
  ['5.10','Приём пищи при клиентах',200,400],
  ['5.11','Неявка без предупреждения за 24 часа',1750,null],
  ['5.12','Связь с клиентом с личного номера',200,400],
  ['6.1','Нет связи с записавшимся клиентом, который не пришёл',300,600],
  ['6.2','Не зафиксирована причина отказа клиента в CRM',200,400],
  ['6.3','Не связались с новым зарегистрированным клиентом за 3 дня',200,400],
  ['6.4','Не заключён договор с клиентом при продаже',500,1000],
  ['6.5','В карточку клиента не внесена информация о договоре',200,400],
  ['6.6','Не зафиксирована причина непродления',200,400],
  ['6.7','Не поставлена задача, когда клиент не отвечает больше 24 часов',200,400]
].map(([code,text,first,repeat,flag]) => ({ code, text, first, repeat, extra: flag==='extra', cat: Number(code.split('.')[0]) }));
const PEN = Object.fromEntries(PENALTIES.map(p => [p.code, p]));
/* Сумма неустойки с учётом повторности за 90 дней.
   Категория 1 — с первого раза. Категории 2–6 — первый раз устное замечание (0 ₽), со второго раза — первичная сумма, дальше — повторная. */
function penaltyAmount(p, all){
  if(p.amount!==undefined&&p.amount!==null&&p.amount!=='') return {sum:Number(p.amount),label:'сумма вручную'};
  const item = PEN[p.code]; if (!item) return { sum:0, label:'' };
  const from = addDays(p.date, -90);
  const prev = all.filter(x => x.id!==p.id && x.adminId===p.adminId && x.code===p.code && x.date>=from && (x.date<p.date || (x.date===p.date && x.id<p.id))).length;
  const extra = item.extra ? (Number(p.extra)||0) : 0;
  let step = item.cat===1 ? prev : prev-1; // −1 = замечание
  if (step < 0) return { sum:0, label:'замечание (первый раз)', step };
  if (step===0) return { sum:item.first + extra, label:'первичное', step };
  if (item.repeat===null) return { sum:item.first + extra, label:'повторное — основание для расторжения', step, terminate:true };
  return { sum:(item.repeat||0) + extra, label:'повторное', step };
}

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 3б · ФИНАНСЫ: СТРУКТУРА
   Что делает:   строки доходов и расходов по умолчанию (как в вашей таблице).
   Можно менять: названия и суммы по умолчанию. Строки удобнее добавлять прямо в панели (вкладка «Финансы»).
   Не трогать:   ключи k.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 3б. ФИНАНСЫ (по структуре вашей таблицы) ---------- */
const INCOME_LINES = [
  { k:'trial_super', name:'Супер знакомство', group:'Пробные и разовые визиты' },
  { k:'trial', name:'Знакомство', group:'Пробные и разовые визиты' },
  { k:'single', name:'Разовые посещения', group:'Пробные и разовые визиты' },
  { k:'ab4', name:'Абонемент на 4 занятия', group:'Абонементы' },
  { k:'ab6', name:'Абонемент на 6 занятий', group:'Абонементы' },
  { k:'ab8', name:'Абонемент на 8 занятий', group:'Абонементы' },
  { k:'ab16', name:'Абонемент на 16 занятий', group:'Абонементы' },
  { k:'unlim', name:'Месячный безлимит', group:'Абонементы' },
  { k:'dayunlim', name:'Дневной безлимит', group:'Абонементы' },
  { k:'morning8', name:'8 утренний', group:'Абонементы' },
  { k:'personal', name:'Индивидуальные занятия', group:'Индивидуалки' },
  { k:'pregnant', name:'Занятие для беременных', group:'Спец. классы и прочее' },
  { k:'sound', name:'Звуковая медитация', group:'Спец. классы и прочее' },
  { k:'commercial', name:'Мастер-классы и интенсивы', group:'Спец. классы и прочее' },
  { k:'freeze', name:'Заморозка', group:'Спец. классы и прочее' },
  { k:'rentgoods', name:'Аренда зала / продажа товаров', group:'Спец. классы и прочее' },
  { k:'fitmost', name:'Фитмост', group:'Спец. классы и прочее' },
  { k:'diff', name:'Расхождение', group:'Спец. классы и прочее', manualOnly:true }
];
const FIXED_EXPENSES = [
  { k:'rent', name:'Аренда помещения', def:235400 },
  { k:'marketing', name:'Маркетинг и реклама', def:0 },
  { k:'manager', name:'Управляющий', def:0 },
  { k:'internet', name:'Интернет услуги', def:3000 },
  { k:'security', name:'Охрана', def:4000 },
  { k:'accountant', name:'Бухгалтер', def:5000 }
];
const PAYERS = { studio:'Студия', u1:'Влад (личные)', u2:'Катя (личные)' };
/* Кто мог заплатить из личных средств: студия + собственники. Список динамический,
   берётся из активных владельцев — в рабочем режиме не нужно править код под имена. */
const payersList = () => [{ k:'studio', name:'Студия' }, ...activeStaff().filter(u => isOwner(u)).map(u => ({ k:u.id, name:`${u.name} (личные)` }))];
const payerName = k => { const own = (S.data?.users||[]).find(u => u.id===k && isOwner(u)); return own ? `${own.name} (личные)` : 'Студия'; };

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 4 · ДАННЫЕ И ЛОГИКА СЕРВЕРА
   Что делает:   начальные данные и все действия сервера (сохранить задачу, отчёт, выплату…). Работает и в браузере (демо), и в Google Apps Script.
   Можно менять: списки тренеров, гайд по умолчанию, регулярные задачи в buildSeed (влияет только на демо и первый запуск).
   Не трогать:   createServer — это сердце системы; после правок пересоберите 01_Core.gs (см. README).
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 4. ДАННЫЕ ----------
   Все обращения идут через Api.call(action, payload).
   В режиме 'demo' их обрабатывает DemoServer (ниже) — это эмуляция того же
   Apps Script, что будет стоять за Google Таблицей. Проверки прав
   дублируются на сервере, поэтому подмена кода в браузере ничего не даст. */
/* Рабочие задачи первого запуска хранятся только в серверном файле. */
const SEED_TASKS = typeof SERVER_SEED_TASKS==='undefined' ? [] : SERVER_SEED_TASKS;
const TRAINER_NAMES = ['Лущай Екатерина','Коршунова Алена','Николаева Анна','Пономарева Юлия','Рубцова Кира','Гуменная Мария','Яценко Регина','Федорова Мария',
  'Томилина Альбина','Нестерова Пелагея','Солдаткина Евгения','Игнатьев Алексей','Никитина Наталья','Гуреев Евгений','Рудаковская Наталья','Кириллова Регина','Качалова Елизавета','Моисеева Алена'];
const shortName = full => { const w = String(full||'').trim().split(/\s+/); return w.length>=2 ? w[1] : (w[0]||''); };

function buildSeed(){
  const T = todayStr(); const M = T.slice(0,7); const dayN = parseYmd(T).getDate();
  const U = (id,name,fullName,login,role,color,phone,email) => ({ id, name, fullName, login, pass:'1234', role, extraRoles:[], color, phone, email, active:true, status:'active', createdAt:'2026-09-01T10:00:00', notify:defaultNotify(role) });
  const users = [
    U('u1','Владислав','Владислав','vlad','owner','#CCC1FF','',''),
    U('u2','Катя','Лущай Екатерина Евгеньевна','katya','owner','#E8B4C4','',''),
    U('u3','Олег','Парамонов Олег','oleg','manager','#9FC3BE','',''),
    U('u4','Варвара','Зуева Варвара','varvara','admin','#899C84','',''),
    U('u5','Милана','Гурова Милана','milana','admin','#EBCB8B','',''),
    U('u7','Дарья','Белова Дарья (пример)','smm','smm','#B9C7A6','',''),
    // заявка на регистрацию — ждёт подтверждения владельцем (пример)
    { id:'u6', name:'Анастасия', fullName:'Смирнова Анастасия Игоревна', login:'nastya@example.ru', pass:'1234', role:'admin', color:'#B9C7A6',
      phone:'+7 900 000-00-00', email:'nastya@example.ru', active:false, status:'pending', createdAt:addDays(T,-1)+'T18:20:00' }
  ];
  const trainers = TRAINER_NAMES.map((n,i) => ({ id:'tr'+(i+1), fullName:n, name:n, phone:'', note: i===0 ? 'также собственник' : '', active:true }));
  const notifications = [{ id:'n1', type:'signup', userId:'u6', at:addDays(T,-1)+'T18:20:00', read:false }];
  const tasks = SEED_TASKS.map(t => ({ ...t, comment:'', progress: t.status==='done'?100:0, parentId:'', createdAt: t.start+'T09:00:00', doneBy:'', doneAt:'', late:false, recurringId:'', history:[],
    comments: t.comment ? [{ id:'c-'+t.id, at:t.start+'T09:00:00', by:t.createdBy, text:t.comment }] : [] }));
  // Пример связки: «Новогодние продажи» — общая задача, к ней привязаны задачи из таблиц
  tasks.push({ id:'link-ny', level:'management', block:'Новый год', title:'Новогодние продажи — подготовка', desc:'Общая задача: сертификаты, боксы, конверты. Прогресс считается по связанным задачам.',
    assignee:'u2', helper:'u3', start:T, due:'2026-11-20', dueTime:'20:00', priority:'high', status:'work', progress:0, parentId:'', comment:'', createdBy:'u1', createdAt:T+'T09:00:00',
    doneBy:'', doneAt:'', late:false, recurringId:'', history:[], comments:[] });
  ['m14','m15','m16','m17'].forEach(id => { const t = tasks.find(x => x.id===id); if (t) t.parentId = 'link-ny'; });
  const D = [0,1,2,3,4,5,6];
  const templates = [
    { id:'r1',  title:'Открыть смену', desc:'По гайду «Открытие смены»: свет, касса, расписание, новички.', days:D, level:'team', assignee:'', dueTime:'10:00', priority:'high', active:true },
    { id:'r2',  title:'Утром — сообщение тренеру о новичках', desc:'Имя, был ли опыт, ограничения по здоровью.', days:D, level:'team', assignee:'', dueTime:'11:00', priority:'mid', active:true },
    { id:'r3',  title:'Ответить на все сообщения за 30 минут', desc:'В конце смены — ноль «хвостов» в MAX, Telegram и Mobifitness.', days:D, level:'team', assignee:'', dueTime:'21:30', priority:'high', active:true },
    { id:'r4',  title:'«Как узнали о нас» — у каждого нового в CRM', desc:'', days:D, level:'team', assignee:'', dueTime:'21:30', priority:'mid', active:true },
    { id:'r5',  title:'Задачи CRM на сегодня закрыты', desc:'', days:D, level:'team', assignee:'', dueTime:'21:30', priority:'mid', active:true },
    { id:'r6',  title:'10 контактов возврата за смену', desc:'Файл обзвона, результат — в карточку CRM.', days:D, level:'team', assignee:'', dueTime:'21:00', priority:'high', active:true },
    { id:'r7',  title:'Попросить 2–3 отзыва', desc:'Без подарков за отзыв — карты такие удаляют.', days:D, level:'team', assignee:'', dueTime:'21:00', priority:'low', active:true },
    { id:'r8',  title:'Отчёт смены в чат', desc:'По шаблону отчёта смены.', days:D, level:'team', assignee:'', dueTime:'22:00', priority:'high', active:true },
    { id:'r9',  title:'Закрыть смену', desc:'По гайду «Закрытие смены»: касса, инкассация, залы.', days:D, level:'team', assignee:'', dueTime:'22:30', priority:'high', active:true },
    { id:'r10', title:'Список возврата на неделю + задачи в CRM', desc:'', days:[1], level:'team', assignee:'u3', dueTime:'12:00', priority:'high', active:true },
    { id:'r11', title:'Разбор цифр с админами (15 мин)', desc:'', days:[1], level:'team', assignee:'u3', dueTime:'15:00', priority:'mid', active:true },
    { id:'r12', title:'Отчёт собственникам', desc:'До 12:00 по шаблону из документа управляющего.', days:[1], level:'management', assignee:'u3', dueTime:'12:00', priority:'high', active:true },
    { id:'r13', title:'Тренировка разговора с админами (30 мин)', desc:'', days:[3], level:'team', assignee:'u3', dueTime:'16:00', priority:'mid', active:true },
    { id:'r14', title:'Пост в канале', desc:'Пн / ср / пт.', days:[1,3,5], level:'management', assignee:'u3', dueTime:'13:00', priority:'mid', active:true }
  ];
  // История за 6 недель: регулярные задачи, чтобы графики были не пустыми (демо)
  const hist = ['r1','r3','r6','r8','r9','r10','r12','r14'];
  for (let i = 42; i >= 1; i--){
    const day = addDays(T, -i); const dow = parseYmd(day).getDay();
    const shiftAdmin = (parseYmd(day).getDate() % 2) ? 'u4' : 'u5';
    for (const tid of hist){
      const tp = templates.find(x => x.id===tid);
      if (!tp.days.includes(dow)) continue;
      const r = hash(tid+day); const assignee = tp.assignee || shiftAdmin;
      const t = instFromTemplate(tp, day, 'auto'); t.assignee = assignee;
      const forceOpen = i===1 && (tid==='r6' || tid==='r3');
      const due = new Date(`${day}T${tp.dueTime}:00`);
      if (forceOpen){ t.status='work'; }
      else if (r < 0.86){ const late = hash(day+tid+'L') < 0.07; t.status='done'; t.progress=100; t.doneBy=assignee; t.late=late; t.doneAt = new Date(due.getTime() + (late ? 50 : -40)*60000).toISOString(); }
      else if (r < 0.96){ t.status='cancel'; }
      else { t.status='done'; t.progress=100; t.doneBy=assignee; t.late=true; t.doneAt = new Date(due.getTime() + 18*3600000).toISOString(); }
      tasks.push(t);
    }
  }
  const prevM = ymd(new Date(parseYmd(T).getFullYear(), parseYmd(T).getMonth()-1, 1)).slice(0,7);
  const payouts = [
    { id:'p1', recipient:'u4', periodFrom:M+'-01', periodTo:M+'-15', period:'1–15 '+MONTHS_GEN[parseYmd(T).getMonth()], amount:21500, comment:'Аванс', plannedDate:addDays(T,-5), createdBy:'u1', createdAt:addDays(T,-6)+'T12:00:00', issuedBy:'u3', issuedAt:addDays(T,-5)+'T19:10:00' },
    { id:'p2', recipient:'u5', periodFrom:M+'-01', periodTo:M+'-15', period:'1–15 '+MONTHS_GEN[parseYmd(T).getMonth()], amount:18200, comment:'Аванс', plannedDate:addDays(T,-5), createdBy:'u1', createdAt:addDays(T,-6)+'T12:05:00', issuedBy:'u4', issuedAt:addDays(T,-4)+'T10:20:00' },
    { id:'p3', recipient:'tr10', periodFrom:M+'-01', periodTo:M+'-15', period:'1–15 '+MONTHS_GEN[parseYmd(T).getMonth()], amount:24000, comment:'12 занятий', plannedDate:addDays(T,-3), createdBy:'u2', createdAt:addDays(T,-4)+'T15:00:00', issuedBy:'', issuedAt:'' },
    { id:'p4', recipient:'u3', periodFrom:prevM+'-01', periodTo:prevM+'-28', period:'Сентябрь', amount:55000, comment:'Управляющий', plannedDate:prevM+'-28', createdBy:'u1', createdAt:prevM+'-27T10:00:00', issuedBy:'u1', issuedAt:prevM+'-28T18:00:00' }
  ];
  const reviews = [
    { id:'v1', client:'Анна С. (пример)', date:addDays(T,-2), source:'oral', rating:5, text:'Очень спокойная атмосфера, тренер внимательно поправляет. Хожу на утренние занятия.', createdBy:'u4', confirmed:true, confirmedBy:'u3', origin:'manual' },
    { id:'v2', client:'Ирина (пример)', date:addDays(T,-1), source:'site', rating:4, text:'Хорошие залы, но хотелось бы больше вечерних слотов в пятницу.', createdBy:'u5', confirmed:false, confirmedBy:'', origin:'manual' },
    { id:'v3', client:'Мария К. (пример)', date:T, source:'oral', rating:5, text:'Сказала на стойке: после месяца занятий прошла спина.', createdBy:'u4', confirmed:false, confirmedBy:'', origin:'manual' }
  ];
  // Продажи текущего месяца (примеры, чтобы зарплата и доходы считались)
  const S0 = [[1,'ab8',11600,'new','u4',0],[2,'single',1800,'current','u5',0],[3,'unlim',30000,'new','u5',0],[4,'trial_super',2400,'new','u4',0],[5,'ab4',6400,'return','u4',1],
    [6,'ab16',21600,'current','u5',0],[7,'personal',4500,'new','u4',0],[8,'ab8',11600,'return','u5',1],[9,'goods',1500,'current','u4',0],[10,'trial',900,'new','u5',0],
    [11,'dayunlim',14000,'new','u4',0],[12,'ab6',9000,'return','u4',0],[13,'commercial',3500,'new','u5',0],[14,'ab8',11600,'new','u5',0],[15,'single',1800,'current','u4',0],
    [16,'ab4',6400,'new','u4',0],[17,'fitmost',7200,'current','u3',0],[18,'ab16',21600,'return','u5',1],[19,'freeze',1000,'current','u4',0],[20,'ab8',11600,'new','u4',0]];
  const sales = S0.filter(x => x[0] <= dayN).map(([d,product,price,clientType,sellerId,crm],i) => ({ id:'s'+(i+1), date:`${M}-${pad(d)}`, client:`Клиент ${i+1} (пример)`, product, price, discount:0,
    clientType, crmTouch:!!crm, sellerId, note:'', createdBy:'u3', createdAt:`${M}-${pad(d)}T20:00:00` }));
  const payroll = { [M]: {
    u4:{ shifts:{ std:7, morning:2, evening:1, full:0 }, kpi:{ conversion:65, renewals:72, sleeping:120, clean:0 }, bonus:0, note:'' },
    u5:{ shifts:{ std:6, morning:1, evening:2, full:1 }, kpi:{ conversion:72, renewals:58, sleeping:160, clean:1 }, bonus:0, note:'' } } };
  const plans = { [M]: 120000 };
  const penalties = [
    { id:'pn1', date:`${M}-${pad(Math.min(3,dayN))}`, adminId:'u5', code:'4.1', extra:0, note:'Ответ клиенту через 55 минут', createdBy:'u3' },
    { id:'pn2', date:`${M}-${pad(Math.min(12,dayN))}`, adminId:'u5', code:'4.1', extra:0, note:'Повторно: ответ через 47 минут', createdBy:'u3' },
    { id:'pn3', date:`${M}-${pad(Math.min(9,dayN))}`, adminId:'u4', code:'2.2', extra:0, note:'Не отмечен визит', createdBy:'u3' }
  ];
  const finance = { [M]: { income:{}, fixed:Object.fromEntries(FIXED_EXPENSES.map(f => [f.k, f.def])), taxRate:1, trainers:{}, adminsManual:{},
    purchases:[], utilities:[{ id:'ut1', name:'Mobifitness — сервис', amount:26000, payer:'studio' }, { id:'ut2', name:'Mobifitness — приложение', amount:34440, payer:'studio' }],
    custom:[], ownerOps:[] } };
  // Долг студии перед собственниками — из вашей таблицы (даты ориентировочные, поправьте)
  const debt = [
    { id:'d1', date:'2025-12-15', owner:'u1', type:'loan',  amount:206242, note:'Вложил в декабре' },
    { id:'d2', date:'2026-04-30', owner:'u1', type:'repay', amount:81000,  note:'Выплата долга' },
    { id:'d3', date:'2026-06-30', owner:'u1', type:'repay', amount:50000,  note:'Май и июнь' },
    { id:'d4', date:'2026-07-31', owner:'u1', type:'repay', amount:5000,   note:'Июль' }
  ];
  const guide = defaultGuide();
  const settings = { yandexOrgId:CONFIG.YANDEX_ORG_ID, twogisFirmId:CONFIG.TWOGIS_FIRM_ID, twogisCity:'moscow',
    mapStats:{ yandex:{ rating:5.0, ratings:71, reviews:57 }, twogis:{ rating:5.0, reviews:10 }, at:addDays(T,-1)+'T06:00:00' }, lastSync:'' };
  settings.shiftRates = { ...DEFAULT_RATES };
  // График администраторов на текущий месяц: 2/2, обычно 09:00–21:00 (пример)
  const schedule = []; const [yy, mo] = M.split('-').map(Number); const daysInM = new Date(yy, mo, 0).getDate();
  for (let d = 1; d <= daysInM; d++){
    const date = `${M}-${pad(d)}`; const who = (Math.floor((d-1)/2) % 2) ? 'u5' : 'u4';
    let start = '09:00', end = '21:00', half = false;
    if (d % 7 === 3){ start = '07:45'; }            // запись на 08:00 — расширенное утро
    if (d % 6 === 5){ end = '22:30'; }              // запись на 21:00 — расширенный вечер
    schedule.push({ id:'sh'+d, date, adminId:who, start, end, half, type:'auto', note:'' });
    if (d === 12){ const last = schedule[schedule.length-1]; last.end = '15:00'; last.half = true; last.note = 'До обеда'; schedule.push({ id:'sh'+d+'b', date, adminId: who==='u4'?'u5':'u4', start:'15:00', end:'21:00', half:true, type:'auto', note:'Подмена на вечер' }); }
  }
  // Отчёты смен за последние дни (пример; фото чека — заглушка)
  const reports = [];
  for (let k = 2; k < dayN; k++){ const date = addDays(T,-k); const sh = schedule.find(x => x.date===date); if (!sh) continue; const h = hash('rep'+date);
    const card = 14000 + Math.round(h*22000/10)*10, cash = h > .6 ? Math.round(h*3000/100)*100 : 0, online = h < .2 ? 1800 : 0;
    reports.push({ id:'rep'+k, date, adminId:sh.adminId, values:{ card, cash, online, renewals:Math.floor(h*3), nonRenewals: h>.7?1:0, goods: h>.5?1:0, cashInRegister:14000 + Math.round(h*4000/10)*10, cashNote: k===2 ? '10000 забрал Владислав' : '' },
      tasksDone: 10 + Math.floor(h*3.9), tasksTotal:13, comment:'', photo:RECEIPT_PLACEHOLDER,
      createdBy:sh.adminId, updatedAt:date+'T21:40:00' }); }
  settings.reportFields = DEFAULT_REPORT_FIELDS.map(f => ({ ...f }));
  const finConfig = { income: INCOME_LINES.map(l => ({ ...l })), expenses: FIXED_EXPENSES.filter(e => e.k!=='manager').map(e => ({ ...e })) };
  // Ставки (пример — поправьте во вкладке «Ставки»)
  const rates = { trainers: Object.fromEntries(trainers.map((t,i) => [t.id, { mode:'perClass', amount: i===0 ? 0 : 2000 }])),
    staff: { u4:{ mode:'contract', amount:0 }, u5:{ mode:'contract', amount:0 } },
    manager: { u3:{ mode:'params', amount:45000, pct:3 } }, smm: { u7:{ mode:'perPost', amount:1500 } } };
  // Начисления за месяц для тренеров, управляющего и СММ (занятия, публикации, премии, ручная сумма)
  const pay = { [M]: { 'tr:tr2':{ units:12 }, 'tr:tr3':{ units:8 }, 'tr:tr10':{ units:12 }, 'tr:tr13':{ units:10 }, 'smm:u7':{ units:9 } } };
  // Пример задач СММ
  tasks.push({ id:'smm1', level:'smm', block:'Контент', title:'Пост: анонс марафона «12 занятий за 30 дней»', desc:'Текст + картинка, согласовать с Катей до публикации.', assignee:'u7', helper:'', start:T, due:addDays(T,3), dueTime:'18:00', priority:'high', status:'work', progress:0, parentId:'', comment:'', createdBy:'u3', createdAt:T+'T10:00:00', doneBy:'', doneAt:'', late:false, recurringId:'', history:[], comments:[], moves:[], checklist:[] },
    { id:'smm2', level:'smm', block:'Контент', title:'Сторис с открытого занятия', desc:'3–5 сторис в день занятия.', assignee:'u7', helper:'', start:T, due:addDays(T,1), dueTime:'21:00', priority:'mid', status:'todo', progress:0, parentId:'', comment:'', createdBy:'u7', createdAt:T+'T11:00:00', doneBy:'', doneAt:'', late:false, recurringId:'', history:[], comments:[], moves:[], checklist:[] });
  // Пример задачи с пунктами: уборка каждый день
  templates.push({ id:'r15', title:'Уборка — проверка', desc:'Пройтись по чек-листу и отметить каждый пункт.', days:D, level:'team', assignee:'', dueTime:'20:30', priority:'mid', active:true,
    checklist:['Проверить чистоту зеркал','Проверить чистоту туалета','Проверить чистоту ванной комнаты','Коврики и пропсы разложены','Пол в залах чистый','Зона ожидания: чай, вода, стаканы'] });
  /* Важные контакты (раздел «База»): тренера · коллаборации · поставщики и услуги.
     У «услуг» есть свободный тип (визитки, чай, уборка…) — по нему контакты группируются. */
  const contacts = [
    { id:'c1', cat:'trainer', type:'', name:'Ирина Соловьёва — хатха-йога (внешний тренер)', phone:'+7 900 111-22-33', tg:'irina_yoga', email:'', note:'Свободна по утрам вт/чт. Замены на групповые занятия.', createdBy:'u3', createdAt:T+'T10:00:00' },
    { id:'c2', cat:'collab', type:'', name:'Студия растяжки «Меридиан»', phone:'+7 901 555-66-77', tg:'meridian_studio', email:'hi@meridian.ru', note:'Кросс-промо в соцсетях, совместные марафоны. Контакт — Анна.', createdBy:'u1', createdAt:T+'T10:00:00' },
    { id:'c3', cat:'collab', type:'', name:'Клуб бегунов «Заря»', phone:'', tg:'zarya_run', email:'', note:'Взаимная реклама, совместные утренние пробежки от студии.', createdBy:'u1', createdAt:T+'T10:00:00' },
    { id:'c4', cat:'vendor', type:'Визитки и полиграфия', name:'Типография «ПринтШоп»', phone:'+7 902 123-45-67', tg:'', email:'zakaz@printshop.ru', note:'Срочный заказ — 2 рабочих дня. Скидка 10% по слову «Сукха».', createdBy:'u2', createdAt:T+'T10:00:00' },
    { id:'c5', cat:'vendor', type:'Визитки и полиграфия', name:'Студия дизайна «Лист» (макеты)', phone:'+7 903 777-88-99', tg:'list_design', email:'', note:'Делали последнее меню и подарочные сертификаты.', createdBy:'u2', createdAt:T+'T10:00:00' },
    { id:'c6', cat:'vendor', type:'Чай и напитки', name:'«Чайный дом» — оптовые поставки', phone:'+7 904 000-11-22', tg:'', email:'opt@chaydom.ru', note:'Прайс — в гайде. Доставка по вторникам, минимальный заказ 5 000 ₽.', createdBy:'u3', createdAt:T+'T10:00:00' },
    { id:'c7', cat:'vendor', type:'Уборка и химчистка', name:'Клининг «Чистый зал»', phone:'+7 905 333-44-55', tg:'', email:'', note:'Генеральная уборка раз в месяц, коврики — химчистка.', createdBy:'u3', createdAt:T+'T10:00:00' },
    { id:'c8', cat:'other', type:'', name:'Ремонт оборудования (пропсы, коврики)', phone:'+7 906 987-65-43', tg:'', email:'', note:'Мастер Дима. Выезд по студиям — бесплатно.', createdBy:'u4', createdAt:T+'T10:00:00' }
  ];
  return { users, trainers, contacts, contactsInit:true, notifications, tasks, templates, payouts, reviews, guide, settings, sales, payroll, plans, penalties, finance, debt, schedule, reports, finConfig, rates, pay, v:6 };
}

function instFromTemplate(tp, day, by){
  return { id:`r-${tp.id}-${day}`, level:tp.level, block:'Регулярно', title:tp.title, desc:tp.desc, assignee:tp.assignee||'', helper:tp.helper||'',
    start:day, due:day, dueTime:tp.dueTime, priority:tp.priority, status:'todo', progress:0, parentId:'', comment:'', createdBy:by||'auto',
    createdAt:day+'T07:00:00', doneBy:'', doneAt:'', late:false, recurringId:tp.id, history:[], comments:[], moves:[],
    checklist:(tp.checklist||[]).map((text,i) => ({ id:`${tp.id}-${day}-${i}`, text, done:false, p:0, by:'', at:'' })) };
}

function defaultGuide(){
  const g = (id,title,steps) => ({ id, title, steps, draft:true, updatedBy:'', updatedAt:'' });
  return [
    g('g1','Открытие смены',['Прийти к 08:30 (при записи на 08:00 — к 07:45): свет, проветрить залы, включить музыку.','Открыть смену в кассе, проверить терминал и размен.','Mobifitness → Расписание на сегодня: проверить записи и отметить новичков.','Написать тренерам о новичках на их занятиях.','[Дополнит управляющий]']),
    g('g2','Закрытие смены',['Сверить кассу с отчётом Mobifitness, закрыть смену в кассе.','Проверить, что все задачи CRM на сегодня закрыты.','Отправить ежедневный отчёт до 23:00 по шаблону.','Выключить свет, обогреватели и технику, закрыть окна, поставить на охрану.']),
    g('g3','Продажа абонемента',['Уточнить цель клиента и удобное время занятий.','Предложить абонемент по прайсу, назвать льготы (студенты, пенсионеры).','Оформить продажу в Mobifitness и заключить договор с клиентом.','Пробить чек, внести данные о договоре в карточку клиента.','[Дополнит управляющий]']),
    g('g4','Продление абонемента',['Список: у кого абонемент кончается в ближайшие 2 недели.','Написать по тексту П1: скидка 10% при продлении до окончания.','Сомневающимся — точечно 15% (согласовать с управляющим).','Если не продлил — записать причину в комментарий в CRM.']),
    g('g5','Возврат денег',['Принять письменное заявление клиента.','Посчитать остаток по правилам студии (оферта).','Передать заявление управляющему, сам возврат не проводить.','[Дополнит владелец]']),
    g('g6','Запись и отмена записи',['Mobifitness → Расписание → выбрать занятие → Записать клиента.','Отмена: не позднее чем за 12 часов, иначе занятие списывается.','Отменить занятие во всех системах (Fitmost, YClients, Mobifitness).','Проверить, что клиенту пришло напоминание.']),
    g('g7','Разделы Mobifitness',['Расписание — занятия, записи, отметки посещений.','Клиенты — карточки, абонементы, теги (НЕ БЕСПОКОИТЬ, ЧЕЛЛЕНДЖ, СОТРУДНИК).','Задачи — автозадачи: напоминания, «осталось 2 занятия», «14 дней без визита».','Финансы — кассовые операции, отчёт смены.','[Дополнит управляющий]']),
    g('g8','Клиенты FitMost',['Проверить бронь клиента в кабинете партнёра FitMost.','Отметить визит в FitMost и в Mobifitness (тег источника).','Предложить «Знакомство» после занятия.','[Дополнит управляющий]']),
    g('g9','Сообщения клиентов',['Отвечать в течение 30 минут во всех каналах (по договору — не дольше 40 минут).','Пропущенный звонок — перезвонить в течение 40 минут.','Связываться с клиентом только со студийного номера.','В конце смены — ноль неотвеченных.']),
    g('g10','Отзывы',['Просить 2–3 отзыва за смену у довольных клиентов.','Не дарить подарки за отзыв: карты удаляют такие отзывы.','Внести отзыв в раздел «Отзывы» панели.'])
  ];
}

const itemP = x => x.p!==undefined ? Number(x.p)||0 : (x.done ? 100 : 0);
const checklistProgress = items => items.length ? Math.round(items.reduce((a,x) => a + itemP(x), 0) / items.length) : 0;
/* Пункты задачи: строки или объекты → объекты с отметкой выполнения */
function normChecklist(list, tid){
  return (list||[]).map((x,i) => typeof x==='string' ? { id:`${tid||'n'}-${Date.now().toString(36)}-${i}`, text:x.trim(), done:false, p:0, by:'', at:'' } : { id:x.id || `${tid||'n'}-${i}-${Math.random().toString(36).slice(2,6)}`, text:String(x.text||'').trim(), done:!!x.done, p:itemP(x), by:x.by||'', at:x.at||'' })
    .filter(x => x.text).slice(0,40);
}
/* Прогресс общей задачи = доля выполненных связанных задач */
function computeLinkedProgress(tasks, pid){
  const kids = tasks.filter(c => c.parentId===pid && c.status!=='cancel');
  if (!kids.length) return null;
  return Math.round(kids.filter(c => c.status==='done').length * 100 / kids.length);
}

/* --- Ядро сервера: createServer(opts) ---
   Одна и та же логика работает в браузере (демо) и в Google Apps Script (рабочая версия).
   Отличается только то, что передаётся в opts:
     load() → db | null            откуда читать данные
     save(db) → true | false        куда сохранять
     seed() → db                    начальные данные
     setPass(user, plain) / checkPass(user, plain) → bool   хранение паролей
     issueToken(user, db) → token / userIdByToken(token, db) → id / dropToken(token, db)
     onReport(rec, db) → rec        фото чека → Google Диск, отчёт → Google Документ
     onGuide(item) → item           фото гайда → Google Диск
     fetchReviews(settings) → { items, stats } | null   отзывы с Яндекс Карт и 2ГИС
     onEvent(type, data, db)        события для Telegram и пушей
     extra(ctx) → { action(payload, user, token) }      дополнительные действия сервера
     publicActions: [...]           действия без входа
     sendResetCode(user, code, db) → {sent, via}  доставка кода восстановления (Apps Script: Telegram, затем почта)
     hashCode(s) → строка           хэш кода восстановления (Apps Script: SHA-256)
     dropAllFor(userId, db)         закрыть все сеансы пользователя (после смены пароля)
     reload: true                   перечитывать данные на каждый запрос (Apps Script)
     delay: мс                      имитация сети (демо) */
function createServer(opts){
  let db = null;
  function load(){ db = opts.load(); if (!db){ db = opts.seed(); save(); } else if (db.v!==6) err('Неподдерживаемая версия базы. Требуется миграция; данные сохранены.', 'SCHEMA'); }
  const save = () => { if (opts.save(db)===false) err('Не удалось сохранить данные: хранилище заполнено.', 'STORAGE'); return true; };
  const setPass = (u, plain) => { plain=String(plain); if (plain.length<12 || plain.length>128 || /^(.)\1+$/.test(plain) || /^(password|qwerty|123456|пароль)/i.test(plain)) err('Пароль: от 12 до 128 символов, без простых последовательностей.', 'VALIDATION'); return opts.setPass ? opts.setPass(u, plain) : (u.pass=plain); };
  const checkPass = (u, plain) => opts.checkPass ? opts.checkPass(u, String(plain||'')) : u.pass === plain;
  const event = (type, data) => { try { opts.onEvent && opts.onEvent(type, data, db); } catch(e){} };
  const err = (msg, code) => { const e = new Error(msg); e.code = code || 'FORBIDDEN'; throw e; };
  const me = token => { const id = opts.userIdByToken ? opts.userIdByToken(token, db) : token; const u = id && db.users.find(x => x.id===id && x.active && x.status==='active'); if(!u) err('Сессия истекла. Войдите снова.','AUTH'); return u; };
  const pubUser = (u, full, birthday=false) => ({ id:u.id, name:u.name, fullName:u.fullName, role:u.role, extraRoles:u.extraRoles||[], color:u.color, avatar:u.avatar||'', active:u.active, status:u.status,
    ...(full ? { login:u.login, phone:u.phone, email:u.email, createdAt:u.createdAt } : {}),...(full||birthday?{birthDate:u.birthDate||''}:{}) });
  const normPhone = s => String(s||'').replace(/\D/g,'').replace(/^8/,'7');

  function generateRecurring(){
    const T = todayStr();
    for (let i = 0; i <= CONFIG.GEN_DAYS_AHEAD; i++){
      const day = addDays(T, i), dow = parseYmd(day).getDay();
      for (const tp of db.templates){
        if (!tp.active || !tp.days.includes(dow)) continue;
        const id = `r-${tp.id}-${day}`;
        if (!db.tasks.some(t => t.id===id)) db.tasks.push(instFromTemplate(tp, day, 'auto'));
      }
    }
  }
  function recompute(pid){
    if (!pid) return; const p = db.tasks.find(t => t.id===pid); if (!p) return;
    const v = computeLinkedProgress(db.tasks, pid);
    p.progress = v===null ? (p.status==='done' ? 100 : 0) : v;
  }
  function ensureFinance(m){
    if (db.finance[m]) {
      const f=db.finance[m];
      if(!f.marketingMigrated){
        f.marketing=f.marketing||[];const existing=amountValue(f.fixed?.marketing);
        if(existing>0) f.marketing.unshift({id:'marketing-opening-'+m,name:'Маркетинг — ранее учтённая сумма',date:m+'-01',amount:existing,payer:'studio'});
        f.fixed={...(f.fixed||{}),marketing:0};f.marketingMigrated=true;
      }
      return f;
    }
    const prev = Object.keys(db.finance).filter(k => k < m).sort().pop();
    const src = prev ? ensureFinance(prev) : null;
    db.finance[m] = { income:{}, fixed: src ? { ...src.fixed } : Object.fromEntries(FIXED_EXPENSES.map(f => [f.k, f.def])), taxRate: src ? src.taxRate : 1,
      trainers:{}, adminsManual:{}, purchases:[], utilities: src ? src.utilities.map(x => ({ ...x, id:uid('ut'), date:m+'-01' })) : [], custom:[], marketing:[], marketingMigrated:true, ownerOps:[] };
    return db.finance[m];
  }

  /* Отпечаток нужен только для защиты от одновременного изменения доходов,
     авторизацию каждой операции отдельно проверяет ownerOnly. */
  function incomeSnapshot(month){
    if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))err('Укажите месяц.','VALIDATION');
    const f=ensureFinance(month);
    return {sales:(db.sales||[]).filter(s=>s.date?.startsWith(month+'-')),income:f.income||{},transactions:f.transactions||[],incomeSource:f.incomeSource||'sales',generation:f.incomeGeneration||0};
  }
  function incomeRevision(snapshot){
    const text=JSON.stringify(snapshot);let a=2166136261,b=5381;
    for(let i=0;i<text.length;i++){a=Math.imul(a^text.charCodeAt(i),16777619);b=Math.imul(b,33)^text.charCodeAt(i);}
    return `${text.length}:${a>>>0}:${b>>>0}`;
  }

  function applyTaskUpdate(u, old, patch){
    const t = { ...old, ...patch };
    const wasDone = old.status==='done';
    const closer = db.users.find(x => x.id===old.doneBy)?.name || 'другой сотрудник';
    if ('status' in patch && patch.status !== old.status && wasDone && Rules.isLockedFor(u, old) && patch.status!=='work')
      err(`Задачу закрыл(а) ${closer}. Вы можете только вернуть её в работу.`);
    if (t.status==='done' && !wasDone){ t.doneBy = u.id; t.doneAt = nowIso(); t.late = new Date() > new Date(`${t.due}T${t.dueTime||'23:59'}:00`); }
    if (t.status!=='done' && wasDone){ t.doneBy=''; t.doneAt=''; t.late=false; }
    if ('checklist' in patch) t.checklist = normChecklist(patch.checklist, t.id);
    if (t.checklist?.length && t.status==='done' && !wasDone) t.checklist = t.checklist.map(x => x.done ? x : { ...x, done:true, p:100, by:u.id, at:nowIso() });
    const linked = computeLinkedProgress(db.tasks, t.id);
    t.progress = t.checklist?.length ? checklistProgress(t.checklist) : linked===null ? (t.status==='done' ? 100 : 0) : linked;
    const changes = [];
    if (t.status!==old.status) changes.push(`статус: ${STATUS[old.status]} → ${STATUS[t.status]}`);
    const L = { title:'название', assignee:'ответственный', helper:'помощник', due:'срок', dueTime:'срок', priority:'приоритет', desc:'описание', level:'раздел доступа', block:'блок', parentId:'связка', start:'старт' };
    Object.keys(L).forEach(k => { if (k in patch && patch[k]!==old[k]) changes.push(L[k]); });
    if (changes.length){ t.history = [...(old.history||[]), { at:nowIso(), by:u.id, text:[...new Set(changes)].join(', ') }].slice(-25); }
    return t;
  }
  const parentFor=(id,u)=>db.tasks.find(x=>x.id===id&&Rules.canSeeTask(u,x))||null;
  function checkParent(task,u,previousParentId){
    if (!task.parentId) return;
    if (task.parentId===task.id) err('Задачу нельзя связать саму с собой.','VALIDATION');
    const p = db.tasks.find(x => x.id===task.parentId); if (!p) err('Общая задача не найдена.','NOT_FOUND');
    if(!Rules.canSeeTask(u,p)&&task.parentId!==previousParentId) err('Общая задача недоступна.', 'FORBIDDEN');
    if (p.parentId) err('Связывать можно только с общей задачей верхнего уровня.','VALIDATION');
    if (db.tasks.some(x => x.parentId===task.id)) err('У этой задачи уже есть свои связанные — она сама общая.','VALIDATION');
  }
  /* Управляющий видит только ставки администраторов (без сумм фикса других руководителей и тренеров) */
  const ratesFor = u => isOwner(u) ? db.rates : { staff: Object.fromEntries(Object.entries(db.rates.staff||{}).filter(([id]) => { const x = db.users.find(y => y.id===id); return x && !isOwner(x) && !isManager(x); })), trainers:{} };
  const ownerOnly = u => { if (!Rules.canSeeFinance(u)) err('Раздел доступен только владельцам.'); };
  const payrollOnly = u => { if (!Rules.canSeePayroll(u)) err('Раздел доступен управляющему и владельцам.'); };
  const upsert = (arr, item) => { const i = arr.findIndex(x => x.id===item.id); if (i>=0) arr[i] = item; else arr.push(item); return item; };

  /* Отзывы с карт: в демо — примеры, в рабочей версии — opts.fetchReviews (Apps Script) */
  function syncReviewsCore(){
    const T = todayStr();
    const got = opts.fetchReviews ? opts.fetchReviews(db.settings) : { items:[
      { ext:'ya-demo-1', source:'yandex', client:'Клиент Яндекс Карт (пример импорта)', date:addDays(T,-3), rating:5, text:'Пример текста отзыва. В рабочей версии здесь будет настоящий отзыв с вашей карточки.' },
      { ext:'ya-demo-2', source:'yandex', client:'Клиент Яндекс Карт (пример импорта)', date:addDays(T,-9), rating:5, text:'Пример текста отзыва с Яндекс Карт: автор, дата, оценка и текст переносятся автоматически.' },
      { ext:'2g-demo-1', source:'2gis', client:'Клиент 2ГИС (пример импорта)', date:addDays(T,-6), rating:5, text:'Пример текста отзыва. В рабочей версии здесь будет настоящий отзыв с карточки в 2ГИС.' }
    ], stats:null };
    let added = 0;
    for (const r of (got && got.items) || []){
      if (!r || !r.ext || db.reviews.some(x => x.externalId===r.ext)) continue;
      db.reviews.push({ id:uid('v'), externalId:r.ext, source:r.source, client:r.client || 'Клиент', date:r.date || T, rating:Number(r.rating)||5, text:String(r.text||'').slice(0,3000),
        createdBy:'auto', confirmed:true, confirmedBy:'auto', origin:'map',
        url: r.url || (r.source==='yandex' ? `https://yandex.ru/maps/org/sukha_prana/${db.settings.yandexOrgId}/reviews/` : `https://2gis.ru/${db.settings.twogisCity||'moscow'}/firm/${db.settings.twogisFirmId}/tab/reviews`) });
      added++;
    }
    db.settings.lastSync = nowIso();
    db.settings.mapStats = { ...db.settings.mapStats, ...((got && got.stats) || {}), at:nowIso() };
    if (got && got.errors && got.errors.length) db.settings.syncErrors = got.errors; else delete db.settings.syncErrors;
    if (added) event('reviews', { added });
    return { added, reviews:db.reviews, settings:db.settings };
  }
  const handlers = {
    login({ login, pass }){
      const q = String(login||'').trim().toLowerCase(); const qp = normPhone(q);
      const u = db.users.find(x => (x.login && x.login.toLowerCase()===q) || (x.email && x.email.toLowerCase()===q) || (qp.length>=10 && normPhone(x.phone)===qp));
      if (!u || !checkPass(u, pass)) err('Неверный логин или пароль.','AUTH');
      if (u.status==='pending') err('Заявка ещё не подтверждена владельцем. Как только её одобрят, вход откроется.','AUTH');
      if (u.status==='rejected') err('Владелец отклонил заявку. Свяжитесь с владельцем студии.','AUTH');
      if (!u.active) err('Учётная запись отключена. Обратитесь к владельцу.','AUTH');
      const token = opts.issueToken ? opts.issueToken(u, db) : u.id; save();
      return { token, user:pubUser(u) };
    },
    logout(_, u, token){ if (opts.dropToken) { opts.dropToken(token, db); save(); } return { ok:true };
    },
    /* ---------- ВОССТАНОВЛЕНИЕ ПАРОЛЯ («Забыли пароль?» на экране входа) ----------
       Шаг 1 requestReset: человек вводит логин/почту/телефон → сервер ищет аккаунт и отправляет
       6-значный код в Telegram (если привязан) или на почту. Код живёт 15 минут.
       Шаг 2 confirmReset: код + новый пароль → все прежние сеансы этого человека закрываются.
       Безопасность: ответ одинаковый, существует аккаунт или нет (нельзя перебирать логины);
       в рабочей версии код НЕ возвращается в браузер — только доставкой; лимиты:
       5 кодов в час на аккаунт и 5 попыток ввода кода. */
    requestReset({ login }){
      const q = String(login||'').trim().toLowerCase(); const qp = normPhone(q);
      const u = db.users.find(x => (x.login && x.login.toLowerCase()===q) || (x.email && x.email.toLowerCase()===q) || (qp.length>=10 && normPhone(x.phone)===qp));
      const silent = { ok:true, sent:false };   // одинаковый ответ и когда аккаунта нет — не раскрываем логины
      if (!u || !u.active || u.status!=='active') return silent;
      db.resetLimit = db.resetLimit || {};
      const hour = Math.floor(Date.now()/36e5);
      const rec = db.resetLimit[u.id];
      if (rec && rec.hour===hour && rec.n >= 5) return silent;   // не чаще 5 кодов в час
      db.resetLimit[u.id] = { hour, n: (rec && rec.hour===hour ? rec.n : 0) + 1 };
      const code = opts.resetCode ? opts.resetCode() : String(Math.floor(100000 + Math.random()*900000));
      db.resetCodes = db.resetCodes || {};
      db.resetCodes[u.id] = { hash:String(opts.hashCode ? opts.hashCode(code) : hash(code)), exp:Date.now() + 15*60000, tries:0 };
      /* Доставка: в рабочей версии — Telegram/почта (код не покидает сервер), в демо — показывается на экране */
      const delivery = opts.sendResetCode ? opts.sendResetCode(u, code, db) : null;
      save();
      return opts.sendResetCode ? { ok:true, sent:!!(delivery && delivery.sent), via:(delivery && delivery.via) || '' }
                                : { ok:true, sent:true, via:'demo', demoCode:code };
    },
    confirmReset({ login, code, pass }){
      const q = String(login||'').trim().toLowerCase(); const qp = normPhone(q);
      const u = db.users.find(x => (x.login && x.login.toLowerCase()===q) || (x.email && x.email.toLowerCase()===q) || (qp.length>=10 && normPhone(x.phone)===qp));
      if (!u) err('Аккаунт не найден. Проверьте логин.','AUTH');
      const rec = (db.resetCodes||{})[u.id];
      if (!rec || rec.exp < Date.now()){ if (rec) delete db.resetCodes[u.id]; save(); err('Код истёк или уже использован. Запросите новый.','AUTH'); }
      rec.tries++;
      if (rec.tries > 5){ delete db.resetCodes[u.id]; save(); err('Слишком много неверных попыток. Запросите новый код.','AUTH'); }
      const wrongCode = () => { save(); err('Неверный код. Осталось попыток: ' + Math.max(0, 5 - rec.tries) + '.','AUTH'); };
      if (String(opts.hashCode ? opts.hashCode(String(code)) : hash(String(code))) !== rec.hash) return wrongCode();
      if (String(pass||'').length < 12) err('Пароль — минимум 12 символов.','VALIDATION');
      setPass(u, pass);
      delete db.resetCodes[u.id];
      if (opts.dropAllFor) opts.dropAllFor(u.id, db);   // прежние сеансы закрываются
      save();
      return { ok:true };
    },
    /* Смена своего пароля из профиля. Старый сеанс остаётся, остальные закрываются.
       Ошибка кода VALIDATION (а не AUTH), чтобы неверный старый пароль не разлогинивал человека */
    changeMyPass({ oldPass, newPass }, u){
      if (!checkPass(u, String(oldPass||''))) err('Старый пароль неверен.','VALIDATION');
      if (String(newPass||'').length < 12) err('Новый пароль — минимум 12 символов.','VALIDATION');
      if (String(newPass) === String(oldPass)) err('Новый пароль совпадает со старым.','VALIDATION');
      setPass(u, newPass);
      if (opts.dropAllFor){ opts.dropAllFor(u.id, db); const t = opts.issueToken(u, db); save(); return { ok:true, token:t }; }
      save(); return { ok:true };
    },
    /* ---------- ВАЖНЫЕ КОНТАКТЫ (раздел «База»): тренера, коллаборации, поставщики и услуги ---------- */
    saveContact({ contact }, u){
      if (!Rules.canEditContacts(u)) err('Контакты редактируют владельцы, управляющий и администраторы.');
      db.contacts = db.contacts || [];
      const c={cat:contact?.cat||'vendor',id:contact?.id||'',name:contact?.name||'',type:contact?.type||'',phone:contact?.phone||'',tg:contact?.tg||'',email:contact?.email||'',note:contact?.note||'',updatedBy:u.id,updatedAt:nowIso()};
      if (!String(c.name||'').trim()) err('Укажите название или имя контакта.','VALIDATION');
      if (!['trainer','collab','vendor','other'].includes(c.cat)) err('Неизвестная категория контакта.','VALIDATION');
      /* Обрезаем и чистим поля — защита от раздувания хранилища */
      c.name = String(c.name).trim().slice(0,120);
      c.type = String(c.type||'').trim().slice(0,60);
      c.phone = String(c.phone||'').trim().slice(0,30);
      c.tg = String(c.tg||'').trim().replace(/^@/,'').slice(0,60);
      c.email = String(c.email||'').trim().slice(0,120);
      c.note = String(c.note||'').trim().slice(0,500);
      if (c.email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(c.email)) err('Проверьте адрес почты.','VALIDATION');
      if (c.phone && normPhone(c.phone).length < 6) err('Проверьте телефон.','VALIDATION');
      const old = db.contacts.find(x => x.id===c.id);
      if (old){ c.createdBy = old.createdBy; c.createdAt = old.createdAt; }
      else { c.id = c.id || uid('c'); c.createdBy = u.id; c.createdAt = nowIso(); }
      upsert(db.contacts, c); save(); return { contacts: db.contacts };
    },
    deleteContact({ id }, u){
      if (!Rules.canEditContacts(u)) err('Контакты редактируют владельцы, управляющий и администраторы.');
      db.contacts = (db.contacts||[]).filter(x => x.id!==id); save(); return { contacts: db.contacts };
    },
    /* Учёт остатков: сервер задаёт автора и даты; полное фото не входит в bootstrap.
       expectedUpdatedAt предотвращает потерю правок при одновременной работе. */
    saveInventory({ item, expectedUpdatedAt }, u){
      if (!Rules.canUseInventory(u)) err('Нет доступа к учёту.');
      if (!item || typeof item!=='object') err('Нет данных позиции.', 'VALIDATION');
      const list = db.inventory = db.inventory || [];
      const old = item.id ? list.find(x => x.id===item.id) : null;
      if (item.id && !old) err('Позиция удалена. Обновите список.', 'NOT_FOUND');
      if (old && expectedUpdatedAt!==old.updatedAt) err('Позицию уже изменил коллега. Закройте форму и обновите данные.', 'CONFLICT');
      const name = String(item.name||'').trim().slice(0,120);
      const quantity = Number(item.quantity);
      if (!name || item.quantity==='' || item.quantity==null || !Number.isFinite(quantity) || quantity<0 || quantity>1e9) err('Укажите название и количество от 0 до 1 000 000 000.', 'VALIDATION');
      if (!['supply','product'].includes(item.kind)) err('Выберите вид позиции.', 'VALIDATION');
      const purchasedAt = String(item.purchasedAt||'');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(purchasedAt) || ymd(parseYmd(purchasedAt))!==purchasedAt || purchasedAt>todayStr()) err('Укажите корректную дату закупки не позднее сегодня.', 'VALIDATION');
      const photoValue = (value, max) => {
        if (typeof value!=='string' || value.length>max || (value && !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(value))) err('Нужна сжатая фотография JPEG.', 'VALIDATION');
        return value;
      };
      const photo = 'photo' in item ? photoValue(item.photo, 350000) : old?.photo || '';
      const thumbnail = 'thumbnail' in item ? photoValue(item.thumbnail, 24000) : old?.thumbnail || '';
      if (!!photo!==!!thumbnail) err('Загрузите фото повторно.', 'VALIDATION');
      if (!old && list.length>=1000) err('Достигнут лимит 1000 позиций.', 'VALIDATION');
      const stamp = nowIso();
      const rec = { id:old?.id || uid('inv'), name, kind:item.kind, quantity,
        unit:String(item.unit||'шт.').trim().slice(0,20), purchasedAt,
        note:String(item.note||'').trim().slice(0,500), photo, thumbnail,
        createdAt:old?.createdAt || stamp, createdBy:old?.createdBy || u.id,
        updatedAt:stamp, updatedBy:u.id };
      upsert(list, rec); save();
      const { photo:_, ...pub } = rec;
      return { ...pub, hasPhoto:!!photo };
    },
    deleteInventory({ id, expectedUpdatedAt }, u){
      if (!Rules.canDeleteInventory(u)) err('Удалять позиции могут владелец и управляющий.');
      const rec = (db.inventory||[]).find(x => x.id===id);
      if (!rec) err('Позиция не найдена.', 'NOT_FOUND');
      if (rec.updatedAt!==expectedUpdatedAt) err('Позицию уже изменил коллега. Обновите список.', 'CONFLICT');
      db.inventory = db.inventory.filter(x => x.id!==id); save(); return { ok:true };
    },
    /* Фото Диска выдаётся только если оно связано с отчётом или шагом гайда.
       Само знание Google file ID не даёт прочитать произвольный файл владельца. */
    getPrivatePhoto({ id }, u){
      if (!opts.readPhoto) err('Фотохранилище недоступно.', 'CONFIG');
      if (!/^[A-Za-z0-9_-]{10,160}$/.test(String(id||''))) err('Неверный идентификатор фото.', 'VALIDATION');
      const ref='private:'+id;
      const allowed=(db.reports||[]).some(r=>r.photo===ref) || (db.guide||[]).some(g=>(g.steps||[]).some(st=>st && st.img===ref));
      if (!allowed) err('Фото не найдено.', 'NOT_FOUND');
      return { photo:opts.readPhoto(id) };
    },
    getInventoryPhoto({ id }, u){
      if (!Rules.canUseInventory(u)) err('Нет доступа к учёту.');
      const rec = (db.inventory||[]).find(x => x.id===id);
      if (!rec) err('Позиция не найдена.', 'NOT_FOUND');
      return { photo:rec.photo || '' };
    },
    /* Регистрация: аккаунт создаётся неактивным, владельцам уходит уведомление
       (в рабочей версии — ещё и письмо на почту владельцев через Apps Script) */
    register({ fullName, role, phone, email, pass }){
      fullName = String(fullName||'').trim().replace(/\s+/g,' '); email = String(email||'').trim().toLowerCase();
      if(fullName.length>160||email.length>254||String(phone||'').length>32) err('Слишком длинное ФИО, email или телефон.', 'VALIDATION');
      if(db.users.length>=500||db.users.filter(x=>x.status==='pending').length>=100) err('Лимит заявок. Обратитесь к владельцу.', 'LIMIT');
      if (fullName.split(' ').length < 2) err('Укажите фамилию и имя полностью.','VALIDATION');
      if (!Object.prototype.hasOwnProperty.call(ROLES, role)) err('Выберите роль.','VALIDATION');
      if (normPhone(phone).length < 11) err('Укажите телефон полностью, например +7 900 123-45-67.','VALIDATION');
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) err('Проверьте адрес почты.','VALIDATION');
      if (String(pass||'').length < 12) err('Пароль — минимум 12 символов.','VALIDATION');
      if (db.users.some(x => (x.email && x.email.toLowerCase()===email) || (x.login && x.login.toLowerCase()===email))) err('Пользователь с такой почтой уже есть.','VALIDATION');
      if (db.users.some(x => normPhone(x.phone) && normPhone(x.phone)===normPhone(phone))) err('Пользователь с таким телефоном уже есть.','VALIDATION');
      const palette = ['#899C84','#CCC1FF','#EBCB8B','#9FC3BE','#E8B4C4','#B9C7A6','#D6CBB5'];
      const nu = { id:uid('u'), name:shortName(fullName), fullName, login:email, email, phone:String(phone).trim(), role, color:palette[db.users.length % palette.length],
        active:false, status:'pending', emailVerificationRequired:false, createdAt:nowIso() };
      setPass(nu, pass); db.users.push(nu); db.notifications.push({ id:uid('n'), type:'signup', userId:nu.id, at:nowIso(), read:false }); save();
      event('signup', { user:nu });
      return { ok:true, emailVerificationRequired:!!nu.emailVerificationRequired };
    },

    bootstrap(_, u){
      generateRecurring();
      /* Разовая миграция: «Важные контакты» появились в v3 — при первом открытии переносим
         туда тренеров с телефонами из «Команды», чтобы раздел не был пустым (contactsInit — метка «уже сделано») */
      if (!db.contactsInit){
        db.contactsInit = true;
        db.contacts = (db.contacts || []).concat((db.trainers || []).filter(t => t.active && t.phone)
          .map(t => ({ id:uid('c'), cat:'trainer', type:'', name:t.fullName, phone:String(t.phone||'').slice(0,30), tg:'', email:'', note:t.note || '', createdBy:'system', createdAt:nowIso() })));
      }
      save();
      const levels = Rules.levelsFor(u); const owner = isOwner(u); const pay = Rules.canSeePayroll(u);
      if(owner) {ensureFinance(todayStr().slice(0,7));save();}
      return {
        user: pubUser(u, true),
        users: db.users.filter(x => {
          if (owner) return x.status !== 'rejected'; // владелец видит всех кроме отклонённых (включая отключённых)
          return x.active && x.status === 'active'; // остальные — только активных
        }).map(x => pubUser(x, owner, canManageBirthdays(u))),
        trainers: db.trainers.map(({birthDate,...trainer})=>canManageBirthdays(u)?{...trainer,birthDate:birthDate||''}:trainer),
        contacts: db.contacts || [],
        ...(Rules.canUseInventory(u) ? { inventory:(db.inventory||[]).map(({ photo, ...item }) => ({ ...item, hasPhoto:!!photo })) } : {}),
        capabilities:['inventory-v1','finance-v2','task-files-v1','birthdays-v1'],   /* важные контакты видны всем ролям (редактирование — по Rules.canEditContacts) */
        build: CORE_BUILD,            /* версия сервера: панель сверяет со своей и подсказывает, кому пора обновиться */
        tasks: db.tasks.filter(t => Rules.canSeeTask(u,t)),
        events:(db.events||[]).filter(e=>canManageBirthdays(u)||!e.archived&&db.tasks.some(t=>t.eventId===e.id&&Rules.canSeeTask(u,t))),
        templates: db.templates.filter(t => levels.includes(t.level)),
        payouts: db.payouts.map(p => Rules.seeAmounts(u) ? p : ({ ...p, amount:null, comment: '' })),
        reviews: db.reviews, guide: db.guide, settings: db.settings, schedule: db.schedule, closedDays:db.closedDays||{}, reports: db.reports, notify: u.notify || defaultNotify(u.role),
        notifications: owner ? db.notifications : [],
        ...(pay ? { sales:db.sales, payroll:db.payroll, plans:db.plans, kpiPlanBonuses:db.kpiPlanBonuses||{}, penalties:db.penalties } : {}),
        ...(owner ? { finance:(ensureFinance(todayStr().slice(0,7)), db.finance), debt:db.debt, personalDebt:db.personalDebt||[], finConfig:db.finConfig, pay:db.pay||{} } : {}),
        ...(pay ? { rates: ratesFor(u), ratePresets: db.ratePresets || [] } : {})
      };
    },
    saveEvent({event,requestId},u){
      if(!canManageBirthdays(u))err('События меняют владелец и управляющий.');
      if(!event||typeof event!=='object')err('Нет данных события.','VALIDATION');
      db.events=db.events||[];
      if(requestId!==undefined&&!/^[A-Za-z0-9_.:@-]{1,100}$/.test(requestId))err('Неверный ключ сохранения события.','VALIDATION');
      if(!event.id&&requestId){const repeat=db.events.find(e=>e.requestId===requestId);if(repeat)return {event:repeat,events:db.events,tasks:db.tasks.filter(t=>Rules.canSeeTask(u,t))};}
      const old=event.id?db.events.find(e=>e.id===event.id):null;if(event.id&&!old)err('Событие не найдено.','NOT_FOUND');if(old?.archived)err('Сначала восстановите событие из архива.','VALIDATION');
      const title=String(event.title||'').trim();if(!title||title.length>200||!validDate(event.date))err('Проверьте название и дату события.','VALIDATION');
      const time=String(event.time||old?.time||'18:00');if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time))err('Проверьте время события.','VALIDATION');
      const assignee=event.assignee===undefined?(old?.assignee||''):String(event.assignee);if(assignee&&!db.users.some(x=>x.id===assignee&&x.active&&x.status==='active'))err('Выберите активного ответственного.','VALIDATION');
      const count=(value,fallback)=>{const n=Number(value??fallback??0);if(!Number.isInteger(n)||n<0||n>100000)err('Число участников должно быть от 0 до 100000.','VALIDATION');return n;};
      // В существующем событии счётчики меняются отдельным действием: старая форма не затирает свежие данные администраторов.
      const registered=count(old?old.registered:event.registered),interested=count(old?old.interested:event.interested);
      const newTasks=event.newTasks??[];if(!Array.isArray(newTasks)||newTasks.length>40||newTasks.some(t=>typeof t!=='string'||!t.trim()||t.length>200))err('Не больше 40 задач, каждое название до 200 символов.','VALIDATION');
      const at=nowIso(),e={id:old?.id||uid('ev'),rootTaskId:old?.rootTaskId||uid('t'),title,date:event.date,time,assignee,location:String(event.location??old?.location??'').slice(0,300),note:String(event.note??old?.note??'').slice(0,1000),registered,interested,archived:false,createdBy:old?.createdBy||u.id,createdAt:old?.createdAt||at,updatedBy:u.id,updatedAt:at,requestId:old?.requestId||String(requestId||'').slice(0,100)};
      const makeTask=(title,date,parentId)=>({id:uid('t'),eventId:e.id,eventRoot:!parentId,title,desc:'',level:'team',block:'События',assignee,helper:'',start:date,due:date,dueTime:time,parentId,priority:'mid',status:'todo',progress:0,createdBy:u.id,createdAt:at,doneBy:'',doneAt:'',late:false,recurringId:'',comments:[],history:[{at,by:u.id,text:'Создана из события'}],moves:[],attachments:[],checklist:[]});
      let root=db.tasks.find(t=>t.id===e.rootTaskId);
      if(!root){root=makeTask(title,e.date,'');root.id=e.rootTaskId;db.tasks.push(root);}
      if(old&&old.date!==e.date&&event.moveTasks===true){const delta=Math.round((Date.parse(e.date+'T12:00:00Z')-Date.parse(old.date+'T12:00:00Z'))/864e5);db.tasks.filter(t=>t.eventId===e.id&&!t.eventRoot&&t.status!=='done'&&t.status!=='cancel').forEach(t=>{t.due=addDays(t.due,delta);if(t.start)t.start=addDays(t.start,delta);t.history=[...(t.history||[]),{at,by:u.id,text:'Перенесена вместе с событием'}];});}
      if(root.status==='done'){root.history=[...(root.history||[]),{at,by:u.id,text:`Параметры события изменены: ${e.title}, ${e.date}. Закрытая задача сохранена с прежней датой.`}];}
      else Object.assign(root,{title:'Событие: '+title,due:e.date,dueTime:e.time,start:root.start&&root.start<e.date?root.start:e.date,assignee:e.assignee,desc:[e.location,e.note,`Записалось: ${registered}. Поинтересовалось: ${interested}.`].filter(Boolean).join('\n')});
      const names=new Set(db.tasks.filter(t=>t.parentId===root.id&&!t.eventArchived).map(t=>t.title));newTasks.forEach(text=>{text=text.trim();if(!names.has(text)){db.tasks.push(makeTask(text,e.date,root.id));names.add(text);}});
      recompute(root.id);upsert(db.events,e);save();return {event:e,events:db.events,tasks:db.tasks.filter(t=>Rules.canSeeTask(u,t))};
    },
    saveEventCounts({id,registered,interested},u){
      const e=(db.events||[]).find(e=>e.id===id&&!e.archived);if(!e)err('Событие не найдено.','NOT_FOUND');const root=db.tasks.find(t=>t.id===e.rootTaskId);
      if(!root||!Rules.canSeeTask(u,root)||!(canManageBirthdays(u)||isAdminRole(u)||isParticipant(u,root)))err('Нет доступа к участникам события.');
      [registered,interested].forEach(n=>{if(!Number.isInteger(Number(n))||Number(n)<0||Number(n)>100000)err('Число участников от 0 до 100000.','VALIDATION');});
      e.registered=Number(registered);e.interested=Number(interested);e.updatedBy=u.id;e.updatedAt=nowIso();if(root.status!=='done')root.desc=[e.location,e.note,`Записалось: ${e.registered}. Поинтересовалось: ${e.interested}.`].filter(Boolean).join('\n');save();return {event:e,events:(db.events||[]).filter(x=>canManageBirthdays(u)||!x.archived&&db.tasks.some(t=>t.eventId===x.id&&Rules.canSeeTask(u,t))),tasks:db.tasks.filter(t=>Rules.canSeeTask(u,t))};
    },
    archiveEvent({id,archived=true},u){
      if(!canManageBirthdays(u))err('События меняют владелец и управляющий.');if(typeof archived!=='boolean')err('Неверное действие.','VALIDATION');
      const e=(db.events||[]).find(e=>e.id===id);if(!e)err('Событие не найдено.','NOT_FOUND');
      e.archived=archived;e.updatedBy=u.id;e.updatedAt=nowIso();db.tasks.filter(t=>t.eventId===id).forEach(t=>{if(archived){if(!t.eventArchived)t.eventArchiveStatus=t.status;t.eventArchived=true;if(t.status!=='done')t.status='cancel';}else {t.eventArchived=false;if(t.status==='cancel'&&t.eventArchiveStatus)t.status=t.eventArchiveStatus;delete t.eventArchiveStatus;}});save();return {event:e,events:db.events,tasks:db.tasks.filter(t=>Rules.canSeeTask(u,t))};
    },
    saveTask({ task }, u){
      if(!task || typeof task!=='object') err('Нет данных задачи.', 'VALIDATION');
      const input=task;task={};['id','title','desc','level','block','assignee','helper','start','due','dueTime','priority','status','checklist','parentId','link','linkText'].forEach(k=>{if(k in input) task[k]=input[k];});
      if('title' in task && (!String(task.title).trim()||String(task.title).length>200)) err('Название задачи — от 1 до 200 символов.', 'VALIDATION');
      if(('due' in task && !validDate(task.due))||('start' in task && task.start && !validDate(task.start))||('dueTime' in task&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(task.dueTime))) err('Проверьте даты и время задачи.', 'VALIDATION');
      if(task.status && !['todo','work','wait','done','cancel'].includes(task.status)) err('Неверный статус задачи.', 'VALIDATION');
      if(task.priority && !Object.prototype.hasOwnProperty.call(PRIO,task.priority)) err('Неверный приоритет.', 'VALIDATION');
      if('desc' in task) task.desc=String(task.desc||'').slice(0,2000);

      const old = task.id ? db.tasks.find(t => t.id===task.id) : null;
      if (!old){
        const selfSmm = task.level==='smm' && hasRole(u,'smm') && task.assignee===u.id && (!task.helper || task.helper===u.id);
        if (!Rules.levelsFor(u).includes(task.level) && !selfSmm) err(task.level==='smm' ? 'Задачи СММ ставят владелец и управляющий; СММ может поставить задачу только себе.' : 'Нет доступа к этому разделу задач.');
        const t = { id:uid('t'), block:'', desc:'', helper:'', comment:'', progress:0, status:'todo', priority:'mid', dueTime:CONFIG.DEFAULT_DUE_TIME, parentId:'',
          ...task, attachments:[], id:uid('t'), createdBy:u.id, createdAt:nowIso(), doneBy:'', doneAt:'', late:false, recurringId:'', comments:[], history:[{ at:nowIso(), by:u.id, text:'создана' }] };
        if (!t.title || !t.title.trim()) err('Укажите название задачи.','VALIDATION');
        /* Безопасность: ответственный/помощник — только активные сотрудники (демо и сервер проверяют одинаково) */
        ['assignee','helper'].forEach(k => { if (t[k]){ const a = db.users.find(x => x.id===t[k]); if (!a || !a.active || a.status!=='active') err('Ответственным можно назначить только активного сотрудника.','VALIDATION'); } });
        /* Ограничение размера полей — защита от раздувания хранилища */
        t.title = String(t.title).trim().slice(0,200); t.desc = String(t.desc||'').slice(0,2000); t.block = String(t.block||'').slice(0,60);
        if (!t.start) t.start = t.due;
        t.moves = []; t.checklist = (isOwner(u) || isManager(u)) ? normChecklist(t.checklist, t.id) : [];
        checkParent(t,u);
        if (t.status==='done'){ t.doneBy=u.id; t.doneAt=nowIso(); t.progress=100; }
        if(t.parentId){const p=db.tasks.find(x=>x.id===t.parentId);if(p?.eventId){if(p.eventArchived)err('Сначала восстановите событие.','VALIDATION');t.eventId=p.eventId;}}
        db.tasks.push(t); recompute(t.parentId); save(); return { task:t, parent: parentFor(t.parentId,u) };
      }
      if (!Rules.canSeeTask(u, old)) err('Нет доступа к этой задаче.');
      if(old.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      if(old.eventRoot&&['desc','title','due','dueTime','level','parentId','start','assignee'].some(k=>k in task&&task[k]!==old[k]))err('Измените параметры события во вкладке «События».','VALIDATION');
      const full = Rules.canEditTask(u, old);
      const allowed = full ? null : ['status'];
      const patch = {};
      Object.keys(task).forEach(k => { if (['id','createdBy','createdAt','history','doneBy','doneAt','late','comments','progress','recurringId','moves','attachments'].includes(k)) return;
        if (k==='checklist' && !(isOwner(u) || isManager(u))) return; if (task[k]===old[k]) return;
        if (allowed && !allowed.includes(k)) return; patch[k]=task[k]; });
      if ('level' in patch && !Rules.levelsFor(u).includes(patch.level)) err('Нет доступа к этому разделу задач.');
      const t = applyTaskUpdate(u, old, patch);
      checkParent(t,u,old.parentId);
      if(!t.eventRoot&&t.parentId!==old.parentId){const p=db.tasks.find(x=>x.id===t.parentId);if(p?.eventArchived)err('Сначала восстановите событие.','VALIDATION');t.eventId=p?.eventId||'';}
      db.tasks[db.tasks.indexOf(old)] = t;
      recompute(old.parentId); recompute(t.parentId); save();
      return { task:t, parent: parentFor(t.parentId,u), oldParent: old.parentId!==t.parentId ? parentFor(old.parentId,u) : null };
    },
    deleteTask({ id }, u){
      const t = db.tasks.find(x => x.id===id); if (!t) err('Задача не найдена.','NOT_FOUND');
      if(t.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      if(t.eventRoot)err('Удалите событие через раздел «События» — его можно будет восстановить.','VALIDATION');
      if (!Rules.canDeleteTask(u,t)) err('Удалять задачи могут только управляющий и владелец.');
      if(db.tasks.some(c=>c.parentId===id&&!Rules.canDeleteTask(u,c))) err('Нет доступа ко всем связанным задачам.', 'FORBIDDEN');
      db.tasks.forEach(c => { if (c.parentId===id) c.parentId=''; });
      db.tasks = db.tasks.filter(x => x.id!==id); recompute(t.parentId); save(); return { ok:true };
    },
    /** Удаление цепочки связанных задач или всей серии повторяющихся (только owner/manager).
     *  deleteFutureOnly: для recurring — только будущие незакрытые; иначе — шаблон + будущие. */
    deleteTaskChain({ id, deleteFutureOnly }, u){
      if (!isOwner(u) && !isManager(u)) err('Удалять цепочки задач могут только управляющий и владелец студии.','FORBIDDEN');
      const target = db.tasks.find(x => x.id===id);
      if (!target) err('Задача не найдена.','NOT_FOUND');
      if (!Rules.canSeeTask(u, target)) err('Нет доступа к этой задаче.','FORBIDDEN');

      const recurringId = target.recurringId;
      const parentId = target.parentId;
      const T = todayStr();
      let removed = 0;
      const rootId=parentId||target.id;
      const deleting=recurringId ? db.tasks.filter(x=>x.recurringId===recurringId&&x.status==='todo'&&x.due>=(deleteFutureOnly?target.due:T)) : (parentId||db.tasks.some(x=>x.parentId===target.id)) ? db.tasks.filter(x=>x.id===rootId||x.parentId===rootId) : [target];
      if(deleting.some(x=>x.eventId))err('Удалите событие через раздел «События», а отдельную задачу — отдельно.','VALIDATION');
      if(deleting.some(x=>!Rules.canDeleteTask(u,x))) err('Нет доступа ко всем задачам этой цепочки.', 'FORBIDDEN');
      const template=recurringId&&db.templates.find(x=>x.id===recurringId);
      if(template&&!deleteFutureOnly&&(!Rules.canEditTemplates(u)||!Rules.levelsFor(u).includes(template.level))) err('Нет доступа к шаблону серии.', 'FORBIDDEN');

      if (recurringId) {
        if (deleteFutureOnly) {
          const before = db.tasks.length;
          db.tasks = db.tasks.filter(x => !(x.recurringId === recurringId && x.due >= target.due && x.status === 'todo'));
          removed = before - db.tasks.length;
        } else {
          db.templates = (db.templates || []).filter(x => x.id !== recurringId);
          const before = db.tasks.length;
          db.tasks = db.tasks.filter(x => !(x.recurringId === recurringId && x.due >= T && x.status === 'todo'));
          removed = before - db.tasks.length;
        }
      } else if (parentId || db.tasks.some(x => x.parentId === target.id)) {
        const rootId = parentId || target.id;
        const before = db.tasks.length;
        db.tasks = db.tasks.filter(x => x.id !== rootId && x.parentId !== rootId);
        removed = before - db.tasks.length;
        // orphan any deeper? already filtered by parentId
      } else {
        db.tasks = db.tasks.filter(x => x.id !== id);
        removed = 1;
      }
      recompute(target.parentId);
      save();
      return { ok: true, removed, tasks: db.tasks.filter(x => Rules.canSeeTask(u, x)) };
    },
    addComment({ id, text }, u){
      const t = db.tasks.find(x => x.id===id); if (!t || !Rules.canSeeTask(u,t)) err('Задача не найдена.','NOT_FOUND');
      if(t.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      const txt = String(text||'').trim(); if (!txt) err('Напишите текст комментария.','VALIDATION');
      if (txt.length > 1000) err('Комментарий длиннее 1000 символов. Сократите.','VALIDATION');
      t.comments = [...(t.comments||[]), { id:uid('c'), at:nowIso(), by:u.id, text:txt }];
      save(); return t;
    },
    deleteComment({ id, cid }, u){
      const t = db.tasks.find(x => x.id===id); if (!t || !Rules.canSeeTask(u,t)) err('Задача не найдена.','NOT_FOUND');
      if(t.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      const c = (t.comments||[]).find(x => x.id===cid); if (!c) err('Комментарий не найден.','NOT_FOUND');
      if (!Rules.canDeleteComment(u,c)) err('Удалить можно только свой комментарий.');
      t.comments = t.comments.filter(x => x.id!==cid); save(); return t;
    },
    /* Синхронизация отзывов с карт. В рабочей версии это делает Apps Script по расписанию:
       2ГИС — открытый JSON отзывов филиала, Яндекс Карты — разбор страницы отзывов организации.
       Новые отзывы добавляются один раз (по ID отзыва на карте) и сразу считаются подтверждёнными. */
    syncReviews(_, u){
      if (!Rules.canSyncReviews(u)) err('Обновлять отзывы с карт может управляющий или владелец.');
      const r = syncReviewsCore(); save(); return r;
    },
    saveTemplate({ tpl }, u){
      if (!Rules.canEditTemplates(u) || !Rules.levelsFor(u).includes(tpl.level)) err('Нет прав на регулярные задачи этого раздела.');
      if (!tpl.title || !String(tpl.title).trim()) err('Укажите название.','VALIDATION');
      if (!tpl.days || !tpl.days.length) err('Выберите хотя бы один день недели.','VALIDATION');
      const i = db.templates.findIndex(x => x.id===tpl.id);
      if (i>=0 && !Rules.levelsFor(u).includes(db.templates[i].level)) err('Нет прав.');
      const t = { active:true, days:[0,1,2,3,4,5,6], priority:'mid', dueTime:CONFIG.DEFAULT_DUE_TIME, helper:'', ...tpl, checklist:(tpl.checklist||[]).map(x => String(x).trim()).filter(Boolean).slice(0,40), id: tpl.id || uid('r'), createdBy: i>=0 ? db.templates[i].createdBy : u.id };
      if (i>=0) db.templates[i]=t; else db.templates.push(t);
      // будущие ещё не начатые экземпляры обновляем под новые настройки
      const T = todayStr();
      db.tasks = db.tasks.filter(x => !(x.recurringId===t.id && x.due>=T && x.status==='todo' && !(x.comments||[]).length));
      generateRecurring(); save();
      return { tpl:t, tasks: db.tasks.filter(x => Rules.canSeeTask(u,x)) };
    },
    deleteTemplate({ id }, u){
      const tp = db.templates.find(x => x.id===id); if (!tp) err('Не найдено.','NOT_FOUND');
      if (!Rules.canEditTemplates(u) || !Rules.levelsFor(u).includes(tp.level)) err('Нет прав.');
      const T = todayStr();
      if(db.tasks.some(x=>x.recurringId===id&&x.due>=T&&x.status==='todo'&&!Rules.canDeleteTask(u,x))) err('Нет доступа ко всем задачам серии.', 'FORBIDDEN');
      db.templates = db.templates.filter(x => x.id!==id);
      db.tasks = db.tasks.filter(x => !(x.recurringId===id && x.due>=T && x.status==='todo'));
      save(); return { tasks: db.tasks.filter(x => Rules.canSeeTask(u,x)) };
    },
    savePayout({ p }, u){
      if (!Rules.canCreatePayout(u)) err('Создавать выплаты может только владелец.');
      if (!p.recipient || !(Number(p.amount)>0)) err('Укажите получателя и сумму больше нуля.','VALIDATION');
      if (!p.periodFrom || !p.periodTo) err('Выберите период: с какого по какое число.','VALIDATION');
      if (p.periodFrom > p.periodTo) err('Начало периода позже конца.','VALIDATION');
      if (p.periodFrom.slice(0,7) !== p.periodTo.slice(0,7)) err('Период выплаты — в пределах одного месяца.','VALIDATION');
      if (!validDate(p.periodFrom) || !validDate(p.periodTo) || (p.plannedDate && !validDate(p.plannedDate))) err('Проверьте даты выплаты.', 'VALIDATION');
      if (amountValue(p.amount)===null) err('Некорректная сумма.', 'VALIDATION');
      const recipient=db.users.find(x=>x.id===p.recipient&&x.active&&x.status==='active') || db.trainers.find(x=>x.id===p.recipient&&x.active);
      if (!recipient) err('Получатель не найден.', 'VALIDATION');
      const salaryKey=String(p.salaryKey||'');if(salaryKey&&!/^(adm|mgr|smm|tr):[A-Za-z0-9_-]+$/.test(salaryKey)) err('Неизвестная должность выплаты.','VALIDATION');if(salaryKey&&salaryKey.slice(salaryKey.indexOf(':')+1)!==p.recipient) err('Должность не соответствует получателю.','VALIDATION');
      const rec = { salaryKey,id:uid('p'), recipient:p.recipient, periodFrom:p.periodFrom, periodTo:p.periodTo, period:periodLabel(p.periodFrom,p.periodTo), plannedDate:p.plannedDate||todayStr(), comment:String(p.comment||'').slice(0,500), amount:amountValue(p.amount), issuedBy:'', issuedAt:'', createdBy:u.id, createdAt:nowIso() };
      db.payouts.push(rec); save(); return rec;
    },
    assignPayoutRole({id,salaryKey},u){
      ownerOnly(u);const p=db.payouts.find(x=>x.id===id);if(!p)err('Конверт не найден.','NOT_FOUND');
      if(!/^(adm|mgr|smm|tr):[A-Za-z0-9_-]+$/.test(salaryKey)||salaryKey.slice(salaryKey.indexOf(':')+1)!==p.recipient)err('Должность не соответствует получателю.','VALIDATION');
      p.salaryKey=salaryKey;save();return p;
    },
    issuePayout({ id }, u){
      if (!Rules.canIssuePayout(u)) err('Нет прав.');
      const p = db.payouts.find(x => x.id===id); if (!p) err('Запись не найдена.','NOT_FOUND');
      if (p.issuedAt) err('Конверт уже отмечен как выданный.');
      p.issuedBy = u.id; p.issuedAt = nowIso(); save();
      return Rules.seeAmounts(u) ? p : { ...p, amount:null, comment:'' };
    },
    deletePayout({ id }, u){
      if (!isOwner(u)) err('Удалять выплаты может только владелец.');
      db.payouts = db.payouts.filter(x => x.id!==id); save(); return { ok:true };
    },
    saveReview({ r }, u){
      if (!r.client || !r.text) err('Заполните имя клиента и текст отзыва.','VALIDATION');
      const rating=Number(r.rating)||5;
      if(!validDate(r.date)||rating<1||rating>5) err('Проверьте дату и оценку отзыва.','VALIDATION');
      /* Подтверждение и источник отзыва определяет сервер. */
      const rec = { id:uid('v'), confirmed:false, confirmedBy:'', origin:'manual', client:String(r.client).trim().slice(0,200), text:String(r.text).trim().slice(0,10000), source:String(r.source||'').slice(0,200), date:r.date, rating, createdBy:u.id };
      db.reviews.push(rec); save(); return rec;
    },
    confirmReview({ id, value }, u){
      if (!Rules.canConfirmReview(u)) err('Подтверждать отзывы может управляющий или владелец.');
      const r = db.reviews.find(x => x.id===id); if (!r) err('Отзыв не найден.','NOT_FOUND');
      r.confirmed = !!value; r.confirmedBy = value ? u.id : ''; save(); return r;
    },
    saveGuide({ item }, u){
      if (!Rules.canEditGuide(u)) err('Редактировать гайд могут управляющий и владелец.');
      const i = db.guide.findIndex(x => x.id===item.id);
      if(!item||!Array.isArray(item.steps)||item.steps.length>12||!String(item.title||'').trim()) err('Проверьте название и шаги инструкции (до 12).', 'VALIDATION');
      const known=new Set(db.guide.flatMap(g=>(g.steps||[]).map(st=>st&&typeof st==='object'?st.img:'')));
      const steps=item.steps.map(step=>{
        const st=typeof step==='string'?{t:step,img:''}:step;
        if(!st||typeof st!=='object') err('Неверный шаг инструкции.', 'VALIDATION');
        const img=String(st.img||'');
        if(img&&!known.has(img)){
          const match=img.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/);
          if(!match||!attachmentSpec({name:'photo.'+match[1].split('/')[1],data:match[2]})) err('Новое фото должно быть JPEG, PNG или WebP до 1 МБ. Чужие ссылки на Диск не принимаются.', 'VALIDATION');
        }
        return {t:String(st.t||'').slice(0,4000),img};
      });
      let g={id:i>=0?db.guide[i].id:uid('g'),title:String(item.title).trim().slice(0,200),steps,sourceFile:String(item.sourceFile||'').slice(0,120),draft:false,updatedBy:u.id,updatedAt:nowIso()};
      if (opts.onGuide) g = opts.onGuide(g) || g;
      if (i>=0) db.guide[i]=g; else db.guide.push(g);
      save();
      return g;
    },
    deleteGuide({ id }, u){
      if (!Rules.canEditGuide(u)) err('Нет прав.');
      db.guide = db.guide.filter(x => x.id!==id); save(); return { ok:true };
    },
    saveUser({ user }, u){
      if (!Rules.canManageTeam(u)) err('Управлять командой может только владелец.');
      const i = db.users.findIndex(x => x.id===user.id);
      const owners = db.users.filter(x => x.role==='owner' && x.active && x.status==='active');
      if (i<0) err('Пользователь не найден.','NOT_FOUND');
      const old = db.users[i];
      /* Безопасность: нельзя отключить самого себя — как на сервере */
      if (user.active===false && old.id===u.id) err('Нельзя отключить свою собственную учётную запись.');
      if (old.role==='owner' && ((user.role && user.role!=='owner') || user.active===false) && owners.length<=1) err('Нельзя убрать последнего владельца.');
      if (user.role && !ROLES[user.role]) err('Неизвестная роль.','VALIDATION');
      if (user.extraRoles && !Array.isArray(user.extraRoles)) err('Неверный список ролей.', 'VALIDATION');
      if (user.extraRoles) user.extraRoles = [...new Set(user.extraRoles.filter(r => ROLES[r]))].slice(0,4);
      const { pass:newPass, ...rest } = user;
      if (newPass && (String(newPass).length < 12 || String(newPass).length>1024)) err('Пароль — минимум 12 символов.','VALIDATION');
      /* Безопасность: берём только разрешённые поля — служебные (salt, passHash, notify и т.п.) через сохранение сотрудника не меняются.
         Статус заявки меняется только через approveUser/rejectUser, где чистятся уведомления. */
      if('birthDate' in user&&!validBirthday(user.birthDate)) err('Проверьте дату рождения.','VALIDATION');
      const ALLOWED_USER_FIELDS = ['fullName','phone','email','login','role','extraRoles','active','color','avatar','birthDate'];
      const clean = {}; ALLOWED_USER_FIELDS.forEach(k => { if (k in rest) clean[k] = rest[k]; });
      const next = { ...old, ...clean }; if (newPass) setPass(next, newPass);
      if (opts.dropAllFor && (newPass || clean.active===false || 'role' in clean || 'extraRoles' in clean)) opts.dropAllFor(old.id, db);
      if (user.fullName) next.name = shortName(user.fullName);
      /* Совмещение «тренер»: держим связанную запись в списке тренеров, чтобы человек считался в категории «Тренеры»
         (ставки и выплаты за занятия идут по id этой записи и не теряются при снятии/возврате совмещения) */
      const wantTr = rolesOf(next).includes('trainer');
      const norm = s => String(s||'').trim().replace(/\s+/g,' ').toLowerCase();
      let linked = db.trainers.filter(t => t.userId===next.id);
      if (wantTr){
        if (!linked.length){
          const byName = db.trainers.find(t => !t.userId && norm(t.fullName)===norm(next.fullName));
          if (byName){ byName.userId = next.id; linked = [byName]; }
          else { const rec = { id:uid('tr'), userId:next.id, fullName:next.fullName, name:shortName(next.fullName), phone:next.phone||'', note:'сотрудник студии', active:true }; db.trainers.push(rec); linked = [rec]; }
        }
        /* При связывании внешнего тренера с аккаунтом дата не должна исчезнуть. */
        if(!next.birthDate&&!('birthDate' in clean)){const source=linked.find(t=>t.birthDate&&validBirthday(t.birthDate));if(source) next.birthDate=source.birthDate;}
        linked.forEach(t => { t.fullName = next.fullName; t.name = shortName(next.fullName); t.active = !t.manuallyDisabled&&next.active!==false && next.status==='active';if(!t.active)t.inactiveAt=t.inactiveAt||nowIso();else t.inactiveAt=''; });
      } else {
        linked.forEach(t => { t.active = false; }); /* сняли совмещение — из «Тренеров» человек уходит, история начислений остаётся */
      }
      db.users[i] = next; save(); return pubUser(next, true);
    },
    saveBirthday({id,birthDate,kind='user'},u){
      if(!canManageBirthdays(u)) err('Дни рождения редактируют владельцы и управляющий.');
      if(!['user','trainer'].includes(kind)) err('Неизвестный тип сотрудника.','VALIDATION');
      if(!validBirthday(birthDate)) err('Проверьте дату рождения.','VALIDATION');
      const person=(kind==='trainer'?db.trainers:db.users).find(x=>x.id===id&&x.status!=='rejected');if(!person) err('Сотрудник не найден.','NOT_FOUND');
      if(kind==='trainer'&&person.userId) err('Укажите дату в записи связанного сотрудника.','VALIDATION');
      person.birthDate=birthDate;
      // Связанные старые карточки не должны восстанавливать удалённую дату при правке сотрудника.
      if(kind==='user')db.trainers.filter(t=>t.userId===person.id).forEach(t=>{t.birthDate=birthDate;});
      save();return {id:person.id,kind,birthDate};
    },
    saveStaffColor({id,color},u){
      if(!canManageBirthdays(u))err('Цвета меняют владелец и управляющий.');
      const person=db.users.find(x=>x.id===id);if(!person)err('Сотрудник не найден.','NOT_FOUND');
      if(!/^#[0-9a-f]{6}$/i.test(color||''))err('Неверный цвет.','VALIDATION');
      person.color=color;save();return pubUser(person,isOwner(u),true);
    },
    approveUser({ id, role }, u){
      if (!Rules.canManageTeam(u)) err('Подтверждать заявки может только владелец.');
      const x = db.users.find(y => y.id===id); if (!x) err('Заявка не найдена.','NOT_FOUND');
      /* Одобрение владельца открывает доступ без проверки почты. */
      x.emailVerificationRequired=false;
      x.status='active'; x.active=true; if (role && ROLES[role]) x.role = role; x.approvedBy=u.id; x.approvedAt=nowIso();
      db.notifications.forEach(n => { if (n.userId===id) n.read = true; }); save();
      return { user:pubUser(x, true), notifications:db.notifications };
    },
    rejectUser({ id }, u){
      if (!Rules.canManageTeam(u)) err('Только владелец.');
      const x = db.users.find(y => y.id===id); if (!x) err('Заявка не найдена.','NOT_FOUND');
      x.status='rejected'; x.active=false; db.notifications.forEach(n => { if (n.userId===id) n.read = true; }); save();
      return { user:pubUser(x, true), notifications:db.notifications };
    },
    saveTrainer({ t }, u){
      if (!canManageBirthdays(u)) err('Тренеров меняют владелец и управляющий.');
      if (!t.fullName || !t.fullName.trim()) err('Укажите ФИО тренера.','VALIDATION');
      /* сохраняем связь с сотрудником (совмещение «тренер»), если она есть */
      const prev = db.trainers.find(x => x.id===t.id);
      if(t.id&&!prev) err('Тренер не найден.','NOT_FOUND');
      if(db.trainers.some(x=>x.id!==t.id&&String(x.fullName).trim().toLowerCase()===t.fullName.trim().toLowerCase()))err('Такой тренер уже есть, откройте его запись.','VALIDATION');
      const rec = upsert(db.trainers, { ...(prev?.userId ? { userId: prev.userId } : {}), active:t.active!==false, manuallyDisabled:t.active===false, inactiveAt:t.active===false?(prev?.inactiveAt||nowIso()):'', birthDate:prev?.birthDate||'', phone:String(t.phone||'').slice(0,32), note:String(t.note||'').slice(0,2000), id:prev?.id || uid('tr'), name:t.fullName.trim().slice(0,200), fullName:t.fullName.trim().slice(0,200) });
      save(); return rec;
    },
    /* График: заменить все смены на дату (редактируют управляющий и владельцы) */
    saveShifts({ date, shifts, closed }, u){
      if (!Rules.canEditSchedule(u)) err('Менять график могут управляющий и владельцы.');
      if (!validDate(date)) err('Неверная дата.','VALIDATION');
      if(closed!==undefined&&typeof closed!=='boolean')err('Неверный признак выходного.','VALIDATION');
      const isClosed=closed===undefined?!!db.closedDays?.[date]:closed;
      if(isClosed&&shifts?.length)err('В выходной день не должно быть смен. Сначала уберите смены или снимите выходной.','VALIDATION');
      if (!Array.isArray(shifts) || shifts.length > 4) err('Смен в одном дне не может быть больше четырёх.','VALIDATION');
      const tm = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
      const list = (shifts||[]).map(x => {
        const a = db.users.find(y => y.id===x.adminId); if (!a || !a.active || a.status!=='active' || !rolesOf(a).length) err('Выберите сотрудника на смену.','VALIDATION');
        if (!tm.test(x.start) || !tm.test(x.end) || x.start >= x.end) err('Проверьте время смены: начало раньше конца.','VALIDATION');
        return { id: x.id || uid('sh'), date, adminId:x.adminId, start:x.start, end:x.end, half:!!x.half, type: SHIFT_KEYS.includes(x.type) ? x.type : 'auto', note:String(x.note||'').slice(0,120) };
      });
      // одновременно может работать только один администратор
      const sorted = list.slice().sort((a,b) => a.start.localeCompare(b.start));
      for (let i = 1; i < sorted.length; i++) if (sorted[i].start < sorted[i-1].end)
        err(`Одновременно на смене может быть только один человек: смены ${sorted[i-1].start}–${sorted[i-1].end} и ${sorted[i].start}–${sorted[i].end} пересекаются.`,'VALIDATION');
      db.schedule = db.schedule.filter(x => x.date!==date).concat(list);db.closedDays=db.closedDays||{};if(isClosed)db.closedDays[date]=true;else delete db.closedDays[date];save();return db.schedule;
    },
    saveRates({ rates }, u){
      if (!Rules.canEditSchedule(u)) err('Ставки меняют управляющий и владельцы.');
      const r = { ...DEFAULT_RATES, ...db.settings.shiftRates };
      ['std','morning','evening','full'].forEach(k => { if (rates[k]!==undefined) r[k] = Math.max(0, Number(rates[k])||0); });
      if (rates.halfFactor!==undefined) r.halfFactor = Math.min(1, Math.max(0, Number(rates.halfFactor)||0));
      db.settings.shiftRates = r; save(); return db.settings;
    },
    /* Отчёт смены: любой вошедший активный сотрудник сдаёт и правит отчёт за выбранную дату.
       В рабочей версии Apps Script дописывает отчёт в Google Документ и кладёт фото чека в папку на Google Диске. */
    saveReport({ r }, u){
      const existingReport = db.reports.find(x=>x.date===r.date);
      if(!validDate(r.date))err('Проверьте дату отчёта.','VALIDATION');
      const mobifitTasksDone=r.mobifitTasksDone===undefined?(existingReport?.mobifitTasksDone||0):Number(r.mobifitTasksDone);
      if(!Number.isInteger(mobifitTasksDone)||mobifitTasksDone<0||mobifitTasksDone>100000)err('Количество задач — целое число от 0 до 100000.','VALIDATION');
      if (!r.photo) err('Прикрепите фото чека — без него отчёт не сохранится.','VALIDATION');
      /* Безопасность: фото — только встроенное изображение, никаких посторонних данных */
      if (r.photo!==existingReport?.photo && !(opts.onReport ? /^data:image\/(?:png|jpeg|webp);base64,/.test(r.photo) : /^data:image\/(?:png|jpeg|jpg|webp|gif|svg\+xml);(?:base64|utf8),/i.test(r.photo))) err('Формат фото не поддерживается. Нужен JPG или PNG.','VALIDATION');
      const fields = db.settings.reportFields || DEFAULT_REPORT_FIELDS; const values = {};
      fields.forEach(f => { const v = (r.values||{})[f.k]; values[f.k] = f.type==='text' ? String(v||'').slice(0,300) : Math.max(0, Math.round(Number(v)||0)); });
      const dayTasks = db.tasks.filter(t => t.due===r.date && t.level==='team' && t.status!=='cancel'&&!t.eventArchived);
      const old = db.reports.find(x => x.date===r.date);
      const onShift = db.schedule.some(x => x.date===r.date && x.adminId===u.id);
      let rec = { id: old?.id || uid('rep'), date:r.date, adminId: old?.adminId || u.id, mobifitTasksDone, values, comment:String(r.comment||'').slice(0,500),
        photo:r.photo, photoName:`Чек_${r.date}.jpg`, tasksDone: dayTasks.filter(t => t.status==='done').length, tasksTotal: dayTasks.length,
        createdBy: old?.createdBy || u.id, updatedBy:u.id, updatedAt:nowIso(), editedByOwner: !onShift && isOwner(u) ? u.id : (old?.editedByOwner||'') };
      rec.total = fields.filter(f => f.inTotal).reduce((a,f) => a + (Number(values[f.k])||0), 0);
      // регулярное дело «Отчёт смены в чат» на эту дату закрываем автоматически
      const rt = db.tasks.find(t => t.recurringId==='r8' && t.due===r.date);
      if (rt && rt.status!=='done'){ Object.assign(rt, { status:'done', progress:100, doneBy:u.id, doneAt:nowIso(), late: new Date() > new Date(`${rt.due}T${rt.dueTime}:00`) }); }
      if (opts.onReport) rec = opts.onReport(rec, db) || rec;
      if (old) db.reports[db.reports.indexOf(old)] = rec; else db.reports.push(rec);
      save();
      return { report:rec, task: rt || null };
    },
    saveReportFields({ fields }, u){
      if (!isOwner(u)) err('Поля отчёта меняет владелец.');
      if (!Array.isArray(fields) || fields.length>40 || fields.some(f=>f.k && !/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(f.k))) err('Неверные поля отчёта.', 'VALIDATION');
      const seen = new Set();
      const list = (fields||[]).map(f => ({ k: f.k || uid('rf'), label:String(f.label||'').trim().slice(0,80), emoji:String(f.emoji||'').slice(0,4), type: REPORT_TYPES[f.type] ? f.type : 'count',
        inTotal: f.type==='money' && !!f.inTotal, ...(f.attachTo ? { attachTo:f.attachTo } : {}) })).filter(f => f.label && !seen.has(f.k) && seen.add(f.k));
      if (!list.length) err('Оставьте хотя бы одно поле.','VALIDATION');
      db.settings.reportFields = list; save(); return db.settings;
    },
    /* Перенос задачи: доступен всем, кто видит задачу; перенос всегда фиксируется */
    moveTask({ id, due, dueTime, reason }, u){
      const t = db.tasks.find(x => x.id===id); if (!t || !Rules.canSeeTask(u,t)) err('Задача не найдена.','NOT_FOUND');
      if(t.eventRoot||t.eventArchived)err('Дата события меняется во вкладке «События».','VALIDATION');
      if (!validDate(due)) err('Выберите новую дату.','VALIDATION');
      const time = /^\d{2}:\d{2}$/.test(dueTime||'') ? dueTime : t.dueTime;
      if (due===t.due && time===t.dueTime) err('Дата и время не изменились.','VALIDATION');
      const mv = { at:nowIso(), by:u.id, from:t.due, fromTime:t.dueTime, to:due, toTime:time, reason:String(reason||'').trim().slice(0,200) };
      t.moves = [...(t.moves||[]), mv]; t.due = due; t.dueTime = time; if (t.start > due) t.start = due;
      t.history = [...(t.history||[]), { at:mv.at, by:u.id, text:`перенос: ${mv.from} ${mv.fromTime} → ${due} ${time}${mv.reason?` (${mv.reason})`:''}` }].slice(-25);
      save(); return t;
    },
    /* Пункты задачи (подзадачи): отметить пункт или выставить прогресс ползунком */
    setChecklist({ id, itemId, p }, u){
      const t = db.tasks.find(x => x.id===id); if (!t || !Rules.canSeeTask(u,t)) err('Задача не найдена.','NOT_FOUND');
      if(t.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      if (!(t.checklist||[]).length) err('У задачи нет пунктов.','VALIDATION');
      const items = t.checklist.map(x => ({ ...x }));
      // каждый пункт выполняется независимо: свой ползунок 0–100% или галочка
      const it = items.find(x => x.id===itemId); if (!it) err('Пункт не найден.','NOT_FOUND');
      const prevP = itemP(it); const np = Math.max(0, Math.min(100, Math.round((Number(p)||0)/5)*5));
      if (np < prevP && t.status==='done' && Rules.isLockedFor(u,t)){ err(`Задачу закрыл(а) ${db.users.find(x => x.id===t.doneBy)?.name||'другой сотрудник'}. Снять отметки может только он(а), автор или владелец.`); }
      it.p = np; it.done = np>=100; it.by = np>0 ? u.id : ''; it.at = np>0 ? nowIso() : '';
      const after = items.filter(x => x.done).length;
      t.checklist = items; t.progress = checklistProgress(items);
      const old = { ...t, status:t.status };
      if (after===items.length && t.status!=='done'){ t.status='done'; t.doneBy=u.id; t.doneAt=nowIso(); t.late = new Date() > new Date(`${t.due}T${t.dueTime||'23:59'}:00`); }
      else if (after<items.length && t.status==='done'){ t.status='work'; t.doneBy=''; t.doneAt=''; t.late=false; }
      else if (after>0 && t.status==='todo') t.status='work';
      if (old.status!==t.status) t.history = [...(t.history||[]), { at:nowIso(), by:u.id, text:`статус: ${STATUS[old.status]} → ${STATUS[t.status]}` }].slice(-25);
      save(); return { task:t, parent: parentFor(t.parentId,u) };
    },
    saveRate({ kind, id, rate }, u){
      if (!isOwner(u)){
        const tgt = db.users.find(x => x.id===id);
        if (!(isManager(u) && kind==='staff' && tgt && !isOwner(tgt) && tgt.id!==u.id && ['contract','shift'].includes(rate.mode))) err('Ставки заносит владелец. Управляющий может только переключить администратора между «по договору» и «только фикс за смену».');
        const cur = db.rates.staff[id] || {}; db.rates.staff[id] = { ...cur, mode:rate.mode, amount:cur.amount||0 }; save(); return ratesFor(u);
      }
      const modes = { trainers:RATE_MODES_TRAINER, manager:RATE_MODES_MANAGER, smm:RATE_MODES_SMM }[kind] || RATE_MODES_ADMIN;
      if(rate.amount!==undefined&&amountValue(rate.amount)===null) err('Некорректная ставка.','VALIDATION');
      const r = { mode: modes[rate.mode] ? rate.mode : Object.keys(modes)[0], amount: Math.max(0, Number(rate.amount??db.rates[kind]?.[id]?.amount)||0), ...(kind==='staff'?{shiftRateExplicit:rate.shiftRateExplicit===true||db.rates.staff?.[id]?.shiftRateExplicit===true}:{}), ...(kind==='manager' ? { pct: Math.max(0, Math.min(100, Number(rate.pct)||0)) } : {}) };
      db.rates[kind] = db.rates[kind] || {}; db.rates[kind][id] = r; save(); return db.rates;
    },
    /* ---------- ШАБЛОНЫ ЗАРПЛАТ: пресеты ставок (владелец и управляющий) ----------
       Пресет — сохранённая ставка должности (режим + сумма + % для управляющего).
       «Применить ко всем» проставляет её сразу всем активным сотрудникам должности. */
    saveRatePreset({ p }, u){
      if (!Rules.canEditSchedule(u)) err('Пресеты ставок меняют владелец и управляющий.','FORBIDDEN');
      const kinds = { staff:RATE_MODES_ADMIN, trainers:RATE_MODES_TRAINER, manager:RATE_MODES_MANAGER, smm:RATE_MODES_SMM };
      if (!kinds[p?.kind]) err('Неизвестный тип пресета.','VALIDATION');
      const name = String(p.name||'').trim().slice(0,60);
      if (!name) err('Дайте пресету название.','VALIDATION');
      if (!kinds[p.kind][p.rate?.mode]) err('Неизвестный режим оплаты.','VALIDATION');
      const rate = { mode:p.rate.mode, amount: Math.max(0, Math.min(1e7, Number(p.rate.amount)||0)) };
      if (p.kind==='manager') rate.pct = Math.max(0, Math.min(100, Number(p.rate.pct)||0));
      db.ratePresets = db.ratePresets || [];
      let rec;
      if (p.id){ rec = db.ratePresets.find(x => x.id===p.id); if (!rec) err('Пресет не найден.','NOT_FOUND'); rec.name = name; rec.rate = rate; }
      else { rec = { id:uid('rp'), kind:p.kind, name, rate, createdAt:nowIso(), createdBy:u.id }; db.ratePresets.push(rec); }
      save(); return { ok:true, presets:db.ratePresets, preset:rec };
    },
    deleteRatePreset({ id }, u){
      if (!Rules.canEditSchedule(u)) err('Пресеты ставок меняют владелец и управляющий.','FORBIDDEN');
      db.ratePresets = (db.ratePresets||[]).filter(x => x.id!==id);
      save(); return { ok:true, presets:db.ratePresets };
    },
    applyRatePreset({ kind, presetId, ids }, u){
      if (!Rules.canEditSchedule(u)) err('Применять пресеты могут только владелец и управляющий.','FORBIDDEN');
      if (!{ staff:1, trainers:1, manager:1, smm:1 }[kind]) err('Неизвестный тип пресета.','VALIDATION');
      const p = (db.ratePresets||[]).find(x => x.id===presetId && x.kind===kind);
      if (!p) err('Пресет не найден.','NOT_FOUND');
      const list = (Array.isArray(ids) ? ids : []).filter(x => typeof x==='string').slice(0,100);
      if (!list.length) err('Список получателей пуст.','VALIDATION');
      /* Управляющему нельзя применять пресет с «фикс в месяц» — как и вручную в saveRate */
      if (!isOwner(u) && kind==='staff' && p.rate.mode==='fixed') err('Управляющий не переключает админов на «фикс в месяц» — это делает владелец.','FORBIDDEN');
      db.rates[kind] = db.rates[kind] || {};
      list.forEach(id => {
        if (kind==='staff'){ const t = db.users.find(x => x.id===id); if (!t || (!isOwner(u)&&isOwner(t))) return; /* ставку владельца с совмещением меняет только владелец */
          db.rates.staff[id] = { ...(db.rates.staff[id]||{}), mode:p.rate.mode, amount:p.rate.amount||0 };
        } else db.rates[kind][id] = { ...(db.rates[kind][id]||{}), ...p.rate };
      });
      save(); return { ok:true, rates: isOwner(u) ? db.rates : ratesFor(u), applied:list.length, presets:db.ratePresets };
    },
    /* ---------- ШАБЛОНЫ ЗАРПЛАТ: копирование месяца (владелец и управляющий) ----------
       Переносит из месяца-источника в выбранный: корректировки/премии/авансы/ручные суммы админов,
       значения KPI, премии и ручные суммы tr/mgr/smm (кроме количеств занятий и публикаций), план продаж. */
    copySalaryMonth({ from, to, parts }, u){
      if (!Rules.canEditSchedule(u)) err('Копировать месяц могут только владелец и управляющий.','FORBIDDEN');
      if (!/^\d{4}-\d{2}$/.test(from||'') || !/^\d{4}-\d{2}$/.test(to||'')) err('Укажите месяцы в формате ГГГГ-ММ.','VALIDATION');
      if (from===to) err('Выберите разные месяцы.','VALIDATION');
      const pt = parts && typeof parts==='object' ? parts : {};
      const mv = v => (v===''||v===null||v===undefined) ? '' : Math.max(0, Number(v)||0); // пустое остаётся пустым
      let copied = 0;
      if (pt.overrides){
        const src = db.payroll[from]||{}; db.payroll[to] = db.payroll[to]||{};
        Object.keys(src).forEach(id => { const s = src[id]||{}; db.payroll[to][id] = { ...(db.payroll[to][id]||{}),
          shiftAdjust: mv(s.shiftAdjust), bonus: mv(s.bonus), advance: mv(s.advance), manual: mv(s.manual) }; copied++; });
      }
      if (pt.kpi){
        const src = db.payroll[from]||{}; db.payroll[to] = db.payroll[to]||{};
        Object.keys(src).forEach(id => { const s = src[id]||{}; if (s.kpi) db.payroll[to][id] = { ...(db.payroll[to][id]||{}), kpi: JSON.parse(JSON.stringify(s.kpi)) }; });
      }
      if (pt.pay){
        const src = db.pay[from]||{}; db.pay[to] = db.pay[to]||{};
        Object.keys(src).forEach(key => { const s = src[key]||{}; db.pay[to][key] = { ...(db.pay[to][key]||{}), bonus: mv(s.bonus), manual: mv(s.manual) }; copied++; });
      }
      if (pt.plan && db.plans[from]!==undefined){ db.plans[to] = db.plans[from]; copied++; }
      save(); return { ok:true, copied, payroll:db.payroll, pay:db.pay||{}, plans:db.plans };
    },
    /* Начисление тренеру / управляющему / СММ за месяц: единая запись для «Финансов» и «Продажи и зарплата» */
    savePay({ month, key, data }, u){
      ownerOnly(u);
      if (!/^(tr|mgr|smm):/.test(key||'')) err('Неизвестная запись начисления.','VALIDATION');
      db.pay = db.pay || {}; db.pay[month] = db.pay[month] || {};
      const cur = db.pay[month][key] || {}; const n = v => v===''||v===null||v===undefined ? '' : Math.max(0, Number(v)||0);
      const next = { ...cur }; ['units','bonus','manual'].forEach(k => { if (k in data) next[k] = n(data[k]); });
      db.pay[month][key] = next; save(); return db.pay;
    },
    saveFinConfig({ config }, u){
      ownerOnly(u);
      const clean = (arr, withGroup) => (arr||[]).map(x => ({ k: x.k || uid('fl'), name:String(x.name||'').trim().slice(0,80), ...(withGroup ? { group:String(x.group||'Прочее').trim().slice(0,60) || 'Прочее' } : { def:Number(x.def)||0 }),
        ...(x.manualOnly ? { manualOnly:true } : {}) })).filter(x => x.name);
      db.finConfig = { income: clean(config.income, true), expenses: clean(config.expenses, false) }; save(); return db.finConfig;
    },
    saveAvatar({ id, avatar }, u){
      const target = id && id!==u.id ? (isOwner(u) ? db.users.find(x => x.id===id) : null) : db.users.find(x => x.id===u.id);
      if (!target) err('Менять аватар другим может только владелец.');
      if (avatar && !AVATARS.includes(avatar)) err('Неизвестный аватар.','VALIDATION');
      target.avatar = avatar || ''; save(); return pubUser(target, isOwner(u));
    },
    /* Владелец добавляет сотрудника вручную — доступ открыт сразу */
    addUser({ user }, u){
      if (!Rules.canManageTeam(u)) err('Добавлять сотрудников может только владелец.');
      if('birthDate' in user&&!validBirthday(user.birthDate)) err('Проверьте дату рождения.','VALIDATION');
      const fullName = String(user.fullName||'').trim().replace(/\s+/g,' '); const email = String(user.email||'').trim().toLowerCase(); const login = String(user.login||email||'').trim().toLowerCase();
      if(fullName.length>160||email.length>254||String(user.phone||'').length>32) err('Слишком длинное ФИО, email или телефон.', 'VALIDATION');
      if(db.users.length>=500||db.users.filter(x=>x.status==='pending').length>=100) err('Лимит заявок. Обратитесь к владельцу.', 'LIMIT');
      if (fullName.split(' ').length < 2) err('Укажите фамилию и имя.','VALIDATION');
      if (!ROLES[user.role]) err('Выберите роль.','VALIDATION');
      if (!login || login.length>200) err('Укажите почту или логин для входа.','VALIDATION');
      if (String(user.pass||'').length < 12) err('Временный пароль — минимум 12 символов.','VALIDATION');
      if (db.users.some(x => (x.login && x.login.toLowerCase()===login) || (email && x.email && x.email.toLowerCase()===email))) err('Такой логин или почта уже есть.','VALIDATION');
      if (user.phone && db.users.some(x => normPhone(x.phone) && normPhone(x.phone)===normPhone(user.phone))) err('Такой телефон уже есть.','VALIDATION');
      const palette = ['#899C84','#CCC1FF','#EBCB8B','#9FC3BE','#E8B4C4','#B9C7A6','#D6CBB5'];
      const nu = { id:uid('u'), name:shortName(fullName), fullName, login, email, phone:String(user.phone||'').trim(), role:user.role, extraRoles:(user.extraRoles||[]).filter(r => ROLES[r] && r!==user.role),
        color:palette[db.users.length % palette.length], avatar: AVATARS.includes(user.avatar) ? user.avatar : '', active:true, status:'active', createdAt:nowIso(), approvedBy:u.id, birthDate:user.birthDate||'', notify:defaultNotify(user.role) };
      setPass(nu, user.pass); db.users.push(nu); save(); return pubUser(nu, true);
    },
    saveNotify({ notify }, u){
      const x = db.users.find(y => y.id===u.id); const prev = x.notify || {};
      /* Безопасность: белый список полей + нормализация; не указанные поля сохраняют прежние значения
         (кнопки вроде «добавить нерабочий день» присылают частичные настройки) */
      const src = notify && typeof notify==='object' ? notify : {};
      const base = { ...defaultNotify(x.role), ...prev };
      const hhmm = v => /^\d{2}:\d{2}$/.test(String(v||'')) ? String(v) : null;
      const num = (v, def, min, max) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : def; };
      const clean = { ...base };
      if ('push' in src) clean.push = !!src.push;
      if ('telegram' in src) clean.telegram = !!src.telegram;
      if ('remindMin' in src) clean.remindMin = num(src.remindMin, base.remindMin, 5, 1440);
      if ('birthdayOffsets' in src){if(!canManageBirthdays(u)) err('Настройка доступна владельцам и управляющему.');if(!Array.isArray(src.birthdayOffsets)||!src.birthdayOffsets.length||src.birthdayOffsets.length>10||src.birthdayOffsets.some(n=>!Number.isInteger(Number(n))||Number(n)<0||Number(n)>60)) err('Укажите от 1 до 10 сроков от 0 до 60 дней.','VALIDATION');clean.birthdayOffsets=birthdayOffsets(src);}
      if ('birthdayDays' in src){if(!canManageBirthdays(u)) err('Настройка доступна владельцам и управляющему.');const n=Number(src.birthdayDays);if(!Number.isInteger(n)||n<0||n>60) err('Напоминание — от 0 до 60 дней.','VALIDATION');clean.birthdayDays=n;}
      if ('shiftRemindMin' in src) clean.shiftRemindMin = num(src.shiftRemindMin, base.shiftRemindMin ?? 60, 0, 720);
      if ('shiftEveAt' in src) clean.shiftEveAt = src.shiftEveAt === '' ? '' : (hhmm(src.shiftEveAt) || base.shiftEveAt || '19:00');
      if ('quietFrom' in src) clean.quietFrom = hhmm(src.quietFrom) || '22:00';
      if ('quietTo' in src) clean.quietTo = hhmm(src.quietTo) || '08:00';
      if ('offDays' in src) clean.offDays = [...new Set((Array.isArray(src.offDays) ? src.offDays : []).map(Number).filter(d => d>=0 && d<=6))].slice(0,7);
      if ('offDates' in src) clean.offDates = [...new Set((Array.isArray(src.offDates) ? src.offDates : []).filter(d => /^\d{4}-\d{2}-\d{2}$/.test(String(d))).map(String))].slice(0,60);
      if ('onlyShifts' in src) clean.onlyShifts = !!src.onlyShifts;
      if ('tgChat' in src) clean.tgChat = String(src.tgChat||'').slice(0,60);
      if (src.types && typeof src.types==='object'){ const ty = { ...base.types }; ['assigned','deadline','overdue','comments','schedule','report','signup','payout','birthday'].forEach(k => { if (k in src.types) ty[k] = !!src.types[k]; }); clean.types = ty; }
      x.notify = clean;
      if ('tgChat' in src && String(clean.tgChat||'').replace('@','').toLowerCase() !== String(prev.tgChat||'').replace('@','').toLowerCase()) delete x.notify.tgChatId;
      save(); return x.notify;
    },
    saveSettings({ settings }, u){
      if (!Rules.canManageTeam(u)) err('Только владелец.');
      /* Безопасность: только известные ключи настроек */
      const src = settings && typeof settings==='object' ? settings : {};
      const ALLOWED_SETTINGS = ['shiftRates','reportFields','yandexOrgId','twogisFirmId','twogisCity'];
      const clean = {}; ALLOWED_SETTINGS.forEach(k => { if (k in src) clean[k] = src[k]; });
      if (clean.reportFields && (!Array.isArray(clean.reportFields) || clean.reportFields.length>40 || clean.reportFields.some(f=>!f || !/^[a-zA-Z][a-zA-Z0-9_]{0,40}$/.test(f.k) || !['money','count','text'].includes(f.type)))) err('Неверные поля отчёта.', 'VALIDATION');
      db.settings = { ...db.settings, ...clean }; save(); return db.settings;
    },
    /* --- Продажи и зарплата админов --- */
    saveSale({ s }, u){
      payrollOnly(u);
      if (!s.date || !PRODUCT[s.product]) err('Укажите дату и что продано.','VALIDATION');
      if (!(Number(s.price) > 0)) err('Укажите сумму продажи больше нуля.','VALIDATION');
      if(!validDate(s.date)||amountValue(s.price)===null||Number(s.price)<=0||amountValue(s.discount||0)===null||Number(s.discount||0)>100) err('Проверьте дату, сумму и скидку.', 'VALIDATION');
      const old=db.sales.find(x=>x.id===s.id);
      const rec=upsert(db.sales,{id:old?.id||uid('s'),date:s.date,product:s.product,price:amountValue(s.price),discount:amountValue(s.discount||0),client:String(s.client||'').slice(0,300),clientType:['new','return','current'].includes(s.clientType)?s.clientType:'current',crmTouch:!!s.crmTouch,sellerId:db.users.some(x=>x.id===s.sellerId)?s.sellerId:'',note:String(s.note||'').slice(0,500),createdBy:old?.createdBy||u.id,createdAt:old?.createdAt||nowIso(),updatedBy:u.id,updatedAt:nowIso()});
      save(); return rec;
    },
    deleteSale({ id }, u){ payrollOnly(u); db.sales = db.sales.filter(x => x.id!==id); save(); return { ok:true }; },
    /** Импорт заказов из CSV выгрузки (orders_*.csv). Только владелец. Защита от formula injection. */
    importFinanceOrders({ month, orders, confirmSource }, u){
      ownerOnly(u);
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))err('Укажите месяц.','VALIDATION');
      if (!Array.isArray(orders) || !orders.length) err('Нет данных для импорта.','VALIDATION');
      if (orders.length > 2000) err('Слишком много строк (макс. 2000). Разбейте файл.','VALIDATION');
      const f=ensureFinance(month);
      if(f.incomeSource==='transactions'&&confirmSource!==true)err('Подтвердите переход от транзакций к журналу продаж.','VALIDATION');
      /* Проверяем весь пакет до записи: другая дата не должна незаметно попасть в иной месяц. */
      orders.forEach(ord=>{if(!ord||!validDate(ord.date)||!ord.date.startsWith(month+'-')||amountValue(ord.netAmount)===null||amountValue(ord.discount||0)===null||Number(ord.discount||0)>100||ord.sellerId&&!db.users.some(x=>x.id===ord.sellerId))err('Проверьте месяц, даты, суммы и продавцов импорта.','VALIDATION');});
      db.sales = db.sales || [];
      const sanitize = (val) => String(val ?? '').replace(/^[=+\-@\t\r]+/, '').trim().slice(0, 300);
      let importedCount = 0, totalAmount = 0, skipped = 0;
      const seen = new Set(db.sales.map(s => `${s.date}|${s.client}|${s.price}|${s.note||''}`));
      orders.forEach(ord => {
        /* Значение в ключе дубля совпадает с тем, что попадёт в продажу, даже при пустом имени. */
        const cleanClient = sanitize(ord.client) || 'Клиент (импорт)';
        const cleanComment = sanitize(ord.comment);
        const price = Number(ord.netAmount);
        /* Частичный возврат (вернули меньше, чем сумма продажи) — импортируем за вычетом возврата;
           полный возврат и бесплатные строки дают netAmount 0 и отсеиваются здесь же. */
        if (!(price > 0)) { skipped++; return; }
        const date = /^\d{4}-\d{2}-\d{2}$/.test(ord.date) ? ord.date : todayStr();
        const product = PRODUCT[ord.productKey] ? ord.productKey : 'other';
        /* Ключ дедупликации должен совпадать с той заметкой, которая реально сохранится (иначе повторный импорт плодит копии) */
        const note = cleanComment ? 'Импорт: ' + cleanComment : 'Импорт из файла заказов';
        const key = `${date}|${cleanClient}|${price}|${note}`;
        if (seen.has(key)) { skipped++; return; }
        seen.add(key);
        const newSale = {
          id: uid('s'),
          date,
          client: cleanClient,
          product,
          price,
          discount: Math.max(0, Number(ord.discount) || 0),
          clientType: 'current',
          crmTouch: false,
          sellerId: ord.sellerId || '',
          note,
          createdBy: u.id,
          createdAt: nowIso()
        };
        db.sales.push(newSale);
        importedCount++;
        totalAmount += price;
      });
      f.incomeSource='sales';save();
      return { ok: true, count: importedCount, totalAmount, skipped, sales: db.sales,finance:db.finance };
    },
    /** Транзакции — поступления денег, а не товарный состав заказа.
        Они заменяют автоматический источник доходов месяца, не дублируя журнал. */
    importFinanceTransactions({month,transactions,confirmSource},u){
      ownerOnly(u);
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||''))err('Укажите месяц.','VALIDATION');
      if(confirmSource!==true)err('Подтвердите учёт доходов по транзакциям вместо журнала.','VALIDATION');
      if(!Array.isArray(transactions)||!transactions.length||transactions.length>2000)err('Нужно от 1 до 2000 транзакций.','VALIDATION');
      const f=ensureFinance(month),seen=new Map(Object.values(db.finance).flatMap(f=>f.transactions||[]).map(t=>[t.externalId,t]));let skipped=0;const added=[];
      transactions.forEach(t=>{
        if(!t||!/^[A-Za-z0-9_.:@-]{1,100}$/.test(t.externalId||'')||!validDate(t.date)||!t.date.startsWith(month+'-')||!['sale','refund','deposit'].includes(t.kind)||!(amountValue(t.amount)>0))err('Неверные ID, дата, операция или сумма транзакции.','VALIDATION');
        const row={externalId:t.externalId,date:t.date,kind:t.kind,amount:amountValue(t.amount)};
        const old=seen.get(row.externalId);
        if(old){if(old.date!==row.date||old.kind!==row.kind||old.amount!==row.amount)err('Транзакция с этим ID уже сохранена с другими данными.','CONFLICT');skipped++;return;}
        seen.set(row.externalId,row);added.push({...row,id:uid('tx'),createdBy:u.id,createdAt:nowIso()});
      });
      if((f.transactions||[]).length+added.length>10000)err('В месяце слишком много транзакций (максимум 10000).','VALIDATION');
      f.transactions=[...(f.transactions||[]),...added];f.incomeSource='transactions';save();
      return {ok:true,count:added.length,skipped,net:added.reduce((s,t)=>s+(t.kind==='refund'?-t.amount:t.amount),0),finance:db.finance};
    },
    getIncomeResetPreview({month},u){
      ownerOnly(u);const snap=incomeSnapshot(month);
      return {revision:incomeRevision(snap),sales:snap.sales.length,transactions:snap.transactions.length,manual:Object.values(snap.income).reduce((a,v)=>a+(Number(v)||0),0)};
    },
    resetFinanceIncome({month,revision,confirmation},u){
      ownerOnly(u);if(confirmation!==month)err('Введите месяц в формате ГГГГ-ММ для подтверждения.','VALIDATION');
      const snap=incomeSnapshot(month),f=ensureFinance(month);
      if(revision!==incomeRevision(snap))err('Доходы изменились. Откройте подтверждение заново.','CONFLICT');
      if(!snap.sales.length&&!snap.transactions.length&&!Object.values(snap.income).some(v=>Number(v)))err('Доходы уже обнулены.','VALIDATION');
      /* Одна закрытая копия на месяц. Повторный клик не затирает возможность восстановления. */
      f.incomeResetBackup={...JSON.parse(JSON.stringify(snap)),resetBy:u.id,resetAt:nowIso()};
      db.sales=db.sales.filter(s=>!s.date?.startsWith(month+'-'));f.income={};f.transactions=[];f.incomeSource='sales';f.incomeGeneration=(f.incomeGeneration||0)+1;save();
      return {sales:db.sales,finance:db.finance};
    },
    restoreFinanceIncome({month},u){
      ownerOnly(u);incomeSnapshot(month);const f=ensureFinance(month),copy=f.incomeResetBackup;
      if(!copy)err('Нет сохранённого обнуления.','NOT_FOUND');
      const current=incomeSnapshot(month);
      if(current.sales.length||current.transactions.length||Object.values(current.income).some(v=>Number(v)))err('После обнуления добавлены доходы. Сначала сохраните их отдельно: восстановление их не перезаписывает.','CONFLICT');
      if(copy.sales.some(s=>db.sales.some(x=>x.id===s.id)))err('Обнаружен конфликт продаж.','CONFLICT');
      const liveIds=new Set(Object.values(db.finance).flatMap(f=>f.transactions||[]).map(t=>t.externalId));
      if(copy.transactions.some(t=>liveIds.has(t.externalId)))err('Транзакция из копии уже сохранена в другом месяце.','CONFLICT');
      db.sales.push(...copy.sales);f.income=copy.income;f.transactions=copy.transactions;f.incomeSource=copy.incomeSource;f.incomeGeneration=(f.incomeGeneration||0)+1;delete f.incomeResetBackup;save();
      return {sales:db.sales,finance:db.finance};
    },
    savePayroll({ month, adminId, data }, u){
      payrollOnly(u);
      const target=db.users.find(x=>x.id===adminId);
      if(!isOwner(u)&&target&&(isOwner(target)||isManager(target))) err('Зарплату владельцев и управляющих меняет только владелец.');
      if ('manual' in data && !isOwner(u)) err('Сумму вручную задаёт владелец.');
      if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')||!db.users.some(x=>x.id===adminId)) err('Проверьте месяц и сотрудника.','VALIDATION');
      /* Не сохраняем тело запроса целиком: только поля расчёта зарплаты. */
      const patch={};
      ['bonus','advance','manual','shiftAdjust'].forEach(k=>{if(!(k in data)) return; const n=Number(data[k]);if(data[k]!==''&&(!Number.isFinite(n)||Math.abs(n)>1e9||(k!=='shiftAdjust'&&n<0))) err('Некорректная сумма зарплаты.','VALIDATION');patch[k]=data[k]===''?'':n;});
      if('note' in data) patch.note=String(data.note||'').slice(0,2000);
      if('kpi' in data){patch.kpi={};Object.entries(data.kpi||{}).forEach(([k,v])=>{if(!KPIS.some(x=>x.k===k)) err('Неизвестный показатель.','VALIDATION');const n=amountValue(v);if(v!==''&&n===null) err('Некорректный показатель.','VALIDATION');patch.kpi[k]=v===''?'':n;});}
      db.payroll[month] = db.payroll[month] || {};
      const cur = db.payroll[month][adminId] || { shifts:{}, kpi:{}, bonus:0, note:'' };
      db.payroll[month][adminId] = { ...cur, ...patch, kpi:{ ...cur.kpi, ...(patch.kpi||{}) } };
      save(); return db.payroll[month][adminId];
    },
    saveKpiPlanBonus({month,amount},u){payrollOnly(u);const n=amountValue(amount);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')||n===null)err('Проверьте месяц и сумму бонуса.','VALIDATION');db.kpiPlanBonuses=db.kpiPlanBonuses||{};db.kpiPlanBonuses[month]=n;save();return db.kpiPlanBonuses;},
    savePlan({ month, amount }, u){ payrollOnly(u);const n=amountValue(amount);if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')||n===null) err('Проверьте месяц и сумму плана.','VALIDATION'); db.plans[month] = n; save(); return db.plans; },
    savePenalty({ p }, u){
      payrollOnly(u);
      if (!PEN[p.code] || !p.adminId || !p.date) err('Выберите администратора, дату и нарушение.','VALIDATION');
      const prev=db.penalties.find(x=>x.id===p.id), extra=amountValue(p.extra??0);
      if(!validDate(p.date)||extra===null||!db.users.some(x=>x.id===p.adminId)) err('Проверьте сотрудника, дату и сумму.','VALIDATION');
      if(p.id&&!prev) err('Нарушение не найдено.','NOT_FOUND');
      const manual=p.amount===''||p.amount==null?null:amountValue(p.amount);if(p.amount!==''&&p.amount!=null&&manual===null) err('Некорректная неустойка.','VALIDATION');
      const rec = upsert(db.penalties, { amount:manual,code:p.code,adminId:p.adminId,date:p.date,extra,note:String(p.note||'').slice(0,2000),id:prev?.id||uid('pn'),createdBy:prev?.createdBy||u.id });
      save(); return rec;
    },
    deletePenalty({ id }, u){ payrollOnly(u); db.penalties = db.penalties.filter(x => x.id!==id); save(); return { ok:true }; },
    /* --- Финансы (только владельцы) --- */
    getFinance({ month }, u){ ownerOnly(u); ensureFinance(month); save(); return db.finance; },
    saveFinance({ month, data }, u, token, internalArrayWrite){
      ownerOnly(u); const f = ensureFinance(month);
      const src=data && typeof data==='object' && !Array.isArray(data) ? data : {};
      if(!internalArrayWrite && ['purchases','utilities','marketing','custom','ownerOps'].some(k=>k in src)) err('Обновите панель: расходы сохраняются по одной операции.', 'CLIENT_UPGRADE');
      const allowed=['income','fixed','trainers','adminsManual','trainerClasses','taxRate','purchases','utilities','marketing','custom','ownerOps'];
      if (Object.keys(src).some(k=>!allowed.includes(k))) err('Неизвестное поле финансов.', 'VALIDATION');
      const patch={};
      ['income','fixed','trainers','adminsManual','trainerClasses'].forEach(k=>{
        if (!(k in src)) return;
        if (!src[k] || Array.isArray(src[k]) || typeof src[k]!=='object') err('Некорректные суммы.', 'VALIDATION');
        const clean={};Object.entries(src[k]).forEach(([key,value])=>{if(!/^[A-Za-z0-9_.:-]{1,100}$/.test(key)) err('Неверный ключ.', 'VALIDATION'); if (value==='' || value===null) clean[key]=value; else {const n=amountValue(value);if(n===null) err('Некорректная сумма.', 'VALIDATION');clean[key]=n;}});
        patch[k]={...(f[k]||{}),...clean};
      });
      if ('taxRate' in src) {const n=amountValue(src.taxRate);if(n===null||n>30) err('Ставка налога от 0 до 30%.', 'VALIDATION');patch.taxRate=n;}
      ['purchases','utilities','marketing','custom','ownerOps'].forEach(k=>{
        if (!(k in src)) return;
        if (!Array.isArray(src[k]) || src[k].length>1000) err('Слишком большой список расходов.', 'VALIDATION');
        patch[k]=src[k].map(item=>{
          const amount=amountValue(item.amount);
          if (amount===null || amount<=0 || (item.date && (!validDate(item.date)||item.date.slice(0,7)!==month))) err('Проверьте сумму и дату расхода.', 'VALIDATION');
          const old=(f[k]||[]).find(x=>x.id===item.id); const rec={id:old?.id || (item.id && /^[A-Za-z0-9_-]{1,100}$/.test(item.id)?item.id:uid('f')),amount,date:item.date||month+'-01',createdBy:old?.createdBy||u.id,createdAt:old?.createdAt||nowIso(),updatedBy:item._changed?u.id:old?.updatedBy||u.id,updatedAt:item._changed?nowIso():old?.updatedAt||nowIso(),requestId:String(item.requestId||old?.requestId||'').slice(0,100)};
          if(k==='ownerOps') {if(!db.users.some(x=>x.id===item.owner&&isOwner(x))||!['in','div'].includes(item.type)) err('Неверная операция собственника.', 'VALIDATION');return {...rec,owner:item.owner,type:item.type};}
          if(!String(item.name||'').trim()) err('Укажите название расхода.', 'VALIDATION');
          if(item.payer && item.payer!=='studio' && !db.users.some(x=>x.id===item.payer&&isOwner(x))) err('Неизвестный плательщик.', 'VALIDATION');
          return {...rec,name:String(item.name).trim().slice(0,160),payer:item.payer||'studio'};
        });
      });
      db.finance[month]={...f,...patch};save();return db.finance;

    },
    /* Атомарные операции строк: параллельное добавление коллеги не перезаписывает весь список. */
    saveFinanceItem({month,kind,item,requestId,expectedUpdatedAt},u){
      ownerOnly(u);if(!['purchases','utilities','marketing','custom','ownerOps'].includes(kind)||!item) err('Неизвестный список расходов.', 'VALIDATION');
      const f=ensureFinance(month),rows=f[kind]||[];
      if(requestId&&rows.some(x=>x.requestId===requestId&&x.createdBy===u.id)) return db.finance;
      const old=item.id?rows.find(x=>x.id===item.id):null;
      if(item.id&&!old) err('Операция удалена. Обновите страницу.', 'NOT_FOUND');
      if(old&&String(old.updatedAt||'')!==String(expectedUpdatedAt||'')) err('Расход уже изменён коллегой. Обновите страницу.', 'CONFLICT');
      const id=old?.id||uid('f'),next={...item,id,_changed:true,requestId:String(requestId||old?.requestId||'').slice(0,100)};
      const items=old?rows.map(x=>x.id===id?next:x):[...rows,next];
      handlers.saveFinance({month,data:{[kind]:items}},u,null,true);
      return db.finance;
    },
    deleteFinanceItem({month,kind,id,expectedUpdatedAt},u){
      ownerOnly(u);if(!['purchases','utilities','marketing','custom','ownerOps'].includes(kind)) err('Неизвестный список расходов.', 'VALIDATION');
      const f=ensureFinance(month),rows=f[kind]||[],old=rows.find(x=>x.id===id);
      if(!old)return db.finance;
      if(String(old.updatedAt||'')!==String(expectedUpdatedAt||'')) err('Расход уже изменён коллегой. Обновите страницу.', 'CONFLICT');
      f[kind]=rows.filter(x=>x.id!==id);save();return db.finance;
    },
    saveDebt({ d }, u){
      ownerOnly(u);
      const amount=amountValue(d?.amount);
      if(!d || amount===null || amount<=0 || !validDate(d.date) || !['loan','repay'].includes(d.type) || !db.users.some(x=>x.id===d.owner&&isOwner(x))) err('Проверьте владельца, дату, сумму и операцию.', 'VALIDATION');
      const old=(db.debt||[]).find(x=>x.id===d.id);
      const rec={id:old?.id||uid('d'),owner:d.owner,date:d.date,type:d.type,amount,note:String(d.note||'').slice(0,500),createdBy:old?.createdBy||u.id,createdAt:old?.createdAt||nowIso(),updatedBy:u.id,updatedAt:nowIso()};
      db.debt=db.debt||[];upsert(db.debt,rec);save();return db.debt;
    },
    deleteDebt({ id }, u){ownerOnly(u);db.debt=(db.debt||[]).filter(x=>x.id!==id);save();return db.debt;},
    savePersonalDebt({ entry, requestId }, u){
      ownerOnly(u);
      if (!entry || !['borrow','repay'].includes(entry.type) || !validDate(entry.date) || amountValue(entry.amount)===null || amountValue(entry.amount)<=0) err('Укажите дату, сумму и операцию личного долга.', 'VALIDATION');
      const debtor=db.users.find(x=>x.id===entry.debtor&&isOwner(x)),creditor=db.users.find(x=>x.id===entry.creditor&&isOwner(x));
      if(!debtor||!creditor||debtor.id===creditor.id) err('Выберите двух разных собственников.', 'VALIDATION');
      db.personalDebt=db.personalDebt||[];
      if(requestId && db.personalDebt.some(x=>x.requestId===requestId&&x.createdBy===u.id)) return db.personalDebt;
      const old=db.personalDebt.find(x=>x.id===entry.id);
      const rec={id:old?.id||uid('pd'),type:entry.type,date:entry.date,amount:amountValue(entry.amount),debtor:debtor.id,creditor:creditor.id,note:String(entry.note||'').slice(0,500),createdBy:old?.createdBy||u.id,createdAt:old?.createdAt||nowIso(),updatedBy:u.id,updatedAt:nowIso(),requestId:String(requestId||'').slice(0,100)};
      upsert(db.personalDebt,rec);save();return db.personalDebt;
    },
    deletePersonalDebt({id},u){ownerOnly(u);db.personalDebt=(db.personalDebt||[]).filter(x=>x.id!==id);save();return db.personalDebt;},
    addTaskAttachment({taskId,file,requestId},u){
      const task=db.tasks.find(t=>t.id===taskId);
      if(!task||!Rules.canSeeTask(u,task)) err('Задача недоступна.', 'NOT_FOUND');
      if(task.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      if(!Rules.canEditTask(u,task)&&!isParticipant(u,task)) err('Нет прав добавлять файлы.');
      db.taskFiles=db.taskFiles||{};task.attachments=task.attachments||[];
      const previous=task.attachments.find(a=>a.requestId===requestId&&a.by===u.id);
      if(requestId&&previous) return {task};
      if(task.attachments.length>=8) err('Не больше 8 файлов в задаче.', 'VALIDATION');
      const spec=attachmentSpec(file);if(!spec) err('Разрешены JPEG, PNG, WebP, PDF, TXT и CSV до 1 МБ. Проверьте содержимое файла.', 'VALIDATION');
      if(task.attachments.reduce((n,a)=>n+a.size,0)+spec.size>4194304) err('Общий размер файлов задачи — до 4 МБ.', 'VALIDATION');
      const id=uid('af'),storage=opts.storeAttachment ? opts.storeAttachment(spec,id) : {data:spec.data};
      const rec={id,taskId,name:spec.name,mime:spec.mime,size:spec.size,by:u.id,at:nowIso(),requestId:String(requestId||'').slice(0,100)};
      db.taskFiles[id]={...rec,...storage};task.attachments.push(rec);save();return {task};
    },
    getTaskAttachment({taskId,id},u){
      const task=db.tasks.find(t=>t.id===taskId),file=(db.taskFiles||{})[id];
      if(!task || !Rules.canSeeTask(u,task) || !file || file.taskId!==taskId || !(task.attachments||[]).some(a=>a.id===id)) err('Файл недоступен.', 'NOT_FOUND');
      return {name:file.name,mime:file.mime,size:file.size,data:opts.readAttachment ? opts.readAttachment(file) : file.data};
    },
    deleteTaskAttachment({taskId,id},u){
      const task=db.tasks.find(t=>t.id===taskId),file=(db.taskFiles||{})[id];
      if(!task||!Rules.canSeeTask(u,task)||!file||file.taskId!==taskId) err('Файл недоступен.', 'NOT_FOUND');
      if(task.eventArchived)err('Сначала восстановите событие.','VALIDATION');
      if(!Rules.canDeleteTask(u,task)&&file.by!==u.id) err('Удалять файл может автор или руководитель.');
      task.attachments=(task.attachments||[]).filter(x=>x.id!==id);delete db.taskFiles[id];save();
      if(opts.removeAttachment) {try{opts.removeAttachment(file);}catch(e){/* Файл уже недоступен из API; очистку Диска можно повторить отдельно. */}}
      return {task};
    }

  };

  if (opts.extra) Object.assign(handlers, opts.extra({ get db(){ return db; }, save, err, pubUser, upsert, setPass, checkPass, syncReviewsCore, generateRecurring }));
  const PUBLIC = ['login','register','requestReset','confirmReset', ...(opts.publicActions||[])];
  function callSync(action, payload, token){
    if (!db || opts.reload) load();
    const validate = (v, depth=0) => {
      if (typeof v==='string' && v.length>2000000) err('Слишком длинное поле.', 'VALIDATION');
      if (Array.isArray(v) && v.length>10000) err('Слишком большой список.', 'VALIDATION');
      if (depth>30) err('Слишком сложная структура данных.', 'VALIDATION');
      if (v && typeof v==='object') Object.keys(v).forEach(k => {
        if (['__proto__','constructor','prototype'].includes(k)) err('Недопустимое поле.', 'VALIDATION');
        if ((k==='id' || /Id$/.test(k)) && typeof v[k]==='string' && !/^[A-Za-z0-9_.:@-]{0,160}$/.test(v[k])) err('Недопустимый идентификатор.', 'VALIDATION');
        validate(v[k], depth+1);
      });
    };
    validate(payload);
    if (payload && 'month' in payload && !/^\d{4}-(0[1-9]|1[0-2])$/.test(String(payload.month))) err('Неверный месяц.', 'VALIDATION');
    ['key','adminId','trainerId'].forEach(k => { if (payload && ['__proto__','constructor','prototype'].includes(payload[k])) err('Недопустимый идентификатор.', 'VALIDATION'); });
    const h = Object.prototype.hasOwnProperty.call(handlers, action) ? handlers[action] : null;
    if (!h) err('Неизвестное действие: '+action,'BAD_REQUEST');
    const u = PUBLIC.includes(action) ? null : me(token);
    return JSON.parse(JSON.stringify(h(payload||{}, u, token) ?? null));
  }
  return {
    reset(){ db = opts.seed(); save(); },
    callSync,
    async call(action, payload, token){
      if (opts.delay) await new Promise(r => setTimeout(r, opts.delay)); // имитация сети
      return callSync(action, payload, token);
    },
    /* для фоновых задач Apps Script (триггеры): прочитать данные, выполнить fn(db), сохранить */
    withDb(fn){ load(); const r = fn(db, { save, syncReviewsCore, generateRecurring, pubUser }); save(); return r; }
  };
}
/*@CORE-END*/

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 4б · СВЯЗЬ С СЕРВЕРОМ
   Что делает:   демо-сервер в браузере и Api.call — единая точка обращения к Google Apps Script.
   Можно менять: ничего; режим и адрес задаются в config.js.
   Не трогать:   Api.call.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 4б. БРАУЗЕР: хранилище, демо-сервер ---------- */
const root = document.getElementById('sp-root');
const app = document.getElementById('sp-app');
const safeLS = {
  get(k){ try { return localStorage.getItem(k); } catch(e){ return null; } },
  set(k,v){ try { localStorage.setItem(k,v); } catch(e){} },
  del(k){ try { localStorage.removeItem(k); } catch(e){} }
};
/* Хранилище вкладки: переживает перезагрузку, очищается при закрытии вкладки.
   Срок и отзыв рабочей сессии в любом случае проверяет сервер. */
const safeSS = {
  get(k){ try { return sessionStorage.getItem(k); } catch(e){ return null; } },
  set(k,v){ try { sessionStorage.setItem(k,v); } catch(e){} },
  del(k){ try { sessionStorage.removeItem(k); } catch(e){} }
};


/* Демо-сервер: данные лежат в браузере (localStorage). В рабочей версии его место занимает Apps Script */
const DEMO_KEY = 'sukha_panel_demo_v6';
const DemoServer = createServer({
  load(){ try { return JSON.parse(safeLS.get(DEMO_KEY) || 'null'); } catch(e){ return null; } },
  /* false — только если в хранилище браузера кончилось место (фото в гайде) */
  save(db){ try { localStorage.setItem(DEMO_KEY, JSON.stringify(db)); return true; } catch(e){ return !(e && (e.name==='QuotaExceededError' || e.code===22)); } },
  seed: () => buildSeed(),
  reload: true,
  delay: 60
});

/* Не сохраняем рабочий токен в localStorage. sessionStorage не продлевает
   абсолютный срок сессии (8 часов) и не отменяет её отзыв после смены пароля. */
if (CONFIG.MODE==='gas') safeLS.del('sp_token');
let sessionToken='';
const tokenStore = CONFIG.MODE==='gas' ? {get:k=>safeSS.get(k)||sessionToken,set:(k,v)=>{sessionToken=v;safeSS.set(k,v);},del:k=>{sessionToken='';safeSS.del(k);}} : safeSS;

/* --- Api: единая точка входа. Для Google Apps Script меняется только CONFIG --- */
const Api = {
  token: tokenStore.get('sp_token') || '',
  async call(action, payload){
    try {
      if (CONFIG.MODE === 'demo') return await DemoServer.call(action, payload, this.token);
      if (!CONFIG.API_URL) throw Object.assign(new Error('Не указан адрес сервера (CONFIG.API_URL).'), { code:'CONFIG' });
      const ctrl = new AbortController(); const tm = setTimeout(() => ctrl.abort(), 60000);
      // text/plain — чтобы браузер не делал предварительный CORS-запрос, Apps Script его не поддерживает
      let res;
      try { res = await fetch(CONFIG.API_URL, { method:'POST', headers:{ 'Content-Type':'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, payload, token:this.token }), signal:ctrl.signal }); } finally { clearTimeout(tm); }
      if (res.status===429) throw Object.assign(new Error('Слишком много запросов. Подождите минуту и повторите.'), { code:'LIMIT' });
      if (!res.ok) throw Object.assign(new Error(`Сервер ответил ошибкой ${res.status}. Повторите через минуту.`), { code:'HTTP' });
      const data = await res.json();
      if (!data.ok) throw Object.assign(new Error(data.error || 'Ошибка сервера.'), { code:data.code || 'SERVER' });
      return data.result;
    } catch(e){
      if (e.name==='AbortError') e.message = 'Сервер не ответил за 60 секунд. Проверьте интернет и повторите.';
      else if (e instanceof TypeError) e.message = 'Нет связи с сервером. Проверьте интернет и повторите.';
      if (e.code==='AUTH' && action!=='login' && action!=='register' && action!=='requestReset' && action!=='confirmReset'){ Auth.logout(true); }
      throw e;
    }
  }
};

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 5 · ВХОД И СОСТОЯНИЕ
   Что делает:   вход/выход и общее состояние экрана S (выбранная вкладка, дата, фильтры).
   Можно менять: вкладку по умолчанию (view:'day').
   Не трогать:   остальное.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 5. АВТОРИЗАЦИЯ ---------- */
const S = { user:null, data:null, view:'day', date:todayStr(), person:'all', level:'all', block:'all', overdueOnly:false, calMonth:todayStr().slice(0,7),
  payMonth:todayStr().slice(0,7), payoutPeriodMonth:todayStr().slice(0,7), salMonth:todayStr().slice(0,7), finMonth:todayStr().slice(0,7), salAdmin:'', revFilter:'all', guideDraft:null, guideQuery:'',
  expanded:{ ongoing:false }, modal:null, busy:false, lastBadges:new Map(), loginPick:'', authMode:'login',
  navOpen:'', /* какая группа верхней навигации раскрыта (группировка вкладок) */ salPresetKind:'staff', copyMonthFrom:'',
  inventoryQuery:'', inventoryKind:'all', contactQuery:'', /* поиск в «Важных контактах» */
  resetLogin:'', resetMsg:'', resetDemo:'' /* экран «Забыли пароль?»: логин, сообщение о доставке, код демо-режима */ }; /* salPresetKind — тип пресета ставок в «Продажах и зарплате» */

const Auth = {
  async login(login, pass){
    const r = await Api.call('login', { login, pass });
    Api.token = r.token; tokenStore.set('sp_token', r.token);
    await loadAll();
  },
  logout(expired){
    if (!expired && Api.token && CONFIG.MODE==='gas') Api.call('logout').catch(() => {});
    fieldDrafts.clear();Api.token=''; tokenStore.del('sp_token'); S.user=null; S.bootError=''; S.data=null; S.modal=null;
    render(); if (expired) toast('Сессия истекла. Войдите снова.', true);
  }
};

async function loadAll(){
  const token=Api.token;
  const d = await Api.call('bootstrap');
  if (token!==Api.token) return;
  S.data = d; S.user = d.user;
  render(); setTimeout(pushNew, 1200);
}

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 6 · ЗАДАЧИ: ВЫБОРКИ
   Что делает:   какие задачи показать на день, что считается просрочкой, порядок «сначала мои».
   Можно менять: порядок сортировки.
   Не трогать:   расчёт просрочки — от него зависят статистика и уведомления.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 6. ЗАДАЧИ ---------- */
const userById = id => S.data?.users.find(u => u.id===id);
const trainerById = id => S.data?.trainers?.find(t => t.id===id);
const nameOf = id => id==='auto' ? 'Автоматически' : (userById(id)?.name || trainerById(id)?.name || '—');
const dueDate = t => new Date(`${t.due}T${t.dueTime||'23:59'}:00`);
const isOpen = t => t.status!=='done' && t.status!=='cancel';
const isOverdue = t => isOpen(t) && new Date() > dueDate(t);
const dispStatus = t => isOverdue(t) ? 'over' : t.status;
const overdueHours = t => Math.max(0, (Date.now() - dueDate(t).getTime()) / 36e5);
const childrenOf = id => S.data.tasks.filter(c => c.parentId===id);
const hasLinks = t => !!t.id && S.data.tasks.some(c => c.parentId===t.id);
/* Свои задачи — первыми: ответственный → помощник → «Админ смены» (для админов) → остальные */
const mineRank = t => t.assignee===S.user.id ? 0 : t.helper===S.user.id ? 1 : (!t.assignee && isAdminRole(S.user) && t.level==='team') ? 2 : 3;

function visibleTasks(){
  let list = S.data.tasks.filter(t=>!t.eventArchived);
  if (S.level!=='all') list = list.filter(t => t.level===S.level);
  if (S.block!=='all') list = list.filter(t => (t.block||'—')===S.block);
  if (S.person==='me') list = list.filter(t => t.assignee===S.user.id || t.helper===S.user.id || (!t.assignee && isAdminRole(S.user) && t.level==='team'));
  else if (S.person!=='all') list = list.filter(t => t.assignee===S.person || t.helper===S.person);
  return list;
}
/* Задачи для статистики: только по людям, чью статистику роль может видеть (без ответственного — задачи «Админ смены») */
function statsTasks(){
  const roles = Rules.statsRoles(S.user);
  const pure = isPureAdmin(S.user);
  return visibleTasks().filter(t => { if (pure && t.level!=='team') return false; if (!t.assignee) return t.level==='team'; const a = userById(t.assignee); return a && rolesOf(a).some(r => roles.includes(r)); });
}
function statsPeople(){
  const roles = Rules.statsRoles(S.user);
  return S.data.users.filter(u => u.active && u.status==='active' && (isPureAdmin(S.user) ? isAdminRole(u) : rolesOf(u).some(r => roles.includes(r))));
}
function dayBuckets(date){
  const list = visibleTasks(), T = todayStr();
  const sortT = (a,b) => mineRank(a)-mineRank(b) || (a.dueTime||'').localeCompare(b.dueTime||'') || PRIO_W[b.priority]-PRIO_W[a.priority];
  /* Открытые задачи идут первыми; выполненные собраны отдельным списком внизу. */
  const recurring = list.filter(t => t.recurringId && t.due===date && isOpen(t)).sort(sortT);
  const dueToday = list.filter(t => !t.recurringId && t.due===date && isOpen(t)).sort(sortT);
  // Перенос: всё незакрытое с прошлых дней показываем на сегодняшнем чек-листе
  const carried = date===T ? list.filter(t => isOpen(t) && t.due < T).sort((a,b) => mineRank(a)-mineRank(b) || dueDate(a)-dueDate(b)) : [];
  const ongoing = list.filter(t => !t.recurringId && isOpen(t) && t.start<=date && t.due>date).sort((a,b) => mineRank(a)-mineRank(b) || a.due.localeCompare(b.due) || PRIO_W[b.priority]-PRIO_W[a.priority]);
  const completed=list.filter(t=>t.status==='done'&&(t.due===date||t.doneAt?.slice(0,10)===date)).sort(sortT);
  return { recurring, dueToday, carried, ongoing,completed };
}
function dayMetrics(date){
  const list = statsTasks().filter(t => t.due===date && t.status!=='cancel');
  const done = list.filter(t => t.status==='done').length;
  return { total:list.length, done, over:list.filter(isOverdue).length, pct: list.length ? Math.round(done*100/list.length) : null };
}
const allOverdue = () => visibleTasks().filter(isOverdue).sort((a,b) => mineRank(a)-mineRank(b) || overdueHours(b)-overdueHours(a) || PRIO_W[b.priority]-PRIO_W[a.priority]);
/* Топ-5 невыполненных: сначала самые давно просроченные, при равенстве — более приоритетные; если просроченных мало — ближайшие по сроку */
function top5(){
  const open = statsTasks().filter(isOpen);
  const over = open.filter(isOverdue).sort((a,b) => overdueHours(b)-overdueHours(a) || PRIO_W[b.priority]-PRIO_W[a.priority]);
  const rest = open.filter(t => !isOverdue(t)).sort((a,b) => dueDate(a)-dueDate(b) || PRIO_W[b.priority]-PRIO_W[a.priority]);
  return [...over, ...rest].slice(0,5);
}
function fmtOverdue(t){
  const h = overdueHours(t);
  if (h < 1) return 'просрочено < 1 ч';
  if (h < 24) return `просрочено на ${Math.floor(h)} ч`;
  const d = Math.floor(h/24); return `просрочено на ${d} ${d%10===1&&d%100!==11?'день':(d%10>=2&&d%10<=4&&(d%100<10||d%100>=20)?'дня':'дней')}`;
}

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 7 · ЭКРАНЫ
   Что делает:   вся вёрстка панели. Каждый экран — отдельная функция view…(), подписан ниже: чек-лист, график, отчёт, календарь, статистика, выплаты, отзывы, гайд, команда, зарплата, финансы.
   Можно менять: тексты, подсказки, порядок полей внутри HTML-шаблонов.
   Не трогать:   атрибуты data-act / data-id / id="…" — по ним работают кнопки (БЛОК 9).
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 7. ЭКРАНЫ ---------- */
const ICON_LOTUS = `<svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M16 6c3 4 3 10 0 15-3-5-3-11 0-15Z" fill="var(--accent)" opacity=".85"/><path d="M16 21c-4-1-8-4-9-9 4 0 8 3 9 9Z" fill="var(--accent)" opacity=".55"/><path d="M16 21c4-1 8-4 9-9-4 0-8 3-9 9Z" fill="var(--accent)" opacity=".55"/><path d="M6 24c3 1.5 6.5 2 10 2s7-.5 10-2" stroke="var(--accent)" stroke-width="1.6" stroke-linecap="round"/></svg>`;
const ICON_BELL = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`;
/* Аватар: выбранное животное или первая буква имени */
const ava = (id, sm) => { const u = userById(id) || trainerById(id); if (!u) return `<span class="ava${sm?' sm':''}" style="background:var(--st-todo-soft)">?</span>`;
  return `<span class="ava${sm?' sm':''}${u.avatar?' emo':''}" style="background:${esc(u.color||'#E2DDF2')}" title="${esc(u.fullName||u.name)}">${u.avatar ? esc(u.avatar) : esc((u.name||'?').slice(0,1))}</span>`; };
const avatarPicker = (cur, act, id) => `<div class="ava-pick" role="group" aria-label="Выбор аватара">${['', ...AVATARS].map(a => `<button type="button" class="ap${(cur||'')===a?' on':''}" data-act="${act}" data-a="${a}" ${id?`data-id="${id}"`:''} aria-label="${a?'Аватар '+a:'Буква имени'}">${a || 'Аб'}</button>`).join('')}</div>`;
const pendingUsers = () => (S.data?.users||[]).filter(u => u.status==='pending');
/* АКТИВНЫЕ СОТРУДНИКИ — единственный список для всех вкладок: при отключении (active:false)
   человек сразу пропадает из задач, графика, отчётов, статистики, зарплаты и выплат.
   Он остаётся только: во вкладке «Команда» (блок «Отключённые») и в истории — имя автора/исполнителя старой задачи. */
const activeStaff = () => (S.data?.users||[]).filter(u => u.active && u.status==='active');

function getTabsList(){
  const over = allOverdue().length; const pend = Rules.canManageTeam(S.user) ? pendingUsers().length : 0;
  return [
    ['day','Чек-лист дня', over],['events','События'], ...(isPureSmm(S.user) ? [] : [['sched','График']]),['rep','Отчёт смены'], ['cal','Календарь'], ...(isPureSmm(S.user) ? [] : [['stats','Статистика']]), ['pay','Выплаты'], ...(isPureSmm(S.user) ? [] : [['rev','Отзывы']]), ['guide','Гайд'], ['contacts','Контакты'],
    ...(Rules.canUseInventory(S.user) ? [['inventory','Расходники и товары']] : []),
    ...(Rules.canSeePayroll(S.user) ? [['sal','Продажи и зарплата'],['penalties','Неустойки']] : []),
    ...(Rules.canSeeFinance(S.user) ? [['fin','Финансы']] : []),
    ...(Rules.canManageTeam(S.user) ? [['team','Команда', pend]] : []),
    ...(canManageBirthdays(S.user) ? [['birthdays','Дни рождения'],['trainers','Тренеры'],['staffcolors','Цвета сотрудников']] : [])
  ];
}

/* ГРУППЫ ВЕРХНЕЙ НАВИГАЦИИ: вместо 11 вкладок подряд — 5 смысловых групп с выпадающими меню.
   Работа — ежедневная операционка · Показатели — как идут дела · Деньги — расчёты и бюджет ·
   База — знания студии · Команда — управление доступом.
   Можно менять: названия групп и состав (k — ключи из getTabsList). Вкладка, скрытая ролью,
   просто не попадает в группу; пустая группа не показывается. */
const NAV_GROUPS = [
  { k:'work',  label:'Работа',     tabs:['day','events','sched','rep','cal'] },
  { k:'pulse', label:'Показатели', tabs:['stats','rev'] },
  { k:'money', label:'Деньги',     tabs:['pay','sal','penalties','fin'] },
  { k:'know',  label:'База',       tabs:['guide','contacts','inventory'] },   /* знания студии + важные контакты */
  { k:'team',  label:'Команда',    tabs:['team','trainers','birthdays','staffcolors'] }
];
/* Собираем группы из видимых вкладок (используется и мобильной шторкой «Ещё») */
function getNavGroups(){
  const tabs = getTabsList();
  return NAV_GROUPS.map(g => ({ k:g.k, label:g.label, items:g.tabs.map(k => tabs.find(t => t[0]===k)).filter(Boolean) })).filter(g => g.items.length);
}
/* Стрелочка у названия группы */
const NAV_CARET = '<svg class="caret" width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1.5 3.5 5 7l3.5-3.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function navGroupsHtml(){
  return getNavGroups().map(g => {
    const active = g.items.some(t => t[0]===S.view);
    const badge = g.items.reduce((a,t) => a + (Number(t[2])||0), 0); // просрочки/заявки внутри группы — счётчик на самой группе
    return `<div class="nav-group${active?' on':''}${S.navOpen===g.k?' open':''}" data-g="${g.k}">
      <button type="button" class="tab grp" data-act="nav-group" data-g="${g.k}" aria-haspopup="true" aria-expanded="${S.navOpen===g.k?'true':'false'}">${esc(g.label)}${badge?`<span class="cnt">${badge}</span>`:''}${NAV_CARET}</button>
      <div class="nav-drop" role="group" aria-label="${esc(g.label)}">
        ${g.items.map(([k,l,c]) => `<button type="button" class="tab${S.view===k?' on':''}" role="tab" aria-selected="${S.view===k}" data-act="view" data-v="${k}">${l}${c?`<span class="cnt">${c}</span>`:''}</button>`).join('')}
      </div></div>`;
  }).join('');
}
/* Открыть/закрыть группу меню без перерисовки страницы (чтобы не терять фокус в полях) */
function setNavOpen(k){
  if (S.navOpen===k) return;
  S.navOpen = k;
  root.querySelectorAll('.nav-group').forEach(g => {
    const on = g.dataset.g===k;
    g.classList.toggle('open', on);
    const grp = g.querySelector('.grp'); if (grp) grp.setAttribute('aria-expanded', on ? 'true' : 'false');
  });
}

function updateBannersState(){
  const over = allOverdue().length;
  const pend = Rules.canManageTeam(S.user) ? pendingUsers().length : 0;
  const navScroll = root.querySelector('.tabs-scroll');
  if (!navScroll) return;

  // Баннер заявок
  let pendBanner = root.querySelector('.banner.info');
  if (pend && S.view !== 'team'){
    if (!pendBanner){
      const div = document.createElement('div');
      div.className = 'banner info';
      div.setAttribute('role', 'status');
      div.innerHTML = `<div><b>Новые заявки на доступ: ${pend}.</b> <span class="muted small">Сотрудник войдёт в панель только после вашего подтверждения.</span></div><button class="btn sm primary" data-act="view" data-v="team">Посмотреть</button>`;
      navScroll.after(div);
    }
  } else if (pendBanner){
    pendBanner.remove();
  }

  // Баннер просроченных
  let overBanner = root.querySelector('.banner[role=alert]');
  if (over && ['day','cal','stats'].includes(S.view) && !S.overdueOnly){
    if (!overBanner){
      const ref = root.querySelector('.banner.info') || navScroll;
      const div = document.createElement('div');
      div.className = 'banner';
      div.setAttribute('role', 'alert');
      div.innerHTML = `<div style="display:flex;align-items:center;gap:12px"><span class="dot"></span><div><b>Внимание: есть просроченные задачи — ${over}.</b> <span class="muted small">Невыполненное переносится на сегодня, пока его не закроют.</span></div></div><button class="btn sm" data-act="show-overdue">Показать просроченные</button>`;
      ref.after(div);
    }
  } else if (overBanner){
    overBanner.remove();
  }
}

/* Денежные поля сохраняются явно. Расчёты показывают локальный черновик;
   исходные данные и сервер меняются только после сохранения. */
const fieldDrafts=new Map();
const draftSelector='[data-pr],[data-rate],[data-paymode],[data-prate],[data-pay],[data-fot],[data-fin],[data-rate-mode],[data-rate-amt],[data-plan-bonus],#sal-plan';
const draftBar=()=>'<div class="note"><span id="draft-status">Изменения полей сохраняются кнопкой.</span> <button type="button" class="btn primary" data-act="save-fields">Сохранить изменения</button> <button type="button" class="btn" data-act="discard-fields">Отменить изменения</button></div>';
function draftField(r){
  const id=[r.id,...Object.entries(r.dataset).flat()].join('|');
  fieldDrafts.set(id,{data:{...r.dataset},id:r.id,value:r.value,month:S.salMonth,financeMonth:S.finMonth,admin:S.salAdmin});
  const status=document.getElementById('draft-status');if(status)status.textContent='Предварительный расчёт · есть несохранённые изменения';
  refreshDraftPreview();
}
function projectFieldDrafts(base,drafts=fieldDrafts.values()){
  const data={...base};
  /* Копируем только изменяемую ветку, не дублируя все задачи/транзакции при каждом вводе. */
  const set=(path,value)=>{if(path.some(k=>['__proto__','constructor','prototype'].includes(k)))return;let node=data;path.slice(0,-1).forEach(k=>{node[k]={...(node[k]||{})};node=node[k];});node[path[path.length-1]]=value;};
  for(const d of drafts){const r=d.data,v=d.value,n=v===''?'':Number(v);if(v!==''&&!Number.isFinite(n)&&!r.paymode&&!r.rateMode&&!(r.prate&&r.f==='mode'))continue;
    if(r.pr)set(['payroll',d.month,d.admin,...r.pr.split('.')],n);
    else if(r.rate)set(['settings','shiftRates',r.rate],Number(n)||0);
    else if(r.paymode||r.rateAmt||r.rateMode){const id=r.paymode||r.id,kind=r.paymode?'staff':r.rateAmt||r.rateMode,cur=data.rates?.[kind]?.[id]||{};
      if(r.paymode||r.rateMode){set(['rates',kind,id,'mode'],v);if(kind==='staff'&&v==='shift'&&cur.mode!=='shift'&&isOwner(S.user)){set(['rates',kind,id,'amount'],Number(data.settings?.shiftRates?.std??DEFAULT_RATES.std));set(['rates',kind,id,'shiftRateExplicit'],true);}}
      else {set(['rates',kind,id,'amount'],Number(n)||0);if(kind==='staff')set(['rates',kind,id,'shiftRateExplicit'],true);}
    }
    else if(r.prate)set(['rates',PAY_KINDS[r.prate].rates,r.id,r.f],r.f==='mode'?v:Number(n)||0);
    else if(r.pay)set(['pay',d.month,r.pay,r.f],n);
    else if(r.fot){if(r.fot.startsWith('adm:'))set(['payroll',d.financeMonth,r.fot.slice(4),'manual'],n);else set(['pay',d.financeMonth,r.fot,'manual'],n);}
    else if(r.fin)set(['finance',d.financeMonth,...r.fin.split('.')],Number(n)||0);
    else if(r.planBonus)set(['kpiPlanBonuses',d.month],Number(n)||0);
    else if(d.id==='sal-plan')set(['plans',d.month],Number(n)||0);
  }
  return data;
}
function draftNodeKey(node){
  if(node.nodeType!==1)return '';
  if(node.id)return 'id:'+node.id;if(node.dataset.previewKey)return 'row:'+node.dataset.previewKey;
  if(node.matches(draftSelector))return 'field:'+JSON.stringify(node.dataset);
  if(node.classList.contains('card')){const heading=node.querySelector(':scope > .card-h > h3, :scope > h3');if(heading)return 'card:'+heading.textContent;}
  return '';
}
/* Обновляем расчётные узлы, сохраняя настоящие input и их курсор.
   Полная перерисовка при наборе числа сбрасывала бы фокус/незавершённую дробь. */
function patchDraftDOM(current,next){
  if(current.nodeType!==next.nodeType||current.nodeName!==next.nodeName){current.replaceWith(next.cloneNode(true));return;}
  if(current.nodeType!==1){if(current.nodeValue!==next.nodeValue)current.nodeValue=next.nodeValue;return;}
  if(current.id==='csv-preview-area')return;
  const control=/^(INPUT|SELECT|TEXTAREA)$/.test(current.tagName);
  for(const attr of [...current.attributes])if(!next.hasAttribute(attr.name)&&!['value','checked','selected'].includes(attr.name))current.removeAttribute(attr.name);
  for(const attr of [...next.attributes])if(!['value','checked','selected'].includes(attr.name)&&current.getAttribute(attr.name)!==attr.value)current.setAttribute(attr.name,attr.value);
  if(control){
    const key=[current.id,...Object.entries(current.dataset).flat()].join('|');
    if(current.matches(draftSelector)&&document.activeElement!==current&&!fieldDrafts.has(key)){
      current.value=next.value;if(current.type==='radio'||current.type==='checkbox')current.checked=next.checked;
    }
    return;
  }
  const old=[...current.childNodes],used=new Set();let index=0;
  for(const fresh of [...next.childNodes]){
    const key=draftNodeKey(fresh);let match=key?old.find(n=>!used.has(n)&&draftNodeKey(n)===key):old[index];
    if(!key&&(used.has(match)||draftNodeKey(match||fresh)||match?.nodeName!==fresh.nodeName))match=null;
    if(match){used.add(match);if(current.childNodes[index]!==match)current.insertBefore(match,current.childNodes[index]||null);patchDraftDOM(match,fresh);}
    else current.insertBefore(fresh.cloneNode(true),current.childNodes[index]||null);
    index++;
  }
  while(current.childNodes.length>index)current.lastChild.remove();
}
function refreshDraftPreview(){
  const target=document.getElementById('draft-preview');if(!target||!['fin','sal'].includes(S.view))return;
  const saved=S.data;let html;
  try{S.data=projectFieldDrafts(saved);html=S.view==='fin'?viewFin():viewSal();}finally{S.data=saved;}
  const next=document.createElement('div');next.id='draft-preview';next.innerHTML=html;patchDraftDOM(target,next);
}
async function saveFieldDraft(d){
  const r=d.data,v=d.value,number=v===''?'':Number(v);
  const payroll=(month,id,record)=>{S.data.payroll={...S.data.payroll,[month]:{...S.data.payroll?.[month],[id]:record}};};
  if(r.pr){const [group,key]=r.pr.split('.');payroll(d.month,d.admin,await Api.call('savePayroll',{month:d.month,adminId:d.admin,data:key?{[group]:{[key]:number}}:{[group]:number}}));}
  else if(r.rate)S.data.settings=await Api.call('saveRates',{rates:{[r.rate]:v}});
  else if(r.paymode||r.rateAmt||r.rateMode){const id=r.paymode||r.id,kind=r.paymode?'staff':r.rateAmt||r.rateMode;const cur=S.data.rates?.[kind]?.[id]||{};S.data.rates=await Api.call('saveRate',{kind,id,rate:{...cur,...(r.paymode||r.rateMode?{mode:v,...(kind==='staff'&&v==='shift'&&cur.mode!=='shift'?{amount:Number(S.data.settings?.shiftRates?.std??DEFAULT_RATES.std),shiftRateExplicit:true}:{})}:{amount:v,shiftRateExplicit:kind==='staff'})}});}
  else if(r.prate){const kind=PAY_KINDS[r.prate].rates;const cur=S.data.rates?.[kind]?.[r.id]||{};S.data.rates=await Api.call('saveRate',{kind,id:r.id,rate:{...cur,[r.f]:v}});}
  else if(r.pay)S.data.pay=await Api.call('savePay',{month:d.month,key:r.pay,data:{[r.f]:v}});
  else if(r.fot){if(r.fot.startsWith('adm:'))payroll(d.financeMonth,r.fot.slice(4),await Api.call('savePayroll',{month:d.financeMonth,adminId:r.fot.slice(4),data:{manual:number}}));else S.data.pay=await Api.call('savePay',{month:d.financeMonth,key:r.fot,data:{manual:v}});}
  else if(r.fin){const [group,key]=r.fin.split('.');S.data.finance=await Api.call('saveFinance',{month:d.financeMonth,data:key?{[group]:{[key]:number||0}}:{[group]:number||0}});}
  else if(r.planBonus)S.data.kpiPlanBonuses=await Api.call('saveKpiPlanBonus',{month:d.month,amount:number||0});
  else if(d.id==='sal-plan')S.data.plans=await Api.call('savePlan',{month:d.month,amount:number||0});
}
function switchTab(targetView){
  if(fieldDrafts.size){toast('Сначала сохраните или отмените изменения полей.',true);return;}
  const tabs = getTabsList();
  if (!tabs.some(t => t[0] === targetView)) targetView = 'day';
  
  const mainEl = root.querySelector('main');
  const tabsNav = root.querySelector('.tabs');
  
  // Быстрое переключение без пересоздания DOM шапки и навигации
  if (S.user && mainEl && tabsNav && !S.modal){
    S.view = targetView;
    S.overdueOnly = false;
    
    // Закрываем шторку "Ещё" если была открыта
    const overlay = root.querySelector('.sheet-o');
    if (overlay) overlay.remove();

    // Верхние вкладки (группы): подсвечиваем пункт по data-v и группу, где он лежит
    tabsNav.querySelectorAll('.tab[data-v]').forEach(b => {
      const active = b.dataset.v === S.view;
      b.classList.toggle('on', active);
      b.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    tabsNav.querySelectorAll('.nav-group').forEach(g => {
      const active = [...g.querySelectorAll('.tab[data-v]')].some(b => b.dataset.v === S.view);
      g.classList.toggle('on', active);
      const grp = g.querySelector('.grp'); if (grp) grp.setAttribute('aria-expanded', active ? 'true' : 'false');
    });
    setNavOpen(''); // закрыть раскрытое меню при переходе

    // Нижняя мобильная навигация
    const bnav = root.querySelector('.bnav');
    if (bnav){
      const mainKeys = ['day','sched','rep'];
      bnav.querySelectorAll('.bn[data-act="view"]').forEach(b => {
        b.classList.toggle('on', b.dataset.v === S.view);
      });
      const moreBtn = bnav.querySelector('.bn[data-act="more"]');
      if (moreBtn){
        moreBtn.classList.toggle('on', !mainKeys.includes(S.view));
      }
    }

    updateBannersState();

    const views = { day:viewDay,events:viewEvents, sched:viewSched, rep:viewRep, cal:viewCal, stats:viewStats, pay:viewPay, rev:viewRev, guide:viewGuide, inventory:viewInventory, contacts:viewContacts, team:viewTeam, sal:viewSal, penalties:()=>`<div class="toolbar"><label>Месяц<input class="input" type="month" id="f-salmonth" value="${S.salMonth}"></label></div>`+penaltiesJournal(S.salMonth),fin:viewFin, birthdays:viewBirthdays,trainers:viewTrainers,staffcolors:viewStaffColors };
    if (views[S.view]) {
      mainEl.innerHTML = (S.view==='sal'||S.view==='fin'?draftBar()+'<div id="draft-preview">'+views[S.view]()+'</div>':views[S.view]());
    }
    hydratePrivatePhotos();
  root.querySelectorAll('input[type=range].rng').forEach(paintRange);
    if (S.view === 'fin') bindCsvImport();
    /* Синхронизируем кеш отрисовки: иначе ближайшая плановая перерисовка (раз в минуту)
       заново перестроила бы всю страницу и «моргнула» после каждого переключения вкладки */
    S._lastHtml = buildAppHtml();
    window.scrollTo({ top: 0, behavior: 'instant' });
    return;
  }

  S.view = targetView;
  S.overdueOnly = false;
  S.modal = null;
  render();
  window.scrollTo({ top: 0 });
}

/* Полный HTML приложения из текущего состояния — чистая функция, DOM не трогает.
   Нужна, чтобы сравнивать: если ничего не изменилось, перерисовку пропускаем (не моргает). */
function buildAppHtml(){
  const over = allOverdue().length; const pend = Rules.canManageTeam(S.user) ? pendingUsers().length : 0;
  const tabs = getTabsList();
  if (!tabs.some(t => t[0]===S.view)) S.view = 'day';
  const views = { day:viewDay,events:viewEvents, sched:viewSched, rep:viewRep, cal:viewCal, stats:viewStats, pay:viewPay, rev:viewRev, guide:viewGuide, inventory:viewInventory, contacts:viewContacts, team:viewTeam, sal:viewSal, penalties:()=>`<div class="toolbar"><label>Месяц<input class="input" type="month" id="f-salmonth" value="${S.salMonth}"></label></div>`+penaltiesJournal(S.salMonth),fin:viewFin, birthdays:viewBirthdays,trainers:viewTrainers,staffcolors:viewStaffColors };
  const unread = unreadCount();
  return `
    <header class="top">
      <div class="brand"><div class="mark">${ICON_LOTUS}</div><div><div class="brand-name">Sukha Prana</div><div class="brand-sub">Панель команды студии</div></div></div>
      <div class="who">
        ${CONFIG.MODE==='demo' ? `<span class="demo-pill">Прототип · демо-данные <button class="btn ghost sm" data-act="reset-demo" style="min-height:0;padding:2px 8px">сбросить</button></span>` : ''}
        <button class="iconbtn bell" data-act="ntf" aria-label="Уведомления: ${unread} новых" title="Уведомления">${ICON_BELL}${unread?`<span class="cnt">${unread}</span>`:''}</button>
        <button class="me-btn" data-act="notifyset" title="Мои уведомления и установка на телефон">${ava(S.user.id)}<span class="me-t"><span style="font-weight:600;line-height:1.1;display:block">${esc(S.user.name)}</span><span class="small muted">${rolesOf(S.user).map(r => ROLES[r]).join(' + ')}</span></span></button>
        <button class="btn sm" data-act="logout">Выйти</button>
      </div>
    </header>
    <nav class="tabs-scroll" aria-label="Разделы"><div class="tabs nav-groups" role="tablist">${navGroupsHtml()}</div></nav>
    ${S.data.build > BUILD ? `<div class="banner upd" role="status"><div><b>Доступна новая версия панели (на сервере v${S.data.build}, у вас v${BUILD}).</b> <span class="muted small">Нажмите «Обновить» — или замените файлы на хостинге, если кнопка не помогает.</span></div><button class="btn sm primary" data-act="upd-reload">Обновить</button></div>` : ''}
    ${(!Number.isInteger(S.data.build)) ? '<div class="banner upd" role="status">Сервер не сообщил версию. Проверьте API_URL и публикацию Code.gs; доступность новых разделов определяется возможностями сервера.</div>' : ''}
    ${(Number.isInteger(S.data.build) && S.data.build < CORE_BUILD) ? `<div class="banner upd" role="status"><div><b>Сервер панели старее приложения: новых функций не будет — на сервере ${S.data.build ? 'v' + S.data.build : 'версия не сообщается'}, панель ждёт v${BUILD}.</b> <span class="muted small">Проверка: откройте в браузере адрес из config.js (API_URL) — должно быть «сборка ${BUILD}». Если ответ старый: Apps Script → «Развернуть → Управление развертываниями → Изменить → Версия: Новая версия → Развернуть».</span></div></div>` : ''}
    ${pend && S.view!=='team' ? `<div class="banner info" role="status"><div><b>Новые заявки на доступ: ${pend}.</b> <span class="muted small">Сотрудник войдёт в панель только после вашего подтверждения.</span></div><button class="btn sm primary" data-act="view" data-v="team">Посмотреть</button></div>` : ''}
    ${over && ['day','cal','stats'].includes(S.view) && !S.overdueOnly ? `<div class="banner" role="alert"><div style="display:flex;align-items:center;gap:12px"><span class="dot"></span><div><b>Внимание: есть просроченные задачи — ${over}.</b> <span class="muted small">Невыполненное переносится на сегодня, пока его не закроют.</span></div></div><button class="btn sm" data-act="show-overdue">Показать просроченные</button></div>` : ''}
    <main>${S.view==='sal'||S.view==='fin'?draftBar()+'<div id="draft-preview">'+views[S.view]()+'</div>':views[S.view]()}</main>
    ${bottomNav(tabs)}
    ${S.modal ? (S.modal.type==='more' ? moreSheet() : renderModal()) : ''}`;
}

function render(){
  if(fieldDrafts.size&&S.user)return;
  if (!S.user && S.bootError && Api.token){ S._lastHtml = ''; root.innerHTML = `<div class="login"><div class="card" style="max-width:420px;margin:60px auto;text-align:center"><h3>Нет связи с сервером</h3>
    <p class="muted">${esc(S.bootError)}</p><div class="toolbar" style="justify-content:center"><button class="btn primary" data-act="boot-retry">Повторить</button><button class="btn ghost" data-act="logout">Войти заново</button></div></div></div>`; return; }
  if (!S.user){ S._lastHtml = ''; root.innerHTML = viewLogin(); return; }
  const html = buildAppHtml();
  /* Анти-моргание: если содержимое не изменилось, DOM не перестраиваем —
     не сбрасываются раскрытые списки, выделение текста и положение страницы */
  if (html === S._lastHtml) return;
  S._lastHtml = html;
  const keep = [...root.querySelectorAll('.push, .toast')];   // живые всплывающие уведомления переживают перерисовку
  const scY = window.scrollY;
  root.innerHTML = html;
  keep.forEach(el => root.appendChild(el));
  if (scY > 0) window.scrollTo(0, Math.min(scY, document.body?.scrollHeight || 1e9));
  hydratePrivatePhotos();
  root.querySelectorAll('input[type=range].rng').forEach(paintRange);
  if (S.view === 'fin') bindCsvImport();
}

/* Не сохраняем приватные фото в localStorage, service worker или публичном Диске. */
function hydratePrivatePhotos(){
  const token=Api.token;
  const images=[...root.querySelectorAll('img[data-private-photo]')];
  let cursor=0;
  const worker=async()=>{
    while(cursor<images.length){
      const img=images[cursor++];
      try {
        const r=await Api.call('getPrivatePhoto',{id:img.dataset.privatePhoto});
        if (Api.token!==token || !S.user) return;
        if (img.isConnected && safeImg(r.photo)) { img.src=r.photo; delete img.dataset.privatePhoto; }
      } catch(e) { if (img.isConnected) img.alt='Фото недоступно. Обновите панель.'; }
    }
  };
  for(let i=0;i<Math.min(3,images.length);i++) worker();
}

/* --- Вход и регистрация --- */
function viewLogin(){
  const brand = `<div class="brand" style="justify-content:center"><div class="mark">${ICON_LOTUS}</div><div><div class="brand-name">Sukha Prana</div><div class="brand-sub">Панель команды · только для сотрудников</div></div></div>`;
  const foot = `<div class="small muted" style="text-align:center;opacity:.75">Сборка ${BUILD_NAME}${CONFIG.MODE==='demo'?' · демо-режим':''}</div>`;
  /* --- Восстановление пароля, шаг 1: куда отправить код --- */
  if (S.authMode==='forgot') return `<div class="login">${brand}
    <form class="card" id="forgot-form" autocomplete="on" novalidate>
      <h2 style="font-size:28px">Забыли пароль?</h2>
      <p class="small muted">Введите логин, почту или телефон — отправим код восстановления в Telegram (если привязан) или на почту. Код действует 15 минут.</p>
      <div class="field"><label for="fg-login">Логин, почта или телефон</label><input class="input" id="fg-login" autocomplete="username" required value="${esc(S.resetLogin)}"></div>
      <div id="fg-err" class="small" style="color:var(--st-over);min-height:1em" role="alert"></div>
      <button class="btn primary" type="submit" id="fg-btn">Отправить код</button>
      <button class="btn ghost" type="button" data-act="auth-mode" data-m="login">← Ко входу</button>
    </form>${foot}</div>`;
  /* --- Восстановление пароля, шаг 2: код + новый пароль --- */
  if (S.authMode==='forgot2') return `<div class="login">${brand}
    <form class="card" id="forgot2-form" autocomplete="on" novalidate>
      <h2 style="font-size:28px">Новый пароль</h2>
      ${S.resetDemo ? `<div class="note" style="margin-bottom:10px"><b>Демо-режим: код ${esc(S.resetDemo)}.</b> <span class="small muted">В рабочей версии код приходит в Telegram или на почту и на экране не показывается.</span></div>` : ''}
      ${S.resetMsg ? `<p class="small muted">${esc(S.resetMsg)}</p>` : ''}
      <div class="field"><label for="fg2-login">Логин, почта или телефон</label><input class="input" id="fg2-login" autocomplete="username" required value="${esc(S.resetLogin)}"></div>
      <div class="grid2">
        <div class="field"><label for="fg2-code">Код из сообщения</label><input class="input" id="fg2-code" inputmode="numeric" pattern="[0-9]*" maxlength="6" required placeholder="6 цифр" autocomplete="one-time-code"></div>
        <div class="field"><label for="fg2-p1">Новый пароль</label><input class="input" id="fg2-p1" type="password" autocomplete="new-password" minlength="12" required></div></div>
      <div id="fg2-err" class="small" style="color:var(--st-over);min-height:1em" role="alert"></div>
      <button class="btn primary" type="submit" id="fg2-btn">Сменить пароль</button>
      <button class="btn ghost" type="button" data-act="auth-mode" data-m="forgot">← Отправить код заново</button>
    </form>${foot}</div>`;
  if (S.authMode==='done') return `<div class="login">${brand}<div class="card"><h2 style="font-size:28px">Заявка отправлена</h2>
    <p>Владелец получил уведомление. Как только он подтвердит доступ, войдите с вашей почтой или телефоном и паролем.</p>
    <button class="btn primary" data-act="auth-mode" data-m="login">Ко входу</button></div></div>`;
  if (S.authMode==='register') return `<div class="login wide">${brand}
    <form class="card" id="reg-form" autocomplete="on" novalidate>
      <h2 style="font-size:28px">Регистрация</h2>
      <p class="small muted">Доступ откроется после подтверждения владельцем студии.</p>
      <div class="field"><label for="rg-fio">ФИО</label><input class="input" id="rg-fio" autocomplete="name" placeholder="Фамилия Имя Отчество" required></div>
      <div class="field"><span class="small muted" style="font-weight:600">Роль</span><div class="chips" id="rg-role">
        ${Object.entries(ROLES).map(([k,v],i) => `<label class="chip${(S.regRole||'admin')===k?' on':''}"><input type="radio" name="rg-role" value="${k}"${(S.regRole||'admin')===k?' checked':''} hidden>${v}</label>`).join('')}</div></div>
      <div class="grid2"><div class="field"><label for="rg-phone">Телефон</label><input class="input" id="rg-phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="+7 900 123-45-67" required></div>
      <div class="field"><label for="rg-mail">Почта</label><input class="input" id="rg-mail" type="email" autocomplete="email" placeholder="name@mail.ru" required></div>
      <div class="field"><label for="rg-p1">Пароль</label><input class="input" id="rg-p1" type="password" autocomplete="new-password" minlength="12" required></div>
      <div class="field"><label for="rg-p2">Пароль ещё раз</label><input class="input" id="rg-p2" type="password" autocomplete="new-password" minlength="12" required></div></div>
      <label class="small" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="rg-agree" required style="margin-top:3px;accent-color:var(--accent)">Согласен(на) на обработку персональных данных для работы в панели студии</label>
      <div id="rg-err" class="small" style="color:var(--st-over);min-height:1em" role="alert"></div>
      <button class="btn primary" type="submit" id="rg-btn">Отправить заявку</button>
      <button class="btn ghost" type="button" data-act="auth-mode" data-m="login">У меня уже есть доступ — войти</button>
    </form></div>`;
  const demo = CONFIG.MODE==='demo' ? `
    <div class="note"><div style="font-weight:600;color:var(--ink);margin-bottom:6px">Демо-входы (пароль 1234)</div>
      <div class="chips">${[['vlad','Владислав · владелец'],['katya','Катя · владелец'],['oleg','Олег · управляющий'],['varvara','Варвара · админ'],['milana','Милана · админ']]
        .map(([l,t]) => `<button type="button" class="chip${S.loginPick===l?' on':''}" data-act="pick-login" data-l="${l}">${t}</button>`).join('')}</div></div>` : '';
  return `<div class="login">${brand}
    <form class="card" id="login-form" autocomplete="on">
      <h2 style="font-size:28px">Вход</h2>
      <div class="field"><label for="lg-login">Почта, телефон или логин</label><input class="input" id="lg-login" name="username" autocomplete="username" required value="${esc(S.loginPick)}"></div>
      <div class="field"><label for="lg-pass">Пароль</label><input class="input" id="lg-pass" name="password" type="password" autocomplete="current-password" required value="${S.loginPick?'1234':''}"></div>
      <div id="lg-err" class="small" style="color:var(--st-over);min-height:1em" role="alert"></div>
      <button class="btn primary" type="submit" id="lg-btn">Войти</button>
      <p class="small muted">Вход сохраняется при обновлении этой вкладки до 8 часов. Для быстрого входа после закрытия используйте автозаполнение менеджера паролей телефона — с Face ID или отпечатком, если устройство это поддерживает.</p>
      <button class="btn ghost" type="button" data-act="auth-mode" data-m="forgot">Забыли пароль?</button>
      <button class="btn ghost" type="button" data-act="auth-mode" data-m="register">Нет доступа? Зарегистрироваться</button>
      ${demo}
    </form>${foot}</div>`;
}

/* --- Чек-лист дня --- */
const sel = (id, label, inner) => `<select class="input pill" id="${id}" aria-label="${label}">${inner}</select>`;
function filtersHtml(forStats){
  if (isPureSmm(S.user)) return '';
  const people = forStats ? statsPeople() : S.data.users.filter(u => u.active && u.status==='active');
  const levels = Rules.levelsFor(S.user);
  const blocks = [...new Set(S.data.tasks.map(t => t.block || '—'))].filter(b => b!=='Регулярно').sort((a,b) => a.localeCompare(b,'ru'));
  return `
    ${sel('f-person','Чьи задачи', `<option value="all"${S.person==='all'?' selected':''}>Все задачи</option><option value="me"${S.person==='me'?' selected':''}>Мои</option>
      ${people.filter(u=>u.id!==S.user.id).map(u => `<option value="${u.id}"${S.person===u.id?' selected':''}>${esc(u.name)}</option>`).join('')}`)}
    ${levels.length>1 ? sel('f-level','Раздел', `<option value="all">Все разделы</option>${levels.map(l => `<option value="${l}"${S.level===l?' selected':''}>${LEVELS[l]}</option>`).join('')}`) : ''}
    ${!forStats ? sel('f-block','Блок', `<option value="all">Все блоки</option><option value="Регулярно"${S.block==='Регулярно'?' selected':''}>Регулярно</option>${blocks.map(b => `<option value="${esc(b)}"${S.block===b?' selected':''}>${esc(b)}</option>`).join('')}`) : ''}`;
}

function tasksInRange(from,to){return visibleTasks().filter(t=>t.status!=='cancel'&&((t.due>=from&&t.due<=to)||(t.start&&t.start<=to&&t.due>=from)||(t.status==='done'&&t.doneAt?.slice(0,10)>=from&&t.doneAt?.slice(0,10)<=to))).sort((a,b)=>Number(a.status==='done')-Number(b.status==='done')||a.due.localeCompare(b.due)||mineRank(a)-mineRank(b));}
function periodPicker(){return `<div class="toolbar period-picker"><label>Начало периода<input class="input" type="date" id="period-from" value="${S.periodFrom||S.date}"></label><label>Конец периода<input class="input" type="date" id="period-to" value="${S.periodTo||S.date}"></label><button class="btn" data-act="period-apply">Показать период</button><button class="btn" data-act="period-week">Неделя</button>${S.periodFrom?'<button class="btn ghost" data-act="period-clear">Один день</button>':''}</div>`;}
function viewDay(){
  if(S.periodFrom&&S.periodTo){const list=tasksInRange(S.periodFrom,S.periodTo);return `<h2>Задачи за период</h2>${periodPicker()}<div class="toolbar">${filtersHtml()}</div><p>${fmtDay(S.periodFrom)} — ${fmtDay(S.periodTo)} · задач ${list.length}</p><div class="list">${list.map(taskCard).join('')||'<p class="empty">Задач в этом периоде нет.</p>'}</div>`;}
  const T = todayStr();
  const d = parseYmd(S.date);
  const isToday = S.date===T;
  const canTpl = Rules.canEditTemplates(S.user);
  const head = `
    <div class="toolbar" style="margin-bottom:14px">
      <div class="datebox">
        <button class="iconbtn" data-act="day-shift" data-n="-1" aria-label="Предыдущий день">‹</button>
        <input type="date" id="f-date" value="${S.date}" aria-label="Дата">
        <button class="iconbtn" data-act="day-shift" data-n="1" aria-label="Следующий день">›</button>
      </div>
      ${!isToday ? `<button class="btn sm" data-act="go-today">Сегодня</button>` : ''}
      ${filtersHtml()}
      <span class="spacer"></span>
      <button class="btn" data-act="export" data-kind="day">Выгрузить отчёт</button>
      ${canTpl ? '<button class="btn" data-act="tpls">Регулярные дела</button>' : ''}
      <button class="btn primary" data-act="new-task">+ Задача</button>
    </div>${periodPicker()}`;
  if (S.overdueOnly){
    const list = allOverdue();
    return head + `<div class="layout"><div class="section">
      <div class="daytitle"><h2>Просроченные задачи</h2><span class="muted">${list.length}</span><button class="btn ghost sm" data-act="hide-overdue">← к чек-листу</button></div>
      <div class="list">${list.length ? list.map(taskCard).join('') : `<div class="empty">Просроченных задач нет.</div>`}</div></div>${sideSummary()}</div>`;
  }
  const b = dayBuckets(S.date);
  const sec = (key, title, list, hint, collapsible, extra) => {
    if (!list.length) return '';
    const collapsed = collapsible && !S.expanded[key];
    return `<div class="section"><div class="sec-h"><span class="eyebrow">${title}</span><span class="muted small num">${list.length}</span><span class="line"></span>
      ${extra||''}${collapsible ? `<button data-act="toggle-sec" data-k="${key}">${collapsed?'Показать':'Скрыть'}</button>` : ''}</div>
      ${hint && !collapsed ? `<p class="small muted">${hint}</p>` : ''}
      ${collapsed ? '' : `<div class="list">${list.map(taskCard).join('')}</div>`}</div>`;
  };
  const anyOpen = b.recurring.length + b.dueToday.length + b.carried.length + b.ongoing.length;
  const any = anyOpen + b.completed.length;
  // Сначала — задачи текущего пользователя (ответственный или помощник; для админа — ещё «Админ смены»), потом все остальные
  const isMine = t => mineRank(t) < 3;
  const mine = [...b.carried, ...b.recurring, ...b.dueToday, ...b.ongoing].filter(isMine).sort((a,c) => mineRank(a)-mineRank(c) || dueDate(a)-dueDate(c) || PRIO_W[c.priority]-PRIO_W[a.priority]);
  const rest = k => b[k].filter(t => !isMine(t));
  const mineTitle = isAdminRole(S.user) ? 'Ваши задачи и задачи смены' : 'Ваши задачи';
  return head + `<div class="layout"><div class="section" style="gap:16px">
    <div class="daytitle"><h2>${isToday?'Сегодня, ':''}${fmtDay(S.date)}</h2><span class="muted">${DOW_FULL[d.getDay()]}</span></div>
    ${mine.length ? `<div class="section mine-sec"><div class="sec-h"><span class="eyebrow">${mineTitle}</span><span class="muted small num">${mine.length}</span><span class="line"></span>${canTpl && mine.some(t=>t.recurringId) ? '<button data-act="tpls">Регулярные</button>' : ''}</div>
      <div class="list">${mine.map(taskCard).join('')}</div></div>` : (anyOpen ? `<div class="note">На вас задач на этот день нет.</div>` : '')}
    ${anyOpen - mine.length > 0 ? `<div class="others-div"><span>Остальные задачи команды</span></div>` : ''}
    ${sec('carried','Перенесено с прошлых дней', rest('carried'), 'Не закрыты в срок. Остаются здесь, пока их не выполнят или не отменят.')}
    ${sec('recurring','Регулярные дела', rest('recurring'), '', false, canTpl ? '<button data-act="tpls">Настроить</button>' : '')}
    ${sec('due','Срок — в этот день', rest('dueToday'))}
    ${sec('ongoing','Идут по плану', rest('ongoing'), 'Задачи, у которых срок позже.', true)}
    ${sec('completed','Выполнено за день',b.completed,'',false)}
    ${any ? '' : `<div class="empty">На ${fmtDay(S.date)} задач нет. <button class="btn ghost sm" data-act="new-task">Добавить задачу</button></div>`}
  </div>${sideSummary()}</div>`;
}
/* Сначала свои задачи, затем — с подписью — все остальные */
function listWithDivider(list){
  const i = list.findIndex(t => mineRank(t)===3);
  if (i<=0) return list.map(taskCard).join('');
  return list.slice(0,i).map(taskCard).join('') + `<div class="others-div"><span>Остальные задачи</span></div>` + list.slice(i).map(taskCard).join('');
}

/* Отметка о переносе задачи */
function movedTag(t){
  const m = t.moves; const first = m[0], last = m[m.length-1];
  const tip = m.map(x => `${fmtDayShort(x.from)} → ${fmtDayShort(x.to)} · ${nameOf(x.by)}${x.reason?` · ${x.reason}`:''}`).join('\n');
  return `<span class="tag moved" title="${esc(tip)}">↷ перенесено${m.length>1?` ${m.length}×`:''} с ${fmtDayShort(first.from)}${last.by?` · ${esc(nameOf(last.by))}`:''}</span>`;
}
/* Задача с пунктами: каждый пункт выполняется независимо — свой ползунок или галочка; общий прогресс = среднее */
function checklistBlock(t, inModal){
  const items = t.checklist; const n = items.length; const done = items.filter(x => x.done).length; const p = checklistProgress(items);
  const open = inModal || (S.clOpen||{})[t.id]; const col = p>=100 ? 'var(--st-done)' : isOverdue(t) ? 'var(--st-over)' : 'var(--accent)';
  return `<div class="cl">
    <div class="linkbar"><div class="lb-track"><span style="width:${p}%;background:${col}"></span></div><span class="small num"><b>${p}%</b> · готово пунктов ${done} из ${n}</span></div>
    <details class="cl-d"${open?' open':''} data-cl-open="${t.id}"><summary>Пункты задачи — отмечайте в любом порядке</summary>
      <ul class="cl-items">${items.map(it => { const ip = itemP(it); return `<li class="${it.done?'ok':''}">
        <label><input type="checkbox" data-cli="${t.id}" data-item="${esc(it.id)}"${it.done?' checked':''}><span>${esc(it.text)}</span></label>
        <div class="cl-p"><input type="range" class="rng sm" min="0" max="100" step="10" value="${ip}" data-clp="${t.id}" data-item="${esc(it.id)}" aria-label="Выполнение пункта «${esc(it.text)}»"><output class="num small" id="clp-${esc(it.id)}${inModal?'-m':''}">${ip}%</output></div>
        ${ip>0 && it.by ? `<span class="small muted cl-who">${esc(nameOf(it.by))}, ${fmtDT(it.at)}</span>` : ''}</li>`; }).join('')}</ul></details></div>`;
}
function paintRange(r){
  const max = Number(r.max)||100, v = Number(r.value); const pct = Math.round(v*100/max);
  r.style.setProperty('--p', pct+'%');
  r.style.setProperty('--c', pct>=100 ? 'var(--st-done)' : r.dataset.over==='1' ? 'var(--st-over)' : 'var(--accent)');
}
function linkBar(t, compact){
  const kids = childrenOf(t.id).filter(c => c.status!=='cancel'); const done = kids.filter(c => c.status==='done').length;
  const p = kids.length ? Math.round(done*100/kids.length) : (t.progress||0);
  const col = p>=100 ? 'var(--st-done)' : isOverdue(t) ? 'var(--st-over)' : 'var(--accent)';
  return `<div class="linkbar" data-act="edit" data-id="${t.id}" title="Открыть связанные задачи"><div class="lb-track"><span style="width:${p}%;background:${col}"></span></div>
    <span class="small num"><b>${p}%</b> · выполнено ${done} из ${kids.length} связанных</span></div>`;
}

function taskCard(t){
  const ds = dispStatus(t);
  const locked = Rules.isLockedFor(S.user, t);
  const canEdit = Rules.canEditTask(S.user, t);
  const prevBadge = S.lastBadges.get(t.id); const pop = prevBadge && prevBadge!==ds; S.lastBadges.set(t.id, ds);
  const dueTxt = t.due===S.date && !S.overdueOnly ? `до ${t.dueTime}` : `до ${fmtDayShort(t.due)} ${t.dueTime}`;
  const nC = (t.comments||[]).length, lastC = nC ? t.comments[nC-1] : null;
  const opts = ['todo','work','wait','done','cancel'].map(s => `<option value="${s}"${t.status===s?' selected':''}${locked && s!=='work' && s!=='done'?' disabled':''}>${STATUS[s]}</option>`).join('');
  const parent = t.parentId ? S.data.tasks.find(x => x.id===t.parentId) : null;
  const assignee = t.assignee ? `${ava(t.assignee,true)}<b>${esc(nameOf(t.assignee))}</b>${t.assignee===S.user.id?' <span class="tag me">вы</span>':''}`
    : `<span class="ava sm" style="background:var(--st-todo-soft)">А</span><b>Админ смены</b> ${t.eventRoot?'':`<button class="btn ghost sm" style="min-height:0;padding:1px 8px" data-act="take" data-id="${t.id}">Беру</button>`}`;
  const shared = !Rules.levelsFor(S.user).includes(t.level);
  return `<article class="task s-${ds}${mineRank(t)<3?' mine':''}" data-id="${t.id}">
    <div class="task-top">
      <span class="prio p-${t.priority}" title="Приоритет: ${PRIO[t.priority]}"></span>
      <div class="task-main"><h4 data-act="edit" data-id="${t.id}" tabindex="0">${esc(t.title)}</h4>${t.desc?`<p class="desc">${esc(t.desc)}</p>`:''}</div>
      <span class="badge b-${ds}${pop?' pop':''}">${STATUS[ds]}</span>
    </div>
    <div class="meta">
      <span class="who">${assignee}</span>
      ${t.helper ? `<span>помогает <b>${esc(nameOf(t.helper))}</b>${t.helper===S.user.id?' <span class="tag me">вы</span>':''}</span>` : ''}
      <span class="num">${dueTxt}</span>
      ${ds==='over' ? `<span style="color:var(--st-over);font-weight:600">${fmtOverdue(t)}</span>` : ''}
      ${t.late ? `<span class="tag late">сделано с опозданием</span>` : ''}
      ${t.block && t.block!=='Регулярно' ? `<span class="tag">${esc(t.block)}</span>` : ''}
      ${!isPureAdmin(S.user) && t.level!=='team' ? `<span class="tag lvl-${t.level}">${LEVELS[t.level]}</span>` : ''}
      ${shared ? `<span class="tag lvl-shared">общая с вами</span>` : ''}
      ${t.moves?.length ? movedTag(t) : ''}
      ${parent ? `<span class="tag link" data-act="edit" data-id="${parent.id}">часть: ${esc(parent.title.length>40?parent.title.slice(0,40)+'…':parent.title)}</span>` : (t.parentId ? '<span class="tag link">часть общей задачи</span>' : '')}
      ${t.status==='done' && t.doneBy ? `<span>закрыл(а) ${esc(nameOf(t.doneBy))}${locked?' · снять «Готово» нельзя':''}</span>` : ''}
    </div>
    ${t.checklist?.length ? checklistBlock(t) : hasLinks(t) ? linkBar(t) : ''}
    ${lastC ? `<div class="cmt-last" data-act="comments" data-id="${t.id}" title="Открыть комментарии">${ava(lastC.by,true)}<span class="tx"><b>${esc(nameOf(lastC.by))}</b> · <span class="muted">${fmtDT(lastC.at)}</span><br>${esc(lastC.text)}</span></div>` : ''}
    <div class="task-bottom">
      ${isOpen(t) ? `<button class="btn sm done-btn" data-act="quick-done" data-id="${t.id}">✓ Готово</button>` : t.status==='done' ? `<button class="btn sm" data-act="reopen" data-id="${t.id}">Вернуть в работу</button>` : ''}
      <button class="btn sm" data-act="comments" data-id="${t.id}">Комментарий${nC?` · ${nC}`:''}</button>
      ${isOpen(t)&&!t.eventRoot ? `<button class="btn sm" data-act="move" data-id="${t.id}">Перенести</button>` : ''}
      ${canEdit ? `<button class="btn sm" data-act="edit" data-id="${t.id}">Редактировать</button>` : ''}
      <span class="spacer"></span>
      <select class="status-sel" data-act="status" data-id="${t.id}" aria-label="Статус">${opts}</select>
    </div>
  </article>`;
}

function ringSvg(pct, color){
  const r=38, c=2*Math.PI*r, v = pct==null?0:pct;
  return `<svg viewBox="0 0 92 92" role="img" aria-label="Выполнено ${pct??0}%"><circle cx="46" cy="46" r="${r}" fill="none" stroke="var(--surface-2)" stroke-width="9"/>
    <circle cx="46" cy="46" r="${r}" fill="none" stroke="${color}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${c*v/100} ${c}" transform="rotate(-90 46 46)" style="transition:stroke-dasharray .5s"/>
    <text x="46" y="52" text-anchor="middle" style="font-size:20px;font-weight:700;fill:var(--ink)">${pct==null?'—':pct+'%'}</text></svg>`;
}
function sideSummary(){
  const m = dayMetrics(S.date);
  const tops = top5();
  const mine = S.data.tasks.filter(t => isOpen(t) && (t.assignee===S.user.id || t.helper===S.user.id) && t.due<=S.date).length;
  return `<aside class="side">
    <div class="card"><div class="eyebrow" style="margin-bottom:10px">Итог дня · ${fmtDayShort(S.date)}</div>
      <div class="ring">${ringSvg(m.pct, m.pct>=80?'var(--st-done)':m.pct>=50?'var(--st-work)':'var(--st-over)')}
        <div><div style="font-weight:600">Выполнено ${m.done} из ${m.total}</div><div class="small muted">Задачи со сроком в этот день. На вас открытых: ${mine}.</div></div></div>
      <div class="kpis"><div class="kpi"><b>${m.total-m.done-m.over}</b><span>в работе</span></div><div class="kpi"><b style="color:var(--st-done)">${m.done}</b><span>готово</span></div><div class="kpi"><b style="color:var(--st-over)">${m.over}</b><span>просрочено</span></div></div>
    </div>
    <div class="card"><div class="card-h"><span class="eyebrow">Топ-5 невыполненных</span><button class="btn ghost sm" data-act="view" data-v="stats">Статистика</button></div>
      <div class="mini">${tops.length ? tops.map(t => `<div class="mini-row" data-act="edit" data-id="${t.id}">${ava(t.assignee,true)}<div class="t"><div>${esc(t.title)}</div>
        <span class="small" style="color:${isOverdue(t)?'var(--st-over)':'var(--muted)'}">${isOverdue(t)?fmtOverdue(t):'срок '+fmtDayShort(t.due)+' '+t.dueTime}</span></div></div>`).join('') : '<p class="muted small">Всё выполнено.</p>'}</div>
    </div></aside>`;
}

/* --- Календарь --- */
function canCountEvent(e){const root=S.data.tasks.find(t=>t.id===e.rootTaskId);return !e.archived&&root&&(canManageBirthdays(S.user)||isAdminRole(S.user)||isParticipant(S.user,root));}
function eventCard(e,details=false){
  const manage=canManageBirthdays(S.user),tasks=S.data.tasks.filter(t=>t.eventId===e.id&&!t.eventRoot),canCount=canCountEvent(e);
  return `<section class="card event-card"><div class="card-h"><h3>${esc(e.title)}</h3><span>${fmtDay(e.date)} · ${esc(e.time)}</span></div>${e.location?`<p>${esc(e.location)}</p>`:''}${e.note?`<p>${esc(e.note)}</p>`:''}
    ${canCount?`<form class="event-counts" data-id="${esc(e.id)}"><label>Записалось<input class="input" name="registered" type="number" min="0" max="100000" step="1" value="${e.registered||0}" required></label><label>Поинтересовалось<input class="input" name="interested" type="number" min="0" max="100000" step="1" value="${e.interested||0}" required></label><button class="btn">Сохранить участников</button></form>`:`<p>Записалось: ${e.registered||0} · Поинтересовалось: ${e.interested||0}</p>`}
    <div class="toolbar"><button class="btn" data-act="event-info" data-id="${esc(e.id)}">Задачи события · ${tasks.filter(t=>t.status==='done').length}/${tasks.length}</button>${manage&&!e.archived?`<button class="btn" data-act="event-edit" data-id="${esc(e.id)}">Изменить событие</button><button class="btn" data-act="event-task-add" data-id="${esc(e.id)}">+ Задача</button><button class="btn danger" data-act="event-archive" data-id="${esc(e.id)}">Удалить в архив</button>`:''}${manage&&e.archived?`<button class="btn" data-act="event-restore" data-id="${esc(e.id)}">Восстановить</button>`:''}</div>
    ${details?`<div class="list event-task-list">${tasks.map(t=>e.archived?`<article class="card"><h4>${esc(t.title)}</h4><p>${esc(STATUS[t.eventArchiveStatus||t.status]||'')} · ${fmtDay(t.due)}${t.doneAt?' · выполнено '+fmtDay(t.doneAt.slice(0,10)):''}</p></article>`:taskCard(t)).join('')||'<p class="muted">Подготовительных задач пока нет.</p>'}</div>`:''}</section>`;
}
function viewEvents(){
  const manage=canManageBirthdays(S.user),month=S.eventMonth||todayStr().slice(0,7);const rows=(S.data.events||[]).filter(e=>!!e.archived===!!S.eventArchive&&e.date.startsWith(month)).slice().sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time));
  return `<div><div class="toolbar"><h2>События</h2><label>Месяц<input class="input" type="month" id="event-month" value="${month}"></label>${manage?'<button class="btn primary" data-act="event-edit">+ Событие</button><button class="btn" data-act="event-toggle-archive">'+(S.eventArchive?'Активные события':'Архив событий')+'</button>':''}</div><p>События и связанные задачи подготовки появляются в календаре и чек-листе. Количество участников сохраняется отдельной кнопкой.</p>${rows.map(e=>eventCard(e)).join('')||'<p class="empty">На этот месяц событий нет.</p>'}</div>`;
}
function eventModal(m){
  const e=(S.data.events||[]).find(e=>e.id===m.id)||{};const options=activeStaff().map(u=>`<option value="${esc(u.id)}"${u.id===e.assignee?' selected':''}>${esc(u.fullName||u.name)}</option>`).join('');
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="event-form" data-id="${esc(e.id||'')}" data-request-id="${esc(m.requestId||(m.requestId=uid('event-request')))}" style="max-width:700px"><div class="modal-h"><h3>${e.id?'Изменить событие':'Новое событие'}</h3>${closeX}</div>
    <label class="field">Название<input class="input" id="ev-title" maxlength="200" value="${esc(e.title||'')}" required></label><div class="grid2"><label class="field">Дата<input class="input" type="date" id="ev-date" value="${e.date||S.date||todayStr()}" required></label><label class="field">Время<input class="input" type="time" id="ev-time" value="${e.time||'18:00'}" required></label></div>
    <label class="field">Ответственный<select class="input" id="ev-person"><option value="">Администраторы смены</option>${options}</select></label><label class="field">Место<input class="input" id="ev-location" maxlength="300" value="${esc(e.location||'')}"></label><label class="field">Описание<textarea class="input" id="ev-note" maxlength="1000">${esc(e.note||'')}</textarea></label>
    ${e.id?'<p class="small muted">Число участников меняется отдельной кнопкой в карточке события.</p>':`<div class="grid2"><label class="field">Сколько записалось<input class="input" id="ev-registered" type="number" min="0" max="100000" step="1" value="${e.registered||0}"></label><label class="field">Сколько поинтересовалось<input class="input" id="ev-interested" type="number" min="0" max="100000" step="1" value="${e.interested||0}"></label></div>`} 
    <label class="field">${e.id?'Добавить новые задачи':'Подготовительные задачи'} — по одной в строке<textarea class="input" id="ev-tasks" rows="4" placeholder="Подготовить реквизит">${e.id?'':'Подготовить реквизит\nНапомнить клиентам об акции\nВыдать призы'}</textarea></label><p class="small muted">Каждая строка станет отдельной задачей на дату события. Затем в карточках задач можно изменить дату, исполнителя и добавить пункты подготовки.</p>
    ${e.id?'<label><input id="ev-move" type="checkbox" checked> При изменении даты перенести незавершённые задачи на столько же дней</label>':''}<div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary">Сохранить событие</button></div></form></div>`;
}
function viewCal(){
  const [y,m] = S.calMonth.split('-').map(Number);
  const first = new Date(y, m-1, 1); const startOffset = (first.getDay()+6)%7;
  const gridStart = new Date(y, m-1, 1-startOffset);
  const T = todayStr(); const list = visibleTasks();
  const cells = [];
  for (let i=0;i<42;i++){
    const dd = new Date(gridStart); dd.setDate(gridStart.getDate()+i); const s = ymd(dd);
    const ts = list.filter(t => t.due===s && t.status!=='cancel');
    const dayEvents=(S.data.events||[]).filter(e=>!e.archived&&e.date===s);
    const dots = ts.slice(0,12).map(t => { const st = dispStatus(t); return `<i style="background:var(--st-${st==='over'?'over':st==='done'?'done':st==='wait'?'wait':st==='work'?'work':'todo'})"></i>`; }).join('');
    cells.push(`<button class="day${dd.getMonth()!==m-1?' out':''}${s===T?' today':''}${s===S.date?' sel':''}" data-act="cal-pick" data-d="${s}" aria-label="${fmtDay(s)}: задач ${ts.length}">
      <span class="d">${dd.getDate()}</span><span class="dots">${dots}</span>${dayEvents.map(e=>`<span class="cal-event">🎉 ${esc(e.title)}</span>`).join('')}${ts.length?`<span class="c">${ts.filter(t=>t.status==='done').length}/${ts.length} готово</span>`:''}</button>`);
    if (i>=34 && dd.getMonth()!==m-1 && (i+1)%7===0) break;
  }
  return `<div class="card">
    <div class="card-h"><div class="toolbar"><button class="iconbtn" data-act="cal-shift" data-n="-1" aria-label="Предыдущий месяц">‹</button><h2>${MONTHS[m-1]} ${y}</h2><button class="iconbtn" data-act="cal-shift" data-n="1" aria-label="Следующий месяц">›</button></div>
      <div class="toolbar">${filtersHtml()}</div></div>
    ${periodPicker()}<div class="cal">${['пн','вт','ср','чт','пт','сб','вс'].map(x=>`<div class="dow">${x}</div>`).join('')}${cells.join('')}</div>
    <div class="legend" style="margin-top:14px"><span><i style="background:var(--st-done)"></i>готово</span><span><i style="background:var(--st-work)"></i>в работе</span><span><i style="background:var(--st-over)"></i>просрочено</span><span><i style="background:var(--st-wait)"></i>ждёт решения</span><span><i style="background:var(--st-todo)"></i>не начато</span><span>Нажмите на день, чтобы открыть чек-лист.</span></div>
  </div>`;
}

/* --- Статистика --- */
function weeklySeries(){
  const T = todayStr(); const ws0 = weekStart(T); const list = statsTasks().filter(t => t.status!=='cancel');
  const out = [];
  for (let i=7;i>=0;i--){
    const ws = addDays(ws0, -7*i), we = addDays(ws, 6);
    const inW = list.filter(t => t.due>=ws && t.due<=we && t.due<=T);
    const done = inW.filter(t => t.status==='done').length, onTime = inW.filter(t => t.status==='done' && !t.late).length;
    out.push({ label: fmtDayShort(ws), value: inW.length ? Math.round(done*100/inW.length) : null, onTime: inW.length ? Math.round(onTime*100/inW.length) : null, n:inW.length, cur: i===0 });
  }
  return out;
}
function lineChart(pts){
  const W=620,H=236,L=40,R=34,Tp=26,B=34; const iw=W-L-R, ih=H-Tp-B;
  const x = i => L + (pts.length===1?iw/2:i*iw/(pts.length-1)); const y = v => Tp + ih - v*ih/100;
  const grid = [0,25,50,75,100].map(v => `<line x1="${L}" x2="${W-R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${L-8}" y="${y(v)+4}" text-anchor="end" font-size="11">${v}%</text>`).join('');
  const segs=[]; let cur=[];
  pts.forEach((p,i) => { if (p.value==null){ if(cur.length) segs.push(cur); cur=[]; } else cur.push([x(i),y(p.value)]); }); if(cur.length) segs.push(cur);
  const lines = segs.map(s => `<path d="M${s.map(p=>p.join(',')).join(' L')}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`
    + (s.length>1?`<path d="M${s[0][0]},${Tp+ih} L${s.map(p=>p.join(',')).join(' L')} L${s[s.length-1][0]},${Tp+ih} Z" fill="var(--accent)" opacity=".1"/>`:'')).join('');
  const ot = pts.map((p,i) => p.onTime==null ? null : [x(i), y(p.onTime)]).filter(Boolean);
  const otLine = ot.length>1 ? `<path d="M${ot.map(p=>p.join(',')).join(' L')}" fill="none" stroke="var(--st-done)" stroke-width="2" stroke-dasharray="5 4"/>` : '';
  const dots = pts.map((p,i) => p.value==null ? '' : `<circle cx="${x(i)}" cy="${y(p.value)}" r="${p.cur?6:4}" fill="${p.cur?'var(--accent)':'var(--surface)'}" stroke="var(--accent)" stroke-width="2"><title>Неделя с ${p.label}: ${p.value}% (${p.n} задач)</title></circle>${p.cur||i===pts.length-2?`<text x="${x(i)}" y="${y(p.value)-11}" text-anchor="middle" font-size="12" style="fill:var(--ink);font-weight:700">${p.value}%</text>`:''}`).join('');
  const xl = pts.map((p,i) => `<text x="${x(i)}" y="${H-10}" text-anchor="middle" font-size="11">${p.cur?'эта нед.':p.label}</text>`).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Процент выполнения по неделям">${grid}${otLine}${lines}${dots}${xl}</svg>`;
}
function loadRows(){
  const list = statsTasks();
  return statsPeople().map(u => ({
    u, created: list.filter(t => t.createdBy===u.id).length, done: list.filter(t => t.doneBy===u.id).length,
    open: list.filter(t => t.assignee===u.id && isOpen(t)).length, over: list.filter(t => t.assignee===u.id && isOverdue(t)).length
  }));
}
function barChart(rows){
  const W=620, rowH=46, L=96, R=40, Tp=8; const H = Tp + rows.length*rowH + 8;
  const max = Math.max(1, ...rows.map(r => Math.max(r.created, r.done)));
  const sx = v => (W-L-R)*v/max;
  const body = rows.map((r,i) => { const y0 = Tp + i*rowH;
    return `<text x="${L-10}" y="${y0+22}" text-anchor="end" font-size="13" style="fill:var(--ink);font-weight:600">${esc(r.u.name)}</text>
    <rect x="${L}" y="${y0+5}" width="${Math.max(2,sx(r.created))}" height="15" rx="4" fill="var(--accent)"><title>Создано: ${r.created}</title></rect>
    <text x="${L+sx(r.created)+6}" y="${y0+17}" font-size="11.5">${r.created}</text>
    <rect x="${L}" y="${y0+23}" width="${Math.max(2,sx(r.done))}" height="15" rx="4" fill="var(--st-done)"><title>Выполнено: ${r.done}</title></rect>
    <text x="${L+sx(r.done)+6}" y="${y0+35}" font-size="11.5">${r.done}</text>`; }).join('');
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Нагрузка по сотрудникам">${body}</svg>`;
}
function viewStats(){
  const m = dayMetrics(S.date); const ws = weeklySeries(); const cur = ws[ws.length-1];
  const rows = loadRows(); const tops = top5(); const over = statsTasks().filter(isOverdue).length;
  const lateCnt = statsTasks().filter(t => t.late && t.due >= addDays(todayStr(),-30)).length;
  return `<div style="display:flex;flex-direction:column;gap:18px">
    <div class="toolbar"><div class="datebox"><button class="iconbtn" data-act="day-shift" data-n="-1" aria-label="Предыдущий день">‹</button><input type="date" id="f-date" value="${S.date}" aria-label="Дата"><button class="iconbtn" data-act="day-shift" data-n="1" aria-label="Следующий день">›</button></div>
      ${filtersHtml(true)}<span class="spacer"></span><button class="btn" data-act="export" data-kind="stats">Выгрузить отчёт</button></div>
    <div class="bigkpis">
      <div class="card bigkpi"><span class="eyebrow">Выполнено за ${fmtDayShort(S.date)}</span><b>${m.pct==null?'—':m.pct+'%'}</b><span class="small muted">${m.done} из ${m.total} задач</span></div>
      <div class="card bigkpi"><span class="eyebrow">Эта неделя</span><b>${cur.value==null?'—':cur.value+'%'}</b><span class="small muted">по задачам со сроком до сегодня</span></div>
      <div class="card bigkpi"><span class="eyebrow">Просрочено сейчас</span><b style="color:var(--st-over)">${over}</b><span class="small muted">с переносом на сегодня</span></div>
      <div class="card bigkpi"><span class="eyebrow">С опозданием, 30 дн.</span><b>${lateCnt}</b><span class="small muted">сделано после срока</span></div>
    </div>
    <div class="stats-grid">
      <div class="card"><div class="card-h"><h3>Выполнение по неделям</h3><div class="legend"><span><i style="background:var(--accent)"></i>выполнено</span><span><i style="background:var(--st-done)"></i>в срок</span></div></div>${lineChart(ws)}</div>
      <div class="card"><div class="card-h"><h3>Нагрузка по сотрудникам</h3><div class="legend"><span><i style="background:var(--accent)"></i>создал задач</span><span><i style="background:var(--st-done)"></i>выполнил</span></div></div>${barChart(rows)}
        <p class="small muted" style="margin-top:6px">Регулярные дела создаются автоматически и в «создал» не входят. ${isPureAdmin(S.user)?'Вы видите статистику администраторов.':S.user.role==='manager'?'Статистика владельцев здесь не показывается.':''}</p></div>
    </div>
    <div class="stats-grid">
      <div class="card"><div class="card-h"><h3>Топ-5 невыполненных</h3><span class="small muted">дольше всех просрочены, затем ближайшие</span></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Задача</th><th>Ответственный</th><th>Срок</th><th class="r">Прогресс</th></tr></thead><tbody>
        ${tops.map(t => `<tr data-act="edit" data-id="${t.id}" style="cursor:pointer"><td><b>${esc(t.title)}</b><div class="small" style="color:${isOverdue(t)?'var(--st-over)':'var(--muted)'}">${isOverdue(t)?fmtOverdue(t):STATUS[t.status]}</div></td><td>${t.assignee?esc(nameOf(t.assignee)):'Админ смены'}</td><td class="num">${fmtDayShort(t.due)} ${t.dueTime}</td><td class="r">${t.progress}%</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Нет открытых задач</td></tr>'}
        </tbody></table></div></div>
      <div class="card"><div class="card-h"><h3>Кто что делает</h3></div>
        <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Сотрудник</th><th class="r">Открыто</th><th class="r">Просрочено</th><th class="r">Выполнил</th></tr></thead><tbody>
        ${rows.map(r => `<tr><td><span class="who" style="display:inline-flex;gap:8px;align-items:center">${ava(r.u.id,true)}${esc(r.u.name)}</span></td><td class="r">${r.open}</td><td class="r" style="color:${r.over?'var(--st-over)':'inherit'}">${r.over}</td><td class="r">${r.done}</td></tr>`).join('')}
        </tbody></table></div><p class="small muted" style="margin-top:8px">Задачи «Админ смены» без ответственного сюда не попадают, пока их кто-то не возьмёт.</p></div>
    </div></div>`;
}

/* --- Выплаты --- */
function setPayoutPeriod(month){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return;
  S.payoutPeriodMonth=month;const bounds=monthBounds(month);
  ['pf-from','pf-to'].forEach((id,index)=>{const input=document.getElementById(id);input.min=bounds.from;input.max=bounds.to;input.value=index?bounds.to:bounds.from;});
}
function viewPay(){
  const owner = Rules.seeAmounts(S.user);
  const recips = [...S.data.users.filter(u => u.active && u.status==='active').map(u => ({ id:u.id, label:`${u.name} · ${rolesOf(u).map(r => ROLES[r].toLowerCase()).join(' + ')}` })),
    ...(S.data.trainers||[]).filter(t => t.active).map(t => ({ id:t.id, label:`${t.fullName} · тренер${t.userId ? ' (за занятия)' : ''}` }))];
  const inMonth = p => payoutMonth(p)===S.payMonth;
  const periodMonth=S.payoutPeriodMonth||S.payMonth; const {from:mStart,to:mEnd}=monthBounds(periodMonth);
  const list = S.data.payouts.filter(inMonth).filter(p => !isPureSmm(S.user) || p.recipient===S.user.id).sort((a,b) => (!!a.issuedAt - !!b.issuedAt) || (b.plannedDate||'').localeCompare(a.plannedDate||''));
  const pending = list.filter(p => !p.issuedAt).length;
  const totals = owner ? Object.values(list.reduce((acc,p) => { const k=p.recipient; acc[k] = acc[k] || { id:k, sum:0, issued:0, n:0 }; acc[k].sum+=p.amount; acc[k].n++; if(p.issuedAt) acc[k].issued+=p.amount; return acc; }, {})) : [];
  const form = owner ? `<form class="card" id="pay-form"><div class="card-h"><h3>Новая выплата</h3><span class="small muted">видит только владелец; админы и управляющий отмечают выдачу конверта</span></div>
    <div class="grid3">
      <div class="field"><label for="pf-r">Кому</label><select class="input" id="pf-r" required><option value="">Выберите</option><optgroup label="Сотрудники">${recips.filter(r=>!r.id.startsWith('tr')).map(r=>`<option value="${r.id}">${esc(r.label)}</option>`).join('')}</optgroup><optgroup label="Тренеры">${recips.filter(r=>r.id.startsWith('tr')).map(r=>`<option value="${r.id}">${esc(r.label)}</option>`).join('')}</optgroup></select></div>
      <div class="field"><label for="pf-month">За какой месяц платим</label><input class="input" type="month" id="pf-month" value="${periodMonth}" required><button type="button" class="btn sm ghost" data-act="pf-previous">Прошлый месяц</button><span class="small muted" style="font-weight:600">За период (в пределах месяца)</span><div class="range"><input class="input" type="date" id="pf-from" value="${mStart}" min="${mStart}" max="${mEnd}" aria-label="С" required><span>—</span><input class="input" type="date" id="pf-to" value="${mEnd}" min="${mStart}" max="${mEnd}" aria-label="По" required></div>
        <div class="chips" style="margin-top:6px"><button type="button" class="chip" data-act="pf-range" data-k="h1">1–15</button><button type="button" class="chip" data-act="pf-range" data-k="h2">16–конец</button><button type="button" class="chip" data-act="pf-range" data-k="all">Весь месяц</button></div></div>
      <div class="field"><label for="pf-role">Должность</label><select class="input" id="pf-role" required><option value="adm">Администратор</option><option value="mgr">Управляющий</option><option value="smm">СММ</option><option value="tr">Тренер</option></select><label for="pf-a">Сумма, ₽</label><input class="input num" id="pf-a" type="number" min="1" step="1" inputmode="numeric" required></div>
      <div class="field"><label for="pf-d">Дата выдачи (план)</label><input class="input" id="pf-d" type="date" value="${todayStr()}"></div>
      <div class="field" style="grid-column:span 2"><label for="pf-c">Комментарий</label><input class="input" id="pf-c" placeholder="Например: смены + 3 продажи"></div>
    </div><div class="modal-f" style="margin-top:12px"><button class="btn primary" type="submit">Подготовить конверт</button></div></form>` : '';
  return `<div style="display:flex;flex-direction:column;gap:18px">
    <div class="toolbar"><h2>Выплаты</h2><span class="spacer"></span><label class="small muted" for="f-paymonth">Месяц</label><input class="input" type="month" id="f-paymonth" value="${S.payMonth}" style="width:auto"></div>
    ${!owner ? `<div class="note">Здесь только отметка о выдаче конверта. Суммы видит владелец. Конвертов к выдаче: <b>${pending}</b>.</div>` : ''}
    ${form}
    <div class="${owner?'stats-grid':''}" style="${owner?'grid-template-columns:minmax(0,1.6fr) minmax(0,1fr)':''}">
    <div class="card"><div class="card-h"><h3>${owner?'Журнал выплат':'Конверты'}</h3><span class="small muted">${list.length} за ${MONTHS[Number(S.payMonth.slice(5))-1].toLowerCase()}</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Кому</th><th>Период</th>${owner?'<th class="r">Сумма</th>':''}<th>Выдача</th>${owner?'<th>Комментарий</th>':''}<th></th></tr></thead><tbody>
      ${list.map(p => `<tr><td><span style="display:inline-flex;gap:8px;align-items:center">${ava(p.recipient,true)}<b>${esc(nameOf(p.recipient))}</b></span></td><td>${esc(p.periodFrom ? periodLabel(p.periodFrom, p.periodTo) : p.period)}${owner?`<form class="payout-role-form" data-id="${esc(p.id)}"><label>Должность<select class="input" name="salaryKey" required><option value="">Не указана</option>${['adm','mgr','smm','tr'].map(k=>`<option value="${k}:${p.recipient}"${p.salaryKey===k+':'+p.recipient?' selected':''}>${{adm:'Администратор',mgr:'Управляющий',smm:'СММ',tr:'Тренер'}[k]}</option>`).join('')}</select></label><button class="btn sm">Сохранить должность</button></form>`:`<div class="small">${esc(p.salaryKey?{adm:'Администратор',mgr:'Управляющий',smm:'СММ',tr:'Тренер'}[p.salaryKey.split(':')[0]]:'Должность не указана')}</div>`}${p.issuedAt && owner ? '<div class="small" style="color:var(--st-done)">учтено в финансах</div>' : ''}</td>
        ${owner?`<td class="r"><b>${money(p.amount)}</b></td>`:''}
        <td>${p.issuedAt ? `<span class="badge b-done">Выдан</span><div class="small muted">${esc(nameOf(p.issuedBy))}, ${fmtDT(p.issuedAt)}</div>` : `<span class="badge b-work">Ждёт выдачи</span><div class="small muted">план ${p.plannedDate?fmtDayShort(p.plannedDate):'—'}</div>`}</td>
        ${owner?`<td class="small">${esc(p.comment)}</td>`:''}
        <td style="white-space:nowrap">${!p.issuedAt && Rules.canIssuePayout(S.user) ? `<button class="btn sm primary" data-act="issue" data-id="${p.id}">Конверт выдан</button>` : ''}${owner?` <button class="btn sm ghost" data-act="del-pay" data-id="${p.id}" aria-label="Удалить">Удалить</button>`:''}</td></tr>`).join('') || `<tr><td colspan="6" class="muted">В этом месяце выплат нет.</td></tr>`}
      </tbody></table></div></div>
    ${owner ? `<div class="card"><div class="card-h"><h3>Итого за месяц</h3></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Сотрудник</th><th class="r">Начислено</th><th class="r">Выдано</th></tr></thead><tbody>
      ${totals.map(t => `<tr><td>${esc(nameOf(t.id))}</td><td class="r">${money(t.sum)}</td><td class="r">${money(t.issued)}</td></tr>`).join('')}
      <tr><td><b>Всего</b></td><td class="r"><b>${money(totals.reduce((s,t)=>s+t.sum,0))}</b></td><td class="r"><b>${money(totals.reduce((s,t)=>s+t.issued,0))}</b></td></tr></tbody></table></div></div>` : ''}
    </div></div>`;
}

/* --- Отзывы --- */
const SOURCES = { yandex:'Яндекс Карты', '2gis':'2ГИС', oral:'Устно на стойке', site:'Сайт / соцсети', other:'Другое' };
function viewRev(){
  const st = S.data.settings || {}; const ms = st.mapStats || {};
  let list = [...S.data.reviews].sort((a,b) => b.date.localeCompare(a.date));
  if (S.revFilter==='new') list = list.filter(r => !r.confirmed);
  if (S.revFilter==='map') list = list.filter(r => r.origin==='map');
  if (S.revFilter==='manual') list = list.filter(r => r.origin!=='map');
  const yUrl = `https://yandex.ru/maps/org/sukha_prana/${encodeURIComponent(st.yandexOrgId||CONFIG.YANDEX_ORG_ID)}/reviews/`;
  const gUrl = `https://2gis.ru/${encodeURIComponent(st.twogisCity||'moscow')}/firm/${encodeURIComponent(st.twogisFirmId||CONFIG.TWOGIS_FIRM_ID)}/tab/reviews`;
  const fromMap = S.data.reviews.filter(r => r.origin==='map');
  const mapCard = (name, url, stat, src) => `<div class="mapcard"><div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px"><b>${name}</b>${stat?`<span class="stars">★ <span style="color:var(--ink);font-weight:700">${Number(stat.rating).toFixed(1)}</span></span>`:''}</div>
    <span class="small muted">${stat ? `${stat.ratings?stat.ratings+' оценок · ':''}${stat.reviews} отзывов на карте · ${fromMap.filter(r=>r.source===src).length} уже в панели` : 'нет данных'}</span>
    <a class="btn sm" href="${safeUrl(url)}" target="_blank" rel="noopener">Открыть на карте ↗</a></div>`;
  return `<div style="display:flex;flex-direction:column;gap:18px">
    <div class="toolbar"><h2>Отзывы</h2></div>
    <div class="card"><div class="card-h"><h3>Автоподгрузка с карт</h3>
      <div class="toolbar"><span class="small muted">${st.lastSync ? 'Обновлено '+fmtDT(st.lastSync) : 'Автообновление каждые 6 часов'}</span>${Rules.canSyncReviews(S.user)?'<button class="btn sm primary" data-act="sync-reviews">Обновить сейчас</button>':''}</div></div>
      <div class="maps">${mapCard('Яндекс Карты', yUrl, ms.yandex, 'yandex')}${mapCard('2ГИС', gUrl, ms.twogis, '2gis')}</div>
      ${(st.syncErrors||[]).length ? `<div class="note small" style="margin-top:10px">⚠️ ${st.syncErrors.map(esc).join('<br>')}</div>` : ''}
      <p class="small muted" style="margin-top:10px">Сервер раз в 6 часов забирает новые отзывы с обеих карточек и добавляет их в список с пометкой источника. Отзывы с карт уже проверены картой, их подтверждать не нужно.${CONFIG.MODE==='demo'?' В прототипе кнопка «Обновить сейчас» добавляет примеры, настоящие отзывы появятся после подключения сервера.':''}</p></div>
    <form class="card" id="rev-form"><div class="card-h"><h3>Добавить отзыв вручную</h3><span class="small muted">устные, из соцсетей, с сайта</span></div>
      <div class="grid3">
        <div class="field"><label for="rf-c">Клиент</label><input class="input" id="rf-c" required placeholder="Имя, можно с первой буквой фамилии"></div>
        <div class="field"><label for="rf-d">Дата</label><input class="input" id="rf-d" type="date" value="${todayStr()}" required></div>
        <div class="field"><label for="rf-s">Источник</label><select class="input" id="rf-s">${Object.entries(SOURCES).filter(([k])=>k!=='yandex'&&k!=='2gis').map(([k,v])=>`<option value="${k}">${v}</option>`).join('')}</select></div>
        <div class="field"><label for="rf-r">Оценка</label><select class="input" id="rf-r">${[5,4,3,2,1].map(n=>`<option value="${n}">${'★'.repeat(n)} ${n}</option>`).join('')}</select></div>
        <div class="field" style="grid-column:span 2"><label for="rf-t">Текст</label><input class="input" id="rf-t" required></div>
      </div><div class="modal-f" style="margin-top:12px"><button class="btn primary" type="submit">Сохранить отзыв</button></div></form>
    <div class="card"><div class="card-h"><h3>Все отзывы <span class="muted small num">${S.data.reviews.length}</span></h3><div class="chips">${[['all','Все'],['map','С карт'],['manual','Внесены вручную'],['new','Ждут подтверждения']].map(([k,l])=>`<button class="chip${S.revFilter===k?' on':''}" data-act="rev-filter" data-k="${k}">${l}</button>`).join('')}</div></div>
      ${list.map(r => `<div class="rev"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div><b>${esc(r.client)}</b> <span class="stars" aria-label="${r.rating} из 5">${'★'.repeat(r.rating)}${'☆'.repeat(5-r.rating)}</span></div>
        <span class="small muted">${fmtDay(r.date)} · ${SOURCES[r.source]||r.source}${r.origin==='map'?' · загружен автоматически':' · внёс(ла) '+esc(nameOf(r.createdBy))}</span></div><p>${esc(r.text)}</p>
        <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">${r.origin==='map' ? `<span class="badge b-wait">С карт</span>${r.url?`<a class="small" style="color:var(--accent-text)" href="${safeUrl(r.url)}" target="_blank" rel="noopener">Открыть на карте ↗</a>`:''}`
          : (r.confirmed?`<span class="badge b-done">Подтверждён · ${esc(nameOf(r.confirmedBy))}</span>`:`<span class="badge b-work">Ждёт подтверждения</span>`)
          + (Rules.canConfirmReview(S.user) ? ` <button class="btn sm${r.confirmed?'':' primary'}" data-act="confirm-rev" data-id="${r.id}" data-v="${r.confirmed?0:1}">${r.confirmed?'Снять подтверждение':'Подтвердить'}</button>` : '')}</div></div>`).join('') || '<p class="muted">Отзывов нет.</p>'}
    </div></div>`;
}

/* --- Гайд --- */
const normSteps = g => (g.steps||[]).map(x => typeof x==='string' ? { t:x, img:'' } : { t:x.t||'', img:x.img||'' });
function viewGuide(){
  const can = Rules.canEditGuide(S.user); const q = S.guideQuery.trim().toLowerCase();
  const list = S.data.guide.filter(g => !q || g.title.toLowerCase().includes(q) || normSteps(g).map(x=>x.t).join(' ').toLowerCase().includes(q));
  const editing = S.guideDraft;
  return `<div style="display:flex;flex-direction:column;gap:14px">
    <div class="toolbar"><h2>На все случаи жизни</h2><span class="spacer"></span><input class="input" id="f-guide" type="search" placeholder="Поиск по инструкциям" value="${esc(S.guideQuery)}" style="width:min(280px,100%)">
      ${can?'<button class="btn" data-act="guide-import">Загрузить из Word</button><button class="btn primary" data-act="guide-new">+ Инструкция</button>':''}</div>
    ${can ? `<p class="small muted">Заготовки помечены «черновик». Инструкции можно загрузить из файла Word (.docx) вместе с фотографиями: заголовок в документе станет названием инструкции, пункты и абзацы под ним — шагами, фото прикрепятся к шагу, рядом с которым стоят.</p>` : ''}
    <div>${list.map(g => editing && editing.id===g.id ? guideEditor() : `<details class="acc"${q?' open':''}><summary>${esc(g.title)} ${g.draft?'<span class="draft">черновик</span>':''}${normSteps(g).some(x=>x.img)?'<span class="tag">с фото</span>':''}<span class="chev">›</span></summary>
      <div class="body"><ol>${normSteps(g).map(st => `<li><div class="step">${st.t?`<span>${esc(st.t)}</span>`:''}${st.img?`<img class="step-img" ${photoAttrs(st.img)} alt="Фото к шагу" loading="lazy" data-act="zoom">`:''}</div></li>`).join('')}</ol>
      <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span class="small muted">${g.updatedBy?'Обновил(а) '+esc(nameOf(g.updatedBy))+', '+fmtDT(g.updatedAt):'Заготовка'}${g.sourceFile?' · из файла '+esc(g.sourceFile):''}</span>${can?`<button class="btn sm" data-act="guide-edit" data-id="${g.id}">Редактировать</button>`:''}</div></div></details>`).join('')}
    ${editing && !editing.id ? guideEditor() : ''}
    ${!list.length && !(editing && !editing.id) ? '<div class="empty">Ничего не найдено.</div>' : ''}</div></div>`;
}
function guideEditor(){
  const g = S.guideDraft;
  return `<form class="card" id="guide-form" style="margin-top:10px;display:flex;flex-direction:column;gap:12px"><div class="field"><label for="gf-t">Название</label><input class="input" id="gf-t" value="${esc(g.title)}" required></div>
    <div class="field"><span class="small muted" style="font-weight:600">Шаги (до ${CONFIG.GUIDE_MAX_STEPS}) — к каждому можно приложить фото</span>
    <div style="display:flex;flex-direction:column;gap:10px">${g.steps.map((st,i) => `<div class="step-row"><span class="step-n">${i+1}</span>
      <textarea class="input" rows="2" data-gstep="${i}" aria-label="Шаг ${i+1}" placeholder="Что сделать">${esc(st.t)}</textarea>
      <div class="step-media">${st.img ? `<img ${photoAttrs(st.img)} alt="Фото к шагу ${i+1}"><button type="button" class="btn ghost sm" data-act="step-img-del" data-i="${i}">убрать фото</button>`
        : `<label class="btn sm">Фото<input type="file" accept="image/*" data-gimg="${i}" hidden></label>`}</div>
      <button type="button" class="iconbtn" data-act="step-del" data-i="${i}" aria-label="Удалить шаг ${i+1}">✕</button></div>`).join('')}</div>
    ${g.steps.length < CONFIG.GUIDE_MAX_STEPS ? '<button type="button" class="btn sm" data-act="step-add" style="align-self:flex-start">+ Шаг</button>' : ''}</div>
    <div class="modal-f">${g.id?`<button type="button" class="btn danger" data-act="guide-del" data-id="${g.id}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="guide-cancel">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form>`;
}

/* --- Импорт инструкций из Word (.docx) ---
   mammoth.js превращает документ в HTML (фото — внутрь как data:), дальше разбираем:
   Заголовок 1–3 или короткий жирный абзац → новая инструкция; пункты списка и абзацы → шаги; фото → к ближайшему шагу. */
function parseDocHtml(html, fileName){
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  const sections = []; let cur = null;
  const clean = t => t.replace(/\s+/g,' ').replace(/^\s*(шаг\s*)?\d{1,2}\s*[.)]\s*/i,'').trim();
  const newSec = title => { cur = { title: clean(title).slice(0,120) || 'Инструкция', steps:[] }; sections.push(cur); };
  const ensure = () => { if (!cur) newSec((fileName||'Инструкция из Word').replace(/\.docx$/i,'')); };
  const addText = t => { t = clean(t); if (!t) return; ensure(); cur.steps.push({ t, img:'' }); };
  const addImg = src => { if (!src) return; ensure(); const last = cur.steps[cur.steps.length-1]; if (last && !last.img) last.img = src; else cur.steps.push({ t:'', img:src }); };
  const textOf = el => { const c = el.cloneNode(true); c.querySelectorAll('img').forEach(i => i.remove()); return c.textContent || ''; };
  const isBoldTitle = el => { const t = textOf(el).trim(); if (!t || t.length > 80) return false; const kids = [...el.childNodes].filter(n => !(n.nodeType===3 && !n.textContent.trim()));
    return kids.length>0 && kids.every(n => n.nodeName==='STRONG' || n.nodeName==='B'); };
  const walk = el => {
    const tag = el.tagName;
    if (/^H[1-4]$/.test(tag)){ newSec(textOf(el)); el.querySelectorAll('img').forEach(i => addImg(i.getAttribute('src'))); return; }
    if (tag==='OL' || tag==='UL'){ [...el.children].forEach(li => { const nested = [...li.querySelectorAll(':scope > ol, :scope > ul')]; nested.forEach(n => n.remove());
      addText(textOf(li)); li.querySelectorAll('img').forEach(i => addImg(i.getAttribute('src'))); nested.forEach(walk); }); return; }
    if (tag==='TABLE'){ el.querySelectorAll('tr').forEach(tr => { addText([...tr.children].map(td => textOf(td).trim()).filter(Boolean).join(' — ')); tr.querySelectorAll('img').forEach(i => addImg(i.getAttribute('src'))); }); return; }
    if (tag==='P' && isBoldTitle(el)){ newSec(textOf(el)); return; }
    addText(textOf(el)); el.querySelectorAll('img').forEach(i => addImg(i.getAttribute('src')));
  };
  [...doc.body.firstElementChild.children].forEach(walk);
  // длинные инструкции делим на части, пустые убираем
  const out = [];
  sections.filter(x => x.steps.length).forEach(x => {
    for (let i=0, part=1; i < x.steps.length; i += CONFIG.GUIDE_MAX_STEPS, part++){
      out.push({ title: x.steps.length > CONFIG.GUIDE_MAX_STEPS ? `${x.title} (часть ${part})` : x.title, steps: x.steps.slice(i, i+CONFIG.GUIDE_MAX_STEPS), on:true });
    }
  });
  return out;
}
function compressImg(src){
  return new Promise(res => {
    const im = new Image();
    im.onload = () => { const k = Math.min(1, CONFIG.IMG_MAX_SIDE / Math.max(im.naturalWidth, im.naturalHeight)); const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth*k)); c.height = Math.max(1, Math.round(im.naturalHeight*k)); const x = c.getContext('2d');
      x.fillStyle = '#fff'; x.fillRect(0,0,c.width,c.height); x.drawImage(im, 0, 0, c.width, c.height);
      try { res(c.toDataURL('image/jpeg', 0.78)); } catch(e){ res(''); } };
    im.onerror = () => res(''); // форматы, которые браузер не показывает (EMF/WMF), пропускаем
    im.src = src;
  });
}
async function importDocx(file){
  const m = S.modal;
  if (!/\.docx$/i.test(file.name)){ m.error = 'Нужен файл .docx. Старый формат .doc откройте в Word и сохраните как .docx.'; render(); return; }
  m.stage = 'parsing'; m.error = ''; m.fileName = file.name; render();
  try {
    await loadScript(CONFIG.MAMMOTH_URL, 'mammoth');
    const res = await window.mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    const secs = parseDocHtml(res.value, file.name);
    let total = 0, skipped = 0;
    for (const sec of secs) for (const st of sec.steps) if (st.img){ total++; st.img = await compressImg(st.img); if (!st.img) skipped++; }
    secs.forEach(sec => sec.steps = sec.steps.filter(st => st.t || st.img));
    if (!secs.length) throw new Error('В документе не нашлось текста. Проверьте, что это инструкция, а не скан-картинка.');
    Object.assign(m, { stage:'preview', sections:secs, photos: total-skipped, skipped });
  } catch(e){ m.stage = 'pick'; m.error = e.message || 'Не удалось прочитать файл.'; }
  if (S.modal === m) render();
}
function importModal(m){
  const body = m.stage==='parsing' ? `<div class="empty">Читаю «${esc(m.fileName)}» и уменьшаю фото…</div>`
    : m.stage==='preview' ? `<p class="small muted">Найдено инструкций: <b>${m.sections.length}</b>, фото: <b>${m.photos}</b>${m.skipped?`, не удалось прочитать ${m.skipped} (формат EMF/WMF — вставьте их в Word как JPG или PNG)`:''}. Снимите галочки с лишнего.</p>
      <div style="display:flex;flex-direction:column;gap:8px;max-height:46vh;overflow:auto">${m.sections.map((sec,i) => `<label class="imp-row"><input type="checkbox" data-imp="${i}"${sec.on?' checked':''}>
        <div style="flex:1;min-width:0"><b>${esc(sec.title)}</b><div class="small muted">${sec.steps.length} шаг.${sec.steps.filter(x=>x.img).length?` · фото: ${sec.steps.filter(x=>x.img).length}`:''} · ${esc((sec.steps.find(x=>x.t)||{t:''}).t.slice(0,90))}</div>
        <div class="thumbs">${sec.steps.filter(x=>x.img).slice(0,4).map(x=>`<img src="${esc(x.img)}" alt="">`).join('')}</div></div></label>`).join('')}</div>
      <div class="field"><span class="small muted" style="font-weight:600">Если инструкция с таким названием уже есть</span><div class="chips">
        <label class="chip${m.mode==='replace'?' on':''}"><input type="radio" name="imp-mode" value="replace"${m.mode==='replace'?' checked':''} hidden>Заменить её</label>
        <label class="chip${m.mode==='add'?' on':''}"><input type="radio" name="imp-mode" value="add"${m.mode==='add'?' checked':''} hidden>Добавить как новую</label></div></div>`
    : `<label class="dropzone" for="imp-file"><b>Выберите файл Word (.docx)</b><span class="small muted">Заголовки → названия инструкций, пункты и абзацы → шаги, фото → к шагам</span><input type="file" id="imp-file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label>`;
  const n = m.sections ? m.sections.filter(x=>x.on).length : 0;
  return `<div class="overlay" data-act="close-bg"><div class="modal"><div class="modal-h"><h3>Загрузить инструкции из Word</h3><button class="iconbtn" data-act="close" aria-label="Закрыть">✕</button></div>
    ${m.error?`<div class="note warn">${esc(m.error)}</div>`:''}${body}
    <div class="modal-f">${m.stage==='preview'?'<button class="btn ghost" data-act="imp-again">Другой файл</button>':''}<span class="spacer"></span><button class="btn" data-act="close">Отмена</button>
      ${m.stage==='preview'?`<button class="btn primary" data-act="imp-go"${n?'':' disabled'}>Загрузить ${n}</button>`:''}</div></div></div>`;
}
async function doImport(){
  const m = S.modal; const chosen = m.sections.filter(x => x.on); let done = 0;
  try {
    for (const sec of chosen){
      const same = m.mode==='replace' ? S.data.guide.find(g => g.title.trim().toLowerCase()===sec.title.trim().toLowerCase()) : null;
      const g = await Api.call('saveGuide', { item:{ id: same ? same.id : '', title:sec.title, steps:sec.steps, sourceFile:m.fileName } });
      replaceIn(S.data.guide, g); done++;
    }
    S.modal = null; render(); toast(`Загружено инструкций: ${done}`);
  } catch(e){ S.modal = null; render(); toast((done?`Загружено ${done} из ${chosen.length}. `:'') + e.message, true); }
}

/* --- Команда (владелец): заявки, сотрудники, тренеры, карты --- */
function viewTeam(){
  const st = S.data.settings || {};
  const pend = pendingUsers();
  const staff = S.data.users.filter(u => u.status==='active' && u.active);
  const disabled = S.data.users.filter(u => u.status==='active' && !u.active);
  const rejected = S.data.users.filter(u => u.status==='rejected');
  return `<div style="display:flex;flex-direction:column;gap:18px">
    <div class="toolbar"><h2>Команда и доступ</h2></div>
    <div class="card${pend.length?' attn':''}"><div class="card-h"><h3>Заявки на доступ ${pend.length?`<span class="badge b-over">${pend.length}</span>`:''}</h3><span class="small muted">сотрудник регистрируется сам на экране входа</span></div>
      ${pend.length ? `<div class="req-list">${pend.map(u => `<div class="req">
        <div class="req-main">${ava(u.id)}<div style="min-width:0"><b>${esc(u.fullName)}</b><div class="small muted">${esc(u.phone)} · ${esc(u.email)} · заявка ${fmtDT(u.createdAt)}</div></div></div>
        <div class="req-act"><label class="small muted" for="ap-${u.id}">Роль</label><select class="input pill" id="ap-${u.id}">${Object.entries(ROLES).map(([k,v]) => `<option value="${k}"${u.role===k?' selected':''}>${v}${u.role===k?' (выбрал сам)':''}</option>`).join('')}</select>
          <button class="btn sm primary" data-act="approve" data-id="${u.id}">Подтвердить</button><button class="btn sm danger" data-act="reject" data-id="${u.id}">Отклонить</button></div></div>`).join('')}</div>`
        : '<p class="muted small">Новых заявок нет. Как только кто-то зарегистрируется, здесь и на колокольчике в шапке появится уведомление.</p>'}
      <p class="small muted" style="margin-top:10px">В рабочей версии о каждой заявке владельцам дополнительно приходит письмо на почту.</p></div>
    <div class="card"><div class="card-h"><h3>Сотрудники</h3><button class="btn sm primary" data-act="user-add">+ Сотрудник</button><span class="small muted">роль определяет, какие разделы и задачи видит человек</span></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>ФИО</th><th>Контакты</th><th>Роль</th><th>Доступ</th><th></th></tr></thead><tbody>
      ${staff.map(u => `<tr><td><span style="display:inline-flex;gap:8px;align-items:center">${ava(u.id,true)}<span><b>${esc(u.fullName||u.name)}</b><div class="small muted">в панели: ${esc(u.name)}</div></span></span></td>
        <td class="small">${esc(u.phone||'—')}<br>${esc(u.email||u.login||'—')}</td>
        <td><select class="input pill" data-act="role" data-id="${u.id}" aria-label="Роль ${esc(u.name)}"${u.id===S.user.id?' disabled title="Свою роль поменяет другой владелец"':''}>${Object.entries(ROLES).map(([k,v])=>`<option value="${k}"${u.role===k?' selected':''}>${v}</option>`).join('')}</select>
          <div class="chips xs-wrap">${['admin','manager','smm','trainer'].filter(r => r!==u.role).map(r => { const on = (u.extraRoles||[]).includes(r); return `<button class="chip xs${on?' on':''}" data-act="extra-role" data-id="${u.id}" data-r="${r}" title="Совмещает должности — сотрудник появится в этой категории «Продаж и зарплаты»">${on?'✓ ':'+ '}${ROLES[r].toLowerCase()}</button>`; }).join('')}</div></td>
        <td><button class="btn sm" data-act="toggle-user" data-id="${u.id}"${u.id===S.user.id?' disabled':''}>Отключить</button></td>
        <td style="white-space:nowrap"><button class="btn sm ghost" data-act="user-edit" data-id="${u.id}">Изменить</button><button class="btn sm ghost" data-act="pass" data-id="${u.id}">Пароль</button></td></tr>`).join('')}
      </tbody></table></div>
      ${disabled.length ? `<details style="margin-top:12px"><summary class="small muted">Отключённые (${disabled.length})</summary>
        <div class="tbl-wrap" style="margin-top:8px"><table class="tbl"><tbody>
        ${disabled.map(u => `<tr class="muted"><td>${esc(u.fullName||u.name)}</td>
          <td class="small">${esc(u.phone||'—')}</td>
          <td>${ROLES[u.role]||u.role}</td>
          <td><button class="btn sm primary" data-act="toggle-user" data-id="${u.id}">Включить</button></td>
          <td><button class="btn sm ghost" data-act="user-edit" data-id="${u.id}">Изменить</button></td></tr>`).join('')}
        </tbody></table></div></details>` : ''}
      ${rejected.length ? `<p class="small muted" style="margin-top:8px">Отклонённые заявки: ${rejected.map(u => esc(u.fullName)).join(', ')}. <button class="btn ghost sm" data-act="approve" data-id="${rejected[0].id}">Восстановить первую</button></p>` : ''}
      <div class="note" style="margin-top:12px"><b>Кто что видит.</b> Владелец — всё. Совмещение (например, управляющий + администратор) добавляет права обеих должностей: человек попадает в график, отчёты и зарплату админов. Управляющий — задачи управления и команды, «Продажи и зарплата», удаляет и редактирует задачи, правит гайд и регулярные дела. Администратор — задачи команды и те, где он участник, отмечает выдачу конвертов, вносит отзывы. Любой видит задачу, если он в ней ответственный или помощник.</div>
    </div>
    <div class="card"><button class="btn" data-act="view" data-v="trainers">Открыть список тренеров</button></div></div>`;
}

/* --- Важные контакты (раздел «База»): тренера · коллаборации · поставщики и услуги --- */
/* УЧЁТ РАСХОДНИКОВ И ТОВАРОВ. Превью ограничено 160 px; большое фото
   загружается только по нажатию, через авторизованный API, без публичных ссылок. */
const inventoryReady = () => (S.data.capabilities||[]).includes('inventory-v1');
function viewInventory(){
  if (!Rules.canUseInventory(S.user)) return '<p>Нет доступа к учёту.</p>';
  if (!inventoryReady()) return '<div class="card"><h3>Учёт расходников и товаров</h3><p>Для этой вкладки требуется сервер v6. Опубликуйте новую версию Code.gs по инструкции UPDATE.md из проекта.</p></div>';
  const query = S.inventoryQuery.toLocaleLowerCase('ru');
  const items = (S.data.inventory||[]).filter(x => (S.inventoryKind==='all' || x.kind===S.inventoryKind) && `${x.name} ${x.note}`.toLocaleLowerCase('ru').includes(query));
  return `<div class="section-head"><h2>Расходники и товары</h2><button class="btn primary" data-act="inventory-edit">+ Добавить позицию</button></div>
    <div class="inventory-filters"><label>Поиск<input class="input" id="inventory-query" type="search" value="${esc(S.inventoryQuery)}" placeholder="Название или заметка"></label><label>Вид<select class="input" id="inventory-kind">${[['all','Все позиции'],['supply','Расходники'],['product','Товары']].map(([k,v])=>`<option value="${k}"${S.inventoryKind===k?' selected':''}>${v}</option>`).join('')}</select></label></div>
    <p class="small muted">Позиций: ${items.length}. Количество — текущий остаток. Дата изменения и сотрудник фиксируются автоматически.</p>
    <div class="inventory-grid">${items.map(x=>`<article class="card inventory-card">
      ${x.hasPhoto ? `<button class="inventory-photo" data-act="inventory-photo" data-id="${esc(x.id)}" aria-label="Открыть фото: ${esc(x.name)}"><img loading="lazy" width="160" height="160" src="${safeImg(x.thumbnail)}" alt="${esc(x.name)}"></button>` : '<div class="inventory-no-photo" aria-label="Нет фотографии">Нет фото</div>'}
      <div class="inventory-info"><span class="small muted">${x.kind==='supply'?'Расходник':'Товар'}</span><h3>${esc(x.name)}</h3><b>${fmtN(x.quantity)} ${esc(x.unit)}</b>
      <p class="small">Закупка: ${esc(x.purchasedAt)}<br>Внесено: ${esc(fmtDT(x.createdAt))}<br>Изменено: ${esc(fmtDT(x.updatedAt))} · ${esc(nameOf(x.updatedBy))}</p>
      ${x.note?`<p class="small inventory-note">${esc(x.note)}</p>`:''}<button class="btn sm" data-act="inventory-edit" data-id="${esc(x.id)}">Изменить</button></div></article>`).join('') || '<div class="card muted">Позиции не найдены. Добавьте первую позицию или измените поиск.</div>'}</div>`;
}
function inventoryModal(m){
  const x = m.item;
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="inventory-form" style="max-width:560px"><div class="modal-h"><h3>${x.id?'Изменить позицию':'Новая позиция'}</h3>${closeX}</div>
    <div class="field"><label for="iv-name">Название</label><input class="input" id="iv-name" value="${esc(x.name||'')}" maxlength="120" required></div>
    <div class="field"><label for="iv-kind">Вид</label><select class="input" id="iv-kind"><option value="supply">Расходник</option><option value="product"${x.kind==='product'?' selected':''}>Товар</option></select></div>
    <div class="field"><label for="iv-quantity">Текущий остаток</label><input class="input" id="iv-quantity" type="number" min="0" max="1000000000" step="any" value="${esc(x.quantity??0)}" required></div>
    <div class="field"><label for="iv-unit">Единица измерения</label><input class="input" id="iv-unit" maxlength="20" value="${esc(x.unit||'шт.')}" required></div>
    <div class="field"><label for="iv-purchased">Дата закупки</label><input class="input" id="iv-purchased" type="date" max="${todayStr()}" value="${esc(x.purchasedAt||todayStr())}" required></div>
    <div class="field"><label for="iv-note">Заметка</label><textarea class="input" id="iv-note" maxlength="500">${esc(x.note||'')}</textarea></div>
    <div class="field"><label for="iv-file">Фотография (JPEG, PNG или WebP, до 15 МБ)</label><input class="input" id="iv-file" type="file" accept="image/jpeg,image/png,image/webp"><p class="small muted">Фото автоматически уменьшается до 1000 px; нажмите превью в списке, чтобы рассмотреть.</p>
    <div id="iv-preview">${x.thumbnail?`<img class="inventory-thumb" src="${safeImg(x.thumbnail)}" alt="Превью">`:''}</div><button type="button" class="btn sm" data-act="inventory-remove-photo">Убрать фото</button></div>
    <p class="small muted">${x.updatedAt?`Последнее изменение: ${esc(fmtDT(x.updatedAt))}`:'Дата внесения появится после сохранения.'}</p>
    <div class="modal-f">${x.id && Rules.canDeleteInventory(S.user)?`<button type="button" class="btn danger" data-act="inventory-delete" data-id="${esc(x.id)}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" id="iv-save" type="submit">Сохранить</button></div></form></div>`;
}
async function inventoryImages(file){
  if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>15*1024*1024) throw new Error('Выберите JPEG, PNG или WebP размером до 15 МБ.');
  const src = await new Promise((resolve,reject)=>{ const fr=new FileReader(); fr.onload=()=>resolve(fr.result); fr.onerror=()=>reject(new Error('Не удалось прочитать файл.')); fr.readAsDataURL(file); });
  const img = await new Promise((resolve,reject)=>{ const i=new Image(); i.onload=()=>resolve(i); i.onerror=()=>reject(new Error('Не удалось открыть фотографию.')); i.src=src; });
  if (img.width*img.height>50000000) throw new Error('Слишком большое разрешение. Уменьшите фото до 50 мегапикселей.');
  const encode = (side,quality) => { const k=Math.min(1,side/Math.max(img.width,img.height)); const c=document.createElement('canvas'); c.width=Math.max(1,Math.round(img.width*k)); c.height=Math.max(1,Math.round(img.height*k)); const ctx=c.getContext('2d'); ctx.fillStyle='#fff'; ctx.fillRect(0,0,c.width,c.height); ctx.drawImage(img,0,0,c.width,c.height); return c.toDataURL('image/jpeg',quality); };
  let photo=encode(1000,0.75);
  if (photo.length>350000) photo=encode(800,0.6);
  if (photo.length>350000) photo=encode(600,0.5);
  const thumbnail=encode(160,0.6);
  if (photo.length>350000 || thumbnail.length>24000) throw new Error('Не удалось сжать фото. Выберите другой снимок.');
  return { photo, thumbnail };
}

const CONTACT_CATS = { trainer:'Тренеры', collab:'Коллаборации', vendor:'Поставщики и услуги', other:'Прочее' };
function viewContacts(){
  const canEdit = Rules.canEditContacts(S.user);
  const q = (S.contactQuery||'').trim().toLowerCase();
  const all = S.data.contacts || [];
  const list = q ? all.filter(c => [c.name, c.type, c.note, c.phone, c.tg, c.email].join(' ').toLowerCase().includes(q)) : all;
  const head = `<div class="toolbar" style="margin-bottom:14px"><h2>Важные контакты</h2><span class="spacer"></span>
    <input class="input" id="f-contacts" type="search" placeholder="Поиск: имя, услуга, телефон…" value="${esc(S.contactQuery)}" style="width:min(300px,100%)">
    ${canEdit ? '<button class="btn primary" data-act="contact-edit" data-id="">+ Контакт</button>' : ''}</div>`;
  if (!all.length) return head + `<div class="section"><div class="empty">Здесь собираем полезных людей и компании: тренера и замены, коллаборации, поставщики и услуги — визитки, чай, уборка…${canEdit ? ' Нажмите «+ Контакт», чтобы добавить первый.' : ''}</div></div>`;
  if (q && !list.length) return head + `<div class="section"><div class="empty">По запросу ничего не найдено.</div></div>`;
  /* Карточка контакта: имя + тип услуги, контакты, заметка, кнопки действия */
  const card = c => `<div class="ct-card">
    <div class="ct-head"><b>${esc(c.name)}</b>${c.type ? `<span class="tag">${esc(c.type)}</span>` : ''}</div>
    <div class="small muted">${[c.phone, c.tg ? '@' + esc(c.tg) : '', c.email].filter(Boolean).join(' · ') || 'контактов не указано'}</div>
    ${c.note ? `<div class="small" style="margin-top:4px">${esc(c.note)}</div>` : ''}
    <div class="toolbar" style="margin-top:8px">
      ${c.phone ? `<a class="btn sm" href="tel:${esc(String(c.phone).replace(/[^\d+]/g,''))}">Позвонить</a>` : ''}
      ${c.tg ? `<a class="btn sm" href="https://t.me/${encodeURIComponent(c.tg)}" target="_blank" rel="noopener">Telegram</a>` : ''}
      ${c.email ? `<a class="btn sm" href="mailto:${esc(c.email)}">Почта</a>` : ''}
      ${canEdit ? `<span class="spacer"></span><button class="btn ghost sm" data-act="contact-edit" data-id="${c.id}">Изменить</button>` : ''}
    </div></div>`;
  const sec = cat => {
    const items = list.filter(c => c.cat===cat);
    if (!items.length && q) return '';
    if (cat==='vendor'){
      /* Поставщики и услуги группируются по типу (визитки, чай, уборка…) */
      const types = [...new Set(items.map(c => c.type || 'Без типа'))].sort((a,b) => a.localeCompare(b,'ru'));
      return `<div class="section"><div class="sec-h"><span class="eyebrow">Поставщики и услуги</span><span class="muted small num">${items.length}</span><span class="line"></span></div>
        ${types.map(t => `<div class="ct-sub">${esc(t)}</div><div class="ct-grid">${items.filter(c => (c.type||'Без типа')===t).map(card).join('')}</div>`).join('')}
        ${!items.length ? '<div class="empty">Добавьте типографию, поставщика чая, клининг…</div>' : ''}</div>`;
    }
    const hints = { trainer:'Наши и внешние тренера: замены, подмены, новые направления.', collab:'Взаимные промо, совместные события, подарочные партнёры.', other:'Всё остальное, что важно держать под рукой.' };
    return `<div class="section"><div class="sec-h"><span class="eyebrow">${CONTACT_CATS[cat]}</span><span class="muted small num">${items.length}</span><span class="line"></span></div>
      ${!q ? `<p class="small muted">${hints[cat]}</p>` : ''}
      <div class="ct-grid">${items.map(card).join('') || '<div class="empty">Пока пусто.</div>'}</div></div>`;
  };
  return head + sec('trainer') + sec('collab') + sec('vendor') + sec('other');
}

/* --- Модальные окна --- */
const closeX = '<button type="button" class="iconbtn" data-act="close" aria-label="Закрыть">✕</button>';
function renderModal(){
  const m = S.modal;
  if (m.type==='inventory') return inventoryModal(m);
  if (m.type==='inventory-photo') return `<div class="overlay" data-act="close-bg"><div class="modal"><div class="modal-h"><h3>Фото позиции</h3>${closeX}</div><img class="inventory-full" src="${safeImg(m.photo)}" alt="Фотография позиции"></div></div>`;
  if (m.type==='task') return taskModal(m);
  if (m.type==='export') return exportModal(m);
  if (m.type==='pass') return `<div class="overlay" data-act="close-bg"><form class="modal" id="pass-form" data-id="${m.id}" style="max-width:420px"><div class="modal-h"><h3>Новый пароль · ${esc(nameOf(m.id))}</h3>${closeX}</div>
    <div class="field"><label for="pw-1">Пароль (от 12 символов)</label><input class="input" id="pw-1" type="password" minlength="12" required autocomplete="new-password"></div>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
  /* Смена СВОЕГО пароля (профиль → «Сменить пароль») */
  if (m.type==='changepass') return `<div class="overlay" data-act="close-bg"><form class="modal" id="changepass-form" style="max-width:420px"><div class="modal-h"><h3>Сменить мой пароль</h3>${closeX}</div>
    <div class="field"><label for="cp-0">Старый пароль</label><input class="input" id="cp-0" type="password" autocomplete="current-password" required></div>
    <div class="field"><label for="cp-1">Новый пароль (от 12 символов)</label><input class="input" id="cp-1" type="password" minlength="12" autocomplete="new-password" required></div>
    <div class="field"><label for="cp-2">Новый пароль ещё раз</label><input class="input" id="cp-2" type="password" minlength="12" autocomplete="new-password" required></div>
    <p class="small muted">После смены пароля все другие устройства, где вы были в панели, попросят вход заново.</p>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сменить</button></div></form></div>`;
  /* Важные контакты: добавление/редактирование */
  if (m.type==='contact') return contactModal(m);
  if (m.type==='confirm') return `<div class="overlay" data-act="close-bg"><div class="modal" style="max-width:440px"><h3>${esc(m.title)}</h3><p class="muted">${esc(m.text)}</p>${m.confirmMonth?`<label class="field">Введите ${esc(m.confirmMonth)} для подтверждения<input class="input" id="income-reset-month" autocomplete="off" placeholder="ГГГГ-ММ"></label>`:''}
    <div class="modal-f"><button class="btn" data-act="close">Отмена</button><button class="btn primary" data-act="confirm-yes" style="background:var(--st-over);border-color:var(--st-over);color:#fff">${esc(m.yes||'Удалить')}</button></div></div></div>`;
  if (m.type==='confirm-chain') {
    const isRec = !!m.task.recurringId;
    return `<div class="overlay" data-act="close-bg">
      <div class="modal" style="max-width:480px">
        <div class="modal-h"><h3>${esc(m.title)}</h3>${closeX}</div>
        <p class="muted">${esc(m.text)}</p>
        <div style="display:flex;flex-direction:column;gap:8px;margin:12px 0">
          <button class="btn" data-act="do-del-single" data-id="${m.task.id}">Удалить только эту задачу</button>
          <button class="btn danger" data-act="do-del-chain" data-id="${m.task.id}">
            ${isRec ? 'Удалить всю серию и будущие повторения' : 'Удалить всю цепочку связанных задач'}
          </button>
        </div>
        <div class="modal-f"><button class="btn ghost" data-act="close">Отмена</button></div>
      </div>
    </div>`;
  }
  if (m.type==='tpls') return tplsModal();
  if (m.type==='ntf') return notifModal();
  if (m.type==='notifyset') return notifySetModal();
  if(m.type==='event')return eventModal(m);
  if(m.type==='eventinfo'){const e=(S.data.events||[]).find(e=>e.id===m.id);return `<div class="overlay" data-act="close-bg"><div class="modal" style="max-width:780px"><div class="modal-h"><h3>Событие</h3>${closeX}</div>${e?eventCard(e,true):'<p>Событие не найдено.</p>'}</div></div>`;}
  if (m.type==='shifts') return shiftsModal(m);
  if (m.type==='move') return moveModal(m);
  if (m.type==='adduser') return addUserModal(m);
  if (m.type==='cfgren'){ const it = S.data.finConfig[m.kind].find(x => x.k===m.k) || {};
    return `<div class="overlay" data-act="close-bg"><form class="modal" id="cfgren-form" style="max-width:460px"><div class="modal-h"><h3>Переименовать</h3>${closeX}</div>
      <div class="field"><label for="cr-n">Название</label><input class="input" id="cr-n" value="${esc(it.name||'')}" required></div>
      ${m.kind==='income' ? `<div class="field"><label for="cr-g">Группа</label><input class="input" id="cr-g" value="${esc(it.group||'')}" list="cr-groups"><datalist id="cr-groups">${[...new Set(S.data.finConfig.income.map(x => x.group))].map(g => `<option value="${esc(g)}">`).join('')}</datalist></div>` : ''}
      <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`; }
  if (m.type==='repfields') return repFieldsModal(m);
  if (m.type==='tpl') return tplModal(m.tpl || {});
  if (m.type==='import') return importModal(m);
  if (m.type==='user') return userModal(m);
  if (m.type==='preset') return presetModal(m);
  if (m.type==='copymonth') return copyMonthModal();
  if (m.type==='trainer') return trainerModal(m);
  if (m.type==='sale') return saleModal(m);
  if (m.type==='penalty') return penaltyModal(m);
  if (m.type==='img') return `<div class="overlay" data-act="close-bg" style="align-items:center"><div class="modal wide" style="padding:12px"><img src="${esc(m.src)}" alt="Фото к шагу" style="width:100%;border-radius:10px"><div class="modal-f"><button class="btn" data-act="close">Закрыть</button></div></div></div>`;
  return '';
}

const dayChips = (name, days) => `<div class="chips" id="${name}">${[1,2,3,4,5,6,0].map(d=>`<label class="chip${days.includes(d)?' on':''}"><input type="checkbox" value="${d}"${days.includes(d)?' checked':''} hidden>${DOW[d]}</label>`).join('')}</div>`;
/* Модалка контакта: категория задаётся чипами, для «услуг» — свободный тип (визитки, чай…) с подсказкой из уже введённых */
function contactModal(m){
  const c = m.c || { cat:'vendor', type:'', name:'', phone:'', tg:'', email:'', note:'' };
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="contact-form" data-id="${esc(c.id||'')}" style="max-width:540px">
    <div class="modal-h"><h3>${c.id ? 'Изменить контакт' : 'Новый контакт'}</h3>${closeX}</div>
    <div class="field"><span class="small muted" style="font-weight:600">Категория</span><div class="chips" id="cf-cat">
      ${Object.entries(CONTACT_CATS).map(([k,v]) => `<label class="chip${c.cat===k?' on':''}"><input type="radio" name="cf-cat" value="${k}"${c.cat===k?' checked':''} hidden>${v}</label>`).join('')}</div></div>
    <div class="field"><label for="cf-name">Название или имя *</label><input class="input" id="cf-name" required maxlength="120" value="${esc(c.name)}" placeholder="Типография «ПринтШоп», Ирина — хатха-йога…"></div>
    <div class="field"><label for="cf-type">Тип / чем занимается</label><input class="input" id="cf-type" maxlength="60" value="${esc(c.type)}" placeholder="Визитки, чай, уборка, фотограф…" list="cf-types">
      <datalist id="cf-types">${[...new Set((S.data.contacts||[]).filter(x => x.cat==='vendor').map(x => x.type).filter(Boolean))].map(t => `<option value="${esc(t)}">`).join('')}</datalist></div>
    <div class="grid3">
      <div class="field"><label for="cf-phone">Телефон</label><input class="input" id="cf-phone" type="tel" maxlength="30" value="${esc(c.phone)}" placeholder="+7 900 123-45-67"></div>
      <div class="field"><label for="cf-tg">Telegram</label><input class="input" id="cf-tg" maxlength="60" value="${esc(c.tg)}" placeholder="@username"></div>
      <div class="field"><label for="cf-email">Почта</label><input class="input" id="cf-email" type="email" maxlength="120" value="${esc(c.email)}" placeholder="name@mail.ru"></div></div>
    <div class="field"><label for="cf-note">Заметка</label><textarea class="input" id="cf-note" maxlength="500" rows="2" placeholder="Условия, сроки, скидки, с кем говорить…">${esc(c.note)}</textarea></div>
    <div class="modal-f">${c.id ? `<button type="button" class="btn danger" data-act="contact-del" data-id="${esc(c.id)}">Удалить</button>` : ''}<span class="spacer"></span>
      <button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}
const peopleOptions = (cur, emptyLabel, onlySmm) => `<option value="">${emptyLabel}</option>` + S.data.users.filter(u => u.active && u.status==='active' && (!onlySmm || hasRole(u,'smm')))
  .map(u => `<option value="${u.id}"${cur===u.id?' selected':''}>${esc(u.name)} · ${rolesOf(u).map(r => ROLES[r].toLowerCase()).join(' + ')}</option>`).join('');
const parentCandidates = t => S.data.tasks.filter(x => x.id!==t.id && !x.parentId && !x.recurringId && isOpen(x) && !(t.id && x.parentId===t.id))
  .sort((a,b) => mineRank(a)-mineRank(b) || a.title.localeCompare(b.title,'ru'));

function linkedSection(t, canEdit){
  const kids = childrenOf(t.id);
  const cands = canEdit ? S.data.tasks.filter(x => x.id!==t.id && !x.parentId && !x.recurringId && isOpen(x) && !hasLinks(x) && x.id!==t.parentId) : [];
  if (!kids.length && !canEdit) return '';
  if (t.parentId && !kids.length) return '';
  return `<div class="field"><span class="small muted" style="font-weight:600">Связанные задачи${kids.length?` · выполнено ${kids.filter(k=>k.status==='done').length} из ${kids.filter(k=>k.status!=='cancel').length}`:''}</span>
    ${kids.length ? linkBar(t) + `<div class="kids">${kids.map(k => `<div class="kid"><span class="badge b-${dispStatus(k)}">${STATUS[dispStatus(k)]}</span><span class="kt" data-act="edit" data-id="${k.id}">${esc(k.title)}</span>
      <span class="small muted">${k.assignee?esc(nameOf(k.assignee)):'Админ смены'} · до ${fmtDayShort(k.due)}</span>${canEdit?`<button type="button" class="btn ghost sm" data-act="unlink" data-id="${k.id}">отвязать</button>`:''}</div>`).join('')}</div>`
      : '<p class="small muted">Свяжите с этой задачей другие — прогресс будет считаться по их выполнению.</p>'}
    ${canEdit ? `<div class="toolbar"><button type="button" class="btn sm" data-act="new-child" data-id="${t.id}">+ Новая связанная задача</button>
      ${cands.length ? `<select class="input pill" id="link-existing" data-id="${t.id}" aria-label="Привязать существующую задачу"><option value="">Привязать существующую…</option>${cands.map(c => `<option value="${c.id}">${esc(c.title.slice(0,60))}</option>`).join('')}</select>` : ''}</div>` : ''}</div>`;
}

/* Файлы скачиваются только через API с повторной проверкой доступа к задаче. */
function taskAttachments(t){
  if(!(S.data.capabilities||[]).includes('task-files-v1')) return '<p class="small muted">Фото и файлы станут доступны после публикации сервера v7. Обновите существующее развертывание Apps Script новой версией.</p>';
  if(!t.id) return '<p class="small muted">Чтобы прикрепить фото или файл, сначала сохраните задачу.</p>';
  const edit=Rules.canEditTask(S.user,t)||isParticipant(S.user,t);
  return `<section class="task-attachments"><h4>Фото и файлы · ${(t.attachments||[]).length}/8</h4>
    ${(t.attachments||[]).map(file=>`<div class="attachment-row"><div><b>${esc(file.name)}</b><span class="small muted">${Math.ceil(file.size/1024)} КБ · ${esc(nameOf(file.by))} · ${esc(fmtDT(file.at))}</span></div><button class="btn sm" type="button" data-act="attachment-download" data-task="${esc(t.id)}" data-id="${esc(file.id)}">${file.mime.startsWith('image/')?'Открыть фото':'Скачать'}</button>${Rules.canDeleteTask(S.user,t)||file.by===S.user.id?`<button class="btn ghost sm" type="button" data-act="attachment-delete" data-task="${esc(t.id)}" data-id="${esc(file.id)}" aria-label="Удалить вложение">✕</button>`:''}</div>`).join('')||'<p class="muted small">Вложений пока нет.</p>'}
    ${edit?`<label class="btn sm attachment-pick">Добавить фото или файл<input type="file" id="task-attachment-input" data-task="${esc(t.id)}" accept="image/jpeg,image/png,image/webp,application/pdf,text/plain,text/csv,.txt,.csv" multiple></label><p class="small muted">JPEG, PNG, WebP, PDF, TXT, CSV. Фото сжимаются; каждый сохранённый файл — до 1 МБ, всего до 4 МБ. Документы Word/Excel экспортируйте в PDF.</p>`:''}</section>`;
}
async function readTaskFile(file){
  if(['image/jpeg','image/png','image/webp'].includes(file.type)) {
    const img=await inventoryImages(file);
    return {name:file.name.replace(/\.[^.]+$/,'')+'.jpg',mime:'image/jpeg',data:img.photo.split(',')[1]};
  }
  if(file.size>1048576) throw new Error('Размер документа — не больше 1 МБ.');
  const result=await new Promise((ok,bad)=>{const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>bad(new Error('Не удалось прочитать файл.'));reader.readAsDataURL(file);});
  const spec=attachmentSpec({name:file.name,data:String(result).split(',')[1]});if(!spec) throw new Error('Разрешены PDF, TXT, CSV и фотографии. Проверьте формат файла.');return spec;
}
function taskModal(m){
  const t = m.task; const isNew = !t.id;
  const canEdit = isNew || !t.eventRoot&&Rules.canEditTask(S.user, t);
  const canDel = !isNew && Rules.canDeleteTask(S.user, t);
  const locked = !isNew && Rules.isLockedFor(S.user, t);
  const levels = Rules.createLevels(S.user).concat(t.level && !Rules.createLevels(S.user).includes(t.level) ? [t.level] : []);
  const lvl = t.level || levels[levels.length-1];
  const smmSelf = lvl==='smm' && !isOwner(S.user) && !isManager(S.user); // СММ ставит задачу только себе
  const canRepeat = isNew && Rules.canEditTemplates(S.user) && !t.parentId;
  const parent = t.parentId ? S.data.tasks.find(x => x.id===t.parentId) : null;
  const blocks = [...new Set(S.data.tasks.map(x => x.block).filter(Boolean))].filter(b => b!=='Регулярно');
  const footerInfo = !isNew ? `<div class="small muted">Создал(а) ${esc(nameOf(t.createdBy))} · ${fmtDT(t.createdAt)}${t.late?' · <span style="color:var(--st-over)">сделано с опозданием</span>':''}</div>
      ${t.history?.length ? `<details class="hist-d"><summary class="small">История изменений · ${t.history.length}</summary><div class="hist">${[...t.history].reverse().map(h => `<div><b>${fmtDT(h.at)}</b> ${esc(nameOf(h.by))}: ${esc(h.text)}</div>`).join('')}</div></details>` : ''}` : '';
  if (!canEdit){
    // Просмотр: админ меняет статус, пишет комментарии; редактировать поля могут владелец, управляющий и автор
    const ds = dispStatus(t);
    return `<div class="overlay" data-act="close-bg"><div class="modal" id="task-view"><div class="modal-h"><h3>${esc(t.title)}</h3>${closeX}</div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center"><span class="badge b-${ds}">${STATUS[ds]}</span>${t.late?'<span class="tag late">сделано с опозданием</span>':''}${t.block?`<span class="tag">${esc(t.block)}</span>`:''}</div>
      ${t.desc ? `<p>${esc(t.desc)}</p>` : ''}
      <dl class="dl"><dt>Ответственный</dt><dd>${t.assignee?esc(nameOf(t.assignee)):'Админ смены'}</dd>${t.helper?`<dt>Помощник</dt><dd>${esc(nameOf(t.helper))}</dd>`:''}
        <dt>Старт</dt><dd>${fmtDay(t.start||t.due)}</dd><dt>Срок</dt><dd>${fmtDay(t.due)}, ${t.dueTime}</dd><dt>Приоритет</dt><dd>${PRIO[t.priority]}</dd>
        ${parent?`<dt>Часть задачи</dt><dd><span class="tag link" data-act="edit" data-id="${parent.id}">${esc(parent.title)}</span></dd>`:''}</dl>
      ${locked ? `<div class="note warn">Задачу закрыл(а) ${esc(nameOf(t.doneBy))}. Снять «Готово» может только он(а), автор или владелец. Вы можете вернуть её в работу.</div>` : ''}
      ${t.checklist?.length ? checklistBlock(t, true) : ''}
      ${linkedSection(t, false)}
      ${movesList(t)}
      ${taskAttachments(t)}${commentsBlock(t)}
      ${footerInfo}
      <div class="modal-f">${isOpen(t) ? `<button class="btn" data-act="move" data-id="${t.id}">Перенести</button>` : ''}${isOpen(t) ? `<button class="btn primary" data-act="quick-done" data-id="${t.id}">✓ Готово</button>` : t.status==='done' ? `<button class="btn" data-act="reopen" data-id="${t.id}">Вернуть в работу</button>` : ''}<span class="spacer"></span><button class="btn" data-act="close">Закрыть</button></div></div></div>`;
  }
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="task-form" data-id="${esc(t.id||'')}" novalidate>
    <div class="modal-h"><h3>${isNew?(t.parentId?'Новая связанная задача':'Новая задача'):'Редактирование задачи'}</h3>${closeX}</div>
    ${locked ? `<div class="note warn">Задачу закрыл(а) ${esc(nameOf(t.doneBy))}. Снять «Готово» может только он(а), автор или владелец. Вы можете вернуть её в работу.</div>` : ''}
    <div class="field"><label for="tf-title">Название</label><input class="input" id="tf-title" value="${esc(t.title)}" required maxlength="160"></div>
    <div class="field"><label for="tf-desc">Что конкретно сделать</label><textarea class="input" id="tf-desc" rows="3">${esc(t.desc)}</textarea></div>
    <div class="grid3">
      <div class="field"><label for="tf-level">Раздел (кто видит)</label><select class="input" id="tf-level"${t.recurringId?' disabled':''}>${levels.map(l=>`<option value="${l}"${lvl===l?' selected':''}>${LEVELS[l]}</option>`).join('')}</select></div>
      <div class="field"><label for="tf-ass">Ответственный</label><select class="input" id="tf-ass">${smmSelf ? `<option value="${S.user.id}" selected>${esc(S.user.name)} (вы)</option>` : peopleOptions(t.assignee, lvl==='team'?'Админ смены':'Не назначен', lvl==='smm')}</select></div>
      <div class="field"><label for="tf-help">Помощник</label><select class="input" id="tf-help">${smmSelf ? '<option value="">—</option>' : peopleOptions(t.helper, '—')}</select></div>
    </div>
    <p class="small muted" style="margin-top:-4px">Ответственный и помощник видят задачу, даже если раздел выше их роли.</p>
    ${canRepeat ? `<label class="repeat-toggle"><input type="checkbox" id="tf-repeat"${m.repeat?' checked':''}> <span><b>Регулярная задача</b> — повторять по дням недели</span></label>
      ${m.repeat ? `<div class="field">${dayChips('tf-days', m.days || [1,2,3,4,5])}</div>` : ''}` : ''}
    <div class="grid3">
      ${m.repeat ? '' : `<div class="field"><label for="tf-start">Старт</label><input class="input" id="tf-start" type="date" value="${t.start||t.due}"></div>
      <div class="field"><label for="tf-due">Срок</label><input class="input" id="tf-due" type="date" value="${t.due}" required></div>`}
      <div class="field"><label for="tf-time">Дедлайн, время</label><input class="input" id="tf-time" type="time" value="${t.dueTime}" required></div>
      <div class="field"><label for="tf-prio">Приоритет</label><select class="input" id="tf-prio">${Object.entries(PRIO).map(([k,v])=>`<option value="${k}"${t.priority===k?' selected':''}>${v}</option>`).join('')}</select></div>
      ${m.repeat ? '' : `<div class="field"><label for="tf-status">Статус</label><select class="input" id="tf-status">${['todo','work','wait','done','cancel'].map(s=>`<option value="${s}"${t.status===s?' selected':''}${locked&&s!=='work'&&s!=='done'?' disabled':''}>${STATUS[s]}</option>`).join('')}</select></div>`}
      <div class="field"><label for="tf-block">Блок (тема)</label><input class="input" id="tf-block" list="tf-blocks" value="${esc(t.block==='Регулярно'?'':t.block)}" placeholder="Продажи, Новый год…"><datalist id="tf-blocks">${blocks.map(b=>`<option value="${esc(b)}">`).join('')}</datalist></div>
    </div>
    ${m.repeat || hasLinks(t) ? '' : parentPicker(t)}
    ${(isOwner(S.user) || isManager(S.user)) && !hasLinks(t) ? checklistEditor(m, t.checklist) : (t.checklist?.length && !isNew ? checklistBlock(t, true) : '')}
    ${!isNew && !t.parentId && !t.checklist?.length ? linkedSection(t, true) : ''}
    ${!isNew ? movesList(t) : ''}
    ${isNew ? taskAttachments(t) : ''}
    ${isNew && m.repeat ? '' : isNew ? `<div class="field"><label for="tf-com">Комментарий</label><textarea class="input" id="tf-com" rows="2" placeholder="Необязательно: уточнение, ссылка, договорённость"></textarea></div>` : taskAttachments(t)+commentsBlock(t)}
    ${footerInfo}
    <div id="tf-err" class="small" style="color:var(--st-over)" role="alert"></div>
    <div class="modal-f">${canDel?`<button type="button" class="btn danger" data-act="del-task" data-id="${t.id}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">${isNew?(m.repeat?'Создать регулярную':'Создать'):'Сохранить'}</button></div>
  </form></div>`;
}

function movesList(t){
  if (!t.moves?.length) return '';
  return `<div class="field"><span class="small muted" style="font-weight:600">Переносы · ${t.moves.length}</span><div class="moves">${t.moves.map(x => `<div><b>${fmtDayShort(x.from)} ${x.fromTime} → ${fmtDayShort(x.to)} ${x.toTime}</b> · ${esc(nameOf(x.by))}, ${fmtDT(x.at)}${x.reason?` · ${esc(x.reason)}`:''}</div>`).join('')}</div></div>`;
}
function moveModal(m){
  const t = S.data.tasks.find(x => x.id===m.id); const T = todayStr(); const base = t.due < T ? T : t.due;
  const nextMon = (() => { const d = parseYmd(base); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7)); return ymd(d); })();
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="move-form" data-id="${t.id}" style="max-width:480px"><div class="modal-h"><h3>Перенести задачу</h3>${closeX}</div>
    <p><b>${esc(t.title)}</b><br><span class="small muted">Сейчас: ${fmtDay(t.due)}, ${t.dueTime}${t.moves?.length?` · уже переносили ${t.moves.length} раз`:''}</span></p>
    <div class="chips"><button type="button" class="chip" data-act="mv-quick" data-d="${addDays(T,1)}">Завтра</button><button type="button" class="chip" data-act="mv-quick" data-d="${addDays(base,2)}">+2 дня</button><button type="button" class="chip" data-act="mv-quick" data-d="${nextMon}">Следующий пн</button><button type="button" class="chip" data-act="mv-quick" data-d="${addDays(base,7)}">Через неделю</button></div>
    <div class="grid2"><div class="field"><label for="mv-d">Новая дата</label><input class="input" type="date" id="mv-d" value="${addDays(base,1)}" required></div><div class="field"><label for="mv-t">Время</label><input class="input" type="time" id="mv-t" value="${t.dueTime}"></div></div>
    <div class="field"><label for="mv-r">Причина (необязательно)</label><input class="input" id="mv-r" maxlength="200" placeholder="Например: клиент перенёс встречу"></div>
    <p class="small muted">Перенос отметится на карточке и в истории задачи: кто, когда и с какой даты.</p>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Перенести</button></div></form></div>`;
}
/* «Входит в общую задачу»: поиск по названию — начните вводить текст */
function parentPicker(t){
  const cands = parentCandidates(t); const cur = cands.find(p => p.id===t.parentId) || S.data.tasks.find(p => p.id===t.parentId);
  return `<div class="field pp"><label for="tf-parent-q">Входит в общую задачу</label>
    <input class="input" id="tf-parent-q" autocomplete="off" placeholder="Начните вводить название… (пусто — самостоятельная задача)" value="${esc(cur?.title||'')}">
    <input type="hidden" id="tf-parent" value="${esc(t.parentId||'')}">
    <div class="pp-list" id="pp-list" hidden></div></div>`;
}
function parentMatches(q, t){
  const norm = x => x.toLowerCase().replace(/ё/g,'е'); const words = norm(q).split(/\s+/).filter(Boolean);
  return parentCandidates(t).filter(p => words.every(w => norm(p.title).includes(w))).slice(0,8);
}
/* Пункты задачи — каждый в своём поле; при выполнении у каждого свой ползунок */
function checklistEditor(m, list){
  if (!m.cl) m.cl = (list||[]).map((x,i) => typeof x==='string' ? { id:'n'+i+Date.now().toString(36), text:x, p:0, done:false } : { ...x });
  return `<div class="field" id="cle-box"><span class="small muted" style="font-weight:600">Пункты задачи (подзадачи) — необязательно</span>
    <div class="cle">${m.cl.map((x,i) => `<div class="cle-row"><span class="cle-n">${i+1}</span><input class="input" data-cle="${i}" value="${esc(x.text)}" placeholder="Например: проверить чистоту зеркал" aria-label="Пункт ${i+1}">
      ${x.p ? `<span class="small muted num">${itemP(x)}%</span>` : ''}<button type="button" class="iconbtn sm" data-act="cle-up" data-i="${i}" aria-label="Выше"${i===0?' disabled':''}>↑</button><button type="button" class="iconbtn sm" data-act="cle-del" data-i="${i}" aria-label="Удалить пункт ${i+1}">✕</button></div>`).join('')}</div>
    <button type="button" class="btn sm" data-act="cle-add" style="align-self:flex-start">+ Пункт</button>
    <span class="small muted">Если пункты есть, каждый выполняется своим ползунком или галочкой в любом порядке, общий прогресс считается сам.</span></div>`;
}
/* Перерисовать только список пунктов, не трогая остальные поля формы */
function redrawCl(){ const box = document.getElementById('cle-box'); if (box) box.outerHTML = checklistEditor(S.modal); }
function addUserModal(m){
  const d = m.d || (m.d = { role:'admin', extra:[], avatar:'' });
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="adduser-form" style="max-width:600px"><div class="modal-h"><h3>Новый сотрудник</h3>${closeX}</div>
    <p class="small muted">Сотрудник сможет войти сразу, без подтверждения. Передайте ему логин и временный пароль — сменить пароль можно в «Команда» → «Пароль».</p>
    <div class="field"><label for="au-fio">ФИО</label><input class="input" id="au-fio" required placeholder="Фамилия Имя Отчество"></div>
    <div class="field"><span class="small muted" style="font-weight:600">Роль</span><div class="chips">${Object.entries(ROLES).map(([k,v]) => `<label class="chip${d.role===k?' on':''}"><input type="radio" name="au-role" value="${k}"${d.role===k?' checked':''} hidden>${v}</label>`).join('')}</div></div>
    <div class="field"><span class="small muted" style="font-weight:600">Совмещает (необязательно)</span><div class="chips">${['admin','manager','smm','trainer'].map(r => `<label class="chip${d.extra.includes(r)?' on':''}"><input type="checkbox" name="au-extra" value="${r}"${d.extra.includes(r)?' checked':''} hidden>${ROLES[r]}</label>`).join('')}</div></div>
    <div class="grid2"><div class="field"><label for="au-ph">Телефон</label><input class="input" id="au-ph" type="tel" inputmode="tel" placeholder="+7 900 123-45-67"></div>
      <div class="field"><label for="au-em">Почта</label><input class="input" id="au-em" type="email" placeholder="name@mail.ru"></div>
      <div class="field"><label for="au-lg">Логин для входа</label><input class="input" id="au-lg" autocomplete="off" placeholder="по умолчанию — почта"></div>
      <div class="field"><label for="au-pw">Временный пароль</label><input class="input" id="au-pw" minlength="12" autocomplete="new-password" value="${esc(m.pw || (m.pw = 'Sp!'+Array.from(crypto.getRandomValues(new Uint8Array(18)),n=>'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789'[n%55]).join('')))}" required></div></div>
    <div class="field"><span class="small muted" style="font-weight:600">Аватар</span>${avatarPicker(d.avatar, 'au-avatar')}</div>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Добавить</button></div></form></div>`;
}
function commentsBlock(t){
  const list = t.comments || [];
  return `<div class="field" id="cmt-block"><span class="small muted" style="font-weight:600">Комментарии${list.length?` · ${list.length}`:''}</span>
    ${list.length ? `<div class="cmts" id="cmt-list">${list.map(c => `<div class="cmt${c.by===S.user.id?' mine':''}">${ava(c.by,true)}<div class="bubble"><div class="small"><b>${esc(nameOf(c.by))}</b> <span class="muted">${fmtDT(c.at)}</span>
      ${Rules.canDeleteComment(S.user,c)?`<button type="button" class="btn ghost sm" style="min-height:0;padding:0 6px;float:right" data-act="del-comment" data-id="${t.id}" data-cid="${c.id}">удалить</button>`:''}</div><p>${esc(c.text)}</p></div></div>`).join('')}</div>`
      : '<p class="small muted">Пока без комментариев. Напишите, что сделано, что мешает или о чём договорились.</p>'}
    <div class="cmt-new"><textarea class="input" id="cmt-text" rows="2" maxlength="1000" placeholder="Написать комментарий… (Ctrl+Enter — отправить)"></textarea><button type="button" class="btn primary" data-act="add-comment" data-id="${t.id}">Отправить</button></div></div>`;
}

function tplsModal(){
  const list = S.data.templates.slice().sort((a,b) => (b.active-a.active) || a.dueTime.localeCompare(b.dueTime));
  return `<div class="overlay" data-act="close-bg"><div class="modal wide"><div class="modal-h"><h3>Регулярные дела</h3>${closeX}</div>
    <p class="small muted">Создаются сами на ${CONFIG.GEN_DAYS_AHEAD} дней вперёд в выбранные дни. Изменения применяются к будущим, ещё не начатым делам.</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дело</th><th>Дни</th><th>Кто</th><th>До</th><th>Раздел</th><th></th></tr></thead><tbody>
    ${list.map(t => `<tr class="${t.active?'':'muted'}"><td><b>${esc(t.title)}</b>${t.active?'':' <span class="tag">на паузе</span>'}</td><td class="small">${t.days.length===7?'каждый день':t.days.slice().sort((a,b)=>((a+6)%7)-((b+6)%7)).map(d=>DOW[d]).join(', ')}</td>
      <td>${t.assignee?esc(nameOf(t.assignee)):'Админ смены'}</td><td class="num">${t.dueTime}</td><td class="small">${LEVELS[t.level]}</td>
      <td style="white-space:nowrap"><button class="btn sm ghost" data-act="tpl-edit" data-id="${t.id}">Изменить</button><button class="btn sm ghost" data-act="toggle-tpl" data-id="${t.id}">${t.active?'Пауза':'Включить'}</button></td></tr>`).join('')}
    </tbody></table></div>
    <div class="modal-f"><button class="btn" data-act="close">Закрыть</button><button class="btn primary" data-act="tpl-edit" data-id="">+ Регулярное дело</button></div></div></div>`;
}
function tplModal(tp){
  const levels = Rules.levelsFor(S.user);
  const days = tp.days || [1,2,3,4,5,6,0];
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="tpl-form" data-id="${esc(tp.id||'')}"><div class="modal-h"><h3>${tp.id?'Регулярное дело':'Новое регулярное дело'}</h3>${closeX}</div>
    <div class="field"><label for="rp-t">Название</label><input class="input" id="rp-t" value="${esc(tp.title||'')}" required></div>
    <div class="field"><label for="rp-d">Описание</label><input class="input" id="rp-d" value="${esc(tp.desc||'')}"></div>
    ${checklistEditor(S.modal, (tp.checklist||[]).map(text => ({ text })))}
    <div class="field"><span class="small muted" style="font-weight:600">Дни недели</span>${dayChips('rp-days', days)}</div>
    <div class="grid2"><div class="field"><label for="rp-l">Раздел</label><select class="input" id="rp-l">${levels.map(l=>`<option value="${l}"${(tp.level||'team')===l?' selected':''}>${LEVELS[l]}</option>`).join('')}</select></div>
    <div class="field"><label for="rp-a">Ответственный</label><select class="input" id="rp-a">${peopleOptions(tp.assignee||'', 'Админ смены')}</select></div>
    <div class="field"><label for="rp-h">Помощник</label><select class="input" id="rp-h">${peopleOptions(tp.helper||'', '—')}</select></div>
    <div class="field"><label for="rp-tm">До (время)</label><input class="input" id="rp-tm" type="time" value="${tp.dueTime||CONFIG.DEFAULT_DUE_TIME}"></div>
    <div class="field"><label for="rp-p">Приоритет</label><select class="input" id="rp-p">${Object.entries(PRIO).map(([k,v])=>`<option value="${k}"${(tp.priority||'mid')===k?' selected':''}>${v}</option>`).join('')}</select></div></div>
    <div class="modal-f">${tp.id?`<button type="button" class="btn danger" data-act="tpl-del" data-id="${tp.id}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="tpls">Назад</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}
/* Отдельные права на дни рождения позволяют управляющему вести даты,
   не открывая ему изменение ролей, паролей и доступа сотрудников. */
function birthdayRow(u){
  const md=birthdayMD(u.birthDate),has=!!u.birthDate,year=u.birthDate?.length===10?u.birthDate.slice(0,4):'';
  return `<form class="birthday-row" data-birthday="${esc(u.recordId)}" data-person-kind="${u.personKind}"><b>${esc(u.fullName||u.name)}</b><div class="birthday-date"><label>День<input class="input" name="day" type="number" min="1" max="31" value="${has?Number(md.slice(3)):''}" required></label><label>Месяц<select class="input" name="month">${MONTHS.map((m,i)=>`<option value="${i+1}"${has&&Number(md.slice(0,2))===i+1?' selected':''}>${m}</option>`).join('')}</select></label><label>Год (необязательно)<input class="input" name="year" type="number" min="1900" max="${todayStr().slice(0,4)}" value="${year}" placeholder="Без года"></label></div><div class="toolbar"><button class="btn sm" type="submit">Сохранить</button>${has?`<button class="btn sm ghost" type="button" data-act="birthday-clear" data-id="${esc(u.recordId)}" data-kind="${u.personKind}">Удалить дату</button>`:''}</div></form>`;
}
function viewBirthdays(){
  if(!canManageBirthdays(S.user))return '<p>Доступ только владельцу и управляющему.</p>';
  const st=S.data.notify||{},people=birthdayStaff(S.data).filter(u=>u.active&&u.status==='active').sort((a,b)=>(a.birthDate?birthdayMD(a.birthDate):'99-99').localeCompare(b.birthDate?birthdayMD(b.birthDate):'99-99')||(a.fullName||a.name).localeCompare(b.fullName||b.name,'ru'));
  return `<div><h2>Дни рождения сотрудников</h2><div class="card"><form id="birthday-settings" class="birthday-settings"><label><input id="birthday-enabled" type="checkbox"${st.types?.birthday!==false?' checked':''}> Напоминать мне</label><label for="birthday-days">За сколько дней (через запятую)</label><input class="input" id="birthday-days" value="${birthdayOffsets(st).join(', ')}"><button class="btn primary">Сохранить напоминания</button></form><p class="small muted">Например: 7, 1. Дата рождения сохраняется и без года. 29 февраля в невисокосный год — 28 февраля.</p></div>${MONTHS.map((m,i)=>{const rows=people.filter(u=>u.birthDate&&Number(birthdayMD(u.birthDate).slice(0,2))===i+1);return rows.length?`<section class="card birthday-list"><h3>${m}</h3>${rows.map(birthdayRow).join('')}</section>`:'';}).join('')}<details class="card"><summary>Без даты рождения · ${people.filter(u=>!u.birthDate).length}</summary>${people.filter(u=>!u.birthDate).map(birthdayRow).join('')}</details></div>`;
}
function viewTrainers(){
  if(!canManageBirthdays(S.user))return '<p>Нет доступа.</p>';
  const rows=(S.data.trainers||[]).slice().sort((a,b)=>Number(b.active!==false)-Number(a.active!==false)||a.fullName.localeCompare(b.fullName,'ru'));
  return `<div><div class="toolbar"><h2>Тренеры</h2><button class="btn primary" data-act="trainer-edit">+ Тренер</button></div><p>Отключённые тренеры скрыты из дней рождения. История начислений и выплат сохраняется.</p>${[true,false].map(active=>`<section class="card"><h3>${active?'Работают':'Отключены'}</h3>${rows.filter(t=>(t.active!==false)===active).map(t=>`<div class="trainer-row"><b>${esc(t.fullName)}</b><span>${esc(t.phone||'')}</span><button class="btn sm" data-act="trainer-edit" data-id="${esc(t.id)}">Изменить</button></div>`).join('')||'<p class="muted">Нет записей.</p>'}</section>`).join('')}</div>`;
}
function viewStaffColors(){
  if(!canManageBirthdays(S.user))return '<p>Нет доступа.</p>';
  return `<div class="card"><h2>Цвета сотрудников в графике</h2>${shiftStaff().map(u=>`<form class="staff-color-form toolbar" data-id="${esc(u.id)}"><b>${esc(u.fullName||u.name)}</b><input type="color" name="color" aria-label="Цвет ${esc(u.name)}" value="${/^#[0-9a-f]{6}$/i.test(u.color||'')?u.color:'#c9bfe8'}"><button class="btn sm">Сохранить цвет</button></form>`).join('')}</div>`;
}

function userModal(m){
  const u = userById(m.id) || {};
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="user-form" data-id="${esc(m.id)}" style="max-width:520px"><div class="modal-h"><h3>Сотрудник</h3>${closeX}</div>
    <div class="field"><label for="uf-fio">ФИО</label><input class="input" id="uf-fio" value="${esc(u.fullName||u.name||'')}" required></div>
    <div class="field"><span class="small muted" style="font-weight:600">Аватар</span>${avatarPicker(u.avatar, 'set-avatar', u.id)}</div>
    <div class="grid2"><div class="field"><label for="uf-ph">Телефон</label><input class="input" id="uf-ph" type="tel" value="${esc(u.phone||'')}"></div>
    <div class="field"><label for="uf-em">Почта</label><input class="input" id="uf-em" type="email" value="${esc(u.email||'')}"></div></div>
    <div class="field"><label for="uf-birth">Дата рождения</label><input class="input" id="uf-birth" type="text" placeholder="ММ-ДД или ГГГГ-ММ-ДД" min="1900-01-01" max="${todayStr()}" value="${esc(u.birthDate||'')}"></div>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}
function trainerModal(m){
  const t = (S.data.trainers||[]).find(x => x.id===m.id) || {};
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="trainer-form" data-id="${esc(m.id||'')}" style="max-width:520px"><div class="modal-h"><h3>${t.id?'Тренер':'Новый тренер'}</h3>${closeX}</div>
    <div class="field"><label for="trf-n">ФИО</label><input class="input" id="trf-n" value="${esc(t.fullName||'')}" required></div>
    <div class="grid2"><div class="field"><label for="trf-p">Телефон</label><input class="input" id="trf-p" type="tel" value="${esc(t.phone||'')}"></div>
    <div class="field"><label for="trf-note">Заметка (направления, ставка)</label><input class="input" id="trf-note" value="${esc(t.note||'')}"></div></div>
    <label class="small" style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="trf-a"${t.active===false?'':' checked'} style="accent-color:var(--accent)"> Работает в студии</label>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}

/* --- Продажи и зарплата администраторов (управляющий и владельцы) ---
   Расчёт по Договору администратора: Приложение 1 (смены, проценты, KPI) и Приложение 2 (неустойки). */
const monthName = m => { const [y,mm] = m.split('-').map(Number); return `${MONTHS[mm-1]} ${y}`; };
const adminsList = () => S.data.users.filter(u => isAdminRole(u) && u.status==='active' && u.active);
/* На смену можно поставить администратора, управляющего или владельца */
const shiftStaff = () => S.data.users.filter(u => u.status==='active' && u.active && (isOwner(u) || isManager(u) || isAdminRole(u)));
/* В расчёт зарплаты попадают администраторы и все, кроме владельцев, у кого есть смены в месяце */
/* В расчёт по договору попадают администраторы (кроме владельцев). Свою зарплату управляющий здесь не видит */
/* Совмещение владельца/управляющего с администратором не исключает зарплату
   за смены. Сохраняем в месяце и сотрудника, у которого роль уже изменена. */
const payrollStaff = M => S.data.users.filter(u => u.status==='active' && u.active && (isOwner(S.user)||(!isOwner(u)&&!isManager(u))) && (isAdminRole(u) || (S.data.schedule||[]).some(s=>s.adminId===u.id&&s.date.slice(0,7)===M)));
const salesOf = (month, sellerId) => (S.data.sales||[]).filter(s => s.date.slice(0,7)===month && (!sellerId || s.sellerId===sellerId));
const isEmpty = v => v===undefined || v===null || v==='';

function calcPayroll(month, adminId){
  const res = calcPayrollRaw(month, adminId); const man = ((((S.data.payroll||{})[month]||{})[adminId])||{}).manual;
  if (isEmpty(man)) return res;
  return { ...res, calcNet: res.net, net: Number(man), manualSet:true };
}
function payrollShiftRates(id){const global={...DEFAULT_RATES,...S.data.settings?.shiftRates};const rate=S.data.rates?.staff?.[id];if(rate?.mode==='shift'&&(rate.shiftRateExplicit||Number(rate.amount)>0)){SHIFT_KEYS.forEach(k=>global[k]=Number(rate.amount));}return global;}
function calcPayrollRaw(month, adminId){
  const pr = ((S.data.payroll||{})[month]||{})[adminId] || { shifts:{}, kpi:{}, bonus:0 };
  // Смены берутся из графика: тип по времени, половинчатая смена — по коэффициенту
  const rates = payrollShiftRates(adminId);
  const list = (S.data.schedule||[]).filter(x => x.adminId===adminId && x.date.slice(0,7)===month).sort((a,b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start))
    .map(x => ({ ...x, ...shiftPay(x, rates) }));
  const shifts = SHIFT_TYPES.map(t => { const l = list.filter(x => x.kind===t.k); return { ...t, pay:rates[t.k], n:l.reduce((a,x) => a+x.units, 0), whole:l.filter(x => !x.half).length, halves:l.filter(x => x.half).length, sum:l.reduce((a,x) => a+x.pay, 0) }; });
  const adjust = Number(pr.shiftAdjust)||0;
  const nShifts = shifts.reduce((a,x) => a+x.n, 0), fixed = shifts.reduce((a,x) => a+x.sum, 0) + adjust;
  const worked = list.filter(x => x.date <= todayStr()).length;
  const sales = salesOf(month, adminId).map(s => ({ ...s, c:commission(s) })).sort((a,b) => a.date.localeCompare(b.date));
  const percent = sales.reduce((a,s) => a+s.c.sum, 0), salesTotal = sales.reduce((a,s) => a+s.price, 0);
  const auto = {
    reviews: (S.data.reviews||[]).filter(r => r.origin!=='map' && r.createdBy===adminId && r.date.slice(0,7)===month).length,
    returns: sales.filter(s => PRODUCT[s.product]?.group==='ab' && s.clientType==='return' && s.crmTouch).length,
    commercial: sales.filter(s => PRODUCT[s.product]?.group==='commercial').length,
    personal: sales.filter(s => PRODUCT[s.product]?.group==='personal').length
  };
  const kpi = KPIS.map(k => { const raw = pr.kpi?.[k.k]; const manual = !isEmpty(raw);
    const v = manual ? Number(raw) : (k.auto ? auto[k.k] : null); return { ...k, v, manual, autoV:auto[k.k], bonus: v===null ? 0 : k.calc(v) }; });
  const plan = Number((S.data.plans||{})[month])||0;
  const best = Math.max(0, ...adminsList().map(a => salesOf(month, a.id).reduce((x,s) => x+s.price, 0)));
  const planOk = plan>0 && salesTotal>=plan && salesTotal===best;
  const planBonus=Number(S.data.kpiPlanBonuses?.[month]??KPI_PLAN_BONUS);
  const eligible = nShifts >= KPI_MIN_SHIFTS;
  const kpiRaw = kpi.reduce((a,k) => a+k.bonus, 0) + (planOk ? planBonus : 0);
  const kpiSum = eligible ? Math.min(kpiRaw, KPI_MAX) : 0;
  const bonus = Number(pr.bonus)||0;
  const gross = fixed + percent + kpiSum + bonus;
  const allPen = S.data.penalties||[];
  const pens = allPen.filter(p => p.adminId===adminId && p.date.slice(0,7)===month).map(p => ({ ...p, a:penaltyAmount(p, allPen) })).sort((a,b) => a.date.localeCompare(b.date));
  const penRaw = pens.reduce((a,p) => a+p.a.sum, 0), penCap = Math.floor(gross*0.5), penApplied = Math.min(penRaw, penCap);
  const net = gross - penApplied;
  const counted = pens.filter(p => p.a.sum>0).length;
  const staffRate = ((S.data.rates||{}).staff||{})[adminId];
  const advOverride = !isEmpty(pr.advance) ? Number(pr.advance) : null;
  if (staffRate && staffRate.mode==='shift'){ // только фикс за смену: проценты и KPI не начисляются, неустойки — по договору
    const g = fixed + bonus; const pc = Math.floor(g*0.5), pa = Math.min(penRaw, pc);
    return { pr, list, rates, adjust, worked, shifts, nShifts, fixed, sales, percent:0, salesTotal, auto, kpi, plan, best, planOk:false, eligible:false, kpiRaw:0, kpiSum:0, bonus, gross:g, pens, penRaw, penCap:pc, penApplied:pa, net:g-pa,
      advance: advOverride ?? Math.round(fixed*0.3), advanceAuto: Math.round(fixed*0.3), systematic: counted>=3, shiftMode:true, mode:'shift' }; }
  if (staffRate && staffRate.mode==='fixed'){ const amt = Number(staffRate.amount)||0;
    return { pr, list, rates, adjust, worked, shifts, nShifts, fixed:amt, sales, percent:0, salesTotal, auto, kpi, plan, best, planOk:false, eligible:false, kpiRaw:0, kpiSum:0, bonus, gross:amt+bonus, pens, penRaw, penCap:Math.floor((amt+bonus)*0.5), penApplied:Math.min(penRaw,Math.floor((amt+bonus)*0.5)), net:amt+bonus-Math.min(penRaw,Math.floor((amt+bonus)*0.5)), advance: advOverride ?? Math.round(amt*0.3), advanceAuto:Math.round(amt*0.3), systematic:false, fixedMode:true, mode:'fixed' }; }
  return { pr, list, rates, adjust, worked, shifts, nShifts, fixed, sales, percent, salesTotal, auto, kpi, plan, best, planOk, planBonus, eligible, kpiRaw, kpiSum, bonus, gross, pens, penRaw, penCap, penApplied, net,
    advance: advOverride ?? Math.round(fixed*0.3), advanceAuto: Math.round(fixed*0.3), systematic: counted>=3, mode:'contract' };
}

function viewSal(){
  const M = S.salMonth; const admins = payrollStaff(M); const owner = isOwner(S.user);
  if (!S.salAdmin || !admins.some(a => a.id===S.salAdmin)) S.salAdmin = admins[0]?.id || '';
  const sub = [['pay','Администраторы'], ...(owner ? [['mgr','Управляющий'],['tr','Тренеры'],['smm','СММ'],['owners','Выплаты владельцам']] : []), ['sales','Журнал продаж'], ['pen','Неустойки']];
  if (!sub.some(x => x[0]===S.salTab)) S.salTab = 'pay';
  const tab = S.salTab;
  const head = `<div class="toolbar"><h2>Продажи и зарплата</h2><span class="spacer"></span>
      ${Rules.canEditSchedule(S.user) ? `<button class="btn sm" data-act="copy-month" title="Перенести настройки зарплат из другого месяца">Скопировать месяц…</button>` : ''}
      <label class="small muted" for="f-salmonth">Месяц</label><input class="input pill" type="month" id="f-salmonth" value="${M}"></div>
    <div class="subtabs" role="tablist">${sub.map(([k,l]) => `<button class="subtab${tab===k?' on':''}" data-act="sal-tab" data-k="${k}" role="tab" aria-selected="${tab===k}">${l}</button>`).join('')}</div>`;
  let body = '';
  if(tab==='owners') body=ownerDividends(M);
  else if (tab==='sales') body = salesJournal(M);
  else if (tab==='pen') body = penaltiesJournal(M);
  else if (PAY_KINDS[tab]) body = payKindScreen(tab, M);
  else body = payrollScreen(M, admins);
  return `<div style="display:flex;flex-direction:column;gap:16px">${head}${body}</div>`;
}

/* --- Начисления тренерам, управляющему и СММ (только владелец).
   Та же запись показывается в «Финансах»: поменяли сумму там — она поменяется здесь, и наоборот. --- */
const PAY_DEFAULT = { tr:{ mode:'perClass', amount:0 }, mgr:{ mode:'fixed', amount:0, pct:0 }, smm:{ mode:'fixed', amount:0 } };
const payRecord = (M, key) => (((S.data.pay||{})[M])||{})[key] || {};
function revenueOf(M){
  const f = (S.data.finance||{})[M]; const manual = f ? Object.values(f.income||{}).reduce((a,v) => a + (Number(v)||0), 0) : 0;
  return (f?.incomeSource==='transactions'?(f.transactions||[]).reduce((a,t)=>a+(t.kind==='refund'?-t.amount:t.amount),0):salesOf(M).reduce((a,x) => a + x.price, 0)) + manual;
}
function payAccrual(M, key){
  const [kind, id] = key.split(':'); const r = { ...PAY_DEFAULT[kind], ...((((S.data.rates||{})[PAY_KINDS[kind].rates])||{})[id] || {}) };
  const rec = payRecord(M, key); const units = Number(rec.units)||0, bonus = Number(rec.bonus)||0;
  const revenue = kind==='mgr' ? revenueOf(M) : 0;
  const base = kind==='mgr' ? (r.mode==='params' ? r.amount + Math.round(revenue*(Number(r.pct)||0)/100) : r.amount) : (r.mode==='fixed' ? r.amount : r.amount*units);
  const calc = base + bonus; const manual = isEmpty(rec.manual) ? null : Number(rec.manual);
  return { key, kind, id, rate:r, units, bonus, calc, manual, sum: manual ?? calc, revenue };
}
/* Кто показывается в начислениях категории. Совмещение: сотрудник с ролью «тренер» попадает и в «Тренеры» —
   по id связанной записи тренера, чтобы ставки и выплаты не терялись. */
const trainerLinkOf = u => (S.data.trainers||[]).find(t => t.userId===u?.id && t.active) || null;
function payPeople(kind,M=S.salMonth){
  if(kind==='tr'){
    const history=id=>Object.keys(S.data.pay?.[M]?.['tr:'+id]||{}).length>0||(S.data.payouts||[]).some(p=>p.recipient===id&&payoutMonth(p)===M);
    const rows=(S.data.trainers||[]).filter(t=>t.active!==false||history(t.id)||(t.inactiveAt&&M<t.inactiveAt.slice(0,7))).map(t=>({id:t.id,name:t.fullName||t.name,sub:t.active===false?'Отключён · история начислений':t.note||'тренер'}));
    const linked=new Set((S.data.trainers||[]).map(t=>t.userId).filter(Boolean));
    activeStaff().filter(u=>hasRole(u,'trainer')&&!linked.has(u.id)).forEach(u=>rows.push({id:u.id,name:u.fullName||u.name,sub:'сотрудник · тренер'}));
    return rows;
  }
  if (kind==='mgr') return activeStaff().filter(u => isManager(u)).map(u => ({ id:u.id, name:u.fullName||u.name, sub:rolesOf(u).map(r => ROLES[r].toLowerCase()).join(' + ') }));
  return activeStaff().filter(u => hasRole(u,'smm')).map(u => ({ id:u.id, name:u.fullName||u.name, sub: rolesOf(u).length>1 ? 'совмещает: '+rolesOf(u).map(r => ROLES[r].toLowerCase()).join(' + ')+' — СММ оплачивается отдельно' : 'СММ' }));
}
const unassignedPayouts=(M,id)=>(S.data.payouts||[]).filter(p=>p.recipient===id&&payoutMonth(p)===M&&!p.salaryKey);
const paidTo = (M, id, salaryKey) => (S.data.payouts||[]).filter(p => p.recipient===id && (!salaryKey||p.salaryKey===salaryKey) && p.issuedAt && payoutMonth(p)===M).reduce((a,p) => a + (Number(p.amount)||0), 0);

/* ---------- ШАБЛОНЫ ЗАРПЛАТ: пресеты ставок и копирование месяца ----------
   Пресет — сохранённая ставка должности (режим + сумма + % для управляющего).
   Виден и работает у владельца и управляющего (Rules.canEditSchedule). */
const PRESET_KINDS = { staff:{ title:'Администраторы', modes:RATE_MODES_ADMIN }, trainers:{ title:'Тренеры', modes:RATE_MODES_TRAINER }, manager:{ title:'Управляющий', modes:RATE_MODES_MANAGER }, smm:{ title:'СММ', modes:RATE_MODES_SMM } };
const presetsOf = kind => (S.data.ratePresets||[]).filter(p => p.kind===kind);
const presetDesc = p => { const K = PRESET_KINDS[p.kind]||{}; const m = (K.modes||{})[p.rate?.mode] || (p.rate?.mode||'');
  return `${m}${p.rate?.amount ? ` · ${money(p.rate.amount)}` : ''}${p.kind==='manager'&&p.rate?.pct?` · ${p.rate.pct}% от выручки`:''}`; };
/* Кому применяется пресет: все активные сотрудники должности (отключённые не трогаем).
   Для тренеров — общий список: внешние тренеры + сотрудники с совмещением «тренер». */
function presetTargets(kind){
  if (kind==='staff') return activeStaff().filter(u => isAdminRole(u) && (isOwner(S.user)||!isOwner(u))).map(u => u.id);
  if (kind==='trainers') return payPeople('tr').map(p => p.id);
  return payPeople(kind).map(p => p.id);
}
/* Ставка первого в списке — предзаполняет новый пресет текущими значениями */
function presetPrefill(kind){
  const id = presetTargets(kind)[0]; if (!id) return null;
  const rk = kind==='staff' ? 'staff' : kind;
  return { ...PAY_DEFAULT[kind==='staff' ? 'tr' : kind], ...((((S.data.rates||{})[rk])||{})[id] || {}) };
}
/* Ключ начислений (tr/mgr/smm) → ключ пресета (trainers/manager/smm): раньше несовпадение ключей
   ломало вкладки «Тренеры»/«Управляющий»/«СММ» — клик по ним ничего не делал */
const PRESET_KIND_OF = { tr:'trainers', mgr:'manager', smm:'smm' };
/* Панель пресетов над таблицей начислений или в карточке ставок */
function presetBar(kind){
  const K = PRESET_KINDS[kind] || { title:'', modes:{} };   // защита от неизвестного ключа
  const list = presetsOf(kind);
  return `<div class="preset-bar"><span class="small muted">Пресет ставки:</span>
    <select class="input pill" id="preset-sel" aria-label="Пресет ставок для ${esc(K.title.toLowerCase())}">
      <option value="">— выберите —</option>${list.map(p => `<option value="${p.id}">${esc(p.name)} · ${esc(presetDesc(p))}</option>`).join('')}</select>
    <button type="button" class="btn sm" data-act="preset-apply" data-kind="${kind}"${list.length?'':' disabled'} title="Проставить выбранную ставку всем активным сотрудникам должности">Применить ко всем</button>
    <button type="button" class="btn sm" data-act="preset-edit" data-kind="${kind}" data-id="">+ Пресет из текущей ставки</button>
    ${list.length?`<button type="button" class="btn sm ghost" data-act="preset-edit" data-kind="${kind}" data-id="${list[0].id}">Изменить пресет</button>`:''}</div>`;
}
function presetModal(m){
  const K = PRESET_KINDS[m.kind];
  const p = m.id ? ((S.data.ratePresets||[]).find(x => x.id===m.id) || {}) : (m.prefill || {});
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="preset-form" data-kind="${m.kind}" data-id="${m.id||''}" style="max-width:440px">
    <div class="modal-h"><h3>${m.id?'Пресет ставки':'Новый пресет ставки'} · ${K.title}</h3>${closeX}</div>
    <div class="field"><label for="ps-n">Название</label><input class="input" id="ps-n" value="${esc(p.name||'')}" required maxlength="60" placeholder="Например: Смена по договору"></div>
    <div class="field"><label for="ps-mode">Как платим</label><select class="input" id="ps-mode">${Object.entries(K.modes).map(([k,v]) => `<option value="${k}"${p.mode===k?' selected':''}>${v}</option>`).join('')}</select></div>
    <div class="grid2"><div class="field"><label for="ps-amount">Сумма, ₽</label><input class="input num" id="ps-amount" type="number" min="0" step="100" inputmode="numeric" value="${p.amount??''}" placeholder="0"></div>
    ${m.kind==='manager' ? `<div class="field"><label for="ps-pct">% от выручки</label><input class="input num" id="ps-pct" type="number" min="0" max="100" step="0.5" inputmode="decimal" value="${p.pct??''}" placeholder="0"></div>` : ''}</div>
    <p class="small muted">«Применить ко всем» проставит эту ставку всем активным сотрудникам должности. Отключённые не затрагиваются.</p>
    <div class="modal-f">${m.id?`<button type="button" class="btn danger" data-act="preset-del" data-id="${m.id}" data-kind="${m.kind}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}
function copyMonthModal(){
  const M = S.salMonth;
  const months = []; for (let i=1;i<=12;i++){ const d = new Date(); d.setDate(1); d.setMonth(d.getMonth()-i); months.push(ymd(d).slice(0,7)); }
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="copymonth-form" style="max-width:470px">
    <div class="modal-h"><h3>Скопировать месяц</h3>${closeX}</div>
    <p class="small muted">Переносит настройки зарплат из выбранного месяца в ${monthName(M).toLowerCase()} — чтобы не заполнять всё заново. Количества занятий и публикаций не переносятся — только настройки и суммы.</p>
    <div class="field"><label for="cm-from">Откуда (месяц)</label><select class="input" id="cm-from">${months.map(m => `<option value="${m}"${m===S.copyMonthFrom?' selected':''}>${monthName(m)}</option>`).join('')}</select></div>
    <div class="field"><span class="small muted" style="font-weight:600">Что скопировать</span>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="cm-overrides" checked style="accent-color:var(--accent)"> Корректировки, премии, авансы и ручные суммы админов</label>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="cm-kpi" checked style="accent-color:var(--accent)"> Значения KPI</label>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="cm-pay" checked style="accent-color:var(--accent)"> Премии и ручные суммы тренерам, управляющему, СММ</label>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin-top:6px"><input type="checkbox" id="cm-plan" checked style="accent-color:var(--accent)"> План продаж</label></div>
    <div class="modal-f"><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Скопировать</button></div></form></div>`;
}
function payKindScreen(kind, M){
  const K = PAY_KINDS[kind]; const people = payPeople(kind,M);
  if (!people.length) return `<div class="empty">${kind==='smm' ? 'В команде нет никого с ролью СММ. Добавьте роль во вкладке «Команда».' : kind==='mgr' ? 'Нет управляющего.' : 'Нет тренеров.'}</div>`;
  const rows = people.map(pp => ({ pp, a:payAccrual(M, `${kind}:${pp.id}`), paid:paidTo(M, pp.id,`${kind}:${pp.id}`) }));
  const total = rows.reduce((x,r) => x + r.a.sum, 0), paid = rows.reduce((x,r) => x + r.paid, 0);
  const unitsCol = kind!=='mgr';
  return `<div class="card"><div class="card-h"><h3>${K.title} · ${monthName(M).toLowerCase()}</h3><span class="small muted">начислено ${money(total)} · выдано ${money(paid)}</span></div>
    
    <div class="tbl-wrap"><table class="tbl pay-tbl"><thead><tr><th>Сотрудник</th><th>Как платим</th><th class="r">Ставка, ₽</th>${kind==='mgr'?'<th class="r">% от выручки</th>':''}${unitsCol?`<th class="r">${K.unit}</th>`:''}<th class="r">Премия</th><th class="r">Сумма вручную</th><th class="r">Начислено</th><th class="r">Выдано</th><th></th></tr></thead><tbody>
    ${rows.map(({pp,a,paid}) => { const showUnits = unitsCol && a.rate.mode!=='fixed'; return `<tr><td><b>${esc(pp.name)}</b>${pp.sub?`<div class="small muted">${esc(pp.sub)}</div>`:''}${unassignedPayouts(M,pp.id).length?'<p class="small">Есть прежние конверты без должности. Уточните их во вкладке «Выплаты», прежде чем создавать новую выплату.</p>':''}</td>
      <td><select class="input pill" data-prate="${kind}" data-id="${pp.id}" data-f="mode" aria-label="Как платим ${esc(pp.name)}">${Object.entries(K.modes).map(([k,v]) => `<option value="${k}"${a.rate.mode===k?' selected':''}>${v}</option>`).join('')}</select></td>
      <td class="r"><input class="input num money-in" type="number" min="0" step="100" inputmode="numeric" data-prate="${kind}" data-id="${pp.id}" data-f="amount" value="${a.rate.amount||''}" placeholder="0" aria-label="Ставка ${esc(pp.name)}"></td>
      ${kind==='mgr' ? `<td class="r">${a.rate.mode==='params' ? `<input class="input num" style="width:70px" type="number" min="0" max="100" step="0.5" data-prate="mgr" data-id="${pp.id}" data-f="pct" value="${a.rate.pct||''}" placeholder="0" aria-label="Процент от выручки"><div class="small muted">выручка ${money(a.revenue)}</div>` : '—'}</td>` : ''}
      ${unitsCol ? `<td class="r">${showUnits ? `<input class="input num" style="width:70px" type="number" min="0" step="1" inputmode="numeric" data-pay="${a.key}" data-f="units" value="${a.units||''}" placeholder="0" aria-label="${K.unit}">` : '—'}</td>` : ''}
      <td class="r"><input class="input num money-in" style="width:96px" type="number" min="0" step="100" inputmode="numeric" data-pay="${a.key}" data-f="bonus" value="${a.bonus||''}" placeholder="0" aria-label="Премия"></td>
      <td class="r"><input class="input num money-in" type="number" min="0" step="100" inputmode="numeric" data-pay="${a.key}" data-f="manual" value="${a.manual??''}" placeholder="${a.calc}" aria-label="Сумма вручную"></td>
      <td class="r"><b>${money(a.sum)}</b>${a.manual!==null?'<div class="small muted">вручную</div>':''}</td><td class="r">${paid?money(paid):'—'}</td>
      <td class="r">${a.sum > paid && !unassignedPayouts(M,pp.id).length ? `<button class="btn sm" data-act="pay-out" data-key="${a.key}">Выплатить ${money(a.sum - paid)}</button>` : ''}</td></tr>`; }).join('')}
    <tr class="sum"><td colspan="6">Итого</td><td class="r">${money(total)}</td><td class="r">${money(paid)}</td><td></td></tr></tbody></table></div>
    <p class="small muted">${kind==='tr' ? 'За занятие: ставка × количество занятий. ' : kind==='smm' ? 'За публикацию: ставка × количество публикаций. ' : 'Оклад + процент от выручки студии за месяц (продажи из журнала + ручные доходы из «Финансов»). '}«Сумма вручную» заменяет расчёт — её же можно ввести в «Финансах», суммы совпадают автоматически.${kind==='smm'?' Если человек совмещает СММ с другой ролью, за СММ платится отдельно от основной должности.':''}</p></div>`;
}

function payrollScreen(M, admins){
  if (!admins.length) return '<div class="empty">В этом месяце некого рассчитывать: нет администраторов и смен.</div>';
  const rows = admins.map(a => ({ a, c:calcPayroll(M, a.id) }));
  const cur = rows.find(r => r.a.id===S.salAdmin) || rows[0]; const c = cur.c; const owner = isOwner(S.user);
  const summary = `<div class="card"><div class="card-h"><h3>Итоги за ${monthName(M).toLowerCase()}</h3>
      <div class="toolbar"><label class="small muted" for="sal-plan">План продаж на месяц, ₽</label><input class="input pill num" id="sal-plan" type="number" min="0" step="1000" inputmode="numeric" value="${c.plan||''}" style="width:140px"></div></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Администратор</th><th class="r">Смен</th><th class="r">Фикс.</th><th class="r">% с продаж</th><th class="r">KPI</th><th class="r">Неустойки</th><th class="r">К начислению</th></tr></thead><tbody>
    ${rows.map(({a,c}) => `<tr class="pick${a.id===cur.a.id?' sel':''}" data-act="sal-admin" data-id="${a.id}"><td><span style="display:inline-flex;gap:8px;align-items:center">${ava(a.id,true)}<b>${esc(a.name)}</b></span></td>
      <td class="r">${c.nShifts}</td><td class="r">${money(c.fixed)}</td><td class="r">${money(c.percent)}</td><td class="r">${c.fixedMode?'<span class="muted small">фикс в месяц</span>':c.shiftMode?'<span class="muted small">только смены</span>':c.eligible?money(c.kpiSum):'<span class="muted small">меньше 13 смен</span>'}</td>
      <td class="r" style="color:${c.penApplied?'var(--st-over)':'inherit'}">${c.penApplied?'−'+money(c.penApplied):'—'}</td><td class="r"><b>${money(c.net)}</b></td></tr>`).join('')}
    <tr class="sum"><td>Всего</td><td class="r">${rows.reduce((x,r)=>x+r.c.nShifts,0)}</td><td class="r">${money(rows.reduce((x,r)=>x+r.c.fixed,0))}</td><td class="r">${money(rows.reduce((x,r)=>x+r.c.percent,0))}</td><td class="r">${money(rows.reduce((x,r)=>x+r.c.kpiSum,0))}</td><td class="r">−${money(rows.reduce((x,r)=>x+r.c.penApplied,0))}</td><td class="r"><b>${money(rows.reduce((x,r)=>x+r.c.net,0))}</b></td></tr>
    </tbody></table></div></div>`;
  const pickers = `<div class="chips">${rows.map(({a}) => `<button class="chip${a.id===cur.a.id?' on':''}" data-act="sal-admin" data-id="${a.id}">${esc(a.name)}</button>`).join('')}</div>`;
  const canRates = Rules.canEditSchedule(S.user);
  const shiftsCard = `<div class="card"><div class="card-h"><h3>1. Смены — из графика</h3><button class="btn sm" data-act="view" data-v="sched">Открыть график</button></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Тип смены</th><th class="r">Ставка</th><th class="r">Целых</th><th class="r">Половин</th><th class="r">Сумма</th></tr></thead><tbody>
      ${(c.shiftMode&&(S.data.rates?.staff?.[cur.a.id]?.shiftRateExplicit||Number(S.data.rates?.staff?.[cur.a.id]?.amount)>0)?[{name:'Фикс за смену',time:'по графику',pay:c.rates.std,whole:c.list.filter(x=>!x.half).length,halves:c.list.filter(x=>x.half).length,sum:c.fixed-c.adjust}]:c.shifts).map(t => `<tr><td><b>${t.name}</b><div class="small muted">${t.time}</div></td><td class="r">${money(t.pay)}</td><td class="r">${t.whole||'—'}</td><td class="r">${t.halves||'—'}</td><td class="r"><b>${t.sum?money(t.sum):'—'}</b></td></tr>`).join('')}
    </tbody></table></div>
    ${c.list.length ? `<details class="hist-d" style="margin-top:8px"><summary class="small">Все смены месяца · ${c.list.length} (прошло ${c.worked})</summary><div class="shift-days">${c.list.map(x => `<span class="sd${x.date>todayStr()?' future':''}" title="${SHIFT_TYPES.find(t=>t.k===x.kind).name}${x.half?', половина смены':''}">${fmtDayShort(x.date)} · ${x.start}–${x.end}${x.half?' · ½':''}</span>`).join('')}</div></details>` : '<p class="small muted">В графике на этот месяц смен нет.</p>'}
    <div class="grid2" style="margin-top:10px"><div class="field"><label for="pr-adj">Корректировка фиксированной части, ₽</label><input class="input num" id="pr-adj" type="number" step="100" inputmode="numeric" data-pr="shiftAdjust" value="${c.adjust||''}" placeholder="0 — без корректировки"${canRates?'':' disabled'}></div></div>
    <div class="sum-line"><span>Смен за месяц: <b>${String(c.nShifts).replace('.',',')}</b>${c.mode==='contract'&&c.nShifts<KPI_MIN_SHIFTS?` · для KPI нужно не меньше ${KPI_MIN_SHIFTS}`:''}</span><span>Фиксированная часть: <b>${money(c.fixed)}</b></span></div>
    <p class="small muted">Тип считается по времени: начало раньше 08:30 — расширенное утро, конец позже 21:30 — расширенный вечер, оба — полный период. Половина смены оплачивается по коэффициенту ${String(c.rates.halfFactor).replace('.',',')}. Если доплату не положено платить (не было записи на 08:00 / 21:00), поменяйте время или тип смены в графике.</p></div>`;
  const ratesCard = canRates && c.mode==='contract' ? `<div class="card"><div class="card-h"><h3>Ставки за смену</h3><span class="small muted">для всех администраторов</span></div>
    
    <div class="rates">${SHIFT_TYPES.map(t => `<label><span>${t.name}<span class="small muted"> ${t.time}</span></span><input class="input num" type="number" min="0" step="50" inputmode="numeric" data-rate="${t.k}" value="${c.rates[t.k]}"></label>`).join('')}
      <label><span>Половина смены, доля от ставки</span><input class="input num" type="number" min="0" max="1" step="0.05" data-rate="halfFactor" value="${c.rates.halfFactor}"></label></div>
    <p class="small muted">По договору: 2 000 / 2 300 / 2 350 / 2 650 ₽. Сохранённые изменения пересчитывают зарплату за все месяцы, где нет ручной корректировки.</p></div>` : '';
  const pctCard = `<div class="card"><div class="card-h"><h3>2. Процент с продаж</h3><button class="btn sm" data-act="sale-edit" data-id="" data-seller="${cur.a.id}">+ Продажа</button></div>
    ${c.sales.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата</th><th>Что продано</th><th>Клиент</th><th class="r">Сумма</th><th class="r">%</th><th class="r">Админу</th></tr></thead><tbody>
      ${c.sales.map(s => `<tr data-act="sale-edit" data-id="${s.id}" class="pick"><td class="num">${fmtDayShort(s.date)}</td><td>${esc(PRODUCT[s.product]?.name||s.product)}${s.c.note?`<div class="small" style="color:var(--st-work)">${esc(s.c.note)}</div>`:''}</td>
        <td class="small">${esc(CLIENT_TYPES[s.clientType]?.split(' (')[0]||'')}</td><td class="r">${money(s.price)}</td><td class="r">${s.c.rate}%</td><td class="r"><b>${money(s.c.sum)}</b></td></tr>`).join('')}
      </tbody></table></div>` : '<p class="muted small">Продаж этого администратора в журнале за месяц нет.</p>'}
    <div class="sum-line"><span>Продано на <b>${money(c.salesTotal)}</b></span><span>Переменная часть: <b>${money(c.percent)}</b></span></div>
    <p class="small muted">Новым клиентам — 10%, возврат после 30+ дней — 8% (если касание в CRM было не позднее чем за 24 часа до покупки), разовое — 5%, персональное и коммерческий класс новому клиенту — 5%, товары — 10%, действующим клиентам и пробные — 0%.</p></div>`;
  const kpiCard = `<div class="card"><div class="card-h"><h3>3. KPI</h3><span class="small muted">до ${money(KPI_MAX)} в месяц</span></div>
    ${!c.eligible ? `<div class="note warn">Смен ${c.nShifts} из ${KPI_MIN_SHIFTS}: бонусы KPI в этом месяце не начисляются (п. 3.3.3).</div>` : ''}
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Показатель</th><th>Условие</th><th>Значение</th><th class="r">Бонус</th></tr></thead><tbody>
    ${c.kpi.map(k => `<tr><td><b>${k.name}</b>${k.auto?`<div class="small muted">из панели: ${k.autoV}</div>`:''}</td><td class="small">${k.target}</td>
      <td><div class="kpi-in"><input class="input num" type="number" min="0" step="1" inputmode="numeric" data-pr="kpi.${k.k}" value="${k.manual?k.v:''}" placeholder="${k.auto?k.autoV:'—'}" aria-label="${esc(k.name)}"><span class="small muted">${k.unit}</span></div></td>
      <td class="r">${k.bonus?`<b>${money(k.bonus)}</b>`:'—'}</td></tr>`).join('')}
    <tr><td><b>Выполнение плана продаж</b><div class="small muted">продано ${money(c.salesTotal)} из ${c.plan?money(c.plan):'— (план не задан)'}</div></td><td class="small">лучший результат среди админов и не ниже плана <label class="field">Бонус за ${monthName(M).toLowerCase()}, ₽<input class="input num" type="number" min="0" max="1000000000" step="0.01" data-plan-bonus="1" value="${c.planBonus}" aria-label="Бонус за выполнение плана"></label></td><td class="small">${c.planOk?'выполнен':'нет'}</td><td class="r">${c.planOk?`<b>${money(c.planBonus)}</b>`:'—'}</td></tr>
    </tbody></table></div>
    <p class="small muted">Пустое поле — значение берётся из панели (отзывы, возвраты, продажи) или не учитывается. Конверсию, продления, работу со спящей базой и замечания по чистоте вносит управляющий из CRM.</p></div>`;
  const penCard = `<div class="card"><div class="card-h"><h3>4. Неустойки</h3><button class="btn sm" data-act="pen-edit" data-id="" data-admin="${cur.a.id}">+ Нарушение</button></div>
    ${c.pens.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата</th><th>Нарушение</th><th>Как считается</th><th class="r">Сумма</th></tr></thead><tbody>
      ${c.pens.map(p => `<tr class="pick" data-act="pen-edit" data-id="${p.id}"><td class="num">${fmtDayShort(p.date)}</td><td><b>${esc(p.code)}</b> ${esc(PEN[p.code]?.text||'')}${p.note?`<div class="small muted">${esc(p.note)}</div>`:''}</td>
        <td class="small${p.a.terminate?' warn-t':''}">${esc(p.a.label)}</td><td class="r">${p.a.sum?'−'+money(p.a.sum):'0 ₽'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Нарушений за месяц нет.</p>'}
    ${c.penRaw>c.penCap ? `<div class="note warn">Неустойки (${money(c.penRaw)}) больше 50% вознаграждения — удерживается не больше ${money(c.penCap)} (п. 6.3 договора).</div>` : ''}
    ${c.systematic ? `<div class="note warn">3 и более нарушений с неустойкой за месяц — основание для расторжения договора (п. 7.6 Приложения 2).</div>` : ''}
    <p class="small muted">Категория 1 — неустойка с первого раза. Категории 2–6 — в первый раз устное замечание, с повтора того же пункта за 90 дней — неустойка.</p></div>`;
  const modes = owner ? RATE_MODES_ADMIN : { contract:RATE_MODES_ADMIN.contract, shift:RATE_MODES_ADMIN.shift, ...(c.mode==='fixed'?{ fixed:RATE_MODES_ADMIN.fixed }:{}) };
  const modeCtl = `<div class="field"><span class="small muted" style="font-weight:600">Как считаем зарплату</span><div class="seg">${Object.entries(modes).map(([k,v]) =>
    `<label class="seg-i${c.mode===k?' on':''}"><input type="radio" name="paymode" value="${k}" data-paymode="${cur.a.id}"${c.mode===k?' checked':''}${k==='fixed'&&!owner?' disabled':''} hidden>${k==='contract'?'По договору':k==='shift'?'Только фикс за смену':'Фикс в месяц'}</label>`).join('')}</div>
    <span class="small muted">${c.mode==='contract'?'Смены + процент с продаж + KPI − неустойки.':c.mode==='shift'?'Только оплата смен из графика (+ премия − неустойки), без процентов и KPI.':`Одна сумма в месяц — ${money(c.fixed)}; задаётся во вкладке «Ставки».`}</span></div>`;
  const totalCard = `<div class="card total-card"><div class="card-h"><h3>Итого · ${esc(cur.a.fullName||cur.a.name)}</h3><span class="small muted">${monthName(M)}</span></div>
    ${modeCtl}${c.mode!=='contract'&&owner?`<label>Ставка ${c.mode==='shift'?'за смену':'за месяц'}, ₽<input class="input" type="number" min="0" data-rate-amt="staff" data-id="${cur.a.id}" value="${c.mode==='shift'?c.rates.std:S.data.rates?.staff?.[cur.a.id]?.amount??''}"></label>`:''}
    <dl class="totals"><dt>Фиксированная часть</dt><dd>${money(c.fixed)}</dd>${c.mode==='contract'?`<dt>Процент с продаж</dt><dd>${money(c.percent)}</dd><dt>KPI</dt><dd>${money(c.kpiSum)}</dd>`:''}
      <dt><label for="pr-bonus">Разовая премия (п. 3.5)</label></dt><dd><input class="input num" id="pr-bonus" type="number" min="0" step="100" inputmode="numeric" data-pr="bonus" value="${c.bonus||''}" placeholder="0" style="max-width:140px;text-align:right"></dd>
      <dt>Неустойки</dt><dd style="color:var(--st-over)">${c.penApplied?'−'+money(c.penApplied):'0 ₽'}</dd>
      ${owner || c.manualSet ? `<dt><label for="pr-man">Сумма вручную</label><div class="small muted">${c.manualSet?`заменяет расчёт ${money(c.calcNet)}`:'пусто — считается по договору'}</div></dt><dd><input class="input num" id="pr-man" type="number" min="0" step="100" inputmode="numeric" data-pr="manual" value="${c.manualSet?c.net:''}" placeholder="${c.calcNet??c.net}" style="max-width:140px;text-align:right"${owner?'':' disabled'}></dd>` : ''}
      <dt class="grand">К начислению</dt><dd class="grand">${money(c.net)}</dd>
      <dt><label for="pr-adv">Аванс (до 20-го)</label><div class="small muted">${c.advance===c.advanceAuto?'30% фиксированной части':`по расчёту ${money(c.advanceAuto)}, изменено вручную`}</div></dt>
      <dd><input class="input num" id="pr-adv" type="number" min="0" step="500" inputmode="numeric" data-pr="advance" value="${c.advance===c.advanceAuto?'':c.advance}" placeholder="${c.advanceAuto}" style="max-width:140px;text-align:right"></dd>
      <dt>Остаток после аванса</dt><dd>${money(Math.max(0, c.net - c.advance))}</dd></dl>
    ${c.advance > c.net ? '<div class="note warn">Аванс больше суммы к начислению — проверьте.</div>' : ''}
    <p class="small muted">Окончательный расчёт — до 10-го следующего месяца после подписания акта.</p>
    ${owner ? `<div class="modal-f"><button class="btn" data-act="sal-payout" data-kind="advance">Выплатить аванс ${money(c.advance)}</button><button class="btn primary" data-act="sal-payout" data-kind="final">Выплатить остаток ${money(Math.max(0, c.net - c.advance))}</button></div>` : `<div class="card"><h4>Конверты к выдаче</h4>${(S.data.payouts||[]).filter(p=>p.recipient===cur.a.id&&(!p.salaryKey||p.salaryKey==='adm:'+cur.a.id)&&!p.issuedAt&&payoutMonth(p)===M).map(p=>`<button class="btn" data-act="issue" data-id="${esc(p.id)}">Выдать конверт · ${esc(p.period||'')}</button>`).join('')||'<p>Нет подготовленных конвертов. Создать выплату может владелец.</p>'}</div>`}</div>`;
  const fixedNote = c.fixedMode ? `<div class="note warn">${esc(cur.a.name)} получает фикс ${money(c.fixed)} в месяц — смены, проценты и KPI не начисляются.</div>` : c.shiftMode ? `<div class="note warn">${esc(cur.a.name)}: только фикс за смену — проценты и KPI не начисляются.</div>` : '';
  return summary + `<div class="toolbar">${pickers}</div>${fixedNote}<div class="sal-grid"><div class="sal-col">${shiftsCard}${c.mode==='contract'?pctCard+kpiCard:''}${penCard}</div><div class="sal-side">${totalCard}${ratesCard}</div></div>`;
}

function ownerDividends(M){
  if(!isOwner(S.user))return '<p>Нет доступа.</p>';
  const rows=S.data.finance?.[M]?.ownerOps||[];
  return `<div class="card"><h3>Выплаты владельцам · ${monthName(M)}</h3><p>Дивиденды учитываются в финансах отдельно от зарплаты по должностям.</p>
  <form class="fin-add" data-kind="ownerOps" data-month="${M}"><input name="type" type="hidden" value="div"><input name="name" type="hidden" value="Дивиденды"><select class="input" name="owner" aria-label="Владелец">${activeStaff().filter(isOwner).map(u=>`<option value="${u.id}">${esc(u.fullName||u.name)}</option>`).join('')}</select><input class="input" name="date" type="date" value="${M===todayStr().slice(0,7)?todayStr():M+'-01'}" required><input class="input" name="amount" type="number" min="0.01" step="0.01" placeholder="Сумма, ₽" required><button class="btn primary" type="submit">Сохранить выплату дивидендов</button></form>
  ${rows.filter(x=>x.type==='div').map(x=>`<p>${esc(x.date)} · ${esc(nameOf(x.owner))} · ${money(x.amount)}</p>`).join('')}</div>`;
}

function salesJournal(M){
  const f = S.salesSeller || 'all';
  const list = salesOf(M, f==='all'?'':f).sort((a,b) => b.date.localeCompare(a.date));
  const total = list.reduce((a,s) => a+s.price, 0);
  const byLine = {}; list.forEach(s => { const k = PRODUCT[s.product]?.name || s.product; byLine[k] = (byLine[k]||0) + s.price; });
  const sellers = activeStaff().filter(u => isAdminRole(u) || isManager(u)); // отключённые продавцы в списках не показываются
  return `<div class="card"><div class="card-h"><h3>Журнал продаж</h3><div class="toolbar">
      ${sel('f-seller','Продавец', `<option value="all">Все продавцы</option>${sellers.map(u => `<option value="${u.id}"${f===u.id?' selected':''}>${esc(u.name)}</option>`).join('')}`)}
      <button class="btn primary sm" data-act="sale-edit" data-id="">+ Продажа</button></div></div>
    <p class="small muted">Сюда управляющий или владелец вносит продажи абонементов и услуг. Из журнала автоматически считаются проценты администраторам и доходы студии в разделе «Финансы».</p>
    ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата</th><th>Клиент</th><th>Что продано</th><th>Тип клиента</th><th>Продал(а)</th><th class="r">Сумма</th><th class="r">% админу</th></tr></thead><tbody>
      ${list.map(s => { const c = commission(s); return `<tr class="pick" data-act="sale-edit" data-id="${s.id}"><td class="num">${fmtDayShort(s.date)}</td><td>${esc(s.client||'—')}</td><td>${esc(PRODUCT[s.product]?.name||s.product)}</td>
        <td class="small">${esc(CLIENT_TYPES[s.clientType]||'')}${s.clientType==='return'?(s.crmTouch?' · касание в CRM есть':' · <span style="color:var(--st-work)">нет касания</span>'):''}</td>
        <td>${s.sellerId?esc(nameOf(s.sellerId)):'—'}</td><td class="r"><b>${money(s.price)}</b>${s.discount?`<div class="small muted">скидка ${s.discount}%</div>`:''}</td><td class="r">${c.sum?money(c.sum):'—'}</td></tr>`; }).join('')}
      <tr class="sum"><td colspan="5">Итого за ${monthName(M).toLowerCase()} · ${list.length} продаж</td><td class="r">${money(total)}</td><td class="r">${money(list.reduce((a,s)=>a+commission(s).sum,0))}</td></tr></tbody></table></div>
      <div class="chips" style="margin-top:12px">${Object.entries(byLine).sort((a,b)=>b[1]-a[1]).map(([k,v]) => `<span class="tag">${esc(k)}: <b>${money(v)}</b></span>`).join('')}</div>`
      : '<div class="empty">За этот месяц продаж нет. Нажмите «+ Продажа».</div>'}</div>`;
}

function penaltiesJournal(M){
  const allPen = S.data.penalties||[];
  const list = allPen.filter(p => p.date.slice(0,7)===M).sort((a,b) => b.date.localeCompare(a.date));
  return `<div class="card"><div class="card-h"><h3>Неустойки за ${monthName(M).toLowerCase()}</h3><button class="btn primary sm" data-act="pen-edit" data-id="">+ Нарушение</button></div>
    <p class="small muted">Факт нарушения фиксирует заказчик с датой и доказательствами. Администратор может дать объяснение в течение 2 рабочих дней — добавьте его в примечание.</p>
    ${list.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата</th><th>Администратор</th><th>Нарушение</th><th>Как считается</th><th class="r">Сумма</th></tr></thead><tbody>
      ${list.map(p => { const a = penaltyAmount(p, allPen); return `<tr class="pick" data-act="pen-edit" data-id="${p.id}"><td class="num">${fmtDayShort(p.date)}</td><td>${esc(nameOf(p.adminId))}</td>
        <td><b>${esc(p.code)}</b> ${esc(PEN[p.code]?.text||'')}${p.note?`<div class="small muted">${esc(p.note)}</div>`:''}</td><td class="small${a.terminate?' warn-t':''}">${esc(a.label)}</td><td class="r">${a.sum?'−'+money(a.sum):'0 ₽'}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="empty">Нарушений за месяц нет.</div>'}
    <details class="hist-d" style="margin-top:12px"><summary class="small">Справочник неустоек (Приложение № 2)</summary>
      ${Object.entries(PEN_CATS).map(([n,name]) => `<div class="pen-cat"><div class="eyebrow">Категория ${n}: ${name}</div><table class="tbl"><tbody>${PENALTIES.filter(p => p.cat===Number(n)).map(p => `<tr><td class="num small">${p.code}</td><td class="small">${esc(p.text)}</td><td class="r small">${money(p.first)}</td><td class="r small">${p.repeat===null?'расторжение':money(p.repeat||p.first)}</td></tr>`).join('')}</tbody></table></div>`).join('')}
    </details></div>`;
}

function saleModal(m){
  const s = (S.data.sales||[]).find(x => x.id===m.id) || { date: S.salMonth===todayStr().slice(0,7) ? todayStr() : S.salMonth+'-01', product:'ab8', price:PRODUCT.ab8.price, clientType:'new', crmTouch:false, sellerId:m.seller||'', discount:0, client:'', note:'' };
  const c = commission(s);
  const sellers = activeStaff().filter(u => isAdminRole(u) || isManager(u)); // отключённые продавцы в списках не показываются
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="sale-form" data-id="${esc(s.id||'')}" style="max-width:620px"><div class="modal-h"><h3>${s.id?'Продажа':'Новая продажа'}</h3>${closeX}</div>
    <div class="grid2"><div class="field"><label for="sf-date">Дата</label><input class="input" id="sf-date" type="date" value="${s.date}" required></div>
      <div class="field"><label for="sf-client">Клиент</label><input class="input" id="sf-client" value="${esc(s.client)}" placeholder="Имя или номер карты"></div></div>
    <div class="field"><label for="sf-prod">Что продано</label><select class="input" id="sf-prod">${PRODUCTS.map(p => `<option value="${p.k}"${s.product===p.k?' selected':''}>${esc(p.name)}${p.price?` — ${money(p.price)}`:''}</option>`).join('')}</select></div>
    <div class="grid3"><div class="field"><label for="sf-price">Сумма оплаты, ₽</label><input class="input num" id="sf-price" type="number" min="0" step="100" inputmode="numeric" value="${s.price||''}" required></div>
      <div class="field"><label for="sf-disc">Скидка, %</label><input class="input num" id="sf-disc" type="number" min="0" max="100" step="1" inputmode="numeric" value="${s.discount||''}" placeholder="0"></div>
      <div class="field"><label for="sf-seller">Продал(а)</label><select class="input" id="sf-seller"><option value="">—</option>${sellers.map(u => `<option value="${u.id}"${s.sellerId===u.id?' selected':''}>${esc(u.name)}</option>`).join('')}</select></div></div>
    <div class="field"><span class="small muted" style="font-weight:600">Клиент</span><div class="chips">${Object.entries(CLIENT_TYPES).map(([k,v]) => `<label class="chip${s.clientType===k?' on':''}"><input type="radio" name="sf-ct" value="${k}"${s.clientType===k?' checked':''} hidden>${v}</label>`).join('')}</div></div>
    <label class="small" style="display:flex;gap:8px;align-items:flex-start"><input type="checkbox" id="sf-crm"${s.crmTouch?' checked':''} style="margin-top:3px;accent-color:var(--accent)">Касание администратора зафиксировано в CRM не позднее чем за 24 часа до покупки (нужно для процента за возврат)</label>
    <div class="field"><label for="sf-note">Примечание</label><input class="input" id="sf-note" value="${esc(s.note)}"></div>
    <div class="note" id="sf-calc">Администратору: <b>${c.rate}% — ${money(c.sum)}</b>${c.note?` · ${esc(c.note)}`:''}</div>
    <div class="modal-f">${s.id?`<button type="button" class="btn danger" data-act="sale-del" data-id="${s.id}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}
function penaltyModal(m){
  const p = { ...((S.data.penalties||[]).find(x => x.id===m.id) || { date:todayStr(), adminId:m.admin || S.salAdmin || '', code:'', extra:0, note:'' }), ...(m.draft||{}) };
  const item = PEN[p.code];
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="pen-form" data-id="${esc(p.id||'')}" style="max-width:640px"><div class="modal-h"><h3>${p.id?'Нарушение':'Новое нарушение'}</h3>${closeX}</div>
    <div class="grid2"><div class="field"><label for="pf-adm">Администратор</label><select class="input" id="pf-adm" required><option value="">Выберите</option>${adminsList().map(a => `<option value="${a.id}"${p.adminId===a.id?' selected':''}>${esc(a.name)}</option>`).join('')}</select></div>
      <div class="field"><label for="pf-date">Дата нарушения</label><input class="input" id="pf-date" type="date" value="${p.date}" required></div></div>
    <div class="field"><label for="pf-code">Нарушение (Приложение № 2)</label><select class="input" id="pf-code" required><option value="">Выберите пункт</option>
      ${Object.entries(PEN_CATS).map(([n,name]) => `<optgroup label="${n}. ${name}">${PENALTIES.filter(x => x.cat===Number(n)).map(x => `<option value="${x.code}"${p.code===x.code?' selected':''}>${x.code} ${esc(x.text)}</option>`).join('')}</optgroup>`).join('')}</select></div>
    ${item && item.extra ? `<div class="field"><label for="pf-extra">Сумма ущерба, ₽ (недостача, замена замков, 50% ставки тренеру)</label><input class="input num" id="pf-extra" type="number" min="0" step="100" inputmode="numeric" value="${p.extra||''}"></div>` : ''}
    <div class="field"><label for="pf-amount">Сумма неустойки, ₽ (пусто — по справочнику)</label><input class="input" id="pf-amount" type="number" min="0" max="1000000000" step="0.01" value="${p.amount??''}"></div><div class="field"><label for="pf-note">Обстоятельства и доказательства</label><textarea class="input" id="pf-note" rows="2" placeholder="Скриншот, запись камеры, данные CRM, объяснение администратора">${esc(p.note)}</textarea></div>
    ${item ? `<div class="note">Первичная — ${money(item.first)}, повторная — ${item.repeat===null?'расторжение договора':money(item.repeat||item.first)}. ${item.cat===1?'Категория 1: с первого раза.':'Категории 2–6: первый раз — устное замечание.'}</div>` : ''}
    <div class="modal-f">${p.id?`<button type="button" class="btn danger" data-act="pen-del" data-id="${p.id}">Удалить</button>`:''}<span class="spacer"></span><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}

/* --- Финансы студии (только владельцы) --- */
function calcFinance(M){
  const f = (S.data.finance||{})[M]; if (!f) return null;
  const cfg = S.data.finConfig || { income:INCOME_LINES, expenses:FIXED_EXPENSES.filter(e => e.k!=='manager') };
  const R = S.data.rates || { trainers:{}, staff:{} };
  const sales = salesOf(M);
  const auto = {}; (f.incomeSource==='transactions'?[]:sales).forEach(s => { const l = PRODUCT[s.product]?.line || 'other'; auto[l] = (auto[l]||0) + s.price; });
  const known = new Set(cfg.income.map(l => l.k));
  const lostAuto = Object.entries(auto).filter(([k]) => !known.has(k)).reduce((a,[,v]) => a+v, 0); // продажи по удалённым строкам
  const income = cfg.income.map(l => { const a = l.manualOnly ? 0 : (auto[l.k]||0), m = Number(f.income[l.k])||0; return { ...l, auto:a, manual:m, total:a+m }; });
  if (lostAuto) income.push({ k:'__other', name:'Прочие продажи из журнала', group:'Прочее', auto:lostAuto, manual:0, total:lostAuto, system:true });
  if(f.incomeSource==='transactions'){
    const total=kind=>(f.transactions||[]).filter(t=>t.kind===kind).reduce((a,t)=>a+t.amount,0);
    [{k:'__tx_sales',name:'Поступления от продаж',sum:total('sale')},{k:'__tx_refunds',name:'Возвраты продаж',sum:-total('refund')},{k:'__tx_deposits',name:'Пополнения депозитов',sum:total('deposit')}].forEach(t=>income.push({k:t.k,name:t.name,group:'Транзакции',auto:t.sum,manual:0,total:t.sum,system:true}));
  }
  const incomeTotal = income.reduce((x,l) => x+l.total, 0);
  // ФОТ: одна сумма начисления на человека и должность — та же, что в «Продажи и зарплата». Выданное по журналу — для контроля
  const paid = {}; (S.data.payouts||[]).filter(p => p.issuedAt && payoutMonth(p)===M).forEach(p => { paid[p.recipient] = (paid[p.recipient]||0) + (Number(p.amount)||0); });
  const fotRows = [];
  payrollStaff(M).forEach(u => { const c = calcPayroll(M, u.id); fotRows.push({ key:'adm:'+u.id, pid:u.id, name:u.fullName||u.name, role:'Администратор', how: c.mode==='contract'?'по договору':c.mode==='shift'?'только смены':'фикс в месяц', sum:c.net, calc:c.calcNet ?? c.net, manual:c.manualSet ? c.net : null }); });
  ['mgr','smm','tr'].forEach(kind => payPeople(kind,M).forEach(pp => { const a = payAccrual(M, `${kind}:${pp.id}`);
    fotRows.push({ key:a.key, pid:pp.id, name:pp.name, role:{ mgr:'Управляющий', smm:'СММ', tr:'Тренер' }[kind], how: PAY_KINDS[kind].modes[a.rate.mode] + (a.rate.amount ? ` · ${money(a.rate.amount)}` : ''), sum:a.sum, calc:a.calc, manual:a.manual, kind }); }));
  const byPerson = {}; fotRows.forEach(r => { byPerson[r.pid] = (byPerson[r.pid]||0) + r.sum; });
  const overpaid = Object.entries(paid).reduce((a,[id,v]) => a + Math.max(0, v - (byPerson[id]||0)), 0); // выдано сверх начисленного (или людям без начисления)
  const fot = { accrued: fotRows.reduce((a,r) => a+r.sum, 0), paid: Object.values(paid).reduce((a,v) => a+v, 0) };
  const otherPaid = overpaid;
  const fixed = cfg.expenses.map(e => ({ ...e, sum: f.fixed[e.k]===undefined ? (Number(e.def)||0) : (Number(f.fixed[e.k])||0) }));
  const fixedTotal = fixed.reduce((x,e) => x+e.sum, 0);
  const sumList = arr => (arr||[]).reduce((x,i) => x+(Number(i.amount)||0), 0);
  const purchasesTotal = sumList(f.purchases), utilitiesTotal = sumList(f.utilities), marketingTotal = sumList(f.marketing), customTotal = sumList(f.custom);
  const tax = Math.round(incomeTotal * (Number(f.taxRate)||0) / 100);
  const expensesTotal = fot.accrued + otherPaid + fixedTotal + purchasesTotal + utilitiesTotal + marketingTotal + customTotal + tax;
  const profit = incomeTotal - expensesTotal;
  /* Собственники — динамический список (в демо — Влад и Катя). Свои средства/операции считаем по каждому. */
  const owners = (S.data.users||[]).filter(u => isOwner(u)).map(u => ({ id:u.id, name:/екатерин/i.test(u.fullName||'')?'Екатерина':/владислав/i.test(u.fullName||'')?'Владислав':u.name, active:u.active && u.status==='active' }));
  const personal = {}; owners.forEach(o => { personal[o.id] = 0; }); [...(f.purchases||[]), ...(f.utilities||[]), ...(f.marketing||[]), ...(f.custom||[])].forEach(i => { if (personal[i.payer]!==undefined) personal[i.payer] += Number(i.amount)||0; });
  const ops = f.ownerOps||[]; const opSum = (o,t) => ops.filter(x => x.owner===o && x.type===t).reduce((s,x) => s+(Number(x.amount)||0), 0);
  const dividends = owners.reduce((a,o) => a + opSum(o.id,'div'), 0);
  const debtBal = (S.data.debt||[]).reduce((x,d) => x + (d.type==='loan' ? d.amount : -d.amount), 0);
  return { f, cfg, income, incomeTotal, fotRows, paid, fot, otherPaid, fixed, fixedTotal, purchasesTotal, utilitiesTotal, marketingTotal, customTotal, tax, expensesTotal, profit,
    personal, ops, opSum, owners, dividends, remainder: profit - dividends, debtBal, salesCount: sales.length };
}
const numIn = (path, val, label, ph) => `<input class="input num money-in" type="number" step="1" inputmode="numeric" data-fin="${path}" value="${val||''}" placeholder="${ph??0}" aria-label="${esc(label)}">`;
const rateText = r => !r || !r.amount && r.mode!=='contract' ? '<span class="muted">ставка не задана</span>' : r.mode==='perClass' ? `${money(r.amount)} за занятие` : r.mode==='fixed' ? `${money(r.amount)} в месяц` : 'по договору';

function finList(kind, title, items, hint, withPayer){
  const ed = true;
  return `<div class="card"><div class="card-h"><h3>${title}</h3><span class="small muted num">${money((items||[]).reduce((x,i)=>x+(Number(i.amount)||0),0))}</span></div>
    ${hint?`<p class="small muted">${hint}</p>`:''}
    ${(items||[]).length ? `<div class="tbl-wrap"><table class="tbl"><tbody>${items.map(i => `<tr><td>${esc(i.name)}${i.date?`<div class="small muted">${fmtDay(i.date)}</div>`:''}</td>
      ${withPayer?`<td class="small">${esc(payerName(i.payer))}</td>`:''}<td class="r"><b>${money(i.amount)}</b></td>${ed?`<td class="r"><button class="btn ghost sm" data-act="fin-del" data-kind="${kind}" data-id="${i.id}" aria-label="Удалить">✕</button></td>`:''}</tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Пока пусто.</p>'}
    <form class="fin-add" data-kind="${kind}"><input class="input" name="name" placeholder="Наименование" required aria-label="Наименование"><input class="input" name="date" type="date" value="${todayStr().slice(0,7)===S.finMonth?todayStr():S.finMonth+'-01'}" aria-label="Дата">
      <input class="input num" name="amount" type="number" min="1" step="1" inputmode="numeric" placeholder="Сумма" required aria-label="Сумма">
      ${withPayer?`<select class="input" name="payer" aria-label="Кто оплатил">${payersList().map(p => `<option value="${p.k}">${esc(p.name)}</option>`).join('')}</select>`:''}<button class="btn sm primary" type="submit">Добавить</button></form></div>`;
}

/* Два независимых журнала: обязательства студии и личные расчёты владельцев. */
function studioDebtSection(c){
  const rows=(S.data.debt||[]).slice().sort((a,b)=>a.date.localeCompare(b.date));
  const cards=c.owners.map(owner=>{
    let balance=0;const own=rows.filter(x=>x.owner===owner.id);
    return `<section class="card"><div class="card-h"><h3>Студия → ${esc(owner.name)}</h3><b class="num">${money(debtBalance(own))}</b></div>
      <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата / операция</th><th class="r">Сумма</th><th class="r">Остаток</th><th></th></tr></thead><tbody>${own.map(d=>{
        balance+=d.type==='loan'?Number(d.amount):-Number(d.amount);
        return `<tr><td>${esc(d.date)}<div class="small">${d.type==='loan'?'Вложение в студию':'Возврат студией'}</div><div class="small muted">${esc(d.note||'')}</div></td><td class="r">${d.type==='loan'?'+':'−'}${money(d.amount)}</td><td class="r">${money(balance)}</td><td><button type="button" class="btn sm ghost" data-act="debt-del" data-id="${esc(d.id)}" aria-label="Удалить запись долга">✕</button></td></tr>`;
      }).join('')||'<tr><td colspan="4" class="muted">Операций пока нет.</td></tr>'}</tbody></table></div>
      <form class="fin-add studio-debt-form"><input type="hidden" name="owner" value="${esc(owner.id)}"><select class="input" name="type" aria-label="Операция"><option value="loan">Вложение в студию</option><option value="repay">Студия вернула</option></select><input class="input" name="date" type="date" value="${todayStr()}" required aria-label="Дата операции"><input class="input" type="number" name="amount" step="0.01" min="0.01" max="1000000000" placeholder="Сумма, ₽" required aria-label="Сумма"><input class="input" name="note" maxlength="500" placeholder="Комментарий" aria-label="Комментарий"><button class="btn primary sm" type="submit">Добавить</button></form>
    </section>`;
  });
  const unassigned=rows.filter(d=>!c.owners.some(o=>o.id===d.owner));
  return `<section><div class="toolbar"><h2>5. Долг студии перед собственниками</h2><span class="spacer"></span><b>${money(c.debtBal)}</b></div><div class="debt-columns">${cards.join('')}</div>${unassigned.length?'<p class="note">Есть старые операции с владельцами, отсутствующими в списке. Они включены в общий долг; проверьте исходную таблицу перед изменением.</p>':''}
    ${(c.owners||[]).some(o=>c.personal[o.id])?'<button type="button" class="btn" data-act="debt-from-personal">Перенести личные затраты месяца в долг студии</button>':''}</section>`;
}
function personalDebtSection(){
  const owners=(S.data.users||[]).filter(isOwner);
  const debtor=owners.find(o=>/екатерин|катя/i.test(o.fullName+' '+o.name)),creditor=owners.find(o=>/владислав/i.test(o.fullName+' '+o.name));
  if(!debtor||!creditor) return '<section class="card"><h2>6. Долг Екатерины перед Владиславом</h2><p>Для учёта нужны два владельца с именами Екатерина и Владислав в разделе «Команда».</p></section>';
  const rows=(S.data.personalDebt||[]).filter(x=>x.debtor===debtor.id&&x.creditor===creditor.id).slice().sort((a,b)=>a.date.localeCompare(b.date));
  let running=0;const balance=debtBalance(rows);
  return `<section class="card personal-debt"><div class="card-h"><h2>6. Долг Екатерины перед Владиславом</h2><b class="num">${money(balance)}</b></div><p class="small muted">Личные расчёты — не входят в доходы, расходы и долг студии.${balance<0?' Отрицательный остаток означает переплату Екатерины.':''}</p>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата</th><th>Операция</th><th class="r">Сумма</th><th class="r">Остаток</th><th>Кто внёс</th><th></th></tr></thead><tbody>${rows.map(x=>{running+=x.type==='borrow'?Number(x.amount):-Number(x.amount);return `<tr><td>${esc(x.date)}</td><td>${x.type==='borrow'?'Екатерина взяла у Владислава':'Екатерина вернула Владиславу'}<div class="small muted">${esc(x.note)}</div></td><td class="r">${money(x.amount)}</td><td class="r">${money(running)}</td><td>${esc(nameOf(x.createdBy))}<div class="small muted">${esc(fmtDT(x.createdAt))}</div></td><td><button type="button" class="btn ghost sm" data-act="personal-debt-delete" data-id="${esc(x.id)}">Удалить</button></td></tr>`;}).join('')||'<tr><td colspan="6" class="muted">Личных операций пока нет.</td></tr>'}</tbody></table></div>
    <form id="personal-debt-form" class="fin-add"><input type="hidden" name="debtor" value="${esc(debtor.id)}"><input type="hidden" name="creditor" value="${esc(creditor.id)}"><select class="input" name="type" aria-label="Операция личного долга"><option value="borrow">Екатерина взяла у Владислава</option><option value="repay">Екатерина вернула Владиславу</option></select><input class="input" name="date" type="date" value="${todayStr()}" required aria-label="Дата личной операции"><input class="input" name="amount" type="number" min="0.01" step="0.01" max="1000000000" required placeholder="Сумма, ₽" aria-label="Сумма личной операции"><input class="input" name="note" maxlength="500" placeholder="Комментарий" aria-label="Комментарий личной операции"><button class="btn primary sm" type="submit">Записать</button></form></section>`;
}
function serverFinanceNotice(){return '<div class="card"><h3>Требуется обновление сервера</h3><p>Этот раздел использует сервер v7. Замените Code.gs и опубликуйте новую версию существующего развертывания Apps Script, затем обновите страницу. Адрес API_URL должен остаться прежним.</p></div>';}
function viewFin(){
  if(!(S.data.capabilities||[]).includes('finance-v2')) return serverFinanceNotice();
  const M = S.finMonth;
  if (!(S.data.finance||{})[M]){ if (!S.finLoading){ S.finLoading = true; Api.call('getFinance', { month:M }).then(fin => { S.data.finance = fin; S.finLoading=false; render(); }).catch(e => { S.finLoading=false; toast(e.message, true); }); }
    return `<div class="toolbar"><h2>Финансы</h2></div><div class="empty">Загружаю ${monthName(M).toLowerCase()}…</div>`; }
  const c = calcFinance(M); const ed = true;
  const groups = [...new Set(c.income.map(l => l.group))];
  const tile = (label, v, hint, color) => `<div class="card bigkpi"><span class="eyebrow">${label}</span><b class="num" style="${color?`color:${color}`:''}">${money(v)}</b><span class="small muted">${hint}</span></div>`;
  const tools = (kind, l) => l.system ? '' : `<span class="row-tools"><button class="iconbtn sm" data-act="cfg-ren" data-kind="${kind}" data-k="${l.k}" aria-label="Переименовать «${esc(l.name)}»" title="Переименовать">✎</button><button class="iconbtn sm" data-act="cfg-del" data-kind="${kind}" data-k="${l.k}" aria-label="Удалить «${esc(l.name)}»" title="Удалить">✕</button></span>`;
  const incRow = l => `<tr data-preview-key="income:${esc(l.k)}"><td><span class="ln">${esc(l.name)}</span>${tools('income', l)}</td><td class="r muted">${l.manualOnly?'':(l.auto?money(l.auto):'—')}</td><td class="r">${l.system?'':numIn('income.'+l.k, l.manual, l.name)}</td><td class="r"><b>${l.total?money(l.total):'—'}</b></td></tr>`;
  const incomeCard = `<div class="card"><div class="card-h"><h3>1. Доходы</h3><span class="small muted">${c.f.incomeSource==='transactions'?'из транзакций + вручную':'из журнала продаж + вручную'}</span><button class="btn sm danger" data-act="income-reset">Обнулить доходы месяца</button>${c.f.incomeResetBackup?'<button class="btn sm" data-act="income-restore">Восстановить последнее обнуление</button>':''}</div>
    <div class="tbl-wrap"><table class="tbl fin fin-table"><colgroup><col style="width:40%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup><thead><tr><th>Источник</th><th class="r">${c.f.incomeSource==='transactions'?'Из транзакций':'Из журнала'}</th><th class="r">Вручную</th><th class="r">Итого</th></tr></thead><tbody>
    ${groups.map(g => `<tr class="grp"><td colspan="4">${esc(g)}</td></tr>${c.income.filter(l => l.group===g).map(incRow).join('')}`).join('')}
    ${true ? `<tr><td colspan="4"><form class="fin-add" id="cfg-add-income"><input class="input" name="name" placeholder="Новая строка дохода" required aria-label="Название"><input class="input" name="group" placeholder="Группа" list="fin-groups" value="${esc(groups[groups.length-1]||'Прочее')}" aria-label="Группа"><button class="btn sm primary" type="submit">+ Добавить</button></form>
      <datalist id="fin-groups">${groups.map(g => `<option value="${esc(g)}">`).join('')}</datalist></td></tr>` : ''}
    <tr class="sum"><td>Итого доходов</td><td></td><td></td><td class="r">${money(c.incomeTotal)}</td></tr></tbody></table></div>
    <p class="small muted">${c.f.incomeSource==='transactions'?'Автоматические доходы взяты из транзакций: продажи из журнала повторно не прибавляются. Возвраты вычитаются; депозиты показаны отдельно. Импорт транзакций не создаёт товарные продажи для процентов администратора.':'«Из журнала» — продажи из «Продажи и зарплата» ('+c.salesCount+' за месяц).'} «Вручную» — то, что прошло мимо журнала, и расхождение с кассой. ✎ — переименовать строку, ✕ — удалить (продажи удалённой строки попадут в «Прочие продажи из журнала»).</p></div>`;
  const roleOrder = ['Управляющий','Администратор','СММ','Тренер'];
  const fotHtml = roleOrder.map(role => { const rows = c.fotRows.filter(r => r.role===role); if (!rows.length) return '';
    const body = rows.map(r => `<tr data-preview-key="fot:${esc(r.key)}"><td>${esc(r.name)}<div class="small muted">${esc(r.how)}${r.manual!==null?' · сумма введена вручную':''}</div></td>
      <td class="r"><input class="input num money-in" type="number" min="0" step="100" inputmode="numeric" data-fot="${r.key}" value="${r.manual??''}" placeholder="${r.calc}" aria-label="Начислено: ${esc(r.name)}, ${role.toLowerCase()}"></td>
      <td class="r"><b>${money(r.sum)}</b></td><td class="r">${paidTo(M,r.pid,r.key)?money(paidTo(M,r.pid,r.key)):'—'}${unassignedPayouts(M,r.pid).length?'<div class="small">Есть конверты без должности</div>':''}</td></tr>`).join('');
    const sum = rows.reduce((a,r) => a+r.sum, 0);
    return role==='Тренер' ? `<tr><td colspan="4"><details class="inline-d"${S.finOpen?' open':''}><summary>Тренеры · ${rows.length} · начислено ${money(sum)}</summary><div class="tbl-wrap"><table class="tbl fin"><tbody>${body}</tbody></table></div></details></td></tr>`
      : `<tr class="grp"><td colspan="4">${role==='Администратор'?'Администраторы':role==='СММ'?'СММ':role}</td></tr>${body}`; }).join('');
  const expRow = e => `<tr data-preview-key="expense:${esc(e.k)}"><td><span class="ln">${esc(e.name)}</span>${tools('expenses', e)}</td><td class="r">${numIn('fixed.'+e.k, e.sum, e.name)}</td><td class="r"><b>${e.sum?money(e.sum):'—'}</b></td></tr>`;
  const expCard = `<div class="card"><div class="card-h"><h3>2. Расходы</h3></div>
    <div class="tbl-wrap"><table class="tbl fin fin-table"><colgroup><col style="width:40%"><col style="width:20%"><col style="width:20%"><col style="width:20%"></colgroup><thead><tr><th>Сотрудник / должность</th><th class="r">Сумма вручную</th><th class="r">Начислено</th><th class="r">Выдано</th></tr></thead><tbody>
      <tr class="grp"><td colspan="4">ФОТ (зарплаты)</td></tr>${fotHtml}
      ${c.otherPaid ? `<tr><td>Выдано сверх начисленного</td><td></td><td class="r"><b>${money(c.otherPaid)}</b></td><td></td></tr>` : ''}
      <tr class="sum"><td>Итого ФОТ</td><td></td><td class="r">${money(c.fot.accrued + c.otherPaid)}</td><td class="r">${money(c.fot.paid)}</td></tr>
      </tbody></table></div><h4>Постоянные и прочие расходы</h4>
      <div class="tbl-wrap"><table class="tbl fin fin-table fin-expenses"><colgroup><col style="width:50%"><col style="width:25%"><col style="width:25%"></colgroup><thead><tr><th>Статья расхода</th><th class="r">Сумма, ₽</th><th class="r">Итого</th></tr></thead><tbody>
      ${c.fixed.filter(x=>x.k!=='marketing').map(expRow).join('')}
      <tr><td colspan="3"><form class="fin-add" id="cfg-add-expenses"><input class="input" name="name" placeholder="Новая статья расхода" required aria-label="Название"><input class="input num" name="def" type="number" min="0" step="100" placeholder="Сумма по умолчанию" aria-label="Сумма по умолчанию"><button class="btn sm primary" type="submit">+ Добавить</button></form></td></tr>
      <tr><td>Затраты на расходники<div class="small muted">список ниже</div></td><td></td><td class="r"><b>${money(c.purchasesTotal)}</b></td></tr>
      <tr><td><a class="btn ghost sm" href="#finance-marketing">Маркетинг и реклама ↓</a></td><td></td><td class="r"><b>${money(c.marketingTotal)}</b></td></tr>
      <tr><td><a class="btn ghost sm" href="#finance-utilities">Коммуналка и сервисы ↓</a></td><td></td><td class="r"><b>${money(c.utilitiesTotal)}</b></td></tr>
      <tr><td>Затраты собственников</td><td></td><td class="r"><b>${money(c.customTotal)}</b></td></tr>
      <tr><td>Налоги и банк<div class="small muted">% от доходов</div></td><td class="r"><span class="pct-in"><input class="input num" type="number" min="0" max="30" step="0.1" data-fin="taxRate" value="${c.f.taxRate}" aria-label="Процент налогов и банка">%</span></td><td class="r"><b>${money(c.tax)}</b></td></tr>
      <tr class="sum"><td>Итого расходов</td><td></td><td class="r">${money(c.expensesTotal)}</td></tr></tbody></table></div>
    <p class="small muted">Зарплаты считаются в «Продажи и зарплата». Если ввести сумму здесь, она сразу появится там, и наоборот. В расходы идёт начисленное; если выдали больше, разница добавляется отдельной строкой.</p></div>`;
  const resCard = `<div class="card"><div class="card-h"><h3>3. Финансовый результат</h3></div>
    <dl class="totals"><dt>Доходы</dt><dd>${money(c.incomeTotal)}</dd><dt>Расходы</dt><dd>−${money(c.expensesTotal)}</dd>
      <dt class="grand">${c.profit>=0?'Прибыль':'Убыток'} месяца</dt><dd class="grand" style="color:${c.profit>=0?'var(--st-done)':'var(--st-over)'}">${money(c.profit)}</dd></dl>
    ${c.fot.accrued > c.fot.paid ? `<p class="small muted">Из начисленных зарплат ещё не выдано ${money(c.fot.accrued - c.fot.paid)}.</p>` : ''}</div>`;
  const ownerHead = c.owners.map(o => `<th class="r">${esc(o.name)}</th>`).join('');
  const ownerOpsCard = `<div class="card"><div class="card-h"><h3>4. Средства собственников</h3></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Операция</th>${ownerHead}</tr></thead><tbody>
      <tr><td>Внесено средств в студию</td>${c.owners.map(o => `<td class="r">${money(c.opSum(o.id,'in'))}</td>`).join('')}</tr>
      <tr><td>Выведено дивидендов</td>${c.owners.map(o => `<td class="r">${money(c.opSum(o.id,'div'))}</td>`).join('')}</tr>
      <tr><td>Оплачено из личных средств</td>${c.owners.map(o => `<td class="r">${money(c.personal[o.id])}</td>`).join('')}</tr>
      <tr class="sum"><td>Итого остаток в студии</td><td class="r" colspan="${c.owners.length}">${money(c.remainder)}</td></tr></tbody></table></div>
    ${(c.ops||[]).length ? `<div class="chips" style="margin-top:8px">${c.ops.map(o => `<span class="tag">${fmtDayShort(o.date)} · ${esc(nameOf(o.owner))} · ${o.type==='in'?'внёс':'дивиденды'} ${money(o.amount)}${ed?` <button class="btn ghost sm" style="min-height:0;padding:0 4px" data-act="fin-del" data-kind="ownerOps" data-id="${o.id}" aria-label="Удалить">✕</button>`:''}</span>`).join('')}</div>` : ''}
    <form class="fin-add" data-kind="ownerOps"><select class="input" name="owner" aria-label="Кто">${c.owners.filter(o => o.active).map(o => `<option value="${o.id}">${esc(o.name)}</option>`).join('')}</select>
      <select class="input" name="type" aria-label="Операция"><option value="in">Внёс в студию</option><option value="div">Вывел дивиденды</option></select>
      <input class="input" name="date" type="date" value="${todayStr()}" aria-label="Дата"><input class="input num" name="amount" type="number" min="1" step="1" inputmode="numeric" placeholder="Сумма" required aria-label="Сумма"><button class="btn sm primary" type="submit">Добавить</button></form></div>`;
  const debtCard = studioDebtSection(c);
  return `<div style="display:flex;flex-direction:column;gap:18px">
    <div class="toolbar"><h2>Финансы</h2><span class="tag lvl-owners">видят только владельцы</span><span class="spacer"></span>
      <label class="small muted" for="f-finmonth">Месяц</label><input class="input pill" type="month" id="f-finmonth" value="${M}"></div>
    <div class="bigkpis">${tile('Доходы', c.incomeTotal, monthName(M))}${tile('Расходы', c.expensesTotal, 'вкл. зарплаты и налоги')}${tile(c.profit>=0?'Прибыль':'Убыток', c.profit, 'доходы − расходы', c.profit>=0?'var(--st-done)':'var(--st-over)')}${tile('Долг студии', c.debtBal, 'перед собственниками', c.debtBal>0?'var(--st-over)':'')}</div>
    <div class="fin-grid fin-overview">${incomeCard}${expCard}${resCard}${ownerOpsCard}</div>
    <div class="fin-grid"><section id="finance-marketing">${finList('marketing','Маркетинг и реклама',c.f.marketing||[],'Рекламные расходы входят в результат выбранного месяца; автоматически не копируются.',true)}</section>
      <section id="finance-utilities">${finList('utilities','Коммуналка и сервисы',c.f.utilities||[],'Регулярные сервисы переносятся в следующий месяц с новыми датами.',true)}</section></div>
    <div class="fin-grid three">${finList('purchases','Закупки товаров и расходников', c.f.purchases, 'Если платили из своих — выберите, кто.', true)}
      ${finList('custom','Затраты собственников', c.f.custom, 'Ваши личные траты на студию.', true)}</div>
    <div class="card">
      <div class="card-h">
        <h3>Загрузка доходов из CSV</h3>
        <span class="small muted">выгрузки orders или transactions</span>
      </div>
      <div class="dropzone" id="csv-dropzone" role="button" tabindex="0" style="padding:20px;text-align:center;cursor:pointer;border:2px dashed var(--border);border-radius:12px;background:var(--bg-soft)">
        <b>Выберите или перетащите CSV заказов или транзакций</b>
        <div class="small muted" style="margin-top:6px">orders_20261029_164741.csv или transactions_20261130_222023.csv · разделитель «;» · до 2 МБ</div>
        <input type="file" id="csv-file-input" accept=".csv,text/csv" hidden>
      </div>
      <div id="csv-preview-area" style="margin-top:12px"></div>
    </div>
    ${debtCard}${personalDebtSection()}</div>`;
}

/* --- График администраторов: видят все, правят управляющий и владельцы --- */
const studioClosed=date=>!!S.data.closedDays?.[date];
const staffColor=u=>/^#[0-9a-f]{6}$/i.test(u?.color||'')?u.color:'#c9bfe8';
const shiftsOn = date => (S.data.schedule||[]).filter(x => x.date===date).sort((a,b) => a.start.localeCompare(b.start));
const KIND_SHORT = { std:'', morning:'утро+', evening:'вечер+', full:'полный' };
function shiftChip(x, compact){
  const u = userById(x.adminId); const k = shiftKind(x);
  return `<span class="sh-chip${x.adminId===S.user.id?' me':''}" style="--c:${staffColor(u)}" title="${esc(u?.name||'')} ${x.start}–${x.end}${x.half?', половина смены':''}">
    <i></i><b>${esc(compact ? (u?.name||'?').slice(0,3) : (u?.name||'?'))}</b><span class="num">${x.start.replace(':00','')}–${x.end.replace(':00','')}</span>${x.half?'<em>½</em>':''}${KIND_SHORT[k]&&!compact?`<em>${KIND_SHORT[k]}</em>`:''}</span>`;
}
/* Шкала дня 07:00–23:00 — для наглядных полос смен в календаре и списке дней */
const DAY_FROM = 7*60, DAY_TO = 23*60;
const barPos = t => Math.max(0, Math.min(100, (toMin(t)-DAY_FROM)/(DAY_TO-DAY_FROM)*100));
/* Отсчёт показываем с шагом 5 минут: текст не «дёргается» каждую минуту,
   а панель может не перерисовываться лишний раз (анти-моргание) */
const durStr = (min, round5) => { const m = round5 ? Math.max(5, Math.round(min/5)*5) : Math.round(min); return m>=60 ? `${Math.floor(m/60)} ч ${pad(m%60)} мин` : `${m} мин`; };
/* Живой статус смены: ещё не началась / идёт / завершилась */
function shiftStatus(x){
  const now = new Date(); const nm = now.getHours()*60 + now.getMinutes(); const s = toMin(x.start), e = toMin(x.end);
  if (nm < s) return { k:'wait', label:`начало в ${x.start} · через ${durStr(s-nm, true)}` };
  if (nm >= e) return { k:'done', label:`завершилась в ${x.end}` };
  return { k:'now', label:`смена идёт · до конца ${durStr(e-nm, true)}` };
}
/* Обновление обратного отсчёта прямо в DOM — без перерисовки страницы */
function liveShiftStatus(){
  if (!app || !S.user) return;
  root.querySelectorAll('.now-t[data-start]').forEach(el => { el.textContent = shiftStatus({ start:el.dataset.start, end:el.dataset.end }).label; });
}
function viewSched(){
  const M = S.schMonth || todayStr().slice(0,7); S.schMonth = M;
  const [y,m] = M.split('-').map(Number); const first = new Date(y, m-1, 1); const off = (first.getDay()+6)%7; const days = new Date(y, m, 0).getDate();
  const T = todayStr(); const can = Rules.canEditSchedule(S.user); const rates = { ...DEFAULT_RATES, ...((S.data.settings||{}).shiftRates||{}) };
  const barHtml = list => `<span class="day-bar" aria-hidden="true">${list.map(x => `<i style="left:${barPos(x.start).toFixed(1)}%;width:${(barPos(x.end)-barPos(x.start)).toFixed(1)}%;background:${esc(userById(x.adminId)?.color||'#C9BFE8')}"></i>`).join('')}</span>`;
  const cells = [];
  for (let i=0;i<off;i++) cells.push('<div class="sch-day empty" aria-hidden="true"></div>');
  for (let d=1; d<=days; d++){
    const date = `${M}-${pad(d)}`; const list = shiftsOn(date); const dow = parseYmd(date).getDay(); const past = date < T;
    cells.push(`<${can?'button':'div'} class="sch-day${date===T?' today':''}${dow===0||dow===6?' we':''}${past?' past':''}${!past && !list.length && can?' free':''}"${can?` data-act="sch-day" data-d="${date}" aria-label="${fmtDay(date)}: изменить смены"`:''}>
      <span class="d num">${d}<em>${DOW[dow]}</em></span>${studioClosed(date)?'<span class="closed-label">Выходной · студия закрыта</span>':list.map(x => shiftChip(x, true)).join('')}${barHtml(list)}${!list.length&&!studioClosed(date)?`<span class="none">${past?'—':can?'поставить':'нет смены'}</span>`:''}</${can?'button':'div'}>`);
  }
  const admins = shiftStaff().filter(u => isAdminRole(u) || (S.data.schedule||[]).some(x => x.adminId===u.id && x.date.slice(0,7)===M));
  const sums = admins.map(a => { const l = (S.data.schedule||[]).filter(x => x.adminId===a.id && x.date.slice(0,7)===M).map(x => ({ ...x, ...shiftPay(x, payrollShiftRates(a.id)) }));
    return { a, n:l.reduce((s,x)=>s+x.units,0), hours:l.reduce((s,x)=>s+x.hours,0), pay:l.reduce((s,x)=>s+x.pay,0), halves:l.filter(x=>x.half).length }; });
  const todayList = shiftsOn(T);
  const maxN = Math.max(1, ...sums.map(r => r.n));
  /* Охват месяца: сколько дней закрыто сменами (для текущего месяца — из прошедших и сегодняшнего) */
  const isCur = M === T.slice(0,7);
  const lastDay = isCur ? Number(T.slice(8)) : days;
  let covered = 0, halvesMonth = 0, hoursMonth = 0;
  for (let d=1; d<=days; d++){ const date = `${M}-${pad(d)}`; const l = shiftsOn(date); if (l.length){ if (d <= lastDay) covered++; halvesMonth += l.filter(x=>x.half).length; hoursMonth += l.reduce((s,x)=>s+shiftPay(x,rates).hours,0); } }
  const covPct = lastDay ? Math.round(covered/lastDay*100) : 0;
  const agenda = []; for (let d=1; d<=days; d++){ const date = `${M}-${pad(d)}`; if (date < T && M===T.slice(0,7)) continue; const list = shiftsOn(date);
    agenda.push(`<div class="ag-row${date===T?' today':''}" ${can?`data-act="sch-day" data-d="${date}" role="button" tabindex="0"`:''}><div class="ag-d"><b>${parseYmd(date).getDate()}</b><span>${DOW[parseYmd(date).getDay()]}</span></div>
      <div class="ag-mid"><div class="ag-s">${studioClosed(date)?'<span class="closed-label">Выходной · студия закрыта</span>':list.map(x => shiftChip(x)).join('') || '<span class="none">нет смены</span>'}</div>${barHtml(list)}</div></div>`); }
  return `<div style="display:flex;flex-direction:column;gap:16px">
    <div class="toolbar"><h2>График смен</h2><span class="spacer"></span>
      <div class="datebox"><button class="iconbtn" data-act="sch-shift" data-n="-1" aria-label="Предыдущий месяц">‹</button><span class="mlabel">${monthName(M)}</span><button class="iconbtn" data-act="sch-shift" data-n="1" aria-label="Следующий месяц">›</button></div></div>
    <div class="card today-shift"><span class="eyebrow">Сегодня · ${fmtDay(T)}</span>${studioClosed(T)?'<span class="closed-label">Выходной · студия закрыта</span>':todayList.length ? `<div class="chips">${todayList.map(x => shiftChip(x)).join('')}</div>
      <div class="now-line">${todayList.map(x => { const st = shiftStatus(x); return `<span class="now-st ${st.k}"><i aria-hidden="true"></i>${esc(userById(x.adminId)?.name||'')}: <span class="now-t" data-start="${x.start}" data-end="${x.end}">${st.label}</span></span>`; }).join('')}</div>` : '<span class="muted">по графику сегодня никого</span>'}
      ${can ? '<span class="small muted">Нажмите на день, чтобы поставить или изменить смену. По умолчанию — 09:00–21:00, половины: 1-я 09:00–15:00, 2-я 15:00–21:00.</span>' : '<span class="small muted">График меняют управляющий и владельцы.</span>'}</div>
    <div class="card sch-card"><div class="sch-grid">${['пн','вт','ср','чт','пт','сб','вс'].map(x=>`<div class="dow">${x}</div>`).join('')}${cells.join('')}</div>
      <div class="sch-agenda">${agenda.join('')}</div>
      <div class="legend" style="margin-top:12px"><span><b>½</b> — половина смены</span><span><b>утро+</b> — начало раньше 08:30</span><span><b>вечер+</b> — конец позже 21:30</span><span><b>полоса</b> — время смены на шкале 07–23</span></div></div>
    <div class="bigkpis">
      <div class="card bigkpi"><span class="eyebrow">Смен всего</span><b class="num">${String(sums.reduce((s,r)=>s+r.n,0)).replace('.',',')}</b><span class="small muted">${monthName(M)}</span></div>
      <div class="card bigkpi"><span class="eyebrow">Из них половин</span><b class="num">${halvesMonth}</b><span class="small muted">1-я 09–15 · 2-я 15–21</span></div>
      <div class="card bigkpi"><span class="eyebrow">Часов</span><b class="num">${Math.round(hoursMonth)}</b><span class="small muted">по времени смен</span></div>
      <div class="card bigkpi"><span class="eyebrow">Дней закрыто</span><b class="num">${covered} / ${lastDay}</b><span class="small muted">${isCur?'с начала месяца':'весь месяц'} · ${covPct}%</span></div></div>
    <div class="card"><div class="card-h"><h3>Итоги месяца</h3><span class="small muted">${monthName(M)}</span></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Сотрудник</th><th style="width:34%">Смен за месяц</th><th class="r">Смен</th><th class="r">Из них половин</th><th class="r">Часов</th>${can?'<th class="r">Фикс. часть</th>':''}</tr></thead><tbody>
      ${sums.map(r => `<tr><td><span style="display:inline-flex;gap:8px;align-items:center">${ava(r.a.id,true)}<b>${esc(r.a.name)}</b></span></td>
        <td><span class="emp-bar" title="${String(r.n).replace('.',',')} смен"><i style="width:${Math.round(r.n/maxN*100)}%;background:${esc(r.a.color||'#C9BFE8')}"></i></span></td>
        <td class="r">${String(r.n).replace('.',',')}</td><td class="r">${r.halves||'—'}</td><td class="r">${Math.round(r.hours)}</td>${can?`<td class="r"><b>${money(r.pay)}</b></td>`:''}</tr>`).join('')}
    </tbody></table></div></div></div>`;
}
function shiftsModal(m){
  const rates = { ...DEFAULT_RATES, ...((S.data.settings||{}).shiftRates||{}) };
  const rows = m.rows;
  return `<div class="overlay" data-act="close-bg"><div class="modal" style="max-width:720px"><div class="modal-h"><h3>Смены · ${fmtDay(m.date)}, ${DOW_FULL[parseYmd(m.date).getDay()]}</h3>${closeX}</div><label class="studio-closed"><input type="checkbox" id="sr-closed"${m.closed?' checked':''}> Выходной — студия не работает</label>
    ${rows.length ? rows.map((r,i) => { const sp = shiftPay(r, payrollShiftRates(r.adminId)); return `<div class="sh-row">
      <div class="field"><label for="sr-a-${i}">Кто на смене</label><select class="input" id="sr-a-${i}" data-sr="${i}" data-k="adminId">${shiftStaff().map(a => `<option value="${a.id}"${r.adminId===a.id?' selected':''}>${esc(a.name)} · ${rolesOf(a).map(x => ROLES[x].toLowerCase()).join(' + ')}</option>`).join('')}</select></div>
      <div class="field"><label for="sr-s-${i}">С</label><input class="input" type="time" id="sr-s-${i}" data-sr="${i}" data-k="start" value="${r.start}" step="900"></div>
      <div class="field"><label for="sr-e-${i}">До</label><input class="input" type="time" id="sr-e-${i}" data-sr="${i}" data-k="end" value="${r.end}" step="900"></div>
      <div class="field"><label for="sr-t-${i}">Оплата</label><select class="input" id="sr-t-${i}" data-sr="${i}" data-k="type"><option value="auto"${r.type==='auto'?' selected':''}>по времени</option>${SHIFT_TYPES.map(t => `<option value="${t.k}"${r.type===t.k?' selected':''}>${t.name}</option>`).join('')}</select></div>
      <label class="half"><input type="checkbox" data-sr="${i}" data-k="half"${r.half?' checked':''}> ½ смены</label>
      <div class="sh-pay small"><b>${money(sp.pay)}</b><span class="muted">${SHIFT_TYPES.find(t=>t.k===sp.kind).name.toLowerCase()}${r.half?', половина':''}</span></div>
      <button type="button" class="iconbtn sh-remove" data-act="sr-del" data-i="${i}" aria-label="Убрать смену">✕</button></div>`; }).join('') : '<p class="muted">В этот день смен нет.</p>'}
    ${(() => { const so = rows.slice().sort((x,y) => x.start.localeCompare(y.start)); for (let i=1;i<so.length;i++) if (so[i].start < so[i-1].end) return `<div class="note warn">Одновременно может работать только один администратор. Смены ${so[i-1].start}–${so[i-1].end} и ${so[i].start}–${so[i].end} пересекаются — поправьте время.</div>`; return ''; })()}
    <div class="toolbar"><button type="button" class="btn sm" data-act="sr-add">+ Смена 09:00–21:00</button>
      <button type="button" class="btn sm" data-act="sr-add" data-half1="1"${rows.some(r => r.end <= '15:00') ? ' disabled title="Первая половина на этот день уже есть"' : ''}>+ 1-я половина 09:00–15:00</button>
      <button type="button" class="btn sm" data-act="sr-add" data-half="1"${rows.some(r => r.start >= '15:00') ? ' disabled title="Вторая половина на этот день уже есть"' : ''}>+ 2-я половина 15:00–21:00</button></div>
    <p class="small muted">Половины смены: 1-я 09:00–15:00 и 2-я 15:00–21:00 — в день можно закрыть двумя людьми. Половинчатая смена оплачивается по коэффициенту ${String(rates.halfFactor).replace('.',',')} от ставки (меняется в «Продажи и зарплата»).</p>
    <div class="modal-f"><span class="spacer"></span><button class="btn" data-act="close">Отмена</button><button class="btn primary" data-act="sr-save">Сохранить</button></div></div></div>`;
}

/* --- Отчёт смены (поля настраивает владелец) --- */
const fmtN = n => (Number(n)||0).toLocaleString('ru-RU');
const repFields = () => (S.data.settings||{}).reportFields || DEFAULT_REPORT_FIELDS;
const repVal = (r, k) => (r.values||{})[k] ?? r[k] ?? '';
function reportText(r){
  const d = parseYmd(r.date); const F = repFields();
  const line = f => { const v = repVal(r, f.k); const att = F.find(x => x.attachTo===f.k); const note = att ? repVal(r, att.k) : '';
    return `${f.emoji?f.emoji+' ':''}${f.label}: ${f.type==='text' ? v : fmtN(v)}${note?` (${note})`:''}`; };
  const money = F.filter(f => f.inTotal), counts = F.filter(f => f.type==='count'), other = F.filter(f => !f.inTotal && f.type!=='count' && !f.attachTo);
  const total = money.reduce((a,f) => a + (Number(repVal(r,f.k))||0), 0);
  const blocks = [[`📆 Дата отчета: ${pad(d.getDate())}.${pad(d.getMonth()+1)}.${d.getFullYear()} г.`, ...(money.length?[`💰 Всего: ${fmtN(total)}`]:[]), ...money.map(line)].join('\n')];
  if (counts.length) blocks.push(counts.map(line).join('\n'));
  blocks.push(`Мобифитнес: выполнено задач ${Number(r.mobifitTasksDone)||0}\nПанель: выполнено ${r.tasksDone} из ${r.tasksTotal}`);
  if (other.length) blocks.push(other.map(line).join('\n'));
  if (r.comment) blocks.push(`💬 ${r.comment}`);
  return blocks.join('\n\n');
}
const reportTotal = r => repFields().filter(f => f.inTotal).reduce((a,f) => a + (Number(repVal(r,f.k))||0), 0);
const dayTeamTasks = date => S.data.tasks.filter(t => t.due===date && t.level==='team' && t.status!=='cancel'&&!t.eventArchived);
const driveNote = date => `Google Документ «Отчёты смен Sukha Prana» · фото: папка «Отчёты смен / ${date.slice(0,7)}», файл «Чек_${date}.jpg»`;
function viewRep(){
  const date = S.repDate || todayStr(); S.repDate = date;
  const rep = (S.data.reports||[]).find(r => r.date===date);
  const onShift = shiftsOn(date); const mine = onShift.some(x => x.adminId===S.user.id); const owner = isOwner(S.user);
  const canEdit = !!S.user;
  const tt = dayTeamTasks(date); const tDone = tt.filter(t => t.status==='done').length;
  let main;
  if (S.repEdit && canEdit) main = reportForm(date, rep, tDone, tt.length);
  else if (rep) main = `<div class="card rep-card"><div class="card-h"><h3>Отчёт за ${fmtDay(date)}</h3><span class="badge b-done">сдан</span></div>
      <div class="rep-wrap"><pre class="rep-text">${esc(reportText(rep))}</pre>
      <figure class="rep-photo"><img ${photoAttrs(rep.photo)} alt="Фото чека за ${fmtDay(date)}" data-act="zoom"><figcaption class="small muted">${esc(rep.photoName||`Чек_${date}.jpg`)} · нажмите, чтобы увеличить</figcaption></figure></div>
      <p class="small muted">Сдал(а) ${esc(nameOf(rep.createdBy))}${rep.updatedBy && rep.updatedBy!==rep.createdBy?`, изменил(а) ${esc(nameOf(rep.updatedBy))}`:''} · ${fmtDT(rep.updatedAt)}.</p>
      <p class="small drive">${CONFIG.MODE==='demo'?'В рабочей версии сохраняется: ':'Сохранено: '}${esc(driveNote(date))}</p>
      <div class="modal-f"><button class="btn" data-act="rep-copy">Скопировать текст для чата</button>${canEdit?`<button class="btn primary" data-act="rep-edit">Изменить отчёт</button>`:''}</div></div>`;
  else main = `<div class="card"><div class="card-h"><h3>Отчёт за ${fmtDay(date)}</h3><span class="badge ${date<todayStr()?'b-over':'b-work'}">${date<todayStr()?'не сдан':'ещё не сдан'}</span></div>
      ${onShift.length ? `<p>В графике на этот день: <b>${onShift.map(x => esc(nameOf(x.adminId))).join(', ')}</b>.</p>` : '<p class="muted">По графику в этот день смены нет.</p>'}
      ${canEdit ? `<button class="btn primary" data-act="rep-edit">Заполнить отчёт</button>` : '<p class="small muted">Заполнить и изменить отчёт может только тот, кто работает в этот день.</p>'}</div>`;
  const hist = []; for (let i=0;i<14;i++){ const d = addDays(todayStr(), -i); const r = (S.data.reports||[]).find(x => x.date===d); const sh = shiftsOn(d);
    hist.push(`<tr class="pick${d===date?' sel':''}" data-act="rep-date" data-d="${d}"><td class="num">${fmtDayShort(d)} <span class="muted small">${DOW[parseYmd(d).getDay()]}</span></td><td>${sh.map(x => esc(nameOf(x.adminId))).join(', ')||'<span class="muted">—</span>'}</td>
      <td class="r">${r?money(reportTotal(r)):'—'}</td><td>${r?'<span class="badge b-done">сдан</span>':sh.length?(d===todayStr()?'<span class="badge b-work">сегодня</span>':'<span class="badge b-over">нет</span>'):'<span class="muted small">нет смены</span>'}</td></tr>`); }
  return `<div style="display:flex;flex-direction:column;gap:16px">
    <div class="toolbar"><h2>Отчёт смены</h2><span class="spacer"></span>${owner?'<button class="btn" data-act="repfields">Поля отчёта</button>':''}<div class="datebox"><button class="iconbtn" data-act="rep-shift" data-n="-1" aria-label="Предыдущий день">‹</button><input type="date" id="f-repdate" value="${date}" aria-label="Дата отчёта"><button class="iconbtn" data-act="rep-shift" data-n="1" aria-label="Следующий день">›</button></div></div>
    <div class="sal-grid"><div class="sal-col">${main}</div>
    <div class="sal-side"><div class="card"><div class="card-h"><h3>Последние 2 недели</h3></div><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Дата</th><th>Смена</th><th class="r">Всего</th><th>Отчёт</th></tr></thead><tbody>${hist.join('')}</tbody></table></div>
</div></div></div></div>`;
}
function reportForm(date, rep, tDone, tTotal){
  const F = repFields();
  if (!S.repDraft){ const vals = {}; F.forEach(f => vals[f.k] = rep ? repVal(rep, f.k) : ''); S.repDraft = { values:vals, comment:rep?.comment||'', photo:rep?.photo||'',mobifitTasksDone:rep?.mobifitTasksDone??'' }; }
  const r = S.repDraft; const total = F.filter(f => f.inTotal).reduce((a,f) => a + (Number(r.values[f.k])||0), 0);
  const fld = f => f.type==='text'
    ? `<div class="field"><label for="rpf-${f.k}">${esc(f.emoji)} ${esc(f.label)}</label><input class="input" id="rpf-${f.k}" data-rp="${esc(f.k)}" value="${esc(r.values[f.k]??'')}"></div>`
    : `<div class="field"><label for="rpf-${f.k}">${esc(f.emoji)} ${esc(f.label)}${f.type==='money'?', ₽':''}</label><input class="input num" id="rpf-${f.k}" data-rp="${esc(f.k)}" type="number" min="0" step="1" inputmode="numeric" value="${r.values[f.k]??''}" placeholder="0"></div>`;
  const money = F.filter(f => f.inTotal), counts = F.filter(f => f.type==='count'), other = F.filter(f => !f.inTotal && f.type!=='count');
  return `<form class="card" id="rep-form"><div class="card-h"><h3>Отчёт за ${fmtDay(date)}</h3><span class="small muted">Автор и изменения сохраняются в отчёте</span></div>
    ${money.length ? `<div class="rep-sec"><span class="eyebrow">Выручка за смену</span><div class="grid3">${money.map(fld).join('')}</div>
      <div class="rep-total">💰 Всего: <b class="num" id="rp-total">${fmtN(total)}</b></div></div>` : ''}
    ${counts.length ? `<div class="rep-sec"><span class="eyebrow">Продажи и показатели</span><div class="grid3">${counts.map(fld).join('')}</div></div>` : ''}
    <div class="rep-sec"><span class="eyebrow">Задачи</span><label class="field">Количество выполненных задач в Мобифитнес<input class="input" id="rp-mobifit" type="number" min="0" max="100000" step="1" value="${r.mobifitTasksDone??''}" placeholder="0"></label><p>4️⃣ Задач выполнено <b>${tDone} из ${tTotal}</b> <span class="small muted">— по чек-листу команды, обновится при сохранении</span></p></div>
    ${other.length ? `<div class="rep-sec"><span class="eyebrow">Касса и прочее</span><div class="grid2">${other.map(fld).join('')}</div></div>` : ''}
    <div class="rep-sec"><span class="eyebrow">Фото чека — обязательно</span>
      <div class="photo-in">${r.photo ? `<img ${photoAttrs(r.photo)} alt="Фото чека" data-act="zoom"><button type="button" class="btn sm ghost" data-act="rp-photo-del">Заменить</button>`
        : `<label class="dropzone small-dz" for="rp-photo"><b>Выбрать фото из галереи или сделать снимок</b><span class="small muted">Сохранится как «Чек_${date}.jpg»</span><input type="file" id="rp-photo" accept="image/*" hidden></label>`}</div></div>
    <div class="field"><label for="rp-comment">Комментарий (необязательно)</label><textarea class="input" id="rp-comment" data-rp-c="1" rows="2">${esc(r.comment)}</textarea></div>
    <div class="modal-f"><button type="button" class="btn" data-act="rep-cancel">Отмена</button><button class="btn primary" type="submit">${rep?'Сохранить изменения':'Сдать отчёт'}</button></div></form>`;
}
function repFieldsModal(m){
  const list = m.list;
  return `<div class="overlay" data-act="close-bg"><div class="modal" style="max-width:720px"><div class="modal-h"><h3>Поля отчёта смены</h3>${closeX}</div>
    <p class="small muted">Порядок полей = порядок строк в отчёте. Суммы с галочкой «в итог» складываются в «💰 Всего». Старые отчёты сохраняют свои значения.</p>
    <div class="rf-list">${list.map((f,i) => `<div class="rf-row">
      <input class="input rf-emo" data-rf="${i}" data-k="emoji" value="${esc(f.emoji)}" aria-label="Значок" maxlength="4">
      <input class="input" data-rf="${i}" data-k="label" value="${esc(f.label)}" aria-label="Название поля">
      <select class="input" data-rf="${i}" data-k="type" aria-label="Тип">${Object.entries(REPORT_TYPES).map(([k,v]) => `<option value="${k}"${f.type===k?' selected':''}>${v}</option>`).join('')}</select>
      <label class="small rf-tot"><input type="checkbox" data-rf="${i}" data-k="inTotal"${f.inTotal?' checked':''}${f.type!=='money'?' disabled':''}> в итог</label>
      <span class="rf-btns"><button type="button" class="iconbtn" data-act="rf-up" data-i="${i}" aria-label="Выше"${i===0?' disabled':''}>↑</button><button type="button" class="iconbtn" data-act="rf-down" data-i="${i}" aria-label="Ниже"${i===list.length-1?' disabled':''}>↓</button><button type="button" class="iconbtn" data-act="rf-del" data-i="${i}" aria-label="Удалить поле">✕</button></span></div>`).join('')}</div>
    <div class="toolbar"><button type="button" class="btn sm" data-act="rf-add" data-t="count">+ Количество</button><button type="button" class="btn sm" data-act="rf-add" data-t="money">+ Сумма</button><button type="button" class="btn sm" data-act="rf-add" data-t="text">+ Текст</button><button type="button" class="btn ghost sm" data-act="rf-reset">Вернуть как было</button></div>
    <div class="note"><b>Предпросмотр:</b><pre class="rep-text" style="margin-top:6px">${esc(reportText({ date:todayStr(), values:Object.fromEntries(list.map(f => [f.k, f.type==='text'?'…':0])), tasksDone:0, tasksTotal:0 }).replace(/: 0/g, ': …'))}</pre></div>
    <div class="modal-f"><span class="spacer"></span><button class="btn" data-act="close">Отмена</button><button class="btn primary" data-act="rf-save">Сохранить</button></div></div></div>`;
}

/* --- Уведомления: центр в панели + настройки у каждого --- */
function isMutedNow(n){
  const st = S.data.notify || defaultNotify(S.user.role); const now = new Date(); const T = todayStr();
  if ((st.offDays||[]).includes(now.getDay())) return 'выходной день';
  if ((st.offDates||[]).includes(T)) return 'отмечен как нерабочий';
  if (st.onlyShifts && isAdminRole(S.user) && !shiftsOn(T).some(x => x.adminId===S.user.id) && !isManager(S.user) && !isOwner(S.user)) return 'сегодня нет вашей смены';
  const hm = `${pad(now.getHours())}:${pad(now.getMinutes())}`; const qf = st.quietFrom, qt = st.quietTo;
  if (qf && qt && (qf < qt ? (hm>=qf && hm<qt) : (hm>=qf || hm<qt))) return `тихие часы ${qf}–${qt}`;
  return '';
}
function computeNotifications(){
  if (!S.data) return [];
  const me = S.user.id, st = S.data.notify || defaultNotify(S.user.role), ty = st.types||{}; const now = Date.now(); const T = todayStr(); const out = [];
  const myTask = t => t.assignee===me || t.helper===me || (!t.assignee && isAdminRole(S.user) && t.level==='team' && shiftsOn(t.due).some(x => x.adminId===me));
  S.data.tasks.forEach(t => {
    if (ty.assigned && (t.assignee===me || t.helper===me) && t.createdBy!==me && t.createdBy!=='auto' && now - new Date(t.createdAt).getTime() < 3*864e5)
      out.push({ id:'as-'+t.id, at:t.createdAt, icon:'📌', title:'Новая задача для вас', text:`${t.title} — от ${nameOf(t.createdBy)}, срок ${fmtDayShort(t.due)} ${t.dueTime}`, task:t.id });
    if (!isOpen(t) || !myTask(t)) return;
    const left = (dueDate(t).getTime() - now)/60000;
    if (ty.deadline && left > 0 && left <= (st.remindMin||60)) out.push({ id:`dl-${t.id}-${t.due}`, at:new Date(dueDate(t).getTime() - (st.remindMin||60)*60000).toISOString(), icon:'⏰', title:`Через ${Math.round(left)} мин дедлайн`, text:t.title, task:t.id });
    if (ty.overdue && left <= 0 && t.due >= addDays(T,-3)) out.push({ id:`ov-${t.id}`, at:dueDate(t).toISOString(), icon:'⚠️', title:'Задача просрочена', text:`${t.title} — ${fmtOverdue(t)}`, task:t.id, urgent:true });
  });
  if (ty.comments) S.data.tasks.filter(t => t.assignee===me || t.helper===me || t.createdBy===me).forEach(t => (t.comments||[]).filter(c => c.by!==me && now - new Date(c.at).getTime() < 3*864e5)
    .forEach(c => out.push({ id:'cm-'+c.id, at:c.at, icon:'💬', title:`${nameOf(c.by)} прокомментировал(а)`, text:`«${t.title}»: ${c.text}`, task:t.id })));
  /* Напоминания о сменах — всем, кто может стоять в графике: админы, управляющий, владельцы */
  if (ty.schedule && (isAdminRole(S.user) || isManager(S.user) || isOwner(S.user))){ const tm = addDays(T,1); const sTom = shiftsOn(tm).find(x => x.adminId===me), sTod = shiftsOn(T).find(x => x.adminId===me);
    /* Напоминание ДО выхода на смену: срабатывает, когда до начала осталось меньше shiftRemindMin минут */
    const rm = Number(st.shiftRemindMin ?? 60);
    if (sTod && rm > 0){
      const nowMin = new Date().getHours()*60 + new Date().getMinutes();
      const diff = toMin(sTod.start) - nowMin;
      if (diff > 0 && diff <= rm) out.push({ id:`shr-${T}-${sTod.start}`, at:`${T}T${sTod.start}:00`, icon:'⏳', title:`Через ${durStr(diff)} ваша смена`, text:`Начало в ${sTod.start}, конец в ${sTod.end}${sTod.half?' (половина смены)':''}. Не забудьте отчёт в конце дня.`, view:'sched', urgent:true });
    }
    if (sTod) out.push({ id:'sh-'+T, at:T+'T07:00:00', icon:'🗓', title:'Сегодня ваша смена', text:`${sTod.start}–${sTod.end}${sTod.half?' (половина смены)':''}`, view:'sched' });
    /* О завтрашней смене напоминаем накануне вечером — время настраивается (shiftEveAt, пусто — выключено) */
    const eve = String(st.shiftEveAt ?? '19:00');
    if (sTom && eve) out.push({ id:'sh-'+tm, at:`${T}T${eve}:00`, icon:'🗓', title:'Завтра ваша смена', text:`${sTom.start}–${sTom.end}${sTom.half?' (половина смены)':''}`, view:'sched' }); }
  if (ty.report){ const hasRep = d => (S.data.reports||[]).some(r => r.date===d);
    if (shiftsOn(T).some(x => x.adminId===me) && new Date().getHours() >= 20 && !hasRep(T)) out.push({ id:'rp-'+T, at:T+'T20:00:00', icon:'🧾', title:'Сдайте отчёт смены', text:'Выручка, продления, касса и фото чека', view:'rep', urgent:true });
    if ((isOwner(S.user) || isManager(S.user)) && shiftsOn(addDays(T,-1)).length && !hasRep(addDays(T,-1))) out.push({ id:'rpm-'+addDays(T,-1), at:T+'T09:00:00', icon:'🧾', title:'Нет отчёта за вчера', text:`Смена: ${shiftsOn(addDays(T,-1)).map(x => nameOf(x.adminId)).join(', ')}`, view:'rep', date:addDays(T,-1) }); }
  if (ty.signup && isOwner(S.user)) pendingUsers().forEach(u => out.push({ id:'su-'+u.id, at:u.createdAt, icon:'👤', title:'Заявка на доступ', text:`${u.fullName} — ${ROLES[u.role].toLowerCase()}`, view:'team', urgent:true }));
  if (ty.payout) (S.data.payouts||[]).filter(p => p.recipient===me && p.issuedAt && now - new Date(p.issuedAt).getTime() < 7*864e5)
    .forEach(p => out.push({ id:'po-'+p.id, at:p.issuedAt, icon:'✉️', title:'Конверт выдан', text:`${p.periodFrom?periodLabel(p.periodFrom,p.periodTo):p.period} — выдал(а) ${nameOf(p.issuedBy)}`, view:'pay' }));
  out.push(...birthdayReminders(birthdayStaff(S.data),S.user,st,T));
  return out.sort((a,b) => String(b.at).localeCompare(String(a.at)));
}
const readKey = () => 'sp_notif_read_' + (S.user?.id||'');
const getRead = () => { try { return new Set(JSON.parse(safeLS.get(readKey())||'[]')); } catch(e){ return new Set(); } };
const setRead = set => safeLS.set(readKey(), JSON.stringify([...set].slice(-400)));
function notifModal(){
  const list = computeNotifications(); const read = getRead(); const muted = isMutedNow();
  return `<div class="overlay" data-act="close-bg"><div class="modal" style="max-width:560px"><div class="modal-h"><h3>Уведомления</h3>${closeX}</div>
    ${muted ? `<div class="note">Сейчас уведомления на телефон не приходят: ${esc(muted)}. В панели они всё равно видны.</div>` : ''}
    <div class="ntf-list">${list.length ? list.map(n => `<button class="ntf${read.has(n.id)?'':' unread'}${n.urgent?' urgent':''}" data-act="ntf-open" data-nid="${esc(n.id)}" ${n.task?`data-task="${n.task}"`:''} ${n.view?`data-view="${n.view}"`:''} ${n.date?`data-date="${n.date}"`:''}>
      <span class="ic" aria-hidden="true">${n.icon}</span><span class="tx"><b>${esc(n.title)}</b><span>${esc(n.text)}</span><span class="small muted">${fmtDT(n.at)}</span></span></button>`).join('') : '<p class="muted">Новых уведомлений нет.</p>'}</div>
    <div class="modal-f"><button class="btn ghost" data-act="ntf-readall">Прочитать все</button><span class="spacer"></span><button class="btn" data-act="notifyset">Настроить уведомления</button></div></div></div>`;
}
function notifySetModal(){
  const st = { ...defaultNotify(S.user.role), ...(S.data.notify||{}) }; const ty = st.types||{};
  const onShift = isAdminRole(S.user) || isManager(S.user) || isOwner(S.user);   // может стоять в графике
  const TYPES = [['assigned','Мне поставили задачу'],['deadline','Скоро дедлайн моей задачи'],['overdue','Моя задача просрочена'],['comments','Комментарии к моим задачам'],
    ...(onShift?[['schedule','Напоминания о сменах (до начала и накануне)']]:[]), ['report', isOwner(S.user)||isManager(S.user) ? 'Отчёт смены не сдан' : 'Пора сдать отчёт смены'],
    ...(isOwner(S.user)?[['signup','Новые заявки на доступ']]:[]), ['payout','Конверт с зарплатой выдан'], ...(canManageBirthdays(S.user)?[['birthday','Дни рождения сотрудников']]:[])];
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1);
  const standalone = window.matchMedia?.('(display-mode: standalone)').matches || navigator.standalone;
  return `<div class="overlay" data-act="close-bg"><form class="modal" id="notify-form" style="max-width:600px"><div class="modal-h"><h3>Мой профиль и уведомления</h3>${closeX}</div>
    <div class="field"><span class="small muted" style="font-weight:600">Аватар</span>${avatarPicker((userById(S.user.id)||S.user).avatar, 'my-avatar')}</div>
    <div class="install"><div class="app-ic" aria-hidden="true">${ICON_LOTUS}</div><div><b>Панель как приложение на iPhone</b>
      <ol class="small"><li>Откройте панель в Safari.</li><li>Нажмите «Поделиться» <span aria-hidden="true">⬆︎</span> → «На экран „Домой“».</li><li>Запустите Sukha Prana с иконки и разрешите уведомления.</li></ol>
      <span class="small muted">${standalone ? 'Панель уже открыта как приложение.' : ios ? 'Вы на iPhone — можно установить прямо сейчас.' : 'Уведомления на iPhone работают с iOS 16.4 и только у панели, добавленной на экран «Домой».'}</span></div></div>
    <div class="field"><span class="small muted" style="font-weight:600">Куда присылать</span>
      <label class="sw"><input type="checkbox" id="nt-push"${st.push?' checked':''}><span>На телефон (уведомления приложения)</span></label>
      <label class="sw"><input type="checkbox" id="nt-tg"${st.telegram?' checked':''}><span>В Telegram (бот студии)</span></label>
      <div class="toolbar" style="margin-top:4px">${st.tgChatId ? '<span class="tag">✓ Telegram подключён</span>' : '<span class="small muted">Telegram ещё не подключён</span>'}
        <button type="button" class="btn sm" data-act="tg-link">${st.tgChatId ? 'Подключить заново' : 'Подключить Telegram'}</button></div></div>
    <div class="field"><span class="small muted" style="font-weight:600">О чём сообщать</span>${TYPES.map(([k,l]) => `<label class="sw"><input type="checkbox" data-nt="${k}"${(k==='birthday'?ty[k]!==false:ty[k])?' checked':''}><span>${l}</span></label>`).join('')}</div>
    ${canManageBirthdays(S.user)?`<div class="field"><label for="nt-birthday-days">Напоминать о дне рождения за дней (через запятую)</label><input class="input" id="nt-birthday-days" type="text" value="${birthdayOffsets(st).join(', ')}"><span class="small muted">Например: 7, 1. Каждый срок от 0 до 60 дней. Напоминание также придёт в сам день.</span></div>`:''}
    <div class="grid3"><div class="field"><label for="nt-rem">Напомнить о дедлайне за</label><select class="input" id="nt-rem">${[15,30,60,120,180].map(n => `<option value="${n}"${Number(st.remindMin)===n?' selected':''}>${n<60?n+' мин':n/60+' ч'}</option>`).join('')}</select></div>
      <div class="field"><label for="nt-qf">Тихие часы с</label><input class="input" id="nt-qf" type="time" value="${st.quietFrom||''}"></div><div class="field"><label for="nt-qt">до</label><input class="input" id="nt-qt" type="time" value="${st.quietTo||''}"></div></div>
    ${onShift ? `<div class="field shift-rem"><span class="small muted" style="font-weight:600">Напоминание до выхода на смену</span>
      <div class="grid3">
        <div class="field"><label for="nt-shrem">До начала смены за</label><select class="input" id="nt-shrem">
          <option value="0"${!Number(st.shiftRemindMin ?? 60)?' selected':''}>выключено</option>
          ${[15,30,45,60,90,120,180].map(n => `<option value="${n}"${Number(st.shiftRemindMin ?? 60)===n?' selected':''}>${n<60?n+' мин':n/60+' ч'}</option>`).join('')}</select></div>
        <div class="field"><label for="nt-sheve">Накануне вечером в</label><input class="input" id="nt-sheve" type="time" value="${esc(st.shiftEveAt ?? '19:00')}" list="nt-sheve-list">
          <datalist id="nt-sheve-list"><option value="18:00"></option><option value="19:00"></option><option value="20:00"></option><option value="21:00"></option></datalist></div>
        <div class="field"><label for="nt-sheve-off">Или выключить накануне</label><label class="sw" style="margin-top:8px"><input type="checkbox" id="nt-sheve-off"${!st.shiftEveAt && st.shiftEveAt!==undefined || st.shiftEveAt===''?' checked':''}><span>не напоминать накануне</span></label></div>
      </div>
      <span class="small muted">Придёт и в панель, и на телефон (пуш/Telegram): «Через N минут ваша смена». Накануне — во сколько напомнить о завтрашней смене.</span></div>` : ''}
    <div class="field"><span class="small muted" style="font-weight:600">Не беспокоить по дням недели</span>${dayChips('nt-days', st.offDays||[])}</div>
    ${isAdminRole(S.user) ? `<label class="sw"><input type="checkbox" id="nt-only"${st.onlyShifts?' checked':''}><span>Присылать только в дни моих смен по графику</span></label>` : ''}
    <div class="field"><span class="small muted" style="font-weight:600">Отдельные нерабочие дни (отпуск, отгул)</span>
      <div class="chips" id="nt-dates">${(st.offDates||[]).slice().sort().map(d => `<span class="tag">${fmtDay(d)} <button type="button" class="btn ghost sm" style="min-height:0;padding:0 4px" data-act="nt-date-del" data-d="${d}" aria-label="Убрать">✕</button></span>`).join('') || '<span class="small muted">не выбраны</span>'}</div>
      <div class="toolbar"><input class="input pill" type="date" id="nt-newdate" min="${todayStr()}" aria-label="Нерабочий день"><button type="button" class="btn sm" data-act="nt-date-add">Добавить день</button></div></div>
    <div class="toolbar" style="margin-top:2px"><button type="button" class="btn sm" data-act="my-pass">Сменить мой пароль</button><span class="spacer"></span><span class="small muted">Панель ${BUILD_NAME} · сервер ${S.data.build ? 'v'+S.data.build : '—'}</span></div>
    <div class="modal-f"><button type="button" class="btn ghost" data-act="nt-test">Проверить уведомление</button><span class="spacer"></span><button type="button" class="btn" data-act="close">Отмена</button><button class="btn primary" type="submit">Сохранить</button></div></form></div>`;
}
/* Всплывающее уведомление внутри панели (так выглядит пуш на телефоне) */
const shownPush = new Set();
function showPush(n){
  if (!app) return;   // защиты от запуска вне страницы (автотесты в node)
  app.querySelector('.push')?.remove();
  const el = document.createElement('button'); el.className = 'push'; el.type = 'button';
  el.innerHTML = `<span class="app-ic sm" aria-hidden="true">${ICON_LOTUS}</span><span class="tx"><span class="small muted">SUKHA PRANA · сейчас</span><b>${esc(n.title)}</b><span>${esc(n.text)}</span></span>`;
  el.addEventListener('click', () => { el.remove(); if (n.task){ const t = S.data.tasks.find(x => x.id===n.task); if (t){ S.modal = { type:'task', task:JSON.parse(JSON.stringify(t)) }; render(); } } else if (n.view){ S.view = n.view; render(); } });
  app.appendChild(el); setTimeout(() => el.remove(), 6000);
}
function pushNew(){
  if (!S.user || isMutedNow() || !(S.data.notify||{}).push) return;
  const read = getRead(); const fresh = computeNotifications().filter(n => !read.has(n.id) && !shownPush.has(n.id) && n.urgent);
  if (fresh.length){ fresh.forEach(n => shownPush.add(n.id)); showPush(fresh[0]); }
}

/* --- Мобильная навигация: нижняя панель как в приложении --- */
function bottomNav(tabs){
  const main = ['day','sched','rep'].filter(k => tabs.some(t => t[0]===k));
  const ic = { day:'✓', sched:'🗓', rep:'🧾' };
  const more = tabs.filter(t => !main.includes(t[0]));
  return `<nav class="bnav" aria-label="Разделы">${main.map(k => { const t = tabs.find(x => x[0]===k); return `<button class="bn${S.view===k?' on':''}" data-act="view" data-v="${k}"><span class="bi" aria-hidden="true">${ic[k]}</span><span>${k==='day'?'Задачи':t[1]}</span>${t[2]?`<span class="cnt">${t[2]}</span>`:''}</button>`; }).join('')}
    <button class="bn" data-act="ntf"><span class="bi" aria-hidden="true">🔔</span><span>Уведомл.</span>${unreadCount()?`<span class="cnt">${unreadCount()}</span>`:''}</button>
    <button class="bn${more.some(t=>t[0]===S.view)?' on':''}" data-act="more"><span class="bi" aria-hidden="true">☰</span><span>Ещё</span></button></nav>`;
}
function moreSheet(){
  /* На телефоне шторка «Ещё» повторяет те же группы, что и верхнее меню на компьютере */
  const groups = getNavGroups().map(g => ({ ...g, items:g.items.filter(t => !['day','sched','rep'].includes(t[0])) })).filter(g => g.items.length);
  return `<div class="overlay sheet-o" data-act="close-bg"><div class="sheet"><div class="grab" aria-hidden="true"></div>
    ${groups.map(g => `<div class="sheet-g">${esc(g.label)}</div>${g.items.map(([k,l,c]) => `<button class="sheet-i${S.view===k?' on':''}" data-act="view" data-v="${k}">${l}${c?`<span class="cnt">${c}</span>`:''}</button>`).join('')}`).join('')}
    <button class="sheet-i" data-act="notifyset">Мои уведомления и установка на iPhone</button><button class="sheet-i" data-act="logout">Выйти</button></div></div>`;
}
const unreadCount = () => { const r = getRead(); return computeNotifications().filter(n => !r.has(n.id)).length; };

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 8 · ВЫГРУЗКИ CSV И PDF
   Что делает:   скачивание таблиц и отчётов.
   Можно менять: заголовки столбцов.
   Не трогать:   остальное.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 8. ОТЧЁТЫ ---------- */
function reportTasks(){
  const b = dayBuckets(S.date);
  return [...b.carried, ...b.recurring, ...b.dueToday];
}
function csvFor(kind){
  const sep = ';'; const q = v => `"${String(sheetText(v??'')).replace(/"/g,'""')}"`;
  if (kind==='stats'){
    const rows = loadRows(); const ws = weeklySeries();
    return '﻿' + [['Сотрудник','Создал','Выполнил','Открыто','Просрочено'].join(sep), ...rows.map(r => [r.u.name,r.created,r.done,r.open,r.over].map(q).join(sep)),
      '', ['Неделя с','Выполнено, %','Задач'].join(sep), ...ws.map(w => [w.label, w.value??'', w.n].map(q).join(sep))].join('\r\n');
  }
  const head = ['ID','Название','Ответственный','Статус','Прогресс, %','Дедлайн','Дата создания','Создатель'];
  return '﻿' + [head.join(sep), ...reportTasks().map(t => [t.id, t.title, t.assignee?nameOf(t.assignee):'Админ смены', STATUS[dispStatus(t)]+(t.late?' (с опозданием)':''), t.progress,
    `${fmtDayShort(t.due)}.${t.due.slice(0,4)} ${t.dueTime}`, fmtDT(t.createdAt), nameOf(t.createdBy)].map(q).join(sep))].join('\r\n');
}
function reportHtml(kind){
  const now = new Date(); const stamp = `${pad(now.getDate())}.${pad(now.getMonth()+1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
  if (kind==='stats'){
    const rows = loadRows(); const ws = weeklySeries(); const m = dayMetrics(S.date);
    return `<div id="report-src"><h2>Статистика задач на ${fmtDay(S.date)}</h2><p>Sukha Prana · сформирован ${stamp} · ${esc(S.user.name)}</p>
      <p><b>Выполнено за день:</b> ${m.pct??'—'}% (${m.done} из ${m.total}) · <b>Просрочено сейчас:</b> ${allOverdue().length}</p>
      <table><thead><tr><th>Сотрудник</th><th>Создал</th><th>Выполнил</th><th>Открыто</th><th>Просрочено</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.u.name)}</td><td>${r.created}</td><td>${r.done}</td><td>${r.open}</td><td>${r.over}</td></tr>`).join('')}</tbody></table>
      <p style="margin-top:12px"><b>По неделям:</b> ${ws.map(w=>`${w.label}: ${w.value??'—'}%`).join(' · ')}</p></div>`;
  }
  const list = reportTasks(); const m = dayMetrics(S.date);
  return `<div id="report-src"><h2>Отчёт по задачам за ${fmtDay(S.date)} ${S.date.slice(0,4)}</h2><p>Sukha Prana · сформирован ${stamp} · ${esc(S.user.name)}</p>
    <p><b>Процент выполнения:</b> ${m.pct??'—'}% (${m.done} из ${m.total}) · <b>Просрочено:</b> ${list.filter(isOverdue).length}</p>
    <table><thead><tr><th>ID</th><th>Задача</th><th>Ответственный</th><th>Статус</th><th>%</th><th>Дедлайн</th><th>Создал</th></tr></thead><tbody>
    ${list.map(t=>`<tr><td>${esc(t.id)}</td><td>${esc(t.title)}</td><td>${esc(t.assignee?nameOf(t.assignee):'Админ смены')}</td><td>${STATUS[dispStatus(t)]}${t.late?' (с опозданием)':''}</td><td>${t.progress}</td><td>${fmtDayShort(t.due)} ${t.dueTime}</td><td>${esc(nameOf(t.createdBy))}</td></tr>`).join('')}</tbody></table></div>`;
}
function exportModal(m){
  return `<div class="overlay" data-act="close-bg"><div class="modal wide"><div class="modal-h"><h3>Выгрузить отчёт</h3><button class="iconbtn" data-act="close" aria-label="Закрыть">✕</button></div>
    <div class="report-preview">${reportHtml(m.kind)}</div>
    ${CONFIG.MODE==='demo' ? '<div class="note">В прототипе браузер может не дать скачать файл. На странице Тильды CSV и PDF скачиваются сразу. Кнопка «Скопировать CSV» работает везде.</div>' : ''}
    <div class="modal-f"><button class="btn" data-act="copy-csv" data-kind="${m.kind}">Скопировать CSV</button><button class="btn" data-act="dl-csv" data-kind="${m.kind}">Скачать CSV</button><button class="btn primary" data-act="dl-pdf" data-kind="${m.kind}">Скачать PDF</button></div></div></div>`;
}
function downloadBlob(text, name, type){
  const blob = new Blob([text], { type }); const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function loadScript(src, globalName){ return new Promise((ok,fail) => { if (window[globalName]) return ok(); const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => fail(new Error('Не удалось загрузить нужную библиотеку. Проверьте интернет и повторите.')); document.head.appendChild(s); }); }
async function downloadPdf(kind){
  await loadScript(CONFIG.HTML2PDF_URL, 'html2pdf');
  const el = document.getElementById('report-src');
  const name = kind==='stats' ? `statistika_${S.date}.pdf` : `otchet_zadachi_${S.date}.pdf`;
  await window.html2pdf().set({ margin:10, filename:name, jsPDF:{ unit:'mm', format:'a4', orientation:'landscape' } }).from(el).save();
}

/** CSV обоих видов: BOM, экранированные кавычки и переносы строк внутри поля. */
function readStudioCSV(text){
  const rows=[];let row=[],cell='',quoted=false;
  text=String(text).replace(/^\uFEFF/,'');
  for(let i=0;i<text.length;i++){
    const c=text[i];
    if(c==='"'){if(quoted&&text[i+1]==='"'){cell+='"';i++;}else if(quoted||!cell.trim())quoted=!quoted;else throw Error('Кавычка внутри неэкранированного поля.');}
    else if(c===';'&&!quoted){row.push(cell.trim());cell='';}
    else if((c==='\n'||c==='\r')&&!quoted){if(c==='\r'&&text[i+1]==='\n')i++;row.push(cell.trim());if(row.some(Boolean))rows.push(row);row=[];cell='';}
    else cell+=c;
  }
  if(quoted)throw Error('Не закрыта кавычка в CSV.');
  row.push(cell.trim());if(row.some(Boolean))rows.push(row);return rows;
}
function parseStudioCSV(text){
  const rows=readStudioCSV(text);if(!rows.length)throw Error('CSV пуст.');
  const head=rows.shift().map(x=>x.toLowerCase().replace(/ё/g,'е').replace(/\s+/g,' ').trim());
  const at=name=>head.indexOf(name),isTx=['касса','дата','назначение','операция','сумма','id'].every(x=>head.includes(x));
  if(!isTx&&!(head[0]?.includes('дат')&&head[1]?.includes('клиент')&&head[2]?.includes('сумм')&&head[5]?.includes('состав')))throw Error('Неизвестный формат. Нужна выгрузка orders или transactions с исходными заголовками.');
  const matchProduct = (name) => {
    /* Полное сопоставление «Состав продажи» из выгрузки orders_*.csv со справочником PRODUCTS.
       Порядок важен: сначала специфичные («утренний», «коммерческ», «беременн»),
       потом номера абонементов (16 раньше 8/6/4), в конце — разовые. */
    const s = String(name || '').toLowerCase();
    if (s.includes('супер знакомство')) return 'trial_super';
    if (s.includes('знакомство')) return 'trial';                // «Знакомство» и «Индивидуальное знакомство» — пробные
    if (s.includes('утренн')) return 'morning8';                 // «Утренний абонемент на 8 групповых занятий»
    if (s.includes('безлимит')) return s.includes('дневн') ? 'dayunlim' : 'unlim';
    if (s.includes('коммерческ')) return 'commercial';           // абонементы на коммерческие классы
    if (s.includes('беременн')) return 'pregnant';
    if (s.includes('медитац') || s.includes('звуков') || s.includes('чаш')) return 'sound';
    if (s.includes('фитмост') || s.includes('fitmost')) return 'fitmost';
    if (s.includes('аренда')) return 'rent';
    if (s.includes('носочк') || s.includes('полотенц') || s.includes('коврик') || s.includes('одежд') || s.includes('товар')) return 'goods';
    if (s.includes('заморозк')) return 'freeze';
    if (s.includes('индивидуальн') || s.includes('персональн') || s.includes('сплит')) return 'personal';
    if (s.includes('16')) return 'ab16';                         // проверяем раньше 6 — иначе «на 16» поймается как «на 6»
    if (s.includes('8')) return 'ab8';
    if (s.includes('6')) return 'ab6';
    if (s.includes('4')) return 'ab4';
    if (s.includes('разовое')) return 'single';
    return 'other'; // «БЕСПЛАТНО», «Чайная церемония» и прочее — попадает в «Прочие продажи из журнала»
  };
  const parseNum=v=>{const str=String(v??'').replace(/[\s\u00a0]/g,'').replace(',','.');if(!str)return 0;if(!/^-?\d+(?:\.\d+)?$/.test(str))throw Error('Некорректная сумма в CSV.');const n=Number(str);if(!Number.isFinite(n)||Math.abs(n)>1e9)throw Error('Сумма вне допустимого диапазона.');return n;};
  const dateOf=v=>{const m=String(v||'').match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s|$)/);const date=m?`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`:String(v||'').slice(0,10);if(!validDate(date))throw Error('Некорректная дата в CSV.');return date;};
  const result={format:isTx?'transactions':'orders',orders:[],transactions:[],skipped:0,rows:rows.length};
  rows.forEach((clean,index)=>{
    if(clean.length!==head.length)throw Error(`Строка ${index+2}: число столбцов не совпадает с заголовком.`);
    if(isTx){
      const purpose=clean[at('назначение')].toLowerCase(),operation=clean[at('операция')].toLowerCase();
      const kind=operation==='зачисление'&&purpose==='продажа'?'sale':operation==='списание'&&purpose==='возврат продажи'?'refund':operation==='зачисление'&&purpose==='зачисление на депозит'?'deposit':'';
      if(!kind){result.skipped++;return;}
      const amount=Math.abs(parseNum(clean[at('сумма')]));if(!amount){result.skipped++;return;}
      const externalId=clean[at('id')];if(!/^[A-Za-z0-9_.:@-]{1,100}$/.test(externalId))throw Error(`Строка ${index+2}: неверный ID транзакции.`);
      result.transactions.push({externalId,date:dateOf(clean[at('дата')]),kind,amount});return;
    }
    const amount=parseNum(clean[2]),refund=parseNum(clean[8]),discountRub=parseNum(clean[3]),sellerName=(clean[6]||'').trim();
    if(discountRub<0)throw Error('Скидка не может быть отрицательной.');
    /* Сумма уже включает скидку в рублях. Для журнала нужен процент от полной цены. */
    const discount=amount+discountRub>0?Math.round(discountRub/(amount+discountRub)*10000)/100:0;
    /* Сопоставление продавца сохранено для прежней выгрузки orders. */
    const sur=sellerName.split(' ')[0].toLowerCase();
    const seller=sellerName&&sellerName!=='-'?(S.data.users||[]).find(u=>{const fn=String(u.fullName||'').toLowerCase(),nm=String(u.name||'').toLowerCase();return sur.length>2&&fn.includes(sur)||sellerName.toLowerCase()===nm;}):null;
    result.orders.push({date:dateOf(clean[0]),client:clean[1],amount,discount,netAmount:amount-refund,isRefund:!!(clean[7]&&clean[7]!=='-'),productKey:matchProduct(clean[5]),itemsName:clean[5],sellerId:seller?.id||'',comment:clean[10]||''});
  });
  return result;
}
/* Старое имя оставлено для интеграций и тестового крючка. */
function parseOrdersCSV(text){return parseStudioCSV(text).orders;}

function bindCsvImport() {
  const zone = document.getElementById('csv-dropzone');
  const input = document.getElementById('csv-file-input');
  const preview = document.getElementById('csv-preview-area');
  if (!zone || !input || !preview) return;
  const open = () => input.click();
  zone.onclick = open;
  zone.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } };
  zone.ondragover = e => { e.preventDefault(); zone.classList.add('drag'); };
  zone.ondragleave = () => zone.classList.remove('drag');
  zone.ondrop = e => {
    e.preventDefault(); zone.classList.remove('drag');
    const f = e.dataTransfer?.files?.[0];
    if (f) handleCsvFile(f, preview);
  };
  input.onchange = () => { if (input.files?.[0]) handleCsvFile(input.files[0], preview); input.value = ''; };
}

function handleCsvFile(file, preview) {
  if(S._csvImportBusy){toast('Дождитесь окончания импорта.',true);return;}
  const selection=S._csvSelection=(S._csvSelection||0)+1;
  S._csvOrders=null;S._csvTransactions=null;S._csvMonth=null;preview.innerHTML='';
  if(!file.name.toLowerCase().endsWith('.csv')){toast('Нужен файл .csv',true);return;}
  if(!file.size||file.size>2*1024*1024){toast('CSV должен быть непустым и не больше 2 МБ.',true);return;}
  const month=S.finMonth,reader=new FileReader();
  reader.onload=()=>{
    if(S._csvSelection!==selection||S.finMonth!==month||!preview.isConnected)return;
    try{
      const data=parseStudioCSV(String(reader.result||'')),isTx=data.format==='transactions';
      const all=isTx?data.transactions:data.orders,rows=all.filter(o=>o.date.startsWith(month+'-'));
      const valid=isTx?rows:rows.filter(o=>o.netAmount>0);
      if(valid.length>2000)throw Error('Больше 2000 строк за месяц: разделите файл.');
      if(!valid.length)throw Error('Нет подходящих строк за '+monthName(month).toLowerCase()+'. Выберите нужный месяц в финансах.');
      const total=valid.reduce((a,o)=>a+(isTx?(o.kind==='refund'?-o.amount:o.amount):o.netAmount),0);
      const txSum=kind=>valid.filter(o=>o.kind===kind).reduce((a,o)=>a+o.amount,0);
      preview.innerHTML=`<div class="note"><b>${isTx?'Транзакции':'Заказы'} · ${monthName(month)}</b><p>Строк к проверке: ${valid.length}. Сумма до проверки дублей: <b>${money(total)}</b>. Строк других месяцев: ${all.length-rows.length}. Пропущено: ${data.skipped+rows.length-valid.length}.</p>
        ${isTx?`<p>Продажи: ${money(txSum('sale'))}; возвраты: −${money(txSum('refund'))}; депозиты: ${money(txSum('deposit'))}.</p><p>Доходы месяца будут считаться по транзакциям вместо журнала продаж. Ручные доходы сохранятся и прибавятся отдельно — проверьте, нет ли в них тех же оплат. Депозиты считаются полученными деньгами. Товарные продажи и проценты администратора этим файлом не заполняются.</p>`:'<p>Доходы будут считаться по журналу продаж вместо транзакций. Частичные возвраты учтены в суммах; полные возвраты и бесплатные строки не импортируются.</p>'}
        <p>Повторные строки ${isTx?'с тем же ID транзакции':'с той же датой, клиентом, суммой и примечанием'} сервер пропустит. Итог будет показан после сохранения.</p></div>
        <div class="tbl-wrap" style="max-height:220px;overflow:auto;margin:8px 0"><table class="tbl"><thead><tr><th>Дата</th><th>${isTx?'Операция':'Клиент'}</th><th>${isTx?'ID':'Товар'}</th><th>Сумма</th></tr></thead><tbody>${valid.slice(0,30).map(o=>`<tr><td>${esc(o.date)}</td><td>${esc(isTx?{sale:'Продажа',refund:'Возврат',deposit:'Депозит'}[o.kind]:o.client)}</td><td>${esc(isTx?o.externalId:o.itemsName)}</td><td>${money(isTx?(o.kind==='refund'?-o.amount:o.amount):o.netAmount)}</td></tr>`).join('')}</tbody></table></div>
        <div class="toolbar"><button class="btn primary" data-act="csv-import-confirm">${isTx?'Сохранить доходы по транзакциям':'Импортировать заказы в журнал'}</button><button class="btn ghost" data-act="csv-import-cancel">Отмена</button></div>`;
      S._csvMonth=month;S._csvTransactions=isTx?valid:null;S._csvOrders=isTx?null:valid;
    }catch(e){S._csvOrders=null;S._csvTransactions=null;preview.innerHTML=`<p role="alert" style="color:var(--st-over)">Ошибка: ${esc(e.message)}</p>`;}
  };
  reader.onerror=()=>toast('Не удалось прочитать файл',true);reader.readAsText(file,'UTF-8');
}

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 9 · КНОПКИ И ФОРМЫ
   Что делает:   что происходит при нажатии кнопок и отправке форм. Каждое действие — строка case 'имя-действия'.
   Можно менять: тексты всплывающих сообщений (toast).
   Не трогать:   имена действий — они совпадают с data-act в БЛОКЕ 7.
   ════════════════════════════════════════════════════════════════════════ */
/* ---------- 9. СОБЫТИЯ ---------- */
let toastTimer;
function toast(msg, isErr){
  if (!app) return;   // страница ещё не готова (автотесты в node) — просто пропускаем сообщение
  app.querySelector('.toast')?.remove(); clearTimeout(toastTimer);
  const el = document.createElement('div'); el.className = 'toast'+(isErr?' err':''); el.textContent = msg; el.setAttribute('role','status'); app.appendChild(el);
  toastTimer = setTimeout(() => el.remove(), isErr ? 4200 : 2200);
}
async function run(fn, okMsg){
  if (S.busy) return; S.busy = true;
  try { await fn(); if (okMsg) toast(okMsg); }
  catch(e){ toast(e.message || 'Что-то пошло не так. Повторите.', true); if (S.data) render(); }
  finally { S.busy = false; }
}
const replaceIn = (arr, item) => { const i = arr.findIndex(x => x.id===item.id); if (i>=0) arr[i]=item; else arr.push(item); };
/* Сохранение задачи: сервер возвращает задачу и пересчитанные общие задачи (прогресс по связке) */
async function saveTask(task){
  const r = await Api.call('saveTask', { task });
  replaceIn(S.data.tasks, r.task); if (r.parent) replaceIn(S.data.tasks, r.parent); if (r.oldParent) replaceIn(S.data.tasks, r.oldParent);
  return r.task;
}
/* Окно задачи после действия: показываем свежую версию, не теряя несохранённых правок в полях формы */
function refreshTaskModal(id){
  if (S.modal?.type!=='task' || S.modal.task.id!==id) return;
  const fresh = S.data.tasks.find(x => x.id===id); if (!fresh) return;
  S.modal.task = document.getElementById('task-form') ? { ...fresh, ...readTaskForm() } : JSON.parse(JSON.stringify(fresh));
}
function keepFormAndRerender(t){ refreshTaskModal(t.id); render(); document.getElementById('cmt-list')?.scrollTo(0, 1e6); }
function addComment(id){
  const ta = document.getElementById('cmt-text'); const text = (ta?.value||'').trim();
  if (!text){ ta?.focus(); toast('Напишите текст комментария.', true); return; }
  run(async () => { const t = await Api.call('addComment', { id, text }); replaceIn(S.data.tasks, t); keepFormAndRerender(t); document.getElementById('cmt-text')?.focus(); }, 'Комментарий добавлен');
}
const blankTask = extra => ({ id:'', title:'', desc:'', level: isPureSmm(S.user) ? 'smm' : Rules.levelsFor(S.user).slice(-1)[0], assignee: (isPureAdmin(S.user) || isPureSmm(S.user))?S.user.id:'', helper:'', start:S.date, due:S.date,
  dueTime:CONFIG.DEFAULT_DUE_TIME, priority:'mid', status:'todo', progress:0, block:'', parentId:'', ...extra });
const finMonthData = () => S.data.finance[S.finMonth];
async function saveFin(data){ S.data.finance = await Api.call('saveFinance', { month:S.finMonth, data }); }

root.addEventListener('change',e=>{
  if(e.target.id!=='task-attachment-input'||!e.target.files?.length) return;
  const files=[...e.target.files],taskId=e.target.dataset.task,modal=S.modal;
  if(S.busy){toast('Дождитесь завершения текущей операции.',true);e.target.value='';return;}
  const draft=document.getElementById('task-form')?readTaskForm():{};
  run(async()=>{
    for(const file of files){
      const payload=await readTaskFile(file);const r=await Api.call('addTaskAttachment',{taskId,file:payload,requestId:uid('upload')});replaceIn(S.data.tasks,r.task);
      if(S.modal===modal) modal.task={...modal.task,...draft,attachments:r.task.attachments};
    }
    if(S.modal===modal)render();
  },'Вложения сохранены');
});
root.addEventListener('change', async e=>{
  const el=e.target;
  if (el.id==='inventory-query' || el.id==='inventory-kind') {
    S.inventoryQuery=document.getElementById('inventory-query').value;
    S.inventoryKind=document.getElementById('inventory-kind').value; render(); return;
  }
  if (el.id!=='iv-file' || !el.files?.[0] || S.modal?.type!=='inventory') return;
  const modal=S.modal; const read=modal.photoRead=(modal.photoRead||0)+1; modal.photoBusy=true;
  document.getElementById('iv-save').disabled=true;
  try {
    const images=await inventoryImages(el.files[0]);
    if (S.modal!==modal || modal.photoRead!==read) return;
    Object.assign(modal.item,images);
    const img=document.createElement('img'); img.className='inventory-thumb'; img.alt='Превью'; img.src=images.thumbnail;
    document.getElementById('iv-preview').replaceChildren(img);
  } catch(err){ if (S.modal===modal && modal.photoRead===read) { el.value=''; toast(err.message,true); } }
  finally { if (S.modal===modal && modal.photoRead===read) { modal.photoBusy=false; document.getElementById('iv-save').disabled=false; } }
});
root.addEventListener('click', e => {
  const el = e.target.closest('[data-act]'); if (!el) return;
  const act = el.dataset.act, id = el.dataset.id;
  if (act==='close-bg' && e.target!==el) return;
  if(fieldDrafts.size&&!['save-fields','discard-fields','logout','nav-group'].includes(act)){toast('Сначала сохраните или отмените изменения.',true);return;}
  switch(act){
    /* вход и регистрация */
    case 'pick-login': S.loginPick = el.dataset.l; render(); document.getElementById('lg-btn')?.focus(); break;
    case 'auth-mode': S.authMode = el.dataset.m; render(); break;
    case 'logout': Auth.logout(); break;
    case 'boot-retry': S.bootError=''; run(async () => { await loadAll(); }); break;
    case 'reset-demo': S.modal = { type:'confirm', title:'Сбросить демо-данные?', text:'Все изменения в прототипе удалятся, вернутся задачи из ваших таблиц.', yes:'Сбросить', on: async () => { DemoServer.reset(); await loadAll(); toast('Демо-данные восстановлены'); } }; render(); break;
    /* навигация */
    case 'view': switchTab(el.dataset.v); break;
    /* группа верхнего меню: раскрыть/свернуть (пункты внутри — обычный 'view') */
    case 'nav-group': setNavOpen(S.navOpen===el.dataset.g ? '' : el.dataset.g); break;
    case 'show-overdue': S.view='day'; S.overdueOnly=true; render(); break;
    case 'hide-overdue': S.overdueOnly=false; render(); break;
    case 'day-shift': S.date = addDays(S.date, Number(el.dataset.n)); S.overdueOnly=false; render(); break;
    case 'period-apply': {const from=document.getElementById('period-from').value,to=document.getElementById('period-to').value;if(!validDate(from)||!validDate(to)||from>to){toast('Укажите начало и конец периода в правильном порядке.',true);break;}S.periodFrom=from;S.periodTo=to;S.view='day';render();break;}
    case 'period-week': S.periodFrom=S.date;S.periodTo=addDays(S.date,6);S.view='day';render();break;
    case 'period-clear': S.periodFrom='';S.periodTo='';render();break;
    case 'go-today': S.periodFrom='';S.periodTo='';S.date = todayStr(); render(); break;
    case 'toggle-sec': S.expanded[el.dataset.k] = !S.expanded[el.dataset.k]; render(); break;
    case 'cal-shift': { const [y,m] = S.calMonth.split('-').map(Number); const d = new Date(y, m-1+Number(el.dataset.n), 1); S.calMonth = ymd(d).slice(0,7); render(); break; }
    case 'cal-pick': S.periodFrom='';S.periodTo='';S.date = el.dataset.d; S.view='day'; S.overdueOnly=false; render(); break;
    /* задачи */
    case 'event-edit': if(canManageBirthdays(S.user)){S.modal={type:'event',id};render();}break;
    case 'event-info': S.modal={type:'eventinfo',id};render();break;
    case 'event-toggle-archive': S.eventArchive=!S.eventArchive;render();break;
    case 'event-task-add': {const e=(S.data.events||[]).find(e=>e.id===id);if(!e||!canManageBirthdays(S.user))break;S.modal={type:'task',task:blankTask({level:'team',parentId:e.rootTaskId,block:'События',due:e.date,start:todayStr()<e.date?todayStr():e.date,assignee:e.assignee})};render();break;}
    case 'event-archive': S.modal={type:'confirm',title:'Убрать событие в архив?',text:'Событие и его задачи исчезнут из рабочих списков. Выполненная история сохранится; событие можно восстановить из архива.',yes:'В архив',on:async()=>{const r=await Api.call('archiveEvent',{id,archived:true});S.data.events=r.events;S.data.tasks=r.tasks;}};render();break;
    case 'event-restore': run(async()=>{const r=await Api.call('archiveEvent',{id,archived:false});S.data.events=r.events;S.data.tasks=r.tasks;render();},'Событие восстановлено');break;
    case 'new-task': S.modal = { type:'task', task:blankTask() }; render(); document.getElementById('tf-title')?.focus(); break;
    case 'new-child': { const p = S.data.tasks.find(x => x.id===id); S.modal = { type:'task', task:blankTask({ parentId:id, level:p.level, block:p.block, due:p.due, assignee:p.assignee }), backTo:id }; render(); document.getElementById('tf-title')?.focus(); break; }
    case 'edit': { const t = S.data.tasks.find(x => x.id===id); if(t?.eventRoot){S.modal={type:'eventinfo',id:t.eventId};render();break;}if (t){ S.modal = { type:'task', task:JSON.parse(JSON.stringify(t)) }; render(); } break; }
    case 'close': if (S.modal?.backTo){ const p = S.data.tasks.find(x => x.id===S.modal.backTo); S.modal = p ? { type:'task', task:JSON.parse(JSON.stringify(p)) } : null; } else S.modal=null; render(); break;
    case 'close-bg': S.modal=null; render(); break;
    case 'comments': { const t = S.data.tasks.find(x => x.id===id); if (t){ S.modal = { type:'task', task:JSON.parse(JSON.stringify(t)) }; render(); const ta = document.getElementById('cmt-text'); ta?.focus(); document.getElementById('cmt-list')?.scrollTo(0, 1e6); ta?.scrollIntoView({ block:'center' }); } break; }
    case 'add-comment': addComment(id); break;
    case 'del-comment': run(async () => { const t = await Api.call('deleteComment', { id, cid:el.dataset.cid }); replaceIn(S.data.tasks, t); keepFormAndRerender(t); }, 'Комментарий удалён'); break;
    case 'take': run(async () => { const t = S.data.tasks.find(x => x.id===id); await saveTask({ ...t, assignee:S.user.id }); render(); }, 'Задача ваша'); break;
    case 'quick-done': run(async () => { const t = S.data.tasks.find(x => x.id===id); await saveTask({ ...t, status:'done' }); refreshTaskModal(id); render(); }, 'Готово! Задача выполнена'); break;
    case 'reopen': run(async () => { const t = S.data.tasks.find(x => x.id===id); await saveTask({ ...t, status:'work' }); refreshTaskModal(id); render(); }, 'Задача снова в работе'); break;
    case 'unlink': run(async () => { const k = S.data.tasks.find(x => x.id===id); const pid = k.parentId; await saveTask({ ...k, parentId:'' }); refreshTaskModal(pid); render(); }, 'Задача отвязана'); break;
    case 'del-task': {
      const t = S.data.tasks.find(x => x.id===id);
      if (!t) break;
      const isOwnerOrMgr = isOwner(S.user) || isManager(S.user);
      const isChain = !!(t.recurringId || t.parentId || S.data.tasks.some(x => x.parentId === t.id));
      if (isChain && isOwnerOrMgr) {
        S.modal = {
          type: 'confirm-chain',
          task: t,
          title: 'Удаление задачи и серии',
          text: t.recurringId
            ? 'Эта задача является регулярной (повторяющейся). Что именно удалить?'
            : 'Эта задача связана в цепочку с другими. Как выполнить удаление?'
        };
      } else {
        S.modal = {
          type: 'confirm',
          title: 'Удалить задачу?',
          text: 'Задача удалится у всех сотрудников безвозвратно. Связанные задачи (если есть) станут самостоятельными.',
          on: async () => {
            await Api.call('deleteTask', { id });
            const tt = S.data.tasks.find(x => x.id===id);
            S.data.tasks = S.data.tasks.filter(x => x.id !== id);
            S.data.tasks.forEach(c => { if (c.parentId===id) c.parentId=''; });
            if (tt?.parentId) {
              const p = S.data.tasks.find(x => x.id===tt.parentId);
              if (p) { const v = computeLinkedProgress(S.data.tasks, p.id); p.progress = v===null ? (p.status==='done'?100:0) : v; }
            }
            toast('Задача удалена');
          }
        };
      }
      render();
      break;
    }
    case 'do-del-single': {
      S.modal = null;
      run(async () => {
        await Api.call('deleteTask', { id });
        const tt = S.data.tasks.find(x => x.id===id);
        S.data.tasks = S.data.tasks.filter(x => x.id !== id);
        S.data.tasks.forEach(c => { if (c.parentId===id) c.parentId=''; });
        if (tt?.parentId) {
          const p = S.data.tasks.find(x => x.id===tt.parentId);
          if (p) { const v = computeLinkedProgress(S.data.tasks, p.id); p.progress = v===null ? (p.status==='done'?100:0) : v; }
        }
        toast('Задача удалена');
        render();
      });
      break;
    }
    case 'do-del-chain': {
      S.modal = null;
      run(async () => {
        const r = await Api.call('deleteTaskChain', { id, deleteFutureOnly: false });
        if (r.tasks) S.data.tasks = r.tasks;
        else S.data.tasks = S.data.tasks.filter(x => x.id !== id); // fallback
        toast(r.removed ? `Удалено задач: ${r.removed}` : 'Цепочка удалена');
        render();
      });
      break;
    }
    case 'confirm-yes': { if(S.modal.confirmMonth&&document.getElementById('income-reset-month')?.value!==S.modal.confirmMonth){toast('Введите месяц из подтверждения.',true);break;}const fn = S.modal.on; S.modal=null; run(async () => { await fn(); render(); }); render(); break; }
    /* регулярные дела */
    case 'tpls': S.modal = { type:'tpls' }; render(); break;
    case 'tpl-edit': S.modal = { type:'tpl', tpl: id ? JSON.parse(JSON.stringify(S.data.templates.find(x => x.id===id))) : {} }; render(); document.getElementById('rp-t')?.focus(); break;
    case 'toggle-tpl': run(async () => { const t = S.data.templates.find(x => x.id===id); const r = await Api.call('saveTemplate', { tpl:{ ...t, active:!t.active } }); replaceIn(S.data.templates, r.tpl); S.data.tasks = r.tasks; render(); }, 'Сохранено'); break;
    case 'tpl-del': S.modal = { type:'confirm', title:'Удалить регулярное дело?', text:'Будущие ещё не начатые дела удалятся. Прошлые останутся в истории.', on: async () => { const r = await Api.call('deleteTemplate', { id }); S.data.templates = S.data.templates.filter(x => x.id!==id); S.data.tasks = r.tasks; S.modal = { type:'tpls' }; toast('Регулярное дело удалено'); } }; render(); break;
    /* отчёты */
    case 'export': S.modal = { type:'export', kind: el.dataset.kind }; render(); break;
    case 'copy-csv': { const txt = csvFor(el.dataset.kind).replace(/^﻿/,''); navigator.clipboard?.writeText(txt).then(() => toast('CSV скопирован — вставьте в Excel или Google Таблицу'), () => toast('Не удалось скопировать. Выделите таблицу вручную.', true)); break; }
    case 'dl-csv': try { downloadBlob(csvFor(el.dataset.kind), el.dataset.kind==='stats'?`statistika_${S.date}.csv`:`otchet_zadachi_${S.date}.csv`, 'text/csv;charset=utf-8'); toast('CSV сформирован'); } catch(err){ toast('Скачивание заблокировано. Используйте «Скопировать CSV».', true); } break;
    case 'dl-pdf': run(() => downloadPdf(el.dataset.kind), 'PDF сформирован'); break;
    /* выплаты, отзывы, гайд */
    case 'save-fields': run(async()=>{const controls=[...root.querySelectorAll(draftSelector)];const invalid=controls.find(r=>fieldDrafts.has([r.id,...Object.entries(r.dataset).flat()].join('|'))&&(r.validity?.badInput||r.validity?.rangeUnderflow||r.validity?.rangeOverflow));if(invalid){invalid.reportValidity();throw Error('Проверьте значения полей перед сохранением.');}controls.forEach(r=>r.disabled=true);try{for(const [key,d] of [...fieldDrafts]){await saveFieldDraft(d);if(fieldDrafts.get(key)===d)fieldDrafts.delete(key);}S._lastHtml='';await loadAll();}finally{controls.forEach(r=>r.disabled=false);}},'Изменения сохранены');break;
    case 'discard-fields': fieldDrafts.clear();S._lastHtml='';render();break;
    case 'issue': run(async () => { const p = await Api.call('issuePayout', { id }); replaceIn(S.data.payouts, p); render(); toast(isOwner(S.user) && p.amount ? `Конверт выдан — ${money(p.amount)} учтено в финансах за ${monthName(payoutMonth(p)).toLowerCase()}` : 'Отмечено: конверт выдан'); }); break;
    case 'del-pay': S.modal = { type:'confirm', title:'Удалить выплату?', text:'Запись исчезнет из журнала.', on: async () => { await Api.call('deletePayout', { id }); S.data.payouts = S.data.payouts.filter(x => x.id!==id); toast('Выплата удалена'); } }; render(); break;
    case 'rev-filter': S.revFilter = el.dataset.k; render(); break;
    case 'sync-reviews': run(async () => { const r = await Api.call('syncReviews'); S.data.reviews = r.reviews; S.data.settings = r.settings; render(); toast(r.added ? `Загружено новых отзывов: ${r.added}` : 'Новых отзывов нет'); }); break;
    case 'confirm-rev': run(async () => { const r = await Api.call('confirmReview', { id, value: el.dataset.v==='1' }); replaceIn(S.data.reviews, r); render(); }, el.dataset.v==='1'?'Отзыв подтверждён':'Подтверждение снято'); break;
    case 'guide-edit': { const g = S.data.guide.find(x => x.id===id); S.guideDraft = { id:g.id, title:g.title, steps:normSteps(g), sourceFile:g.sourceFile||'' }; render(); break; }
    case 'guide-new': S.guideDraft = { id:'', title:'', steps:[{ t:'', img:'' }] }; render(); document.getElementById('gf-t')?.focus(); break;
    case 'guide-cancel': S.guideDraft = null; render(); break;
    case 'step-add': S.guideDraft.steps.push({ t:'', img:'' }); render(); root.querySelector(`[data-gstep="${S.guideDraft.steps.length-1}"]`)?.focus(); break;
    case 'step-del': S.guideDraft.steps.splice(Number(el.dataset.i),1); render(); break;
    case 'step-img-del': S.guideDraft.steps[Number(el.dataset.i)].img=''; render(); break;
    case 'zoom': S.modal = { type:'img', src: el.getAttribute('src') }; render(); break;
    case 'guide-import': S.modal = { type:'import', stage:'pick', mode:'replace' }; render(); break;
    case 'imp-again': S.modal = { type:'import', stage:'pick', mode:S.modal.mode }; render(); break;
    case 'imp-go': run(doImport); break;
    case 'guide-del': S.modal = { type:'confirm', title:'Удалить инструкцию?', text:'Её не будет видно никому из команды.', on: async () => { await Api.call('deleteGuide', { id }); S.data.guide = S.data.guide.filter(x => x.id!==id); S.guideDraft=null; toast('Инструкция удалена'); } }; render(); break;
    /* команда */
    case 'approve': { const role = document.getElementById('ap-'+id)?.value; run(async () => { const r = await Api.call('approveUser', { id, role }); replaceIn(S.data.users, r.user); S.data.notifications = r.notifications; render(); }, 'Доступ открыт'); break; }
    case 'reject': S.modal = { type:'confirm', title:'Отклонить заявку?', text:`${userById(id)?.fullName||''} не сможет войти в панель.`, yes:'Отклонить', on: async () => { const r = await Api.call('rejectUser', { id }); replaceIn(S.data.users, r.user); S.data.notifications = r.notifications; toast('Заявка отклонена'); } }; render(); break;
    case 'toggle-user': run(async () => { const u = userById(id); const r = await Api.call('saveUser', { user:{ id, active:!u.active } }); replaceIn(S.data.users, r); render(); }, 'Доступ изменён'); break;
    case 'pass': S.modal = { type:'pass', id }; render(); document.getElementById('pw-1')?.focus(); break;
    /* ---------- Важные контакты ---------- */
    case 'inventory-edit': {
      const item = id ? (S.data.inventory||[]).find(x=>x.id===id) : {};
      if (!item || !inventoryReady()) break;
      S.modal={ type:'inventory', item:{ ...item } }; render(); break;
    }
    case 'inventory-photo': run(async()=>{
      const session=Api.token; const r=await Api.call('getInventoryPhoto',{ id });
      if (session!==Api.token || !S.user) return;
      S.modal={ type:'inventory-photo', photo:r.photo }; render();
    }); break;
    case 'inventory-remove-photo': if (S.modal?.type==='inventory') {
      S.modal.photoRead=(S.modal.photoRead||0)+1; S.modal.item.photo=''; S.modal.item.thumbnail=''; S.modal.photoBusy=false;
      document.getElementById('iv-preview').replaceChildren(); document.getElementById('iv-file').value=''; document.getElementById('iv-save').disabled=false;
    } break;
    case 'inventory-delete': {
      const item=S.modal.item;
      S.modal={ type:'confirm', title:'Удалить позицию?', text:item.name, on:async()=>{
        await Api.call('deleteInventory',{ id:item.id, expectedUpdatedAt:item.updatedAt });
        S.data.inventory=S.data.inventory.filter(x=>x.id!==item.id); S.modal=null; render();
      } }; render(); break;
    }
    case 'contact-edit': { const c = id ? (S.data.contacts||[]).find(x => x.id===id) : null; S.modal = { type:'contact', c: c ? JSON.parse(JSON.stringify(c)) : null }; render(); document.getElementById('cf-name')?.focus(); break; }
    case 'contact-del': { const c = (S.data.contacts||[]).find(x => x.id===id); if (!c) break;
      S.modal = { type:'confirm', title:'Удалить контакт?', text:`«${c.name}» будет убран из важных контактов.`, yes:'Удалить',
        on: async () => { const r = await Api.call('deleteContact', { id }); S.data.contacts = r.contacts; S.modal = null; render(); } };
      render(); break; }
    /* ---------- Профиль: смена своего пароля ---------- */
    case 'my-pass': S.modal = { type:'changepass' }; render(); document.getElementById('cp-0')?.focus(); break;
    /* Баннер «Доступна новая версия» */
    case 'upd-reload': location.reload(); break;
    case 'user-edit': S.modal = { type:'user', id }; render(); break;
    case 'birthday-clear': run(async()=>{const r=await Api.call('saveBirthday',{id,birthDate:'',kind:el.dataset.kind});const p=el.dataset.kind==='trainer'?trainerById(id):userById(id);if(p)p.birthDate=r.birthDate;render();},'Дата удалена');break;
    case 'trainer-edit': S.modal = { type:'trainer', id }; render(); document.getElementById('trf-n')?.focus(); break;
    /* продажи и зарплата */
    case 'sal-tab': if(fieldDrafts.size){toast('Сначала сохраните изменения.',true);break;} S.salTab = el.dataset.k;if(S.salTab==='owners'&&!S.data.finance?.[S.salMonth]){run(async()=>{S.data.finance=await Api.call('getFinance',{month:S.salMonth});render();});}else render();break;
    /* ---------- Шаблоны зарплаты: пресеты ставок и копирование месяца ---------- */
    case 'preset-edit': if (!(isOwner(S.user) || isManager(S.user))){ toast('Пресеты ставок доступны владельцу и управляющему', true); break; }
      S.modal = { type:'preset', kind:el.dataset.kind||'staff', id:el.dataset.id||'', prefill:presetPrefill(el.dataset.kind||'staff') }; render(); break;
    case 'preset-apply': {
      const kind = el.dataset.kind; const presetId = document.getElementById('preset-sel')?.value;
      if (!presetId){ toast('Сначала выберите пресет в списке', true); break; }
      run(async () => { const r = await Api.call('applyRatePreset', { kind, presetId, ids:presetTargets(kind) });
        S.data.ratePresets = r.presets ?? S.data.ratePresets; if (r.rates) S.data.rates = r.rates;
        toast(`Ставка применена: ${r.applied} чел.`); render(); }, 'Пресет применён');
      break; }
    case 'preset-del': S.modal = { type:'confirm', title:'Удалить пресет ставки?', text:'Сама ставка у сотрудников не меняется — удалится только шаблон.',
        on: async () => { const r = await Api.call('deleteRatePreset', { id }); S.data.ratePresets = r.presets; S.modal = { type:'preset', kind:el.dataset.kind, id:'', prefill:presetPrefill(el.dataset.kind) }; toast('Пресет удалён'); } }; render(); break;
    case 'copy-month': if (!(isOwner(S.user) || isManager(S.user))){ toast('Копировать месяц может владелец или управляющий', true); break; }
      S.copyMonthFrom = ''; S.modal = { type:'copymonth' }; render(); break;
    case 'sal-admin': if(fieldDrafts.size){toast('Сначала сохраните изменения.',true);break;}S.salAdmin = id; render(); break;
    case 'sale-edit': S.modal = { type:'sale', id, seller: el.dataset.seller }; render(); break;
    case 'sale-del': S.modal = { type:'confirm', title:'Удалить продажу?', text:'Она пропадёт из расчёта зарплаты и доходов.', on: async () => { await Api.call('deleteSale', { id }); S.data.sales = S.data.sales.filter(x => x.id!==id); toast('Продажа удалена'); } }; render(); break;
    case 'pen-edit': S.modal = { type:'penalty', id, admin: el.dataset.admin }; render(); break;
    case 'pen-del': S.modal = { type:'confirm', title:'Удалить нарушение?', text:'Неустойка пересчитается.', on: async () => { await Api.call('deletePenalty', { id }); S.data.penalties = S.data.penalties.filter(x => x.id!==id); toast('Нарушение удалено'); } }; render(); break;
    case 'sal-payout': { const a = userById(S.salAdmin); const c = calcPayroll(S.salMonth, S.salAdmin); const adv = el.dataset.kind==='advance';
      const amount = adv ? c.advance : Math.max(0, c.net - c.advance); if (!(amount>0)){ toast('Сумма к выплате — 0 ₽.', true); break; }
      run(async () => { const p = await Api.call('savePayout', { p:{ salaryKey:`adm:${a.id}`,recipient:a.id, periodFrom:`${S.salMonth}-01`, periodTo: adv ? `${S.salMonth}-15` : ymd(new Date(Number(S.salMonth.slice(0,4)), Number(S.salMonth.slice(5)), 0)), amount, plannedDate: adv ? `${S.salMonth}-20` : todayStr(), comment: adv ? 'Аванс' : 'Окончательный расчёт (за вычетом аванса)' } }); S.data.payouts.push(p); render(); }, `Выплата ${money(amount)} добавлена в «Выплаты»`); break; }
    /* перенос задачи */
    case 'move': S.modal = { type:'move', id, back: S.modal?.type==='task' ? S.modal.task.id : '' }; render(); break;
    case 'mv-quick': { const i = document.getElementById('mv-d'); if (i) i.value = el.dataset.d; root.querySelectorAll('[data-act=mv-quick]').forEach(c => c.classList.toggle('on', c===el)); break; }
    /* график */
    case 'sch-shift': { const [y,m] = (S.schMonth||todayStr().slice(0,7)).split('-').map(Number); S.schMonth = ymd(new Date(y, m-1+Number(el.dataset.n), 1)).slice(0,7); render(); break; }
    case 'sch-day': { const date = el.dataset.d; S.modal = { type:'shifts', date, closed:studioClosed(date), rows: shiftsOn(date).map(x => ({ ...x })) }; render(); break; }
    case 'sr-add': { if(S.modal.closed){toast('Снимите отметку выходного перед добавлением смены.',true);break;}const half = el.dataset.half==='1'; const half1 = el.dataset.half1==='1'; const used = S.modal.rows.map(r => r.adminId); const a = adminsList().find(x => !used.includes(x.id)) || shiftStaff().find(x => !used.includes(x.id)) || shiftStaff()[0];
      const rows = S.modal.rows; const lastEnd = rows.map(r => r.end).sort().pop();
      if (half && rows.length===1 && rows[0].start < '15:00' && rows[0].end > '15:00'){ rows[0].end = '15:00'; rows[0].half = true; }
      const start = half ? (lastEnd && lastEnd < '21:00' && rows.length>1 ? lastEnd : '15:00') : SHIFT_DEFAULT.start;
      if (half1){ /* 1-я половина 09:00–15:00: если целая смена перекрывает 15:00 — оставляем от неё вторую половину */
        if (rows.length===1 && rows[0].start < '15:00' && rows[0].end > '15:00'){ rows[0].start = '15:00'; rows[0].half = true; }
        rows.push({ adminId:a?.id||'', start:'09:00', end:'15:00', half:true, type:'auto', note:'' });
      } else rows.push({ adminId:a?.id||'', start, end:SHIFT_DEFAULT.end, half, type:'auto', note:'' });
      render(); break; }
    case 'sr-del': S.modal.rows.splice(Number(el.dataset.i),1); render(); break;
    case 'sr-save': { const m = S.modal; run(async () => { S.data.schedule = await Api.call('saveShifts', { date:m.date, shifts:m.rows,closed:!!m.closed });S.data.closedDays={...S.data.closedDays,[m.date]:!!m.closed}; S.modal = null; render(); }, 'График сохранён'); break; }
    /* отчёт смены */
    case 'rep-date': S.repDate = el.dataset.d; S.repEdit = false; S.repDraft = null; render(); break;
    case 'rep-shift': { const d = addDays(S.repDate||todayStr(), Number(el.dataset.n)); if (validDate(d)){ S.repDate = d; S.repEdit=false; S.repDraft=null; render(); } break; }
    case 'rep-edit': S.repEdit = true; S.repDraft = null; render(); break;
    case 'rep-cancel': S.repEdit = false; S.repDraft = null; render(); break;
    case 'rp-photo-del': S.repPhotoRequest = (S.repPhotoRequest || 0) + 1; S.repDraft.photo = ''; render(); break;
    case 'repfields': S.modal = { type:'repfields', list: repFields().map(f => ({ ...f })) }; render(); break;
    case 'rf-add': S.modal.list.push({ k:'', label:'', emoji:'', type:el.dataset.t, inTotal:false }); render(); root.querySelectorAll('.rf-row input[data-k=label]')[S.modal.list.length-1]?.focus(); break;
    case 'rf-del': S.modal.list.splice(Number(el.dataset.i),1); render(); break;
    case 'rf-up': case 'rf-down': { const i = Number(el.dataset.i), j = act==='rf-up' ? i-1 : i+1; const L = S.modal.list; [L[i], L[j]] = [L[j], L[i]]; render(); break; }
    case 'rf-reset': S.modal.list = DEFAULT_REPORT_FIELDS.map(f => ({ ...f })); render(); break;
    case 'rf-save': { const list = S.modal.list.filter(f => f.label.trim()); if (!list.length){ toast('Оставьте хотя бы одно поле.', true); break; }
      run(async () => { S.data.settings = await Api.call('saveReportFields', { fields:list }); S.modal = null; S.repDraft = null; render(); }, 'Поля отчёта сохранены'); break; }
    case 'rep-copy': { const r = (S.data.reports||[]).find(x => x.date===S.repDate); if (!r) break; navigator.clipboard?.writeText(reportText(r)).then(() => toast('Текст отчёта скопирован — вставьте в чат'), () => toast('Не удалось скопировать. Выделите текст вручную.', true)); break; }
    /* уведомления */
    case 'ntf': S.modal = { type:'ntf' }; render(); break;
    case 'ntf-open': { const read = getRead(); read.add(el.dataset.nid); setRead(read);
      if (el.dataset.task){ const t = S.data.tasks.find(x => x.id===el.dataset.task); S.modal = t ? { type:'task', task:JSON.parse(JSON.stringify(t)) } : null; }
      else if (el.dataset.view){ S.view = el.dataset.view; if (el.dataset.date) S.repDate = el.dataset.date; S.modal = null; }
      render(); break; }
    case 'ntf-readall': { const read = getRead(); computeNotifications().forEach(n => read.add(n.id)); setRead(read); render(); break; }
    case 'notifyset': S.modal = { type:'notifyset' }; S.ntDraftDates = null; render(); break;
    case 'nt-date-add': { const d = document.getElementById('nt-newdate')?.value; if (!d) { toast('Выберите дату.', true); break; } const st = S.data.notify;
      run(async () => { S.data.notify = await Api.call('saveNotify', { notify:{ offDates:[...new Set([...(st.offDates||[]), d])] } }); render(); }, 'День добавлен'); break; }
    case 'nt-date-del': { const st = S.data.notify; run(async () => { S.data.notify = await Api.call('saveNotify', { notify:{ offDates:(st.offDates||[]).filter(x => x!==el.dataset.d) } }); render(); }); break; }
    case 'nt-test': showPush({ title:'Проверка уведомления', text:'Так будут выглядеть напоминания о задачах и сменах.' });
      if (CONFIG.MODE==='gas') run(async () => { const r = await Api.call('testNotify'); toast(r.sent ? `Отправлено: ${r.sent.join(', ')}` : 'Пока некуда отправить: подключите Telegram или пуш на телефоне.'); }); break;
    case 'tg-link':
      if (CONFIG.MODE!=='gas' || !CONFIG.TG_BOT){ toast('В рабочей версии здесь откроется бот студии в Telegram — нажмите в нём «Старт», и уведомления начнут приходить.'); break; }
      run(async () => { const r = await Api.call('tgLinkCode'); S.tgPending = true; window.open(`https://t.me/${CONFIG.TG_BOT}?start=${r.code}`, '_blank'); toast('В Telegram нажмите «Старт». Потом вернитесь сюда — статус обновится в течение минуты.'); }); break;
    case 'more': S.modal = { type:'more' }; render(); break;
    /* выплаты: быстрый выбор периода */
    case 'pf-previous': {const month=shiftedMonth(todayStr().slice(0,7),-1);document.getElementById('pf-month').value=month;setPayoutPeriod(month);break;}
    case 'pf-range': { const M = document.getElementById('pf-month').value; const last = ymd(new Date(Number(M.slice(0,4)), Number(M.slice(5)), 0)); const k = el.dataset.k;
      document.getElementById('pf-from').value = k==='h2' ? M+'-16' : M+'-01'; document.getElementById('pf-to').value = k==='h1' ? M+'-15' : last; break; }
    case 'extra-role': { const u = userById(id); const r = el.dataset.r; const has = (u.extraRoles||[]).includes(r);
      run(async () => { const x = await Api.call('saveUser', { user:{ id, extraRoles: has ? u.extraRoles.filter(z => z!==r) : [...(u.extraRoles||[]), r] } });
        replaceIn(S.data.users, x);
        /* совмещение «тренер» меняет и список тренеров — подтягиваем свежий, чтобы категория «Тренеры» обновилась сразу */
        if (r==='trainer'){ try { await loadAll(); return; } catch(e){} }
        render(); }, has ? 'Совмещение снято' : 'Совмещение добавлено'); break; }
    /* финансы: режим редактирования */
    case 'cle-add': S.modal.cl.push({ id:'n'+Date.now().toString(36), text:'', p:0, done:false }); redrawCl(); { const ins = root.querySelectorAll('[data-cle]'); ins[ins.length-1]?.focus(); } break;
    case 'cle-del': S.modal.cl.splice(Number(el.dataset.i),1); redrawCl(); break;
    case 'cle-up': { const i = Number(el.dataset.i); const L = S.modal.cl; [L[i-1], L[i]] = [L[i], L[i-1]]; redrawCl(); break; }
    case 'pp-pick': { const t = S.data.tasks.find(x => x.id===id); document.getElementById('tf-parent').value = id; document.getElementById('tf-parent-q').value = t?.title || ''; document.getElementById('pp-list').hidden = true; break; }
    case 'my-avatar': run(async () => { const u = await Api.call('saveAvatar', { avatar:el.dataset.a }); replaceIn(S.data.users, u); S.user = { ...S.user, avatar:u.avatar }; render(); }, 'Аватар обновлён'); break;
    case 'set-avatar': run(async () => { const u = await Api.call('saveAvatar', { id, avatar:el.dataset.a }); replaceIn(S.data.users, u); render(); }, 'Аватар обновлён'); break;
    case 'au-avatar': S.modal.d.avatar = el.dataset.a; root.querySelectorAll('[data-act=au-avatar]').forEach(b => b.classList.toggle('on', b===el)); break;
    case 'user-add': S.modal = { type:'adduser' }; render(); document.getElementById('au-fio')?.focus(); break;
    case 'cfg-ren': S.modal = { type:'cfgren', kind:el.dataset.kind, k:el.dataset.k }; render(); document.getElementById('cr-n')?.select(); break;
    case 'pay-out': { const key = el.dataset.key; const [, id] = key.split(':'); const M = S.salMonth; const a = payAccrual(M, key); const amount = a.sum - paidTo(M, id,key);
      if(unassignedPayouts(M,id).length){toast('Сначала укажите должность у прежних конвертов во вкладке «Выплаты».',true);break;}if (!(amount>0)) break; const last = ymd(new Date(Number(M.slice(0,4)), Number(M.slice(5)), 0));
      run(async () => { const p = await Api.call('savePayout', { p:{ salaryKey:key,recipient:id, periodFrom:M+'-01', periodTo:last, amount, plannedDate:todayStr(), comment:`${PAY_KINDS[a.kind].title}: начисление за ${monthName(M).toLowerCase()}` } }); S.data.payouts.push(p); render(); }, `Выплата ${money(amount)} добавлена в «Выплаты»`); break; }
    case 'cfg-del': { const kind = el.dataset.kind, k = el.dataset.k; const cfg = JSON.parse(JSON.stringify(S.data.finConfig)); const item = cfg[kind].find(x => x.k===k);
      S.modal = { type:'confirm', title:`Удалить «${item?.name||''}»?`, text: kind==='income' ? 'Строка пропадёт из доходов во всех месяцах. Если к ней шли продажи из журнала, они попадут в «Прочие продажи».' : 'Статья пропадёт из расходов во всех месяцах.',
        on: async () => { cfg[kind] = cfg[kind].filter(x => x.k!==k); S.data.finConfig = await Api.call('saveFinConfig', { config:cfg }); toast('Удалено'); } }; render(); break; }
    /* финансы */
    case 'fin-del': { const kind=el.dataset.kind;const item=(finMonthData()[kind]||[]).find(x=>x.id===id);run(async()=>{S.data.finance=await Api.call('deleteFinanceItem',{month:S.finMonth,kind,id,expectedUpdatedAt:item?.updatedAt});render();},'Удалено');break; }
    case 'personal-debt-delete': S.modal={type:'confirm',title:'Удалить личную операцию?',text:'Изменится только личный долг Екатерины перед Владиславом.',on:async()=>{S.data.personalDebt=await Api.call('deletePersonalDebt',{id});}};render();break;
    case 'attachment-download': run(async()=>{
      const token=Api.token;const file=await Api.call('getTaskAttachment',{taskId:el.dataset.task,id});if(token!==Api.token||!S.user)return;
      if(file.mime.startsWith('image/')) {S.modal={type:'img',src:'data:'+file.mime+';base64,'+file.data};render();return;}
      const bytes=Uint8Array.from(atob(file.data),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:file.mime}));
      const link=document.createElement('a');link.href=url;link.download=file.name;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    });break;
    case 'attachment-delete': {const taskId=el.dataset.task;S.modal={type:'confirm',title:'Удалить вложение?',text:'Файл перестанет быть доступен из задачи.',on:async()=>{const r=await Api.call('deleteTaskAttachment',{taskId,id});replaceIn(S.data.tasks,r.task);S.modal={type:'task',task:JSON.parse(JSON.stringify(r.task))};}};render();break;}
    case 'debt-del': S.modal = { type:'confirm', title:'Удалить запись о долге?', text:'Остаток долга пересчитается.', on: async () => { S.data.debt = await Api.call('deleteDebt', { id }); toast('Удалено'); } }; render(); break;
    case 'income-reset': {const month=S.finMonth;run(async()=>{const p=await Api.call('getIncomeResetPreview',{month});S.modal={type:'confirm',title:'Обнулить доходы за '+monthName(month).toLowerCase()+'?',text:`Будут убраны продажи месяца (${p.sales}), транзакции (${p.transactions}) и ручные доходы. Это изменит проценты зарплаты, зависящие от продаж и выручки. Записи расходов, выплат и долгов сохранятся; расчётные налоги и зарплата по процентам пересчитаются. Последнее обнуление можно восстановить, пока не добавлены новые доходы.`,confirmMonth:month,yes:'Обнулить доходы',on:async()=>{const r=await Api.call('resetFinanceIncome',{month,revision:p.revision,confirmation:month});S.data.sales=r.sales;S.data.finance=r.finance;toast('Доходы месяца обнулены');}};render();});break;}
    case 'income-restore': {const month=S.finMonth;S.modal={type:'confirm',title:'Восстановить доходы за '+monthName(month).toLowerCase()+'?',text:'Вернутся продажи, транзакции и ручные доходы из последнего обнуления. Если после него появились новые доходы, сервер остановит восстановление.',yes:'Восстановить',on:async()=>{const r=await Api.call('restoreFinanceIncome',{month});S.data.sales=r.sales;S.data.finance=r.finance;toast('Доходы восстановлены');}};render();break;}
    case 'csv-import-cancel': {S._csvSelection=(S._csvSelection||0)+1;const prev=document.getElementById('csv-preview-area');if(prev)prev.innerHTML='';S._csvOrders=null;S._csvTransactions=null;S._csvMonth=null;break;}
    case 'csv-import-confirm': {
      const orders=S._csvOrders,transactions=S._csvTransactions,month=S._csvMonth;
      if(month!==S.finMonth||!(orders?.length||transactions?.length)){toast('Выберите файл заново для текущего месяца.',true);break;}
      if(S._csvImportBusy)break;S._csvImportBusy=true;el.disabled=true;
      run(async()=>{try{
        const r=transactions?await Api.call('importFinanceTransactions',{month,transactions,confirmSource:true}):await Api.call('importFinanceOrders',{month,orders,confirmSource:true});
        if(r.sales)S.data.sales=r.sales;if(r.finance)S.data.finance=r.finance;
        S._csvOrders=null;S._csvTransactions=null;S._csvMonth=null;render();
        const preview=document.getElementById('csv-preview-area');if(preview)preview.innerHTML=`<div class="note">Сохранено новых строк: <b>${r.count}</b> на сумму <b>${money(transactions?r.net:r.totalAmount)}</b>. Пропущено дублей или пустых строк: ${r.skipped}.</div>`;
        toast('Импорт завершён');
      }finally{S._csvImportBusy=false;el.disabled=false;}});break;
    }
    case 'debt-from-personal': { const c = calcFinance(S.finMonth); run(async () => {
      for (const o of (c.owners||[]).map(x => x.id)) if (c.personal[o]) S.data.debt = await Api.call('saveDebt', { d:{ owner:o, type:'loan', amount:c.personal[o], date:todayStr(), note:`Личные траты за ${monthName(S.finMonth).toLowerCase()}` } });
      render(); }, 'Добавлено в долг студии'); break; }
  }
});
root.addEventListener('toggle', e => { if (e.target.matches?.('details.inline-d')) S.finOpen = e.target.open; if (e.target.dataset?.clOpen){ S.clOpen = S.clOpen||{}; S.clOpen[e.target.dataset.clOpen] = e.target.open; } }, true);

root.addEventListener('keydown', e => {
  if ((e.key==='Enter' || e.key===' ') && e.target.matches('h4[data-act="edit"]')){ e.preventDefault(); e.target.click(); }
  if (e.key==='Enter' && e.target.id==='tf-parent-q'){ e.preventDefault(); root.querySelector('#pp-list .pp-i')?.click(); return; }
  if (e.key==='Escape' && S.modal){ S.modal=null; render(); }
  if (e.key==='Escape' && S.navOpen){ setNavOpen(''); } /* раскрытое меню групп закрывается по Esc */
  if (e.key==='Enter' && (e.ctrlKey||e.metaKey) && e.target.id==='cmt-text'){ e.preventDefault(); addComment(root.querySelector('[data-act="add-comment"]').dataset.id); }
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&S.modal?.type==='img'){S.modal=null;render();}});
/* Клик мимо раскрытой группы меню — свернуть её (capture, чтобы сработать до остальных обработчиков) */
document.addEventListener('click', e => { if (S.navOpen && !(e.target.closest && e.target.closest('.nav-group'))) setNavOpen(''); }, true);

root.addEventListener('input', e => {
  const r = e.target;
  if(r.matches(draftSelector)){draftField(r);return;}
  if (r.dataset.gstep!=null && S.guideDraft){ S.guideDraft.steps[Number(r.dataset.gstep)].t = r.value; return; }
  if (r.id==='gf-t' && S.guideDraft){ S.guideDraft.title = r.value; return; }
  if (r.id==='f-guide'){ S.guideQuery = r.value; const pos = r.selectionStart; render(); const n = document.getElementById('f-guide'); n.focus(); n.setSelectionRange(pos,pos); return; }
  if (r.id==='f-contacts'){ S.contactQuery = r.value; const pos = r.selectionStart; render(); const n = document.getElementById('f-contacts'); n.focus(); n.setSelectionRange(pos,pos); return; }
  if (r.dataset.clp){ root.querySelectorAll(`output[id^="clp-${CSS.escape(r.dataset.item)}"]`).forEach(o => o.textContent = r.value+'%'); paintRange(r); return; }
  if (r.dataset.cl){ const t = S.data.tasks.find(x => x.id===r.dataset.cl); const n = t.checklist.length; const v = Number(r.value);
    if (Rules.isLockedFor(S.user,t) && v < t.checklist.filter(x=>x.done).length){ r.value = t.checklist.filter(x=>x.done).length; }
    root.querySelectorAll(`output[id^="clo-${t.id}"]`).forEach(o => o.textContent = `${r.value}/${n} · ${Math.round(r.value*100/n)}%`); paintRange(r); return; }
  if (r.dataset.cle!=null && S.modal?.cl){ S.modal.cl[Number(r.dataset.cle)].text = r.value; return; }
  if (r.id==='tf-parent-q'){ const t = S.modal.task; const list = document.getElementById('pp-list'); const q = r.value.trim();
    if (!q){ document.getElementById('tf-parent').value = ''; list.hidden = true; return; }
    const found = parentMatches(q, t); document.getElementById('tf-parent').value = '';
    list.innerHTML = found.length ? found.map(x => `<button type="button" class="pp-i" data-act="pp-pick" data-id="${x.id}"><b>${esc(x.title)}</b><span class="small muted">${x.assignee?esc(nameOf(x.assignee)):'Админ смены'} · до ${fmtDayShort(x.due)}</span></button>`).join('') : '<div class="pp-none small muted">Ничего не найдено — общая задача должна быть открытой и не регулярной</div>';
    list.hidden = false; return; }
  if (r.dataset.rf!=null && S.modal?.type==='repfields' && r.type!=='checkbox' && r.tagName==='INPUT'){ S.modal.list[Number(r.dataset.rf)][r.dataset.k] = r.value; return; }
  if(r.id==='rp-mobifit'&&S.repDraft){S.repDraft.mobifitTasksDone=r.value;return;}
  if (r.dataset.rpC && S.repDraft){ S.repDraft.comment = r.value; return; }
  if (r.dataset.rp && S.repDraft){ S.repDraft.values[r.dataset.rp] = r.value; const tt = document.getElementById('rp-total'); if (tt) tt.textContent = fmtN(repFields().filter(f => f.inTotal).reduce((a,f) => a + (Number(S.repDraft.values[f.k])||0), 0)); return; }
  // живой пересчёт процента в окне продажи
  if (r.closest?.('#sale-form')){ const box = document.getElementById('sf-calc'); if (box){ const c = commission(readSaleForm()); box.innerHTML = `Администратору: <b>${c.rate}% — ${money(c.sum)}</b>${c.note?` · ${esc(c.note)}`:''}`; } }
});
function readSaleForm(){
  const v = id => document.getElementById(id)?.value ?? '';
  return { date:v('sf-date'), client:v('sf-client').trim(), product:v('sf-prod'), price:Number(v('sf-price'))||0, discount:Number(v('sf-disc'))||0, sellerId:v('sf-seller'),
    clientType: document.querySelector('input[name="sf-ct"]:checked')?.value || 'current', crmTouch: !!document.getElementById('sf-crm')?.checked, note:v('sf-note').trim() };
}
/* чипы-переключатели (радио и чекбоксы внутри .chip) подсвечиваем сразу */
function syncChip(input){ if (input.type==='radio') input.closest('.chips')?.querySelectorAll('.chip').forEach(c => c.classList.toggle('on', c.querySelector('input')?.checked)); else input.closest('.chip')?.classList.toggle('on', input.checked); }

root.addEventListener('change', e => {
  const r = e.target;
  if(r.matches(draftSelector)){draftField(r);return;}
  if(r.id==='sr-closed'&&S.modal?.type==='shifts'){if(r.checked&&S.modal.rows.length){r.checked=false;toast('Сначала уберите смены этого дня, затем отметьте выходной.',true);return;}S.modal.closed=r.checked;render();return;}
  if(fieldDrafts.size){if(r.id==='f-salmonth')r.value=S.salMonth;if(r.id==='f-finmonth')r.value=S.finMonth;toast('Сохраните или отмените изменения перед переключением.',true);return;}
  if (r.closest?.('.chip') && (r.type==='radio' || r.type==='checkbox')) syncChip(r);
  if (r.name==='rg-role'){ S.regRole = r.value; return; }
  if (r.name==='au-role'){ S.modal.d.role = r.value; return; }
  if (r.name==='au-extra'){ S.modal.d.extra = [...root.querySelectorAll('input[name=au-extra]:checked')].map(i => i.value); return; }
  if (r.dataset.cl){ const t = S.data.tasks.find(x => x.id===r.dataset.cl); const before = t.checklist.filter(x=>x.done).length; const v = Number(r.value); if (v===before) return;
    run(async () => { const res = await Api.call('setChecklist', { id:t.id, count:v }); replaceIn(S.data.tasks, res.task); if (res.parent) replaceIn(S.data.tasks, res.parent); refreshTaskModal(t.id); render(); }, v===t.checklist.length ? 'Готово! Все пункты выполнены' : null); return; }
  if (r.dataset.cli || r.dataset.clp){ const id = r.dataset.cli || r.dataset.clp; const t0 = S.data.tasks.find(x => x.id===id); const it = t0.checklist.find(x => x.id===r.dataset.item);
    const p = r.dataset.cli ? (r.checked ? 100 : 0) : Number(r.value); if (p===itemP(it)) return;
    const willDone = t0.checklist.every(x => x.id===it.id ? p>=100 : x.done);
    run(async () => { const res = await Api.call('setChecklist', { id, itemId:it.id, p }); replaceIn(S.data.tasks, res.task); if (res.parent) replaceIn(S.data.tasks, res.parent); refreshTaskModal(id); render(); },
      willDone && t0.status!=='done' ? 'Готово! Все пункты выполнены' : null); return; }
  if (r.dataset.sr!=null && S.modal?.type==='shifts'){ const row = S.modal.rows[Number(r.dataset.sr)]; row[r.dataset.k] = r.type==='checkbox' ? r.checked : r.value; render(); return; }
  if (r.id==='rp-photo' && r.files?.[0]){
    const draft = S.repDraft, request = (S.repPhotoRequest || 0) + 1; S.repPhotoRequest = request;
    const fr = new FileReader();
    fr.onload = async () => {
      const img = await compressImg(fr.result);
      // Выбор фото не должен подменять другой отчёт после смены даты или нового выбора.
      if (S.repDraft !== draft || S.repPhotoRequest !== request) return;
      if (!img){ toast('Не удалось прочитать фото. Нужен JPG или PNG.', true); return; }
      draft.photo = img; render();
    };
    fr.onerror = () => { if (S.repDraft === draft && S.repPhotoRequest === request) toast('Не удалось прочитать файл.', true); };
    fr.readAsDataURL(r.files[0]); return;
  }
  if (r.id==='f-repdate' && r.value){ S.repDate = r.value; S.repEdit=false; S.repDraft=null; render(); return; }
  if (r.dataset.rate){ run(async () => { S.data.settings = await Api.call('saveRates', { rates:{ [r.dataset.rate]: r.value } }); render(); }, 'Ставка сохранена'); return; }
  if ((r.id==='pf-from' || r.id==='pf-to')){ const a = document.getElementById('pf-from'), b = document.getElementById('pf-to'); if (a.value && b.value && a.value.slice(0,7)!==b.value.slice(0,7)){ toast('Период выплаты — в пределах одного месяца.', true); b.value = a.value; } return; }
  if (r.matches('select[data-act="status"]')){
    const t = S.data.tasks.find(x => x.id===r.dataset.id);
    run(async () => { await saveTask({ ...t, status:r.value }); render(); }, r.value==='done' ? 'Готово! Задача выполнена' : 'Статус обновлён');
    return;
  }
  if (r.matches('select[data-act="role"]')){
    run(async () => { const u = await Api.call('saveUser', { user:{ id:r.dataset.id, role:r.value } }); replaceIn(S.data.users, u);
      /* смена роли на/с «тренера» перестраивает список тренеров — обновляем целиком */
      try { await loadAll(); return; } catch(e){}
      render(); }, 'Роль изменена');
    return;
  }
  if (r.id==='tf-repeat'){ S.modal.task = { ...S.modal.task, ...readTaskForm() }; S.modal.repeat = r.checked; render(); return; }
  if (r.id==='link-existing' && r.value){ const k = S.data.tasks.find(x => x.id===r.value); const pid = r.dataset.id; run(async () => { await saveTask({ ...k, parentId:pid }); refreshTaskModal(pid); render(); }, 'Задача привязана'); return; }
  if (r.dataset.gimg!=null && r.files?.[0]){
    const i = Number(r.dataset.gimg); const fr = new FileReader();
    fr.onload = async () => { const img = await compressImg(fr.result); if (!img){ toast('Этот формат фото не поддерживается. Нужен JPG или PNG.', true); return; } S.guideDraft.steps[i].img = img; render(); };
    fr.readAsDataURL(r.files[0]); return;
  }
  if (r.id==='imp-file' && r.files?.[0]){ importDocx(r.files[0]); return; }
  if (r.dataset.imp!=null){ S.modal.sections[Number(r.dataset.imp)].on = r.checked; render(); return; }
  if (r.name==='imp-mode'){ S.modal.mode = r.value; render(); return; }
  if (r.id==='sf-prod'){ const p = PRODUCT[r.value]; const pr = document.getElementById('sf-price'); if (p?.price && pr) pr.value = p.price; r.dispatchEvent(new Event('input', { bubbles:true })); return; }
  if (r.closest?.('#sale-form')){ r.dispatchEvent(new Event('input', { bubbles:true })); return; }
  if (r.id==='pf-code'){ const keep = { date:document.getElementById('pf-date').value, adminId:document.getElementById('pf-adm').value, note:document.getElementById('pf-note').value,amount:document.getElementById('pf-amount').value };
    const pid = S.modal.id; S.modal = { ...S.modal, draft:{ ...keep, code:r.value } }; render();
    const set = (id,v) => { const x = document.getElementById(id); if (x) x.value = v; }; set('pf-date', keep.date); set('pf-adm', keep.adminId); set('pf-note', keep.note); document.getElementById('pf-code').value = r.value; return; }
  // поля расчёта зарплаты: устаревшие обработчики ниже перекрыты черновиком выше
  if (r.dataset.paymode){ const id = r.dataset.paymode; const cur = ((S.data.rates||{}).staff||{})[id] || {};
    run(async () => { S.data.rates = await Api.call('saveRate', { kind:'staff', id, rate:{ ...cur, mode:r.value } }); render(); }, r.value==='shift' ? 'Теперь только фикс за смену' : r.value==='contract' ? 'Теперь расчёт по договору' : 'Тип оплаты изменён'); return; }
  if (r.dataset.pr){ const [grp, key] = r.dataset.pr.split('.'); const val = r.value==='' ? '' : Number(r.value);
    const data = key ? { [grp]:{ [key]:val } } : { [grp]:val };
    run(async () => { const rec = await Api.call('savePayroll', { month:S.salMonth, adminId:S.salAdmin, data }); S.data.payroll[S.salMonth] = S.data.payroll[S.salMonth] || {}; S.data.payroll[S.salMonth][S.salAdmin] = rec; render(); }); return; }
  if (r.id==='sal-plan'){ run(async () => { S.data.plans = await Api.call('savePlan', { month:S.salMonth, amount:r.value }); render(); }, 'План сохранён'); return; }
  // поля финансов: сохраняем сразу
  if (r.dataset.prate){ const kind = r.dataset.prate; const rk = PAY_KINDS[kind].rates; const id = r.dataset.id; const cur = { ...PAY_DEFAULT[kind], ...(((S.data.rates||{})[rk]||{})[id]||{}) };
    run(async () => { S.data.rates = await Api.call('saveRate', { kind:rk, id, rate:{ ...cur, [r.dataset.f]: r.value } }); render(); }, 'Сохранено'); return; }
  if (r.dataset.pay){ const key = r.dataset.pay;
    run(async () => { S.data.pay = await Api.call('savePay', { month:S.salMonth, key, data:{ [r.dataset.f]: r.value } }); render(); }, 'Сохранено'); return; }
  if (r.dataset.fot){ const key = r.dataset.fot; const M = S.finMonth;
    run(async () => { if (key.startsWith('adm:')){ const id = key.slice(4); const rec = await Api.call('savePayroll', { month:M, adminId:id, data:{ manual: r.value==='' ? '' : Number(r.value) } }); S.data.payroll[M] = S.data.payroll[M] || {}; S.data.payroll[M][id] = rec; }
      else S.data.pay = await Api.call('savePay', { month:M, key, data:{ manual:r.value } }); render(); }, r.value==='' ? 'Сумма снова считается автоматически' : 'Сумма сохранена — она же в «Продажи и зарплата»'); return; }
  if (r.dataset.cfg){ const [kind, k, field] = r.dataset.cfg.split('.'); const cfg = JSON.parse(JSON.stringify(S.data.finConfig)); const item = cfg[kind].find(x => x.k===k); if (!item) return;
    if (!r.value.trim()){ toast('Название не может быть пустым.', true); render(); return; } item[field] = r.value.trim();
    run(async () => { S.data.finConfig = await Api.call('saveFinConfig', { config:cfg }); render(); }, 'Сохранено'); return; }
  if (r.dataset.rateMode || r.dataset.rateAmt){ const kind = r.dataset.rateMode || r.dataset.rateAmt; const id = r.dataset.id; const cur = ((S.data.rates||{})[kind]||{})[id] || {};
    const rate = r.dataset.rateMode ? { ...cur, mode:r.value } : { ...cur, mode: cur.mode || (kind==='trainers'?'perClass':'contract'), amount:r.value };
    run(async () => { S.data.rates = await Api.call('saveRate', { kind, id, rate }); render(); }, 'Ставка сохранена'); return; }
  if (r.dataset.fin){ const [grp, key] = r.dataset.fin.split('.'); const val = r.value==='' ? (grp==='adminsManual' ? '' : 0) : Number(r.value);
    run(async () => { await saveFin(key ? { [grp]:{ [key]:val } } : { [grp]:val }); render(); }); return; }
  if(r.id==='event-month'){S.eventMonth=r.value;render();return;}
  if (r.id==='f-date' && r.value){ S.date = r.value; S.overdueOnly=false; render(); }
  if (r.id==='f-person'){ S.person = r.value; render(); }
  if (r.id==='f-level'){ S.level = r.value; render(); }
  if (r.id==='f-block'){ S.block = r.value; render(); }
  if (r.id==='f-seller'){ S.salesSeller = r.value; render(); }
  if (r.id==='pf-month' && r.value){setPayoutPeriod(r.value);return;}
  if (r.id==='f-paymonth' && r.value){ S.payMonth = r.value; render(); }
  if (r.id==='f-salmonth' && r.value){ S.salMonth = r.value;if(S.salTab==='owners'&&isOwner(S.user)){run(async()=>{S.data.finance=await Api.call('getFinance',{month:S.salMonth});render();});}else render(); }
  if (r.id==='f-finmonth' && r.value){ S.finMonth = r.value; render(); }
  if (r.id==='tf-level'){ S.modal.task = { ...S.modal.task, ...readTaskForm(), level:r.value }; render(); }
});

function readTaskForm(){
  const v = id => document.getElementById(id)?.value ?? '';
  const t = S.modal?.task || {};
  return { title:v('tf-title').trim(), desc:v('tf-desc').trim(), level:v('tf-level') || t.level, assignee:v('tf-ass'), helper:v('tf-help'),
    start: document.getElementById('tf-start') ? (v('tf-start')||v('tf-due')) : t.start, due: document.getElementById('tf-due') ? v('tf-due') : t.due,
    dueTime:v('tf-time')||CONFIG.DEFAULT_DUE_TIME, priority:v('tf-prio'), status: document.getElementById('tf-status') ? v('tf-status') : t.status,
    block:v('tf-block').trim(), parentId: document.getElementById('tf-parent') ? v('tf-parent') : (t.parentId||''),
    ...(S.modal?.cl ? { checklist: S.modal.cl.filter(x => x.text.trim()).map(x => ({ ...x, text:x.text.trim() })) } : {}) };
}
/* Пункты из текстового поля: у совпадающих по тексту пунктов сохраняем отметки */
function mergeChecklist(old, text){
  const prev = (old||[]).filter(x => typeof x!=='string');
  return text.split('\n').map(x => x.trim()).filter(Boolean).map((txt,i) => { const m = prev.find(p => p.text===txt); return m ? { ...m } : { id:'n'+Date.now().toString(36)+i, text:txt, done:false, p:0, by:'', at:'' }; });
}

root.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;if(fieldDrafts.size){toast('Сначала сохраните или отмените изменения полей.',true);return;} const v = id => document.getElementById(id)?.value ?? '';
  if(f.classList.contains('payout-role-form')){const salaryKey=f.elements.salaryKey.value;run(async()=>{const p=await Api.call('assignPayoutRole',{id:f.dataset.id,salaryKey});replaceIn(S.data.payouts,p);render();},'Должность сохранена');return;}
  if(f.id==='event-form'){
    const event={id:f.dataset.id||undefined,title:v('ev-title').trim(),date:v('ev-date'),time:v('ev-time'),assignee:v('ev-person'),location:v('ev-location'),note:v('ev-note'),...(f.dataset.id?{}:{registered:Number(v('ev-registered')),interested:Number(v('ev-interested'))}),moveTasks:!!document.getElementById('ev-move')?.checked,newTasks:v('ev-tasks').split(/\r?\n/).map(x=>x.trim()).filter(Boolean)};
    run(async()=>{const r=await Api.call('saveEvent',{event,requestId:f.dataset.requestId});S.data.events=r.events;S.data.tasks=r.tasks;S.eventMonth=r.event.date.slice(0,7);S.modal=null;render();},'Событие и задачи сохранены');return;
  }
  if(f.classList.contains('event-counts')){run(async()=>{const r=await Api.call('saveEventCounts',{id:f.dataset.id,registered:Number(f.elements.registered.value),interested:Number(f.elements.interested.value)});S.data.events=r.events;S.data.tasks=r.tasks;render();},'Участники сохранены');return;}
  if(f.id==='birthday-settings'){
    run(async()=>{S.data.notify=await Api.call('saveNotify',{notify:{birthdayOffsets:v('birthday-days').split(/[,;\s]+/).filter(Boolean).map(Number),types:{birthday:document.getElementById('birthday-enabled').checked}}});render();},'Напоминания сохранены');return;
  }
  if(f.dataset.birthday){
    const id=f.dataset.birthday,kind=f.dataset.personKind,md=pad(Number(f.elements.month.value))+'-'+pad(Number(f.elements.day.value)),birthDate=f.elements.year.value?String(f.elements.year.value)+'-'+md:md;
    run(async()=>{const saved=await Api.call('saveBirthday',{id,birthDate,kind});const person=kind==='trainer'?trainerById(id):userById(id);if(person) person.birthDate=saved.birthDate;render();},'Дата рождения сохранена');return;
  }
  if (f.id==='login-form'){
    const btn = document.getElementById('lg-btn'); btn.disabled = true; btn.textContent = 'Входим…';
    Auth.login(v('lg-login'), v('lg-pass')).catch(err => { const box = document.getElementById('lg-err'); if (box) box.textContent = err.message; btn.disabled=false; btn.textContent='Войти'; });
    return;
  }
  /* --- Восстановление пароля, шаг 1: просим код --- */
  if (f.id==='forgot-form'){
    const box = document.getElementById('fg-err'); const btn = document.getElementById('fg-btn'); btn.disabled = true; btn.textContent = 'Отправляем…';
    Api.call('requestReset', { login:v('fg-login') }).then(r => {
      S.resetLogin = v('fg-login'); S.authMode = 'forgot2';
      S.resetMsg = r.sent
        ? 'Код отправлен' + (r.via ? ' через ' + r.via : '') + '. Если он не пришёл за пару минут — проверьте папку «Спам» или попросите владельца задать новый пароль.'
        : 'К этому аккаунту не подключены Telegram или почта — отправить код некуда. Попросите владельца задать вам новый пароль: панель → «Команда» → «Пароль».';
      S.resetDemo = r.demoCode || '';
      render();
    }).catch(err => { box.textContent = err.message; btn.disabled = false; btn.textContent = 'Отправить код'; });
    return;
  }
  /* --- Восстановление пароля, шаг 2: код + новый пароль --- */
  if (f.id==='forgot2-form'){
    const box = document.getElementById('fg2-err'); const btn = document.getElementById('fg2-btn'); btn.disabled = true; btn.textContent = 'Меняем…';
    Api.call('confirmReset', { login:v('fg2-login'), code:v('fg2-code').trim(), pass:v('fg2-p1') }).then(() => {
      S.authMode = 'login'; const was = S.resetLogin; S.resetLogin = ''; S.resetMsg = ''; S.resetDemo = ''; render();
      const inp = document.getElementById('lg-login'); if (inp){ inp.value = was; } toast('Пароль изменён — войдите с новым.');
    }).catch(err => { box.textContent = err.message; btn.disabled = false; btn.textContent = 'Сменить пароль'; });
    return;
  }
  if (f.id==='reg-form'){
    const box = document.getElementById('rg-err');
    if (v('rg-p1') !== v('rg-p2')){ box.textContent = 'Пароли не совпадают.'; return; }
    if (!document.getElementById('rg-agree').checked){ box.textContent = 'Нужно согласие на обработку персональных данных.'; return; }
    const btn = document.getElementById('rg-btn'); btn.disabled = true;
    Api.call('register', { fullName:v('rg-fio'), role: document.querySelector('input[name="rg-role"]:checked')?.value, phone:v('rg-phone'), email:v('rg-mail'), pass:v('rg-p1') })
      .then(() => {S.authMode='done';render();}).catch(err => { box.textContent = err.message; btn.disabled = false; });
    return;
  }
  if (f.id==='task-form'){
    const data = readTaskForm(); const errBox = document.getElementById('tf-err');
    if (document.getElementById('tf-parent-q')?.value.trim() && !data.parentId){ errBox.textContent = 'Выберите общую задачу из списка или очистите поле.'; return; }
    if (!data.title){ errBox.textContent = 'Укажите название задачи.'; return; }
    const m = S.modal; const old = m.task;
    if (m.repeat){
      const days = [...document.querySelectorAll('#tf-days input:checked')].map(i => Number(i.value));
      if (!days.length){ errBox.textContent = 'Выберите хотя бы один день недели.'; return; }
      run(async () => { const r = await Api.call('saveTemplate', { tpl:{ title:data.title, desc:data.desc, days, level:data.level, assignee:data.assignee, helper:data.helper, dueTime:data.dueTime, priority:data.priority, checklist:(data.checklist||[]).map(x => x.text) } });
        S.data.templates.push(r.tpl); S.data.tasks = r.tasks; S.modal = null; render(); }, 'Регулярная задача создана — появится в чек-листе в выбранные дни');
      return;
    }
    if (!data.due){ errBox.textContent = 'Укажите срок.'; return; }
    if (data.start > data.due){ errBox.textContent = 'Старт не может быть позже срока.'; return; }
    run(async () => {
      if (!old.id){
        const t = await saveTask({ ...data }); const c = (document.getElementById('tf-com')?.value||'').trim();
        if (c){ const t2 = await Api.call('addComment', { id:t.id, text:c }); replaceIn(S.data.tasks, t2); }
        if (m.backTo){ const p = S.data.tasks.find(x => x.id===m.backTo); S.modal = p ? { type:'task', task:JSON.parse(JSON.stringify(p)) } : null; } else S.modal = null;
      } else {
        let cur = S.data.tasks.find(x => x.id===old.id);
        // смена срока из формы — это тоже перенос, отмечаем его
        if (data.due && (data.due!==cur.due || data.dueTime!==cur.dueTime)){ cur = await Api.call('moveTask', { id:cur.id, due:data.due, dueTime:data.dueTime, reason:'изменён срок в задаче' }); replaceIn(S.data.tasks, cur); }
        await saveTask({ ...cur, ...data, due:cur.due, dueTime:cur.dueTime, start: data.start > cur.due ? cur.due : data.start }); S.modal = null;
      }
      render();
    }, old.id ? 'Задача сохранена' : 'Задача создана');
    return;
  }
  if (f.id==='adduser-form'){ const d = S.modal.d; const pw = v('au-pw');
    run(async () => { const u = await Api.call('addUser', { user:{ fullName:v('au-fio'), role:d.role, extraRoles:d.extra, phone:v('au-ph'), email:v('au-em'), login:v('au-lg'), pass:pw, avatar:d.avatar } });
      S.data.users.push(u); S.modal = null; render(); toast(`${u.name} добавлен(а). Передайте временный пароль сотруднику лично.`); }); return; }
  if (f.id==='cfgren-form'){ const m = S.modal; const cfg = JSON.parse(JSON.stringify(S.data.finConfig)); const it = cfg[m.kind].find(x => x.k===m.k); if (!it) return;
    it.name = v('cr-n').trim() || it.name; if (m.kind==='income') it.group = v('cr-g').trim() || it.group;
    run(async () => { S.data.finConfig = await Api.call('saveFinConfig', { config:cfg }); S.modal = null; render(); }, 'Переименовано'); return; }
  if (f.id==='cfg-add-income' || f.id==='cfg-add-expenses'){
    const kind = f.id==='cfg-add-income' ? 'income' : 'expenses'; const fd = Object.fromEntries(new FormData(f).entries()); const cfg = JSON.parse(JSON.stringify(S.data.finConfig));
    cfg[kind].push(kind==='income' ? { k:'', name:fd.name, group:fd.group||'Прочее' } : { k:'', name:fd.name, def:Number(fd.def)||0 });
    run(async () => { S.data.finConfig = await Api.call('saveFinConfig', { config:cfg }); render(); }, 'Добавлено');
    return;
  }
  if (f.id==='move-form'){
    const id = f.dataset.id; const back = S.modal.back;
    run(async () => { const t = await Api.call('moveTask', { id, due:v('mv-d'), dueTime:v('mv-t'), reason:v('mv-r') }); replaceIn(S.data.tasks, t);
      S.modal = back ? { type:'task', task:JSON.parse(JSON.stringify(t)) } : null; render(); }, `Перенесено на ${fmtDay(v('mv-d'))}`);
    return;
  }
  if (f.id==='rep-form'){
    const d = S.repDraft; if (!d.photo){ toast('Прикрепите фото чека — без него отчёт не сохранится.', true); return; }
    run(async () => { const r = await Api.call('saveReport', { r:{ ...d, date:S.repDate } }); replaceIn(S.data.reports, r.report); if (r.task) replaceIn(S.data.tasks, r.task); S.repEdit=false; S.repDraft=null; render(); }, 'Отчёт сдан и сохранён');
    return;
  }
  if (f.id==='notify-form'){
    const types = {}; f.querySelectorAll('[data-nt]').forEach(i => types[i.dataset.nt] = i.checked);
    /* Напоминание до смены: за сколько минут и время напоминания накануне (галка «не напоминать» главнее) */
    const shremEl = document.getElementById('nt-shrem');
    const sheveOff = !!document.getElementById('nt-sheve-off')?.checked;
    const sheveVal = String(v('nt-sheve')||'').trim();
    const notify = { ...(canManageBirthdays(S.user)?{birthdayOffsets:v('nt-birthday-days').split(/[,;\s]+/).filter(Boolean).map(Number)}:{}), push:document.getElementById('nt-push').checked, telegram:document.getElementById('nt-tg').checked, types, remindMin:Number(v('nt-rem')),
      quietFrom:v('nt-qf'), quietTo:v('nt-qt'), offDays:[...f.querySelectorAll('#nt-days input:checked')].map(i => Number(i.value)), onlyShifts: !!document.getElementById('nt-only')?.checked,
      shiftRemindMin: shremEl ? (Number(shremEl.value)||0) : 0,
      shiftEveAt: sheveOff ? '' : (/^\d{2}:\d{2}$/.test(sheveVal) ? sheveVal : '19:00') };
    run(async () => { S.data.notify = await Api.call('saveNotify', { notify }); S.modal = null; render(); if (notify.push) Push.enable(); }, 'Настройки уведомлений сохранены');
    return;
  }
  if (f.id==='pay-form'){
    run(async () => { const p = await Api.call('savePayout', { p:{ salaryKey:v('pf-role')+':'+v('pf-r'),recipient:v('pf-r'), periodFrom:v('pf-from'), periodTo:v('pf-to'), amount:v('pf-a'), plannedDate:v('pf-d'), comment:v('pf-c') } }); S.data.payouts.push(p); S.payMonth=payoutMonth(p); render(); }, 'Конверт подготовлен');
    return;
  }
  if (f.id==='rev-form'){
    run(async () => { const r = await Api.call('saveReview', { r:{ client:v('rf-c').trim(), date:v('rf-d'), source:v('rf-s'), rating:v('rf-r'), text:v('rf-t').trim() } }); S.data.reviews.push(r); render(); }, 'Отзыв сохранён');
    return;
  }
  if (f.id==='guide-form'){
    const d = S.guideDraft; const steps = d.steps.map(x => ({ t:x.t.trim(), img:x.img })).filter(x => x.t || x.img);
    if (!v('gf-t').trim()){ toast('Укажите название инструкции.', true); return; }
    if (!steps.length){ toast('Добавьте хотя бы один шаг.', true); return; }
    const old = S.data.guide.find(x => x.id===d.id) || {};
    run(async () => { const g = await Api.call('saveGuide', { item:{ ...old, id:d.id, title:v('gf-t').trim(), steps } }); replaceIn(S.data.guide, g); S.guideDraft=null; render(); }, 'Инструкция сохранена');
    return;
  }
  if (f.id==='user-form'){
    run(async () => { const u = await Api.call('saveUser', { user:{ id:f.dataset.id, fullName:v('uf-fio').trim(), phone:v('uf-ph').trim(), email:v('uf-em').trim(),birthDate:v('uf-birth') } }); replaceIn(S.data.users, u); S.modal=null; render(); }, 'Сохранено');
    return;
  }
  if(f.classList.contains('staff-color-form')){run(async()=>{const person=await Api.call('saveStaffColor',{id:f.dataset.id,color:f.elements.color.value});replaceIn(S.data.users,{...userById(person.id),...person});render();},'Цвет сохранён');return;}
  if (f.id==='trainer-form'){
    run(async () => { const t = await Api.call('saveTrainer', { t:{ id:f.dataset.id, fullName:v('trf-n').trim(), phone:v('trf-p').trim(), note:v('trf-note').trim(), active:document.getElementById('trf-a').checked } }); replaceIn(S.data.trainers, t); S.modal=null; render(); }, 'Тренер сохранён');
    return;
  }
  if (f.id==='pass-form'){
    const p = v('pw-1');
    if (p.length < 12){ toast('Пароль — минимум 12 символов.', true); return; }
    run(async () => { await Api.call('saveUser', { user:{ id:f.dataset.id, pass:p } }); S.modal=null; render(); }, 'Пароль изменён');
    return;
  }
  /* --- Профиль: смена своего пароля --- */
  if (f.id==='changepass-form'){
    const p1 = v('cp-1'), p2 = v('cp-2');
    if (p1 !== p2){ toast('Новые пароли не совпадают.', true); return; }
    run(async () => { const r = await Api.call('changeMyPass', { oldPass:v('cp-0'), newPass:p1 });
      if (r.token){ Api.token = r.token; tokenStore.set('sp_token', r.token); }   // токен перезличён: другие сеансы закрыты
      S.modal = null; render(); }, 'Пароль изменён');
    return;
  }
  /* --- Важные контакты --- */
  if (f.id==='inventory-form'){
    if (S.modal.photoBusy) { toast('Дождитесь обработки фотографии.',true); return; }
    const original=S.modal.item;
    const item={ ...original, name:v('iv-name'), kind:v('iv-kind'), quantity:v('iv-quantity'), unit:v('iv-unit'), purchasedAt:v('iv-purchased'), note:v('iv-note') };
    run(async()=>{ const rec=await Api.call('saveInventory',{ item, expectedUpdatedAt:original.updatedAt });
      S.data.inventory=S.data.inventory||[]; replaceIn(S.data.inventory,rec); S.modal=null; render();
    }, 'Позиция сохранена'); return;
  }
  if (f.id==='contact-form'){
    const cat = document.querySelector('input[name="cf-cat"]:checked')?.value || 'vendor';
    run(async () => { const r = await Api.call('saveContact', { contact:{ id:f.dataset.id || undefined, cat, name:v('cf-name'), type:v('cf-type'), phone:v('cf-phone'), tg:v('cf-tg'), email:v('cf-email'), note:v('cf-note') } });
      S.data.contacts = r.contacts; S.modal = null; render(); }, 'Контакт сохранён');
    return;
  }
  /* --- Шаблоны зарплаты: сохранение пресета ставки --- */
  if (f.id==='preset-form'){
    const kind = f.dataset.kind, id = f.dataset.id;
    const rate = { mode:v('ps-mode'), amount:v('ps-amount')==='' ? 0 : Number(v('ps-amount')) };
    if (kind==='manager') rate.pct = v('ps-pct')==='' ? 0 : Number(v('ps-pct'));
    run(async () => { const r = await Api.call('saveRatePreset', { p:{ id: id||undefined, kind, name:v('ps-n').trim(), rate } });
      S.data.ratePresets = r.presets; S.modal=null; render(); }, id ? 'Пресет обновлён' : 'Пресет сохранён');
    return;
  }
  /* --- Шаблоны зарплаты: копирование месяца --- */
  if (f.id==='copymonth-form'){
    const from = v('cm-from'); const to = S.salMonth;
    const parts = { overrides:document.getElementById('cm-overrides')?.checked, kpi:document.getElementById('cm-kpi')?.checked,
      pay:document.getElementById('cm-pay')?.checked, plan:document.getElementById('cm-plan')?.checked };
    run(async () => { const r = await Api.call('copySalaryMonth', { from, to, parts });
      if (r.payroll) S.data.payroll = r.payroll; if (r.pay) S.data.pay = r.pay; if (r.plans) S.data.plans = r.plans;
      S.modal=null; render(); }, `Скопировано из ${monthName(from).toLowerCase()}`);
    return;
  }
  if (f.id==='maps-form'){
    run(async () => { S.data.settings = await Api.call('saveSettings', { settings:{ yandexOrgId:v('mf-y').trim(), twogisFirmId:v('mf-g').trim(), twogisCity:v('mf-c').trim()||'moscow' } }); render(); }, 'Сохранено');
    return;
  }
  if (f.id==='tpl-form'){
    const days = [...document.querySelectorAll('#rp-days input:checked')].map(i => Number(i.value));
    if (!days.length){ toast('Выберите хотя бы один день.', true); return; }
    run(async () => { const r = await Api.call('saveTemplate', { tpl:{ id:f.dataset.id||undefined, ...(S.modal.tpl||{}), title:v('rp-t').trim(), desc:v('rp-d').trim(), days, level:v('rp-l'), assignee:v('rp-a'), helper:v('rp-h'), dueTime:v('rp-tm'), priority:v('rp-p'), checklist:(S.modal.cl||[]).map(x => x.text.trim()).filter(Boolean) } });
      replaceIn(S.data.templates, r.tpl); S.data.tasks = r.tasks; S.modal = { type:'tpls' }; render(); }, 'Регулярное дело сохранено');
    return;
  }
  if (f.id==='sale-form'){
    const s = readSaleForm();
    if (!(s.price>0)){ toast('Укажите сумму продажи.', true); return; }
    run(async () => { const rec = await Api.call('saveSale', { s:{ ...((S.data.sales||[]).find(x => x.id===f.dataset.id)||{}), ...s, id:f.dataset.id||undefined } }); replaceIn(S.data.sales, rec); S.modal=null; render(); }, 'Продажа сохранена');
    return;
  }
  if (f.id==='pen-form'){
    run(async () => { const rec = await Api.call('savePenalty', { p:{ ...((S.data.penalties||[]).find(x => x.id===f.dataset.id)||{}), id:f.dataset.id||undefined, adminId:v('pf-adm'), date:v('pf-date'), code:v('pf-code'), extra:Number(v('pf-extra'))||0, amount:v('pf-amount'),note:v('pf-note').trim() } });
      replaceIn(S.data.penalties, rec); S.modal=null; render(); }, 'Нарушение записано');
    return;
  }
  if(f.id==='personal-debt-form'){
    const entry=Object.fromEntries(new FormData(f).entries());const requestId=uid('pdreq');
    run(async()=>{S.data.personalDebt=await Api.call('savePersonalDebt',{entry,requestId});render();},'Личная операция записана');return;
  }
  if (f.id==='debt-form'||f.classList.contains('studio-debt-form')){
    const fd = new FormData(f);
    run(async () => { S.data.debt = await Api.call('saveDebt', { d:{ owner:fd.get('owner'), type:fd.get('type'), date:fd.get('date'), amount:fd.get('amount'), note:fd.get('note') } }); render(); }, 'Записано');
    return;
  }
  if (f.classList.contains('fin-add')){
    const kind = f.dataset.kind; const fd = Object.fromEntries(new FormData(f).entries());
    if (!(Number(fd.amount)>0)){ toast('Укажите сумму.', true); return; }
    const item = { ...fd, amount:Number(fd.amount) };const requestId=uid('expense');
    run(async () => { S.data.finance=await Api.call('saveFinanceItem',{month:f.dataset.month||S.finMonth,kind,item,requestId});render(); }, 'Добавлено');
  }
});

/* Проверка дедлайнов: каждую минуту пересчитываем просрочку (без перезагрузки страницы).
   Если ничего не изменилось, render() сам не трогает DOM — страница не моргает. */
setInterval(() => {
  if (!S.user) return; pushNew();
  if (S.modal || document.activeElement?.matches('input,textarea,select')) return;
  render();
}, 60000);
/* Живой отсчёт «до конца смены» на графике — обновляем текст на месте, без перерисовки страницы */
setInterval(() => { if (!S.user || S.modal) return; liveShiftStatus(); }, 30000);

/* ════════════════════════════════════════════════════════════════════════
   БЛОК 10 · ОБНОВЛЕНИЕ, ПУШ, СТАРТ
   Что делает:   раз в минуту подтягивает изменения коллег, включает пуш на телефоне, запускает панель.
   Можно менять: частоту обновления — в config.js (REFRESH_SEC).
   Не трогать:   порядок запуска внизу.
   ════════════════════════════════════════════════════════════════════════ */
/* Рабочая версия: раз в REFRESH_SEC секунд подтягиваем изменения коллег (если ничего не редактируется) */
async function refreshData(){
  if (CONFIG.MODE==='gas' && S.user && S.tgPending && document.visibilityState!=='hidden'){
    try { const r = await Api.call('tgCheck'); if (r.linked){ S.tgPending = false; S.data.notify = r.notify; toast('Telegram подключён ✓'); if (S.modal?.type==='notifyset') render(); } } catch(e){}
  }
  if (CONFIG.MODE!=='gas' || !S.user || S.busy || S.modal || fieldDrafts.size || document.visibilityState==='hidden') return;
  if (document.activeElement?.matches('input,textarea,select')) return;
  try { const token=Api.token; const d = await Api.call('bootstrap'); if (token!==Api.token || !S.user || S.modal || S.busy) return; S.data = d; S.user = d.user; render(); pushNew(); } catch(e){}
}
if (CONFIG.MODE==='gas'){
  setInterval(refreshData, Math.max(20, CONFIG.REFRESH_SEC||60) * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState==='visible'){
      refreshData();
      /* Заодно проверяем фонового помощника (sw.js): если на хостинге новая версия — он обновится сам */
      if ('serviceWorker' in navigator) navigator.serviceWorker.getRegistration().then(r => r && r.update()).catch(() => {});
    }
  });
}

/* Пуш-уведомления на телефон (Firebase Cloud Messaging).
   Работают в панели, открытой с отдельного адреса (app.sukhaprana.ru) и установленной на экран «Домой».
   На странице Тильды пуши не включаются — там остаётся Telegram. */
const Push = {
  FB_VER: '13.2.0',
  ready(){ return CONFIG.MODE==='gas' && CONFIG.FIREBASE && CONFIG.VAPID_KEY && 'serviceWorker' in navigator && 'Notification' in window; },
  loadScript(src){ return new Promise((ok, bad) => { if (document.querySelector(`script[src="${src}"]`)) return ok(); const el = document.createElement('script'); el.src = src; el.onload = ok; el.onerror = () => bad(new Error('Не удалось загрузить '+src)); document.head.appendChild(el); }); },
  async enable(){
    if (!this.ready()){ if (CONFIG.MODE==='gas' && !('Notification' in window)) toast('Пуш на этом устройстве недоступны. На iPhone установите панель на экран «Домой» (iOS 16.4+) и включите снова.', true); return; }
    try {
      const reg = await navigator.serviceWorker.getRegistration();
      if (!reg){ toast('Пуш работают в приложении панели (адрес app…), а не на странице сайта. Здесь остаётся Telegram.', true); return; }
      const perm = await Notification.requestPermission();
      if (perm!=='granted'){ toast('Уведомления запрещены в настройках телефона. Разрешите их для Sukha Prana и включите снова.', true); return; }
      const base = `https://www.gstatic.com/firebasejs/${this.FB_VER}/`;
      await this.loadScript(base+'firebase-app-compat.js'); await this.loadScript(base+'firebase-messaging-compat.js');
      if (!firebase.apps.length) firebase.initializeApp(CONFIG.FIREBASE);
      const token = await firebase.messaging().getToken({ vapidKey:CONFIG.VAPID_KEY, serviceWorkerRegistration:reg });
      if (!token) throw new Error('Firebase не выдал токен');
      await Api.call('savePushToken', { token, device: navigator.userAgent.slice(0,120) });
      toast('Пуш-уведомления включены на этом устройстве');
    } catch(e){ toast('Не получилось включить пуш: '+(e.message||e), true); }
  }
};

/* Старт */
(async function start(){
  if(CONFIG.MODE==='gas' && (window.location?.protocol!=='https:' || window.isSecureContext===false)){root.innerHTML='<div class="card"><h2>Требуется защищённое соединение</h2><p>Откройте панель по HTTPS с действительным сертификатом. Обратитесь к владельцу для проверки DNS и сертификата сайта.</p></div>';return;}
  if (Api.token){ try { await loadAll(); return; } catch(e){ if (e.code==='AUTH'){ Api.token=''; tokenStore.del('sp_token'); } else { S.bootError = e.message; } } }
  render();
})();

/* ТЕСТОВЫЙ КРЮЧОК (безопасно): в браузере window.__SP_HOOK__ не задан и эта строка ничего не делает.
   Автотесты (node vm) подставляют функцию и получают доступ к внутренностям панели для проверки вёрстки и демо-сервера. */
if (typeof window!=='undefined' && typeof window.__SP_HOOK__==='function') window.__SP_HOOK__({
  S, Api, Auth, loadAll, render, buildAppHtml, switchTab, setNavOpen, getTabsList, getNavGroups, navGroupsHtml, presetBar, presetTargets, presetPrefill,
  views: { day:viewDay,events:viewEvents, sched:viewSched, rep:viewRep, cal:viewCal, stats:viewStats, pay:viewPay, rev:viewRev, guide:viewGuide, inventory:viewInventory, contacts:viewContacts, team:viewTeam, sal:viewSal, penalties:()=>`<div class="toolbar"><label>Месяц<input class="input" type="month" id="f-salmonth" value="${S.salMonth}"></label></div>`+penaltiesJournal(S.salMonth),fin:viewFin, birthdays:viewBirthdays,trainers:viewTrainers,staffcolors:viewStaffColors },
  modals: { preset:presetModal, copymonth:copyMonthModal, chain:()=>renderModal(), shifts:shiftsModal, notifyset:notifySetModal },
  computeNotifications, shiftStatus, durStr,
  parseOrdersCSV, parseStudioCSV, calcFinance, calcPayroll, payPeople, applyCsvImport: (orders, month) => Api.call('importFinanceOrders', { month, orders }),
  demo: (action, payload) => Api.call(action, payload)
});
})();
