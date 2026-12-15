import fs from 'fs';
import path from 'path';
import { MUTUAL_FUND_DETAIL_ROUTES, shouldShowBottomTabs } from '../src/navigation/shoppingChrome';

const mockGet = jest.fn();
jest.mock('axios', () => ({
  create: () => ({ get: mockGet, interceptors: { response: { use: jest.fn() } } }),
}));

const services = (...routes: string[]) => shouldShowBottomTabs('Services', ['ServicesModule', ...routes]);

describe('Mutual Fund bottom navigation', () => {
  test('the MF hub keeps the global bar', () => {
    expect(services('MutualFundCalculators')).toBe(true);
  });

  test.each(MUTUAL_FUND_DETAIL_ROUTES)('%s hides the global bar and popping back restores it', route => {
    expect(services('MutualFundCalculators', route)).toBe(false);
    expect(services('MutualFundCalculators')).toBe(true);
    expect(services('Home')).toBe(true);
  });

  test('every hidden route is registered in the services stack', () => {
    const stack = fs.readFileSync(
      path.join(__dirname, '../src/modules/services/navigation/ServiceHomeStack.tsx'),
      'utf8',
    );
    for (const route of MUTUAL_FUND_DETAIL_ROUTES) expect(stack).toContain(`name="${route}"`);
  });

  test('service action screens hide the bar even if the mode is stale', () => {
    for (const route of ['ServiceDescription', 'BookingDetails', 'CartScreen']) {
      expect(shouldShowBottomTabs('Product', ['ServicesModule', route])).toBe(false);
    }
    expect(shouldShowBottomTabs('Product', ['ServicesModule', 'Home'])).toBe(true);
  });

  test('other modules are unaffected', () => {
    expect(shouldShowBottomTabs('Product', ['ProductModule', 'Home'])).toBe(true);
  });
});

describe('Mutual Fund category requests', () => {
  beforeEach(() => mockGet.mockReset());

  test('concurrent hub sections share one request', async () => {
    const { getMutualFundCategories } = require('../src/modules/services/api/MutualFundAPI');
    let resolve: (value: unknown) => void = () => {};
    mockGet.mockReturnValueOnce(new Promise(r => { resolve = r; }));

    const calls = [getMutualFundCategories(), getMutualFundCategories(), getMutualFundCategories()];
    resolve({ data: { data: [{ id: 5 }] } });

    await expect(Promise.all(calls)).resolves.toEqual([[{ id: 5 }], [{ id: 5 }], [{ id: 5 }]]);
    expect(mockGet).toHaveBeenCalledTimes(1);
  });

  test('a retry after a failure makes a fresh request', async () => {
    const { getMutualFundCategories } = require('../src/modules/services/api/MutualFundAPI');
    mockGet.mockRejectedValueOnce(new Error('offline'));
    await expect(getMutualFundCategories()).rejects.toThrow('offline');

    mockGet.mockResolvedValueOnce({ data: { data: [{ id: 6 }] } });
    await expect(getMutualFundCategories()).resolves.toEqual([{ id: 6 }]);
    expect(mockGet).toHaveBeenCalledTimes(2);
  });
});

describe('Mutual Fund translations', () => {
  const dir = path.join(__dirname, '../src/modules/services/component/mutualfund');
  const keys = new Set<string>();
  for (const file of fs.readdirSync(dir)) {
    const source = fs.readFileSync(path.join(dir, file), 'utf8');
    for (const match of source.matchAll(/translateUi\('common:([\w.]+)'\)/g)) keys.add(match[1]);
  }

  test.each(['en', 'hi', 'mr'])('%s has every key the MF screens use', language => {
    const common = require(`../src/i18n/locales/${language}/common.json`);
    expect(keys.size).toBeGreaterThan(0);
    for (const key of keys) {
      const value = key.split('.').reduce((node: any, part) => node?.[part], common);
      expect([key, typeof value]).toEqual([key, 'string']);
    }
  });
});
