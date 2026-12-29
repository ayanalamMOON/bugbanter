# Language-aware developer personas

A developer persona is a debugging lens, not a personality judgement. It decides which conceptual path BugBanter uses to explain a failure. Voice and roast level are separate controls.

## Built-in archetypes

| Archetype ID | Name | Approach | Focus areas |
|---|---|---|---|
| pythonic-pragmatist | The Pythonic Pragmatist | Start at the innermost traceback frame; inspect the value and contract at that boundary; prefer the smallest idiomatic correction | Traceback, Python data model, standard library |
| async-detective | The Async Detective | Trace values through asynchronous scheduling and package/module boundaries | Promise state, event loop, runtime values and module resolution |
| jvm-architect | The JVM Architect | Identify the failing compile/runtime boundary and verify the contract and classpath that supplies it | Static types, generics, JVM/classpath/module resolution, object lifecycle |
| ownership-coach | The Ownership Coach | Follow value ownership and the exact borrow/trait constraint; prefer a safe structural fix | Moves and borrows, lifetimes, trait bounds and error propagation |

## Language defaults

| Language | Default archetype | Default voice | Default roast level |
|---|---|---|---|
| Python | pythonic-pragmatist | mentor | 1 |
| JavaScript | async-detective | professor | 1 |
| TypeScript | async-detective | professor | 1 |
| Java | jvm-architect | professor | 1 |
| Rust | ownership-coach | mentor | 1 |

These are defaults, not restrictions. Any archetype can be applied to any supported language. For example, a Rust project can use the JVM Architect lens if that better reflects the team's preferred debugging process. Developers can also independently choose professor, sarcastic, angry, dark or mentor as the voice and set roast level 0 through 3.

## CLI controls

~~~bash
bugbanter persona list
bugbanter persona show
bugbanter persona show rust

bugbanter persona set python pythonic-pragmatist --personality mentor --roast-level 1
bugbanter persona set javascript async-detective --personality professor --roast-level 2
bugbanter persona set java jvm-architect --personality professor --roast-level 1
bugbanter persona set rust ownership-coach --personality mentor --roast-level 1

bugbanter persona reset python
bugbanter persona path
~~~

A set command persists only the fields supplied. Setting a personality does not reset the archetype; setting an archetype does not implicitly force a voice. Reset removes only the selected language override and restores that language's built-in profile.

### One-run overrides

~~~bash
bugbanter run --language python --archetype ownership-coach -- python app.py
bugbanter run --language javascript --personality sarcastic --roast-level 2 -- node server.js
~~~

Language inference normally comes from script extensions or executable names. --language can override inference for wrappers and custom launchers. --archetype changes the lens for one invocation without modifying the saved configuration.

## Configuration

Configuration is a versioned YAML file, validated with Zod and written atomically. The path resolution order is:
1. BUGBANTER_CONFIG_PATH.
2. XDG_CONFIG_HOME/bugbanter/config.yaml.
3. APPDATA/BugBanter/config.yaml on Windows.
4. ~/.config/bugbanter/config.yaml.

Example:

~~~yaml
version: 1
languages:
  python:
    archetype: pythonic-pragmatist
    personality: mentor
    roastLevel: 1
  javascript:
    archetype: async-detective
    personality: professor
    roastLevel: 2
  java:
    archetype: jvm-architect
  rust:
    archetype: ownership-coach
~~~

Every language profile is optional. Omitted fields inherit from the built-in archetype. Invalid archetype IDs, personality names, roast levels, unknown language keys and unknown profile properties are rejected with a path-aware validation error. The user file is created with restrictive owner-only permissions where the host filesystem supports POSIX modes.

The existing safety rules remain authoritative: security findings and low-confidence classifications are rendered with professional tone regardless of saved voice/roast settings.
