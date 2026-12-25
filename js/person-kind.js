// Speaker or moderator? Every person has one card (table speakers); moderator_for marks moderators.
// A moderator is shown among speakers only if they also record or voice a character.
export const isModerator = (card, lang) => !!card.moderator_for?.length && (!lang || card.moderator_for.includes(lang))
export const isSpeaker = (card, records, voices) => !card.moderator_for?.length || records || voices
