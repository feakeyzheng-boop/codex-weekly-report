import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const skill = resolve(process.argv[2]);
const helper = join(skill, 'scripts', 'oa.mjs');
const { planFill, compareReadback } = await import(pathToFileURL(helper));
const profile = JSON.parse(readFileSync(join(skill, 'assets', 'profile.example.json'), 'utf8'));
const report = JSON.parse(readFileSync(join(skill, 'assets', 'report.example.json'), 'utf8'));
const first = report.weekStart;
const second = '2027-01-03';
const existingText = '已有内容，保留。';

const initialSnapshot = {
  url: profile.oa.url,
  weeks: [first, second],
  layoutVerified: true,
  values: Array(46).fill(''),
};
initialSnapshot.values[4] = existingText;
const plan = planFill({ profile, report, page: initialSnapshot });
assert.deepEqual(plan.skipped, ['2026-12-28/morning']);
assert.deepEqual(plan.writes.map(write => write.index), [11, 18, 22, 23]);
assert.throws(() => planFill({ profile, report, page: { ...initialSnapshot, layoutVerified: false } }), /核对布局/);
assert.throws(() => planFill({ profile, report, page: { ...initialSnapshot, url: profile.oa.url + '/other' } }), /地址不符/);
assert.throws(() => planFill({ profile, report, page: { ...initialSnapshot, weeks: [second, '2027-01-10'] } }), /两周与报告不符/);
assert.throws(() => planFill({ profile, report, page: { ...initialSnapshot, values: Array(45).fill('') } }), /46 格/);
assert.throws(() => planFill({
  profile, report: { ...report, entries: [{ date: '2026-02-30', period: 'morning', text: '无效日期' }] },
  page: initialSnapshot,
}), /日期不存在/);
assert.throws(() => planFill({
  profile, report: { ...report, review: '⚠️ 日历未见' }, page: initialSnapshot,
}), /内部校验备注/);
assert.throws(() => planFill({ profile, report, page: initialSnapshot, overwrite: ['2027-01-10/plan'] }), /覆盖授权/);
const allowOne = planFill({ profile, report, page: initialSnapshot, overwrite: ['2026-12-28/morning'] });
assert.equal(allowOne.writes[0].index, 4);
assert.equal(allowOne.writes[0].before, existingText);
const matching = structuredClone(initialSnapshot);
matching.values[4] = report.entries[0].text;
assert.deepEqual(planFill({ profile, report, page: matching }).alreadyMatching, ['2026-12-28/morning']);

const temporary = mkdtempSync(join(tmpdir(), 'weekly-report-'));
try {
  const input = join(temporary, 'input.json');
  writeFileSync(input, '\uFEFF' + JSON.stringify({ profile, report, page: initialSnapshot }), 'utf8');
  const actualPlan = JSON.parse(execFileSync(process.execPath, [helper, 'plan', input], { encoding: 'utf8' }));
  assert.deepEqual(actualPlan, plan);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}

const fixture = `<!doctype html>
<meta charset="utf-8"><title>虚构周报</title><main></main>
<script>
  const first = ${JSON.stringify(first)};
  const firstInView = new URL(location.href).searchParams.get('week') || first;
  function addDays(iso, days) {
    return new Date(Date.parse(iso) + days * 86400000).toISOString().slice(0, 10);
  }
  for (const start of [firstInView, addDays(firstInView, 7)]) {
    const section = document.createElement('section');
    const title = document.createElement('h2');
    title.textContent = start;
    section.append(title);
    const draft = JSON.parse(localStorage.getItem(start)) || Array(23).fill('');
    if (start === first && !localStorage.getItem(start)) draft[4] = ${JSON.stringify(existingText)};
    for (let index = 0; index < 23; index++) {
      const label = document.createElement('label');
      const field = document.createElement('textarea');
      const tags = ['morning', 'afternoon', 'evening'];
      const labelText = index === 0 ? '计划' : index === 22 ? '回顾'
        : addDays(start, Math.floor((index - 1) / 3)) + '/' + tags[(index - 1) % 3];
      label.append(labelText, field);
      field.dataset.reportField = labelText;
      field.value = draft[index];
      field.addEventListener('input', () => { draft[index] = field.value; });
      section.append(label);
    }
    const save = document.createElement('button');
    save.textContent = '保存 ' + start;
    save.addEventListener('click', () => { localStorage.setItem(start, JSON.stringify(draft)); });
    section.append(save);
    document.querySelector('main').append(section);
  }
</script>`;

const browser = await chromium.launch({ executablePath: process.env.WEEKLY_REPORT_TEST_CHROME || undefined });
try {
  const page = await browser.newPage();
  await page.route('**/*', route => {
    const requestUrl = new URL(route.request().url());
    requestUrl.search = '';
    return requestUrl.href === profile.oa.url
      ? route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture })
      : route.abort();
  });
  async function snapshot() {
    const weeks = await page.getByRole('heading', { level: 2 }).allTextContents();
    const locators = page.locator(profile.oa.fieldSelector);
    const fields = await locators.evaluateAll(elements => elements.map(element => ({
      value: element.value,
      label: element.dataset.reportField,
    })));
    const layoutVerified = fields.length === 46 && weeks.length === 2
      && weeks.every((start, index) => fields[index * 23].label === '计划'
        && fields[index * 23 + 1].label === start + '/morning'
        && fields[index * 23 + 22].label === '回顾');
    return { url: page.url(), weeks, layoutVerified, values: fields.map(field => field.value) };
  }
  async function fill(writes) {
    for (const entry of writes) {
      const field = page.locator(profile.oa.fieldSelector).nth(entry.index);
      assert.equal(await field.inputValue(), entry.before);
      await field.fill(entry.text);
    }
  }
  await page.goto(profile.oa.url);
  const livePlan = planFill({ profile, report, page: await snapshot() });
  assert.deepEqual(livePlan, plan);
  await fill(livePlan.writes);
  assert.deepEqual(compareReadback({ plan, page: await snapshot() }), { matched: 4, mismatched: [], unrelated: [] });
  await page.reload();
  assert.deepEqual(compareReadback({ plan, page: await snapshot(), weekStart: second }).mismatched, [second + '/plan']);
  await fill(plan.writes);
  await page.getByRole('button', { name: '保存 ' + first }).click();
  await page.reload();
  assert.deepEqual(compareReadback({ plan, page: await snapshot(), weekStart: first }), {
    weekStart: first, matched: 3, mismatched: [],
  });
  assert.equal((await snapshot()).values[4], existingText);
  assert.deepEqual(compareReadback({ plan, page: await snapshot(), weekStart: second }).mismatched, [second + '/plan']);
  await fill(plan.writes.filter(write => write.weekStart === second));
  await page.getByRole('button', { name: '保存 ' + second }).click();
  await page.goto(profile.oa.url + '?week=' + second);
  assert.deepEqual(compareReadback({ plan, page: await snapshot(), weekStart: second }), {
    weekStart: second, matched: 1, mismatched: [],
  });
  console.log('通过模拟浏览器回填、跨年落格、跳过非空格及逐周保存后重开核验。');
} finally {
  await browser.close();
}
