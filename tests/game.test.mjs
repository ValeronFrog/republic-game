import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { before, after, beforeEach, afterEach, test } from 'node:test';
import { chromium } from 'playwright';

const source = await readFile(new URL('../republic_life.html', import.meta.url), 'utf8');
const bridge = [
  '  // Test-only bridge: injected by the test server, never committed into the game page.',
  '  paused = true;',
  '  window.__REPUBLIC_TEST__ = Object.freeze({',
  '    snapshot: () => ({',
  '      population: people.length, houses: houses.length, shops: shops.length,',
  '      factories: factories.length, depots: depots.length, day, gameMinutes,',
  '      treasury: finance.treasury',
  '    }),',
  '    save: () => saveGame(),',
  '    readSave: () => localStorage.getItem(SAVE_KEY),',
  '    seedBlockedFactoryDemolition: () => {',
  '      const factory = { id: 9001, x: 14, y: 2, name: "Тестовая фабрика", cash: 0 };',
  '      factories.push(factory);',
  '      for (let y = factory.y; y < factory.y + 2; y++) {',
  '        for (let x = factory.x; x < factory.x + 2; x++) grid[y][x] = "factory";',
  '      }',
  '      depots.push({ id: 9002, x: 2, y: 9, vehicles: [{ state: "toFactory", cargo: 0, pendingCredit: false }] });',
  '      return { x: factory.x, y: factory.y };',
  '    },',
  '    demolish: (x, y) => demolishAt(x, y),',
  '    factoryCells: (x, y) => [grid[y][x], grid[y][x + 1], grid[y + 1][x], grid[y + 1][x + 1]],',
  '    status: () => el("status").textContent',
  '  });'
].join('\\n');
const injectionPoint = /\n\}\)\(\);\s*\n<\/script>/;
assert.match(source, injectionPoint, 'Expected game initialization boundary was not found');

let server;
let browser;
let baseUrl;
let page;

before(async () => {
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname !== '/republic_life.html') {
      res.writeHead(404).end('Not found');
      return;
    }
    const html = url.searchParams.get('test') === '1'
      ? source.replace(injectionPoint, '\n' + bridge + '\n})();\n</script>')
      : source;
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  baseUrl = 'http://127.0.0.1:' + server.address().port + '/republic_life.html';
  browser = await chromium.launch({ headless: true });
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise(resolve => server.close(resolve));
});

beforeEach(async () => {
  page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
});

afterEach(async () => {
  if (page) await page.close();
});

test('игра открывается без ошибок JavaScript и отображает карту', async () => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(baseUrl + '?test=1');
  await page.locator('#map').waitFor();
  const canvas = await page.locator('#map').evaluate(el => ({
    width: el.width, height: el.height,
    cssWidth: el.clientWidth, cssHeight: el.clientHeight
  }));
  assert.ok(canvas.width > 0 && canvas.height > 0, 'Canvas должен иметь ненулевой размер');
  assert.ok(canvas.cssWidth > 0 && canvas.cssHeight > 0, 'Карта должна быть видима');
  assert.equal(await page.locator('#population').count(), 1);
  assert.deepEqual(pageErrors, [], 'Ошибки JavaScript: ' + pageErrors.join('; '));
});

test('тестовый режим видит исходное состояние города', async () => {
  await page.goto(baseUrl + '?test=1');
  const state = await page.evaluate(() => window.__REPUBLIC_TEST__.snapshot());
  assert.equal(state.population, 0);
  assert.equal(state.houses, 1);
  assert.equal(state.shops, 1);
  assert.equal(state.factories, 0);
  assert.equal(state.depots, 0);
  assert.equal(state.treasury, 1000);
});

test('сохранение версии 11 переживает перезагрузку страницы', async () => {
  await page.goto(baseUrl + '?test=1');
  const saved = await page.evaluate(() => window.__REPUBLIC_TEST__.save());
  assert.equal(saved, true, 'saveGame должен вернуть true');
  const saveData = await page.evaluate(() => JSON.parse(window.__REPUBLIC_TEST__.readSave()));
  assert.equal(saveData.version, 11);
  await page.reload();
  const restored = await page.evaluate(() => window.__REPUBLIC_TEST__.snapshot());
  assert.equal(restored.houses, 1);
  assert.equal(restored.shops, 1);
  assert.equal(restored.treasury, 1000);
});

test('тестовый интерфейс отсутствует в обычной версии страницы', async () => {
  await page.goto(baseUrl);
  const testApi = await page.evaluate(() => typeof window.__REPUBLIC_TEST__);
  assert.equal(testApi, 'undefined');
});
test('запрещённый снос фабрики не очищает её клетки карты', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const position = window.__REPUBLIC_TEST__.seedBlockedFactoryDemolition();
    window.__REPUBLIC_TEST__.demolish(position.x, position.y);
    return {
      state: window.__REPUBLIC_TEST__.snapshot(),
      cells: window.__REPUBLIC_TEST__.factoryCells(position.x, position.y),
      status: window.__REPUBLIC_TEST__.status()
    };
  });
  assert.equal(result.state.factories, 1, 'Фабрика должна остаться в массиве');
  assert.deepEqual(result.cells, ['factory', 'factory', 'factory', 'factory'],
    'Клетки фабрики должны остаться занятыми после отказа в сносе');
  assert.match(result.status, /Нельзя снести фабрику/);
});
\n