// The questions Haatmilao AI offers before you type: they fit the page that is open. Tested in tests/edge.test.ts.
type Starter = { label: string }
const USUAL: Starter[] = [
  { label: 'How do Shabash points work?' }, { label: 'Help me ask for something' }, { label: 'Open games' }, { label: 'Message my tour group' },
]
const PAGES: [RegExp, Starter[]][] = [
  [/^\/(nearby|new|route|spare|scan|active|post)(\/|$)/, [
    { label: 'Help me ask for something' }, { label: 'How does My way work?' }, { label: 'What is a Relay Chain?' }, { label: 'How do I stay safe when I help someone?' },
  ]],
  [/^\/events(\/|$)/, [{ label: 'Message my tour group' }, { label: 'How do I invite friends to an event?' }, { label: 'How do we split the costs?' }, { label: 'What can I do in an event?' }]],
  [/^\/(tickets|stay)(\/|$)/, [{ label: 'How does Book a stay work?' }, { label: 'How do I plan a tour with friends?' }, { label: 'Open my events' }]],
  [/^\/games(\/|$)/, [{ label: 'How do I upload a game?' }, { label: 'What are the daily games?' }, { label: 'Can games give me points?' }]],
  [/^\/opportunities(\/|$)/, [{ label: 'How do I post a job?' }, { label: 'How do I spot a fake job?' }, { label: 'How do I apply for a job?' }]],
  [/^\/to-let(\/|$)/, [{ label: 'How do I post a to-let?' }, { label: 'What should I check before I rent?' }]],
  [/^\/(wallet|history)(\/|$)/, [{ label: 'How do Shabash points work?' }, { label: 'What is a streak?' }, { label: 'How do I earn more points?' }]],
  [/^\/(messages|notifications)(\/|$)/, [{ label: 'Who can read my messages?' }, { label: 'How do I mute a chat?' }, { label: 'How do I report someone?' }]],
  [/^\/(me|settings|privacy|u)(\/|$)/, [{ label: 'What can other people see about me?' }, { label: 'How do I download my data?' }, { label: 'How do I delete my account?' }]],
]
export const startersFor = (path: string): string[] => (PAGES.find(([r]) => r.test(path))?.[1] ?? USUAL).map((s) => s.label)
