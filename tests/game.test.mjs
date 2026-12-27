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
  `    seedLogisticsScenario: (shopCash = 8, availableFood = 5) => {
      const factory = { id: 9300, x: 6, y: 7, type: "factory", name: "Тестовая фабрика", cash: 0, debt: 0, revenue: 0, expenses: 0 };
      const depot = { id: 9301, x: 2, y: 8, name: "Тестовый автопарк", cash: 0, debt: 0, revenue: 0, expenses: 0, vehicles: [createVehicle(2, 8)] };
      factories.push(factory); depots.push(depot);
      const shop = shops.find(item => item.id === 2);
      shop.cash = shopCash; shop.stock = 0;
      for (const [x,y] of [[3,8],[4,8],[5,8],[5,7],[5,6],[6,6],[7,6],[8,6],[8,5]]) grid[y][x] = "road";
      grid[7][6] = "factory"; grid[7][7] = "factory"; grid[8][6] = "factory"; grid[8][7] = "factory";
      foodStock = availableFood;
      const driver = createPerson(houses[0], houses[0].apartments[4], 30);
      driver.depotId = depot.id; driver.depotGroup = "A"; driver.state = "working";
      return { driverId: driver.id, factoryId: factory.id, depotId: depot.id, shopId: shop.id };
    },
    updateDepots: minutes => updateDepots(minutes),
    
    depotInfo: id => { const d = depots.find(item => item.id === id); return d ? { cash: d.cash, revenue: d.revenue, vehicles: d.vehicles.map(v => ({ state: v.state, cargo: v.cargo, pendingCredit: v.pendingCredit })) } : null; },
    shopInfo: id => { const s = shops.find(item => item.id === id); return s ? { cash: s.cash, stock: s.stock, expenses: s.expenses, revenue: s.revenue, debt: s.debt } : null; },
    seedFactoryWorker: (workerCash = 0, factoryCash = 10, progress = 143) => {
      const factory = { id: 9100, x: 6, y: 7, name: "Тестовая фабрика", cash: factoryCash, debt: 0, expenses: 0, revenue: 0, workersPerShift: 1 };
      factories.push(factory);
      const person = createPerson(houses[0], houses[0].apartments[1], 30);
      person.cash = workerCash; person.factoryId = factory.id; person.factoryGroup = "A";
      person.state = "working"; person.foodProductionProgress = progress;
      return person.id;
    },
    setFoodStock: value => { foodStock = value; },
    foodStock: () => foodStock,
    factoryInfo: id => { const f = factories.find(item => item.id === id); return f ? { cash: f.cash, expenses: f.expenses, revenue: f.revenue, debt: f.debt } : null; },
    setFactoryFinance: (id, cash, debt) => { const f = factories.find(item => item.id === id); if (f) { f.cash = cash; f.debt = debt; } },
    repayCompanyLoans: () => repayCompanyLoans(),
    payWorker: (id, amount) => { const p = people.find(person => person.id === id); return p ? payWorker(p, amount) : 0; },
    
    creditInfo: () => ({ active: activeCreditRequest ? { kind: activeCreditRequest.kind, amount: activeCreditRequest.amount, companyId: activeCreditRequest.companyId } : null, queued: creditRequests.length, paused }),
    seedSocialScenario: () => {
      const service = { id: 9200, x: 4, y: 7, name: "Тестовая соцслужба", queue: [], currentVisitorId: null, serviceProgress: 0 };
      socialServices.push(service);
      const worker = createPerson(houses[0], houses[0].apartments[2], 30);
      worker.socialId = service.id; worker.socialGroup = "A"; worker.state = "working";
      const visitor = createPerson(houses[0], houses[0].apartments[3], 30);
      visitor.state = "waitingSocial"; service.queue.push(visitor.id);
      return { workerId: worker.id, visitorId: visitor.id };
    },
    processSocialServices: minutes => processSocialServices(minutes),
    
    
    socialPaidDay: id => people.find(person => person.id === id)?.socialPaidDay ?? null,
    seedEducationScenario: age => {
      const school = { id: 9400, x: 10, y: 4, name: "Тестовая школа" };
      schools.push(school); grid[4][10] = "school";
      for (const [x,y] of [[9,4],[8,4],[8,5]]) grid[y][x] = "road";
      const child = createPerson(houses[0], houses[0].apartments[5], age);
      return { childId: child.id, schoolId: school.id };
    },
    setGameMinutes: minutes => { gameMinutes = minutes; },
    updateEducationVisits: minutes => updateEducationVisits(minutes),
    educationInfo: id => { const p = people.find(person => person.id === id); return p ? { state: p.educationState, buildingId: p.educationBuildingId, attendedDay: p.eduAttendedDay, educationDay: p.educationDay } : null; },
    seedParentYoungChild: () => {
      const parent = createPerson(houses[0], houses[0].apartments[6], 35);
      const child = createPerson(houses[0], houses[0].apartments[6], 5);
      child.parentA = parent.id;
      return { parentId: parent.id, childId: child.id };
    },
    refreshChildcareCaregivers: () => refreshChildcareCaregivers(),
    caregiverInfo: id => { const p = people.find(person => person.id === id); return p ? { job: p.job, state: p.state, caregiverChildIds: p.caregiverChildIds || [], shopId: p.shopId, factoryId: p.factoryId, depotId: p.depotId } : null; },
    seedParentChild: () => {
      const parent = createPerson(houses[0], houses[0].apartments[0], 40);
      const child = createPerson(houses[0], houses[0].apartments[0], 18);
      child.parentA = parent.id;
      return { parentId: parent.id, childId: child.id };
    },
    moveAdultChildrenOut: () => moveAdultChildrenOut(),
    updateRelationships: minutes => updateRelationships(minutes),
    demographicContact: (a, b) => shareSocialContact(people.find(p => p.id === a), people.find(p => p.id === b)),
    seedDemographicScenario: () => {
      const ids = [];
      for (let h = 0; h < 20; h++) {
        const home = { id: 8000 + h, x: 2 + h, y: 2, name: 'Тестовый дом ' + h, apartments: makeApartments(8000 + h) };
        houses.push(home);
        for (let pair = 0; pair < 2; pair++) {
          const apartment = home.apartments[pair];
          const father = createPerson(home, apartment, 30);
          const mother = createPerson(home, apartment, 28);
          father.gender = 'Мужской'; mother.gender = 'Женский';
          father.cash = 10000; mother.cash = 10000;
          father.lifeExpectancy = 95; mother.lifeExpectancy = 93;
          father.partnerId = mother.id; mother.partnerId = father.id;
          couples.push({ id: nextCoupleId++, personA: father.id, personB: mother.id, formedDay: day, formedAt: absoluteGameMinutes(), marriedAt: 0, nextBirthAt: absoluteGameMinutes(), housingStatus: 'cohabiting' });
          ids.push(father.id, mother.id);
        }
      }
      refreshApartmentOccupancy();
      return ids;
    },
    simulateDemographicYears: years => {
      let maxCouples = couples.length, maxAdults = people.filter(p => p.age >= 18).length;
      for (let i = 0; i < years; i++) {
        day++; gameMinutes = 360;
        agePopulation(1);
        for (const resident of people) if (resident.age >= 18) resident.cash = Math.max(resident.cash || 0, 1000);
        const waiting = people.filter(p => p.waitingForHousing).length;
        for (let h = 0; h < Math.ceil(waiting / 8); h++) {
          const id = 10000 + day * 100 + h;
          houses.push({ id, x: 2, y: 2, name: 'Новый тестовый дом ' + id, apartments: makeApartments(id) });
        }
        if (waiting) moveAdultChildrenOut();
        updateRelationships(1440);
        processMarriages();
        processBirths();
        maxCouples = Math.max(maxCouples, couples.length);
        maxAdults = Math.max(maxAdults, people.filter(p => p.age >= 18).length);
        cleanupCouples();
        refreshApartmentOccupancy();
      }
      return { day, population: people.length, births: demographicBirths, deaths: demographicDeaths, couples: couples.length, maxCouples, adults: people.filter(p => p.age >= 18).length, maxAdults, waiting: people.filter(p => p.waitingForHousing).length,
        invalidAges: people.filter(p => !Number.isFinite(p.age) || p.age < 0).length,
        brokenPartners: people.filter(p => p.partnerId && !people.some(q => q.id === p.partnerId && q.partnerId === p.id)).length,
        invalidCouples: couples.filter(c => !people.some(p => p.id === c.personA) || !people.some(p => p.id === c.personB)).length };
    },
    processMarriages: () => processMarriages(),
    coupleInfo: id => { const c = couples.find(item => item.personA === id || item.personB === id); return c ? { marriedAt: c.marriedAt, formedAt: c.formedAt } : null; },
    agePopulation: years => agePopulation(years),
    deathCount: () => deaths.length,
    resolveCredit: approved => finishCreditRequest(approved),
    seedResident: (age = 30, cash = 0) => {
      const home = houses[0], apartment = home.apartments[0];
      const person = createPerson(home, apartment, age);
      person.cash = cash;
      return person.id;
    },
    marry: (personA, personB) => couples.push({ personA, personB, formedDay: day, formedAt: absoluteGameMinutes(), marriedAt: 0, desiredChildren: 1, birthPlanVersion: 2, nextBirthAt: absoluteGameMinutes() }),
    engage: (personA, personB) => couples.push({ personA, personB, formedDay: day, formedAt: absoluteGameMinutes(), marriedAt: null }),
    resident: id => {
      const p = people.find(person => person.id === id);
      return p ? { id: p.id, age: p.age, cash: p.cash, partnerId: p.partnerId, parentA: p.parentA, parentB: p.parentB, hunger: p.hunger, hungerClock: p.hungerClock, hp: p.hp, shoppingPending: p.shoppingPending, homeId: p.homeId, apartmentId: p.apartmentId, state: p.state } : null;
    },
    setResident: (id, patch) => { const p = people.find(person => person.id === id); if (p) Object.assign(p, patch); },
    population: () => people.length,
    babyCount: () => people.filter(p => p.age === 0).length,
    birthInfo: id => { const c = couples.find(item => item.personA === id || item.personB === id); return c ? { nextBirthAt: c.nextBirthAt, now: absoluteGameMinutes() } : null; },
    family: id => {
      const p = people.find(person => person.id === id);
      return p ? { count: familyMembers(p).length, cash: familyCash(p), spent: amount => spendFamilyCash(p, amount) } : null;
    },
    startShopping: id => { const p = people.find(person => person.id === id); return p ? startShopping(p) : false; },
    movePeople: minutes => updatePeople(minutes),
    hungerTick: minutes => eatAndHunger(minutes),
    birthTick: () => processBirths(),
    setShopStock: (id, stock) => { const shop = shops.find(item => item.id === id); if (shop) shop.stock = stock; },
    removeShop: id => { const index = shops.findIndex(item => item.id === id); if (index >= 0) shops.splice(index, 1); },
    setRoadCell: (x, y, value) => { if (grid[y]) grid[y][x] = value; },
    shopStock: id => shops.find(item => item.id === id)?.stock ?? null,
    shopCash: id => shops.find(item => item.id === id)?.cash ?? 0,
    killResident: id => { const p = people.find(person => person.id === id); if (p) recordDeath(p, 'Тестовая смерть'); return p ? p.cash : null; },
    treasury: () => finance.treasury,
    status: () => el("status").textContent,
    `,
  '  });'
].join('\n');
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

