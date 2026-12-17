// Offline System Tactician content. Crisp execution guidance available with zero API keys.
export interface Template { title: string; description: string; tags: string[] }
export interface Voice {
  advisor: string;
  trackLabel: string;
  targets: string[];
  qualifiers: string[];
  notes: string[];
}

export const VOICES: Record<string, Voice> = {
  general: {
    advisor: 'System Tactician',
    trackLabel: 'Core Execution',
    targets: ['Context-Switching Bottleneck', 'Unfinished Backlog', 'Shallow Work Drift', 'Morning Friction Gap', 'Deferred Task Queue'],
    qualifiers: ['Primary', 'Weekly', 'Critical', 'Compounding', 'Core'],
    notes: ['Grows whenever high-priority tasks slip.', 'Drops with every completed focus block.', 'Clears fastest through consecutive daily reps.'],
  },
  fitness: {
    advisor: 'Performance Coach',
    trackLabel: 'Physical Conditioning',
    targets: ['Training Plateau', 'Missed Volume Deficit', 'Recovery Debt', 'Consistency Gap'],
    qualifiers: ['Active', 'Weekly', 'Progressive', 'Baseline'],
    notes: ['Measured strictly by logged sessions.', 'Drops with sustained weekly volume.', 'Responds to consistency over isolated intensity.'],
  },
  placement: {
    advisor: 'Technical Mentor',
    trackLabel: 'Placement Readiness',
    targets: ['DSA Pattern Blindspot', 'Interview Execution Gap', 'Portfolio Deficit', 'Application Stall'],
    qualifiers: ['Primary', 'Technical', 'Priority', 'Sprint'],
    notes: ['Closes through timed problem solving.', 'Exposes weak fundamentals until practiced.', 'Reduced by shipping and rehearsing daily.'],
  },
  startup: {
    advisor: 'Product Lead',
    trackLabel: 'Zero-to-One Shipping',
    targets: ['Unshipped Feature Backlog', 'Scope Creep Drift', 'Feedback Loop Delay', 'Launch Bottleneck'],
    qualifiers: ['Critical', 'Weekly', 'Product', 'Blocking'],
    notes: ['Only resolved by shipping user-facing changes.', 'Grows every time scope expands without release.', 'Eliminated through tight build iterations.'],
  },
  upsc: {
    advisor: 'Syllabus Strategist',
    trackLabel: 'Exam Mastery',
    targets: ['Syllabus Revision Backlog', 'Answer Timing Deficit', 'Current Affairs Gap', 'Recall Decay'],
    qualifiers: ['Core', 'Cumulative', 'High-Weight', 'Timed'],
    notes: ['Widens whenever revision cycles are skipped.', 'Controlled through active recall blocks.', 'Requires steady daily output over cramming.'],
  },
  exam: {
    advisor: 'Study Strategist',
    trackLabel: 'Academic Sprint',
    targets: ['Past-Paper Timing Deficit', 'Unreviewed Error Log', 'Concept Recall Gap', 'Last-Minute Cram Risk'],
    qualifiers: ['Priority', 'Weekly', 'Focused', 'Exam'],
    notes: ['Shrinks after timed practice and review.', 'Most vulnerable to spaced repetition.', 'Directly reduced by clearing today’s study block.'],
  },
};
export const voiceFor = (slug: string): Voice => VOICES[slug] ?? VOICES.general;

const T = (title: string, description: string, tags: string[]): Template => ({ title, description, tags });

export const MAIN: Record<string, Template[]> = {
  general: [
    T('Do 90 minutes of deep work on your top priority', 'Single target, notifications off. Complete this block first.', ['deep_work']),
    T('Finish the single most important task on your list', 'Select the highest-leverage item and drive it to done.', ['deep_work']),
    T('Complete a focused study block of 2 hours', 'Two uninterrupted hours of technical or analytical study.', ['study']),
    T('Make visible progress on your biggest project', 'Produce a concrete, verifiable artifact before end of day.', ['deep_work', 'creative']),
  ],
  fitness: [
    T("Complete today's full strength session", 'Execute your planned compound lifts and log every set.', ['gym']),
    T('Hit a 45-minute training session', 'Continuous conditioning and resistance work.', ['gym']),
    T('Beat a previous personal number', 'Add one rep, one set, or incremental load safely.', ['gym']),
  ],
  placement: [
    T('Solve 3 coding problems and review your mistakes', 'Complete three problems under timed conditions and log edge cases.', ['coding_practice']),
    T('Apply to 3 roles with tailored applications', 'Customize bullet points for each role and submit.', ['internship']),
    T('Polish one section of your resume', 'Quantify measurable engineering impact across every line.', ['writing']),
    T('Build one feature of your portfolio project', 'Ship a working, testable improvement to your repository.', ['coding_practice', 'creative']),
  ],
  startup: [
    T('Ship one small improvement to your product', 'Deploy one working fix or user-facing change today.', ['deep_work', 'creative']),
    T('Talk to one real potential customer', 'Ask concrete workflow questions and record direct notes.', ['networking']),
    T("Review this week's numbers and pick one lever", 'Audit conversion, usage, or retention and act on the bottleneck.', ['finance']),
  ],
  upsc: [
    T('Complete 2 hours of GS syllabus reading with notes', 'Write concise synthesis notes in your own words.', ['study']),
    T('Write one full answer in 150 words and self-review it', 'Timed draft followed by structured gap review.', ['writing', 'study']),
    T('Finish a full revision block of previously studied topics', 'Test recall before opening reference material.', ['study']),
  ],
  exam: [
    T('Finish 2 hours of past-paper practice', 'Simulate test timing and grade every response.', ['study']),
    T("Revise yesterday's notes and fix the gaps", 'Run a 30-minute recall pass and patch weak concepts.', ['study']),
    T('Teach one topic aloud for 10 minutes', 'Explain the mechanism clearly from memory without notes.', ['study', 'speaking']),
  ],
};

