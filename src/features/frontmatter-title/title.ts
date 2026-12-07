/** 把单个 frontmatter 标量转成可显示文本（字符串/有限数字）。 */
function scalarToText(value: unknown): string | null {
	if (typeof value === 'string') {
		const text = value.replace(/\s+/g, ' ').trim();
		return text === '' ? null : text;
	}
	if (typeof value === 'number' && Number.isFinite(value)) {
		return String(value);
	}
	return null;
}

/**
 * 从 frontmatter 值解析标签页标题（纯函数，便于单测）。
 *
 * 规则：字符串/数字直接显示；数组各项转文本后用「, 」连接；
 * 布尔、对象、空数组、空字符串均视为缺失（返回 null，由调用方回退文件名）。
 */
export function resolveFrontmatterTitle(value: unknown): string | null {
	if (Array.isArray(value)) {
		const parts = value
			.map((item) => scalarToText(item))
			.filter((item): item is string => item !== null);
		return parts.length > 0 ? parts.join(', ') : null;
	}
	return scalarToText(value);
}

/** 悬停提示：第一行标题，第二行（可选）库内相对路径。 */
export function buildTabTooltip(
	title: string,
	path: string,
	showPath: boolean,
): string {
	if (!showPath || path === '') {
		return title;
	}
	return `${title}\n${path}`;
}