test('сохранение версии 12 переживает перезагрузку страницы', async () => {
  await page.goto(baseUrl + '?test=1');
  const saved = await page.evaluate(() => window.__REPUBLIC_TEST__.save());
  assert.equal(saved, true, 'saveGame должен вернуть true');
  const saveData = await page.evaluate(() => JSON.parse(window.__REPUBLIC_TEST__.readSave()));
  assert.equal(saveData.version, 12);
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

test('сытость уменьшается ровно на 1 за каждые 36 игровых минут', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const id = window.__REPUBLIC_TEST__.seedResident();
    window.__REPUBLIC_TEST__.setResident(id, { hunger: 100, hungerClock: 35 });
    window.__REPUBLIC_TEST__.hungerTick(1);
    return window.__REPUBLIC_TEST__.resident(id);
  });
  assert.equal(result.hunger, 99);
  assert.equal(result.hungerClock, 0);
});

test('здоровье теряет 10 пунктов за игровые сутки при нулевой сытости', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const id = window.__REPUBLIC_TEST__.seedResident();
    window.__REPUBLIC_TEST__.setResident(id, { hunger: 0, hungerClock: 0, hp: 100, hpClock: 1439 });
    window.__REPUBLIC_TEST__.hungerTick(1);
    return window.__REPUBLIC_TEST__.resident(id);
  });
  assert.equal(result.hp, 90);
});