export const SIDE: Record<string, Template[]> = {
  general: [
    T('Read 20 pages of a book', 'Focused reading with zero multitasking.', ['reading']),
    T('Go for a 20-minute walk', 'Active recovery away from screens.', ['cardio']),
    T('Meditate for 10 minutes', 'Reset attention baseline with controlled breathing.', ['meditation']),
    T('Write 3 lines in a journal', 'Log what shipped, what blocked you, and tomorrow’s priority.', ['writing']),
    T('Tidy your workspace for 10 minutes', 'Clear physical clutter to reduce setup friction.', ['admin']),
    T('Learn one new thing and write it down', 'Capture one technical concept or insight cleanly.', ['study']),
    T('Stretch for 10 minutes', 'Targeted hip, shoulder, and spine mobility.', ['cardio']),
    T('Plan tomorrow in 5 minutes', 'Rank tomorrow’s top 3 priorities before signing off.', ['admin']),
  ],
  fitness: [
    T('Do 10 minutes of mobility work', 'Joint prep and controlled range of motion.', ['cardio']),
    T('Log everything you eat today', 'Track total intake accurately for recovery.', ['admin']),
    T('Walk 8,000 steps', 'Accumulate low-impact aerobic volume across the day.', ['cardio']),
  ],
  placement: [
    T('Send 2 networking messages', 'Concise, specific outreach with a clear question.', ['networking']),
    T('Practise one interview answer out loud', 'Time a structured STAR/technical explanation.', ['speaking']),
    T('Read one engineering or company blog post', 'Study real production architecture decisions.', ['reading']),
  ],
  startup: [
    T('Write down one idea and one reason it might fail', 'Stress-test key assumptions before building.', ['creative', 'writing']),
    T("Reach out to one person you'd learn from", 'Send one concise ask to a relevant builder.', ['networking']),
  ],
  upsc: [
    T("Read the day's editorial and summarise it in 5 lines", 'Capture thesis, evidence, and balanced critique.', ['reading', 'writing']),
    T('Solve 20 MCQs and review every wrong answer', 'Document why the wrong option failed.', ['study']),
  ],
  exam: [
    T('Do a 25-minute pomodoro on your weakest topic', 'Target your highest-friction concept first.', ['study']),
    T("Make 10 flashcards from today's material", 'Create concise active-recall prompts.', ['study', 'writing']),
  ],
};

export const DAILY: Template[] = [
  T('Drink 4 litres of water', 'Keep hydration steady throughout your work blocks.', ['hydration']),
  T('Be in bed before 11 PM', 'Protect sleep quality for tomorrow’s output.', ['sleep']),
  T('No social media until noon', 'Reserve peak morning focus for deep execution.', ['admin', 'morning']),
  T('Wake up before your target time', 'Lock in an early start without snoozing.', ['wake_up_early', 'morning']),
  T('Take a 10-minute breathing break', 'Lower stress load between focus sessions.', ['meditation']),
  T('Do 20 push-ups before lunch', 'Quick upper-body activation rep.', ['gym', 'morning']),
  T('Message one friend or family member just to say hi', 'Maintain direct personal connection.', ['networking']),
  T('Spend 15 minutes reviewing your money', 'Check balances, track expenses, and close open loops.', ['finance']),
];

export const SECRET: Template[] = [
  T('Bonus Task: Do something creative for 15 minutes', 'Prototype a sketch, snippet, or note with zero pressure.', ['creative']),
  T('Bonus Task: Teach someone one thing you know', 'Articulate one concept cleanly to reinforce mastery.', ['speaking']),
  T('Bonus Task: Clear one avoided task', 'Open the task you postponed most and work 10 minutes on it.', ['admin']),
  T('Bonus Task: Take a screen-free walk', 'Walk 20 minutes without audio or phone checks.', ['cardio']),
];

export const OPENERS: Record<'main' | 'side' | 'daily_challenge' | 'boss_fight', string[]> = {
  main: ['High-leverage priority for today.', 'Primary execution deliverable.', 'Highest-impact block on your schedule.'],
  side: ['Supporting objective to build momentum.', 'Focused task with direct payoff.', 'Concrete step forward today.'],
  daily_challenge: ['Consistent daily rep.', 'Baseline discipline habit.', 'Foundational daily routine.'],
  boss_fight: ['Critical multi-step milestone.', 'Primary weekly target objective.', 'High-value deliverable due soon.'],
};

export const CLOSERS = ['Start with a 15-minute focus block.', 'Drive this to completion before switching context.', 'Complete today to maintain momentum.'];
export const MOTIVATORS = ['Execute first, optimize later.', 'Consistency beats intensity.', 'One completed block sets the day’s pace.'];
