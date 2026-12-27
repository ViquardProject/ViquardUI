'use strict'
// The standalone proposal also works without the installed package.
const components = typeof hostComponents === 'undefined' ? null : hostComponents
const lifetime = new AbortController()
const $ = id => document.getElementById(id)
const buttons = [...document.querySelectorAll('.mode a')]
const palette = $('palette')
let current = ''
function route() {
  const link = buttons.find(a => a.hash === location.hash) || buttons[0]
  const target = link.hash.slice(1)
  if (current === target) return
  if (palette.open) palette.close()
  if (current === 'command') stopCommand()
  if (current === 'pay') interruptPayment()
  current = target
  for (const a of buttons) {
    $(a.hash.slice(1)).hidden = a !== link
    if (a === link) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  document.title = link.textContent + ' · S10 设计提案'
  window.scrollTo(0,0)
}
buttons.forEach(link => link.addEventListener('click', e => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  e.preventDefault()
  if (location.hash !== link.hash) {
    try { history.pushState(null,'',link.hash) }
    catch { location.hash = link.hash }
  }
  route()
}))
window.addEventListener('hashchange',route)
window.addEventListener('popstate',route)
function status(id, message, kind='') {
  $(id).textContent = message
  $(id).dataset.kind = kind
}

// Each simulated host owns its own data and callbacks.
const payForm = $('payForm')
let payment = 0, validated = false, releasePayment
const cancelPayment = $('cancelPayment')
function validate() {
  const idOK = /^T-\d{3}$/.test($('staff').value.trim())
  const sum = $('amount').value.trim()
  const amountOK = /^\d{1,8}(\.\d{1,2})?$/.test(sum) && Number(sum)>0
  const fields = [
    ['staff', idOK ? '' : '工号应为 T- 加三位数字。'],
    ['amount', amountOK ? '' : '请填写大于零的金额，最多八位整数、两位小数。']
  ]
  $('errorLinks').replaceChildren()
  for (const [id, message] of fields) {
    $(id+'Error').textContent = message
    if (!message) {
      $(id).removeAttribute('aria-invalid')
      continue
    }
    $(id).setAttribute('aria-invalid','true')
    const li = document.createElement('li')
    const jump = document.createElement('button')
    jump.type = 'button'
    jump.textContent = message
    jump.onclick = () => $(id).focus()
    li.append(jump)
    $('errorLinks').append(li)
  }
  const count = $('errorLinks').children.length
  $('errorHeading').textContent = '有 ' + count + ' 处需要修正'
  $('errors').hidden = count === 0
  return count === 0
}
function endPayment() {
  clearTimeout(payment)
  payment = 0
  releasePayment?.()
  releasePayment = undefined
  if (document.activeElement === cancelPayment) $('send').focus()
  cancelPayment.hidden = true
  $('send').removeAttribute('aria-disabled')
  $('send').removeAttribute('aria-busy')
}
function interruptPayment() {
  if (!payment) return
  endPayment()
  status('payState','本次模拟提交已取消，草稿仍在。')
  $('send').textContent='检查并提交'
}
payForm.addEventListener('input',event => {
  interruptPayment()
  $('send').textContent = '检查并提交'
  status('payState','草稿已修改，尚未提交。')
  if (validated && !event.isComposing) validate()
})
function submitPayment(done) {
  if (payment || payForm.hidden) return done?.()
  validated = true
  if (!validate()) {
    status('payState','请先修正上方字段。','error')
    done?.()
    $('errors').focus()
    return
  }
  releasePayment = done
  cancelPayment.hidden = false
  const fail = $('offline').checked
  $('offline').checked = false
  $('send').setAttribute('aria-disabled','true')
  $('send').setAttribute('aria-busy','true')
  $('send').textContent = '等待回执'
  status('payState','模拟提交中…')
  payment = setTimeout(() => {
    endPayment()
    $('send').textContent = fail ? '重试' : '检查并提交'
    if (fail) status('payState','模拟连接中断，未提交。可保留原值重试。','error')
    else status('payState','已收到本地模拟回执，未发送真实数据。','ok')
  },700)
}
cancelPayment.onclick = interruptPayment
if (components) {
  components.bindTask(payForm,$('send'),lifetime.signal,(_,done)=>submitPayment(done))
  $('send').addEventListener('click',event => event.preventDefault())
  components.bindAutoSize($('memo'),lifetime.signal)
}
payForm.onsubmit = event => {
  event.preventDefault()
  if (components) $('send').click()
  else submitPayment()
}
$('backList').onclick = () => {
  interruptPayment()
  payForm.hidden = true
  $('payList').hidden = false
  $('listEntry').focus()
}
$('listEntry').onclick = () => {
  payForm.hidden = false
  $('payList').hidden = true
  $('backList').focus()
}