test('общий бюджет учитывает деньги только официальных супругов, живущих вместе', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const first = api.seedResident(30, 3);
    const second = api.seedResident(29, 4);
    api.marry(first, second);
    const before = api.family(first);
    const spent = before.spent(5);
    return { count: before.count, cash: before.cash, spent, first: api.resident(first).cash, second: api.resident(second).cash };
  });
  assert.equal(result.count, 2);
  assert.equal(result.cash, 7);
  assert.equal(result.spent, true);
  assert.equal(result.first, 0);
  assert.equal(result.second, 2);
});

test('рождение откладывается на сутки, если семейного бюджета не хватает на резерв еды', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const first = api.seedResident(30, 2);
    const second = api.seedResident(29, 2);
    api.marry(first, second);
    const dueAt = api.birthInfo(first).now;
    const random = Math.random; Math.random = () => 0;
    try { api.birthTick(); } finally { Math.random = random; }
    return { population: api.population(), nextBirthAt: api.birthInfo(first).nextBirthAt, dueAt };
  });
  assert.equal(result.population, 2);
  assert.equal(result.nextBirthAt, result.dueAt + 1440);
});

test('при сытости 50 житель начинает поход за едой, если магазин доступен', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 10);
    api.setShopStock(2, 1);
    api.setResident(id, { hunger: 50, shoppingPending: false });
    api.hungerTick(0);
    return { resident: api.resident(id), stock: api.shopStock(2) };
  });
  assert.equal(result.resident.shoppingPending, true);
  assert.equal(result.resident.state, 'shoppingToShop');
  assert.equal(result.stock, 1, 'Товар списывается только после прибытия в магазин');
});

