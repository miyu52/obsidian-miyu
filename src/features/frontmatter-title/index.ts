import { Setting } from 'obsidian';
import type MiyuPlugin from '../../main';
import type { MiyuFeature } from '../types';
import { TabTitleController } from './tab-titles';

/** 功能单例：init 创建、destroy 回收（不挂到插件实例上）。 */
let controller: TabTitleController | null = null;

/** 标签页标题 + 悬停路径功能。 */
export const frontmatterTitleFeature: MiyuFeature = {
	id: 'frontmatter-title',

	init(plugin: MiyuPlugin): void {
		controller = new TabTitleController(plugin);
		controller.start();
	},

	registerCommands(): string[] {
		return [];
	},

	destroy(): void {
		controller?.destroy();
		controller = null;
	},

	renderSettings(plugin: MiyuPlugin, containerEl: HTMLElement): void {
		// 功能 1：标签页标题（同时作用于悬停提示第一行）。
		new Setting(containerEl)
			.setName(plugin.t('settings.section.frontmatter-title'))
			.setHeading();

		const propertySetting = new Setting(containerEl)
			.setName(plugin.t('settings.frontmatter-property.name'))
			.setDesc(plugin.t('settings.frontmatter-property.desc'));
		propertySetting.addText((text) => {
			text.inputEl.addClass('miyu-setting-input');
			text.setPlaceholder(
				plugin.t('settings.frontmatter-property.placeholder'),
			);
			text.setValue(plugin.settings.frontmatterTitle.property);
			text.onChange((value) => {
				plugin.settings.frontmatterTitle.property = value;
				void plugin.saveSettings();
			});
		});

		// 功能 2：悬停路径（独立开关，不依赖功能 1）。
		new Setting(containerEl)
			.setName(plugin.t('settings.section.hover-path'))
			.setHeading();
		new Setting(containerEl)
			.setName(plugin.t('settings.frontmatter-hover.name'))
			.setDesc(plugin.t('settings.frontmatter-hover.desc'))
			.addToggle((toggle) => {
				toggle
					.setValue(plugin.settings.frontmatterTitle.hoverPath)
					.onChange((value) => {
						plugin.settings.frontmatterTitle.hoverPath = value;
						void plugin.saveSettings();
					});
			});
	},
};