// The textarea stays mounted through language changes and IME composition.
const questions = [
  [['雨后的松林','“风停了，松针上的雨滴还在跳舞。”这句话用了什么修辞？请用自己的话说明。'],['The pine forest','“The wind has stopped, but the raindrops are still dancing on the pine needles.” What figure of speech is used here?']],
  [['变换视角','如果把观察者换成一只刚飞来的鸟，你会怎样描写这片松林？'],['A different viewpoint','Describe this forest from the point of view of a bird that has just arrived.']],
  [['写一个结尾','用两三句话写出雨后天晴的变化。尽量加入声音或气味的细节。'],['A closing scene','In two or three sentences, describe the weather clearing up after rain. Include a sound or a scent.']]
]
const drafts = questions.map(() => ({text:'',start:0,end:0,saved:false}))
const answer = $('answer')
const numbers = [...document.querySelectorAll('.question')]
let q = 0, en = false, writing = false
if (components) {
  components.bindAutoSize(answer,lifetime.signal)
  $('answerBar').setAttribute('aria-label','答题操作')
  components.toolbar($('answerBar'),lifetime.signal)
}
function snapshot() {
  const draft = drafts[q]
  if (draft.text !== answer.value) draft.saved = false
  Object.assign(draft,{text:answer.value,start:answer.selectionStart,end:answer.selectionEnd})
}
function describeDraft() {
  const draft = drafts[q]
  status('courseState',draft.saved ? '本题已保存在当前页面。' : draft.text ? '此题有未保存的草稿。' : '此题还没有回答。')
}
function showQuestion() {
  const [title, prompt] = questions[q][+en]
  $('questionNum').textContent = '第 ' + (q+1) + ' 题，共 3 题'
  $('questionText').textContent = title
  $('paperText').textContent = prompt
  $('questionText').lang = $('paperText').lang = en ? 'en' : 'zh-CN'
  $('lang').textContent = en ? '中文' : 'English'
  $('lang').lang = en ? 'zh-CN' : 'en'
  numbers.forEach((item,i) => {
    if (q === i) item.setAttribute('aria-current','step')
    else item.removeAttribute('aria-current')
  })
}
answer.addEventListener('compositionstart', () => { writing = true })
answer.addEventListener('compositionend', () => { writing = false; snapshot(); describeDraft() })
answer.oninput = e => {
  if (writing || e.isComposing) return
  const clean = drafts[q].saved || !drafts[q].text
  snapshot()
  if (clean || !answer.value) describeDraft()
}
answer.onblur = () => { if (!writing) snapshot() }
$('lang').onclick = () => { en = !en; showQuestion() }
numbers.forEach((button,i) => button.onclick = () => {
  if (writing || i === q) return
  snapshot()
  q = i
  showQuestion()
  answer.value = drafts[q].text
  answer.setSelectionRange(drafts[q].start,drafts[q].end)
  describeDraft()
})
$('finish').onclick = () => {
  if (writing) return
  snapshot()
  if (!drafts[q].text.trim()) {
    status('courseState','请先作答。','error')
    answer.focus()
    return
  }
  if ($('courseOffline').checked) {
    status('courseState','模拟断线，草稿已保留。恢复后请再次保存。','error')
    return
  }
  drafts[q].saved = true
  describeDraft()
}
showQuestion()
describeDraft()