test('покупка еды списывает товар и деньги, восстанавливает сытость и возвращает жителя домой', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 10);
    api.setShopStock(2, 1);
    api.setResident(id, { hunger: 40, shoppingPending: true });
    const started = api.startShopping(id);
    api.movePeople(100);
    const afterPurchase = { resident: api.resident(id), stock: api.shopStock(2) };
    api.movePeople(100);
    return {
      started,
      afterPurchase,
      resident: api.resident(id),
      stock: api.shopStock(2),
      shopCash: api.shopCash(2)
    };
  });
  assert.equal(result.started, true);
  assert.equal(result.afterPurchase.stock, 0, 'Одна единица еды должна быть списана со склада');
  assert.equal(result.afterPurchase.resident.cash, 8, 'С жителя должна быть списана стоимость еды');
  assert.equal(result.afterPurchase.resident.hunger, 90, 'Сытость должна вырасти на 50 пунктов');
  assert.equal(result.stock, 0);
  assert.equal(result.shopCash, 2, 'Деньги должны поступить в кассу магазина');
  assert.equal(result.resident.state, 'home', 'После покупки житель должен вернуться домой');
  assert.equal(result.resident.hunger, 90);
});

test('без товара в магазине житель не начинает покупку и не теряет деньги', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 10);
    api.setShopStock(2, 0);
    api.setResident(id, { hunger: 40, shoppingPending: true });
    const started = api.startShopping(id);
    return { started, resident: api.resident(id), stock: api.shopStock(2) };
  });
  assert.equal(result.started, false);
  assert.equal(result.resident.state, 'home');
  assert.equal(result.resident.cash, 10);
  assert.equal(result.stock, 0);
});

test('при нехватке семейных денег житель не начинает покупку', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 1);
    api.setShopStock(2, 1);
    api.setResident(id, { hunger: 40, shoppingPending: true });
    return { started: api.startShopping(id), resident: api.resident(id), stock: api.shopStock(2) };
  });
  assert.equal(result.started, false);
  assert.equal(result.resident.state, 'home');
  assert.equal(result.resident.cash, 1);
  assert.equal(result.stock, 1);
});

test('без дороги к магазину покупка не начинается и деньги сохраняются', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 10);
    api.setShopStock(2, 1);
    api.setRoadCell(6, 5, 'empty');
    api.setResident(id, { hunger: 40, shoppingPending: true });
    return { started: api.startShopping(id), resident: api.resident(id), stock: api.shopStock(2) };
  });
  assert.equal(result.started, false);
  assert.equal(result.resident.state, 'home');
  assert.equal(result.resident.cash, 10);
  assert.equal(result.stock, 1);
});

test('супруги не запускают две одновременные покупки одной семьёй', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30, 5), b = api.seedResident(29, 5);
    api.marry(a, b);
    api.setShopStock(2, 2);
    api.setResident(a, { hunger: 40 });
    api.setResident(b, { hunger: 40 });
    const first = api.startShopping(a);
    const second = api.startShopping(b);
    return { first, second, a: api.resident(a), b: api.resident(b), stock: api.shopStock(2) };
  });
  assert.equal(result.first, true);
  assert.equal(result.second, false);
  assert.equal(result.a.state, 'shoppingToShop');
  assert.equal(result.b.state, 'home');
  assert.equal(result.stock, 2);
});

test('семейная покупка учитывает обоих супругов и оплачивается из общего бюджета', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30, 3), b = api.seedResident(29, 3);
    api.marry(a, b);
    api.setShopStock(2, 2);
    api.setResident(a, { hunger: 40 });
    api.setResident(b, { hunger: 40 });
    const started = api.startShopping(a);
    api.movePeople(100);
    return { started, a: api.resident(a), b: api.resident(b), stock: api.shopStock(2), shopCash: api.shopCash(2) };
  });
  assert.equal(result.started, true);
  assert.equal(result.a.cash + result.b.cash, 2);
  assert.equal(result.a.hunger, 90);
  assert.equal(result.b.hunger, 90);
  assert.equal(result.stock, 0);
  assert.equal(result.shopCash, 4);
});

