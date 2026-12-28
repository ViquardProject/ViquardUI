import {test} from 'node:test'
import assert from 'node:assert/strict'
import {weeklySchedule} from '../dist/packages/components/data.js'

test('weekly dates include today and respect the leap day, year rollover and weekday order',()=>{
  const from=new Date(2028,1,29,21)
  const leap=weeklySchedule(['TH','TU','TU'],from)
  assert.deepEqual(leap.dates.map(d=>[d.getMonth()+1,d.getDate()]),[[2,29],[3,2],[3,7]])
  assert.equal(from.getHours(),21)
  assert.equal(leap.rule,'RRULE:FREQ=WEEKLY;BYDAY=TU,TH')
  const newYear=weeklySchedule(['SA','SU'],new Date(2027,11,31))
  assert.deepEqual(newYear.dates.map(d=>[d.getFullYear(),d.getDate()]),[[2028,1],[2028,2],[2028,8]])
  assert.deepEqual(weeklySchedule([]),{dates:[],days:[],rule:''})
  assert.throws(()=>weeklySchedule(['AA']), RangeError)
})
