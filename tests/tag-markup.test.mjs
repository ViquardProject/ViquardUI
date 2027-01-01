import test from 'node:test'
import assert from 'node:assert/strict'
import { tagMarkup, tagsMarkup, descriptionsMarkup } from '../dist/packages/components/data.js'

test('C75 static tags and multiple actions expose independent names and text',()=>{
  assert.doesNotMatch(tagMarkup({label:'Status',tone:'info'}),/<button/)
  const label='A "B" <i>'
  const html=tagMarkup({label,value:'"<&',selected:false,removable:true,disabled:true},{ remove:'Dismiss {label}' })
  assert.equal((html.match(/<button /g) ?? []).length,2)
  assert.equal((html.match(/ disabled/g) ?? []).length,2)
  assert.match(html,/aria-pressed="false"/)
  assert.match(html,/aria-label="Dismiss A &quot;B&quot; &lt;i&gt;"/)
  assert.match(html,/data-value="&quot;&lt;&amp;"/)
  assert.throws(()=>tagMarkup({label,tone:'prototype'}),TypeError)
  assert.throws(()=>tagsMarkup({label,items:[],limit:-1}),RangeError)
})

test('C78 description values are text and copying requires an explicit flag',()=>{
  const item={label:'Key',value:'<b>1</b>'}
  const html=descriptionsMarkup({title:'Card',items:[item,{...item,copyable:true}]})
  assert.equal((html.match(/data-copy /g) ?? []).length,1)
  assert.match(html,/&lt;b&gt;1&lt;\/b&gt;/)
  assert.throws(()=>descriptionsMarkup({title:'Card',items:[]}),TypeError)
})
