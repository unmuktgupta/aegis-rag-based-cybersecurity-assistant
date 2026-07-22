// Random, time-aware hero greetings.
export function pickGreeting(lang = 'en') {
  const hour = new Date().getHours()
  const timeGreeting =
    hour < 12 ? (lang === 'hi' ? 'सुप्रभात' : 'Good morning')
    : hour < 17 ? (lang === 'hi' ? 'शुभ दोपहर' : 'Good afternoon')
    : (lang === 'hi' ? 'शुभ संध्या' : 'Good evening')

  const pools = {
    en: [
      timeGreeting,
      'How are you today?',
      'How can I assist you?',
      'What shall we explore?',
      'Ready when you are.',
      'What are we building today?',
      "Let's get something done.",
    ],
    hi: [
      timeGreeting,
      'आप कैसे हैं?',
      'मैं आपकी कैसे मदद कर सकता हूँ?',
      'आज क्या जानना चाहेंगे?',
    ],
  }
  const pool = pools[lang] || pools.en
  return pool[Math.floor(Math.random() * pool.length)]
}
