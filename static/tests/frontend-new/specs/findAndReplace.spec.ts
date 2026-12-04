import {expect, test} from '@playwright/test';
import {
  clearPadContent,
  getPadBody,
  goToNewPad,
  writeToPad,
} from 'ep_etherpad-lite/tests/frontend-new/helper/padHelper';

// Answers the two prompts Find and Replace asks, in order.
const answerPrompts = (page, answers: string[]) => {
  const dialogs: string[] = [];
  page.on('dialog', async (d) => {
    dialogs.push(`${d.type()}:${d.message()}`);
    if (d.type() === 'prompt') await d.accept(answers.shift());
    else await d.dismiss();
  });
  return dialogs;
};

const runFindAndReplace = async (page) => {
  await page.locator('.dropdown-menu > li', {hasText: 'Edit'}).first().hover();
  await expect(page.locator('#findAndReplace')).toBeVisible();
  await page.locator('#findAndReplace').click();
};

test.describe('ep_copy_paste_select_all Find and Replace', () => {
  test.beforeEach(async ({page}) => {
    await goToNewPad(page);
    await clearPadContent(page);
  });

  test('replaces matching text', async ({page}) => {
    await writeToPad(page, 'one two one');
    const padBody = await getPadBody(page);
    await expect.poll(() => padBody.innerText()).toBe('one two one');

    answerPrompts(page, ['one', 'three']);
    await runFindAndReplace(page);

    await expect.poll(() => padBody.innerText()).toBe('three two three');
  });

  test('keeps bold formatting on the replaced text', async ({page}) => {
    await writeToPad(page, 'one two');
    const padBody = await getPadBody(page);
    await expect.poll(() => padBody.innerText()).toBe('one two');
    await padBody.locator('div').first().dblclick();
    await page.keyboard.press('Control+A');
    await page.keyboard.press('Control+B');
    await expect(padBody.locator('b').first()).toBeVisible();

    answerPrompts(page, ['one', 'three']);
    await runFindAndReplace(page);

    await expect.poll(() => padBody.innerText()).toBe('three two');
    await expect(padBody.locator('b', {hasText: 'three'})).toHaveCount(1);
  });

  test('treats pad text as text, not HTML', async ({page}) => {
    // Another author's line containing markup must not be parsed as HTML
    // when the line is rewritten: that ran the onerror handler.
    const payload = 'foo <img src=x onerror="window.__cpsaFlag=1">';
    await writeToPad(page, payload);
    const padBody = await getPadBody(page);
    await expect.poll(() => padBody.innerText()).toBe(payload);

    const dialogs = answerPrompts(page, ['foo', 'bar']);
    await runFindAndReplace(page);

    const expected = 'bar <img src=x onerror="window.__cpsaFlag=1">';
    await expect.poll(() => padBody.innerText()).toBe(expected);
    await expect(padBody.locator('img')).toHaveCount(0);
    await page.waitForTimeout(500);
    const fired = await page.evaluate(() => {
      const outer = document.querySelector('iframe[name="ace_outer"]') as HTMLIFrameElement;
      const inner = outer.contentWindow!.document
          .querySelector('iframe[name="ace_inner"]') as HTMLIFrameElement;
      return (window as any).__cpsaFlag || (outer.contentWindow as any).__cpsaFlag ||
          (inner.contentWindow as any).__cpsaFlag || null;
    });
    expect(fired).toBeNull();
    expect(dialogs.filter((d) => d.startsWith('alert'))).toEqual([]);
  });

  test('inserts the replacement as text', async ({page}) => {
    await writeToPad(page, 'foo');
    const padBody = await getPadBody(page);
    await expect.poll(() => padBody.innerText()).toBe('foo');

    answerPrompts(page, ['foo', '<b>bar</b>']);
    await runFindAndReplace(page);

    await expect.poll(() => padBody.innerText()).toBe('<b>bar</b>');
    await expect(padBody.locator('b')).toHaveCount(0);
  });
});
