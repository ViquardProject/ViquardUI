import { tags } from './tags.js'
import { steps } from './steps.js'
import { alertDemo } from './alert.js'
import { descriptions } from './descriptions.js'
import { utilities } from './utilities.js'
import { basic } from './basic.js'
import { adjust } from './adjust.js'
import { navigation } from './nav.js'
import { data } from './data.js'
import { pairDemo } from './pair.js'

import { fields } from './fields.js'
import { surfaces } from './surfaces.js'
import { collection } from './collection.js'

export const demos = [...basic, ...adjust, ...navigation, pairDemo, ...data, ...fields, ...surfaces, ...collection, ...utilities, tags, steps, alertDemo, descriptions]
