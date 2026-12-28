import test from 'node:test';
import assert from 'node:assert/strict';
import { QUICK_PROMPTS, getAssistantResponse } from './aiAssistantKnowledge.js';

test('getAssistantResponse explains how to sell with explicit /sell path and steps', () => {
  const res = getAssistantResponse('how to sell product path to sell');
  assert.equal(res.title, 'How to Sell on Bylot');
  assert.ok(res.steps.some((s) => s.includes('/sell')));
  assert.ok(res.actions.some((a) => a.to === '/sell'));
});

test('getAssistantResponse explains how to buy, security rules, untouched food, and feedback', () => {
  const buy = getAssistantResponse('how to buy discounted items');
  assert.equal(buy.title, 'How to Buy Deals on Bylot');
  assert.ok(buy.actions.some((a) => a.to === '/browse'));

  const sec = getAssistantResponse('how to use web app in a secure way and report fraud');
  assert.equal(sec.title, 'Security & Safe Usage Guidelines');
  assert.ok(sec.steps.some((s) => /HttpOnly/i.test(s)));

  const untouched = getAssistantResponse('tell me about untouched food unbeatable price');
  assert.equal(untouched.title, 'Untouched Food — Unbeatable Price');
  assert.ok(untouched.actions.some((a) => a.to === '/category/untouched-food'));

  const fb = getAssistantResponse('report a bug or improvement for site');
  assert.equal(fb.title, 'Report a Problem or Suggest Improvements');
  assert.ok(fb.actions.some((a) => a.to === '/feedback'));
});

test('QUICK_PROMPTS cover core user workflows cleanly', () => {
  assert.ok(Array.isArray(QUICK_PROMPTS) && QUICK_PROMPTS.length >= 5);
  for (const prompt of QUICK_PROMPTS) {
    const res = getAssistantResponse(prompt.query);
    assert.ok(res.title && res.text);
  }
});
