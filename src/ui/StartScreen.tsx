import type { Language } from '../types'

const CHOICES: { language: Language; name: string }[] = [
  { language: 'js', name: 'JavaScript' },
  { language: 'ts', name: 'TypeScript' },
  { language: 'py', name: 'Python' },
]

export function StartScreen(p: { onCreate(language: Language): void }) {
  return (
    <div className="start">
      <p>Choose or create a file.</p>
      <div className="start-choices">
        {CHOICES.map(({ language, name }) => (
          <button
            key={language}
            className="clay-button start-choice"
            onClick={() => p.onCreate(language)}
          >
            <span className={`badge large ${language}`} aria-hidden>
              {language.toUpperCase()}
            </span>
            New {name} file
          </button>
        ))}
      </div>
    </div>
  )
}
