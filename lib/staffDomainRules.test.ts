import assert from 'node:assert/strict'
import { test } from 'node:test'
import { calculateDiscount, calculateManualDiscount, discountMatchesContext, selectPricingRule } from './staff/pricing.ts'
import type { StaffDiscount, StaffPriceRule } from './staff/types'

function discount(overrides: Partial<StaffDiscount> = {}): StaffDiscount {
  return {
    id: 'discount',
    code: null,
    name: 'Ten percent',
    game_id: null,
    price_rule_id: null,
    min_players: null,
    max_players: null,
    day_scope: 'all',
    time_start: null,
    time_end: null,
    ticket_type: 'all',
    min_order_total: 0,
    max_discount_amount: null,
    per_customer_limit: null,
    discount_type: 'percentage',
    value: 10,
    valid_from: '2026-01-01',
    valid_until: null,
    max_uses: null,
    used_count: 0,
    active: true,
    ...overrides,
  }
}

function price(overrides: Partial<StaffPriceRule> = {}): StaffPriceRule {
  return {
    id: 'default',
    rule_name: 'Default',
    game_id: null,
    day_type: 'weekday',
    time_start: null,
    time_end: null,
    price_per_player: 220000,
    price_per_arena_slot: null,
    valid_from: '2026-01-01',
    valid_until: null,
    active: true,
    ...overrides,
  }
}

test('staff pricing favors game-specific custom rules over general walk-in rules', () => {
  const rules = [price(), price({ id: 'game', game_id: 'laser-tag' }), price({ id: 'custom', game_id: 'laser-tag', day_type: 'custom' }), price({ id: 'disabled', game_id: 'laser-tag', day_type: 'custom', active: false })]
  assert.equal(selectPricingRule(rules, 'laser-tag', '2026-09-07', '16:00')?.id, 'custom')
  assert.equal(selectPricingRule(rules, 'other-game', '2026-09-07', '16:00')?.id, 'default')
  assert.equal(selectPricingRule(rules, 'other-game', '2025-09-07', '16:00'), null)
})

test('voucher context honors usage, spending, player count, game, date, and overnight time windows', () => {
  const voucher = discount({ game_id: 'laser-tag', min_players: 4, max_players: 8, time_start: '20:00', time_end: '02:00', min_order_total: 500000, max_uses: 5, used_count: 4 })
  const context = { date: '2026-09-07', time: '21:00', gameId: 'laser-tag', players: 4, priceRuleId: null, subtotal: 600000, ticketType: 'all' as const }
  assert.ok(discountMatchesContext(voucher, context))
  assert.ok(discountMatchesContext(voucher, { ...context, time: '01:00' }))
  for (const change of [{ time: '12:00' }, { players: 3 }, { gameId: 'other' }, { subtotal: 499999 }, { date: '2025-09-07' }]) assert.equal(discountMatchesContext(voucher, { ...context, ...change }), false)
  assert.equal(discountMatchesContext({ ...voucher, used_count: 5 }, context), false)
})

test('manual and voucher reductions never exceed either the rule cap or booking subtotal', () => {
  assert.equal(calculateDiscount(discount({ value: 50, max_discount_amount: 100000 }), 600000, 220000), 100000)
  assert.equal(calculateDiscount(discount({ discount_type: 'free_ticket' }), 100000, 220000), 100000)
  assert.equal(calculateManualDiscount('percentage', 200, 600000), 600000)
  assert.equal(calculateManualDiscount('fixed_amount', 900000, 600000), 600000)
})
