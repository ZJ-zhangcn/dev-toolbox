export type CronTimezone = 'local' | 'utc' | 'shanghai';

export type CronFieldKey =
  | 'second'
  | 'minute'
  | 'hour'
  | 'dayOfMonth'
  | 'month'
  | 'dayOfWeek';

export interface CronField {
  key: CronFieldKey;
  label: string;
  raw: string;
  values: number[];
  description: string;
  wildcard: boolean;
}

export interface CronSchedule {
  seconds: number[];
  minutes: number[];
  hours: number[];
  daysOfMonth: number[];
  months: number[];
  daysOfWeek: number[];
  dayOfMonthWildcard: boolean;
  dayOfWeekWildcard: boolean;
}

export interface ParsedCron {
  normalized: string;
  hasSeconds: boolean;
  fields: CronField[];
  schedule: CronSchedule;
  summary: string;
}

export interface CronRun {
  timestamp: number;
  formatted: string;
  relative: string;
}

export interface CronPreview extends ParsedCron {
  timezone: CronTimezone;
  timezoneLabel: string;
  nextRuns: CronRun[];
}

export interface CronPreviewOptions {
  timezone: CronTimezone;
  count: number;
  now?: Date;
}

interface CronFieldSpec {
  key: CronFieldKey;
  label: string;
  min: number;
  max: number;
  names?: Record<string, number>;
  unit: string;
}

export class CronExpressionError extends Error {
  readonly fieldIndex?: number;
  readonly fieldLabel?: string;
  readonly hint?: string;

  constructor(
    message: string,
    details: { fieldIndex?: number; fieldLabel?: string; hint?: string } = {},
  ) {
    super(message);
    this.name = 'CronExpressionError';
    this.fieldIndex = details.fieldIndex;
    this.fieldLabel = details.fieldLabel;
    this.hint = details.hint;
  }
}

const aliases: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

const monthNames: Record<string, number> = {
  JAN: 1,
  FEB: 2,
  MAR: 3,
  APR: 4,
  MAY: 5,
  JUN: 6,
  JUL: 7,
  AUG: 8,
  SEP: 9,
  OCT: 10,
  NOV: 11,
  DEC: 12,
};

const weekdayNames: Record<string, number> = {
  SUN: 0,
  MON: 1,
  TUE: 2,
  WED: 3,
  THU: 4,
  FRI: 5,
  SAT: 6,
};

const fiveFieldSpecs: CronFieldSpec[] = [
  { key: 'minute', label: '分钟', min: 0, max: 59, unit: '分钟' },
  { key: 'hour', label: '小时', min: 0, max: 23, unit: '小时' },
  { key: 'dayOfMonth', label: '日期', min: 1, max: 31, unit: '天' },
  { key: 'month', label: '月份', min: 1, max: 12, names: monthNames, unit: '个月' },
  { key: 'dayOfWeek', label: '星期', min: 0, max: 7, names: weekdayNames, unit: '天' },
];

const sixFieldSpecs: CronFieldSpec[] = [
  { key: 'second', label: '秒', min: 0, max: 59, unit: '秒' },
  ...fiveFieldSpecs,
];

const weekdayLabels = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function isDayField(key: CronFieldKey): boolean {
  return key === 'dayOfMonth' || key === 'dayOfWeek';
}

function parseValue(
  token: string,
  spec: CronFieldSpec,
  fieldIndex: number,
): number {
  const name = token.toUpperCase();
  if (spec.names && name in spec.names) return spec.names[name];

  if (!/^\d+$/.test(token)) {
    throw new CronExpressionError(`${spec.label}字段包含无效值“${token}”`, {
      fieldIndex,
      fieldLabel: spec.label,
      hint: '支持数字、*、?、列表、范围、步长，以及月份/星期英文缩写。',
    });
  }

  const value = Number(token);
  if (value < spec.min || value > spec.max) {
    throw new CronExpressionError(`${spec.label}字段的值 ${value} 超出范围 ${spec.min}-${spec.max}`, {
      fieldIndex,
      fieldLabel: spec.label,
      hint: `请使用 ${spec.min} 到 ${spec.max} 之间的值。`,
    });
  }

  return value;
}

