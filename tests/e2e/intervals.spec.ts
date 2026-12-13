/**
 * M2 acceptance (PLAN §9): complete an interval session in See (read), Hear and Play modes, with the
 * (fake) MIDI keyboard for Play, and see each one scheduled for review.
 */
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';

const DRILL = '/drills/intervals.seconds-thirds';
const QUESTIONS = 3;

async function finish(page: Page) {
  await expect(page.getByTestId('next-review')).toContainText('Next review:');
  await expect(page.getByText(`/ ${QUESTIONS} correct`)).toBeVisible();
}

async function next(page: Page, i: number) {
  await page.getByRole('button', { name: i === QUESTIONS - 1 ? 'Finish' : 'Next' }).click();
}

test('read and hear: answer with the buttons', async ({ page }) => {
  for (const mode of ['read', 'hear']) {
    await page.goto(`${DRILL}?mode=${mode}&questions=${QUESTIONS}`);
    await page.getByRole('button', { name: 'Start' }).click();
    for (let i = 0; i < QUESTIONS; i++) {
      await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
      await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
      await next(page, i);
    }
    await finish(page);
  }
});

test('play: answer on the MIDI keyboard', async ({ page, midi }) => {
  await page.goto(`${DRILL}?mode=play&questions=${QUESTIONS}`);
  await expect(page.getByRole('link', { name: '● MIDI: 1 device' })).toBeVisible();
  await page.getByRole('button', { name: 'Start' }).click();
  for (let i = 0; i < QUESTIONS; i++) {
    await expect(page.getByText(/Waiting for 2 notes/)).toBeVisible();
    await midi.chord([60, 64]);
    await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
    await next(page, i);
  }
  await finish(page);
});

test('write: enter the note on the staff with the computer keyboard', async ({ page }) => {
  await page.goto(`${DRILL}?mode=write&questions=1`);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('group', { name: 'Your answer' }).focus();
  await page.keyboard.press('g');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('region', { name: 'Feedback' })).toBeVisible();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByTestId('next-review')).toBeVisible();
});

test('progress survives a reload and shows on the Drills page', async ({ page }) => {
  await page.goto(`${DRILL}?mode=read&questions=1`);
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('group', { name: 'Answers' }).getByRole('button').first().click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByTestId('next-review')).toBeVisible();
  await page.goto('/drills');
  const card = page.getByRole('article').filter({ hasText: 'Seconds and thirds' });
  await expect(card.getByText('Read: 1 of 3 tiers started')).toBeVisible();
  await page.goto('/');
  await expect(page.getByTestId('due-count')).toContainText('Next review');
});