test('если магазин исчезает во время похода, житель не платит и возвращается в состояние дома', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 10);
    api.setShopStock(2, 1);
    api.setResident(id, { hunger: 40, shoppingPending: true });
    const started = api.startShopping(id);
    api.removeShop(2);
    api.movePeople(100);
    return { started, resident: api.resident(id), shopCount: api.snapshot().shops };
  });
  assert.equal(result.started, true);
  assert.equal(result.resident.state, 'home');
  assert.equal(result.resident.cash, 10);
  assert.equal(result.resident.hunger, 40);
  assert.equal(result.shopCount, 0);
});

test('фабрика производит одну единицу еды при достижении 144 минут прогресса', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedFactoryWorker(0, 10, 143);
    api.movePeople(1);
    return { stock: api.foodStock(), worker: api.resident(id) };
  });
  assert.equal(result.stock, 1);
});

test('производство не увеличивает запас еды выше установленного лимита', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    api.setFoodStock(150);
    api.seedFactoryWorker(0, 10, 143);
    api.movePeople(1);
    return api.foodStock();
  });
  assert.equal(result, 150);
});

test('предприятие выплачивает зарплату и учитывает расходы', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedFactoryWorker(0, 10, 0);
    const paid = api.payWorker(id, 2);
    return { paid, worker: api.resident(id), company: api.factoryInfo(9100) };
  });
  assert.equal(result.paid, 2);
  assert.equal(result.worker.cash, 2);
  assert.equal(result.company.cash, 8);
  assert.equal(result.company.expenses, 2);
});

test('нехватка средств предприятия создаёт запрос кредита и ставит игру на паузу', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedFactoryWorker(0, 0, 0);
    api.payWorker(id, 2);
    return api.creditInfo();
  });
  assert.equal(result.active.kind, 'payroll');
  assert.equal(result.active.amount, 2);
  assert.equal(result.queued, 0);
  assert.equal(result.paused, true);
});

test('одобренный кредит предприятия поступает в кассу и закрывает долг по зарплате', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedFactoryWorker(0, 0, 0);
    api.payWorker(id, 2);
    api.resolveCredit(true);
    return { worker: api.resident(id), company: api.factoryInfo(9100), treasury: api.treasury(), credit: api.creditInfo() };
  });
  assert.equal(result.worker.cash, 2);
  assert.equal(result.company.cash, 0);
  assert.equal(result.company.debt, 2);
  assert.equal(result.treasury, 998);
  assert.equal(result.credit.active, null);
});

test('отказ в кредите не создаёт долг и не выплачивает зарплату', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedFactoryWorker(0, 0, 0);
    api.payWorker(id, 2);
    api.resolveCredit(false);
    return { worker: api.resident(id), company: api.factoryInfo(9100), treasury: api.treasury(), credit: api.creditInfo() };
  });
  assert.equal(result.worker.cash, 0);
  assert.equal(result.company.debt, 0);
  assert.equal(result.treasury, 1000);
  assert.equal(result.credit.active, null);
});

test('автопарк доставляет еду с фабрики в магазин и распределяет оплату поставки', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedLogisticsScenario(8, 5);
    api.updateDepots(1);
    api.updateDepots(100);
    api.updateDepots(100);
    const delivered = { shop: api.shopInfo(ids.shopId), factory: api.factoryInfo(ids.factoryId), depot: api.depotInfo(ids.depotId), foodStock: api.foodStock() };
    api.updateDepots(100);
    return { delivered, depotAfterReturn: api.depotInfo(ids.depotId) };
  });
  assert.equal(result.delivered.shop.stock, 5);
  assert.equal(result.delivered.shop.cash, 0);
  assert.equal(result.delivered.shop.expenses, 8);
  assert.equal(result.delivered.factory.cash, 6);
  assert.equal(result.delivered.depot.cash, 2);
  assert.equal(result.delivered.foodStock, 0);
  assert.equal(result.depotAfterReturn.vehicles[0].state, 'parked');
  assert.equal(result.depotAfterReturn.vehicles[0].cargo, 0);
});

test('излишек еды возвращается на склад, если в магазине не хватает места для всей партии', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedLogisticsScenario(8, 5);
    api.setShopStock(ids.shopId, 38);
    api.updateDepots(1);
    api.updateDepots(100);
    api.updateDepots(100);
    const afterDelivery = { shop: api.shopInfo(ids.shopId), depot: api.depotInfo(ids.depotId), foodStock: api.foodStock() };
    api.updateDepots(100);
    return { afterDelivery, afterReturn: { depot: api.depotInfo(ids.depotId), foodStock: api.foodStock() } };
  });
  assert.equal(result.afterDelivery.shop.stock, 40);
  assert.equal(result.afterDelivery.depot.vehicles[0].cargo, 3);
  assert.equal(result.afterReturn.depot.vehicles[0].cargo, 0);
  assert.equal(result.afterReturn.depot.vehicles[0].state, 'parked');
  assert.equal(result.afterReturn.foodStock, 3);
});

