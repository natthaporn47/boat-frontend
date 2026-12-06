const { chromium } = require(process.env.PLAYWRIGHT_MODULE);
const fs = require('node:fs/promises');
const path = require('node:path');
const http = require('node:http');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const build = path.join(root, 'build');
// Layout-only mode avoids consuming the real provider's daily quota.
const fixtureMap = process.env.VERIFY_MAP_MODE === 'fixture';
const sizes = [
  { width: 1920, height: 1080 }, { width: 1440, height: 900 },
  { width: 1366, height: 768 }, { width: 1024, height: 768 },
  { width: 768, height: 1024 }, { width: 390, height: 844 },
  { width: 375, height: 667 }, { width: 320, height: 800 },
].filter(size => !process.env.VERIFY_WIDTH || process.env.VERIFY_WIDTH.split(",").map(Number).includes(size.width));

async function verifyLayout(page, name) {
  if (await page.locator('.map-view').count() && !page.mapMessages.some(message => /Maps Demo Key limit reached/i.test(message))) {
    try { await page.locator(fixtureMap ? '.map-view-canvas .layout-map-fixture' : '.map-view-canvas .gm-style').waitFor({ timeout: 10000 }); }
    catch (error) {
      if (!page.mapMessages.some(message => /Maps Demo Key limit reached/i.test(message))) throw error;
    }
  }
  const measurements = await page.evaluate(() => {
    const rect = element => element.getBoundingClientRect();
    const header = document.querySelector('.page-title');
    const right = document.querySelector('.header-right');
    const h = rect(header), r = rect(right);
    const rows = [...document.querySelectorAll('.system-status-row')];
    const missionRows = [...document.querySelectorAll('.mission-info-row')];
    return {
      width: innerWidth, documentWidth: document.documentElement.scrollWidth,
      headerOverlap: h.bottom > r.top + 2 && r.bottom > h.top + 2 && h.right > r.left + 2,
      statusOverlap: rows.some(row => rect(row.firstElementChild).bottom > rect(row.lastElementChild).top + 1 && rect(row.firstElementChild).right > rect(row.lastElementChild).left + 1),
      missionOverlap: missionRows.some(row => rect(row.children[1]).right > rect(row.lastElementChild).left + 1),
      map: document.querySelector('.map-view') ? { width: rect(document.querySelector('.map-view')).width, height: rect(document.querySelector('.map-view')).height, canvasHeight: rect(document.querySelector('.map-view-canvas')).height, rendered: Boolean(document.querySelector('.map-view-canvas .gm-style')), fixture: Boolean(document.querySelector('.map-view-canvas .layout-map-fixture')), error: document.querySelector('.map-view-message[role=alert]')?.textContent || null } : null,
    };
  });
  assert(measurements.documentWidth <= measurements.width, `${name}: overflow ${measurements.documentWidth}/${measurements.width}`);
  assert(!measurements.headerOverlap, `${name}: header overlap`);
  assert(!measurements.statusOverlap, `${name}: status row overlap`);
  assert(!measurements.missionOverlap, `${name}: mission row overlap`);
  if (measurements.map) {
    const quotaReached = page.mapMessages.some(message => /Maps Demo Key limit reached/i.test(message));
    measurements.map.providerStatus = fixtureMap ? 'layout-fixture-only' : measurements.map.rendered ? 'rendered' : quotaReached ? 'demo-key-daily-quota-reached' : 'unavailable';
    assert((fixtureMap && measurements.map.fixture) || measurements.map.rendered || quotaReached, `${name}: unexpected Google Maps failure (${measurements.map.error || 'no map element'})`);
    assert(measurements.map.width >= 240, `${name}: map too narrow`);
    assert(measurements.map.height >= 280, `${name}: map too short`);
    assert(measurements.map.canvasHeight >= 280, `${name}: collapsed map canvas`);
  }
  return measurements;
}

