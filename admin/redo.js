// "Re-record audio": admin tasks for recordings a speaker has to make again, grouped by speaker.
import { supabase, esc, lang } from '../js/admin-live.js'
import { fetchAll, loadTopics } from '../moderator/mod.js'

const T = {
  sw: { add:'Ongeza kazi', who:'Msemaji', find:'Andika kishazi (Kiswahili au lugha)', put:'Weka kwenye kazi', why:'Kosa ni nini? (si lazima)', fresh:'Sauti mpya imerekodiwa: sikiliza', added:'Tayari iko kwenye kazi', done:'Imekamilika', undo:'Rudisha', empty:'Hakuna kitu.', none:'Hakikupatikana.' },
  en: { add:'Add a task', who:'Speaker', find:'Type a phrase (Swahili or local)', put:'Add to tasks', why:'What is wrong? (optional)', fresh:'New audio recorded: listen', added:'Already in tasks', done:'Done', undo:'Undo', empty:'Nothing here.', none:'Nothing found.' },
  ru: { add:'Добавить задачу', who:'Носитель', find:'Напиши фразу (на суахили или на языке)', put:'В задачи', why:'Что не так? (можно не писать)', fresh:'Записано новое аудио: прослушай', added:'Уже в задачах', done:'Сделано', undo:'Вернуть', empty:'Здесь пусто.', none:'Ничего не нашлось.' }
}

let speaker = '', adding = '', query = ''

export async function loadRedo() {
  const [tasks, resp, subs, spk, topics] = await Promise.all([
    fetchAll(() => supabase.from('audio_redo').select('*').order('id')),
    fetchAll(() => supabase.from('phrase_responses').select('id, submission_id, phrase_id, translation, audio_url, speaker_id').not('audio_url', 'is', null).order('id')),
    fetchAll(() => supabase.from('submissions').select('id, user_id, speaker_id, topic_id').order('id')),
    fetchAll(() => supabase.from('speakers').select('id, full_name, user_id').order('id')),
    loadTopics()
  ])
  const sub = new Map(subs.map(s => [s.id, s]))
  const byUser = new Map(spk.filter(s => s.user_id).map(s => [s.user_id, s.id]))
  const names = new Map(spk.map(s => [s.id, s.full_name]))
  const phrase = new Map(topics.flatMap(t => t.blocks.flatMap(b => b.phrases.map(p => [t.id + '|' + p.id, p]))))
  const rows = new Map(resp.map(r => {
    const s = sub.get(r.submission_id) || {}
    const p = phrase.get(s.topic_id + '|' + r.phrase_id)
    return [r.id, { ...r, who: r.speaker_id || s.speaker_id || byUser.get(s.user_id) || '', topic: s.topic_id, sw: p?.sw || r.phrase_id }]
  }))
  return { tasks: tasks.map(t => ({ ...t, r: rows.get(t.response_id) })).filter(t => t.r), rows: [...rows.values()], names }
}

export function renderRedo(d, box, showDone, reload) {
  const t = T[lang]
  const open = d.tasks.filter(x => !x.done)
  const people = [...new Set((showDone ? d.tasks : open).map(x => x.r.who))]
  if (!people.includes(speaker)) speaker = people[0] ?? ''
  const name = id => d.names.get(id) || '?'
  const voices = [...new Set(d.rows.map(r => r.who))].filter(Boolean).sort((a, b) => name(a).localeCompare(name(b)))
  if (!voices.includes(adding)) adding = voices.includes(speaker) ? speaker : voices[0] || ''
  const player = url => `<audio controls preload="none" src="${esc(url)}" style="width:100%;margin:6px 0"></audio>`
  const head = r => `<p><b>${esc(r.sw)}</b><br>${esc(r.translation || '')} <span class="live-soft">${esc(r.topic)}</span></p>`
  box.innerHTML = `<p style="margin:0 0 var(--space-md)">${people.map(p => `<button type="button" class="btn btn--sm ${p === speaker ? 'btn--primary' : 'btn--secondary'}" data-who="${esc(p)}">${esc(name(p))} (${open.filter(x => x.r.who === p).length})</button> `).join('')}</p>
    ${d.tasks.filter(x => x.r.who === speaker && (showDone || !x.done)).map(x => `<div class="live-box" style="${x.done ? 'opacity:.6' : ''}">
      ${head(x.r)}${x.note ? `<p style="margin:6px 0">${esc(x.note)}</p>` : ''}
      ${x.r.audio_url !== x.old_audio_url ? `<p style="color:var(--terracotta)">${t.fresh}</p>` : ''}
      ${player(x.r.audio_url)}
      <button type="button" class="btn btn--secondary btn--sm" data-done="${x.id}">${x.done ? t.undo : t.done}</button></div>`).join('') || `<div class="live-empty">${t.empty}</div>`}
    <h2 class="sec">${t.add}</h2><div class="live-box">
      <p><label class="live-soft">${t.who}<select id="redoWho" style="width:100%">${voices.map(v => `<option value="${esc(v)}" ${v === adding ? 'selected' : ''}>${esc(name(v))}</option>`).join('')}</select></label></p>
      <p><input id="redoFind" style="width:100%" placeholder="${t.find}" value="${esc(query)}"></p>
      <div id="redoHits"></div></div>`
  const plain = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const hits = () => {
    const q = plain(query).trim(), out = box.querySelector('#redoHits')
    if (q.length < 2) { out.innerHTML = ''; return }
    const found = d.rows.filter(r => r.who === adding && (plain(r.sw).includes(q) || plain(r.translation).includes(q))).slice(0, 20)
    out.innerHTML = found.map(r => `<div style="border-top:1px solid var(--cream-border);padding:10px 0">${head(r)}${player(r.audio_url)}
      ${open.some(x => x.response_id === r.id) ? `<span class="live-soft">${t.added}</span>` : `<button type="button" class="btn btn--secondary btn--sm" data-add="${r.id}">${t.put}</button>`}</div>`).join('') || `<p class="live-soft">${t.none}</p>`
    out.querySelectorAll('[data-add]').forEach(b => b.onclick = async () => {
      const note = prompt(t.why)
      if (note === null) return
      b.disabled = true
      const r = d.rows.find(x => x.id === b.dataset.add)
      const { error } = await supabase.from('audio_redo').insert({ response_id: r.id, old_audio_url: r.audio_url, note: note.trim() || null })
      if (error) { b.disabled = false; alert(error.message); return }
      speaker = r.who; await reload()
    })
  }
  box.querySelector('#redoFind').oninput = e => { query = e.target.value; hits() }
  box.querySelector('#redoWho').onchange = e => { adding = e.target.value; hits() }
  hits()
  box.querySelectorAll('[data-who]').forEach(b => b.onclick = () => { speaker = adding = b.dataset.who; renderRedo(d, box, showDone, reload) })
  box.querySelectorAll('[data-done]').forEach(b => b.onclick = async () => {
    const x = d.tasks.find(y => y.id === Number(b.dataset.done))
    b.disabled = true
    const { error } = await supabase.from('audio_redo').update({ done: !x.done, done_at: x.done ? null : new Date().toISOString() }).eq('id', x.id)
    if (error) { b.disabled = false; alert(error.message); return }
    await reload()
  })
}