function parseStep(token: string, spec: CronFieldSpec, fieldIndex: number): number {
  if (!/^\d+$/.test(token)) {
    throw new CronExpressionError(`${spec.label}字段的步长必须是正整数`, {
      fieldIndex,
      fieldLabel: spec.label,
      hint: '例如 */5 表示每 5 个单位执行一次。',
    });
  }

  const step = Number(token);
  if (step < 1) {
    throw new CronExpressionError(`${spec.label}字段的步长必须是正整数`, {
      fieldIndex,
      fieldLabel: spec.label,
      hint: '例如 */5 表示每 5 个单位执行一次。',
    });
  }
  if (step > spec.max - spec.min + 1) {
    throw new CronExpressionError(`${spec.label}字段的步长超出有效范围`, {
      fieldIndex,
      fieldLabel: spec.label,
      hint: `步长应在 1 到 ${spec.max - spec.min + 1} 之间。`,
    });
  }

  return step;
}

function normalizeValue(value: number, key: CronFieldKey): number {
  return key === 'dayOfWeek' && value === 7 ? 0 : value;
}

function parseField(raw: string, spec: CronFieldSpec, fieldIndex: number): CronField {
  if (raw === '?') {
    if (!isDayField(spec.key)) {
      throw new CronExpressionError(`“?” 仅可用于日期或星期字段`, {
        fieldIndex,
        fieldLabel: spec.label,
        hint: '其他字段请使用 *、数字、列表、范围或步长。',
      });
    }

    const values = Array.from(
      { length: spec.max - spec.min + 1 },
      (_, index) => normalizeValue(spec.min + index, spec.key),
    ).filter((value, index, list) => list.indexOf(value) === index);

    return {
      key: spec.key,
      label: spec.label,
      raw,
      values,
      description: '每天',
      wildcard: true,
    };
  }

  if (/[LW#]/i.test(raw)) {
    throw new CronExpressionError(`${spec.label}字段包含不支持的语法“${raw}”`, {
      fieldIndex,
      fieldLabel: spec.label,
      hint: '当前支持 *、?、列表、范围和步长；不支持 L、W、#。',
    });
  }

  const values = new Set<number>();
  const segments = raw.split(',');

  for (const segment of segments) {
    if (!segment) {
      throw new CronExpressionError(`${spec.label}字段包含空的列表项`, {
        fieldIndex,
        fieldLabel: spec.label,
        hint: '列表项之间使用英文逗号分隔。',
      });
    }

    const pieces = segment.split('/');
    if (pieces.length > 2 || !pieces[0]) {
      throw new CronExpressionError(`${spec.label}字段包含无效片段“${segment}”`, {
        fieldIndex,
        fieldLabel: spec.label,
        hint: '步长格式应为 */5、1-10/2 或 5/10。',
      });
    }

    const base = pieces[0];
    const step = pieces.length === 2 ? parseStep(pieces[1], spec, fieldIndex) : 1;
    let start: number;
    let end: number;

    if (base === '*') {
      start = spec.min;
      end = spec.max;
    } else if (base.includes('-')) {
      const range = base.split('-');
      if (range.length !== 2 || !range[0] || !range[1]) {
        throw new CronExpressionError(`${spec.label}字段的范围格式无效`, {
          fieldIndex,
          fieldLabel: spec.label,
          hint: '范围格式应为 1-5 或 MON-FRI。',
        });
      }
      start = parseValue(range[0], spec, fieldIndex);
      end = parseValue(range[1], spec, fieldIndex);
      if (start > end) {
        throw new CronExpressionError(`${spec.label}字段的范围起点不能大于终点`, {
          fieldIndex,
          fieldLabel: spec.label,
          hint: '请调整范围顺序，例如 1-5。',
        });
      }
    } else {
      start = parseValue(base, spec, fieldIndex);
      end = pieces.length === 2 ? spec.max : start;
    }

    for (let value = start; value <= end; value += step) {
      values.add(normalizeValue(value, spec.key));
    }
  }

  const sortedValues = [...values].sort((left, right) => left - right);
  const wildcard = raw === '*' || raw === '?';

  return {
    key: spec.key,
    label: spec.label,
    raw,
    values: sortedValues,
    description: describeField(spec, raw, sortedValues, wildcard),
    wildcard,
  };
}

function formatNumberList(values: number[], suffix: string): string {
  return values.map((value) => `${value}${suffix}`).join('、');
}

function formatRanges(
  values: number[],
  formatter: (value: number) => string,
  joiner: string,
): string {
  const sorted = [...values].sort((left, right) => left - right);
  const groups: string[] = [];
  let index = 0;

  while (index < sorted.length) {
    let end = index;
    while (end + 1 < sorted.length && sorted[end + 1] === sorted[end] + 1) end += 1;
    const length = end - index + 1;
    if (length >= 3) {
      groups.push(`${formatter(sorted[index])}${joiner}${formatter(sorted[end])}`);
    } else {
      for (let cursor = index; cursor <= end; cursor += 1) groups.push(formatter(sorted[cursor]));
    }
    index = end + 1;
  }

  return groups.join('、');
}

function describeWeekdays(values: number[]): string {
  if (values.length === 7) return '每天';
  return formatRanges(values, (value) => weekdayLabels[value] ?? String(value), '至');
}

function describeField(
  spec: CronFieldSpec,
  raw: string,
  values: number[],
  wildcard: boolean,
): string {
  if (wildcard) {
    if (spec.key === 'second') return '每秒';
    if (spec.key === 'minute') return '每分钟';
    if (spec.key === 'hour') return '每小时';
    if (spec.key === 'dayOfMonth') return '每天';
    if (spec.key === 'month') return '每月';
    return '每天';
  }

  const stepOnly = /^\*\/(\d+)$/.exec(raw);
  if (stepOnly) {
    const step = Number(stepOnly[1]);
    if (step === 1) {
      if (spec.key === 'second') return '每秒';
      if (spec.key === 'minute') return '每分钟';
      if (spec.key === 'hour') return '每小时';
      if (spec.key === 'dayOfMonth') return '每天';
      if (spec.key === 'month') return '每月';
      return '每天';
    }
    return `每 ${step} ${spec.unit}`;
  }

  if (spec.key === 'dayOfWeek') {
    return describeWeekdays(values);
  }

  if (spec.key === 'month') {
    return values.length === 1 ? `${values[0]} 月` : formatRanges(values, (value) => `${value} 月`, '至');
  }

  if (spec.key === 'dayOfMonth') {
    return values.length === 1 ? `${values[0]} 日` : formatRanges(values, (value) => `${value} 日`, '至');
  }

  if (spec.key === 'hour') {
    return values.length === 1 ? `${pad(values[0])} 时` : formatNumberList(values, ' 时');
  }

  if (spec.key === 'minute') {
    return values.length === 1 ? `第 ${values[0]} 分` : `第 ${formatNumberList(values, '')} 分`;
  }

  return values.length === 1 ? `第 ${values[0]} 秒` : `第 ${formatNumberList(values, '')} 秒`;
}

function normalizeExpression(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new CronExpressionError('请输入 Cron 表达式', {
      hint: '例如：0 9 * * 1-5 或 */10 * * * * *。',
    });
  }

  if (trimmed.startsWith('@')) {
    const alias = aliases[trimmed.toLowerCase()];
    if (!alias) {
      throw new CronExpressionError(`不支持的 Cron 别名“${trimmed}”`, {
        hint: '支持 @yearly、@annually、@monthly、@weekly、@daily、@midnight、@hourly。',
      });
    }
    return alias;
  }

  const fields = trimmed.split(/\s+/);
  if (fields.length !== 5 && fields.length !== 6) {
    throw new CronExpressionError(`字段数量为 ${fields.length}，标准 Cron 需要 5 个字段（或 6 个含秒字段）`, {
      hint: '5 字段顺序：分 时 日 月 周；6 字段顺序：秒 分 时 日 月 周。',
    });
  }

  return fields.join(' ');
}

