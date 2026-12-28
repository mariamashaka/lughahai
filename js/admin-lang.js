// The admin area in three languages (Swahili, English, Russian) and its one common menu.
export const LANGS = ['sw', 'en', 'ru']
const read = k => { try { return localStorage.getItem(k) } catch (e) { return null } }
export let lang = [read('lh_admin_lang'), read('lh_lang')].find(l => LANGS.includes(l)) || 'sw'

const T = {
  sw: { admin:'Msimamizi Mkuu', out:'Toka', site:'← Angalia tovuti', sOver:'MUHTASARI', sContent:'MAUDHUI', sData:'DATA',
    index:'Dashibodi', attention:'Inahitaji kushughulikiwa', chat:'Barazani', books:'Vitabu', culture:'Utamaduni', accounting:'Uhasibu', payments:'Malipo', languages:'Lugha', users:'Watumiaji', speakers:'Wasemaji', topics:'Mada na Bei', moderation:'Ukaguzi', reference:'Mwongozo wa sarufi', history:'Historia', export:'Hamisha data' },
  en: { admin:'Admin', out:'Sign out', site:'← View site', sOver:'OVERVIEW', sContent:'CONTENT', sData:'DATA',
    index:'Dashboard', attention:'Needs attention', chat:'Community Chat', books:'Books', culture:'Culture', accounting:'Accounting', payments:'Payments', languages:'Languages', users:'People', speakers:'Speakers', topics:'Topics & prices', moderation:'Moderation', reference:'Grammar reference', history:'History', export:'Export data' },
  ru: { admin:'Администратор', out:'Выйти', site:'← Открыть сайт', sOver:'ОБЗОР', sContent:'СОДЕРЖАНИЕ', sData:'ДАННЫЕ',
    index:'Сводка', attention:'Требует внимания', chat:'Болталка', books:'Книги', culture:'Культура', accounting:'Учёт работы', payments:'Оплата', languages:'Языки', users:'Пользователи', speakers:'Носители', topics:'Темы и цены', moderation:'Проверка', reference:'Справочник', history:'История', export:'Выгрузка данных' }
}
const MENU = ['sOver', ['index','📊'], ['attention','❗'], ['accounting','📋'], ['payments','💰'],
  'sContent', ['languages','🌍'], ['books','📕'], ['culture','🏺'], ['chat','💬'], ['users','👥'], ['speakers','🎙️'], ['topics','📚'], ['moderation','✅'], ['reference','📖'], ['history','🕘'],
  'sData', ['export','⬇️']]

// fills the header (.lang-switcher, [data-s]) and the sidebar (#menu); onChange redraws the page
export function shell(page, onChange) {
  const paint = () => {
    const s = T[lang]
    document.documentElement.lang = lang
    document.querySelectorAll('[data-s]').forEach(e => { e.textContent = s[e.dataset.s] })
    document.querySelectorAll('.lang-switcher__btn').forEach(b => b.classList.toggle('active', b.id === 'btn-' + lang))
    document.getElementById('menu').innerHTML = MENU.map(m => typeof m === 'string'
      ? `<div class="admin-sidebar__section">${s[m]}</div>`
      : `<a href="${m[0]}.html" class="admin-nav-link${m[0] === page ? ' active' : ''}"><span class="admin-nav-link__icon">${m[1]}</span><span>${s[m[0]]}</span></a>`
    ).join('') + `<div style="padding:var(--space-lg);"><a href="../index.html" style="color:var(--green-pale);">${s.site}</a></div>`
  }
  const box = document.querySelector('.lang-switcher')
  box.innerHTML = LANGS.map(l => `<button type="button" class="lang-switcher__btn" id="btn-${l}">${l.toUpperCase()}</button>`).join('')
  LANGS.forEach(l => {
    document.getElementById('btn-' + l).onclick = () => {
      lang = l
      try {
        localStorage.setItem('lh_admin_lang', l)
        if (l !== 'ru') localStorage.setItem('lh_lang', l)   // the public site has no Russian interface
      } catch (e) {}
      paint()
      if (onChange) onChange()
    }
  })
  paint()
}