// The palette receives only display commands. Never read or serialize the article.
const commands = [
  {key:'large',label:'放大字号'},
  {key:'wide',label:'增大行距'},
  {key:'bold',label:'加粗文字'},
  {key:'guide',label:'显示参考线'}
]
let granted = true, ticket = 0, pending = false, active = 0, filtered = [], composing = false
let refreshCommands
function updateQuick() {
  $('quick').hidden = !granted || !components
  $('quick').setAttribute('aria-disabled',String(pending))
  refreshCommands?.()
}
const query = $('query')
const results = $('results')
function stopCommand() {
  if (!pending) return
  ++ticket
  pending = false
  updateQuick()
  $('revokePending').hidden = true
  $('open').disabled = !granted
  status('receipt','已离开编辑器，旧回执失效。')
}
function authorize(value) {
  granted = value
  ticket++
  pending = false
  updateQuick()
  $('revokePending').hidden = true
  if (palette.open) palette.close()
  $('open').disabled = !granted
  $('access').textContent = granted ? '撤销授权' : '重新授权'
  status('receipt',granted ? '已重新授权，等待新命令。' : '授权已撤销，未完成的命令已失效。',granted ? '' : 'error')
  if (!granted) {
    query.value = ''
    query.removeAttribute('aria-activedescendant')
    filtered = []
    results.replaceChildren()
  }
  $('access').focus()
}
function apply(command, quick = false) {
  if (current !== 'command' || (!quick && !palette.open) || !granted || !command || pending || composing) return
  const version = ++ticket
  palette.close()
  pending = true
  updateQuick()
  $('revokePending').hidden = false
  $('open').disabled = true
  $('shell').focus({preventScroll:true})
  status('receipt','等待模拟回执… 现在可以撤销授权。')
  setTimeout(() => {
    if (ticket !== version || !granted || current !== 'command') return
    const on = $('shell').toggleAttribute('data-' + command.key)
    status('receipt',command.label + (on ? '已开启。' : '已关闭。'),'ok')
    pending = false
    updateQuick()
    $('open').disabled = false
    if ($('revokePending') === document.activeElement) $('open').focus()
    $('revokePending').hidden = true
  },2400)
}
if (components) {
  const bar = $('quick')
  for (const command of commands) {
    const button = document.createElement('button')
    button.dataset.command = command.key
    button.textContent = command.label
    bar.append(button)
  }
  updateQuick()
  refreshCommands = components.bindToolbar(bar, {
    active: key => $('shell').hasAttribute('data-'+key),
    run: key => apply(commands.find(command=>command.key === key),true),
    close: () => $('shell').focus()
  },lifetime.signal)
}
function select(i) {
  if (!filtered.length) return
  active = (i+filtered.length)%filtered.length
  Array.from(results.children).forEach((item,n) => item.setAttribute('aria-selected',String(active === n)))
  const selected = results.children[active]
  query.setAttribute('aria-activedescendant',selected.id)
  selected.scrollIntoView({ block:'nearest' })
}
function search() {
  const key = query.value.trim()
  filtered = granted ? commands.filter(item => item.label.includes(key)) : []
  query.removeAttribute('aria-activedescendant')
  results.replaceChildren()
  for (const command of filtered) {
    const row = document.createElement('li')
    row.id = 'option-' + command.key
    row.setAttribute('role','option')
    row.textContent = command.label
    const action = document.createElement('span')
    action.textContent = $('shell').hasAttribute('data-'+command.key) ? '关闭' : '开启'
    row.append(action)
    row.onclick = () => apply(command)
    results.append(row)
  }
  $('empty').hidden = filtered.length > 0
  select(0)
}
$('open').onclick = () => {
  if (!granted || pending) return
  composing = false
  query.value = ''
  palette.showModal()
  search()
  query.focus()
}
query.addEventListener('compositionstart', () => { composing = true })
query.addEventListener('compositionend', () => { composing = false; search() })
query.oninput = event => { if (!composing && !event.isComposing) search() }
query.onkeydown = e => {
  if (composing || e.isComposing || e.keyCode === 229) return
  if (e.key === 'Enter') { e.preventDefault(); apply(filtered[active]) }
  if (['ArrowDown','ArrowUp'].includes(e.key)) {
    e.preventDefault()
    select(active+(e.key === 'ArrowDown'?1:-1))
  }
}
palette.oncancel = e => {
  if (composing) e.preventDefault()
}
palette.onclose = () => {
  if (!palette.open && granted && !pending && current === 'command' && !$('open').disabled) $('open').focus()
}
$('access').onclick = () => authorize(!granted)
$('revoke').onclick = $('revokePending').onclick = () => authorize(false)
$('close').onclick = () => palette.close()
route()
