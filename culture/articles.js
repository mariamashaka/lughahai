// Culture sections that already have a readable article, and how to get it.
// A new section gets its page and its card on the language page by adding a line here.
import { supabase } from '../js/supabase.js'
import { greetingArticle, namesArticle } from '../contributor/culture-article.js'

export const SECTIONS = {
  names: async lang => {
    const { data, error } = await supabase.rpc('culture_names', { p_language: lang })
    if (error) throw error
    const a = data?.[0] && namesArticle(data[0].general, data[0].names, lang)
    return a ? [a] : []
  },
  lifestyle: async lang => {
    const { data, error } = await supabase.rpc('game_greetings', { p_language: lang })
    if (error) throw error
    const a = data?.[0] && greetingArticle(data[0].data, data[0].names, lang)
    return a ? [a] : []
  }
}
