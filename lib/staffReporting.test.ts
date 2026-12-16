import { test } from 'node:test'
import assert from 'node:assert/strict'
import { addDays } from './staff/dates.ts'
import { buildDailySeries, buildStaffReport, mergeOrderPayments, orderPaidAmount, paymentMapFromRows, staffReportSnapshotFromRpc } from './staff/reporting.ts'
import type { StaffOrder, StaffOrderPayment } from './staff/types'
import { staffOrderExportRows } from './staff/reportExports.ts'
import { staffConsoleText } from './staff/copy.ts'
import { buildAccountantExportRows } from './staffAccountantExportRows.ts'

function order(overrides: Partial<StaffOrder> = {}): StaffOrder {
  return {
    id: 'order-1', order_number: 'LOCAL-1', customer_id: null, customer_name: null,
    customer_phone: null, customer_email: null, game_id: 'game-1', session_id: null,
    booking_date: '2026-09-05', booking_time: '17:00', players_count: 4, arena_id: 'arena-1',
    subtotal: 440000, discount_rule_id: null, discount_code: null, discount_total: 0,
    total: 440000, payment_method: 'cash', payment_status: 'partially_paid', order_status: 'confirmed',
    created_by: null, created_at: '', updated_at: '', invoice_required: false,
    company_name: null, tax_code: null, invoice_email: null, invoice_address: null,
    invoice_status: '', external_invoice_id: null, internal_note: null, ...overrides,
  }
}
function payment(id: string, amount: number, method: StaffOrderPayment['payment_method'], orderId = 'order-1'): StaffOrderPayment {
  return { id, order_id: orderId, amount, payment_method: method, created_by: null, created_at: '' }
}

test('English and Vietnamese report exports preserve recorded split payments and customer fallbacks', () => {
  const payments = paymentMapFromRows([payment('cash', 100000, 'cash'), payment('bank', 200000, 'bank_transfer')])
  for (const text of [staffConsoleText.en, staffConsoleText.vi]) {
    const [row] = staffOrderExportRows([order({ customer_phone: '0900000000' })], [], payments, text)
    assert.equal(row.customer, '0900000000')
    assert.equal(row.game, '')
    assert.match(row.paid_amount, /300,000/)
    assert.match(row.total, /440,000/)
    assert.ok(row.payment_method.includes(text.paymentMethods.cash))
    assert.ok(row.payment_method.includes(text.paymentMethods.bank_transfer))
    assert.match(row.payment_method, /100,000.*\+.*200,000/)
  }
})

test('report totals preserve split payments and remaining balances after extraction', () => {
  const payments = paymentMapFromRows([payment('cash', 100000, 'cash'), payment('bank', 200000, 'bank_transfer')])
  const report = buildStaffReport([order()], new Map([['game-1', 'Laser Tag']]), payments)
  assert.equal(report.totalSales, 440000)
  assert.equal(report.totalPaid, 300000)
  assert.equal(report.unpaidAmount, 140000)
  assert.equal(report.cashTotal, 100000)
  assert.equal(report.bankTransferTotal, 200000)
  assert.equal(report.bestSellingGame, 'Laser Tag')
  assert.equal(report.players, 4)
})

test('card, Momo and VNPAY reconcile separately and never export as cash', () => {
  const payments = paymentMapFromRows([payment('card', 100000, 'card_manual'), payment('momo', 120000, 'momo_manual'), payment('vnpay', 220000, 'vnpay')])
  const report = buildStaffReport([order()], new Map(), payments)
  assert.equal(report.totalPaid, 440000)
  assert.equal(report.unpaidAmount, 0)
  assert.deepEqual([report.cardTotal, report.momoTotal, report.vnpayTotal, report.cashTotal, report.bankTransferTotal], [100000, 120000, 220000, 0, 0])
  const context = { orders: [order()], paymentsByOrderId: payments, text: staffConsoleText.en, report, games: [], discounts: [], auditLogs: [], includeAttachments: false, language: 'en', reportStart: '2026-09-07', reportEnd: '2026-09-07', storeLabel: 'Fixture' }
  const rows = buildAccountantExportRows('payments_reconciliation', context)
  assert.deepEqual(rows.map((row) => row.Method), ['Credit/Debit Card', 'Momo', 'VNPAY'])
  assert.ok(rows.every((row) => row['Bank account / wallet'] !== 'Cash drawer'))
  const journal = buildAccountantExportRows('accountant_journal', context)
  assert.ok(journal.every((row) => row['Account code'] !== 'Cash'))
  const exported = staffOrderExportRows([order()], [], payments)[0]
  assert.match(exported.payment_method, /Credit\/Debit Card.*Momo.*VNPAY/)
})

