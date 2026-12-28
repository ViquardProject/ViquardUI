/** Public, serializable design inputs. Dimensions are CSS px, tint is a percentage. */
const colors = ['ink','muted','accent','dock-ink','switch-on','on-accent','surface','line','soft','rest',
  'contour','panel','edge','depth','hover-fill','press-fill','wash'] as const
const limits = {
  'panel-radius':[0,48], 'field-radius':[0,32], 'menu-radius':[0,40],
  body:[12,24], title:[12,32], subhead:[12,24], caption:[11,22],
  semibold:[400,900], leading:[1,2], tight:[1,2], tracking:[-.08,.15], 'glass-tint':[0,1]
} as const
export type DesignTokens = Partial<Record<typeof colors[number] | 'font',string> & Record<keyof typeof limits,number>>
export interface Scope {
  tokens?: DesignTokens
  light?: DesignTokens
  dark?: DesignTokens
}
export type Words = Readonly<Record<string,string>>
export interface ComponentDesign extends Scope {
  copy?: Words
  variant?: Words
}
export interface Design extends Scope {
  version: 1
  theme?: 'system' | 'dark' | 'light'
  palette?: 'system' | 'blue' | 'green' | 'orange' | 'rose' | 'violet'
  tier?: 'auto' | 'L0' | 'L1' | 'L2'
  holdOptics?: boolean
  navigation?: 'compact' | 'wide'
  tint?: number
  components?: Readonly<Record<string,ComponentDesign>>
}

function fail(path:string): never { throw new TypeError('Invalid design setting at '+path) }
function record(value:unknown, path:string, allowed?:readonly string[]) {
  if (!value || typeof value!=='object' || Array.isArray(value) ||
    ![Object.prototype,null].includes(Object.getPrototypeOf(value))) fail(path)
  for(const k of Object.keys(value)) {
    if (['__proto__','constructor','prototype'].includes(k) || allowed && !allowed.includes(k)) fail(path+'.'+k)
  }
  return value as Record<string,unknown>
}

function tokens(value:unknown, path:string) {
  for (const [key,v] of Object.entries(record(value,path))) {
    const at=path+'.'+key
    if (Object.hasOwn(limits,key)) {
      const [min,max]=limits[key as keyof typeof limits]
      if (typeof v!=='number' || !Number.isFinite(v) || v<min || v>max) fail(at)
    } else if (key==='font') {
      if (typeof v!=='string' || !/^[\p{L}\d _-]+(?:, *[\p{L}\d _-]+)*$/u.test(v) || !v.trim() || v.length>180) fail(at)
    } else if (!(colors as readonly string[]).includes(key) || typeof v!=='string' ||
      !/^#[\da-f]{6}(?:[\da-f]{2})?$/i.test(v)) fail(at)
  }
}

export const placeholders=(s:string)=>(s.match(/\{[a-zA-Z0-9_]+\}/g)||[]).sort().join(' ')
function copy(value:unknown,path:string) {
  for(const [key,text] of Object.entries(record(value,path))) {
    if (typeof text!=='string' || text.length>8192 || key.length>8192 ||
      key && (!text.trim() || placeholders(key)!==placeholders(text))) fail(path+'.'+key)
  }
}
const layers=['tokens','light','dark']
function scope(node:Record<string,unknown>,path:string) {
  for(const key of layers) if (key in node) tokens(node[key],path+'.'+key)
}

/** Pass the host's catalog to reject typos. Omit it to accept application-owned component names. */
export function parseDesign(input:unknown, catalog?:ReadonlySet<string>):Design {
  const options = { palette:['system','blue','green','orange','rose','violet'], theme:['system','light','dark'], tier:['auto','L0','L1','L2'], navigation:['compact','wide'] }
  const node=record(input,'$',[...layers,...Object.keys(options),'version','holdOptics','tint','components'])
  if (node.version!==1) fail('version')
  for(const [key,list] of Object.entries(options)) {
    if (key in node && (typeof node[key]!=='string' || !list.includes(node[key]))) fail(key)
  }
  if ('holdOptics' in node && typeof node.holdOptics!=='boolean') fail('holdOptics')
  if ('tint' in node && (typeof node.tint!=='number' || !Number.isInteger(node.tint) || node.tint<0 || node.tint>100)) fail('tint')
  scope(node,'$')
  if ('components' in node) for (const [id,settings] of Object.entries(record(node.components,'components'))) {
    const at='components.'+id
    if(!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(id) || catalog && !catalog.has(id)) fail(at)
    const item=record(settings,at,[...layers,'copy','variant'])
    scope(item,at)
    for(const key of ['copy','variant']) if (key in item) copy(item[key],at+'.'+key)
  }
  return JSON.parse(JSON.stringify(node)) as Design
}

export function resolveTokens(group:Scope,dark:boolean) {
  const layer={...group.tokens,...(dark ? group.dark : group.light)}
  const out:Record<string,string>={}
  for(const [key,v] of Object.entries(layer)) {
    const unit = key==='tracking' ? 'em' : /^(body|title|subhead|caption)$/.test(key) ? 'rem' : key.endsWith('-radius') ? 'px' : ''
    out['--vq-'+key]=(typeof v==='number' && unit==='rem' ? v/16 : v)+unit
  }
  if (layer.accent) {
    out['--vq-dock-ink'] ??= layer.accent
    out['--vq-switch-on'] ??= layer.accent
    out['--vq-wash'] ??= 'color-mix(in srgb,var(--vq-accent) 11%,var(--vq-surface))'
  }
  return out
}
