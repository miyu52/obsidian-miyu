import { TFile, WorkspaceLeaf, setTooltip } from 'obsidian';
import type MiyuPlugin from '../../main';
import { buildTabTooltip, resolveFrontmatterTitle } from './title';

/** Obsidian 内部 API（官方 d.ts 未声明）：标签页标题元素与刷新方法。 */
type TabHeaderLeaf = WorkspaceLeaf & {
	tabHeaderEl?: HTMLElement;
	tabHeaderInnerTitleEl?: HTMLElement;
	updateHeader?: () => void;
};

interface WorkspaceLeafPrototype {
	updateHeader?: (this: WorkspaceLeaf) => void;
}

/** 标签页悬停提示的左对齐样式类（styles.css 中定义）。 */
const TOOLTIP_CLASS = 'miyu-tab-tooltip';
const TOOLTIP_DELAY_MS = 300;
/** Obsidian 原生标签提示最多显示 100 个字符；回退提示保持同样截断。 */
const NATIVE_TOOLTIP_LIMIT = 100;

/**
 * 接管 Markdown 标签页的标题与悬停提示。
 *
 * 通过包装一次 `WorkspaceLeaf.updateHeader` 实现：Obsidian 每次刷新标签头
 * （打开/切换/重命名/固定/恢复布局）都会先恢复原生文案与 aria-label，
 * 我们再覆盖，因此不需要逐个事件维护标题。
 *
 * 两个功能共享这一个控制器：
 * - 标题：属性值替换标签文字与悬停第一行（属性为空时关闭）；
 * - 悬停路径：独立开关，在悬停提示中追加一行库内相对路径。
 */
export class TabTitleController {
	private originalUpdateHeader: ((this: WorkspaceLeaf) => void) | null = null;
	private patchedPrototype: WorkspaceLeafPrototype | null = null;
	private wrapper: ((this: WorkspaceLeaf) => void) | null = null;
	private offSettings: (() => void) | null = null;
	private lastConfigKey = '';
	private stopped = false;

	constructor(private readonly plugin: MiyuPlugin) {}

	start(): void {
		this.lastConfigKey = this.configKey();
		this.subscribe();
		this.patchUpdateHeader();
		this.refreshAll();
		this.plugin.app.workspace.onLayoutReady(() => {
			this.refreshAll();
		});
	}

	destroy(): void {
		if (this.stopped) return;
		this.stopped = true;
		this.offSettings?.();
		this.offSettings = null;

		const original = this.originalUpdateHeader;
		const proto = this.patchedPrototype;
		if (proto && this.wrapper && proto.updateHeader === this.wrapper) {
			proto.updateHeader = original ?? undefined;
		}
		this.plugin.app.workspace.iterateAllLeaves((leaf) => {
			const tabLeaf = leaf as TabHeaderLeaf;
			tabLeaf.tabHeaderEl?.removeAttribute('data-tooltip-classes');
			if (original) {
				original.call(leaf);
			} else if (tabLeaf.tabHeaderInnerTitleEl) {
				// 异常环境没有 updateHeader：手动恢复原生文案与提示。
				tabLeaf.tabHeaderInnerTitleEl.setText(leaf.getDisplayText());
				this.setNativeTooltip(leaf);
			}
		});
		this.originalUpdateHeader = null;
		this.patchedPrototype = null;
		this.wrapper = null;
	}

	/** 重新计算所有标签页（标题/路径可能变化）。 */
	refreshAll(): void {
		if (this.stopped) return;
		this.plugin.app.workspace.iterateAllLeaves((leaf) => {
			this.refreshLeaf(leaf);
		});
	}

	/** 只刷新显示指定文件路径的标签页（frontmatter 变化时用）。 */
	refreshFile(path: string): void {
		if (this.stopped) return;
		this.plugin.app.workspace.iterateAllLeaves((leaf) => {
			if (getMarkdownFilePath(leaf) === path) {
				this.refreshLeaf(leaf);
			}
		});
	}

	private subscribe(): void {
		const app = this.plugin.app;
		this.plugin.registerEvent(
			app.metadataCache.on('changed', (file) => {
				this.refreshFile(file.path);
			}),
		);
		this.plugin.registerEvent(
			app.metadataCache.on('resolved', () => {
				this.refreshAll();
			}),
		);
		this.plugin.registerEvent(
			app.vault.on('rename', () => {
				this.refreshAll();
			}),
		);
		this.plugin.registerEvent(
			app.workspace.on('layout-change', () => {
				this.refreshAll();
			}),
		);
		this.offSettings = this.plugin.onSettingsChanged(() => {
			this.onSettingsChanged();
		});
	}

