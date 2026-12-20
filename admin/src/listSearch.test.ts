import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// KIRA-52 regression tests. Contract expected from admin/src/listSearch.ts:
//   filterRows(rows, search, cells)  cells(row) returns the text shown in that row's table cells
//   listState({ loading, failed, loaded, total, shown })  loaded = the page has data from a successful load
//   countText(shown, total, noun, search)
//   date(isoString)  the date helper shared with the table

// Runs under either Vitest or node:test.
const runner: string = process.env.VITEST ? 'vitest' : 'node:test';
const { test } = await import(runner);

const modulePath: string = './listSearch.ts';
const load = (): Promise<any> => import(modulePath);

const here = import.meta.url;
const source = (file: string) => readFileSync(new URL(file, here), 'utf8');

type Row = Record<string, any>;
const ids = (rows: Row[]) => rows.map((row) => row.id);

const customers: Record<string, string> = { u1: 'Ravi Kumar', u2: 'Meena Shah' };
const categories: Record<string, string> = { c1: 'Staples', c2: 'Beverages' };

const order: Row = {
  id: 'ord-1001',
  userId: 'u1',
  phone: '9876543210',
  address: { line1: '14 Lake Road', city: 'Pune' },
  items: [{ quantity: 2, product: { name: 'Basmati Rice' } }],
  status: 'OUT_FOR_DELIVERY',
  createdAt: '2026-12-18T06:30:00.000Z',
};
const otherOrder: Row = {
  id: 'ord-1002',
  userId: 'u2',
  phone: '9123456780',
  address: { line1: '7 Hill Street', city: 'Nashik' },
  items: [{ quantity: 1, product: { name: 'Green Tea' } }],
  status: 'PLACED',
  createdAt: '2026-11-05T06:30:00.000Z',
};
const ticket: Row = { id: 'tic-1', userId: 'u1', message: 'The packet arrived torn', status: 'OPEN' };
const otherTicket: Row = { id: 'tic-2', userId: 'u2', message: 'Please change my invoice', status: 'OPEN' };

test('a displayed customer name finds their row on every customer list', async () => {
  const { filterRows } = await load();
  const lists: Record<string, Row[]> = {
    Orders: [order, otherOrder],
    Support: [ticket, otherTicket],
    'Product requests': [
      { id: 'req-1', userId: 'u1', productName: 'Jaggery' },
      { id: 'req-2', userId: 'u2', productName: 'Millet' },
    ],
    'Shop verification': [
      { id: 'ver-1', userId: 'u1', shopName: 'Corner Store' },
      { id: 'ver-2', userId: 'u2', shopName: 'Daily Mart' },
    ],
  };
  for (const [name, rows] of Object.entries(lists)) {
    const found = filterRows(rows, 'Ravi Kumar', (row: Row) => [row.id, customers[row.userId]]);
    assert.deepEqual(ids(found), [rows[0].id], name);
  }
});

test('search matches the text shown on screen, ignoring case and outer spaces', async () => {
  const { filterRows, date } = await load();
  const shownDate = date(order.createdAt);
  assert.match(shownDate, /18 Dec/);

  const orderCells = (row: Row) => [
    row.id,
    customers[row.userId],
    row.id === 'ord-1001' ? 'Out for delivery' : 'Placed',
    row.id === 'ord-1001' ? '₹1,200' : '₹350',
    date(row.createdAt),
  ];
  const products: Row[] = [
    { id: 'prd-1', name: 'Toor Dal', categoryId: 'c1', active: true },
    { id: 'prd-2', name: 'Filter Coffee', categoryId: 'c2', active: false },
  ];
  const productCells = (row: Row) => [row.name, categories[row.categoryId], row.active ? 'Active' : 'Inactive'];
  const orders = [order, otherOrder];

  const cases: [string, Row[], (row: Row) => string[], string[]][] = [
    ['  OUT FOR delivery ', orders, orderCells, ['ord-1001']],
    [shownDate, orders, orderCells, ['ord-1001']],
    ['18 Dec', orders, orderCells, ['ord-1001']],
    ['₹1,200', orders, orderCells, ['ord-1001']],
    ['Active', products, productCells, ['prd-1']],
    ['Inactive', products, productCells, ['prd-2']],
    ['Staples', products, productCells, ['prd-1']],
  ];
  for (const [query, rows, cells, expected] of cases) {
    assert.deepEqual(ids(filterRows(rows, query, cells)), expected, `query: ${query}`);
  }
});