async function openMenu(page) {
  const toggle = page.getByRole('button', { name: 'เปิด/ปิดเมนู', exact: true });
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await toggle.tap();
  else await toggle.click();
  const overlap = await page.evaluate(() => new Promise(resolve => {
    const started = performance.now();
    let maximumDifference = 0;
    const sample = () => {
      if (innerWidth >= 768) {
        const sidebar = document.querySelector('.navbar').getBoundingClientRect();
        const content = document.querySelector('.page-area').getBoundingClientRect();
        maximumDifference = Math.max(maximumDifference, Math.abs(sidebar.right - content.left));
      }
      if (performance.now() - started < 280) requestAnimationFrame(sample);
      else resolve(maximumDifference);
    };
    sample();
  }));
  assert(overlap < 1, 'Sidebar and content stay aligned throughout the transition');
  await page.getByRole('navigation', { name: 'เมนูหลัก' }).waitFor();
}

async function chooseCalendarDate(page, label, iso) {
  const [year, month] = iso.split('-').map(Number);
  const trigger = page.getByRole('button', { name: label, exact: true });
  const calendar = page.getByRole('dialog', { name: `ปฏิทิน ${label}`, exact: true });
  if (!await calendar.isVisible()) {
    if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await trigger.tap(); else await trigger.click();
  }
  await calendar.waitFor();
  const bounds = await calendar.boundingBox();
  const size = page.viewportSize();
  assert(bounds.x >= 15 && bounds.x + bounds.width <= size.width - 15, 'Calendar respects viewport margins');
  assert(bounds.y >= 15 && bounds.y + bounds.height <= size.height - 15, 'Calendar stays within viewport height');
  assert(await calendar.evaluate(el => el.scrollWidth <= el.clientWidth), 'Calendar does not overflow');
  const current = await calendar.locator('.calendar-days').evaluate(el => ({ year: Number(el.dataset.year), month: Number(el.dataset.month) }));
  const difference = (year - current.year) * 12 + month - 1 - current.month;
  for (let i = 0; i < Math.abs(difference); i++) await calendar.getByRole('button', { name: difference < 0 ? 'เดือนก่อนหน้า' : 'เดือนถัดไป', exact: true }).click();
  const day = calendar.locator(`[data-date="${iso}"]`);
  if (await page.evaluate(() => navigator.maxTouchPoints > 0)) await day.tap(); else await day.click();
  await calendar.waitFor({ state: 'hidden' });
  assert.equal(await trigger.getAttribute('value'), iso);
  assert((await trigger.innerText()).includes(String(year + 543)), 'Visible date uses Buddhist year');
}

