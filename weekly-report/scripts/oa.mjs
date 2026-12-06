import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const dayInMs = 86_400_000;
const fieldsPerWeek = 23;
const periods = ['morning', 'afternoon', 'evening'];
const internalNote = /⚠|【|】|总结称|日历未见|固定清单补入|按日历放|时段重叠|待用户确认/;

function requireThat(condition, message) {
  if (!condition) throw new Error(message);
}

function dateMs(iso) {
  requireThat(typeof iso === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(iso), '日期须为 YYYY-MM-DD');
  const date = new Date(iso + 'T00:00:00Z');
  requireThat(Number.isFinite(+date) && date.toISOString().slice(0, 10) === iso, '日期不存在');
  return +date;
}

function isoDate(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}

function normalize(text) {
  return text.replace(/\r\n?/g, '\n');
}

function layoutFrom(oa) {
  requireThat(typeof oa?.fieldSelector === 'string' && oa.fieldSelector.trim(), '缺少 OA 字段选择器');
  const layout = oa.layout;
  requireThat(periods.every(period => Array.isArray(layout?.[period]) && layout[period].length === 7),
    '每个时段须对应七天');
  const indexes = [layout.plan, layout.review, ...periods.flatMap(period => layout[period])];
  requireThat(indexes.every(index => Number.isInteger(index) && index >= 0 && index < fieldsPerWeek)
    && new Set(indexes).size === fieldsPerWeek, '单周布局须一一对应 0–22');
  return layout;
}

function pageValues(page, targetUrl) {
  const target = new URL(targetUrl);
  const observed = new URL(page?.url);
  requireThat(['http:', 'https:'].includes(target.protocol) && !target.username && !target.password
    && !observed.username && !observed.password, 'OA 地址须是常规 HTTP(S) 地址');
  const matchingSearch = !target.search || observed.search === target.search;
  const matchingHash = target.hash.includes('?')
    ? observed.hash === target.hash
    : observed.hash.split('?')[0] === target.hash;
  requireThat(observed.origin === target.origin && observed.pathname === target.pathname
    && matchingSearch && matchingHash, '当前页面与配置的 OA 地址不符');
  requireThat(page.layoutVerified === true, '需先用页面中的日期和时段核对布局');
  requireThat(Array.isArray(page.weeks) && page.weeks.length === 2
    && dateMs(page.weeks[1]) - dateMs(page.weeks[0]) === 7 * dayInMs, '页面须显示连续的两个周首日');
  requireThat(Array.isArray(page.values) && page.values.length === 2 * fieldsPerWeek
    && page.values.every(value => typeof value === 'string'), '页面须提供 46 格文本值');
  return page.values.map(normalize);
}

export function planFill({ profile, report, page, overwrite = [] }) {
  const oa = profile?.oa;
  const layout = layoutFrom(oa);
  const baseline = pageValues(page, oa.url);
  const start = dateMs(report?.weekStart);
  requireThat(new Date(start).getUTCDay() === profile.weekStartsOn, '报告首日与本地周首设置不符');
  const weeks = [report.weekStart, isoDate(start + 7 * dayInMs)];
  requireThat(weeks.every((week, index) => week === page.weeks[index]), '页面两周与报告不符');
  requireThat(Array.isArray(report.entries), '报告须包含逐日条目数组');
  requireThat(Array.isArray(overwrite) && overwrite.every(key => typeof key === 'string'), '覆盖授权须明确到格');

  const candidates = new Map();
  function add(weekStart, key, index, value) {
    requireThat(typeof value === 'string' && value.trim(), '目标格需要非空正文');
    requireThat(!internalNote.test(value), '目标格含内部校验备注');
    requireThat(!candidates.has(key), '同一格出现多条记录，请先合并正文');
    candidates.set(key, { key, weekStart, index, text: normalize(value), before: baseline[index] });
  }

  for (const { date, period, text } of report.entries) {
    const day = (dateMs(date) - start) / dayInMs;
    requireThat(day >= 0 && day < 7 && periods.includes(period), '逐日条目超出目标周或时段无效');
    add(weeks[0], date + '/' + period, layout[period][day], text);
  }
  if (report.review != null && report.review !== '') {
    add(weeks[0], weeks[0] + '/review', layout.review, report.review);
  }
  if (report.nextPlan != null && report.nextPlan !== '') {
    add(weeks[1], weeks[1] + '/plan', fieldsPerWeek + layout.plan, report.nextPlan);
  }

  requireThat(overwrite.every(key => candidates.has(key)), '覆盖授权未对应到本次目标格');
  const allowed = new Set(overwrite);
  const writes = [];
  const alreadyMatching = [];
  const skipped = [];
  for (const entry of [...candidates.values()].sort((a, b) => a.index - b.index)) {
    if (entry.before === entry.text) {
      alreadyMatching.push(entry.key);
    } else if (entry.before.trim() && !allowed.has(entry.key)) {
      skipped.push(entry.key);
    } else {
      writes.push(entry);
    }
  }
  return { url: oa.url, weeks, baseline, writes, alreadyMatching, skipped };
}

export function compareReadback({ plan, page, weekStart }) {
  const values = pageValues(page, plan.url);
  if (weekStart !== undefined) {
    requireThat(plan.weeks.includes(weekStart) && page.weeks.includes(weekStart), '重开页面中未找到要验证的周');
    const offset = page.weeks.indexOf(weekStart) * fieldsPerWeek;
    const targets = plan.writes.filter(entry => entry.weekStart === weekStart);
    requireThat(targets.length > 0, '该周没有本次实际计划写入的格');
    const mismatched = targets
      .filter(entry => values[offset + (entry.index % fieldsPerWeek)] !== entry.text)
      .map(entry => entry.key);
    return { weekStart, matched: targets.length - mismatched.length, mismatched };
  }

  requireThat(plan.weeks.every((week, index) => week === page.weeks[index]), '即时读回页面已切到其他周');
  const writes = new Map(plan.writes.map(entry => [entry.index, entry]));
  const mismatched = plan.writes.filter(entry => values[entry.index] !== entry.text).map(entry => entry.key);
  const unrelated = values.flatMap((value, index) =>
    !writes.has(index) && value !== plan.baseline[index] ? [index] : []);
  return { matched: plan.writes.length - mismatched.length, mismatched, unrelated };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const [action, file] = process.argv.slice(2);
    requireThat(['plan', 'compare'].includes(action) && file, '用法为 oa.mjs plan|compare input.json');
    const input = JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    const result = action === 'plan' ? planFill(input) : compareReadback(input);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    process.stderr.write(error.message + '\n');
    process.exitCode = 1;
  }
}
