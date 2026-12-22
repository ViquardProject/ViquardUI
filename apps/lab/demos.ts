import { basic } from './basic.js'
import { adjust } from './adjust.js'
import { navigation } from './nav.js'
import { data } from './data.js'
import { pairDemo } from './pair.js'

export const demos = [...basic, ...adjust, ...navigation, pairDemo, ...data]