function fieldMap(fields: CronField[]): Record<CronFieldKey, CronField> {
  return fields.reduce(
    (map, field) => {
      map[field.key] = field;
      return map;
    },
    {} as Record<CronFieldKey, CronField>,
  );
}

function stepValue(raw: string): number | undefined {
  const match = /^\*\/(\d+)$/.exec(raw);
  return match ? Number(match[1]) : undefined;
}

function describeDayScope(dom: CronField, month: CronField, dow: CronField): string {
  const domRestricted = !dom.wildcard;
  const monthRestricted = !month.wildcard;
  const dowRestricted = !dow.wildcard;

  if (!domRestricted && !monthRestricted && !dowRestricted) return '每天';
  if (!monthRestricted && domRestricted && !dowRestricted) return `每月 ${dom.description}`;
  if (!monthRestricted && !domRestricted && dowRestricted) return `每${dow.description}`;
  if (monthRestricted && domRestricted && !dowRestricted) {
    return `每年 ${month.description} ${dom.description}`;
  }
  if (monthRestricted && !domRestricted && !dowRestricted) return `每年 ${month.description}`;
  if (monthRestricted && !domRestricted && dowRestricted) {
    return `每年 ${month.description}的每${dow.description}`;
  }
  if (!monthRestricted && domRestricted && dowRestricted) {
    return `每月 ${dom.description}或每${dow.description}`;
  }
  return `每年 ${month.description}的${dom.description}或每${dow.description}`;
}