test('record values still match but field names do not', async () => {
  const { filterRows } = await load();
  const rows = [order, otherOrder, ticket, otherTicket];
  const cells = (row: Row) => [customers[row.userId]];
  const cases: [string, string[]][] = [
    ['ord-1001', ['ord-1001']],
    ['9876543210', ['ord-1001']],
    ['14 Lake Road', ['ord-1001']],
    ['Basmati Rice', ['ord-1001']],
    ['packet arrived torn', ['tic-1']],
    ['userId', []],
  ];
  for (const [query, expected] of cases) {
    assert.deepEqual(ids(filterRows(rows, query, cells)), expected, `query: ${query}`);
  }
});

test('listState separates loading, failed, empty, no matches and rows', async () => {
  const { listState } = await load();
  assert.equal(listState({ loading: true, failed: false, loaded: false, total: 0, shown: 0 }), 'loading');
  assert.equal(listState({ loading: false, failed: true, loaded: false, total: 0, shown: 0 }), 'failed');
  assert.equal(listState({ loading: false, failed: false, loaded: true, total: 0, shown: 0 }), 'empty');
  assert.equal(listState({ loading: false, failed: false, loaded: true, total: 57, shown: 0 }), 'no-matches');
  assert.equal(listState({ loading: false, failed: true, loaded: true, total: 57, shown: 57 }), 'rows');
});

test('a refresh or retry keeps the right state while it is loading', async () => {
  const { listState } = await load();
  assert.equal(listState({ loading: true, failed: false, loaded: true, total: 57, shown: 57 }), 'rows');
  assert.equal(listState({ loading: true, failed: true, loaded: false, total: 0, shown: 0 }), 'loading');
  assert.equal(listState({ loading: false, failed: false, loaded: false, total: 0, shown: 0 }), 'loading');
});

test('hasData counts only a successful load as data, including empty results', async () => {
  const { hasData, listState } = await load();
  // No data yet (first load, page change, failed first load).
  assert.equal(hasData(null), false);
  assert.equal(hasData(undefined), false);
  // A successful load, even when it is empty or all zeros, is data.
  assert.equal(hasData([]), true);
  assert.equal(hasData([order]), true);
  assert.equal(hasData({ revenue: 0, orders: 0 }), true);
  assert.equal(hasData(0), true);
  assert.equal(hasData(''), true);
  // Wired into listState the way main.tsx does it.
  const state = (data: unknown, failed: boolean) =>
    listState({ loading: false, failed, loaded: hasData(data), total: Array.isArray(data) ? data.length : 1, shown: Array.isArray(data) ? data.length : 1 });
  assert.equal(state(null, true), 'failed', 'a failed load without data shows Couldn\'t load');
  assert.equal(state(null, false), 'loading');
  assert.equal(state([], false), 'empty', 'a really empty list is not a failure');
  assert.equal(state([order], true), 'rows', 'a failed refresh keeps the data on screen');
  assert.equal(state({ revenue: 0 }, true), 'rows', 'Overview keeps its data after a failed refresh');
});

test('isListPage excludes only Overview and Settings', async () => {
  const { isListPage } = await load();
  assert.equal(isListPage('dashboard'), false);
  assert.equal(isListPage('settings'), false);
  for (const page of ['orders', 'tickets', 'product-requests', 'verifications', 'products', 'customers'])
    assert.equal(isListPage(page), true, page);
});

