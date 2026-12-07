import { deepMerge } from '../../utils';

/** 标签页标题功能设置（嵌套在 MiyuSettings.frontmatterTitle 下）。 */
export interface FrontmatterTitleSettings {
	/** 用作标签页标题的 frontmatter 属性名；空字符串 = 功能关闭。 */
	property: string;
	/** 悬停时在标题下方追加库内相对路径；仅在 property 非空时生效。 */
	hoverPath: boolean;
}

export const DEFAULT_FRONTMATTER_TITLE_SETTINGS: FrontmatterTitleSettings = {
	property: '',
	hoverPath: false,
};

/**
 * 深合并持久化设置与默认值，并收紧类型：
 * property 只接受字符串（trim 后使用），hoverPath 只接受布尔 true。
 */
export function normalizeFrontmatterTitleSettings(
	loaded: Partial<FrontmatterTitleSettings> | null | undefined,
): FrontmatterTitleSettings {
	const merged = deepMerge(DEFAULT_FRONTMATTER_TITLE_SETTINGS, loaded);
	return {
		property:
			typeof merged.property === 'string' ? merged.property.trim() : '',
		hoverPath: merged.hoverPath === true,
	};
}