function timeList(schedule: CronSchedule, hasSeconds: boolean): string[] | undefined {
  const count = schedule.hours.length * schedule.minutes.length * schedule.seconds.length;
  if (count > 6) return undefined;

  const values: string[] = [];
  for (const hour of schedule.hours) {
    for (const minute of schedule.minutes) {
      for (const second of schedule.seconds) {
        values.push(
          hasSeconds
            ? `${pad(hour)}:${pad(minute)}:${pad(second)}`
            : `${pad(hour)}:${pad(minute)}`,
        );
      }
    }
  }
  return values;
}

function describeWithinHour(second: CronField, minute: CronField, hasSeconds: boolean): string {
  if (!hasSeconds) {
    const minuteStep = stepValue(minute.raw);
    if (minuteStep) return `每 ${minuteStep} 分钟`;
    if (minute.wildcard) return '每分钟';
    return `第 ${minute.values.join('、')} 分`;
  }

  const secondStep = stepValue(second.raw);
  if (secondStep && minute.wildcard) return `每 ${secondStep} 秒`;
  if (second.wildcard && minute.wildcard) return '每秒';
  if (minute.wildcard) return `每分钟的第 ${second.values.join('、')} 秒`;
  return `第 ${minute.values.join('、')} 分第 ${second.values.join('、')} 秒`;
}

function buildSummary(fields: CronField[], hasSeconds: boolean, schedule: CronSchedule): string {
  const byKey = fieldMap(fields);
  const second = byKey.second;
  const minute = byKey.minute;
  const hour = byKey.hour;
  const dayScope = describeDayScope(byKey.dayOfMonth, byKey.month, byKey.dayOfWeek);
  const prefix = dayScope === '每天' ? '' : dayScope;

  const timeAllWildcard =
    minute.wildcard && hour.wildcard && (!hasSeconds || second.wildcard);
  if (timeAllWildcard) {
    return hasSeconds ? `${prefix}每秒执行一次。` : `${prefix}每分钟执行一次。`;
  }

  if (hasSeconds && second) {
    const secondStep = stepValue(second.raw);
    if (secondStep && minute.wildcard && hour.wildcard) {
      return `${prefix}每 ${secondStep} 秒执行一次。`;
    }
  }

  const minuteStep = stepValue(minute.raw);
  if (minuteStep && hour.wildcard && (!hasSeconds || second.raw === '0')) {
    return `${prefix}每 ${minuteStep} 分钟执行一次。`;
  }

  const hourStep = stepValue(hour.raw);
  if (hourStep && minute.raw === '0' && (!hasSeconds || second.raw === '0')) {
    return `${prefix}每 ${hourStep} 小时执行一次。`;
  }

  const times = timeList(schedule, hasSeconds);
  if (times) {
    return `${dayScope} ${times.join('、')} 执行。`;
  }

  if (hour.wildcard) {
    return `${dayScope}${describeWithinHour(second, minute, hasSeconds)}执行。`;
  }

  return fields.map((field) => `${field.label}：${field.description}`).join('；') + '。';
}

export function parseCronExpression(input: string): ParsedCron {
  const normalized = normalizeExpression(input);
  const tokens = normalized.split(' ');
  const hasSeconds = tokens.length === 6;
  const specs = hasSeconds ? sixFieldSpecs : fiveFieldSpecs;
  const fields = tokens.map((raw, index) => parseField(raw, specs[index], index));
  const byKey = fieldMap(fields);
  const schedule: CronSchedule = {
    seconds: hasSeconds ? byKey.second.values : [0],
    minutes: byKey.minute.values,
    hours: byKey.hour.values,
    daysOfMonth: byKey.dayOfMonth.values,
    months: byKey.month.values,
    daysOfWeek: byKey.dayOfWeek.values,
    dayOfMonthWildcard: byKey.dayOfMonth.wildcard,
    dayOfWeekWildcard: byKey.dayOfWeek.wildcard,
  };

  return {
    normalized,
    hasSeconds,
    fields,
    schedule,
    summary: buildSummary(fields, hasSeconds, schedule),
  };
}

export function cronTimezoneLabel(timezone: CronTimezone): string {
  if (timezone === 'utc') return 'UTC';
  if (timezone === 'shanghai') return 'Asia/Shanghai（UTC+8）';
  const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || '本地时间';
  return `本地时区（${localZone}）`;
}

