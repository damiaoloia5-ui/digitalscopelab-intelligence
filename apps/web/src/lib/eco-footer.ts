/**
 * ECO-FOOTER 契约镜像（intelligence web）· Wave 1.1 Phase 0.5 / Task B。
 * 正本 = main 仓 apps/digitalscopelab-main/src/config/eco-footer.ts；
 * ECO_FOOTER_JSON 与正本逐字节相同（工作区 scripts/check-eco-footer-sync.mjs
 * 校验）。localhost 重写复用本仓 eco-urls（HOST_MAP 已含 yanxi/open）。
 */

/** 与正本逐字节相同（勿手动修改——契约变更经正本同步） */
export const ECO_FOOTER_JSON =
  '{"version":1,"groups":[{"id":"products","zh":"产品","en":"Products","links":[{"id":"diagram","zh":"Diagram 制图","en":"Diagram","url":"https://diagram.digitalscopelab.com"},{"id":"tools","zh":"Tools 工具箱","en":"Tools","url":"https://tools.digitalscopelab.com"},{"id":"intelligence","zh":"Intelligence 情报","en":"Intelligence","url":"https://intelligence.digitalscopelab.com"}]},{"id":"resources","zh":"资源","en":"Resources","links":[{"id":"blog","zh":"Blog 博客","en":"Blog","url":"https://blog.digitalscopelab.com"},{"id":"open","zh":"Open 开源台","en":"Open","url":"https://open.digitalscopelab.com"}]},{"id":"learning","zh":"学习","en":"Learning","links":[{"id":"yanxi","zh":"研析 YanXi","en":"YanXi","url":"https://yanxi.digitalscopelab.com"}]},{"id":"about","zh":"关于","en":"About","links":[{"id":"about","zh":"关于 DigitalScopeLab","en":"About DigitalScopeLab","url":"https://digitalscopelab.com/about"}]}]}'

export interface EcoFooterLink {
  id: string
  zh: string
  en: string
  url: string
}

export interface EcoFooterGroup {
  id: 'products' | 'resources' | 'learning' | 'about'
  zh: string
  en: string
  links: EcoFooterLink[]
}

const parsed = JSON.parse(ECO_FOOTER_JSON) as { version: number; groups: EcoFooterGroup[] }
if (parsed.version !== 1) {
  throw new Error('eco-footer 契约版本不识别——请与 main 正本同步')
}
export const ecoFooterGroups: readonly EcoFooterGroup[] = Object.freeze(parsed.groups)

export function ecoFooterLabel(item: { zh: string; en: string }, locale: string): string {
  return locale === 'en-US' ? item.en : item.zh
}