test('payment rows remain authoritative for overpayments and legacy paid orders still work', () => {
  const payments = paymentMapFromRows([payment('bank', 500000, 'bank_transfer')])
  assert.equal(orderPaidAmount(order(), payments), 500000)
  assert.equal(buildStaffReport([order()], new Map(), payments).unpaidAmount, 0)
  assert.equal(orderPaidAmount(order({ payment_status: 'paid' }), new Map()), 440000)
  assert.equal(orderPaidAmount(order({ payment_status: 'unpaid' }), new Map()), 0)
})

test('refreshing one order replaces its payments without duplicating or deleting another order', () => {
  const other = payment('other', 1, 'cash', 'order-2')
  const replacement = payment('new', 300000, 'bank_transfer')
  const merged = mergeOrderPayments([payment('old', 1, 'cash'), other], ['order-1'], [replacement])
  assert.deepEqual(merged, [other, replacement])
  assert.deepEqual(mergeOrderPayments(merged, ['order-1'], [replacement]), merged)
})

test('daily reports include empty dates, normalize reversed ranges, and cross month boundaries', () => {
  assert.equal(addDays('2028-02-28', 1), '2028-02-29')
  const series = buildDailySeries([order({ booking_date: '2026-09-01' }), order({ booking_date: '2026-09-03' })], '2026-09-02', '2026-08-31')
  assert.deepEqual(series.map((point) => [point.date, point.sales]), [
    ['2026-08-31', 0], ['2026-09-01', 440000], ['2026-09-02', 0],
  ])
})

test('report snapshots accept numeric database strings and missing comparison data', () => {
  const snapshot = staffReportSnapshotFromRpc({ report: { total_sales: '440000', total_paid: '300000' }, report_series: [{ date: '2026-09-05', sales: '440000', bookings: '1' }] })
  assert.equal(snapshot.report.totalSales, 440000)
  assert.equal(snapshot.report.totalPaid, 300000)
  assert.equal(snapshot.comparisonReport.totalSales, 0)
  assert.equal(snapshot.reportSeries[0].sales, 440000)
  assert.deepEqual(snapshot.comparisonOrders, [])
})


test('source reporting reconciles Social Media and unspecified legacy bookings and exports the source', () => {
  const rows = [order({ booking_source: 'social_media' }), order({ id: 'legacy', total: 100000 })]
  const report = buildStaffReport(rows, new Map(), new Map())
  assert.deepEqual(report.bookingSources, [{ source: 'social_media', bookings: 1, sales: 440000 }, { source: 'unspecified', bookings: 1, sales: 100000 }])
  const snapshot = staffReportSnapshotFromRpc({ report })
  assert.deepEqual(snapshot.report.bookingSources, report.bookingSources)
  assert.equal(staffOrderExportRows(rows, [], new Map())[0].booking_source, 'Social Media')
  assert.equal(staffOrderExportRows(rows, [], new Map(), staffConsoleText.vi)[0].booking_source, 'Mạng xã hội')
})

test('Excel uses the saved games of the linked booking and keeps a single payment total', () => {
  const payments = paymentMapFromRows([payment('cash', 100000, 'cash'), payment('bank', 340000, 'bank_transfer')])
  const games = new Map([['td', 'Portal Mafia — Deathmatch; Portal Zombie'], ['cleared', '']])
  const rows = staffOrderExportRows([order({ session_id: 'td' }), order({ id: 'b', session_id: 'cleared' })], [], payments, staffConsoleText.en, games)
  assert.equal(rows.length, 2)
  assert.equal(rows[0].game, games.get('td'))
  assert.equal(rows[1].game, '')
  assert.equal(rows[0].paid_amount, rows[0].total)
})