(async () => {
  const server = http.createServer(async (request, response) => {
    try {
      const relative = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).replace(/^\/boat-frontend\/?/, '').replace(/^\/+/, '');
      const target = path.resolve(build, relative || 'index.html');
      if (!target.startsWith(build + path.sep)) { response.writeHead(403).end(); return; }
      const bytes = await fs.readFile(target);
      const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml' }[path.extname(target)];
      response.writeHead(200, { 'Content-Type': type || 'application/octet-stream' }).end(bytes);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
    for (const size of sizes) {
      const page = await browser.newPage({ viewport: size, hasTouch: size.width < 768, locale: 'th-TH', timezoneId: 'Asia/Bangkok', deviceScaleFactor: 1,
        ...(fixtureMap ? { geolocation: { latitude: 13.9, longitude: 100.6, accuracy: 8 }, permissions: ['geolocation'] } : {}) });
      if (fixtureMap) {
        await page.route('https://maps.googleapis.com/**', route => route.abort());
        await page.addInitScript(() => {
          class LayoutMap {
            constructor(container) {
              const surface = document.createElement('div');
              this.surface = surface;
              this.markers = new Set();
              this.lines = new Set();
              this.center = { lat: 13.736421, lng: 100.537812 };
              surface.className = 'layout-map-fixture';
              surface.style.cssText = 'position:relative;width:100%;height:100%;display:grid;place-items:center;background:#f1f5f9;color:#64748b';
              surface.textContent = 'Map layout test fixture';
              container.appendChild(surface);
            }
            unbindAll() {}
            panTo(center) { this.center = center; this.markers.forEach(marker => marker.draw()); this.lines.forEach(line => line.draw()); }
            project(point) { return { x: this.surface.clientWidth / 2 + (point.lng - this.center.lng) * 120000, y: this.surface.clientHeight / 2 - (point.lat - this.center.lat) * 120000 }; }
          }
          class LayoutOverlay {
            setMap(map) {
              if (this.map) { this.map.markers.delete(this); this.onRemove(); }
              this.map = map;
              if (map) { map.markers.add(this); this.onAdd(); this.draw(); }
            }
            getPanes() { return { markerLayer: this.map.surface }; }
            getProjection() { return { fromLatLngToDivPixel: point => this.map.project(point) }; }
          }
          class LayoutPolyline {
            constructor(options) {
              this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
              this.svg.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
              this.line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
              this.line.setAttribute('fill', 'none');
              this.line.setAttribute('stroke', options.strokeColor);
              this.line.setAttribute('stroke-width', options.strokeWeight);
              this.svg.appendChild(this.line);
              this.setMap(options.map);
            }
            setMap(map) { if (this.map) this.map.lines.delete(this); this.map = map; if (map) { map.lines.add(this); map.surface.appendChild(this.svg); } else this.svg.remove(); }
            setPath(points) {
              this.points = points;
              this.svg.dataset.pointCount = points.length;
              this.draw();
            }
            draw() { this.line.setAttribute('points', (this.points || []).map(point => { const p = this.map.project(point); return `${p.x},${p.y}`; }).join(' ')); }
          }
          window.google = { maps: { importLibrary: async () => ({ Map: LayoutMap, OverlayView: LayoutOverlay, Polyline: LayoutPolyline }) } };
        });
      }
      const errors = [];
      page.mapMessages = [];
      page.on('console', message => {
        if (/Google Maps|Maps Demo Key|ApiNotActivated|InvalidKey|Referer|Quota|Billing/i.test(message.text())) {
          page.mapMessages.push(message.text().replace(/AIza[\w-]+/g, '[redacted]').replace(/https?:\/\/[^\s]+/g, '[url]'));
        }
      });
      page.on('pageerror', error => errors.push(error.message));
      // UI checks never contact the physical boat or send control requests.
      await page.route('http://100.73.198.53:8000/**', route => route.abort());
      await page.goto(`http://127.0.0.1:${server.address().port}/boat-frontend/#/mission`, { waitUntil: 'domcontentloaded' });
      await page.getByRole('heading', { level: 1, name: 'ภารกิจ / แผนที่', exact: true }).waitFor();
      assert.equal(await page.evaluate(() => location.hash), '#/mission', 'Mission keeps its own route');
      await page.evaluate(() => document.fonts.ready);
      await page.locator('.map-view-canvas[aria-busy="false"]').waitFor({ timeout: 20000 });
      assert.equal(await page.locator('.navbar').count(), 1);
      assert.equal(await page.locator('.page-header').count(), 1);
      assert.equal(await page.locator('.map-view').count(), 1, 'Only one map on the mission page');
      assert.equal(await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).count(), 1);
      assert.equal(await page.getByRole('button', { name: 'หยุดฉุกเฉิน', exact: true }).count(), 1);
      const sidebar = page.locator('#dashboard-navigation');
      assert.equal(await sidebar.locator('a').count(), 3, 'Three main menu entries');
      if (size.width >= 768) {
        assert.equal(Math.round((await sidebar.boundingBox()).width), 76);
        assert.equal(await page.locator('.page-area').evaluate(el => Math.round(el.getBoundingClientRect().left)), 76);
        const inactiveLink = sidebar.getByRole('link', { name: 'ประวัติการทำงาน' });
        await inactiveLink.hover();
        await page.getByRole('tooltip').waitFor();
        await page.locator('.page-title').hover();
        await page.getByRole('tooltip').waitFor({ state: 'hidden' });
        await sidebar.locator('.navbar-brand').hover({ position: { x: 22, y: 26 } });
        await page.waitForFunction(() => Math.round(document.querySelector('.navbar').getBoundingClientRect().width) === 248);
        await inactiveLink.hover();
        assert.equal(await page.locator('.navbar.open').count(), 1, 'Boat hover stays expanded while choosing a menu');
        await page.locator('.page-title').hover();
        await page.waitForFunction(() => Math.round(document.querySelector('.navbar').getBoundingClientRect().width) === 76);

      } else {
        assert.equal(await page.locator('.navbar').getAttribute('inert'), '');
        assert.equal(await page.locator('.page-area').evaluate(el => el.getBoundingClientRect().left), 0);
      }
      const dashboard = await verifyLayout(page, `Dashboard ${size.width}`);
      await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).click();
      const popup = page.getByRole('dialog', { name: 'ข้อมูลการพ่นยา' });
      await popup.getByLabel('จำนวนชนิดน้ำยา').selectOption('5');
      assert.equal(await popup.getByLabel('ชื่อยา', { exact: true }).count(), 5);
      assert(await popup.evaluate(el => el.scrollWidth <= el.clientWidth));
      await page.keyboard.press('Escape');
      await popup.waitFor({ state: 'hidden' });
      assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden');
      await openMenu(page);
      if (size.width < 768) {
        assert.equal(await page.evaluate(() => document.body.style.overflow), 'hidden');
        await page.keyboard.press('Shift+Tab');
        assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'ประวัติการทำงาน');
        await page.getByRole('button', { name: 'ปิดเมนูด้านหลัง' }).click({ position: { x: size.width - 10, y: size.height / 2 } });
        await openMenu(page);
        await page.keyboard.press('Escape');
        await openMenu(page);
      } else {
        assert.equal(Math.round((await sidebar.boundingBox()).width), 248);
        await verifyLayout(page, `Dashboard expanded sidebar ${size.width}`);
      }
      await sidebar.getByRole('link', { name: 'หน้าหลัก' }).click();
      await page.getByRole('heading', { name: 'ตำแหน่งเรือปัจจุบัน', exact: true }).waitFor();
      assert.equal(await page.getByRole('heading', { name: 'สถานะระบบ', exact: true }).count(), 1, 'Home retains the original system status');
      assert.equal(await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).count(), 0, 'Home only monitors the boat');
      assert.equal(await page.locator('.map-view').count(), 1, 'Home has one location map');
      await verifyLayout(page, `Home ${size.width}`);
      assert.equal(await page.locator('.navbar.open').count(), 0, 'Choosing the current page collapses navigation');
      await openMenu(page);
      await sidebar.getByRole('link', { name: 'ประวัติการทำงาน' }).click();
      await page.getByRole('heading', { level: 1, name: 'ประวัติการทำงาน' }).waitFor();
      assert.equal(await page.locator('.navbar.open').count(), 0);
      assert.equal(await page.evaluate(() => window.scrollY), 0);
      const history = await verifyLayout(page, `History ${size.width}`);
      assert.equal(await page.locator('.history-summary .history-card').count(), 4);
      const summaryLayout = await page.locator('.history-summary').evaluate(el => {
        const cards = [...el.children].map(card => card.getBoundingClientRect());
        const filter = document.querySelector('.history-filter').getBoundingClientRect();
        return { firstRow: cards.filter(card => Math.abs(card.top - cards[0].top) < 1).length, beforeFilter: cards.every(card => card.bottom <= filter.top) };
      });
      assert(summaryLayout.beforeFilter, 'Outcome summaries appear before filters');
      assert.equal(summaryLayout.firstRow, size.width >= 1280 ? 4 : size.width >= 360 ? 2 : 1);
      assert.equal(await page.getByRole('searchbox').count(), 0);
      await page.getByLabel('สถานะภารกิจ', { exact: true }).selectOption('EMERGENCY_STOP');
      await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
      await page.getByText('พบ 3 รายการ', { exact: true }).waitFor();
      assert((await page.locator('.metric-unsuccessful').innerText()).includes('3'));
      assert((await page.locator('.metric-rate').innerText()).includes('0.0%'));
      await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
      await page.getByText('พบ 24 รายการ', { exact: true }).waitFor();
      const tabs = page.getByRole('tablist', { name: 'สถานะรายการประวัติภารกิจ' });
      assert.equal(await tabs.getByRole('tab').count(), 4);
      await tabs.getByRole('tab', { name: 'สำเร็จ (17)', exact: true }).click();
      await page.getByText('แสดง 1–10 จากทั้งหมด 17 ภารกิจ', { exact: true }).waitFor();
      assert((await page.locator('.metric-missions').innerText()).includes('24'), 'Tabs do not change dashboard summaries');
      await page.getByRole('navigation', { name: 'เปลี่ยนหน้าประวัติ' }).getByRole('button', { name: 'ถัดไป', exact: true }).click();
      await page.getByText('แสดง 11–17 จากทั้งหมด 17 ภารกิจ', { exact: true }).waitFor();
      await tabs.getByRole('tab', { name: 'หยุดก่อนจบ (4)', exact: true }).click();
      await page.getByText('แสดง 1–4 จากทั้งหมด 4 ภารกิจ', { exact: true }).waitFor();
      await tabs.getByRole('tab', { name: 'หยุดฉุกเฉิน (3)', exact: true }).click();
      await page.getByText('พบ 3 รายการ', { exact: true }).waitFor();
      await verifyLayout(page, `History status tabs ${size.width}`);
      await tabs.getByRole('tab', { name: 'ทั้งหมด (24)', exact: true }).click();
      assert.equal(await page.locator('.history-table tbody > tr').count(), 10);
      const footer = page.locator('.history-table-footer');
      const pagination = page.getByRole('navigation', { name: 'เปลี่ยนหน้าประวัติ' });
      assert(await pagination.getByRole('button', { name: 'ก่อนหน้า', exact: true }).isDisabled());
      const footerMetrics = await page.evaluate(() => {
        const container = document.querySelector('.history-list');
        const footer = document.querySelector('.history-table-footer');
        const summary = footer.querySelector('.history-page-range');
        const pagination = footer.querySelector('nav');
        const rect = el => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; };
        return { contained: container.contains(footer), border: getComputedStyle(container).borderTopWidth,
          container: rect(container), footer: rect(footer), summary: rect(summary), pagination: rect(pagination),
          paginationOverflow: pagination.scrollWidth > pagination.clientWidth };
      });
      assert(footerMetrics.contained && footerMetrics.border !== '0px', 'One bordered container including footer');
      assert(footerMetrics.footer.bottom <= footerMetrics.container.bottom + 1);
      assert(!footerMetrics.paginationOverflow, 'Pagination does not overflow');
      if (size.width >= 768) {
        assert(footerMetrics.summary.right <= footerMetrics.pagination.left, 'Summary left, pagination right');
        assert(footerMetrics.summary.top < footerMetrics.pagination.bottom && footerMetrics.pagination.top < footerMetrics.summary.bottom, 'Footer stays one row');
        assert.equal(await pagination.getByRole('button', { name: 'หน้าที่ 1' }).getAttribute('aria-current'), 'page');
      } else {
        assert(footerMetrics.summary.bottom <= footerMetrics.pagination.top, 'Mobile footer uses two rows');
        assert(await footer.getByText('หน้า 1 / 3', { exact: true }).isVisible());
        assert.equal(await pagination.getByRole('button').count(), 2, 'Mobile shows only arrows and page summary');
      }
      await page.evaluate(() => window.scrollTo(0, 400));
      assert.equal(await page.locator('.page-header').evaluate(el => Math.round(el.getBoundingClientRect().top)), 0);
      await chooseCalendarDate(page, 'วันที่เริ่มต้น', '2026-11-01');
      await chooseCalendarDate(page, 'วันที่สิ้นสุด', '2026-11-06');
      await page.getByRole('button', { name: 'วันที่สิ้นสุด', exact: true }).click();
      const rangeCalendar = page.getByRole('dialog', { name: 'ปฏิทิน วันที่สิ้นสุด', exact: true });
      assert.equal(await rangeCalendar.locator('[data-date="2026-11-01"]').getAttribute('aria-pressed'), 'false');
      assert.equal(await rangeCalendar.locator('[data-date="2026-11-06"]').getAttribute('aria-pressed'), 'true');
      await page.waitForFunction(() => {
        const el = document.querySelector('.date-calendar [data-date="2026-11-06"]');
        return el && getComputedStyle(el).color === 'rgb(255, 255, 255)' && getComputedStyle(el, '::before').backgroundColor === 'rgb(17, 17, 17)';
      });
      const selectedColors = await rangeCalendar.locator('[data-date="2026-11-06"]').evaluate(el => ({ text: getComputedStyle(el).color, background: getComputedStyle(el, '::before').backgroundColor }));
      assert.equal(selectedColors.text, 'rgb(255, 255, 255)');
      assert.equal(selectedColors.background, 'rgb(17, 17, 17)');
      await rangeCalendar.getByRole('button', { name: 'เลือกปี พ.ศ.', exact: true }).click();
      assert.equal(await rangeCalendar.locator('.calendar-options-panel').getByRole('button', { name: 'ปีถัดไป', exact: true }).count(), 1, 'Year navigation stays inside the year panel');
      assert.equal(await rangeCalendar.locator('.calendar-options-title').count(), 0, 'No year-range heading');
      await rangeCalendar.getByRole('button', { name: '2568', exact: true }).click();
      assert(await rangeCalendar.locator('[data-date="2025-11-06"]').isDisabled());
      await rangeCalendar.getByRole('button', { name: 'เลือกปี พ.ศ.', exact: true }).click();
      await rangeCalendar.getByRole('button', { name: '2569', exact: true }).click();
      await rangeCalendar.getByRole('button', { name: 'เลือกเดือน', exact: true }).click();
      assert.equal(await rangeCalendar.locator('select').count(), 0, 'No native month/year dropdown');
      const optionBounds = await rangeCalendar.locator('.calendar-options-panel').boundingBox();
      assert(optionBounds.x >= 15 && optionBounds.x + optionBounds.width <= size.width - 15, 'Rounded options fit the screen');
      await rangeCalendar.getByRole('button', { name: 'ตุลาคม', exact: true }).click();
      assert.equal(await rangeCalendar.locator('.calendar-days').getAttribute('data-month'), '9');
      await rangeCalendar.getByRole('button', { name: 'เลือกเดือน', exact: true }).click();
      await rangeCalendar.getByRole('button', { name: 'พฤศจิกายน', exact: true }).click();
      await rangeCalendar.getByRole('button', { name: 'เดือนก่อนหน้า', exact: true }).click();
      assert(await rangeCalendar.locator('[data-date="2026-10-31"]').isDisabled(), 'End date cannot precede start');
      await page.keyboard.press('Escape');
      assert.equal(await page.getByRole('dialog').count(), 0);
      assert.equal(await page.locator('.history-table tbody > tr').count(), 10, 'Calendar confirmation does not submit the History filter');
      if (size.width === 1920) {
        await page.getByRole('button', { name: 'วันที่สิ้นสุด', exact: true }).click();
        await sidebar.locator('.navbar-brand').hover({ position: { x: 22, y: 26 } });
        await page.waitForFunction(() => Math.round(document.querySelector('.navbar').getBoundingClientRect().width) === 248);
        const anchor = await page.getByRole('button', { name: 'วันที่สิ้นสุด', exact: true }).boundingBox();
        const popupPosition = await page.getByRole('dialog', { name: 'ปฏิทิน วันที่สิ้นสุด', exact: true }).boundingBox();
        assert(Math.abs(anchor.x - popupPosition.x) < 2, 'Calendar follows its field when the sidebar expands');
        await page.mouse.move(size.width - 30, size.height - 30);
        await page.waitForFunction(() => Math.round(document.querySelector('.navbar').getBoundingClientRect().width) === 76);

        await page.keyboard.press('Escape');
      }
      await page.evaluate(() => {
        window.scrollTo(0, 0);
        const field = document.querySelector('.date-picker-field');
        const filter = document.querySelector('.history-filter');
        filter.style.marginTop = `${Math.max(0, innerHeight - 90 - field.getBoundingClientRect().top)}px`;
        window.scrollTo(0, window.scrollY + field.getBoundingClientRect().top - (innerHeight - 90));
      });
      await page.getByRole('button', { name: 'วันที่เริ่มต้น', exact: true }).click();
      const flipped = page.getByRole('dialog', { name: 'ปฏิทิน วันที่เริ่มต้น', exact: true });
      assert.equal(await flipped.getAttribute('data-placement'), 'above', 'Calendar opens upward near viewport bottom');
      const flippedBounds = await flipped.boundingBox();
      assert(flippedBounds.y >= 15 && flippedBounds.y + flippedBounds.height <= size.height - 15);
      await page.keyboard.press('Escape');
      await page.evaluate(() => { document.querySelector('.history-filter').style.marginTop = ''; window.scrollTo(0, 0); });
      await pagination.getByRole('button', { name: 'ถัดไป', exact: true }).click();
      await footer.getByText('แสดง 11–20 จากทั้งหมด 24 ภารกิจ', { exact: true }).waitFor();
      await pagination.getByRole('button', { name: 'ถัดไป', exact: true }).click();
      assert.equal(await page.locator('.history-table tbody > tr').count(), 4);
      assert(await pagination.getByRole('button', { name: 'ถัดไป', exact: true }).isDisabled());
      await footer.getByText('แสดง 21–24 จากทั้งหมด 24 ภารกิจ', { exact: true }).waitFor();
      await chooseCalendarDate(page, 'วันที่เริ่มต้น', '2026-11-03');
      await chooseCalendarDate(page, 'วันที่สิ้นสุด', '2026-11-03');
      await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
      await page.getByText('พบ 2 รายการ', { exact: true }).waitFor();
      await tabs.getByRole('tab', { name: 'หยุดฉุกเฉิน (0)', exact: true }).click();
      await page.getByText('ไม่พบภารกิจหยุดฉุกเฉินในช่วงวันที่เลือก', { exact: true }).waitFor();
      await page.getByText('แสดง 0–0 จากทั้งหมด 0 ภารกิจ', { exact: true }).waitFor();
      await tabs.getByRole('tab', { name: 'หยุดฉุกเฉิน (0)', exact: true }).press('Home');
      assert.equal(await tabs.getByRole('tab', { name: 'ทั้งหมด (2)', exact: true }).getAttribute('aria-selected'), 'true');
      await footer.getByText('แสดง 1–2 จากทั้งหมด 2 ภารกิจ', { exact: true }).waitFor();
      await page.getByRole('button', { name: 'ดูรายละเอียด DEMO-023', exact: true }).click();
      await page.getByText('ไม่ได้ใช้น้ำยาในภารกิจนี้', { exact: true }).waitFor();
      await verifyLayout(page, `History details ${size.width}`);
      await page.getByLabel('สถานะภารกิจ', { exact: true }).selectOption('STOPPED');
      await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
      await page.getByText('พบ 1 รายการ', { exact: true }).waitFor();
      await chooseCalendarDate(page, 'วันที่เริ่มต้น', '2026-01-01');
      await chooseCalendarDate(page, 'วันที่สิ้นสุด', '2026-01-31');
      await page.getByRole('button', { name: 'ค้นหา', exact: true }).click();
      await footer.getByText('แสดง 0–0 จากทั้งหมด 0 ภารกิจ', { exact: true }).waitFor();
      assert(await pagination.getByRole('button', { name: 'ก่อนหน้า', exact: true }).isDisabled());
      assert(await pagination.getByRole('button', { name: 'ถัดไป', exact: true }).isDisabled());
      await verifyLayout(page, `History empty ${size.width}`);
      await page.getByRole('button', { name: 'ล้างตัวกรอง', exact: true }).click();
      await page.getByText('พบ 24 รายการ', { exact: true }).waitFor();
      if (fixtureMap) {
        await page.clock.install();
        await openMenu(page);
        await sidebar.getByRole('link', { name: 'ภารกิจ / แผนที่', exact: true }).click();
        await page.getByRole('button', { name: 'เริ่มสำรวจจำลอง', exact: true }).click();
        await page.clock.runFor(1600);
        assert.equal(await page.getByRole('img', { name: 'ตำแหน่งเรือปัจจุบัน', exact: true }).count(), 1);
        await verifyLayout(page, `Teach recording ${size.width}`);
        await openMenu(page);
        await sidebar.getByRole('link', { name: 'หน้าหลัก', exact: true }).click();
        await page.getByText(/ตำแหน่งจำลอง · ดูเส้นทาง/).waitFor();
        assert.equal(await page.locator('.mission-simulation').count(), 0, 'Home has no Teach controls');
        assert.equal(await page.getByRole('img', { name: 'จุดเริ่มต้น', exact: true }).count(), 0, 'Home shows position only');
        await verifyLayout(page, `Home simulated position ${size.width}`);
        await page.getByRole('link', { name: 'ไปหน้าภารกิจ / แผนที่ →', exact: true }).click();
        await page.clock.runFor(26000);
        await page.getByRole('button', { name: 'อนุมัติและบันทึกเส้นทางจำลอง', exact: true }).waitFor();
        await verifyLayout(page, `Teach review ${size.width}`);
        await page.getByRole('button', { name: 'อนุมัติและบันทึกเส้นทางจำลอง', exact: true }).click();
        const savedRoute = await page.evaluate(() => localStorage.getItem('boat.simulation.route.v1'));
        assert.equal(JSON.parse(savedRoute).points.length, 31);
        assert(Math.abs(JSON.parse(savedRoute).points[0].lat - 13.9) < .000001, 'New Teach starts near device latitude');
        assert(Math.abs(JSON.parse(savedRoute).points[0].lng - 100.6) < .000001, 'New Teach starts near device longitude');
        await page.reload({ waitUntil: 'domcontentloaded' });
        await page.getByRole('img', { name: 'จุดสิ้นสุด', exact: true }).waitFor();
        assert.equal(await page.evaluate(() => localStorage.getItem('boat.simulation.route.v1')), savedRoute, 'Approved route survives reload');
        await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).click();
        await page.getByRole('button', { name: 'ยืนยันเริ่มภารกิจ', exact: true }).click();
        await page.clock.runFor(2400);
        await verifyLayout(page, `Repeat running ${size.width}`);
        await page.getByRole('button', { name: 'หยุดฉุกเฉิน', exact: true }).click();
        assert(await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).isDisabled());
        await page.clock.runFor(4000);
        assert(await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).isDisabled(), 'Emergency cannot auto resume');
        await page.getByRole('button', { name: 'ยืนยันรีเซ็ตหลังหยุดฉุกเฉิน', exact: true }).click();
        await page.getByRole('button', { name: 'เริ่มภารกิจ', exact: true }).click();
        await page.getByRole('button', { name: 'ยืนยันเริ่มภารกิจ', exact: true }).click();
        await page.clock.runFor(26000);
        await page.getByText('จำลองสำเร็จ', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => localStorage.getItem('boat.simulation.route.v1')), savedRoute, 'Repeat and emergency preserve the master route');
        const latest = await page.evaluate(() => JSON.parse(localStorage.getItem('boat.simulation.missions.v1'))[0]);
        assert.equal(latest.actual_track.length, 31);
        assert.equal(latest.status, 'COMPLETED');
        await openMenu(page);
        await sidebar.getByRole('link', { name: 'ประวัติการทำงาน', exact: true }).click();
        await page.getByText('พบ 26 รายการ', { exact: true }).waitFor();
        await page.getByRole('button', { name: `ดูรายละเอียด ${latest.mission_id}`, exact: true }).click();
        await page.getByRole('heading', { name: 'ผลการทำงาน', exact: true }).waitFor();
        assert.equal(await page.locator('.map-view').count(), 0, 'History details do not render a map');
        await verifyLayout(page, `History simulation route ${size.width}`);
      }
      if (size.width >= 768) {
        await page.evaluate(() => window.scrollTo(0, 0));
        await openMenu(page);
        await verifyLayout(page, `History expanded sidebar ${size.width}`);
        await openMenu(page);
      }
      await page.evaluate(() => window.scrollTo(0, 0));
      await openMenu(page);
      await page.setViewportSize({ width: size.width >= 768 ? 767 : 768, height: size.height });
      await page.waitForTimeout(350);
      assert.equal(await page.locator('.navbar.open').count(), 0);
      assert.equal(await page.locator('.navigation-backdrop').count(), 0);
      assert.notEqual(await page.evaluate(() => document.body.style.overflow), 'hidden');
      await verifyLayout(page, `After resize ${size.width}`);
      assert.deepEqual(errors, [], `Browser runtime errors at ${size.width}`);
      results.push({ ...size, dashboard, history, footer: footerMetrics, pagination: true, popup: true, navigation: true });
      console.log(`PASS ${size.width}x${size.height}: separate Home/Mission/History, single map per page, footer, 10/10/4, filters, details, navigation`);
      await page.close();
    }
    console.log(JSON.stringify({ mapMode: fixtureMap ? 'layout-fixture-only' : 'live-provider', results }, null, 2));
  } finally {
    if (browser) await browser.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