	private onSettingsChanged(): void {
		const next = this.configKey();
		if (next === this.lastConfigKey) return;
		this.lastConfigKey = next;
		this.refreshAll();
	}

	private patchUpdateHeader(): void {
		const proto = WorkspaceLeaf.prototype as unknown as WorkspaceLeafPrototype;
		const original = proto.updateHeader;
		if (typeof original !== 'function') {
			// 非预期环境：退化为事件驱动（原生刷新会覆盖标题，但悬停仍可用）。
			console.warn(
				'[miyu] WorkspaceLeaf.updateHeader is unavailable; tab title fallback is event-driven.',
			);
			return;
		}
		const apply = (leaf: WorkspaceLeaf): void => this.apply(leaf);
		const wrapper = function (this: WorkspaceLeaf): void {
			original.call(this);
			apply(this);
		};
		this.originalUpdateHeader = original;
		this.patchedPrototype = proto;
		this.wrapper = wrapper;
		proto.updateHeader = wrapper;
	}

	/** Obsidian 原生刷新后调用：覆盖文案与悬停提示。 */
	private apply(leaf: WorkspaceLeaf): void {
		if (this.stopped) return;
		const tabLeaf = leaf as TabHeaderLeaf;
		const titleEl = tabLeaf.tabHeaderInnerTitleEl;
		const headerEl = tabLeaf.tabHeaderEl;
		if (!titleEl || !headerEl) return;

		const property = this.property();
		const hoverPath = this.plugin.settings.frontmatterTitle.hoverPath;
		if (property === '' && !hoverPath) {
			// 两个功能都关闭：清掉我们加过的样式属性，完全走原生。
			headerEl.removeAttribute('data-tooltip-classes');
			return;
		}

		const path = getMarkdownFilePath(leaf);
		if (path === null) {
			// 路径功能只处理 Markdown 标签页；标题功能也只对 Markdown 生效。
			headerEl.removeAttribute('data-tooltip-classes');
			return;
		}

		const nativeTitle = leaf.getDisplayText();
		let title = nativeTitle;
		if (property !== '') {
			const file = this.plugin.app.vault.getAbstractFileByPath(path);
			const raw: unknown =
				file instanceof TFile
					? this.plugin.app.metadataCache.getFileCache(file)
							?.frontmatter?.[property]
					: undefined;
			title = resolveFrontmatterTitle(raw) ?? nativeTitle;
			titleEl.setText(title);
		}
		// 标题功能关闭时不动标签文字（原生已是文件名），只补悬停路径行。
		setTooltip(headerEl, buildTabTooltip(title, path, hoverPath), {
			delay: TOOLTIP_DELAY_MS,
			classes: [TOOLTIP_CLASS],
		});
	}

	private refreshLeaf(leaf: WorkspaceLeaf): void {
		const tabLeaf = leaf as TabHeaderLeaf;
		if (typeof tabLeaf.updateHeader === 'function') {
			tabLeaf.updateHeader();
			return;
		}
		this.apply(leaf);
	}

	private setNativeTooltip(leaf: WorkspaceLeaf): void {
		const tabLeaf = leaf as TabHeaderLeaf;
		if (!tabLeaf.tabHeaderEl) return;
		const text = leaf.getDisplayText();
		const tooltip =
			text.length <= NATIVE_TOOLTIP_LIMIT
				? text
				: `${text.slice(0, NATIVE_TOOLTIP_LIMIT - 1).trim()}…`;
		setTooltip(tabLeaf.tabHeaderEl, tooltip, { delay: TOOLTIP_DELAY_MS });
	}

	private property(): string {
		return this.plugin.settings.frontmatterTitle.property.trim();
	}

	private configKey(): string {
		const { property, hoverPath } = this.plugin.settings.frontmatterTitle;
		return `${property}\u0000${hoverPath ? '1' : '0'}`;
	}
}

/** 取 Markdown 标签页的库内路径（deferred view 同样可用）。 */
function getMarkdownFilePath(leaf: WorkspaceLeaf): string | null {
	const state = leaf.getViewState();
	if (state.type !== 'markdown') return null;
	const file = state.state?.file;
	return typeof file === 'string' && file !== '' ? file : null;
}