test('если магазину не хватает денег на поставку, автопарк ожидает решения по кредиту', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedLogisticsScenario(0, 5);
    api.updateDepots(1);
    api.updateDepots(100);
    api.updateDepots(100);
    return { credit: api.creditInfo(), shop: api.shopInfo(ids.shopId), depot: api.depotInfo(ids.depotId) };
  });
  assert.equal(result.credit.active.kind, 'supply');
  assert.equal(result.credit.active.amount, 8);
  assert.equal(result.depot.vehicles[0].state, 'awaitingCredit');
  assert.equal(result.shop.stock, 0);
});

test('одобрение кредита на поставку завершает доставку и учитывает долги предприятий', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedLogisticsScenario(0, 5);
    api.updateDepots(1);
    api.updateDepots(100);
    api.updateDepots(100);
    api.resolveCredit(true);
    return { shop: api.shopInfo(ids.shopId), factory: api.factoryInfo(ids.factoryId), depot: api.depotInfo(ids.depotId), treasury: api.treasury() };
  });
  assert.equal(result.shop.stock, 5);
  assert.equal(result.shop.cash, 0);
  assert.equal(result.shop.expenses, 8);
  assert.equal(result.shop.debt, 8);
  assert.equal(result.factory.cash, 6);
  assert.equal(result.depot.cash, 2);
  assert.equal(result.treasury, 992);
});

test('школьник посещает школу в учебное время и возвращается домой после занятий', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedEducationScenario(10);
    api.setGameMinutes(480);
    api.updateEducationVisits(1);
    const going = api.educationInfo(ids.childId);
    api.updateEducationVisits(100);
    const atSchool = api.educationInfo(ids.childId);
    api.setGameMinutes(960);
    api.updateEducationVisits(1);
    const returning = api.educationInfo(ids.childId);
    api.updateEducationVisits(100);
    return { going, atSchool, returning, home: api.educationInfo(ids.childId) };
  });
  assert.equal(result.going.state, 'toEducation');
  assert.equal(result.atSchool.state, 'atEducation');
  assert.equal(result.atSchool.attendedDay, 1);
  assert.equal(result.returning.state, 'toHome');
  assert.equal(result.home.state, null);
});

test('родитель без места в детском саду назначается ухаживающим за маленьким ребёнком', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedParentYoungChild();
    api.refreshChildcareCaregivers();
    return api.caregiverInfo(ids.parentId);
  });
  assert.equal(result.job, 'Уход за ребёнком');
  assert.equal(result.state, 'home');
  assert.equal(result.caregiverChildIds.length, 1);
  assert.equal(result.shopId, null);
  assert.equal(result.factoryId, null);
  assert.equal(result.depotId, null);
});

test('завершение смены работника фабрики начисляет зарплату и переводит его домой', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedFactoryWorker(0, 10, 0);
    api.setResident(id, { shiftEndAt: 360 });
    api.movePeople(1);
    return { worker: api.resident(id), company: api.factoryInfo(9100) };
  });
  assert.equal(result.worker.cash, 2);
  assert.equal(result.worker.state, 'home');
  assert.equal(result.company.cash, 8);
  assert.equal(result.company.expenses, 2);
});

test('рождение блокируется при достижении матерью предельного возраста', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const father = api.seedResident(30, 10);
    const mother = api.seedResident(44, 10);
    api.setResident(mother, { gender: 'Женский', age: 45 });
    api.marry(father, mother);
    api.birthTick();
    return api.population();
  });
  assert.equal(result, 2);
});

test('сохранение восстанавливает личные показатели жителя после перезагрузки', async () => {
  await page.goto(baseUrl + '?test=1');
  const id = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const residentId = api.seedResident(30, 17);
    api.setResident(residentId, { hunger: 37, hungerClock: 12, hp: 74, shoppingPending: true });
    api.save();
    return residentId;
  });
  await page.reload();
  const restored = await page.evaluate(id => window.__REPUBLIC_TEST__.resident(id), id);
  assert.equal(restored.cash, 17);
  assert.equal(restored.hunger, 37);
  assert.equal(restored.hungerClock, 12);
  assert.equal(restored.hp, 74);
  assert.equal(restored.shoppingPending, true);
});

