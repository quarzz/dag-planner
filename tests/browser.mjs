import { chromium, webkit } from 'playwright-core'
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { parse } from 'yaml'

// Serve the production build on loopback. A fresh browser context keeps this
// test separate from the user's project, including the storage reset below.
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
async function run(engine) {
  console.log('Testing ' + engine.name())
  const failures = []
  let browser
  try {
    browser = await engine.launch(engine === chromium ? { channel: 'chrome' } : {})
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } })
    await page.clock.setFixedTime(new Date(2026, 11, 19, 12))
    page.setDefaultTimeout(7500)
    page.on('pageerror', (e) => {
      console.error(e.message)
      failures.push(e)
    })
    const button = (name) => page.getByRole('button', { name, exact: true })
    const card = (id) => page.locator('.react-flow__node[data-id="' + id + '"]')
    const row = (id) => page.locator('[data-row="' + id + '"]')
    await page.goto(server.resolvedUrls.local[0], { waitUntil: 'networkidle' })

    const graph = await page.locator('.graph').boundingBox()
    const first = await card('combinatorics').boundingBox()
    await page.mouse.move(graph.x + graph.width / 2, graph.y + graph.height / 2)
    await page.mouse.wheel(8000, 8000)
    await page.waitForTimeout(300)
    const last = await card('paper').boundingBox()
    assert.ok(last.y >= graph.y && last.y + last.height <= graph.y + graph.height)
    assert.ok(Math.abs((await card('combinatorics').boundingBox()).x - first.x) < 1)
    await page.mouse.wheel(-8000, -8000)
    await page.waitForTimeout(300)
    const back = await card('combinatorics').boundingBox()
    assert.ok(Math.abs(back.x - first.x) < 1 && Math.abs(back.y - first.y) < 1)
    console.log('bounded scrolling ok')

    const details = page.getByLabel('Task details')
    for (const id of ['combinatorics', 'review']) {
      const box = await card(id).boundingBox()
      const x = box.x + box.width / 2
      const y = box.y + box.height / 2
      await page.mouse.click(x, y)
      await details.waitFor()
      await page.waitForFunction(
        ({ id, x, y }) =>
          document.elementFromPoint(x, y)?.closest('.react-flow__node')?.getAttribute('data-id') === id,
        { id, x, y },
      )
      await page.mouse.click(x, y)
      await details.waitFor({ state: 'hidden' })
      await page.waitForFunction((w) => document.querySelector('.graph').clientWidth === w, graph.width)
    }
    await row('lp').locator('.task-name').click()
    await details.waitFor()
    await row('lp').locator('.task-name').click()
    await details.waitFor({ state: 'hidden' })
    console.log('details toggle ok')

    const summary = page.locator('.summary')
    assert.match(await summary.innerText(), /Jun 28, 2027/)
    await row('lp').locator('.check').click()
    assert.match(await summary.innerText(), /Jul 6, 2027/)
    assert.match(await row('algebra').innerText(), /Jan 7, 2027/)
    await button('Undo (⌘Z)').click()
    assert.match(await summary.innerText(), /Jun 28, 2027/)
    await button('Redo (⇧⌘Z)').click()
    assert.match(await summary.innerText(), /Jul 6, 2027/)
    await button('Undo (⌘Z)').click()
    await card('algebra').click()

    const get = () => page.evaluate(() => JSON.parse(localStorage.getItem('dag-planner.v1')))
    const close = () => button('Close details').click()
    const check = page.getByRole('checkbox', { name: 'Checklist item 3' })
    await check.check()
    assert.equal(await card('algebra').locator('.progress').innerText(), '3/6')
    assert.match((await get()).text, /\[x\] Read Chapter 3/)
    await button('Markdown').click()
    await page.getByLabel('Markdown description').fill('# Тест\n\n- [ ] описать\n\n```\nabc\n```')
    await button('Preview').click()
    await page.getByRole('checkbox', { name: 'Checklist item 1' }).check()
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal(await card('algebra').locator('.progress').innerText(), '1/1')
    assert.match(await card('algebra').locator('.task-card').getAttribute('class'), /\bready\b/)
    assert.match(await card('rings').locator('.task-card').getAttribute('class'), /\bblocked\b/)
    assert.match(await row('rings').getAttribute('class'), /\bblocked\b/)
    const categoryBackground = await card('algebra')
      .locator('.task-card')
      .evaluate((el) => getComputedStyle(el).backgroundColor)
    await card('algebra').locator('.check').click()
    assert.equal(await card('algebra').locator('.check').getAttribute('aria-checked'), 'true')
    assert.match(await card('algebra').locator('.task-card').getAttribute('class'), /\bdone\b/)
    assert.equal(
      await card('algebra')
        .locator('.task-card')
        .evaluate((el) => getComputedStyle(el).backgroundColor),
      categoryBackground,
    )
    assert.match(await card('rings').locator('.task-card').getAttribute('class'), /\bready\b/)
    assert.match(await row('rings').getAttribute('class'), /\bready\b/)
    await card('algebra').locator('.check').click()
    assert.match(await card('rings').locator('.task-card').getAttribute('class'), /\bblocked\b/)
    await card('rings').locator('.check').click()
    assert.match(await page.getByRole('alert').innerText(), /Complete Abstract Algebra/)
    await page.getByRole('button', { name: 'Dismiss' }).click()
    console.log('checks ok')
    await button('Saturday').click()
    assert.match((await get()).text, /fri, sat/)
    await page.keyboard.press('ControlOrMeta+z')
    assert.doesNotMatch((await get()).text, /fri, sat/)
    await page.keyboard.press('ControlOrMeta+Shift+z')
    assert.match((await get()).text, /fri, sat/)
    await button('Project settings').click()
    await button('Today').click()
    await button('Save changes').click()
    const replanned = parse((await get()).text)
    assert.equal(replanned.start, '2026-12-19')
    assert.equal(replanned.tasks.lp.completed, '2026-12-18')
    assert.equal(replanned.replan, undefined)
    console.log('calendar ok')
    const dragBetween = async (a, b) => {
      await b.scrollIntoViewIfNeeded()
      await a.scrollIntoViewIfNeeded()
      const from = await a.boundingBox(),
        to = await b.boundingBox()
      await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
      await page.mouse.down()
      await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 14 })
      await page.waitForTimeout(170)
      await page.mouse.up()
      await page.waitForTimeout(150)
    }
    await button('Hide completed (2)').click()
    await dragBetween(row('algebra').locator('.grip'), row('review').locator('.grip'))
    assert.deepEqual(parse((await get()).text).order.slice(0, 4), [
      'combinatorics',
      'lp',
      'review',
      'algebra',
    ])
    await page.getByTitle('Reset to default order').click()
    assert.doesNotMatch((await get()).text, /order:/)
    await dragBetween(page.getByRole('separator'), page.locator('.graph'))
    await dragBetween(row('algebra').locator('.grip'), row('rings').locator('.grip'))
    assert.doesNotMatch((await get()).text, /order:/)
    assert.match(await page.getByRole('alert').innerText(), /must follow/)
    await button('Dismiss').click()
    await button('Collapse execution order').click()
    console.log('drag ok')
    await card('lp').hover()
    await dragBetween(
      card('lp').locator('.source.react-flow__handle'),
      card('counting').locator('.target.react-flow__handle'),
    )
    assert.match((await get()).text, /after: \[combinatorics, lp\]/)
    await page
      .locator('.react-flow__edge[data-id="lp>counting"] .react-flow__edge-interaction')
      .click({ force: true })
    await button('Remove dependency').click()
    assert.doesNotMatch((await get()).text, /after: \[combinatorics, lp\]/)
    console.log('edges ok')
    await card('review').dblclick()
    await page.getByLabel('Duration (days)').fill('9')
    await page.getByRole('spinbutton', { name: /^Layer/ }).fill('2')
    await button('Save changes').click()
    await close()
    assert.match((await get()).text, /Literature Review\s+days: 9/)
    assert.equal(parse((await get()).text).tasks.review.layer, 2)
    const proofPosition = () =>
      card('examples').evaluate((el) => new DOMMatrix(getComputedStyle(el).transform).m42)
    const originalProofY = await proofPosition()
    await card('questions').dblclick()
    const derivedLayer = page.getByRole('spinbutton', { name: /^Layer/ })
    assert.equal(await derivedLayer.inputValue(), '')
    assert.equal(await derivedLayer.getAttribute('placeholder'), '3')
    assert.equal(await derivedLayer.isEditable(), true)
    await derivedLayer.fill('4')
    await button('Save changes').click()
    await close()
    assert.equal(parse((await get()).text).tasks.questions.layer, 4)
    assert.equal(await proofPosition(), originalProofY + 152)
    await card('questions').hover()
    await button('Move Research Questions up one layer').click()
    assert.equal(parse((await get()).text).tasks.questions.layer, undefined)
    assert.equal(await proofPosition(), originalProofY)
    await card('questions').hover()
    assert.equal(await button('Move Research Questions up one layer').isDisabled(), true)
    await button('Move Research Questions down one layer').click()
    assert.equal(parse((await get()).text).tasks.questions.layer, 4)
    await card('questions').hover()
    await button('Reset Research Questions to automatic layer').click()
    assert.equal(parse((await get()).text).tasks.questions.layer, undefined)
    assert.equal(await proofPosition(), originalProofY)
    console.log('starting layers ok')
    await button('Add task').click()
    await page.getByLabel('Title', { exact: true }).fill('Препринт')
    await page.getByRole('dialog').getByRole('button', { name: 'Add task' }).click()
    await button('Delete task').last().click()
    await button('Delete and remove dependencies').click()
    assert.doesNotMatch((await get()).text, /Препринт/)
    console.log('editing ok')
    await button('Split').click()

    const cm = page.locator('.cm-content')
    await cm.click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText('invalid: [')
    await page.waitForTimeout(200)
    assert.equal((await get()).draft, 'invalid: [')
    page.on('dialog', (d) => d.accept())
    await page.reload({ waitUntil: 'networkidle' })
    assert.equal((await cm.innerText()).trim(), 'invalid: [')
    await button('Discard draft').click()
    assert.equal((await get()).draft, undefined)
    await cm.click()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.insertText(
      'version: 1\nname: Demo\nstart: 2027-01-02\nworkdays: [mon]\ntasks: {a: {title: Test, days: 1}}',
    )
    await button('Graph').click()
    await card('a').waitFor()
    const down = page.waitForEvent('download')
    await page.keyboard.press('ControlOrMeta+s')
    const file = await (await down).path()
    await page.evaluate(() => localStorage.clear())
    await page.reload({ waitUntil: 'networkidle' })
    await page.locator('input[type=file]').setInputFiles(file)
    await card('a').waitFor()
    await page.getByTitle('Project menu').click()
    await button('New project').click()
    await button('Add first task').waitFor()
    console.log('source and files ok')

    assert.deepEqual(failures, [])
  } finally {
    await browser?.close()
  }
}
try {
  for (const engine of [chromium, webkit]) {
    try {
      await run(engine)
    } catch (e) {
      console.error(engine.name(), e)
      process.exitCode = 1
    }
  }
} finally {
  await server.close()
}
