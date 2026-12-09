import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright';
const data = JSON.parse(await readFile('trip.json', 'utf8'));
const html = await readFile('docs/index.html', 'utf8');
const script = html.match(/<script type="module" src="\.\/(assets\/main-[A-Z0-9]+\.js)"><\/script>/)?.[1];
assert.ok(script, 'entry script uses a content hash to avoid stale itinerary caches');
assert.ok((await readFile('docs/' + script)).length > 0);
assert.equal(data.days.length, 6);
assert.equal(data.reservations.length, 5);
assert.equal(data.reservations.filter(r => r.status === 'confirmed').length, 3);
assert.equal(data.reservations.filter(r => r.status === 'not_booked').length, 2);
assert.equal(data.reservations.find(r => r.id === 4).reservation_time, '2026-12-07T11:00');
assert.equal(data.reservations.find(r => r.id === 5).reservation_time, '2026-12-08');
assert.equal(data.packing.length, 10);
assert.ok(!data.packing.some(p => /歌剧院|南线小团/.test(p.name)));
assert.ok(!JSON.stringify(data).includes('核验'));
assert.equal(data.places.length, 33);
assert.equal(data.trip.title, '悉尼六天五晚');
assert.deepEqual(Object.values(data.assignments).map(stops => stops.length), [6,7,6,8,3,3]);
assert.equal(data.assignments['2'].find(a => a.place.id === 8).place.place_time, '11:00');
assert.match(data.assignments['2'].find(a => a.place.id === 8).place.notes, /11:00–12:00/);
assert.match(data.assignments['2'].find(a => a.place.id === 8).place.notes, /09:45/);
assert.ok(!data.assignments['1'].some(a => /F4|Station|Darling Harbour/.test(a.place.name)));
assert.equal(data.assignments['1'].at(-1).place.end_time, '17:00');
assert.equal(data.assignments['2'].find(a => a.place.id === 7).place.place_time, '10:15');
assert.equal(data.assignments['5'].find(a => a.place.id === 49).place.place_time, '14:00');
assert.equal(data.assignments['5'].find(a => a.place.id === 49).place.end_time, '17:00');
assert.equal(data.assignments['5'].at(-1).place.end_time, '20:15');
assert.match(data.assignments['5'].at(-1).place.name, /^备选/);
assert.match(data.assignments['5'].at(-1).place.notes, /先回家放购物袋、吃晚饭/);
assert.ok(!/F4|Barangaroo|Walsh Bay|歌剧院/.test(JSON.stringify(data.assignments['5'])));
assert.ok(!/Manly|曼利|麦当劳|Pyrmont Bay/.test(JSON.stringify(data)));
assert.deepEqual(data.assignments['2'].map(a => a.place.id), [7,8,9,10,25,24,26]);
assert.deepEqual(data.assignments['5'].map(a => a.place.id), [40,49,44]);
assert.deepEqual(data.assignments['4'].map(a => a.place.id), [42,18,19,20,21,22,43,23]);
assert.match(data.places.find(p => p.id === 42).notes, /11:00/);
assert.match(data.places.find(p => p.id === 42).notes, /380/);
assert.match(data.places.find(p => p.id === 44).notes, /Redfern/);
assert.match(data.places.find(p => p.id === 44).notes, /不打车/);
assert.match(data.places.find(p => p.id === 44).notes, /21:00–21:15/);
assert.match(data.places.find(p => p.id === 40).notes, /中午在家吃饭/);
assert.match(data.places.find(p => p.id === 26).notes, /自己做饭/);
assert.match(data.places.find(p => p.id === 40).name, /悉尼大学/);
assert.deepEqual(data.assignments['3'].map(a => [a.place.place_time, a.place.end_time]), [['10:30','11:00'],['11:10','12:00'],['13:00','13:30'],['13:40','15:30'],['15:50','16:30'],['17:30','18:30']]);
assert.ok(data.assignments['4'].at(-1).place.name.startsWith('Coogee'));
assert.ok(!/短线|提前结束/.test(JSON.stringify(data)));
assert.match(data.assignments['6'][0].place.notes, /10:30–10:45/);
for (const stops of Object.values(data.assignments)) for (const a of stops) {
 const canonical = data.places.find(p => p.id === a.place.id);
 assert.ok(canonical);
 for (const key of Object.keys(canonical)) assert.deepEqual(a.place[key], canonical[key]);
}

