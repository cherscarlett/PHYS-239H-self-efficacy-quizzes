# PHYS 239H -- Self-efficacy Quizzes

Authors: Cher Scarlett and Daisy Wiseman, Wellesley College, Fall 2026

## Run

```bash
npm install
npm run dev
```

Open <http://localhost:3000> and select a quiz.

Requires Node.js 20.9 or newer. Run `npm run typecheck` and `npm run build` once packages are installed.

## JSON hierarchy

All quiz content lives in **`src/data/catalog.json`**:

```text
catalog.json
└── departments[]
    └── department
        └── courses[]
            └── course
                └── subjects[]
                    └── subject
                        └── quizzes[]
                            └── quiz
                                ├── coreQuestionIds[]
                                └── questions[]
```

Each level has a stable slug `id` and a display name (`title`). To add another quiz under Kinematics, append another object to its `quizzes` array; it will appear automatically on the home page. To add a new department, course, or subject, extend the same JSON tree.