export function getCronTimezoneOptions(): Array<{ value: CronTimezone; label: string }> {
  return [
    { value: 'local', label: cronTimezoneLabel('local') },
    { value: 'utc', label: 'UTC' },
    { value: 'shanghai', label: 'Asia/Shanghai（UTC+8）' },
  ];
}

interface WallTime {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function wallFromDate(date: Date, timezone: CronTimezone): WallTime {
  if (timezone === 'utc') {
    return {
      year: date.getUTCFullYear(),
      month: date.getUTCMonth() + 1,
      day: date.getUTCDate(),
      hour: date.getUTCHours(),
      minute: date.getUTCMinutes(),
      second: date.getUTCSeconds(),
    };
  }

  if (timezone === 'shanghai') {
    const shifted = new Date(date.getTime() + 8 * 60 * 60 * 1000);
    return {
      year: shifted.getUTCFullYear(),
      month: shifted.getUTCMonth() + 1,
      day: shifted.getUTCDate(),
      hour: shifted.getUTCHours(),
      minute: shifted.getUTCMinutes(),
      second: shifted.getUTCSeconds(),
    };
  }

  return {
    year: date.getFullYear(),
    month: date.getMonth() + 1,
    day: date.getDate(),
    hour: date.getHours(),
    minute: date.getMinutes(),
    second: date.getSeconds(),
  };
}

function dateFromWall(wall: WallTime, timezone: CronTimezone): Date {
  if (timezone === 'utc') {
    return new Date(Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second));
  }

  if (timezone === 'shanghai') {
    return new Date(
      Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second) - 8 * 60 * 60 * 1000,
    );
  }

  return new Date(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second);
}

function pseudoDate(wall: WallTime): Date {
  return new Date(Date.UTC(wall.year, wall.month - 1, wall.day, wall.hour, wall.minute, wall.second));
}

function wallFromPseudo(date: Date): WallTime {
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    hour: date.getUTCHours(),
    minute: date.getUTCMinutes(),
    second: date.getUTCSeconds(),
  };
}

function sameWall(left: WallTime, right: WallTime): boolean {
  return (
    left.year === right.year &&
    left.month === right.month &&
    left.day === right.day &&
    left.hour === right.hour &&
    left.minute === right.minute &&
    left.second === right.second
  );
}

function dayMatches(date: Date, schedule: CronSchedule): boolean {
  const dayOfMonth = date.getUTCDate();
  const dayOfWeek = date.getUTCDay();
  const domMatches = schedule.daysOfMonth.includes(dayOfMonth);
  const dowMatches = schedule.daysOfWeek.includes(dayOfWeek);

  if (schedule.dayOfMonthWildcard && schedule.dayOfWeekWildcard) return true;
  if (schedule.dayOfMonthWildcard) return dowMatches;
  if (schedule.dayOfWeekWildcard) return domMatches;
  return domMatches || dowMatches;
}