assert.ok(!data.cartoApiKey);
assert.equal(data.places.filter(p => p.image_url).length, 33);
assert.equal(data.permissions.share_budget, false);
assert.equal(data.baseCurrency, 'AUD');
assert.ok(!JSON.stringify(data).includes('39 Thomas'));
assert.match(data.places.find(p => p.name.includes('寄存行李')).notes, /房东已确认可以提前寄存行李/);
assert.equal((Date.parse('2026-12-06T11:05:00+11:00')-Date.parse('2026-12-06T08:30:00+10:00'))/60000, 95);
assert.equal((Date.parse('2026-12-11T13:40:00+10:00')-Date.parse('2026-12-11T13:20:00+11:00'))/60000, 80);
const remote = process.env.GUIDE_URL;
const server = remote ? null : spawn('python3', ['-m', 'http.server', '8768', '--bind', '127.0.0.1'], { stdio: 'ignore' });
const url = remote || 'http://127.0.0.1:8768/docs/';
let browser, page;
const errors = [], badLocal = [], backend = [], mapResponses = [];
try {
  for (let i = 0; i < 50; i++) {
    try { if ((await fetch(url)).ok) break; } catch {}
    await new Promise(r => setTimeout(r, 100));
  }
  browser = await chromium.launch({ headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}) });
  page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (/\/api\/|localhost:3000|127\.0\.0\.1:3000/.test(r.url())) backend.push(r.url()); });
  page.on('response', r => {
    if (r.url().startsWith(new URL(url).origin) && r.status() >= 400) badLocal.push(`${r.status()} ${r.url()}`);
    if (r.url().includes('tiles.openfreemap.org') && r.ok()) mapResponses.push(r.url());
  });
  await page.goto(url, { waitUntil: 'networkidle', timeout: 60000 });
  await page.getByRole('heading', { name: data.trip.title }).waitFor();
  assert.equal(await page.locator('button[aria-pressed]').count(), 7);
  const seenPhotos = new Set();
  for (let i = 0; i < 6; i++) {
    await page.locator('button[aria-pressed]').nth(i + 1).click();
    assert.equal(await page.locator('button[aria-expanded="true"]').count(), 1);
    if (i === 1 || i === 2) assert.equal(await page.getByText(data.reservations[i - 1].title, { exact: true }).count(), 0, 'unbooked activities are not rendered as booked transport');
    await page.locator('.leaflet-marker-icon').first().waitFor({ state: 'visible', timeout: 10000 });
    for (const img of await page.locator('.shared-place-photo').all()) {
      await img.scrollIntoViewIfNeeded(); await img.evaluate(el => el.decode());
      seenPhotos.add(await img.getAttribute('src'));
    }
    assert.equal(await page.locator('.shared-place-details details[open]').count(), 0);
    if (i === 3) {
      assert.match(await page.locator('body').innerText(), /Watsons Bay/);
      assert.match(await page.locator('body').innerText(), /11:00/);
      assert.match(await page.locator('body').innerText(), /Gordons Bay/);
      await page.screenshot({ path: '/tmp/sydney-guide-day4.png', fullPage: true });
    }
    if (i === 0) await page.screenshot({ path: '/tmp/sydney-guide-day1.png', fullPage: true });
    if (i === 0 || i === 5) {
      const hk = i === 0 ? '布里斯班机场 国内航站楼' : '黄金海岸机场 T1';
      await page.locator(`.leaflet-marker-icon[title="${hk}"]`).waitFor();
      const airport = page.locator(`.leaflet-marker-icon[title="${i === 0 ? '悉尼机场 T3' : '悉尼机场 T2'}"]`);
      if (!await airport.count()) await page.locator('.marker-cluster-wrapper').last().click();
      await airport.waitFor(); await airport.focus(); await airport.press('Enter');
      assert.ok(await page.locator('.leaflet-popup a[target="_blank"]').count());
      await page.locator('.leaflet-popup-close-button').click();
    }
  }
  assert.equal(seenPhotos.size, 33);
  assert.equal(await page.title(), data.trip.title);
  await page.locator('button[aria-pressed]').nth(2).click();
  await page.getByRole('link', { name: 'QVB营业时间', exact: true }).waitFor();
  await page.waitForLoadState('networkidle');
  assert.match(await page.locator('body').innerText(), /建筑与购物/);
  assert.ok(!/Manly|曼利/.test(await page.locator('body').innerText()));
  assert.ok(await page.locator('.leaflet-overlay-pane path').count(), 'day route line');
  assert.ok(await page.locator('.maplibregl-canvas').count(), 'interactive vector basemap');
  assert.ok(mapResponses.some(u => /\/(?:planet|[0-9]+\/)/.test(u)), 'map tile response');
  for (const img of await page.locator('.shared-place-photo').all()) {
    await img.scrollIntoViewIfNeeded(); await img.evaluate(el => el.decode());
  }
  await page.locator('.leaflet-container').scrollIntoViewIfNeeded();
  await page.waitForTimeout(800);
  await page.screenshot({ path: '/tmp/sydney-guide-desktop.png', fullPage: true });
  await page.getByRole('button', { name: '预订', exact: true }).click();
  const bookings = await page.locator('body').innerText();
  assert.match(bookings, /QF513/); assert.match(bookings, /VA523/);
  assert.match(bookings, /Darlington Airbnb/);
  assert.equal(await page.getByText('已确认', { exact: true }).count(), 3);
  assert.ok(!bookings.includes('待确认'));
  assert.equal(await page.getByText('未预订', { exact: true }).count(), 2);
  assert.match(bookings, /12月7日/); assert.match(bookings, /11:00/);
  assert.match(bookings, /12月8日/); assert.match(bookings, /南线一日游/);
  assert.ok(!bookings.includes('00:00'));
  assert.equal(await page.locator('a[href="https://www.sydneyoperahouse.com/tours/mandarin-tour"]').count(), 1);
  await page.screenshot({ path: '/tmp/sydney-guide-bookings-desktop.png', fullPage: true });
  await page.getByRole('button', { name: '行李', exact: true }).click();
  const packing = await page.locator('body').innerText();
  assert.ok(!/预订12月7日|确认12月8日/.test(packing));
  assert.match(packing, /舒服的步行鞋/);
  await page.getByRole('button', { name: '计划', exact: true }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('button[aria-pressed]').nth(5).click();
  await page.waitForLoadState('networkidle');
  assert.match(await page.locator('body').innerText(), /14:00/);
  assert.match(await page.locator('body').innerText(), /DFO Homebush/);
  assert.match(await page.locator('body').innerText(), /悉尼大学/);
  assert.match(await page.locator('body').innerText(), /天文台山/);
  assert.match(await page.locator('body').innerText(), /备选｜Observatory Hill/);
  assert.match(await page.locator('body').innerText(), /18:15–19:00/);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile width');
  assert.ok(await page.locator('.shared-day-title').evaluateAll(els => els.every(el => el.scrollWidth <= el.clientWidth + 1)), 'mobile day titles readable');
  for (const img of await page.locator('.shared-place-photo').all()) {
    await img.scrollIntoViewIfNeeded(); await img.evaluate(el => el.decode());
    assert.ok(await img.evaluate(el => el.getBoundingClientRect().right <= innerWidth + 1), 'mobile photo width');
  }
  await page.screenshot({ path: '/tmp/sydney-guide-mobile.png', fullPage: true });
  await page.getByRole('button', { name: '预订', exact: true }).click();
  assert.equal(await page.getByText('未预订', { exact: true }).count(), 2);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'mobile bookings width');
  await page.screenshot({ path: '/tmp/sydney-guide-bookings-mobile.png', fullPage: true });
  assert.deepEqual(errors, []); assert.deepEqual(badLocal, []); assert.deepEqual(backend, []);
  console.log('PASS: 6 days, 3 confirmed bookings + 2 unbooked activities, 10 packing items, 33 inline photos, official source links, airport markers, map tiles/routes, mobile width, no backend requests or browser errors.');
} catch (e) {
  console.error({ errors, badLocal, backend, mapResponses: mapResponses.slice(0, 5) });
  if (page) { await page.screenshot({ path: '/tmp/sydney-guide-failure.png', fullPage: true }); console.error((await page.locator('body').innerText()).slice(0, 800)); }
  throw e;
} finally { await browser?.close(); server?.kill(); }