test('main.tsx derives the list state from hasData and isListPage', () => {
  const main = source('./main.tsx');
  assert.match(main, /loaded:\s*hasData\(data\)/, 'loaded must come from hasData(data)');
  assert.match(main, /isList\s*=\s*isListPage\(page\)/, 'isList must come from isListPage(page)');
  assert.doesNotMatch(main, /loaded:\s*data\s*[!=]=/, 'no inline, untested data comparison');
});

test('the real table cells feed the search', async () => {
  const { filterRows, rowCells } = await load();
  const lookups = {
    customers: [{ id: 'u1', name: 'Ravi Kumar' }],
    categories: [{ id: 'c1', name: 'Staples' }],
  };
  const find = (kind: string, rows: Row[], query: string) =>
    ids(filterRows(rows, query, (row: Row) => rowCells(kind, row, lookups)));

  for (const kind of ['orders', 'tickets', 'product-requests', 'verifications']) {
    const rows = [{ id: 'a', userId: 'u1' }, { id: 'b', userId: 'u9' }];
    assert.deepEqual(find(kind, rows, ' ravi kumar '), ['a'], kind);
    assert.deepEqual(find(kind, rows, 'u9'), ['b'], `${kind}: unknown customer`);
    assert.deepEqual(find(kind, rows, 'userId'), [], `${kind}: field name`);
  }

  const orders = [
    { id: 'a', userId: 'u1', total: 120000, status: 'out_for_delivery', createdAt: '2026-12-18T06:30:00.000Z' },
    { id: 'b', userId: 'u9', total: null, status: null, createdAt: null },
  ];
  for (const query of ['Out for delivery', '18 Dec', '₹1,200'])
    assert.deepEqual(find('orders', orders, query), ['a'], query);
  assert.deepEqual(find('orders', orders, 'Ravi Kumar ₹1,200'), [], 'a query cannot span two cells');
  assert.deepEqual(find('orders', orders, '   '), ['a', 'b'], 'a blank query returns every row');

  const products = [
    { id: 'a', name: 'Toor Dal', brand: 'Tata', unit: '1 kg', categoryId: 'c1', active: true },
    { id: 'b', name: 'Coffee', brand: 'Bru', unit: '200 g', categoryId: 'c9', active: false },
  ];
  assert.deepEqual(find('products', products, 'Active'), ['a']);
  assert.deepEqual(find('products', products, 'Inactive'), ['b']);
  assert.deepEqual(find('products', products, 'Staples'), ['a']);
});

test('countText shows the matching count only during a search', async () => {
  const { countText } = await load();
  assert.equal(countText(3, 57, 'orders', 'ravi'), '3 of 57 orders');
  assert.equal(countText(57, 57, 'orders', ''), '57 orders');
});

test('the console uses the search module and renders the new messages', () => {
  const main = source('./main.tsx');
  assert.match(main, /from\s+['"]\.\/listSearch(?:\.ts)?['"]/, 'main.tsx must use listSearch');
  assert.match(main, /filterRows\(/);
  assert.match(main, /listState\(/);
  assert.match(main, /countText\(/);
  assert.match(main, /role=[{]?['"]status['"]/, 'the count must be announced');
  assert.match(main, /No matches for/);
  assert.match(main, /Clear search/);
  assert.match(main, /setSearch\((?:''|"")\)/);
  assert.match(main, /\.current[?!]?\.focus\(/, 'clearing must return focus to the search box');
  assert.match(main, /Couldn(?:\\?'|’|&apos;|&rsquo;|&#39;)t load/);
  assert.match(main, /Try again/);
});

test('list messages wrap and use tighter token padding on small screens', () => {
  const css = source('./style.css').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.match(css, /\.empty[^{}]*\{[^{}]*overflow-wrap:\s*anywhere/);
  assert.match(
    css,
    /@media[^{]*750px[^{]*\{(?:[^{}]*\{[^{}]*\})*?[^{}]*\.empty[^{}]*\{[^{}]*padding[^;{}]*var\(--/,
    'the 750px media query must set .empty padding from tokens',
  );
});