function findNextMatchingWall(start: Date, schedule: CronSchedule, maxYear: number): Date | null {
  let candidate = new Date(start.getTime());
  candidate.setUTCMilliseconds(0);

  while (candidate.getUTCFullYear() <= maxYear) {
    if (!schedule.months.includes(candidate.getUTCMonth() + 1)) {
      const nextMonth = schedule.months.find((month) => month > candidate.getUTCMonth() + 1);
      candidate =
        nextMonth !== undefined
          ? new Date(Date.UTC(candidate.getUTCFullYear(), nextMonth - 1, 1, 0, 0, 0))
          : new Date(Date.UTC(candidate.getUTCFullYear() + 1, schedule.months[0] - 1, 1, 0, 0, 0));
      continue;
    }

    if (!dayMatches(candidate, schedule)) {
      candidate = new Date(Date.UTC(candidate.getUTCFullYear(), candidate.getUTCMonth(), candidate.getUTCDate() + 1));
      continue;
    }

    if (!schedule.hours.includes(candidate.getUTCHours())) {
      const nextHour = schedule.hours.find((hour) => hour > candidate.getUTCHours());
      candidate =
        nextHour !== undefined
          ? new Date(
              Date.UTC(candidate.getUTCFullYear(), candidate.getUTCMonth(), candidate.getUTCDate(), nextHour, 0, 0),
            )
          : new Date(
              Date.UTC(candidate.getUTCFullYear(), candidate.getUTCMonth(), candidate.getUTCDate() + 1, 0, 0, 0),
            );
      continue;
    }

    if (!schedule.minutes.includes(candidate.getUTCMinutes())) {
      const nextMinute = schedule.minutes.find((minute) => minute > candidate.getUTCMinutes());
      candidate =
        nextMinute !== undefined
          ? new Date(
              Date.UTC(
                candidate.getUTCFullYear(),
                candidate.getUTCMonth(),
                candidate.getUTCDate(),
                candidate.getUTCHours(),
                nextMinute,
                0,
              ),
            )
          : new Date(
              Date.UTC(
                candidate.getUTCFullYear(),
                candidate.getUTCMonth(),
                candidate.getUTCDate(),
                candidate.getUTCHours() + 1,
                0,
                0,
              ),
            );
      continue;
    }

    if (!schedule.seconds.includes(candidate.getUTCSeconds())) {
      const nextSecond = schedule.seconds.find((second) => second > candidate.getUTCSeconds());
      candidate =
        nextSecond !== undefined
          ? new Date(
              Date.UTC(
                candidate.getUTCFullYear(),
                candidate.getUTCMonth(),
                candidate.getUTCDate(),
                candidate.getUTCHours(),
                candidate.getUTCMinutes(),
                nextSecond,
              ),
            )
          : new Date(
              Date.UTC(
                candidate.getUTCFullYear(),
                candidate.getUTCMonth(),
                candidate.getUTCDate(),
                candidate.getUTCHours(),
                candidate.getUTCMinutes() + 1,
                0,
              ),
            );
      continue;
    }

    return candidate;
  }

  return null;
}

function formatRun(date: Date, timezone: CronTimezone, hasSeconds: boolean): string {
  const timeZone = timezone === 'utc' ? 'UTC' : timezone === 'shanghai' ? 'Asia/Shanghai' : undefined;
  const formatter = new Intl.DateTimeFormat('zh-CN', {
    ...(timeZone ? { timeZone } : {}),
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    ...(hasSeconds ? { second: '2-digit' } : {}),
    hourCycle: 'h23',
  });
  const parts = formatter.formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find((part) => part.type === type)?.value ?? '';

  return `${value('year')}-${value('month')}-${value('day')} ${value('weekday')} ${value('hour')}:${value('minute')}${
    hasSeconds ? `:${value('second')}` : ''
  }`;
}

function relativeTime(timestamp: number, now: number): string {
  const seconds = Math.max(1, Math.round((timestamp - now) / 1000));
  if (seconds < 60) return `约 ${seconds} 秒后`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `约 ${minutes} 分钟后`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `约 ${hours} 小时后`;
  const days = Math.round(hours / 24);
  if (days < 30) return `约 ${days} 天后`;
  const months = Math.round(days / 30);
  if (months < 12) return `约 ${months} 个月后`;
  return `约 ${Math.round(months / 12)} 年后`;
}

export function getNextCronRuns(
  parsed: ParsedCron,
  options: { timezone: CronTimezone; count: number; now?: Date },
): CronRun[] {
  const now = options.now ?? new Date();
  const nowWall = wallFromDate(now, options.timezone);
  const maxYear = nowWall.year + 12;
  const count = Math.max(1, Math.min(20, Math.trunc(options.count)));
  const runs: CronRun[] = [];
  let wallCursor = pseudoDate(nowWall).getTime() + 1000;
  let lastTimestamp = now.getTime();

  while (runs.length < count) {
    const match = findNextMatchingWall(new Date(wallCursor), parsed.schedule, maxYear);
    if (!match) break;

    const matchWall = wallFromPseudo(match);
    const actual = dateFromWall(matchWall, options.timezone);
    const actualWall = wallFromDate(actual, options.timezone);

    if (!sameWall(actualWall, matchWall) || actual.getTime() <= lastTimestamp) {
      wallCursor = match.getTime() + 1000;
      continue;
    }

    runs.push({
      timestamp: actual.getTime(),
      formatted: formatRun(actual, options.timezone, parsed.hasSeconds),
      relative: relativeTime(actual.getTime(), now.getTime()),
    });
    lastTimestamp = actual.getTime();
    wallCursor = match.getTime() + 1000;
  }

  return runs;
}

export function previewCronExpression(input: string, options: CronPreviewOptions): CronPreview {
  const parsed = parseCronExpression(input);
  return {
    ...parsed,
    timezone: options.timezone,
    timezoneLabel: cronTimezoneLabel(options.timezone),
    nextRuns: getNextCronRuns(parsed, options),
  };
}