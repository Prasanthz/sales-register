import { browser } from 'k6/browser';
import { check } from 'k6';
import { Trend, Rate } from 'k6/metrics';

export const options = {
  scenarios: {
    sales: {
      executor: 'per-vu-iterations',
      vus: Number(__ENV.USERS || 5),
      
      iterations: 1,
      maxDuration: '12m',
      gracefulStop: '1m',
      options: { browser: { type: 'chromium' } }
    }
  },
  thresholds: { journey_success: ['rate==1'], checks: ['rate==1'] }
};

const success = new Rate('journey_success');
const timings = {};
for (const name of ['open', 'next', 'previous', 'product', 'date', 'clear']) {
  timings[name] = new Trend('sales_' + name + '_ms', true);
}

export default async function () {
  let ready = 0, times = {}, page, done = false, stage = 'browser setup';
  async function step(name, action, condition, arg = null) {
    stage = name;
    if (name !== 'open') {
      await page.waitForTimeout(1000 + Math.floor(Math.random() * 3000));
    }
    const start = Date.now();
    let passed = false;
    try {
      await action();
      const deadline = Date.now() + (name === 'open' ? 60000 : 30000);
      while (!(await page.evaluate(condition, arg))) {
        if (await page.evaluate(() => !!document.querySelector('[role=alert]'))) {
          throw new Error('Website displayed an error alert');
        }
        if (Date.now() >= deadline) throw new Error('Timed out waiting for updated rows');
        await page.waitForTimeout(200);
      }
      times[name] = Date.now() - start; timings[name].add(times[name]); if(name === 'open') ready = Date.now();
      passed = true;
    } finally {
      check(passed, { [name + ' displayed expected results']: v => v });
    }
  }
  try {
    page = await browser.newPage();
    console.log('READY-' + __VU);
    const deadline = Date.now() + 300000;
    let start = 0;
    while (!start && Date.now() < deadline) {
      await page.waitForTimeout(1000);
      start = Number(http.get('http://127.0.0.1:8787/start').body);
    }
    if (!start || Date.now() > start) throw Error('Missed synchronized start');
    await page.waitForTimeout(Math.max(1,start-Date.now()));
    const finish = start + 300000;
    await step('open', () => page.goto('https://sales-register.onrender.com/', {
      waitUntil: 'domcontentloaded', timeout: 60000
    }), () => document.querySelectorAll('select option').length > 1 &&
      document.querySelectorAll('tbody tr').length > 1);

    const snapshot = () => page.evaluate(() => Array.from(document.querySelectorAll('tbody tr'), r => r.innerText).join('|'));
    do {
    const first = await snapshot();
    const total = await page.evaluate(() => document.querySelector('p b').textContent);
    await step('next', () => page.getByRole('button', { name: 'Next' }).click(),
      before => document.body.innerText.includes('Page 2 of') &&
        !!document.querySelector('tbody tr') &&
        Array.from(document.querySelectorAll('tbody tr'), r => r.innerText).join('|') !== before, first);
    const second = await snapshot();
    await step('previous', () => page.getByRole('button', { name: 'Previous' }).click(),
      before => document.body.innerText.includes('Page 1 of') &&
        !!document.querySelector('tbody tr') &&
        Array.from(document.querySelectorAll('tbody tr'), r => r.innerText).join('|') !== before &&
        Array.from(document.querySelectorAll('button')).some(b => b.innerText.trim() === 'Previous' && b.disabled), second);
    stage = 'choose product';

    const product = await page.evaluate(() => {
      const values = Array.from(document.querySelectorAll('select option')).map(o => o.value).filter(Boolean);
      return values[Math.floor(Math.random() * values.length)];
    });
    await step('product', () => page.locator('select').selectOption(product),
      value => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        return rows.length > 0 && rows.every(r => r.cells[2].innerText.trim() === value);
      }, product);
    stage = 'choose date';
    const date = await page.evaluate(() => {
      const cells = document.querySelectorAll('tbody tr td:nth-child(4)');
      return cells[Math.floor(Math.random() * cells.length)].innerText.trim();
    });
    await step('date', () => page.locator('input[placeholder="dd-mm-yyyy"]').fill(date.split('-').reverse().join('-')),
      expected => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        return rows.length > 0 && rows.every(r => r.cells[2].innerText.trim() === expected.product &&
          r.cells[3].innerText.trim() === expected.date);
      }, { product, date });
    await step('clear', () => page.getByRole('button', { name: 'Clear filters' }).click(),
      count => document.querySelector('select').value === '' &&
        document.querySelector('input[type="text"]').value === '' &&
        document.body.innerText.includes('Page 1 of') &&
        !!document.querySelector('tbody tr') && document.querySelector('p b')?.textContent === count, total);
    console.log('CYCLE ' + JSON.stringify(times));
    times = {};
    } while (Date.now() < finish);
    done = true;
  } catch (error) {
    console.error('Failed at ' + stage + ': ' + error.name + ' ' + error.message.slice(0,180));
  } finally {
    console.log('SESSION ' + JSON.stringify([__VU,ready,Date.now(),done,times])); success.add(done);
    if (page) await page.close();
  }
}
import http from 'k6/http';


