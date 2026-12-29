import { describe, expect, it } from 'vitest';
import {
  CronExpressionError,
  getNextCronRuns,
  parseCronExpression,
  previewCronExpression,
} from './cronTransform';

function isoRuns(input: string, nowIso: string, timezone: 'utc' | 'shanghai' = 'utc', count = 3) {
  return getNextCronRuns(parseCronExpression(input), {
    timezone,
    count,
    now: new Date(nowIso),
  }).map((run) => new Date(run.timestamp).toISOString());
}

describe('parseCronExpression', () => {
  it('parses standard five-field expressions and builds a readable summary', () => {
    const parsed = parseCronExpression('*/5 * * * *');

    expect(parsed.normalized).toBe('*/5 * * * *');
    expect(parsed.hasSeconds).toBe(false);
    expect(parsed.fields).toHaveLength(5);
    expect(parsed.schedule.minutes).toEqual([0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]);
    expect(parsed.schedule.seconds).toEqual([0]);
    expect(parsed.summary).toBe('每 5 分钟执行一次。');
  });

  it('parses six-field expressions with seconds and weekday names', () => {
    const parsed = parseCronExpression('*/10 * * * * *');

    expect(parsed.hasSeconds).toBe(true);
    expect(parsed.fields).toHaveLength(6);
    expect(parsed.fields[0].label).toBe('秒');
    expect(parsed.summary).toBe('每 10 秒执行一次。');

    const weekday = parseCronExpression('0 9 * * MON-FRI');
    expect(weekday.schedule.daysOfWeek).toEqual([1, 2, 3, 4, 5]);
    expect(weekday.fields[4].description).toBe('周一至周五');
    expect(weekday.summary).toBe('每周一至周五 09:00 执行。');
  });

  it('supports aliases, names, lists, ranges, steps, and question marks', () => {
    expect(parseCronExpression('@daily').normalized).toBe('0 0 * * *');
    expect(parseCronExpression('@weekly').normalized).toBe('0 0 * * 0');

    const named = parseCronExpression('0 9 * JAN,MAR MON-FRI');
    expect(named.schedule.months).toEqual([1, 3]);
    expect(named.schedule.daysOfWeek).toEqual([1, 2, 3, 4, 5]);

    const question = parseCronExpression('0 0 ? * MON');
    expect(question.fields[2].wildcard).toBe(true);
    expect(question.schedule.daysOfMonth).toHaveLength(31);
  });

  it('rejects malformed expressions with field-specific errors', () => {
    expect(() => parseCronExpression('')).toThrow(CronExpressionError);
    expect(() => parseCronExpression('0 9 * *')).toThrow('字段数量为 4');
    expect(() => parseCronExpression('61 * * * *')).toThrow('超出范围 0-59');
    expect(() => parseCronExpression('*/0 * * * *')).toThrow('步长必须是正整数');
    expect(() => parseCronExpression('*/x * * * *')).toThrow('步长必须是正整数');
    expect(() => parseCronExpression('0 9 5-1 * *')).toThrow('范围起点不能大于终点');
    expect(() => parseCronExpression('? * * * *')).toThrow('“?” 仅可用于日期或星期字段');
    expect(() => parseCronExpression('0 9 L * *')).toThrow('不支持的语法');
    expect(() => parseCronExpression('@sometimes')).toThrow('不支持的 Cron 别名');
  });
});

describe('getNextCronRuns', () => {
  it('calculates next minute and second occurrences in UTC', () => {
    expect(isoRuns('*/5 * * * *', '2026-12-29T12:03:10.000Z', 'utc', 2)).toEqual([
      '2026-12-29T12:05:00.000Z',
      '2026-12-29T12:10:00.000Z',
    ]);

    expect(isoRuns('*/10 * * * * *', '2026-12-29T12:00:05.000Z', 'utc', 2)).toEqual([
      '2026-12-29T12:00:10.000Z',
      '2026-12-29T12:00:20.000Z',
    ]);
  });

  it('handles Asia/Shanghai offset conversion', () => {
    const preview = previewCronExpression('0 9 * * *', {
      timezone: 'shanghai',
      count: 1,
      now: new Date('2026-12-29T00:00:00.000Z'),
    });

    expect(preview.timezoneLabel).toBe('Asia/Shanghai（UTC+8）');
    expect(new Date(preview.nextRuns[0].timestamp).toISOString()).toBe('2026-12-29T01:00:00.000Z');
    expect(preview.nextRuns[0].formatted).toContain('2026-12-29 周二 09:00');
  });

  it('uses standard Cron day-of-month/day-of-week union semantics', () => {
    expect(isoRuns('0 0 1 * 1', '2026-12-29T00:00:00.000Z', 'utc', 3)).toEqual([
      '2027-01-01T00:00:00.000Z',
      '2027-01-04T00:00:00.000Z',
      '2027-01-11T00:00:00.000Z',
    ]);
  });

  it('finds leap-day schedules without scanning every second', () => {
    expect(isoRuns('0 0 29 2 *', '2026-01-01T00:00:00.000Z', 'utc', 1)).toEqual([
      '2028-02-29T00:00:00.000Z',
    ]);
  });

  it('returns no runs for an impossible calendar combination', () => {
    expect(isoRuns('0 0 31 2 *', '2026-01-01T00:00:00.000Z', 'utc', 1)).toEqual([]);
  });
});