import { footerContentPadding, prettyLabel, statusColorFor, statusColors } from '../src/modules/services/external/tokens';

test('condition labels are improved only when the server uses the default label', () => {
  expect(prettyLabel('CRACKS_DAMAGE', 'Cracks Damage')).toBe('Cracks or damage');
  expect(prettyLabel('CRACKS_DAMAGE', 'Custom label')).toBe('Custom label');
  expect(prettyLabel('UNKNOWN', 'Unknown')).toBe('Unknown');
});
test('statuses use distinct palettes and an unknown status has a safe fallback', () => {
  expect(statusColorFor('contacted')).toEqual(statusColors.CONTACTED);
  expect(statusColorFor('CANCELLED')).toEqual(statusColors.CANCELLED);
  expect(statusColorFor('new').background).not.toBe(statusColorFor('CLOSED').background);
  expect(statusColorFor('other')).toEqual(statusColors.NEW);
});
test('footer clearance includes the measured height and sixteen points', () => {
  expect(footerContentPadding(80)).toBe(96);
  expect(footerContentPadding(0)).toBe(16);
});