test('активный запрос кредита на поставку и состояние грузовика сохраняются после перезагрузки', async () => {
  await page.goto(baseUrl + '?test=1');
  await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    api.seedLogisticsScenario(0, 5);
    api.updateDepots(1);
    api.updateDepots(100);
    api.updateDepots(100);
    api.save();
  });
  await page.reload();
  const restored = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    return { credit: api.creditInfo(), depot: api.depotInfo(9301), shop: api.shopInfo(2) };
  });
  assert.equal(restored.credit.active.kind, 'supply');
  assert.equal(restored.credit.active.amount, 8);
  assert.equal(restored.depot.vehicles[0].state, 'awaitingCredit');
  assert.equal(restored.depot.vehicles[0].pendingCredit, true);
  assert.equal(restored.shop.stock, 0);
});

test('предприятие погашает 20 процентов долга из доступной кассы', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    api.seedFactoryWorker(0, 100, 0);
    api.setFactoryFinance(9100, 100, 50);
    api.repayCompanyLoans();
    return { company: api.factoryInfo(9100), treasury: api.treasury() };
  });
  assert.equal(result.company.cash, 80);
  assert.equal(result.company.debt, 30);
  assert.equal(result.treasury, 1020);
});

test('покупка еды направляет часть оставшихся денег на погашение личного займа', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 10);
    api.setShopStock(2, 1);
    api.setResident(id, { hunger: 40, loanDue: 4 });
    api.startShopping(id);
    api.movePeople(100);
    return { resident: api.resident(id), treasury: api.treasury(), shopCash: api.shopCash(2) };
  });
  assert.equal(result.resident.cash, 6);
  assert.equal(result.treasury, 1002);
  assert.equal(result.shopCash, 2);
});

test('житель умирает от истощения при достижении нулевого здоровья', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 9);
    api.setResident(id, { hunger: 0, hp: 1, hpClock: 1439 });
    api.hungerTick(1);
    return { resident: api.resident(id), population: api.population(), treasury: api.treasury(), deaths: api.deathCount() };
  });
  assert.equal(result.resident, null);
  assert.equal(result.population, 0);
  assert.equal(result.treasury, 1009);
  assert.equal(result.deaths, 1);
});

test('совершеннолетние независимые жители формируют пару после периода знакомства', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30, 0), b = api.seedResident(29, 0);
    api.setResident(a, { gender: 'Мужской' });
    api.setResident(b, { gender: 'Женский' });
    api.updateRelationships(1440);
    return { a: api.resident(a), b: api.resident(b), couple: api.coupleInfo(a) };
  });
  assert.equal(result.a.partnerId, result.b.id);
  assert.equal(result.b.partnerId, result.a.id);
  assert.equal(result.couple.formedAt, 360);
  assert.equal(result.b.apartmentId, result.a.apartmentId);
});

test('пара не формируется между жителем и несовершеннолетним ребёнком в его квартире', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const parent = api.seedResident(30, 0), child = api.seedResident(17, 0);
    api.setResident(parent, { gender: 'Мужской' });
    api.setResident(child, { gender: 'Женский', parentA: parent });
    api.updateRelationships(2000);
    return api.coupleInfo(parent);
  });
  assert.equal(result, null);
});

test('пара официально регистрирует брак после срока помолвки', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30, 0), b = api.seedResident(29, 0);
    api.engage(a, b);
    api.setGameMinutes(1800);
    api.processMarriages();
    return api.coupleInfo(a);
  });
  assert.equal(result.marriedAt, 1800);
});

test('совершеннолетний ребёнок переезжает в отдельную свободную квартиру', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedParentChild();
    const before = api.resident(ids.childId);
    api.moveAdultChildrenOut();
    const after = api.resident(ids.childId);
    return { before, after };
  });
  assert.notEqual(result.before.apartmentId, result.after.apartmentId);
});

test('житель достигает предельного возраста, умирает и его деньги переходят в казну', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 7);
    api.setResident(id, { lifeExpectancy: 31 });
    api.agePopulation(1);
    return { resident: api.resident(id), population: api.population(), treasury: api.treasury(), deaths: api.deathCount() };
  });
  assert.equal(result.resident, null);
  assert.equal(result.population, 0);
  assert.equal(result.treasury, 1007);
  assert.equal(result.deaths, 1);
});

test('социальная служба выплачивает посетителю одну единицу из казны', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const ids = api.seedSocialScenario();
    api.processSocialServices(20);
    return { visitor: api.resident(ids.visitorId), treasury: api.treasury(), paidDay: api.socialPaidDay(ids.visitorId) };
  });
  assert.equal(result.visitor.cash, 1);
  assert.equal(result.visitor.state, 'home');
  assert.equal(result.treasury, 999);
  assert.equal(result.paidDay, 1);
});

