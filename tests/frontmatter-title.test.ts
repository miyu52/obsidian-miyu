import { describe, expect, it } from 'vitest';
import {
	DEFAULT_FRONTMATTER_TITLE_SETTINGS,
	normalizeFrontmatterTitleSettings,
} from '../src/features/frontmatter-title/settings';
import {
	buildTabTooltip,
	resolveFrontmatterTitle,
} from '../src/features/frontmatter-title/title';

describe('resolveFrontmatterTitle', () => {
	it('trims and collapses whitespace in strings', () => {
		expect(resolveFrontmatterTitle('  Blender \n 动作 ')).toBe(
			'Blender 动作',
		);
	});

	it('returns null for empty or missing values', () => {
		expect(resolveFrontmatterTitle('')).toBeNull();
		expect(resolveFrontmatterTitle('   ')).toBeNull();
		expect(resolveFrontmatterTitle(undefined)).toBeNull();
		expect(resolveFrontmatterTitle(null)).toBeNull();
	});

	it('accepts finite numbers', () => {
		expect(resolveFrontmatterTitle(42)).toBe('42');
		expect(resolveFrontmatterTitle(3.5)).toBe('3.5');
		expect(resolveFrontmatterTitle(Number.NaN)).toBeNull();
	});

	it('joins arrays with a comma', () => {
		expect(resolveFrontmatterTitle(['A', 'B', 3])).toBe('A, B, 3');
	});

	it('ignores booleans, objects and empty arrays', () => {
		expect(resolveFrontmatterTitle(true)).toBeNull();
		expect(resolveFrontmatterTitle({ name: 'A' })).toBeNull();
		expect(resolveFrontmatterTitle([])).toBeNull();
		expect(resolveFrontmatterTitle(['', '  '])).toBeNull();
	});
});

describe('buildTabTooltip', () => {
	it('puts the path on a second line when hoverPath is on', () => {
		expect(
			buildTabTooltip('Blender', 'Types/5YYZNUO927740D7O.md', true),
		).toBe('Blender\nTypes/5YYZNUO927740D7O.md');
	});

	it('shows only the title when hoverPath is off', () => {
		expect(
			buildTabTooltip('Blender', 'Types/5YYZNUO927740D7O.md', false),
		).toBe('Blender');
	});

	it('does not append an empty path', () => {
		expect(buildTabTooltip('Blender', '', true)).toBe('Blender');
	});
});

describe('normalizeFrontmatterTitleSettings', () => {
	it('fills defaults', () => {
		const s = normalizeFrontmatterTitleSettings(null);
		expect(s).toEqual(DEFAULT_FRONTMATTER_TITLE_SETTINGS);
	});

	it('trims the property and keeps a boolean hoverPath', () => {
		const s = normalizeFrontmatterTitleSettings({
			property: '  name ',
			hoverPath: true,
		});
		expect(s.property).toBe('name');
		expect(s.hoverPath).toBe(true);
	});

	it('drops invalid property/hoverPath types', () => {
		const s = normalizeFrontmatterTitleSettings({
			property: 42 as never,
			hoverPath: 'yes' as never,
		});
		expect(s.property).toBe('');
		expect(s.hoverPath).toBe(false);
	});
});
