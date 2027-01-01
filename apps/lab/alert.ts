import { alertMarkup, bindAlert, type AlertCopy, type AlertOptions } from '../../packages/components/data.js'
import { recipe, type Recipe } from './recipe.js'
import type { Demo } from './types.js'

const defaults = {
  tone: 'warning',
  title: '云端空间不足',
  message: '剩余 120 MB。新照片会先保存在这台设备上。',
  details: '清理云端相册或增加存储空间后，照片会继续同步。',
  expanded: false,
  dismissible: true,
}

function markup(options: typeof defaults, t = (s: string) => s) {
  const { tone, title, message, details, expanded, dismissible } = options
  if (tone !== 'info' && tone !== 'success' && tone !== 'warning' && tone !== 'error') {
    throw new Error('tone 请填 info、success、warning 或 error')
  }
  const alert: AlertOptions = { tone, title: t(title), message: t(message), details: t(details), expanded, dismissible }
  const copy: AlertCopy = {
    info: t('信息'), success: t('成功'), warning: t('警告'), error: t('错误'),
    details: t('查看详情'), dismiss: t('关闭提示'), restore: t('恢复提示'),
  }
  return alertMarkup(alert, copy)
}

export const alertDemo: Demo = {
  id: 'C77', title: '警告提示', name: 'Alert',
  html: markup(defaults),
  translate: t => markup(defaults, t),
  mount: bindAlert,
}

export const alertRecipe: Recipe = recipe('展开详情查看处理办法。关闭再恢复时，详情会保留原来的展开状态。', defaults, {
  tone: 'info 表示信息，success 表示成功，warning 表示警告，error 表示错误。',
  title: '提示标题。',
  message: '始终显示的消息正文。',
  details: '进一步说明或处理办法。',
  expanded: '设为 true 时默认展开详情。',
  dismissible: '设为 false 时隐藏关闭和恢复操作。',
}, (root, options) => { root.innerHTML = markup(options) })
