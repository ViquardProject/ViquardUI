type Options = Record<string, string | number | boolean | string[] | number[]>

export interface Recipe {
  description: string
  defaults: Options
  tips: Record<string, string>
  apply(root: HTMLElement, input: unknown): void
}

export function checkIndex(index: number, count: number) {
  if (!Number.isInteger(index) || index < 0 || index >= count) {
    throw new Error('index 请填 0 到 ' + (count - 1) + ' 之间的整数')
  }
}

function text(value: unknown): value is string {
  return typeof value === 'string' && !!value.trim() && value.length <= 256
}

function validate(defaults: Options, input: unknown, allowEmpty: readonly string[]): asserts input is Options {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new Error('请用一对大括号包住配置')
  for (const key of Object.keys(input)) {
    if (!Object.hasOwn(defaults, key)) throw new Error('没有这个参数「' + key + '」')
  }
  for (const [key, example] of Object.entries(defaults)) {
    const value: unknown = (input as Record<string, unknown>)[key]
    if (!Object.hasOwn(input, key)) throw new Error('还缺少参数 ' + key)
    if (Array.isArray(example)) {
      if (Array.isArray(value) && !value.length && allowEmpty.includes(key)) continue
      if (typeof example[0] === 'number') {
        if (!Array.isArray(value) || !value.length || value.length > 64 || !value.every(Number.isFinite)) {
          throw new Error(key + ' 请填 1 到 64 个数字')
        }
      } else if (!Array.isArray(value) || !value.length || value.length > 64 || !value.every(text)) {
        throw new Error(key + ' 请填 1 到 64 段文字，每段不超过 256 个字符')
      }
    } else if (typeof example === 'string') {
      if (!text(value)) throw new Error(key + ' 请填一段文字，最多 256 个字符')
    } else if (typeof example === 'number') {
      if (!Number.isFinite(value)) throw new Error(key + ' 请填数字')
    } else if (typeof value !== 'boolean') throw new Error(key + ' 请填 true 或 false')
  }
}

// Only typed values reach a demo. The live editor never executes input as script.
export function recipe<T extends Options>(description: string, defaults: T,
  tips: Record<keyof T, string>, apply: (root: HTMLElement, config: T) => void, allowEmpty: (keyof T & string)[] = []): Recipe {
  return {
    description, defaults, tips,
    apply(root, input) {
      validate(defaults, input, allowEmpty)
      apply(root, input as T)
    },
  }
}