test('деньги умершего жителя перечисляются в казну', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const id = api.seedResident(30, 17);
    const returnedCash = api.killResident(id);
    return { returnedCash, residentCash: api.resident(id).cash, treasury: api.treasury() };
  });
  assert.equal(result.returnedCash, 0);
  assert.equal(result.residentCash, 0);
  assert.equal(result.treasury, 1017);
});

test('рождение происходит, когда семье хватает денег на суточный резерв еды', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const first = api.seedResident(30, 3);
    const second = api.seedResident(29, 3);
    api.marry(first, second);
    const random = Math.random; Math.random = () => 0;
    try { api.birthTick(); } finally { Math.random = random; }
    return { population: api.population(), babies: api.babyCount() };
  });
  assert.equal(result.population, 3);
  assert.equal(result.babies, 1);
});

test('взрослые из разных домов знакомятся на одной работе только во время общей смены', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30), b = api.seedResident(28);
    api.setResident(a, { gender: 'Мужской', homeId: 100, shopId: 77, group: 'A', state: 'working' });
    api.setResident(b, { gender: 'Женский', homeId: 999, shopId: 77, group: 'A', state: 'working' });
    const contact = api.demographicContact(a, b);
    api.updateRelationships(1440);
    return { contact, couple: api.coupleInfo(a) };
  });
  assert.equal(result.contact, true);
  assert.ok(result.couple, 'Пара должна сформироваться после реального общего контакта на работе');
});

test('одного совпадения места работы недостаточно, если жители не находятся там одновременно', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30), b = api.seedResident(28);
    api.setResident(a, { gender: 'Мужской', shopId: 77, group: 'A', state: 'working' });
    api.setResident(b, { gender: 'Женский', shopId: 77, group: 'A', state: 'home' });
    return api.demographicContact(a, b);
  });
  assert.equal(result, false);
});

test('взрослые могут познакомиться, ожидая обслуживания в одной общественной службе', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const a = api.seedResident(30), b = api.seedResident(28);
    api.setResident(a, { gender: 'Мужской', homeId: 100, socialVisitBuildingId: 501, state: 'waitingSocial' });
    api.setResident(b, { gender: 'Женский', homeId: 999, socialVisitBuildingId: 501, state: 'waitingSocial' });
    return api.demographicContact(a, b);
  });
  assert.equal(result, true);
});

test('статистика показывает средний возраст и среднее число детей в семье', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const father = api.seedResident(30, 100), mother = api.seedResident(29, 100);
    api.setResident(father, { gender: 'Мужской' });
    api.setResident(mother, { gender: 'Женский' });
    api.marry(father, mother);
    const random = Math.random;
    Math.random = () => 0;
    try { api.birthTick(); } finally { Math.random = random; }
    document.querySelector('#statistics').click();
    return document.querySelector('#modalBody').textContent;
  });
  assert.match(result, /Средний возраст населения\s*19\.7 лет/);
  assert.match(result, /Среднее число детей в семье\s*1\.0/);
});

test('система не ограничивает семью тремя детьми', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    const father = api.seedResident(30, 100), mother = api.seedResident(29, 100);
    api.setResident(father, { gender: 'Мужской' });
    api.setResident(mother, { gender: 'Женский' });
    api.marry(father, mother);
    const random = Math.random;
    Math.random = () => 0;
    try {
      for (let i = 0; i < 4; i++) {
        const due = api.birthInfo(father).nextBirthAt;
        api.setGameMinutes(due);
        api.birthTick();
      }
    } finally { Math.random = random; }
    return { population: api.population(), babies: api.babyCount(), births: api.birthInfo(father) };
  });
  assert.equal(result.population, 6);
  assert.equal(result.babies, 4);
});

test('демографическая модель выдерживает 200 игровых лет без повреждения связей и возрастов', async () => {
  await page.goto(baseUrl + '?test=1');
  const result = await page.evaluate(() => {
    const api = window.__REPUBLIC_TEST__;
    api.seedDemographicScenario();
    return api.simulateDemographicYears(200);
  });
  assert.equal(result.day, 201);
  assert.ok(result.births > 0, 'За длительный прогон должны происходить рождения');
  assert.ok(result.deaths > 0, 'За длительный прогон должна работать естественная смертность');
  assert.ok(result.population > 0, 'После 200 лет в республике должны оставаться жители: ' + JSON.stringify(result));
  assert.equal(result.invalidAges, 0);
  assert.equal(result.brokenPartners, 0);
  assert.equal(result.invalidCouples, 0);
});
